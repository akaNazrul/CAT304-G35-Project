import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import type { CareerPath, LearningResource, NewsAndOssItem } from '../../types/schema.ts';
import { getFirebaseDb } from './client.ts';

/** Loads all career pathways from Firestore. */
export async function fetchCareerPaths(): Promise<CareerPath[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const snapshot = await getDocs(collection(db, 'careerPaths'));
  return snapshot.docs.map((entry) => entry.data() as CareerPath);
}

/** Loads a single career pathway matching the given slug. */
export async function fetchCareerPathBySlug(slug: string): Promise<CareerPath | null> {
  const db = getFirebaseDb();
  if (!db) return null;
  const snapshot = await getDocs(
    query(collection(db, 'careerPaths'), where('slug', '==', slug), limit(1)),
  );
  return snapshot.empty ? null : (snapshot.docs[0].data() as CareerPath);
}

/** Reads completed stage IDs from userRoadmapProgress/{uid}. */
export async function fetchRoadmapProgress(uid: string): Promise<string[]> {
  const db = getFirebaseDb();
  if (!db || !uid) return [];
  const snapshot = await getDoc(doc(db, 'userRoadmapProgress', uid));
  if (!snapshot.exists()) return [];
  const data = snapshot.data() as { completedStageIds?: unknown };
  return Array.isArray(data.completedStageIds)
    ? data.completedStageIds.filter((item): item is string => typeof item === 'string')
    : [];
}

/** Saves completed stage IDs to userRoadmapProgress/{uid}. */
export async function saveRoadmapProgress(uid: string, completedStageIds: string[]): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error('Firebase is not configured.');
  await setDoc(
    doc(db, 'userRoadmapProgress', uid),
    {
      completedStageIds,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

/** Fetches published learning resources from learningResources. */
export async function fetchPublishedLearningResources(): Promise<LearningResource[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const snapshot = await getDocs(
    query(collection(db, 'learningResources'), where('status', '==', 'published')),
  );
  return snapshot.docs.map((entry) => entry.data() as LearningResource);
}

/** Fetches published news and open-source items ordered newest first. */
export async function fetchPublishedNewsAndOss(): Promise<NewsAndOssItem[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const snapshot = await getDocs(
    query(
      collection(db, 'newsAndOss'),
      where('status', '==', 'published'),
      orderBy('publishedAt', 'desc'),
    ),
  );
  return snapshot.docs.map((entry) => entry.data() as NewsAndOssItem);
}
