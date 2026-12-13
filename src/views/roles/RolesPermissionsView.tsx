'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import {
  CheckSquare,
  Copy,
  Edit3,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { TableSkeleton } from '@/components/ui/LoadingSkeleton';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import { RoleFormDialog } from '@/dialogs/roles/RoleFormDialog';
import {
  RoleUsersDialog,
  type AssignedRoleUser,
} from '@/dialogs/roles/RoleUsersDialog';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

interface ModuleDoc {
  _id: string;
  code: string;
  name: string;
  category: string;
  description?: string;
  supportedActions: string[];
  sortOrder: number;
}

interface RoleListItem {
  _id: string;
  name: string;
  code: string;
  description?: string;
  isSystem: boolean;
  isSuperAdmin: boolean;
  isActive: boolean;
  userCount: number;
  permissionCount: number;
}

interface RoleDetail extends RoleListItem {
  permissions: Record<string, Record<string, boolean>>;
}

function clonePermissions(
  perms: Record<string, Record<string, boolean>>
): Record<string, Record<string, boolean>> {
  const copy: Record<string, Record<string, boolean>> = {};
  for (const [mod, actions] of Object.entries(perms)) {
    copy[mod] = { ...actions };
  }
  return copy;
}

function countSelectedPermissions(
  perms: Record<string, Record<string, boolean>>,
  modules: ModuleDoc[]
): number {
  let count = 0;
  for (const mod of modules) {
    const modPerms = perms[mod.code];
    if (!modPerms) continue;
    for (const act of mod.supportedActions) {
      if (modPerms[act]) count += 1;
    }
  }
  return count;
}

export function RolesPermissionsView() {
  const can = useAuthStore((s) => s.can);
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const addToast = useUIStore((s) => s.addToast);

  const [modules, setModules] = useState<ModuleDoc[]>([]);
  const [roles, setRoles] = useState<RoleListItem[]>([]);
  const [selectedRole, setSelectedRole] = useState<RoleDetail | null>(null);
  const [savedPermissions, setSavedPermissions] = useState<
    Record<string, Record<string, boolean>>
  >({});
  const [draftPermissions, setDraftPermissions] = useState<
    Record<string, Record<string, boolean>>
  >({});
  const [moduleSearch, setModuleSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [roleDialogMode, setRoleDialogMode] = useState<
    'create' | 'edit' | 'duplicate' | null
  >(null);
  const [usersOpen, setUsersOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RoleListItem | null>(null);
  const [pendingRoleSwitch, setPendingRoleSwitch] = useState<string | null>(null);
  const [assignedUsers, setAssignedUsers] = useState<AssignedRoleUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const hasUnsavedChanges = useMemo(() => {
    if (!selectedRole || selectedRole.isSuperAdmin) return false;
    return JSON.stringify(savedPermissions) !== JSON.stringify(draftPermissions);
  }, [selectedRole, savedPermissions, draftPermissions]);

  const loadRoleDetail = useCallback(async (roleId: string) => {
    const res = await fetch(`/api/roles/${roleId}/permissions`, {
      credentials: 'include',
      cache: 'no-store',
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.error?.message || 'Failed to load role permissions');
    }
    const detail: RoleDetail = json.data;
    setSelectedRole(detail);
    setSavedPermissions(clonePermissions(detail.permissions || {}));
    setDraftPermissions(clonePermissions(detail.permissions || {}));
  }, []);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [modRes, roleRes] = await Promise.all([
        fetch('/api/modules', { credentials: 'include', cache: 'no-store' }),
        fetch('/api/roles', { credentials: 'include', cache: 'no-store' }),
      ]);
      const [modJson, roleJson] = await Promise.all([
        modRes.json(),
        roleRes.json(),
      ]);

      if (!modRes.ok || !modJson.success) {
        throw new Error(modJson.error?.message || 'Failed to load modules');
      }
      if (!roleRes.ok || !roleJson.success) {
        throw new Error(roleJson.error?.message || 'Failed to load roles');
      }

      setModules(modJson.data);
      setRoles(roleJson.data);

      if (roleJson.data.length > 0) {
        await loadRoleDetail(roleJson.data[0]._id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load RBAC data');
    } finally {
      setLoading(false);
    }
  }, [loadRoleDetail]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const handleSelectRole = async (roleId: string) => {
    if (selectedRole?._id === roleId) return;
    if (hasUnsavedChanges) {
      setPendingRoleSwitch(roleId);
      return;
    }
    try {
      await loadRoleDetail(roleId);
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Failed to load role',
        'error'
      );
    }
  };

  const confirmRoleSwitch = async () => {
    if (!pendingRoleSwitch) return;
    const targetId = pendingRoleSwitch;
    setPendingRoleSwitch(null);
    await loadRoleDetail(targetId);
  };

  const filteredModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    if (!q) return modules;
    return modules.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
    );
  }, [modules, moduleSearch]);

  const groupedModules = useMemo(() => {
    const groups = new Map<string, ModuleDoc[]>();
    for (const mod of filteredModules) {
      const list = groups.get(mod.category) ?? [];
      list.push(mod);
      groups.set(mod.category, list);
    }
    return Array.from(groups.entries());
  }, [filteredModules]);

  const totalPossiblePermissions = useMemo(
    () => modules.reduce((sum, m) => sum + m.supportedActions.length, 0),
    [modules]
  );

  const selectedCount = useMemo(() => {
    if (selectedRole?.isSuperAdmin) return totalPossiblePermissions;
    return countSelectedPermissions(draftPermissions, modules);
  }, [selectedRole, draftPermissions, modules, totalPossiblePermissions]);

  const canEditRole =
    can('ROLE', 'EDIT') && Boolean(selectedRole && !selectedRole.isSuperAdmin);

  const toggleAction = (moduleCode: string, action: string) => {
    if (!canEditRole) return;
    setDraftPermissions((prev) => {
      const currentMod = prev[moduleCode] ?? {};
      return {
        ...prev,
        [moduleCode]: {
          ...currentMod,
          [action]: !currentMod[action],
        },
      };
    });
  };

  const toggleModuleAll = (mod: ModuleDoc) => {
    if (!canEditRole) return;
    const currentMod = draftPermissions[mod.code] ?? {};
    const allChecked = mod.supportedActions.every((a) => Boolean(currentMod[a]));
    const nextMod: Record<string, boolean> = {};
    for (const act of mod.supportedActions) {
      nextMod[act] = !allChecked;
    }
    setDraftPermissions((prev) => ({
      ...prev,
      [mod.code]: nextMod,
    }));
  };

  const handleSelectAllVisible = (checked: boolean) => {
    if (!canEditRole) return;
    setDraftPermissions((prev) => {
      const next = clonePermissions(prev);
      for (const mod of filteredModules) {
        const modMap: Record<string, boolean> = {};
        for (const act of mod.supportedActions) {
          modMap[act] = checked;
        }
        next[mod.code] = modMap;
      }
      return next;
    });
  };

  const handleResetPermissions = () => {
    if (!canEditRole) return;
    const cleared: Record<string, Record<string, boolean>> = {};
    for (const mod of modules) {
      const modMap: Record<string, boolean> = {};
      for (const act of mod.supportedActions) {
        modMap[act] = false;
      }
      cleared[mod.code] = modMap;
    }
    setDraftPermissions(cleared);
  };

  const handleCancelChanges = () => {
    setDraftPermissions(clonePermissions(savedPermissions));
  };

  const handleSavePermissions = async () => {
    if (!selectedRole || !canEditRole) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/roles/${selectedRole._id}/permissions`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ permissions: draftPermissions }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Failed to save permissions');
      }
      setSavedPermissions(clonePermissions(json.data.permissions || {}));
      setDraftPermissions(clonePermissions(json.data.permissions || {}));
      await fetchMe();
      const roleRes = await fetch('/api/roles', { credentials: 'include' });
      const roleJson = await roleRes.json();
      if (roleRes.ok && roleJson.success) setRoles(roleJson.data);
      addToast(`Saved permissions for ${selectedRole.name}`, 'success');
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Unable to save permissions',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRoleDialogSubmit = async (values: {
    name: string;
    code: string;
    description: string;
    isActive: boolean;
  }) => {
    if (!roleDialogMode) return;
    try {
      if (roleDialogMode === 'create') {
        const res = await fetch('/api/roles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(values),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error?.message || 'Create failed');
        addToast(`Role ${json.data.name} created`, 'success');
        setRoleDialogMode(null);
        await loadInitialData();
        await loadRoleDetail(json.data._id);
      } else if (roleDialogMode === 'edit' && selectedRole) {
        const res = await fetch(`/api/roles/${selectedRole._id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            name: values.name,
            description: values.description,
            isActive: values.isActive,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error?.message || 'Update failed');
        addToast(`Updated role ${json.data.name}`, 'success');
        setRoleDialogMode(null);
        await loadInitialData();
        await loadRoleDetail(selectedRole._id);
      } else if (roleDialogMode === 'duplicate' && selectedRole) {
        const res = await fetch(`/api/roles/${selectedRole._id}/duplicate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(values),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error?.message || 'Duplicate failed');
        addToast(`Cloned role into ${json.data.name}`, 'success');
        setRoleDialogMode(null);
        await loadInitialData();
        await loadRoleDetail(json.data._id);
      }
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Operation failed', 'error');
    }
  };

  const handleDeleteRole = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/roles/${deleteTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Failed to delete role');
      }
      addToast(`Deleted role ${deleteTarget.name}`, 'success');
      setDeleteTarget(null);
      await loadInitialData();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Delete failed', 'error');
      setDeleteTarget(null);
    }
  };

  const openUsersModal = async () => {
    if (!selectedRole) return;
    setUsersOpen(true);
    setLoadingUsers(true);
    try {
      const res = await fetch(`/api/roles/${selectedRole._id}/users`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setAssignedUsers(json.data);
      }
    } finally {
      setLoadingUsers(false);
    }
  };

  if (loading) return <TableSkeleton rows={8} />;
  if (error) return <Alert severity="error">{error}</Alert>;

  return (
    <PermissionGuard moduleCode="ROLE" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Roles & Dynamic Permissions
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage roles, clone permission sets, and configure module & action access dynamically
            </p>
          </div>

          {can('ROLE', 'CREATE') && (
            <Button
              variant="contained"
              startIcon={<Plus className="h-4 w-4" />}
              onClick={() => setRoleDialogMode('create')}
              sx={{ textTransform: 'none' }}
            >
              New Custom Role
            </Button>
          )}
        </div>

        {hasUnsavedChanges && (
          <Alert
            severity="warning"
            action={
              <div className="flex items-center gap-2">
                <Button size="small" color="inherit" onClick={handleCancelChanges}>
                  Discard
                </Button>
                <Button
                  size="small"
                  variant="contained"
                  color="warning"
                  onClick={handleSavePermissions}
                  disabled={saving}
                >
                  Save Now
                </Button>
              </div>
            }
          >
            You have unsaved permission changes for <strong>{selectedRole?.name}</strong>.
          </Alert>
        )}

        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          {/* Role Selector Dropdown + Selected Role Header */}
          <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-center md:justify-between dark:border-slate-800">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <div className="w-full sm:w-80">
                <TextField
                  select
                  label="Select Role"
                  size="small"
                  fullWidth
                  value={selectedRole?._id ?? ''}
                  onChange={(e) => handleSelectRole(e.target.value)}
                >
                  {roles.map((role) => (
                    <MenuItem key={role._id} value={role._id}>
                      {role.name} ({role.userCount} users •{' '}
                      {role.isSuperAdmin
                        ? 'All perms'
                        : `${role.permissionCount} perms`}
                      ){!role.isActive ? ' [Inactive]' : ''}
                    </MenuItem>
                  ))}
                </TextField>
              </div>

              {selectedRole && (
                <div className="flex flex-wrap items-center gap-2">
                  <Chip label={selectedRole.code} size="small" variant="outlined" />
                  {selectedRole.isSystem && (
                    <Chip label="System" size="small" color="primary" variant="outlined" />
                  )}
                  {!selectedRole.isActive && (
                    <Chip label="Inactive" size="small" color="default" />
                  )}
                  <Chip
                    label={`${selectedCount} / ${totalPossiblePermissions} selected`}
                    size="small"
                    color="success"
                    variant="outlined"
                  />
                </div>
              )}
            </div>

            {selectedRole && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Tooltip title="View Assigned Users">
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<Users className="h-3.5 w-3.5" />}
                    onClick={openUsersModal}
                    sx={{ textTransform: 'none' }}
                  >
                    Users ({selectedRole.userCount})
                  </Button>
                </Tooltip>

                {can('ROLE', 'CREATE') && (
                  <Tooltip title="Duplicate Role">
                    <IconButton
                      size="small"
                      onClick={() => setRoleDialogMode('duplicate')}
                    >
                      <Copy className="h-4 w-4" />
                    </IconButton>
                  </Tooltip>
                )}

                {can('ROLE', 'EDIT') && (
                  <Tooltip title="Edit Role Details">
                    <IconButton
                      size="small"
                      onClick={() => setRoleDialogMode('edit')}
                    >
                      <Edit3 className="h-4 w-4" />
                    </IconButton>
                  </Tooltip>
                )}

                {can('ROLE', 'DELETE') && !selectedRole.isSystem && (
                  <Tooltip title="Delete Custom Role">
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => setDeleteTarget(selectedRole)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </Tooltip>
                )}
              </div>
            )}
          </div>

          {selectedRole && (
            <>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-4 w-4 text-blue-600" />
                <span>
                  {selectedRole.description || 'No description provided'}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full max-w-xs">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={moduleSearch}
                    onChange={(e) => setModuleSearch(e.target.value)}
                    placeholder="Search modules by name..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                {canEditRole && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<CheckSquare className="h-3.5 w-3.5" />}
                      onClick={() => handleSelectAllVisible(true)}
                      sx={{ textTransform: 'none' }}
                    >
                      Select All
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<Square className="h-3.5 w-3.5" />}
                      onClick={() => handleSelectAllVisible(false)}
                      sx={{ textTransform: 'none' }}
                    >
                      Deselect All
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      startIcon={<RotateCcw className="h-3.5 w-3.5" />}
                      onClick={handleResetPermissions}
                      sx={{ textTransform: 'none' }}
                    >
                      Reset
                    </Button>
                    {hasUnsavedChanges && (
                      <Button
                        size="small"
                        variant="text"
                        color="inherit"
                        startIcon={<X className="h-3.5 w-3.5" />}
                        onClick={handleCancelChanges}
                        sx={{ textTransform: 'none' }}
                      >
                        Cancel
                      </Button>
                    )}
                    <Button
                      size="small"
                      variant="contained"
                      disabled={!hasUnsavedChanges || saving}
                      startIcon={<Save className="h-3.5 w-3.5" />}
                      onClick={handleSavePermissions}
                      sx={{ textTransform: 'none' }}
                    >
                      {saving ? 'Saving...' : 'Save Permissions'}
                    </Button>
                  </div>
                )}
              </div>

              {selectedRole.isSuperAdmin && (
                <Alert severity="info">
                  Super Admin has unrestricted access to all modules and actions and cannot be restricted.
                </Alert>
              )}

              <div className="space-y-6">
                {groupedModules.map(([category, catModules]) => (
                  <div key={category} className="space-y-3">
                    <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                      {category}
                    </h3>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {catModules.map((mod) => {
                        const modPerms = draftPermissions[mod.code] ?? {};
                        const enabledCount = selectedRole.isSuperAdmin
                          ? mod.supportedActions.length
                          : mod.supportedActions.filter((a) => Boolean(modPerms[a])).length;
                        const allChecked =
                          selectedRole.isSuperAdmin ||
                          (mod.supportedActions.length > 0 &&
                            enabledCount === mod.supportedActions.length);
                        const indeterminate =
                          !allChecked && enabledCount > 0;

                        return (
                          <div
                            key={mod._id}
                            className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/30"
                          >
                            <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-700/70">
                              <FormControlLabel
                                control={
                                  <Checkbox
                                    size="small"
                                    checked={allChecked}
                                    indeterminate={indeterminate}
                                    disabled={!canEditRole}
                                    onChange={() => toggleModuleAll(mod)}
                                  />
                                }
                                label={
                                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                                    {mod.name}
                                  </span>
                                }
                              />
                              <span className="text-[11px] font-medium text-slate-500">
                                {enabledCount}/{mod.supportedActions.length}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 sm:grid-cols-3">
                              {mod.supportedActions.map((act) => (
                                <FormControlLabel
                                  key={act}
                                  control={
                                    <Checkbox
                                      size="small"
                                      checked={
                                        selectedRole.isSuperAdmin ||
                                        Boolean(modPerms[act])
                                      }
                                      disabled={!canEditRole}
                                      onChange={() => toggleAction(mod.code, act)}
                                    />
                                  }
                                  label={
                                    <span className="text-xs text-slate-700 capitalize dark:text-slate-300">
                                      {act === 'VIEW_OWN'
                                        ? 'Own View'
                                        : act === 'VIEW_ALL'
                                          ? 'All View'
                                          : act.replace(/_/g, ' ').toLowerCase()}
                                    </span>
                                  }
                                />
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <RoleFormDialog
          open={roleDialogMode !== null}
          mode={roleDialogMode ?? 'create'}
          initialName={
            roleDialogMode === 'duplicate' && selectedRole
              ? `${selectedRole.name} Copy`
              : roleDialogMode === 'edit' && selectedRole
              ? selectedRole.name
              : ''
          }
          initialCode={
            roleDialogMode === 'duplicate' && selectedRole
              ? `${selectedRole.code}_COPY`
              : ''
          }
          initialDescription={
            roleDialogMode !== 'create' && selectedRole
              ? selectedRole.description || ''
              : ''
          }
          initialActive={selectedRole?.isActive ?? true}
          isSuperAdmin={selectedRole?.isSuperAdmin ?? false}
          onClose={() => setRoleDialogMode(null)}
          onSubmit={handleRoleDialogSubmit}
        />

        <RoleUsersDialog
          open={usersOpen}
          roleName={selectedRole?.name}
          users={assignedUsers}
          loading={loadingUsers}
          onClose={() => setUsersOpen(false)}
        />

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete Custom Role"
          description={`Are you sure you want to delete "${deleteTarget?.name}"? This action cannot be undone.`}
          confirmLabel="Delete Role"
          confirmColor="error"
          onConfirm={handleDeleteRole}
          onCancel={() => setDeleteTarget(null)}
        />

        <ConfirmDialog
          open={Boolean(pendingRoleSwitch)}
          title="Unsaved Permission Changes"
          description="You have unsaved permission changes. Switching roles will discard your changes."
          confirmLabel="Discard & Switch"
          confirmColor="warning"
          onConfirm={confirmRoleSwitch}
          onCancel={() => setPendingRoleSwitch(null)}
        />
      </div>
    </PermissionGuard>
  );
}
