export function normalizeUrlKey(rawUrl = '') {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const pathname = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.protocol}//${parsed.host.toLowerCase()}${pathname}${parsed.search}`;
  } catch {
    return trimmed.toLowerCase().replace(/\/+$/, '');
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
