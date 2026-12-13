import { useMemo, useState, useEffect } from 'react';
import { ArrowRight, Bot, CodeXml, GitBranch, Newspaper, Paperclip, Play, Search, Send, ShieldCheck, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Card, EmptyState, ErrorState, Input, Pill, Select, Skeleton } from '../components/ui.jsx';
import { StatTile } from '../components/domain.jsx';
import { careerPaths, opportunities, pendingOpportunities } from '../lib/placeholders/mock/mockData.ts';
import { getNewsAndOssItems } from '../lib/firestoreData.js';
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

function NewsCard({ item }) {
  const isOss = item.entryType === 'oss';
  return (
    <article className="news-card">
      <div className="section-row"><Pill tone={isOss ? 'teal' : item.techTags[0] === 'AI' ? 'lime' : 'coral'}>{isOss ? item.repoLanguage : item.techTags[0]}</Pill><span className="eyebrow">{new Date(item.publishedAt.seconds * 1000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span></div>
      {isOss && item.difficultyTag && <Pill tone="lime">{item.difficultyTag}</Pill>}
      <h2>{item.title}</h2><p>{item.summary}</p>
      <a className="nb-button nb-button--secondary" href={item.externalUrl} target="_blank" rel="noopener noreferrer">{isOss ? 'Open repository' : 'Read at source'} <ArrowRight size={16} /></a>
    </article>
  );
}

function matchesSearch(item, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return `${item.title || ''} ${item.summary || ''} ${(item.techTags || []).join(' ')}`
    .toLowerCase()
    .includes(q);
}

export function NewsPage() {
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState('');
  const [activeTag, setActiveTag] = useState('All');
  const [activeOssTag, setActiveOssTag] = useState('All');
  const [allItems, setAllItems] = useState([]);
  const [listState, setListState] = useState('loading');

  useEffect(() => {
    getNewsAndOssItems()
      .then((data) => {
        setAllItems(data);
        setListState('loaded');
      })
      .catch((err) => {
        console.error('Failed to load newsAndOssItems:', err);
        setListState('error');
      });
  }, []);

  const availableLanguages = useMemo(() => {
    const langs = allItems
      .filter((item) => item.entryType === 'oss' && item.repoLanguage)
      .map((item) => item.repoLanguage);
    return [...new Set(langs)].sort();
  }, [allItems]);

  const news = useMemo(() => allItems.filter((item) => {
    if (item.entryType !== 'news') return false;
    const tagMatches =
      activeTag === 'All' ||
      (item.techTags || []).some((tag) =>
        tag.toLowerCase().includes(activeTag.toLowerCase())
      );
    return matchesSearch(item, query) && tagMatches;
  }), [allItems, query, activeTag]);

  const oss = useMemo(() => allItems.filter((item) => {
    if (item.entryType !== 'oss') return false;
    const languageMatches =
      !language ||
      (item.repoLanguage || '').toLowerCase() === language.toLowerCase();
    const ossTagMatches =
      activeOssTag === 'All' ||
      (item.difficultyTag || '').toLowerCase().includes(activeOssTag.toLowerCase()) ||
      (item.techTags || []).some((tag) =>
        tag.toLowerCase().includes(activeOssTag.toLowerCase())
      ) ||
      `${item.title || ''} ${item.summary || ''}`.toLowerCase().includes(activeOssTag.toLowerCase());
    return matchesSearch(item, query) && languageMatches && ossTagMatches;
  }), [allItems, query, language, activeOssTag]);

  return (
    <div className="page-section">
      <div className="page-heading"><div className="page-heading__copy"><span className="eyebrow">Module 2 / News and open source</span><h1>Keep up. Start contributing.</h1><p>Short AI and CS news, plus beginner-friendly repositories to build your portfolio.</p></div></div>
      <form className="news-search" onSubmit={(event) => event.preventDefault()}>
        <label className="sr-only" htmlFor="news-search">Search news or repositories</label><input id="news-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search news or repositories" />
        <Select label="Repository language" value={language} onChange={(event) => setLanguage(event.target.value)}>
        <option value="">All languages</option>
        {availableLanguages.map((value) => ( 
          <option key={value} value={value}>{value}</option>
        ))}
        </Select>
        <Button type="submit" variant="primary"><Search size={17} />Search</Button>
      </form>
      <div className="news-columns">
        <section className="section-block">
          <div className="section-row"><h2><Newspaper size={23} />Tech news</h2></div>
          <div className="news-tags">{['All', 'AI', 'Security', 'Cloud', 'Web'].map((tag) => <button key={tag} className={tag === activeTag ? 'chip chip--active' : 'chip'} onClick={() => setActiveTag(tag)}>{tag}</button>)}</div>
          {listState === 'error' ? <ErrorState title="News unavailable">Sample news items could not be loaded.</ErrorState> :
            listState === 'loading' ? <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card> :
              news.length && listState !== 'empty' ? news.map((item) => <NewsCard item={item} key={item.title} />) : <EmptyState title="No news items match">Clear search or choose a different topic.</EmptyState>}
        </section>
        <section className="section-block">
          <div className="section-row"><h2><GitBranch size={23} />Beginner open source</h2></div>
          <div className="news-tags">{
            ['All', 'Good First Issue', 'Docs', 'Tests'].map((tag) => (
              <button
                key={tag}
                className={tag === activeOssTag ? 'chip chip--active' : 'chip'}
                onClick={() => setActiveOssTag(tag)}
              >
              {tag}
            </button>))}
          </div>
          {listState === 'error' ? <ErrorState title="Repositories unavailable">Sample repositories could not be loaded.</ErrorState> :
            listState === 'loading' ? <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card> :
              oss.length && listState !== 'empty' ? oss.map((item) => <NewsCard item={item} key={item.title} />) : <EmptyState title="No repositories match">Change the selected language or clear search.</EmptyState>}
        </section>
      </div>
      <div className="list-state-controls"><span className="eyebrow">List state preview</span>{['loaded', 'loading', 'empty', 'error'].map((value) => <button key={value} className={listState === value ? 'state-chip state-chip--active' : 'state-chip'} onClick={() => setListState(value)}>{value}</button>)}</div>
      <div className="sample-note">Every item above is fictional placeholder content.</div>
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

export function AdminPage({ section }) {
  const { notify } = useApp();
  const [pending, setPending] = useState(pendingOpportunities);
  const [caption, setCaption] = useState('');
  const [query, setQuery] = useState('');
  const [done, setDone] = useState(false);
  const [state, setState] = useState('loaded');

  const runAction = async (action, data) => {
    await placeholderAdminAction(action, data);
    notify(`${action} is a sample action only`, 'success');
  };

  const moderate = async (item, action) => {
    await runAction(action, { opportunityId: item.id });
    setPending((current) => current.filter((entry) => entry.id !== item.id));
  };

  const importDraft = async (event) => {
    event.preventDefault();
    if (!caption.trim()) {
      notify('Add sample caption text before creating a draft', 'error');
      return;
    }
    await runAction('parse-caption-placeholder', { caption });
    setCaption('');
    setDone(true);
  };

  const runImport = async () => {
    await runAction('scrape-placeholder', { source: 'example' });
    setDone(true);
  };

  const contentRows = opportunities.slice(0, 4);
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
          <StatTile label="Drafts" value="07" />
          <StatTile label="Published" value="25" tone="lime" />
          <StatTile label="Archived" value="03" />
        </div>

        {section === 'Review queue' && <section className="admin-table-card">
          <div className="section-row"><h2>Pending review</h2><span className="sample-note">Sample data</span></div>
          {state === 'error' ? <div className="state-box state-box--error" role="alert"><h3>Queue unavailable</h3><p>Sample moderation records could not be loaded.</p></div> :
            state === 'empty' || !pending.length ? <EmptyState title="No submissions are waiting">New submissions appear in this sample queue.</EmptyState> :
              <div className="responsive-table"><table><thead><tr><th>Title</th><th>Submitted by</th><th>Category</th><th>Source</th><th>Actions</th></tr></thead><tbody>{pending.map((item) => <tr key={item.id}><td data-label="Title"><strong>{item.title}</strong></td><td data-label="Submitted by">club.rep@student.example</td><td data-label="Category"><CategoryBadge category={item.category} /></td><td data-label="Source">Submission</td><td data-label="Actions"><div className="table-actions"><Button variant="lime" onClick={() => moderate(item, 'approve-submission')}>Approve</Button><Button variant="coral" onClick={() => moderate(item, 'reject-submission')}>Reject</Button></div></td></tr>)}</tbody></table></div>}
          <div className="list-state-controls"><span className="eyebrow">Queue states</span>{['loaded', 'empty', 'error'].map((value) => <button key={value} className={state === value ? 'state-chip state-chip--active' : 'state-chip'} onClick={() => setState(value)}>{value}</button>)}</div>
          <div className="lifecycle"><span className="eyebrow">Lifecycle</span><Pill>Draft</Pill><span>to</span><Pill tone="lime">Published</Pill><span>to</span><Pill>Archived</Pill></div>
        </section>}

        {section === 'Content' && <section className="admin-table-card">
          <div className="section-row"><h2>Content lifecycle</h2><Pill tone="lime">Published</Pill></div>
          {state === 'error' ? <ErrorState title="Content unavailable">Sample content could not be loaded.</ErrorState> :
            state === 'loading' ? <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card> :
              state === 'empty' ? <EmptyState title="No content to review">No sample records match this view.</EmptyState> :
                <div className="responsive-table"><table><thead><tr><th>Title</th><th>Organizer</th><th>Status</th><th>Action</th></tr></thead><tbody>{contentRows.map((item) => <tr key={item.id}><td data-label="Title">{item.title}</td><td data-label="Organizer">{item.organizer}</td><td data-label="Status">{item.status}</td><td data-label="Action"><Button variant="secondary" onClick={() => runAction('archive-content', { id: item.id })}>Archive</Button></td></tr>)}</tbody></table></div>}
          <Button variant="primary" onClick={() => runAction('publish-content', {})}>Publish selected</Button>
          <div className="list-state-controls">{['loaded', 'loading', 'empty', 'error'].map((value) => <button key={value} className={state === value ? 'state-chip state-chip--active' : 'state-chip'} onClick={() => setState(value)}>{value}</button>)}</div>
        </section>}

        {section === 'Import' && <section className="section-block">
          <h2>Import tools</h2>
          <div className="card-grid import-grid">
            <Card className="import-card"><h2><CodeXml />Scrape public events</h2><p>Creates drafts from public event pages. You review each one.</p><Select label="Source" defaultValue="Example student portal"><option>Example student portal</option><option>Example CTF listing</option></Select><Button variant="primary" onClick={runImport}>Run sample import</Button>{done && <Pill tone="lime">Sample draft created</Pill>}</Card>
            <Card className="import-card"><h2><Upload />Parse caption or flyer</h2><label className="field"><span className="field__label">Pasted caption</span><textarea className="field__control" rows="5" value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Paste clearly fake sample copy" /></label><div className="table-actions"><label className="upload-button"><Paperclip size={17} />Upload flyer<input type="file" accept="image/*" onChange={() => notify('Flyer parsing is a placeholder')} /></label><Button variant="primary" onClick={importDraft}>Create draft</Button></div></Card>
            <Card className="import-card"><h2><Play />YouTube importer</h2><Input label="Search tutorials" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Sample search" /><Button variant="primary" onClick={() => runAction('youtube-search-placeholder', { query })}><Search size={16} />Search</Button><div className="video-result"><span className="video-thumb" /><div><strong>Sample video title</strong><p>12:40 / Example channel</p></div><Button variant="lime" onClick={() => runAction('youtube-save-placeholder', { query })}>Save</Button></div></Card>
          </div>
        </section>}

        {section === 'YouTube' && <Card className="admin-table-card youtube-admin"><h2>YouTube importer</h2><p>Search sample tutorial results. No YouTube API key or external request is used.</p><Input label="Search tutorials" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try a sample keyword" /><Button variant="primary" onClick={() => runAction('youtube-search-placeholder', { query })}><Search size={17} />Search</Button><div className="video-result"><span className="video-thumb" /><div><strong>Sample tutorial result</strong><p>12:40 / Example channel</p></div><Button variant="lime" onClick={() => runAction('youtube-save-placeholder', { query })}>Save resource</Button></div></Card>}

        {section === 'Analytics' && <div className="card-grid analytics-grid"><StatTile label="Published opportunities" value="25" tone="lime" detail="Sample analytics" /><StatTile label="Saved this month" value="136" tone="cobalt" detail="Illustrative count" /><StatTile label="Active roadmaps" value="42" tone="violet" detail="Illustrative count" /><StatTile label="Pending review" value={String(pending.length).padStart(2, '0')} tone="yellow" detail="Sample queue" /><Card className="chart-card"><h2>Opportunity activity</h2><div className="bar-chart" aria-label="Sample weekly opportunity activity">{[40, 74, 56, 90, 62, 100, 72].map((height, index) => <span key={index} style={{ height: `${height}%` }} />)}</div><span className="sample-note">Example activity only</span></Card></div>}

        {section === 'Audit log' && <section className="admin-table-card"><div className="section-row"><h2>Audit log</h2><span className="sample-note">Read only</span></div>
          {state === 'error' ? <ErrorState title="Audit log unavailable">Sample audit entries could not be loaded.</ErrorState> :
            state === 'loading' ? <Card className="skeleton-card"><Skeleton /><Skeleton /><Skeleton /></Card> :
              state === 'empty' ? <EmptyState title="No audit entries">Sample admin activity will appear here.</EmptyState> :
                <div className="responsive-table"><table><thead><tr><th>Admin</th><th>Action</th><th>Target</th><th>When</th></tr></thead><tbody>{[['admin@example.test', 'APPROVE', 'opportunities / A1', '10 min ago'], ['admin@example.test', 'SCRAPE IMPORT', 'opportunities / 3 drafts', '1 hour ago'], ['admin@example.test', 'REJECT', 'opportunities / B7', 'Yesterday'], ['admin@example.test', 'PUBLISH', 'learningResources / C2', 'Yesterday']].map((row) => <tr key={row[1]}>{row.map((cell, index) => <td data-label={['Admin', 'Action', 'Target', 'When'][index]} key={cell}>{cell}</td>)}</tr>)}</tbody></table></div>}
          <div className="list-state-controls">{['loaded', 'loading', 'empty', 'error'].map((value) => <button key={value} className={state === value ? 'state-chip state-chip--active' : 'state-chip'} onClick={() => setState(value)}>{value}</button>)}</div>
        </section>}

        <div className="admin-placeholder-note"><ShieldCheck size={16} />All moderation and import buttons show sample-only outcomes; no backend request is made.</div>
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
