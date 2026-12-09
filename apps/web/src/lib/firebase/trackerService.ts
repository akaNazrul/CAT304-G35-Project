import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp as FirestoreTimestamp,
} from 'firebase/firestore';
import type { Opportunity, ParticipationStatus, Timestamp, TrackerItem } from '../../types/schema.ts';
import { getFirebaseDb } from './client.ts';

function toFirestoreTimestamp(ts: Timestamp): FirestoreTimestamp {
  return new FirestoreTimestamp(ts.seconds, ts.nanoseconds);
}

/** Subscribes in real time to userTrackers/{uid}/items ordered by updatedAt descending. */
export function subscribeToTrackerItems(
  uid: string,
  onItems: (items: TrackerItem[]) => void,
  onError?: (error: Error) => void,
): () => void {
  const db = getFirebaseDb();
  if (!db || !uid) {
    onItems([]);
    return () => {};
  }

  const q = query(collection(db, 'userTrackers', uid, 'items'), orderBy('updatedAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((entry) => entry.data() as TrackerItem);
      onItems(items);
    },
    (error) => {
      if (onError) onError(error);
    },
  );
}

/** Saves an opportunity to userTrackers/{uid}/items/{oppId} with an immutable snapshot. */
export async function saveOpportunityToTracker(
  uid: string,
  opportunity: Opportunity,
  participationStatus: ParticipationStatus = 'Saved',
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error('Firebase is not configured.');

  const ref = doc(db, 'userTrackers', uid, 'items', opportunity.id);
  await setDoc(
    ref,
    {
      opportunityId: opportunity.id,
      opportunitySnapshot: {
        title: opportunity.title,
        organizer: opportunity.organizer,
        category: opportunity.category,
        deadline: toFirestoreTimestamp(opportunity.deadline),
        externalUrl: opportunity.externalUrl,
      },
      participationStatus,
      reminderDate: null,
      personalNotes: '',
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

/** Updates status, personalNotes, or reminderDate on a saved tracker item. */
export async function updateTrackerItem(
  uid: string,
  opportunityId: string,
  changes: {
    participationStatus?: ParticipationStatus;
    personalNotes?: string;
    reminderDate?: string | null;
  },
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error('Firebase is not configured.');

  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (changes.participationStatus !== undefined) {
    payload.participationStatus = changes.participationStatus;
  }
  if (changes.personalNotes !== undefined) {
    payload.personalNotes = changes.personalNotes;
  }
  if (changes.reminderDate !== undefined) {
    payload.reminderDate = changes.reminderDate
      ? FirestoreTimestamp.fromDate(new Date(`${changes.reminderDate}T09:00:00`))
      : null;
  }

  await setDoc(doc(db, 'userTrackers', uid, 'items', opportunityId), payload, { merge: true });
}
