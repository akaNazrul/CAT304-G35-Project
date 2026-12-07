import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { scrapedOpportunitySchema } from '../../shared/validate.js';
import { parseCtftimeApiJson, parseCtftimeHtml } from './ctftimeParser.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixtureHtml = readFileSync(resolve(here, 'fixtures/ctftime.sample.html'), 'utf8');

describe('ctftimeParser', () => {
  it('parses upcoming CTFs, strips HTML tags, and maps CTF + Cybersecurity defaults', () => {
    const items = parseCtftimeHtml(fixtureHtml);
    expect(items).toHaveLength(2);

    const [onlineCtf, onsiteCtf] = items;
    expect(onlineCtf.title).toContain('CyberMY Jeopardy CTF');
    expect(onlineCtf.title).not.toContain('<b>');
    expect(onlineCtf.title).not.toContain('bad()');
    expect(onlineCtf.externalUrl).toBe('https://ctftime.org/event/3101');
    expect(onlineCtf.category).toBe('CTF');
    expect(onlineCtf.domainTag).toBe('Cybersecurity');
    expect(onlineCtf.locationType).toBe('Remote');
    expect(onlineCtf.costType).toBe('Free');
    expect(onlineCtf.deadlineDate.toISOString()).toBe('2027-05-10T08:00:00.000Z');

    expect(onsiteCtf.locationType).toBe('On-Site');
    expect(onsiteCtf.locationDetail).toBe('Singapore');
    expect(onsiteCtf.organizer).toBe('ASEAN Cyber Guild');

    for (const item of items) {
      expect(scrapedOpportunitySchema.safeParse(item).success).toBe(true);
    }
  });

  it('returns an empty list for empty HTML', () => {
    expect(parseCtftimeHtml('')).toEqual([]);
  });

  it('handles live CTFtime Weight column and yearless start date ranges', () => {
    const liveRowHtml = `
      <table class="table table-striped">
        <tr><th>Name</th><th>Date</th><th>Format</th><th>Location</th><th>Weight</th><th>Notes</th></tr>
        <tr>
          <td><a href="/event/3518">TUCTF 2026</a></td>
          <td>04 Dec., 10:00 UTC &mdash; 06 Dec. 2026, 18:00 UTC</td>
          <td>Jeopardy</td>
          <td>On-line</td>
          <td>0.00</td>
          <td>155 teams</td>
        </tr>
      </table>
    `;
    const items = parseCtftimeHtml(liveRowHtml);
    expect(items).toHaveLength(1);
    expect(items[0].organizer).toBe('CTFtime Community');
    expect(items[0].deadlineDate.getUTCFullYear()).toBe(2026);
    expect(scrapedOpportunitySchema.safeParse(items[0]).success).toBe(true);
  });

  it('parses CTFtime v1 public JSON API items cleanly and infers difficulty from weight', () => {
    const apiItems = parseCtftimeApiJson([
      {
        title: 'DiceCTF 2027 Online Competition',
        organizers: [{ id: 1, name: 'DiceGang' }],
        onsite: false,
        location: '',
        format: 'Jeopardy',
        weight: 68.5,
        start: '2027-02-14T00:00:00+00:00',
        finish: '2027-02-16T00:00:00+00:00',
        url: 'https://ctf.dicega.ng',
        ctftime_url: 'https://ctftime.org/event/3600/',
        description: '48-hour global Jeopardy CTF featuring pwn, rev, web, and crypto challenges.',
      },
    ]);

    expect(apiItems).toHaveLength(1);
    expect(apiItems[0].organizer).toBe('DiceGang');
    expect(apiItems[0].locationType).toBe('Remote');
    expect(apiItems[0].locationDetail).toBe('Online');
    expect(apiItems[0].difficulty).toBe('Advanced');
    expect(apiItems[0].externalUrl).toBe('https://ctf.dicega.ng/');
    expect(scrapedOpportunitySchema.safeParse(apiItems[0]).success).toBe(true);
  });
});
