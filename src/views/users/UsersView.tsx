'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import { Edit3, KeyRound, Trash2 } from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { DataTable } from '@/components/ui/DataTable';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import { UserFormDialog, type RoleOption } from '@/dialogs/users/UserFormDialog';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

interface UserRow {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  isActive: boolean;
  lastLoginAt?: string;
  role?: {
    _id: string;
    name: string;
    code: string;
    isSuperAdmin?: boolean;
  };
}

export function UsersView() {
  const can = useAuthStore((s) => s.can);
  const currentUser = useAuthStore((s) => s.user);
  const addToast = useUIStore((s) => s.addToast);

  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [dialogMode, setDialogMode] = useState<'create' | 'edit' | null>(null);
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [resetTarget, setResetTarget] = useState<UserRow | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });
      if (search.trim()) qs.set('search', search.trim());
      if (roleFilter) qs.set('roleId', roleFilter);
      if (statusFilter) qs.set('status', statusFilter);

      const [uRes, rRes] = await Promise.all([
        fetch(`/api/users?${qs.toString()}`, {
          credentials: 'include',
        }),
        fetch('/api/roles', { credentials: 'include' }),
      ]);
      const [uJson, rJson] = await Promise.all([uRes.json(), rRes.json()]);
      if (uRes.ok && uJson.success) {
        setUsers(uJson.data);
        setTotalPages(uJson.meta?.totalPages ?? 1);
        setTotalItems(uJson.meta?.total ?? uJson.data.length);
      }
      if (rRes.ok && rJson.success) {
        setRoles(rJson.data);
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, roleFilter, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (values: {
    firstName: string;
    lastName: string;
    email: string;
    password?: string;
    roleId: string;
    isActive: boolean;
  }) => {
    try {
      if (dialogMode === 'create') {
        const res = await fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(values),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error?.message || 'Create failed');
        addToast('User created successfully', 'success');
      } else if (dialogMode === 'edit' && editingUser) {
        const res = await fetch(`/api/users/${editingUser._id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            firstName: values.firstName,
            lastName: values.lastName,
            ...(editingUser._id !== currentUser?.id ? { roleId: values.roleId } : {}),
            isActive: values.isActive,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error?.message || 'Update failed');
        addToast('User updated successfully', 'success');
      }
      setDialogMode(null);
      setEditingUser(null);
      await loadData();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Operation failed', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/users/${deleteTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message || 'Delete failed');
      addToast('User deleted', 'success');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Delete failed', 'error');
      setDeleteTarget(null);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetting(true);
    try {
      const res = await fetch(`/api/users/${resetTarget._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ password: newPassword }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Password reset failed');
      }
      addToast(`Password reset for ${resetTarget.email}`, 'success');
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Password reset failed', 'error');
    } finally {
      setResetting(false);
    }
  };

  const columns = useMemo<ColumnDef<UserRow, unknown>[]>(
    () => [
      {
        accessorKey: 'firstName',
        header: 'User',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">
              {row.original.firstName} {row.original.lastName}
            </p>
            <p className="text-xs text-slate-500">{row.original.email}</p>
          </div>
        ),
      },
      {
        id: 'role',
        header: 'Role',
        cell: ({ row }) => (
          <Chip
            label={row.original.role?.name || 'Unassigned'}
            size="small"
            color={row.original.role?.isSuperAdmin ? 'primary' : 'default'}
            variant="outlined"
          />
        ),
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
        accessorKey: 'lastLoginAt',
        header: 'Last Login',
        cell: ({ row }) =>
          row.original.lastLoginAt
            ? new Date(row.original.lastLoginAt).toLocaleString('en-IN', {
                dateStyle: 'short',
                timeStyle: 'short',
              })
            : 'Never',
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            {can('USER', 'EDIT') && (
              <>
                <Tooltip title="Edit User">
                  <IconButton
                    size="small"
                    onClick={() => {
                      setEditingUser(row.original);
                      setDialogMode('edit');
                    }}
                  >
                    <Edit3 className="h-4 w-4" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Reset Password">
                  <IconButton
                    size="small"
                    color="primary"
                    onClick={() => {
                      setNewPassword('');
                      setResetTarget(row.original);
                    }}
                  >
                    <KeyRound className="h-4 w-4" />
                  </IconButton>
                </Tooltip>
              </>
            )}
            {can('USER', 'DELETE') && row.original._id !== currentUser?.id && (
              <Tooltip title="Delete User">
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
    [can, currentUser?.id]
  );

  return (
    <PermissionGuard moduleCode="USER" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              User Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage system user accounts, roles, passwords, and active status
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <TextField
            select
            label="Role"
            size="small"
            sx={{ minWidth: 180 }}
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
          >
            <MenuItem value="">All Roles</MenuItem>
            {roles.map((r) => (
              <MenuItem key={r._id} value={r._id}>
                {r.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Status"
            size="small"
            sx={{ minWidth: 150 }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <MenuItem value="">All Statuses</MenuItem>
            <MenuItem value="ACTIVE">Active</MenuItem>
            <MenuItem value="INACTIVE">Inactive</MenuItem>
          </TextField>
        </div>

        <DataTable
          columns={columns}
          data={users}
          isLoading={loading}
          searchPlaceholder="Search users by name or email..."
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

        <UserFormDialog
          open={dialogMode !== null}
          mode={dialogMode ?? 'create'}
          roles={roles}
          initialValues={
            editingUser
              ? {
                  firstName: editingUser.firstName,
                  lastName: editingUser.lastName,
                  email: editingUser.email,
                  roleId: editingUser.role?._id ?? '',
                  isActive: editingUser.isActive,
                }
              : undefined
          }
          onClose={() => {
            setDialogMode(null);
            setEditingUser(null);
          }}
          onSubmit={handleSave}
        />

        <Dialog
          open={Boolean(resetTarget)}
          onClose={() => setResetTarget(null)}
          maxWidth="xs"
          fullWidth
        >
          <form onSubmit={handleResetPassword}>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogContent dividers>
              <div className="flex flex-col gap-3 pt-1">
                <p className="text-xs text-slate-500">
                  Set a new login password for <strong>{resetTarget?.email}</strong>
                </p>
                <TextField
                  label="New Password (min 8 characters)"
                  type="password"
                  required
                  fullWidth
                  size="small"
                  slotProps={{ htmlInput: { minLength: 8, maxLength: 64 } }}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setResetTarget(null)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={resetting}>
                {resetting ? 'Resetting...' : 'Reset Password'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete User"
          description={`Are you sure you want to delete ${deleteTarget?.email}?`}
          confirmLabel="Delete"
          confirmColor="error"
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </PermissionGuard>
  );
}
