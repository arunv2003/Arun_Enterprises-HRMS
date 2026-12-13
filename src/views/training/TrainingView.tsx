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
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Pagination from '@mui/material/Pagination';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/LoadingSkeleton';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import { useUIStore } from '@/store/ui.store';

type TrainingCategory =
  | 'TECHNICAL'
  | 'LEADERSHIP'
  | 'COMPLIANCE'
  | 'SOFT_SKILLS'
  | 'SAFETY'
  | 'ONBOARDING'
  | 'OTHER';
type TrainingMode = 'ONLINE' | 'CLASSROOM' | 'HYBRID' | 'SELF_PACED';
type TrainingStatus = 'UPCOMING' | 'ONGOING' | 'COMPLETED' | 'CANCELLED';
type EnrollmentStatus = 'ENROLLED' | 'IN_PROGRESS' | 'COMPLETED' | 'DROPPED';

interface ProgramRow {
  _id: string;
  title: string;
  code: string;
  category: TrainingCategory;
  mode: TrainingMode;
  instructor?: string;
  durationHours: number;
  startDate: string;
  endDate: string;
  maxParticipants?: number;
  department?: { _id: string; name: string };
  description?: string;
  status: TrainingStatus;
  enrollmentStats?: { total: number; completed: number };
}

interface EnrollmentRow {
  _id: string;
  program?: {
    _id: string;
    title: string;
    code: string;
    category: string;
    mode: string;
    durationHours: number;
  };
  employee?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    department?: { name: string };
  };
  status: EnrollmentStatus;
  progressPercent: number;
  score?: number;
  certificateUrl?: string;
  completedAt?: string;
  feedback?: string;
}

interface EmployeeOption {
  _id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
}

interface DepartmentOption {
  _id: string;
  name: string;
  code: string;
}

interface Capabilities {
  canViewAll: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canAssign: boolean;
}

const PROGRAM_STATUS_COLOR: Record<
  TrainingStatus,
  'info' | 'warning' | 'success' | 'error'
> = {
  UPCOMING: 'info',
  ONGOING: 'warning',
  COMPLETED: 'success',
  CANCELLED: 'error',
};

const ENROLL_STATUS_COLOR: Record<
  EnrollmentStatus,
  'default' | 'info' | 'success' | 'error'
> = {
  ENROLLED: 'default',
  IN_PROGRESS: 'info',
  COMPLETED: 'success',
  DROPPED: 'error',
};

function formatDate(dateStr?: string): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const EMPTY_PROGRAM_FORM = {
  title: '',
  code: '',
  category: 'TECHNICAL' as TrainingCategory,
  mode: 'ONLINE' as TrainingMode,
  instructor: '',
  durationHours: 8,
  startDate: new Date().toISOString().slice(0, 10),
  endDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  maxParticipants: '',
  department: '',
  description: '',
  status: 'UPCOMING' as TrainingStatus,
};

export function TrainingView() {
  const addToast = useUIStore((s) => s.addToast);
  const [tab, setTab] = useState(0);

  const [programs, setPrograms] = useState<ProgramRow[]>([]);
  const [programsLoading, setProgramsLoading] = useState(true);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [caps, setCaps] = useState<Capabilities>({
    canViewAll: false,
    canCreate: false,
    canEdit: false,
    canDelete: false,
    canAssign: false,
  });

  const [progSearch, setProgSearch] = useState('');
  const [progCategory, setProgCategory] = useState('');
  const [progStatus, setProgStatus] = useState('');

  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [enrollLoading, setEnrollLoading] = useState(true);
  const [myEmployeeId, setMyEmployeeId] = useState<string | null>(null);
  const [enrollSummary, setEnrollSummary] = useState({
    total: 0,
    inProgress: 0,
    completed: 0,
  });
  const [enrollProgFilter, setEnrollProgFilter] = useState('');
  const [enrollStatusFilter, setEnrollStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Program modal
  const [progDialogOpen, setProgDialogOpen] = useState(false);
  const [editingProg, setEditingProg] = useState<ProgramRow | null>(null);
  const [progForm, setProgForm] = useState(EMPTY_PROGRAM_FORM);
  const [savingProg, setSavingProg] = useState(false);
  const [deleteProgTarget, setDeleteProgTarget] = useState<ProgramRow | null>(null);

  // Assign / Enroll modal
  const [enrollDialogOpen, setEnrollDialogOpen] = useState(false);
  const [enrollForm, setEnrollForm] = useState({
    program: '',
    employees: [] as EmployeeOption[],
  });
  const [enrolling, setEnrolling] = useState(false);

  // Progress / Completion modal
  const [progressTarget, setProgressTarget] = useState<EnrollmentRow | null>(null);
  const [progressForm, setProgressForm] = useState({
    status: 'IN_PROGRESS' as EnrollmentStatus,
    progressPercent: 0,
    score: '',
    certificateUrl: '',
    feedback: '',
  });
  const [savingProgress, setSavingProgress] = useState(false);
  const [deleteEnrollTarget, setDeleteEnrollTarget] =
    useState<EnrollmentRow | null>(null);

  const loadPrograms = useCallback(async () => {
    setProgramsLoading(true);
    try {
      const qs = new URLSearchParams();
      if (progSearch.trim()) qs.set('search', progSearch.trim());
      if (progCategory) qs.set('category', progCategory);
      if (progStatus) qs.set('status', progStatus);

      const res = await fetch(`/api/training/programs?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setPrograms(json.data.items ?? []);
        if (json.data.options) {
          setDepartments(json.data.options.departments ?? []);
          setEmployees(json.data.options.employees ?? []);
        }
        if (json.data.capabilities) setCaps(json.data.capabilities);
      } else {
        addToast(json.error?.message || 'Failed to load training programs', 'error');
      }
    } finally {
      setProgramsLoading(false);
    }
  }, [progSearch, progCategory, progStatus, addToast]);

  const loadEnrollments = useCallback(async () => {
    setEnrollLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '15',
      });
      if (enrollProgFilter) qs.set('program', enrollProgFilter);
      if (enrollStatusFilter) qs.set('status', enrollStatusFilter);

      const res = await fetch(`/api/training/enrollments?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setEnrollments(json.data.items ?? []);
        setMyEmployeeId(json.data.myEmployeeId ?? null);
        if (json.data.summary) setEnrollSummary(json.data.summary);
        setTotalPages(json.data.meta?.totalPages ?? 1);
      } else {
        addToast(json.error?.message || 'Failed to load enrollments', 'error');
      }
    } finally {
      setEnrollLoading(false);
    }
  }, [page, enrollProgFilter, enrollStatusFilter, addToast]);

  useEffect(() => {
    loadPrograms();
  }, [loadPrograms]);

  useEffect(() => {
    loadEnrollments();
  }, [loadEnrollments]);

  const activeProgramCount = useMemo(
    () =>
      programs.filter((p) => p.status === 'UPCOMING' || p.status === 'ONGOING').length,
    [programs]
  );

  const openCreateProg = () => {
    setEditingProg(null);
    setProgForm(EMPTY_PROGRAM_FORM);
    setProgDialogOpen(true);
  };

  const openEditProg = (row: ProgramRow) => {
    setEditingProg(row);
    setProgForm({
      title: row.title,
      code: row.code,
      category: row.category,
      mode: row.mode,
      instructor: row.instructor ?? '',
      durationHours: row.durationHours,
      startDate: row.startDate ? row.startDate.slice(0, 10) : '',
      endDate: row.endDate ? row.endDate.slice(0, 10) : '',
      maxParticipants:
        row.maxParticipants !== undefined ? String(row.maxParticipants) : '',
      department: row.department?._id ?? '',
      description: row.description ?? '',
      status: row.status,
    });
    setProgDialogOpen(true);
  };

  const handleSaveProg = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProg(true);
    try {
      const payload = {
        title: progForm.title,
        ...(editingProg ? {} : { code: progForm.code }),
        category: progForm.category,
        mode: progForm.mode,
        instructor: progForm.instructor || undefined,
        durationHours: Number(progForm.durationHours),
        startDate: progForm.startDate,
        endDate: progForm.endDate,
        maxParticipants: progForm.maxParticipants
          ? Number(progForm.maxParticipants)
          : undefined,
        department: progForm.department || undefined,
        description: progForm.description || undefined,
        status: progForm.status,
      };
      const url = editingProg
        ? `/api/training/programs/${editingProg._id}`
        : '/api/training/programs';
      const method = editingProg ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to save training program', 'error');
        return;
      }
      addToast(editingProg ? 'Program updated' : 'Training program created', 'success');
      setProgDialogOpen(false);
      await loadPrograms();
    } finally {
      setSavingProg(false);
    }
  };

  const handleDeleteProg = async () => {
    if (!deleteProgTarget) return;
    try {
      const res = await fetch(`/api/training/programs/${deleteProgTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to delete program', 'error');
        return;
      }
      addToast('Training program deleted', 'success');
      setDeleteProgTarget(null);
      await Promise.all([loadPrograms(), loadEnrollments()]);
    } catch {
      addToast('Network error deleting program', 'error');
    }
  };

  const openEnrollModal = (programId?: string) => {
    setEnrollForm({
      program: programId ?? programs[0]?._id ?? '',
      employees: [],
    });
    setEnrollDialogOpen(true);
  };

  const handleEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollForm.program || enrollForm.employees.length === 0) {
      addToast('Select a program and at least one employee', 'warning');
      return;
    }
    setEnrolling(true);
    try {
      const res = await fetch('/api/training/enrollments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          program: enrollForm.program,
          employees: enrollForm.employees.map((emp) => emp._id),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to enroll employees', 'error');
        return;
      }
      addToast(
        `Enrolled ${json.data?.enrolledCount ?? 0} employee(s) successfully`,
        'success'
      );
      setEnrollDialogOpen(false);
      await Promise.all([loadEnrollments(), loadPrograms()]);
    } finally {
      setEnrolling(false);
    }
  };

  const openProgressModal = (row: EnrollmentRow) => {
    setProgressTarget(row);
    setProgressForm({
      status: row.status,
      progressPercent: row.progressPercent ?? 0,
      score: row.score !== undefined ? String(row.score) : '',
      certificateUrl: row.certificateUrl ?? '',
      feedback: row.feedback ?? '',
    });
  };

  const handleSaveProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!progressTarget) return;
    setSavingProgress(true);
    try {
      const res = await fetch(`/api/training/enrollments/${progressTarget._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          status: progressForm.status,
          progressPercent: Number(progressForm.progressPercent),
          score: progressForm.score ? Number(progressForm.score) : undefined,
          certificateUrl: progressForm.certificateUrl || undefined,
          feedback: progressForm.feedback || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to update progress', 'error');
        return;
      }
      addToast('Training progress updated', 'success');
      setProgressTarget(null);
      await Promise.all([loadEnrollments(), loadPrograms()]);
    } finally {
      setSavingProgress(false);
    }
  };

  const handleDeleteEnroll = async () => {
    if (!deleteEnrollTarget) return;
    try {
      const res = await fetch(`/api/training/enrollments/${deleteEnrollTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to remove enrollment', 'error');
        return;
      }
      addToast('Enrollment removed', 'success');
      setDeleteEnrollTarget(null);
      await Promise.all([loadEnrollments(), loadPrograms()]);
    } catch {
      addToast('Network error removing enrollment', 'error');
    }
  };

  return (
    <PermissionGuard moduleCode="TRAINING" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Training Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Training programs, employee enrollments, progress tracking, and certifications
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {caps.canAssign && programs.length > 0 && (
              <Button
                size="small"
                variant="outlined"
                startIcon={<UserPlus className="h-4 w-4" />}
                onClick={() => openEnrollModal()}
                sx={{ textTransform: 'none' }}
              >
                Enroll Employees
              </Button>
            )}
            {caps.canCreate && (
              <Button
                size="small"
                variant="contained"
                startIcon={<Plus className="h-4 w-4" />}
                onClick={openCreateProg}
                sx={{ textTransform: 'none' }}
              >
                New Training Program
              </Button>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Active Programs</p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              {activeProgramCount}{' '}
              <span className="text-xs font-normal text-slate-500">
                / {programs.length} total
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Total Enrollments</p>
            <p className="mt-1 text-lg font-bold text-blue-600 dark:text-blue-400">
              {enrollSummary.total}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">In Progress</p>
            <p className="mt-1 text-lg font-bold text-amber-600 dark:text-amber-400">
              {enrollSummary.inProgress}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Completed</p>
            <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
              {enrollSummary.completed}
            </p>
          </div>
        </div>

        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          className="border-b border-slate-200 dark:border-slate-800"
        >
          <Tab label={`Training Programs (${programs.length})`} sx={{ textTransform: 'none' }} />
          <Tab
            label={`Enrollments & Completion (${enrollSummary.total})`}
            sx={{ textTransform: 'none' }}
          />
        </Tabs>

        {tab === 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <TextField
                label="Search program / instructor"
                size="small"
                sx={{ minWidth: 220 }}
                value={progSearch}
                onChange={(e) => setProgSearch(e.target.value)}
              />
              <TextField
                select
                label="Category"
                size="small"
                sx={{ minWidth: 160 }}
                value={progCategory}
                onChange={(e) => setProgCategory(e.target.value)}
              >
                <MenuItem value="">All Categories</MenuItem>
                <MenuItem value="TECHNICAL">Technical</MenuItem>
                <MenuItem value="LEADERSHIP">Leadership</MenuItem>
                <MenuItem value="COMPLIANCE">Compliance</MenuItem>
                <MenuItem value="SOFT_SKILLS">Soft Skills</MenuItem>
                <MenuItem value="SAFETY">Safety</MenuItem>
                <MenuItem value="ONBOARDING">Onboarding</MenuItem>
                <MenuItem value="OTHER">Other</MenuItem>
              </TextField>
              <TextField
                select
                label="Status"
                size="small"
                sx={{ minWidth: 150 }}
                value={progStatus}
                onChange={(e) => setProgStatus(e.target.value)}
              >
                <MenuItem value="">All Statuses</MenuItem>
                <MenuItem value="UPCOMING">Upcoming</MenuItem>
                <MenuItem value="ONGOING">Ongoing</MenuItem>
                <MenuItem value="COMPLETED">Completed</MenuItem>
                <MenuItem value="CANCELLED">Cancelled</MenuItem>
              </TextField>
            </div>

            {programsLoading ? (
              <TableSkeleton rows={4} />
            ) : programs.length === 0 ? (
              <EmptyState
                title="No training programs found"
                description={
                  caps.canCreate
                    ? 'Click "New Training Program" to schedule your first training.'
                    : 'No training programs match your filters.'
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Program</th>
                      <th className="px-4 py-3">Category / Mode</th>
                      <th className="px-4 py-3">Schedule &amp; Duration</th>
                      <th className="px-4 py-3">Enrolled</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {programs.map((p) => (
                      <tr
                        key={p._id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {p.title}
                          </div>
                          <div className="text-xs text-slate-500">
                            {p.code}
                            {p.instructor ? ` • Instructor: ${p.instructor}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          <div>{p.category.replace(/_/g, ' ')}</div>
                          <div className="text-slate-500">{p.mode.replace(/_/g, ' ')}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          <div>
                            {formatDate(p.startDate)} – {formatDate(p.endDate)}
                          </div>
                          <div className="text-slate-500">{p.durationHours} hrs</div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setEnrollProgFilter(p._id);
                              setPage(1);
                              setTab(1);
                            }}
                            className="cursor-pointer text-blue-600 hover:underline dark:text-blue-400"
                          >
                            {p.enrollmentStats?.total ?? 0} enrolled (
                            {p.enrollmentStats?.completed ?? 0} completed)
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <Chip
                            label={p.status}
                            size="small"
                            color={PROGRAM_STATUS_COLOR[p.status]}
                            variant="outlined"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            {caps.canAssign && (
                              <Tooltip title="Enroll Employees">
                                <IconButton
                                  size="small"
                                  color="primary"
                                  onClick={() => openEnrollModal(p._id)}
                                >
                                  <UserPlus className="h-4 w-4" />
                                </IconButton>
                              </Tooltip>
                            )}
                            {caps.canEdit && (
                              <Tooltip title="Edit Program">
                                <IconButton size="small" onClick={() => openEditProg(p)}>
                                  <Pencil className="h-4 w-4" />
                                </IconButton>
                              </Tooltip>
                            )}
                            {caps.canDelete && (
                              <Tooltip title="Delete Program">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => setDeleteProgTarget(p)}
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
          </div>
        )}

        {tab === 1 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <TextField
                select
                label="Training Program"
                size="small"
                sx={{ minWidth: 220 }}
                value={enrollProgFilter}
                onChange={(e) => {
                  setEnrollProgFilter(e.target.value);
                  setPage(1);
                }}
              >
                <MenuItem value="">All Programs</MenuItem>
                {programs.map((p) => (
                  <MenuItem key={p._id} value={p._id}>
                    {p.title} ({p.code})
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label="Status"
                size="small"
                sx={{ minWidth: 160 }}
                value={enrollStatusFilter}
                onChange={(e) => {
                  setEnrollStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <MenuItem value="">All Statuses</MenuItem>
                <MenuItem value="ENROLLED">Enrolled</MenuItem>
                <MenuItem value="IN_PROGRESS">In Progress</MenuItem>
                <MenuItem value="COMPLETED">Completed</MenuItem>
                <MenuItem value="DROPPED">Dropped</MenuItem>
              </TextField>
            </div>

            {enrollLoading ? (
              <TableSkeleton rows={5} />
            ) : enrollments.length === 0 ? (
              <EmptyState
                title="No training enrollments found"
                description={
                  caps.canAssign
                    ? 'Click "Enroll Employees" to assign a training program.'
                    : 'You are not enrolled in any training programs yet.'
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Program</th>
                      <th className="px-4 py-3">Progress</th>
                      <th className="px-4 py-3">Score</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {enrollments.map((en) => {
                      const isOwner = Boolean(
                        myEmployeeId && en.employee?._id === myEmployeeId
                      );
                      const canUpdate = isOwner || caps.canEdit || caps.canAssign;
                      return (
                        <tr
                          key={en._id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {en.employee
                                ? `${en.employee.firstName} ${en.employee.lastName} (${en.employee.employeeCode})`
                                : '—'}
                            </div>
                            <div className="text-xs text-slate-500">
                              {en.employee?.department?.name ?? '—'}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {en.program?.title ?? '—'}
                            </div>
                            <div className="text-slate-500">
                              {en.program?.category ?? ''} • {en.program?.durationHours ?? 0}{' '}
                              hrs
                            </div>
                          </td>
                          <td className="px-4 py-3" style={{ minWidth: 150 }}>
                            <div className="flex items-center gap-2">
                              <LinearProgress
                                variant="determinate"
                                value={en.progressPercent ?? 0}
                                sx={{ flex: 1, height: 6, borderRadius: 3 }}
                              />
                              <span className="text-xs font-medium">
                                {en.progressPercent ?? 0}%
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs font-medium">
                            {en.score !== undefined ? `${en.score}%` : '—'}
                          </td>
                          <td className="px-4 py-3">
                            <Chip
                              label={en.status.replace(/_/g, ' ')}
                              size="small"
                              color={ENROLL_STATUS_COLOR[en.status]}
                              variant="outlined"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              {en.certificateUrl && (
                                <Tooltip title="View Certificate">
                                  <IconButton
                                    size="small"
                                    color="success"
                                    href={en.certificateUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <Award className="h-4 w-4" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              {canUpdate && (
                                <Tooltip title="Update Progress / Completion">
                                  <IconButton
                                    size="small"
                                    color="primary"
                                    onClick={() => openProgressModal(en)}
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              {caps.canDelete && (
                                <Tooltip title="Remove Enrollment">
                                  <IconButton
                                    size="small"
                                    color="error"
                                    onClick={() => setDeleteEnrollTarget(en)}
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
          </div>
        )}

        {/* Create / Edit Training Program Dialog */}
        <Dialog
          open={progDialogOpen}
          onClose={() => setProgDialogOpen(false)}
          maxWidth="md"
          fullWidth
        >
          <form onSubmit={handleSaveProg}>
            <DialogTitle>
              {editingProg ? 'Edit Training Program' : 'New Training Program'}
            </DialogTitle>
            <DialogContent dividers>
              <div className="flex flex-col gap-4 pt-1">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    label="Program Title"
                    required
                    fullWidth
                    size="small"
                    value={progForm.title}
                    onChange={(e) =>
                      setProgForm({ ...progForm, title: e.target.value })
                    }
                  />
                  <TextField
                    label="Program Code"
                    required
                    fullWidth
                    disabled={Boolean(editingProg)}
                    size="small"
                    value={progForm.code}
                    onChange={(e) =>
                      setProgForm({ ...progForm, code: e.target.value })
                    }
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <TextField
                    select
                    label="Category"
                    fullWidth
                    size="small"
                    value={progForm.category}
                    onChange={(e) =>
                      setProgForm({
                        ...progForm,
                        category: e.target.value as TrainingCategory,
                      })
                    }
                  >
                    <MenuItem value="TECHNICAL">Technical</MenuItem>
                    <MenuItem value="LEADERSHIP">Leadership</MenuItem>
                    <MenuItem value="COMPLIANCE">Compliance</MenuItem>
                    <MenuItem value="SOFT_SKILLS">Soft Skills</MenuItem>
                    <MenuItem value="SAFETY">Safety</MenuItem>
                    <MenuItem value="ONBOARDING">Onboarding</MenuItem>
                    <MenuItem value="OTHER">Other</MenuItem>
                  </TextField>
                  <TextField
                    select
                    label="Mode"
                    fullWidth
                    size="small"
                    value={progForm.mode}
                    onChange={(e) =>
                      setProgForm({
                        ...progForm,
                        mode: e.target.value as TrainingMode,
                      })
                    }
                  >
                    <MenuItem value="ONLINE">Online</MenuItem>
                    <MenuItem value="CLASSROOM">Classroom</MenuItem>
                    <MenuItem value="HYBRID">Hybrid</MenuItem>
                    <MenuItem value="SELF_PACED">Self Paced</MenuItem>
                  </TextField>
                  <TextField
                    select
                    label="Status"
                    fullWidth
                    size="small"
                    value={progForm.status}
                    onChange={(e) =>
                      setProgForm({
                        ...progForm,
                        status: e.target.value as TrainingStatus,
                      })
                    }
                  >
                    <MenuItem value="UPCOMING">Upcoming</MenuItem>
                    <MenuItem value="ONGOING">Ongoing</MenuItem>
                    <MenuItem value="COMPLETED">Completed</MenuItem>
                    <MenuItem value="CANCELLED">Cancelled</MenuItem>
                  </TextField>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <TextField
                    label="Instructor"
                    fullWidth
                    size="small"
                    value={progForm.instructor}
                    onChange={(e) =>
                      setProgForm({ ...progForm, instructor: e.target.value })
                    }
                  />
                  <TextField
                    label="Duration (Hours)"
                    type="number"
                    required
                    fullWidth
                    size="small"
                    slotProps={{ htmlInput: { min: 0.5, step: 'any' } }}
                    value={progForm.durationHours}
                    onChange={(e) =>
                      setProgForm({
                        ...progForm,
                        durationHours: Math.max(0.5, Number(e.target.value)),
                      })
                    }
                  />
                  <TextField
                    label="Start Date"
                    type="date"
                    required
                    fullWidth
                    size="small"
                    slotProps={{ inputLabel: { shrink: true } }}
                    value={progForm.startDate}
                    onChange={(e) =>
                      setProgForm({ ...progForm, startDate: e.target.value })
                    }
                  />
                  <TextField
                    label="End Date"
                    type="date"
                    required
                    fullWidth
                    size="small"
                    slotProps={{ inputLabel: { shrink: true } }}
                    value={progForm.endDate}
                    onChange={(e) =>
                      setProgForm({ ...progForm, endDate: e.target.value })
                    }
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    select
                    label="Department (Optional)"
                    fullWidth
                    size="small"
                    value={progForm.department}
                    onChange={(e) =>
                      setProgForm({ ...progForm, department: e.target.value })
                    }
                  >
                    <MenuItem value="">All Departments</MenuItem>
                    {departments.map((d) => (
                      <MenuItem key={d._id} value={d._id}>
                        {d.name}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    label="Max Participants (Optional)"
                    type="number"
                    fullWidth
                    size="small"
                    slotProps={{ htmlInput: { min: 1 } }}
                    value={progForm.maxParticipants}
                    onChange={(e) =>
                      setProgForm({ ...progForm, maxParticipants: e.target.value })
                    }
                  />
                </div>
                <TextField
                  label="Description"
                  fullWidth
                  multiline
                  rows={2}
                  size="small"
                  value={progForm.description}
                  onChange={(e) =>
                    setProgForm({ ...progForm, description: e.target.value })
                  }
                />
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setProgDialogOpen(false)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={savingProg}>
                {savingProg ? 'Saving...' : 'Save Program'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        {/* Enroll Employees Dialog */}
        <Dialog
          open={enrollDialogOpen}
          onClose={() => setEnrollDialogOpen(false)}
          maxWidth="sm"
          fullWidth
        >
          <form onSubmit={handleEnrollSubmit}>
            <DialogTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5" />
              <span>Enroll Employees in Training</span>
            </DialogTitle>
            <DialogContent dividers>
              <div className="flex flex-col gap-4 pt-1">
                <TextField
                  select
                  label="Training Program"
                  required
                  fullWidth
                  size="small"
                  value={enrollForm.program}
                  onChange={(e) =>
                    setEnrollForm({ ...enrollForm, program: e.target.value })
                  }
                >
                  {programs.map((p) => (
                    <MenuItem key={p._id} value={p._id}>
                      {p.title} ({p.code})
                    </MenuItem>
                  ))}
                </TextField>
                <Autocomplete
                  multiple
                  size="small"
                  options={employees}
                  value={enrollForm.employees}
                  onChange={(_, vals) =>
                    setEnrollForm({ ...enrollForm, employees: vals })
                  }
                  getOptionLabel={(opt) =>
                    `${opt.firstName} ${opt.lastName} (${opt.employeeCode})`
                  }
                  isOptionEqualToValue={(opt, val) => opt._id === val._id}
                  renderInput={(params) => (
                    <TextField {...params} label="Select Employees" />
                  )}
                />
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setEnrollDialogOpen(false)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={enrolling}>
                {enrolling ? 'Enrolling...' : 'Enroll Selected'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        {/* Update Progress / Completion Dialog */}
        <Dialog
          open={Boolean(progressTarget)}
          onClose={() => setProgressTarget(null)}
          maxWidth="xs"
          fullWidth
        >
          <form onSubmit={handleSaveProgress}>
            <DialogTitle>Update Training Progress</DialogTitle>
            <DialogContent dividers>
              <div className="flex flex-col gap-4 pt-1">
                <p className="text-xs text-slate-500">
                  {progressTarget?.employee
                    ? `${progressTarget.employee.firstName} ${progressTarget.employee.lastName}`
                    : ''}{' '}
                  — {progressTarget?.program?.title ?? ''}
                </p>
                <TextField
                  select
                  label="Status"
                  fullWidth
                  size="small"
                  value={progressForm.status}
                  onChange={(e) =>
                    setProgressForm({
                      ...progressForm,
                      status: e.target.value as EnrollmentStatus,
                      progressPercent:
                        e.target.value === 'COMPLETED'
                          ? 100
                          : progressForm.progressPercent,
                    })
                  }
                >
                  <MenuItem value="ENROLLED">Enrolled</MenuItem>
                  <MenuItem value="IN_PROGRESS">In Progress</MenuItem>
                  <MenuItem value="COMPLETED">Completed</MenuItem>
                  <MenuItem value="DROPPED">Dropped</MenuItem>
                </TextField>
                <div className="grid grid-cols-2 gap-3">
                  <TextField
                    label="Progress (%)"
                    type="number"
                    fullWidth
                    size="small"
                    slotProps={{ htmlInput: { min: 0, max: 100 } }}
                    value={progressForm.progressPercent}
                    onChange={(e) =>
                      setProgressForm({
                        ...progressForm,
                        progressPercent: Math.min(
                          100,
                          Math.max(0, Number(e.target.value))
                        ),
                      })
                    }
                  />
                  <TextField
                    label="Score (%)"
                    type="number"
                    fullWidth
                    size="small"
                    slotProps={{ htmlInput: { min: 0, max: 100 } }}
                    value={progressForm.score}
                    onChange={(e) =>
                      setProgressForm({ ...progressForm, score: e.target.value })
                    }
                  />
                </div>
                <TextField
                  label="Certificate URL (Optional)"
                  fullWidth
                  size="small"
                  value={progressForm.certificateUrl}
                  onChange={(e) =>
                    setProgressForm({ ...progressForm, certificateUrl: e.target.value })
                  }
                />
                <TextField
                  label="Feedback"
                  fullWidth
                  multiline
                  rows={2}
                  size="small"
                  value={progressForm.feedback}
                  onChange={(e) =>
                    setProgressForm({ ...progressForm, feedback: e.target.value })
                  }
                />
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setProgressTarget(null)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={savingProgress}>
                {savingProgress ? 'Saving...' : 'Save Progress'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        <ConfirmDialog
          open={Boolean(deleteProgTarget)}
          title="Delete Training Program"
          description={
            deleteProgTarget
              ? `Delete "${deleteProgTarget.title}" (${deleteProgTarget.code}) and all its enrollments?`
              : ''
          }
          confirmLabel="Delete"
          confirmColor="error"
          onConfirm={handleDeleteProg}
          onCancel={() => setDeleteProgTarget(null)}
        />

        <ConfirmDialog
          open={Boolean(deleteEnrollTarget)}
          title="Remove Enrollment"
          description="Are you sure you want to remove this training enrollment?"
          confirmLabel="Remove"
          confirmColor="error"
          onConfirm={handleDeleteEnroll}
          onCancel={() => setDeleteEnrollTarget(null)}
        />
      </div>
    </PermissionGuard>
  );
}
