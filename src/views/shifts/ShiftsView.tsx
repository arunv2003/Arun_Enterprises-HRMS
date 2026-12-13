'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Pagination from '@mui/material/Pagination';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import { Clock, Edit3, Plus, Trash2, Users } from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/LoadingSkeleton';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import {
  AssignShiftDialog,
  type ShiftEmployeeOption,
} from '@/dialogs/shifts/AssignShiftDialog';
import { ShiftFormDialog } from '@/dialogs/shifts/ShiftFormDialog';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

interface ShiftRow {
  _id: string;
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  breakMinutes: number;
  description?: string;
  isActive: boolean;
  assignedCount: number;
  assignedEmployees: ShiftEmployeeOption[];
}

export function ShiftsView() {
  const can = useAuthStore((s) => s.can);
  const addToast = useUIStore((s) => s.addToast);

  const [items, setItems] = useState<ShiftRow[]>([]);
  const [employeeOptions, setEmployeeOptions] = useState<ShiftEmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [dialogMode, setDialogMode] = useState<'create' | 'edit' | null>(null);
  const [editing, setEditing] = useState<ShiftRow | null>(null);
  const [assignTarget, setAssignTarget] = useState<ShiftRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ShiftRow | null>(null);

  const loadShifts = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '15',
      });
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);

      const res = await fetch(`/api/shifts?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setItems(json.data ?? []);
        setTotalPages(json.meta?.totalPages ?? 1);
      } else {
        addToast(json.error?.message || 'Failed to load shifts', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, addToast]);

  useEffect(() => {
    loadShifts();
  }, [loadShifts]);

  useEffect(() => {
    if (!can('SHIFT', 'ASSIGN') || !can('EMPLOYEE', 'VIEW')) return;
    fetch('/api/employees/options', { credentials: 'include' })
      .then((r) => r.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data?.managers)) {
          setEmployeeOptions(json.data.managers);
        }
      })
      .catch(() => {});
  }, [can]);

  const handleSaveShift = async (values: {
    name: string;
    code: string;
    startTime: string;
    endTime: string;
    graceMinutes: number;
    breakMinutes: number;
    description?: string;
    isActive: boolean;
  }) => {
    try {
      if (dialogMode === 'create') {
        const res = await fetch('/api/shifts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(values),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error?.message || 'Create shift failed');
        }
        addToast('Shift created', 'success');
      } else if (dialogMode === 'edit' && editing) {
        const res = await fetch(`/api/shifts/${editing._id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(values),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error?.message || 'Update shift failed');
        }
        addToast('Shift updated', 'success');
      }
      setDialogMode(null);
      setEditing(null);
      await loadShifts();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Save failed', 'error');
    }
  };

  const handleAssignEmployees = async (employeeIds: string[]) => {
    if (!assignTarget) return;
    try {
      const res = await fetch('/api/shifts/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          shiftId: assignTarget._id,
          employeeIds,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Assignment failed');
      }
      addToast('Shift assignments updated', 'success');
      setAssignTarget(null);
      await loadShifts();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Assignment failed', 'error');
    }
  };

  const handleDeleteShift = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/shifts/${deleteTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Delete failed');
      }
      addToast('Shift deleted', 'success');
      setDeleteTarget(null);
      await loadShifts();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <PermissionGuard moduleCode="SHIFT" action="VIEW" pageMode>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Shift Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure work shifts, grace periods, break durations, and employee shift assignments
            </p>
          </div>
          {can('SHIFT', 'CREATE') && (
            <Button
              variant="contained"
              size="small"
              startIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditing(null);
                setDialogMode('create');
              }}
              sx={{ textTransform: 'none' }}
            >
              Add Shift
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <TextField
            size="small"
            label="Search shifts"
            placeholder="Name or code..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            sx={{ minWidth: 220 }}
          />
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
            <MenuItem value="">All</MenuItem>
            <MenuItem value="ACTIVE">Active</MenuItem>
            <MenuItem value="INACTIVE">Inactive</MenuItem>
          </TextField>
        </div>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No shifts configured"
            description="Click Add Shift to create a work shift and assign employees."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Shift</th>
                  <th className="px-4 py-3">Timing</th>
                  <th className="px-4 py-3">Grace Period</th>
                  <th className="px-4 py-3">Break</th>
                  <th className="px-4 py-3">Assigned</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((row) => (
                  <tr
                    key={row._id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {row.name}
                      </div>
                      <div className="text-xs text-slate-500">{row.code}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {row.startTime} – {row.endTime}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {row.graceMinutes} min
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {row.breakMinutes} min
                    </td>
                    <td className="px-4 py-3">
                      <Chip
                        size="small"
                        variant="outlined"
                        label={`${row.assignedCount} employee${row.assignedCount === 1 ? '' : 's'}`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Chip
                        size="small"
                        label={row.isActive ? 'Active' : 'Inactive'}
                        color={row.isActive ? 'success' : 'default'}
                        variant="outlined"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {can('SHIFT', 'ASSIGN') && (
                          <Tooltip title="Assign Employees">
                            <IconButton
                              size="small"
                              color="primary"
                              onClick={() => setAssignTarget(row)}
                            >
                              <Users className="h-4 w-4" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {can('SHIFT', 'EDIT') && (
                          <Tooltip title="Edit Shift">
                            <IconButton
                              size="small"
                              onClick={() => {
                                setEditing(row);
                                setDialogMode('edit');
                              }}
                            >
                              <Edit3 className="h-4 w-4" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {can('SHIFT', 'DELETE') && (
                          <Tooltip title="Delete Shift">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => setDeleteTarget(row)}
                            >
                              <Trash2 className="h-4 w-4" />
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

        {totalPages > 1 && (
          <div className="flex justify-end">
            <Pagination
              count={totalPages}
              page={page}
              onChange={(_, p) => setPage(p)}
              size="small"
              color="primary"
            />
          </div>
        )}

        <ShiftFormDialog
          open={Boolean(dialogMode)}
          mode={dialogMode ?? 'create'}
          initialValues={
            editing
              ? {
                  name: editing.name,
                  code: editing.code,
                  startTime: editing.startTime,
                  endTime: editing.endTime,
                  graceMinutes: editing.graceMinutes,
                  breakMinutes: editing.breakMinutes,
                  description: editing.description,
                  isActive: editing.isActive,
                }
              : undefined
          }
          onClose={() => {
            setDialogMode(null);
            setEditing(null);
          }}
          onSubmit={handleSaveShift}
        />

        <AssignShiftDialog
          open={Boolean(assignTarget)}
          shiftName={assignTarget?.name ?? ''}
          employees={employeeOptions}
          initialSelectedIds={
            assignTarget?.assignedEmployees.map((e) => e._id) ?? []
          }
          onClose={() => setAssignTarget(null)}
          onSubmit={handleAssignEmployees}
        />

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete Shift"
          description={
            deleteTarget
              ? `Are you sure you want to delete "${deleteTarget.name}" (${deleteTarget.code})? Assigned employees will be unassigned.`
              : ''
          }
          confirmLabel="Delete"
          confirmColor="error"
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleDeleteShift}
        />
      </div>
    </PermissionGuard>
  );
}
