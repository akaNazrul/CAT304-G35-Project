import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

function initAdmin() {
  if (!getApps().length) {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT;
    initializeApp({
      credential: applicationDefault(),
      ...(projectId ? { projectId } : {}),
    });
  }
  return { auth: getAuth(), db: getFirestore() };
}

async function main() {
  const identifier = process.argv[2];
  if (!identifier) {
    console.error('Usage: npm run set-admin -- <user-email-or-uid>');
    process.exit(1);
  }

  const { auth, db } = initAdmin();
  const userRecord = identifier.includes('@')
    ? await auth.getUserByEmail(identifier)
    : await auth.getUser(identifier);

  await auth.setCustomUserClaims(userRecord.uid, {
    ...(userRecord.customClaims || {}),
    role: 'admin',
  });

  // Mirror role in users/{uid} for UI display (security rules check custom claim).
  await db.collection('users').doc(userRecord.uid).set(
    {
      email: userRecord.email || '',
      fullName: userRecord.displayName || 'Admin',
      role: 'admin',
    },
    { merge: true },
  );

  console.log(`Granted admin custom claim and mirrored role for ${userRecord.email || userRecord.uid}`);
}

main().catch((error) => {
  console.error('Failed to set admin role:', error);
  process.exit(1);
});
