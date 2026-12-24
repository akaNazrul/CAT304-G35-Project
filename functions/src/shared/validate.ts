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

/* ------------------------------------------------------------------ */
/* AI career chat                                                      */
/* ------------------------------------------------------------------ */

export const aiCareerChatRequestSchema = z.object({
  message: z.string().trim().min(1, 'Enter a question.').max(500, 'Keep your question under 500 characters.'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(1200),
      }),
    )
    .max(6)
    .optional(),
});

/* ------------------------------------------------------------------ */
/* Flyer / caption import                                              */
/* ------------------------------------------------------------------ */

/** Canonical request schema for the parseEventFlyerOrCaption callable. */
export const parseEventFlyerOrCaptionInputSchema = z
  .object({
    caption: z.string().trim().max(4000).optional(),
    imageBase64: z.string().trim().max(2_000_000).optional(),
  })
  .refine((data) => Boolean(data.caption || data.imageBase64), {
    message: 'Provide an event caption or flyer image.',
  });

/** Backwards-compatible alias used by older call sites and tests. */
export const parseEventRequestSchema = parseEventFlyerOrCaptionInputSchema;

/**
 * Normalised candidate emitted by both the AI importer and the web scrapers.
 * Every downstream writer (Firestore batch) expects exactly this shape.
 */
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

/** Lenient AI-output schema: tolerates missing/invalid LLM fields before normalisation. */
export const parsedOpportunitySchema = z.object({
  title: z.string().trim().min(3).max(120).default('Imported Event Draft'),
  organizer: z.string().trim().min(2).max(100).default('Unknown Organizer'),
  category: z.enum(OPPORTUNITY_CATEGORIES).default('Hackathon'),
  domainTag: z.enum(DOMAIN_TAGS).default('Web'),
  locationType: z.enum(LOCATION_TYPES).catch('Remote'),
  locationDetail: z.string().trim().min(2).max(120).default('Online'),
  costType: z.enum(COST_TYPES).default('Free'),
  difficulty: z.enum(DIFFICULTIES).default('Beginner'),
  deadlineIso: z.string().optional(),
  externalUrl: z.string().url().catch('https://example.com'),
  description: z.string().trim().min(10).max(3000).default('Imported draft awaiting admin review.'),
});

/* ------------------------------------------------------------------ */
/* Web scraping                                                        */
/* ------------------------------------------------------------------ */

export const scrapePublicEventsInputSchema = z.object({
  source: z.enum(['uninet', 'ctftime']),
});

/** Backwards-compatible alias. */
export const scrapePublicEventsRequestSchema = scrapePublicEventsInputSchema;

/* ------------------------------------------------------------------ */
/* Misc callables                                                      */
/* ------------------------------------------------------------------ */

export const youtubeSearchRequestSchema = z.object({
  query: z.string().trim().min(2).max(120),
  maxResults: z.number().int().min(1).max(10).default(5),
});

export const setAdminRoleRequestSchema = z.object({
  uid: z.string().trim().min(1),
});
