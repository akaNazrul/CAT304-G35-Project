import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function initFirestore() {
  if (!getApps().length) {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT;
    initializeApp({
      credential: applicationDefault(),
      ...(projectId ? { projectId } : {}),
    });
  }
  return getFirestore();
}

function futureTimestamp(daysFromNow: number): Timestamp {
  const target = new Date(Date.now() + daysFromNow * 86_400_000);
  return Timestamp.fromDate(target);
}

async function loadJson<T>(filename: string): Promise<T> {
  const raw = await readFile(path.join(__dirname, filename), 'utf8');
  return JSON.parse(raw) as T;
}

async function seedCollection<T extends { id: string }>(
  db: FirebaseFirestore.Firestore,
  collectionName: string,
  records: T[],
  mapDoc: (item: T) => Record<string, unknown>,
) {
  const batch = db.batch();
  for (const item of records) {
    const ref = db.collection(collectionName).doc(item.id);
    batch.set(ref, mapDoc(item), { merge: true });
  }
  await batch.commit();
  console.log(`Seeded ${records.length} documents in ${collectionName}`);
}

async function main() {
  const db = initFirestore();

  const careerPaths = await loadJson<Array<{ id: string } & Record<string, unknown>>>('careerPaths.json');
  await seedCollection(db, 'careerPaths', careerPaths, ({ id: _id, ...rest }) => rest);

  const opportunities = await loadJson<
    Array<{ id: string; daysFromNow: number } & Record<string, unknown>>
  >('opportunities.json');
  await seedCollection(db, 'opportunities', opportunities, ({ id: _id, daysFromNow, ...rest }) => ({
    ...rest,
    deadline: futureTimestamp(daysFromNow),
    updatedAt: Timestamp.now(),
  }));

  const resources = await loadJson<Array<{ id: string } & Record<string, unknown>>>('learningResources.json');
  await seedCollection(db, 'learningResources', resources, ({ id: _id, ...rest }) => rest);

  const newsItems = await loadJson<Array<{ id: string; daysAgo: number } & Record<string, unknown>>>(
    'newsAndOss.json',
  );
  await seedCollection(db, 'newsAndOss', newsItems, ({ id: _id, daysAgo, ...rest }) => ({
    ...rest,
    publishedAt: futureTimestamp(-daysAgo),
  }));

  console.log('Database seeding complete.');
}

main().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
