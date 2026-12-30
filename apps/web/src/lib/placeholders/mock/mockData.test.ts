import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  archivedOpportunities,
  draftOpportunities,
  learningResources,
  newsAndOssItems,
  opportunities,
  pendingOpportunities,
} from './mockData.ts';

const PLACEHOLDER_HOSTS = new Set(['example.com', 'example.org', 'example.net']);

function assertRealHttpUrl(url: string) {
  const parsed = new URL(url);
  expect(['http:', 'https:']).toContain(parsed.protocol);
  const host = parsed.hostname.toLowerCase();
  for (const blocked of PLACEHOLDER_HOSTS) {
    expect(host === blocked || host.endsWith(`.${blocked}`), `Placeholder URL found: ${url}`).toBe(false);
  }
}

describe('Real-life dataset integrity (mockData & scripts/seed)', () => {
  it('contains zero placeholder URLs across local mock data', () => {
    const allOpportunities = [
      ...opportunities,
      ...pendingOpportunities,
      ...draftOpportunities,
      ...archivedOpportunities,
    ];
    expect(allOpportunities.length).toBeGreaterThanOrEqual(25);
    for (const item of allOpportunities) {
      assertRealHttpUrl(item.externalUrl);
    }

    expect(learningResources.length).toBeGreaterThanOrEqual(20);
    for (const resource of learningResources) {
      assertRealHttpUrl(resource.url);
    }

    expect(newsAndOssItems.length).toBeGreaterThanOrEqual(12);
    for (const entry of newsAndOssItems) {
      assertRealHttpUrl(entry.externalUrl);
    }
  });

  it('contains zero placeholder URLs across seed JSON files', () => {
    const seedDir = path.resolve(process.cwd(), '../../scripts/seed');
    const seedOpps = JSON.parse(readFileSync(path.join(seedDir, 'opportunities.json'), 'utf8')) as Array<{
      externalUrl: string;
      status: string;
    }>;
    const seedResources = JSON.parse(readFileSync(path.join(seedDir, 'learningResources.json'), 'utf8')) as Array<{
      url: string;
    }>;
    const seedNews = JSON.parse(readFileSync(path.join(seedDir, 'newsAndOss.json'), 'utf8')) as Array<{
      externalUrl: string;
    }>;

    expect(seedOpps.filter((item) => item.status === 'published').length).toBeGreaterThanOrEqual(25);
    for (const item of seedOpps) assertRealHttpUrl(item.externalUrl);

    expect(seedResources.length).toBeGreaterThanOrEqual(22);
    for (const resource of seedResources) assertRealHttpUrl(resource.url);

    expect(seedNews.length).toBeGreaterThanOrEqual(12);
    for (const entry of seedNews) assertRealHttpUrl(entry.externalUrl);
  });
});
