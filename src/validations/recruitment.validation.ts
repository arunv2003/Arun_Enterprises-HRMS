import { z } from 'zod';

export const JOB_STATUSES = ['DRAFT', 'OPEN', 'ON_HOLD', 'CLOSED'] as const;
export const JOB_EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN'] as const;
export const CANDIDATE_STAGES = [
  'APPLIED',
  'SCREENING',
  'INTERVIEW',
  'OFFERED',
  'HIRED',
  'REJECTED',
] as const;
export const CANDIDATE_SOURCES = [
  'LINKEDIN',
  'REFERRAL',
  'JOB_PORTAL',
  'CAREERS_PAGE',
  'AGENCY',
  'OTHER',
] as const;

export const createJobSchema = z.object({
  title: z.string().trim().min(2, 'Job title is required').max(150),
  code: z.string().trim().min(2, 'Job code is required').max(30),
  department: z.string().trim().optional(),
  designation: z.string().trim().optional(),
  branch: z.string().trim().optional(),
  hiringManager: z.string().trim().optional(),
  employmentType: z.enum(JOB_EMPLOYMENT_TYPES).default('FULL_TIME'),
  openings: z.coerce.number().int().min(1).default(1),
  minExperience: z.coerce.number().min(0).default(0),
  maxExperience: z.coerce.number().min(0).default(5),
  salaryMin: z.coerce.number().min(0).optional(),
  salaryMax: z.coerce.number().min(0).optional(),
  skills: z.array(z.string().trim()).optional(),
  description: z.string().trim().max(2000).optional(),
  status: z.enum(JOB_STATUSES).default('OPEN'),
  closingDate: z.string().trim().optional(),
});

export const updateJobSchema = createJobSchema.partial().omit({ code: true });

export const createCandidateSchema = z.object({
  jobOpening: z.string().trim().min(1, 'Job opening is required'),
  firstName: z.string().trim().min(1, 'First name is required').max(60),
  lastName: z.string().trim().min(1, 'Last name is required').max(60),
  email: z.string().trim().email('Valid email is required'),
  phone: z.string().trim().min(7, 'Valid phone is required').max(20),
  currentCompany: z.string().trim().max(120).optional(),
  experienceYears: z.coerce.number().min(0).default(0),
  expectedCtc: z.coerce.number().min(0).optional(),
  noticePeriodDays: z.coerce.number().min(0).optional(),
  source: z.enum(CANDIDATE_SOURCES).default('JOB_PORTAL'),
  resumeUrl: z.string().trim().optional(),
  stage: z.enum(CANDIDATE_STAGES).default('APPLIED'),
  notes: z.string().trim().max(1000).optional(),
});

export const updateCandidateSchema = z.object({
  jobOpening: z.string().trim().optional(),
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().min(7).max(20).optional(),
  currentCompany: z.string().trim().max(120).optional(),
  experienceYears: z.coerce.number().min(0).optional(),
  expectedCtc: z.coerce.number().min(0).optional(),
  offeredCtc: z.coerce.number().min(0).optional(),
  noticePeriodDays: z.coerce.number().min(0).optional(),
  source: z.enum(CANDIDATE_SOURCES).optional(),
  resumeUrl: z.string().trim().optional(),
  stage: z.enum(CANDIDATE_STAGES).optional(),
  rating: z.coerce.number().min(1).max(5).optional(),
  interviewDate: z.string().trim().optional(),
  interviewMode: z.enum(['ONLINE', 'IN_PERSON', 'PHONE']).optional(),
  interviewer: z.string().trim().optional(),
  interviewFeedback: z.string().trim().max(1000).optional(),
  offerJoiningDate: z.string().trim().optional(),
  notes: z.string().trim().max(1000).optional(),
  rejectionReason: z.string().trim().max(300).optional(),
});
