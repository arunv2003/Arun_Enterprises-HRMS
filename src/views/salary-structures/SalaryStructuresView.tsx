'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/LoadingSkeleton';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

interface SalaryStructureRow {
  _id: string;
  name: string;
  code: string;
  description?: string;
  basicPercent: number;
  hraPercent: number;
  allowancesPercent: number;
  pfApplicable: boolean;
  esiApplicable: boolean;
  ptApplicable: boolean;
  tdsApplicable: boolean;
  lateDeductionEnabled?: boolean;
  lateGraceCount?: number;
  lateEveryN?: number;
  latePenaltyDays?: number;
  halfDayWeight?: number;
  paidHolidayEnabled?: boolean;
  paidWeekOffEnabled?: boolean;
  sandwichRuleEnabled?: boolean;
  isActive: boolean;
}

const EMPTY_FORM = {
  name: '',
  code: '',
  description: '',
  basicPercent: 50,
  hraPercent: 25,
  allowancesPercent: 25,
  pfApplicable: true,
  esiApplicable: true,
  ptApplicable: true,
  tdsApplicable: true,
  lateDeductionEnabled: true,
  lateGraceCount: 3,
  lateEveryN: 3,
  latePenaltyDays: 0.5,
  halfDayWeight: 0.5,
  paidHolidayEnabled: true,
  paidWeekOffEnabled: true,
  sandwichRuleEnabled: false,
  isActive: true,
};

export function SalaryStructuresView() {
  const can = useAuthStore((s) => s.can);
  const addToast = useUIStore((s) => s.addToast);

  const [items, setItems] = useState<SalaryStructureRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SalaryStructureRow | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SalaryStructureRow | null>(null);

  const canCreate = can('SALARY_STRUCTURE', 'CREATE');
  const canEdit = can('SALARY_STRUCTURE', 'EDIT');
  const canDelete = can('SALARY_STRUCTURE', 'DELETE');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/salary-structures', {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setItems(json.data.items ?? []);
      } else {
        addToast(json.error?.message || 'Failed to load salary structures', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (row: SalaryStructureRow) => {
    setEditing(row);
    setForm({
      name: row.name,
      code: row.code,
      description: row.description ?? '',
      basicPercent: row.basicPercent,
      hraPercent: row.hraPercent,
      allowancesPercent: row.allowancesPercent,
      pfApplicable: row.pfApplicable,
      esiApplicable: row.esiApplicable,
      ptApplicable: row.ptApplicable,
      tdsApplicable: row.tdsApplicable,
      lateDeductionEnabled: row.lateDeductionEnabled ?? true,
      lateGraceCount: row.lateGraceCount ?? 3,
      lateEveryN: row.lateEveryN ?? 3,
      latePenaltyDays: row.latePenaltyDays ?? 0.5,
      halfDayWeight: row.halfDayWeight ?? 0.5,
      paidHolidayEnabled: row.paidHolidayEnabled ?? true,
      paidWeekOffEnabled: row.paidWeekOffEnabled ?? true,
      sandwichRuleEnabled: row.sandwichRuleEnabled ?? false,
      isActive: row.isActive,
    });
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing
        ? `/api/salary-structures/${editing._id}`
        : '/api/salary-structures';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to save salary structure', 'error');
        return;
      }
      addToast(
        editing ? 'Salary structure updated' : 'Salary structure created',
        'success'
      );
      setDialogOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/salary-structures/${deleteTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to delete salary structure', 'error');
        return;
      }
      addToast('Salary structure deleted', 'success');
      setDeleteTarget(null);
      await loadData();
    } catch {
      addToast('Network error deleting salary structure', 'error');
    }
  };

  return (
    <PermissionGuard moduleCode="SALARY_STRUCTURE" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Salary Structure
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure Basic, HRA, Allowances, and statutory deduction applicability templates
            </p>
          </div>
          {canCreate && (
            <Button
              size="small"
              variant="contained"
              startIcon={<Plus className="h-4 w-4" />}
              onClick={openCreate}
              sx={{ textTransform: 'none' }}
            >
              Add Salary Structure
            </Button>
          )}
        </div>

        {loading ? (
          <TableSkeleton rows={4} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No salary structures configured"
            description="Create reusable CTC templates for Basic, HRA, Allowances, and statutory rules."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Split (Basic / HRA / Allow.)</th>
                  <th className="px-4 py-3">Statutory</th>
                  <th className="px-4 py-3">Attendance Rules</th>
                  <th className="px-4 py-3">Status</th>
                  {(canEdit || canDelete) && (
                    <th className="px-4 py-3 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((row) => (
                  <tr key={row._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      {row.name}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {row.code}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {row.basicPercent}% / {row.hraPercent}% / {row.allowancesPercent}%
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {row.pfApplicable && <Chip label="PF" size="small" variant="outlined" />}
                        {row.esiApplicable && <Chip label="ESI" size="small" variant="outlined" />}
                        {row.ptApplicable && <Chip label="PT" size="small" variant="outlined" />}
                        {row.tdsApplicable && <Chip label="TDS" size="small" variant="outlined" />}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      <div className="space-y-0.5">
                        <div>
                          Late:{' '}
                          {(row.lateDeductionEnabled ?? true)
                            ? `>${row.lateGraceCount ?? 3} (every ${row.lateEveryN ?? 3} = ${row.latePenaltyDays ?? 0.5}d)`
                            : 'Off'}
                        </div>
                        <div>
                          Half-day: {row.halfDayWeight ?? 0.5}d •{' '}
                          {(row.paidHolidayEnabled ?? true) ? 'Paid Hol' : 'Unpaid Hol'} •{' '}
                          {(row.paidWeekOffEnabled ?? true) ? 'Paid WO' : 'Unpaid WO'}
                          {row.sandwichRuleEnabled ? ' • Sandwich' : ''}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Chip
                        label={row.isActive ? 'Active' : 'Inactive'}
                        size="small"
                        color={row.isActive ? 'success' : 'default'}
                        variant="outlined"
                      />
                    </td>
                    {(canEdit || canDelete) && (
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {canEdit && (
                            <Tooltip title="Edit">
                              <IconButton size="small" onClick={() => openEdit(row)}>
                                <Pencil className="h-4 w-4" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {canDelete && (
                            <Tooltip title="Delete">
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
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
          <form onSubmit={handleSave}>
            <DialogTitle className="pb-2">
              {editing ? 'Edit Salary Structure' : 'New Salary Structure'}
            </DialogTitle>
            <DialogContent dividers className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <TextField
                  label="Name"
                  required
                  fullWidth
                  size="small"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
                <TextField
                  label="Code"
                  required
                  fullWidth
                  disabled={Boolean(editing)}
                  size="small"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                />
              </div>
              <TextField
                label="Description"
                fullWidth
                size="small"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Salary Split (Total must equal 100%)
                </p>
                <div className="grid grid-cols-3 gap-3">
                  <TextField
                    label="Basic %"
                    type="number"
                    required
                    fullWidth
                    size="small"
                    value={form.basicPercent}
                    onChange={(e) =>
                      setForm({ ...form, basicPercent: Number(e.target.value) })
                    }
                  />
                  <TextField
                    label="HRA %"
                    type="number"
                    required
                    fullWidth
                    size="small"
                    value={form.hraPercent}
                    onChange={(e) =>
                      setForm({ ...form, hraPercent: Number(e.target.value) })
                    }
                  />
                  <TextField
                    label="Allowances %"
                    type="number"
                    required
                    fullWidth
                    size="small"
                    value={form.allowancesPercent}
                    onChange={(e) =>
                      setForm({ ...form, allowancesPercent: Number(e.target.value) })
                    }
                  />
                </div>
              </div>

              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-700 dark:bg-slate-800/30">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Attendance, Late, Holiday &amp; Weekoff Rules
                </p>
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={form.lateDeductionEnabled}
                        onChange={(e) =>
                          setForm({ ...form, lateDeductionEnabled: e.target.checked })
                        }
                      />
                    }
                    label={<span className="text-sm">Late Deduction</span>}
                  />
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={form.paidHolidayEnabled}
                        onChange={(e) =>
                          setForm({ ...form, paidHolidayEnabled: e.target.checked })
                        }
                      />
                    }
                    label={<span className="text-sm">Paid Holidays</span>}
                  />
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={form.paidWeekOffEnabled}
                        onChange={(e) =>
                          setForm({ ...form, paidWeekOffEnabled: e.target.checked })
                        }
                      />
                    }
                    label={<span className="text-sm">Paid Weekoffs</span>}
                  />
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={form.sandwichRuleEnabled}
                        onChange={(e) =>
                          setForm({ ...form, sandwichRuleEnabled: e.target.checked })
                        }
                      />
                    }
                    label={<span className="text-sm">Sandwich Rule (Weekoff Absent)</span>}
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                  <TextField
                    label="Grace Lates (Free / Month)"
                    type="number"
                    fullWidth
                    size="small"
                    disabled={!form.lateDeductionEnabled}
                    inputProps={{ min: 0, max: 31 }}
                    value={form.lateGraceCount}
                    onChange={(e) =>
                      setForm({ ...form, lateGraceCount: Math.max(0, Number(e.target.value)) })
                    }
                  />
                  <TextField
                    label="Every N Lates (After Grace)"
                    type="number"
                    fullWidth
                    size="small"
                    disabled={!form.lateDeductionEnabled}
                    inputProps={{ min: 1, max: 31 }}
                    value={form.lateEveryN}
                    onChange={(e) =>
                      setForm({ ...form, lateEveryN: Math.max(1, Number(e.target.value)) })
                    }
                  />
                  <TextField
                    label="Late Penalty (LOP Days)"
                    type="number"
                    fullWidth
                    size="small"
                    disabled={!form.lateDeductionEnabled}
                    inputProps={{ min: 0, max: 1, step: 0.25 }}
                    value={form.latePenaltyDays}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        latePenaltyDays: Math.min(1, Math.max(0, Number(e.target.value))),
                      })
                    }
                  />
                  <TextField
                    label="Half-Day Paid Weight"
                    type="number"
                    fullWidth
                    size="small"
                    inputProps={{ min: 0, max: 1, step: 0.25 }}
                    value={form.halfDayWeight}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        halfDayWeight: Math.min(1, Math.max(0, Number(e.target.value))),
                      })
                    }
                  />
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Statutory Applicability &amp; Status
                </p>
                <div className="flex flex-wrap gap-3">
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={form.pfApplicable}
                      onChange={(e) =>
                        setForm({ ...form, pfApplicable: e.target.checked })
                      }
                    />
                  }
                  label="PF"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={form.esiApplicable}
                      onChange={(e) =>
                        setForm({ ...form, esiApplicable: e.target.checked })
                      }
                    />
                  }
                  label="ESI"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={form.ptApplicable}
                      onChange={(e) =>
                        setForm({ ...form, ptApplicable: e.target.checked })
                      }
                    />
                  }
                  label="PT"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={form.tdsApplicable}
                      onChange={(e) =>
                        setForm({ ...form, tdsApplicable: e.target.checked })
                      }
                    />
                  }
                  label="TDS"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={form.isActive}
                      onChange={(e) =>
                        setForm({ ...form, isActive: e.target.checked })
                      }
                    />
                  }
                  label="Active"
                />
                </div>
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={saving}>
                {saving ? 'Saving...' : 'Save'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete Salary Structure"
          description={
            deleteTarget
              ? `Delete salary structure "${deleteTarget.name}" (${deleteTarget.code})?`
              : ''
          }
          confirmLabel="Delete"
          confirmColor="error"
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </PermissionGuard>
  );
}
