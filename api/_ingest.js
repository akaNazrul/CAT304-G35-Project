export const OPPORTUNITY_CATEGORIES = [
  'Internship',
  'Hackathon',
  'CTF',
  'Conference',
  'Certification',
];
export const DOMAIN_TAGS = ['Web', 'AI', 'Cybersecurity', 'Data', 'Cloud'];
export const LOCATION_TYPES = ['On-Site', 'Hybrid', 'Remote'];
export const COST_TYPES = ['Free', 'Paid'];
export const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced'];

export const BOT_USER_AGENT = 'CSCareerPrepBot/1.0 (+https://cs.usm.my; CAT304-G35-Academic)';
const FIRESTORE_TIMEOUT_MS = 10_000;

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'ref',
  'fbclid',
  'gclid',
]);

function getAllowedOrigins() {
  const raw = String(process.env.ALLOWED_ORIGINS || '').trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function isProductionRuntime() {
  return process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
}

export function setCorsHeaders(req, res) {
  const allowedOrigins = getAllowedOrigins();
  const requestOrigin = typeof req.headers?.origin === 'string' ? req.headers.origin : '';
  const host = typeof req.headers?.host === 'string' ? req.headers.host : '';
  const isSameHost = Boolean(
    requestOrigin &&
      host &&
      (requestOrigin === `https://${host}` || requestOrigin === `http://${host}`),
  );

  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (isSameHost) {
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Vary', 'Origin');
    return true;
  }

  if (allowedOrigins.length > 0) {
    if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin');
      return true;
    }
    return !requestOrigin;
  }

  if (isProductionRuntime()) {
    return false;
  }

  res.setHeader('Access-Control-Allow-Origin', '*');
  return true;
}

export function getClientIp(req) {
  const forwardedFor = req.headers?.['x-forwarded-for'];
  if (typeof forwardedFor === 'string' && forwardedFor.trim()) {
    return forwardedFor.split(',')[0].trim();
  }
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function createIpRateLimiter(maxRequests, windowMs = 60_000) {
  const entries = new Map();
  return function isRateLimited(req, nowMs = Date.now()) {
    const ip = getClientIp(req);
    const entry = entries.get(ip);
    if (!entry || nowMs - entry.windowStart >= windowMs) {
      entries.set(ip, { windowStart: nowMs, count: 1 });
    } else {
      entry.count += 1;
      if (entry.count > maxRequests) return true;
    }
    for (const [cachedIp, cached] of entries) {
      if (nowMs - cached.windowStart >= windowMs) entries.delete(cachedIp);
    }
    return false;
  };
}

export function parseRequestBody(req) {
  if (req.body === undefined || req.body === null) return null;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return null;
    }
  }
  return typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : null;
}

function extractBearerToken(req) {
  const header = req.headers?.authorization || req.headers?.Authorization;
  if (typeof header !== 'string') return '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

export async function requireAdminFromRequest(req, res) {
  const projectId = String(
    process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '',
  ).trim();
  const firebaseWebApiKey = String(
    process.env.FIREBASE_WEB_API_KEY || process.env.VITE_FIREBASE_API_KEY || '',
  ).trim();
  if (!projectId || !firebaseWebApiKey) {
    res.status(500).json({ error: 'Server Firebase configuration is incomplete.' });
    return null;
  }

  const idToken = extractBearerToken(req);
  if (!idToken) {
    res.status(401).json({ error: 'Admin sign-in is required.' });
    return null;
  }

  let user;
  try {
    const endpoint = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
      signal: AbortSignal.timeout(FIRESTORE_TIMEOUT_MS),
    });
    if (!response.ok) {
      res.status(401).json({ error: 'Invalid or expired sign-in token.' });
      return null;
    }
    const data = await response.json();
    user = data?.users?.[0];
  } catch {
    res.status(503).json({ error: 'Unable to verify admin credentials right now.' });
    return null;
  }

  const uid = typeof user?.localId === 'string' ? user.localId : '';
  if (!uid) {
    res.status(401).json({ error: 'Invalid or expired sign-in token.' });
    return null;
  }

  let claims = {};
  if (typeof user.customAttributes === 'string' && user.customAttributes.trim()) {
    try {
      claims = JSON.parse(user.customAttributes);
    } catch {
      claims = {};
    }
  }
  if (claims?.role !== 'admin') {
    res.status(403).json({ error: 'Admin access is required for this action.' });
    return null;
  }

  return {
    uid,
    email: typeof user.email === 'string' ? user.email : '',
    idToken,
    projectId,
    firebaseWebApiKey,
  };
}

function decodeBasicEntities(text) {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

export function stripHtml(raw = '') {
  if (typeof raw !== 'string') return '';
  const withoutDangerous = raw.replace(
    /<(script|style|noscript|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi,
    ' ',
  );
  return decodeBasicEntities(withoutDangerous.replace(/<[^>]*>/g, ' '))
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeText(raw, maxLength = 300, fallback = '') {
  const cleaned = stripHtml(raw);
  if (!cleaned) return fallback;
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 3).trim()}...` : cleaned;
}

export function sanitizeUrl(raw, baseUrl = '') {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /^(javascript|data|vbscript):/i.test(trimmed)) return null;
  try {
    const resolved = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
    const str = resolved.toString();
    return str.length >= 10 && str.length <= 500 ? str : null;
  } catch {
    return null;
  }
}

export function pickExactEnum(raw, allowed, fallback) {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  const match = allowed.find((item) => item.toLowerCase() === raw.trim().toLowerCase());
  return match || fallback;
}

export function inferCategory(raw = '', fallback = 'Hackathon') {
  const value = stripHtml(raw).toLowerCase();
  if (/\b(ctf|capture the flag|jeopardy|attack[- ]defense)\b/.test(value)) return 'CTF';
  if (/\b(intern|internship|trainee|industrial training)\b/.test(value)) return 'Internship';
  if (/\b(cert|certification|exam|voucher)\b/.test(value)) return 'Certification';
  if (/\b(conference|summit|symposium|meetup|talk|seminar|workshop)\b/.test(value)) return 'Conference';
  if (/\b(hackathon|hack|ideathon|datathon|buildathon)\b/.test(value)) return 'Hackathon';
  return fallback;
}

export function inferDomainTag(raw = '', fallback = 'Web') {
  const value = stripHtml(raw).toLowerCase();
  if (/\b(ctf|cyber|security|infosec|pentest|forensic|crypto|pwn)\b/.test(value)) return 'Cybersecurity';
  if (/\b(ai|artificial intelligence|ml|machine learning|llm|nlp|deep learning)\b/.test(value)) return 'AI';
  if (/\b(data|analytics|datathon|sql|bi|big data)\b/.test(value)) return 'Data';
  if (/\b(cloud|aws|gcp|azure|kubernetes|devops|docker)\b/.test(value)) return 'Cloud';
  if (/\b(web|frontend|backend|fullstack|react|javascript|typescript|mobile|app)\b/.test(value)) return 'Web';
  return fallback;
}

export function inferLocationType(raw = '', fallback = 'On-Site') {
  const value = stripHtml(raw).toLowerCase();
  if (/\b(hybrid)\b/.test(value)) return 'Hybrid';
  if (/\b(online|remote|virtual|discord|zoom)\b/.test(value)) return 'Remote';
  if (/\b(on-site|onsite|physical|campus|venue|kuala lumpur|penang|usm|hall)\b/.test(value)) return 'On-Site';
  return fallback;
}

export function inferCostType(raw = '', fallback = 'Free') {
  const value = stripHtml(raw).toLowerCase();
  if (/\b(free|rm\s*0\b|complimentary|no fee)\b/.test(value)) return 'Free';
  if (/\b(paid|ticket|rm\s*[1-9]|usd|\$[1-9]|fee)\b/.test(value)) return 'Paid';
  return fallback;
}

export function inferDifficulty(raw = '', fallback = 'Beginner') {
  const value = stripHtml(raw).toLowerCase();
  if (/\b(advanced|expert|pro|senior)\b/.test(value)) return 'Advanced';
  if (/\b(intermediate|mid-level)\b/.test(value)) return 'Intermediate';
  if (/\b(beginner|intro|starter|freshman|student)\b/.test(value)) return 'Beginner';
  return fallback;
}

export function parseSafeDate(raw, fallbackDaysFromNow = 30) {
  const fallback = new Date(Date.now() + fallbackDaysFromNow * 86_400_000);
  if (!raw) return fallback;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;

  const cleaned = stripHtml(String(raw)).replace(/\b([A-Za-z]{3})\.,?/g, '$1');
  if (!cleaned) return fallback;

  const explicitYearMatch = cleaned.match(/\b(20\d{2})\b/);
  const inferredYear = explicitYearMatch ? explicitYearMatch[1] : String(new Date().getUTCFullYear());

  let firstSegment = cleaned.split(/\s+(?:to|–|—|-)\s+/i)[0]?.trim() || cleaned;
  if (!/\b\d{4}\b/.test(firstSegment)) {
    const dayMonthMatch = firstSegment.match(/\b(\d{1,2}\s+[A-Za-z]{3,9})(.*)$/);
    if (dayMonthMatch) firstSegment = `${dayMonthMatch[1]} ${inferredYear}${dayMonthMatch[2]}`;
  }

  const parsed = new Date(firstSegment);
  if (!Number.isNaN(parsed.getTime()) && parsed.getUTCFullYear() >= 2020) return parsed;

  const isoMatch = cleaned.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    const isoDate = new Date(`${isoMatch[1]}T23:59:00Z`);
    if (!Number.isNaN(isoDate.getTime())) return isoDate;
  }

  const dmyMatch = cleaned.match(/\b(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})\b/);
  if (dmyMatch) {
    const dmyDate = new Date(dmyMatch[1]);
    if (!Number.isNaN(dmyDate.getTime())) return dmyDate;
  }

  return fallback;
}

export function isValidOpportunityCandidate(item) {
  if (!item || typeof item !== 'object') return false;
  return (
    typeof item.title === 'string' &&
    item.title.length >= 4 &&
    item.title.length <= 120 &&
    typeof item.organizer === 'string' &&
    item.organizer.length >= 2 &&
    item.organizer.length <= 100 &&
    OPPORTUNITY_CATEGORIES.includes(item.category) &&
    DOMAIN_TAGS.includes(item.domainTag) &&
    LOCATION_TYPES.includes(item.locationType) &&
    typeof item.locationDetail === 'string' &&
    item.locationDetail.length >= 2 &&
    item.locationDetail.length <= 120 &&
    COST_TYPES.includes(item.costType) &&
    DIFFICULTIES.includes(item.difficulty) &&
    item.deadlineDate instanceof Date &&
    !Number.isNaN(item.deadlineDate.getTime()) &&
    Boolean(sanitizeUrl(item.externalUrl)) &&
    typeof item.description === 'string' &&
    item.description.length >= 20 &&
    item.description.length <= 3000
  );
}

export function normalizeUrlKey(rawUrl = '') {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    for (const key of [...parsed.searchParams.keys()]) {
      if (TRACKING_QUERY_PARAMS.has(key.toLowerCase()) || key.toLowerCase().startsWith('utm_')) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.searchParams.sort();
    const pathname = parsed.pathname.replace(/\/+$/, '');
    const queryString = parsed.searchParams.toString();
    return `${parsed.protocol}//${parsed.host.toLowerCase()}${pathname}${queryString ? `?${queryString}` : ''}`;
  } catch {
    return trimmed.toLowerCase().split('#')[0].replace(/\/+$/, '');
  }
}

export function normalizeTitleOrganizerKey(title = '', organizer = '') {
  const cleanTitle = String(title).trim().toLowerCase().replace(/\s+/g, ' ');
  const cleanOrganizer = String(organizer).trim().toLowerCase().replace(/\s+/g, ' ');
  return `${cleanTitle}::${cleanOrganizer}`;
}

export function filterDuplicateOpportunities(candidates, existingRecords = []) {
  const seenUrls = new Set();
  const seenTitleOrg = new Set();

  for (const record of existingRecords) {
    const urlKey = normalizeUrlKey(record?.externalUrl || '');
    if (urlKey) seenUrls.add(urlKey);
    const titleOrgKey = normalizeTitleOrganizerKey(record?.title || '', record?.organizer || '');
    if (titleOrgKey !== '::') seenTitleOrg.add(titleOrgKey);
  }

  const unique = [];
  let skipped = 0;

  for (const candidate of candidates) {
    const urlKey = normalizeUrlKey(candidate?.externalUrl || '');
    const titleOrgKey = normalizeTitleOrganizerKey(candidate?.title || '', candidate?.organizer || '');
    if ((urlKey && seenUrls.has(urlKey)) || (titleOrgKey !== '::' && seenTitleOrg.has(titleOrgKey))) {
      skipped += 1;
      continue;
    }
    if (urlKey) seenUrls.add(urlKey);
    if (titleOrgKey !== '::') seenTitleOrg.add(titleOrgKey);
    unique.push(candidate);
  }

  return { unique, skipped };
}

export function isPathAllowedByRobots(robotsTxt, targetPath = '/', userAgent = 'CSCareerPrepBot') {
  if (!robotsTxt || typeof robotsTxt !== 'string') return true;

  const lines = robotsTxt.split(/\r?\n/);
  const rulesByAgent = new Map();
  let currentAgents = [];
  let seenDirectiveSinceAgent = false;

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0].trim();
    if (!line) {
      if (seenDirectiveSinceAgent) {
        currentAgents = [];
        seenDirectiveSinceAgent = false;
      }
      continue;
    }
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const directive = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (directive === 'user-agent') {
      const agent = value.toLowerCase();
      if (currentAgents.length === 0 || seenDirectiveSinceAgent) {
        currentAgents = [agent];
        seenDirectiveSinceAgent = false;
      } else {
        currentAgents.push(agent);
      }
      if (!rulesByAgent.has(agent)) rulesByAgent.set(agent, []);
    } else if ((directive === 'disallow' || directive === 'allow') && currentAgents.length > 0) {
      seenDirectiveSinceAgent = true;
      for (const agent of currentAgents) {
        rulesByAgent.get(agent).push({ type: directive, path: value });
      }
    }
  }

  const normalizedUa = userAgent.toLowerCase();
  const specificKey = [...rulesByAgent.keys()].find(
    (agent) => agent !== '*' && normalizedUa.includes(agent),
  );
  const rules = rulesByAgent.get(specificKey || '*') || [];

  let bestMatch = null;
  for (const rule of rules) {
    if (!rule.path) continue;
    if (targetPath.startsWith(rule.path) && (!bestMatch || rule.path.length > bestMatch.path.length)) {
      bestMatch = rule;
    }
  }
  return !bestMatch || bestMatch.type !== 'disallow';
}

export async function checkRobotsAllowed(targetUrl) {
  const parsed = new URL(targetUrl);
  const robotsUrl = `${parsed.origin}/robots.txt`;
  try {
    const response = await fetch(robotsUrl, {
      headers: { 'User-Agent': BOT_USER_AGENT },
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 404 || response.status === 403) return true;
    if (!response.ok) return false;
    const text = await response.text();
    return isPathAllowedByRobots(text, parsed.pathname, BOT_USER_AGENT);
  } catch {
    return false;
  }
}

function firestoreHeaders(admin) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${admin.idToken}`,
    'x-goog-api-key': admin.firebaseWebApiKey,
  };
}

function firestoreDocsBase(projectId) {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents`;
}

export async function fetchExistingOpportunityKeys(admin) {
  const response = await fetch(`${firestoreDocsBase(admin.projectId)}:runQuery`, {
    method: 'POST',
    headers: firestoreHeaders(admin),
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'opportunities' }],
        select: {
          fields: [
            { fieldPath: 'externalUrl' },
            { fieldPath: 'title' },
            { fieldPath: 'organizer' },
          ],
        },
        limit: 500,
      },
    }),
    signal: AbortSignal.timeout(FIRESTORE_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Firestore read failed with status ${response.status}.`);
  }
  const rows = await response.json();
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((row) => row?.document?.fields)
    .map((row) => ({
      externalUrl: row.document.fields.externalUrl?.stringValue || '',
      title: row.document.fields.title?.stringValue || '',
      organizer: row.document.fields.organizer?.stringValue || '',
    }));
}

export async function createOpportunityDoc(admin, candidate, sourceType) {
  const nowIso = new Date().toISOString();
  const response = await fetch(`${firestoreDocsBase(admin.projectId)}/opportunities`, {
    method: 'POST',
    headers: firestoreHeaders(admin),
    body: JSON.stringify({
      fields: {
        title: { stringValue: candidate.title },
        organizer: { stringValue: candidate.organizer },
        category: { stringValue: candidate.category },
        domainTag: { stringValue: candidate.domainTag },
        locationType: { stringValue: candidate.locationType },
        locationDetail: { stringValue: candidate.locationDetail },
        costType: { stringValue: candidate.costType },
        difficulty: { stringValue: candidate.difficulty },
        deadline: { timestampValue: candidate.deadlineDate.toISOString() },
        externalUrl: { stringValue: candidate.externalUrl },
        description: { stringValue: candidate.description },
        sourceType: { stringValue: sourceType },
        status: { stringValue: 'draft' },
        submittedByUid: { stringValue: admin.uid },
        updatedAt: { timestampValue: nowIso },
      },
    }),
    signal: AbortSignal.timeout(FIRESTORE_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Firestore opportunity create failed with status ${response.status}.`);
  }
  const doc = await response.json();
  return typeof doc?.name === 'string' ? doc.name.split('/').pop() : '';
}

export async function writeAuditLog(admin, action, targetId) {
  const response = await fetch(`${firestoreDocsBase(admin.projectId)}/auditLogs`, {
    method: 'POST',
    headers: firestoreHeaders(admin),
    body: JSON.stringify({
      fields: {
        adminUid: { stringValue: admin.uid },
        adminEmail: { stringValue: admin.email || 'admin@cs-careerprep' },
        action: { stringValue: action },
        targetCollection: { stringValue: 'opportunities' },
        targetId: { stringValue: String(targetId || 'unknown') },
        timestamp: { timestampValue: new Date().toISOString() },
      },
    }),
    signal: AbortSignal.timeout(FIRESTORE_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Firestore auditLog create failed with status ${response.status}.`);
  }
}

export function redactSecrets(message) {
  return String(message || '')
    .replace(/key=[^&\s]+/gi, 'key=[redacted]')
    .replace(/\b(AQ\.[A-Za-z0-9._-]+|AIza[A-Za-z0-9_-]{20,})\b/g, '[redacted]')
    .slice(0, 200);
}
