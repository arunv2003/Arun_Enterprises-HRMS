'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { DataTable } from '@/components/ui/DataTable';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import { DesignationFormDialog } from '@/dialogs/designations/DesignationFormDialog';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

interface DesignationRow {
  _id: string;
  title: string;
  code: string;
  level: number;
  description?: string;
  isActive: boolean;
}

export function DesignationsView() {
  const can = useAuthStore((s) => s.can);
  const addToast = useUIStore((s) => s.addToast);

  const [items, setItems] = useState<DesignationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [dialogMode, setDialogMode] = useState<'create' | 'edit' | null>(null);
  const [editing, setEditing] = useState<DesignationRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DesignationRow | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/designations?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`,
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
    title: string;
    code: string;
    level: number;
    description: string;
    isActive: boolean;
  }) => {
    try {
      if (dialogMode === 'create') {
        const res = await fetch('/api/designations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(values),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error?.message || 'Create failed');
        addToast('Designation created', 'success');
      } else if (dialogMode === 'edit' && editing) {
        const res = await fetch(`/api/designations/${editing._id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            title: values.title,
            level: values.level,
            description: values.description,
            isActive: values.isActive,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error?.message || 'Update failed');
        addToast('Designation updated', 'success');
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
      const res = await fetch(`/api/designations/${deleteTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message || 'Delete failed');
      addToast('Designation deleted', 'success');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Delete failed', 'error');
      setDeleteTarget(null);
    }
  };

  const columns = useMemo<ColumnDef<DesignationRow, unknown>[]>(
    () => [
      { accessorKey: 'code', header: 'Code' },
      { accessorKey: 'title', header: 'Designation Title' },
      { accessorKey: 'level', header: 'Level' },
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
            {can('DESIGNATION', 'EDIT') && (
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
            {can('DESIGNATION', 'DELETE') && (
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
    <PermissionGuard moduleCode="DESIGNATION" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Designation Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Define job titles and organizational hierarchy levels
            </p>
          </div>
          {can('DESIGNATION', 'CREATE') && (
            <Button
              variant="contained"
              startIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditing(null);
                setDialogMode('create');
              }}
              sx={{ textTransform: 'none' }}
            >
              Add Designation
            </Button>
          )}
        </div>

        <DataTable
          columns={columns}
          data={items}
          isLoading={loading}
          searchPlaceholder="Search designations..."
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

        <DesignationFormDialog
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
          title="Delete Designation"
          description={`Delete designation "${deleteTarget?.title}"?`}
          confirmLabel="Delete"
          confirmColor="error"
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </PermissionGuard>
  );
}
