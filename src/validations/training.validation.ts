import { z } from 'zod';

export const TRAINING_CATEGORIES = [
  'TECHNICAL',
  'LEADERSHIP',
  'COMPLIANCE',
  'SOFT_SKILLS',
  'SAFETY',
  'ONBOARDING',
  'OTHER',
] as const;

export const TRAINING_MODES = ['ONLINE', 'CLASSROOM', 'HYBRID', 'SELF_PACED'] as const;
export const TRAINING_STATUSES = [
  'UPCOMING',
  'ONGOING',
  'COMPLETED',
  'CANCELLED',
] as const;
export const ENROLLMENT_STATUSES = [
  'ENROLLED',
  'IN_PROGRESS',
  'COMPLETED',
  'DROPPED',
] as const;

export const createProgramSchema = z.object({
  title: z.string().trim().min(2, 'Program title is required').max(150),
  code: z.string().trim().min(2, 'Program code is required').max(30),
  category: z.enum(TRAINING_CATEGORIES).default('TECHNICAL'),
  mode: z.enum(TRAINING_MODES).default('ONLINE'),
  instructor: z.string().trim().max(120).optional(),
  durationHours: z.coerce.number().min(0.5).default(4),
  startDate: z.string().trim().min(1, 'Start date is required'),
  endDate: z.string().trim().min(1, 'End date is required'),
  maxParticipants: z.coerce.number().int().min(1).optional(),
  department: z.string().trim().optional(),
  description: z.string().trim().max(1000).optional(),
  status: z.enum(TRAINING_STATUSES).default('UPCOMING'),
});

export const updateProgramSchema = createProgramSchema.partial().omit({ code: true });

export const enrollSchema = z.object({
  program: z.string().trim().min(1, 'Training program is required'),
  employees: z.array(z.string().trim()).min(1, 'Select at least one employee'),
});

export const updateEnrollmentSchema = z.object({
  status: z.enum(ENROLLMENT_STATUSES).optional(),
  progressPercent: z.coerce.number().min(0).max(100).optional(),
  score: z.coerce.number().min(0).max(100).optional(),
  certificateUrl: z.string().trim().optional(),
  feedback: z.string().trim().max(500).optional(),
});
