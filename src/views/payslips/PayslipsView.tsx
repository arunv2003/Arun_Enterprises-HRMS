'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { CheckCircle2, Download, Eye, Printer } from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/LoadingSkeleton';
import { useUIStore } from '@/store/ui.store';

interface EmployeeOption {
  _id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
}

interface CompanyInfo {
  companyName?: string;
  legalName?: string;
  pan?: string;
  tan?: string;
  gstin?: string;
  email?: string;
  phone?: string;
  address?: {
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
  };
}

interface PayslipRow {
  _id: string;
  month: number;
  year: number;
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
  totalDaysInMonth?: number;
  workingDays: number;
  presentDays: number;
  halfDays?: number;
  leaveDays: number;
  paidLeaveDays?: number;
  unpaidLeaveDays?: number;
  holidayDays?: number;
  weekOffDays?: number;
  absentDays?: number;
  lateDays?: number;
  lateLopDays?: number;
  paidDays?: number;
  lopDays: number;
  paymentStatus: 'PENDING' | 'PAID';
  paidAt?: string;
  payroll?: {
    _id: string;
    status?: string;
  };
  employee?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    email?: string;
    joiningDate?: string;
    department?: { name: string; code: string };
    designation?: { title: string; code: string };
    bankInfo?: {
      accountHolderName?: string;
      bankName?: string;
      accountNumber?: string;
      ifscCode?: string;
      branchName?: string;
      panNumber?: string;
      uanNumber?: string;
      esicNumber?: string;
    };
  };
}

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

function maskAccountNumber(acc?: string): string {
  if (!acc) return '—';
  const trimmed = acc.trim();
  if (trimmed.length <= 4) return trimmed;
  return `XXXX${trimmed.slice(-4)}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function numberToIndianWords(num: number): string {
  const n = Math.round(Math.max(0, num));
  if (n === 0) return 'Zero Rupees Only';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (x: number): string => {
    if (x < 20) return ones[x] ?? '';
    return `${tens[Math.floor(x / 10)] ?? ''}${x % 10 ? ` ${ones[x % 10] ?? ''}` : ''}`;
  };

  const threeDigits = (x: number): string => {
    const h = Math.floor(x / 100);
    const rem = x % 100;
    return `${h ? `${ones[h] ?? ''} Hundred` : ''}${h && rem ? ' ' : ''}${rem ? twoDigits(rem) : ''}`;
  };

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  const parts: string[] = [];
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));

  return `${parts.join(' ')} Rupees Only`;
}

export function PayslipsView() {
  const addToast = useUIStore((s) => s.addToast);

  const [items, setItems] = useState<PayslipRow[]>([]);
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [canViewAll, setCanViewAll] = useState(false);
  const [canExport, setCanExport] = useState(false);
  const [canMarkPaid, setCanMarkPaid] = useState(false);
  const [employeeOptions, setEmployeeOptions] = useState<EmployeeOption[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [previewSlip, setPreviewSlip] = useState<PayslipRow | null>(null);
  const [markingId, setMarkingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '15',
      });
      if (selectedEmployeeId) qs.set('employeeId', selectedEmployeeId);
      if (monthFilter) qs.set('month', monthFilter);
      if (yearFilter) qs.set('year', yearFilter);
      if (paymentStatus) qs.set('paymentStatus', paymentStatus);

      const res = await fetch(`/api/payslips?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setItems(json.data.items ?? []);
        setCompany(json.data.company ?? null);
        setCanViewAll(Boolean(json.data.canViewAll));
        setCanExport(Boolean(json.data.canExport));
        setCanMarkPaid(Boolean(json.data.canMarkPaid));
        if (Array.isArray(json.data.employeeOptions)) {
          setEmployeeOptions(json.data.employeeOptions);
        }
        setTotalPages(json.data.meta?.totalPages ?? 1);
      } else {
        addToast(json.error?.message || 'Failed to load payslips', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [page, selectedEmployeeId, monthFilter, yearFilter, paymentStatus, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const summary = useMemo(() => {
    return items.reduce(
      (acc, slip) => {
        acc.gross += slip.grossPay || 0;
        acc.deductions += slip.totalDeductions || 0;
        acc.net += slip.netPay || 0;
        if (slip.paymentStatus === 'PAID') acc.paidCount += 1;
        return acc;
      },
      { gross: 0, deductions: 0, net: 0, paidCount: 0 }
    );
  }, [items]);

  const handleMarkPaid = async (slip: PayslipRow) => {
    setMarkingId(slip._id);
    try {
      const res = await fetch(`/api/payslips/${slip._id}`, {
        method: 'PATCH',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to mark payslip as paid', 'error');
        return;
      }
      addToast('Payslip marked as PAID', 'success');
      if (previewSlip?._id === slip._id) {
        setPreviewSlip({ ...previewSlip, paymentStatus: 'PAID', paidAt: json.data?.paidAt });
      }
      await loadData();
    } catch {
      addToast('Network error updating payslip', 'error');
    } finally {
      setMarkingId(null);
    }
  };

  const downloadSlipCsv = (slip: PayslipRow) => {
    const rows = [
      ['Period', `${MONTH_NAMES[slip.month - 1]} ${slip.year}`],
      ['Employee', slip.employee ? `${slip.employee.firstName} ${slip.employee.lastName} (${slip.employee.employeeCode})` : ''],
      ['Department', slip.employee?.department?.name ?? ''],
      ['Designation', slip.employee?.designation?.title ?? ''],
      ['Paid Days', String(slip.paidDays ?? slip.presentDays)],
      ['Total Days', String(slip.totalDaysInMonth ?? slip.workingDays)],
      ['LOP Days', String(slip.lopDays)],
      ['Late Days', String(slip.lateDays ?? 0)],
      ['Basic Salary', String(slip.basicSalary)],
      ['HRA', String(slip.hra)],
      ['Allowances', String(slip.allowances)],
      ['Gross Pay', String(slip.grossPay)],
      ['PF (Employee)', String(slip.pfEmployee)],
      ['ESI (Employee)', String(slip.esiEmployee)],
      ['Professional Tax', String(slip.professionalTax)],
      ['TDS', String(slip.tds)],
      ['Loss of Pay', String(slip.lossOfPay)],
      ['Late Deduction', String(slip.lateDeduction ?? 0)],
      ['Total Deductions', String(slip.totalDeductions)],
      ['Net Pay', String(slip.netPay)],
      ['PF (Employer)', String(slip.pfEmployer ?? 0)],
      ['ESI (Employer)', String(slip.esiEmployer ?? 0)],
      ['Payment Status', slip.paymentStatus],
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payslip-${slip.employee?.employeeCode ?? 'emp'}-${slip.year}-${String(slip.month).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportAllCsv = () => {
    const header = [
      'Period',
      'Employee Code',
      'Employee Name',
      'Department',
      'Paid Days',
      'LOP Days',
      'Late Days',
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
      'Total Deductions',
      'Net Pay',
      'Status',
    ];
    const rows = items.map((s) => [
      `${MONTH_NAMES[s.month - 1]} ${s.year}`,
      s.employee?.employeeCode ?? '',
      s.employee ? `${s.employee.firstName} ${s.employee.lastName}` : '',
      s.employee?.department?.name ?? '',
      s.paidDays ?? s.presentDays,
      s.lopDays,
      s.lateDays ?? 0,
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
      s.totalDeductions,
      s.netPay,
      s.paymentStatus,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payslips-export-page-${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const printPayslip = (slip: PayslipRow) => {
    const win = window.open('', '_blank', 'width=900,height=720');
    if (!win) {
      addToast('Please allow popups to print or save payslip as PDF', 'warning');
      return;
    }

    const companyTitle = escapeHtml(company?.companyName || 'Enterprise HRMS');
    const companyLegal = escapeHtml(company?.legalName || '');
    const addrParts = [
      company?.address?.line1,
      company?.address?.line2,
      company?.address?.city,
      company?.address?.state,
      company?.address?.postalCode,
    ].filter(Boolean);
    const companyAddr = escapeHtml(addrParts.join(', '));
    const empName = slip.employee
      ? escapeHtml(`${slip.employee.firstName} ${slip.employee.lastName}`)
      : 'Employee';
    const periodLabel = `${MONTH_NAMES[slip.month - 1]} ${slip.year}`;

    const joiningDateStr = slip.employee?.joiningDate
      ? new Date(slip.employee.joiningDate).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : '—';

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Payslip - ${empName} - ${periodLabel}</title>
  <style>
    * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
    body { margin: 0; padding: 5mm; color: #0f172a; font-size: 12px; background: #fff; }
    .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px 18px; width: 100%; break-inside: avoid; page-break-inside: avoid; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1e293b; padding-bottom: 8px; margin-bottom: 10px; }
    .header h1 { margin: 0; font-size: 18px; color: #0f172a; }
    .muted { color: #475569; font-size: 11px; margin-top: 2px; }
    .badge { display: inline-block; padding: 2px 10px; border-radius: 12px; font-weight: 700; font-size: 11px; border: 1px solid #16a34a; color: #15803d; background: #f0fdf4; }
    .badge.pending { border-color: #d97706; color: #b45309; background: #fffbeb; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 20px; margin-bottom: 10px; padding: 9px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; }
    .row { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 2px 0; }
    .row span:last-child, .row strong:last-child { text-align: right; }
    .label { color: #64748b; white-space: nowrap; flex-shrink: 0; }
    .att { margin-bottom: 10px; padding: 7px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 11px; line-height: 1.5; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; }
    th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; color: #334155; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .total { font-weight: 700; background: #f8fafc; }
    .net-box { display: flex; justify-content: space-between; align-items: center; background: #ecfdf5; border: 1px solid #6ee7b7; border-radius: 6px; padding: 10px 14px; margin-bottom: 8px; }
    .net-val { font-size: 17px; font-weight: 700; color: #065f46; }
    .footer { text-align: center; color: #64748b; font-size: 10px; margin-top: 10px; padding-top: 8px; border-top: 1px dashed #cbd5e1; }
    @page { size: A4 landscape; margin: 0; }
    @media print {
      html, body { margin: 0; padding: 5mm; background: #fff; }
      .card { border: 1px solid #cbd5e1; width: 100%; break-inside: avoid; page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <h1>${companyTitle}</h1>
        ${companyLegal ? `<div class="muted">${companyLegal}</div>` : ''}
        ${companyAddr ? `<div class="muted">${companyAddr}</div>` : ''}
        ${company?.pan || company?.tan ? `<div class="muted">${company.pan ? `PAN: ${escapeHtml(company.pan)}` : ''} ${company.tan ? `• TAN: ${escapeHtml(company.tan)}` : ''}</div>` : ''}
      </div>
      <div style="text-align:right">
        <div style="font-size:14px;font-weight:700;">PAYSLIP — ${escapeHtml(periodLabel)}</div>
        <div style="margin-top:6px;"><span class="badge ${slip.paymentStatus === 'PAID' ? '' : 'pending'}">${slip.paymentStatus}</span></div>
      </div>
    </div>

    <div class="grid">
      <div>
        <div class="row"><span class="label">Employee Name</span><strong>${empName}</strong></div>
        <div class="row"><span class="label">Employee Code</span><span>${escapeHtml(slip.employee?.employeeCode ?? '—')}</span></div>
        <div class="row"><span class="label">Department</span><span>${escapeHtml(slip.employee?.department?.name ?? '—')}</span></div>
        <div class="row"><span class="label">Designation</span><span>${escapeHtml(slip.employee?.designation?.title ?? '—')}</span></div>
        <div class="row"><span class="label">Date of Joining</span><span>${escapeHtml(joiningDateStr)}</span></div>
      </div>
      <div>
        <div class="row"><span class="label">A/C Holder</span><span>${escapeHtml(slip.employee?.bankInfo?.accountHolderName || empName)}</span></div>
        <div class="row"><span class="label">Bank / Branch</span><span>${escapeHtml(slip.employee?.bankInfo?.bankName ?? '—')}${slip.employee?.bankInfo?.branchName ? ` (${escapeHtml(slip.employee.bankInfo.branchName)})` : ''}</span></div>
        <div class="row"><span class="label">Account / IFSC</span><span>${escapeHtml(maskAccountNumber(slip.employee?.bankInfo?.accountNumber))} / ${escapeHtml(slip.employee?.bankInfo?.ifscCode ?? '—')}</span></div>
        <div class="row"><span class="label">UAN / ESIC</span><span>${escapeHtml(slip.employee?.bankInfo?.uanNumber ?? '—')} / ${escapeHtml(slip.employee?.bankInfo?.esicNumber ?? '—')}</span></div>
        <div class="row"><span class="label">PAN</span><span>${escapeHtml(slip.employee?.bankInfo?.panNumber ?? '—')}</span></div>
      </div>
    </div>

    <div class="att">
      <strong>Attendance Summary:</strong>
      Paid Days: <strong>${slip.paidDays ?? slip.presentDays}</strong> / ${slip.totalDaysInMonth ?? slip.workingDays}
      &nbsp;|&nbsp; Present: ${slip.presentDays}
      &nbsp;|&nbsp; Half Day: ${slip.halfDays ?? 0}
      &nbsp;|&nbsp; Paid Leave: ${slip.paidLeaveDays ?? slip.leaveDays}
      &nbsp;|&nbsp; Unpaid Leave: ${slip.unpaidLeaveDays ?? 0}
      &nbsp;|&nbsp; Holidays: ${slip.holidayDays ?? 0}
      &nbsp;|&nbsp; Weekoffs: ${slip.weekOffDays ?? 0}
      &nbsp;|&nbsp; Absent: ${slip.absentDays ?? 0}
      &nbsp;|&nbsp; Late: ${slip.lateDays ?? 0}
      &nbsp;|&nbsp; LOP Days: <strong>${slip.lopDays}</strong>
    </div>

    <table>
      <thead>
        <tr>
          <th>Earnings</th>
          <th class="num">Amount (INR)</th>
          <th>Deductions</th>
          <th class="num">Amount (INR)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Basic Salary</td>
          <td class="num">${formatCurrency(slip.basicSalary)}</td>
          <td>PF (Employee)</td>
          <td class="num">${formatCurrency(slip.pfEmployee)}</td>
        </tr>
        <tr>
          <td>HRA</td>
          <td class="num">${formatCurrency(slip.hra)}</td>
          <td>ESI (Employee)</td>
          <td class="num">${formatCurrency(slip.esiEmployee)}</td>
        </tr>
        <tr>
          <td>Allowances</td>
          <td class="num">${formatCurrency(slip.allowances)}</td>
          <td>Professional Tax (PT)</td>
          <td class="num">${formatCurrency(slip.professionalTax)}</td>
        </tr>
        <tr>
          <td></td>
          <td></td>
          <td>TDS</td>
          <td class="num">${formatCurrency(slip.tds)}</td>
        </tr>
        <tr>
          <td></td>
          <td></td>
          <td>Loss of Pay (LOP)</td>
          <td class="num">${formatCurrency(slip.lossOfPay)}</td>
        </tr>
        <tr>
          <td></td>
          <td></td>
          <td>Late Deduction</td>
          <td class="num">${formatCurrency(slip.lateDeduction ?? 0)}</td>
        </tr>
        <tr class="total">
          <td>Gross Earnings</td>
          <td class="num">${formatCurrency(slip.grossPay)}</td>
          <td>Total Deductions</td>
          <td class="num">${formatCurrency(slip.totalDeductions)}</td>
        </tr>
      </tbody>
    </table>

    <div class="net-box">
      <div>
        <div style="font-weight:700;color:#065f46;">Net Payable Salary</div>
        <div class="muted">${escapeHtml(numberToIndianWords(slip.netPay))}</div>
      </div>
      <div class="net-val">${formatCurrency(slip.netPay)}</div>
    </div>

    <div class="muted">
      Employer Statutory Contributions: PF Employer: ${formatCurrency(slip.pfEmployer ?? 0)} • ESI Employer: ${formatCurrency(slip.esiEmployer ?? 0)}
    </div>
    <div class="footer">This is a system-generated payslip and does not require a physical signature.</div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  return (
    <PermissionGuard moduleCode="PAYSLIP" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Payslip Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {canViewAll
                ? 'View, print/PDF, mark paid, and export monthly payslips across all employees'
                : 'View, print/PDF, and download your monthly payslips'}
            </p>
          </div>
          {canExport && items.length > 0 && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<Download className="h-4 w-4" />}
              onClick={exportAllCsv}
              sx={{ textTransform: 'none' }}
            >
              Export CSV
            </Button>
          )}
        </div>

        {/* Summary KPI Strip */}
        {!loading && items.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500">Payslips (Current View)</p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                {items.length} <span className="text-xs font-normal text-emerald-600">({summary.paidCount} Paid)</span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500">Total Gross Pay</p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                {formatCurrency(summary.gross)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500">Total Deductions</p>
              <p className="mt-1 text-lg font-bold text-rose-600 dark:text-rose-400">
                -{formatCurrency(summary.deductions)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500">Total Net Payable</p>
              <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(summary.net)}
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {canViewAll && (
            <Autocomplete
              size="small"
              sx={{ minWidth: 250 }}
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
            label="Month"
            size="small"
            sx={{ minWidth: 130 }}
            value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value);
              setPage(1);
            }}
          >
            <MenuItem value="">All Months</MenuItem>
            {MONTH_NAMES.map((m, idx) => (
              <MenuItem key={m} value={String(idx + 1)}>
                {m}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            label="Year"
            type="number"
            size="small"
            sx={{ width: 120 }}
            value={yearFilter}
            onChange={(e) => {
              setYearFilter(e.target.value);
              setPage(1);
            }}
          />
          <TextField
            select
            label="Payment"
            size="small"
            sx={{ minWidth: 150 }}
            value={paymentStatus}
            onChange={(e) => {
              setPaymentStatus(e.target.value);
              setPage(1);
            }}
          >
            <MenuItem value="">All Statuses</MenuItem>
            <MenuItem value="PENDING">Pending</MenuItem>
            <MenuItem value="PAID">Paid</MenuItem>
          </TextField>
        </div>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No payslips found"
            description="Payslips appear once monthly payroll is generated."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Period</th>
                  {canViewAll && <th className="px-4 py-3">Employee</th>}
                  <th className="px-4 py-3">Paid / LOP Days</th>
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
                    {canViewAll && (
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                        <div>
                          {row.employee
                            ? `${row.employee.firstName} ${row.employee.lastName} (${row.employee.employeeCode})`
                            : '—'}
                        </div>
                        {row.employee?.designation?.title && (
                          <div className="text-xs text-slate-500">
                            {row.employee.designation.title}
                            {row.employee.department?.name
                              ? ` • ${row.employee.department.name}`
                              : ''}
                          </div>
                        )}
                      </td>
                    )}
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-medium text-slate-900 dark:text-white">
                        {row.paidDays ?? row.presentDays}
                      </span>{' '}
                      / {row.totalDaysInMonth ?? row.workingDays}
                      {row.lopDays > 0 && (
                        <span className="ml-1.5 text-rose-600 dark:text-rose-400">
                          (LOP {row.lopDays}d)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {formatCurrency(row.grossPay)}
                    </td>
                    <td className="px-4 py-3 text-rose-600 dark:text-rose-400">
                      -{formatCurrency(row.totalDeductions)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(row.netPay)}
                    </td>
                    <td className="px-4 py-3">
                      <Chip
                        label={row.paymentStatus}
                        size="small"
                        color={row.paymentStatus === 'PAID' ? 'success' : 'warning'}
                        variant="outlined"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Tooltip title="View Payslip Details">
                          <IconButton size="small" onClick={() => setPreviewSlip(row)}>
                            <Eye className="h-4 w-4" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Print / Save PDF">
                          <IconButton size="small" onClick={() => printPayslip(row)}>
                            <Printer className="h-4 w-4" />
                          </IconButton>
                        </Tooltip>
                        {canExport && (
                          <Tooltip title="Download CSV">
                            <IconButton size="small" onClick={() => downloadSlipCsv(row)}>
                              <Download className="h-4 w-4" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {canMarkPaid && row.paymentStatus === 'PENDING' && (
                          <Tooltip title="Mark as Paid">
                            <IconButton
                              size="small"
                              color="success"
                              disabled={markingId === row._id}
                              onClick={() => handleMarkPaid(row)}
                            >
                              <CheckCircle2 className="h-4 w-4" />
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

        <Dialog
          open={Boolean(previewSlip)}
          onClose={() => setPreviewSlip(null)}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle className="flex items-center justify-between gap-2">
            <span>
              Payslip —{' '}
              {previewSlip
                ? `${MONTH_NAMES[previewSlip.month - 1]} ${previewSlip.year}`
                : ''}
            </span>
            {previewSlip && (
              <Chip
                label={previewSlip.paymentStatus}
                size="small"
                color={previewSlip.paymentStatus === 'PAID' ? 'success' : 'warning'}
                variant="outlined"
              />
            )}
          </DialogTitle>
          {previewSlip && (
            <DialogContent dividers className="space-y-4 text-sm">
              {company?.companyName && (
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                  <div>
                    <p className="text-base font-bold text-slate-900 dark:text-white">
                      {company.companyName}
                    </p>
                    {company.legalName && (
                      <p className="text-xs text-slate-500">{company.legalName}</p>
                    )}
                  </div>
                  {(company.pan || company.tan) && (
                    <p className="text-xs text-slate-500">
                      {company.pan ? `PAN: ${company.pan}` : ''}
                      {company.pan && company.tan ? ' • ' : ''}
                      {company.tan ? `TAN: ${company.tan}` : ''}
                    </p>
                  )}
                </div>
              )}

              {previewSlip.employee && (
                <div className="grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2 dark:bg-slate-800/60">
                  <div className="space-y-0.5">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {previewSlip.employee.firstName} {previewSlip.employee.lastName} (
                      {previewSlip.employee.employeeCode})
                    </p>
                    <p className="text-xs text-slate-500">
                      {previewSlip.employee.designation?.title ?? '—'}
                      {previewSlip.employee.department?.name
                        ? ` • ${previewSlip.employee.department.name}`
                        : ''}
                    </p>
                    <p className="text-xs text-slate-500">
                      DOJ:{' '}
                      {previewSlip.employee.joiningDate
                        ? new Date(previewSlip.employee.joiningDate).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })
                        : '—'}
                    </p>
                  </div>
                  <div className="space-y-0.5 text-xs text-slate-600 sm:text-right dark:text-slate-300">
                    <p>
                      A/C Holder:{' '}
                      {previewSlip.employee.bankInfo?.accountHolderName ||
                        `${previewSlip.employee.firstName} ${previewSlip.employee.lastName}`}
                    </p>
                    <p>
                      Bank: {previewSlip.employee.bankInfo?.bankName ?? '—'}
                      {previewSlip.employee.bankInfo?.branchName
                        ? ` (${previewSlip.employee.bankInfo.branchName})`
                        : ''}
                    </p>
                    <p>
                      A/C: {maskAccountNumber(previewSlip.employee.bankInfo?.accountNumber)} • IFSC:{' '}
                      {previewSlip.employee.bankInfo?.ifscCode ?? '—'}
                    </p>
                    <p>
                      PAN: {previewSlip.employee.bankInfo?.panNumber ?? '—'} • UAN:{' '}
                      {previewSlip.employee.bankInfo?.uanNumber ?? '—'} • ESIC:{' '}
                      {previewSlip.employee.bankInfo?.esicNumber ?? '—'}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500 sm:col-span-2">
                    Paid Days: <strong>{previewSlip.paidDays ?? previewSlip.presentDays}</strong> /{' '}
                    {previewSlip.totalDaysInMonth ?? previewSlip.workingDays} • Present:{' '}
                    {previewSlip.presentDays} • Half: {previewSlip.halfDays ?? 0} • Leave:{' '}
                    {previewSlip.leaveDays} (Paid {previewSlip.paidLeaveDays ?? previewSlip.leaveDays} /
                    Unpaid {previewSlip.unpaidLeaveDays ?? 0}) • Hol:{' '}
                    {previewSlip.holidayDays ?? 0} • WO: {previewSlip.weekOffDays ?? 0} • Absent:{' '}
                    {previewSlip.absentDays ?? 0} • Late: {previewSlip.lateDays ?? 0} • LOP Days:{' '}
                    <strong>{previewSlip.lopDays}</strong>
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-500 uppercase">
                    Earnings
                  </p>
                  <div className="flex justify-between">
                    <span>Basic</span>
                    <span>{formatCurrency(previewSlip.basicSalary)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>HRA</span>
                    <span>{formatCurrency(previewSlip.hra)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Allowances</span>
                    <span>{formatCurrency(previewSlip.allowances)}</span>
                  </div>
                  <div className="flex justify-between border-t pt-1 font-semibold">
                    <span>Gross Pay</span>
                    <span>{formatCurrency(previewSlip.grossPay)}</span>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-500 uppercase">
                    Deductions
                  </p>
                  <div className="flex justify-between">
                    <span>PF (Employee)</span>
                    <span>{formatCurrency(previewSlip.pfEmployee)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>ESI (Employee)</span>
                    <span>{formatCurrency(previewSlip.esiEmployee)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Professional Tax</span>
                    <span>{formatCurrency(previewSlip.professionalTax)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>TDS</span>
                    <span>{formatCurrency(previewSlip.tds)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Loss of Pay</span>
                    <span>{formatCurrency(previewSlip.lossOfPay)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Late Deduction</span>
                    <span>{formatCurrency(previewSlip.lateDeduction ?? 0)}</span>
                  </div>
                  <div className="flex justify-between border-t pt-1 font-semibold text-rose-600">
                    <span>Total Deductions</span>
                    <span>-{formatCurrency(previewSlip.totalDeductions)}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 p-3 font-semibold text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                <div>
                  <div>Net Payable</div>
                  <div className="text-xs font-normal opacity-80">
                    {numberToIndianWords(previewSlip.netPay)}
                  </div>
                </div>
                <span className="text-base">{formatCurrency(previewSlip.netPay)}</span>
              </div>

              <p className="text-xs text-slate-500">
                Employer Contributions: PF (Employer): {formatCurrency(previewSlip.pfEmployer ?? 0)} •
                ESI (Employer): {formatCurrency(previewSlip.esiEmployer ?? 0)}
              </p>
            </DialogContent>
          )}
          <DialogActions>
            {canMarkPaid && previewSlip?.paymentStatus === 'PENDING' && (
              <Button
                color="success"
                variant="outlined"
                startIcon={<CheckCircle2 className="h-4 w-4" />}
                disabled={markingId === previewSlip._id}
                onClick={() => handleMarkPaid(previewSlip)}
              >
                Mark as Paid
              </Button>
            )}
            {previewSlip && (
              <Button
                startIcon={<Printer className="h-4 w-4" />}
                onClick={() => printPayslip(previewSlip)}
              >
                Print / PDF
              </Button>
            )}
            {canExport && previewSlip && (
              <Button
                startIcon={<Download className="h-4 w-4" />}
                onClick={() => downloadSlipCsv(previewSlip)}
              >
                Download CSV
              </Button>
            )}
            <Button onClick={() => setPreviewSlip(null)}>Close</Button>
          </DialogActions>
        </Dialog>
      </div>
    </PermissionGuard>
  );
}
