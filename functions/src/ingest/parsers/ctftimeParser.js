import axios from 'axios';
import * as cheerio from 'cheerio';
import { BOT_USER_AGENT, checkRobotsAllowed } from './robotsCheck.js';
import {
  inferCostType,
  inferDifficulty,
  inferLocationType,
  parseSafeDate,
  sanitizeText,
  sanitizeUrl,
} from './sanitize.js';

export const CTFTIME_UPCOMING_URL = 'https://ctftime.org/event/list/upcoming';
export const CTFTIME_API_EVENTS_URL = 'https://ctftime.org/api/v1/events/';

export function parseCtftimeApiJson(items = [], baseUrl = 'https://ctftime.org') {
  if (!Array.isArray(items)) return [];
  const candidates = [];

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const title = sanitizeText(item.title || '', 100);
    const externalUrl = sanitizeUrl(item.url || item.ctftime_url || '', baseUrl);
    if (!title || title.length < 4 || !externalUrl) continue;

    const primaryOrganizer = Array.isArray(item.organizers) ? item.organizers[0]?.name : '';
    const organizer = sanitizeText(primaryOrganizer || 'CTFtime Community', 80, 'CTFtime Community');
    const formatText = sanitizeText(item.format || 'Jeopardy', 60, 'Jeopardy');
    const rawLocation = sanitizeText(item.location || '', 120, '');
    const rawDesc = sanitizeText(item.description || '', 3000);
    const description =
      rawDesc.length >= 20
        ? rawDesc
        : sanitizeText(
            `${title} (${formatText}) listed on CTFtime. Verify team size, rules, and start time on the official event page.`,
            3000,
          );

    const locationType =
      item.onsite === false
        ? 'Remote'
        : inferLocationType(`${rawLocation} ${description}`, item.onsite ? 'On-Site' : 'Remote');
    const locationDetail =
      rawLocation || (locationType === 'Remote' ? 'Online' : 'See official event page');
    const weight = Number(item.weight || 0);
    const difficulty =
      weight >= 50
        ? 'Advanced'
        : inferDifficulty(`${title} ${formatText} ${description}`, 'Intermediate');

    candidates.push({
      title,
      organizer,
      category: 'CTF',
      domainTag: 'Cybersecurity',
      locationType,
      locationDetail,
      costType: inferCostType(description, 'Free'),
      difficulty,
      deadlineDate: parseSafeDate(item.start || item.finish, 14),
      externalUrl,
      description,
    });
  }

  return candidates;
}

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

export async function fetchCtftimeEvents(httpClient = axios, options = {}) {
  const { nowMs = Date.now() } = options;
  const startUnix = Math.floor(nowMs / 1000);
  const finishUnix = startUnix + 90 * 86_400;
  const apiTargetUrl = `${CTFTIME_API_EVENTS_URL}?limit=25&start=${startUnix}&finish=${finishUnix}`;

  const apiAllowed = await checkRobotsAllowed(CTFTIME_API_EVENTS_URL, httpClient);
  if (apiAllowed) {
    try {
      const apiResponse = await httpClient.get(apiTargetUrl, {
        timeout: 10000,
        headers: {
          'User-Agent': BOT_USER_AGENT,
          Accept: 'application/json',
        },
      });
      const apiCandidates = parseCtftimeApiJson(apiResponse.data).filter(
        (item) => item.deadlineDate.getTime() >= nowMs,
      );
      if (apiCandidates.length > 0) {
        return apiCandidates;
      }
    } catch {
      // Fall back cleanly to HTML upcoming table if JSON endpoint is unavailable
    }
  }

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

  return parseCtftimeHtml(response.data, CTFTIME_UPCOMING_URL).filter(
    (item) => item.deadlineDate.getTime() >= nowMs,
  );
}
