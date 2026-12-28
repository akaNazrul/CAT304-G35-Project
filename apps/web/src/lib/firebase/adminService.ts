import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import type { AuditAction, AuditLog, Opportunity, OpportunityStatus } from '../../types/schema.ts';
import { getFirebaseDb } from './client.ts';

export interface AdminIdentity {
  uid: string;
  email: string;
}

/** Fetches all opportunities (all statuses) for admin moderation and lifecycle management. */
export async function fetchAllOpportunitiesForAdmin(): Promise<Opportunity[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const snapshot = await getDocs(
    query(collection(db, 'opportunities'), orderBy('updatedAt', 'desc')),
  );
  return snapshot.docs.map((entry) => ({
    ...(entry.data() as Omit<Opportunity, 'id'>),
    id: entry.id,
  }));
}

/** Updates an opportunity's lifecycle status and appends an immutable audit log entry. */
export async function moderateOpportunity(
  admin: AdminIdentity,
  opportunityId: string,
  nextStatus: OpportunityStatus,
  action: AuditAction,
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error('Firebase is not configured.');

  await updateDoc(doc(db, 'opportunities', opportunityId), {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });

  await addDoc(collection(db, 'auditLogs'), {
    adminUid: admin.uid,
    adminEmail: admin.email,
    action,
    targetCollection: 'opportunities',
    targetId: opportunityId,
    timestamp: serverTimestamp(),
  });
}

/** Fetches recent admin audit logs ordered newest first. */
export async function fetchAuditLogs(maxCount = 25): Promise<AuditLog[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const snapshot = await getDocs(
    query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), limit(maxCount)),
  );
  return snapshot.docs.map((entry) => entry.data() as AuditLog);
}

/** Saves an imported YouTube video as a published learningResource and logs the action. */
export async function saveYoutubeLearningResource(
  admin: AdminIdentity,
  video: {
    videoId: string;
    title: string;
    channel: string;
    thumbnailUrl: string;
    duration: string;
  },
  careerPathSlug = 'software-engineering',
  skillLevel: 'Beginner' | 'Intermediate' | 'Advanced' = 'Beginner',
): Promise<string> {
  const db = getFirebaseDb();
  if (!db) throw new Error('Firebase is not configured.');

  const ref = await addDoc(collection(db, 'learningResources'), {
    title: video.title,
    provider: video.channel,
    resourceType: 'YouTube',
    careerPathSlug,
    skillLevel,
    isFree: true,
    thumbnailUrl: video.thumbnailUrl || null,
    duration: video.duration || null,
    url: `https://www.youtube.com/watch?v=${video.videoId}`,
    status: 'published',
  });

  await addDoc(collection(db, 'auditLogs'), {
    adminUid: admin.uid,
    adminEmail: admin.email,
    action: 'PUBLISH',
    targetCollection: 'learningResources',
    targetId: ref.id,
    timestamp: serverTimestamp(),
  });

  return ref.id;
}
