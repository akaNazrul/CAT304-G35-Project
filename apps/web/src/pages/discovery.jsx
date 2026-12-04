import { useState } from 'react';
import { ArrowRight, BriefcaseBusiness, CodeXml, Flag, Gift, Mic, Plus, Search, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, Checkbox, Input, Pill, Select } from '../components/ui.jsx';
import { CategoryPill, OpportunityCard, StatTile } from '../components/domain.jsx';
import { opportunities, pendingOpportunities } from '../lib/placeholders/mock/mockData.ts';
import { placeholderSaveAction, placeholderSignIn } from '../lib/placeholders/placeholderActions.js';
import { OpportunitiesDirectory } from '../features/opportunities/OpportunitiesDirectory.jsx';
import { OpportunityDetail } from '../features/opportunities/OpportunityDetail.jsx';
import { SubmitOpportunityForm } from '../features/opportunities/SubmitOpportunityForm.jsx';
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
  const { role } = useApp();
  const closingSoon = opportunities.filter((item) => item.id !== 'sample-perks').slice(0, 3);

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
          <div className="section-row"><span className="eyebrow">Next up</span><span className="sample-note">Sample data</span></div>
          {closingSoon.map((item) => (
            <Link to={`/opportunities/${item.id}`} className="next-card" key={item.id}>
              <div><CategoryPill category={item.category} /><span className="eyebrow">{item.deadline.seconds ? `${item.category} sample` : 'Sample'}</span></div>
              <h2>{item.title}</h2><p>{item.organizer}</p>
            </Link>
          ))}
        </aside>
      </section>

      {role !== 'Guest' && (
        <section className="section-block">
          <PageIntro eyebrow="Your space / sample dashboard" title="Good to see you again" description="Your saved items, next deadlines, and roadmap progress in one place." />
          <div className="card-grid home-stats">
            <StatTile label="Saved items" value="08" detail="Across your tracker" />
            <StatTile label="Closing in 5 days" value="02" tone="coral" detail="Review your next steps" />
            <StatTile label="Roadmap progress" value="40%" tone="lime" detail="Cybersecurity path" />
            <StatTile label="Planning to apply" value="03" tone="yellow" detail="Keep your notes close" />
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

export function OpportunitiesPage() {
  return <OpportunitiesDirectory />;
}

export function OpportunityDetailPage() {
  return <OpportunityDetail />;
}

const interestOptions = ['React', 'Python', 'Cybersecurity', 'Cloud', 'Data', 'AI'];

export function AuthPage({ create = false }) {
  const [creating, setCreating] = useState(create);
  const [selected, setSelected] = useState(['Python', 'Cybersecurity']);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { notify } = useApp();
  const handleAuth = async (event) => {
    event.preventDefault();
    const result = await placeholderSignIn();
    notify(result.message);
  };
  const toggleInterest = (interest) => setSelected((current) => current.includes(interest) ? current.filter((value) => value !== interest) : [...current, interest]);

  return (
    <div className="page-section">
      <span className="eyebrow">Module 3 / Authentication preview</span>
      <h1>Sign in to track every deadline</h1>
      <div className="auth-layout">
        <Card className="auth-card">
          <div className="auth-tabs" role="tablist" aria-label="Account action">
            <button role="tab" aria-selected={!creating} className={!creating ? 'auth-tab auth-tab--active' : 'auth-tab'} onClick={() => setCreating(false)}>Sign in</button>
            <button role="tab" aria-selected={creating} className={creating ? 'auth-tab auth-tab--active' : 'auth-tab'} onClick={() => setCreating(true)}>Create account</button>
          </div>
          <form className="form-stack" onSubmit={handleAuth}>
            <Input label="Email" id="auth-email" type="email" placeholder="you@student.usm.my" value={email} onChange={(event) => setEmail(event.target.value)} required />
            {creating && <Input label="Full name" id="auth-name" placeholder="Your name" />}
            <Input label="Password" id="auth-password" type="password" placeholder="At least 8 characters" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required />
            {!creating && <div className="auth-inline"><Checkbox label="Keep me signed in" /><a href="#forgot" onClick={(event) => { event.preventDefault(); notify('Password reset is not connected yet'); }}>Forgot password?</a></div>}
            <Button type="submit" variant="primary">{creating ? 'Create account' : 'Sign in'} <ArrowRight size={17} /></Button>
          </form>
          <div className="or-divider"><span>or</span></div>
          <Button variant="secondary" className="full-width" onClick={() => notify('Sign-in is not connected yet')}>Continue with Google</Button>
          <div className="auth-error-preview"><span className="eyebrow">Error state preview</span><p>We could not find that email and password. Check both and try again.</p></div>
        </Card>
        <Card className="interest-card">
          <div className="section-row"><Pill tone="lime">Step 2 of 2</Pill><span className="sample-note">After sign up</span></div>
          <h2>What do you want to get into?</h2>
          <p>Pick your interests. The dashboard and AI assistant use them to suggest what to look at first.</p>
          <div className="interest-chips">{interestOptions.map((interest, index) => <button key={interest} onClick={() => toggleInterest(interest)} className={`interest-chip interest-chip--${['cobalt', 'yellow', 'coral', 'teal', 'violet', 'lime'][index]} ${selected.includes(interest) ? 'interest-chip--selected' : ''}`} aria-pressed={selected.includes(interest)}>{interest}</button>)}</div>
          <Select label="Target career (optional)" defaultValue=""><option value="">Not sure yet</option>{['Software Engineering', 'Cybersecurity', 'Data Analytics', 'Cloud Computing', 'Artificial Intelligence'].map((value) => <option key={value}>{value}</option>)}</Select>
          <div className="interest-actions"><Button variant="lime" onClick={() => notify('Interests saved to this preview')}>Save and continue <ArrowRight size={17} /></Button><Button variant="secondary" onClick={() => notify('You can set interests later')}>Skip for now</Button></div>
          <hr className="divider" /><p className="muted"><ShieldCheck size={18} aria-hidden="true" /> Your tracker and notes are private to your account.</p>
        </Card>
      </div>
    </div>
  );
}

export function SubmitOpportunityPage() {
  return <SubmitOpportunityForm />;
}

export function ProfilePage() {
  const { notify } = useApp();
  const [selected, setSelected] = useState(['React', 'Python', 'Cybersecurity']);
  const toggle = (value) => setSelected((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value]);
  return (
    <div className="page-section">
      <PageIntro eyebrow="Your profile" title="Interests and target career" description="These preferences personalize the dashboard and AI assistant." />
      <Card className="profile-card">
        <Input label="Full name" defaultValue="Sample Student" />
        <Input label="Email" defaultValue="student@example.test" readOnly />
        <h2>Your interests</h2>
        <div className="interest-chips">{interestOptions.map((value) => <button type="button" className={selected.includes(value) ? 'interest-chip interest-chip--selected' : 'interest-chip'} aria-pressed={selected.includes(value)} key={value} onClick={() => toggle(value)}>{value}</button>)}</div>
        <Select label="Target career" defaultValue="Cybersecurity"><option>Not sure yet</option>{['Software Engineering', 'Cybersecurity', 'Data Analytics', 'Cloud Computing', 'Artificial Intelligence'].map((value) => <option key={value}>{value}</option>)}</Select>
        <Button variant="primary" onClick={async () => { await placeholderSaveAction('save-profile', { interests: selected }); notify('Profile saved to this preview', 'success'); }}>Save changes</Button>
      </Card>
    </div>
  );
}

export function SubmissionQueuePreview() {
  return pendingOpportunities.map((item) => <div key={item.id}>{item.title}</div>);
}
