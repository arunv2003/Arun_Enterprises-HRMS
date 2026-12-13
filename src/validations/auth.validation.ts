import { z } from 'zod';

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(5, 'Email must be at least 5 characters')
    .max(100, 'Email must be at most 100 characters')
    .email('Please enter a valid email address')
    .toLowerCase(),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(64, 'Password must be at most 64 characters'),
});

export const sendOtpSchema = z.object({
  email: z
    .string()
    .trim()
    .min(5, 'Email must be at least 5 characters')
    .max(100, 'Email must be at most 100 characters')
    .email('Please enter a valid email address')
    .toLowerCase(),
});

export const verifyOtpSchema = z.object({
  email: z
    .string()
    .trim()
    .min(5, 'Email must be at least 5 characters')
    .max(100, 'Email must be at most 100 characters')
    .email('Please enter a valid email address')
    .toLowerCase(),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(64),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(64, 'New password must be at most 64 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
});

export const resetPasswordSchema = z.object({
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(64, 'New password must be at most 64 characters'),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type SendOtpInput = z.infer<typeof sendOtpSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
