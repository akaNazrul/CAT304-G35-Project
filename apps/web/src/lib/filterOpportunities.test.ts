import { describe, expect, it } from 'vitest';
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
});
