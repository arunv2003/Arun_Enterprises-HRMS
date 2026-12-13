'use client';

import React, { useMemo } from 'react';
import Tooltip from '@mui/material/Tooltip';

export interface CalendarAttendanceRecord {
  _id: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  status: 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'ON_LEAVE' | 'HOLIDAY' | 'WEEKEND';
  isLate?: boolean;
  lateMinutes?: number;
  workMinutes: number;
  employee?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
}

export interface CalendarHolidayItem {
  _id: string;
  name: string;
  date: string;
  type: 'PUBLIC' | 'OPTIONAL' | 'RESTRICTED';
  branch?: { _id: string; name: string };
}

interface AttendanceCalendarProps {
  month: string; // YYYY-MM
  items: CalendarAttendanceRecord[];
  canViewAll: boolean;
  workingDays?: string[];
  holidays?: CalendarHolidayItem[];
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_CODES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
const DEFAULT_WORKING_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI'];

const STATUS_BADGE_CLASSES: Record<CalendarAttendanceRecord['status'], string> = {
  PRESENT:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  ABSENT:
    'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
  HALF_DAY:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  ON_LEAVE:
    'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800',
  HOLIDAY:
    'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
  WEEKEND:
    'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/40 dark:text-pink-300 dark:border-pink-800',
};

const STATUS_LABEL: Record<CalendarAttendanceRecord['status'], string> = {
  PRESENT: 'Present',
  ABSENT: 'Absent',
  HALF_DAY: 'Half Day',
  ON_LEAVE: 'On Leave',
  HOLIDAY: 'Holiday',
  WEEKEND: 'Weekly Off',
};

function formatTime(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AttendanceCalendar({
  month,
  items,
  canViewAll,
  workingDays,
  holidays,
}: AttendanceCalendarProps) {
  const activeWorkingSet = useMemo(
    () =>
      new Set(
        workingDays && workingDays.length > 0 ? workingDays : DEFAULT_WORKING_DAYS
      ),
    [workingDays]
  );

  const holidaysByDay = useMemo(() => {
    const map = new Map<string, CalendarHolidayItem[]>();
    for (const h of holidays ?? []) {
      const key = h.date.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(h);
      map.set(key, list);
    }
    return map;
  }, [holidays]);
  const { year, monthIdx, daysInMonth, startDayOfWeek } = useMemo(() => {
    const safeMonth = /^\d{4}-\d{2}$/.test(month)
      ? month
      : new Date().toISOString().slice(0, 7);
    const y = Number(safeMonth.slice(0, 4));
    const m = Number(safeMonth.slice(5, 7)) - 1;
    const firstDay = new Date(Date.UTC(y, m, 1));
    const totalDays = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return {
      year: y,
      monthIdx: m,
      daysInMonth: totalDays,
      startDayOfWeek: firstDay.getUTCDay(),
    };
  }, [month]);

  const recordsByDay = useMemo(() => {
    const map = new Map<string, CalendarAttendanceRecord[]>();
    for (const rec of items) {
      const key = rec.date.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(rec);
      map.set(key, list);
    }
    return map;
  }, [items]);

  const todayKey = new Date().toISOString().slice(0, 10);

  const cells: Array<{ day: number | null; dateKey?: string }> = [];
  for (let i = 0; i < startDayOfWeek; i += 1) {
    cells.push({ day: null });
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const mm = String(monthIdx + 1).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    cells.push({ day: d, dateKey: `${year}-${mm}-${dd}` });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: null });
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {WEEKDAYS.map((day) => (
          <div key={day} className="py-1">
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-2">
        {cells.map((cell, idx) => {
          if (!cell.day || !cell.dateKey) {
            return (
              <div
                key={`empty-${idx}`}
                className="min-h-24 rounded-lg border border-dashed border-slate-100 bg-slate-50/40 dark:border-slate-800/60 dark:bg-slate-950/20"
              />
            );
          }

          const dayRecords = recordsByDay.get(cell.dateKey) ?? [];
          const dayHolidays = holidaysByDay.get(cell.dateKey) ?? [];
          const isToday = cell.dateKey === todayKey;
          const dayCode = DAY_CODES[new Date(`${cell.dateKey}T00:00:00.000Z`).getUTCDay()] ?? 'MON';
          const isWeeklyOff = !activeWorkingSet.has(dayCode);
          const hasHoliday = dayHolidays.length > 0;

          return (
            <div
              key={cell.dateKey}
              className={`flex min-h-24 flex-col justify-between rounded-lg border p-2 transition ${
                isToday
                  ? 'border-indigo-500 ring-1 ring-indigo-500/40 dark:border-indigo-400'
                  : hasHoliday
                    ? 'border-purple-200/80 bg-purple-50/40 dark:border-purple-900/60 dark:bg-purple-950/20'
                    : isWeeklyOff
                      ? 'border-pink-200/80 bg-pink-50/40 dark:border-pink-900/60 dark:bg-pink-950/20'
                      : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-xs font-semibold ${
                    isToday
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {cell.day}
                </span>
                {isToday && (
                  <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                    Today
                  </span>
                )}
              </div>

              <div className="mt-1.5 space-y-1">
                {dayHolidays.map((h) => (
                  <Tooltip
                    key={h._id}
                    title={`Holiday: ${h.name}${h.branch?.name ? ` (${h.branch.name})` : ' (All Branches)'}`}
                  >
                    <div
                      className={`truncate rounded border px-1.5 py-1 text-[11px] font-medium ${STATUS_BADGE_CLASSES.HOLIDAY}`}
                    >
                      {h.name}
                    </div>
                  </Tooltip>
                ))}
                {dayRecords.length === 0 ? (
                  !hasHoliday && isWeeklyOff ? (
                    <div
                      className={`rounded border px-1.5 py-1 text-[11px] font-medium ${STATUS_BADGE_CLASSES.WEEKEND}`}
                    >
                      Weekly Off
                    </div>
                  ) : null
                ) : !canViewAll || dayRecords.length === 1 ? (
                  dayRecords.slice(0, 1).map((rec) => (
                    <Tooltip
                      key={rec._id}
                      title={`${rec.employee ? `${rec.employee.firstName} ${rec.employee.lastName} • ` : ''}${STATUS_LABEL[rec.status]} | In: ${formatTime(rec.checkIn)} | Out: ${formatTime(rec.checkOut)}`}
                    >
                      <div
                        className={`rounded border px-1.5 py-1 text-[11px] font-medium ${STATUS_BADGE_CLASSES[rec.status]}`}
                      >
                        <div className="truncate">
                          {canViewAll && rec.employee
                            ? `${rec.employee.firstName}: ${STATUS_LABEL[rec.status]}`
                            : STATUS_LABEL[rec.status]}
                          {rec.isLate && (
                            <span className="ml-1 rounded bg-amber-100 px-1 text-[9px] font-semibold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                              Late {rec.lateMinutes ?? 0}m
                            </span>
                          )}
                        </div>
                        {(rec.checkIn || rec.checkOut) && (
                          <div className="mt-0.5 truncate text-[10px] opacity-80">
                            {formatTime(rec.checkIn)} – {formatTime(rec.checkOut)}
                          </div>
                        )}
                      </div>
                    </Tooltip>
                  ))
                ) : (
                  <div className="space-y-1">
                    {(['PRESENT', 'HALF_DAY', 'ON_LEAVE', 'ABSENT'] as const).map(
                      (status) => {
                        const count = dayRecords.filter(
                          (r) => r.status === status
                        ).length;
                        if (count === 0) return null;
                        return (
                          <div
                            key={status}
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${STATUS_BADGE_CLASSES[status]}`}
                          >
                            {count} {STATUS_LABEL[status]}
                          </div>
                        );
                      }
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
