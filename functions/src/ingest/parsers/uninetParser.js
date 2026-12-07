import axios from 'axios';
import * as cheerio from 'cheerio';
import { BOT_USER_AGENT, checkRobotsAllowed } from './robotsCheck.js';
import {
  inferCategory,
  inferCostType,
  inferDifficulty,
  inferDomainTag,
  inferLocationType,
  parseSafeDate,
  sanitizeText,
  sanitizeUrl,
} from './sanitize.js';

export const UNINET_EVENTS_URL = 'https://uninet.my/events';
export const UNINET_SITEMAP_URL = 'https://uninet.my/sitemap.xml';

function extractJsonLdEvents($, baseUrl) {
  const results = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const rawJson = $(el).text();
    if (!rawJson) return;
    // UniNET sometimes places multiple top-level JSON objects back-to-back in one script tag
    const chunks = rawJson.split(/\}\s*\{(?="@context")/).map((part, idx, arr) => {
      if (arr.length === 1) return part;
      if (idx === 0) return `${part}}`;
      if (idx === arr.length - 1) return `{${part}`;
      return `{${part}}`;
    });

    for (const chunk of chunks) {
      try {
        const parsed = JSON.parse(chunk);
        const nodes = Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : [parsed];
        for (const node of nodes) {
          if (node?.['@type'] !== 'Event') continue;
          const title = sanitizeText(node.name || '', 100);
          const externalUrl = sanitizeUrl(node.url || node['@id'] || baseUrl, baseUrl);
          if (!title || title.length < 4 || !externalUrl) continue;

          const organizer = sanitizeText(node.organizer?.name || 'UniNET MY', 80, 'UniNET MY');
          const keywords = sanitizeText(
            Array.isArray(node.keywords) ? node.keywords.join(' ') : String(node.keywords || ''),
            120,
          );
          const rawDescription = sanitizeText(node.description || '', 3000);
          const description =
            rawDescription.length >= 20
              ? rawDescription
              : sanitizeText(`${title} hosted by ${organizer}.`, 3000);
          const locationName = sanitizeText(
            node.location?.name || node.location?.address || '',
            120,
          );
          const combinedSignals = `${title} ${keywords} ${description}`;
          const locationDetail =
            locationName ||
            (inferLocationType(combinedSignals, 'Hybrid') === 'Remote' ? 'Online' : 'Malaysia');
          const costType =
            node.isAccessibleForFree === true
              ? 'Free'
              : node.isAccessibleForFree === false
                ? 'Paid'
                : inferCostType(combinedSignals, 'Free');

          results.push({
            title,
            organizer,
            category: inferCategory(`${title} ${keywords}`, '') || inferCategory(combinedSignals, 'Conference'),
            domainTag: inferDomainTag(title, '') || inferDomainTag(combinedSignals, 'Web'),
            locationType: inferLocationType(`${locationDetail} ${combinedSignals}`, 'Hybrid'),
            locationDetail,
            costType,
            difficulty: inferDifficulty(combinedSignals, 'Beginner'),
            deadlineDate: parseSafeDate(node.startDate || node.endDate || description, 21),
            externalUrl,
            description,
          });
        }
      } catch {
        // Ignore invalid JSON-LD blocks
      }
    }
  });
  return results;
}

export function parseUninetHtml(html, baseUrl = UNINET_EVENTS_URL) {
  if (typeof html !== 'string' || !html.trim()) return [];

  const $ = cheerio.load(html);
  const jsonLdEvents = extractJsonLdEvents($, baseUrl);
  if (jsonLdEvents.length > 0) {
    return jsonLdEvents;
  }

  $('script, style, noscript, iframe, object, embed').remove();
  const candidates = [];

  const nodes = $('article, [data-event], .event-card, .event-item, .card');
  const targets = nodes.length ? nodes : $('a[href*="/events/"], a[href*="/event/"]').closest('div, li, tr');

  targets.each((_, element) => {
    const root = $(element);
    const titleRaw =
      root.find('h1, h2, h3, h4, .event-title, [data-event-title]').first().text() ||
      root.find('a').first().text();
    const title = sanitizeText(titleRaw, 100);
    if (!title || title.length < 4) return;

    const href =
      root.find('a[href]').first().attr('href') ||
      root.attr('data-url') ||
      root.attr('href') ||
      '';
    const externalUrl = sanitizeUrl(href, baseUrl);
    if (!externalUrl) return;

    const organizerRaw =
      root.find('.organizer, .event-organizer, .club, [data-organizer]').first().text() ||
      'UniNET MY';
    const organizer = sanitizeText(organizerRaw, 80, 'UniNET MY');

    const dateRaw =
      root.find('time').first().attr('datetime') ||
      root.find('time, .date, .event-date, [data-deadline]').first().text();
    const deadlineDate = parseSafeDate(dateRaw, 21);

    const locationRaw =
      root.find('.location, .venue, .event-location, [data-location]').first().text() ||
      'Malaysia';
    const locationDetail = sanitizeText(locationRaw, 120, 'Malaysia');

    const descriptionRaw =
      root.find('p, .description, .event-description, .summary').first().text() ||
      `${title} organized by ${organizer}.`;
    let description = sanitizeText(descriptionRaw, 3000);
    if (description.length < 20) {
      description = sanitizeText(`${description} Hosted by ${organizer} (${locationDetail}).`, 3000);
    }

    const combinedSignals = `${title} ${description} ${root.text()}`;

    candidates.push({
      title,
      organizer,
      category: inferCategory(title, '') || inferCategory(combinedSignals, 'Hackathon'),
      domainTag: inferDomainTag(title, '') || inferDomainTag(combinedSignals, 'Web'),
      locationType: inferLocationType(`${locationDetail} ${combinedSignals}`, 'On-Site'),
      locationDetail,
      costType: inferCostType(combinedSignals, 'Free'),
      difficulty: inferDifficulty(combinedSignals, 'Beginner'),
      deadlineDate,
      externalUrl,
      description,
    });
  });

  return candidates;
}

export function parseUninetSitemapEventUrls(xml, maxUrls = 10) {
  if (typeof xml !== 'string' || !xml.trim()) return [];
  const $ = cheerio.load(xml, { xmlMode: true });
  const entries = [];
  $('url').each((_, node) => {
    const loc = $(node).find('loc').text().trim();
    const lastmod = $(node).find('lastmod').text().trim();
    if (/^https:\/\/uninet\.my\/events\/[A-Za-z0-9_-]+$/i.test(loc)) {
      entries.push({ loc, lastmod });
    }
  });
  entries.sort((a, b) => b.lastmod.localeCompare(a.lastmod));
  return entries.slice(0, maxUrls).map((entry) => entry.loc);
}

function filterActiveEvents(items, minTimestampMs) {
  if (typeof minTimestampMs !== 'number' || Number.isNaN(minTimestampMs)) {
    return items;
  }
  return items.filter(
    (item) => item?.deadlineDate instanceof Date && item.deadlineDate.getTime() >= minTimestampMs,
  );
}

export async function fetchUninetEvents(httpClient = axios, options = {}) {
  const { minTimestampMs = Date.now(), requestDelayMs = 150 } = options;
  const allowed = await checkRobotsAllowed(UNINET_EVENTS_URL, httpClient);
  if (!allowed) {
    throw new Error('UniNET MY robots.txt disallows scraping /events.');
  }

  const headers = {
    'User-Agent': BOT_USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml',
  };

  const response = await httpClient.get(UNINET_EVENTS_URL, { timeout: 10000, headers });
  const directCandidates = filterActiveEvents(
    parseUninetHtml(response.data, UNINET_EVENTS_URL),
    minTimestampMs,
  );
  if (directCandidates.length > 0) {
    return directCandidates;
  }

  // Fallback for SPA listing page: inspect public sitemap.xml and read per-event SEO JSON-LD pages
  const sitemapRes = await httpClient.get(UNINET_SITEMAP_URL, { timeout: 10000, headers });
  const eventUrls = parseUninetSitemapEventUrls(sitemapRes.data, 10);
  const collected = [];

  for (let index = 0; index < eventUrls.length; index += 1) {
    const eventUrl = eventUrls[index];
    if (index > 0 && requestDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, requestDelayMs));
    }
    try {
      const pageRes = await httpClient.get(eventUrl, { timeout: 10000, headers });
      const parsed = parseUninetHtml(pageRes.data, eventUrl);
      collected.push(...filterActiveEvents(parsed, minTimestampMs));
    } catch {
      // Isolate individual event page failures
    }
  }

  return collected;
}
