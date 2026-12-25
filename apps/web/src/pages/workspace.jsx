import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Check, Route, X } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Button, Card, EmptyState, ErrorState, Pill, ProgressBar, Select, Skeleton } from '../components/ui.jsx';
import { CategoryPill, CountdownBadge, StatTile } from '../components/domain.jsx';
import { getCountdown } from '../lib/countdown.ts';
import { fromTimestamp } from '../lib/dates.ts';
import { isFirebaseConfigured } from '../lib/firebase/client.ts';
import { USE_PLACEHOLDERS } from '../lib/placeholders/config.js';
import { mapAuthError, updateUserProfile } from '../lib/firebase/authService.ts';
import {
  fetchCareerPathBySlug,
  fetchCareerPaths,
  fetchPublishedLearningResources,
  fetchRoadmapProgress,
  saveRoadmapProgress,
} from '../lib/firebase/contentService.ts';
import { subscribeToTrackerItems, updateTrackerItem } from '../lib/firebase/trackerService.ts';
import { careerPaths as mockCareerPaths, learningResources as mockLearningResources, opportunities } from '../lib/placeholders/mock/mockData.ts';
import { placeholderSaveAction } from '../lib/placeholders/placeholderActions.js';
import { canTransitionStatus, getAvailableStatusTransitions } from '../lib/statusTransitions.ts';
import { useApp } from '../contexts/AppContext.jsx';
import './workspace.css';

const initialItems = [
  { opportunityId: 'sample-summit', participationStatus: 'Saved', personalNotes: '', reminderDate: '' },
  { opportunityId: 'sample-internship', participationStatus: 'Exploring', personalNotes: 'Review the sample role requirements.', reminderDate: '' },
  { opportunityId: 'sample-hackathon', participationStatus: 'Planning to apply', personalNotes: 'Prepare a project idea with the team.', reminderDate: '' },
  { opportunityId: 'sample-ctf', participationStatus: 'Registered', personalNotes: '', reminderDate: '' },
  { opportunityId: 'sample-cert', participationStatus: 'Completed', personalNotes: 'Example completion note.', reminderDate: '' },
];

const columns = ['Saved', 'Exploring', 'Planning to apply', 'Registered', 'Completed'];

function formatReminderInput(reminderDate) {
  if (!reminderDate) return '';
  if (typeof reminderDate === 'string') return reminderDate;
  if (typeof reminderDate.seconds === 'number') {
    return fromTimestamp(reminderDate).toISOString().slice(0, 10);
  }
  return '';
}

function getOpportunitySnapshot(item) {
  if (item.opportunitySnapshot) return item.opportunitySnapshot;
  return opportunities.find((entry) => entry.id === item.opportunityId) || null;
}

export function TrackerPage() {
  const { notify, user } = useApp();
  const firebaseReady = isFirebaseConfigured() && !USE_PLACEHOLDERS;
  const liveMode = Boolean(firebaseReady && user);

  const [items, setItems] = useState(() => (liveMode ? [] : initialItems));
  const [selectedId, setSelectedId] = useState(() => (liveMode ? '' : 'sample-hackathon'));
  const [view, setView] = useState('Board');
  const [listState, setListState] = useState(() => (liveMode ? 'loading' : 'loaded'));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!liveMode) return undefined;
    setListState('loading');
    const unsubscribe = subscribeToTrackerItems(
      user.uid,
      (nextItems) => {
        const normalized = nextItems.map((entry) => ({
          ...entry,
          reminderDate: formatReminderInput(entry.reminderDate),
        }));
        setItems(normalized);
        setListState(normalized.some((entry) => entry.participationStatus !== 'Not interested') ? 'loaded' : 'empty');
      },
      () => {
        setListState('error');
      },
    );
    return unsubscribe;
  }, [liveMode, user]);

  const visibleItems = useMemo(
    () => items.filter((item) => item.participationStatus !== 'Not interested'),
    [items],
  );
  const selected = selectedId ? visibleItems.find((item) => item.opportunityId === selectedId) : null;
  const selectedSnapshot = selected ? getOpportunitySnapshot(selected) : null;

  const urgentCount = useMemo(
    () =>
      visibleItems.filter((item) => {
        const snapshot = getOpportunitySnapshot(item);
        if (!snapshot) return false;
        const countdown = getCountdown(snapshot.deadline);
        return !countdown.expired && countdown.urgent;
      }).length,
    [visibleItems],
  );

  const updateItemLocal = (id, changes) =>
    setItems((current) => current.map((item) => (item.opportunityId === id ? { ...item, ...changes } : item)));

  const changeStatus = async (item, status) => {
    if (!canTransitionStatus(item.participationStatus, status)) {
      notify('That status change is not available in the workflow', 'error');
      return;
    }

    updateItemLocal(item.opportunityId, { participationStatus: status });
    if (status === 'Not interested' && selectedId === item.opportunityId) {
      setSelectedId('');
    }

    if (liveMode) {
      try {
        await updateTrackerItem(user.uid, item.opportunityId, { participationStatus: status });
        notify(`Status updated to ${status}`, 'success');
      } catch (error) {
        notify(mapAuthError(error), 'error');
      }
      return;
    }

    notify(`Status updated to ${status}`, 'success');
  };

  const handleSaveDetails = async () => {
    if (!selected) return;
    if (liveMode) {
      setSaving(true);
      try {
        await updateTrackerItem(user.uid, selected.opportunityId, {
          personalNotes: selected.personalNotes || '',
          reminderDate: selected.reminderDate || null,
        });
        notify('Tracker changes saved', 'success');
      } catch (error) {
        notify(mapAuthError(error), 'error');
      } finally {
        setSaving(false);
      }
      return;
    }

    await placeholderSaveAction('save-tracker-item', selected);
    notify('Tracker changes saved to this preview', 'success');
  };

  return (
    <div className="page-section">
      <div className="section-row tracker-title">
        <div><span className="eyebrow">Module 1 / Personal tracker</span><h1>My Tracker</h1></div>
        <div className="view-switch" role="group" aria-label="Tracker view">
          {['List', 'Board'].map((option) => <button type="button" key={option} className={view === option ? 'view-switch__active' : ''} onClick={() => setView(option)}>{option}</button>)}
        </div>
      </div>
      <div className="card-grid tracker-stats">
        <StatTile label="Saved items" value={String(visibleItems.length).padStart(2, '0')} />
        <StatTile label="Planning to apply" value={String(visibleItems.filter((item) => item.participationStatus === 'Planning to apply').length).padStart(2, '0')} tone="yellow" />
        <StatTile label="Registered" value={String(visibleItems.filter((item) => item.participationStatus === 'Registered').length).padStart(2, '0')} tone="cobalt" />
        <StatTile label="Closing in 5 days" value={String(urgentCount).padStart(2, '0')} tone="coral" />
      </div>
      <div className="tracker-toolbar">
        <h2>{view}</h2><span className="sample-note">{liveMode ? 'Synced in real time / swipe sideways on small screens' : 'Sample data / swipe sideways on small screens'}</span>
      </div>
      {listState === 'error' ? <ErrorState title="Tracker unavailable">Tracker data could not be loaded.</ErrorState> :
        listState === 'loading' ? <div className="card-grid">{[1, 2, 3].map((item) => <Card className="skeleton-card" key={item}><Skeleton /><Skeleton /><Skeleton /></Card>)}</div> :
        listState === 'empty' || !visibleItems.length ? <EmptyState title="Your tracker is empty" action={<Button as={Link} to="/opportunities" variant="primary">Browse opportunities</Button>}>Save an opportunity to start planning your next steps.</EmptyState> :
          view === 'List' ? (
            <div className="tracker-list">
              {visibleItems.map((item) => {
                const snapshot = getOpportunitySnapshot(item);
                if (!snapshot) return null;
                return <button type="button" className={`tracker-list-item ${selectedId === item.opportunityId ? 'tracker-list-item--selected' : ''}`} onClick={() => setSelectedId(item.opportunityId)} key={item.opportunityId}>
                  <CategoryPill category={snapshot.category} /><strong>{snapshot.title}</strong><span>{item.participationStatus}</span><CountdownBadge deadline={snapshot.deadline} />
                </button>;
              })}
            </div>
          ) : (
            <div className="board-scroll" aria-label="Tracker board by status">
              <div className="tracker-board">
                {columns.map((status) => {
                  const laneItems = visibleItems.filter((item) => item.participationStatus === status);
                  return <section className={`tracker-lane tracker-lane--${status.toLowerCase().replaceAll(' ', '-')}`} key={status}>
                    <div className="tracker-lane__title"><strong>{status}</strong><Pill>{laneItems.length}</Pill></div>
                    {laneItems.map((item) => {
                      const snapshot = getOpportunitySnapshot(item);
                      if (!snapshot) return null;
                      return <button type="button" className="tracker-board-card" key={item.opportunityId} onClick={() => setSelectedId(item.opportunityId)}>
                        <div className="section-row"><CategoryPill category={snapshot.category} /><CountdownBadge deadline={snapshot.deadline} /></div>
                        <strong>{snapshot.title}</strong><span>{snapshot.organizer}</span><span className="nb-button nb-button--secondary">Open</span>
                      </button>;
                    })}
                    {!laneItems.length && <span className="lane-empty">No items</span>}
                  </section>;
                })}
              </div>
            </div>
          )}
      {!liveMode && (
        <div className="list-state-controls" aria-label="Tracker state preview">
          <span className="eyebrow">List state preview</span>
          {['loaded', 'loading', 'empty', 'error'].map((state) => <button type="button" key={state} className={listState === state ? 'state-chip state-chip--active' : 'state-chip'} onClick={() => setListState(state)}>{state}</button>)}
        </div>
      )}
      {selected && selectedSnapshot && listState === 'loaded' && (
        <Card className="tracker-detail">
          <div className="tracker-detail__header">
            <div><Pill tone="yellow">{selected.participationStatus}</Pill><h2>{selectedSnapshot.title}</h2></div>
            <Button variant="secondary" aria-label="Close tracker details" onClick={() => setSelectedId('')}><X size={18} />Close</Button>
          </div>
          <div className="tracker-detail__grid">
            <div className="form-stack">
              <Select label="Status" value={selected.participationStatus} onChange={(event) => changeStatus(selected, event.target.value)}>
                <option value={selected.participationStatus}>{selected.participationStatus}</option>
                {getAvailableStatusTransitions(selected.participationStatus).map((value) => <option key={value}>{value}</option>)}
              </Select>
              <label className="field"><span className="field__label">Reminder date</span><input className="field__control" type="date" value={selected.reminderDate || ''} onChange={(event) => updateItemLocal(selectedId, { reminderDate: event.target.value })} /></label>
              <label className="field"><span className="field__label">Organizer link</span><input className="field__control" type="url" value={selectedSnapshot.externalUrl} readOnly /></label>
            </div>
            <label className="field"><span className="field__label">Preparation notes</span><textarea className="field__control" rows="6" placeholder="Team ideas, documents to prepare, questions to ask" value={selected.personalNotes || ''} onChange={(event) => updateItemLocal(selectedId, { personalNotes: event.target.value })} /><Button variant="primary" loading={saving} onClick={handleSaveDetails}>Save changes</Button></label>
            <div className="tracker-deadline"><span className="eyebrow">Deadline</span><strong><CountdownBadge deadline={selectedSnapshot.deadline} /></strong><p>Verify any official date with the organizer before registration closes.</p><Pill tone="coral">Auto-updates live</Pill></div>
          </div>
        </Card>
      )}
    </div>
  );
}

export function PathwaysPage() {
  const { notify, user, userProfile, setUserProfile } = useApp();
  // Mirror the service layer: demo data while USE_PLACEHOLDERS is on, live data otherwise.
  const firebaseReady = isFirebaseConfigured() && !USE_PLACEHOLDERS;
  const [paths, setPaths] = useState(() => (firebaseReady ? [] : mockCareerPaths));
  const [listState, setListState] = useState(firebaseReady ? 'loading' : 'loaded');
  const [target, setTarget] = useState(userProfile?.targetCareerSlug || 'cybersecurity');
  const [completedIds, setCompletedIds] = useState(() => (firebaseReady ? [] : ['cybersecurity-1', 'cybersecurity-2']));

  useEffect(() => {
    if (userProfile?.targetCareerSlug) {
      setTarget(userProfile.targetCareerSlug);
    }
  }, [userProfile?.targetCareerSlug]);

  useEffect(() => {
    if (!firebaseReady) return undefined;
    let active = true;
    setListState('loading');
    fetchCareerPaths()
      .then((loadedPaths) => {
        if (!active) return;
        setPaths(loadedPaths);
        setListState(loadedPaths.length ? 'loaded' : 'empty');
      })
      .catch(() => {
        if (active) setListState('error');
      });
    return () => {
      active = false;
    };
  }, [firebaseReady]);

  useEffect(() => {
    if (!firebaseReady || !user) return undefined;
    let active = true;
    fetchRoadmapProgress(user.uid)
      .then((stageIds) => {
        if (active) setCompletedIds(stageIds);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [firebaseReady, user]);

  const handleSetTarget = async (path) => {
    setTarget(path.slug);
    if (firebaseReady && user) {
      try {
        const updated = await updateUserProfile(user.uid, {
          fullName: userProfile?.fullName || user.displayName || 'Student',
          interestTags: userProfile?.interestTags ?? [],
          targetCareerSlug: path.slug,
        });
        if (updated) setUserProfile(updated);
        notify(`${path.title} set as your target career`, 'success');
      } catch (error) {
        notify(mapAuthError(error), 'error');
      }
      return;
    }
    notify(`${path.title} set as your sample target`, 'success');
  };

  const handleToggleStage = async (stageId) => {
    const nextIds = completedIds.includes(stageId)
      ? completedIds.filter((id) => id !== stageId)
      : [...completedIds, stageId];
    setCompletedIds(nextIds);

    if (firebaseReady && user) {
      try {
        await saveRoadmapProgress(user.uid, nextIds);
      } catch (error) {
        notify(mapAuthError(error), 'error');
      }
    }
  };

  return (
    <div className="page-section">
      <div className="page-heading"><div className="page-heading__copy"><span className="eyebrow">Module 4 / Career pathways</span><h1>Pick a path, tick the stages</h1><p>Six roadmaps from first skills to portfolio projects. Set one as your target and your progress is saved.</p></div></div>
      {listState === 'error' ? <ErrorState title="Pathways unavailable">Career paths could not be loaded.</ErrorState> :
      listState === 'loading' ? <div className="path-card-grid">{[1, 2, 3, 4, 5, 6].map((item) => <Card className="skeleton-card" key={item}><Skeleton /><Skeleton /><Skeleton /></Card>)}</div> :
      listState === 'empty' ? <EmptyState title="No pathways are available">Seed careerPaths in Firestore to browse the six roadmaps.</EmptyState> :
      <div className="path-card-grid">
        {paths.map((path, index) => {
          const tone = ['cobalt', 'violet', 'lime', 'teal', 'yellow', 'coral'][index % 6];
          return <Card className={`path-card path-card--${tone}`} key={path.slug}>
            <div className="section-row"><Route size={21} /><Pill>{path.stages.length} stages</Pill></div>
            <h2>{path.title}</h2><p>{path.summary}</p>
            <div className="path-card__actions"><Button as={Link} to={`/pathways/${path.slug}`} variant="secondary">{target === path.slug ? 'Viewing' : 'View path'}</Button><Button variant={target === path.slug ? 'lime' : 'secondary'} onClick={() => handleSetTarget(path)}>{target === path.slug ? 'Your target' : 'Set as target'}</Button></div>
          </Card>;
        })}
      </div>}
      {!firebaseReady && (
        <div className="list-state-controls"><span className="eyebrow">Pathway list states</span>{['loaded', 'loading', 'empty', 'error'].map((state) => <button type="button" key={state} className={listState === state ? 'state-chip state-chip--active' : 'state-chip'} onClick={() => setListState(state)}>{state}</button>)}</div>
      )}
      <div className="section-row"><h2>Explore career roadmaps</h2><Button as={Link} to="/learning" variant="secondary">Open learning hub <ArrowRight size={16} /></Button></div>
      <CareerPathOverview
        path={paths.find((item) => item.slug === target) || paths[0]}
        completedIds={completedIds}
        onToggleStage={handleToggleStage}
      />
    </div>
  );
}

function CareerPathOverview({ path, completedIds, onToggleStage }) {
  if (!path) return null;
  const stageIdSet = new Set(path.stages.map((item) => item.stageId));
  const completedInPath = completedIds.filter((id) => stageIdSet.has(id));
  const percent = path.stages.length ? Math.round((completedInPath.length / path.stages.length) * 100) : 0;

  return (
    <section className="roadmap-preview">
      <div className="roadmap-stages">
        <h2>{path.title} roadmap</h2>
        {path.stages.map((item) => {
          const stageLevel =
            item.stageOrder <= 2
              ? 'Beginner'
              : item.stageOrder <= 4
                ? 'Intermediate'
                : 'Advanced';

          return (
            <article className="roadmap-stage reading-surface" key={item.stageId}>
              <label className="stage-check">
                <input
                  type="checkbox"
                  checked={completedIds.includes(item.stageId)}
                  onChange={() => onToggleStage(item.stageId)}
                />
                <span><Check size={16} /></span>
              </label>
              <div style={{ flex: 1 }}>
                <div className="section-row">
                  <strong>{item.stageTitle}</strong>
                  <span className="eyebrow">Stage {item.stageOrder}</span>
                </div>
                <div className="section-row" style={{ alignItems: 'flex-end', marginTop: '0.5rem' }}>
                  <div>
                    <div className="stage-skills">
                      {item.skills.map((skill) => <Pill key={skill}>{skill}</Pill>)}
                    </div>
                    <p>{item.projectIdea}</p>
                  </div>
                  <Button
                    as={Link}
                    to={`/learning?track=${path.slug}&level=${stageLevel}`}
                    variant="secondary"
                  >
                    Resources <ArrowRight size={15} />
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <aside className="roadmap-side">
        <Card>
          <span className="eyebrow">Your progress</span>
          <strong className="roadmap-percent">{percent}%</strong>
          <ProgressBar value={percent} label="Career pathway completion" />
          <p>{completedInPath.length} of {path.stages.length} stages complete</p>
        </Card>
        <Card>
          <span className="eyebrow">Target roles</span>
          <div className="stage-skills">
            {path.targetRoles.map((roleName) => (
              <Link
                key={roleName}
                to={`/opportunities?q=${encodeURIComponent(roleName)}`}
                style={{ textDecoration: 'none' }}
              >
                <Pill>{roleName} <ArrowRight size={12} /></Pill>
              </Link>
            ))}
          </div>
          <Button
            as={Link}
            to={`/opportunities?track=${path.slug}`}
            variant="secondary"
            style={{ marginTop: '0.75rem' }}
          >
            Explore {path.title} opportunities <ArrowRight size={15} />
          </Button>
        </Card>
        <Card className="cert-card">
          <span className="eyebrow">Recommended certifications</span>
          {path.recommendedCerts.map((cert) => (
            <Link
              key={cert}
              to={`/learning?track=${path.slug}&type=Certification`}
              style={{ textDecoration: 'none' }}
            >
              <Pill tone="violet">{cert} <ArrowRight size={12} /></Pill>
            </Link>
          ))}
        </Card>
      </aside>
    </section>
  );
}

export function PathwayDetailPage() {
  const { slug } = useParams();
  const { user, notify } = useApp();
  const firebaseReady = isFirebaseConfigured() && !USE_PLACEHOLDERS;
  const [path, setPath] = useState(() =>
    firebaseReady ? null : mockCareerPaths.find((item) => item.slug === slug) || null,
  );
  const [loading, setLoading] = useState(firebaseReady);
  const [completedIds, setCompletedIds] = useState(() => (firebaseReady ? [] : ['cybersecurity-1', 'cybersecurity-2']));

  useEffect(() => {
    if (!firebaseReady || !slug) return undefined;
    let active = true;
    setLoading(true);
    fetchCareerPathBySlug(slug)
      .then((found) => {
        if (active) setPath(found);
      })
      .catch(() => {
        if (active) setPath(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseReady, slug]);

  useEffect(() => {
    if (!firebaseReady || !user) return undefined;
    let active = true;
    fetchRoadmapProgress(user.uid)
      .then((stageIds) => {
        if (active) setCompletedIds(stageIds);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [firebaseReady, user]);

  const handleToggleStage = async (stageId) => {
    const nextIds = completedIds.includes(stageId)
      ? completedIds.filter((id) => id !== stageId)
      : [...completedIds, stageId];
    setCompletedIds(nextIds);
    if (firebaseReady && user) {
      try {
        await saveRoadmapProgress(user.uid, nextIds);
      } catch (error) {
        notify(mapAuthError(error), 'error');
      }
    }
  };

  if (loading) {
    return (
      <div className="page-section">
        <span className="eyebrow">Career roadmap</span>
        <h1>Loading pathway</h1>
        <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card>
      </div>
    );
  }
  if (!path) return <div className="page-section"><EmptyState title="Pathway not found" action={<Button as={Link} to="/pathways">Browse pathways</Button>} /></div>;
  return <div className="page-section"><div className="section-row"><div><span className="eyebrow">Career roadmap</span><h1>{path.title}</h1></div><Button as={Link} to="/pathways" variant="secondary">All pathways</Button></div><CareerPathOverview path={path} completedIds={completedIds} onToggleStage={handleToggleStage} /></div>;
}

function getThumbnailUrl(resource) {
if (resource.thumbnailUrl || resource.thumbnail) {
  return resource.thumbnailUrl || resource.thumbnail;
}
const match = (resource.url || '').match(
  /(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&?/]+)/
);
return match ? `https://img.youtube.com/vi/${match[1]}/hqdefault.jpg` : null;
}

const sameText = (a, b) =>
  String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

export function LearningPage() {
  const firebaseReady = isFirebaseConfigured() && !USE_PLACEHOLDERS;
  const [searchParams] = useSearchParams();
  const [track, setTrack] = useState(searchParams.get('track') || '');
  const [type, setType] = useState(searchParams.get('type') || '');
  const [cost, setCost] = useState('');
  const [level, setLevel] = useState(searchParams.get('level') || '');
  const [state, setState] = useState(firebaseReady ? 'loading' : 'loaded');
  const [paths, setPaths] = useState(() => (firebaseReady ? [] : mockCareerPaths));
  const [resources, setResources] = useState(() => (firebaseReady ? [] : mockLearningResources));

  useEffect(() => {
    setTrack(searchParams.get('track') || '');
    setType(searchParams.get('type') || '');
    setLevel(searchParams.get('level') || '');
  }, [searchParams]);

  useEffect(() => {
    if (!firebaseReady) return undefined;
    let active = true;
    setState('loading');
    Promise.all([fetchCareerPaths(), fetchPublishedLearningResources()])
      .then(([loadedPaths, loadedResources]) => {
        if (!active) return;
        setPaths(loadedPaths);
        setResources(loadedResources);
        setState(loadedResources.length ? 'loaded' : 'empty');
      })
      .catch(() => {
        if (active) setState('error');
      });
    return () => {
      active = false;
    };
  }, [firebaseReady]);

  const filtered = useMemo(() => resources.filter((resource) =>
    (!track || sameText(resource.careerPathSlug, track)) &&
    (!type || sameText(resource.resourceType, type)) &&
    (!cost || (sameText(cost, 'Free') ? resource.isFree : !resource.isFree)) &&
    (!level || sameText(resource.skillLevel, level))), [resources, track, type, cost, level]);

  return (
    <div className="page-section">
      <div className="page-heading"><div className="page-heading__copy"><span className="eyebrow">Learning hub</span><h1>Curated resources</h1><p>{firebaseReady ? 'Filter courses, certifications, bootcamps, and videos by track, format, cost, and level.' : 'Sample listings for layout only. Filter by track, format, cost, and experience level.'}</p></div></div>
      <div className="learning-filters">
        <Select label="Track" value={track} onChange={(event) => setTrack(event.target.value)}><option value="">All tracks</option>{paths.map((path) => <option value={path.slug} key={path.slug}>{path.title}</option>)}</Select>
        <Select label="Type" value={type} onChange={(event) => setType(event.target.value)}><option value="">All types</option>{['Course', 'Certification', 'Bootcamp', 'YouTube'].map((item) => <option key={item}>{item}</option>)}</Select>
        <Select label="Cost" value={cost} onChange={(event) => setCost(event.target.value)}><option value="">Free or paid</option><option>Free</option><option>Paid</option></Select>
        <Select label="Level" value={level} onChange={(event) => setLevel(event.target.value)}><option value="">Any level</option>{['Beginner', 'Intermediate', 'Advanced'].map((item) => <option key={item}>{item}</option>)}</Select>
      </div>
      {state === 'loading' ? <div className="card-grid resource-grid">{[1, 2, 3].map((item) => <Card className="skeleton-card" key={item}><Skeleton /><Skeleton /><Skeleton /></Card>)}</div> :
        state === 'error' ? <div className="state-box state-box--error" role="alert"><h3>Resources unavailable</h3><p>Learning resources could not be loaded.</p></div> :
        state === 'empty' || !filtered.length ? <EmptyState title="No resources match those filters">Choose another track or reset one of the filters.</EmptyState> :
          <div className="card-grid resource-grid">{filtered.map((resource) => <Card className="resource-card" key={resource.id || `${resource.title}-${resource.url}`}>
            <div className="section-row"><Pill tone={resource.resourceType === 'Certification' ? 'violet' : resource.resourceType === 'Bootcamp' ? 'teal' : 'cobalt'}><BookOpen size={13} />{resource.resourceType}</Pill><Pill tone={resource.isFree ? 'lime' : 'neutral'}>{resource.isFree ? 'Free' : 'Paid'}</Pill></div>
            <div className="resource-thumb" style={{ position: 'relative', overflow: 'hidden' }}>
              {getThumbnailUrl(resource) && (
                <img
                  src={getThumbnailUrl(resource)}
                  alt={resource.title}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              )}
              <span>{resource.duration || 'Self-paced'}</span>
            </div>
            <h2>{resource.title}</h2><p>{resource.provider} / {resource.skillLevel}</p>
            <Button as="a" href={resource.url} target="_blank" rel="noopener noreferrer" variant="secondary">Open resource <ArrowRight size={15} /></Button>
          </Card>)}</div>}
      {!firebaseReady && (
        <div className="list-state-controls"><span className="eyebrow">State preview</span>{['loaded', 'empty', 'error'].map((item) => <button type="button" className={state === item ? 'state-chip state-chip--active' : 'state-chip'} key={item} onClick={() => setState(item)}>{item}</button>)}</div>
      )}
    </div>
  );
}
