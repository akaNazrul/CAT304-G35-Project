import type { Opportunity } from '../types/schema.ts';
import { fromTimestamp } from './dates.ts';

export type DeadlineRangeFilter = 'all' | 'next-7' | 'next-30' | 'active';
export type OpportunitySortBy = 'deadline' | 'updated';

export interface OpportunityFilters {
  query?: string;
  category?: string;
  domainTags?: string[];
  locationTypes?: string[];
  costTypes?: string[];
  difficulties?: string[];
  deadlineRange?: DeadlineRangeFilter;
  sortBy?: OpportunitySortBy;
  now?: Date;
}

export function filterOpportunities(
  opportunities: Opportunity[],
  filters: OpportunityFilters,
): Opportunity[] {
  const query = filters.query?.trim().toLowerCase();
  const nowMs = (filters.now || new Date()).getTime();
  const deadlineRange = filters.deadlineRange || 'all';

  const filtered = opportunities.filter((item) => {
    const matchesQuery =
      !query ||
      `${item.title} ${item.organizer} ${item.domainTag} ${item.locationDetail}`
        .toLowerCase()
        .includes(query);
    const matchesCategory = !filters.category || item.category === filters.category;
    const matchesDomain = !filters.domainTags?.length || filters.domainTags.includes(item.domainTag);
    const matchesLocation =
      !filters.locationTypes?.length || filters.locationTypes.includes(item.locationType);
    const matchesCost = !filters.costTypes?.length || filters.costTypes.includes(item.costType);
    const matchesDifficulty =
      !filters.difficulties?.length || filters.difficulties.includes(item.difficulty);

    let matchesDeadline = true;
    if (deadlineRange !== 'all') {
      const deadlineMs = fromTimestamp(item.deadline).getTime();
      const diffDays = Math.ceil((deadlineMs - nowMs) / 86_400_000);
      if (deadlineRange === 'active') {
        matchesDeadline = deadlineMs >= nowMs;
      } else if (deadlineRange === 'next-7') {
        matchesDeadline = deadlineMs >= nowMs && diffDays <= 7;
      } else if (deadlineRange === 'next-30') {
        matchesDeadline = deadlineMs >= nowMs && diffDays <= 30;
      }
    }

    return (
      matchesQuery &&
      matchesCategory &&
      matchesDomain &&
      matchesLocation &&
      matchesCost &&
      matchesDifficulty &&
      matchesDeadline
    );
  });

  if (!filters.sortBy) {
    return filtered;
  }

  return [...filtered].sort((a, b) => {
    if (filters.sortBy === 'updated') {
      return fromTimestamp(b.updatedAt).getTime() - fromTimestamp(a.updatedAt).getTime();
    }
    return fromTimestamp(a.deadline).getTime() - fromTimestamp(b.deadline).getTime();
  });
}
