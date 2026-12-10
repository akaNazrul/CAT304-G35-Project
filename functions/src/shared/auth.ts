import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';

export interface AuthContextInfo {
  uid: string;
  email: string;
  role: string;
}

/**
 * Minimal shape both the v2 `CallableRequest` and plain test doubles satisfy.
 * Keeping it structural lets unit tests pass `{ auth: { uid, token } }` objects
 * without importing firebase-functions types.
 */
export interface AuthCarrier {
  auth?: { uid: string; token?: Record<string, unknown> } | null;
}

export function assertSignedIn(request: AuthCarrier): AuthContextInfo {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError('unauthenticated', 'Sign in to use this feature.');
  }

  const token = request.auth.token ?? {};
  return {
    uid: request.auth.uid,
    email: typeof token.email === 'string' ? token.email : '',
    role: typeof token.role === 'string' ? token.role : 'student',
  };
}

export function assertAdmin(request: AuthCarrier): AuthContextInfo {
  const identity = assertSignedIn(request);
  if (identity.role !== 'admin') {
    throw new HttpsError('permission-denied', 'Admin privileges are required.');
  }
  return identity;
}

/** Ensures the caller is authenticated and returns their uid and email. */
export function requireAuth(request: CallableRequest): { uid: string; email: string } {
  const { uid, email } = assertSignedIn(request);
  return { uid, email };
}

/** Ensures the caller holds the custom claim role=admin. */
export function requireAdmin(request: CallableRequest): { uid: string; email: string } {
  const { uid, email } = assertAdmin(request);
  return { uid, email };
}
