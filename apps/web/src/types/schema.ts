export type Timestamp = { seconds: number; nanoseconds: number };

export type OpportunityCategory =
  | 'Internship'
  | 'Hackathon'
  | 'CTF'
  | 'Conference'
  | 'Certification';
export type LocationType = 'On-Site' | 'Hybrid' | 'Remote';
export type CostType = 'Free' | 'Paid';
export type Difficulty = 'Beginner' | 'Intermediate' | 'Advanced';
export type OpportunityStatus = 'pending_review' | 'draft' | 'published' | 'archived';
export type PublicationStatus = 'draft' | 'published' | 'archived';
export type DomainTag = 'Web' | 'AI' | 'Cybersecurity' | 'Data' | 'Cloud';
export type SourceType = 'admin' | 'organizer_submission' | 'web_scraper' | 'ig_ai_import';
export type ParticipationStatus =
  | 'Saved'
  | 'Exploring'
  | 'Planning to apply'
  | 'Registered'
  | 'Completed'
  | 'Not interested';
export type UserRole = 'student' | 'admin';
export type ResourceType = 'Course' | 'Certification' | 'Bootcamp' | 'YouTube';
export type NewsEntryType = 'news' | 'oss';

export interface User {
  fullName: string;
  email: string;
  role: UserRole;
  interestTags: string[];
  targetCareerSlug: string;
  createdAt: Timestamp;
}

export interface Opportunity {
  id: string;
  title: string;
  organizer: string;
  category: OpportunityCategory;
  domainTag: DomainTag;
  locationType: LocationType;
  locationDetail: string;
  costType: CostType;
  difficulty: Difficulty;
  deadline: Timestamp;
  externalUrl: string;
  description: string;
  sourceType: SourceType;
  status: OpportunityStatus;
  submittedByUid: string;
  updatedAt: Timestamp;
}

export interface OpportunitySnapshot {
  title: string;
  organizer: string;
  category: OpportunityCategory;
  deadline: Timestamp;
  externalUrl: string;
}

export interface TrackerItem {
  opportunityId: string;
  opportunitySnapshot: OpportunitySnapshot;
  participationStatus: ParticipationStatus;
  reminderDate: Timestamp | null;
  personalNotes: string;
  updatedAt: Timestamp;
}

export interface CareerPathStage {
  stageId: string;
  stageOrder: number;
  stageTitle: string;
  skills: string[];
  projectIdea: string;
}

export interface CareerPath {
  title: string;
  slug: string;
  summary: string;
  targetRoles: string[];
  recommendedCerts: string[];
  stages: CareerPathStage[];
}

export interface LearningResource {
  title: string;
  provider: string;
  resourceType: ResourceType;
  careerPathSlug: string;
  skillLevel: Difficulty;
  isFree: boolean;
  thumbnailUrl: string | null;
  duration: string | null;
  url: string;
  status: PublicationStatus;
}

export interface NewsAndOssItem {
  entryType: NewsEntryType;
  title: string;
  summary: string;
  techTags: string[];
  repoLanguage: string | null;
  difficultyTag: string | null;
  externalUrl: string;
  status: PublicationStatus;
  publishedAt: Timestamp;
}

export type AuditAction =
  | 'APPROVE_SUBMISSION'
  | 'REJECT_SUBMISSION'
  | 'SCRAPE_IMPORT'
  | 'IG_AI_IMPORT'
  | 'PUBLISH'
  | 'ARCHIVE'
  | 'DELETE';

export interface AuditLog {
  adminUid: string;
  adminEmail: string;
  action: AuditAction;
  targetCollection: string;
  targetId: string;
  timestamp: Timestamp;
}

export const OPPORTUNITY_CATEGORIES: OpportunityCategory[] = [
  'Internship',
  'Hackathon',
  'CTF',
  'Conference',
  'Certification',
];

export const PARTICIPATION_STATUSES: ParticipationStatus[] = [
  'Saved',
  'Exploring',
  'Planning to apply',
  'Registered',
  'Completed',
  'Not interested',
];
