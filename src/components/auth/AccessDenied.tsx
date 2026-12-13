'use client';

import React from 'react';
import Link from 'next/link';
import Button from '@mui/material/Button';
import { ShieldAlert } from 'lucide-react';

interface AccessDeniedProps {
  title?: string;
  message?: string;
}

export function AccessDenied({
  title = 'Access Denied',
  message = 'You do not have the required permissions to view this page or perform this action. Please contact your administrator if you believe this is an error.',
}: AccessDeniedProps) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
        <ShieldAlert className="h-7 w-7" />
      </div>
      <h1 className="text-lg font-bold text-slate-900 dark:text-white">
        {title}
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
        {message}
      </p>
      <div className="mt-6">
        <Link href="/dashboard">
          <Button variant="contained" sx={{ textTransform: 'none' }}>
            Return to Dashboard
          </Button>
        </Link>
      </div>
    </div>
  );
}
