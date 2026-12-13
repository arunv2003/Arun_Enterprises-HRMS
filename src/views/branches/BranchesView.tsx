'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { DataTable } from '@/components/ui/DataTable';
import { BranchFormDialog } from '@/dialogs/branches/BranchFormDialog';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

interface BranchRow {
  _id: string;
  name: string;
  code: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  latitude?: number;
  longitude?: number;
  radius?: number;
  isHeadOffice: boolean;
  isActive: boolean;
}

export function BranchesView() {
  const can = useAuthStore((s) => s.can);
  const addToast = useUIStore((s) => s.addToast);

  const [items, setItems] = useState<BranchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [dialogMode, setDialogMode] = useState<'create' | 'edit' | null>(null);
  const [editing, setEditing] = useState<BranchRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BranchRow | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/branches?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`,
        { credentials: 'include' }
      );
      const json = await res.json();
      if (res.ok && json.success) {
        setItems(json.data);
        setTotalPages(json.meta?.totalPages ?? 1);
        setTotalItems(json.meta?.total ?? json.data.length);
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (values: {
    name: string;
    code: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
    latitude?: number;
    longitude?: number;
    radius: number;
    isHeadOffice: boolean;
    isActive: boolean;
  }) => {
    try {
      if (dialogMode === 'create') {
        const res = await fetch('/api/branches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(values),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error?.message || 'Create failed');
        addToast('Branch created', 'success');
      } else if (dialogMode === 'edit' && editing) {
        const res = await fetch(`/api/branches/${editing._id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(values),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error?.message || 'Update failed');
        addToast('Branch updated', 'success');
      }
      setDialogMode(null);
      setEditing(null);
      await loadData();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Save failed', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/branches/${deleteTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message || 'Delete failed');
      addToast('Branch deleted', 'success');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Delete failed', 'error');
      setDeleteTarget(null);
    }
  };

  const columns = useMemo<ColumnDef<BranchRow, unknown>[]>(
    () => [
      { accessorKey: 'code', header: 'Code' },
      {
        accessorKey: 'name',
        header: 'Branch Name',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="font-medium">{row.original.name}</span>
            {row.original.isHeadOffice && (
              <Chip label="HQ" size="small" color="primary" variant="outlined" />
            )}
          </div>
        ),
      },
      {
        id: 'location',
        header: 'Location',
        cell: ({ row }) => `${row.original.city}, ${row.original.state}`,
      },
      {
        id: 'geofence',
        header: 'Geofence',
        cell: ({ row }) =>
          typeof row.original.latitude === 'number' &&
          typeof row.original.longitude === 'number'
            ? `${row.original.radius ?? 100} m`
            : 'Not set',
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
            {can('BRANCH', 'EDIT') && (
              <IconButton
                size="small"
                onClick={() => {
                  setEditing(row.original);
                  setDialogMode('edit');
                }}
              >
                <Edit3 className="h-4 w-4" />
              </IconButton>
            )}
            {can('BRANCH', 'DELETE') && (
              <IconButton
                size="small"
                color="error"
                onClick={() => setDeleteTarget(row.original)}
              >
                <Trash2 className="h-4 w-4" />
              </IconButton>
            )}
          </div>
        ),
      },
    ],
    [can]
  );

  return (
    <PermissionGuard moduleCode="BRANCH" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Branch Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage office locations and regional branches
            </p>
          </div>
          {can('BRANCH', 'CREATE') && (
            <Button
              variant="contained"
              startIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditing(null);
                setDialogMode('create');
              }}
              sx={{ textTransform: 'none' }}
            >
              Add Branch
            </Button>
          )}
        </div>

        <DataTable
          columns={columns}
          data={items}
          isLoading={loading}
          searchPlaceholder="Search branches..."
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
        />

        <BranchFormDialog
          open={dialogMode !== null}
          mode={dialogMode ?? 'create'}
          initialValues={editing ?? undefined}
          onClose={() => {
            setDialogMode(null);
            setEditing(null);
          }}
          onSubmit={handleSave}
        />

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete Branch"
          description={`Delete branch "${deleteTarget?.name}"?`}
          confirmLabel="Delete"
          confirmColor="error"
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </PermissionGuard>
  );
}
