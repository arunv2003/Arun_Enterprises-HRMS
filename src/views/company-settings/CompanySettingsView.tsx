'use client';

import React, { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import { Save } from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

interface CompanySettingData {
  companyName: string;
  legalName: string;
  email: string;
  phone?: string;
  website?: string;
  pan?: string;
  tan?: string;
  gstin?: string;
  currency: string;
  timezone: string;
  address: {
    line1: string;
    city: string;
    state: string;
    country: string;
    postalCode: string;
  };
  statutoryConfig: {
    pfEmployeeRate: number;
    pfEmployerRate: number;
    pfWageCeiling: number;
    esiEmployeeRate: number;
    esiEmployerRate: number;
    esiWageCeiling: number;
    professionalTaxEnabled: boolean;
    tdsEnabled: boolean;
  };
  leavePolicy?: {
    casualLeaveDays: number;
    sickLeaveDays: number;
    earnedLeaveDays: number;
    lossOfPayDays: number;
  };
  workingDays?: string[];
}

const DEFAULT_LEAVE_POLICY = {
  casualLeaveDays: 12,
  sickLeaveDays: 10,
  earnedLeaveDays: 15,
  lossOfPayDays: 0,
};

const DEFAULT_WORKING_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI'];

const WEEK_DAYS = [
  { code: 'MON', label: 'Mon' },
  { code: 'TUE', label: 'Tue' },
  { code: 'WED', label: 'Wed' },
  { code: 'THU', label: 'Thu' },
  { code: 'FRI', label: 'Fri' },
  { code: 'SAT', label: 'Sat' },
  { code: 'SUN', label: 'Sun' },
];

export function CompanySettingsView() {
  const can = useAuthStore((s) => s.can);
  const addToast = useUIStore((s) => s.addToast);
  const [data, setData] = useState<CompanySettingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/company-settings', { credentials: 'include' })
      .then((r) => r.json())
      .then((json) => {
        if (json.success && json.data) {
          setData({
            ...json.data,
            leavePolicy: {
              ...DEFAULT_LEAVE_POLICY,
              ...(json.data.leavePolicy ?? {}),
            },
            workingDays:
              Array.isArray(json.data.workingDays) && json.data.workingDays.length > 0
                ? json.data.workingDays
                : DEFAULT_WORKING_DAYS,
          });
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSaving(true);
    try {
      const res = await fetch('/api/company-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message || 'Save failed');
      setData(json.data);
      addToast('Company settings updated', 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <DashboardSkeleton />;

  const editable = can('COMPANY_SETTING', 'EDIT');

  return (
    <PermissionGuard moduleCode="COMPANY_SETTING" action="VIEW" pageMode>
      <form onSubmit={handleSave} className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Company Settings
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Single-organization profile and Indian statutory payroll configuration
            </p>
          </div>
          {editable && (
            <Button
              type="submit"
              variant="contained"
              disabled={saving}
              startIcon={<Save className="h-4 w-4" />}
              sx={{ textTransform: 'none' }}
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </Button>
          )}
        </div>

        {data && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Organization Profile
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <TextField
                  label="Company Name"
                  size="small"
                  fullWidth
                  disabled={!editable}
                  value={data.companyName}
                  onChange={(e) => setData({ ...data, companyName: e.target.value })}
                />
                <TextField
                  label="Legal Name"
                  size="small"
                  fullWidth
                  disabled={!editable}
                  value={data.legalName}
                  onChange={(e) => setData({ ...data, legalName: e.target.value })}
                />
                <TextField
                  label="Official Email"
                  size="small"
                  fullWidth
                  disabled={!editable}
                  value={data.email}
                  onChange={(e) => setData({ ...data, email: e.target.value })}
                />
                <TextField
                  label="Phone"
                  size="small"
                  fullWidth
                  disabled={!editable}
                  value={data.phone ?? ''}
                  onChange={(e) => setData({ ...data, phone: e.target.value })}
                />
                <TextField
                  label="PAN"
                  size="small"
                  fullWidth
                  disabled={!editable}
                  value={data.pan ?? ''}
                  onChange={(e) => setData({ ...data, pan: e.target.value.toUpperCase() })}
                />
                <TextField
                  label="GSTIN"
                  size="small"
                  fullWidth
                  disabled={!editable}
                  value={data.gstin ?? ''}
                  onChange={(e) => setData({ ...data, gstin: e.target.value.toUpperCase() })}
                />
              </div>
            </div>

            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Indian Statutory Configuration
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <TextField
                  label="PF Employee Rate (%)"
                  type="number"
                  size="small"
                  fullWidth
                  disabled={!editable}
                  value={data.statutoryConfig.pfEmployeeRate}
                  onChange={(e) =>
                    setData({
                      ...data,
                      statutoryConfig: {
                        ...data.statutoryConfig,
                        pfEmployeeRate: Number(e.target.value),
                      },
                    })
                  }
                />
                <TextField
                  label="PF Wage Ceiling (INR)"
                  type="number"
                  size="small"
                  fullWidth
                  disabled={!editable}
                  value={data.statutoryConfig.pfWageCeiling}
                  onChange={(e) =>
                    setData({
                      ...data,
                      statutoryConfig: {
                        ...data.statutoryConfig,
                        pfWageCeiling: Number(e.target.value),
                      },
                    })
                  }
                />
                <TextField
                  label="ESI Employee Rate (%)"
                  type="number"
                  size="small"
                  fullWidth
                  disabled={!editable}
                  value={data.statutoryConfig.esiEmployeeRate}
                  onChange={(e) =>
                    setData({
                      ...data,
                      statutoryConfig: {
                        ...data.statutoryConfig,
                        esiEmployeeRate: Number(e.target.value),
                      },
                    })
                  }
                />
                <TextField
                  label="ESI Wage Ceiling (INR)"
                  type="number"
                  size="small"
                  fullWidth
                  disabled={!editable}
                  value={data.statutoryConfig.esiWageCeiling}
                  onChange={(e) =>
                    setData({
                      ...data,
                      statutoryConfig: {
                        ...data.statutoryConfig,
                        esiWageCeiling: Number(e.target.value),
                      },
                    })
                  }
                />
                <FormControlLabel
                  control={
                    <Switch
                      disabled={!editable}
                      checked={data.statutoryConfig.professionalTaxEnabled}
                      onChange={(e) =>
                        setData({
                          ...data,
                          statutoryConfig: {
                            ...data.statutoryConfig,
                            professionalTaxEnabled: e.target.checked,
                          },
                        })
                      }
                    />
                  }
                  label="Professional Tax (PT)"
                />
                <FormControlLabel
                  control={
                    <Switch
                      disabled={!editable}
                      checked={data.statutoryConfig.tdsEnabled}
                      onChange={(e) =>
                        setData({
                          ...data,
                          statutoryConfig: {
                            ...data.statutoryConfig,
                            tdsEnabled: e.target.checked,
                          },
                        })
                      }
                    />
                  }
                  label="TDS Deduction"
                />
              </div>
            </div>

            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Leave Policy Configuration (Days / Year)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Configure annual leave quotas applied to employee leave balances
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <TextField
                  label="Casual Leave (CL)"
                  type="number"
                  size="small"
                  fullWidth
                  disabled={!editable}
                  inputProps={{ min: 0 }}
                  value={data.leavePolicy?.casualLeaveDays ?? 12}
                  onChange={(e) =>
                    setData({
                      ...data,
                      leavePolicy: {
                        ...DEFAULT_LEAVE_POLICY,
                        ...(data.leavePolicy ?? {}),
                        casualLeaveDays: Math.max(0, Number(e.target.value)),
                      },
                    })
                  }
                />
                <TextField
                  label="Sick Leave (SL)"
                  type="number"
                  size="small"
                  fullWidth
                  disabled={!editable}
                  inputProps={{ min: 0 }}
                  value={data.leavePolicy?.sickLeaveDays ?? 10}
                  onChange={(e) =>
                    setData({
                      ...data,
                      leavePolicy: {
                        ...DEFAULT_LEAVE_POLICY,
                        ...(data.leavePolicy ?? {}),
                        sickLeaveDays: Math.max(0, Number(e.target.value)),
                      },
                    })
                  }
                />
                <TextField
                  label="Earned Leave (EL)"
                  type="number"
                  size="small"
                  fullWidth
                  disabled={!editable}
                  inputProps={{ min: 0 }}
                  value={data.leavePolicy?.earnedLeaveDays ?? 15}
                  onChange={(e) =>
                    setData({
                      ...data,
                      leavePolicy: {
                        ...DEFAULT_LEAVE_POLICY,
                        ...(data.leavePolicy ?? {}),
                        earnedLeaveDays: Math.max(0, Number(e.target.value)),
                      },
                    })
                  }
                />
                <TextField
                  label="Loss of Pay (LWP)"
                  type="number"
                  size="small"
                  fullWidth
                  disabled={!editable}
                  inputProps={{ min: 0 }}
                  helperText="0 = unlimited unpaid"
                  value={data.leavePolicy?.lossOfPayDays ?? 0}
                  onChange={(e) =>
                    setData({
                      ...data,
                      leavePolicy: {
                        ...DEFAULT_LEAVE_POLICY,
                        ...(data.leavePolicy ?? {}),
                        lossOfPayDays: Math.max(0, Number(e.target.value)),
                      },
                    })
                  }
                />
              </div>

              <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Weekly Leave / Off Days
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Select the days of the week that are weekly off (not counted as leave days)
                    </p>
                  </div>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Working days:{' '}
                    {(data.workingDays ?? DEFAULT_WORKING_DAYS).length}/7
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {WEEK_DAYS.map((day) => {
                    const currentWorking = data.workingDays ?? DEFAULT_WORKING_DAYS;
                    const isWeeklyLeave = !currentWorking.includes(day.code);
                    return (
                      <button
                        key={day.code}
                        type="button"
                        disabled={!editable}
                        onClick={() => {
                          if (!editable) return;
                          const nextWorking = isWeeklyLeave
                            ? WEEK_DAYS.map((d) => d.code).filter(
                                (c) => c === day.code || currentWorking.includes(c)
                              )
                            : currentWorking.filter((c) => c !== day.code);
                          setData({
                            ...data,
                            workingDays: nextWorking,
                          });
                        }}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                          isWeeklyLeave
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-300'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        } ${!editable ? 'cursor-not-allowed opacity-60' : ''}`}
                      >
                        {day.label} {isWeeklyLeave ? '• Off' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </form>
    </PermissionGuard>
  );
}
