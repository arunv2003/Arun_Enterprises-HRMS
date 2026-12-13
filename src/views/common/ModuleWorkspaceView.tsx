'use client';

import React from 'react';
import Chip from '@mui/material/Chip';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAuthStore } from '@/store/auth.store';

interface ModuleWorkspaceViewProps {
  moduleCode: string;
  title: string;
  description: string;
  features: string[];
}

export function ModuleWorkspaceView({
  moduleCode,
  title,
  description,
  features,
}: ModuleWorkspaceViewProps) {
  const can = useAuthStore((s) => s.can);

  const actions = ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'].filter(
    (act) => can(moduleCode, act)
  );

  return (
    <PermissionGuard moduleCode={moduleCode} action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {title}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {description}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {actions.map((act) => (
              <Chip
                key={act}
                label={act}
                size="small"
                color="primary"
                variant="outlined"
              />
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
            Module Capabilities
          </h2>
          <div className="mb-6 flex flex-wrap gap-2">
            {features.map((f) => (
              <Chip key={f} label={f} size="small" variant="outlined" />
            ))}
          </div>
          <EmptyState
            title={`${title} Ready`}
            description="Your role permissions are active for this module. Ask to build this module's full CRUD, workflows, and reports next."
          />
        </div>
      </div>
    </PermissionGuard>
  );
}
