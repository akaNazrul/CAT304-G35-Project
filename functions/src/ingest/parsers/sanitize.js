import * as cheerio from 'cheerio';

export function stripHtml(raw = '') {
  if (typeof raw !== 'string') return '';
  const $ = cheerio.load(`<div>${raw}</div>`);
  $('script, style, noscript, iframe, object, embed').remove();
  const decoded = $('div').text();
  return decoded
    .replace(/<[^>]*>/g, ' ')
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
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;

  try {
    const resolved = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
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
  if (/\b(ctf|cyber|security|infosec|pentest|forensic|crypto|pwn)\b/.test(value)) {
    return 'Cybersecurity';
  }
  if (/\b(ai|artificial intelligence|ml|machine learning|llm|nlp|deep learning)\b/.test(value)) {
    return 'AI';
  }
  if (/\b(data|analytics|datathon|sql|bi|big data)\b/.test(value)) {
    return 'Data';
  }
  if (/\b(cloud|aws|gcp|azure|kubernetes|devops|docker)\b/.test(value)) {
    return 'Cloud';
  }
  if (/\b(web|frontend|backend|fullstack|react|javascript|typescript|mobile|app)\b/.test(value)) {
    return 'Web';
  }
  return fallback;
}

export function inferLocationType(raw = '', fallback = 'On-Site') {
  const value = stripHtml(raw).toLowerCase();
  if (/\b(hybrid)\b/.test(value)) return 'Hybrid';
  if (/\b(online|remote|virtual|discord|zoom)\b/.test(value)) return 'Remote';
  if (/\b(on-site|onsite|physical|campus|venue|kuala lumpur|penang|usm|hall)\b/.test(value)) {
    return 'On-Site';
  }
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

  // Handle ranges like "12 Dec 2026 - 14 Dec 2026" or "04 Dec 10:00 UTC — 06 Dec 2026 18:00 UTC"
  let firstSegment = cleaned.split(/\s+(?:to|–|—|-)\s+/i)[0]?.trim() || cleaned;
  if (!/\b\d{4}\b/.test(firstSegment)) {
    const dayMonthMatch = firstSegment.match(/\b(\d{1,2}\s+[A-Za-z]{3,9})(.*)$/);
    if (dayMonthMatch) {
      firstSegment = `${dayMonthMatch[1]} ${inferredYear}${dayMonthMatch[2]}`;
    }
  }

  const parsed = new Date(firstSegment);
  if (!Number.isNaN(parsed.getTime()) && parsed.getUTCFullYear() >= 2020) {
    return parsed;
  }

  // Fallback regex for DD MMM YYYY or YYYY-MM-DD inside longer text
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
