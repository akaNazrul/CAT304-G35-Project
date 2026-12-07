import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bot, Pencil, Play, RefreshCw, Search, Send, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Card, EmptyState, ErrorState, Input, Pill, Select, Skeleton } from '../components/ui.jsx';
import { StatTile } from '../components/domain.jsx';
import { CaptionFlyerImportPanel } from '../features/admin/import/CaptionFlyerImportPanel.jsx';
import { ScraperImportPanel } from '../features/admin/import/ScraperImportPanel.jsx';
import { OpportunityEditModal } from '../features/admin/OpportunityEditModal.jsx';
import { NewsOssDirectory } from '../features/news-oss/NewsOssDirectory.jsx';
import {
  deleteOpportunityRecord,
  fetchAdminOpportunities,
  fetchAuditLogs,
  moderateSubmission,
  transitionOpportunityStatus,
  updateOpportunityDetails,
} from '../features/opportunities/opportunityService.js';
import { careerPaths } from '../lib/placeholders/mock/mockData.ts';
import { OPPORTUNITY_CATEGORIES } from '../types/schema.ts';
import { placeholderAdminAction, placeholderAskAssistant } from '../lib/placeholders/placeholderActions.js';
import { useApp } from '../contexts/AppContext.jsx';
import './community.css';

const initialMessages = [
  { role: 'assistant', text: 'Hi. I can compare career tracks, suggest certifications and help you prepare for hackathons or CTFs. What would you like to know?' },
  { role: 'user', text: 'What should I learn first for cybersecurity?' },
  { role: 'assistant', text: 'Since you already like Python, start here:\n\n• Networking basics: IP, DNS, HTTP.\n• Linux command line.\n• Small Python scripts that read logs.\n• One beginner CTF to practise the above.\n\nPick certifications after that. Want a four-week plan?' },
];

export function AssistantPage() {
  const [messages, setMessages] = useState(initialMessages);
  const [message, setMessage] = useState('');
  const [thinking, setThinking] = useState(false);
  const [fallback, setFallback] = useState(false);
  const { notify } = useApp();

  const send = async (event) => {
    event.preventDefault();
    const text = message.trim();
    if (!text || thinking) return;
    setMessages((current) => [...current, { role: 'user', text }]);
    setMessage('');
    setThinking(true);
    try {
      const result = await placeholderAskAssistant(text);
      setMessages((current) => [...current, { role: 'assistant', text: result.reply }]);
      setFallback(false);
    } finally {
      setThinking(false);
    }
  };

  const retry = () => {
    setFallback(false);
    notify('Sample assistant is ready for another question');
  };

  return (
    <div className="page-section">
      <div className="page-heading"><div className="page-heading__copy"><span className="eyebrow">Module 3 / AI Career Assistant</span><h1>Ask about your next step</h1></div></div>
      <div className="assistant-layout">
        <aside className="assistant-profile">
          <Card>
            <h2>Your profile</h2><p>The assistant reads these to tailor its sample answers.</p>
            <span className="eyebrow">Interests</span><div className="stage-skills"><Pill tone="lime">Cybersecurity</Pill><Pill tone="lime">Python</Pill><Pill>Cloud</Pill><Pill>AI</Pill></div>
            <Select label="Target career" defaultValue="Cybersecurity">{careerPaths.map((path) => <option key={path.slug}>{path.title}</option>)}</Select>
            <Button as={Link} to="/profile" variant="secondary">Edit interests</Button>
            <hr className="divider" /><span className="eyebrow">Usage</span><p>6 of 20 sample questions used this hour</p><div className="usage-meter"><span /></div>
          </Card>
        </aside>
        <section className="chat-panel" aria-label="Career assistant chat">
          <header className="chat-panel__header"><div><Bot size={23} /><h2>Career Assistant</h2></div><Pill>Not a recruiter</Pill></header>
          <div className="chat-disclaimer"><ShieldCheck size={18} aria-hidden="true" /><strong>Advice only. Check deadlines, fees and requirements on the organizer's official page.</strong></div>
          <div className="chat-transcript" aria-live="polite">
            {messages.map((item, index) => <article className={`chat-bubble chat-bubble--${item.role}`} key={`${item.role}-${index}`}><span className="eyebrow">{item.role === 'assistant' ? 'Assistant' : 'You'}</span><p>{item.text}</p></article>)}
            {thinking && <div className="chat-thinking" role="status"><span>Assistant is thinking</span><i /><i /><i /></div>}
            {fallback && <div className="assistant-fallback"><strong>Fallback state</strong><p>The assistant took too long to answer. Try again in a moment.</p><Button variant="yellow" onClick={retry}>Try again</Button></div>}
          </div>
          <div className="chat-composer">
            <div className="prompt-suggestions">{['Compare two tracks', 'Which certificate first?', 'Prepare for a hackathon'].map((prompt) => <button key={prompt} onClick={() => setMessage(prompt)}>{prompt}</button>)}</div>
            <form onSubmit={send}><label className="sr-only" htmlFor="assistant-message">Ask about careers, skills or certifications</label><input id="assistant-message" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Ask about careers, skills or certifications" /><Button type="submit" variant="lime" disabled={!message.trim() || thinking}><Send size={17} />Send</Button></form>
            <button className="preview-fallback" onClick={() => setFallback(true)}>Preview timeout fallback</button>
          </div>
        </section>
      </div>
    </div>
  );
}

export function NewsPage() {
  return <NewsOssDirectory />;
}

const adminSections = [
  { to: '/admin/review', label: 'Review queue' },
  { to: '/admin/content', label: 'Content' },
  { to: '/admin/import', label: 'Import' },
  { to: '/admin/youtube', label: 'YouTube' },
  { to: '/admin/analytics', label: 'Analytics' },
  { to: '/admin/audit', label: 'Audit log' },
];

const CONTENT_STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'draft', label: 'Drafts' },
  { id: 'published', label: 'Published' },
  { id: 'archived', label: 'Archived' },
];

const SOURCE_LABELS = {
  admin: 'Admin',
  organizer_submission: 'Submission',
  web_scraper: 'Web scraper',
  ig_ai_import: 'IG AI import',
};

function formatAuditTimestamp(timestamp) {
  const seconds = timestamp?.seconds;
  if (typeof seconds !== 'number') return 'Just now';
  return new Date(seconds * 1000).toLocaleString('en-MY', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminPage({ section }) {
  const { notify } = useApp();
  const [adminItems, setAdminItems] = useState([]);
  const [counts, setCounts] = useState({
    pending_review: 0,
    draft: 0,
    published: 0,
    archived: 0,
  });
  const [auditEntries, setAuditEntries] = useState([]);
  const [dataState, setDataState] = useState('loading');
  const [dataError, setDataError] = useState('');
  const [auditState, setAuditState] = useState('loading');
  const [auditError, setAuditError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [busyId, setBusyId] = useState('');
  const [editingItem, setEditingItem] = useState(null);
  const [query, setQuery] = useState('');

  const refreshAdminData = useCallback(async () => {
    setDataState('loading');
    setAuditState('loading');
    setDataError('');
    setAuditError('');

    try {
      const result = await fetchAdminOpportunities();
      setAdminItems(result.items);
      setCounts(result.counts);
      setDataState('loaded');
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'Unable to load opportunities.');
      setDataState('error');
    }

    try {
      const logs = await fetchAuditLogs({ maxItems: 50 });
      setAuditEntries(logs);
      setAuditState('loaded');
    } catch (error) {
      setAuditError(error instanceof Error ? error.message : 'Unable to load audit logs.');
      setAuditState('error');
    }
  }, []);

  useEffect(() => {
    refreshAdminData();
  }, [refreshAdminData]);

  const pendingItems = useMemo(
    () => adminItems.filter((item) => item.status === 'pending_review'),
    [adminItems],
  );

  const contentRows = useMemo(() => {
    const lifecycleItems = adminItems.filter((item) => item.status !== 'pending_review');
    if (statusFilter === 'all') return lifecycleItems;
    return lifecycleItems.filter((item) => item.status === statusFilter);
  }, [adminItems, statusFilter]);

  const categoryBreakdown = useMemo(() => {
    const publishedItems = adminItems.filter((item) => item.status === 'published');
    const maxCount = Math.max(
      1,
      ...OPPORTUNITY_CATEGORIES.map(
        (cat) => publishedItems.filter((item) => item.category === cat).length,
      ),
    );
    return OPPORTUNITY_CATEGORIES.map((category) => {
      const count = publishedItems.filter((item) => item.category === category).length;
      return {
        category,
        count,
        heightPercent: Math.max(18, Math.round((count / maxCount) * 100)),
      };
    });
  }, [adminItems]);

  const runPlaceholderAction = async (action, data) => {
    await placeholderAdminAction(action, data);
    notify(`${action} is a sample action only`, 'success');
  };

  const handleModeration = async (item, decision) => {
    setBusyId(item.id);
    try {
      await moderateSubmission({ opportunityId: item.id, decision });
      notify(
        decision === 'approve'
          ? `Approved and published "${item.title}".`
          : `Rejected and archived "${item.title}".`,
        'success',
      );
      await refreshAdminData();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Moderation failed.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleLifecycleChange = async (item, nextStatus) => {
    setBusyId(item.id);
    try {
      await transitionOpportunityStatus({ opportunityId: item.id, nextStatus });
      notify(
        nextStatus === 'published'
          ? `Published "${item.title}".`
          : `Archived "${item.title}".`,
        'success',
      );
      await refreshAdminData();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Status update failed.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (item) => {
    setBusyId(item.id);
    try {
      await deleteOpportunityRecord({ opportunityId: item.id });
      notify(`Deleted "${item.title}".`, 'info');
      await refreshAdminData();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Delete failed.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleSaveEditedItem = async (opportunityId, values) => {
    await updateOpportunityDetails({ opportunityId, values });
    notify(`Saved edits to "${values.title}".`, 'success');
    await refreshAdminData();
  };

  const handleSaveAndPublishItem = async (opportunityId, values) => {
    await updateOpportunityDetails({ opportunityId, values });
    await transitionOpportunityStatus({ opportunityId, nextStatus: 'published' });
    notify(`Updated and published "${values.title}".`, 'success');
    await refreshAdminData();
  };

  return (
    <div className="page-section admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-sidebar__title"><ShieldCheck size={19} /><strong>Admin CMS</strong></div>
        {adminSections.map((item) => <Link className={item.label === section ? 'admin-nav admin-nav--active' : 'admin-nav'} key={item.to} to={item.to}>{item.label}</Link>)}
      </aside>
      <section className="admin-main">
        <div className="page-heading">
          <div className="page-heading__copy">
            <span className="eyebrow">Module 2 / Content management</span>
            <h1>{section}</h1>
          </div>
          <Button variant="secondary" onClick={refreshAdminData} disabled={dataState === 'loading'}>
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </Button>
        </div>

        <div className="card-grid admin-stats">
          <StatTile label="Pending" value={String(counts.pending_review).padStart(2, '0')} tone="yellow" />
          <StatTile label="Drafts" value={String(counts.draft).padStart(2, '0')} />
          <StatTile label="Published" value={String(counts.published).padStart(2, '0')} tone="lime" />
          <StatTile label="Archived" value={String(counts.archived).padStart(2, '0')} />
        </div>

        {section === 'Review queue' && (
          <section className="admin-table-card">
            <div className="section-row">
              <h2>Pending review</h2>
              <Pill tone="yellow">{pendingItems.length} waiting</Pill>
            </div>
            {dataState === 'error' ? (
              <ErrorState
                title="Queue unavailable"
                action={<Button variant="primary" onClick={refreshAdminData}>Retry</Button>}
              >
                {dataError || 'Moderation records could not be loaded.'}
              </ErrorState>
            ) : dataState === 'loading' ? (
              <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card>
            ) : pendingItems.length === 0 ? (
              <EmptyState title="No submissions are waiting">
                New club and organizer submissions with pending_review status appear here.
              </EmptyState>
            ) : (
              <div className="responsive-table">
                <table>
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Organizer / Submitter</th>
                      <th>Category</th>
                      <th>Source</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingItems.map((item) => (
                      <tr key={item.id}>
                        <td data-label="Title"><strong>{item.title}</strong></td>
                        <td data-label="Organizer">{item.organizer} ({item.submittedByUid})</td>
                        <td data-label="Category"><CategoryBadge category={item.category} /></td>
                        <td data-label="Source">{SOURCE_LABELS[item.sourceType] || item.sourceType}</td>
                        <td data-label="Actions">
                          <div className="table-actions">
                            <Button
                              variant="lime"
                              disabled={busyId === item.id}
                              onClick={() => handleModeration(item, 'approve')}
                            >
                              Approve
                            </Button>
                            <Button
                              variant="coral"
                              disabled={busyId === item.id}
                              onClick={() => handleModeration(item, 'reject')}
                            >
                              Reject
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="lifecycle">
              <span className="eyebrow">Lifecycle</span>
              <Pill>Draft</Pill>
              <span>to</span>
              <Pill tone="lime">Published</Pill>
              <span>to</span>
              <Pill>Archived</Pill>
            </div>
          </section>
        )}

        {section === 'Content' && (
          <section className="admin-table-card">
            <div className="section-row">
              <h2>Content lifecycle</h2>
              <div className="news-tags" role="group" aria-label="Filter content by status">
                {CONTENT_STATUS_FILTERS.map((filter) => (
                  <button
                    key={filter.id}
                    type="button"
                    className={statusFilter === filter.id ? 'chip chip--active' : 'chip'}
                    onClick={() => setStatusFilter(filter.id)}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            </div>
            {dataState === 'error' ? (
              <ErrorState
                title="Content unavailable"
                action={<Button variant="primary" onClick={refreshAdminData}>Retry</Button>}
              >
                {dataError || 'Opportunity records could not be loaded.'}
              </ErrorState>
            ) : dataState === 'loading' ? (
              <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card>
            ) : contentRows.length === 0 ? (
              <EmptyState title="No content in this status">
                Switch status filters or import drafts from the Import tab.
              </EmptyState>
            ) : (
              <div className="responsive-table">
                <table>
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Organizer</th>
                      <th>Category</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contentRows.map((item) => (
                      <tr key={item.id}>
                        <td data-label="Title"><strong>{item.title}</strong></td>
                        <td data-label="Organizer">{item.organizer}</td>
                        <td data-label="Category"><CategoryBadge category={item.category} /></td>
                        <td data-label="Status"><StatusBadge status={item.status} /></td>
                        <td data-label="Actions">
                          <div className="table-actions">
                            <Button
                              variant="secondary"
                              disabled={busyId === item.id}
                              onClick={() => setEditingItem(item)}
                            >
                              <Pencil size={14} aria-hidden="true" />
                              Edit
                            </Button>
                            {item.status !== 'published' && (
                              <Button
                                variant="lime"
                                disabled={busyId === item.id}
                                onClick={() => handleLifecycleChange(item, 'published')}
                              >
                                Publish
                              </Button>
                            )}
                            {item.status !== 'archived' && (
                              <Button
                                variant="secondary"
                                disabled={busyId === item.id}
                                onClick={() => handleLifecycleChange(item, 'archived')}
                              >
                                Archive
                              </Button>
                            )}
                            <Button
                              variant="coral"
                              disabled={busyId === item.id}
                              onClick={() => handleDelete(item)}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {section === 'Import' && (
          <section className="section-block">
            <h2>Import tools</h2>
            <div className="card-grid import-grid">
              <ScraperImportPanel onImportComplete={refreshAdminData} />
              <CaptionFlyerImportPanel onImportComplete={refreshAdminData} />
              <Card className="import-card">
                <h2><Play />YouTube importer</h2>
                <Input
                  label="Search tutorials"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search CS tutorials"
                />
                <Button variant="primary" onClick={() => runPlaceholderAction('youtube-search-placeholder', { query })}>
                  <Search size={16} />Search
                </Button>
                <div className="video-result">
                  <span className="video-thumb" />
                  <div>
                    <strong>Sample video title</strong>
                    <p>12:40 / Example channel</p>
                  </div>
                  <Button variant="lime" onClick={() => runPlaceholderAction('youtube-save-placeholder', { query })}>
                    Save
                  </Button>
                </div>
              </Card>
            </div>
          </section>
        )}

        {section === 'YouTube' && (
          <Card className="admin-table-card youtube-admin">
            <h2>YouTube importer</h2>
            <p>Search verified tutorial results for the Learning Hub.</p>
            <Input
              label="Search tutorials"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Try a topic keyword"
            />
            <Button variant="primary" onClick={() => runPlaceholderAction('youtube-search-placeholder', { query })}>
              <Search size={16} />Search
            </Button>
            <div className="video-result">
              <span className="video-thumb" />
              <div>
                <strong>Sample tutorial result</strong>
                <p>12:40 / Example channel</p>
              </div>
              <Button variant="lime" onClick={() => runPlaceholderAction('youtube-save-placeholder', { query })}>
                Save resource
              </Button>
            </div>
          </Card>
        )}

        {section === 'Analytics' && (
          <div className="card-grid analytics-grid">
            <StatTile
              label="Published opportunities"
              value={String(counts.published).padStart(2, '0')}
              tone="lime"
              detail="Live in discovery directory"
            />
            <StatTile
              label="Drafts awaiting review"
              value={String(counts.draft).padStart(2, '0')}
              tone="cobalt"
              detail="Imported from scrapers or AI"
            />
            <StatTile
              label="Pending submissions"
              value={String(counts.pending_review).padStart(2, '0')}
              tone="yellow"
              detail="Club and organizer queue"
            />
            <StatTile
              label="Audit events logged"
              value={String(auditEntries.length).padStart(2, '0')}
              tone="violet"
              detail="Immutable admin trail"
            />
            <Card className="chart-card">
              <h2>Published listings by category</h2>
              <div className="bar-chart" aria-label="Published opportunities per category">
                {categoryBreakdown.map((entry) => (
                  <span
                    key={entry.category}
                    style={{ height: `${entry.heightPercent}%` }}
                    title={`${entry.category}: ${entry.count}`}
                  />
                ))}
              </div>
              <div className="admin-chart-legend">
                {categoryBreakdown.map((entry) => (
                  <Pill key={entry.category}>
                    {entry.category}: {entry.count}
                  </Pill>
                ))}
              </div>
            </Card>
          </div>
        )}

        {section === 'Audit log' && (
          <section className="admin-table-card">
            <div className="section-row">
              <h2>Audit log</h2>
              <Pill>Immutable</Pill>
            </div>
            {auditState === 'error' ? (
              <ErrorState
                title="Audit log unavailable"
                action={<Button variant="primary" onClick={refreshAdminData}>Retry</Button>}
              >
                {auditError || 'Audit entries could not be loaded.'}
              </ErrorState>
            ) : auditState === 'loading' ? (
              <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card>
            ) : auditEntries.length === 0 ? (
              <EmptyState title="No audit entries recorded">
                Moderation, publishing, archiving, and scrape imports are logged here automatically.
              </EmptyState>
            ) : (
              <div className="responsive-table">
                <table>
                  <thead>
                    <tr>
                      <th>Admin</th>
                      <th>Action</th>
                      <th>Target</th>
                      <th>When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditEntries.map((entry) => (
                      <tr key={entry.id}>
                        <td data-label="Admin">{entry.adminEmail}</td>
                        <td data-label="Action"><Pill tone="neutral">{entry.action}</Pill></td>
                        <td data-label="Target">{entry.targetCollection} / {entry.targetId}</td>
                        <td data-label="When">{formatAuditTimestamp(entry.timestamp)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {editingItem && (
          <OpportunityEditModal
            key={editingItem.id}
            item={editingItem}
            onClose={() => setEditingItem(null)}
            onSave={handleSaveEditedItem}
            onSaveAndPublish={handleSaveAndPublishItem}
          />
        )}
      </section>
    </div>
  );
}

function StatusBadge({ status }) {
  const tone =
    status === 'published'
      ? 'lime'
      : status === 'pending_review'
        ? 'yellow'
        : status === 'draft'
          ? 'cobalt'
          : 'neutral';
  return <Pill tone={tone}>{status}</Pill>;
}

function CategoryBadge({ category }) {
  const tone =
    category === 'Internship'
      ? 'cobalt'
      : category === 'Hackathon'
        ? 'yellow'
        : category === 'CTF'
          ? 'coral'
          : category === 'Certification'
            ? 'violet'
            : 'teal';
  return <Pill tone={tone}>{category}</Pill>;
}

export function NotFoundPage() {
  return <section className="page-section not-found"><Pill tone="yellow">404 / Not found</Pill><h1>This page is not in the sample app</h1><p>Try one of the linked sections, or return to the homepage.</p><Button as={Link} to="/" variant="primary">Go home <ArrowRight size={16} /></Button></section>;
}
