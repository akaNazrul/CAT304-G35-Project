import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { scrapedOpportunitySchema } from '../../shared/validate.js';
import { parseUninetHtml, parseUninetSitemapEventUrls } from './uninetParser.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixtureHtml = readFileSync(resolve(here, 'fixtures/uninet.sample.html'), 'utf8');

describe('uninetParser', () => {
  it('strips HTML/script payloads, resolves relative URLs, and maps PRD enums', () => {
    const items = parseUninetHtml(fixtureHtml);
    expect(items).toHaveLength(2);

    const [hackathon, conference] = items;
    expect(hackathon.title).toContain('Krack The Code');
    expect(hackathon.title).not.toContain('<script>');
    expect(hackathon.title).not.toContain('alert(');
    expect(hackathon.externalUrl).toBe('https://uninet.my/events/krack-the-code-2027');
    expect(hackathon.category).toBe('Hackathon');
    expect(hackathon.locationType).toBe('Hybrid');
    expect(hackathon.costType).toBe('Free');
    expect(hackathon.deadlineDate.toISOString()).toBe('2027-03-15T16:00:00.000Z');

    expect(conference.category).toBe('Conference');
    expect(conference.domainTag).toBe('Cloud');
    expect(conference.costType).toBe('Paid');
    expect(conference.locationType).toBe('On-Site');

    for (const item of items) {
      expect(scrapedOpportunitySchema.safeParse(item).success).toBe(true);
    }
  });

  it('ignores malformed HTML or empty payloads safely', () => {
    expect(parseUninetHtml('')).toEqual([]);
    expect(parseUninetHtml('<div>No events</div>')).toEqual([]);
  });

  it('parses Schema.org Event JSON-LD and sitemap XML cleanly', () => {
    const jsonLdHtml = `
      <html><head>
        <script type="application/ld+json" data-seo-managed>
          {"@context":"https://schema.org","@type":"Event","name":"Friday Night Buildin Session","description":"Weekly collaborative AI and web build session for Malaysian students.","url":"https://uninet.my/events/74hMhG","organizer":{"@type":"Organization","name":"GDG UTM"},"keywords":"Workshop, Hackathon","isAccessibleForFree":true}
        </script>
      </head><body></body></html>
    `;
    const parsed = parseUninetHtml(jsonLdHtml);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].title).toBe('Friday Night Buildin Session');
    expect(parsed[0].organizer).toBe('GDG UTM');
    expect(parsed[0].costType).toBe('Free');
    expect(scrapedOpportunitySchema.safeParse(parsed[0]).success).toBe(true);

    const sitemapXml = `
      <urlset>
        <url><loc>https://uninet.my/</loc><lastmod>2026-12-01</lastmod></url>
        <url><loc>https://uninet.my/events/oldOne</loc><lastmod>2026-11-01</lastmod></url>
        <url><loc>https://uninet.my/events/newOne</loc><lastmod>2026-12-02</lastmod></url>
      </urlset>
    `;
    expect(parseUninetSitemapEventUrls(sitemapXml, 2)).toEqual([
      'https://uninet.my/events/newOne',
      'https://uninet.my/events/oldOne',
    ]);
  });
});
