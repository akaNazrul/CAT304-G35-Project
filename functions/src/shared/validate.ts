import { z } from 'zod';

export const OPPORTUNITY_CATEGORIES = [
  'Internship',
  'Hackathon',
  'CTF',
  'Conference',
  'Certification',
] as const;

export const LOCATION_TYPES = ['On-Site', 'Hybrid', 'Remote'] as const;
export const COST_TYPES = ['Free', 'Paid'] as const;
export const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced'] as const;

export const aiCareerChatRequestSchema = z.object({
  message: z.string().trim().min(1, 'Enter a question.').max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(2000),
      }),
    )
    .max(10)
    .optional(),
});

export const parseEventRequestSchema = z
  .object({
    caption: z.string().trim().max(5000).optional(),
    imageBase64: z.string().max(6_000_000).optional(),
    mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']).optional(),
  })
  .refine((value) => Boolean(value.caption || value.imageBase64), {
    message: 'Provide an Instagram caption or a flyer image.',
  });

export const parsedOpportunitySchema = z.object({
  title: z.string().trim().min(3).max(120).default('Imported Event Draft'),
  organizer: z.string().trim().min(2).max(100).default('Unknown Organizer'),
  category: z.enum(OPPORTUNITY_CATEGORIES).default('Hackathon'),
  domainTag: z.string().trim().min(2).max(40).default('Web'),
  locationType: z.enum(LOCATION_TYPES).catch('Remote'),
  locationDetail: z.string().trim().min(2).max(120).default('Online'),
  costType: z.enum(COST_TYPES).default('Free'),
  difficulty: z.enum(DIFFICULTIES).default('Beginner'),
  deadlineIso: z.string().optional(),
  externalUrl: z.string().url().catch('https://example.com'),
  description: z.string().trim().min(10).max(3000).default('Imported draft awaiting admin review.'),
});

export const scrapePublicEventsRequestSchema = z.object({
  source: z.enum(['uninet', 'ctftime']),
});

export const youtubeSearchRequestSchema = z.object({
  query: z.string().trim().min(2).max(120),
  maxResults: z.number().int().min(1).max(10).default(5),
});

export const setAdminRoleRequestSchema = z.object({
  uid: z.string().trim().min(1),
});
