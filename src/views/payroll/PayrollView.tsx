'use client';

import React, { useCallback, useEffect, useState } from 'react';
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
  Play,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/LoadingSkeleton';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

interface PayrollRunRow {
  _id: string;
  month: number;
  year: number;
  status: 'DRAFT' | 'PROCESSING' | 'PENDING_APPROVAL' | 'APPROVED' | 'PAID';
  totalEmployees: number;
  totalGrossPay: number;
  totalDeductions: number;
  totalNetPay: number;
  notes?: string;
  approvedAt?: string;
  paidAt?: string;
  processedBy?: { firstName: string; lastName: string; email: string };
  approvedBy?: { firstName: string; lastName: string; email: string };
}

interface PayslipBreakdownRow {
  _id: string;
  basicSalary: number;
  hra: number;
  allowances: number;
  grossPay: number;
  pfEmployee: number;
  pfEmployer?: number;
  esiEmployee: number;
  esiEmployer?: number;
  professionalTax: number;
  tds: number;
  lossOfPay: number;
  lateDeduction?: number;
  totalDeductions: number;
  netPay: number;
  workingDays: number;
  presentDays: number;
  halfDays?: number;
  leaveDays?: number;
  holidayDays?: number;
  weekOffDays?: number;
  absentDays?: number;
  lateDays?: number;
  paidDays?: number;
  lopDays: number;
  paymentStatus: 'PENDING' | 'PAID';
  employee?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
}

const STATUS_COLOR_MAP: Record<
  PayrollRunRow['status'],
  'default' | 'info' | 'warning' | 'success'
> = {
  DRAFT: 'default',
  PROCESSING: 'info',
  PENDING_APPROVAL: 'warning',
  APPROVED: 'info',
  PAID: 'success',
};

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function PayrollView() {
  const can = useAuthStore((s) => s.can);
  const addToast = useUIStore((s) => s.addToast);

  const [items, setItems] = useState<PayrollRunRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [yearFilter, setYearFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [runOpen, setRunOpen] = useState(false);
  const [runMonth, setRunMonth] = useState(() => new Date().getMonth() + 1);
  const [runYear, setRunYear] = useState(() => new Date().getFullYear());
  const [runNotes, setRunNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailPayroll, setDetailPayroll] = useState<PayrollRunRow | null>(null);
  const [detailPayslips, setDetailPayslips] = useState<PayslipBreakdownRow[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<PayrollRunRow | null>(null);

  const canCreate = can('PAYROLL', 'CREATE');
  const canEdit = can('PAYROLL', 'EDIT') || can('PAYROLL', 'MANAGE');
  const canApprove = can('PAYROLL', 'APPROVE');
  const canReject = can('PAYROLL', 'REJECT');
  const canDelete = can('PAYROLL', 'DELETE') || can('PAYROLL', 'MANAGE');
  const canExport = can('PAYROLL', 'EXPORT');
  const canMarkPaid = can('PAYROLL', 'MANAGE') || can('PAYROLL', 'APPROVE');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '15',
      });
      if (yearFilter) qs.set('year', yearFilter);
      if (statusFilter) qs.set('status', statusFilter);

      const res = await fetch(`/api/payroll?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setItems(json.data.items ?? []);
        setTotalPages(json.data.meta?.totalPages ?? 1);
      } else {
        addToast(json.error?.message || 'Failed to load payroll runs', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [page, yearFilter, statusFilter, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRunPayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          month: runMonth,
          year: runYear,
          notes: runNotes || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to run payroll', 'error');
        return;
      }
      addToast('Payroll draft generated successfully', 'success');
      setRunOpen(false);
      setRunNotes('');
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransition = async (
    row: PayrollRunRow,
    action: 'SUBMIT' | 'APPROVE' | 'REJECT' | 'MARK_PAID' | 'RECALCULATE'
  ) => {
    try {
      const res = await fetch(`/api/payroll/${row._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to update payroll', 'error');
        return;
      }
      addToast(`Payroll updated (${action.replace(/_/g, ' ')})`, 'success');
      await loadData();
    } catch {
      addToast('Network error updating payroll', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/payroll/${deleteTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to delete payroll', 'error');
        return;
      }
      addToast('Draft payroll deleted', 'success');
      setDeleteTarget(null);
      await loadData();
    } catch {
      addToast('Network error deleting payroll', 'error');
    }
  };

  const openDetails = async (row: PayrollRunRow) => {
    setDetailPayroll(row);
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/payroll/${row._id}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setDetailPayslips(json.data.payslips ?? []);
      } else {
        addToast(json.error?.message || 'Failed to load payroll breakdown', 'error');
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const exportCsv = (payroll: PayrollRunRow, slips: PayslipBreakdownRow[]) => {
    const header = [
      'Employee Code',
      'Employee Name',
      'Basic',
      'HRA',
      'Allowances',
      'Gross Pay',
      'PF',
      'ESI',
      'PT',
      'TDS',
      'LOP',
      'Late Ded.',
      'Paid Days',
      'LOP Days',
      'Late Days',
      'Total Deductions',
      'Net Pay',
      'Status',
    ];
    const rows = slips.map((s) => [
      s.employee?.employeeCode ?? '',
      s.employee ? `${s.employee.firstName} ${s.employee.lastName}` : '',
      s.basicSalary,
      s.hra,
      s.allowances,
      s.grossPay,
      s.pfEmployee,
      s.esiEmployee,
      s.professionalTax,
      s.tds,
      s.lossOfPay,
      s.lateDeduction ?? 0,
      s.paidDays ?? s.presentDays,
      s.lopDays,
      s.lateDays ?? 0,
      s.totalDeductions,
      s.netPay,
      s.paymentStatus,
    ]);
    const csv = [header, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payroll-${payroll.year}-${String(payroll.month).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PermissionGuard moduleCode="PAYROLL" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Payroll Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Monthly payroll runs, statutory deductions (PF, ESI, PT, TDS), and role-based approvals
            </p>
          </div>
          {canCreate && (
            <Button
              size="small"
              variant="contained"
              startIcon={<Play className="h-4 w-4" />}
              onClick={() => setRunOpen(true)}
              sx={{ textTransform: 'none' }}
            >
              Run Monthly Payroll
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <TextField
            label="Year"
            type="number"
            size="small"
            sx={{ width: 130 }}
            value={yearFilter}
            onChange={(e) => {
              setYearFilter(e.target.value);
              setPage(1);
            }}
          />
          <TextField
            select
            label="Status"
            size="small"
            sx={{ minWidth: 180 }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <MenuItem value="">All Statuses</MenuItem>
            <MenuItem value="DRAFT">Draft</MenuItem>
            <MenuItem value="PENDING_APPROVAL">Pending Approval</MenuItem>
            <MenuItem value="APPROVED">Approved</MenuItem>
            <MenuItem value="PAID">Paid</MenuItem>
          </TextField>
        </div>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No payroll runs found"
            description={
              canCreate
                ? 'Click "Run Monthly Payroll" to generate your first payroll cycle.'
                : 'No payroll runs are available yet.'
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Employees</th>
                  <th className="px-4 py-3">Gross Pay</th>
                  <th className="px-4 py-3">Deductions</th>
                  <th className="px-4 py-3">Net Pay</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((row) => (
                  <tr key={row._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      {MONTH_NAMES[row.month - 1]} {row.year}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {row.totalEmployees}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {formatCurrency(row.totalGrossPay)}
                    </td>
                    <td className="px-4 py-3 text-rose-600 dark:text-rose-400">
                      -{formatCurrency(row.totalDeductions)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(row.totalNetPay)}
                    </td>
                    <td className="px-4 py-3">
                      <Chip
                        label={row.status.replace(/_/g, ' ')}
                        size="small"
                        color={STATUS_COLOR_MAP[row.status]}
                        variant="outlined"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Tooltip title="View Payslip Breakdown">
                          <IconButton size="small" onClick={() => openDetails(row)}>
                            <Eye className="h-4 w-4" />
                          </IconButton>
                        </Tooltip>
                        {row.status === 'DRAFT' && canEdit && (
                          <Tooltip title="Recalculate Draft">
                            <IconButton
                              size="small"
                              onClick={() => handleTransition(row, 'RECALCULATE')}
                            >
                              <RefreshCw className="h-4 w-4" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {row.status === 'DRAFT' && (canEdit || canCreate) && (
                          <Tooltip title="Submit for Approval">
                            <IconButton
                              size="small"
                              color="primary"
                              onClick={() => handleTransition(row, 'SUBMIT')}
                            >
                              <Send className="h-4 w-4" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {['DRAFT', 'PENDING_APPROVAL'].includes(row.status) &&
                          canApprove && (
                            <Tooltip title="Approve Payroll">
                              <IconButton
                                size="small"
                                color="success"
                                onClick={() => handleTransition(row, 'APPROVE')}
                              >
                                <Check className="h-4 w-4" />
                              </IconButton>
                            </Tooltip>
                          )}
                        {row.status === 'PENDING_APPROVAL' && canReject && (
                          <Tooltip title="Reject back to Draft">
                            <IconButton
                              size="small"
                              color="warning"
                              onClick={() => handleTransition(row, 'REJECT')}
                            >
                              <X className="h-4 w-4" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {row.status === 'APPROVED' && canMarkPaid && (
                          <Tooltip title="Mark as Paid">
                            <IconButton
                              size="small"
                              color="success"
                              onClick={() => handleTransition(row, 'MARK_PAID')}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {row.status === 'DRAFT' && canDelete && (
                          <Tooltip title="Delete Draft">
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

        <Dialog open={runOpen} onClose={() => setRunOpen(false)} maxWidth="xs" fullWidth>
          <form onSubmit={handleRunPayroll}>
            <DialogTitle>Run Monthly Payroll</DialogTitle>
            <DialogContent className="space-y-4 pt-2">
              <TextField
                select
                label="Month"
                fullWidth
                size="small"
                margin="dense"
                value={runMonth}
                onChange={(e) => setRunMonth(Number(e.target.value))}
              >
                {MONTH_NAMES.map((m, idx) => (
                  <MenuItem key={m} value={idx + 1}>
                    {m}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Year"
                type="number"
                fullWidth
                size="small"
                margin="dense"
                value={runYear}
                onChange={(e) => setRunYear(Number(e.target.value))}
              />
              <TextField
                label="Notes (Optional)"
                fullWidth
                size="small"
                margin="dense"
                multiline
                rows={2}
                value={runNotes}
                onChange={(e) => setRunNotes(e.target.value)}
              />
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setRunOpen(false)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={submitting}>
                {submitting ? 'Generating...' : 'Generate Payroll'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        <Dialog
          open={detailOpen}
          onClose={() => setDetailOpen(false)}
          maxWidth="lg"
          fullWidth
        >
          <DialogTitle className="flex items-center justify-between">
            <span>
              Payroll Breakdown —{' '}
              {detailPayroll
                ? `${MONTH_NAMES[detailPayroll.month - 1]} ${detailPayroll.year}`
                : ''}
            </span>
            {canExport && detailPayroll && detailPayslips.length > 0 && (
              <Button
                size="small"
                variant="outlined"
                startIcon={<Download className="h-4 w-4" />}
                onClick={() => exportCsv(detailPayroll, detailPayslips)}
                sx={{ textTransform: 'none' }}
              >
                Export CSV
              </Button>
            )}
          </DialogTitle>
          <DialogContent>
            {detailLoading ? (
              <TableSkeleton rows={4} />
            ) : detailPayslips.length === 0 ? (
              <EmptyState
                title="No employee payslips"
                description="No active employees were included in this payroll run."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2">Employee</th>
                      <th className="px-3 py-2">Attendance (P / H / L / WO / A / Late)</th>
                      <th className="px-3 py-2">Gross</th>
                      <th className="px-3 py-2">PF</th>
                      <th className="px-3 py-2">ESI</th>
                      <th className="px-3 py-2">PT</th>
                      <th className="px-3 py-2">TDS</th>
                      <th className="px-3 py-2">LOP</th>
                      <th className="px-3 py-2">Late Ded.</th>
                      <th className="px-3 py-2">Deductions</th>
                      <th className="px-3 py-2">Net Pay</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {detailPayslips.map((s) => (
                      <tr key={s._id}>
                        <td className="px-3 py-2 font-medium text-slate-900 dark:text-white">
                          {s.employee
                            ? `${s.employee.firstName} ${s.employee.lastName} (${s.employee.employeeCode})`
                            : '—'}
                        </td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                          {s.presentDays} / {s.halfDays ?? 0} / {s.leaveDays ?? 0} /{' '}
                          {(s.weekOffDays ?? 0) + (s.holidayDays ?? 0)} / {s.absentDays ?? 0} /{' '}
                          {s.lateDays ?? 0}
                        </td>
                        <td className="px-3 py-2">{formatCurrency(s.grossPay)}</td>
                        <td className="px-3 py-2">{formatCurrency(s.pfEmployee)}</td>
                        <td className="px-3 py-2">{formatCurrency(s.esiEmployee)}</td>
                        <td className="px-3 py-2">{formatCurrency(s.professionalTax)}</td>
                        <td className="px-3 py-2">{formatCurrency(s.tds)}</td>
                        <td className="px-3 py-2">{formatCurrency(s.lossOfPay)}</td>
                        <td className="px-3 py-2">{formatCurrency(s.lateDeduction ?? 0)}</td>
                        <td className="px-3 py-2 text-rose-600">
                          -{formatCurrency(s.totalDeductions)}
                        </td>
                        <td className="px-3 py-2 font-semibold">
                          {formatCurrency(s.netPay)}
                        </td>
                        <td className="px-3 py-2">
                          <Chip
                            label={s.paymentStatus}
                            size="small"
                            color={s.paymentStatus === 'PAID' ? 'success' : 'warning'}
                            variant="outlined"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDetailOpen(false)}>Close</Button>
          </DialogActions>
        </Dialog>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete Draft Payroll"
          description={
            deleteTarget
              ? `Are you sure you want to delete the draft payroll for ${MONTH_NAMES[deleteTarget.month - 1]} ${deleteTarget.year}?`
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
