import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Check, Route, X } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button, Card, EmptyState, ErrorState, Pill, ProgressBar, Select, Skeleton } from '../components/ui.jsx';
import { CategoryPill, CountdownBadge, StatTile } from '../components/domain.jsx';
import { careerPaths, learningResources, opportunities } from '../lib/placeholders/mock/mockData.ts';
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

export function TrackerPage() {
  const [items, setItems] = useState(initialItems);
  const [selectedId, setSelectedId] = useState('sample-hackathon');
  const [view, setView] = useState('Board');
  const [listState, setListState] = useState('loaded');
  const { notify } = useApp();
  const selected = selectedId ? items.find((item) => item.opportunityId === selectedId) : null;
  const selectedOpportunity = selected ? opportunities.find((item) => item.id === selected.opportunityId) : null;
  const getOpportunity = (id) => opportunities.find((item) => item.id === id);

  const updateItem = (id, changes) => setItems((current) => current.map((item) => item.opportunityId === id ? { ...item, ...changes } : item));
  const changeStatus = (item, status) => {
    if (!canTransitionStatus(item.participationStatus, status)) {
      notify('That status change is not available in the sample workflow', 'error');
      return;
    }
    updateItem(item.opportunityId, { participationStatus: status });
    notify(`Status updated to ${status}`, 'success');
  };

  return (
    <div className="page-section">
      <div className="section-row tracker-title">
        <div><span className="eyebrow">Module 1 / Personal tracker</span><h1>My Tracker</h1></div>
        <div className="view-switch" role="group" aria-label="Tracker view">
          {['List', 'Board'].map((option) => <button key={option} className={view === option ? 'view-switch__active' : ''} onClick={() => setView(option)}>{option}</button>)}
        </div>
      </div>
      <div className="card-grid tracker-stats">
        <StatTile label="Saved items" value={String(items.length).padStart(2, '0')} />
        <StatTile label="Planning to apply" value={String(items.filter((item) => item.participationStatus === 'Planning to apply').length).padStart(2, '0')} tone="yellow" />
        <StatTile label="Registered" value={String(items.filter((item) => item.participationStatus === 'Registered').length).padStart(2, '0')} tone="cobalt" />
        <StatTile label="Closing in 5 days" value="02" tone="coral" />
      </div>
      <div className="tracker-toolbar">
        <h2>{view}</h2><span className="sample-note">Sample data / swipe sideways on small screens</span>
      </div>
      {listState === 'error' ? <ErrorState title="Tracker unavailable">Sample tracker data could not be loaded.</ErrorState> :
        listState === 'loading' ? <div className="card-grid">{[1, 2, 3].map((item) => <Card className="skeleton-card" key={item}><Skeleton /><Skeleton /><Skeleton /></Card>)}</div> :
        listState === 'empty' ? <EmptyState title="Your tracker is empty">Save an opportunity to start planning your next steps.</EmptyState> :
          view === 'List' ? (
            <div className="tracker-list">
              {items.map((item) => {
                const opportunity = getOpportunity(item.opportunityId);
                return <button className={`tracker-list-item ${selectedId === item.opportunityId ? 'tracker-list-item--selected' : ''}`} onClick={() => setSelectedId(item.opportunityId)} key={item.opportunityId}>
                  <CategoryPill category={opportunity.category} /><strong>{opportunity.title}</strong><span>{item.participationStatus}</span><CountdownBadge deadline={opportunity.deadline} />
                </button>;
              })}
            </div>
          ) : (
            <div className="board-scroll" aria-label="Tracker board by status">
              <div className="tracker-board">
                {columns.map((status) => {
                  const laneItems = items.filter((item) => item.participationStatus === status);
                  return <section className={`tracker-lane tracker-lane--${status.toLowerCase().replaceAll(' ', '-')}`} key={status}>
                    <div className="tracker-lane__title"><strong>{status}</strong><Pill>{laneItems.length}</Pill></div>
                    {laneItems.map((item) => {
                      const opportunity = getOpportunity(item.opportunityId);
                      return <button className="tracker-board-card" key={item.opportunityId} onClick={() => setSelectedId(item.opportunityId)}>
                        <div className="section-row"><CategoryPill category={opportunity.category} /><CountdownBadge deadline={opportunity.deadline} /></div>
                        <strong>{opportunity.title}</strong><span>{opportunity.organizer}</span><span className="nb-button nb-button--secondary">Open</span>
                      </button>;
                    })}
                    {!laneItems.length && <span className="lane-empty">No sample items</span>}
                  </section>;
                })}
              </div>
            </div>
          )}
      <div className="list-state-controls" aria-label="Tracker state preview">
        <span className="eyebrow">List state preview</span>
        {['loaded', 'loading', 'empty', 'error'].map((state) => <button key={state} className={listState === state ? 'state-chip state-chip--active' : 'state-chip'} onClick={() => setListState(state)}>{state}</button>)}
      </div>
      {selected && selectedOpportunity && listState === 'loaded' && (
        <Card className="tracker-detail">
          <div className="tracker-detail__header">
            <div><Pill tone="yellow">{selected.participationStatus}</Pill><h2>{selectedOpportunity.title}</h2></div>
            <Button variant="secondary" aria-label="Close tracker details" onClick={() => setSelectedId('') }><X size={18} />Close</Button>
          </div>
          <div className="tracker-detail__grid">
            <div className="form-stack">
              <Select label="Status" value={selected.participationStatus} onChange={(event) => changeStatus(selected, event.target.value)}>
                <option value={selected.participationStatus}>{selected.participationStatus}</option>
                {getAvailableStatusTransitions(selected.participationStatus).map((value) => <option key={value}>{value}</option>)}
              </Select>
              <label className="field"><span className="field__label">Reminder date</span><input className="field__control" type="date" value={selected.reminderDate} onChange={(event) => updateItem(selectedId, { reminderDate: event.target.value })} /></label>
              <label className="field"><span className="field__label">Organizer link</span><input className="field__control" type="url" defaultValue={selectedOpportunity.externalUrl} readOnly /></label>
            </div>
            <label className="field"><span className="field__label">Preparation notes</span><textarea className="field__control" rows="6" placeholder="Team ideas, documents to prepare, questions to ask" value={selected.personalNotes} onChange={(event) => updateItem(selectedId, { personalNotes: event.target.value })} /><Button variant="primary" onClick={async () => { await placeholderSaveAction('save-tracker-item', selected); notify('Tracker changes saved to this preview', 'success'); }}>Save changes</Button></label>
            <div className="tracker-deadline"><span className="eyebrow">Deadline</span><strong><CountdownBadge deadline={selectedOpportunity.deadline} /></strong><p>Sample countdown; verify any actual date with the organizer.</p><Pill tone="coral">Expired state available</Pill></div>
          </div>
        </Card>
      )}
    </div>
  );
}

export function PathwaysPage() {
  const { notify } = useApp();
  const [target, setTarget] = useState('cybersecurity');
  const [listState, setListState] = useState('loaded');
  return (
    <div className="page-section">
      <div className="page-heading"><div className="page-heading__copy"><span className="eyebrow">Module 4 / Career pathways</span><h1>Pick a path, tick the stages</h1><p>Six roadmaps from first skills to portfolio projects. Set one as your target and your progress is saved.</p></div></div>
      {listState === 'error' ? <ErrorState title="Pathways unavailable">Sample career paths could not be loaded.</ErrorState> :
      listState === 'loading' ? <div className="path-card-grid">{[1, 2, 3, 4, 5, 6].map((item) => <Card className="skeleton-card" key={item}><Skeleton /><Skeleton /><Skeleton /></Card>)}</div> :
      listState === 'empty' ? <EmptyState title="No pathways are available">Try again later to view the sample career paths.</EmptyState> :
      <div className="path-card-grid">
        {careerPaths.map((path, index) => {
          const tone = ['cobalt', 'violet', 'lime', 'teal', 'yellow', 'coral'][index];
          return <Card className={`path-card path-card--${tone}`} key={path.slug}>
            <div className="section-row"><Route size={21} /><Pill>{path.stages.length} stages</Pill></div>
            <h2>{path.title}</h2><p>{path.summary}</p>
            <div className="path-card__actions"><Button as={Link} to={`/pathways/${path.slug}`} variant="secondary">{target === path.slug ? 'Viewing' : 'View path'}</Button><Button variant={target === path.slug ? 'lime' : 'secondary'} onClick={() => { setTarget(path.slug); notify(`${path.title} set as your sample target`, 'success'); }}>{target === path.slug ? 'Your target' : 'Set as target'}</Button></div>
          </Card>;
        })}
      </div>}
      <div className="list-state-controls"><span className="eyebrow">Pathway list states</span>{['loaded', 'loading', 'empty', 'error'].map((state) => <button key={state} className={listState === state ? 'state-chip state-chip--active' : 'state-chip'} onClick={() => setListState(state)}>{state}</button>)}</div>
      <div className="section-row"><h2>Explore career roadmaps</h2><Button as={Link} to="/learning" variant="secondary">Open learning hub <ArrowRight size={16} /></Button></div>
      <CareerPathOverview path={careerPaths.find((item) => item.slug === target)} />
    </div>
  );
}

function CareerPathOverview({ path }) {
  const [completed, setCompleted] = useState(['cybersecurity-1', 'cybersecurity-2']);
  if (!path) return null;
  const percent = Math.round((completed.length / path.stages.length) * 100);
  return (
    <section className="roadmap-preview">
      <div className="roadmap-stages">
        <h2>{path.title} roadmap</h2>
        {path.stages.map((item) => <article className="roadmap-stage reading-surface" key={item.stageId}>
          <label className="stage-check"><input type="checkbox" checked={completed.includes(item.stageId)} onChange={() => setCompleted((current) => current.includes(item.stageId) ? current.filter((id) => id !== item.stageId) : [...current, item.stageId])} /><span><Check size={16} /></span></label>
          <div><div className="section-row"><strong>{item.stageTitle}</strong><span className="eyebrow">Stage {item.stageOrder}</span></div><div className="stage-skills">{item.skills.map((skill) => <Pill key={skill}>{skill}</Pill>)}</div><p>{item.projectIdea}</p></div>
        </article>)}
      </div>
      <aside className="roadmap-side">
        <Card><span className="eyebrow">Your progress</span><strong className="roadmap-percent">{percent}%</strong><ProgressBar value={percent} label="Career pathway completion" /><p>{completed.length} of {path.stages.length} stages complete</p></Card>
        <Card><span className="eyebrow">Target roles</span><div className="stage-skills">{path.targetRoles.map((role) => <Pill key={role}>{role}</Pill>)}</div></Card>
        <Card className="cert-card"><span className="eyebrow">Recommended certifications</span>{path.recommendedCerts.map((cert) => <Pill key={cert} tone="violet">{cert}</Pill>)}</Card>
      </aside>
    </section>
  );
}

export function PathwayDetailPage() {
  const { slug } = useParams();
  const path = careerPaths.find((item) => item.slug === slug);
  if (!path) return <div className="page-section"><EmptyState title="Pathway not found" action={<Button as={Link} to="/pathways">Browse pathways</Button>} /></div>;
  return <div className="page-section"><div className="section-row"><div><span className="eyebrow">Career roadmap</span><h1>{path.title}</h1></div><Button as={Link} to="/pathways" variant="secondary">All pathways</Button></div><CareerPathOverview path={path} /></div>;
}

export function LearningPage() {
  const [track, setTrack] = useState('');
  const [type, setType] = useState('');
  const [cost, setCost] = useState('');
  const [level, setLevel] = useState('');
  const [state, setState] = useState('loaded');
  const filtered = useMemo(() => learningResources.filter((resource) =>
    (!track || resource.careerPathSlug === track) &&
    (!type || resource.resourceType === type) &&
    (!cost || (cost === 'Free' ? resource.isFree : !resource.isFree)) &&
    (!level || resource.skillLevel === level)), [track, type, cost, level]);
  return (
    <div className="page-section">
      <div className="page-heading"><div className="page-heading__copy"><span className="eyebrow">Learning hub</span><h1>Curated resources</h1><p>Sample listings for layout only. Filter by track, format, cost, and experience level.</p></div></div>
      <div className="learning-filters">
        <Select label="Track" value={track} onChange={(event) => setTrack(event.target.value)}><option value="">All tracks</option>{careerPaths.map((path) => <option value={path.slug} key={path.slug}>{path.title}</option>)}</Select>
        <Select label="Type" value={type} onChange={(event) => setType(event.target.value)}><option value="">All types</option>{['Course', 'Certification', 'Bootcamp', 'YouTube'].map((item) => <option key={item}>{item}</option>)}</Select>
        <Select label="Cost" value={cost} onChange={(event) => setCost(event.target.value)}><option value="">Free or paid</option><option>Free</option><option>Paid</option></Select>
        <Select label="Level" value={level} onChange={(event) => setLevel(event.target.value)}><option value="">Any level</option>{['Beginner', 'Intermediate', 'Advanced'].map((item) => <option key={item}>{item}</option>)}</Select>
      </div>
      {state === 'error' ? <div className="state-box state-box--error" role="alert"><h3>Resources unavailable</h3><p>Sample learning resources could not be loaded.</p></div> :
        state === 'empty' || !filtered.length ? <EmptyState title="No resources match those filters">Choose another track or reset one of the filters.</EmptyState> :
          <div className="card-grid resource-grid">{filtered.map((resource) => <Card className="resource-card" key={resource.title}>
            <div className="section-row"><Pill tone={resource.resourceType === 'Certification' ? 'violet' : resource.resourceType === 'Bootcamp' ? 'teal' : 'cobalt'}><BookOpen size={13} />{resource.resourceType}</Pill><Pill tone={resource.isFree ? 'lime' : 'neutral'}>{resource.isFree ? 'Free' : 'Paid'}</Pill></div>
            <div className="resource-thumb"><span>{resource.duration}</span></div>
            <h2>{resource.title}</h2><p>{resource.provider} / {resource.skillLevel}</p>
            <Button as="a" href={resource.url} target="_blank" rel="noopener noreferrer" variant="secondary">Open resource <ArrowRight size={15} /></Button>
          </Card>)}</div>}
      <div className="list-state-controls"><span className="eyebrow">State preview</span>{['loaded', 'empty', 'error'].map((item) => <button className={state === item ? 'state-chip state-chip--active' : 'state-chip'} key={item} onClick={() => setState(item)}>{item}</button>)}</div>
    </div>
  );
}
