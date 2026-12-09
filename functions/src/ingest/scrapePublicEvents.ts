import axios from 'axios';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { recordAuditLog } from '../shared/audit.js';
import { requireAdmin } from '../shared/auth.js';
import { scrapePublicEventsRequestSchema } from '../shared/validate.js';
import { parseCtftimeEvents, parseUniNetHtml, type CtftimeApiItem, type ScrapedOpportunityDraft } from './parsers.js';

async function fetchSourceDrafts(source: 'uninet' | 'ctftime'): Promise<ScrapedOpportunityDraft[]> {
  if (source === 'ctftime') {
    const startSec = Math.floor(Date.now() / 1000);
    const finishSec = startSec + 60 * 86_400;
    const { data } = await axios.get<CtftimeApiItem[]>(
      `https://ctftime.org/api/v1/events/?limit=10&start=${startSec}&finish=${finishSec}`,
      {
        timeout: 15_000,
        headers: { 'User-Agent': 'CS-CareerPrep/1.0 (USM Academic Project)' },
      },
    );
    return parseCtftimeEvents(Array.isArray(data) ? data : []);
  }

  const { data: html } = await axios.get<string>('https://uninet.my', {
    timeout: 15_000,
    headers: { 'User-Agent': 'CS-CareerPrep/1.0 (USM Academic Project)' },
  });
  return parseUniNetHtml(typeof html === 'string' ? html : '');
}

export const scrapePublicEvents = onCall({ timeoutSeconds: 45 }, async (request) => {
  const admin = requireAdmin(request);
  const parsed = scrapePublicEventsRequestSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError('invalid-argument', 'Specify source as "uninet" or "ctftime".');
  }

  let drafts: ScrapedOpportunityDraft[];
  try {
    drafts = await fetchSourceDrafts(parsed.data.source);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to reach public source.';
    throw new HttpsError('unavailable', `Scrape failed for ${parsed.data.source}: ${message}`);
  }

  const db = getFirestore();
  let created = 0;
  let skipped = 0;
  const now = Timestamp.now();

  for (const draft of drafts) {
    const existing = await db
      .collection('opportunities')
      .where('externalUrl', '==', draft.externalUrl)
      .limit(1)
      .get();

    if (!existing.empty) {
      skipped += 1;
      continue;
    }

    const ref = await db.collection('opportunities').add({
      title: draft.title,
      organizer: draft.organizer,
      category: draft.category,
      domainTag: draft.domainTag,
      locationType: draft.locationType,
      locationDetail: draft.locationDetail,
      costType: draft.costType,
      difficulty: draft.difficulty,
      deadline: Timestamp.fromMillis(draft.deadlineMs),
      externalUrl: draft.externalUrl,
      description: draft.description,
      sourceType: 'web_scraper',
      status: 'draft',
      submittedByUid: admin.uid,
      updatedAt: now,
    });

    await recordAuditLog(db, {
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: 'SCRAPE_IMPORT',
      targetCollection: 'opportunities',
      targetId: ref.id,
    });
    created += 1;
  }

  return { created, skipped };
});
