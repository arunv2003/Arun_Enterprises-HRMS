'use client';

import React from 'react';
import { useAuthStore } from '@/store/auth.store';
import { AccessDenied } from './AccessDenied';

interface PermissionGuardProps {
  moduleCode: string;
  action?: string;
  fallback?: React.ReactNode;
  pageMode?: boolean;
  children: React.ReactNode;
}

export function PermissionGuard({
  moduleCode,
  action = 'VIEW',
  fallback = null,
  pageMode = false,
  children,
}: PermissionGuardProps) {
  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const can = useAuthStore((s) => s.can);

  if (isLoading && !user) {
    return null;
  }

  if (!can(moduleCode, action)) {
    if (pageMode) {
      return <AccessDenied />;
    }
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
