import axios from 'axios';
import * as cheerio from 'cheerio';
import { BOT_USER_AGENT, checkRobotsAllowed } from './robotsCheck.js';
import {
  inferDifficulty,
  inferLocationType,
  parseSafeDate,
  sanitizeText,
  sanitizeUrl,
} from './sanitize.js';

export const CTFTIME_UPCOMING_URL = 'https://ctftime.org/event/list/upcoming';

export function parseCtftimeHtml(html, baseUrl = CTFTIME_UPCOMING_URL) {
  if (typeof html !== 'string' || !html.trim()) return [];

  const $ = cheerio.load(html);
  $('script, style, noscript, iframe, object, embed').remove();
  const candidates = [];

  $('table.table, table').each((_, table) => {
    const headers = $(table)
      .find('th')
      .map((__, th) => sanitizeText($(th).text(), 40).toLowerCase())
      .get();
    const organizerColIndex = headers.findIndex((h) => h.includes('organizer'));

    $(table)
      .find('tr')
      .each((__, row) => {
        const cells = $(row).find('td');
        if (cells.length < 2) return;

        const titleLink = $(cells[0]).find('a[href]').first();
        const title = sanitizeText(titleLink.text() || $(cells[0]).text(), 100);
        const href = titleLink.attr('href') || '';
        const externalUrl = sanitizeUrl(href, baseUrl);
        if (!title || title.length < 4 || !externalUrl) return;

        const dateText = $(cells[1]).find('time').attr('datetime') || $(cells[1]).text();
        const deadlineDate = parseSafeDate(dateText, 14);

        const formatText = sanitizeText($(cells[2]).text(), 60, 'Online');
        const locationRaw = sanitizeText($(cells[3]).text(), 120, '');
        const candidateOrg =
          organizerColIndex >= 0
            ? sanitizeText($(cells[organizerColIndex]).text(), 80, '')
            : headers.length === 0 || headers[4]?.includes('organizer')
              ? sanitizeText($(cells[4]).text(), 80, '')
              : '';

        const locationType = inferLocationType(`${formatText} ${locationRaw}`, 'Remote');
        const locationDetail =
          locationRaw || (locationType === 'Remote' ? 'Online' : 'See official event page');
        const organizer =
          candidateOrg && !/^\d+(\.\d+)?$/.test(candidateOrg)
            ? candidateOrg
            : 'CTFtime Community';
        const description = sanitizeText(
          `${title} (${formatText}) listed on CTFtime. Verify rules, team size, and start time on the official event page.`,
          3000,
        );

        candidates.push({
          title,
          organizer,
          category: 'CTF',
          domainTag: 'Cybersecurity',
          locationType,
          locationDetail,
          costType: 'Free',
          difficulty: inferDifficulty(`${title} ${formatText}`, 'Intermediate'),
          deadlineDate,
          externalUrl,
          description,
        });
      });
  });

  return candidates;
}

export async function fetchCtftimeEvents(httpClient = axios) {
  const allowed = await checkRobotsAllowed(CTFTIME_UPCOMING_URL, httpClient);
  if (!allowed) {
    throw new Error('CTFtime robots.txt disallows scraping /event/list/upcoming.');
  }

  const response = await httpClient.get(CTFTIME_UPCOMING_URL, {
    timeout: 10000,
    headers: {
      'User-Agent': BOT_USER_AGENT,
      Accept: 'text/html,application/xhtml+xml',
    },
  });

  return parseCtftimeHtml(response.data, CTFTIME_UPCOMING_URL);
}
