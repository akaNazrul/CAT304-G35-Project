import { useCallback, useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Card, Checkbox, EmptyState, ErrorState, Select, Skeleton } from '../../components/ui.jsx';
import { OpportunityCard } from '../../components/domain.jsx';
import { fetchPublishedOpportunities } from './opportunityService.js';
import { useDebouncedValue } from './useDebouncedValue.js';
import './opportunities.css';

export const CATEGORY_OPTIONS = [
  { label: 'Internships', value: 'Internship', tone: 'cobalt' },
  { label: 'Hackathons', value: 'Hackathon', tone: 'yellow' },
  { label: 'CTFs', value: 'CTF', tone: 'coral' },
  { label: 'Conferences', value: 'Conference', tone: 'teal' },
  { label: 'Certifications', value: 'Certification', tone: 'violet' },
];

const FACET_GROUPS = [
  { title: 'Domain', key: 'domainTags', options: ['Web', 'AI', 'Cybersecurity', 'Data', 'Cloud'] },
  { title: 'Location type', key: 'locationTypes', options: ['On-Site', 'Hybrid', 'Remote'] },
  { title: 'Cost', key: 'costTypes', options: ['Free', 'Paid'] },
  { title: 'Difficulty', key: 'difficulties', options: ['Beginner', 'Intermediate', 'Advanced'] },
];

function FiltersPanel({ filters, onChange, onClear }) {
  const toggle = (key, value, checked) => {
    const set = new Set(filters[key] || []);
    if (checked) {
      set.add(value);
    } else {
      set.delete(value);
    }
    onChange({ ...filters, [key]: [...set] });
  };

  return (
    <aside className="filters-panel">
      <div className="section-row">
        <h2>Filters</h2>
        <Button variant="quiet" onClick={onClear}>Clear</Button>
      </div>
      <div className="filter-select-block">
        <Select
          label="Deadline"
          id="filter-deadline"
          value={filters.deadlineRange || 'all'}
          onChange={(event) => onChange({ ...filters, deadlineRange: event.target.value })}
        >
          <option value="all">All deadlines</option>
          <option value="active">Active (not expired)</option>
          <option value="next-7">Closing within 7 days</option>
          <option value="next-30">Closing within 30 days</option>
        </Select>
      </div>
      {FACET_GROUPS.map((group) => (
        <fieldset key={group.key}>
          <legend>{group.title}</legend>
          {group.options.map((option) => (
            <Checkbox
              key={option}
              label={option}
              checked={(filters[group.key] || []).includes(option)}
              onChange={(event) => toggle(group.key, option, event.target.checked)}
            />
          ))}
        </fieldset>
      ))}
    </aside>
  );
}

const TRACK_TO_DOMAIN = {
  'front-end-development': 'Web',
  'software-engineering': 'Web',
  'artificial-intelligence': 'AI',
  cybersecurity: 'Cybersecurity',
  'data-analytics': 'Data',
  'cloud-computing': 'Cloud',
};

function getDomainsFromParams(searchParams) {
  const raw = searchParams.get('domain') || searchParams.get('track') || '';
  if (!raw) return [];
  const mapped = TRACK_TO_DOMAIN[raw.toLowerCase()] || raw;
  const validDomains = FACET_GROUPS[0].options; // ['Web', 'AI', 'Cybersecurity', 'Data', 'Cloud']
  const match = validDomains.find((d) => d.toLowerCase() === mapped.toLowerCase());
  return match ? [match] : [];
}

export function OpportunitiesDirectory({ initialData = null }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [queryText, setQueryText] = useState(() => searchParams.get('q') || '');
  const debouncedQuery = useDebouncedValue(queryText, 300);
  const [category, setCategory] = useState(() => searchParams.get('category') || '');
  const [sortBy, setSortBy] = useState('deadline');
  const [showFilters, setShowFilters] = useState(false);

  // 1. Initialize filters with any ?domain= or ?track= from the URL
  const [filters, setFilters] = useState(() => ({ 
    deadlineRange: 'all',
    domainTags: getDomainsFromParams(searchParams),
  }));

  // 2. Sync domainTags when URL searchParams change
  useEffect(() => {
    const nextQ = searchParams.get('q') || '';
    const nextCategory = searchParams.get('category') || '';
    const nextDomains = getDomainsFromParams(searchParams);
    setQueryText(nextQ);
    setCategory(nextCategory);
    setFilters((prev) => {
      const prevDomains = prev.domainTags || [];
      const unchanged =
        prevDomains.length === nextDomains.length &&
        prevDomains.every((value, index) => value === nextDomains[index]);
      return unchanged ? prev : { ...prev, domainTags: nextDomains };
    });
    setCursorStack([null]);
  }, [searchParams]);

  const [items, setItems] = useState(initialData?.items || []);
  const [totalCount, setTotalCount] = useState(initialData?.totalCount || 0);
  const [cursorStack, setCursorStack] = useState([null]);
  const [nextCursor, setNextCursor] = useState(initialData?.nextCursor || null);
  const [hasMore, setHasMore] = useState(Boolean(initialData?.hasMore));
  const [status, setStatus] = useState(initialData ? 'loaded' : 'loading');
  const [errorMessage, setErrorMessage] = useState('');

  const currentPage = cursorStack.length;
  const currentCursor = cursorStack[cursorStack.length - 1];

  const loadOpportunities = useCallback(async () => {
    setStatus('loading');
    setErrorMessage('');
    try {
      const result = await fetchPublishedOpportunities({
        category,
        domainTags: filters.domainTags || [],
        locationTypes: filters.locationTypes || [],
        costTypes: filters.costTypes || [],
        difficulties: filters.difficulties || [],
        deadlineRange: filters.deadlineRange || 'all',
        sortBy,
        queryText: debouncedQuery,
        pageSize: 20,
        cursor: currentCursor,
      });
      setItems(result.items);
      setTotalCount(result.totalCount);
      setNextCursor(result.nextCursor);
      setHasMore(result.hasMore);
      setStatus('loaded');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'The listing service is unavailable. Try again later.');
      setStatus('error');
    }
  }, [category, filters, sortBy, debouncedQuery, currentCursor]);

  useEffect(() => {
    loadOpportunities();
  }, [loadOpportunities]);

  const handleFilterChange = (nextFilters) => {
    setCursorStack([null]);
    setFilters(nextFilters);
  };

  const handleCategoryChange = (nextCategory) => {
    setCursorStack([null]);
    setCategory(nextCategory);
  };

  // 3. Clear domain/track params too in clearFilters
  const clearFilters = () => {
    setCursorStack([null]);
    setFilters({ deadlineRange: 'all' });
    setCategory('');
    setQueryText('');
    setSortBy('deadline');
    if (
      searchParams.get('q') ||
      searchParams.get('category') ||
      searchParams.get('domain') ||
      searchParams.get('track')
    ) {
      setSearchParams({});
    }
  };

  const hasActiveFilters = Boolean(
    debouncedQuery.trim() ||
      category ||
      (filters.deadlineRange && filters.deadlineRange !== 'all') ||
      (filters.domainTags && filters.domainTags.length) ||
      (filters.locationTypes && filters.locationTypes.length) ||
      (filters.costTypes && filters.costTypes.length) ||
      (filters.difficulties && filters.difficulties.length),
  );

  const handleNextPage = () => {
    if (!hasMore || !nextCursor) return;
    setCursorStack((stack) => [...stack, nextCursor]);
  };

  const handlePreviousPage = () => {
    if (cursorStack.length <= 1) return;
    setCursorStack((stack) => stack.slice(0, -1));
  };

  return (
    <div className="page-section">
      <div className="page-heading">
        <div className="page-heading__copy">
          <span className="eyebrow">Directory</span>
          <h1>Opportunities</h1>
          <p>Internships, hackathons, CTFs, conferences and certifications for CS students. Only reviewed listings appear here.</p>
        </div>
        <Button as={Link} to="/submit-opportunity" variant="primary">
          <Plus size={17} aria-hidden="true" />Submit an opportunity
        </Button>
      </div>

      <form className="directory-search" onSubmit={(event) => event.preventDefault()}>
        <label className="sr-only" htmlFor="opportunity-search">Search by title or organizer</label>
        <input
          id="opportunity-search"
          placeholder="Search by title or organizer"
          value={queryText}
          onChange={(event) => {
            setCursorStack([null]);
            setQueryText(event.target.value);
          }}
        />
        <label className="sr-only" htmlFor="opportunity-sort">Sort opportunities</label>
        <select
          id="opportunity-sort"
          value={sortBy}
          onChange={(event) => {
            setCursorStack([null]);
            setSortBy(event.target.value);
          }}
        >
          <option value="deadline">Closing soonest</option>
          <option value="updated">Recently updated</option>
        </select>
        <Button type="submit" variant="primary"><Search size={17} aria-hidden="true" />Search</Button>
      </form>

      <div className="category-chips" aria-label="Filter by category">
        <button
          type="button"
          className={!category ? 'chip chip--active' : 'chip'}
          onClick={() => handleCategoryChange('')}
        >
          All
        </button>
        {CATEGORY_OPTIONS.map(({ value, label, tone }) => (
          <button
            type="button"
            key={value}
            className={`chip chip--${tone} ${category === value ? 'chip--active' : ''}`}
            onClick={() => handleCategoryChange(category === value ? '' : value)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="directory-layout">
        <div className="filters-desktop">
          <FiltersPanel filters={filters} onChange={handleFilterChange} onClear={clearFilters} />
        </div>

        <div className="results-column">
          <div className="section-row">
            <span className="eyebrow">
              Showing {items.length} of {totalCount} results
            </span>
            <Button
              variant="secondary"
              className="filters-toggle"
              aria-expanded={showFilters}
              onClick={() => setShowFilters(true)}
            >
              Filters
            </Button>
          </div>

          {showFilters && (
            <div className="drawer-backdrop">
              <div className="drawer-panel" role="dialog" aria-modal="true" aria-label="Opportunity filters">
                <div className="section-row">
                  <h2>Filters</h2>
                  <Button variant="quiet" onClick={() => setShowFilters(false)}>Close</Button>
                </div>
                <FiltersPanel filters={filters} onChange={handleFilterChange} onClear={clearFilters} />
              </div>
            </div>
          )}

          {status === 'error' ? (
            <ErrorState title="Listings could not be loaded">
              {errorMessage}
            </ErrorState>
          ) : status === 'loading' ? (
            <div className="card-grid" aria-label="Loading opportunities">
              {[1, 2, 3].map((item) => (
                <Card className="skeleton-card" key={item}>
                  <Skeleton />
                  <Skeleton />
                  <Skeleton />
                </Card>
              ))}
            </div>
          ) : items.length > 0 ? (
            <div className="card-grid">
              {items.map((item) => (
                <OpportunityCard key={item.id} opportunity={item} />
              ))}
            </div>
          ) : (
            <EmptyState
              title={hasActiveFilters ? 'No opportunities match your active filters' : 'No opportunities published yet'}
              action={
                hasActiveFilters ? (
                  <Button variant="yellow" onClick={clearFilters}>Clear filters</Button>
                ) : (
                  <Button as={Link} to="/submit-opportunity" variant="primary">Submit an opportunity</Button>
                )
              }
            >
              {hasActiveFilters
                ? 'Try removing a filter or searching a shorter keyword.'
                : 'Check back soon or submit a community event for review.'}
            </EmptyState>
          )}

          <div className="pagination">
            <Button variant="secondary" disabled={currentPage <= 1 || status === 'loading'} onClick={handlePreviousPage}>
              Previous
            </Button>
            <span className="eyebrow">Page {currentPage} / 20 per page</span>
            <Button variant="primary" disabled={!hasMore || status === 'loading'} onClick={handleNextPage}>
              Next
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
