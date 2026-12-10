import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BriefcaseBusiness, CodeXml, Flag, Gift, Mic, Plus, Search, ShieldCheck } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Checkbox, EmptyState, ErrorState, Input, Pill, Select, Skeleton } from '../components/ui.jsx';
import { CategoryPill, OpportunityCard, saveOpportunityWithFallback, StatTile } from '../components/domain.jsx';
import { getCountdown } from '../lib/countdown.ts';
import { careerPaths, opportunities, pendingOpportunities } from '../lib/placeholders/mock/mockData.ts';
import { placeholderSubmitOpportunity, placeholderSignIn, placeholderSaveAction } from '../lib/placeholders/placeholderActions.js';
import { filterOpportunities } from '../lib/filterOpportunities.ts';
import { createAccountSchema, opportunitySubmissionSchema, profileUpdateSchema, signInSchema } from '../lib/schemas.ts';
import { isFirebaseConfigured } from '../lib/firebase/client.ts';
import { USE_PLACEHOLDERS } from '../lib/placeholders/config.js';
import {
  createAccountWithEmail,
  mapAuthError,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  updateUserProfile,
} from '../lib/firebase/authService.ts';
import {
  fetchClosingSoonOpportunities,
  fetchOpportunityById,
  fetchPublishedOpportunities,
  submitOpportunity,
} from '../lib/firebase/opportunitiesService.ts';
import { subscribeToTrackerItems } from '../lib/firebase/trackerService.ts';
import { fetchCareerPaths, fetchRoadmapProgress } from '../lib/firebase/contentService.ts';
import { useApp } from '../contexts/AppContext.jsx';
import './discovery.css';

const categoryOptions = [
  { label: 'Internships', value: 'Internship', tone: 'cobalt', Icon: BriefcaseBusiness, note: 'Structured and company roles' },
  { label: 'Hackathons', value: 'Hackathon', tone: 'yellow', Icon: CodeXml, note: 'Build in a weekend' },
  { label: 'CTFs', value: 'CTF', tone: 'coral', Icon: Flag, note: 'Security challenges' },
  { label: 'Conferences', value: 'Conference', tone: 'teal', Icon: Mic, note: 'Talks and summits' },
  { label: 'Certifications', value: 'Certification', tone: 'violet', Icon: ShieldCheck, note: 'Exams and student perks' },
];

function PageIntro({ eyebrow, title, description, action }) {
  return (
    <div className="page-heading">
      <div className="page-heading__copy">
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function HomePage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const navigate = useNavigate();
  const { role, user, userProfile } = useApp();
  // Demo data is served while USE_PLACEHOLDERS is on, so gate the data UI on the
  // same flag the service layer uses rather than on Firebase config alone.
  const firebaseReady = isFirebaseConfigured() && !USE_PLACEHOLDERS;
  const [closingSoon, setClosingSoon] = useState(() =>
    firebaseReady ? [] : opportunities.filter((item) => item.id !== 'sample-perks').slice(0, 3),
  );
  const [closingLoading, setClosingLoading] = useState(firebaseReady);
  const [dashboardStats, setDashboardStats] = useState({
    savedCount: 8,
    urgentCount: 2,
    roadmapPercent: 40,
    roadmapDetail: 'Cybersecurity path',
    planningCount: 3,
  });

  useEffect(() => {
    if (!firebaseReady) return undefined;
    let active = true;
    setClosingLoading(true);
    fetchClosingSoonOpportunities(3)
      .then((items) => {
        if (active) setClosingSoon(items);
      })
      .catch(() => {
        if (active) setClosingSoon([]);
      })
      .finally(() => {
        if (active) setClosingLoading(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseReady]);

  useEffect(() => {
    if (!firebaseReady || !user) return undefined;
    let active = true;
    let trackerSnapshot = [];
    let roadmapPercent = 0;
    let roadmapDetail = 'Pick a target career';

    const syncStats = () => {
      if (!active) return;
      const visible = trackerSnapshot.filter((item) => item.participationStatus !== 'Not interested');
      const urgentCount = visible.filter((item) => {
        const countdown = getCountdown(item.opportunitySnapshot.deadline);
        return !countdown.expired && countdown.urgent;
      }).length;
      const planningCount = visible.filter((item) => item.participationStatus === 'Planning to apply').length;
      setDashboardStats({
        savedCount: visible.length,
        urgentCount,
        roadmapPercent,
        roadmapDetail,
        planningCount,
      });
    };

    const unsubscribe = subscribeToTrackerItems(user.uid, (items) => {
      trackerSnapshot = items;
      syncStats();
    });

    Promise.all([fetchRoadmapProgress(user.uid), fetchCareerPaths()])
      .then(([completedIds, paths]) => {
        if (!active || !paths.length) return;
        const targetPath =
          paths.find((path) => path.slug === userProfile?.targetCareerSlug) || paths[0];
        const stageIds = new Set(targetPath.stages.map((stage) => stage.stageId));
        const completedCount = completedIds.filter((id) => stageIds.has(id)).length;
        roadmapPercent = targetPath.stages.length
          ? Math.round((completedCount / targetPath.stages.length) * 100)
          : 0;
        roadmapDetail = `${targetPath.title} path`;
        syncStats();
      })
      .catch(() => {});

    return () => {
      active = false;
      unsubscribe();
    };
  }, [firebaseReady, user, userProfile?.targetCareerSlug]);

  const handleSearch = (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (category) params.set('category', category);
    navigate(`/opportunities?${params.toString()}`);
  };

  return (
    <div className="page-section home-page">
      <section className="home-hero">
        <div className="home-hero__copy">
          <Pill tone="teal">For Malaysian CS students</Pill>
          <h1>Every CS opportunity.<br /><span>One deadline list.</span></h1>
          <p>Find internships, hackathons, CTFs, conferences and certifications in one place. Save what you like, set a reminder, and ask the AI assistant what to learn next.</p>
          <form className="home-search" onSubmit={handleSearch}>
            <label className="sr-only" htmlFor="home-search">Search opportunities</label>
            <input id="home-search" placeholder="Search hackathons, CTFs, internships" value={query} onChange={(event) => setQuery(event.target.value)} />
            <label className="sr-only" htmlFor="home-category">Choose category</label>
            <select id="home-category" value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">All categories</option>
              {categoryOptions.map(({ value }) => <option key={value}>{value}</option>)}
            </select>
            <Button type="submit" variant="primary"><Search size={17} />Search</Button>
          </form>
          <div className="home-quick-browse">
            <span className="eyebrow">Quick browse</span>
            {categoryOptions.map((item) => <Link key={item.value} to={`/opportunities?category=${encodeURIComponent(item.value)}`}><Pill tone={item.tone}>{item.label}</Pill></Link>)}
          </div>
        </div>
        <aside className="home-hero__next">
          <div className="section-row"><span className="eyebrow">Next up</span><span className="sample-note">{firebaseReady ? 'Live deadlines' : 'Sample data'}</span></div>
          {closingLoading ? (
            <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card>
          ) : closingSoon.length ? (
            closingSoon.map((item) => (
              <Link to={`/opportunities/${item.id}`} className="next-card" key={item.id}>
                <div><CategoryPill category={item.category} /><span className="eyebrow">{getCountdown(item.deadline).label}</span></div>
                <h2>{item.title}</h2><p>{item.organizer}</p>
              </Link>
            ))
          ) : (
            <EmptyState title="No upcoming listings yet">Seed or publish opportunities to display upcoming deadlines.</EmptyState>
          )}
        </aside>
      </section>

      {role !== 'Guest' && (
        <section className="section-block">
          <PageIntro eyebrow={user ? 'Your space' : 'Your space / sample dashboard'} title="Good to see you again" description="Your saved items, next deadlines, and roadmap progress in one place." />
          <div className="card-grid home-stats">
            <StatTile label="Saved items" value={String(dashboardStats.savedCount).padStart(2, '0')} detail="Across your tracker" />
            <StatTile label="Closing in 5 days" value={String(dashboardStats.urgentCount).padStart(2, '0')} tone="coral" detail="Review your next steps" />
            <StatTile label="Roadmap progress" value={`${dashboardStats.roadmapPercent}%`} tone="lime" detail={dashboardStats.roadmapDetail} />
            <StatTile label="Planning to apply" value={String(dashboardStats.planningCount).padStart(2, '0')} tone="yellow" detail="Keep your notes close" />
          </div>
        </section>
      )}

      <section className="section-block">
        <div className="section-row"><h2>Browse by category</h2><Button as={Link} to="/opportunities" variant="secondary">All opportunities <ArrowRight size={16} /></Button></div>
        <div className="category-grid">
          {categoryOptions.map(({ label, value, tone, Icon, note }) => (
            <Link className={`category-tile category-tile--${tone}`} to={`/opportunities?category=${encodeURIComponent(value)}`} key={value}>
              <Icon size={24} aria-hidden="true" /><strong>{label}</strong><span>{note}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="section-block">
        <div className="section-row"><div><h2>Closing soon</h2><span className="sample-note">Sample listings for layout only</span></div><Button as={Link} to="/opportunities" variant="secondary">See all <ArrowRight size={16} /></Button></div>
        <div className="card-grid">{closingSoon.map((item) => <OpportunityCard opportunity={item} key={item.id} />)}</div>
      </section>

      <section className="section-block">
        <h2>Four tools in one workspace</h2>
        <div className="tool-grid">
          <Link to="/opportunities" className="tool-tile tool-tile--cobalt"><BriefcaseBusiness /><strong>Discover and Track</strong><span>Filter listings, save them, and watch the countdown.</span><span className="tool-tile__open">Open <ArrowRight size={15} /></span></Link>
          <Link to="/pathways" className="tool-tile tool-tile--violet"><CodeXml /><strong>Pathways and Learning</strong><span>Six career roadmaps with courses, certs and project ideas.</span><span className="tool-tile__open">Open <ArrowRight size={15} /></span></Link>
          <Link to="/assistant" className="tool-tile tool-tile--lime"><Gift /><strong>AI Career Assistant</strong><span>Ask what to learn first, based on your interests.</span><span className="tool-tile__open">Open <ArrowRight size={15} /></span></Link>
          <Link to="/news" className="tool-tile tool-tile--teal"><Mic /><strong>News and Open Source</strong><span>Tech news and beginner-friendly repositories.</span><span className="tool-tile__open">Open <ArrowRight size={15} /></span></Link>
        </div>
      </section>

      <section className="home-cta">
        <div><h2>Running a club event or hiring interns?</h2><p>Submit it for review. An admin checks every listing before students see it.</p></div>
        <Button as={Link} to="/submit-opportunity" variant="primary"><Plus size={17} />Submit an opportunity</Button>
      </section>
    </div>
  );
}

function FiltersPanel({ filters, onChange, onClear }) {
  const groups = [
    { title: 'Domain', key: 'domainTags', options: ['Web', 'AI', 'Cybersecurity', 'Data', 'Cloud'] },
    { title: 'Location type', key: 'locationTypes', options: ['On-Site', 'Hybrid', 'Remote'] },
    { title: 'Cost', key: 'costTypes', options: ['Free', 'Paid'] },
    { title: 'Difficulty', key: 'difficulties', options: ['Beginner', 'Intermediate', 'Advanced'] },
  ];
  const toggle = (key, value, checked) => {
    const set = new Set(filters[key] || []);
    checked ? set.add(value) : set.delete(value);
    onChange({ ...filters, [key]: [...set] });
  };
  return (
    <aside className="filters-panel">
      <div className="section-row"><h2>Filters</h2><Button variant="quiet" onClick={onClear}>Clear</Button></div>
      {groups.map((group) => (
        <fieldset key={group.key}>
          <legend>{group.title}</legend>
          {group.options.map((option) => (
            <Checkbox key={option} label={option} checked={(filters[group.key] || []).includes(option)} onChange={(event) => toggle(group.key, option, event.target.checked)} />
          ))}
        </fieldset>
      ))}
    </aside>
  );
}

export function OpportunitiesPage() {
  const search = new URLSearchParams(window.location.search);
  const firebaseReady = isFirebaseConfigured() && !USE_PLACEHOLDERS;
  const [query, setQuery] = useState(search.get('q') || '');
  const [debouncedQuery, setDebouncedQuery] = useState(search.get('q') || '');
  const [category, setCategory] = useState(search.get('category') || '');
  const [sortBy, setSortBy] = useState('deadline');
  const [filters, setFilters] = useState({});
  const [showFilters, setShowFilters] = useState(false);
  const [previewState, setPreviewState] = useState(firebaseReady ? 'loading' : 'loaded');
  const [items, setItems] = useState(() => (firebaseReady ? [] : opportunities));
  const [pageNumber, setPageNumber] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const cursorStackRef = useRef([null]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const loadPage = useCallback(
    async (targetPage) => {
      if (!firebaseReady) return;
      setPreviewState('loading');
      try {
        const cursor = cursorStackRef.current[targetPage - 1] ?? null;
        const result = await fetchPublishedOpportunities({
          pageSize: 20,
          cursor,
          sortBy,
        });
        setItems(result.items);
        setHasMore(result.hasMore);
        setPageNumber(targetPage);
        if (result.cursor) {
          cursorStackRef.current[targetPage] = result.cursor;
        }
        setPreviewState(result.items.length ? 'loaded' : 'empty');
      } catch (error) {
        console.error('[opportunities] Failed to load published page', error);
        setPreviewState('error');
      }
    },
    [firebaseReady, sortBy],
  );

  useEffect(() => {
    if (!firebaseReady) return;
    cursorStackRef.current = [null];
    loadPage(1);
  }, [firebaseReady, sortBy, loadPage]);

  const filtered = useMemo(
    () => filterOpportunities(items, { ...filters, query: debouncedQuery, category }),
    [items, filters, debouncedQuery, category],
  );
  const clear = () => {
    setFilters({});
    setCategory('');
    setQuery('');
    setDebouncedQuery('');
  };

  return (
    <div className="page-section">
      <PageIntro eyebrow="Directory" title="Opportunities" description="Internships, hackathons, CTFs, conferences and certifications for CS students. Only reviewed listings appear here." action={<Button as={Link} to="/submit-opportunity" variant="primary"><Plus size={17} />Submit an opportunity</Button>} />
      <form className="directory-search" onSubmit={(event) => event.preventDefault()}>
        <label className="sr-only" htmlFor="opportunity-search">Search by title or organizer</label>
        <input id="opportunity-search" placeholder="Search by title or organizer" value={query} onChange={(event) => setQuery(event.target.value)} />
        <label className="sr-only" htmlFor="opportunity-sort">Sort opportunities</label>
        <select id="opportunity-sort" value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
          <option value="deadline">Closing soonest</option>
          <option value="updatedAt">Recently updated</option>
        </select>
        <Button type="submit" variant="primary"><Search size={17} />Search</Button>
      </form>
      <div className="category-chips" aria-label="Filter by category">
        <button type="button" className={!category ? 'chip chip--active' : 'chip'} onClick={() => setCategory('')}>All</button>
        {categoryOptions.map(({ value, label, tone }) => <button type="button" key={value} className={`chip chip--${tone} ${category === value ? 'chip--active' : ''}`} onClick={() => setCategory(category === value ? '' : value)}>{label}</button>)}
      </div>
      <div className="directory-layout">
        <div className="filters-desktop"><FiltersPanel filters={filters} onChange={setFilters} onClear={clear} /></div>
        <div className="results-column">
          <div className="section-row"><span className="eyebrow">Showing {filtered.length} of {items.length} results</span><Button variant="secondary" className="filters-toggle" aria-expanded={showFilters} onClick={() => setShowFilters(true)}>Filters</Button><span className="sample-note">{firebaseReady ? 'Published opportunities' : 'Sample listings for layout only'}</span></div>
          {showFilters && <div className="drawer-backdrop"><div className="drawer-panel" role="dialog" aria-modal="true" aria-label="Opportunity filters"><div className="section-row"><h2>Filters</h2><Button variant="quiet" onClick={() => setShowFilters(false)}>Close</Button></div><FiltersPanel filters={filters} onChange={setFilters} onClear={clear} /></div></div>}
          {previewState === 'error' ? <ErrorState title="Listings could not be loaded">Could not load opportunities from the directory. Try again later.</ErrorState> :
            previewState === 'loading' ? <div className="card-grid">{[1, 2, 3].map((item) => <Card className="skeleton-card" key={item}><Skeleton /><Skeleton /><Skeleton /></Card>)}</div> :
              previewState === 'empty' ? <EmptyState title="No opportunities published yet" action={<Button variant="yellow" onClick={clear}>Clear filters</Button>}>Check back soon or submit a community event for review.</EmptyState> :
                filtered.length ? <div className="card-grid">{filtered.map((item) => <OpportunityCard key={item.id} opportunity={item} />)}</div> :
                <EmptyState title="No opportunities match your active filters" action={<Button variant="yellow" onClick={clear}>Clear filters</Button>}>Try removing a filter or searching a shorter keyword.</EmptyState>}
          {!firebaseReady && (
            <div className="list-state-controls" aria-label="List state previews">
              <span className="eyebrow">State previews</span>
              {['loaded', 'loading', 'empty', 'error'].map((state) => <button type="button" key={state} className={previewState === state ? 'state-chip state-chip--active' : 'state-chip'} onClick={() => setPreviewState(state)}>{state}</button>)}
            </div>
          )}
          <div className="pagination">
            <Button variant="secondary" disabled={!firebaseReady || pageNumber <= 1 || previewState === 'loading'} onClick={() => loadPage(pageNumber - 1)}>Previous</Button>
            <span className="eyebrow">Page {pageNumber} / 20 per page</span>
            <Button variant="primary" disabled={!firebaseReady || !hasMore || previewState === 'loading'} onClick={() => loadPage(pageNumber + 1)}>Next</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function OpportunityDetailPage() {
  const { id } = useParams();
  const { notify, role, user } = useApp();
  const firebaseReady = isFirebaseConfigured() && !USE_PLACEHOLDERS;
  const [opportunity, setOpportunity] = useState(() =>
    firebaseReady ? null : opportunities.find((item) => item.id === id) || opportunities[0],
  );
  const [loading, setLoading] = useState(firebaseReady);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!firebaseReady || !id) return undefined;
    let active = true;
    setLoading(true);
    setError(false);
    fetchOpportunityById(id)
      .then((docItem) => {
        if (active) setOpportunity(docItem);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseReady, id]);

  if (loading) {
    return (
      <div className="page-section">
        <span className="eyebrow">Opportunity details</span>
        <h1>Loading opportunity</h1>
        <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-section">
        <ErrorState title="Opportunity unavailable">Could not load this listing right now.</ErrorState>
      </div>
    );
  }

  if (!opportunity) {
    return (
      <div className="page-section">
        <EmptyState title="Opportunity not found" action={<Button as={Link} to="/opportunities" variant="primary">Browse opportunities</Button>} />
      </div>
    );
  }

  const handleSave = () => saveOpportunityWithFallback({ user, role, opportunity, notify });
  return (
    <div className="page-section">
      <PageIntro eyebrow="Opportunity details" title={opportunity.title} description={opportunity.description} action={<CategoryPill category={opportunity.category} />} />
      <div className="detail-layout">
        <article className="detail-reading reading-surface">
          <span className="sample-note">{firebaseReady ? `Source: ${opportunity.sourceType}` : 'Sample listing / Example organizer'}</span>
          <h2>What to know</h2><p>{opportunity.description}</p>
          <h2>Who this is for</h2><p>{opportunity.difficulty} participants interested in {opportunity.domainTag.toLowerCase()}.</p>
          <h2>Organizer</h2><p>{opportunity.organizer}</p>
        </article>
        <aside className="detail-action">
          <span className="eyebrow">Deadline</span>
          <h2><CountdownLabel deadline={opportunity.deadline} /></h2>
          <p>{opportunity.locationDetail} / {opportunity.locationType}</p>
          <p>{opportunity.costType} / {opportunity.difficulty}</p>
          <Button variant="primary" onClick={handleSave}>Save to tracker</Button>
          <a className="official-link" href={opportunity.externalUrl} target="_blank" rel="noopener noreferrer">Open official page <ArrowRight size={16} /></a>
        </aside>
      </div>
    </div>
  );
}

function CountdownLabel({ deadline }) {
  const days = Math.ceil((deadline.seconds * 1000 - Date.now()) / 86_400_000);
  return days < 0 ? 'Expired' : `D-${String(days).padStart(2, '0')}`;
}

const interestOptions = ['React', 'Python', 'Cybersecurity', 'Cloud', 'Data', 'AI'];

function extractZodFieldErrors(error) {
  return Object.fromEntries(error.issues.map((issue) => [issue.path[0], issue.message]));
}

export function AuthPage({ create = false }) {
  const navigate = useNavigate();
  const { isAuthenticated, user, userProfile, setSession, setUserProfile, notify } = useApp();
  const [creating, setCreating] = useState(create);
  const [selected, setSelected] = useState(['Python', 'Cybersecurity']);
  const [targetCareerSlug, setTargetCareerSlug] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [savingPreferences, setSavingPreferences] = useState(false);

  useEffect(() => {
    setCreating(create);
    setAuthError('');
    setFieldErrors({});
  }, [create]);

  useEffect(() => {
    if (!userProfile) return;
    if (userProfile.interestTags?.length) setSelected(userProfile.interestTags);
    if (userProfile.targetCareerSlug) setTargetCareerSlug(userProfile.targetCareerSlug);
  }, [userProfile]);

  const switchMode = (nextCreating) => {
    setCreating(nextCreating);
    setAuthError('');
    setFieldErrors({});
  };

  const toggleInterest = (interest) => {
    setSelected((current) =>
      current.includes(interest) ? current.filter((value) => value !== interest) : [...current, interest],
    );
  };

  const handleAuth = async (event) => {
    event.preventDefault();
    const schema = creating ? createAccountSchema : signInSchema;
    const validation = schema.safeParse({ email, password, fullName });
    if (!validation.success) {
      setFieldErrors(extractZodFieldErrors(validation.error));
      return;
    }

    setFieldErrors({});
    setAuthError('');

    if (!isFirebaseConfigured()) {
      const result = await placeholderSignIn();
      notify(result.message);
      return;
    }

    setSubmitting(true);
    try {
      const session = creating
        ? await createAccountWithEmail({
            email: validation.data.email,
            password: validation.data.password,
            fullName: validation.data.fullName,
            interestTags: selected,
            targetCareerSlug,
            keepSignedIn,
          })
        : await signInWithEmail({
            email: validation.data.email,
            password: validation.data.password,
            keepSignedIn,
          });
      setSession(session.user, session.profile);
      notify(creating ? 'Account created. Welcome to CS CareerPrep!' : 'Signed in successfully', 'success');
      navigate('/tracker');
    } catch (error) {
      setAuthError(mapAuthError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    if (!isFirebaseConfigured()) {
      const result = await placeholderSignIn();
      notify(result.message);
      return;
    }

    setSubmitting(true);
    try {
      const session = await signInWithGoogle({
        keepSignedIn,
        interestTags: selected,
        targetCareerSlug,
      });
      setSession(session.user, session.profile);
      notify('Signed in with Google', 'success');
      navigate('/tracker');
    } catch (error) {
      setAuthError(mapAuthError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (event) => {
    event.preventDefault();
    const emailValidation = signInSchema.shape.email.safeParse(email);
    if (!emailValidation.success) {
      setFieldErrors({ email: 'Enter your email address first to reset your password.' });
      return;
    }

    setFieldErrors({});
    setAuthError('');

    if (!isFirebaseConfigured()) {
      notify('Password reset is not connected yet');
      return;
    }

    setResetSending(true);
    try {
      await sendPasswordReset(emailValidation.data);
      notify('Password reset email sent. Check your inbox.', 'success');
    } catch (error) {
      setAuthError(mapAuthError(error));
    } finally {
      setResetSending(false);
    }
  };

  const handleSavePreferences = async () => {
    if (!isAuthenticated || !user || !isFirebaseConfigured()) {
      notify('Interests selected. Create an account or sign in to save them.', 'info');
      return;
    }

    setSavingPreferences(true);
    try {
      const updated = await updateUserProfile(user.uid, {
        fullName: userProfile?.fullName || user.displayName || 'Student',
        interestTags: selected,
        targetCareerSlug,
      });
      if (updated) setUserProfile(updated);
      notify('Preferences saved', 'success');
      navigate('/tracker');
    } catch (error) {
      notify(mapAuthError(error), 'error');
    } finally {
      setSavingPreferences(false);
    }
  };

  return (
    <div className="page-section">
      <span className="eyebrow">Module 3 / Account access</span>
      <h1>{creating ? 'Create your account' : 'Sign in to track every deadline'}</h1>
      <div className="auth-layout">
        <Card className="auth-card">
          <div className="auth-tabs" role="tablist" aria-label="Account action">
            <button type="button" role="tab" aria-selected={!creating} className={!creating ? 'auth-tab auth-tab--active' : 'auth-tab'} onClick={() => switchMode(false)}>Sign in</button>
            <button type="button" role="tab" aria-selected={creating} className={creating ? 'auth-tab auth-tab--active' : 'auth-tab'} onClick={() => switchMode(true)}>Create account</button>
          </div>
          <form className="form-stack" onSubmit={handleAuth} noValidate>
            <Input label="Email" id="auth-email" type="email" placeholder="you@student.usm.my" value={email} onChange={(event) => setEmail(event.target.value)} error={fieldErrors.email} required />
            {creating && <Input label="Full name" id="auth-name" placeholder="Your name" value={fullName} onChange={(event) => setFullName(event.target.value)} error={fieldErrors.fullName} required />}
            <Input label="Password" id="auth-password" type="password" placeholder="At least 8 characters" value={password} onChange={(event) => setPassword(event.target.value)} error={fieldErrors.password} minLength={8} required />
            {!creating && (
              <div className="auth-inline">
                <Checkbox label="Keep me signed in" checked={keepSignedIn} onChange={(event) => setKeepSignedIn(event.target.checked)} />
                <a href="#forgot" aria-disabled={resetSending || undefined} onClick={handleForgotPassword}>
                  {resetSending ? 'Sending...' : 'Forgot password?'}
                </a>
              </div>
            )}
            <Button type="submit" variant="primary" loading={submitting}>{creating ? 'Create account' : 'Sign in'} <ArrowRight size={17} /></Button>
          </form>
          <div className="or-divider"><span>or</span></div>
          <Button variant="secondary" className="full-width" loading={submitting} onClick={handleGoogleSignIn}>Continue with Google</Button>
          {authError && (
            <div className="auth-error" role="alert">
              <p>{authError}</p>
            </div>
          )}
        </Card>
        <Card className="interest-card">
          <div className="section-row"><Pill tone="lime">Step 2 of 2</Pill><span className="sample-note">{isAuthenticated ? 'Saved to profile' : 'Included on sign up'}</span></div>
          <h2>What do you want to get into?</h2>
          <p>Pick your interests. The dashboard and AI assistant use them to suggest what to look at first.</p>
          <div className="interest-chips">{interestOptions.map((interest, index) => <button type="button" key={interest} onClick={() => toggleInterest(interest)} className={`interest-chip interest-chip--${['cobalt', 'yellow', 'coral', 'teal', 'violet', 'lime'][index]} ${selected.includes(interest) ? 'interest-chip--selected' : ''}`} aria-pressed={selected.includes(interest)}>{interest}</button>)}</div>
          <Select label="Target career (optional)" value={targetCareerSlug} onChange={(event) => setTargetCareerSlug(event.target.value)}>
            <option value="">Not sure yet</option>
            {careerPaths.map((path) => <option key={path.slug} value={path.slug}>{path.title}</option>)}
          </Select>
          <div className="interest-actions">
            <Button variant="lime" loading={savingPreferences} onClick={handleSavePreferences}>Save and continue <ArrowRight size={17} /></Button>
            <Button variant="secondary" onClick={() => navigate(isAuthenticated ? '/tracker' : '/opportunities')}>Skip for now</Button>
          </div>
          <hr className="divider" /><p className="muted"><ShieldCheck size={18} aria-hidden="true" /> Your tracker and notes are private to your account.</p>
        </Card>
      </div>
    </div>
  );
}

export function SubmitOpportunityPage() {
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { notify, user } = useApp();
  const firebaseReady = isFirebaseConfigured() && !USE_PLACEHOLDERS;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    const validation = opportunitySubmissionSchema.safeParse(values);
    if (!validation.success) {
      setErrors(Object.fromEntries(validation.error.issues.map((issue) => [issue.path[0], issue.message])));
      setSubmitted(false);
      return;
    }

    setErrors({});
    if (user && firebaseReady) {
      setSubmitting(true);
      try {
        await submitOpportunity(validation.data, user.uid);
        setSubmitted(true);
        form.reset();
        notify('Submitted for moderator review', 'success');
      } catch (error) {
        notify(mapAuthError(error), 'error');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const result = await placeholderSubmitOpportunity(validation.data);
    setSubmitted(true);
    notify(`Sample submission status: ${result.status}`, 'success');
  };

  return (
    <div className="page-section">
      <PageIntro eyebrow="Organizer submission" title="Submit an opportunity" description="A reviewer checks every submission before students can discover it." />
      <Card className="submission-card">
        <form className="form-grid" onSubmit={handleSubmit} noValidate>
          <Input label="Opportunity title" name="title" error={errors.title} required />
          <Input label="Organizer" name="organizer" error={errors.organizer} required placeholder="Example Tech Club" />
          <Select label="Category" name="category" defaultValue="" aria-invalid={Boolean(errors.category)}><option value="" disabled>Select category</option>{categoryOptions.map(({ value }) => <option key={value}>{value}</option>)}</Select>
          {errors.category && <span className="field__error">{errors.category}</span>}
          <Input label="Domain" name="domainTag" error={errors.domainTag} placeholder="Web, AI, Cybersecurity..." required />
          <Select label="Location type" name="locationType" defaultValue="Remote"><option>On-Site</option><option>Hybrid</option><option>Remote</option></Select>
          <Input label="Location detail" name="locationDetail" error={errors.locationDetail} placeholder="Penang or Online" required />
          <Select label="Cost" name="costType" defaultValue="Free"><option>Free</option><option>Paid</option></Select>
          <Select label="Difficulty" name="difficulty" defaultValue="Beginner"><option>Beginner</option><option>Intermediate</option><option>Advanced</option></Select>
          <Input label="Deadline" name="deadline" type="date" error={errors.deadline} required />
          <Input label="Official URL" name="externalUrl" type="url" error={errors.externalUrl} placeholder="https://example.com/event" required />
          <label className="field field--wide"><span className="field__label">Description</span><textarea className="field__control" name="description" rows="5" required aria-invalid={Boolean(errors.description)} />{errors.description && <span className="field__error">{errors.description}</span>}</label>
          <div className="submission-status"><Pill tone={submitted ? 'lime' : 'yellow'}>{submitted ? 'pending_review' : 'Status preview: pending_review'}</Pill><p>{user && firebaseReady ? 'Your submission enters the admin review queue.' : 'Sample-only form. No submission leaves this browser.'}</p></div>
          <Button type="submit" variant="primary" loading={submitting}>Submit for review <ArrowRight size={17} /></Button>
        </form>
      </Card>
    </div>
  );
}

export function ProfilePage() {
  const { user, userProfile, setUserProfile, notify } = useApp();
  const [fullName, setFullName] = useState(userProfile?.fullName || user?.displayName || 'Sample Student');
  const [selected, setSelected] = useState(
    userProfile?.interestTags?.length ? userProfile.interestTags : ['React', 'Python', 'Cybersecurity'],
  );
  const [targetCareerSlug, setTargetCareerSlug] = useState(userProfile?.targetCareerSlug || 'cybersecurity');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user && !userProfile) return;
    setFullName(userProfile?.fullName || user?.displayName || '');
    setSelected(userProfile?.interestTags ?? []);
    setTargetCareerSlug(userProfile?.targetCareerSlug ?? '');
  }, [user, userProfile]);

  const toggle = (value) =>
    setSelected((current) => (current.includes(value) ? current.filter((item) => item !== value) : [...current, value]));

  const handleSave = async (event) => {
    event.preventDefault();
    const validation = profileUpdateSchema.safeParse({
      fullName,
      interestTags: selected,
      targetCareerSlug,
    });
    if (!validation.success) {
      setErrors(extractZodFieldErrors(validation.error));
      return;
    }

    setErrors({});
    if (user && isFirebaseConfigured()) {
      setSaving(true);
      try {
        const updated = await updateUserProfile(user.uid, validation.data);
        if (updated) setUserProfile(updated);
        notify('Profile saved', 'success');
      } catch (error) {
        notify(mapAuthError(error), 'error');
      } finally {
        setSaving(false);
      }
      return;
    }

    await placeholderSaveAction('save-profile', validation.data);
    notify('Profile saved to this preview', 'success');
  };

  const email = userProfile?.email || user?.email || 'student@example.test';

  return (
    <div className="page-section">
      <PageIntro eyebrow="Your profile" title="Interests and target career" description="These preferences personalize the dashboard and AI assistant." />
      <Card className="profile-card">
        <form className="form-stack" onSubmit={handleSave} noValidate>
          <Input label="Full name" id="profile-full-name" value={fullName} onChange={(event) => setFullName(event.target.value)} error={errors.fullName} required />
          <Input label="Email" id="profile-email" value={email} readOnly />
          <h2>Your interests</h2>
          <div className="interest-chips">{interestOptions.map((value) => <button type="button" className={selected.includes(value) ? 'interest-chip interest-chip--selected' : 'interest-chip'} aria-pressed={selected.includes(value)} key={value} onClick={() => toggle(value)}>{value}</button>)}</div>
          <Select label="Target career" id="profile-target-career" value={targetCareerSlug} onChange={(event) => setTargetCareerSlug(event.target.value)}>
            <option value="">Not sure yet</option>
            {careerPaths.map((path) => <option key={path.slug} value={path.slug}>{path.title}</option>)}
          </Select>
          <Button type="submit" variant="primary" loading={saving}>Save changes</Button>
        </form>
      </Card>
    </div>
  );
}

export function SubmissionQueuePreview() {
  return pendingOpportunities.map((item) => <div key={item.id}>{item.title}</div>);
}
