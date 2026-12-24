import { FieldValue, Timestamp, getFirestore, type Firestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertAdmin } from '../shared/auth.js';
import { writeAuditLog } from '../shared/audit.js';
import {
  scrapePublicEventsInputSchema,
  scrapedOpportunitySchema,
  type ScrapedOpportunityCandidate,
} from '../shared/validate.js';
import { filterDuplicateOpportunities } from './deduplicate.js';
import { fetchCtftimeEvents } from './parsers/ctftimeParser.js';
import { fetchUninetEvents } from './parsers/uninetParser.js';

export type ScrapeSource = 'uninet' | 'ctftime';

export interface ScrapeResult {
  created: number;
  skipped: number;
}

export interface ScrapeDependencies {
  db: Firestore;
  fetchers?: Partial<Record<ScrapeSource, () => Promise<unknown[]>>>;
}

export async function runScrapeImport(
  input: { source: ScrapeSource; adminUid: string; adminEmail: string },
  deps: ScrapeDependencies,
): Promise<ScrapeResult> {
  const fetcher =
    deps.fetchers?.[input.source] ||
    (input.source === 'uninet' ? fetchUninetEvents : fetchCtftimeEvents);

  let rawCandidates: unknown[];
  try {
    rawCandidates = await fetcher();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Upstream event source failed.';
    throw new HttpsError('unavailable', `Failed to scrape ${input.source}: ${message}`);
  }

  const validCandidates: ScrapedOpportunityCandidate[] = [];
  let invalidCount = 0;

  for (const item of rawCandidates) {
    const parsed = scrapedOpportunitySchema.safeParse(item);
    if (parsed.success) {
      validCandidates.push(parsed.data);
    } else {
      invalidCount += 1;
    }
  }

  const existingSnapshot = await deps.db
    .collection('opportunities')
    .select('externalUrl', 'title', 'organizer')
    .get();
  const existingRecords = existingSnapshot.docs.map((doc) => doc.data());

  const { unique, skipped: duplicateCount } = filterDuplicateOpportunities(
    validCandidates,
    existingRecords,
  );

  const createdIds: string[] = [];
  const BATCH_CHUNK_SIZE = 400;
  for (let offset = 0; offset < unique.length; offset += BATCH_CHUNK_SIZE) {
    const slice = unique.slice(offset, offset + BATCH_CHUNK_SIZE);
    const batch = deps.db.batch();
    for (const candidate of slice) {
      const ref = deps.db.collection('opportunities').doc();
      createdIds.push(ref.id);
      batch.set(ref, {
        title: candidate.title,
        organizer: candidate.organizer,
        category: candidate.category,
        domainTag: candidate.domainTag,
        locationType: candidate.locationType,
        locationDetail: candidate.locationDetail,
        costType: candidate.costType,
        difficulty: candidate.difficulty,
        deadline: Timestamp.fromDate(candidate.deadlineDate),
        externalUrl: candidate.externalUrl,
        description: candidate.description,
        sourceType: 'web_scraper',
        status: 'draft',
        submittedByUid: input.adminUid,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
  }

  await writeAuditLog(deps.db, {
    adminUid: input.adminUid,
    adminEmail: input.adminEmail,
    action: 'SCRAPE_IMPORT',
    targetCollection: 'opportunities',
    targetId: createdIds.length === 1 ? createdIds[0] : `${input.source}:${createdIds.length}`,
  });

  return {
    created: createdIds.length,
    skipped: duplicateCount + invalidCount,
  };
}

export const scrapePublicEvents = onCall(
  { maxInstances: 5, timeoutSeconds: 60 },
  async (request): Promise<ScrapeResult> => {
    const admin = assertAdmin(request);

    const parsedInput = scrapePublicEventsInputSchema.safeParse(request.data);
    if (!parsedInput.success) {
      throw new HttpsError('invalid-argument', 'Invalid scrape source. Expected "uninet" or "ctftime".');
    }

    return runScrapeImport(
      {
        source: parsedInput.data.source,
        adminUid: admin.uid,
        adminEmail: admin.email,
      },
      { db: getFirestore() },
    );
  },
);
