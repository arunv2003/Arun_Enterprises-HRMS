import { z } from 'zod';

export const CYCLE_PERIOD_TYPES = ['QUARTERLY', 'HALF_YEARLY', 'ANNUAL'] as const;
export const CYCLE_STATUSES = ['DRAFT', 'ACTIVE', 'COMPLETED', 'CLOSED'] as const;

export const createCycleSchema = z.object({
  name: z.string().trim().min(2, 'Cycle name is required').max(150),
  code: z.string().trim().min(2, 'Cycle code is required').max(30),
  periodType: z.enum(CYCLE_PERIOD_TYPES).default('QUARTERLY'),
  startDate: z.string().trim().min(1, 'Start date is required'),
  endDate: z.string().trim().min(1, 'End date is required'),
  status: z.enum(CYCLE_STATUSES).default('ACTIVE'),
  description: z.string().trim().max(500).optional(),
});

export const updateCycleSchema = createCycleSchema.partial().omit({ code: true });

export const reviewGoalSchema = z.object({
  title: z.string().trim().min(1, 'Goal title is required').max(150),
  target: z.string().trim().max(200).optional(),
  weight: z.coerce.number().min(0).max(100).default(25),
  achievedPercent: z.coerce.number().min(0).max(100).default(0),
  selfScore: z.coerce.number().min(1).max(5).optional(),
  managerScore: z.coerce.number().min(1).max(5).optional(),
  comments: z.string().trim().max(300).optional(),
});

export const createReviewSchema = z.object({
  cycle: z.string().trim().min(1, 'Review cycle is required'),
  employee: z.string().trim().optional(), // if omitted & bulkAll=true, create for all active employees
  bulkAll: z.boolean().optional(),
  reviewer: z.string().trim().optional(),
  goals: z.array(reviewGoalSchema).optional(),
});

export const reviewActionSchema = z.object({
  action: z.enum(['SELF_ASSESS', 'MANAGER_REVIEW', 'APPROVE', 'UPDATE_GOALS']),
  goals: z.array(reviewGoalSchema).optional(),
  selfRating: z.coerce.number().min(1).max(5).optional(),
  selfComments: z.string().trim().max(1000).optional(),
  managerRating: z.coerce.number().min(1).max(5).optional(),
  managerComments: z.string().trim().max(1000).optional(),
  finalRating: z.coerce.number().min(1).max(5).optional(),
  reviewer: z.string().trim().optional(),
});
