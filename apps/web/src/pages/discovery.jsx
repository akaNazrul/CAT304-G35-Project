import { useEffect, useState } from 'react';
import { ArrowRight, BriefcaseBusiness, CodeXml, Flag, Gift, Mic, Search, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, Checkbox, EmptyState, Input, Pill, Select, Skeleton } from '../components/ui.jsx';
import { CategoryPill, OpportunityCard, StatTile } from '../components/domain.jsx';
import { OpportunitiesDirectory } from '../features/opportunities/OpportunitiesDirectory.jsx';
import { OpportunityDetail } from '../features/opportunities/OpportunityDetail.jsx';
import { SubmitOpportunityForm } from '../features/opportunities/SubmitOpportunityForm.jsx';
import { getCountdown } from '../lib/countdown.ts';
import { careerPaths, opportunities, pendingOpportunities } from '../lib/placeholders/mock/mockData.ts';
import { placeholderSignIn, placeholderSaveAction } from '../lib/placeholders/placeholderActions.js';
import { createAccountSchema, profileUpdateSchema, signInSchema } from '../lib/schemas.ts';
import { isFirebaseConfigured } from '../lib/firebase/client.ts';
import { USE_PLACEHOLDERS } from '../lib/placeholders/config.js';
import {
  completeGoogleRedirectSignIn,
  createAccountWithEmail,
  mapAuthError,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  updateUserProfile,
} from '../lib/firebase/authService.ts';
import { fetchClosingSoonOpportunities } from '../lib/firebase/opportunitiesService.ts';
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
    firebaseReady
      ? []
      : [...opportunities].sort((a, b) => a.deadline.seconds - b.deadline.seconds).slice(0, 3),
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
        const deadline = item.opportunitySnapshot?.deadline;
        if (!deadline) return false;
        const countdown = getCountdown(deadline);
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
        <div className="section-row"><div><h2>Closing soon</h2><span className="sample-note">{firebaseReady ? 'Published opportunities' : 'Sample listings for layout only'}</span></div><Button as={Link} to="/opportunities" variant="secondary">See all <ArrowRight size={16} /></Button></div>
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

function extractZodFieldErrors(error) {
  return Object.fromEntries(error.issues.map((issue) => [issue.path[0], issue.message]));
}

export function AuthPage({ create = false }) {
  const navigate = useNavigate();
  const { isAuthenticated, user, userProfile, setSession, setUserProfile, notify } = useApp();
  const [creating, setCreating] = useState(create);
  const [step, setStep] = useState('account');
  const [selected, setSelected] = useState([]);
  const [targetCareerSlug, setTargetCareerSlug] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [savingPreferences, setSavingPreferences] = useState(false);

  useEffect(() => {
    setCreating(create);
    setStep('account');
    setAuthError('');
    setFieldErrors({});
  }, [create]);

  useEffect(() => {
    if (!userProfile) return;
    if (userProfile.interestTags?.length) setSelected(userProfile.interestTags);
    if (userProfile.targetCareerSlug) setTargetCareerSlug(userProfile.targetCareerSlug);
  }, [userProfile]);

  useEffect(() => {
    if (!isFirebaseConfigured() || typeof completeGoogleRedirectSignIn !== 'function') return undefined;
    let active = true;
    completeGoogleRedirectSignIn()
      .then((session) => {
        if (!active || !session) return;
        setSession(session.user, session.profile, session.tokenRole);
        notify('Signed in with Google', 'success');
        if (needsOnboarding(session.profile)) {
          setStep('interests');
        } else {
          navigate('/tracker');
        }
      })
      .catch((error) => {
        if (active) setAuthError(mapAuthError(error));
      });
    return () => {
      active = false;
    };
  }, [navigate, notify, setSession]);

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

  const needsOnboarding = (profile) =>
    !profile?.interestTags?.length && !profile?.targetCareerSlug;

  const handleAuth = async (event) => {
    event.preventDefault();
    const schema = creating ? createAccountSchema : signInSchema;
    const validation = schema.safeParse({ email, password, confirmPassword, fullName });
    if (!validation.success) {
      setFieldErrors(extractZodFieldErrors(validation.error));
      return;
    }

    setFieldErrors({});
    setAuthError('');

    if (!isFirebaseConfigured()) {
      const result = await placeholderSignIn();
      notify(result.message);
      setStep('interests');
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
      setSession(session.user, session.profile, session.tokenRole);
      notify(creating ? 'Account created. Personalize your interests next!' : 'Signed in successfully', 'success');

      if (creating || needsOnboarding(session.profile)) {
        setStep('interests');
      } else {
        navigate('/tracker');
      }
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
      setStep('interests');
      return;
    }

    setSubmitting(true);
    try {
      const session = await signInWithGoogle({
        keepSignedIn,
        interestTags: selected,
        targetCareerSlug,
      });
      if (!session) {
        notify('Redirecting to Google sign-in...', 'info');
        return;
      }
      setSession(session.user, session.profile, session.tokenRole);
      notify('Signed in with Google', 'success');
      if (needsOnboarding(session.profile)) {
        setStep('interests');
      } else {
        navigate('/tracker');
      }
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
      navigate('/opportunities');
      return;
    }

    setSavingPreferences(true);
    try {
      const updated = await updateUserProfile(user.uid, {
        fullName: userProfile?.fullName || fullName.trim() || user.displayName || 'Student',
        interestTags: selected,
        targetCareerSlug,
      });
      if (updated) setUserProfile(updated);
      notify('Preferences saved. Showing matching listings first.', 'success');
      navigate('/opportunities');
    } catch (error) {
      notify(mapAuthError(error), 'error');
    } finally {
      setSavingPreferences(false);
    }
  };

  return (
    <div className="page-section auth-page">
      <div className="auth-stepper" aria-label="Account setup progress">
        <Pill tone={step === 'account' ? 'cobalt' : 'lime'}>1. Account</Pill>
        <span className="auth-stepper__line" aria-hidden="true" />
        <Pill tone={step === 'interests' ? 'lime' : 'neutral'}>2. Interests</Pill>
      </div>
      <span className="eyebrow">Module 3 / Account access</span>
      <h1>
        {step === 'interests'
          ? 'What do you want to get into?'
          : creating
            ? 'Create your account'
            : 'Sign in to track every deadline'}
      </h1>
      <div className="auth-layout auth-layout--single">
        {step === 'account' ? (
          <Card className="auth-card">
            <div className="auth-tabs" role="tablist" aria-label="Account action">
              <button type="button" role="tab" aria-selected={!creating} className={!creating ? 'auth-tab auth-tab--active' : 'auth-tab'} onClick={() => switchMode(false)}>Sign in</button>
              <button type="button" role="tab" aria-selected={creating} className={creating ? 'auth-tab auth-tab--active' : 'auth-tab'} onClick={() => switchMode(true)}>Create account</button>
            </div>
            <form className="form-stack" onSubmit={handleAuth} noValidate>
              {creating && <Input label="Full name" id="auth-name" placeholder="Your name" value={fullName} onChange={(event) => setFullName(event.target.value)} error={fieldErrors.fullName} required />}
              <Input label="Email" id="auth-email" type="email" placeholder="you@student.usm.my" value={email} onChange={(event) => setEmail(event.target.value)} error={fieldErrors.email} required />
              <Input label="Password" id="auth-password" type="password" placeholder="At least 8 characters" value={password} onChange={(event) => setPassword(event.target.value)} error={fieldErrors.password} minLength={8} required />
              {creating && (
                <Input
                  label="Confirm password"
                  id="auth-confirm-password"
                  type="password"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  error={fieldErrors.confirmPassword}
                  minLength={8}
                  required
                />
              )}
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
        ) : (
          <Card className="interest-card">
            <div className="section-row"><Pill tone="lime">Step 2 of 2</Pill><span className="sample-note">{isAuthenticated ? 'Saved to profile' : 'Included on sign up'}</span></div>
            <p>Pick your interests. The dashboard, opportunities directory, roadmaps, and AI assistant use them to show relevant items first.</p>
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
        )}
      </div>
    </div>
  );
}

export function SubmitOpportunityPage() {
  return <SubmitOpportunityForm />;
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
    <div className="page-section profile-page">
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
