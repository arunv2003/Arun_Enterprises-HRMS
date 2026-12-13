'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Pagination from '@mui/material/Pagination';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import { Check, Plus, X, Ban } from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/LoadingSkeleton';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import {
  ApplyLeaveDialog,
  type LeaveBalanceItem,
  type LeaveTypeOption,
} from '@/dialogs/leaves/ApplyLeaveDialog';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

interface LeaveRow {
  _id: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  isHalfDay: boolean;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  createdAt: string;
  employee?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    email: string;
  };
  leaveType?: {
    _id: string;
    name: string;
    code: string;
    isPaid: boolean;
  };
}

const STATUS_COLOR_MAP: Record<
  LeaveRow['status'],
  'warning' | 'success' | 'error' | 'default'
> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
  CANCELLED: 'default',
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function LeavesView() {
  const can = useAuthStore((s) => s.can);
  const addToast = useUIStore((s) => s.addToast);

  const [items, setItems] = useState<LeaveRow[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveTypeOption[]>([]);
  const [balances, setBalances] = useState<LeaveBalanceItem[]>([]);
  const [workingDays, setWorkingDays] = useState<string[]>([
    'MON',
    'TUE',
    'WED',
    'THU',
    'FRI',
  ]);
  const [canViewAll, setCanViewAll] = useState(false);
  const [hasEmployeeProfile, setHasEmployeeProfile] = useState(true);
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [statusFilter, setStatusFilter] = useState('');
  const [leaveTypeFilter, setLeaveTypeFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [applyOpen, setApplyOpen] = useState(false);
  const [actionTarget, setActionTarget] = useState<{
    leave: LeaveRow;
    action: 'APPROVE' | 'REJECT' | 'CANCEL';
  } | null>(null);

  const loadLeaves = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '15',
        scope,
      });
      if (statusFilter) qs.set('status', statusFilter);
      if (leaveTypeFilter) qs.set('leaveTypeId', leaveTypeFilter);

      const res = await fetch(`/api/leaves?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setItems(json.data.items ?? []);
        setLeaveTypes(json.data.leaveTypes ?? []);
        setBalances(json.data.balances ?? []);
        if (Array.isArray(json.data.workingDays)) {
          setWorkingDays(json.data.workingDays);
        }
        setCanViewAll(Boolean(json.data.canViewAll));
        setHasEmployeeProfile(Boolean(json.data.hasEmployeeProfile));
        setTotalPages(json.data.meta?.totalPages ?? 1);
      } else {
        addToast(json.error?.message || 'Failed to load leave applications', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [page, scope, statusFilter, leaveTypeFilter, addToast]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  const handleApplyLeave = async (values: {
    leaveTypeId: string;
    startDate: string;
    endDate: string;
    isHalfDay: boolean;
    reason: string;
  }) => {
    const res = await fetch('/api/leaves', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(values),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.error?.message || 'Failed to submit leave request');
    }
    addToast('Leave application submitted successfully', 'success');
    setApplyOpen(false);
    setPage(1);
    await loadLeaves();
  };

  const handleConfirmAction = async () => {
    if (!actionTarget) return;
    try {
      const res = await fetch(`/api/leaves/${actionTarget.leave._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: actionTarget.action }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Action failed');
      }
      const verb =
        actionTarget.action === 'APPROVE'
          ? 'approved'
          : actionTarget.action === 'REJECT'
            ? 'rejected'
            : 'cancelled';
      addToast(`Leave application ${verb}`, 'success');
      setActionTarget(null);
      await loadLeaves();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  return (
    <PermissionGuard moduleCode="LEAVE" action="VIEW" pageMode>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Leave Management
            </h1>
            <p className="text-sm text-slate-500">
              Apply for leave, track your leave balances, and manage leave requests
            </p>
          </div>
          {can('LEAVE', 'CREATE') && (
            <Button
              variant="contained"
              startIcon={<Plus className="h-4 w-4" />}
              disabled={!hasEmployeeProfile}
              onClick={() => setApplyOpen(true)}
            >
              Apply Leave
            </Button>
          )}
        </div>

        {!hasEmployeeProfile && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            No employee profile is linked to your user account. Please contact HR to
            link your employee profile so you can apply for leave.
          </div>
        )}

        {balances.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {balances.map((bal) => (
              <div
                key={bal.leaveType._id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-800">
                    {bal.leaveType.name}
                  </span>
                  <Chip
                    size="small"
                    label={bal.leaveType.code}
                    variant="outlined"
                  />
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-slate-900">
                    {bal.remainingDays !== null ? bal.remainingDays : bal.usedDays}
                  </span>
                  <span className="text-xs text-slate-500">
                    {bal.remainingDays !== null
                      ? `of ${bal.totalAllowed} days left`
                      : 'days taken (unpaid)'}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  Used: {bal.usedDays}d • Pending: {bal.pendingDays}d
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            {canViewAll && (
              <div className="mr-2 inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setScope('mine');
                    setPage(1);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    scope === 'mine'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  My Leaves
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScope('all');
                    setPage(1);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    scope === 'all'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Requests
                </button>
              </div>
            )}

            <TextField
              select
              size="small"
              label="Status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              sx={{ minWidth: 150 }}
            >
              <MenuItem value="">All Statuses</MenuItem>
              <MenuItem value="PENDING">Pending</MenuItem>
              <MenuItem value="APPROVED">Approved</MenuItem>
              <MenuItem value="REJECTED">Rejected</MenuItem>
              <MenuItem value="CANCELLED">Cancelled</MenuItem>
            </TextField>

            <TextField
              select
              size="small"
              label="Leave Type"
              value={leaveTypeFilter}
              onChange={(e) => {
                setLeaveTypeFilter(e.target.value);
                setPage(1);
              }}
              sx={{ minWidth: 170 }}
            >
              <MenuItem value="">All Types</MenuItem>
              {leaveTypes.map((lt) => (
                <MenuItem key={lt._id} value={lt._id}>
                  {lt.name}
                </MenuItem>
              ))}
            </TextField>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <div className="p-4">
              <TableSkeleton rows={6} />
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              title="No leave applications found"
              description="Click Apply Leave to submit a new leave request."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <tr>
                    {scope === 'all' && canViewAll && (
                      <th className="px-4 py-3">Employee</th>
                    )}
                    <th className="px-4 py-3">Leave Type</th>
                    <th className="px-4 py-3">Dates</th>
                    <th className="px-4 py-3">Days</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {items.map((row) => (
                    <tr key={row._id} className="hover:bg-slate-50/70">
                      {scope === 'all' && canViewAll && (
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">
                            {row.employee
                              ? `${row.employee.firstName} ${row.employee.lastName}`
                              : '—'}
                          </div>
                          {row.employee?.employeeCode && (
                            <div className="text-xs text-slate-500">
                              {row.employee.employeeCode}
                            </div>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">
                          {row.leaveType?.name ?? 'Leave'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {row.leaveType?.code}{' '}
                          {row.leaveType?.isPaid ? '• Paid' : '• Unpaid'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div>
                          {formatDate(row.startDate)}
                          {row.startDate.slice(0, 10) !== row.endDate.slice(0, 10)
                            ? ` – ${formatDate(row.endDate)}`
                            : ''}
                        </div>
                        {row.isHalfDay && (
                          <span className="text-xs text-indigo-600">Half Day</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {row.totalDays}
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-slate-600">
                        <Tooltip title={row.reason}>
                          <span>{row.reason}</span>
                        </Tooltip>
                      </td>
                      <td className="px-4 py-3">
                        <Chip
                          size="small"
                          label={row.status}
                          color={STATUS_COLOR_MAP[row.status]}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {row.status === 'PENDING' &&
                            can('LEAVE', 'APPROVE') &&
                            scope === 'all' && (
                              <Tooltip title="Approve">
                                <IconButton
                                  size="small"
                                  color="success"
                                  onClick={() =>
                                    setActionTarget({ leave: row, action: 'APPROVE' })
                                  }
                                >
                                  <Check className="h-4 w-4" />
                                </IconButton>
                              </Tooltip>
                            )}
                          {row.status === 'PENDING' &&
                            can('LEAVE', 'REJECT') &&
                            scope === 'all' && (
                              <Tooltip title="Reject">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() =>
                                    setActionTarget({ leave: row, action: 'REJECT' })
                                  }
                                >
                                  <X className="h-4 w-4" />
                                </IconButton>
                              </Tooltip>
                            )}
                          {(row.status === 'PENDING' || row.status === 'APPROVED') &&
                            scope === 'mine' && (
                              <Tooltip title="Cancel Leave">
                                <IconButton
                                  size="small"
                                  color="default"
                                  onClick={() =>
                                    setActionTarget({ leave: row, action: 'CANCEL' })
                                  }
                                >
                                  <Ban className="h-4 w-4" />
                                </IconButton>
                              </Tooltip>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex justify-end">
            <Pagination
              count={totalPages}
              page={page}
              onChange={(_, p) => setPage(p)}
              color="primary"
              size="small"
            />
          </div>
        )}

        <ApplyLeaveDialog
          open={applyOpen}
          leaveTypes={leaveTypes}
          balances={balances}
          workingDays={workingDays}
          onClose={() => setApplyOpen(false)}
          onSubmit={handleApplyLeave}
        />

        <ConfirmDialog
          open={Boolean(actionTarget)}
          title={
            actionTarget?.action === 'APPROVE'
              ? 'Approve Leave Request'
              : actionTarget?.action === 'REJECT'
                ? 'Reject Leave Request'
                : 'Cancel Leave Request'
          }
          description={
            actionTarget
              ? `Are you sure you want to ${actionTarget.action.toLowerCase()} this ${actionTarget.leave.totalDays}-day ${actionTarget.leave.leaveType?.name ?? 'leave'} request?`
              : ''
          }
          confirmLabel={
            actionTarget?.action === 'APPROVE'
              ? 'Approve'
              : actionTarget?.action === 'REJECT'
                ? 'Reject'
                : 'Cancel Leave'
          }
          confirmColor={
            actionTarget?.action === 'APPROVE' ? 'primary' : 'error'
          }
          onCancel={() => setActionTarget(null)}
          onConfirm={handleConfirmAction}
        />
      </div>
    </PermissionGuard>
  );
}
