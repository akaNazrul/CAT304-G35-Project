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
  where,
} from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from '../../lib/firebase.js';
import { toTimestamp } from '../../lib/dates.ts';
import { newsAndOssCreateSchema } from '../../lib/schemas.ts';
import { USE_PLACEHOLDERS } from '../../lib/placeholders/config.js';
import { newsAndOssItems as mockNewsAndOssItems } from '../../lib/placeholders/mock/mockData.ts';

let localNewsAndOss = mockNewsAndOssItems.map((item, index) => ({
  id: `news-oss-${index + 1}`,
  ...item,
}));

export function resetLocalNewsAndOssStore() {
  localNewsAndOss = mockNewsAndOssItems.map((item, index) => ({
    id: `news-oss-${index + 1}`,
    ...item,
  }));
}

function shouldUseLiveFirebase() {
  return !USE_PLACEHOLDERS && isFirebaseConfigured();
}

export function filterNewsAndOssItems(
  items = [],
  { queryText = '', repoLanguage = '', techTag = 'All', difficultyTag = 'All' } = {},
) {
  const normalizedQuery = String(queryText).trim().toLowerCase();

  return items.filter((item) => {
    if (item.status && item.status !== 'published') return false;

    if (normalizedQuery) {
      const haystack = `${item.title} ${item.summary} ${(item.techTags || []).join(' ')} ${item.repoLanguage || ''}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }

    if (techTag && techTag !== 'All') {
      const tags = Array.isArray(item.techTags) ? item.techTags : [];
      const needle = techTag.toLowerCase();
      if (!tags.some((tag) => String(tag).toLowerCase().includes(needle))) {
        return false;
      }
    }

    if (repoLanguage && item.entryType === 'oss') {
      if ((item.repoLanguage || '').toLowerCase() !== repoLanguage.toLowerCase()) {
        return false;
      }
    }

    if (difficultyTag && difficultyTag !== 'All' && item.entryType === 'oss') {
      const needle = difficultyTag.toLowerCase();
      const difficulty = (item.difficultyTag || '').toLowerCase();
      const tags = Array.isArray(item.techTags) ? item.techTags : [];
      const matchesDifficulty =
        difficulty.includes(needle) ||
        tags.some((tag) => String(tag).toLowerCase().includes(needle)) ||
        `${item.title || ''} ${item.summary || ''}`.toLowerCase().includes(needle);
      if (!matchesDifficulty) {
        return false;
      }
    }

    return true;
  });
}

function collectOssLanguages(items = []) {
  const langs = items
    .filter((item) => item.entryType === 'oss' && item.repoLanguage && item.repoLanguage !== 'Unknown')
    .map((item) => item.repoLanguage);
  return [...new Set(langs)].sort((a, b) => a.localeCompare(b));
}

export async function fetchPublishedNewsAndOss(filters = {}) {
  if (!shouldUseLiveFirebase()) {
    const sorted = [...localNewsAndOss].sort(
      (a, b) => (b.publishedAt?.seconds || 0) - (a.publishedAt?.seconds || 0),
    );
    const filtered = filterNewsAndOssItems(sorted, filters);
    return {
      news: filtered.filter((item) => item.entryType === 'news'),
      oss: filtered.filter((item) => item.entryType === 'oss'),
      availableLanguages: collectOssLanguages(sorted),
    };
  }

  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firestore is not initialized.');
  }

  const sortByPublishedDesc = (items) =>
    [...items].sort((a, b) => (b.publishedAt?.seconds || 0) - (a.publishedAt?.seconds || 0));

  const combined = [];
  const errors = [];

  // Read both canonical `newsAndOss` and Aiman's `newsAndOssItems` so the latest synced items always appear.
  const [primaryResult, legacyResult] = await Promise.allSettled([
    Promise.all([
      getDocs(
        query(
          collection(db, 'newsAndOss'),
          where('status', '==', 'published'),
          where('entryType', '==', 'news'),
          orderBy('publishedAt', 'desc'),
          limit(20),
        ),
      ),
      getDocs(
        query(
          collection(db, 'newsAndOss'),
          where('status', '==', 'published'),
          where('entryType', '==', 'oss'),
          orderBy('publishedAt', 'desc'),
          limit(20),
        ),
      ),
    ]),
    getDocs(query(collection(db, 'newsAndOssItems'), where('status', '==', 'published'))),
  ]);

  if (primaryResult.status === 'fulfilled') {
    const [newsSnap, ossSnap] = primaryResult.value;
    newsSnap.docs.forEach((docSnap) => combined.push({ id: docSnap.id, ...docSnap.data() }));
    ossSnap.docs.forEach((docSnap) => combined.push({ id: docSnap.id, ...docSnap.data() }));
  } else {
    // Retry `newsAndOss` without composite index if indexes aren't deployed yet.
    try {
      const simplePrimary = await getDocs(
        query(collection(db, 'newsAndOss'), where('status', '==', 'published')),
      );
      simplePrimary.docs.forEach((docSnap) => combined.push({ id: docSnap.id, ...docSnap.data() }));
    } catch (err) {
      errors.push(err);
    }
  }

  if (legacyResult.status === 'fulfilled') {
    legacyResult.value.docs.forEach((docSnap) => combined.push({ id: docSnap.id, ...docSnap.data() }));
  } else {
    errors.push(legacyResult.reason);
  }

  if (combined.length === 0 && errors.length === 2) {
    throw errors[0];
  }

  // Deduplicate by externalUrl/id and prefer live Dev.to/GitHub synced items over static seed items.
  const seen = new Set();
  const deduped = sortByPublishedDesc(combined).filter((item) => {
    const key = item.externalUrl || item.id;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const rawNews = deduped.filter((item) => item.entryType === 'news');
  const rawOss = deduped.filter((item) => item.entryType === 'oss');

  return {
    news: filterNewsAndOssItems(rawNews, filters),
    oss: filterNewsAndOssItems(rawOss, filters),
    availableLanguages: collectOssLanguages(rawOss),
  };
}

function resolveAdminIdentity(adminUid, adminEmail) {
  const currentUser = getFirebaseAuth()?.currentUser;
  return {
    uid: adminUid || currentUser?.uid || 'preview-admin',
    email: adminEmail || currentUser?.email || 'admin@cs.usm.my',
  };
}

export async function fetchAdminNewsAndOss() {
  if (!shouldUseLiveFirebase()) {
    return [...localNewsAndOss].sort(
      (a, b) => (b.publishedAt?.seconds || 0) - (a.publishedAt?.seconds || 0),
    );
  }

  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firestore is not initialized.');
  }

  const snapshot = await getDocs(
    query(collection(db, 'newsAndOss'), orderBy('publishedAt', 'desc'), limit(100)),
  );
  return snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
}

export async function createNewsOrOssItem({ values, adminUid, adminEmail }) {
  const rawTags = Array.isArray(values?.techTags)
    ? values.techTags
    : String(values?.techTags || '')
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean);

  const parsed = newsAndOssCreateSchema.safeParse({
    entryType: values?.entryType,
    title: values?.title,
    summary: values?.summary,
    techTags: rawTags,
    repoLanguage: values?.entryType === 'oss' ? String(values?.repoLanguage || '').trim() || null : null,
    difficultyTag: values?.entryType === 'oss' ? String(values?.difficultyTag || '').trim() || null : null,
    externalUrl: values?.externalUrl,
    status: values?.status || 'published',
  });
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const fieldLabel = firstIssue?.path?.[0] ? `${String(firstIssue.path[0])}: ` : '';
    throw new Error(`${fieldLabel}${firstIssue?.message || 'Invalid news/OSS item.'}`);
  }

  const admin = resolveAdminIdentity(adminUid, adminEmail);
  const payload = {
    ...parsed.data,
    repoLanguage: parsed.data.repoLanguage ?? null,
    difficultyTag: parsed.data.difficultyTag ?? null,
  };

  if (!shouldUseLiveFirebase()) {
    const entry = {
      id: `news-oss-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...payload,
      publishedAt: toTimestamp(new Date()),
    };
    localNewsAndOss = [entry, ...localNewsAndOss];
    return entry;
  }

  const db = getFirebaseDb();
  if (!db || !getFirebaseAuth()?.currentUser) {
    throw new Error('Admin sign-in is required to create news or open-source items.');
  }

  const docRef = await addDoc(collection(db, 'newsAndOss'), {
    ...payload,
    publishedAt: serverTimestamp(),
  });
  if (payload.status === 'published') {
    await addDoc(collection(db, 'auditLogs'), {
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: 'PUBLISH',
      targetCollection: 'newsAndOss',
      targetId: docRef.id,
      timestamp: serverTimestamp(),
    });
  }
  return { id: docRef.id, ...payload };
}

export async function updateNewsOrOssStatus({ itemId, nextStatus, adminUid, adminEmail }) {
  if (!itemId) {
    throw new Error('Item ID is required.');
  }
  if (nextStatus !== 'published' && nextStatus !== 'archived' && nextStatus !== 'draft') {
    throw new Error('Unsupported status. Expected "draft", "published", or "archived".');
  }

  const admin = resolveAdminIdentity(adminUid, adminEmail);
  const auditAction = nextStatus === 'published' ? 'PUBLISH' : nextStatus === 'archived' ? 'ARCHIVE' : null;

  if (!shouldUseLiveFirebase()) {
    let updated = null;
    localNewsAndOss = localNewsAndOss.map((item) => {
      if (item.id !== itemId) return item;
      updated = { ...item, status: nextStatus };
      return updated;
    });
    if (!updated) {
      throw new Error(`News/OSS item ${itemId} not found.`);
    }
    return updated;
  }

  const db = getFirebaseDb();
  if (!db || !getFirebaseAuth()?.currentUser) {
    throw new Error('Admin sign-in is required to update news or open-source items.');
  }

  await updateDoc(doc(db, 'newsAndOss', itemId), { status: nextStatus });
  if (auditAction) {
    await addDoc(collection(db, 'auditLogs'), {
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: auditAction,
      targetCollection: 'newsAndOss',
      targetId: itemId,
      timestamp: serverTimestamp(),
    });
  }
  return { id: itemId, status: nextStatus };
}
