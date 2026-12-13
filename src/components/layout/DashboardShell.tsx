'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth.store';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const fetchMe = useAuthStore((s) => s.fetchMe);

  useEffect(() => {
    if (!user) {
      fetchMe().then((fetched) => {
        if (!fetched) {
          router.replace('/login');
        }
      });
    }
  }, [user, fetchMe, router]);

  return (
    <div className="flex min-h-dvh bg-slate-50 dark:bg-slate-950">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="min-w-0 flex-1 p-3 sm:p-4 lg:p-6">
          {isLoading && !user ? <DashboardSkeleton /> : children}
        </main>
      </div>
    </div>
  );
}
