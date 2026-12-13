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
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  Pencil,
  Plus,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/LoadingSkeleton';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import { useUIStore } from '@/store/ui.store';

type CyclePeriodType = 'QUARTERLY' | 'HALF_YEARLY' | 'ANNUAL';
type CycleStatus = 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'CLOSED';
type ReviewStatus =
  | 'NOT_STARTED'
  | 'SELF_SUBMITTED'
  | 'MANAGER_REVIEWED'
  | 'APPROVED';

interface GoalItem {
  title: string;
  target?: string;
  weight: number;
  achievedPercent: number;
  selfScore?: number;
  managerScore?: number;
  comments?: string;
}

interface CycleRow {
  _id: string;
  name: string;
  code: string;
  periodType: CyclePeriodType;
  startDate: string;
  endDate: string;
  status: CycleStatus;
  description?: string;
  reviewStats?: { total: number; approved: number };
}

interface ReviewRow {
  _id: string;
  cycle?: { _id: string; name: string; code: string; periodType: string };
  employee?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    department?: { name: string };
    designation?: { title: string };
  };
  reviewer?: { _id: string; firstName: string; lastName: string; employeeCode: string };
  goals: GoalItem[];
  selfRating?: number;
  selfComments?: string;
  managerRating?: number;
  managerComments?: string;
  finalRating?: number;
  status: ReviewStatus;
}

interface EmployeeOption {
  _id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
}

interface Capabilities {
  canViewAll: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
  canExport: boolean;
}

const CYCLE_STATUS_COLOR: Record<CycleStatus, 'default' | 'success' | 'info' | 'warning'> = {
  DRAFT: 'default',
  ACTIVE: 'success',
  COMPLETED: 'info',
  CLOSED: 'warning',
};

const REVIEW_STATUS_COLOR: Record<ReviewStatus, 'default' | 'info' | 'warning' | 'success'> = {
  NOT_STARTED: 'default',
  SELF_SUBMITTED: 'info',
  MANAGER_REVIEWED: 'warning',
  APPROVED: 'success',
};

function formatDate(dateStr?: string): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const EMPTY_CYCLE_FORM = {
  name: '',
  code: '',
  periodType: 'QUARTERLY' as CyclePeriodType,
  startDate: new Date().toISOString().slice(0, 10),
  endDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
  status: 'ACTIVE' as CycleStatus,
  description: '',
};

export function PerformanceView() {
  const addToast = useUIStore((s) => s.addToast);
  const [tab, setTab] = useState(0);

  const [cycles, setCycles] = useState<CycleRow[]>([]);
  const [cyclesLoading, setCyclesLoading] = useState(true);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [caps, setCaps] = useState<Capabilities>({
    canViewAll: false,
    canCreate: false,
    canEdit: false,
    canDelete: false,
    canApprove: false,
    canExport: false,
  });

  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [myEmployeeId, setMyEmployeeId] = useState<string | null>(null);
  const [summary, setSummary] = useState({
    total: 0,
    selfSubmitted: 0,
    approved: 0,
    avgRating: 0,
  });
  const [cycleFilter, setCycleFilter] = useState('');
  const [empFilter, setEmpFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Cycle modal
  const [cycleDialogOpen, setCycleDialogOpen] = useState(false);
  const [editingCycle, setEditingCycle] = useState<CycleRow | null>(null);
  const [cycleForm, setCycleForm] = useState(EMPTY_CYCLE_FORM);
  const [savingCycle, setSavingCycle] = useState(false);
  const [deleteCycleTarget, setDeleteCycleTarget] = useState<CycleRow | null>(null);

  // New Review / Bulk Initialize modal
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [reviewCreateForm, setReviewCreateForm] = useState({
    cycle: '',
    employee: '',
    reviewer: '',
    bulkAll: false,
  });
  const [creatingReview, setCreatingReview] = useState(false);
  const [deleteReviewTarget, setDeleteReviewTarget] = useState<ReviewRow | null>(null);

  // Assess / Review modal
  const [assessTarget, setAssessTarget] = useState<{
    row: ReviewRow;
    mode: 'SELF_ASSESS' | 'MANAGER_REVIEW';
  } | null>(null);
  const [assessForm, setAssessForm] = useState({
    rating: '4',
    comments: '',
    goals: [] as GoalItem[],
  });
  const [savingAssess, setSavingAssess] = useState(false);
  const [detailReview, setDetailReview] = useState<ReviewRow | null>(null);

  const loadCycles = useCallback(async () => {
    setCyclesLoading(true);
    try {
      const res = await fetch('/api/performance/cycles', { credentials: 'include' });
      const json = await res.json();
      if (res.ok && json.success) {
        setCycles(json.data.items ?? []);
        setEmployees(json.data.employeeOptions ?? []);
        if (json.data.capabilities) setCaps(json.data.capabilities);
      } else {
        addToast(json.error?.message || 'Failed to load review cycles', 'error');
      }
    } finally {
      setCyclesLoading(false);
    }
  }, [addToast]);

  const loadReviews = useCallback(async () => {
    setReviewsLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '15',
      });
      if (cycleFilter) qs.set('cycle', cycleFilter);
      if (empFilter) qs.set('employee', empFilter);
      if (statusFilter) qs.set('status', statusFilter);

      const res = await fetch(`/api/performance/reviews?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setReviews(json.data.items ?? []);
        setMyEmployeeId(json.data.myEmployeeId ?? null);
        if (json.data.summary) setSummary(json.data.summary);
        setTotalPages(json.data.meta?.totalPages ?? 1);
      } else {
        addToast(json.error?.message || 'Failed to load performance reviews', 'error');
      }
    } finally {
      setReviewsLoading(false);
    }
  }, [page, cycleFilter, empFilter, statusFilter, addToast]);

  useEffect(() => {
    loadCycles();
  }, [loadCycles]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const openCreateCycle = () => {
    setEditingCycle(null);
    setCycleForm(EMPTY_CYCLE_FORM);
    setCycleDialogOpen(true);
  };

  const openEditCycle = (row: CycleRow) => {
    setEditingCycle(row);
    setCycleForm({
      name: row.name,
      code: row.code,
      periodType: row.periodType,
      startDate: row.startDate ? row.startDate.slice(0, 10) : '',
      endDate: row.endDate ? row.endDate.slice(0, 10) : '',
      status: row.status,
      description: row.description ?? '',
    });
    setCycleDialogOpen(true);
  };

  const handleSaveCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCycle(true);
    try {
      const payload = {
        name: cycleForm.name,
        ...(editingCycle ? {} : { code: cycleForm.code }),
        periodType: cycleForm.periodType,
        startDate: cycleForm.startDate,
        endDate: cycleForm.endDate,
        status: cycleForm.status,
        description: cycleForm.description || undefined,
      };
      const url = editingCycle
        ? `/api/performance/cycles/${editingCycle._id}`
        : '/api/performance/cycles';
      const method = editingCycle ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to save review cycle', 'error');
        return;
      }
      addToast(editingCycle ? 'Cycle updated' : 'Review cycle created', 'success');
      setCycleDialogOpen(false);
      await loadCycles();
    } finally {
      setSavingCycle(false);
    }
  };

  const handleDeleteCycle = async () => {
    if (!deleteCycleTarget) return;
    try {
      const res = await fetch(`/api/performance/cycles/${deleteCycleTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to delete cycle', 'error');
        return;
      }
      addToast('Review cycle deleted', 'success');
      setDeleteCycleTarget(null);
      await Promise.all([loadCycles(), loadReviews()]);
    } catch {
      addToast('Network error deleting cycle', 'error');
    }
  };

  const openCreateReview = (bulkAll = false) => {
    setReviewCreateForm({
      cycle: cycles.find((c) => c.status === 'ACTIVE')?._id ?? cycles[0]?._id ?? '',
      employee: '',
      reviewer: '',
      bulkAll,
    });
    setReviewDialogOpen(true);
  };

  const handleCreateReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingReview(true);
    try {
      const res = await fetch('/api/performance/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          cycle: reviewCreateForm.cycle,
          bulkAll: reviewCreateForm.bulkAll,
          employee: reviewCreateForm.bulkAll ? undefined : reviewCreateForm.employee,
          reviewer: reviewCreateForm.bulkAll
            ? undefined
            : reviewCreateForm.reviewer || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to create review', 'error');
        return;
      }
      addToast(
        reviewCreateForm.bulkAll
          ? `Initialized ${json.data?.createdCount ?? 0} employee reviews`
          : 'Performance review created',
        'success'
      );
      setReviewDialogOpen(false);
      await Promise.all([loadReviews(), loadCycles()]);
    } finally {
      setCreatingReview(false);
    }
  };

  const openAssessModal = (row: ReviewRow, mode: 'SELF_ASSESS' | 'MANAGER_REVIEW') => {
    setAssessTarget({ row, mode });
    setAssessForm({
      rating:
        mode === 'SELF_ASSESS'
          ? String(row.selfRating ?? 4)
          : String(row.managerRating ?? row.selfRating ?? 4),
      comments:
        mode === 'SELF_ASSESS' ? row.selfComments ?? '' : row.managerComments ?? '',
      goals: (row.goals ?? []).map((g) => ({ ...g })),
    });
  };

  const handleSaveAssess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assessTarget) return;
    setSavingAssess(true);
    try {
      const { row, mode } = assessTarget;
      const payload =
        mode === 'SELF_ASSESS'
          ? {
              action: 'SELF_ASSESS',
              selfRating: Number(assessForm.rating),
              selfComments: assessForm.comments,
              goals: assessForm.goals,
            }
          : {
              action: 'MANAGER_REVIEW',
              managerRating: Number(assessForm.rating),
              managerComments: assessForm.comments,
              goals: assessForm.goals,
            };

      const res = await fetch(`/api/performance/reviews/${row._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to submit assessment', 'error');
        return;
      }
      addToast(
        mode === 'SELF_ASSESS' ? 'Self-assessment submitted' : 'Manager review saved',
        'success'
      );
      setAssessTarget(null);
      await Promise.all([loadReviews(), loadCycles()]);
    } finally {
      setSavingAssess(false);
    }
  };

  const handleApproveReview = async (row: ReviewRow) => {
    try {
      const res = await fetch(`/api/performance/reviews/${row._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'APPROVE' }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to approve review', 'error');
        return;
      }
      addToast('Performance review approved', 'success');
      await Promise.all([loadReviews(), loadCycles()]);
    } catch {
      addToast('Network error approving review', 'error');
    }
  };

  const handleDeleteReview = async () => {
    if (!deleteReviewTarget) return;
    try {
      const res = await fetch(`/api/performance/reviews/${deleteReviewTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to delete review', 'error');
        return;
      }
      addToast('Review deleted', 'success');
      setDeleteReviewTarget(null);
      await Promise.all([loadReviews(), loadCycles()]);
    } catch {
      addToast('Network error deleting review', 'error');
    }
  };

  const exportCsv = () => {
    const header = [
      'Cycle',
      'Employee Code',
      'Employee Name',
      'Reviewer',
      'Self Rating',
      'Manager Rating',
      'Final Rating',
      'Status',
    ];
    const rows = reviews.map((r) => [
      r.cycle?.name ?? '',
      r.employee?.employeeCode ?? '',
      r.employee ? `${r.employee.firstName} ${r.employee.lastName}` : '',
      r.reviewer ? `${r.reviewer.firstName} ${r.reviewer.lastName}` : '',
      r.selfRating ?? '',
      r.managerRating ?? '',
      r.finalRating ?? '',
      r.status,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `performance-reviews-page-${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PermissionGuard moduleCode="PERFORMANCE" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Performance Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Appraisal cycles, KPI/KRA goals, self-assessments, manager ratings, and approvals
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tab === 0 && caps.canExport && reviews.length > 0 && (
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
              <>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<Plus className="h-4 w-4" />}
                  onClick={openCreateCycle}
                  sx={{ textTransform: 'none' }}
                >
                  New Review Cycle
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<Users className="h-4 w-4" />}
                  onClick={() => openCreateReview(true)}
                  sx={{ textTransform: 'none' }}
                >
                  Initialize All Reviews
                </Button>
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<ClipboardCheck className="h-4 w-4" />}
                  onClick={() => openCreateReview(false)}
                  sx={{ textTransform: 'none' }}
                >
                  Assign Review
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Total Appraisals</p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              {summary.total}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Self-Assessment Submitted</p>
            <p className="mt-1 text-lg font-bold text-blue-600 dark:text-blue-400">
              {summary.selfSubmitted}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Approved Reviews</p>
            <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
              {summary.approved}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Average Final Rating</p>
            <p className="mt-1 flex items-center gap-1 text-lg font-bold text-amber-600 dark:text-amber-400">
              <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
              {summary.avgRating || '—'} / 5
            </p>
          </div>
        </div>

        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          className="border-b border-slate-200 dark:border-slate-800"
        >
          <Tab label={`Appraisal Reviews (${summary.total})`} sx={{ textTransform: 'none' }} />
          <Tab label={`Review Cycles (${cycles.length})`} sx={{ textTransform: 'none' }} />
        </Tabs>

        {tab === 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <TextField
                select
                label="Review Cycle"
                size="small"
                sx={{ minWidth: 200 }}
                value={cycleFilter}
                onChange={(e) => {
                  setCycleFilter(e.target.value);
                  setPage(1);
                }}
              >
                <MenuItem value="">All Cycles</MenuItem>
                {cycles.map((c) => (
                  <MenuItem key={c._id} value={c._id}>
                    {c.name} ({c.code})
                  </MenuItem>
                ))}
              </TextField>

              {caps.canViewAll && (
                <Autocomplete
                  size="small"
                  sx={{ minWidth: 230 }}
                  options={employees}
                  value={employees.find((e) => e._id === empFilter) ?? null}
                  onChange={(_, val) => {
                    setEmpFilter(val?._id ?? '');
                    setPage(1);
                  }}
                  getOptionLabel={(opt) =>
                    `${opt.firstName} ${opt.lastName} (${opt.employeeCode})`
                  }
                  isOptionEqualToValue={(opt, val) => opt._id === val._id}
                  renderInput={(params) => (
                    <TextField {...params} label="Employee" placeholder="All Employees" />
                  )}
                />
              )}

              <TextField
                select
                label="Status"
                size="small"
                sx={{ minWidth: 170 }}
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <MenuItem value="">All Statuses</MenuItem>
                <MenuItem value="NOT_STARTED">Not Started</MenuItem>
                <MenuItem value="SELF_SUBMITTED">Self Submitted</MenuItem>
                <MenuItem value="MANAGER_REVIEWED">Manager Reviewed</MenuItem>
                <MenuItem value="APPROVED">Approved</MenuItem>
              </TextField>
            </div>

            {reviewsLoading ? (
              <TableSkeleton rows={5} />
            ) : reviews.length === 0 ? (
              <EmptyState
                title="No performance reviews found"
                description={
                  caps.canCreate
                    ? 'Create a review cycle and click "Initialize All Reviews" or "Assign Review".'
                    : 'No appraisals assigned to you yet.'
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Cycle</th>
                      <th className="px-4 py-3">Reviewer</th>
                      <th className="px-4 py-3">Ratings (Self / Mgr / Final)</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reviews.map((r) => {
                      const isOwner = Boolean(
                        myEmployeeId && r.employee?._id === myEmployeeId
                      );
                      const isReviewer = Boolean(
                        myEmployeeId && r.reviewer?._id === myEmployeeId
                      );
                      const canSelfAssess =
                        r.status !== 'APPROVED' && (isOwner || caps.canEdit);
                      const canManagerReview =
                        r.status !== 'APPROVED' &&
                        (isReviewer || caps.canEdit || caps.canApprove);

                      return (
                        <tr
                          key={r._id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {r.employee
                                ? `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeCode})`
                                : '—'}
                            </div>
                            <div className="text-xs text-slate-500">
                              {r.employee?.designation?.title ?? '—'}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {r.cycle?.name ?? '—'}
                            </div>
                            <div className="text-slate-500">{r.cycle?.periodType ?? ''}</div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                            {r.reviewer
                              ? `${r.reviewer.firstName} ${r.reviewer.lastName}`
                              : 'Unassigned'}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                            {r.selfRating ?? '—'} / {r.managerRating ?? '—'} /{' '}
                            <span className="font-bold text-amber-600 dark:text-amber-400">
                              {r.finalRating ?? '—'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <Chip
                              label={r.status.replace(/_/g, ' ')}
                              size="small"
                              color={REVIEW_STATUS_COLOR[r.status]}
                              variant="outlined"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <Tooltip title="View Goals & Review">
                                <IconButton size="small" onClick={() => setDetailReview(r)}>
                                  <Eye className="h-4 w-4" />
                                </IconButton>
                              </Tooltip>
                              {canSelfAssess && (
                                <Tooltip title="Self Assessment">
                                  <IconButton
                                    size="small"
                                    color="info"
                                    onClick={() => openAssessModal(r, 'SELF_ASSESS')}
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              {canManagerReview && (
                                <Tooltip title="Manager Review & Rating">
                                  <IconButton
                                    size="small"
                                    color="primary"
                                    onClick={() => openAssessModal(r, 'MANAGER_REVIEW')}
                                  >
                                    <Star className="h-4 w-4" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              {caps.canApprove && r.status !== 'APPROVED' && (
                                <Tooltip title="Approve Review">
                                  <IconButton
                                    size="small"
                                    color="success"
                                    onClick={() => handleApproveReview(r)}
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              {caps.canDelete && (
                                <Tooltip title="Delete Review">
                                  <IconButton
                                    size="small"
                                    color="error"
                                    onClick={() => setDeleteReviewTarget(r)}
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

        {tab === 1 && (
          <div>
            {cyclesLoading ? (
              <TableSkeleton rows={4} />
            ) : cycles.length === 0 ? (
              <EmptyState
                title="No review cycles created"
                description="Create a quarterly, half-yearly, or annual appraisal cycle to get started."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Cycle</th>
                      <th className="px-4 py-3">Period</th>
                      <th className="px-4 py-3">Dates</th>
                      <th className="px-4 py-3">Reviews</th>
                      <th className="px-4 py-3">Status</th>
                      {(caps.canEdit || caps.canDelete) && (
                        <th className="px-4 py-3 text-right">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {cycles.map((c) => (
                      <tr
                        key={c._id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {c.name}
                          </div>
                          <div className="text-xs text-slate-500">{c.code}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          {c.periodType.replace(/_/g, ' ')}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          {formatDate(c.startDate)} – {formatDate(c.endDate)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          {c.reviewStats?.total ?? 0} total ({c.reviewStats?.approved ?? 0}{' '}
                          approved)
                        </td>
                        <td className="px-4 py-3">
                          <Chip
                            label={c.status}
                            size="small"
                            color={CYCLE_STATUS_COLOR[c.status]}
                            variant="outlined"
                          />
                        </td>
                        {(caps.canEdit || caps.canDelete) && (
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              {caps.canEdit && (
                                <Tooltip title="Edit Cycle">
                                  <IconButton
                                    size="small"
                                    onClick={() => openEditCycle(c)}
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              {caps.canDelete && (
                                <Tooltip title="Delete Cycle">
                                  <IconButton
                                    size="small"
                                    color="error"
                                    onClick={() => setDeleteCycleTarget(c)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Create / Edit Cycle Dialog */}
        <Dialog
          open={cycleDialogOpen}
          onClose={() => setCycleDialogOpen(false)}
          maxWidth="sm"
          fullWidth
        >
          <form onSubmit={handleSaveCycle}>
            <DialogTitle>
              {editingCycle ? 'Edit Review Cycle' : 'New Review Cycle'}
            </DialogTitle>
            <DialogContent dividers>
              <div className="flex flex-col gap-4 pt-1">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    label="Cycle Name"
                    required
                    fullWidth
                    size="small"
                    value={cycleForm.name}
                    onChange={(e) =>
                      setCycleForm({ ...cycleForm, name: e.target.value })
                    }
                  />
                  <TextField
                    label="Cycle Code"
                    required
                    fullWidth
                    disabled={Boolean(editingCycle)}
                    size="small"
                    value={cycleForm.code}
                    onChange={(e) =>
                      setCycleForm({ ...cycleForm, code: e.target.value })
                    }
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    select
                    label="Period Type"
                    fullWidth
                    size="small"
                    value={cycleForm.periodType}
                    onChange={(e) =>
                      setCycleForm({
                        ...cycleForm,
                        periodType: e.target.value as CyclePeriodType,
                      })
                    }
                  >
                    <MenuItem value="QUARTERLY">Quarterly</MenuItem>
                    <MenuItem value="HALF_YEARLY">Half Yearly</MenuItem>
                    <MenuItem value="ANNUAL">Annual</MenuItem>
                  </TextField>
                  <TextField
                    select
                    label="Status"
                    fullWidth
                    size="small"
                    value={cycleForm.status}
                    onChange={(e) =>
                      setCycleForm({
                        ...cycleForm,
                        status: e.target.value as CycleStatus,
                      })
                    }
                  >
                    <MenuItem value="DRAFT">Draft</MenuItem>
                    <MenuItem value="ACTIVE">Active</MenuItem>
                    <MenuItem value="COMPLETED">Completed</MenuItem>
                    <MenuItem value="CLOSED">Closed</MenuItem>
                  </TextField>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    label="Start Date"
                    type="date"
                    required
                    fullWidth
                    size="small"
                    slotProps={{ inputLabel: { shrink: true } }}
                    value={cycleForm.startDate}
                    onChange={(e) =>
                      setCycleForm({ ...cycleForm, startDate: e.target.value })
                    }
                  />
                  <TextField
                    label="End Date"
                    type="date"
                    required
                    fullWidth
                    size="small"
                    slotProps={{ inputLabel: { shrink: true } }}
                    value={cycleForm.endDate}
                    onChange={(e) =>
                      setCycleForm({ ...cycleForm, endDate: e.target.value })
                    }
                  />
                </div>
                <TextField
                  label="Description"
                  fullWidth
                  multiline
                  rows={2}
                  size="small"
                  value={cycleForm.description}
                  onChange={(e) =>
                    setCycleForm({ ...cycleForm, description: e.target.value })
                  }
                />
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setCycleDialogOpen(false)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={savingCycle}>
                {savingCycle ? 'Saving...' : 'Save Cycle'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        {/* Create / Initialize Review Dialog */}
        <Dialog
          open={reviewDialogOpen}
          onClose={() => setReviewDialogOpen(false)}
          maxWidth="xs"
          fullWidth
        >
          <form onSubmit={handleCreateReview}>
            <DialogTitle>
              {reviewCreateForm.bulkAll
                ? 'Initialize All Employee Reviews'
                : 'Assign Performance Review'}
            </DialogTitle>
            <DialogContent dividers>
              <div className="flex flex-col gap-4 pt-1">
                <TextField
                  select
                  label="Review Cycle"
                  required
                  fullWidth
                  size="small"
                  value={reviewCreateForm.cycle}
                  onChange={(e) =>
                    setReviewCreateForm({
                      ...reviewCreateForm,
                      cycle: e.target.value,
                    })
                  }
                >
                  {cycles.map((c) => (
                    <MenuItem key={c._id} value={c._id}>
                      {c.name} ({c.code})
                    </MenuItem>
                  ))}
                </TextField>

                {!reviewCreateForm.bulkAll ? (
                  <>
                    <Autocomplete
                      size="small"
                      options={employees}
                      value={
                        employees.find((e) => e._id === reviewCreateForm.employee) ??
                        null
                      }
                      onChange={(_, val) =>
                        setReviewCreateForm({
                          ...reviewCreateForm,
                          employee: val?._id ?? '',
                        })
                      }
                      getOptionLabel={(opt) =>
                        `${opt.firstName} ${opt.lastName} (${opt.employeeCode})`
                      }
                      isOptionEqualToValue={(opt, val) => opt._id === val._id}
                      renderInput={(params) => (
                        <TextField {...params} label="Employee" required />
                      )}
                    />
                    <Autocomplete
                      size="small"
                      options={employees}
                      value={
                        employees.find((e) => e._id === reviewCreateForm.reviewer) ??
                        null
                      }
                      onChange={(_, val) =>
                        setReviewCreateForm({
                          ...reviewCreateForm,
                          reviewer: val?._id ?? '',
                        })
                      }
                      getOptionLabel={(opt) =>
                        `${opt.firstName} ${opt.lastName} (${opt.employeeCode})`
                      }
                      isOptionEqualToValue={(opt, val) => opt._id === val._id}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label="Reviewer (Optional — defaults to manager)"
                        />
                      )}
                    />
                  </>
                ) : (
                  <p className="text-xs text-slate-500">
                    This will create appraisal reviews with default KPI goals for all
                    active/probation employees who do not yet have a review in this cycle.
                  </p>
                )}
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setReviewDialogOpen(false)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={creatingReview}>
                {creatingReview ? 'Creating...' : 'Confirm'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        {/* Self Assessment / Manager Review Dialog */}
        <Dialog
          open={Boolean(assessTarget)}
          onClose={() => setAssessTarget(null)}
          maxWidth="md"
          fullWidth
        >
          <form onSubmit={handleSaveAssess}>
            <DialogTitle>
              {assessTarget?.mode === 'SELF_ASSESS'
                ? 'Self-Assessment'
                : 'Manager Review & Rating'}{' '}
              —{' '}
              {assessTarget?.row.employee
                ? `${assessTarget.row.employee.firstName} ${assessTarget.row.employee.lastName}`
                : ''}
            </DialogTitle>
            <DialogContent dividers>
              <div className="flex flex-col gap-4 pt-1">
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    KPI / KRA Goals
                  </p>
                  {assessForm.goals.map((g, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-4 dark:border-slate-700"
                    >
                      <div className="sm:col-span-2">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          {g.title}
                        </p>
                        <p className="text-xs text-slate-500">Weight: {g.weight}%</p>
                      </div>
                      <TextField
                        label="Achieved %"
                        type="number"
                        size="small"
                        slotProps={{ htmlInput: { min: 0, max: 100 } }}
                        value={g.achievedPercent}
                        onChange={(e) => {
                          const next = [...assessForm.goals];
                          next[idx] = {
                            ...g,
                            achievedPercent: Math.min(
                              100,
                              Math.max(0, Number(e.target.value))
                            ),
                          };
                          setAssessForm({ ...assessForm, goals: next });
                        }}
                      />
                      <TextField
                        label={
                          assessTarget?.mode === 'SELF_ASSESS'
                            ? 'Self Score (1-5)'
                            : 'Mgr Score (1-5)'
                        }
                        type="number"
                        size="small"
                        slotProps={{ htmlInput: { min: 1, max: 5 } }}
                        value={
                          assessTarget?.mode === 'SELF_ASSESS'
                            ? g.selfScore ?? ''
                            : g.managerScore ?? g.selfScore ?? ''
                        }
                        onChange={(e) => {
                          const val = e.target.value ? Number(e.target.value) : undefined;
                          const next = [...assessForm.goals];
                          next[idx] =
                            assessTarget?.mode === 'SELF_ASSESS'
                              ? { ...g, selfScore: val }
                              : { ...g, managerScore: val };
                          setAssessForm({ ...assessForm, goals: next });
                        }}
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    select
                    label={
                      assessTarget?.mode === 'SELF_ASSESS'
                        ? 'Overall Self Rating (1-5)'
                        : 'Overall Manager Rating (1-5)'
                    }
                    required
                    fullWidth
                    size="small"
                    value={assessForm.rating}
                    onChange={(e) =>
                      setAssessForm({ ...assessForm, rating: e.target.value })
                    }
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <MenuItem key={n} value={String(n)}>
                        {n} / 5
                      </MenuItem>
                    ))}
                  </TextField>
                </div>

                <TextField
                  label="Comments & Feedback"
                  fullWidth
                  multiline
                  rows={3}
                  size="small"
                  value={assessForm.comments}
                  onChange={(e) =>
                    setAssessForm({ ...assessForm, comments: e.target.value })
                  }
                />
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setAssessTarget(null)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={savingAssess}>
                {savingAssess ? 'Saving...' : 'Submit'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        {/* Review Details Modal */}
        <Dialog
          open={Boolean(detailReview)}
          onClose={() => setDetailReview(null)}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle className="flex items-center justify-between gap-2">
            <span>Appraisal Details</span>
            {detailReview && (
              <Chip
                label={detailReview.status.replace(/_/g, ' ')}
                size="small"
                color={REVIEW_STATUS_COLOR[detailReview.status]}
                variant="outlined"
              />
            )}
          </DialogTitle>
          {detailReview && (
            <DialogContent dividers className="space-y-4 text-sm">
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="font-semibold text-slate-900 dark:text-white">
                  {detailReview.employee
                    ? `${detailReview.employee.firstName} ${detailReview.employee.lastName} (${detailReview.employee.employeeCode})`
                    : '—'}
                </p>
                <p className="text-xs text-slate-500">
                  Cycle: {detailReview.cycle?.name ?? '—'} • Self:{' '}
                  {detailReview.selfRating ?? '—'} / 5 • Manager:{' '}
                  {detailReview.managerRating ?? '—'} / 5 • Final:{' '}
                  <strong>{detailReview.finalRating ?? '—'} / 5</strong>
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase text-slate-500">Goals</p>
                {detailReview.goals.map((g, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-700"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{g.title}</p>
                      <p className="text-slate-500">
                        Weight: {g.weight}% • Achieved: {g.achievedPercent}%
                      </p>
                    </div>
                    <div className="text-right">
                      Self: {g.selfScore ?? '—'} • Mgr: {g.managerScore ?? '—'}
                    </div>
                  </div>
                ))}
              </div>
              {detailReview.selfComments && (
                <div className="text-xs">
                  <span className="font-semibold text-slate-500">Self Comments:</span>
                  <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                    {detailReview.selfComments}
                  </p>
                </div>
              )}
              {detailReview.managerComments && (
                <div className="text-xs">
                  <span className="font-semibold text-slate-500">Manager Comments:</span>
                  <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                    {detailReview.managerComments}
                  </p>
                </div>
              )}
            </DialogContent>
          )}
          <DialogActions>
            <Button onClick={() => setDetailReview(null)}>Close</Button>
          </DialogActions>
        </Dialog>

        <ConfirmDialog
          open={Boolean(deleteCycleTarget)}
          title="Delete Review Cycle"
          description={
            deleteCycleTarget
              ? `Delete "${deleteCycleTarget.name}" (${deleteCycleTarget.code}) and all its reviews?`
              : ''
          }
          confirmLabel="Delete"
          confirmColor="error"
          onConfirm={handleDeleteCycle}
          onCancel={() => setDeleteCycleTarget(null)}
        />

        <ConfirmDialog
          open={Boolean(deleteReviewTarget)}
          title="Delete Performance Review"
          description="Are you sure you want to delete this performance review?"
          confirmLabel="Delete"
          confirmColor="error"
          onConfirm={handleDeleteReview}
          onCancel={() => setDeleteReviewTarget(null)}
        />
      </div>
    </PermissionGuard>
  );
}
