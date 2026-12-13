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
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import {
  Briefcase,
  CalendarClock,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/LoadingSkeleton';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import { useUIStore } from '@/store/ui.store';

type JobStatus = 'DRAFT' | 'OPEN' | 'ON_HOLD' | 'CLOSED';
type JobEmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERN';
type CandidateStage =
  | 'APPLIED'
  | 'SCREENING'
  | 'INTERVIEW'
  | 'OFFERED'
  | 'HIRED'
  | 'REJECTED';
type CandidateSource =
  | 'LINKEDIN'
  | 'REFERRAL'
  | 'JOB_PORTAL'
  | 'CAREERS_PAGE'
  | 'AGENCY'
  | 'OTHER';

interface JobRow {
  _id: string;
  title: string;
  code: string;
  department?: { _id: string; name: string; code: string };
  designation?: { _id: string; title: string; code: string };
  branch?: { _id: string; name: string; code: string; city: string };
  hiringManager?: { _id: string; firstName: string; lastName: string; employeeCode: string };
  employmentType: JobEmploymentType;
  openings: number;
  minExperience: number;
  maxExperience: number;
  salaryMin?: number;
  salaryMax?: number;
  skills: string[];
  description?: string;
  status: JobStatus;
  closingDate?: string;
  candidateStats?: { total: number; hired: number; active: number };
}

interface CandidateRow {
  _id: string;
  jobOpening?: {
    _id: string;
    title: string;
    code: string;
    status: string;
    department?: { name: string };
  };
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  currentCompany?: string;
  experienceYears: number;
  expectedCtc?: number;
  offeredCtc?: number;
  noticePeriodDays?: number;
  source: CandidateSource;
  resumeUrl?: string;
  stage: CandidateStage;
  rating?: number;
  interviewDate?: string;
  interviewMode?: 'ONLINE' | 'IN_PERSON' | 'PHONE';
  interviewer?: { _id: string; firstName: string; lastName: string; employeeCode: string };
  interviewFeedback?: string;
  offerJoiningDate?: string;
  notes?: string;
  rejectionReason?: string;
  hiredEmployee?: string;
}

interface OptionsData {
  departments: Array<{ _id: string; name: string; code: string }>;
  designations: Array<{ _id: string; title: string; code: string }>;
  branches: Array<{ _id: string; name: string; code: string; city: string }>;
  employees: Array<{ _id: string; firstName: string; lastName: string; employeeCode: string }>;
}

interface Capabilities {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
  canExport: boolean;
}

const JOB_STATUS_COLOR: Record<JobStatus, 'default' | 'success' | 'warning' | 'error'> = {
  DRAFT: 'default',
  OPEN: 'success',
  ON_HOLD: 'warning',
  CLOSED: 'error',
};

const STAGE_COLOR: Record<
  CandidateStage,
  'default' | 'info' | 'warning' | 'primary' | 'success' | 'error'
> = {
  APPLIED: 'default',
  SCREENING: 'info',
  INTERVIEW: 'warning',
  OFFERED: 'primary',
  HIRED: 'success',
  REJECTED: 'error',
};

function formatCurrency(amount?: number): string {
  if (amount === undefined || amount === null) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDateTime(dateStr?: string): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const EMPTY_JOB_FORM = {
  title: '',
  code: '',
  department: '',
  designation: '',
  branch: '',
  hiringManager: '',
  employmentType: 'FULL_TIME' as JobEmploymentType,
  openings: 1,
  minExperience: 0,
  maxExperience: 5,
  salaryMin: '',
  salaryMax: '',
  skillsText: '',
  description: '',
  status: 'OPEN' as JobStatus,
  closingDate: '',
};

const EMPTY_CANDIDATE_FORM = {
  jobOpening: '',
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  currentCompany: '',
  experienceYears: '0',
  expectedCtc: '',
  noticePeriodDays: '',
  source: 'JOB_PORTAL' as CandidateSource,
  resumeUrl: '',
  stage: 'APPLIED' as CandidateStage,
  notes: '',
};

export function RecruitmentView() {
  const addToast = useUIStore((s) => s.addToast);
  const [tab, setTab] = useState(0);

  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [options, setOptions] = useState<OptionsData>({
    departments: [],
    designations: [],
    branches: [],
    employees: [],
  });
  const [caps, setCaps] = useState<Capabilities>({
    canCreate: false,
    canEdit: false,
    canDelete: false,
    canApprove: false,
    canExport: false,
  });

  const [jobSearch, setJobSearch] = useState('');
  const [jobStatusFilter, setJobStatusFilter] = useState('');
  const [jobDeptFilter, setJobDeptFilter] = useState('');

  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState(true);
  const [stageCounts, setStageCounts] = useState<Record<string, number>>({});
  const [scheduledInterviewCount, setScheduledInterviewCount] = useState(0);
  const [interviewsList, setInterviewsList] = useState<CandidateRow[]>([]);
  const [interviewsLoading, setInterviewsLoading] = useState(true);
  const [candSearch, setCandSearch] = useState('');
  const [candJobFilter, setCandJobFilter] = useState('');
  const [candStageFilter, setCandStageFilter] = useState('');
  const [candPage, setCandPage] = useState(1);
  const [candTotalPages, setCandTotalPages] = useState(1);

  // Dialogs
  const [jobDialogOpen, setJobDialogOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobRow | null>(null);
  const [jobForm, setJobForm] = useState(EMPTY_JOB_FORM);
  const [savingJob, setSavingJob] = useState(false);
  const [deleteJobTarget, setDeleteJobTarget] = useState<JobRow | null>(null);

  const [candDialogOpen, setCandDialogOpen] = useState(false);
  const [editingCand, setEditingCand] = useState<CandidateRow | null>(null);
  const [candForm, setCandForm] = useState(EMPTY_CANDIDATE_FORM);
  const [savingCand, setSavingCand] = useState(false);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [deleteCandTarget, setDeleteCandTarget] = useState<CandidateRow | null>(null);

  const [detailCand, setDetailCand] = useState<CandidateRow | null>(null);
  const [stageTarget, setStageTarget] = useState<CandidateRow | null>(null);
  const [stageForm, setStageForm] = useState({
    stage: 'INTERVIEW' as CandidateStage,
    interviewDate: '',
    interviewMode: 'ONLINE' as 'ONLINE' | 'IN_PERSON' | 'PHONE',
    interviewer: '',
    interviewFeedback: '',
    offeredCtc: '',
    offerJoiningDate: '',
    rating: '',
    rejectionReason: '',
  });
  const [savingStage, setSavingStage] = useState(false);

  const [hireTarget, setHireTarget] = useState<CandidateRow | null>(null);
  const [hireForm, setHireForm] = useState({
    offeredCtc: '',
    joiningDate: new Date().toISOString().slice(0, 10),
  });
  const [hiring, setHiring] = useState(false);

  const loadJobs = useCallback(async () => {
    setJobsLoading(true);
    try {
      const qs = new URLSearchParams();
      if (jobSearch.trim()) qs.set('search', jobSearch.trim());
      if (jobStatusFilter) qs.set('status', jobStatusFilter);
      if (jobDeptFilter) qs.set('department', jobDeptFilter);

      const res = await fetch(`/api/recruitment/jobs?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setJobs(json.data.items ?? []);
        if (json.data.options) setOptions(json.data.options);
        if (json.data.capabilities) setCaps(json.data.capabilities);
      } else {
        addToast(json.error?.message || 'Failed to load job openings', 'error');
      }
    } finally {
      setJobsLoading(false);
    }
  }, [jobSearch, jobStatusFilter, jobDeptFilter, addToast]);

  const loadCandidates = useCallback(async () => {
    setCandidatesLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(candPage),
        limit: '15',
      });
      if (candSearch.trim()) qs.set('search', candSearch.trim());
      if (candJobFilter) qs.set('jobOpening', candJobFilter);
      if (candStageFilter) qs.set('stage', candStageFilter);

      const res = await fetch(`/api/recruitment/candidates?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setCandidates(json.data.items ?? []);
        if (json.data.stageCounts) setStageCounts(json.data.stageCounts);
        if (typeof json.data.scheduledInterviewCount === 'number') {
          setScheduledInterviewCount(json.data.scheduledInterviewCount);
        }
        setCandTotalPages(json.data.meta?.totalPages ?? 1);
      } else {
        addToast(json.error?.message || 'Failed to load candidates', 'error');
      }
    } finally {
      setCandidatesLoading(false);
    }
  }, [candPage, candSearch, candJobFilter, candStageFilter, addToast]);

  const loadInterviews = useCallback(async () => {
    setInterviewsLoading(true);
    try {
      const res = await fetch('/api/recruitment/candidates?interviewsOnly=1&limit=50', {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setInterviewsList(json.data.items ?? []);
      }
    } finally {
      setInterviewsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    loadCandidates();
  }, [loadCandidates]);

  useEffect(() => {
    loadInterviews();
  }, [loadInterviews]);

  const kpi = useMemo(() => {
    const openJobs = jobs.filter((j) => j.status === 'OPEN');
    const totalPositions = openJobs.reduce((sum, j) => sum + (j.openings || 0), 0);
    const totalCandidates = Object.values(stageCounts).reduce((a, b) => a + b, 0);
    return {
      openJobCount: openJobs.length,
      totalPositions,
      totalCandidates,
      interviews: scheduledInterviewCount || (stageCounts.INTERVIEW ?? 0),
      offeredOrHired: (stageCounts.OFFERED ?? 0) + (stageCounts.HIRED ?? 0),
    };
  }, [jobs, stageCounts]);

  const openCreateJob = () => {
    setEditingJob(null);
    setJobForm(EMPTY_JOB_FORM);
    setJobDialogOpen(true);
  };

  const openEditJob = (row: JobRow) => {
    setEditingJob(row);
    setJobForm({
      title: row.title,
      code: row.code,
      department: row.department?._id ?? '',
      designation: row.designation?._id ?? '',
      branch: row.branch?._id ?? '',
      hiringManager: row.hiringManager?._id ?? '',
      employmentType: row.employmentType,
      openings: row.openings,
      minExperience: row.minExperience,
      maxExperience: row.maxExperience,
      salaryMin: row.salaryMin !== undefined ? String(row.salaryMin) : '',
      salaryMax: row.salaryMax !== undefined ? String(row.salaryMax) : '',
      skillsText: (row.skills ?? []).join(', '),
      description: row.description ?? '',
      status: row.status,
      closingDate: row.closingDate ? row.closingDate.slice(0, 10) : '',
    });
    setJobDialogOpen(true);
  };

  const handleSaveJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingJob(true);
    try {
      const payload = {
        title: jobForm.title,
        ...(editingJob ? {} : { code: jobForm.code }),
        department: jobForm.department || undefined,
        designation: jobForm.designation || undefined,
        branch: jobForm.branch || undefined,
        hiringManager: jobForm.hiringManager || undefined,
        employmentType: jobForm.employmentType,
        openings: Number(jobForm.openings),
        minExperience: Number(jobForm.minExperience),
        maxExperience: Number(jobForm.maxExperience),
        salaryMin: jobForm.salaryMin ? Number(jobForm.salaryMin) : undefined,
        salaryMax: jobForm.salaryMax ? Number(jobForm.salaryMax) : undefined,
        skills: jobForm.skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        description: jobForm.description || undefined,
        status: jobForm.status,
        closingDate: jobForm.closingDate || undefined,
      };

      const url = editingJob
        ? `/api/recruitment/jobs/${editingJob._id}`
        : '/api/recruitment/jobs';
      const method = editingJob ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to save job opening', 'error');
        return;
      }
      addToast(editingJob ? 'Job opening updated' : 'Job opening created', 'success');
      setJobDialogOpen(false);
      await loadJobs();
    } finally {
      setSavingJob(false);
    }
  };

  const handleDeleteJob = async () => {
    if (!deleteJobTarget) return;
    try {
      const res = await fetch(`/api/recruitment/jobs/${deleteJobTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to delete job opening', 'error');
        return;
      }
      addToast('Job opening deleted', 'success');
      setDeleteJobTarget(null);
      await Promise.all([loadJobs(), loadCandidates()]);
    } catch {
      addToast('Network error deleting job opening', 'error');
    }
  };

  const openCreateCand = () => {
    setEditingCand(null);
    setCandForm({
      ...EMPTY_CANDIDATE_FORM,
      jobOpening: jobs.find((j) => j.status === 'OPEN')?._id ?? jobs[0]?._id ?? '',
    });
    setCandDialogOpen(true);
  };

  const openEditCand = (row: CandidateRow) => {
    setEditingCand(row);
    setCandForm({
      jobOpening: row.jobOpening?._id ?? '',
      firstName: row.firstName,
      lastName: row.lastName,
      email: row.email,
      phone: row.phone,
      currentCompany: row.currentCompany ?? '',
      experienceYears: String(row.experienceYears ?? 0),
      expectedCtc: row.expectedCtc !== undefined ? String(row.expectedCtc) : '',
      noticePeriodDays:
        row.noticePeriodDays !== undefined ? String(row.noticePeriodDays) : '',
      source: row.source,
      resumeUrl: row.resumeUrl ?? '',
      stage: row.stage,
      notes: row.notes ?? '',
    });
    setCandDialogOpen(true);
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      addToast('Resume file must be 5 MB or smaller', 'warning');
      return;
    }
    setUploadingResume(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/recruitment/upload', {
        method: 'POST',
        credentials: 'include',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data?.url) {
        addToast(json.error?.message || 'Failed to upload resume', 'error');
        return;
      }
      setCandForm((prev) => ({ ...prev, resumeUrl: json.data.url }));
      addToast('Resume uploaded successfully', 'success');
    } catch {
      addToast('Network error uploading resume', 'error');
    } finally {
      setUploadingResume(false);
      e.target.value = '';
    }
  };

  const handleSaveCand = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCand(true);
    try {
      const payload = {
        jobOpening: candForm.jobOpening,
        firstName: candForm.firstName,
        lastName: candForm.lastName,
        email: candForm.email,
        phone: candForm.phone,
        currentCompany: candForm.currentCompany || undefined,
        experienceYears: Number(candForm.experienceYears || 0),
        expectedCtc: candForm.expectedCtc ? Number(candForm.expectedCtc) : undefined,
        noticePeriodDays: candForm.noticePeriodDays
          ? Number(candForm.noticePeriodDays)
          : undefined,
        source: candForm.source,
        resumeUrl: candForm.resumeUrl || undefined,
        stage: candForm.stage,
        notes: candForm.notes || undefined,
      };

      const url = editingCand
        ? `/api/recruitment/candidates/${editingCand._id}`
        : '/api/recruitment/candidates';
      const method = editingCand ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to save candidate', 'error');
        return;
      }
      addToast(editingCand ? 'Candidate updated' : 'Candidate added', 'success');
      setCandDialogOpen(false);
      await Promise.all([loadCandidates(), loadJobs()]);
    } finally {
      setSavingCand(false);
    }
  };

  const openStageModal = (row: CandidateRow) => {
    setStageTarget(row);
    setStageForm({
      stage: row.stage,
      interviewDate: row.interviewDate ? row.interviewDate.slice(0, 16) : '',
      interviewMode: row.interviewMode ?? 'ONLINE',
      interviewer: row.interviewer?._id ?? '',
      interviewFeedback: row.interviewFeedback ?? '',
      offeredCtc: row.offeredCtc !== undefined ? String(row.offeredCtc) : '',
      offerJoiningDate: row.offerJoiningDate ? row.offerJoiningDate.slice(0, 10) : '',
      rating: row.rating !== undefined ? String(row.rating) : '',
      rejectionReason: row.rejectionReason ?? '',
    });
  };

  const handleSaveStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageTarget) return;
    setSavingStage(true);
    try {
      const payload = {
        stage: stageForm.stage,
        interviewDate: stageForm.interviewDate || undefined,
        interviewMode: stageForm.interviewMode,
        interviewer: stageForm.interviewer || undefined,
        interviewFeedback: stageForm.interviewFeedback || undefined,
        offeredCtc: stageForm.offeredCtc ? Number(stageForm.offeredCtc) : undefined,
        offerJoiningDate: stageForm.offerJoiningDate || undefined,
        rating: stageForm.rating ? Number(stageForm.rating) : undefined,
        rejectionReason: stageForm.rejectionReason || undefined,
      };
      const res = await fetch(`/api/recruitment/candidates/${stageTarget._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to update pipeline stage', 'error');
        return;
      }
      addToast('Candidate stage & schedule updated', 'success');
      setStageTarget(null);
      await Promise.all([loadCandidates(), loadInterviews(), loadJobs()]);
    } finally {
      setSavingStage(false);
    }
  };

  const openHireModal = (row: CandidateRow) => {
    setHireTarget(row);
    setHireForm({
      offeredCtc: String(row.offeredCtc ?? row.expectedCtc ?? ''),
      joiningDate: row.offerJoiningDate
        ? row.offerJoiningDate.slice(0, 10)
        : new Date().toISOString().slice(0, 10),
    });
  };

  const handleHireCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hireTarget) return;
    setHiring(true);
    try {
      const res = await fetch(`/api/recruitment/candidates/${hireTarget._id}/hire`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          offeredCtc: hireForm.offeredCtc ? Number(hireForm.offeredCtc) : undefined,
          joiningDate: hireForm.joiningDate || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to hire candidate', 'error');
        return;
      }
      addToast(
        `Hired & onboarded as Employee ${json.data?.employee?.employeeCode ?? ''}!`,
        'success'
      );
      setHireTarget(null);
      setDetailCand(null);
      await Promise.all([loadCandidates(), loadInterviews(), loadJobs()]);
    } catch {
      addToast('Network error hiring candidate', 'error');
    } finally {
      setHiring(false);
    }
  };

  const handleDeleteCand = async () => {
    if (!deleteCandTarget) return;
    try {
      const res = await fetch(`/api/recruitment/candidates/${deleteCandTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        addToast(json.error?.message || 'Failed to delete candidate', 'error');
        return;
      }
      addToast('Candidate deleted', 'success');
      setDeleteCandTarget(null);
      await Promise.all([loadCandidates(), loadJobs()]);
    } catch {
      addToast('Network error deleting candidate', 'error');
    }
  };

  const exportCandidatesCsv = () => {
    const header = [
      'Name',
      'Email',
      'Phone',
      'Job Opening',
      'Stage',
      'Experience (Yrs)',
      'Expected CTC',
      'Offered CTC',
      'Source',
      'Current Company',
    ];
    const rows = candidates.map((c) => [
      `${c.firstName} ${c.lastName}`,
      c.email,
      c.phone,
      c.jobOpening?.title ?? '',
      c.stage,
      c.experienceYears,
      c.expectedCtc ?? '',
      c.offeredCtc ?? '',
      c.source,
      c.currentCompany ?? '',
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `candidates-page-${candPage}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PermissionGuard moduleCode="RECRUITMENT" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Recruitment Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Job openings, candidate pipeline, interview scheduling, and offer tracking
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tab === 1 && caps.canExport && candidates.length > 0 && (
              <Button
                size="small"
                variant="outlined"
                startIcon={<Download className="h-4 w-4" />}
                onClick={exportCandidatesCsv}
                sx={{ textTransform: 'none' }}
              >
                Export CSV
              </Button>
            )}
            {caps.canCreate && (
              <>
                <Button
                  size="small"
                  variant={tab === 0 ? 'contained' : 'outlined'}
                  startIcon={<Briefcase className="h-4 w-4" />}
                  onClick={openCreateJob}
                  sx={{ textTransform: 'none' }}
                >
                  New Job Opening
                </Button>
                <Button
                  size="small"
                  variant={tab === 1 ? 'contained' : 'outlined'}
                  startIcon={<UserPlus className="h-4 w-4" />}
                  onClick={openCreateCand}
                  sx={{ textTransform: 'none' }}
                >
                  Add Candidate
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Open Positions</p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              {kpi.openJobCount}{' '}
              <span className="text-xs font-normal text-slate-500">
                ({kpi.totalPositions} vacancies)
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Total Candidates</p>
            <p className="mt-1 text-lg font-bold text-blue-600 dark:text-blue-400">
              {kpi.totalCandidates}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">In Interview</p>
            <p className="mt-1 text-lg font-bold text-amber-600 dark:text-amber-400">
              {kpi.interviews}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500">Offered / Hired</p>
            <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
              {kpi.offeredOrHired}
            </p>
          </div>
        </div>

        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          className="border-b border-slate-200 dark:border-slate-800"
        >
          <Tab label={`Job Openings (${jobs.length})`} sx={{ textTransform: 'none' }} />
          <Tab
            label={`Candidate Pipeline (${kpi.totalCandidates})`}
            sx={{ textTransform: 'none' }}
          />
          <Tab
            label={`Interviews (${interviewsList.length})`}
            sx={{ textTransform: 'none' }}
          />
        </Tabs>

        {tab === 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <TextField
                label="Search job title / code"
                size="small"
                sx={{ minWidth: 220 }}
                value={jobSearch}
                onChange={(e) => setJobSearch(e.target.value)}
              />
              <TextField
                select
                label="Department"
                size="small"
                sx={{ minWidth: 180 }}
                value={jobDeptFilter}
                onChange={(e) => setJobDeptFilter(e.target.value)}
              >
                <MenuItem value="">All Departments</MenuItem>
                {options.departments.map((d) => (
                  <MenuItem key={d._id} value={d._id}>
                    {d.name}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label="Status"
                size="small"
                sx={{ minWidth: 150 }}
                value={jobStatusFilter}
                onChange={(e) => setJobStatusFilter(e.target.value)}
              >
                <MenuItem value="">All Statuses</MenuItem>
                <MenuItem value="OPEN">Open</MenuItem>
                <MenuItem value="DRAFT">Draft</MenuItem>
                <MenuItem value="ON_HOLD">On Hold</MenuItem>
                <MenuItem value="CLOSED">Closed</MenuItem>
              </TextField>
            </div>

            {jobsLoading ? (
              <TableSkeleton rows={4} />
            ) : jobs.length === 0 ? (
              <EmptyState
                title="No job openings found"
                description={
                  caps.canCreate
                    ? 'Click "New Job Opening" to publish your first role.'
                    : 'No job openings match your filters.'
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Job Role</th>
                      <th className="px-4 py-3">Department / Location</th>
                      <th className="px-4 py-3">Experience &amp; Salary</th>
                      <th className="px-4 py-3">Vacancies / Applicants</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {jobs.map((job) => (
                      <tr
                        key={job._id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {job.title}
                          </div>
                          <div className="text-xs text-slate-500">
                            {job.code} • {job.employmentType.replace(/_/g, ' ')}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          <div>{job.department?.name ?? '—'}</div>
                          <div className="text-slate-500">
                            {job.branch ? `${job.branch.name} (${job.branch.city})` : 'Remote / Any'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          <div>
                            {job.minExperience}–{job.maxExperience} yrs
                          </div>
                          <div className="text-slate-500">
                            {job.salaryMin || job.salaryMax
                              ? `${formatCurrency(job.salaryMin)} - ${formatCurrency(job.salaryMax)}`
                              : 'Salary negotiable'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          <div>
                            <strong>{job.openings}</strong> open
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setCandJobFilter(job._id);
                              setCandPage(1);
                              setTab(1);
                            }}
                            className="cursor-pointer text-blue-600 hover:underline dark:text-blue-400"
                          >
                            {job.candidateStats?.total ?? 0} applicants (
                            {job.candidateStats?.hired ?? 0} hired)
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <Chip
                            label={job.status.replace(/_/g, ' ')}
                            size="small"
                            color={JOB_STATUS_COLOR[job.status]}
                            variant="outlined"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            {caps.canEdit && (
                              <Tooltip title="Edit Job">
                                <IconButton size="small" onClick={() => openEditJob(job)}>
                                  <Pencil className="h-4 w-4" />
                                </IconButton>
                              </Tooltip>
                            )}
                            {caps.canDelete && (
                              <Tooltip title="Delete Job">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => setDeleteJobTarget(job)}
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
                label="Search name / email / phone"
                size="small"
                sx={{ minWidth: 220 }}
                value={candSearch}
                onChange={(e) => {
                  setCandSearch(e.target.value);
                  setCandPage(1);
                }}
              />
              <TextField
                select
                label="Job Opening"
                size="small"
                sx={{ minWidth: 200 }}
                value={candJobFilter}
                onChange={(e) => {
                  setCandJobFilter(e.target.value);
                  setCandPage(1);
                }}
              >
                <MenuItem value="">All Job Openings</MenuItem>
                {jobs.map((j) => (
                  <MenuItem key={j._id} value={j._id}>
                    {j.title} ({j.code})
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label="Pipeline Stage"
                size="small"
                sx={{ minWidth: 160 }}
                value={candStageFilter}
                onChange={(e) => {
                  setCandStageFilter(e.target.value);
                  setCandPage(1);
                }}
              >
                <MenuItem value="">All Stages</MenuItem>
                <MenuItem value="APPLIED">Applied ({stageCounts.APPLIED ?? 0})</MenuItem>
                <MenuItem value="SCREENING">Screening ({stageCounts.SCREENING ?? 0})</MenuItem>
                <MenuItem value="INTERVIEW">Interview ({stageCounts.INTERVIEW ?? 0})</MenuItem>
                <MenuItem value="OFFERED">Offered ({stageCounts.OFFERED ?? 0})</MenuItem>
                <MenuItem value="HIRED">Hired ({stageCounts.HIRED ?? 0})</MenuItem>
                <MenuItem value="REJECTED">Rejected ({stageCounts.REJECTED ?? 0})</MenuItem>
              </TextField>
            </div>

            {candidatesLoading ? (
              <TableSkeleton rows={5} />
            ) : candidates.length === 0 ? (
              <EmptyState
                title="No candidates found"
                description={
                  caps.canCreate
                    ? 'Click "Add Candidate" to add applicants to your hiring pipeline.'
                    : 'No candidates match your filters.'
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Candidate</th>
                      <th className="px-4 py-3">Applied Role</th>
                      <th className="px-4 py-3">Experience / CTC</th>
                      <th className="px-4 py-3">Interview / Offer</th>
                      <th className="px-4 py-3">Stage</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {candidates.map((c) => (
                      <tr
                        key={c._id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {c.firstName} {c.lastName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {c.email} • {c.phone}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {c.jobOpening?.title ?? '—'}
                          </div>
                          <div className="text-slate-500">{c.source.replace(/_/g, ' ')}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          <div>{c.experienceYears} yrs</div>
                          <div className="text-slate-500">
                            Exp: {formatCurrency(c.expectedCtc)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          {c.interviewDate ? (
                            <div>
                              <div>
                                {formatDateTime(c.interviewDate)} ({c.interviewMode ?? 'ONLINE'})
                              </div>
                              {c.interviewer && (
                                <div className="text-slate-500">
                                  Interviewer: {c.interviewer.firstName} {c.interviewer.lastName}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="text-slate-400">No interview set</div>
                          )}
                          {c.offeredCtc ? (
                            <div className="font-medium text-emerald-600">
                              Offer: {formatCurrency(c.offeredCtc)}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1">
                            <Chip
                              label={c.stage}
                              size="small"
                              color={STAGE_COLOR[c.stage]}
                              variant="outlined"
                            />
                            {c.hiredEmployee && (
                              <Chip
                                label="Onboarded"
                                size="small"
                                color="success"
                                variant="filled"
                              />
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <Tooltip title="View Candidate">
                              <IconButton size="small" onClick={() => setDetailCand(c)}>
                                <Eye className="h-4 w-4" />
                              </IconButton>
                            </Tooltip>
                            {caps.canEdit && (
                              <>
                                <Tooltip title="Update Stage / Schedule Interview / Offer">
                                  <IconButton
                                    size="small"
                                    color="primary"
                                    onClick={() => openStageModal(c)}
                                  >
                                    <CalendarClock className="h-4 w-4" />
                                  </IconButton>
                                </Tooltip>
                                {!c.hiredEmployee && c.stage !== 'REJECTED' && (
                                  <Tooltip title="Hire & Onboard as Employee">
                                    <IconButton
                                      size="small"
                                      color="success"
                                      onClick={() => openHireModal(c)}
                                    >
                                      <UserCheck className="h-4 w-4" />
                                    </IconButton>
                                  </Tooltip>
                                )}
                                <Tooltip title="Edit Candidate">
                                  <IconButton size="small" onClick={() => openEditCand(c)}>
                                    <Pencil className="h-4 w-4" />
                                  </IconButton>
                                </Tooltip>
                              </>
                            )}
                            {caps.canDelete && (
                              <Tooltip title="Delete Candidate">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => setDeleteCandTarget(c)}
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

            {candTotalPages > 1 && (
              <div className="flex justify-end">
                <Pagination
                  count={candTotalPages}
                  page={candPage}
                  onChange={(_, val) => setCandPage(val)}
                  size="small"
                  color="primary"
                />
              </div>
            )}
          </div>
        )}

        {tab === 2 && (
          <div className="space-y-4">
            {interviewsLoading ? (
              <TableSkeleton rows={4} />
            ) : interviewsList.length === 0 ? (
              <EmptyState
                title="No interviews scheduled"
                description="Schedule an interview from any candidate row using the calendar icon."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Interview Date &amp; Time</th>
                      <th className="px-4 py-3">Candidate</th>
                      <th className="px-4 py-3">Job Role</th>
                      <th className="px-4 py-3">Mode &amp; Interviewer</th>
                      <th className="px-4 py-3">Stage</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {interviewsList.map((c) => (
                      <tr
                        key={c._id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                          {formatDateTime(c.interviewDate)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {c.firstName} {c.lastName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {c.email} • {c.phone}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          {c.jobOpening?.title ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          <div>{c.interviewMode ?? 'ONLINE'}</div>
                          <div className="text-slate-500">
                            {c.interviewer
                              ? `${c.interviewer.firstName} ${c.interviewer.lastName}`
                              : 'Interviewer unassigned'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Chip
                            label={c.stage}
                            size="small"
                            color={STAGE_COLOR[c.stage]}
                            variant="outlined"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <Tooltip title="View Details">
                              <IconButton size="small" onClick={() => setDetailCand(c)}>
                                <Eye className="h-4 w-4" />
                              </IconButton>
                            </Tooltip>
                            {caps.canEdit && (
                              <>
                                <Tooltip title="Update Feedback / Stage">
                                  <IconButton
                                    size="small"
                                    color="primary"
                                    onClick={() => openStageModal(c)}
                                  >
                                    <CalendarClock className="h-4 w-4" />
                                  </IconButton>
                                </Tooltip>
                                {!c.hiredEmployee && (
                                  <Tooltip title="Hire & Onboard as Employee">
                                    <IconButton
                                      size="small"
                                      color="success"
                                      onClick={() => openHireModal(c)}
                                    >
                                      <UserCheck className="h-4 w-4" />
                                    </IconButton>
                                  </Tooltip>
                                )}
                              </>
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

        {/* Create / Edit Job Dialog */}
        <Dialog
          open={jobDialogOpen}
          onClose={() => setJobDialogOpen(false)}
          maxWidth="md"
          fullWidth
        >
          <form onSubmit={handleSaveJob}>
            <DialogTitle>
              {editingJob ? 'Edit Job Opening' : 'New Job Opening'}
            </DialogTitle>
            <DialogContent dividers>
              <div className="flex flex-col gap-4 pt-1">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    label="Job Title"
                    required
                    fullWidth
                    size="small"
                    value={jobForm.title}
                    onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                  />
                  <TextField
                    label="Job Code"
                    required
                    fullWidth
                    disabled={Boolean(editingJob)}
                    size="small"
                    value={jobForm.code}
                    onChange={(e) => setJobForm({ ...jobForm, code: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <TextField
                    select
                    label="Department"
                    fullWidth
                    size="small"
                    value={jobForm.department}
                    onChange={(e) =>
                      setJobForm({ ...jobForm, department: e.target.value })
                    }
                  >
                    <MenuItem value="">Select</MenuItem>
                    {options.departments.map((d) => (
                      <MenuItem key={d._id} value={d._id}>
                        {d.name}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    label="Designation"
                    fullWidth
                    size="small"
                    value={jobForm.designation}
                    onChange={(e) =>
                      setJobForm({ ...jobForm, designation: e.target.value })
                    }
                  >
                    <MenuItem value="">Select</MenuItem>
                    {options.designations.map((d) => (
                      <MenuItem key={d._id} value={d._id}>
                        {d.title}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    label="Branch"
                    fullWidth
                    size="small"
                    value={jobForm.branch}
                    onChange={(e) => setJobForm({ ...jobForm, branch: e.target.value })}
                  >
                    <MenuItem value="">Remote / Any</MenuItem>
                    {options.branches.map((b) => (
                      <MenuItem key={b._id} value={b._id}>
                        {b.name}
                      </MenuItem>
                    ))}
                  </TextField>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <TextField
                    select
                    label="Employment Type"
                    fullWidth
                    size="small"
                    value={jobForm.employmentType}
                    onChange={(e) =>
                      setJobForm({
                        ...jobForm,
                        employmentType: e.target.value as JobEmploymentType,
                      })
                    }
                  >
                    <MenuItem value="FULL_TIME">Full Time</MenuItem>
                    <MenuItem value="PART_TIME">Part Time</MenuItem>
                    <MenuItem value="CONTRACT">Contract</MenuItem>
                    <MenuItem value="INTERN">Intern</MenuItem>
                  </TextField>
                  <TextField
                    label="Vacancies"
                    type="number"
                    required
                    fullWidth
                    size="small"
                    slotProps={{ htmlInput: { min: 1 } }}
                    value={jobForm.openings}
                    onChange={(e) =>
                      setJobForm({ ...jobForm, openings: Math.max(1, Number(e.target.value)) })
                    }
                  />
                  <TextField
                    label="Min Exp (Yrs)"
                    type="number"
                    fullWidth
                    size="small"
                    slotProps={{ htmlInput: { min: 0 } }}
                    value={jobForm.minExperience}
                    onChange={(e) =>
                      setJobForm({
                        ...jobForm,
                        minExperience: Math.max(0, Number(e.target.value)),
                      })
                    }
                  />
                  <TextField
                    label="Max Exp (Yrs)"
                    type="number"
                    fullWidth
                    size="small"
                    slotProps={{ htmlInput: { min: 0 } }}
                    value={jobForm.maxExperience}
                    onChange={(e) =>
                      setJobForm({
                        ...jobForm,
                        maxExperience: Math.max(0, Number(e.target.value)),
                      })
                    }
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <TextField
                    label="Min CTC (INR)"
                    type="number"
                    fullWidth
                    size="small"
                    value={jobForm.salaryMin}
                    onChange={(e) => setJobForm({ ...jobForm, salaryMin: e.target.value })}
                  />
                  <TextField
                    label="Max CTC (INR)"
                    type="number"
                    fullWidth
                    size="small"
                    value={jobForm.salaryMax}
                    onChange={(e) => setJobForm({ ...jobForm, salaryMax: e.target.value })}
                  />
                  <TextField
                    select
                    label="Status"
                    fullWidth
                    size="small"
                    value={jobForm.status}
                    onChange={(e) =>
                      setJobForm({ ...jobForm, status: e.target.value as JobStatus })
                    }
                  >
                    <MenuItem value="DRAFT">Draft</MenuItem>
                    <MenuItem value="OPEN">Open</MenuItem>
                    <MenuItem value="ON_HOLD">On Hold</MenuItem>
                    <MenuItem value="CLOSED">Closed</MenuItem>
                  </TextField>
                  <TextField
                    label="Closing Date"
                    type="date"
                    fullWidth
                    size="small"
                    slotProps={{ inputLabel: { shrink: true } }}
                    value={jobForm.closingDate}
                    onChange={(e) =>
                      setJobForm({ ...jobForm, closingDate: e.target.value })
                    }
                  />
                </div>
                <TextField
                  label="Skills (comma-separated)"
                  fullWidth
                  size="small"
                  value={jobForm.skillsText}
                  onChange={(e) => setJobForm({ ...jobForm, skillsText: e.target.value })}
                />
                <TextField
                  label="Job Description"
                  fullWidth
                  multiline
                  rows={3}
                  size="small"
                  value={jobForm.description}
                  onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
                />
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setJobDialogOpen(false)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={savingJob}>
                {savingJob ? 'Saving...' : 'Save Job Opening'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        {/* Create / Edit Candidate Dialog */}
        <Dialog
          open={candDialogOpen}
          onClose={() => setCandDialogOpen(false)}
          maxWidth="sm"
          fullWidth
        >
          <form onSubmit={handleSaveCand}>
            <DialogTitle>
              {editingCand ? 'Edit Candidate' : 'Add Candidate'}
            </DialogTitle>
            <DialogContent dividers>
              <div className="flex flex-col gap-4 pt-1">
                <TextField
                  select
                  label="Job Opening"
                  required
                  fullWidth
                  size="small"
                  value={candForm.jobOpening}
                  onChange={(e) =>
                    setCandForm({ ...candForm, jobOpening: e.target.value })
                  }
                >
                  {jobs.map((j) => (
                    <MenuItem key={j._id} value={j._id}>
                      {j.title} ({j.code})
                    </MenuItem>
                  ))}
                </TextField>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    label="First Name"
                    required
                    fullWidth
                    size="small"
                    value={candForm.firstName}
                    onChange={(e) =>
                      setCandForm({ ...candForm, firstName: e.target.value })
                    }
                  />
                  <TextField
                    label="Last Name"
                    required
                    fullWidth
                    size="small"
                    value={candForm.lastName}
                    onChange={(e) =>
                      setCandForm({ ...candForm, lastName: e.target.value })
                    }
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    label="Email"
                    type="email"
                    required
                    fullWidth
                    size="small"
                    value={candForm.email}
                    onChange={(e) => setCandForm({ ...candForm, email: e.target.value })}
                  />
                  <TextField
                    label="Phone"
                    required
                    fullWidth
                    size="small"
                    value={candForm.phone}
                    onChange={(e) => setCandForm({ ...candForm, phone: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <TextField
                    label="Current Company"
                    fullWidth
                    size="small"
                    value={candForm.currentCompany}
                    onChange={(e) =>
                      setCandForm({ ...candForm, currentCompany: e.target.value })
                    }
                  />
                  <TextField
                    label="Experience (Yrs)"
                    type="number"
                    fullWidth
                    size="small"
                    slotProps={{ htmlInput: { min: 0, step: 'any' } }}
                    value={candForm.experienceYears}
                    onChange={(e) =>
                      setCandForm({ ...candForm, experienceYears: e.target.value })
                    }
                  />
                  <TextField
                    label="Expected CTC (INR)"
                    type="number"
                    fullWidth
                    size="small"
                    value={candForm.expectedCtc}
                    onChange={(e) =>
                      setCandForm({ ...candForm, expectedCtc: e.target.value })
                    }
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    select
                    label="Source"
                    fullWidth
                    size="small"
                    value={candForm.source}
                    onChange={(e) =>
                      setCandForm({
                        ...candForm,
                        source: e.target.value as CandidateSource,
                      })
                    }
                  >
                    <MenuItem value="JOB_PORTAL">Job Portal</MenuItem>
                    <MenuItem value="LINKEDIN">LinkedIn</MenuItem>
                    <MenuItem value="REFERRAL">Referral</MenuItem>
                    <MenuItem value="CAREERS_PAGE">Careers Page</MenuItem>
                    <MenuItem value="AGENCY">Agency</MenuItem>
                    <MenuItem value="OTHER">Other</MenuItem>
                  </TextField>
                  <TextField
                    label="Notice Period (Days)"
                    type="number"
                    fullWidth
                    size="small"
                    value={candForm.noticePeriodDays}
                    onChange={(e) =>
                      setCandForm({ ...candForm, noticePeriodDays: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Resume (Upload PDF/DOC/DOCX up to 5MB or paste URL)
                    </span>
                    <Button
                      component="label"
                      size="small"
                      variant="outlined"
                      disabled={uploadingResume}
                      startIcon={<Upload className="h-3.5 w-3.5" />}
                      sx={{ textTransform: 'none' }}
                    >
                      {uploadingResume ? 'Uploading...' : 'Upload Resume'}
                      <input
                        type="file"
                        hidden
                        accept=".pdf,.doc,.docx,image/*"
                        onChange={handleResumeUpload}
                      />
                    </Button>
                  </div>
                  <TextField
                    label="Resume URL (Optional)"
                    fullWidth
                    size="small"
                    value={candForm.resumeUrl}
                    onChange={(e) =>
                      setCandForm({ ...candForm, resumeUrl: e.target.value })
                    }
                  />
                </div>
                <TextField
                  label="Notes"
                  fullWidth
                  multiline
                  rows={2}
                  size="small"
                  value={candForm.notes}
                  onChange={(e) => setCandForm({ ...candForm, notes: e.target.value })}
                />
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setCandDialogOpen(false)}>Cancel</Button>
              <Button
                type="submit"
                variant="contained"
                disabled={savingCand || uploadingResume}
              >
                {savingCand ? 'Saving...' : 'Save Candidate'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        {/* Stage / Interview / Offer Dialog */}
        <Dialog
          open={Boolean(stageTarget)}
          onClose={() => setStageTarget(null)}
          maxWidth="sm"
          fullWidth
        >
          <form onSubmit={handleSaveStage}>
            <DialogTitle>
              Pipeline Stage &amp; Interview —{' '}
              {stageTarget ? `${stageTarget.firstName} ${stageTarget.lastName}` : ''}
            </DialogTitle>
            <DialogContent dividers>
              <div className="flex flex-col gap-4 pt-1">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    select
                    label="Pipeline Stage"
                    fullWidth
                    size="small"
                    value={stageForm.stage}
                    onChange={(e) =>
                      setStageForm({
                        ...stageForm,
                        stage: e.target.value as CandidateStage,
                      })
                    }
                  >
                    <MenuItem value="APPLIED">Applied</MenuItem>
                    <MenuItem value="SCREENING">Screening</MenuItem>
                    <MenuItem value="INTERVIEW">Interview</MenuItem>
                    <MenuItem value="OFFERED">Offered</MenuItem>
                    <MenuItem value="HIRED">Hired</MenuItem>
                    <MenuItem value="REJECTED">Rejected</MenuItem>
                  </TextField>
                  <TextField
                    select
                    label="Rating (1-5)"
                    fullWidth
                    size="small"
                    value={stageForm.rating}
                    onChange={(e) => setStageForm({ ...stageForm, rating: e.target.value })}
                  >
                    <MenuItem value="">Not Rated</MenuItem>
                    {[1, 2, 3, 4, 5].map((r) => (
                      <MenuItem key={r} value={String(r)}>
                        {r} / 5
                      </MenuItem>
                    ))}
                  </TextField>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    label="Interview Date & Time"
                    type="datetime-local"
                    fullWidth
                    size="small"
                    slotProps={{ inputLabel: { shrink: true } }}
                    value={stageForm.interviewDate}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setStageForm((prev) => ({
                        ...prev,
                        interviewDate: nextDate,
                        stage:
                          nextDate &&
                          (prev.stage === 'APPLIED' || prev.stage === 'SCREENING')
                            ? 'INTERVIEW'
                            : prev.stage,
                      }));
                    }}
                  />
                  <TextField
                    select
                    label="Interview Mode"
                    fullWidth
                    size="small"
                    value={stageForm.interviewMode}
                    onChange={(e) =>
                      setStageForm({
                        ...stageForm,
                        interviewMode: e.target.value as 'ONLINE' | 'IN_PERSON' | 'PHONE',
                      })
                    }
                  >
                    <MenuItem value="ONLINE">Online</MenuItem>
                    <MenuItem value="IN_PERSON">In Person</MenuItem>
                    <MenuItem value="PHONE">Phone</MenuItem>
                  </TextField>
                </div>

                <Autocomplete
                  size="small"
                  options={options.employees}
                  value={
                    options.employees.find((e) => e._id === stageForm.interviewer) ?? null
                  }
                  onChange={(_, val) =>
                    setStageForm({ ...stageForm, interviewer: val?._id ?? '' })
                  }
                  getOptionLabel={(opt) =>
                    `${opt.firstName} ${opt.lastName} (${opt.employeeCode})`
                  }
                  isOptionEqualToValue={(opt, val) => opt._id === val._id}
                  renderInput={(params) => (
                    <TextField {...params} label="Interviewer (Optional)" />
                  )}
                />

                <TextField
                  label="Interview Feedback"
                  fullWidth
                  multiline
                  rows={2}
                  size="small"
                  value={stageForm.interviewFeedback}
                  onChange={(e) =>
                    setStageForm({ ...stageForm, interviewFeedback: e.target.value })
                  }
                />

                {(stageForm.stage === 'OFFERED' || stageForm.stage === 'HIRED') && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <TextField
                      label="Offered CTC (INR)"
                      type="number"
                      fullWidth
                      size="small"
                      value={stageForm.offeredCtc}
                      onChange={(e) =>
                        setStageForm({ ...stageForm, offeredCtc: e.target.value })
                      }
                    />
                    <TextField
                      label="Expected Joining Date"
                      type="date"
                      fullWidth
                      size="small"
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={stageForm.offerJoiningDate}
                      onChange={(e) =>
                        setStageForm({
                          ...stageForm,
                          offerJoiningDate: e.target.value,
                        })
                      }
                    />
                  </div>
                )}

                {stageForm.stage === 'REJECTED' && (
                  <TextField
                    label="Rejection Reason"
                    fullWidth
                    size="small"
                    value={stageForm.rejectionReason}
                    onChange={(e) =>
                      setStageForm({ ...stageForm, rejectionReason: e.target.value })
                    }
                  />
                )}
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setStageTarget(null)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={savingStage}>
                {savingStage ? 'Saving...' : 'Update Pipeline'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        {/* Candidate Details Modal */}
        <Dialog
          open={Boolean(detailCand)}
          onClose={() => setDetailCand(null)}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle className="flex items-center justify-between gap-2">
            <span>Candidate Profile</span>
            {detailCand && (
              <Chip
                label={detailCand.stage}
                size="small"
                color={STAGE_COLOR[detailCand.stage]}
                variant="outlined"
              />
            )}
          </DialogTitle>
          {detailCand && (
            <DialogContent dividers className="space-y-3 text-sm">
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="text-base font-semibold text-slate-900 dark:text-white">
                  {detailCand.firstName} {detailCand.lastName}
                </p>
                <p className="text-xs text-slate-500">
                  {detailCand.email} • {detailCand.phone}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  Role: <strong>{detailCand.jobOpening?.title ?? '—'}</strong> •{' '}
                  {detailCand.experienceYears} yrs exp •{' '}
                  {detailCand.currentCompany || 'No current company'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500">Expected CTC</span>
                  <p className="font-semibold">{formatCurrency(detailCand.expectedCtc)}</p>
                </div>
                <div>
                  <span className="text-slate-500">Offered CTC</span>
                  <p className="font-semibold">{formatCurrency(detailCand.offeredCtc)}</p>
                </div>
                <div>
                  <span className="text-slate-500">Interview</span>
                  <p>
                    {detailCand.interviewDate
                      ? `${formatDateTime(detailCand.interviewDate)} (${detailCand.interviewMode ?? 'ONLINE'})`
                      : 'Not scheduled'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Interviewer</span>
                  <p>
                    {detailCand.interviewer
                      ? `${detailCand.interviewer.firstName} ${detailCand.interviewer.lastName}`
                      : '—'}
                  </p>
                </div>
              </div>
              {detailCand.interviewFeedback && (
                <div className="text-xs">
                  <span className="text-slate-500">Interview Feedback</span>
                  <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                    {detailCand.interviewFeedback}
                  </p>
                </div>
              )}
              {detailCand.notes && (
                <div className="text-xs">
                  <span className="text-slate-500">Notes</span>
                  <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                    {detailCand.notes}
                  </p>
                </div>
              )}
              {detailCand.resumeUrl && (
                <div>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<FileText className="h-4 w-4" />}
                    href={detailCand.resumeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    sx={{ textTransform: 'none' }}
                  >
                    Open Resume
                  </Button>
                </div>
              )}
            </DialogContent>
          )}
          <DialogActions>
            {caps.canEdit &&
              detailCand &&
              !detailCand.hiredEmployee &&
              detailCand.stage !== 'REJECTED' && (
                <Button
                  color="success"
                  variant="contained"
                  startIcon={<UserCheck className="h-4 w-4" />}
                  onClick={() => openHireModal(detailCand)}
                >
                  Hire &amp; Onboard
                </Button>
              )}
            <Button onClick={() => setDetailCand(null)}>Close</Button>
          </DialogActions>
        </Dialog>

        {/* Hire & Onboard Candidate Dialog */}
        <Dialog
          open={Boolean(hireTarget)}
          onClose={() => setHireTarget(null)}
          maxWidth="xs"
          fullWidth
        >
          <form onSubmit={handleHireCandidate}>
            <DialogTitle>
              Hire &amp; Onboard —{' '}
              {hireTarget ? `${hireTarget.firstName} ${hireTarget.lastName}` : ''}
            </DialogTitle>
            <DialogContent dividers>
              <div className="flex flex-col gap-4 pt-1">
                <p className="text-xs text-slate-500">
                  This will mark the candidate as <strong>HIRED</strong> and automatically
                  create an active <strong>Employee</strong> record for{' '}
                  <strong>{hireTarget?.jobOpening?.title ?? 'this role'}</strong>.
                </p>
                <TextField
                  label="Offered Annual CTC (INR)"
                  type="number"
                  fullWidth
                  size="small"
                  slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: 0 } }}
                  value={hireForm.offeredCtc}
                  onChange={(e) =>
                    setHireForm({ ...hireForm, offeredCtc: e.target.value })
                  }
                />
                <TextField
                  label="Joining Date"
                  type="date"
                  required
                  fullWidth
                  size="small"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={hireForm.joiningDate}
                  onChange={(e) =>
                    setHireForm({ ...hireForm, joiningDate: e.target.value })
                  }
                />
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setHireTarget(null)}>Cancel</Button>
              <Button
                type="submit"
                variant="contained"
                color="success"
                disabled={hiring}
              >
                {hiring ? 'Onboarding...' : 'Hire & Create Employee'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>

        <ConfirmDialog
          open={Boolean(deleteJobTarget)}
          title="Delete Job Opening"
          description={
            deleteJobTarget
              ? `Delete "${deleteJobTarget.title}" (${deleteJobTarget.code}) and all its candidates?`
              : ''
          }
          confirmLabel="Delete"
          confirmColor="error"
          onConfirm={handleDeleteJob}
          onCancel={() => setDeleteJobTarget(null)}
        />

        <ConfirmDialog
          open={Boolean(deleteCandTarget)}
          title="Delete Candidate"
          description={
            deleteCandTarget
              ? `Delete candidate "${deleteCandTarget.firstName} ${deleteCandTarget.lastName}"?`
              : ''
          }
          confirmLabel="Delete"
          confirmColor="error"
          onConfirm={handleDeleteCand}
          onCancel={() => setDeleteCandTarget(null)}
        />
      </div>
    </PermissionGuard>
  );
}
