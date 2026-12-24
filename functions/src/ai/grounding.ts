import type { Firestore } from 'firebase-admin/firestore';

const MAX_OPPORTUNITIES_FETCH = 25;
const MAX_OPPORTUNITIES_IN_PROMPT = 15;
const MAX_RESOURCES_FETCH = 30;
const MAX_RESOURCES_IN_PROMPT = 10;
const MAX_CAREER_PATHS_IN_PROMPT = 6;

interface OpportunityRecord {
  title?: string;
  organizer?: string;
  category?: string;
  domainTag?: string;
  locationType?: string;
  locationDetail?: string;
  costType?: string;
  difficulty?: string;
  deadline?: { toMillis?: () => number; toDate?: () => Date; seconds?: number };
  externalUrl?: string;
  status?: string;
}

interface CareerPathRecord {
  title?: string;
  slug?: string;
  targetRoles?: string[];
  recommendedCerts?: string[];
}

interface LearningResourceRecord {
  title?: string;
  provider?: string;
  resourceType?: string;
  careerPathSlug?: string;
  skillLevel?: string;
  isFree?: boolean;
  duration?: string | null;
  status?: string;
}

export interface CareerGroundingSnapshot {
  contextText: string;
  opportunitiesCount: number;
  careerPathsCount: number;
  learningResourcesCount: number;
  fetchedAtIso: string;
}

function getMillis(value: OpportunityRecord['deadline']): number | null {
  if (!value) return null;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (typeof value.seconds === 'number') return value.seconds * 1000;
  return null;
}

function formatDateMY(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

function cleanField(value: unknown, fallback = 'Not specified', maxLen = 80): string {
  if (typeof value !== 'string') return fallback;
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (!normalized) return fallback;
  return normalized.length > maxLen ? `${normalized.slice(0, maxLen - 3)}...` : normalized;
}

/**
 * Fetches a compact, read-only snapshot of published CS CareerPrep records from Firestore.
 * Admin SDK bypasses client rules, so every query explicitly enforces `status == 'published'`
 * on moderated collections to match firestore.rules.
 */
export async function fetchCareerGroundingContext(
  db: Firestore,
  targetCareerSlug = '',
  nowMs = Date.now(),
): Promise<CareerGroundingSnapshot> {
  const todayIso = formatDateMY(nowMs);
  const normalizedTarget = targetCareerSlug.trim().toLowerCase();

  let opportunityLines: string[] = [];
  let pathLines: string[] = [];
  let resourceLines: string[] = [];

  const [oppResult, pathResult, resResult] = await Promise.allSettled([
    db
      .collection('opportunities')
      .where('status', '==', 'published')
      .orderBy('deadline', 'asc')
      .limit(MAX_OPPORTUNITIES_FETCH)
      .get(),
    db.collection('careerPaths').limit(MAX_CAREER_PATHS_IN_PROMPT).get(),
    db
      .collection('learningResources')
      .where('status', '==', 'published')
      .limit(MAX_RESOURCES_FETCH)
      .get(),
  ]);

  if (oppResult.status === 'fulfilled') {
    const active = oppResult.value.docs
      .map((doc) => ({ id: doc.id, ...(doc.data() as OpportunityRecord) }))
      .filter((item) => {
        if (item.status && item.status !== 'published') return false;
        const deadlineMs = getMillis(item.deadline);
        return deadlineMs === null || deadlineMs >= nowMs;
      })
      .sort((a, b) => (getMillis(a.deadline) ?? Number.MAX_SAFE_INTEGER) - (getMillis(b.deadline) ?? Number.MAX_SAFE_INTEGER))
      .slice(0, MAX_OPPORTUNITIES_IN_PROMPT);

    opportunityLines = active.map((item) => {
      const deadlineMs = getMillis(item.deadline);
      const deadlineStr = deadlineMs !== null ? formatDateMY(deadlineMs) : 'Check official page';
      return [
        `- [${cleanField(item.category, 'Event', 20)}] ${cleanField(item.title, 'Untitled', 90)}`,
        `by ${cleanField(item.organizer, 'Organizer', 60)}`,
        `| Domain: ${cleanField(item.domainTag, 'General', 24)}`,
        `| ${cleanField(item.locationType, 'TBD', 12)} (${cleanField(item.locationDetail, 'TBD', 40)})`,
        `| ${cleanField(item.costType, 'TBD', 8)} | ${cleanField(item.difficulty, 'All', 14)}`,
        `| Deadline: ${deadlineStr}`,
      ].join(' ');
    });
  }

  if (pathResult.status === 'fulfilled') {
    pathLines = pathResult.value.docs.map((doc) => {
      const item = doc.data() as CareerPathRecord;
      const roles = Array.isArray(item.targetRoles) ? item.targetRoles.slice(0, 3).join(', ') : '';
      const certs = Array.isArray(item.recommendedCerts)
        ? item.recommendedCerts.slice(0, 2).join(', ')
        : '';
      return `- ${cleanField(item.title, doc.id, 50)} (slug: ${cleanField(item.slug, doc.id, 40)})${roles ? ` | Roles: ${roles}` : ''}${certs ? ` | Certs: ${certs}` : ''}`;
    });
  }

  if (resResult.status === 'fulfilled') {
    const published = resResult.value.docs
      .map((doc) => doc.data() as LearningResourceRecord)
      .filter((item) => !item.status || item.status === 'published');

    const sorted = [...published].sort((a, b) => {
      const aMatch = normalizedTarget && a.careerPathSlug?.toLowerCase() === normalizedTarget ? 0 : 1;
      const bMatch = normalizedTarget && b.careerPathSlug?.toLowerCase() === normalizedTarget ? 0 : 1;
      return aMatch - bMatch;
    });

    resourceLines = sorted.slice(0, MAX_RESOURCES_IN_PROMPT).map((item) => {
      const cost = item.isFree === true ? 'Free' : item.isFree === false ? 'Paid' : 'Check source';
      const duration = item.duration ? ` | ${cleanField(item.duration, '', 20)}` : '';
      return `- [${cleanField(item.resourceType, 'Resource', 20)}] ${cleanField(item.title, 'Untitled', 80)} by ${cleanField(item.provider, 'Provider', 50)} | Track: ${cleanField(item.careerPathSlug, 'general', 30)} | ${cleanField(item.skillLevel, 'All', 14)} | ${cost}${duration}`;
    });
  }

  const oppStatusLine =
    oppResult.status === 'rejected'
      ? 'Unable to fetch active opportunities right now.'
      : opportunityLines.length
        ? opportunityLines.join('\n')
        : 'None currently listed.';

  const pathStatusLine =
    pathResult.status === 'rejected'
      ? 'Unable to fetch career pathways right now.'
      : pathLines.length
        ? pathLines.join('\n')
        : 'None currently listed.';

  const resStatusLine =
    resResult.status === 'rejected'
      ? 'Unable to fetch learning resources right now.'
      : resourceLines.length
        ? resourceLines.join('\n')
        : 'None currently listed.';

  const contextText = [
    `Reference date (Malaysia): ${todayIso}`,
    `ACTIVE PUBLISHED OPPORTUNITIES (${opportunityLines.length}):`,
    oppStatusLine,
    `CAREER PATHWAYS (${pathLines.length}):`,
    pathStatusLine,
    `PUBLISHED LEARNING RESOURCES (${resourceLines.length}):`,
    resStatusLine,
  ].join('\n');

  return {
    contextText,
    opportunitiesCount: opportunityLines.length,
    careerPathsCount: pathLines.length,
    learningResourcesCount: resourceLines.length,
    fetchedAtIso: todayIso,
  };
}
