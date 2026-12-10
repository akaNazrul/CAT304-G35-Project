import { describe, expect, it } from 'vitest';
import { toTimestamp } from './dates.ts';
import { filterOpportunities } from './filterOpportunities.ts';
import { opportunities } from './placeholders/mock/mockData.ts';

describe('filterOpportunities', () => {
  it('matches title, organizer, category, and filter facets together', () => {
    const result = filterOpportunities(opportunities, {
      query: 'example security',
      category: 'CTF',
      locationTypes: ['Remote'],
      costTypes: ['Free'],
      difficulties: ['Intermediate'],
    });
    expect(result.map((item) => item.id)).toEqual(['sample-ctf']);
  });

  it('returns all records when filters are blank and ignores query whitespace', () => {
    expect(filterOpportunities(opportunities, { query: '  ' })).toHaveLength(opportunities.length);
  });

  it('filters by deadline window and sorts by deadline ascending or updated descending', () => {
    const now = new Date('2026-12-01T00:00:00Z');
    const customList = [
      {
        ...opportunities[0],
        id: 'expired',
        deadline: toTimestamp(new Date('2026-11-28T00:00:00Z')),
        updatedAt: toTimestamp(new Date('2026-11-29T00:00:00Z')),
      },
      {
        ...opportunities[1],
        id: 'soon-3d',
        deadline: toTimestamp(new Date('2026-12-04T00:00:00Z')),
        updatedAt: toTimestamp(new Date('2026-11-25T00:00:00Z')),
      },
      {
        ...opportunities[2],
        id: 'later-20d',
        deadline: toTimestamp(new Date('2026-12-21T00:00:00Z')),
        updatedAt: toTimestamp(new Date('2026-11-30T00:00:00Z')),
      },
    ];

    const next7 = filterOpportunities(customList, { deadlineRange: 'next-7', now });
    expect(next7.map((item) => item.id)).toEqual(['soon-3d']);

    const activeSortedUpdated = filterOpportunities(customList, {
      deadlineRange: 'active',
      sortBy: 'updated',
      now,
    });
    expect(activeSortedUpdated.map((item) => item.id)).toEqual(['later-20d', 'soon-3d']);
  });
});
