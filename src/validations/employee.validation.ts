import { z } from 'zod';

function isAtLeast18YearsOld(dobStr?: string): boolean {
  if (!dobStr || !dobStr.trim()) return true;
  const normalized = dobStr.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return false;
  const now = new Date();
  const maxYear = now.getFullYear() - 18;
  const maxMonth = String(now.getMonth() + 1).padStart(2, '0');
  const maxDay = String(now.getDate()).padStart(2, '0');
  return normalized <= `${maxYear}-${maxMonth}-${maxDay}`;
}

const salaryInfoSchema = z
  .object({
    salaryStructure: z.string().optional(),
    ctc: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
      z.number().min(0, 'CTC must be non-negative').optional()
    ),
    basicSalary: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
      z.number().min(0, 'Basic salary must be non-negative').optional()
    ),
    hra: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
      z.number().min(0, 'HRA must be non-negative').optional()
    ),
    allowances: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
      z.number().min(0, 'Allowances must be non-negative').optional()
    ),
  })
  .optional();

const bankInfoSchema = z
  .object({
    accountHolderName: z.string().trim().max(100).optional(),
    bankName: z.string().trim().max(100).optional(),
    accountNumber: z.string().trim().max(30).optional(),
    ifscCode: z.string().trim().max(20).optional(),
    branchName: z.string().trim().max(100).optional(),
    panNumber: z.string().trim().max(20).optional(),
    uanNumber: z.string().trim().max(30).optional(),
    esicNumber: z.string().trim().max(30).optional(),
  })
  .optional();

export const createEmployeeSchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toUpperCase() : undefined))
    .refine((v) => v === undefined || v.length >= 2, {
      message: 'Employee code must be at least 2 characters',
    }),
  firstName: z
    .string()
    .trim()
    .min(2, 'First name must be at least 2 characters')
    .max(50, 'First name must be at most 50 characters'),
  lastName: z
    .string()
    .trim()
    .min(2, 'Last name must be at least 2 characters')
    .max(50, 'Last name must be at most 50 characters'),
  email: z
    .string()
    .trim()
    .min(5, 'Email must be at least 5 characters')
    .max(100, 'Email must be at most 100 characters')
    .email('Valid email is required')
    .toLowerCase(),
  mobileNumber: z
    .string()
    .trim()
    .min(10, 'Mobile number must be at least 10 digits')
    .max(15, 'Mobile number must be at most 15 characters')
    .regex(/^\+?[0-9\s-]{10,15}$/, 'Enter a valid mobile number (10-15 digits)'),
  profilePhoto: z.string().trim().optional(),
  dateOfBirth: z
    .string()
    .optional()
    .refine(isAtLeast18YearsOld, {
      message: 'Employee must be at least 18 years old',
    }),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
  maritalStatus: z
    .enum(['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED'])
    .optional(),
  bloodGroup: z.string().trim().optional(),
  address: z
    .object({
      currentAddress: z
        .string()
        .trim()
        .max(250, 'Address must be at most 250 characters')
        .optional(),
      permanentAddress: z
        .string()
        .trim()
        .max(250, 'Address must be at most 250 characters')
        .optional(),
      city: z.string().trim().max(60, 'City must be at most 60 characters').optional(),
      state: z.string().trim().max(60, 'State must be at most 60 characters').optional(),
      country: z.string().trim().max(60, 'Country must be at most 60 characters').optional(),
      postalCode: z
        .string()
        .trim()
        .refine((v) => !v || (v.length >= 4 && v.length <= 12), {
          message: 'Postal code must be 4 to 12 characters',
        })
        .optional(),
    })
    .optional(),
  emergencyContact: z
    .object({
      name: z
        .string()
        .trim()
        .refine((v) => !v || (v.length >= 2 && v.length <= 80), {
          message: 'Contact name must be 2 to 80 characters',
        })
        .optional(),
      relationship: z.string().trim().max(40).optional(),
      phone: z
        .string()
        .trim()
        .refine((v) => !v || /^\+?[0-9\s-]{10,15}$/.test(v), {
          message: 'Emergency phone must be 10 to 15 digits',
        })
        .optional(),
    })
    .optional(),
  department: z.string().optional(),
  designation: z.string().optional(),
  branch: z.string().optional(),
  shift: z.string().optional(),
  reportingManager: z.string().optional(),
  joiningDate: z.string().min(1, 'Joining date is required'),
  employmentType: z
    .enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN'])
    .default('FULL_TIME'),
  employmentStatus: z
    .enum(['ACTIVE', 'PROBATION', 'ON_LEAVE', 'RESIGNED', 'TERMINATED'])
    .default('ACTIVE'),
  createUserAccount: z.boolean().optional().default(true),
  userPassword: z.string().optional(),
  roleId: z.string().optional(),
  salaryInfo: salaryInfoSchema,
  bankInfo: bankInfoSchema,
}).superRefine((data, ctx) => {
  if (data.createUserAccount) {
    if (!data.userPassword || data.userPassword.length < 8 || data.userPassword.length > 64) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['userPassword'],
        message: 'Initial password must be between 8 and 64 characters',
      });
    }
    if (!data.roleId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['roleId'],
        message: 'Please select a system role',
      });
    }
  }
});

export const updateEmployeeSchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .min(2, 'Employee code is required')
    .transform((v) => v.toUpperCase())
    .optional(),
  firstName: z.string().trim().min(2).max(50).optional(),
  lastName: z.string().trim().min(2).max(50).optional(),
  email: z.string().trim().min(5).max(100).email().toLowerCase().optional(),
  mobileNumber: z
    .string()
    .trim()
    .min(10)
    .max(15)
    .regex(/^\+?[0-9\s-]{10,15}$/, 'Enter a valid mobile number (10-15 digits)')
    .optional(),
  profilePhoto: z.string().trim().optional(),
  dateOfBirth: z
    .string()
    .optional()
    .refine(isAtLeast18YearsOld, {
      message: 'Employee must be at least 18 years old',
    }),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
  maritalStatus: z.enum(['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED']).optional(),
  bloodGroup: z.string().trim().optional(),
  address: z
    .object({
      currentAddress: z
        .string()
        .trim()
        .max(250, 'Address must be at most 250 characters')
        .optional(),
      permanentAddress: z
        .string()
        .trim()
        .max(250, 'Address must be at most 250 characters')
        .optional(),
      city: z.string().trim().max(60, 'City must be at most 60 characters').optional(),
      state: z.string().trim().max(60, 'State must be at most 60 characters').optional(),
      country: z.string().trim().max(60, 'Country must be at most 60 characters').optional(),
      postalCode: z
        .string()
        .trim()
        .refine((v) => !v || (v.length >= 4 && v.length <= 12), {
          message: 'Postal code must be 4 to 12 characters',
        })
        .optional(),
    })
    .optional(),
  emergencyContact: z
    .object({
      name: z
        .string()
        .trim()
        .refine((v) => !v || (v.length >= 2 && v.length <= 80), {
          message: 'Contact name must be 2 to 80 characters',
        })
        .optional(),
      relationship: z.string().trim().max(40).optional(),
      phone: z
        .string()
        .trim()
        .refine((v) => !v || /^\+?[0-9\s-]{10,15}$/.test(v), {
          message: 'Emergency phone must be 10 to 15 digits',
        })
        .optional(),
    })
    .optional(),
  department: z.string().optional(),
  designation: z.string().optional(),
  branch: z.string().optional(),
  shift: z.string().optional(),
  reportingManager: z.string().optional(),
  joiningDate: z.string().optional(),
  employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN']).optional(),
  employmentStatus: z
    .enum(['ACTIVE', 'PROBATION', 'ON_LEAVE', 'RESIGNED', 'TERMINATED'])
    .optional(),
  salaryInfo: salaryInfoSchema,
  bankInfo: bankInfoSchema,
});

export const updateEmployeeSensitiveSchema = z.object({
  salaryInfo: z
    .object({
      ctc: z.number().min(0).optional(),
      basicSalary: z.number().min(0).optional(),
      hra: z.number().min(0).optional(),
      allowances: z.number().min(0).optional(),
    })
    .optional(),
  bankInfo: z
    .object({
      accountHolderName: z.string().trim().optional(),
      bankName: z.string().trim().optional(),
      accountNumber: z.string().trim().optional(),
      ifscCode: z.string().trim().toUpperCase().optional(),
      branchName: z.string().trim().optional(),
      panNumber: z.string().trim().toUpperCase().optional(),
      uanNumber: z.string().trim().optional(),
      esicNumber: z.string().trim().optional(),
    })
    .optional(),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
export type UpdateEmployeeSensitiveInput = z.infer<
  typeof updateEmployeeSensitiveSchema
>;
