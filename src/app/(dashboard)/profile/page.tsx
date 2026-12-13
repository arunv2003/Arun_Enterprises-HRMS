'use client';

import React, { useEffect, useState } from 'react';
import Avatar from '@mui/material/Avatar';
import Chip from '@mui/material/Chip';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import { useAuthStore } from '@/store/auth.store';
import { EmployeeProfileView } from '@/views/employees/EmployeeProfileView';

export default function ProfilePage() {
  const user = useAuthStore((s) => s.user);
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    fetchMe().finally(() => {
      if (active) setChecking(false);
    });
    return () => {
      active = false;
    };
  }, [fetchMe]);

  if (checking && !user) {
    return <DashboardSkeleton />;
  }

  if (user?.employeeId) {
    return <EmployeeProfileView employeeId={user.employeeId} />;
  }

  const initials = user
    ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase()
    : 'U';

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          My Profile
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your system account details and role information
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <Avatar
          src={user?.avatarUrl}
          sx={{ width: 64, height: 64, fontSize: '1.25rem', bgcolor: '#2563eb' }}
        >
          {initials}
        </Avatar>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {user ? `${user.firstName} ${user.lastName}` : '—'}
            </h2>
            {user?.roleName && (
              <Chip label={user.roleName} size="small" color="primary" variant="outlined" />
            )}
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">{user?.email}</p>
        </div>
      </div>
    </div>
  );
}
