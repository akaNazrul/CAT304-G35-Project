import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type Auth,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import type { User, UserRole } from '../../types/schema.ts';
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from './client.ts';

export interface AuthSessionResult {
  user: FirebaseUser;
  profile: User;
  tokenRole: UserRole;
}

export interface ProfileOverrides {
  fullName?: string;
  interestTags?: string[];
  targetCareerSlug?: string;
}

export interface EmailSignInInput {
  email: string;
  password: string;
  keepSignedIn?: boolean;
}

export interface CreateAccountInput extends EmailSignInInput {
  fullName: string;
  interestTags?: string[];
  targetCareerSlug?: string;
}

export interface GoogleSignInInput {
  keepSignedIn?: boolean;
  interestTags?: string[];
  targetCareerSlug?: string;
}

export interface ProfileUpdateInput {
  fullName: string;
  interestTags: string[];
  targetCareerSlug: string;
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'We could not find that email and password. Check both and try again.',
  'auth/user-not-found': 'We could not find an account with that email address.',
  'auth/wrong-password': 'That password does not match this account. Try again or reset it.',
  'auth/email-already-in-use': 'An account with this email already exists. Try signing in instead.',
  'auth/weak-password': 'Choose a stronger password with at least 8 characters.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/too-many-requests': 'Too many attempts. Wait a moment before trying again.',
  'auth/popup-closed-by-user': 'Google sign-in was cancelled before finishing.',
  'auth/popup-blocked': 'Your browser blocked the sign-in popup. Redirecting to Google sign-in instead...',
  'auth/unauthorized-domain': 'This domain is not authorized for sign-in yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
  'auth/firebase-not-configured': 'Firebase is not configured in this environment yet.',
};

function requireFirebaseServices(): { auth: Auth; db: Firestore } {
  const auth = getFirebaseAuth();
  const db = getFirebaseDb();
  if (!auth || !db) {
    throw Object.assign(new Error('Firebase is not configured.'), {
      code: 'auth/firebase-not-configured',
    });
  }
  return { auth, db };
}

async function applyPersistence(auth: Auth, keepSignedIn = true): Promise<void> {
  const persistence = keepSignedIn ? browserLocalPersistence : browserSessionPersistence;
  await setPersistence(auth, persistence);
}

/** Maps a Firebase error object to a concise, user-friendly message. */
export function mapAuthError(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    if (error.code in AUTH_ERROR_MESSAGES) {
      return AUTH_ERROR_MESSAGES[error.code];
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Authentication failed. Please try again.';
}

/** Resolves the trusted role from the Firebase Auth ID token custom claim. */
export async function resolveTokenRole(firebaseUser: FirebaseUser): Promise<UserRole> {
  if (typeof firebaseUser.getIdTokenResult !== 'function') {
    return 'student';
  }
  try {
    const tokenResult = await firebaseUser.getIdTokenResult();
    return tokenResult.claims?.role === 'admin' ? 'admin' : 'student';
  } catch {
    return 'student';
  }
}

/** Reads the Firestore user profile at users/{uid}, or returns null if absent. */
export async function getUserProfile(uid: string): Promise<User | null> {
  const db = getFirebaseDb();
  if (!db) return null;
  const snapshot = await getDoc(doc(db, 'users', uid));
  return snapshot.exists() ? (snapshot.data() as User) : null;
}

/** Ensures a Firestore users/{uid} document exists, creating a default student profile if needed. */
export async function ensureUserProfile(
  firebaseUser: FirebaseUser,
  overrides: ProfileOverrides = {},
): Promise<User> {
  const { db } = requireFirebaseServices();
  const userRef = doc(db, 'users', firebaseUser.uid);
  const existing = await getDoc(userRef);
  if (existing.exists()) {
    return existing.data() as User;
  }

  const profileWrite = {
    fullName: overrides.fullName?.trim() || firebaseUser.displayName || 'Student',
    email: firebaseUser.email ?? '',
    role: 'student' as UserRole,
    interestTags: overrides.interestTags ?? [],
    targetCareerSlug: overrides.targetCareerSlug ?? '',
    createdAt: serverTimestamp(),
  };

  await setDoc(userRef, profileWrite);

  return {
    fullName: profileWrite.fullName,
    email: profileWrite.email,
    role: profileWrite.role,
    interestTags: profileWrite.interestTags,
    targetCareerSlug: profileWrite.targetCareerSlug,
    createdAt: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
  };
}

/** Signs in with email and password and loads the user's Firestore profile. */
export async function signInWithEmail({
  email,
  password,
  keepSignedIn = true,
}: EmailSignInInput): Promise<AuthSessionResult> {
  const { auth } = requireFirebaseServices();
  await applyPersistence(auth, keepSignedIn);
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  const [profile, tokenRole] = await Promise.all([
    ensureUserProfile(credential.user),
    resolveTokenRole(credential.user),
  ]);
  return { user: credential.user, profile, tokenRole };
}

/** Creates a Firebase Auth account, sets displayName, and stores a student profile in Firestore. */
export async function createAccountWithEmail({
  email,
  password,
  fullName,
  interestTags = [],
  targetCareerSlug = '',
  keepSignedIn = true,
}: CreateAccountInput): Promise<AuthSessionResult> {
  const { auth } = requireFirebaseServices();
  await applyPersistence(auth, keepSignedIn);
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const trimmedName = fullName.trim();
  if (trimmedName) {
    await updateProfile(credential.user, { displayName: trimmedName });
  }
  const profile = await ensureUserProfile(credential.user, {
    fullName: trimmedName,
    interestTags,
    targetCareerSlug,
  });
  const tokenRole = await resolveTokenRole(credential.user);
  return { user: credential.user, profile, tokenRole };
}

/** Signs in with Google popup without breaking the click gesture, falling back to redirect if blocked. */
export async function signInWithGoogle({
  keepSignedIn = true,
  interestTags = [],
  targetCareerSlug = '',
}: GoogleSignInInput = {}): Promise<AuthSessionResult | null> {
  const { auth } = requireFirebaseServices();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  let credential;
  try {
    // Do NOT await setPersistence before signInWithPopup: any await before window.open()
    // expires Chrome's transient user gesture and triggers auth/popup-blocked.
    credential = await signInWithPopup(auth, provider);
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'auth/popup-blocked') {
      if (!keepSignedIn) {
        await applyPersistence(auth, false).catch(() => {});
      }
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw error;
  }

  if (!keepSignedIn) {
    await applyPersistence(auth, false).catch(() => {});
  }

  const profile = await ensureUserProfile(credential.user, {
    interestTags,
    targetCareerSlug,
  });
  const tokenRole = await resolveTokenRole(credential.user);
  return { user: credential.user, profile, tokenRole };
}

/** Completes a Google redirect sign-in when returning from signInWithRedirect. */
export async function completeGoogleRedirectSignIn({
  interestTags = [],
  targetCareerSlug = '',
}: Omit<GoogleSignInInput, 'keepSignedIn'> = {}): Promise<AuthSessionResult | null> {
  const { auth } = requireFirebaseServices();
  const credential = await getRedirectResult(auth);
  if (!credential?.user) return null;

  const profile = await ensureUserProfile(credential.user, {
    interestTags,
    targetCareerSlug,
  });
  const tokenRole = await resolveTokenRole(credential.user);
  return { user: credential.user, profile, tokenRole };
}

/** Sends a Firebase password reset email to the given address. */
export async function sendPasswordReset(email: string): Promise<void> {
  const { auth } = requireFirebaseServices();
  await sendPasswordResetEmail(auth, email.trim());
}

/** Updates editable profile fields on users/{uid} and syncs displayName on the active Auth user. */
export async function updateUserProfile(
  uid: string,
  updates: ProfileUpdateInput,
): Promise<User | null> {
  const { auth, db } = requireFirebaseServices();
  const trimmedName = updates.fullName.trim();
  await setDoc(
    doc(db, 'users', uid),
    {
      fullName: trimmedName,
      interestTags: updates.interestTags,
      targetCareerSlug: updates.targetCareerSlug,
    },
    { merge: true },
  );

  if (auth.currentUser && auth.currentUser.uid === uid && trimmedName && auth.currentUser.displayName !== trimmedName) {
    await updateProfile(auth.currentUser, { displayName: trimmedName });
  }

  return getUserProfile(uid);
}

/** Signs out the current Firebase Auth user when configured. */
export async function signOutUser(): Promise<void> {
  const auth = getFirebaseAuth();
  if (auth) {
    await signOut(auth);
  }
}

/** Subscribes to Firebase Auth state changes and resolves the corresponding Firestore profile. */
export function subscribeToAuthState(
  onChange: (state: { user: FirebaseUser | null; profile: User | null; tokenRole: UserRole }) => void,
): () => void {
  const auth = getFirebaseAuth();
  if (!isFirebaseConfigured() || !auth) {
    return () => {};
  }

  let latestInvocation = 0;
  return onAuthStateChanged(auth, async (firebaseUser) => {
    const invocation = ++latestInvocation;
    if (!firebaseUser) {
      onChange({ user: null, profile: null, tokenRole: 'student' });
      return;
    }

    const [profile, tokenRole] = await Promise.all([
      getUserProfile(firebaseUser.uid).catch(() => null),
      resolveTokenRole(firebaseUser),
    ]);

    if (invocation === latestInvocation) {
      onChange({ user: firebaseUser, profile, tokenRole });
    }
  });
}
