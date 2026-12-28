import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Timestamp } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import {
  DOMAIN_TAGS,
  OPPORTUNITY_CATEGORIES,
  OPPORTUNITY_STATUSES,
  SOURCE_TYPES,
  scrapePublicEventsInputSchema,
  scrapedOpportunitySchema,
} from '../shared/validate.js';
import { runScrapeImport } from './scrapePublicEvents.js';

const here = dirname(fileURLToPath(import.meta.url));

function createMockFirestore(initialOpportunities: Record<string, unknown>[] = []) {
  const opportunitiesDocs = initialOpportunities.map((data, index) => ({
    id: `existing-${index}`,
    data: () => data,
  }));
  const writtenOpportunities: Array<{ id: string; data: Record<string, unknown> }> = [];
  const writtenAuditLogs: Array<{ id: string; data: Record<string, unknown> }> = [];
  let selectedFields: string[] | null = null;
  let seq = 0;

  const db = {
    collection(name: string) {
      if (name === 'opportunities') {
        return {
          select(...fields: string[]) {
            selectedFields = fields;
            return {
              async get() {
                return { docs: opportunitiesDocs };
              },
            };
          },
          async get() {
            return { docs: opportunitiesDocs };
          },
          doc() {
            seq += 1;
            return { id: `opp-${seq}` };
          },
        };
      }
      if (name === 'auditLogs') {
        return {
          doc() {
            seq += 1;
            const id = `log-${seq}`;
            return {
              id,
              async set(data: Record<string, unknown>) {
                writtenAuditLogs.push({ id, data });
              },
            };
          },
        };
      }
      throw new Error(`Unexpected collection ${name}`);
    },
    batch() {
      const ops: Array<() => void> = [];
      return {
        set(ref: { id: string }, data: Record<string, unknown>) {
          ops.push(() => writtenOpportunities.push({ id: ref.id, data }));
        },
        async commit() {
          for (const op of ops) op();
        },
      };
    },
  };

  return {
    db: db as unknown as FirebaseFirestore.Firestore,
    writtenOpportunities,
    writtenAuditLogs,
    getSelectedFields: () => selectedFields,
  };
}

describe('scrapePublicEvents & schemas', () => {
  it('validates input source enum strictly', () => {
    expect(scrapePublicEventsInputSchema.safeParse({ source: 'uninet' }).success).toBe(true);
    expect(scrapePublicEventsInputSchema.safeParse({ source: 'ctftime' }).success).toBe(true);
    expect(scrapePublicEventsInputSchema.safeParse({ source: 'instagram' }).success).toBe(false);
  });

  it('writes unique scraped candidates as drafts, skips duplicates, and logs SCRAPE_IMPORT', async () => {
    const mock = createMockFirestore([
      {
        title: 'Existing CTF',
        organizer: 'Old Org',
        externalUrl: 'https://ctftime.org/event/100',
      },
    ]);

    const result = await runScrapeImport(
      { source: 'ctftime', adminUid: 'admin-1', adminEmail: 'admin@usm.my' },
      {
        db: mock.db,
        fetchers: {
          ctftime: async () => [
            {
              title: 'Existing CTF',
              organizer: 'Old Org',
              category: 'CTF',
              domainTag: 'Cybersecurity',
              locationType: 'Remote',
              locationDetail: 'Online',
              costType: 'Free',
              difficulty: 'Intermediate',
              deadlineDate: new Date('2027-08-01T12:00:00Z'),
              externalUrl: 'https://ctftime.org/event/100',
              description: 'Duplicate entry should be skipped cleanly.',
            },
            {
              title: 'Fresh USM CTF 2027',
              organizer: 'USM Security Club',
              category: 'CTF',
              domainTag: 'Cybersecurity',
              locationType: 'Hybrid',
              locationDetail: 'Penang',
              costType: 'Free',
              difficulty: 'Beginner',
              deadlineDate: new Date('2027-09-15T12:00:00Z'),
              externalUrl: 'https://ctftime.org/event/202',
              description: 'Student-friendly Capture-the-Flag event hosted at USM.',
            },
            {
              title: 'Bad',
              externalUrl: 'not-a-url',
            },
          ],
        },
      },
    );

    expect(result).toEqual({ created: 1, skipped: 2 });
    expect(mock.getSelectedFields()).toEqual(['externalUrl', 'title', 'organizer']);
    expect(mock.writtenOpportunities).toHaveLength(1);
    const saved = mock.writtenOpportunities[0].data;
    expect(saved.status).toBe('draft');
    expect(saved.sourceType).toBe('web_scraper');
    expect(saved.submittedByUid).toBe('admin-1');
    expect(saved.deadline).toBeInstanceOf(Timestamp);

    expect(mock.writtenAuditLogs).toHaveLength(1);
    expect(mock.writtenAuditLogs[0].data.action).toBe('SCRAPE_IMPORT');
    expect(mock.writtenAuditLogs[0].data.targetCollection).toBe('opportunities');
    expect(mock.writtenAuditLogs[0].data.adminUid).toBe('admin-1');
  });

  it('rejects javascript URLs in scrapedOpportunitySchema', () => {
    const invalid = scrapedOpportunitySchema.safeParse({
      title: 'Valid Event Title',
      organizer: 'Valid Org',
      category: 'Hackathon',
      domainTag: 'Web',
      locationType: 'Remote',
      locationDetail: 'Online',
      costType: 'Free',
      difficulty: 'Beginner',
      deadlineDate: new Date('2027-01-01T00:00:00Z'),
      externalUrl: 'javascript:alert(1)',
      description: 'Description that is long enough to pass length check.',
    });
    expect(invalid.success).toBe(false);
  });

  it('validates all 27 seed opportunities across all 5 categories and 5 domain tags with zero emojis or placeholder URLs', () => {
    const seedPath = resolve(here, '../../../scripts/seed/opportunities.json');
    const rawItems = JSON.parse(readFileSync(seedPath, 'utf8')) as Array<Record<string, string>>;

    expect(rawItems).toHaveLength(27);

    const seenCategories = new Set<string>();
    const seenDomains = new Set<string>();

    for (const item of rawItems) {
      const deadlineDate = item.deadline
        ? new Date(item.deadline)
        : new Date(Date.now() + Number(item.daysFromNow) * 86_400_000);
      expect(Number.isNaN(deadlineDate.getTime())).toBe(false);

      const parsed = scrapedOpportunitySchema.safeParse({
        ...item,
        deadlineDate,
      });
      expect(parsed.success, `Failed validation for: ${item.title}`).toBe(true);
      expect(SOURCE_TYPES).toContain(item.sourceType);
      expect(OPPORTUNITY_STATUSES).toContain(item.status);
      expect(new URL(item.externalUrl).hostname).not.toMatch(/(^|\.)example\.(com|org|net)$/i);
      expect(/\p{Extended_Pictographic}/u.test(`${item.title} ${item.description}`)).toBe(false);
      expect(/<[^>]+>/.test(`${item.title} ${item.description}`)).toBe(false);

      seenCategories.add(item.category);
      seenDomains.add(item.domainTag);
    }

    expect([...seenCategories].sort()).toEqual([...OPPORTUNITY_CATEGORIES].sort());
    expect([...seenDomains].sort()).toEqual([...DOMAIN_TAGS].sort());
  });

  it('validates all 12 seed newsAndOss items against Firestore rule constraints with zero emojis or placeholder URLs', () => {
    const newsSeedPath = resolve(here, '../../../scripts/seed/newsAndOss.json');
    const items = JSON.parse(readFileSync(newsSeedPath, 'utf8')) as Array<Record<string, unknown>>;

    expect(items).toHaveLength(12);
    for (const item of items) {
      expect(['news', 'oss']).toContain(item.entryType);
      expect(typeof item.title).toBe('string');
      expect((item.title as string).length).toBeGreaterThanOrEqual(4);
      expect((item.title as string).length).toBeLessThanOrEqual(160);
      expect(typeof item.summary).toBe('string');
      expect((item.summary as string).length).toBeGreaterThanOrEqual(10);
      expect((item.summary as string).length).toBeLessThanOrEqual(1500);
      expect(Array.isArray(item.techTags)).toBe(true);
      expect(String(item.externalUrl)).toMatch(/^https?:\/\/.+/);
      expect(new URL(String(item.externalUrl)).hostname).not.toMatch(/(^|\.)example\.(com|org|net)$/i);
      expect(
        item.publishedAt
          ? Number.isNaN(new Date(String(item.publishedAt)).getTime())
          : typeof item.daysAgo !== 'number',
      ).toBe(false);
      expect(/\p{Extended_Pictographic}/u.test(`${item.title} ${item.summary}`)).toBe(false);
    }
  });
});
