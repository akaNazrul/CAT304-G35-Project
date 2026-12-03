import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { getPreviewRole, setPreviewRole } from '../lib/placeholders/placeholderAuth.js';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [role, updateRole] = useState(getPreviewRole);
  const [toast, setToast] = useState(null);

  const changeRole = useCallback((nextRole) => {
    updateRole(nextRole);
    setPreviewRole(nextRole);
  }, []);

  const notify = useCallback((message, tone = 'info') => {
    const id = Date.now();
    setToast({ message, tone, id });
    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 3600);
  }, []);

  const value = useMemo(() => ({ role, changeRole, notify, toast }), [role, changeRole, notify, toast]);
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
