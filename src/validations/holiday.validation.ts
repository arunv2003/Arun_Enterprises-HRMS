import { z } from 'zod';

export const createHolidaySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Holiday name must be at least 2 characters')
    .max(100, 'Holiday name must be at most 100 characters'),
  date: z.string().min(1, 'Holiday date is required'),
  type: z.enum(['PUBLIC', 'OPTIONAL', 'RESTRICTED']).default('PUBLIC'),
  branch: z.string().optional(),
  description: z
    .string()
    .trim()
    .max(300, 'Description must be at most 300 characters')
    .optional(),
  isActive: z.boolean().optional().default(true),
});

export const updateHolidaySchema = createHolidaySchema.partial();

export type CreateHolidayInput = z.infer<typeof createHolidaySchema>;
export type UpdateHolidayInput = z.infer<typeof updateHolidaySchema>;
