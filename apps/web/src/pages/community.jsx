import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bot, Pencil, Play, Plus, RefreshCw, Search, Send, ShieldCheck } from 'lucide-react';
import { httpsCallable } from 'firebase/functions';
import { Link } from 'react-router-dom';
import { Button, Card, EmptyState, ErrorState, Input, Pill, Select, Skeleton } from '../components/ui.jsx';
import { StatTile } from '../components/domain.jsx';
import { CaptionFlyerImportPanel } from '../features/admin/import/CaptionFlyerImportPanel.jsx';
import { ScraperImportPanel } from '../features/admin/import/ScraperImportPanel.jsx';
import { OpportunityEditModal } from '../features/admin/OpportunityEditModal.jsx';
import { NewsOssDirectory } from '../features/news-oss/NewsOssDirectory.jsx';
import {
  createNewsOrOssItem,
  fetchAdminNewsAndOss,
  updateNewsOrOssStatus,
} from '../features/news-oss/newsOssService.js';
import {
  createAdminOpportunity,
  deleteOpportunityRecord,
  fetchAdminOpportunities,
  fetchAuditLogs,
  moderateSubmission,
  transitionOpportunityStatus,
  updateOpportunityDetails,
} from '../features/opportunities/opportunityService.js';
import { saveYoutubeLearningResource } from '../lib/firebase/adminService.ts';
import { getFirebaseFunctions, isFirebaseConfigured } from '../lib/firebase.js';
import { mapAuthError, updateUserProfile } from '../lib/firebase/authService.ts';
import { USE_PLACEHOLDERS } from '../lib/placeholders/config.js';
import { careerPaths } from '../lib/placeholders/mock/mockData.ts';
import { OPPORTUNITY_CATEGORIES } from '../types/schema.ts';
import { useCareerChat } from '../features/ai-assistant/useCareerChat.js';
import { placeholderAdminAction } from '../lib/placeholders/placeholderActions.js';
import { useApp } from '../contexts/AppContext.jsx';
import './community.css';

const SAMPLE_YOUTUBE_RESULTS = [
  {
    videoId: 'sample-yt-01',
    title: 'Sample tutorial result',
    channel: 'Example channel',
    thumbnailUrl: '',
    duration: '12:40',
  },
];

export function AssistantPage() {
  const { user, userProfile, setUserProfile, authLoading, notify } = useApp();
  const {
    messages,
    message,
    setMessage,
    thinking,
    fallback,
    setFallback,
    errorMessage,
    disclaimer,
    send,
    sendPrompt,
    retry,
    firebaseReady,
    requiresSignIn,
    dailyQuestionCount,
    dailyLimitReached,
    dailyUsageReady,
    dailyUsageError,
    maxChars,
    quickPrompts,
  } = useCareerChat();
  const [targetCareer, setTargetCareer] = useState(userProfile?.targetCareerSlug || 'cybersecurity');
  const [savingTargetCareer, setSavingTargetCareer] = useState(false);
  const [targetCareerSaveError, setTargetCareerSaveError] = useState('');

  useEffect(() => {
    if (userProfile?.targetCareerSlug) {
      setTargetCareer(userProfile.targetCareerSlug);
    }
  }, [userProfile?.targetCareerSlug]);

  const interests = userProfile?.interestTags?.length
    ? userProfile.interestTags
    : ['Cybersecurity', 'Python', 'Cloud', 'AI'];
  const dailyUsagePercent = (dailyQuestionCount / 20) * 100;
  const dailyUsageTone = dailyQuestionCount >= 20
    ? 'full'
    : dailyQuestionCount >= 16
      ? 'warning'
      : 'normal';
  const chatDisabled = requiresSignIn || !dailyUsageReady || dailyLimitReached || Boolean(dailyUsageError) || thinking;

  const handleTargetCareerChange = async (event) => {
    const nextTargetCareer = event.target.value;
    const previousTargetCareer = targetCareer;
    setTargetCareer(nextTargetCareer);
    setTargetCareerSaveError('');

    if (!user || !isFirebaseConfigured()) {
      const error = 'Sign in to save your target career.';
      setTargetCareer(previousTargetCareer);
      setTargetCareerSaveError(error);
      notify(error, 'error');
      return;
    }

    setSavingTargetCareer(true);
    try {
      const updatedProfile = await updateUserProfile(user.uid, {
        fullName: userProfile?.fullName || user.displayName || 'Student',
        interestTags: userProfile?.interestTags ?? [],
        targetCareerSlug: nextTargetCareer,
      });
      if (!updatedProfile) throw new Error('Could not save your target career. Try again.');
      setUserProfile(updatedProfile);
    } catch (error) {
      const message = mapAuthError(error);
      setTargetCareer(previousTargetCareer);
      setTargetCareerSaveError(message);
      notify(message, 'error');
    } finally {
      setSavingTargetCareer(false);
    }
  };

  return (
    <div className="page-section">
      <div className="page-heading"><div className="page-heading__copy"><span className="eyebrow">Module 3 / AI Career Assistant</span><h1>Ask about your next step</h1></div></div>
      <div className={`assistant-layout${requiresSignIn ? ' assistant-layout--signed-out' : ''}`}>
        {!requiresSignIn && (
          <aside className="assistant-profile">
          <Card>
            <h2>Your profile</h2>
            <p>{firebaseReady ? 'The assistant reads these from your profile to tailor its advice.' : 'The assistant reads these to tailor its sample answers.'}</p>
            <span className="eyebrow">Interests</span>
            <div className="stage-skills">
              {interests.map((tag, index) => (
                <Pill key={tag} tone={index < 2 ? 'lime' : 'neutral'}>{tag}</Pill>
              ))}
            </div>
            <Select
              label="Target career"
              value={targetCareer}
              onChange={handleTargetCareerChange}
              disabled={savingTargetCareer}
            >
              {careerPaths.map((path) => <option key={path.slug} value={path.slug}>{path.title}</option>)}
            </Select>
            {savingTargetCareer && <span role="status">Saving target career...</span>}
            {targetCareerSaveError && <span role="alert">{targetCareerSaveError}</span>}
            <Button as={Link} to="/profile" variant="secondary">Edit interests</Button>
            <hr className="divider" />
            <span className="eyebrow">Daily question limit</span>
            <p className="usage-meter__summary">{dailyQuestionCount} / 20 questions used today</p>
            <div
              className={`usage-meter usage-meter--${dailyUsageTone}`}
              role="progressbar"
              aria-label="Daily AI question usage"
              aria-valuemin={0}
              aria-valuemax={20}
              aria-valuenow={dailyQuestionCount}
            >
              <span style={{ width: `${dailyUsagePercent}%` }} />
            </div>
            <p className="usage-meter__remaining">
              {dailyLimitReached
                ? 'Daily limit reached. It resets tomorrow.'
                : `${20 - dailyQuestionCount} remaining`}
            </p>
            {dailyUsageError && <p className="usage-meter__error" role="alert">{dailyUsageError}</p>}
          </Card>
          </aside>
        )}
        <section className="chat-panel" aria-label="Career assistant chat">
          <header className="chat-panel__header"><div><Bot size={23} /><h2>Career Assistant</h2></div><Pill>Not a recruiter</Pill></header>
          <div className="chat-disclaimer"><ShieldCheck size={18} aria-hidden="true" /><strong>{disclaimer}</strong></div>
          <div className="chat-transcript" aria-live="polite">
            {requiresSignIn && (
              <div className="assistant-access-card" role="status">
                <h3>{authLoading ? 'Checking your sign-in' : 'Sign in to start chatting'}</h3>
                <p>
                  {authLoading
                    ? 'Please wait while we check your account.'
                    : 'Your AI Career Assistant is available when you are signed in. Sign in to ask questions grounded in published opportunities and events.'}
                </p>
                {!authLoading && <Button as={Link} to="/sign-in" variant="primary">Sign in</Button>}
              </div>
            )}
            {!requiresSignIn && messages.map((item, index) => <article className={`chat-bubble chat-bubble--${item.role}`} key={`${item.role}-${index}`}><span className="eyebrow">{item.role === 'assistant' ? 'Assistant' : 'You'}</span><p>{item.text}</p></article>)}
            {!requiresSignIn && thinking && <div className="chat-thinking" role="status"><span>Assistant is thinking</span><i /><i /><i /></div>}
            {!requiresSignIn && fallback && <div className="assistant-fallback" role="alert"><strong>Assistant unavailable</strong><p>{errorMessage || 'The assistant could not complete your request. Try again in a moment.'}</p><Button variant="yellow" onClick={retry}>Try again</Button></div>}
            {!requiresSignIn && dailyLimitReached && (
              <div className="assistant-fallback assistant-fallback--limit" role="status">
                <strong>Daily question limit reached</strong>
                <p>You have used all 20 questions for today. Your limit resets tomorrow.</p>
              </div>
            )}
            {!requiresSignIn && dailyUsageError && <div className="assistant-fallback" role="alert">{dailyUsageError}</div>}
          </div>
          {!requiresSignIn && (
            <div className="chat-composer">
              <div className="prompt-suggestions">
                {quickPrompts.map((prompt) => (
                  <button
                    type="button"
                    key={prompt}
                    disabled={chatDisabled}
                    onClick={() => sendPrompt(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
              <form onSubmit={send}>
                <label className="sr-only" htmlFor="assistant-message">Ask about internships, career events or resume tips</label>
                <input
                  id="assistant-message"
                  maxLength={maxChars}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Ask about internships, events or resume tips"
                  disabled={chatDisabled}
                />
                <Button type="submit" variant="lime" disabled={!message.trim() || chatDisabled}><Send size={17} />Send</Button>
              </form>
              {!firebaseReady && (
                <button type="button" className="preview-fallback" onClick={() => setFallback(true)}>Preview timeout fallback</button>
              )}
            </div>
          )}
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
  const { notify, user } = useApp();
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
  const [creatingOpportunity, setCreatingOpportunity] = useState(false);
  const [newsItems, setNewsItems] = useState([]);
  const [newsState, setNewsState] = useState('loading');
  const [newsError, setNewsError] = useState('');
  const [showNewsForm, setShowNewsForm] = useState(false);
  const [newsForm, setNewsForm] = useState({
    entryType: 'news',
    title: '',
    summary: '',
    techTags: 'AI',
    repoLanguage: '',
    difficultyTag: '',
    externalUrl: '',
    status: 'published',
  });
  const [newsFormError, setNewsFormError] = useState('');
  const [newsSaving, setNewsSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [ytTrack, setYtTrack] = useState('software-engineering');
  const [ytLevel, setYtLevel] = useState('Beginner');
  const [ytResults, setYtResults] = useState(SAMPLE_YOUTUBE_RESULTS);
  const [ytSearching, setYtSearching] = useState(false);
  const [ytSavingId, setYtSavingId] = useState('');
  const firebaseReady = isFirebaseConfigured() && !USE_PLACEHOLDERS;

  const refreshAdminData = useCallback(async () => {
    setDataState('loading');
    setDataError('');

    try {
      const result = await fetchAdminOpportunities();
      setAdminItems(result.items);
      setCounts(result.counts);
      setDataState('loaded');
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'Unable to load opportunities.');
      setDataState('error');
    }

    if (section === 'Audit log' || section === 'Analytics') {
      setAuditState('loading');
      setAuditError('');
      try {
        const logs = await fetchAuditLogs({ maxItems: 50 });
        setAuditEntries(logs);
        setAuditState('loaded');
      } catch (error) {
        setAuditError(error instanceof Error ? error.message : 'Unable to load audit logs.');
        setAuditState('error');
      }
    }

    if (section === 'Content') {
      setNewsState('loading');
      setNewsError('');
      try {
        const entries = await fetchAdminNewsAndOss();
        setNewsItems(entries);
        setNewsState('loaded');
      } catch (error) {
        setNewsError(error instanceof Error ? error.message : 'Unable to load news and open source entries.');
        setNewsState('error');
      }
    }
  }, [section]);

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

  const handleYoutubeSearch = async () => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      notify('Enter at least 2 characters to search YouTube.', 'error');
      return;
    }
    if (!firebaseReady) {
      await runPlaceholderAction('youtube-search-placeholder', { query: trimmed });
      return;
    }
    const functions = getFirebaseFunctions();
    if (!functions) {
      notify('Cloud Functions client is not initialized.', 'error');
      return;
    }
    setYtSearching(true);
    try {
      const callable = httpsCallable(functions, 'youtubeResourceSearch');
      const response = await callable({ query: trimmed, maxResults: 5 });
      const items = response.data?.items || [];
      setYtResults(items);
      if (!items.length) {
        notify('No matching YouTube tutorials found.', 'info');
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : 'YouTube search failed.', 'error');
    } finally {
      setYtSearching(false);
    }
  };

  const handleSaveYoutubeResource = async (video) => {
    if (!firebaseReady) {
      await runPlaceholderAction('youtube-save-placeholder', { videoId: video.videoId });
      return;
    }
    if (!user?.uid) {
      notify('Admin sign in is required to save tutorials.', 'error');
      return;
    }
    setYtSavingId(video.videoId);
    try {
      await saveYoutubeLearningResource(
        { uid: user.uid, email: user.email || '' },
        video,
        ytTrack,
        ytLevel,
      );
      notify(`Saved "${video.title}" to Learning Hub.`, 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save tutorial.', 'error');
    } finally {
      setYtSavingId('');
    }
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

  const handleCreateAdminOpportunity = async (_id, values, status = 'draft') => {
    await createAdminOpportunity({ values, status });
    notify(
      status === 'published'
        ? `Created and published "${values.title}".`
        : `Saved draft "${values.title}".`,
      'success',
    );
    await refreshAdminData();
  };

  const handleCreateNewsOrOss = async (event) => {
    event.preventDefault();
    setNewsFormError('');
    setNewsSaving(true);
    try {
      await createNewsOrOssItem({ values: newsForm });
      notify(`Saved "${newsForm.title}" to newsAndOss.`, 'success');
      setNewsForm({
        entryType: 'news',
        title: '',
        summary: '',
        techTags: 'AI',
        repoLanguage: '',
        difficultyTag: '',
        externalUrl: '',
        status: 'published',
      });
      setShowNewsForm(false);
      await refreshAdminData();
    } catch (error) {
      setNewsFormError(error instanceof Error ? error.message : 'Unable to create entry.');
    } finally {
      setNewsSaving(false);
    }
  };

  const handleNewsStatusChange = async (item, nextStatus) => {
    setBusyId(item.id);
    try {
      await updateNewsOrOssStatus({ itemId: item.id, nextStatus });
      notify(
        nextStatus === 'published' ? `Published "${item.title}".` : `Archived "${item.title}".`,
        'success',
      );
      await refreshAdminData();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Status update failed.', 'error');
    } finally {
      setBusyId('');
    }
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
                              variant="secondary"
                              disabled={busyId === item.id}
                              onClick={() => setEditingItem(item)}
                            >
                              <Pencil size={14} aria-hidden="true" />
                              Edit
                            </Button>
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
          <>
          <section className="admin-table-card">
            <div className="section-row">
              <h2>Content lifecycle</h2>
              <div className="table-actions">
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
                <Button variant="primary" onClick={() => setCreatingOpportunity(true)}>
                  <Plus size={15} aria-hidden="true" />
                  New opportunity
                </Button>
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

          <section className="admin-table-card">
            <div className="section-row">
              <h2>News and open source</h2>
              <Button variant="secondary" onClick={() => setShowNewsForm((open) => !open)}>
                <Plus size={15} aria-hidden="true" />
                {showNewsForm ? 'Hide form' : 'New entry'}
              </Button>
            </div>

            {showNewsForm && (
              <form className="form-grid" onSubmit={handleCreateNewsOrOss} noValidate>
                {newsFormError && (
                  <div className="field--wide">
                    <ErrorState title="Validation error">{newsFormError}</ErrorState>
                  </div>
                )}
                <Select
                  label="Entry type"
                  name="news-entry-type"
                  value={newsForm.entryType}
                  onChange={(event) => setNewsForm((prev) => ({ ...prev, entryType: event.target.value }))}
                >
                  <option value="news">news</option>
                  <option value="oss">oss</option>
                </Select>
                <Select
                  label="Status"
                  name="news-status"
                  value={newsForm.status}
                  onChange={(event) => setNewsForm((prev) => ({ ...prev, status: event.target.value }))}
                >
                  <option value="published">published</option>
                  <option value="draft">draft</option>
                </Select>
                <Input
                  label="Entry title"
                  name="news-title"
                  value={newsForm.title}
                  onChange={(event) => setNewsForm((prev) => ({ ...prev, title: event.target.value }))}
                  required
                />
                <Input
                  label="Tech tags (comma-separated)"
                  name="news-tags"
                  value={newsForm.techTags}
                  onChange={(event) => setNewsForm((prev) => ({ ...prev, techTags: event.target.value }))}
                  required
                />
                <Input
                  label="Entry URL"
                  name="news-url"
                  type="url"
                  placeholder="https://example.com/article"
                  value={newsForm.externalUrl}
                  onChange={(event) => setNewsForm((prev) => ({ ...prev, externalUrl: event.target.value }))}
                  required
                />
                {newsForm.entryType === 'oss' && (
                  <>
                    <Input
                      label="Repo language"
                      name="news-repo-language"
                      placeholder="TypeScript"
                      value={newsForm.repoLanguage}
                      onChange={(event) => setNewsForm((prev) => ({ ...prev, repoLanguage: event.target.value }))}
                    />
                    <Input
                      label="Difficulty tag"
                      name="news-difficulty-tag"
                      placeholder="Good First Issue"
                      value={newsForm.difficultyTag}
                      onChange={(event) => setNewsForm((prev) => ({ ...prev, difficultyTag: event.target.value }))}
                    />
                  </>
                )}
                <label className="field field--wide" htmlFor="news-summary">
                  <span className="field__label">Summary</span>
                  <textarea
                    id="news-summary"
                    className="field__control"
                    rows="3"
                    value={newsForm.summary}
                    onChange={(event) => setNewsForm((prev) => ({ ...prev, summary: event.target.value }))}
                    required
                  />
                </label>
                <div className="table-actions field--wide">
                  <Button type="submit" variant="primary" loading={newsSaving}>
                    Save entry
                  </Button>
                </div>
              </form>
            )}

            {newsState === 'error' ? (
              <ErrorState
                title="News entries unavailable"
                action={<Button variant="primary" onClick={refreshAdminData}>Retry</Button>}
              >
                {newsError || 'News and open-source records could not be loaded.'}
              </ErrorState>
            ) : newsState === 'loading' ? (
              <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card>
            ) : newsItems.length === 0 ? (
              <EmptyState title="No news or open-source entries yet">
                Add a curated article or beginner repository using New entry.
              </EmptyState>
            ) : (
              <div className="responsive-table">
                <table>
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {newsItems.map((item) => (
                      <tr key={item.id}>
                        <td data-label="Title"><strong>{item.title}</strong></td>
                        <td data-label="Type"><Pill tone={item.entryType === 'oss' ? 'teal' : 'cobalt'}>{item.entryType}</Pill></td>
                        <td data-label="Status"><StatusBadge status={item.status} /></td>
                        <td data-label="Actions">
                          <div className="table-actions">
                            {item.status !== 'published' && (
                              <Button
                                variant="lime"
                                disabled={busyId === item.id}
                                onClick={() => handleNewsStatusChange(item, 'published')}
                              >
                                Publish
                              </Button>
                            )}
                            {item.status !== 'archived' && (
                              <Button
                                variant="secondary"
                                disabled={busyId === item.id}
                                onClick={() => handleNewsStatusChange(item, 'archived')}
                              >
                                Archive
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          </>
        )}

        {section === 'Import' && (
          <section className="section-block">
            <h2>Import tools</h2>
            <div className="card-grid import-grid">
              <ScraperImportPanel onImportComplete={refreshAdminData} />
              <CaptionFlyerImportPanel onImportComplete={refreshAdminData} />
              <YoutubeImporterCard
                className="import-card"
                compact
                query={query}
                onQueryChange={setQuery}
                ytTrack={ytTrack}
                onTrackChange={setYtTrack}
                ytLevel={ytLevel}
                onLevelChange={setYtLevel}
                ytSearching={ytSearching}
                ytResults={ytResults}
                ytSavingId={ytSavingId}
                onSearch={handleYoutubeSearch}
                onSave={handleSaveYoutubeResource}
              />
            </div>
          </section>
        )}

        {section === 'YouTube' && (
          <YoutubeImporterCard
            className="admin-table-card youtube-admin"
            query={query}
            onQueryChange={setQuery}
            ytTrack={ytTrack}
            onTrackChange={setYtTrack}
            ytLevel={ytLevel}
            onLevelChange={setYtLevel}
            ytSearching={ytSearching}
            ytResults={ytResults}
            ytSavingId={ytSavingId}
            onSearch={handleYoutubeSearch}
            onSave={handleSaveYoutubeResource}
          />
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

        {creatingOpportunity && (
          <OpportunityEditModal
            key="create-admin-opportunity"
            item={{}}
            mode="create"
            onClose={() => setCreatingOpportunity(false)}
            onSave={(_id, values) => handleCreateAdminOpportunity(_id, values, 'draft')}
            onSaveAndPublish={(_id, values) => handleCreateAdminOpportunity(_id, values, 'published')}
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

function YoutubeImporterCard({
  className,
  compact = false,
  query,
  onQueryChange,
  ytTrack,
  onTrackChange,
  ytLevel,
  onLevelChange,
  ytSearching,
  ytResults,
  ytSavingId,
  onSearch,
  onSave,
}) {
  return (
    <Card className={className}>
      <h2>{compact && <Play />}YouTube importer</h2>
      {!compact && <p>Search verified tutorial results for the Learning Hub.</p>}
      <Input
        label="Search tutorials"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder={compact ? 'Search CS tutorials' : 'Try a topic keyword'}
      />
      <div className="learning-filters">
        <Select label="Track" value={ytTrack} onChange={(event) => onTrackChange(event.target.value)}>
          {careerPaths.map((path) => <option key={path.slug} value={path.slug}>{path.title}</option>)}
        </Select>
        <Select label="Level" value={ytLevel} onChange={(event) => onLevelChange(event.target.value)}>
          {['Beginner', 'Intermediate', 'Advanced'].map((item) => <option key={item}>{item}</option>)}
        </Select>
      </div>
      <Button variant="primary" loading={ytSearching} onClick={onSearch}>
        <Search size={16} />Search
      </Button>
      {ytResults.map((video) => (
        <div className="video-result" key={video.videoId}>
          {video.thumbnailUrl ? (
            <img className="video-thumb" src={video.thumbnailUrl} alt={video.title} />
          ) : (
            <span className="video-thumb" />
          )}
          <div>
            <strong>{video.title}</strong>
            <p>{video.duration} / {video.channel}</p>
          </div>
          <Button
            variant="lime"
            disabled={ytSavingId === video.videoId}
            onClick={() => onSave(video)}
          >
            {compact ? 'Save' : 'Save resource'}
          </Button>
        </div>
      ))}
    </Card>
  );
}
