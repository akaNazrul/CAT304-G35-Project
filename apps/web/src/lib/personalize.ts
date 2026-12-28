import type { CareerPath, Opportunity, User } from '../types/schema.ts';

const CAREER_DOMAIN_MAP: Record<string, string[]> = {
  'software-engineering': ['Web', 'Cloud', 'Data'],
  'data-analytics': ['Data', 'AI'],
  cybersecurity: ['Cybersecurity'],
  'cloud-computing': ['Cloud', 'Cybersecurity'],
  'front-end-development': ['Web'],
  'artificial-intelligence': ['AI', 'Data'],
};

const INTEREST_DOMAIN_MAP: Record<string, string[]> = {
  React: ['Web'],
  Python: ['AI', 'Data', 'Cybersecurity'],
  Cybersecurity: ['Cybersecurity'],
  Cloud: ['Cloud'],
  Data: ['Data'],
  AI: ['AI'],
};

const INTEREST_PATH_MAP: Record<string, string[]> = {
  React: ['front-end-development', 'software-engineering'],
  Python: ['artificial-intelligence', 'data-analytics', 'software-engineering'],
  Cybersecurity: ['cybersecurity'],
  Cloud: ['cloud-computing'],
  Data: ['data-analytics', 'artificial-intelligence'],
  AI: ['artificial-intelligence', 'data-analytics'],
};

function getPreferredDomains(interestTags: string[] = [], targetCareerSlug = ''): Set<string> {
  const domains = new Set<string>();
  for (const tag of interestTags) {
    for (const mapped of INTEREST_DOMAIN_MAP[tag] ?? []) {
      domains.add(mapped);
    }
  }
  if (targetCareerSlug) {
    for (const mapped of CAREER_DOMAIN_MAP[targetCareerSlug] ?? []) {
      domains.add(mapped);
    }
  }
  return domains;
}

/** Returns a match score (> 0 when an opportunity aligns with user interests or target career). */
export function scoreOpportunityForProfile(
  opportunity: Opportunity,
  profile?: Pick<User, 'interestTags' | 'targetCareerSlug'> | null,
): number {
  if (!profile) return 0;
  const interestTags = Array.isArray(profile.interestTags) ? profile.interestTags : [];
  const targetCareerSlug = typeof profile.targetCareerSlug === 'string' ? profile.targetCareerSlug : '';
  if (!interestTags.length && !targetCareerSlug) return 0;

  let score = 0;
  const targetDomains = new Set(CAREER_DOMAIN_MAP[targetCareerSlug] ?? []);
  const preferredDomains = getPreferredDomains(interestTags, targetCareerSlug);

  if (targetDomains.has(opportunity.domainTag)) {
    score += 3;
  }
  if (preferredDomains.has(opportunity.domainTag)) {
    score += 2;
  }

  const haystack = `${opportunity.title} ${opportunity.description} ${opportunity.domainTag}`.toLowerCase();
  for (const tag of interestTags) {
    if (haystack.includes(tag.toLowerCase())) {
      score += 1;
    }
  }

  return score;
}

/** Stably prioritizes opportunities matching the user's interests and target career first. */
export function sortOpportunitiesForProfile<T extends Opportunity>(
  items: T[],
  profile?: Pick<User, 'interestTags' | 'targetCareerSlug'> | null,
): T[] {
  if (!profile || (!profile.interestTags?.length && !profile.targetCareerSlug)) {
    return items;
  }

  return items
    .map((item, index) => ({ item, index, score: scoreOpportunityForProfile(item, profile) }))
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index))
    .map((entry) => entry.item);
}

/** Stably prioritizes the user's target career path first, followed by interest matches. */
export function sortCareerPathsForProfile<T extends CareerPath>(
  paths: T[],
  profile?: Pick<User, 'interestTags' | 'targetCareerSlug'> | null,
): T[] {
  if (!profile || (!profile.interestTags?.length && !profile.targetCareerSlug)) {
    return paths;
  }

  const interestTags = Array.isArray(profile.interestTags) ? profile.interestTags : [];
  const targetSlug = profile.targetCareerSlug || '';
  const interestSlugs = new Set<string>();
  for (const tag of interestTags) {
    for (const slug of INTEREST_PATH_MAP[tag] ?? []) {
      interestSlugs.add(slug);
    }
  }

  return paths
    .map((path, index) => {
      let score = 0;
      if (targetSlug && path.slug === targetSlug) score += 10;
      if (interestSlugs.has(path.slug)) score += 3;
      return { path, index, score };
    })
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index))
    .map((entry) => entry.path);
}
