import { z } from 'zod';

export const applyLeaveSchema = z
  .object({
    leaveTypeId: z.string().trim().min(1, 'Leave type is required'),
    startDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD'),
    endDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be YYYY-MM-DD'),
    isHalfDay: z.boolean().default(false),
    reason: z
      .string()
      .trim()
      .min(5, 'Reason must be at least 5 characters')
      .max(500, 'Reason must be at most 500 characters'),
    employeeId: z.string().trim().optional(),
  })
  .refine((val) => val.endDate >= val.startDate, {
    message: 'End date cannot be before start date',
    path: ['endDate'],
  })
  .refine((val) => !val.isHalfDay || val.startDate === val.endDate, {
    message: 'Half-day leave must have the same start and end date',
    path: ['endDate'],
  });

export const leaveActionSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT', 'CANCEL']),
  comments: z
    .string()
    .trim()
    .max(500, 'Comments must be at most 500 characters')
    .optional(),
});

export type ApplyLeaveInput = z.infer<typeof applyLeaveSchema>;
export type LeaveActionInput = z.infer<typeof leaveActionSchema>;
