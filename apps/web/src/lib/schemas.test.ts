import { describe, expect, it } from 'vitest';
import { newsAndOssCreateSchema, opportunitySubmissionSchema } from './schemas.ts';

const validOpportunity = {
  title: 'Sample event',
  organizer: 'Example Club',
  category: 'Hackathon' as const,
  domainTag: 'Web',
  locationType: 'Remote' as const,
  locationDetail: 'Online',
  costType: 'Free' as const,
  difficulty: 'Beginner' as const,
  deadline: '2027-01-10',
  externalUrl: 'https://example.com/event',
  description: 'A student hackathon open to undergraduates learning modern web development.',
};

describe('opportunity submission validation', () => {
  it('requires a valid URL and useful description', () => {
    const result = opportunitySubmissionSchema.safeParse({
      ...validOpportunity,
      externalUrl: 'not-a-url',
      description: 'Short',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path[0])).toEqual(['externalUrl', 'description']);
    }
  });

  it('rejects non-http(s) URLs and fields exceeding Firestore rule max lengths', () => {
    const badScheme = opportunitySubmissionSchema.safeParse({
      ...validOpportunity,
      externalUrl: 'ftp://example.com/event',
    });
    expect(badScheme.success).toBe(false);

    const tooLong = opportunitySubmissionSchema.safeParse({
      ...validOpportunity,
      domainTag: 'A'.repeat(41),
      locationDetail: 'B'.repeat(121),
      externalUrl: `https://example.com/${'c'.repeat(490)}`,
    });
    expect(tooLong.success).toBe(false);
    if (!tooLong.success) {
      expect(tooLong.error.issues.map((issue) => issue.path[0])).toEqual([
        'domainTag',
        'locationDetail',
        'externalUrl',
      ]);
    }
  });
});

describe('newsAndOss validation', () => {
  it('accepts valid entries and rejects invalid URLs or empty tags', () => {
    expect(
      newsAndOssCreateSchema.safeParse({
        entryType: 'oss',
        title: 'Example Repo',
        summary: 'Beginner-friendly repository with well-scoped issues.',
        techTags: ['TypeScript'],
        repoLanguage: 'TypeScript',
        difficultyTag: 'Good First Issue',
        externalUrl: 'https://github.com/example/repo',
        status: 'published',
      }).success,
    ).toBe(true);

    expect(
      newsAndOssCreateSchema.safeParse({
        entryType: 'news',
        title: 'Bad Entry',
        summary: 'Valid summary text for testing schema.',
        techTags: [],
        externalUrl: 'javascript:alert(1)',
        status: 'draft',
      }).success,
    ).toBe(false);
  });
});
