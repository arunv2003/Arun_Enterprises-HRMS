'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Autocomplete from '@mui/material/Autocomplete';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import MenuItem from '@mui/material/MenuItem';
import Pagination from '@mui/material/Pagination';
import TextField from '@mui/material/TextField';
import { CalendarDays, CheckCircle2, Clock, List, LogIn, LogOut } from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/LoadingSkeleton';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';
import {
  AttendanceCalendar,
  type CalendarHolidayItem,
} from '@/views/attendance/AttendanceCalendar';

interface AttendanceRow {
  _id: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  status: 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'ON_LEAVE' | 'HOLIDAY' | 'WEEKEND';
  isLate?: boolean;
  lateMinutes?: number;
  workMinutes: number;
  latitude?: number;
  longitude?: number;
  distanceMeters?: number;
  notes?: string;
  employee?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
}

interface EmployeeOption {
  _id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
}

const STATUS_COLOR_MAP: Record<
  AttendanceRow['status'],
  'success' | 'error' | 'warning' | 'info' | 'default'
> = {
  PRESENT: 'success',
  ABSENT: 'error',
  HALF_DAY: 'warning',
  ON_LEAVE: 'info',
  HOLIDAY: 'default',
  WEEKEND: 'default',
};

function formatTime(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatWorkHours(minutes: number): string {
  if (!minutes || minutes <= 0) return '—';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs}h ${mins}m`;
}

export function AttendanceView() {
  const can = useAuthStore((s) => s.can);
  const addToast = useUIStore((s) => s.addToast);

  const [items, setItems] = useState<AttendanceRow[]>([]);
  const [todayRecord, setTodayRecord] = useState<AttendanceRow | null>(null);
  const [canViewAll, setCanViewAll] = useState(false);
  const [isReportingManager, setIsReportingManager] = useState(false);
  const [canSelectEmployee, setCanSelectEmployee] = useState(false);
  const [myEmployeeId, setMyEmployeeId] = useState<string | null>(null);
  const [employeeOptions, setEmployeeOptions] = useState<EmployeeOption[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [loading, setLoading] = useState(true);
  const [marking, setMarking] = useState(false);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [statusFilter, setStatusFilter] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('calendar');
  const [workingDays, setWorkingDays] = useState<string[]>([
    'MON',
    'TUE',
    'WED',
    'THU',
    'FRI',
  ]);
  const [holidays, setHolidays] = useState<CalendarHolidayItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: viewMode === 'calendar' ? '1' : String(page),
        limit: viewMode === 'calendar' ? '100' : '15',
      });
      if (month) params.set('month', month);
      if (statusFilter) params.set('status', statusFilter);
      if (selectedEmployeeId) params.set('employeeId', selectedEmployeeId);

      const res = await fetch(`/api/attendance?${params.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        const data = json.data;
        if (Array.isArray(data)) {
          setItems(data);
          setTotalPages(json.meta?.totalPages ?? 1);
        } else {
          setItems(data.items ?? []);
          setTodayRecord(data.todayRecord ?? null);
          setCanViewAll(Boolean(data.canViewAll));
          setIsReportingManager(Boolean(data.isReportingManager));
          setCanSelectEmployee(
            Boolean(data.canSelectEmployee ?? data.canViewAll)
          );
          setMyEmployeeId(data.myEmployeeId ?? null);
          if (Array.isArray(data.employeeOptions)) {
            setEmployeeOptions(data.employeeOptions);
          }
          if (Array.isArray(data.workingDays)) {
            setWorkingDays(data.workingDays);
          }
          if (Array.isArray(data.holidays)) {
            setHolidays(data.holidays);
          }
          setTotalPages(data.meta?.totalPages ?? 1);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [page, month, statusFilter, selectedEmployeeId, viewMode]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getCurrentPosition = (): Promise<{ latitude: number; longitude: number }> =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by your browser'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
          });
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            reject(new Error('Location permission denied. Please allow GPS access to mark attendance.'));
          } else {
            reject(new Error('Unable to fetch your current location. Please try again.'));
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });

  const handleMarkAttendance = async (action: 'CHECK_IN' | 'CHECK_OUT') => {
    setMarking(true);
    try {
      let coords: { latitude: number; longitude: number } | undefined;
      try {
        coords = await getCurrentPosition();
      } catch (locErr) {
        addToast(
          locErr instanceof Error ? locErr.message : 'Location access is required',
          'error'
        );
        return;
      }

      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action,
          latitude: coords.latitude,
          longitude: coords.longitude,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to mark attendance', 'error');
        return;
      }
      addToast(
        action === 'CHECK_IN'
          ? 'Attendance marked (Checked In)'
          : 'Checked Out successfully',
        'success'
      );
      await loadData();
    } catch {
      addToast('Network error while marking attendance', 'error');
    } finally {
      setMarking(false);
    }
  };

  const canCreate = can('ATTENDANCE', 'CREATE');
  const hasCheckedIn = Boolean(todayRecord?.checkIn);
  const hasCheckedOut = Boolean(todayRecord?.checkOut);

  const summaryBadges = useMemo(() => {
    const safeMonth = /^\d{4}-\d{2}$/.test(month)
      ? month
      : new Date().toISOString().slice(0, 7);
    const y = Number(safeMonth.slice(0, 4));
    const m = Number(safeMonth.slice(5, 7)) - 1;
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const dayCodes = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
    const activeSet = new Set(
      workingDays.length > 0 ? workingDays : ['MON', 'TUE', 'WED', 'THU', 'FRI']
    );

    let weeklyOffCount = 0;
    for (let d = 1; d <= daysInMonth; d += 1) {
      const code = dayCodes[new Date(Date.UTC(y, m, d)).getUTCDay()] ?? 'MON';
      if (!activeSet.has(code)) weeklyOffCount += 1;
    }

    return [
      {
        key: 'PRESENT',
        label: 'Present',
        count: items.filter((r) => r.status === 'PRESENT').length,
        pillClass:
          'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
        badgeClass: 'bg-emerald-600 text-white',
      },
      {
        key: 'LATE',
        label: 'Late',
        count: items.filter((r) => Boolean(r.isLate)).length,
        pillClass:
          'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-300',
        badgeClass: 'bg-orange-600 text-white',
      },
      {
        key: 'ABSENT',
        label: 'Absent',
        count: items.filter((r) => r.status === 'ABSENT').length,
        pillClass:
          'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300',
        badgeClass: 'bg-red-600 text-white',
      },
      {
        key: 'HALF_DAY',
        label: 'Half Day',
        count: items.filter((r) => r.status === 'HALF_DAY').length,
        pillClass:
          'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
        badgeClass: 'bg-amber-600 text-white',
      },
      {
        key: 'ON_LEAVE',
        label: 'On Leave',
        count: items.filter((r) => r.status === 'ON_LEAVE').length,
        pillClass:
          'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300',
        badgeClass: 'bg-sky-600 text-white',
      },
      {
        key: 'HOLIDAY',
        label: 'Holiday',
        count: holidays.length,
        pillClass:
          'border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-800 dark:bg-purple-950/40 dark:text-purple-300',
        badgeClass: 'bg-purple-600 text-white',
      },
      {
        key: 'WEEKEND',
        label: 'Weekly Off',
        count: weeklyOffCount,
        pillClass:
          'border-pink-200 bg-pink-50 text-pink-700 dark:border-pink-800 dark:bg-pink-950/40 dark:text-pink-300',
        badgeClass: 'bg-pink-600 text-white',
      },
    ];
  }, [items, holidays, month, workingDays]);

  return (
    <PermissionGuard moduleCode="ATTENDANCE" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Attendance Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Daily check-in/out, monthly attendance logs, and working hours
            </p>
          </div>
          {canCreate && (
            <div className="flex items-center gap-2">
              {!hasCheckedIn ? (
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<LogIn className="h-4 w-4" />}
                  disabled={marking}
                  onClick={() => handleMarkAttendance('CHECK_IN')}
                  sx={{ textTransform: 'none' }}
                >
                  {marking ? 'Marking...' : 'Mark Attendance (Check In)'}
                </Button>
              ) : !hasCheckedOut ? (
                <Button
                  size="small"
                  variant="outlined"
                  color="warning"
                  startIcon={<LogOut className="h-4 w-4" />}
                  disabled={marking}
                  onClick={() => handleMarkAttendance('CHECK_OUT')}
                  sx={{ textTransform: 'none' }}
                >
                  {marking ? 'Checking Out...' : 'Check Out'}
                </Button>
              ) : (
                <Chip
                  icon={<CheckCircle2 className="h-4 w-4" />}
                  label="Today's Attendance Completed"
                  color="success"
                  variant="outlined"
                />
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Today</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
              {new Date().toLocaleDateString()}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Check In</p>
            <p className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-white">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {formatTime(todayRecord?.checkIn)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Check Out</p>
            <p className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-white">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {formatTime(todayRecord?.checkOut)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Status</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              {todayRecord ? (
                <>
                  <Chip
                    label={todayRecord.status}
                    size="small"
                    color={STATUS_COLOR_MAP[todayRecord.status]}
                    variant="outlined"
                  />
                  {todayRecord.isLate && (
                    <Chip
                      label={`Late (${todayRecord.lateMinutes ?? 0}m)`}
                      size="small"
                      color="warning"
                      variant="outlined"
                    />
                  )}
                </>
              ) : (
                <Chip label="Not Marked" size="small" variant="outlined" />
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {summaryBadges.map((b) => (
              <span
                key={b.key}
                className={`relative inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${b.pillClass}`}
              >
                {b.label}
                <span
                  className={`absolute -top-2 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-none font-bold shadow-sm ${b.badgeClass}`}
                >
                  {b.count}
                </span>
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {canSelectEmployee && (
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
                getOptionLabel={(opt) => {
                  const base = `${opt.firstName} ${opt.lastName} (${opt.employeeCode})`;
                  return myEmployeeId && opt._id === myEmployeeId
                    ? `${base} — Me`
                    : base;
                }}
                isOptionEqualToValue={(opt, val) => opt._id === val._id}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Employee"
                    placeholder={
                      canViewAll
                        ? 'All Employees'
                        : isReportingManager
                          ? 'All Team (Me & Reports)'
                          : 'Select Employee'
                    }
                  />
                )}
              />
            )}
            <TextField
              label="Month"
              type="month"
              size="small"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setPage(1);
              }}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              select
              label="Status"
              size="small"
              sx={{ minWidth: 160 }}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <MenuItem value="">All Statuses</MenuItem>
              <MenuItem value="PRESENT">Present</MenuItem>
              <MenuItem value="ABSENT">Absent</MenuItem>
              <MenuItem value="HALF_DAY">Half Day</MenuItem>
              <MenuItem value="ON_LEAVE">On Leave</MenuItem>
            </TextField>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('calendar');
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                viewMode === 'calendar'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Calendar
            </button>
          </div>
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : viewMode === 'calendar' ? (
          <AttendanceCalendar
            month={month}
            items={items}
            canViewAll={canSelectEmployee}
            workingDays={workingDays}
            holidays={holidays}
          />
        ) : items.length === 0 ? (
          <EmptyState
            title="No attendance records found"
            description="Mark your attendance or adjust the month/status filters."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  {canSelectEmployee && <th className="px-4 py-3">Employee</th>}
                  <th className="px-4 py-3">Check In</th>
                  <th className="px-4 py-3">Check Out</th>
                  <th className="px-4 py-3">Work Hours</th>
                  <th className="px-4 py-3">Distance</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((row) => (
                  <tr key={row._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      {new Date(row.date).toLocaleDateString()}
                    </td>
                    {canSelectEmployee && (
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                        {row.employee
                          ? `${row.employee.firstName} ${row.employee.lastName} (${row.employee.employeeCode})`
                          : '—'}
                      </td>
                    )}
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {formatTime(row.checkIn)}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {formatTime(row.checkOut)}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {formatWorkHours(row.workMinutes)}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {typeof row.distanceMeters === 'number'
                        ? `${row.distanceMeters} m`
                        : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Chip
                          label={row.status}
                          size="small"
                          color={STATUS_COLOR_MAP[row.status]}
                          variant="outlined"
                        />
                        {row.isLate && (
                          <Chip
                            label={`Late (${row.lateMinutes ?? 0}m)`}
                            size="small"
                            color="warning"
                            variant="outlined"
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {viewMode === 'list' && totalPages > 1 && (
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
      </div>
    </PermissionGuard>
  );
}
