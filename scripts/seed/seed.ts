import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps } from 'firebase-admin/app';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';

interface SeedOpportunityInput {
  title: string;
  organizer: string;
  category: 'Internship' | 'Hackathon' | 'CTF' | 'Conference' | 'Certification';
  domainTag: 'Web' | 'AI' | 'Cybersecurity' | 'Data' | 'Cloud';
  locationType: 'On-Site' | 'Hybrid' | 'Remote';
  locationDetail: string;
  costType: 'Free' | 'Paid';
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  deadline: string;
  externalUrl: string;
  description: string;
  sourceType: 'admin' | 'organizer_submission' | 'web_scraper' | 'ig_ai_import';
  status: 'pending_review' | 'draft' | 'published' | 'archived';
}

const here = dirname(fileURLToPath(import.meta.url));
const seedFilePath = resolve(here, 'opportunities.json');
const newsOssSeedFilePath = resolve(here, 'newsAndOss.json');

interface SeedNewsAndOssInput {
  entryType: 'news' | 'oss';
  title: string;
  summary: string;
  techTags: string[];
  repoLanguage: string | null;
  difficultyTag: string | null;
  externalUrl: string;
  status: 'draft' | 'published' | 'archived';
  publishedAt: string;
}

export function loadOpportunitySeedItems(path = seedFilePath): SeedOpportunityInput[] {
  const raw = readFileSync(path, 'utf8');
  return JSON.parse(raw) as SeedOpportunityInput[];
}

export function loadNewsAndOssSeedItems(path = newsOssSeedFilePath): SeedNewsAndOssInput[] {
  const raw = readFileSync(path, 'utf8');
  return JSON.parse(raw) as SeedNewsAndOssInput[];
}

export async function seedOpportunities(options: {
  publishAll?: boolean;
  adminUid?: string;
} = {}): Promise<{ written: number }> {
  const { publishAll = true, adminUid = 'system-seeder' } = options;

  if (getApps().length === 0) {
    initializeApp();
  }

  const db = getFirestore();
  const items = loadOpportunitySeedItems();
  const batch = db.batch();

  items.forEach((item, index) => {
    const deadlineDate = new Date(item.deadline);
    if (Number.isNaN(deadlineDate.getTime())) {
      throw new Error(`Invalid ISO deadline at index ${index}: ${item.deadline}`);
    }

    const docId = `seed-opp-${String(index + 1).padStart(2, '0')}`;
    const docRef = db.collection('opportunities').doc(docId);

    batch.set(
      docRef,
      {
        title: item.title.trim(),
        organizer: item.organizer.trim(),
        category: item.category,
        domainTag: item.domainTag,
        locationType: item.locationType,
        locationDetail: item.locationDetail.trim(),
        costType: item.costType,
        difficulty: item.difficulty,
        deadline: Timestamp.fromDate(deadlineDate),
        externalUrl: item.externalUrl.trim(),
        description: item.description.trim(),
        sourceType: item.sourceType,
        status: publishAll ? 'published' : item.status,
        submittedByUid: adminUid,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });

  await batch.commit();
  return { written: items.length };
}

export async function seedNewsAndOss(): Promise<{ written: number }> {
  if (getApps().length === 0) {
    initializeApp();
  }

  const db = getFirestore();
  const items = loadNewsAndOssSeedItems();
  const batch = db.batch();

  items.forEach((item, index) => {
    const publishedDate = new Date(item.publishedAt);
    if (Number.isNaN(publishedDate.getTime())) {
      throw new Error(`Invalid publishedAt date at index ${index}: ${item.publishedAt}`);
    }

    const docId = `seed-news-oss-${String(index + 1).padStart(2, '0')}`;
    const docRef = db.collection('newsAndOss').doc(docId);

    batch.set(
      docRef,
      {
        entryType: item.entryType,
        title: item.title.trim(),
        summary: item.summary.trim(),
        techTags: item.techTags,
        repoLanguage: item.repoLanguage,
        difficultyTag: item.difficultyTag,
        externalUrl: item.externalUrl.trim(),
        status: item.status,
        publishedAt: Timestamp.fromDate(publishedDate),
      },
      { merge: true },
    );
  });

  await batch.commit();
  return { written: items.length };
}

const isDirectExecution =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  const keepDraft = process.argv.includes('--as-draft');
  Promise.all([
    seedOpportunities({ publishAll: !keepDraft }),
    seedNewsAndOss(),
  ])
    .then(([oppResult, newsResult]) => {
      console.log(
        `Seeded ${oppResult.written} opportunities (status="${keepDraft ? 'draft' : 'published'}") and ${newsResult.written} newsAndOss items.`,
      );
    })
    .catch((error) => {
      console.error('Failed to seed Firestore collections:', error);
      process.exitCode = 1;
    });
}
