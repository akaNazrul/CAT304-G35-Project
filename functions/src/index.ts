import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { requireAdmin } from './shared/auth.js';
import { setAdminRoleRequestSchema } from './shared/validate.js';

if (!getApps().length) {
  initializeApp();
}

export { aiCareerChat } from './ai/aiCareerChat.js';
export { parseEventFlyerOrCaption } from './ingest/parseEventFlyerOrCaption.js';
export { scrapePublicEvents } from './ingest/scrapePublicEvents.js';
export { youtubeResourceSearch } from './youtube/youtubeResourceSearch.js';

export const setAdminRole = onCall(async (request) => {
  requireAdmin(request);
  const parsed = setAdminRoleRequestSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError('invalid-argument', 'Provide a valid uid.');
  }

  const auth = getAuth();
  const userRecord = await auth.getUser(parsed.data.uid);
  await auth.setCustomUserClaims(userRecord.uid, {
    ...(userRecord.customClaims ?? {}),
    role: 'admin',
  });
  await getFirestore()
    .collection('users')
    .doc(userRecord.uid)
    .set({ role: 'admin' }, { merge: true });

  return { uid: userRecord.uid, role: 'admin' };
});
