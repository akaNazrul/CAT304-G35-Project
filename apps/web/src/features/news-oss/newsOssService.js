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
      if (!tags.some((tag) => tag.toLowerCase() === techTag.toLowerCase())) {
        return false;
      }
    }

    if (repoLanguage && item.entryType === 'oss') {
      if ((item.repoLanguage || '').toLowerCase() !== repoLanguage.toLowerCase()) {
        return false;
      }
    }

    if (difficultyTag && difficultyTag !== 'All' && item.entryType === 'oss') {
      if ((item.difficultyTag || '').toLowerCase() !== difficultyTag.toLowerCase()) {
        return false;
      }
    }

    return true;
  });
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
    };
  }

  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firestore is not initialized.');
  }

  // Matches PRD Section 10.1 composite index: status ASC, entryType ASC, publishedAt DESC
  const [newsSnap, ossSnap] = await Promise.all([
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
  ]);

  const rawNews = newsSnap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
  const rawOss = ossSnap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));

  return {
    news: filterNewsAndOssItems(rawNews, filters),
    oss: filterNewsAndOssItems(rawOss, filters),
  };
}
