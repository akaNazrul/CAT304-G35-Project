import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getPreviewRole, setPreviewRole, toUiRole } from '../lib/placeholders/placeholderAuth.js';
import { isFirebaseConfigured } from '../lib/firebase/client.ts';
import { signOutUser, subscribeToAuthState } from '../lib/firebase/authService.ts';

const AppContext = createContext(null);

// Guests are the default, signed-out experience. There is no role switcher in the UI:
// the local preview role is only ever reseeded for tests or reset to Guest on sign-out.
export function AppProvider({ children }) {
  const [previewRole, updatePreviewRole] = useState(getPreviewRole);
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(() => isFirebaseConfigured());
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setAuthLoading(false);
      return undefined;
    }

    const unsubscribe = subscribeToAuthState(({ user: nextUser, profile }) => {
      setUser(nextUser);
      setUserProfile(profile);
      setAuthLoading(false);
    });

    return unsubscribe;
  }, []);

  const changeRole = useCallback((nextRole) => {
    updatePreviewRole(nextRole);
    setPreviewRole(nextRole);
  }, []);
  const notify = useCallback((message, tone = 'info') => {
    const id = Date.now();
    setToast({ message, tone, id });
    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 3600);
  }, []);

  const signOut = useCallback(async () => {
    if (user) {
      await signOutUser();
      setUser(null);
      setUserProfile(null);
      notify('Signed out', 'success');
      return;
    }

    changeRole('Guest');
    notify('Signed out of preview', 'info');
  }, [user, changeRole, notify]);

  const setSession = useCallback((nextUser, nextProfile) => {
    setUser(nextUser);
    setUserProfile(nextProfile);
    setAuthLoading(false);
  }, []);

  const isAuthenticated = Boolean(user);
  const role = isAuthenticated ? toUiRole(userProfile?.role) : previewRole;

  const value = useMemo(
    () => ({
      role,
      user,
      userProfile,
      setUserProfile,
      setSession,
      authLoading,
      isAuthenticated,
      signOut,
      notify,
      toast,
    }),
    [role, user, userProfile, setSession, authLoading, isAuthenticated, signOut, notify, toast],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
}

export function ToastViewport() {
  const { toast } = useApp();
  if (!toast) return null;
  return (
    <div className={`toast toast--${toast.tone}`} role="status" aria-live="polite">
      {toast.message}
    </div>
  );
}
