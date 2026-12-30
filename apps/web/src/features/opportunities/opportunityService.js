import {
  Timestamp as FirestoreTimestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from '../../lib/firebase.js';
import { filterOpportunities } from '../../lib/filterOpportunities.ts';
import { formatDeadlineDateInput, parseDeadlineDateInput, toTimestamp } from '../../lib/dates.ts';
import { opportunitySubmissionSchema } from '../../lib/schemas.ts';
import { USE_PLACEHOLDERS } from '../../lib/placeholders/config.js';
import {
  archivedOpportunities as mockArchivedOpportunities,
  draftOpportunities as mockDraftOpportunities,
  initialAuditLogs as mockInitialAuditLogs,
  opportunities as mockOpportunities,
  pendingOpportunities as mockPendingOpportunities,
} from '../../lib/placeholders/mock/mockData.ts';

const PAGE_SIZE = 20;

function buildInitialOpportunities() {
  return [
    ...mockOpportunities,
    ...mockPendingOpportunities,
    ...mockDraftOpportunities,
    ...mockArchivedOpportunities,
  ];
}

let localOpportunities = buildInitialOpportunities();
let localAuditLogs = [...mockInitialAuditLogs];
const localTrackerItems = new Map();

export function resetLocalOpportunityStore() {
  localOpportunities = buildInitialOpportunities();
  localAuditLogs = [...mockInitialAuditLogs];
  localTrackerItems.clear();
}

function shouldUseLiveFirebase() {
  return !USE_PLACEHOLDERS && isFirebaseConfigured();
}

function normalizeDoc(snapshot) {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    ...data,
  };
}

export async function fetchPublishedOpportunities({
  category = '',
  domainTags = [],
  locationTypes = [],
  costTypes = [],
  difficulties = [],
  deadlineRange = 'all',
  sortBy = 'deadline',
  queryText = '',
  pageSize = PAGE_SIZE,
  cursor = null,
} = {}) {
  if (!shouldUseLiveFirebase()) {
    const published = localOpportunities.filter((item) => item.status === 'published');
    const filtered = filterOpportunities(published, {
      query: queryText,
      category,
      domainTags,
      locationTypes,
      costTypes,
      difficulties,
      deadlineRange,
      sortBy,
    });

    const offset = typeof cursor === 'number' ? cursor : 0;
    const pageItems = filtered.slice(offset, offset + pageSize);
    const nextOffset = offset + pageItems.length;

    return {
      items: pageItems,
      nextCursor: nextOffset < filtered.length ? nextOffset : null,
      hasMore: nextOffset < filtered.length,
      totalCount: filtered.length,
    };
  }

  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firestore is not initialized.');
  }

  const hasClientOnlyFilter = Boolean(
    queryText.trim() ||
      domainTags.length > 1 ||
      locationTypes.length > 1 ||
      costTypes.length > 1 ||
      difficulties.length > 0 ||
      deadlineRange !== 'all',
  );

  const constraints = [where('status', '==', 'published')];

  // Match PRD Section 10.1 starter composite indexes cleanly when single-select facets are active with deadline sort.
  if (sortBy === 'deadline') {
    if (category) {
      constraints.push(where('category', '==', category));
    } else if (domainTags.length === 1) {
      constraints.push(where('domainTag', '==', domainTags[0]));
    } else if (locationTypes.length === 1) {
      constraints.push(where('locationType', '==', locationTypes[0]));
    } else if (costTypes.length === 1) {
      constraints.push(where('costType', '==', costTypes[0]));
    }
  }

  constraints.push(orderBy(sortBy === 'updated' ? 'updatedAt' : 'deadline', sortBy === 'updated' ? 'desc' : 'asc'));

  if (!hasClientOnlyFilter) {
    if (cursor && typeof cursor !== 'number') {
      constraints.push(startAfter(cursor));
    }
    constraints.push(limit(pageSize));
  }
  // shortcut: client-side search/multi-facet fetches all published docs; move to server-side search past ~500 listings.

  try {
    const snapshot = await getDocs(query(collection(db, 'opportunities'), ...constraints));
    const rawDocs = snapshot.docs.map(normalizeDoc);
    const filtered = filterOpportunities(rawDocs, {
      query: queryText,
      category,
      domainTags,
      locationTypes,
      costTypes,
      difficulties,
      deadlineRange,
      sortBy,
    });

    if (hasClientOnlyFilter) {
      const offset = typeof cursor === 'number' ? cursor : 0;
      const pageItems = filtered.slice(offset, offset + pageSize);
      const nextOffset = offset + pageItems.length;
      return {
        items: pageItems,
        nextCursor: nextOffset < filtered.length ? nextOffset : null,
        hasMore: nextOffset < filtered.length,
        totalCount: filtered.length,
      };
    }

    const lastDoc = snapshot.docs.length === pageSize ? snapshot.docs[snapshot.docs.length - 1] : null;
    return {
      items: filtered,
      nextCursor: lastDoc,
      hasMore: Boolean(lastDoc),
      totalCount: filtered.length,
    };
  } catch (err) {
    // Fallback if composite indexes are not deployed yet: query published docs and filter/sort client-side.
    if (err?.code === 'failed-precondition') {
      const fallbackSnap = await getDocs(
        query(collection(db, 'opportunities'), where('status', '==', 'published')),
      );
      const filtered = filterOpportunities(fallbackSnap.docs.map(normalizeDoc), {
        query: queryText,
        category,
        domainTags,
        locationTypes,
        costTypes,
        difficulties,
        deadlineRange,
        sortBy,
      });
      const offset = typeof cursor === 'number' ? cursor : 0;
      const pageItems = filtered.slice(offset, offset + pageSize);
      const nextOffset = offset + pageItems.length;
      return {
        items: pageItems,
        nextCursor: nextOffset < filtered.length ? nextOffset : null,
        hasMore: nextOffset < filtered.length,
        totalCount: filtered.length,
      };
    }
    throw err;
  }
}

export async function fetchOpportunityById(opportunityId) {
  if (!opportunityId) return null;

  if (!shouldUseLiveFirebase()) {
    return localOpportunities.find((item) => item.id === opportunityId) || null;
  }

  const db = getFirebaseDb();
  if (!db) return null;

  const snap = await getDoc(doc(db, 'opportunities', opportunityId));
  if (!snap.exists()) return null;
  return normalizeDoc(snap);
}

export async function saveOpportunityToTracker({
  uid,
  opportunity,
  participationStatus = 'Saved',
}) {
  if (!opportunity?.id) {
    throw new Error('Opportunity is missing an id.');
  }

  const snapshotPayload = {
    title: opportunity.title,
    organizer: opportunity.organizer,
    category: opportunity.category,
    deadline: opportunity.deadline,
    externalUrl: opportunity.externalUrl,
  };

  if (!shouldUseLiveFirebase()) {
    const key = `${uid || 'preview-user'}:${opportunity.id}`;
    const existing = localTrackerItems.get(key);
    const entry = {
      opportunityId: opportunity.id,
      opportunitySnapshot: snapshotPayload,
      participationStatus,
      reminderDate: existing?.reminderDate ?? null,
      personalNotes: existing?.personalNotes ?? '',
      updatedAt: toTimestamp(new Date()),
    };
    localTrackerItems.set(key, entry);
    return { saved: true, item: entry };
  }

  const auth = getFirebaseAuth();
  const db = getFirebaseDb();
  const effectiveUid = uid || auth?.currentUser?.uid;
  if (!effectiveUid || !db) {
    throw new Error('Sign in is required to save opportunities.');
  }

  const itemRef = doc(db, 'userTrackers', effectiveUid, 'items', opportunity.id);
  const existing = await getDoc(itemRef);
  const existingData = existing.exists() ? existing.data() : {};

  await setDoc(
    itemRef,
    {
      opportunityId: opportunity.id,
      opportunitySnapshot: snapshotPayload,
      participationStatus,
      reminderDate: existingData.reminderDate ?? null,
      personalNotes: existingData.personalNotes ?? '',
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  return { saved: true, participationStatus };
}

export async function getTrackedItemStatus({ uid, opportunityId }) {
  if (!opportunityId) return null;

  if (!shouldUseLiveFirebase()) {
    const key = `${uid || 'preview-user'}:${opportunityId}`;
    return localTrackerItems.get(key)?.participationStatus || null;
  }

  const auth = getFirebaseAuth();
  const db = getFirebaseDb();
  const effectiveUid = uid || auth?.currentUser?.uid;
  if (!effectiveUid || !db) return null;

  const itemRef = doc(db, 'userTrackers', effectiveUid, 'items', opportunityId);
  const snap = await getDoc(itemRef);
  return snap.exists() ? snap.data().participationStatus || null : null;
}

export async function fetchSavedOpportunityIds({ uid } = {}) {
  if (!shouldUseLiveFirebase()) {
    const prefix = `${uid || 'preview-user'}:`;
    const ids = new Set();
    for (const [key, entry] of localTrackerItems.entries()) {
      if (key.startsWith(prefix) && entry?.participationStatus && entry.participationStatus !== 'Not interested') {
        ids.add(entry.opportunityId);
      }
    }
    return ids;
  }

  const auth = getFirebaseAuth();
  const db = getFirebaseDb();
  const effectiveUid = uid || auth?.currentUser?.uid;
  if (!effectiveUid || !db) return new Set();

  const snapshot = await getDocs(collection(db, 'userTrackers', effectiveUid, 'items'));
  const ids = new Set();
  snapshot.docs.forEach((docSnap) => {
    const data = docSnap.data();
    if (data?.participationStatus && data.participationStatus !== 'Not interested') {
      ids.add(data.opportunityId || docSnap.id);
    }
  });
  return ids;
}

export async function removeOpportunityFromTracker({ uid, opportunityId }) {
  if (!opportunityId) {
    throw new Error('Opportunity is missing an id.');
  }

  if (!shouldUseLiveFirebase()) {
    const key = `${uid || 'preview-user'}:${opportunityId}`;
    localTrackerItems.delete(key);
    return { removed: true };
  }

  const auth = getFirebaseAuth();
  const db = getFirebaseDb();
  const effectiveUid = uid || auth?.currentUser?.uid;
  if (!effectiveUid || !db) {
    throw new Error('Sign in is required to update your tracker.');
  }

  await deleteDoc(doc(db, 'userTrackers', effectiveUid, 'items', opportunityId));
  return { removed: true };
}

export async function submitOpportunity({ uid, values }) {
  const { fields, deadlineDate } = parseAndNormalizeOpportunity(values);

  if (!shouldUseLiveFirebase()) {
    const id = `admin-draft-${Date.now()}`;
    const record = {
      id,
      ...fields,
      deadline: toTimestamp(deadlineDate),
      sourceType: 'admin',
      status: 'draft',
      submittedByUid: uid || 'preview-admin',
      updatedAt: toTimestamp(new Date()),
    };
    localOpportunities = [record, ...localOpportunities];
    return { id, status: 'draft', record };
  }

  const auth = getFirebaseAuth();
  const db = getFirebaseDb();
  const effectiveUid = uid || auth?.currentUser?.uid;
  if (!effectiveUid || !db) {
    throw new Error('Admin sign in is required to add an opportunity.');
  }

  const docRef = await addDoc(collection(db, 'opportunities'), {
    ...fields,
    deadline: FirestoreTimestamp.fromDate(deadlineDate),
    sourceType: 'admin',
    status: 'draft',
    submittedByUid: effectiveUid,
    updatedAt: serverTimestamp(),
  });

  return { id: docRef.id, status: 'draft' };
}

async function callAdminImportApi(endpoint, body) {
  const user = getFirebaseAuth()?.currentUser;
  if (!user || typeof user.getIdToken !== 'function') {
    throw new Error('Admin sign in is required for this action.');
  }
  const idToken = await user.getIdToken();
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload?.error || `Request failed with status ${response.status}.`);
  }
  return payload;
}

export async function triggerScrapePublicEvents(source) {
  if (source !== 'uninet' && source !== 'ctftime') {
    throw new Error('Unsupported scrape source.');
  }

  if (!shouldUseLiveFirebase()) {
    const sampleUrl =
      source === 'uninet'
        ? 'https://uninet.my/events/sample-usm-hack'
        : 'https://ctftime.org/event/999999';
    const alreadyExists = localOpportunities.some((item) => item.externalUrl === sampleUrl);
    if (alreadyExists) {
      return { created: 0, skipped: 1, mode: 'preview' };
    }

    const previewDraft = {
      id: `scrape-${source}-${Date.now()}`,
      title: source === 'uninet' ? 'UniNET Sample Campus Hackathon' : 'CTFtime Sample Cyber Challenge',
      organizer: source === 'uninet' ? 'UniNET MY' : 'CTFtime Listed Team',
      category: source === 'uninet' ? 'Hackathon' : 'CTF',
      domainTag: source === 'uninet' ? 'Web' : 'Cybersecurity',
      locationType: source === 'uninet' ? 'On-Site' : 'Remote',
      locationDetail: source === 'uninet' ? 'Penang, Malaysia' : 'Online',
      costType: 'Free',
      difficulty: source === 'uninet' ? 'Beginner' : 'Intermediate',
      deadline: toTimestamp(new Date(Date.now() + 20 * 86_400_000)),
      externalUrl: sampleUrl,
      description: `Preview draft imported from ${source}. Review and verify official dates before publishing.`,
      sourceType: 'web_scraper',
      status: 'draft',
      submittedByUid: 'preview-admin',
      updatedAt: toTimestamp(new Date()),
    };

    localOpportunities = [previewDraft, ...localOpportunities];
    localAuditLogs = [
      {
        id: `audit-scrape-${Date.now()}`,
        adminUid: 'preview-admin',
        adminEmail: 'admin@cs.usm.my',
        action: 'SCRAPE_IMPORT',
        targetCollection: 'opportunities',
        targetId: previewDraft.id,
        timestamp: toTimestamp(new Date()),
      },
      ...localAuditLogs,
    ];
    return { created: 1, skipped: 0, mode: 'preview' };
  }

  const scrapeApiUrl = String(import.meta.env.VITE_SCRAPE_API_URL || '').trim() || '/api/scrapePublicEvents';
  return callAdminImportApi(scrapeApiUrl, { source });
}

function cleanUntrustedClientText(raw = '', maxLen = 300) {
  const plain = String(raw)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return '';
  return maxLen > 0 && plain.length > maxLen ? `${plain.slice(0, maxLen - 3).trim()}...` : plain;
}

function parseAndNormalizeOpportunity(values = {}) {
  const deadlineInput =
    values.deadline instanceof Date
      ? Number.isNaN(values.deadline.getTime())
        ? ''
        : formatDeadlineDateInput(toTimestamp(values.deadline))
      : String(values.deadline || '').trim();

  // Pass maxLen=0 so Zod enforces exact field max lengths instead of silently truncating.
  const candidate = {
    title: cleanUntrustedClientText(values.title, 0),
    organizer: cleanUntrustedClientText(values.organizer, 0),
    category: values.category,
    domainTag: cleanUntrustedClientText(values.domainTag, 0),
    locationType: values.locationType,
    locationDetail: cleanUntrustedClientText(values.locationDetail, 0),
    costType: values.costType,
    difficulty: values.difficulty,
    deadline: deadlineInput,
    externalUrl: String(values.externalUrl || '').trim(),
    description: cleanUntrustedClientText(values.description, 0),
  };

  const parsed = opportunitySubmissionSchema.safeParse(candidate);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const fieldLabel = firstIssue?.path?.[0] ? `${String(firstIssue.path[0])}: ` : '';
    throw new Error(`${fieldLabel}${firstIssue?.message || 'Invalid opportunity details.'}`);
  }

  const deadlineDate =
    values.deadline instanceof Date
      ? values.deadline
      : parseDeadlineDateInput(parsed.data.deadline);
  if (Number.isNaN(deadlineDate.getTime())) {
    throw new Error('Choose a valid deadline date.');
  }

  const fields = {
    title: parsed.data.title,
    organizer: parsed.data.organizer,
    category: parsed.data.category,
    domainTag: parsed.data.domainTag,
    locationType: parsed.data.locationType,
    locationDetail: parsed.data.locationDetail,
    costType: parsed.data.costType,
    difficulty: parsed.data.difficulty,
    externalUrl: parsed.data.externalUrl,
    description: parsed.data.description,
  };
  return { fields, deadlineDate };
}

function inferPreviewFieldsFromCaption(caption = '', flyerName = '') {
  const clean = cleanUntrustedClientText(caption, 2500);
  const lower = `${clean} ${flyerName}`.toLowerCase();

  const rawFirstSegment = clean.split(/[.!?\n]/)[0]?.trim() || '';
  const flyerBase = cleanUntrustedClientText(flyerName.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' '), 100);
  const candidateTitle = rawFirstSegment.length >= 4 ? rawFirstSegment : flyerBase;
  const title = cleanUntrustedClientText(candidateTitle || 'Imported Student Tech Event', 100);

  const category = /\b(ctf|capture the flag)\b/.test(lower)
    ? 'CTF'
    : /\b(intern|internship|trainee)\b/.test(lower)
      ? 'Internship'
      : /\b(cert|certification|voucher|exam)\b/.test(lower)
        ? 'Certification'
        : /\b(conference|summit|talk|workshop|meetup|colloquium)\b/.test(lower)
          ? 'Conference'
          : 'Hackathon';

  const domainTag = /\b(ctf|cyber|security|infosec|forensic)\b/.test(lower)
    ? 'Cybersecurity'
    : /\b(ai|artificial intelligence|ml|machine learning|llm)\b/.test(lower)
      ? 'AI'
      : /\b(data|analytics|sql|datathon)\b/.test(lower)
        ? 'Data'
        : /\b(cloud|aws|gcp|azure|kubernetes|devops)\b/.test(lower)
          ? 'Cloud'
          : 'Web';

  const locationType = /\bhybrid\b/.test(lower)
    ? 'Hybrid'
    : /\b(online|remote|virtual|discord|zoom)\b/.test(lower)
      ? 'Remote'
      : 'On-Site';

  const locationDetail = /\b(usm|penang|george town)\b/.test(lower)
    ? 'Penang, Malaysia'
    : /\b(kuala lumpur|klcc|cyberjaya|selangor)\b/.test(lower)
      ? 'Kuala Lumpur, Malaysia'
      : locationType === 'Remote'
        ? 'Online'
        : 'Malaysia';

  const costType = /\b(paid|ticket|rm\s*[1-9]|fee)\b/.test(lower) && !/\bfree\b/.test(lower)
    ? 'Paid'
    : 'Free';

  const difficulty = /\b(advanced|expert)\b/.test(lower)
    ? 'Advanced'
    : /\b(intermediate)\b/.test(lower)
      ? 'Intermediate'
      : 'Beginner';

  const urlMatch = caption.match(/https?:\/\/[^\s<>")]+/i);
  const externalUrl = urlMatch ? urlMatch[0] : 'https://uninet.my/events';

  const organizer = /\busm\b/.test(lower)
    ? 'USM Student Chapter'
    : /\bgdg\b/.test(lower)
      ? 'GDG Malaysia'
      : 'Student Club Organizer';

  const description =
    clean.length >= 20
      ? clean
      : `${title} imported via admin AI caption/flyer tool. Verify official deadline and URL before publishing.`;

  return {
    title,
    organizer,
    category,
    domainTag,
    locationType,
    locationDetail,
    costType,
    difficulty,
    deadline: toTimestamp(new Date(Date.now() + 21 * 86_400_000)),
    externalUrl,
    description,
    sourceType: 'ig_ai_import',
    status: 'draft',
  };
}

export async function triggerParseEventFlyerOrCaption({ caption, imageBase64, flyerName = '' } = {}) {
  const trimmedCaption = typeof caption === 'string' ? caption.trim() : '';
  if (!trimmedCaption && !imageBase64) {
    throw new Error('Provide an Instagram caption or flyer image.');
  }

  if (!shouldUseLiveFirebase()) {
    const draftId = `ig-draft-${Date.now()}`;
    const fields = inferPreviewFieldsFromCaption(trimmedCaption, flyerName);
    const nowTs = toTimestamp(new Date());
    const draftRecord = {
      id: draftId,
      ...fields,
      submittedByUid: 'preview-admin',
      updatedAt: nowTs,
    };
    localOpportunities = [draftRecord, ...localOpportunities];
    localAuditLogs = [
      {
        id: `audit-ig-${Date.now()}`,
        adminUid: 'preview-admin',
        adminEmail: 'admin@cs.usm.my',
        action: 'IG_AI_IMPORT',
        targetCollection: 'opportunities',
        targetId: draftId,
        timestamp: nowTs,
      },
      ...localAuditLogs,
    ];
    return { draftId, fields };
  }

  const parseApiUrl = String(import.meta.env.VITE_PARSE_API_URL || '').trim() || '/api/parseEventFlyerOrCaption';
  return callAdminImportApi(parseApiUrl, {
    caption: trimmedCaption || undefined,
    imageBase64: imageBase64 || undefined,
  });
}

export async function updateOpportunityDetails({ opportunityId, values }) {
  if (!opportunityId) {
    throw new Error('Opportunity ID is required.');
  }
  const { fields: normalizedPatch, deadlineDate } = parseAndNormalizeOpportunity(values);

  if (!shouldUseLiveFirebase()) {
    const nowTs = toTimestamp(new Date());
    let updatedItem = null;
    localOpportunities = localOpportunities.map((item) => {
      if (item.id !== opportunityId) return item;
      updatedItem = {
        ...item,
        ...normalizedPatch,
        deadline: toTimestamp(deadlineDate),
        updatedAt: nowTs,
      };
      return updatedItem;
    });
    if (!updatedItem) {
      throw new Error(`Opportunity ${opportunityId} not found.`);
    }
    return updatedItem;
  }

  const db = getFirebaseDb();
  if (!db || !getFirebaseAuth()?.currentUser) {
    throw new Error('Admin sign-in is required to edit opportunities.');
  }

  await updateDoc(doc(db, 'opportunities', opportunityId), {
    ...normalizedPatch,
    deadline: FirestoreTimestamp.fromDate(deadlineDate),
    updatedAt: serverTimestamp(),
  });

  return { id: opportunityId, ...normalizedPatch };
}

function summarizeStatusCounts(items = []) {
  return items.reduce(
    (acc, item) => {
      if (item.status === 'pending_review') acc.pending_review += 1;
      else if (item.status === 'draft') acc.draft += 1;
      else if (item.status === 'published') acc.published += 1;
      else if (item.status === 'archived') acc.archived += 1;
      return acc;
    },
    { pending_review: 0, draft: 0, published: 0, archived: 0 },
  );
}

function resolveAdminIdentity(adminUid, adminEmail) {
  const auth = getFirebaseAuth();
  const currentUser = auth?.currentUser;
  return {
    uid: adminUid || currentUser?.uid || 'preview-admin',
    email: adminEmail || currentUser?.email || 'admin@cs.usm.my',
  };
}

async function appendAuditLog(db, { adminUid, adminEmail, action, targetCollection, targetId }) {
  await addDoc(collection(db, 'auditLogs'), {
    adminUid,
    adminEmail,
    action,
    targetCollection,
    targetId,
    timestamp: serverTimestamp(),
  });
}

export async function fetchAdminOpportunities() {
  if (!shouldUseLiveFirebase()) {
    const sorted = [...localOpportunities].sort(
      (a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0),
    );
    return {
      items: sorted,
      counts: summarizeStatusCounts(sorted),
    };
  }

  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firestore is not initialized.');
  }

  const snapshot = await getDocs(
    query(collection(db, 'opportunities'), orderBy('updatedAt', 'desc'), limit(100)),
  );
  const items = snapshot.docs.map(normalizeDoc);
  return {
    items,
    counts: summarizeStatusCounts(items),
  };
}

export async function fetchAuditLogs({ maxItems = 50 } = {}) {
  if (!shouldUseLiveFirebase()) {
    return [...localAuditLogs]
      .sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0))
      .slice(0, maxItems);
  }

  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firestore is not initialized.');
  }

  const snapshot = await getDocs(
    query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), limit(maxItems)),
  );
  return snapshot.docs.map(normalizeDoc);
}

export async function moderateSubmission({ opportunityId, decision, adminUid, adminEmail }) {
  if (!opportunityId) {
    throw new Error('Opportunity ID is required.');
  }
  if (decision !== 'approve' && decision !== 'reject') {
    throw new Error('Decision must be "approve" or "reject".');
  }

  const nextStatus = decision === 'approve' ? 'published' : 'archived';
  const auditAction = decision === 'approve' ? 'APPROVE_SUBMISSION' : 'REJECT_SUBMISSION';
  const admin = resolveAdminIdentity(adminUid, adminEmail);

  if (!shouldUseLiveFirebase()) {
    const nowTs = toTimestamp(new Date());
    let found = false;
    localOpportunities = localOpportunities.map((item) => {
      if (item.id !== opportunityId) return item;
      found = true;
      return { ...item, status: nextStatus, updatedAt: nowTs };
    });
    if (!found) {
      throw new Error(`Opportunity ${opportunityId} not found.`);
    }
    localAuditLogs = [
      {
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        adminUid: admin.uid,
        adminEmail: admin.email,
        action: auditAction,
        targetCollection: 'opportunities',
        targetId: opportunityId,
        timestamp: nowTs,
      },
      ...localAuditLogs,
    ];
    return { id: opportunityId, status: nextStatus, action: auditAction };
  }

  const db = getFirebaseDb();
  if (!db || !getFirebaseAuth()?.currentUser) {
    throw new Error('Admin sign-in is required to moderate submissions.');
  }

  await updateDoc(doc(db, 'opportunities', opportunityId), {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });
  await appendAuditLog(db, {
    adminUid: admin.uid,
    adminEmail: admin.email,
    action: auditAction,
    targetCollection: 'opportunities',
    targetId: opportunityId,
  });

  return { id: opportunityId, status: nextStatus, action: auditAction };
}

export async function transitionOpportunityStatus({
  opportunityId,
  nextStatus,
  adminUid,
  adminEmail,
}) {
  if (!opportunityId) {
    throw new Error('Opportunity ID is required.');
  }
  if (nextStatus !== 'published' && nextStatus !== 'archived') {
    throw new Error('Unsupported status transition. Expected "published" or "archived".');
  }

  const auditAction = nextStatus === 'published' ? 'PUBLISH' : 'ARCHIVE';
  const admin = resolveAdminIdentity(adminUid, adminEmail);

  if (!shouldUseLiveFirebase()) {
    const nowTs = toTimestamp(new Date());
    let found = false;
    localOpportunities = localOpportunities.map((item) => {
      if (item.id !== opportunityId) return item;
      found = true;
      return { ...item, status: nextStatus, updatedAt: nowTs };
    });
    if (!found) {
      throw new Error(`Opportunity ${opportunityId} not found.`);
    }
    localAuditLogs = [
      {
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        adminUid: admin.uid,
        adminEmail: admin.email,
        action: auditAction,
        targetCollection: 'opportunities',
        targetId: opportunityId,
        timestamp: nowTs,
      },
      ...localAuditLogs,
    ];
    return { id: opportunityId, status: nextStatus, action: auditAction };
  }

  const db = getFirebaseDb();
  if (!db || !getFirebaseAuth()?.currentUser) {
    throw new Error('Admin sign-in is required to update opportunity status.');
  }

  await updateDoc(doc(db, 'opportunities', opportunityId), {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });
  await appendAuditLog(db, {
    adminUid: admin.uid,
    adminEmail: admin.email,
    action: auditAction,
    targetCollection: 'opportunities',
    targetId: opportunityId,
  });

  return { id: opportunityId, status: nextStatus, action: auditAction };
}

export async function createAdminOpportunity({ values, status = 'draft', adminUid, adminEmail }) {
  if (status !== 'draft' && status !== 'published') {
    throw new Error('Initial status must be "draft" or "published".');
  }
  const { fields, deadlineDate } = parseAndNormalizeOpportunity(values);
  const admin = resolveAdminIdentity(adminUid, adminEmail);

  if (!shouldUseLiveFirebase()) {
    const id = `admin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowTs = toTimestamp(new Date());
    const record = {
      id,
      ...fields,
      deadline: toTimestamp(deadlineDate),
      sourceType: 'admin',
      status,
      submittedByUid: admin.uid,
      updatedAt: nowTs,
    };
    localOpportunities = [record, ...localOpportunities];
    if (status === 'published') {
      localAuditLogs = [
        {
          id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          adminUid: admin.uid,
          adminEmail: admin.email,
          action: 'PUBLISH',
          targetCollection: 'opportunities',
          targetId: id,
          timestamp: nowTs,
        },
        ...localAuditLogs,
      ];
    }
    return record;
  }

  const db = getFirebaseDb();
  if (!db || !getFirebaseAuth()?.currentUser) {
    throw new Error('Admin sign-in is required to create opportunities.');
  }

  const docRef = await addDoc(collection(db, 'opportunities'), {
    ...fields,
    deadline: FirestoreTimestamp.fromDate(deadlineDate),
    sourceType: 'admin',
    status,
    submittedByUid: admin.uid,
    updatedAt: serverTimestamp(),
  });
  if (status === 'published') {
    await appendAuditLog(db, {
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: 'PUBLISH',
      targetCollection: 'opportunities',
      targetId: docRef.id,
    });
  }
  return { id: docRef.id, ...fields, sourceType: 'admin', status };
}

export async function deleteOpportunityRecord({ opportunityId, adminUid, adminEmail }) {
  if (!opportunityId) {
    throw new Error('Opportunity ID is required.');
  }
  const admin = resolveAdminIdentity(adminUid, adminEmail);

  if (!shouldUseLiveFirebase()) {
    const beforeCount = localOpportunities.length;
    localOpportunities = localOpportunities.filter((item) => item.id !== opportunityId);
    if (localOpportunities.length === beforeCount) {
      throw new Error(`Opportunity ${opportunityId} not found.`);
    }
    localAuditLogs = [
      {
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        adminUid: admin.uid,
        adminEmail: admin.email,
        action: 'DELETE',
        targetCollection: 'opportunities',
        targetId: opportunityId,
        timestamp: toTimestamp(new Date()),
      },
      ...localAuditLogs,
    ];
    return { id: opportunityId, deleted: true, action: 'DELETE' };
  }

  const db = getFirebaseDb();
  if (!db || !getFirebaseAuth()?.currentUser) {
    throw new Error('Admin sign-in is required to delete opportunities.');
  }

  await deleteDoc(doc(db, 'opportunities', opportunityId));
  await appendAuditLog(db, {
    adminUid: admin.uid,
    adminEmail: admin.email,
    action: 'DELETE',
    targetCollection: 'opportunities',
    targetId: opportunityId,
  });

  return { id: opportunityId, deleted: true, action: 'DELETE' };
}
