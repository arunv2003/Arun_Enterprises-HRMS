'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import MenuItem from '@mui/material/MenuItem';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import { Download } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import { useUIStore } from '@/store/ui.store';

interface ReportPayload {
  filters: { month: number; year: number; department: string };
  departments: Array<{ _id: string; name: string; code: string }>;
  canExport: boolean;
  workforce: {
    totalEmployees: number;
    activeEmployees: number;
    headcountByDepartment: Array<{ name: string; count: number }>;
    headcountByType: Array<{ name: string; value: number }>;
  };
  attendance: {
    summary: Record<string, number>;
    rows: Array<{
      employeeCode: string;
      name: string;
      present: number;
      halfDay: number;
      absent: number;
      onLeave: number;
      late: number;
    }>;
  };
  leave: {
    byStatus: Record<string, number>;
    byType: Array<{ name: string; days: number; count: number }>;
  };
  payroll: {
    trend: Array<{
      month: string;
      grossPay: number;
      deductions: number;
      netPay: number;
    }>;
    statutoryTotals: {
      grossPay: number;
      pfEmployee: number;
      pfEmployer: number;
      esiEmployee: number;
      esiEmployer: number;
      professionalTax: number;
      tds: number;
      lossOfPay: number;
      lateDeduction: number;
      totalDeductions: number;
      netPay: number;
    };
    rows: Array<{
      employeeCode: string;
      name: string;
      paidDays: number;
      lopDays: number;
      grossPay: number;
      pfEmployee: number;
      esiEmployee: number;
      professionalTax: number;
      tds: number;
      lossOfPay: number;
      lateDeduction: number;
      netPay: number;
      paymentStatus: string;
    }>;
  };
  operations: {
    expenses: Array<{ status: string; count: number; amount: number }>;
    assets: Array<{ status: string; count: number; value: number }>;
    recruitment: { openJobs: number; candidates: number; hired: number };
    performance: { totalReviews: number; approvedReviews: number; avgRating: number };
    training: { programs: number; enrollments: number; completed: number };
  };
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const CHART_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

function downloadCsv(filename: string, header: string[], rows: Array<Array<string | number>>) {
  const csv = [header, ...rows]
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsView() {
  const addToast = useUIStore((s) => s.addToast);
  const [tab, setTab] = useState(0);
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [department, setDepartment] = useState('');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ReportPayload | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        month: String(month),
        year: String(year),
      });
      if (department) qs.set('department', department);
      const res = await fetch(`/api/reports?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setData(json.data);
      } else {
        addToast(json.error?.message || 'Failed to load reports', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [month, year, department, addToast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  if (loading && !data) {
    return (
      <PermissionGuard moduleCode="REPORT" action="VIEW" pageMode>
        <DashboardSkeleton />
      </PermissionGuard>
    );
  }

  const totalAttRecords = data
    ? (data.attendance.summary.PRESENT ?? 0) +
      (data.attendance.summary.HALF_DAY ?? 0) +
      (data.attendance.summary.ABSENT ?? 0)
    : 0;
  const attRate =
    totalAttRecords > 0 && data
      ? Math.round(
          (((data.attendance.summary.PRESENT ?? 0) +
            (data.attendance.summary.HALF_DAY ?? 0) * 0.5) /
            totalAttRecords) *
            100
        )
      : 0;

  return (
    <PermissionGuard moduleCode="REPORT" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Reports &amp; Analytics
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Workforce, attendance, leave, payroll statutory compliance, and operations analytics
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <TextField
              select
              label="Month"
              size="small"
              sx={{ minWidth: 110 }}
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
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
              size="small"
              sx={{ width: 100 }}
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
            />
            <TextField
              select
              label="Department"
              size="small"
              sx={{ minWidth: 170 }}
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            >
              <MenuItem value="">All Departments</MenuItem>
              {(data?.departments ?? []).map((d) => (
                <MenuItem key={d._id} value={d._id}>
                  {d.name}
                </MenuItem>
              ))}
            </TextField>
          </div>
        </div>

        {data && (
          <>
            {/* Executive KPI Strip */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs font-medium text-slate-500">Active Workforce</p>
                <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                  {data.workforce.activeEmployees}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    / {data.workforce.totalEmployees} total
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs font-medium text-slate-500">
                  Attendance Rate ({MONTH_NAMES[month - 1]})
                </p>
                <p className="mt-1 text-lg font-bold text-blue-600 dark:text-blue-400">
                  {attRate}%{' '}
                  <span className="text-xs font-normal text-slate-500">
                    ({data.attendance.summary.LATE ?? 0} late)
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs font-medium text-slate-500">
                  Net Payroll ({MONTH_NAMES[month - 1]} {year})
                </p>
                <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(data.payroll.statutoryTotals.netPay)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs font-medium text-slate-500">
                  Approved Leaves ({year})
                </p>
                <p className="mt-1 text-lg font-bold text-amber-600 dark:text-amber-400">
                  {data.leave.byStatus.APPROVED ?? 0}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    ({data.leave.byStatus.PENDING ?? 0} pending)
                  </span>
                </p>
              </div>
            </div>

            <Tabs
              value={tab}
              onChange={(_, v) => setTab(v)}
              sx={{
                '& .MuiTabs-flexContainer': { flexWrap: 'wrap' },
              }}
              className="border-b border-slate-200 dark:border-slate-800"
            >
              <Tab label="Overview & Organization" sx={{ textTransform: 'none' }} />
              <Tab label="Attendance Report" sx={{ textTransform: 'none' }} />
              <Tab label="Leave Report" sx={{ textTransform: 'none' }} />
              <Tab label="Payroll & Statutory" sx={{ textTransform: 'none' }} />
              <Tab label="Expenses & Assets" sx={{ textTransform: 'none' }} />
            </Tabs>

            {/* Tab 0: Overview */}
            {tab === 0 && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
                      Headcount by Department
                    </h2>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.workforce.headcountByDepartment}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
                      Employment Type Distribution
                    </h2>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={data.workforce.headcountByType}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            outerRadius={85}
                            label
                          >
                            {data.workforce.headcountByType.map((_, idx) => (
                              <Cell
                                key={idx}
                                fill={CHART_COLORS[idx % CHART_COLORS.length]}
                              />
                            ))}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-semibold uppercase text-slate-500">
                      Recruitment
                    </p>
                    <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                      Open Jobs: <strong>{data.operations.recruitment.openJobs}</strong> •
                      Candidates: <strong>{data.operations.recruitment.candidates}</strong> •
                      Hired: <strong>{data.operations.recruitment.hired}</strong>
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-semibold uppercase text-slate-500">
                      Performance
                    </p>
                    <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                      Reviews: <strong>{data.operations.performance.totalReviews}</strong> •
                      Approved: <strong>{data.operations.performance.approvedReviews}</strong> •
                      Avg Rating: <strong>{data.operations.performance.avgRating}/5</strong>
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-semibold uppercase text-slate-500">
                      Training
                    </p>
                    <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                      Programs: <strong>{data.operations.training.programs}</strong> •
                      Enrollments: <strong>{data.operations.training.enrollments}</strong> •
                      Completed: <strong>{data.operations.training.completed}</strong>
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 1: Attendance Report */}
            {tab === 1 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    <Chip label={`Present: ${data.attendance.summary.PRESENT ?? 0}`} color="success" variant="outlined" size="small" />
                    <Chip label={`Half Day: ${data.attendance.summary.HALF_DAY ?? 0}`} color="info" variant="outlined" size="small" />
                    <Chip label={`Absent: ${data.attendance.summary.ABSENT ?? 0}`} color="error" variant="outlined" size="small" />
                    <Chip label={`On Leave: ${data.attendance.summary.ON_LEAVE ?? 0}`} color="warning" variant="outlined" size="small" />
                    <Chip label={`Late: ${data.attendance.summary.LATE ?? 0}`} variant="outlined" size="small" />
                  </div>
                  {data.canExport && (
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<Download className="h-4 w-4" />}
                      onClick={() =>
                        downloadCsv(
                          `attendance-report-${year}-${String(month).padStart(2, '0')}.csv`,
                          ['Code', 'Employee', 'Present', 'Half Day', 'Absent', 'On Leave', 'Late'],
                          data.attendance.rows.map((r) => [
                            r.employeeCode,
                            r.name,
                            r.present,
                            r.halfDay,
                            r.absent,
                            r.onLeave,
                            r.late,
                          ])
                        )
                      }
                      sx={{ textTransform: 'none' }}
                    >
                      Export Attendance CSV
                    </Button>
                  )}
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                      <tr>
                        <th className="px-4 py-3">Code</th>
                        <th className="px-4 py-3">Employee</th>
                        <th className="px-4 py-3">Present</th>
                        <th className="px-4 py-3">Half Day</th>
                        <th className="px-4 py-3">Absent</th>
                        <th className="px-4 py-3">On Leave</th>
                        <th className="px-4 py-3">Late</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.attendance.rows.map((r) => (
                        <tr key={r.employeeCode}>
                          <td className="px-4 py-2.5 font-medium">{r.employeeCode}</td>
                          <td className="px-4 py-2.5">{r.name}</td>
                          <td className="px-4 py-2.5 text-emerald-600">{r.present}</td>
                          <td className="px-4 py-2.5">{r.halfDay}</td>
                          <td className="px-4 py-2.5 text-rose-600">{r.absent}</td>
                          <td className="px-4 py-2.5">{r.onLeave}</td>
                          <td className="px-4 py-2.5 text-amber-600">{r.late}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tab 2: Leave Report */}
            {tab === 2 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    <Chip label={`Approved: ${data.leave.byStatus.APPROVED ?? 0}`} color="success" variant="outlined" size="small" />
                    <Chip label={`Pending: ${data.leave.byStatus.PENDING ?? 0}`} color="warning" variant="outlined" size="small" />
                    <Chip label={`Rejected: ${data.leave.byStatus.REJECTED ?? 0}`} color="error" variant="outlined" size="small" />
                    <Chip label={`Cancelled: ${data.leave.byStatus.CANCELLED ?? 0}`} variant="outlined" size="small" />
                  </div>
                  {data.canExport && (
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<Download className="h-4 w-4" />}
                      onClick={() =>
                        downloadCsv(
                          `leave-report-${year}.csv`,
                          ['Leave Type', 'Applications', 'Approved Days'],
                          data.leave.byType.map((l) => [l.name, l.count, l.days])
                        )
                      }
                      sx={{ textTransform: 'none' }}
                    >
                      Export Leave CSV
                    </Button>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
                    Approved Leave Days by Type ({year})
                  </h2>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.leave.byType}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="days" name="Approved Days" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="count" name="Applications" fill="#2563eb" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Payroll & Statutory */}
            {tab === 3 && (
              <div className="space-y-6">
                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Monthly Payroll Trend ({year})
                    </h2>
                    {data.canExport && (
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<Download className="h-4 w-4" />}
                        onClick={() =>
                          downloadCsv(
                            `payroll-statutory-${year}-${String(month).padStart(2, '0')}.csv`,
                            ['Code', 'Employee', 'Paid Days', 'LOP Days', 'Gross', 'PF', 'ESI', 'PT', 'TDS', 'LOP', 'Late Ded.', 'Net Pay', 'Status'],
                            data.payroll.rows.map((r) => [
                              r.employeeCode,
                              r.name,
                              r.paidDays,
                              r.lopDays,
                              r.grossPay,
                              r.pfEmployee,
                              r.esiEmployee,
                              r.professionalTax,
                              r.tds,
                              r.lossOfPay,
                              r.lateDeduction,
                              r.netPay,
                              r.paymentStatus,
                            ])
                          )
                        }
                        sx={{ textTransform: 'none' }}
                      >
                        Export Payroll CSV
                      </Button>
                    )}
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.payroll.trend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend />
                        <Area type="monotone" dataKey="grossPay" name="Gross Pay" stroke="#2563eb" fill="#bfdbfe" />
                        <Area type="monotone" dataKey="netPay" name="Net Pay" stroke="#10b981" fill="#a7f3d0" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
                    <span className="text-slate-500">PF (Emp)</span>
                    <p className="mt-1 font-bold">{formatCurrency(data.payroll.statutoryTotals.pfEmployee)}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
                    <span className="text-slate-500">PF (Er)</span>
                    <p className="mt-1 font-bold">{formatCurrency(data.payroll.statutoryTotals.pfEmployer)}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
                    <span className="text-slate-500">ESI (Emp)</span>
                    <p className="mt-1 font-bold">{formatCurrency(data.payroll.statutoryTotals.esiEmployee)}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
                    <span className="text-slate-500">ESI (Er)</span>
                    <p className="mt-1 font-bold">{formatCurrency(data.payroll.statutoryTotals.esiEmployer)}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
                    <span className="text-slate-500">Prof. Tax</span>
                    <p className="mt-1 font-bold">{formatCurrency(data.payroll.statutoryTotals.professionalTax)}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
                    <span className="text-slate-500">TDS</span>
                    <p className="mt-1 font-bold">{formatCurrency(data.payroll.statutoryTotals.tds)}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
                    <span className="text-slate-500">LOP</span>
                    <p className="mt-1 font-bold">{formatCurrency(data.payroll.statutoryTotals.lossOfPay)}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
                    <span className="text-slate-500">Late Ded.</span>
                    <p className="mt-1 font-bold">{formatCurrency(data.payroll.statutoryTotals.lateDeduction)}</p>
                  </div>
                </div>

                {data.payroll.rows.length > 0 && (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                        <tr>
                          <th className="px-3 py-2.5">Employee</th>
                          <th className="px-3 py-2.5">Paid / LOP</th>
                          <th className="px-3 py-2.5">Gross</th>
                          <th className="px-3 py-2.5">PF</th>
                          <th className="px-3 py-2.5">ESI</th>
                          <th className="px-3 py-2.5">PT</th>
                          <th className="px-3 py-2.5">TDS</th>
                          <th className="px-3 py-2.5">LOP + Late</th>
                          <th className="px-3 py-2.5">Net Pay</th>
                          <th className="px-3 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {data.payroll.rows.map((r) => (
                          <tr key={r.employeeCode}>
                            <td className="px-3 py-2 font-medium">
                              {r.name} ({r.employeeCode})
                            </td>
                            <td className="px-3 py-2">
                              {r.paidDays} / {r.lopDays}
                            </td>
                            <td className="px-3 py-2">{formatCurrency(r.grossPay)}</td>
                            <td className="px-3 py-2">{formatCurrency(r.pfEmployee)}</td>
                            <td className="px-3 py-2">{formatCurrency(r.esiEmployee)}</td>
                            <td className="px-3 py-2">{formatCurrency(r.professionalTax)}</td>
                            <td className="px-3 py-2">{formatCurrency(r.tds)}</td>
                            <td className="px-3 py-2">
                              {formatCurrency(r.lossOfPay + r.lateDeduction)}
                            </td>
                            <td className="px-3 py-2 font-semibold">{formatCurrency(r.netPay)}</td>
                            <td className="px-3 py-2">{r.paymentStatus}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Tab 4: Expenses & Assets */}
            {tab === 4 && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Expense Claims Summary
                    </h2>
                    {data.canExport && (
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<Download className="h-3.5 w-3.5" />}
                        onClick={() =>
                          downloadCsv(
                            'expense-summary.csv',
                            ['Status', 'Count', 'Amount (INR)'],
                            data.operations.expenses.map((e) => [e.status, e.count, e.amount])
                          )
                        }
                        sx={{ textTransform: 'none' }}
                      >
                        CSV
                      </Button>
                    )}
                  </div>
                  <div className="space-y-2 text-sm">
                    {data.operations.expenses.length === 0 ? (
                      <p className="text-xs text-slate-400">No expense claims recorded.</p>
                    ) : (
                      data.operations.expenses.map((e) => (
                        <div
                          key={e.status}
                          className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                        >
                          <span>
                            {e.status} ({e.count})
                          </span>
                          <strong>{formatCurrency(e.amount)}</strong>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Asset Inventory Summary
                    </h2>
                    {data.canExport && (
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<Download className="h-3.5 w-3.5" />}
                        onClick={() =>
                          downloadCsv(
                            'asset-summary.csv',
                            ['Status', 'Count', 'Value (INR)'],
                            data.operations.assets.map((a) => [a.status, a.count, a.value])
                          )
                        }
                        sx={{ textTransform: 'none' }}
                      >
                        CSV
                      </Button>
                    )}
                  </div>
                  <div className="space-y-2 text-sm">
                    {data.operations.assets.length === 0 ? (
                      <p className="text-xs text-slate-400">No assets registered.</p>
                    ) : (
                      data.operations.assets.map((a) => (
                        <div
                          key={a.status}
                          className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                        >
                          <span>
                            {a.status} ({a.count})
                          </span>
                          <strong>{formatCurrency(a.value)}</strong>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </PermissionGuard>
  );
}
