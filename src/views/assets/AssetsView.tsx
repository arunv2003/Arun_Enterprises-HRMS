'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Autocomplete from '@mui/material/Autocomplete';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Pagination from '@mui/material/Pagination';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import {
  CheckCircle2,
  Download,
  Eye,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/LoadingSkeleton';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import { useUIStore } from '@/store/ui.store';

type AssetCategory =
  | 'LAPTOP'
  | 'DESKTOP'
  | 'MOBILE'
  | 'MONITOR'
  | 'ACCESSORY'
  | 'SOFTWARE_LICENSE'
  | 'FURNITURE'
  | 'VEHICLE'
  | 'OTHER';
type AssetCondition = 'NEW' | 'GOOD' | 'FAIR' | 'DAMAGED';
type AssetStatus = 'AVAILABLE' | 'ASSIGNED' | 'MAINTENANCE' | 'RETIRED';

interface AssetHistoryRow {
  action: 'CREATED' | 'ASSIGNED' | 'RETURNED' | 'MAINTENANCE' | 'RETIRED';
  employee?: { firstName: string; lastName: string; employeeCode: string };
  date: string;
  notes?: string;
}

interface AssetRow {
  _id: string;
  assetTag: string;
  name: string;
  category: AssetCategory;
  brand?: string;
  modelName?: string;
  serialNumber?: string;
  purchaseDate?: string;
  purchaseCost?: number;
  warrantyExpiry?: string;
  condition: AssetCondition;
  status: AssetStatus;
  assignedTo?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    department?: { name: string };
  };
  assignedAt?: string;
  branch?: { _id: string; name: string; code: string; city: string };
  notes?: string;
  history: AssetHistoryRow[];
}

interface EmployeeOption {
  _id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
}

interface BranchOption {
  _id: string;
  name: string;
  code: string;
  city: string;
}

interface Capabilities {
  canViewAll: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canAssign: boolean;
  canExport: boolean;
}

const CATEGORY_OPTIONS: Array<{ value: AssetCategory; label: string }> = [
  { value: 'LAPTOP', label: 'Laptop' },
  { value: 'DESKTOP', label: 'Desktop' },
  { value: 'MOBILE', label: 'Mobile / Tablet' },
  { value: 'MONITOR', label: 'Monitor' },
  { value: 'ACCESSORY', label: 'Accessory' },
  { value: 'SOFTWARE_LICENSE', label: 'Software License' },
  { value: 'FURNITURE', label: 'Furniture' },
  { value: 'VEHICLE', label: 'Vehicle' },
  { value: 'OTHER', label: 'Other' },
];

const STATUS_COLOR: Record<AssetStatus, 'success' | 'info' | 'warning' | 'default'> = {
  AVAILABLE: 'success',
  ASSIGNED: 'info',
  MAINTENANCE: 'warning',
  RETIRED: 'default',
};

function formatCurrency(amount?: number): string {
  if (amount === undefined || amount === null) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const EMPTY_FORM = {
  assetTag: '',
  name: '',
  category: 'LAPTOP' as AssetCategory,
  brand: '',
  modelName: '',
  serialNumber: '',
  purchaseDate: '',
  purchaseCost: '',
  warrantyExpiry: '',
  condition: 'GOOD' as AssetCondition,
  branch: '',
  assignedTo: '',
  notes: '',
};

export function AssetsView() {
  const addToast = useUIStore((s) => s.addToast);

  const [items, setItems] = useState<AssetRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({
    total: 0,
    available: 0,
    assigned: 0,
    maintenance: 0,
    totalValue: 0,
  });
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [caps, setCaps] = useState<Capabilities>({
    canViewAll: false,
    canCreate: false,
    canEdit: false,
    canDelete: false,
    canAssign: false,
    canExport: false,
  });

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [assignedFilter, setAssignedFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AssetRow | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [detailTarget, setDetailTarget] = useState<AssetRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AssetRow | null>(null);

  const [actionDialog, setActionDialog] = useState<{
    row: AssetRow;
    action: 'ASSIGN' | 'RETURN' | 'MAINTENANCE' | 'MAKE_AVAILABLE';
  } | null>(null);
  const [actionEmpId, setActionEmpId] = useState('');
  const [actionCondition, setActionCondition] = useState<AssetCondition>('GOOD');
  const [actionNotes, setActionNotes] = useState('');
  const [actionSubmitting, setActionSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '15',
      });
      if (search.trim()) qs.set('search', search.trim());
      if (categoryFilter) qs.set('category', categoryFilter);
      if (statusFilter) qs.set('status', statusFilter);
      if (assignedFilter) qs.set('assignedTo', assignedFilter);

      const res = await fetch(`/api/assets?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setItems(json.data.items ?? []);
        if (json.data.summary) setSummary(json.data.summary);
        if (json.data.options) {
          setEmployees(json.data.options.employees ?? []);
          setBranches(json.data.options.branches ?? []);
        }
        if (json.data.capabilities) setCaps(json.data.capabilities);
        setTotalPages(json.data.meta?.totalPages ?? 1);
      } else {
        addToast(json.error?.message || 'Failed to load assets', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, categoryFilter, statusFilter, assignedFilter, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (row: AssetRow) => {
    setEditing(row);
    setForm({
      assetTag: row.assetTag,
      name: row.name,
      category: row.category,
      brand: row.brand ?? '',
      modelName: row.modelName ?? '',
      serialNumber: row.serialNumber ?? '',
      purchaseDate: row.purchaseDate ? row.purchaseDate.slice(0, 10) : '',
      purchaseCost: row.purchaseCost !== undefined ? String(row.purchaseCost) : '',
      warrantyExpiry: row.warrantyExpiry ? row.warrantyExpiry.slice(0, 10) : '',
      condition: row.condition,
      branch: row.branch?._id ?? '',
      assignedTo: row.assignedTo?._id ?? '',
      notes: row.notes ?? '',
    });
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...(editing ? {} : { assetTag: form.assetTag }),
        name: form.name,
        category: form.category,
        brand: form.brand || undefined,
        modelName: form.modelName || undefined,
        serialNumber: form.serialNumber || undefined,
        purchaseDate: form.purchaseDate || undefined,
        purchaseCost: form.purchaseCost ? Number(form.purchaseCost) : undefined,
        warrantyExpiry: form.warrantyExpiry || undefined,
        condition: form.condition,
        branch: form.branch || undefined,
        ...(editing ? {} : { assignedTo: form.assignedTo || undefined }),
        notes: form.notes || undefined,
      };
      const url = editing ? `/api/assets/${editing._id}` : '/api/assets';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to save asset', 'error');
        return;
      }
      addToast(editing ? 'Asset updated' : 'Asset added to inventory', 'success');
      setDialogOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const openActionModal = (
    row: AssetRow,
    action: 'ASSIGN' | 'RETURN' | 'MAINTENANCE' | 'MAKE_AVAILABLE'
  ) => {
    setActionDialog({ row, action });
    setActionEmpId('');
    setActionCondition(row.condition);
    setActionNotes('');
  };

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionDialog) return;
    if (actionDialog.action === 'ASSIGN' && !actionEmpId) {
      addToast('Please select an employee', 'warning');
      return;
    }
    setActionSubmitting(true);
    try {
      const res = await fetch(`/api/assets/${actionDialog.row._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: actionDialog.action,
          employeeId: actionDialog.action === 'ASSIGN' ? actionEmpId : undefined,
          condition: actionCondition,
          notes: actionNotes || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to update asset', 'error');
        return;
      }
      addToast('Asset updated successfully', 'success');
      setActionDialog(null);
      await loadData();
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/assets/${deleteTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to delete asset', 'error');
        return;
      }
      addToast('Asset deleted', 'success');
      setDeleteTarget(null);
      await loadData();
    } catch {
      addToast('Network error deleting asset', 'error');
    }
  };

  const exportCsv = () => {
    const header = [
      'Asset Tag',
      'Name',
      'Category',
      'Brand',
      'Model',
      'Serial Number',
      'Condition',
      'Status',
      'Assigned To',
      'Purchase Cost (INR)',
    ];
    const rows = items.map((a) => [
      a.assetTag,
      a.name,
      a.category,
      a.brand ?? '',
      a.modelName ?? '',
      a.serialNumber ?? '',
      a.condition,
      a.status,
      a.assignedTo
        ? `${a.assignedTo.firstName} ${a.assignedTo.lastName} (${a.assignedTo.employeeCode})`
        : '',
      a.purchaseCost ?? '',
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `assets-page-${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PermissionGuard moduleCode="ASSET" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Asset Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {caps.canViewAll
                ? 'Company hardware/software inventory, employee allocation, and return tracking'
                : 'View company assets currently assigned to you'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {caps.canExport && items.length > 0 && (
              <Button
                size="small"
                variant="outlined"
                startIcon={<Download className="h-4 w-4" />}
                onClick={exportCsv}
                sx={{ textTransform: 'none' }}
              >
                Export CSV
              </Button>
            )}
            {caps.canCreate && (
              <Button
                size="small"
                variant="contained"
                startIcon={<Plus className="h-4 w-4" />}
                onClick={openCreate}
                sx={{ textTransform: 'none' }}
              >
                Add Asset
              </Button>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Total Assets</p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              {summary.total}{' '}
              <span className="text-xs font-normal text-slate-500">
                ({formatCurrency(summary.totalValue)})
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Available</p>
            <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
              {summary.available}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Assigned</p>
            <p className="mt-1 text-lg font-bold text-blue-600 dark:text-blue-400">
              {summary.assigned}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">In Maintenance</p>
            <p className="mt-1 text-lg font-bold text-amber-600 dark:text-amber-400">
              {summary.maintenance}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <TextField
            label="Search tag / name / serial"
            size="small"
            sx={{ minWidth: 220 }}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <TextField
            select
            label="Category"
            size="small"
            sx={{ minWidth: 160 }}
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
          >
            <MenuItem value="">All Categories</MenuItem>
            {CATEGORY_OPTIONS.map((c) => (
              <MenuItem key={c.value} value={c.value}>
                {c.label}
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
            <MenuItem value="AVAILABLE">Available</MenuItem>
            <MenuItem value="ASSIGNED">Assigned</MenuItem>
            <MenuItem value="MAINTENANCE">Maintenance</MenuItem>
            <MenuItem value="RETIRED">Retired</MenuItem>
          </TextField>
          {caps.canViewAll && (
            <Autocomplete
              size="small"
              sx={{ minWidth: 230 }}
              options={employees}
              value={employees.find((e) => e._id === assignedFilter) ?? null}
              onChange={(_, val) => {
                setAssignedFilter(val?._id ?? '');
                setPage(1);
              }}
              getOptionLabel={(opt) =>
                `${opt.firstName} ${opt.lastName} (${opt.employeeCode})`
              }
              isOptionEqualToValue={(opt, val) => opt._id === val._id}
              renderInput={(params) => (
                <TextField {...params} label="Assigned To" placeholder="All Employees" />
              )}
            />
          )}
        </div>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No assets found"
            description={
              caps.canCreate
                ? 'Click "Add Asset" to register hardware or software into inventory.'
                : 'No assets match your current filters.'
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Asset</th>
                  <th className="px-4 py-3">Category / Serial</th>
                  <th className="px-4 py-3">Assigned To</th>
                  <th className="px-4 py-3">Condition / Value</th>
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
                      <div className="font-medium text-slate-900 dark:text-white">
                        {row.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {row.assetTag}
                        {row.brand ? ` • ${row.brand}` : ''}
                        {row.modelName ? ` ${row.modelName}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      <div>{row.category.replace(/_/g, ' ')}</div>
                      <div className="text-slate-500">
                        SN: {row.serialNumber || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {row.assignedTo ? (
                        <div>
                          <div className="font-medium text-slate-900 dark:text-white">
                            {row.assignedTo.firstName} {row.assignedTo.lastName} (
                            {row.assignedTo.employeeCode})
                          </div>
                          <div className="text-slate-500">
                            Since {formatDate(row.assignedAt)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      <div>{row.condition}</div>
                      <div className="text-slate-500">
                        {formatCurrency(row.purchaseCost)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Chip
                        label={row.status}
                        size="small"
                        color={STATUS_COLOR[row.status]}
                        variant="outlined"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Tooltip title="View Details & History">
                          <IconButton size="small" onClick={() => setDetailTarget(row)}>
                            <Eye className="h-4 w-4" />
                          </IconButton>
                        </Tooltip>
                        {caps.canAssign && row.status === 'AVAILABLE' && (
                          <Tooltip title="Assign to Employee">
                            <IconButton
                              size="small"
                              color="primary"
                              onClick={() => openActionModal(row, 'ASSIGN')}
                            >
                              <UserPlus className="h-4 w-4" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {caps.canAssign && row.status === 'ASSIGNED' && (
                          <Tooltip title="Return Asset">
                            <IconButton
                              size="small"
                              color="info"
                              onClick={() => openActionModal(row, 'RETURN')}
                            >
                              <RotateCcw className="h-4 w-4" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {caps.canAssign &&
                          (row.status === 'AVAILABLE' || row.status === 'ASSIGNED') && (
                            <Tooltip title="Send to Maintenance">
                              <IconButton
                                size="small"
                                color="warning"
                                onClick={() => openActionModal(row, 'MAINTENANCE')}
                              >
                                <Wrench className="h-4 w-4" />
                              </IconButton>
                            </Tooltip>
                          )}
                        {caps.canAssign && row.status === 'MAINTENANCE' && (
                          <Tooltip title="Mark Available">
                            <IconButton
                              size="small"
                              color="success"
                              onClick={() => openActionModal(row, 'MAKE_AVAILABLE')}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {caps.canEdit && (
                          <Tooltip title="Edit Asset">
                            <IconButton size="small" onClick={() => openEdit(row)}>
                              <Pencil className="h-4 w-4" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {caps.canDelete && (
                          <Tooltip title="Delete Asset">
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
              onChange={(_, val) => setPage(val)}
              size="small"
              color="primary"
            />
          </div>
        )}

        {/* Create / Edit Asset Dialog */}
        <Dialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          maxWidth="md"
          fullWidth
        >
          <form onSubmit={handleSave}>
            <DialogTitle>{editing ? 'Edit Asset' : 'Add New Asset'}</DialogTitle>
            <DialogContent dividers>
              <div className="flex flex-col gap-4 pt-1">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <TextField
                    label="Asset Tag"
                    required
                    fullWidth
                    disabled={Boolean(editing)}
                    size="small"
                    value={form.assetTag}
                    onChange={(e) => setForm({ ...form, assetTag: e.target.value })}
                  />
                  <TextField
                    label="Asset Name"
                    required
                    fullWidth
                    size="small"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                  <TextField
                    select
                    label="Category"
                    fullWidth
                    size="small"
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as AssetCategory })
                    }
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <MenuItem key={c.value} value={c.value}>
                        {c.label}
                      </MenuItem>
                    ))}
                  </TextField>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <TextField
                    label="Brand"
                    fullWidth
                    size="small"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  />
                  <TextField
                    label="Model"
                    fullWidth
                    size="small"
                    value={form.modelName}
                    onChange={(e) => setForm({ ...form, modelName: e.target.value })}
                  />
                  <TextField
                    label="Serial Number"
                    fullWidth
                    size="small"
                    value={form.serialNumber}
                    onChange={(e) => setForm({ ...form, serialNumber: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <TextField
                    label="Purchase Date"
                    type="date"
                    fullWidth
                    size="small"
                    slotProps={{ inputLabel: { shrink: true } }}
                    value={form.purchaseDate}
                    onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                  />
                  <TextField
                    label="Purchase Cost (INR)"
                    type="number"
                    fullWidth
                    size="small"
                    slotProps={{ htmlInput: { min: 0 } }}
                    value={form.purchaseCost}
                    onChange={(e) => setForm({ ...form, purchaseCost: e.target.value })}
                  />
                  <TextField
                    label="Warranty Expiry"
                    type="date"
                    fullWidth
                    size="small"
                    slotProps={{ inputLabel: { shrink: true } }}
                    value={form.warrantyExpiry}
                    onChange={(e) => setForm({ ...form, warrantyExpiry: e.target.value })}
                  />
                  <TextField
                    select
                    label="Condition"
                    fullWidth
                    size="small"
                    value={form.condition}
                    onChange={(e) =>
                      setForm({ ...form, condition: e.target.value as AssetCondition })
                    }
                  >
                    <MenuItem value="NEW">New</MenuItem>
                    <MenuItem value="GOOD">Good</MenuItem>
                    <MenuItem value="FAIR">Fair</MenuItem>
                    <MenuItem value="DAMAGED">Damaged</MenuItem>
                  </TextField>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    select
                    label="Branch"
                    fullWidth
                    size="small"
                    value={form.branch}
                    onChange={(e) => setForm({ ...form, branch: e.target.value })}
                  >
                    <MenuItem value="">Head Office / Any</MenuItem>
                    {branches.map((b) => (
                      <MenuItem key={b._id} value={b._id}>
                        {b.name} ({b.city})
                      </MenuItem>
                    ))}
                  </TextField>
                  {!editing && (
                    <Autocomplete
                      size="small"
                      options={employees}
                      value={employees.find((e) => e._id === form.assignedTo) ?? null}
                      onChange={(_, val) =>
                        setForm({ ...form, assignedTo: val?._id ?? '' })
                      }
                      getOptionLabel={(opt) =>
                        `${opt.firstName} ${opt.lastName} (${opt.employeeCode})`
                      }
                      isOptionEqualToValue={(opt, val) => opt._id === val._id}
                      renderInput={(params) => (
                        <TextField {...params} label="Assign to Employee (Optional)" />
                      )}
                    />
                  )}
                </div>

                <TextField
                  label="Notes"
                  fullWidth
                  multiline
                  rows={2}
                  size="small"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={saving}>
                {saving ? 'Saving...' : 'Save Asset'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        {/* Assign / Return / Maintenance Dialog */}
        <Dialog
          open={Boolean(actionDialog)}
          onClose={() => setActionDialog(null)}
          maxWidth="xs"
          fullWidth
        >
          <form onSubmit={handleActionSubmit}>
            <DialogTitle>
              {actionDialog?.action === 'ASSIGN'
                ? 'Assign Asset'
                : actionDialog?.action === 'RETURN'
                  ? 'Return Asset'
                  : actionDialog?.action === 'MAINTENANCE'
                    ? 'Send to Maintenance'
                    : 'Mark Asset Available'}
            </DialogTitle>
            <DialogContent dividers>
              <div className="flex flex-col gap-4 pt-1">
                <p className="text-xs text-slate-500">
                  {actionDialog?.row.name} ({actionDialog?.row.assetTag})
                </p>
                {actionDialog?.action === 'ASSIGN' ? (
                  <Autocomplete
                    size="small"
                    options={employees}
                    value={employees.find((e) => e._id === actionEmpId) ?? null}
                    onChange={(_, val) => setActionEmpId(val?._id ?? '')}
                    getOptionLabel={(opt) =>
                      `${opt.firstName} ${opt.lastName} (${opt.employeeCode})`
                    }
                    isOptionEqualToValue={(opt, val) => opt._id === val._id}
                    renderInput={(params) => (
                      <TextField {...params} label="Select Employee" required />
                    )}
                  />
                ) : (
                  <TextField
                    select
                    label="Condition"
                    fullWidth
                    size="small"
                    value={actionCondition}
                    onChange={(e) =>
                      setActionCondition(e.target.value as AssetCondition)
                    }
                  >
                    <MenuItem value="NEW">New</MenuItem>
                    <MenuItem value="GOOD">Good</MenuItem>
                    <MenuItem value="FAIR">Fair</MenuItem>
                    <MenuItem value="DAMAGED">Damaged</MenuItem>
                  </TextField>
                )}
                <TextField
                  label="Notes (Optional)"
                  fullWidth
                  size="small"
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                />
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setActionDialog(null)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={actionSubmitting}>
                {actionSubmitting ? 'Updating...' : 'Confirm'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        {/* Asset Details & History Modal */}
        <Dialog
          open={Boolean(detailTarget)}
          onClose={() => setDetailTarget(null)}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle className="flex items-center justify-between gap-2">
            <span>Asset Details &amp; History</span>
            {detailTarget && (
              <Chip
                label={detailTarget.status}
                size="small"
                color={STATUS_COLOR[detailTarget.status]}
                variant="outlined"
              />
            )}
          </DialogTitle>
          {detailTarget && (
            <DialogContent dividers className="space-y-4 text-sm">
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="font-semibold text-slate-900 dark:text-white">
                  {detailTarget.name} ({detailTarget.assetTag})
                </p>
                <p className="text-xs text-slate-500">
                  {detailTarget.category} • {detailTarget.brand || '—'}{' '}
                  {detailTarget.modelName || ''} • SN: {detailTarget.serialNumber || '—'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500">Purchase Cost</span>
                  <p className="font-semibold">
                    {formatCurrency(detailTarget.purchaseCost)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Warranty Expiry</span>
                  <p>{formatDate(detailTarget.warrantyExpiry)}</p>
                </div>
                <div>
                  <span className="text-slate-500">Condition</span>
                  <p>{detailTarget.condition}</p>
                </div>
                <div>
                  <span className="text-slate-500">Assigned To</span>
                  <p>
                    {detailTarget.assignedTo
                      ? `${detailTarget.assignedTo.firstName} ${detailTarget.assignedTo.lastName}`
                      : 'Unassigned'}
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Allocation &amp; Maintenance History
                </p>
                {detailTarget.history.length === 0 ? (
                  <p className="text-xs text-slate-400">No history recorded.</p>
                ) : (
                  <div className="space-y-1.5">
                    {[...detailTarget.history].reverse().map((h, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between rounded border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700"
                      >
                        <div>
                          <span className="font-semibold">{h.action}</span>
                          {h.employee && (
                            <span className="ml-1.5 text-slate-600 dark:text-slate-300">
                              — {h.employee.firstName} {h.employee.lastName}
                            </span>
                          )}
                          {h.notes && (
                            <span className="ml-1.5 text-slate-500">({h.notes})</span>
                          )}
                        </div>
                        <span className="text-slate-400">{formatDate(h.date)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </DialogContent>
          )}
          <DialogActions>
            <Button onClick={() => setDetailTarget(null)}>Close</Button>
          </DialogActions>
        </Dialog>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete Asset"
          description={
            deleteTarget
              ? `Delete "${deleteTarget.name}" (${deleteTarget.assetTag})?`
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
