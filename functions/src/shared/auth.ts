import { HttpsError } from 'firebase-functions/v2/https';

export interface AuthContextInfo {
  uid: string;
  email: string;
  role: string;
}

export function assertSignedIn(request: {
  auth?: { uid: string; token?: Record<string, unknown> } | null;
}): AuthContextInfo {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError('unauthenticated', 'Authentication is required to perform this action.');
  }
  const token = request.auth.token || {};
  return {
    uid: request.auth.uid,
    email: typeof token.email === 'string' ? token.email : '',
    role: typeof token.role === 'string' ? token.role : 'student',
  };
}

export function assertAdmin(request: {
  auth?: { uid: string; token?: Record<string, unknown> } | null;
}): AuthContextInfo {
  const authInfo = assertSignedIn(request);
  if (authInfo.role !== 'admin') {
    throw new HttpsError('permission-denied', 'Admin privileges are required to perform this action.');
  }
  return authInfo;
}
