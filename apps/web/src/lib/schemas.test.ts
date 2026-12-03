import { describe, expect, it } from 'vitest';
import { opportunitySubmissionSchema } from './schemas.ts';

describe('opportunity submission validation', () => {
  it('requires a valid URL and useful description', () => {
    const result = opportunitySubmissionSchema.safeParse({
      title: 'Sample event',
      organizer: 'Example Club',
      category: 'Hackathon',
      domainTag: 'Web',
      locationType: 'Remote',
      locationDetail: 'Online',
      costType: 'Free',
      difficulty: 'Beginner',
      deadline: '2027-01-10',
      externalUrl: 'not-a-url',
      description: 'Short',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path[0])).toEqual(['externalUrl', 'description']);
    }
  });
});
