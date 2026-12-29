/**
 * Standalone Vercel Serverless Function mirroring functions/src/ingest/scrapePublicEvents.ts.
 * Zero-dependency fetch + JSON/JSON-LD parsing so the app stays on Firebase Spark + Vercel.
 *
 * Required Vercel env vars:
 *   FIREBASE_PROJECT_ID  - Firebase project ID (falls back to VITE_FIREBASE_PROJECT_ID)
 *   FIREBASE_WEB_API_KEY - Firebase Web API key (falls back to VITE_FIREBASE_API_KEY)
 * Optional Vercel env vars:
 *   ALLOWED_ORIGINS      - Comma-separated CORS origins
 */
import {
  BOT_USER_AGENT,
  checkRobotsAllowed,
  createIpRateLimiter,
  createOpportunityDoc,
  fetchExistingOpportunityKeys,
  filterDuplicateOpportunities,
  inferCategory,
  inferCostType,
  inferDifficulty,
  inferDomainTag,
  inferLocationType,
  isValidOpportunityCandidate,
  parseRequestBody,
  parseSafeDate,
  redactSecrets,
  requireAdminFromRequest,
  sanitizeText,
  sanitizeUrl,
  setCorsHeaders,
  writeAuditLog,
} from './_ingest.js';

const CTFTIME_API_URL = 'https://ctftime.org/api/v1/events/';
const UNINET_EVENTS_URL = 'https://uninet.my/events';
const UNINET_SITEMAP_URL = 'https://uninet.my/sitemap.xml';
const UPSTREAM_TIMEOUT_MS = 8_000;
const PAGE_TIMEOUT_MS = 6_000;

const isRateLimited = createIpRateLimiter(6, 60_000);

function parseCtftimeApiJson(items = []) {
  if (!Array.isArray(items)) return [];
  const candidates = [];

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const title = sanitizeText(item.title || '', 100);
    const externalUrl = sanitizeUrl(item.url || item.ctftime_url || '', 'https://ctftime.org');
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

function extractJsonLdEvents(html, baseUrl) {
  const results = [];
  const scriptMatches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);

  for (const match of scriptMatches) {
    const rawJson = match[1]?.trim();
    if (!rawJson) continue;
    // UniNET sometimes places multiple top-level JSON objects back-to-back in one script tag.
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
          const locationName = sanitizeText(node.location?.name || node.location?.address || '', 120);
          const combinedSignals = `${title} ${keywords} ${description}`;
          const locationType = inferLocationType(`${locationName} ${combinedSignals}`, 'Hybrid');
          const locationDetail = locationName || (locationType === 'Remote' ? 'Online' : 'Malaysia');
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
            locationType,
            locationDetail,
            costType,
            difficulty: inferDifficulty(combinedSignals, 'Beginner'),
            deadlineDate: parseSafeDate(node.startDate || node.endDate || description, 21),
            externalUrl,
            description,
          });
        }
      } catch {
        // Ignore malformed JSON-LD blocks
      }
    }
  }

  return results;
}

function parseUninetSitemapEventUrls(xml, maxUrls = 10) {
  if (typeof xml !== 'string' || !xml.trim()) return [];
  const entries = [];
  for (const match of xml.matchAll(/<url>([\s\S]*?)<\/url>/gi)) {
    const block = match[1];
    const loc = block.match(/<loc>\s*([^<\s]+)\s*<\/loc>/i)?.[1]?.trim() || '';
    const lastmod = block.match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i)?.[1]?.trim() || '';
    if (/^https:\/\/uninet\.my\/events\/[A-Za-z0-9_-]+$/i.test(loc)) {
      entries.push({ loc, lastmod });
    }
  }
  entries.sort((a, b) => b.lastmod.localeCompare(a.lastmod));
  return entries.slice(0, maxUrls).map((entry) => entry.loc);
}

async function fetchCtftimeEvents(nowMs = Date.now()) {
  const allowed = await checkRobotsAllowed(CTFTIME_API_URL);
  if (!allowed) {
    throw new Error('CTFtime robots.txt disallows API scraping.');
  }
  const startUnix = Math.floor(nowMs / 1000);
  const finishUnix = startUnix + 90 * 86_400;
  const response = await fetch(`${CTFTIME_API_URL}?limit=25&start=${startUnix}&finish=${finishUnix}`, {
    headers: { 'User-Agent': BOT_USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`CTFtime API returned HTTP ${response.status}.`);
  }
  const data = await response.json();
  return parseCtftimeApiJson(data).filter((item) => item.deadlineDate.getTime() >= nowMs);
}

async function fetchUninetEvents(nowMs = Date.now()) {
  const allowed = await checkRobotsAllowed(UNINET_EVENTS_URL);
  if (!allowed) {
    throw new Error('UniNET MY robots.txt disallows scraping /events.');
  }
  const headers = {
    'User-Agent': BOT_USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml',
  };
  const sitemapRes = await fetch(UNINET_SITEMAP_URL, {
    headers,
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!sitemapRes.ok) {
    throw new Error(`UniNET sitemap returned HTTP ${sitemapRes.status}.`);
  }
  const eventUrls = parseUninetSitemapEventUrls(await sitemapRes.text(), 10);
  const settled = await Promise.allSettled(
    eventUrls.map(async (url) => {
      const pageRes = await fetch(url, { headers, signal: AbortSignal.timeout(PAGE_TIMEOUT_MS) });
      if (!pageRes.ok) return [];
      return extractJsonLdEvents(await pageRes.text(), url);
    }),
  );

  const collected = [];
  for (const outcome of settled) {
    if (outcome.status !== 'fulfilled') continue;
    for (const item of outcome.value) {
      if (item.deadlineDate.getTime() >= nowMs) collected.push(item);
    }
  }
  return collected;
}

export default async function handler(req, res) {
  const originAllowed = setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(originAllowed ? 204 : 403).end();
  if (!originAllowed) return res.status(403).json({ error: 'Origin not allowed. Configure ALLOWED_ORIGINS.' });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }
  if (isRateLimited(req)) {
    return res.status(429).json({ error: 'Too many requests. Try again in a minute.' });
  }

  const admin = await requireAdminFromRequest(req, res);
  if (!admin) return undefined;

  const body = parseRequestBody(req);
  const source = body?.source;
  if (source !== 'uninet' && source !== 'ctftime') {
    return res.status(400).json({ error: 'Invalid scrape source. Expected "uninet" or "ctftime".' });
  }

  try {
    const rawCandidates = source === 'uninet' ? await fetchUninetEvents() : await fetchCtftimeEvents();
    const validCandidates = [];
    let invalidCount = 0;
    for (const item of rawCandidates) {
      if (isValidOpportunityCandidate(item)) validCandidates.push(item);
      else invalidCount += 1;
    }

    const existingRecords = await fetchExistingOpportunityKeys(admin);
    const { unique, skipped: duplicateCount } = filterDuplicateOpportunities(validCandidates, existingRecords);

    const createdIds = [];
    for (let i = 0; i < unique.length; i += 5) {
      const batch = unique.slice(i, i + 5);
      const ids = await Promise.all(
        batch.map((candidate) => createOpportunityDoc(admin, candidate, 'web_scraper')),
      );
      createdIds.push(...ids);
    }

    await writeAuditLog(
      admin,
      'SCRAPE_IMPORT',
      createdIds.length === 1 ? createdIds[0] : `${source}:${createdIds.length}`,
    );

    return res.status(200).json({
      created: createdIds.length,
      skipped: duplicateCount + invalidCount,
    });
  } catch (error) {
    console.error(`[scrapePublicEvents] ${redactSecrets(error instanceof Error ? error.message : 'Unknown error')}`);
    return res.status(502).json({
      error: `Failed to scrape ${source}: ${redactSecrets(error instanceof Error ? error.message : 'Upstream error.')}`,
    });
  }
}
