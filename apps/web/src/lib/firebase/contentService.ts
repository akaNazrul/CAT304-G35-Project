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
import { USE_PLACEHOLDERS } from '../placeholders/config.js';
import {
  careerPaths as mockCareerPaths,
  learningResources as mockLearningResources,
} from '../placeholders/mock/mockData.ts';
import { getFirebaseDb, isFirebaseConfigured } from './client.ts';

/**
 * Mirrors opportunityService/newsOssService: demo data is served while
 * USE_PLACEHOLDERS is on, live Firestore only when it is off AND configured.
 */
export function shouldUseLiveFirebase(): boolean {
  return !USE_PLACEHOLDERS && isFirebaseConfigured();
}

/** Loads all career pathways from Firestore (or the bundled demo set). */
export async function fetchCareerPaths(): Promise<CareerPath[]> {
  if (!shouldUseLiveFirebase()) {
    return [...(mockCareerPaths as unknown as CareerPath[])];
  }
  const db = getFirebaseDb();
  if (!db) return [];
  const snapshot = await getDocs(collection(db, 'careerPaths'));
  return snapshot.docs.map((entry) => entry.data() as CareerPath);
}

/** Loads a single career pathway matching the given slug. */
export async function fetchCareerPathBySlug(slug: string): Promise<CareerPath | null> {
  if (!shouldUseLiveFirebase()) {
    return (
      (mockCareerPaths as unknown as CareerPath[]).find((path) => path.slug === slug) ?? null
    );
  }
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

/** Fetches published learning resources from learningResources (or the demo set). */
export async function fetchPublishedLearningResources(): Promise<LearningResource[]> {
  if (!shouldUseLiveFirebase()) {
    return [...(mockLearningResources as unknown as LearningResource[])];
  }
  const db = getFirebaseDb();
  if (!db) return [];
  const snapshot = await getDocs(
    query(collection(db, 'learningResources'), where('status', '==', 'published')),
  );
  return snapshot.docs.map((entry) => entry.data() as LearningResource);
}

/** Fetches published news and open-source items ordered newest first. */
export async function fetchPublishedNewsAndOss(): Promise<NewsAndOssItem[]> {
  if (!shouldUseLiveFirebase()) {
    const { newsAndOssItems } = await import('../placeholders/mock/mockData.ts');
    return (newsAndOssItems as unknown as NewsAndOssItem[]).filter(
      (item) => !item.status || item.status === 'published',
    );
  }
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
