import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bot, CodeXml, GitBranch, Newspaper, Paperclip, Play, Search, Send, ShieldCheck, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Card, EmptyState, ErrorState, Input, Pill, Select, Skeleton } from '../components/ui.jsx';
import { StatTile } from '../components/domain.jsx';
import { isFirebaseConfigured } from '../lib/firebase/client.ts';
import {
  fetchAllOpportunitiesForAdmin,
  fetchAuditLogs,
  moderateOpportunity,
  saveYoutubeLearningResource,
} from '../lib/firebase/adminService.ts';
import { fetchPublishedNewsAndOss } from '../lib/firebase/contentService.ts';
import {
  askCareerAssistant,
  callParseEventFlyerOrCaption,
  callScrapePublicEvents,
  callYoutubeResourceSearch,
} from '../lib/firebase/functionsService.ts';
import { mapAuthError } from '../lib/firebase/authService.ts';
import { careerPaths, newsAndOssItems as mockNewsAndOss, opportunities, pendingOpportunities } from '../lib/placeholders/mock/mockData.ts';
import { placeholderAdminAction, placeholderAskAssistant } from '../lib/placeholders/placeholderActions.js';
import { useApp } from '../contexts/AppContext.jsx';
import './community.css';

const initialMessages = [
  { role: 'assistant', text: 'Hi. I can compare career tracks, suggest certifications and help you prepare for hackathons or CTFs. What would you like to know?' },
  { role: 'user', text: 'What should I learn first for cybersecurity?' },
  { role: 'assistant', text: 'Since you already like Python, start here:\n\n• Networking basics: IP, DNS, HTTP.\n• Linux command line.\n• Small Python scripts that read logs.\n• One beginner CTF to practise the above.\n\nPick certifications after that. Want a four-week plan?' },
];

export function AssistantPage() {
  const { notify, user, userProfile } = useApp();
  const firebaseReady = isFirebaseConfigured();
  const [messages, setMessages] = useState(initialMessages);
  const [message, setMessage] = useState('');
  const [thinking, setThinking] = useState(false);
  const [fallback, setFallback] = useState(false);

  const interests = userProfile?.interestTags?.length
    ? userProfile.interestTags
    : ['Cybersecurity', 'Python', 'Cloud', 'AI'];
  const targetPath = careerPaths.find((path) => path.slug === userProfile?.targetCareerSlug);

  const send = async (event) => {
    event.preventDefault();
    const text = message.trim();
    if (!text || thinking) return;

    if (firebaseReady && !user) {
      notify('Sign in to ask the AI Career Assistant');
      return;
    }

    const history = messages.slice(-10).map((item) => ({
      role: item.role,
      content: item.text,
    }));

    setMessages((current) => [...current, { role: 'user', text }]);
    setMessage('');
    setThinking(true);
    setFallback(false);

    try {
      const result = firebaseReady && user
        ? await askCareerAssistant(text, history)
        : await placeholderAskAssistant(text);
      setMessages((current) => [...current, { role: 'assistant', text: result.reply }]);
    } catch (error) {
      setFallback(true);
      notify(mapAuthError(error), 'error');
    } finally {
      setThinking(false);
    }
  };

  const retry = () => {
    setFallback(false);
    notify('Assistant is ready for another question');
  };

  return (
    <div className="page-section">
      <div className="page-heading"><div className="page-heading__copy"><span className="eyebrow">Module 3 / AI Career Assistant</span><h1>Ask about your next step</h1></div></div>
      <div className="assistant-layout">
        <aside className="assistant-profile">
          <Card>
            <h2>Your profile</h2><p>The assistant reads these to tailor its answers.</p>
            <span className="eyebrow">Interests</span><div className="stage-skills">{interests.map((tag) => <Pill key={tag} tone="lime">{tag}</Pill>)}</div>
            <Select label="Target career" value={targetPath?.slug || 'cybersecurity'} onChange={() => {}}>
              {careerPaths.map((path) => <option key={path.slug} value={path.slug}>{path.title}</option>)}
            </Select>
            <Button as={Link} to="/profile" variant="secondary">Edit interests</Button>
            <hr className="divider" /><span className="eyebrow">Usage</span><p>Up to 20 questions per hour</p><div className="usage-meter"><span /></div>
          </Card>
        </aside>
        <section className="chat-panel" aria-label="Career assistant chat">
          <header className="chat-panel__header"><div><Bot size={23} /><h2>Career Assistant</h2></div><Pill>Not a recruiter</Pill></header>
          <div className="chat-disclaimer"><ShieldCheck size={18} aria-hidden="true" /><strong>Advice only. Check deadlines, fees and requirements on the organizer's official page.</strong></div>
          <div className="chat-transcript" aria-live="polite">
            {messages.map((item, index) => <article className={`chat-bubble chat-bubble--${item.role}`} key={`${item.role}-${index}`}><span className="eyebrow">{item.role === 'assistant' ? 'Assistant' : 'You'}</span><p>{item.text}</p></article>)}
            {thinking && <div className="chat-thinking" role="status"><span>Assistant is thinking</span><i /><i /><i /></div>}
            {fallback && <div className="assistant-fallback"><strong>Fallback state</strong><p>The assistant could not answer right now. Try again in a moment.</p><Button variant="yellow" onClick={retry}>Try again</Button></div>}
          </div>
          <div className="chat-composer">
            <div className="prompt-suggestions">{['Compare two tracks', 'Which certificate first?', 'Prepare for a hackathon'].map((prompt) => <button type="button" key={prompt} onClick={() => setMessage(prompt)}>{prompt}</button>)}</div>
            <form onSubmit={send}><label className="sr-only" htmlFor="assistant-message">Ask about careers, skills or certifications</label><input id="assistant-message" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Ask about careers, skills or certifications" /><Button type="submit" variant="lime" disabled={!message.trim() || thinking}><Send size={17} />Send</Button></form>
            {!firebaseReady && <button type="button" className="preview-fallback" onClick={() => setFallback(true)}>Preview timeout fallback</button>}
          </div>
        </section>
      </div>
    </div>
  );
}

function NewsCard({ item }) {
  const isOss = item.entryType === 'oss';
  const dateLabel = item.publishedAt?.seconds
    ? new Date(item.publishedAt.seconds * 1000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : 'Recent';
  return (
    <article className="news-card">
      <div className="section-row"><Pill tone={isOss ? 'teal' : item.techTags[0] === 'AI' ? 'lime' : 'coral'}>{isOss ? item.repoLanguage : item.techTags[0]}</Pill><span className="eyebrow">{dateLabel}</span></div>
      {isOss && item.difficultyTag && <Pill tone="lime">{item.difficultyTag}</Pill>}
      <h2>{item.title}</h2><p>{item.summary}</p>
      <a className="nb-button nb-button--secondary" href={item.externalUrl} target="_blank" rel="noopener noreferrer">{isOss ? 'Open repository' : 'Read at source'} <ArrowRight size={16} /></a>
    </article>
  );
}

export function NewsPage() {
  const firebaseReady = isFirebaseConfigured();
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState('');
  const [activeTag, setActiveTag] = useState('All');
  const [listState, setListState] = useState(firebaseReady ? 'loading' : 'loaded');
  const [records, setRecords] = useState(() => (firebaseReady ? [] : mockNewsAndOss));

  useEffect(() => {
    if (!firebaseReady) return undefined;
    let active = true;
    setListState('loading');
    fetchPublishedNewsAndOss()
      .then((loaded) => {
        if (!active) return;
        setRecords(loaded);
        setListState(loaded.length ? 'loaded' : 'empty');
      })
      .catch(() => {
        if (active) setListState('error');
      });
    return () => {
      active = false;
    };
  }, [firebaseReady]);

  const items = useMemo(() => records.filter((item) => {
    const textMatches = `${item.title} ${item.summary}`.toLowerCase().includes(query.toLowerCase());
    const languageMatches = !language || item.repoLanguage === language;
    const tagMatches = activeTag === 'All' || item.techTags.includes(activeTag);
    return textMatches && languageMatches && tagMatches;
  }), [records, query, language, activeTag]);
  const news = items.filter((item) => item.entryType === 'news');
  const oss = items.filter((item) => item.entryType === 'oss');

  return (
    <div className="page-section">
      <div className="page-heading"><div className="page-heading__copy"><span className="eyebrow">Module 2 / News and open source</span><h1>Keep up. Start contributing.</h1><p>Short AI and CS news, plus beginner-friendly repositories to build your portfolio.</p></div></div>
      <form className="news-search" onSubmit={(event) => event.preventDefault()}>
        <label className="sr-only" htmlFor="news-search">Search news or repositories</label><input id="news-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search news or repositories" />
        <Select label="Repository language" value={language} onChange={(event) => setLanguage(event.target.value)}><option value="">All languages</option>{['Python', 'TypeScript', 'Go'].map((value) => <option key={value}>{value}</option>)}</Select>
        <Button type="submit" variant="primary"><Search size={17} />Search</Button>
      </form>
      <div className="news-columns">
        <section className="section-block">
          <div className="section-row"><h2><Newspaper size={23} />Tech news</h2><span className="sample-note">{firebaseReady ? 'Published' : 'Sample'}</span></div>
          <div className="news-tags">{['All', 'AI', 'Security', 'Cloud', 'Web'].map((tag) => <button type="button" key={tag} className={tag === activeTag ? 'chip chip--active' : 'chip'} onClick={() => setActiveTag(tag)}>{tag}</button>)}</div>
          {listState === 'error' ? <ErrorState title="News unavailable">News items could not be loaded.</ErrorState> :
            listState === 'loading' ? <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card> :
              news.length && listState !== 'empty' ? news.map((item) => <NewsCard item={item} key={item.title} />) : <EmptyState title="No news items match">Clear search or choose a different topic.</EmptyState>}
        </section>
        <section className="section-block">
          <div className="section-row"><h2><GitBranch size={23} />Beginner open source</h2><span className="sample-note">{firebaseReady ? 'Published' : 'Sample'}</span></div>
          <div className="news-tags"><Pill tone="teal">Good First Issue</Pill><Pill>Docs</Pill><Pill>Tests</Pill></div>
          {listState === 'error' ? <ErrorState title="Repositories unavailable">Repositories could not be loaded.</ErrorState> :
            listState === 'loading' ? <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card> :
              oss.length && listState !== 'empty' ? oss.map((item) => <NewsCard item={item} key={item.title} />) : <EmptyState title="No repositories match">Change the selected language or clear search.</EmptyState>}
        </section>
      </div>
      {!firebaseReady && (
        <>
          <div className="list-state-controls"><span className="eyebrow">List state preview</span>{['loaded', 'loading', 'empty', 'error'].map((value) => <button type="button" key={value} className={listState === value ? 'state-chip state-chip--active' : 'state-chip'} onClick={() => setListState(value)}>{value}</button>)}</div>
          <div className="sample-note">Every item above is fictional placeholder content.</div>
        </>
      )}
    </div>
  );
}

const adminSections = [
  { to: '/admin/review', label: 'Review queue' },
  { to: '/admin/content', label: 'Content' },
  { to: '/admin/import', label: 'Import' },
  { to: '/admin/youtube', label: 'YouTube' },
  { to: '/admin/analytics', label: 'Analytics' },
  { to: '/admin/audit', label: 'Audit log' },
];

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export function AdminPage({ section }) {
  const { notify, user } = useApp();
  const firebaseReady = isFirebaseConfigured();
  const liveMode = Boolean(firebaseReady && user);

  const [allOpportunities, setAllOpportunities] = useState(() => (liveMode ? [] : opportunities));
  const [pending, setPending] = useState(() => (liveMode ? [] : pendingOpportunities));
  const [auditEntries, setAuditEntries] = useState([]);
  const [scrapeSource, setScrapeSource] = useState('ctftime');
  const [caption, setCaption] = useState('');
  const [flyerPayload, setFlyerPayload] = useState(null);
  const [query, setQuery] = useState('');
  const [youtubeResults, setYoutubeResults] = useState([]);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState(() => (liveMode ? 'loading' : 'loaded'));

  const loadAdminData = useCallback(async () => {
    if (!liveMode) return;
    setState('loading');
    try {
      const [opps, logs] = await Promise.all([
        fetchAllOpportunitiesForAdmin(),
        fetchAuditLogs(25),
      ]);
      setAllOpportunities(opps);
      setPending(opps.filter((item) => item.status === 'pending_review'));
      setAuditEntries(logs);
      setState('loaded');
    } catch {
      setState('error');
    }
  }, [liveMode]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const runPlaceholderAction = async (action, data) => {
    await placeholderAdminAction(action, data);
    notify(`${action} is a sample action only`, 'success');
  };

  const moderate = async (item, nextStatus, auditAction) => {
    if (!liveMode) {
      await runPlaceholderAction(auditAction.toLowerCase(), { opportunityId: item.id });
      setPending((current) => current.filter((entry) => entry.id !== item.id));
      return;
    }

    setBusy(true);
    try {
      await moderateOpportunity(
        { uid: user.uid, email: user.email || 'admin' },
        item.id,
        nextStatus,
        auditAction,
      );
      notify(`Updated ${item.title} (${nextStatus})`, 'success');
      await loadAdminData();
    } catch (error) {
      notify(mapAuthError(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFlyerUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!liveMode) {
      notify('Flyer parsing is a placeholder');
      return;
    }
    try {
      const imageBase64 = await readFileAsBase64(file);
      const mimeType = ['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
        ? file.type
        : 'image/jpeg';
      setFlyerPayload({ imageBase64, mimeType, fileName: file.name });
      notify(`Attached ${file.name} for AI parsing`, 'info');
    } catch {
      notify('Could not read selected image', 'error');
    }
  };

  const importDraft = async (event) => {
    event.preventDefault();
    if (!caption.trim() && !flyerPayload) {
      notify('Add caption text or attach a flyer image before creating a draft', 'error');
      return;
    }

    if (!liveMode) {
      await runPlaceholderAction('parse-caption-placeholder', { caption });
      setCaption('');
      setDone(true);
      return;
    }

    setBusy(true);
    try {
      const res = await callParseEventFlyerOrCaption({
        ...(caption.trim() ? { caption: caption.trim() } : {}),
        ...(flyerPayload ? { imageBase64: flyerPayload.imageBase64, mimeType: flyerPayload.mimeType } : {}),
      });
      setCaption('');
      setFlyerPayload(null);
      setDone(true);
      notify(`Draft ${res.draftId} created`, 'success');
      await loadAdminData();
    } catch (error) {
      notify(mapAuthError(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const runImport = async () => {
    if (!liveMode) {
      await runPlaceholderAction('scrape-placeholder', { source: scrapeSource });
      setDone(true);
      return;
    }

    setBusy(true);
    try {
      const result = await callScrapePublicEvents(scrapeSource);
      setDone(true);
      notify(`Imported ${result.created} drafts (${result.skipped} skipped)`, 'success');
      await loadAdminData();
    } catch (error) {
      notify(mapAuthError(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const searchYoutube = async () => {
    if (!liveMode) {
      await runPlaceholderAction('youtube-search-placeholder', { query });
      return;
    }
    if (query.trim().length < 2) {
      notify('Enter at least 2 characters to search YouTube', 'error');
      return;
    }
    setBusy(true);
    try {
      const result = await callYoutubeResourceSearch(query.trim());
      setYoutubeResults(result.items);
    } catch (error) {
      notify(mapAuthError(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveYoutubeResult = async (video) => {
    if (!liveMode) {
      await runPlaceholderAction('youtube-save-placeholder', { query });
      return;
    }
    setBusy(true);
    try {
      await saveYoutubeLearningResource(
        { uid: user.uid, email: user.email || 'admin' },
        video,
      );
      notify(`Saved "${video.title}" to Learning Hub`, 'success');
      await loadAdminData();
    } catch (error) {
      notify(mapAuthError(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const draftsCount = allOpportunities.filter((item) => item.status === 'draft').length;
  const publishedCount = allOpportunities.filter((item) => item.status === 'published').length;
  const archivedCount = allOpportunities.filter((item) => item.status === 'archived').length;
  const contentRows = liveMode ? allOpportunities.slice(0, 12) : opportunities.slice(0, 4);

  return (
    <div className="page-section admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-sidebar__title"><ShieldCheck size={19} /><strong>Admin CMS</strong></div>
        {adminSections.map((item) => <Link className={item.label === section ? 'admin-nav admin-nav--active' : 'admin-nav'} key={item.to} to={item.to}>{item.label}</Link>)}
      </aside>
      <section className="admin-main">
        <div className="page-heading"><div className="page-heading__copy"><span className="eyebrow">Module 2 / Content management</span><h1>{section}</h1></div></div>
        <div className="card-grid admin-stats">
          <StatTile label="Pending" value={String(pending.length).padStart(2, '0')} tone="yellow" />
          <StatTile label="Drafts" value={String(liveMode ? draftsCount : 7).padStart(2, '0')} />
          <StatTile label="Published" value={String(liveMode ? publishedCount : 25).padStart(2, '0')} tone="lime" />
          <StatTile label="Archived" value={String(liveMode ? archivedCount : 3).padStart(2, '0')} />
        </div>

        {section === 'Review queue' && <section className="admin-table-card">
          <div className="section-row"><h2>Pending review</h2><span className="sample-note">{liveMode ? 'Live queue' : 'Sample data'}</span></div>
          {state === 'error' ? <div className="state-box state-box--error" role="alert"><h3>Queue unavailable</h3><p>Moderation records could not be loaded.</p></div> :
            state === 'loading' ? <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card> :
            state === 'empty' || !pending.length ? <EmptyState title="No submissions are waiting">New submissions appear in this queue.</EmptyState> :
              <div className="responsive-table"><table><thead><tr><th>Title</th><th>Submitted by</th><th>Category</th><th>Source</th><th>Actions</th></tr></thead><tbody>{pending.map((item) => <tr key={item.id}><td data-label="Title"><strong>{item.title}</strong></td><td data-label="Submitted by">{item.submittedByUid}</td><td data-label="Category"><CategoryBadge category={item.category} /></td><td data-label="Source">{item.sourceType}</td><td data-label="Actions"><div className="table-actions"><Button variant="lime" disabled={busy} onClick={() => moderate(item, 'published', 'APPROVE_SUBMISSION')}>Approve</Button><Button variant="coral" disabled={busy} onClick={() => moderate(item, 'archived', 'REJECT_SUBMISSION')}>Reject</Button></div></td></tr>)}</tbody></table></div>}
          {!liveMode && <div className="list-state-controls"><span className="eyebrow">Queue states</span>{['loaded', 'empty', 'error'].map((value) => <button type="button" key={value} className={state === value ? 'state-chip state-chip--active' : 'state-chip'} onClick={() => setState(value)}>{value}</button>)}</div>}
          <div className="lifecycle"><span className="eyebrow">Lifecycle</span><Pill>Draft</Pill><span>to</span><Pill tone="lime">Published</Pill><span>to</span><Pill>Archived</Pill></div>
        </section>}

        {section === 'Content' && <section className="admin-table-card">
          <div className="section-row"><h2>Content lifecycle</h2><Pill tone="lime">Moderation</Pill></div>
          {state === 'error' ? <ErrorState title="Content unavailable">Content could not be loaded.</ErrorState> :
            state === 'loading' ? <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card> :
              state === 'empty' || !contentRows.length ? <EmptyState title="No content to review">No records match this view.</EmptyState> :
                <div className="responsive-table"><table><thead><tr><th>Title</th><th>Organizer</th><th>Status</th><th>Action</th></tr></thead><tbody>{contentRows.map((item) => <tr key={item.id}><td data-label="Title">{item.title}</td><td data-label="Organizer">{item.organizer}</td><td data-label="Status">{item.status}</td><td data-label="Action"><div className="table-actions">{item.status !== 'published' && <Button variant="lime" disabled={busy} onClick={() => moderate(item, 'published', 'PUBLISH')}>Publish</Button>}{item.status !== 'archived' && <Button variant="secondary" disabled={busy} onClick={() => moderate(item, 'archived', 'ARCHIVE')}>Archive</Button>}</div></td></tr>)}</tbody></table></div>}
          {!liveMode && <div className="list-state-controls">{['loaded', 'loading', 'empty', 'error'].map((value) => <button type="button" key={value} className={state === value ? 'state-chip state-chip--active' : 'state-chip'} onClick={() => setState(value)}>{value}</button>)}</div>}
        </section>}

        {section === 'Import' && <section className="section-block">
          <h2>Import tools</h2>
          <div className="card-grid import-grid">
            <Card className="import-card"><h2><CodeXml />Scrape public events</h2><p>Creates drafts from public event pages. You review each one.</p><Select label="Source" value={scrapeSource} onChange={(event) => setScrapeSource(event.target.value)}><option value="ctftime">CTFtime</option><option value="uninet">UniNET MY</option></Select><Button variant="primary" loading={busy} onClick={runImport}>Run import</Button>{done && <Pill tone="lime">Drafts updated</Pill>}</Card>
            <Card className="import-card"><h2><Upload />Parse caption or flyer</h2><label className="field"><span className="field__label">Pasted caption</span><textarea className="field__control" rows="5" value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Paste event caption text" /></label><div className="table-actions"><label className="upload-button"><Paperclip size={17} />{flyerPayload ? flyerPayload.fileName : 'Upload flyer'}<input type="file" accept="image/*" onChange={handleFlyerUpload} /></label><Button variant="primary" loading={busy} onClick={importDraft}>Create draft</Button></div></Card>
            <Card className="import-card"><h2><Play />YouTube importer</h2><Input label="Search tutorials" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="e.g. Linux networking" /><Button variant="primary" loading={busy} onClick={searchYoutube}><Search size={16} />Search</Button>{(youtubeResults.length ? youtubeResults.slice(0, 1) : [{ videoId: 'sample', title: 'Sample video title', duration: '12:40', channel: 'Example channel', thumbnailUrl: '' }]).map((video) => <div className="video-result" key={video.videoId}><span className="video-thumb" /><div><strong>{video.title}</strong><p>{video.duration} / {video.channel}</p></div><Button variant="lime" disabled={busy} onClick={() => saveYoutubeResult(video)}>Save</Button></div>)}</Card>
          </div>
        </section>}

        {section === 'YouTube' && <Card className="admin-table-card youtube-admin"><h2>YouTube importer</h2><p>Search verified tutorials with duration and channel metadata.</p><Input label="Search tutorials" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try a CS topic keyword" /><Button variant="primary" loading={busy} onClick={searchYoutube}><Search size={17} />Search</Button>{(youtubeResults.length ? youtubeResults : [{ videoId: 'sample', title: 'Sample tutorial result', duration: '12:40', channel: 'Example channel', thumbnailUrl: '' }]).map((video) => <div className="video-result" key={video.videoId}><span className="video-thumb" /><div><strong>{video.title}</strong><p>{video.duration} / {video.channel}</p></div><Button variant="lime" disabled={busy} onClick={() => saveYoutubeResult(video)}>Save resource</Button></div>)}</Card>}

        {section === 'Analytics' && <div className="card-grid analytics-grid"><StatTile label="Published opportunities" value={String(liveMode ? publishedCount : 25).padStart(2, '0')} tone="lime" detail={liveMode ? 'Live count' : 'Sample analytics'} /><StatTile label="Drafts in queue" value={String(liveMode ? draftsCount : 7).padStart(2, '0')} tone="cobalt" detail="Waiting review" /><StatTile label="Archived items" value={String(liveMode ? archivedCount : 3).padStart(2, '0')} tone="violet" detail="Closed or rejected" /><StatTile label="Pending review" value={String(pending.length).padStart(2, '0')} tone="yellow" detail="Organizer queue" /><Card className="chart-card"><h2>Opportunity activity</h2><div className="bar-chart" aria-label="Sample weekly opportunity activity">{[40, 74, 56, 90, 62, 100, 72].map((height, index) => <span key={index} style={{ height: `${height}%` }} />)}</div><span className="sample-note">Activity distribution</span></Card></div>}

        {section === 'Audit log' && <section className="admin-table-card"><div className="section-row"><h2>Audit log</h2><span className="sample-note">Read only</span></div>
          {state === 'error' ? <ErrorState title="Audit log unavailable">Audit entries could not be loaded.</ErrorState> :
            state === 'loading' ? <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card> :
              state === 'empty' || (liveMode && !auditEntries.length) ? <EmptyState title="No audit entries">Admin activity will appear here.</EmptyState> :
                <div className="responsive-table"><table><thead><tr><th>Admin</th><th>Action</th><th>Target</th><th>When</th></tr></thead><tbody>{(liveMode ? auditEntries.map((entry, idx) => [entry.adminEmail || entry.adminUid, entry.action, `${entry.targetCollection} / ${entry.targetId}`, entry.timestamp?.seconds ? new Date(entry.timestamp.seconds * 1000).toLocaleString('en-GB') : `#${idx}`]) : [['admin@example.test', 'APPROVE', 'opportunities / A1', '10 min ago'], ['admin@example.test', 'SCRAPE IMPORT', 'opportunities / 3 drafts', '1 hour ago'], ['admin@example.test', 'REJECT', 'opportunities / B7', 'Yesterday'], ['admin@example.test', 'PUBLISH', 'learningResources / C2', 'Yesterday']]).map((row, rowIndex) => <tr key={`${row[1]}-${rowIndex}`}>{row.map((cell, index) => <td data-label={['Admin', 'Action', 'Target', 'When'][index]} key={`${index}-${cell}`}>{cell}</td>)}</tr>)}</tbody></table></div>}
          {!liveMode && <div className="list-state-controls">{['loaded', 'loading', 'empty', 'error'].map((value) => <button type="button" key={value} className={state === value ? 'state-chip state-chip--active' : 'state-chip'} onClick={() => setState(value)}>{value}</button>)}</div>}
        </section>}

        <div className="admin-placeholder-note"><ShieldCheck size={16} />{liveMode ? 'All moderation actions are recorded in auditLogs.' : 'Preview mode: connect Firebase and sign in as an admin to moderate live data.'}</div>
      </section>
    </div>
  );
}

function CategoryBadge({ category }) {
  const { category: _category } = { category };
  return <Pill tone={category === 'Hackathon' ? 'yellow' : category === 'CTF' ? 'coral' : 'teal'}>{_category}</Pill>;
}

export function NotFoundPage() {
  return <section className="page-section not-found"><Pill tone="yellow">404 / Not found</Pill><h1>This page is not in the sample app</h1><p>Try one of the linked sections, or return to the homepage.</p><Button as={Link} to="/" variant="primary">Go home <ArrowRight size={16} /></Button></section>;
}
