'use client';

import React from 'react';
import Skeleton from '@mui/material/Skeleton';

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <Skeleton variant="text" width="50%" height={20} />
            <Skeleton variant="text" width="35%" height={36} sx={{ mt: 1 }} />
            <Skeleton variant="text" width="60%" height={16} sx={{ mt: 1 }} />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <Skeleton variant="text" width="40%" height={24} />
          <Skeleton variant="rectangular" height={240} sx={{ mt: 2, borderRadius: 2 }} />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <Skeleton variant="text" width="40%" height={24} />
          <Skeleton variant="rectangular" height={240} sx={{ mt: 2, borderRadius: 2 }} />
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <Skeleton variant="rectangular" height={40} sx={{ borderRadius: 1 }} />
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} variant="rectangular" height={48} sx={{ borderRadius: 1 }} />
      ))}
    </div>
  );
}

const SIDEBAR_SKELETON_GROUPS = [
  { items: 2, labelWidth: '38%' },
  { items: 4, labelWidth: '48%' },
  { items: 4, labelWidth: '55%' },
  { items: 3, labelWidth: '44%' },
];

export function SidebarSkeleton({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading navigation">
      {SIDEBAR_SKELETON_GROUPS.map((group, groupIdx) => (
        <div key={groupIdx}>
          {!collapsed && (
            <div className="mb-2 px-2">
              <Skeleton
                variant="text"
                width={group.labelWidth}
                height={14}
                sx={{ bgcolor: 'rgba(148, 163, 184, 0.18)' }}
              />
            </div>
          )}
          <ul className="space-y-1.5">
            {Array.from({ length: group.items }).map((_, itemIdx) => (
              <li
                key={itemIdx}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
                  collapsed ? 'justify-center px-2' : ''
                }`}
              >
                <Skeleton
                  variant="rounded"
                  width={18}
                  height={18}
                  sx={{ bgcolor: 'rgba(148, 163, 184, 0.22)', flexShrink: 0 }}
                />
                {!collapsed && (
                  <Skeleton
                    variant="text"
                    width={`${60 + ((groupIdx + itemIdx) % 3) * 12}%`}
                    height={18}
                    sx={{ bgcolor: 'rgba(148, 163, 184, 0.18)' }}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
