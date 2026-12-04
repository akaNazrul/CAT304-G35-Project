import { Timestamp } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import { scrapePublicEventsInputSchema, scrapedOpportunitySchema } from '../shared/validate.js';
import { runScrapeImport } from './scrapePublicEvents.js';

function createMockFirestore(initialOpportunities: Record<string, unknown>[] = []) {
  const opportunitiesDocs = initialOpportunities.map((data, index) => ({
    id: `existing-${index}`,
    data: () => data,
  }));
  const writtenOpportunities: Array<{ id: string; data: Record<string, unknown> }> = [];
  const writtenAuditLogs: Array<{ id: string; data: Record<string, unknown> }> = [];
  let seq = 0;

  const db = {
    collection(name: string) {
      if (name === 'opportunities') {
        return {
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

  return { db: db as unknown as FirebaseFirestore.Firestore, writtenOpportunities, writtenAuditLogs };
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
});
