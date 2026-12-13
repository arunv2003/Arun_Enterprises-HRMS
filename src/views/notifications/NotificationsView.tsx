'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import { CheckCheck, Plus } from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/LoadingSkeleton';
import {
  NotificationFormDialog,
  type NotificationRecipientOption,
} from '@/dialogs/notifications/NotificationFormDialog';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

interface NotificationRow {
  _id: string;
  title: string;
  message: string;
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
  isRead: boolean;
  readCount?: number;
  totalRecipients?: number;
  createdAt: string;
}

const TYPE_COLOR_MAP: Record<
  NotificationRow['type'],
  'info' | 'success' | 'warning' | 'error'
> = {
  INFO: 'info',
  SUCCESS: 'success',
  WARNING: 'warning',
  ERROR: 'error',
};

export function NotificationsView() {
  const can = useAuthStore((s) => s.can);
  const addToast = useUIStore((s) => s.addToast);
  const setUnreadNotificationCount = useUIStore(
    (s) => s.setUnreadNotificationCount
  );

  const [items, setItems] = useState<NotificationRow[]>([]);
  const [users, setUsers] = useState<NotificationRecipientOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/notifications', { credentials: 'include' });
      const json = await res.json();
      if (res.ok && json.success) {
        setItems(json.data);
        const unread = Array.isArray(json.data)
          ? json.data.filter((item: NotificationRow) => !item.isRead).length
          : 0;
        setUnreadNotificationCount(unread);
      }
    } finally {
      setLoading(false);
    }
  }, [setUnreadNotificationCount]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!can('NOTIFICATION', 'CREATE') || !can('USER', 'VIEW')) return;
    fetch('/api/users?limit=100', { credentials: 'include' })
      .then((r) => r.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data)) {
          setUsers(json.data);
        }
      })
      .catch(() => {});
  }, [can]);

  const markAsRead = async (id: string) => {
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id }),
    });
    await loadData();
  };

  const markAllRead = async () => {
    await markAsRead('ALL');
  };

  const handleCreate = async (values: {
    target: 'ALL' | 'USER';
    recipientId?: string;
    title: string;
    message: string;
    type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
  }) => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to send notification', 'error');
        return;
      }

      const count = json.data?.count ?? 1;
      addToast(
        count > 1
          ? `Notification sent to ${count} users`
          : 'Notification sent successfully',
        'success'
      );
      setCreateOpen(false);
      await loadData();
    } catch {
      addToast('Network error while sending notification', 'error');
    }
  };

  return (
    <PermissionGuard moduleCode="NOTIFICATION" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Notifications
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your alerts, approvals, and system updates
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {items.some((i) => !i.isRead) && (
              <Button
                size="small"
                variant="outlined"
                startIcon={<CheckCheck className="h-4 w-4" />}
                onClick={markAllRead}
                sx={{ textTransform: 'none' }}
              >
                Mark All Read
              </Button>
            )}
            {can('NOTIFICATION', 'CREATE') && (
              <Button
                size="small"
                variant="contained"
                startIcon={<Plus className="h-4 w-4" />}
                onClick={() => setCreateOpen(true)}
                sx={{ textTransform: 'none' }}
              >
                Create Notification
              </Button>
            )}
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={4} />
        ) : items.length === 0 ? (
          <EmptyState
            title="You are all caught up"
            description="No notifications at the moment."
          />
        ) : (
          <div className="space-y-3">
            {items.map((n) => (
              <div
                key={n._id}
                className={`rounded-xl border p-4 ${
                  n.isRead
                    ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                    : 'border-blue-200 bg-blue-50/40 dark:border-blue-900 dark:bg-blue-950/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {n.title}
                    </p>
                    <Chip
                      label={n.type}
                      size="small"
                      color={TYPE_COLOR_MAP[n.type]}
                      variant="outlined"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    {typeof n.readCount === 'number' && (
                      <Chip
                        label={`Read: ${n.readCount}${
                          typeof n.totalRecipients === 'number'
                            ? ` / ${n.totalRecipients}`
                            : ''
                        }`}
                        size="small"
                        color="success"
                        variant="outlined"
                      />
                    )}
                    <Chip
                      label={n.isRead ? 'Read' : 'Unread'}
                      size="small"
                      color={n.isRead ? 'default' : 'primary'}
                      variant="outlined"
                      onClick={!n.isRead ? () => markAsRead(n._id) : undefined}
                      sx={!n.isRead ? { cursor: 'pointer' } : undefined}
                    />
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {n.message}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <NotificationFormDialog
        open={createOpen}
        users={users}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreate}
      />
    </PermissionGuard>
  );
}
