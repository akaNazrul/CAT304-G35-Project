import { z } from 'zod';

export const OPPORTUNITY_CATEGORIES = [
  'Internship',
  'Hackathon',
  'CTF',
  'Conference',
  'Certification',
] as const;

export const DOMAIN_TAGS = ['Web', 'AI', 'Cybersecurity', 'Data', 'Cloud'] as const;
export const LOCATION_TYPES = ['On-Site', 'Hybrid', 'Remote'] as const;
export const COST_TYPES = ['Free', 'Paid'] as const;
export const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced'] as const;
export const SOURCE_TYPES = ['admin', 'organizer_submission', 'web_scraper', 'ig_ai_import'] as const;
export const OPPORTUNITY_STATUSES = ['pending_review', 'draft', 'published', 'archived'] as const;
export const AUDIT_ACTIONS = [
  'APPROVE_SUBMISSION',
  'REJECT_SUBMISSION',
  'SCRAPE_IMPORT',
  'IG_AI_IMPORT',
  'PUBLISH',
  'ARCHIVE',
  'DELETE',
] as const;

export type OpportunityCategory = (typeof OPPORTUNITY_CATEGORIES)[number];
export type DomainTag = (typeof DOMAIN_TAGS)[number];
export type LocationType = (typeof LOCATION_TYPES)[number];
export type CostType = (typeof COST_TYPES)[number];
export type Difficulty = (typeof DIFFICULTIES)[number];
export type SourceType = (typeof SOURCE_TYPES)[number];
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const scrapePublicEventsInputSchema = z.object({
  source: z.enum(['uninet', 'ctftime']),
});

export const parseEventFlyerOrCaptionInputSchema = z
  .object({
    caption: z.string().trim().max(4000).optional(),
    imageBase64: z.string().trim().max(2_000_000).optional(),
  })
  .refine((data) => Boolean(data.caption || data.imageBase64), {
    message: 'Provide an event caption or flyer image.',
  });

export const scrapedOpportunitySchema = z.object({
  title: z.string().trim().min(4).max(100),
  organizer: z.string().trim().min(2).max(80),
  category: z.enum(OPPORTUNITY_CATEGORIES),
  domainTag: z.enum(DOMAIN_TAGS),
  locationType: z.enum(LOCATION_TYPES),
  locationDetail: z.string().trim().min(2).max(120),
  costType: z.enum(COST_TYPES),
  difficulty: z.enum(DIFFICULTIES),
  deadlineDate: z.date(),
  externalUrl: z
    .string()
    .trim()
    .url()
    .refine((value) => /^https?:\/\//i.test(value), {
      message: 'URL must use http or https protocol.',
    }),
  description: z.string().trim().min(20).max(3000),
});

export type ScrapedOpportunityCandidate = z.infer<typeof scrapedOpportunitySchema>;
