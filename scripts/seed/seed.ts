import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { Timestamp, getFirestore } from 'firebase-admin/firestore';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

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

export function loadOpportunitySeedItems(): SeedOpportunityRecord[] {
  return loadJson<SeedOpportunityRecord[]>('opportunities.json');
}

export function loadNewsAndOssSeedItems(): SeedNewsAndOssRecord[] {
  return loadJson<SeedNewsAndOssRecord[]>('newsAndOss.json');
}

async function seedCollection<T extends Record<string, unknown>>(
  db: FirebaseFirestore.Firestore,
  collectionName: string,
  records: T[],
  resolveDocId: (item: T, index: number) => string,
  mapDoc: (item: T) => Record<string, unknown>,
) {
  const batch = db.batch();
  records.forEach((item, index) => {
    const ref = db.collection(collectionName).doc(resolveDocId(item, index));
    batch.set(ref, mapDoc(item, index), { merge: true });
  });
  await batch.commit();
  console.log(`Seeded ${records.length} documents in ${collectionName}`);
}

async function main() {
  const publishAll = process.argv.includes('--publish-all');
  const asDraft = process.argv.includes('--as-draft');
  const db = initFirestore();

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

  const resources = loadJson<Array<{ id: string } & Record<string, unknown>>>('learningResources.json');
  await seedCollection(db, 'learningResources', resources, (item) => item.id, ({ id: _id, ...rest }) => rest);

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
