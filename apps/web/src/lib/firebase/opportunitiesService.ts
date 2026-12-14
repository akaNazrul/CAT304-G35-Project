import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  Timestamp as FirestoreTimestamp,
  where,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import type { Opportunity } from '../../types/schema.ts';
import type { OpportunitySubmission } from '../schemas.ts';
import { getFirebaseDb } from './client.ts';

export interface PaginatedOpportunities {
  items: Opportunity[];
  cursor: QueryDocumentSnapshot | null;
  hasMore: boolean;
}

function normalizeOpportunity(id: string, data: Record<string, unknown>): Opportunity {
  return {
    ...(data as Omit<Opportunity, 'id'>),
    id,
  };
}

/** Fetches a paginated slice (default 20) of published opportunities from Firestore. */
export async function fetchPublishedOpportunities(options?: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot | null;
  sortBy?: 'deadline' | 'updatedAt';
}): Promise<PaginatedOpportunities> {
  const db = getFirebaseDb();
  if (!db) {
    return { items: [], cursor: null, hasMore: false };
  }

  const pageSize = options?.pageSize ?? 20;
  const sortBy = options?.sortBy ?? 'deadline';
  const sortDirection = sortBy === 'deadline' ? 'asc' : 'desc';

  const constraints: QueryConstraint[] = [
    where('status', '==', 'published'),
    orderBy(sortBy, sortDirection),
    limit(pageSize + 1),
  ];
  if (options?.cursor) {
    constraints.push(startAfter(options.cursor));
  }

  try {
    const snapshot = await getDocs(query(collection(db, 'opportunities'), ...constraints));
    const docs = snapshot.docs;
    const hasMore = docs.length > pageSize;
    const pageDocs = hasMore ? docs.slice(0, pageSize) : docs;

    return {
      items: pageDocs.map((entry) => normalizeOpportunity(entry.id, entry.data())),
      cursor: pageDocs.length ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    if ((err as { code?: string })?.code === 'failed-precondition') {
      const fallbackSnap = await getDocs(
        query(collection(db, 'opportunities'), where('status', '==', 'published')),
      );
      const sorted = fallbackSnap.docs
        .map((entry) => normalizeOpportunity(entry.id, entry.data()))
        .sort((a, b) => {
          const aSec = sortBy === 'deadline' ? a.deadline?.seconds ?? 0 : b.updatedAt?.seconds ?? 0;
          const bSec = sortBy === 'deadline' ? b.deadline?.seconds ?? 0 : a.updatedAt?.seconds ?? 0;
          return aSec - bSec;
        });
      return {
        items: sorted.slice(0, pageSize),
        cursor: null,
        hasMore: false,
      };
    }
    throw err;
  }
}

/** Fetches the soonest-closing published opportunities for the home hero preview. */
export async function fetchClosingSoonOpportunities(maxCount = 3): Promise<Opportunity[]> {
  const result = await fetchPublishedOpportunities({ pageSize: maxCount, sortBy: 'deadline' });
  return result.items;
}

/** Fetches a single opportunity document by ID, or null if it does not exist. */
export async function fetchOpportunityById(id: string): Promise<Opportunity | null> {
  const db = getFirebaseDb();
  if (!db) return null;
  const snapshot = await getDoc(doc(db, 'opportunities', id));
  return snapshot.exists() ? normalizeOpportunity(snapshot.id, snapshot.data()) : null;
}

/** Submits a new opportunity for moderator review with status pending_review. */
export async function submitOpportunity(
  values: OpportunitySubmission,
  submittedByUid: string,
): Promise<{ id: string; status: 'pending_review' }> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firebase is not configured.');
  }

  const deadlineDate = new Date(`${values.deadline}T23:59:59`);
  const docRef = await addDoc(collection(db, 'opportunities'), {
    title: values.title,
    organizer: values.organizer,
    category: values.category,
    domainTag: values.domainTag,
    locationType: values.locationType,
    locationDetail: values.locationDetail,
    costType: values.costType,
    difficulty: values.difficulty,
    deadline: FirestoreTimestamp.fromDate(deadlineDate),
    externalUrl: values.externalUrl,
    description: values.description,
    sourceType: 'organizer_submission',
    status: 'pending_review',
    submittedByUid,
    updatedAt: serverTimestamp(),
  });

  return { id: docRef.id, status: 'pending_review' };
}
