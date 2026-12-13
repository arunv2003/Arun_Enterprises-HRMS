'use client';

import React, { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  Cake,
  CalendarClock,
  ClockAlert,
  UserCheck,
  UserMinus,
  Users,
  UserX,
  Wallet,
} from 'lucide-react';
import {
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
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Chip from '@mui/material/Chip';
import { StatCard } from '@/components/ui/StatCard';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { PermissionGuard } from '@/components/auth/PermissionGuard';

interface DashboardPayload {
  kpis: {
    totalEmployees: number;
    activeEmployees: number;
    presentToday: number;
    absentToday: number;
    employeesOnLeave: number;
    pendingLeaveRequests: number;
    lateArrivals: number;
  };
  monthlyPayrollSummary: {
    month: number;
    year: number;
    status: string;
    totalEmployees: number;
    totalGrossPay: number;
    totalDeductions: number;
    totalNetPay: number;
  };
  departmentWiseEmployees: Array<{ department: string; count: number }>;
  attendanceStatistics: Array<{
    date: string;
    present: number;
    absent: number;
    onLeave: number;
    late: number;
  }>;
  recentActivities: Array<{
    id: string;
    actorEmail: string;
    actorRole: string;
    action: string;
    module: string;
    description: string;
    createdAt: string;
  }>;
  upcomingBirthdays: Array<{
    id: string;
    name: string;
    employeeCode: string;
    profilePhoto?: string;
    department: string;
    date: string;
    daysUntil: number;
  }>;
  workAnniversaries: Array<{
    id: string;
    name: string;
    employeeCode: string;
    profilePhoto?: string;
    department: string;
    date: string;
    daysUntil: number;
    years?: number;
  }>;
}

const CHART_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const res = await fetch('/api/dashboard', { credentials: 'include' });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error?.message || 'Failed to load dashboard');
        }
        if (mounted) {
          setData(json.data);
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Unable to load dashboard');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, []);

  if (loading) return <DashboardSkeleton />;
  if (error) return <Alert severity="error">{error}</Alert>;
  if (!data) return <EmptyState title="No dashboard data available" />;

  const {
    kpis,
    monthlyPayrollSummary,
    departmentWiseEmployees,
    attendanceStatistics,
    recentActivities,
    upcomingBirthdays,
    workAnniversaries,
  } = data;

  const monthName = new Date(
    monthlyPayrollSummary.year,
    monthlyPayrollSummary.month - 1
  ).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  return (
    <PermissionGuard moduleCode="DASHBOARD" action="VIEW" pageMode>
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Executive Dashboard
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time workforce, attendance, leave, and payroll overview
          </p>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard
          title="Total Employees"
          value={kpis.totalEmployees}
          subtitle={`${kpis.activeEmployees} active`}
          icon={Users}
          accentColor="blue"
        />
        <StatCard
          title="Present Today"
          value={kpis.presentToday}
          subtitle={`${kpis.lateArrivals} late arrivals`}
          icon={UserCheck}
          accentColor="emerald"
        />
        <StatCard
          title="Absent Today"
          value={kpis.absentToday}
          subtitle={`${kpis.employeesOnLeave} on approved leave`}
          icon={UserX}
          accentColor="rose"
        />
        <StatCard
          title="Pending Leave Requests"
          value={kpis.pendingLeaveRequests}
          subtitle="Awaiting manager/HR action"
          icon={CalendarClock}
          accentColor="amber"
        />
      </div>

      {/* Secondary KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          title="Active Workforce"
          value={kpis.activeEmployees}
          subtitle="Full-time, probation & active"
          icon={UserCheck}
          accentColor="indigo"
        />
        <StatCard
          title="Employees on Leave"
          value={kpis.employeesOnLeave}
          subtitle="Leave status today"
          icon={UserMinus}
          accentColor="violet"
        />
        <StatCard
          title="Late Arrivals"
          value={kpis.lateArrivals}
          subtitle="Checked in past grace period"
          icon={ClockAlert}
          accentColor="amber"
        />
      </div>

      {/* Monthly Payroll Summary + Charts */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 lg:col-span-1 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-blue-600" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Monthly Payroll Summary
              </h2>
            </div>
            <Chip
              label={monthlyPayrollSummary.status.replace(/_/g, ' ')}
              size="small"
              color={
                monthlyPayrollSummary.status === 'PAID'
                  ? 'success'
                  : monthlyPayrollSummary.status === 'APPROVED'
                  ? 'primary'
                  : 'default'
              }
            />
          </div>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Period: {monthName}
          </p>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Employees Processed</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {monthlyPayrollSummary.totalEmployees}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Gross Payroll</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {formatCurrency(monthlyPayrollSummary.totalGrossPay)}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Total Deductions</span>
              <span className="font-semibold text-rose-600">
                -{formatCurrency(monthlyPayrollSummary.totalDeductions)}
              </span>
            </div>
            <div className="flex justify-between pt-1">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Net Payable
              </span>
              <span className="text-base font-bold text-emerald-600">
                {formatCurrency(monthlyPayrollSummary.totalNetPay)}
              </span>
            </div>
          </div>
        </div>

        {/* 7-Day Attendance Statistics */}
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
            Attendance Statistics (Last 7 Days)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={attendanceStatistics}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="present" name="Present" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="late" name="Late" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="onLeave" name="On Leave" fill="#6366f1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="absent" name="Absent" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Department Distribution & Celebrations & Recent Activity */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
        {/* Department-wise Employees */}
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
            Department-wise Employees
          </h2>
          {departmentWiseEmployees.length === 0 ? (
            <EmptyState
              title="No department data"
              description="Add departments and employees to view headcount distribution."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={departmentWiseEmployees}
                    dataKey="count"
                    nameKey="department"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {departmentWiseEmployees.map((entry, index) => (
                      <Cell
                        key={entry.department}
                        fill={CHART_COLORS[index % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Upcoming Birthdays & Work Anniversaries */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center gap-2">
              <Cake className="h-4 w-4 text-pink-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Upcoming Birthdays
              </h2>
            </div>
            {upcomingBirthdays.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No birthdays in the next 30 days.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {upcomingBirthdays.map((emp) => (
                  <li key={emp.id} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      <Avatar src={emp.profilePhoto} sx={{ width: 28, height: 28, fontSize: 11 }}>
                        {emp.name[0]}
                      </Avatar>
                      <div>
                        <p className="font-medium text-slate-800 dark:text-slate-100">
                          {emp.name}
                        </p>
                        <p className="text-[11px] text-slate-500">{emp.department}</p>
                      </div>
                    </div>
                    <span className="rounded-full bg-pink-50 px-2 py-0.5 text-[11px] font-medium text-pink-600 dark:bg-pink-950/60 dark:text-pink-300">
                      {emp.daysUntil === 0 ? 'Today' : `In ${emp.daysUntil}d`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center gap-2">
              <Award className="h-4 w-4 text-amber-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Work Anniversaries
              </h2>
            </div>
            {workAnniversaries.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No work anniversaries in the next 30 days.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {workAnniversaries.map((emp) => (
                  <li key={emp.id} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      <Avatar src={emp.profilePhoto} sx={{ width: 28, height: 28, fontSize: 11 }}>
                        {emp.name[0]}
                      </Avatar>
                      <div>
                        <p className="font-medium text-slate-800 dark:text-slate-100">
                          {emp.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {emp.years} {emp.years === 1 ? 'year' : 'years'} • {emp.department}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                      {emp.daysUntil === 0 ? 'Today' : `In ${emp.daysUntil}d`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Recent Activities */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent Activities
            </h2>
          </div>
          {recentActivities.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No recent activity recorded yet.
            </p>
          ) : (
            <ul className="space-y-3">
              {recentActivities.map((act) => (
                <li
                  key={act.id}
                  className="border-b border-slate-100 pb-2.5 last:border-0 last:pb-0 dark:border-slate-800"
                >
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                    {act.description}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      {act.module} • {act.action}
                    </span>
                    <span>
                      {new Date(act.createdAt).toLocaleString('en-IN', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
    </PermissionGuard>
  );
}
