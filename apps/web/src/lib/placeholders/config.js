// Toggle placeholder (demo/mock) data vs live Cloud Firestore.
// - Explicit VITE_USE_PLACEHOLDERS=true  -> always use bundled demo data (used by tests & offline preview).
// - Explicit VITE_USE_PLACEHOLDERS=false -> always use live Firestore.
// - Unset in production build with Firebase env vars present -> automatically use live Firestore.
// - Unset in local dev -> use bundled demo data so newcomers can run the UI immediately.
const hasFirebaseEnv = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY &&
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN &&
    import.meta.env.VITE_FIREBASE_PROJECT_ID &&
    import.meta.env.VITE_FIREBASE_APP_ID,
);

const envFlag = import.meta.env.VITE_USE_PLACEHOLDERS;

export const USE_PLACEHOLDERS =
  envFlag === 'false'
    ? false
    : envFlag === 'true'
      ? true
      : !(import.meta.env.PROD && hasFirebaseEnv);

export const PREVIEW_ROLES = ['Guest', 'Student', 'Admin'];
