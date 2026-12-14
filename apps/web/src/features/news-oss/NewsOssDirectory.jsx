import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, GitBranch, Newspaper, RefreshCw, Search } from 'lucide-react';
import { Button, Card, EmptyState, ErrorState, Pill, Select, Skeleton } from '../../components/ui.jsx';
import { useDebouncedValue } from '../opportunities/useDebouncedValue.js';
import { fetchPublishedNewsAndOss } from './newsOssService.js';

const TECH_TAGS = ['All', 'AI', 'Cybersecurity', 'Cloud', 'Web', 'Data'];
const REPO_LANGUAGES = ['Python', 'TypeScript', 'JavaScript', 'Go', 'Rust'];
const DIFFICULTY_FILTERS = ['All', 'Good First Issue', 'Docs', 'Tests'];

function getTagTone(tag) {
  if (tag === 'AI') return 'lime';
  if (tag === 'Cybersecurity') return 'coral';
  if (tag === 'Cloud') return 'cobalt';
  if (tag === 'Data') return 'violet';
  return 'teal';
}

function formatPublishedDate(publishedAt) {
  const seconds = publishedAt?.seconds;
  if (typeof seconds !== 'number') return 'Recent';
  return new Date(seconds * 1000).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function NewsOssCard({ item }) {
  const isOss = item.entryType === 'oss';
  const primaryTag = item.techTags?.[0] || 'CS';

  return (
    <article className="news-card">
      <div className="section-row">
        <div className="news-tags">
          {isOss && item.repoLanguage && <Pill tone="teal">{item.repoLanguage}</Pill>}
          <Pill tone={getTagTone(primaryTag)}>{primaryTag}</Pill>
        </div>
        <span className="eyebrow">{formatPublishedDate(item.publishedAt)}</span>
      </div>
      {isOss && item.difficultyTag && (
        <div className="news-tags">
          <Pill tone="lime">{item.difficultyTag}</Pill>
        </div>
      )}
      <h2>{item.title}</h2>
      <p>{item.summary}</p>
      <a
        className="nb-button nb-button--secondary"
        href={item.externalUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        {isOss ? 'Open repository' : 'Read at source'} <ArrowRight size={16} aria-hidden="true" />
      </a>
    </article>
  );
}

export function NewsOssDirectory() {
  const [searchInput, setSearchInput] = useState('');
  const debouncedQuery = useDebouncedValue(searchInput, 300);
  const [language, setLanguage] = useState('');
  const [activeTag, setActiveTag] = useState('All');
  const [difficultyTag, setDifficultyTag] = useState('All');
  const [newsItems, setNewsItems] = useState([]);
  const [ossItems, setOssItems] = useState([]);
  const [availableLanguages, setAvailableLanguages] = useState(REPO_LANGUAGES);
  const [loadState, setLoadState] = useState('loading');
  const [errorMessage, setErrorMessage] = useState('');

  const loadDirectory = useCallback(async () => {
    setLoadState('loading');
    setErrorMessage('');
    try {
      const result = await fetchPublishedNewsAndOss({
        queryText: debouncedQuery,
        repoLanguage: language,
        techTag: activeTag,
        difficultyTag,
      });
      setNewsItems(result.news);
      setOssItems(result.oss);
      if (Array.isArray(result.availableLanguages) && result.availableLanguages.length > 0) {
        setAvailableLanguages(result.availableLanguages);
      }
      setLoadState('loaded');
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load tech news and repositories.',
      );
      setLoadState('error');
    }
  }, [debouncedQuery, language, activeTag, difficultyTag]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const clearAllFilters = () => {
    setSearchInput('');
    setLanguage('');
    setActiveTag('All');
    setDifficultyTag('All');
  };

  return (
    <div className="page-section">
      <div className="page-heading">
        <div className="page-heading__copy">
          <span className="eyebrow">Module 2 / News and open source</span>
          <h1>Keep up. Start contributing.</h1>
          <p>
            Curated Computer Science and AI engineering updates alongside beginner-friendly open-source repositories.
          </p>
        </div>
      </div>

      <form className="news-search" onSubmit={(event) => event.preventDefault()}>
        <label className="sr-only" htmlFor="news-oss-search">
          Search news or repositories
        </label>
        <input
          id="news-oss-search"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder="Search news, topics, or GitHub repositories"
        />
        <Select
          label="Repository language"
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
        >
          <option value="">All languages</option>
          {availableLanguages.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </Select>
        <Button type="button" variant="secondary" onClick={clearAllFilters}>
          <Search size={17} aria-hidden="true" />
          Reset
        </Button>
      </form>

      <div className="news-columns">
        <section className="section-block" aria-label="Tech news">
          <div className="section-row">
            <h2>
              <Newspaper size={23} aria-hidden="true" />
              Tech news
            </h2>
            <Pill>{newsItems.length} articles</Pill>
          </div>
          <div className="news-tags" role="group" aria-label="Filter by tech topic">
            {TECH_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                className={tag === activeTag ? 'chip chip--active' : 'chip'}
                onClick={() => setActiveTag(tag)}
              >
                {tag}
              </button>
            ))}
          </div>

          {loadState === 'error' ? (
            <ErrorState
              title="News unavailable"
              action={
                <Button variant="primary" onClick={loadDirectory}>
                  <RefreshCw size={15} aria-hidden="true" />
                  Retry
                </Button>
              }
            >
              {errorMessage}
            </ErrorState>
          ) : loadState === 'loading' ? (
            <Card className="skeleton-card">
              <Skeleton />
              <Skeleton />
              <Skeleton />
            </Card>
          ) : newsItems.length > 0 ? (
            newsItems.map((item) => <NewsOssCard item={item} key={item.id || item.title} />)
          ) : (
            <EmptyState
              title="No news items match"
              action={
                <Button variant="secondary" onClick={clearAllFilters}>
                  Clear filters
                </Button>
              }
            >
              Clear your search query or choose a different tech topic.
            </EmptyState>
          )}
        </section>

        <section className="section-block" aria-label="Beginner open source">
          <div className="section-row">
            <h2>
              <GitBranch size={23} aria-hidden="true" />
              Beginner open source
            </h2>
            <Pill tone="teal">{ossItems.length} repos</Pill>
          </div>
          <div className="news-tags" role="group" aria-label="Filter by issue label">
            {DIFFICULTY_FILTERS.map((label) => (
              <button
                key={label}
                type="button"
                className={label === difficultyTag ? 'chip chip--active' : 'chip'}
                onClick={() => setDifficultyTag(label)}
              >
                {label}
              </button>
            ))}
          </div>

          {loadState === 'error' ? (
            <ErrorState
              title="Repositories unavailable"
              action={
                <Button variant="primary" onClick={loadDirectory}>
                  <RefreshCw size={15} aria-hidden="true" />
                  Retry
                </Button>
              }
            >
              {errorMessage}
            </ErrorState>
          ) : loadState === 'loading' ? (
            <Card className="skeleton-card">
              <Skeleton />
              <Skeleton />
              <Skeleton />
            </Card>
          ) : ossItems.length > 0 ? (
            ossItems.map((item) => <NewsOssCard item={item} key={item.id || item.title} />)
          ) : (
            <EmptyState
              title="No repositories match"
              action={
                <Button variant="secondary" onClick={clearAllFilters}>
                  Clear filters
                </Button>
              }
            >
              Change the selected programming language, issue label, or topic tag.
            </EmptyState>
          )}
        </section>
      </div>
    </div>
  );
}
