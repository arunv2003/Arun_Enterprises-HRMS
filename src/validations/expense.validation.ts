import { z } from 'zod';

export const EXPENSE_CATEGORIES = [
  'TRAVEL',
  'MEAL',
  'ACCOMMODATION',
  'OFFICE_SUPPLIES',
  'INTERNET_PHONE',
  'MEDICAL',
  'OTHER',
] as const;

export const createExpenseSchema = z.object({
  employeeId: z.string().trim().optional(),
  title: z.string().trim().min(2, 'Title is required').max(150),
  category: z.enum(EXPENSE_CATEGORIES).default('OTHER'),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  expenseDate: z.string().trim().min(1, 'Expense date is required'),
  merchant: z.string().trim().max(120).optional(),
  description: z.string().trim().max(500).optional(),
  receiptUrl: z.string().trim().optional(),
});

export const updateExpenseSchema = z.object({
  title: z.string().trim().min(2).max(150).optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  amount: z.coerce.number().positive('Amount must be greater than 0').optional(),
  expenseDate: z.string().trim().min(1).optional(),
  merchant: z.string().trim().max(120).optional(),
  description: z.string().trim().max(500).optional(),
  receiptUrl: z.string().trim().optional(),
});

export const expenseActionSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT', 'MARK_REIMBURSED']),
  rejectionReason: z.string().trim().max(300).optional(),
  reimbursementRef: z.string().trim().max(100).optional(),
});
