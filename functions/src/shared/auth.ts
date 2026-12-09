import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';

/** Ensures the caller is authenticated and returns their uid and email. */
export function requireAuth(request: CallableRequest): { uid: string; email: string } {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in to use this feature.');
  }
  return {
    uid: request.auth.uid,
    email: typeof request.auth.token.email === 'string' ? request.auth.token.email : '',
  };
}

/** Ensures the caller holds the custom claim role=admin. */
export function requireAdmin(request: CallableRequest): { uid: string; email: string } {
  const identity = requireAuth(request);
  if (request.auth?.token.role !== 'admin') {
    throw new HttpsError('permission-denied', 'Admin privileges are required.');
  }
  return identity;
}
