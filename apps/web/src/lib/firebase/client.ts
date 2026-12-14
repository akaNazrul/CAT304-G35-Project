import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, type Functions } from 'firebase/functions';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

let emulatorsConnected = false;

function maybeConnectEmulators(app: FirebaseApp): void {
  // Keep production builds offline-safe: Vite inlines this flag at build time,
  // so a stray VITE_USE_FIREBASE_EMULATOR=true can never ship to Hosting.
  if (emulatorsConnected || !import.meta.env.DEV || import.meta.env.VITE_USE_FIREBASE_EMULATOR !== 'true') {
    return;
  }

  connectAuthEmulator(getAuth(app), 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(getFirestore(app), '127.0.0.1', 8080);
  connectFunctionsEmulator(getFunctions(app), '127.0.0.1', 5001);
  emulatorsConnected = true;
}

/** Returns true when the required Vite Firebase client environment variables are set. */
export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId,
  );
}

/** Lazily returns the initialized Firebase App, or null if config is missing. */
export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) return null;
  return getApps().length ? getApp() : initializeApp(firebaseConfig);
}

/** Returns the Firebase Auth instance when configured, or null otherwise. */
export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) return null;
  maybeConnectEmulators(app);
  return getAuth(app);
}

/** Returns the Cloud Firestore instance when configured, or null otherwise. */
export function getFirebaseDb(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  maybeConnectEmulators(app);
  return getFirestore(app);
}

/** Returns the Firebase Functions instance when configured, or null otherwise. */
export function getFirebaseFunctions(): Functions | null {
  const app = getFirebaseApp();
  if (!app) return null;
  maybeConnectEmulators(app);
  return getFunctions(app);
}
