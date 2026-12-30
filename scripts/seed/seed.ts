import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { Timestamp, getFirestore } from 'firebase-admin/firestore';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PLACEHOLDER_HOSTS = new Set(['example.com', 'example.org', 'example.net']);

export const LEGACY_DUMMY_DOC_IDS: Record<
  'opportunities' | 'learningResources' | 'newsAndOss',
  readonly string[]
> = {
  opportunities: [
    ...Array.from({ length: 25 }, (_, i) => `opp-${String(i + 1).padStart(2, '0')}`),
    ...Array.from({ length: 25 }, (_, i) => `seed-opp-${String(i + 28).padStart(2, '0')}`),
    'opp-pending-01',
    'opp-draft-01',
    'sample-hackathon',
    'sample-ctf',
    'sample-internship',
    'sample-summit',
    'sample-cert',
    'sample-perks',
  ],
  learningResources: [],
  newsAndOss: [
    'news-01',
    'news-02',
    'news-03',
    'oss-01',
    'oss-02',
    'oss-03',
    ...Array.from({ length: 12 }, (_, i) => `seed-news-oss-${String(i + 7).padStart(2, '0')}`),
  ],
};

export function isPlaceholderUrl(value: unknown): boolean {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const host = new URL(value.trim()).hostname.toLowerCase();
    for (const blocked of PLACEHOLDER_HOSTS) {
      if (host === blocked || host.endsWith(`.${blocked}`)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function findDummyDocIds(
  docs: Array<{ id: string; url?: unknown; externalUrl?: unknown }>,
  collectionName: 'opportunities' | 'learningResources' | 'newsAndOss',
): string[] {
  const legacyIds = new Set(LEGACY_DUMMY_DOC_IDS[collectionName]);
  const ids = new Set<string>();
  for (const doc of docs) {
    if (
      legacyIds.has(doc.id) ||
      isPlaceholderUrl(doc.externalUrl) ||
      isPlaceholderUrl(doc.url)
    ) {
      ids.add(doc.id);
    }
  }
  return [...ids];
}

function initFirestore() {
  if (!getApps().length) {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT;
    if (process.env.FIRESTORE_EMULATOR_HOST) {
      initializeApp(projectId ? { projectId } : undefined);
    } else {
      initializeApp({
        credential: applicationDefault(),
        ...(projectId ? { projectId } : {}),
      });
    }
  }
  return getFirestore();
}

function futureTimestamp(daysFromNow: number): Timestamp {
  const target = new Date(Date.now() + daysFromNow * 86_400_000);
  return Timestamp.fromDate(target);
}

function parseTimestamp(value: string | undefined, daysFromNow: number | undefined, label: string): Timestamp {
  if (typeof daysFromNow === 'number') {
    return futureTimestamp(daysFromNow);
  }
  const parsed = value ? new Date(value) : new Date(Number.NaN);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid ${label} value: ${String(value)}`);
  }
  return Timestamp.fromDate(parsed);
}

function loadJson<T>(filename: string): T {
  const raw = readFileSync(path.join(__dirname, filename), 'utf8');
  return JSON.parse(raw) as T;
}

export type SeedOpportunityRecord = {
  id?: string;
  daysFromNow?: number;
  deadline?: string;
  status?: string;
  submittedByUid?: string;
} & Record<string, unknown>;

export type SeedNewsAndOssRecord = {
  id?: string;
  daysAgo?: number;
  publishedAt?: string;
} & Record<string, unknown>;

export type SeedLearningResourceRecord = {
  id?: string;
  url?: string;
} & Record<string, unknown>;

export function loadOpportunitySeedItems(): SeedOpportunityRecord[] {
  return loadJson<SeedOpportunityRecord[]>('opportunities.json');
}

export function loadNewsAndOssSeedItems(): SeedNewsAndOssRecord[] {
  return loadJson<SeedNewsAndOssRecord[]>('newsAndOss.json');
}

export function loadLearningResourceSeedItems(): SeedLearningResourceRecord[] {
  return loadJson<SeedLearningResourceRecord[]>('learningResources.json');
}

async function pruneDummyCollection(
  db: FirebaseFirestore.Firestore,
  collectionName: 'opportunities' | 'learningResources' | 'newsAndOss',
): Promise<number> {
  const snapshot = await db.collection(collectionName).select('externalUrl', 'url').get();
  const docs = snapshot.docs.map((doc) => ({
    id: doc.id,
    externalUrl: doc.get('externalUrl'),
    url: doc.get('url'),
  }));
  const dummyIds = findDummyDocIds(docs, collectionName);
  if (dummyIds.length === 0) {
    console.log(`No dummy documents found in ${collectionName}`);
    return 0;
  }

  const CHUNK_SIZE = 400;
  for (let offset = 0; offset < dummyIds.length; offset += CHUNK_SIZE) {
    const batch = db.batch();
    for (const id of dummyIds.slice(offset, offset + CHUNK_SIZE)) {
      batch.delete(db.collection(collectionName).doc(id));
    }
    await batch.commit();
  }
  console.log(`Pruned ${dummyIds.length} dummy documents from ${collectionName}`);
  return dummyIds.length;
}

async function seedCollection<T extends Record<string, unknown>>(
  db: FirebaseFirestore.Firestore,
  collectionName: string,
  records: T[],
  resolveDocId: (item: T, index: number) => string,
  mapDoc: (item: T) => Record<string, unknown>,
) {
  const CHUNK_SIZE = 400;
  for (let offset = 0; offset < records.length; offset += CHUNK_SIZE) {
    const slice = records.slice(offset, offset + CHUNK_SIZE);
    const batch = db.batch();
    slice.forEach((item, localIndex) => {
      const ref = db.collection(collectionName).doc(resolveDocId(item, offset + localIndex));
      batch.set(ref, mapDoc(item), { merge: true });
    });
    await batch.commit();
  }
  console.log(`Seeded ${records.length} documents in ${collectionName}`);
}

async function main() {
  const publishAll = process.argv.includes('--publish-all');
  const asDraft = process.argv.includes('--as-draft');
  const pruneDummy = process.argv.includes('--prune-dummy');
  const db = initFirestore();

  if (pruneDummy) {
    await pruneDummyCollection(db, 'opportunities');
    await pruneDummyCollection(db, 'learningResources');
    await pruneDummyCollection(db, 'newsAndOss');
  }

  const careerPaths = loadJson<Array<{ id: string } & Record<string, unknown>>>('careerPaths.json');
  await seedCollection(db, 'careerPaths', careerPaths, (item) => item.id, ({ id: _id, ...rest }) => rest);

  const opportunities = loadOpportunitySeedItems();
  await seedCollection(
    db,
    'opportunities',
    opportunities,
    (item, index) => item.id ?? `seed-opp-${String(index + 1).padStart(2, '0')}`,
    (item) => {
      const { id: _id, daysFromNow, deadline, ...rest } = item;
      return {
        ...rest,
        status: asDraft ? 'draft' : publishAll ? 'published' : item.status,
        submittedByUid: item.submittedByUid ?? 'system-seeder',
        deadline: parseTimestamp(deadline, daysFromNow, 'opportunity deadline'),
        updatedAt: Timestamp.now(),
      };
    },
  );

  const resources = loadLearningResourceSeedItems();
  await seedCollection(
    db,
    'learningResources',
    resources,
    (item, index) => item.id ?? `res-${String(index + 1).padStart(2, '0')}`,
    ({ id: _id, ...rest }) => rest,
  );

  const newsItems = loadNewsAndOssSeedItems();
  await seedCollection(
    db,
    'newsAndOss',
    newsItems,
    (item, index) => item.id ?? `seed-news-oss-${String(index + 1).padStart(2, '0')}`,
    (item) => {
      const { id: _id, daysAgo, publishedAt, ...rest } = item;
      return {
        ...rest,
        publishedAt: parseTimestamp(publishedAt, typeof daysAgo === 'number' ? -daysAgo : undefined, 'news publishedAt'),
      };
    },
  );

  console.log('Database seeding complete.');
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  main().catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  });
}
