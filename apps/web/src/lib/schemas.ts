import { z } from 'zod';
import { OPPORTUNITY_CATEGORIES } from '../types/schema.ts';

const httpUrlSchema = z.string().trim().superRefine((value, ctx) => {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      ctx.addIssue({ code: 'custom', message: 'URL must start with http:// or https://.' });
      return;
    }
  } catch {
    ctx.addIssue({ code: 'custom', message: 'Enter a valid event URL.' });
    return;
  }
  if (value.length < 10 || value.length > 500) {
    ctx.addIssue({ code: 'custom', message: 'URL must be between 10 and 500 characters.' });
  }
});

export const opportunitySubmissionSchema = z.object({
  title: z.string().trim().min(4, 'Enter at least 4 characters.').max(100),
  organizer: z.string().trim().min(2, 'Enter an organizer name.').max(80),
  category: z.enum(OPPORTUNITY_CATEGORIES),
  domainTag: z.string().trim().min(2, 'Choose a domain.').max(40, 'Keep domain under 40 characters.'),
  locationType: z.enum(['On-Site', 'Hybrid', 'Remote']),
  locationDetail: z.string().trim().min(2, 'Enter a location.').max(120, 'Keep location under 120 characters.'),
  costType: z.enum(['Free', 'Paid']),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']),
  deadline: z
    .string()
    .trim()
    .min(1, 'Choose a deadline.')
    .refine((value) => !Number.isNaN(new Date(`${value}T23:59:00+08:00`).getTime()), 'Choose a valid deadline date.'),
  externalUrl: httpUrlSchema,
  description: z.string().trim().min(20, 'Add at least 20 characters.').max(3000),
});

export type OpportunitySubmission = z.infer<typeof opportunitySubmissionSchema>;

export const newsAndOssCreateSchema = z.object({
  entryType: z.enum(['news', 'oss']),
  title: z.string().trim().min(4, 'Enter at least 4 characters.').max(160),
  summary: z.string().trim().min(10, 'Add at least 10 characters.').max(1500),
  techTags: z.array(z.string().trim().min(1).max(40)).min(1, 'Add at least one tech tag.').max(8),
  repoLanguage: z.string().trim().max(40).nullable().optional(),
  difficultyTag: z.string().trim().max(40).nullable().optional(),
  externalUrl: httpUrlSchema,
  status: z.enum(['draft', 'published', 'archived']),
});

export type NewsAndOssCreateInput = z.infer<typeof newsAndOssCreateSchema>;

export const signInSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

export const createAccountSchema = signInSchema
  .extend({
    fullName: z.string().trim().min(2, 'Enter at least 2 characters.').max(80),
    confirmPassword: z.string().min(8, 'Confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter at least 2 characters.').max(80),
  interestTags: z.array(z.string()),
  targetCareerSlug: z.string(),
});

export type SignInInput = z.infer<typeof signInSchema>;
export type CreateAccountFormInput = z.infer<typeof createAccountSchema>;
export type ProfileUpdateFormInput = z.infer<typeof profileUpdateSchema>;
