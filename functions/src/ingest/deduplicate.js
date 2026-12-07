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
