'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { DataTable } from '@/components/ui/DataTable';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import {
  HolidayFormDialog,
  type HolidayBranchOption,
} from '@/dialogs/holidays/HolidayFormDialog';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

interface HolidayRow {
  _id: string;
  name: string;
  date: string;
  year: number;
  type: 'PUBLIC' | 'OPTIONAL' | 'RESTRICTED';
  branch?: { _id: string; name: string; city: string };
  description?: string;
  isActive: boolean;
}

export function HolidaysView() {
  const can = useAuthStore((s) => s.can);
  const addToast = useUIStore((s) => s.addToast);

  const [items, setItems] = useState<HolidayRow[]>([]);
  const [branches, setBranches] = useState<HolidayBranchOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState(String(new Date().getFullYear()));
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [dialogMode, setDialogMode] = useState<'create' | 'edit' | null>(null);
  const [editing, setEditing] = useState<HolidayRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HolidayRow | null>(null);

  const loadHolidays = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });
      if (search.trim()) qs.set('search', search.trim());
      if (yearFilter) qs.set('year', yearFilter);
      if (typeFilter) qs.set('type', typeFilter);

      const res = await fetch(`/api/holidays?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setItems(json.data);
        setTotalPages(json.meta?.totalPages ?? 1);
        setTotalItems(json.meta?.total ?? json.data.length);
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, yearFilter, typeFilter]);

  useEffect(() => {
    loadHolidays();
  }, [loadHolidays]);

  useEffect(() => {
    fetch('/api/branches?limit=100', { credentials: 'include' })
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setBranches(json.data);
      })
      .catch(() => {});
  }, []);

  const handleSave = async (values: {
    name: string;
    date: string;
    type: 'PUBLIC' | 'OPTIONAL' | 'RESTRICTED';
    branch?: string;
    description?: string;
    isActive: boolean;
  }) => {
    try {
      if (dialogMode === 'create') {
        const res = await fetch('/api/holidays', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(values),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error?.message || 'Create failed');
        addToast('Holiday added', 'success');
      } else if (dialogMode === 'edit' && editing) {
        const res = await fetch(`/api/holidays/${editing._id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(values),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error?.message || 'Update failed');
        addToast('Holiday updated', 'success');
      }
      setDialogMode(null);
      setEditing(null);
      await loadHolidays();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Save failed', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/holidays/${deleteTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message || 'Delete failed');
      addToast('Holiday deleted', 'success');
      setDeleteTarget(null);
      await loadHolidays();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Delete failed', 'error');
      setDeleteTarget(null);
    }
  };

  const columns = useMemo<ColumnDef<HolidayRow, unknown>[]>(
    () => [
      {
        accessorKey: 'date',
        header: 'Date',
        cell: ({ row }) =>
          new Date(row.original.date).toLocaleDateString('en-IN', {
            weekday: 'short',
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
      },
      { accessorKey: 'name', header: 'Holiday Name' },
      {
        accessorKey: 'type',
        header: 'Type',
        cell: ({ row }) => (
          <Chip
            label={row.original.type}
            size="small"
            color={row.original.type === 'PUBLIC' ? 'primary' : 'default'}
            variant="outlined"
          />
        ),
      },
      {
        id: 'branch',
        header: 'Branch',
        cell: ({ row }) => row.original.branch?.name || 'All Branches',
      },
      {
        accessorKey: 'isActive',
        header: 'Status',
        cell: ({ row }) => (
          <Chip
            label={row.original.isActive ? 'Active' : 'Inactive'}
            size="small"
            color={row.original.isActive ? 'success' : 'default'}
          />
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            {can('HOLIDAY', 'EDIT') && (
              <Tooltip title="Edit Holiday">
                <IconButton
                  size="small"
                  onClick={() => {
                    setEditing(row.original);
                    setDialogMode('edit');
                  }}
                >
                  <Edit3 className="h-4 w-4" />
                </IconButton>
              </Tooltip>
            )}
            {can('HOLIDAY', 'DELETE') && (
              <Tooltip title="Delete Holiday">
                <IconButton
                  size="small"
                  color="error"
                  onClick={() => setDeleteTarget(row.original)}
                >
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </Tooltip>
            )}
          </div>
        ),
      },
    ],
    [can]
  );

  const currentYear = new Date().getFullYear();
  const years = [currentYear - 1, currentYear, currentYear + 1];

  return (
    <PermissionGuard moduleCode="HOLIDAY" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Holiday Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage public, optional, and branch-specific company holidays
            </p>
          </div>

          {can('HOLIDAY', 'CREATE') && (
            <Button
              variant="contained"
              startIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditing(null);
                setDialogMode('create');
              }}
              sx={{ textTransform: 'none' }}
            >
              Add Holiday
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TextField
            select
            label="Year"
            size="small"
            fullWidth
            value={yearFilter}
            onChange={(e) => {
              setYearFilter(e.target.value);
              setPage(1);
            }}
          >
            <MenuItem value="">All Years</MenuItem>
            {years.map((y) => (
              <MenuItem key={y} value={String(y)}>
                {y}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            label="Type"
            size="small"
            fullWidth
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
          >
            <MenuItem value="">All Types</MenuItem>
            <MenuItem value="PUBLIC">Public</MenuItem>
            <MenuItem value="OPTIONAL">Optional</MenuItem>
            <MenuItem value="RESTRICTED">Restricted</MenuItem>
          </TextField>
        </div>

        <DataTable
          columns={columns}
          data={items}
          isLoading={loading}
          searchPlaceholder="Search holidays..."
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          page={page}
          limit={limit}
          totalPages={totalPages}
          totalItems={totalItems}
          onPageChange={setPage}
          onLimitChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
          emptyTitle="No holidays found"
          emptyDescription="Add your company's holidays for the selected year."
        />

        <HolidayFormDialog
          open={dialogMode !== null}
          mode={dialogMode ?? 'create'}
          branches={branches}
          initialValues={
            editing
              ? {
                  name: editing.name,
                  date: editing.date,
                  type: editing.type,
                  branch: editing.branch?._id,
                  description: editing.description,
                  isActive: editing.isActive,
                }
              : undefined
          }
          onClose={() => {
            setDialogMode(null);
            setEditing(null);
          }}
          onSubmit={handleSave}
        />

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete Holiday"
          description={`Are you sure you want to delete "${deleteTarget?.name}"?`}
          confirmLabel="Delete"
          confirmColor="error"
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </PermissionGuard>
  );
}
