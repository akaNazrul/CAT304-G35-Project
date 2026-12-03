import type { Opportunity } from '../types/schema.ts';

export interface OpportunityFilters {
  query?: string;
  category?: string;
  domainTags?: string[];
  locationTypes?: string[];
  costTypes?: string[];
  difficulties?: string[];
}

export function filterOpportunities(
  opportunities: Opportunity[],
  filters: OpportunityFilters,
): Opportunity[] {
  const query = filters.query?.trim().toLowerCase();
  return opportunities.filter((item) => {
    const matchesQuery =
      !query ||
      `${item.title} ${item.organizer} ${item.domainTag}`.toLowerCase().includes(query);
    const matchesCategory = !filters.category || item.category === filters.category;
    const matchesDomain = !filters.domainTags?.length || filters.domainTags.includes(item.domainTag);
    const matchesLocation =
      !filters.locationTypes?.length || filters.locationTypes.includes(item.locationType);
    const matchesCost = !filters.costTypes?.length || filters.costTypes.includes(item.costType);
    const matchesDifficulty =
      !filters.difficulties?.length || filters.difficulties.includes(item.difficulty);

    return (
      matchesQuery &&
      matchesCategory &&
      matchesDomain &&
      matchesLocation &&
      matchesCost &&
      matchesDifficulty
    );
  });
}
