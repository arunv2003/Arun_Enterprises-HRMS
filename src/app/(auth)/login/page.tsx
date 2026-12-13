'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, Mail, RefreshCw } from 'lucide-react';
import { ArunLogo } from '@/components/ui/ArunLogo';
import { loginSchema, type LoginInput } from '@/validations/auth.validation';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function LoginPage() {
  const router = useRouter();
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const addToast = useUIStore((s) => s.addToast);

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Email + OTP state
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);

  // Forgot Password flow state
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState<'email' | 'verify' | 'reset'>('email');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (!otpSent || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpSent, secondsLeft]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: 'admin@company.com',
      password: 'Admin@123456',
    },
  });

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(values),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        setServerError(json.error?.message || 'Invalid credentials');
        return;
      }

      await fetchMe();
      addToast('Welcome back to Enterprise HRMS', 'success');
      router.replace('/dashboard');
    } catch {
      setServerError('Unable to reach authentication server');
    }
  };

  const handleSendOtp = async () => {
    setServerError(null);
    const trimmedEmail = otpEmail.trim();
    if (!trimmedEmail) {
      setServerError('Please enter your work email');
      return;
    }

    setSendingOtp(true);
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setServerError(json.error?.message || 'Failed to send OTP');
        return;
      }

      setOtpSent(true);
      setOtpCode('');
      setSecondsLeft(json.data?.expiresInSeconds ?? 120);
      setForgotStep('verify');
      addToast('OTP sent to your email (valid for 2 minutes)', 'success');
    } catch {
      setServerError('Unable to reach authentication server');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    if (!otpEmail.trim()) {
      setServerError('Please enter your work email');
      return;
    }
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setServerError('Please enter the 6-digit OTP');
      return;
    }

    setVerifyingOtp(true);
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: otpEmail.trim(), otp: otpCode.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setServerError(json.error?.message || 'Invalid or expired OTP');
        return;
      }

      setForgotStep('reset');
      setSecondsLeft(0);
      addToast('OTP verified! Create a new password or skip to login.', 'success');
    } catch {
      setServerError('Unable to reach authentication server');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleSkipPasswordReset = async () => {
    await fetchMe();
    addToast('Welcome back to Enterprise HRMS', 'success');
    router.replace('/dashboard');
  };

  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    if (newPassword.length < 8) {
      setServerError('New password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setServerError('Passwords do not match');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ newPassword }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setServerError(json.error?.message || 'Failed to update password');
        return;
      }

      await fetchMe();
      addToast('Password updated successfully. Welcome back!', 'success');
      router.replace('/dashboard');
    } catch {
      setServerError('Unable to reach authentication server');
    } finally {
      setSavingPassword(false);
    }
  };

  const openForgotPassword = () => {
    setServerError(null);
    setForgotMode(true);
    setForgotStep('email');
    setOtpSent(false);
    setOtpCode('');
    setSecondsLeft(0);
    setNewPassword('');
    setConfirmPassword('');
  };

  const exitForgotPassword = () => {
    setServerError(null);
    setForgotMode(false);
    setForgotStep('email');
    setOtpSent(false);
    setOtpCode('');
    setSecondsLeft(0);
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-slate-100 via-blue-50/40 to-slate-200 px-3 py-6 sm:px-6 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-lg sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-6 flex flex-col items-center text-center">
          <ArunLogo
            layout="stacked"
            size="lg"
            subtitle="Enterprise HRMS"
          />
        </div>

        {forgotMode && (
          <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              Forgot Password
            </span>
            <button
              type="button"
              onClick={exitForgotPassword}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Login
            </button>
          </div>
        )}

        {serverError && (
          <Alert severity="error" sx={{ mb: 2.5 }}>
            {serverError}
          </Alert>
        )}

        {forgotMode ? (
          forgotStep === 'email' ? (
            <div key="forgot-email-step" className="flex flex-col gap-4">
              <TextField
                label="Work Email"
                type="email"
                fullWidth
                size="medium"
                autoComplete="email"
                value={otpEmail}
                onChange={(e) => setOtpEmail(e.target.value)}
                disabled={sendingOtp}
              />
              <Button
                type="button"
                variant="contained"
                fullWidth
                size="large"
                disabled={sendingOtp || !otpEmail.trim()}
                onClick={handleSendOtp}
                startIcon={<Mail className="h-4 w-4" />}
                sx={{ py: 1.25, textTransform: 'none', fontWeight: 600 }}
              >
                {sendingOtp ? 'Sending OTP...' : 'Send OTP'}
              </Button>
            </div>
          ) : forgotStep === 'verify' ? (
            <form
              key="forgot-verify-step"
              onSubmit={handleVerifyOtp}
              className="flex flex-col gap-4"
              noValidate
            >
              <Alert severity={secondsLeft > 0 ? 'info' : 'warning'} sx={{ py: 0.5 }}>
                {secondsLeft > 0
                  ? `OTP sent to ${otpEmail}. Valid for ${formatCountdown(secondsLeft)}`
                  : 'OTP expired. Please click Resend OTP to get a new code.'}
              </Alert>

              <TextField
                label="Enter 6-Digit OTP"
                fullWidth
                size="medium"
                value={otpCode}
                onChange={(e) =>
                  setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                slotProps={{
                  htmlInput: {
                    inputMode: 'numeric',
                    maxLength: 6,
                    autoComplete: 'one-time-code',
                  },
                }}
                placeholder="6-digit OTP"
              />

              <Button
                type="submit"
                variant="contained"
                fullWidth
                size="large"
                disabled={verifyingOtp || otpCode.length !== 6 || secondsLeft <= 0}
                startIcon={<KeyRound className="h-4 w-4" />}
                sx={{ py: 1.25, textTransform: 'none', fontWeight: 600 }}
              >
                {verifyingOtp ? 'Verifying...' : 'Verify OTP'}
              </Button>

              <Button
                type="button"
                variant="outlined"
                fullWidth
                size="medium"
                disabled={sendingOtp || secondsLeft > 0}
                onClick={handleSendOtp}
                startIcon={<RefreshCw className="h-4 w-4" />}
                sx={{ textTransform: 'none', fontWeight: 600 }}
              >
                {sendingOtp
                  ? 'Resending...'
                  : secondsLeft > 0
                  ? `Resend OTP in ${formatCountdown(secondsLeft)}`
                  : 'Resend OTP'}
              </Button>
            </form>
          ) : (
            <form
              key="forgot-reset-step"
              onSubmit={handleSaveNewPassword}
              className="flex flex-col gap-4"
              noValidate
            >
              <Alert severity="success" sx={{ py: 0.5 }}>
                OTP verified! Create a new password or skip to login directly.
              </Alert>

              <TextField
                label="New Password (min 8 chars)"
                type={showNewPassword ? 'text' : 'password'}
                fullWidth
                size="medium"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                slotProps={{
                  input: {
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                          onClick={() => setShowNewPassword((p) => !p)}
                          edge="end"
                        >
                          {showNewPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </IconButton>
                      </InputAdornment>
                    ),
                  },
                }}
              />

              <TextField
                label="Confirm New Password"
                type={showNewPassword ? 'text' : 'password'}
                fullWidth
                size="medium"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />

              <Button
                type="submit"
                variant="contained"
                fullWidth
                size="large"
                disabled={savingPassword || newPassword.length < 8}
                startIcon={<Lock className="h-4 w-4" />}
                sx={{ py: 1.25, textTransform: 'none', fontWeight: 600 }}
              >
                {savingPassword ? 'Updating Password...' : 'Save Password & Login'}
              </Button>

              <Button
                type="button"
                variant="outlined"
                fullWidth
                size="medium"
                disabled={savingPassword}
                onClick={handleSkipPasswordReset}
                sx={{ textTransform: 'none', fontWeight: 600 }}
              >
                Skip & Login
              </Button>
            </form>
          )
        ) : (
          <form
            key="password-login-form"
            onSubmit={handleSubmit(onSubmit)}
            className="flex flex-col gap-5"
            noValidate
          >
            <TextField
              label="Work Email"
              type="email"
              fullWidth
              size="medium"
              autoComplete="email"
              error={Boolean(errors.email)}
              helperText={errors.email?.message}
              {...register('email')}
            />

            <TextField
              label="Password"
              type={showPassword ? 'text' : 'password'}
              fullWidth
              size="medium"
              autoComplete="current-password"
              error={Boolean(errors.password)}
              helperText={errors.password?.message}
              slotProps={{
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword((p) => !p)}
                        edge="end"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
              {...register('password')}
            />

            <Button
              type="submit"
              variant="contained"
              fullWidth
              size="large"
              disabled={isSubmitting}
              startIcon={<Lock className="h-4 w-4" />}
              sx={{ py: 1.25, textTransform: 'none', fontWeight: 600 }}
            >
              {isSubmitting ? 'Signing in...' : 'Sign In'}
            </Button>

            <div className="text-center">
              <button
                type="button"
                onClick={openForgotPassword}
                className="cursor-pointer text-xs font-semibold text-red-600 hover:text-red-700 hover:underline dark:text-red-400 dark:hover:text-red-300"
              >
                Forgot Password?
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
