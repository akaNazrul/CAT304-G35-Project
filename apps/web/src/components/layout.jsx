import { useState } from 'react';
import { Bot, CodeXml, LogOut, Menu, Plus, X } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../contexts/AppContext.jsx';
import { isAdmin, isSignedIn } from '../lib/placeholders/placeholderAuth.js';
import { PREVIEW_ROLES } from '../lib/placeholders/config.js';
import { isFirebaseConfigured } from '../lib/firebase/client.ts';
import { Button, Skeleton } from './ui.jsx';

const navItems = [
  { to: '/opportunities', label: 'Opportunities' },
  { to: '/pathways', label: 'Pathways & Learning' },
  { to: '/news', label: 'News & Open Source' },
  { to: '/assistant', label: 'AI Assistant' },
  { to: '/tracker', label: 'My Tracker', signedIn: true },
  { to: '/admin/review', label: 'Admin', admin: true },
];

export function Header() {
  const [open, setOpen] = useState(false);
  const { role, previewRole, changeRole, user, userProfile, isAuthenticated, signOut } = useApp();
  const location = useLocation();
  const accountLabel = isAuthenticated ? (userProfile?.fullName || user?.displayName || role) : role;

  const handleSignOut = async () => {
    setOpen(false);
    await signOut();
  };

  return (
    <header className="site-header">
      <div className="site-header__top">
        <Link to="/" className="brand" aria-label="CS CareerPrep home" onClick={() => setOpen(false)}>
          <span className="brand__mark"><CodeXml size={22} aria-hidden="true" /></span>
          <span>CS CareerPrep</span>
        </Link>
        <div className="site-header__actions">
          <Button as={Link} to="/submit-opportunity" variant="secondary" className="desktop-action"><Plus size={16} />Submit an event</Button>
          {import.meta.env.DEV && !isAuthenticated && (
            <label className="role-preview">
              <span>DEV ONLY</span>
              <select aria-label="Development role preview" value={previewRole} onChange={(event) => changeRole(event.target.value)}>
                {PREVIEW_ROLES.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
          )}
          {isSignedIn(role) ? (
            <>
              <Button as={Link} to="/profile" variant="lime" className="desktop-action">{accountLabel}</Button>
              <Button variant="secondary" className="desktop-action" onClick={handleSignOut}>Sign out</Button>
            </>
          ) : (
            <Button as={Link} to="/sign-in" variant="secondary" className="desktop-action">Sign in</Button>
          )}
          <button className="menu-toggle" type="button" aria-label={open ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={open} aria-controls="primary-navigation" onClick={() => setOpen((value) => !value)}>
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      <nav id="primary-navigation" className={`primary-nav ${open ? 'primary-nav--open' : ''}`} aria-label="Main navigation">
        {navItems.filter((item) => (!item.signedIn || isSignedIn(role)) && (!item.admin || isAdmin(role))).map((item) => (
          <NavLink key={item.to} to={item.to} onClick={() => setOpen(false)} className={({ isActive }) => `nav-link ${isActive || location.pathname.startsWith(item.to + '/') ? 'nav-link--active' : ''}`}>
            {item.label}
          </NavLink>
        ))}
        <div className="primary-nav__mobile-actions">
          <Button as={Link} to="/submit-opportunity" variant="secondary" onClick={() => setOpen(false)}>Submit an opportunity</Button>
          {isSignedIn(role) && <Button variant="secondary" onClick={handleSignOut}><LogOut size={16} />Sign out</Button>}
          {!isSignedIn(role) && <Button as={Link} to="/sign-in" variant="primary" onClick={() => setOpen(false)}>Sign in</Button>}
        </div>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer__main">
        <div className="site-footer__intro">
          <Link className="site-footer__brand" to="/">CS CareerPrep</Link>
          <p>A student-controlled workspace for CS opportunities, career roadmaps and AI guidance.</p>
          <div className="site-footer__tags"><span>SDG 4</span><span>SDG 8</span></div>
        </div>
        <div>
          <span className="eyebrow">Explore</span>
          <Link to="/opportunities">Opportunities</Link>
          <Link to="/pathways">Pathways &amp; Learning</Link>
          <Link to="/news">News &amp; Open Source</Link>
        </div>
        <div>
          <span className="eyebrow">Your space</span>
          <Link to="/sign-in">Sign in</Link>
          <Link to="/tracker">My Tracker</Link>
          <Link to="/assistant">AI Assistant</Link>
          <Link to="/admin/review">Admin</Link>
        </div>
      </div>
      <div className="site-footer__bottom">
        <span>GROUP 35 / CAT304 / SCHOOL OF COMPUTER SCIENCES, USM</span>
        <span>AI REPLIES ARE GUIDANCE ONLY. CHECK OFFICIAL SOURCES.</span>
      </div>
    </footer>
  );
}

export function FloatingAssistant() {
  const location = useLocation();
  if (location.pathname.startsWith('/assistant')) return null;
  return <Link className="floating-assistant" to="/assistant" aria-label="Open AI Career Assistant"><Bot size={23} aria-hidden="true" /></Link>;
}

export function AppShell() {
  return (
    <div className="app-shell">
      <Header />
      <main id="main-content"><Outlet /></main>
      <Footer />
      <FloatingAssistant />
    </div>
  );
}

export function RouteGate({ admin = false, children }) {
  const { role, authLoading } = useApp();
  if (authLoading) {
    return (
      <section className="page-section gate-panel" role="status" aria-live="polite">
        <span className="eyebrow">Session check</span>
        <h1>Checking your account</h1>
        <Skeleton />
        <Skeleton />
      </section>
    );
  }

  const allowed = admin ? isAdmin(role) : isSignedIn(role);
  if (allowed) return children;

  const firebaseReady = isFirebaseConfigured();
  return (
    <section className="page-section gate-panel">
      <span className="eyebrow">{firebaseReady ? 'Account access' : 'Preview access'}</span>
      <h1>{admin ? 'Admin access required' : 'Sign in to open your space'}</h1>
      <p>
        {firebaseReady
          ? 'Sign in with an authorized account to view this page.'
          : 'Sign in with your account or use the DEV ONLY role preview in the header to explore this screen.'}
      </p>
      <Button as={Link} to="/sign-in" variant="primary">Open sign in</Button>
    </section>
  );
}
