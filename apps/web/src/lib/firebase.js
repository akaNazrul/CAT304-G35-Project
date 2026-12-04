import { getApp, getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

let emulatorsConnected = false;

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

export function getFirebaseApp() {
  if (!isFirebaseConfigured()) return null;
  return getApps().length ? getApp() : initializeApp(firebaseConfig);
}

function maybeConnectEmulators(auth, db, functions) {
  if (emulatorsConnected) return;
  if (import.meta.env.VITE_USE_FIREBASE_EMULATOR !== 'true') return;
  emulatorsConnected = true;
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}

export function getFirebaseAuth() {
  const app = getFirebaseApp();
  if (!app) return null;
  const auth = getAuth(app);
  const db = getFirestore(app);
  const functions = getFunctions(app);
  maybeConnectEmulators(auth, db, functions);
  return auth;
}

export function getFirebaseDb() {
  const app = getFirebaseApp();
  if (!app) return null;
  const auth = getAuth(app);
  const db = getFirestore(app);
  const functions = getFunctions(app);
  maybeConnectEmulators(auth, db, functions);
  return db;
}

export function getFirebaseFunctions() {
  const app = getFirebaseApp();
  if (!app) return null;
  const auth = getAuth(app);
  const db = getFirestore(app);
  const functions = getFunctions(app);
  maybeConnectEmulators(auth, db, functions);
  return functions;
}
