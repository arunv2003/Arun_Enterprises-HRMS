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
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/LoadingSkeleton';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import { useUIStore } from '@/store/ui.store';

interface EmployeeOption {
  _id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
}

type ExpenseCategory =
  | 'TRAVEL'
  | 'MEAL'
  | 'ACCOMMODATION'
  | 'OFFICE_SUPPLIES'
  | 'INTERNET_PHONE'
  | 'MEDICAL'
  | 'OTHER';

type ExpenseStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'REIMBURSED';

interface ExpenseRow {
  _id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  currency: string;
  expenseDate: string;
  merchant?: string;
  description?: string;
  receiptUrl?: string;
  status: ExpenseStatus;
  rejectionReason?: string;
  reimbursementRef?: string;
  approvedAt?: string;
  reimbursedAt?: string;
  employee?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    department?: { name: string; code: string };
  };
  approvedBy?: { firstName: string; lastName: string; email: string };
  reimbursedBy?: { firstName: string; lastName: string; email: string };
}

interface ExpenseSummary {
  totalCount: number;
  totalAmount: number;
  pendingAmount: number;
  approvedAmount: number;
  reimbursedAmount: number;
}

interface ExpenseCapabilities {
  canViewAll: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
  canReject: boolean;
  canExport: boolean;
}

const CATEGORY_OPTIONS: Array<{ value: ExpenseCategory; label: string }> = [
  { value: 'TRAVEL', label: 'Travel' },
  { value: 'MEAL', label: 'Meal & Food' },
  { value: 'ACCOMMODATION', label: 'Accommodation' },
  { value: 'OFFICE_SUPPLIES', label: 'Office Supplies' },
  { value: 'INTERNET_PHONE', label: 'Internet & Phone' },
  { value: 'MEDICAL', label: 'Medical' },
  { value: 'OTHER', label: 'Other' },
];

const CATEGORY_LABEL_MAP: Record<ExpenseCategory, string> = {
  TRAVEL: 'Travel',
  MEAL: 'Meal & Food',
  ACCOMMODATION: 'Accommodation',
  OFFICE_SUPPLIES: 'Office Supplies',
  INTERNET_PHONE: 'Internet & Phone',
  MEDICAL: 'Medical',
  OTHER: 'Other',
};

const STATUS_COLOR_MAP: Record<
  ExpenseStatus,
  'warning' | 'info' | 'error' | 'success'
> = {
  PENDING: 'warning',
  APPROVED: 'info',
  REJECTED: 'error',
  REIMBURSED: 'success',
};

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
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
  employeeId: '',
  title: '',
  category: 'TRAVEL' as ExpenseCategory,
  amount: '',
  expenseDate: new Date().toISOString().slice(0, 10),
  merchant: '',
  description: '',
  receiptUrl: '',
};

export function ExpensesView() {
  const addToast = useUIStore((s) => s.addToast);

  const [items, setItems] = useState<ExpenseRow[]>([]);
  const [myEmployeeId, setMyEmployeeId] = useState<string | null>(null);
  const [employeeOptions, setEmployeeOptions] = useState<EmployeeOption[]>([]);
  const [summary, setSummary] = useState<ExpenseSummary>({
    totalCount: 0,
    totalAmount: 0,
    pendingAmount: 0,
    approvedAmount: 0,
    reimbursedAmount: 0,
  });
  const [caps, setCaps] = useState<ExpenseCapabilities>({
    canViewAll: false,
    canCreate: false,
    canEdit: false,
    canDelete: false,
    canApprove: false,
    canReject: false,
    canExport: false,
  });

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseRow | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  const [detailTarget, setDetailTarget] = useState<ExpenseRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRow | null>(null);

  const [actionDialog, setActionDialog] = useState<{
    row: ExpenseRow;
    action: 'REJECT' | 'MARK_REIMBURSED';
  } | null>(null);
  const [actionInput, setActionInput] = useState('');
  const [actionSubmitting, setActionSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '15',
      });
      if (search.trim()) qs.set('search', search.trim());
      if (selectedEmployeeId) qs.set('employeeId', selectedEmployeeId);
      if (categoryFilter) qs.set('category', categoryFilter);
      if (statusFilter) qs.set('status', statusFilter);

      const res = await fetch(`/api/expenses?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setItems(json.data.items ?? []);
        setMyEmployeeId(json.data.myEmployeeId ?? null);
        setEmployeeOptions(json.data.employeeOptions ?? []);
        if (json.data.summary) setSummary(json.data.summary);
        if (json.data.capabilities) setCaps(json.data.capabilities);
        setTotalPages(json.data.meta?.totalPages ?? 1);
      } else {
        addToast(json.error?.message || 'Failed to load expenses', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, selectedEmployeeId, categoryFilter, statusFilter, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      expenseDate: new Date().toISOString().slice(0, 10),
    });
    setDialogOpen(true);
  };

  const openEdit = (row: ExpenseRow) => {
    setEditing(row);
    setForm({
      employeeId: row.employee?._id ?? '',
      title: row.title,
      category: row.category,
      amount: String(row.amount),
      expenseDate: row.expenseDate ? row.expenseDate.slice(0, 10) : '',
      merchant: row.merchant ?? '',
      description: row.description ?? '',
      receiptUrl: row.receiptUrl ?? '',
    });
    setDialogOpen(true);
  };

  const handleReceiptFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      addToast('Receipt file must be 5 MB or smaller', 'warning');
      return;
    }
    setUploadingReceipt(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/expenses/upload', {
        method: 'POST',
        credentials: 'include',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data?.url) {
        addToast(json.error?.message || 'Failed to upload receipt', 'error');
        return;
      }
      setForm((prev) => ({ ...prev, receiptUrl: json.data.url }));
      addToast('Receipt uploaded successfully', 'success');
    } catch {
      addToast('Network error uploading receipt', 'error');
    } finally {
      setUploadingReceipt(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        title: form.title,
        category: form.category,
        amount: Number(form.amount),
        expenseDate: form.expenseDate,
        merchant: form.merchant || undefined,
        description: form.description || undefined,
        receiptUrl: form.receiptUrl || undefined,
      };
      if (!editing && caps.canViewAll && form.employeeId) {
        payload.employeeId = form.employeeId;
      }

      const url = editing ? `/api/expenses/${editing._id}` : '/api/expenses';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to save expense claim', 'error');
        return;
      }
      addToast(
        editing ? 'Expense claim updated' : 'Expense claim submitted',
        'success'
      );
      setDialogOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleWorkflowAction = async (
    row: ExpenseRow,
    action: 'APPROVE' | 'REJECT' | 'MARK_REIMBURSED',
    extra?: { rejectionReason?: string; reimbursementRef?: string }
  ) => {
    setActionSubmitting(true);
    try {
      const res = await fetch(`/api/expenses/${row._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action, ...extra }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to update expense status', 'error');
        return;
      }
      addToast(`Expense ${action.replace(/_/g, ' ').toLowerCase()}`, 'success');
      setActionDialog(null);
      setActionInput('');
      await loadData();
    } catch {
      addToast('Network error updating expense', 'error');
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/expenses/${deleteTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to delete expense claim', 'error');
        return;
      }
      addToast('Expense claim deleted', 'success');
      setDeleteTarget(null);
      await loadData();
    } catch {
      addToast('Network error deleting expense claim', 'error');
    }
  };

  const exportCsv = () => {
    const header = [
      'Date',
      'Employee Code',
      'Employee Name',
      'Title',
      'Category',
      'Merchant',
      'Amount (INR)',
      'Status',
      'Reimbursement Ref',
    ];
    const rows = items.map((r) => [
      formatDate(r.expenseDate),
      r.employee?.employeeCode ?? '',
      r.employee ? `${r.employee.firstName} ${r.employee.lastName}` : '',
      r.title,
      CATEGORY_LABEL_MAP[r.category] ?? r.category,
      r.merchant ?? '',
      r.amount,
      r.status,
      r.reimbursementRef ?? '',
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expenses-page-${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PermissionGuard moduleCode="EXPENSE" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Expense Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {caps.canViewAll
                ? 'Submit, review, approve, and reimburse employee expense claims'
                : 'Submit expense claims, upload receipts, and track reimbursement status'}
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
                New Expense Claim
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Total Claims</p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              {summary.totalCount}{' '}
              <span className="text-xs font-normal text-slate-500">
                ({formatCurrency(summary.totalAmount)})
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Pending Approval</p>
            <p className="mt-1 text-lg font-bold text-amber-600 dark:text-amber-400">
              {formatCurrency(summary.pendingAmount)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Approved (To Pay)</p>
            <p className="mt-1 text-lg font-bold text-blue-600 dark:text-blue-400">
              {formatCurrency(summary.approvedAmount)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Reimbursed</p>
            <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(summary.reimbursedAmount)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <TextField
            label="Search title / merchant"
            size="small"
            sx={{ minWidth: 220 }}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {caps.canViewAll && (
            <Autocomplete
              size="small"
              sx={{ minWidth: 240 }}
              options={employeeOptions}
              value={
                employeeOptions.find((e) => e._id === selectedEmployeeId) ?? null
              }
              onChange={(_, newValue) => {
                setSelectedEmployeeId(newValue?._id ?? '');
                setPage(1);
              }}
              getOptionLabel={(opt) =>
                `${opt.firstName} ${opt.lastName} (${opt.employeeCode})`
              }
              isOptionEqualToValue={(opt, val) => opt._id === val._id}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Employee"
                  placeholder="All Employees"
                />
              )}
            />
          )}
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
            <MenuItem value="PENDING">Pending</MenuItem>
            <MenuItem value="APPROVED">Approved</MenuItem>
            <MenuItem value="REJECTED">Rejected</MenuItem>
            <MenuItem value="REIMBURSED">Reimbursed</MenuItem>
          </TextField>
        </div>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No expense claims found"
            description={
              caps.canCreate
                ? 'Click "New Expense Claim" to submit your first reimbursement request.'
                : 'No expense claims match your current filters.'
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  {caps.canViewAll && <th className="px-4 py-3">Employee</th>}
                  <th className="px-4 py-3">Expense</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((row) => {
                  const isOwner = Boolean(
                    myEmployeeId && row.employee?._id === myEmployeeId
                  );
                  const canEditRow =
                    row.status === 'PENDING' && (caps.canEdit || isOwner);
                  const canDeleteRow =
                    row.status === 'PENDING' && (caps.canDelete || isOwner);

                  return (
                    <tr
                      key={row._id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {formatDate(row.expenseDate)}
                      </td>
                      {caps.canViewAll && (
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                          {row.employee
                            ? `${row.employee.firstName} ${row.employee.lastName} (${row.employee.employeeCode})`
                            : '—'}
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {row.title}
                        </div>
                        {row.merchant && (
                          <div className="text-xs text-slate-500">{row.merchant}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Chip
                          label={CATEGORY_LABEL_MAP[row.category] ?? row.category}
                          size="small"
                          variant="outlined"
                        />
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(row.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <Chip
                          label={row.status}
                          size="small"
                          color={STATUS_COLOR_MAP[row.status]}
                          variant="outlined"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Tooltip title="View Details">
                            <IconButton size="small" onClick={() => setDetailTarget(row)}>
                              <Eye className="h-4 w-4" />
                            </IconButton>
                          </Tooltip>
                          {canEditRow && (
                            <Tooltip title="Edit Claim">
                              <IconButton size="small" onClick={() => openEdit(row)}>
                                <Pencil className="h-4 w-4" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {row.status === 'PENDING' && caps.canApprove && (
                            <Tooltip title="Approve Claim">
                              <IconButton
                                size="small"
                                color="success"
                                onClick={() => handleWorkflowAction(row, 'APPROVE')}
                              >
                                <Check className="h-4 w-4" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {row.status === 'PENDING' &&
                            (caps.canReject || caps.canApprove) && (
                              <Tooltip title="Reject Claim">
                                <IconButton
                                  size="small"
                                  color="warning"
                                  onClick={() => {
                                    setActionInput('');
                                    setActionDialog({ row, action: 'REJECT' });
                                  }}
                                >
                                  <X className="h-4 w-4" />
                                </IconButton>
                              </Tooltip>
                            )}
                          {row.status === 'APPROVED' && caps.canApprove && (
                            <Tooltip title="Mark Reimbursed">
                              <IconButton
                                size="small"
                                color="success"
                                onClick={() => {
                                  setActionInput('');
                                  setActionDialog({
                                    row,
                                    action: 'MARK_REIMBURSED',
                                  });
                                }}
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {canDeleteRow && (
                            <Tooltip title="Delete Claim">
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
                  );
                })}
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

        {/* Create / Edit Expense Dialog */}
        <Dialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          maxWidth="sm"
          fullWidth
        >
          <form onSubmit={handleSave}>
            <DialogTitle>
              {editing ? 'Edit Expense Claim' : 'New Expense Claim'}
            </DialogTitle>
            <DialogContent dividers>
              <div className="flex flex-col gap-4 pt-1">
              {!editing && caps.canViewAll && (
                <Autocomplete
                  size="small"
                  options={employeeOptions}
                  value={
                    employeeOptions.find((e) => e._id === form.employeeId) ?? null
                  }
                  onChange={(_, val) =>
                    setForm({ ...form, employeeId: val?._id ?? '' })
                  }
                  getOptionLabel={(opt) =>
                    `${opt.firstName} ${opt.lastName} (${opt.employeeCode})`
                  }
                  isOptionEqualToValue={(opt, val) => opt._id === val._id}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Employee (Optional — defaults to you)"
                    />
                  )}
                />
              )}

              <TextField
                label="Expense Title"
                required
                fullWidth
                size="small"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <TextField
                  select
                  label="Category"
                  required
                  fullWidth
                  size="small"
                  value={form.category}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      category: e.target.value as ExpenseCategory,
                    })
                  }
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <MenuItem key={c.value} value={c.value}>
                      {c.label}
                    </MenuItem>
                  ))}
                </TextField>

                <TextField
                  label="Amount (INR)"
                  type="number"
                  required
                  fullWidth
                  size="small"
                  slotProps={{ htmlInput: { min: 1, step: 'any' } }}
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <TextField
                  label="Expense Date"
                  type="date"
                  required
                  fullWidth
                  size="small"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={form.expenseDate}
                  onChange={(e) =>
                    setForm({ ...form, expenseDate: e.target.value })
                  }
                />
                <TextField
                  label="Merchant / Vendor"
                  fullWidth
                  size="small"
                  value={form.merchant}
                  onChange={(e) => setForm({ ...form, merchant: e.target.value })}
                />
              </div>

              <TextField
                label="Description / Notes"
                fullWidth
                multiline
                rows={2}
                size="small"
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
              />

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Receipt (Upload image/PDF up to 5MB or paste URL)
                  </span>
                  <Button
                    component="label"
                    size="small"
                    variant="outlined"
                    disabled={uploadingReceipt}
                    startIcon={<Upload className="h-3.5 w-3.5" />}
                    sx={{ textTransform: 'none' }}
                  >
                    {uploadingReceipt ? 'Uploading...' : 'Upload Receipt'}
                    <input
                      type="file"
                      hidden
                      accept="image/*,.pdf"
                      onChange={handleReceiptFile}
                    />
                  </Button>
                </div>
                <TextField
                  label="Receipt URL (Optional)"
                  fullWidth
                  size="small"
                  value={form.receiptUrl}
                  onChange={(e) =>
                    setForm({ ...form, receiptUrl: e.target.value })
                  }
                />
              </div>
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={saving || uploadingReceipt}>
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Submit Claim'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        {/* Expense Details Dialog */}
        <Dialog
          open={Boolean(detailTarget)}
          onClose={() => setDetailTarget(null)}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle className="flex items-center justify-between gap-2">
            <span>Expense Claim Details</span>
            {detailTarget && (
              <Chip
                label={detailTarget.status}
                size="small"
                color={STATUS_COLOR_MAP[detailTarget.status]}
                variant="outlined"
              />
            )}
          </DialogTitle>
          {detailTarget && (
            <DialogContent dividers className="space-y-3 text-sm">
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="text-base font-semibold text-slate-900 dark:text-white">
                  {detailTarget.title}
                </p>
                <p className="text-xs text-slate-500">
                  {CATEGORY_LABEL_MAP[detailTarget.category]} •{' '}
                  {formatDate(detailTarget.expenseDate)}
                  {detailTarget.merchant ? ` • ${detailTarget.merchant}` : ''}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500">Employee</span>
                  <p className="font-medium text-slate-900 dark:text-white">
                    {detailTarget.employee
                      ? `${detailTarget.employee.firstName} ${detailTarget.employee.lastName} (${detailTarget.employee.employeeCode})`
                      : '—'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Claim Amount</span>
                  <p className="text-base font-bold text-slate-900 dark:text-white">
                    {formatCurrency(detailTarget.amount)}
                  </p>
                </div>
              </div>

              {detailTarget.description && (
                <div>
                  <span className="text-xs text-slate-500">Description</span>
                  <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                    {detailTarget.description}
                  </p>
                </div>
              )}

              {detailTarget.rejectionReason && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                  <strong>Rejection Reason:</strong> {detailTarget.rejectionReason}
                </div>
              )}

              {detailTarget.status === 'REIMBURSED' && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <strong>Reimbursed</strong> on {formatDate(detailTarget.reimbursedAt)}
                  {detailTarget.reimbursementRef
                    ? ` • Ref: ${detailTarget.reimbursementRef}`
                    : ''}
                </div>
              )}

              {detailTarget.receiptUrl && (
                <div className="space-y-2">
                  <span className="text-xs text-slate-500">Receipt</span>
                  {(detailTarget.receiptUrl.startsWith('data:image/') ||
                    /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(detailTarget.receiptUrl)) && (
                    <img
                      src={detailTarget.receiptUrl}
                      alt="Expense receipt"
                      className="max-h-64 w-full rounded-lg border border-slate-200 object-contain dark:border-slate-700"
                    />
                  )}
                  <div>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<FileText className="h-4 w-4" />}
                      href={detailTarget.receiptUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      sx={{ textTransform: 'none' }}
                    >
                      Open Receipt
                    </Button>
                  </div>
                </div>
              )}
            </DialogContent>
          )}
          <DialogActions>
            <Button onClick={() => setDetailTarget(null)}>Close</Button>
          </DialogActions>
        </Dialog>

        {/* Reject / Mark Reimbursed Dialog */}
        <Dialog
          open={Boolean(actionDialog)}
          onClose={() => setActionDialog(null)}
          maxWidth="xs"
          fullWidth
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!actionDialog) return;
              if (actionDialog.action === 'REJECT') {
                handleWorkflowAction(actionDialog.row, 'REJECT', {
                  rejectionReason: actionInput || undefined,
                });
              } else {
                handleWorkflowAction(actionDialog.row, 'MARK_REIMBURSED', {
                  reimbursementRef: actionInput || undefined,
                });
              }
            }}
          >
            <DialogTitle>
              {actionDialog?.action === 'REJECT'
                ? 'Reject Expense Claim'
                : 'Mark Expense as Reimbursed'}
            </DialogTitle>
            <DialogContent dividers className="space-y-3">
              <p className="text-xs text-slate-500">
                {actionDialog?.row.title} —{' '}
                {actionDialog ? formatCurrency(actionDialog.row.amount) : ''}
              </p>
              <TextField
                label={
                  actionDialog?.action === 'REJECT'
                    ? 'Rejection Reason (Optional)'
                    : 'Payment / Transaction Reference (Optional)'
                }
                fullWidth
                size="small"
                value={actionInput}
                onChange={(e) => setActionInput(e.target.value)}
              />
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setActionDialog(null)}>Cancel</Button>
              <Button
                type="submit"
                variant="contained"
                color={actionDialog?.action === 'REJECT' ? 'warning' : 'success'}
                disabled={actionSubmitting}
              >
                {actionSubmitting
                  ? 'Updating...'
                  : actionDialog?.action === 'REJECT'
                    ? 'Reject'
                    : 'Mark Reimbursed'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete Expense Claim"
          description={
            deleteTarget
              ? `Are you sure you want to delete "${deleteTarget.title}" (${formatCurrency(deleteTarget.amount)})?`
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
