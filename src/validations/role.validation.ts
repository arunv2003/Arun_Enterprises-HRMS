import { z } from 'zod';

export const dynamicPermissionsInputSchema = z.record(
  z.string().min(1),
  z.record(z.string().min(1), z.boolean())
);

export const createRoleSchema = z.object({
  name: z.string().trim().min(2, 'Role name must be at least 2 characters').max(60),
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Za-z0-9_]+$/, 'Role code must contain only letters, numbers, and underscores')
    .transform((v) => v.toUpperCase()),
  description: z.string().trim().max(300).optional(),
  isActive: z.boolean().optional().default(true),
  permissions: dynamicPermissionsInputSchema.optional().default({}),
});

export const updateRoleSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(300).optional(),
  isActive: z.boolean().optional(),
});

export const updateRolePermissionsSchema = z.object({
  permissions: dynamicPermissionsInputSchema,
});

export const duplicateRoleSchema = z.object({
  name: z.string().trim().min(2).max(60),
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Za-z0-9_]+$/, 'Role code must contain only letters, numbers, and underscores')
    .transform((v) => v.toUpperCase()),
  description: z.string().trim().max(300).optional(),
});

export const assignRoleSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  roleId: z.string().min(1, 'Role ID is required'),
});

export const createModuleSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Za-z0-9_]+$/)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(80),
  category: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).optional(),
  supportedActions: z.array(z.string().trim().toUpperCase()).min(1).optional(),
  sortOrder: z.number().int().optional().default(100),
});

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsSchema>;
export type DuplicateRoleInput = z.infer<typeof duplicateRoleSchema>;
export type AssignRoleInput = z.infer<typeof assignRoleSchema>;
export type CreateModuleInput = z.infer<typeof createModuleSchema>;
