import { z } from 'zod';

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const createShiftSchema = z.object({
  name: z.string().trim().min(2, 'Shift name is required').max(100),
  code: z
    .string()
    .trim()
    .min(2, 'Shift code is required')
    .max(20)
    .transform((v) => v.toUpperCase()),
  startTime: z.string().trim().regex(timeRegex, 'Start time must be HH:mm'),
  endTime: z.string().trim().regex(timeRegex, 'End time must be HH:mm'),
  graceMinutes: z.number().int().min(0).max(180).default(15),
  breakMinutes: z.number().int().min(0).max(240).default(60),
  description: z.string().trim().max(300).optional(),
  isActive: z.boolean().default(true),
});

export const updateShiftSchema = createShiftSchema.partial();

export const assignShiftSchema = z.object({
  shiftId: z.string().trim().min(1, 'Shift ID is required'),
  employeeIds: z.array(z.string().trim().min(1)).default([]),
});

export type CreateShiftInput = z.infer<typeof createShiftSchema>;
export type UpdateShiftInput = z.infer<typeof updateShiftSchema>;
export type AssignShiftInput = z.infer<typeof assignShiftSchema>;
