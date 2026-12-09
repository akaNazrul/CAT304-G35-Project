import { z } from 'zod';
import { OPPORTUNITY_CATEGORIES } from '../types/schema.ts';

export const opportunitySubmissionSchema = z.object({
  title: z.string().trim().min(4, 'Enter at least 4 characters.').max(100),
  organizer: z.string().trim().min(2, 'Enter an organizer name.').max(80),
  category: z.enum(OPPORTUNITY_CATEGORIES),
  domainTag: z.string().trim().min(2, 'Choose a domain.'),
  locationType: z.enum(['On-Site', 'Hybrid', 'Remote']),
  locationDetail: z.string().trim().min(2, 'Enter a location.'),
  costType: z.enum(['Free', 'Paid']),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']),
  deadline: z.string().min(1, 'Choose a deadline.'),
  externalUrl: z.string().url('Enter a valid event URL.'),
  description: z.string().trim().min(20, 'Add at least 20 characters.').max(3000),
});

export type OpportunitySubmission = z.infer<typeof opportunitySubmissionSchema>;

export const signInSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

export const createAccountSchema = signInSchema.extend({
  fullName: z.string().trim().min(2, 'Enter at least 2 characters.').max(80),
});

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter at least 2 characters.').max(80),
  interestTags: z.array(z.string()),
  targetCareerSlug: z.string(),
});

export type SignInInput = z.infer<typeof signInSchema>;
export type CreateAccountFormInput = z.infer<typeof createAccountSchema>;
export type ProfileUpdateFormInput = z.infer<typeof profileUpdateSchema>;
