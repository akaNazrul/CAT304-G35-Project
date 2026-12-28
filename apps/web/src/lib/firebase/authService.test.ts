import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockAuth = { currentUser: null as null | { uid: string; displayName: string | null } };
const mockDb = { name: 'mock-db' };

const authMocks = vi.hoisted(() => ({
  browserLocalPersistence: { type: 'LOCAL' },
  browserSessionPersistence: { type: 'SESSION' },
  createUserWithEmailAndPassword: vi.fn(),
  getRedirectResult: vi.fn().mockResolvedValue(null),
  GoogleAuthProvider: vi.fn(() => ({ providerId: 'google.com', setCustomParameters: vi.fn() })),
  onAuthStateChanged: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  setPersistence: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn().mockResolvedValue(undefined),
  signOut: vi.fn(),
  updateProfile: vi.fn(),
}));

const firestoreMocks = vi.hoisted(() => ({
  doc: vi.fn((_db, collectionName, id) => ({ path: `${collectionName}/${id}` })),
  getDoc: vi.fn(),
  serverTimestamp: vi.fn(() => ({ _methodName: 'serverTimestamp' })),
  setDoc: vi.fn(),
}));

vi.mock('firebase/auth', () => authMocks);
vi.mock('firebase/firestore', () => firestoreMocks);
vi.mock('./client.ts', () => ({
  isFirebaseConfigured: () => true,
  getFirebaseAuth: () => mockAuth,
  getFirebaseDb: () => mockDb,
}));

import {
  createAccountWithEmail,
  mapAuthError,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  updateUserProfile,
} from './authService.ts';

describe('authService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.currentUser = null;
    authMocks.setPersistence.mockResolvedValue(undefined);
    firestoreMocks.setDoc.mockResolvedValue(undefined);
  });

  it('signs in with email using local or session persistence and loads existing profile', async () => {
    const fakeUser = { uid: 'u1', email: 'student@usm.my', displayName: 'Aina' };
    const existingProfile = {
      fullName: 'Aina',
      email: 'student@usm.my',
      role: 'student',
      interestTags: ['Python'],
      targetCareerSlug: 'cybersecurity',
      createdAt: { seconds: 100, nanoseconds: 0 },
    };

    authMocks.signInWithEmailAndPassword.mockResolvedValue({ user: fakeUser });
    firestoreMocks.getDoc.mockResolvedValue({ exists: () => true, data: () => existingProfile });

    const result = await signInWithEmail({
      email: ' student@usm.my ',
      password: 'password123',
      keepSignedIn: false,
    });

    expect(authMocks.setPersistence).toHaveBeenCalledWith(mockAuth, authMocks.browserSessionPersistence);
    expect(authMocks.signInWithEmailAndPassword).toHaveBeenCalledWith(mockAuth, 'student@usm.my', 'password123');
    expect(result).toEqual({ user: fakeUser, profile: existingProfile, tokenRole: 'student' });
  });

  it('creates an account, updates displayName, and stores a student Firestore profile', async () => {
    const fakeUser = { uid: 'u2', email: 'new@usm.my', displayName: null };
    authMocks.createUserWithEmailAndPassword.mockResolvedValue({ user: fakeUser });
    authMocks.updateProfile.mockResolvedValue(undefined);
    firestoreMocks.getDoc.mockResolvedValue({ exists: () => false });

    const result = await createAccountWithEmail({
      email: 'new@usm.my',
      password: 'password123',
      fullName: 'Nurul Izzah',
      interestTags: ['React', 'Cloud'],
      targetCareerSlug: 'cloud-computing',
      keepSignedIn: true,
    });

    expect(authMocks.setPersistence).toHaveBeenCalledWith(mockAuth, authMocks.browserLocalPersistence);
    expect(authMocks.updateProfile).toHaveBeenCalledWith(fakeUser, { displayName: 'Nurul Izzah' });
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'users/u2' },
      expect.objectContaining({
        fullName: 'Nurul Izzah',
        email: 'new@usm.my',
        role: 'student',
        interestTags: ['React', 'Cloud'],
        targetCareerSlug: 'cloud-computing',
      }),
    );
    expect(result.profile.role).toBe('student');
  });

  it('preserves existing admin role and reads trusted custom claim when signing in with Google', async () => {
    const fakeUser = {
      uid: 'u3',
      email: 'admin@usm.my',
      displayName: 'Admin User',
      getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: 'admin' } }),
    };
    const adminProfile = {
      fullName: 'Admin User',
      email: 'admin@usm.my',
      role: 'admin',
      interestTags: [],
      targetCareerSlug: '',
      createdAt: { seconds: 100, nanoseconds: 0 },
    };

    authMocks.signInWithPopup.mockResolvedValue({ user: fakeUser });
    firestoreMocks.getDoc.mockResolvedValue({ exists: () => true, data: () => adminProfile });

    const result = await signInWithGoogle({ keepSignedIn: true });

    expect(firestoreMocks.setDoc).not.toHaveBeenCalled();
    expect(result?.profile.role).toBe('admin');
    expect(result?.tokenRole).toBe('admin');
  });

  it('falls back to Google redirect sign-in when browser blocks popup', async () => {
    authMocks.signInWithPopup.mockRejectedValueOnce({ code: 'auth/popup-blocked' });

    const result = await signInWithGoogle({ keepSignedIn: true });

    expect(result).toBeNull();
    expect(authMocks.signInWithRedirect).toHaveBeenCalledTimes(1);
  });

  it('sends password reset email, updates profile without modifying role, and signs out', async () => {
    mockAuth.currentUser = { uid: 'u1', displayName: 'Old Name' };
    firestoreMocks.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({
        fullName: 'New Name',
        email: 'u1@usm.my',
        role: 'student',
        interestTags: ['AI'],
        targetCareerSlug: 'artificial-intelligence',
        createdAt: { seconds: 100, nanoseconds: 0 },
      }),
    });

    await sendPasswordReset(' u1@usm.my ');
    expect(authMocks.sendPasswordResetEmail).toHaveBeenCalledWith(mockAuth, 'u1@usm.my');

    const updated = await updateUserProfile('u1', {
      fullName: ' New Name ',
      interestTags: ['AI'],
      targetCareerSlug: 'artificial-intelligence',
    });

    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'users/u1' },
      {
        fullName: 'New Name',
        interestTags: ['AI'],
        targetCareerSlug: 'artificial-intelligence',
      },
      { merge: true },
    );
    expect(authMocks.updateProfile).toHaveBeenCalledWith(mockAuth.currentUser, { displayName: 'New Name' });
    expect(updated?.fullName).toBe('New Name');

    await signOutUser();
    expect(authMocks.signOut).toHaveBeenCalledWith(mockAuth);
  });

  it('maps Firebase auth error codes to readable messages', () => {
    expect(mapAuthError({ code: 'auth/invalid-credential' })).toContain('could not find that email and password');
    expect(mapAuthError({ code: 'auth/email-already-in-use' })).toContain('already exists');
    expect(mapAuthError(new Error('Custom error'))).toBe('Custom error');
  });
});
