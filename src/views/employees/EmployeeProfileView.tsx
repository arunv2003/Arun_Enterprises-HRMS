'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import { ArrowLeft, Mail, Phone, Save } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';

interface ProfilePayload {
  employee: {
    _id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    email: string;
    mobileNumber: string;
    profilePhoto?: string;
    dateOfBirth?: string;
    gender?: string;
    maritalStatus?: string;
    bloodGroup?: string;
    joiningDate: string;
    employmentType: string;
    employmentStatus: string;
    department?: { name: string; code: string };
    designation?: { title: string; code: string; level?: number };
    branch?: { name: string; code: string; city: string; state: string };
    reportingManager?: {
      firstName: string;
      lastName: string;
      employeeCode: string;
      email: string;
    };
    address?: {
      currentAddress?: string;
      permanentAddress?: string;
      city?: string;
      state?: string;
      country?: string;
      postalCode?: string;
    };
    emergencyContact?: {
      name?: string;
      relationship?: string;
      phone?: string;
    };
    documents?: Array<{
      _id?: string;
      title: string;
      type: string;
      url: string;
      uploadedAt: string;
    }>;
  };
  attendance: Array<{
    _id: string;
    date: string;
    status: string;
    isLate: boolean;
    workMinutes: number;
  }>;
  leaves: Array<{
    _id: string;
    startDate: string;
    endDate: string;
    totalDays: number;
    status: string;
    reason: string;
  }>;
  activityLogs: Array<{
    _id: string;
    action: string;
    description: string;
    actorEmail: string;
    createdAt: string;
  }>;
}

const TABS = [
  'Overview',
  'Personal Information',
  'Employment Details',
  'Attendance',
  'Leaves',
  'Salary',
  'Documents',
  'Performance',
  'Assets',
  'Activity History',
];

export function EmployeeProfileView({ employeeId }: { employeeId: string }) {
  const can = useAuthStore((s) => s.can);
  const addToast = useUIStore((s) => s.addToast);

  const [tab, setTab] = useState(0);
  const [profile, setProfile] = useState<ProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Sensitive salary/bank state
  const [sensitiveLoaded, setSensitiveLoaded] = useState(false);
  const [sensitiveError, setSensitiveError] = useState<string | null>(null);
  const [salaryInfo, setSalaryInfo] = useState({
    ctc: 0,
    basicSalary: 0,
    hra: 0,
    allowances: 0,
  });
  const [bankInfo, setBankInfo] = useState({
    accountHolderName: '',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    panNumber: '',
    uanNumber: '',
  });
  const [savingSensitive, setSavingSensitive] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/employees/${employeeId}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Failed to load employee profile');
      }
      setProfile(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load profile');
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (tab === 5 && !sensitiveLoaded) {
      fetch(`/api/employees/${employeeId}/sensitive`, { credentials: 'include' })
        .then((r) => r.json())
        .then((json) => {
          if (json.success) {
            setSalaryInfo({
              ctc: json.data.salaryInfo?.ctc ?? 0,
              basicSalary: json.data.salaryInfo?.basicSalary ?? 0,
              hra: json.data.salaryInfo?.hra ?? 0,
              allowances: json.data.salaryInfo?.allowances ?? 0,
            });
            setBankInfo({
              accountHolderName: json.data.bankInfo?.accountHolderName ?? '',
              bankName: json.data.bankName ?? json.data.bankInfo?.bankName ?? '',
              accountNumber: json.data.bankInfo?.accountNumber ?? '',
              ifscCode: json.data.bankInfo?.ifscCode ?? '',
              panNumber: json.data.bankInfo?.panNumber ?? '',
              uanNumber: json.data.bankInfo?.uanNumber ?? '',
            });
          } else {
            setSensitiveError(json.error?.message || 'Restricted');
          }
        })
        .catch(() => setSensitiveError('Unable to load salary information'))
        .finally(() => setSensitiveLoaded(true));
    }
  }, [tab, employeeId, sensitiveLoaded]);

  const handleSaveSensitive = async () => {
    setSavingSensitive(true);
    try {
      const res = await fetch(`/api/employees/${employeeId}/sensitive`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ salaryInfo, bankInfo }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Failed to save salary details');
      }
      addToast('Salary & bank information updated', 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSavingSensitive(false);
    }
  };

  if (loading) return <DashboardSkeleton />;
  if (error || !profile) {
    return (
      <div className="space-y-4">
        <Link href="/employees">
          <Button startIcon={<ArrowLeft className="h-4 w-4" />} sx={{ textTransform: 'none' }}>
            Back to Employees
          </Button>
        </Link>
        <Alert severity="error">{error || 'Employee not found'}</Alert>
      </div>
    );
  }

  const { employee, attendance, leaves, activityLogs } = profile;
  const canEditSensitive = can('PAYROLL', 'EDIT') || can('EMPLOYEE', 'MANAGE');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/employees">
          <Button
            size="small"
            startIcon={<ArrowLeft className="h-4 w-4" />}
            sx={{ textTransform: 'none' }}
          >
            Back to Employees
          </Button>
        </Link>
      </div>

      {/* Header Card */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-4">
          <Avatar
            src={employee.profilePhoto}
            sx={{ width: 64, height: 64, fontSize: 22, bgcolor: '#2563eb' }}
          >
            {employee.firstName[0]}
            {employee.lastName[0]}
          </Avatar>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                {employee.firstName} {employee.lastName}
              </h1>
              <Chip label={employee.employeeCode} size="small" variant="outlined" />
              <Chip
                label={employee.employmentStatus.replace(/_/g, ' ')}
                size="small"
                color={employee.employmentStatus === 'ACTIVE' ? 'success' : 'warning'}
              />
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {employee.designation?.title || 'No Designation'} •{' '}
              {employee.department?.name || 'No Department'} •{' '}
              {employee.branch?.name || 'No Branch'}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3.5 w-3.5" /> {employee.email}
              </span>
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5" /> {employee.mobileNumber}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 10 Tabs */}
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <Tabs
          value={tab}
          onChange={(_e, v) => setTab(v)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ borderBottom: 1, borderColor: 'divider', px: 2 }}
        >
          {TABS.map((label) => (
            <Tab key={label} label={label} sx={{ textTransform: 'none', fontSize: 13 }} />
          ))}
        </Tabs>

        <div className="p-5">
          {tab === 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-sm">
              <div className="rounded-lg border border-slate-100 p-4 dark:border-slate-800">
                <p className="text-xs text-slate-500">Joining Date</p>
                <p className="mt-1 font-semibold">
                  {new Date(employee.joiningDate).toLocaleDateString('en-IN')}
                </p>
              </div>
              <div className="rounded-lg border border-slate-100 p-4 dark:border-slate-800">
                <p className="text-xs text-slate-500">Employment Type</p>
                <p className="mt-1 font-semibold">
                  {employee.employmentType.replace(/_/g, ' ')}
                </p>
              </div>
              <div className="rounded-lg border border-slate-100 p-4 dark:border-slate-800">
                <p className="text-xs text-slate-500">Reporting Manager</p>
                <p className="mt-1 font-semibold">
                  {employee.reportingManager
                    ? `${employee.reportingManager.firstName} ${employee.reportingManager.lastName}`
                    : 'Not Assigned'}
                </p>
              </div>
            </div>
          )}

          {tab === 1 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              <div>
                <p className="text-xs text-slate-500">Date of Birth</p>
                <p className="font-medium">
                  {employee.dateOfBirth
                    ? new Date(employee.dateOfBirth).toLocaleDateString('en-IN')
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Gender</p>
                <p className="font-medium">{employee.gender || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Marital Status</p>
                <p className="font-medium">{employee.maritalStatus || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Blood Group</p>
                <p className="font-medium">{employee.bloodGroup || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Address</p>
                <p className="font-medium">
                  {employee.address?.currentAddress || '—'}{' '}
                  {employee.address?.city ? `, ${employee.address.city}` : ''}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Emergency Contact</p>
                <p className="font-medium">
                  {employee.emergencyContact?.name
                    ? `${employee.emergencyContact.name} (${employee.emergencyContact.relationship || ''}) • ${employee.emergencyContact.phone || ''}`
                    : '—'}
                </p>
              </div>
            </div>
          )}

          {tab === 2 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              <div>
                <p className="text-xs text-slate-500">Department</p>
                <p className="font-medium">{employee.department?.name || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Designation</p>
                <p className="font-medium">{employee.designation?.title || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Branch</p>
                <p className="font-medium">{employee.branch?.name || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Joining Date</p>
                <p className="font-medium">
                  {new Date(employee.joiningDate).toLocaleDateString('en-IN')}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Employment Type</p>
                <p className="font-medium">{employee.employmentType}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <p className="font-medium">{employee.employmentStatus}</p>
              </div>
            </div>
          )}

          {tab === 3 && (
            attendance.length === 0 ? (
              <EmptyState title="No attendance records" />
            ) : (
              <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
                {attendance.map((a) => (
                  <li key={a._id} className="flex items-center justify-between py-2.5">
                    <span>{new Date(a.date).toLocaleDateString('en-IN')}</span>
                    <Chip label={a.status} size="small" variant="outlined" />
                  </li>
                ))}
              </ul>
            )
          )}

          {tab === 4 && (
            leaves.length === 0 ? (
              <EmptyState title="No leave applications" />
            ) : (
              <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
                {leaves.map((l) => (
                  <li key={l._id} className="flex items-center justify-between py-2.5">
                    <span>
                      {new Date(l.startDate).toLocaleDateString('en-IN')} –{' '}
                      {new Date(l.endDate).toLocaleDateString('en-IN')} ({l.totalDays}d)
                    </span>
                    <Chip label={l.status} size="small" variant="outlined" />
                  </li>
                ))}
              </ul>
            )
          )}

          {tab === 5 && (
            sensitiveError ? (
              <Alert severity="warning">{sensitiveError}</Alert>
            ) : (
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <TextField
                    label="Annual CTC (INR)"
                    type="number"
                    size="small"
                    disabled={!canEditSensitive}
                    value={salaryInfo.ctc}
                    onChange={(e) => setSalaryInfo({ ...salaryInfo, ctc: Number(e.target.value) })}
                  />
                  <TextField
                    label="Basic Salary (Monthly)"
                    type="number"
                    size="small"
                    disabled={!canEditSensitive}
                    value={salaryInfo.basicSalary}
                    onChange={(e) =>
                      setSalaryInfo({ ...salaryInfo, basicSalary: Number(e.target.value) })
                    }
                  />
                  <TextField
                    label="HRA (Monthly)"
                    type="number"
                    size="small"
                    disabled={!canEditSensitive}
                    value={salaryInfo.hra}
                    onChange={(e) => setSalaryInfo({ ...salaryInfo, hra: Number(e.target.value) })}
                  />
                  <TextField
                    label="Allowances (Monthly)"
                    type="number"
                    size="small"
                    disabled={!canEditSensitive}
                    value={salaryInfo.allowances}
                    onChange={(e) =>
                      setSalaryInfo({ ...salaryInfo, allowances: Number(e.target.value) })
                    }
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <TextField
                    label="Bank Name"
                    size="small"
                    disabled={!canEditSensitive}
                    value={bankInfo.bankName}
                    onChange={(e) => setBankInfo({ ...bankInfo, bankName: e.target.value })}
                  />
                  <TextField
                    label="Account Number"
                    size="small"
                    disabled={!canEditSensitive}
                    value={bankInfo.accountNumber}
                    onChange={(e) => setBankInfo({ ...bankInfo, accountNumber: e.target.value })}
                  />
                  <TextField
                    label="IFSC Code"
                    size="small"
                    disabled={!canEditSensitive}
                    value={bankInfo.ifscCode}
                    onChange={(e) =>
                      setBankInfo({ ...bankInfo, ifscCode: e.target.value.toUpperCase() })
                    }
                  />
                  <TextField
                    label="PAN Number"
                    size="small"
                    disabled={!canEditSensitive}
                    value={bankInfo.panNumber}
                    onChange={(e) =>
                      setBankInfo({ ...bankInfo, panNumber: e.target.value.toUpperCase() })
                    }
                  />
                  <TextField
                    label="UAN Number"
                    size="small"
                    disabled={!canEditSensitive}
                    value={bankInfo.uanNumber}
                    onChange={(e) => setBankInfo({ ...bankInfo, uanNumber: e.target.value })}
                  />
                </div>

                {canEditSensitive && (
                  <Button
                    variant="contained"
                    size="small"
                    disabled={savingSensitive}
                    onClick={handleSaveSensitive}
                    startIcon={<Save className="h-4 w-4" />}
                    sx={{ textTransform: 'none' }}
                  >
                    {savingSensitive ? 'Saving...' : 'Save Salary & Bank Info'}
                  </Button>
                )}
              </div>
            )
          )}

          {tab === 6 && (
            employee.documents && employee.documents.length > 0 ? (
              <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
                {employee.documents.map((doc, i) => (
                  <li key={doc._id || i} className="flex items-center justify-between py-2.5">
                    <span>{doc.title} ({doc.type})</span>
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 hover:underline"
                    >
                      View Document
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No documents uploaded" />
            )
          )}

          {tab === 7 && <EmptyState title="No performance reviews yet" />}
          {tab === 8 && <EmptyState title="No assets assigned" />}

          {tab === 9 && (
            activityLogs.length === 0 ? (
              <EmptyState title="No activity history" />
            ) : (
              <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
                {activityLogs.map((log) => (
                  <li key={log._id} className="py-2.5">
                    <p className="font-medium">{log.description}</p>
                    <p className="text-xs text-slate-500">
                      {log.actorEmail} • {new Date(log.createdAt).toLocaleString('en-IN')}
                    </p>
                  </li>
                ))}
              </ul>
            )
          )}
        </div>
      </div>
    </div>
  );
}
