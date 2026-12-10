// Toggle placeholder (demo/mock) data vs live Cloud Firestore.
// Set VITE_USE_PLACEHOLDERS=false in .env.local to run against real Firestore.
// Leave unset (or true) to browse the app with the bundled mock dataset.
export const USE_PLACEHOLDERS = import.meta.env.VITE_USE_PLACEHOLDERS !== 'false';
export const PREVIEW_ROLES = ['Guest', 'Student', 'Admin'];
