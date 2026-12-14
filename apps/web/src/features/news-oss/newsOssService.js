import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { getFirebaseDb, isFirebaseConfigured } from '../../lib/firebase.js';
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

  const isLiveSyncedItem = (item) => /^(news|oss)-\d{4,}$/.test(String(item.id || ''));
  const hasLiveSynced = deduped.some(isLiveSyncedItem);
  const activeItems = hasLiveSynced ? deduped.filter(isLiveSyncedItem) : deduped;

  const rawNews = activeItems.filter((item) => item.entryType === 'news');
  const rawOss = activeItems.filter((item) => item.entryType === 'oss');

  return {
    news: filterNewsAndOssItems(rawNews, filters),
    oss: filterNewsAndOssItems(rawOss, filters),
    availableLanguages: collectOssLanguages(rawOss),
  };
}
