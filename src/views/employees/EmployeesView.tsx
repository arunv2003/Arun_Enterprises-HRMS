'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import { Edit3, Eye, Plus, Trash2 } from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { DataTable } from '@/components/ui/DataTable';
import { ConfirmDialog } from '@/dialogs/common/ConfirmDialog';
import {
  EmployeeFormDialog,
  type EmployeeInitialValues,
  type EmployeeOptionsData,
} from '@/dialogs/employees/EmployeeFormDialog';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';
import type { CreateEmployeeInput } from '@/validations/employee.validation';

interface EmployeeRow {
  _id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  mobileNumber: string;
  profilePhoto?: string;
  dateOfBirth?: string;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  maritalStatus?: 'SINGLE' | 'MARRIED' | 'DIVORCED' | 'WIDOWED';
  bloodGroup?: string;
  joiningDate: string;
  employmentType: 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERN';
  employmentStatus: 'ACTIVE' | 'PROBATION' | 'ON_LEAVE' | 'RESIGNED' | 'TERMINATED';
  department?: { _id: string; name: string; code: string };
  designation?: { _id: string; title: string; code: string };
  branch?: { _id: string; name: string; code: string; city: string };
  shift?: { _id: string; name: string; code: string; startTime: string; endTime: string };
  reportingManager?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
  address?: {
    currentAddress?: string;
    city?: string;
    state?: string;
    postalCode?: string;
  };
  emergencyContact?: {
    name?: string;
    relationship?: string;
    phone?: string;
  };
  salaryInfo?: {
    salaryStructure?: string;
    ctc?: number;
    basicSalary?: number;
    hra?: number;
    allowances?: number;
  };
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
}

const EMPTY_OPTIONS: EmployeeOptionsData = {
  departments: [],
  designations: [],
  branches: [],
  shifts: [],
  managers: [],
  roles: [],
  salaryStructures: [],
};

export function EmployeesView() {
  const can = useAuthStore((s) => s.can);
  const addToast = useUIStore((s) => s.addToast);

  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [options, setOptions] = useState<EmployeeOptionsData>(EMPTY_OPTIONS);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [dialogMode, setDialogMode] = useState<'create' | 'edit' | null>(null);
  const [editing, setEditing] = useState<EmployeeRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeRow | null>(null);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });
      if (search.trim()) qs.set('search', search.trim());
      if (departmentFilter) qs.set('department', departmentFilter);
      if (statusFilter) qs.set('status', statusFilter);

      const res = await fetch(`/api/employees?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setEmployees(json.data);
        setTotalPages(json.meta?.totalPages ?? 1);
        setTotalItems(json.meta?.total ?? json.data.length);
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, departmentFilter, statusFilter]);

  const loadOptions = useCallback(async () => {
    const res = await fetch('/api/employees/options', { credentials: 'include' });
    const json = await res.json();
    if (res.ok && json.success) {
      setOptions(json.data);
    }
  }, []);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  const handleSave = async (values: CreateEmployeeInput) => {
    try {
      if (dialogMode === 'create') {
        const res = await fetch('/api/employees', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(values),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error?.message || 'Failed to create employee');
        }
        addToast('Employee created successfully', 'success');
      } else if (dialogMode === 'edit' && editing) {
        const res = await fetch(`/api/employees/${editing._id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(values),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error?.message || 'Failed to update employee');
        }
        addToast('Employee updated successfully', 'success');
      }
      setDialogMode(null);
      setEditing(null);
      await Promise.all([loadEmployees(), loadOptions()]);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Operation failed', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/employees/${deleteTarget._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Delete failed');
      }
      addToast('Employee deleted', 'success');
      setDeleteTarget(null);
      await loadEmployees();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Delete failed', 'error');
      setDeleteTarget(null);
    }
  };

  const handleOpenEdit = useCallback(async (row: EmployeeRow) => {
    setEditing(row);
    setDialogMode('edit');
    try {
      const res = await fetch(`/api/employees/${row._id}/sensitive`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success && (json.data?.salaryInfo || json.data?.bankInfo)) {
        setEditing((prev) =>
          prev && prev._id === row._id
            ? {
                ...prev,
                ...(json.data.salaryInfo
                  ? {
                      salaryInfo: {
                        salaryStructure: json.data.salaryInfo.salaryStructure
                          ? String(json.data.salaryInfo.salaryStructure)
                          : '',
                        ctc: json.data.salaryInfo.ctc,
                        basicSalary: json.data.salaryInfo.basicSalary,
                        hra: json.data.salaryInfo.hra,
                        allowances: json.data.salaryInfo.allowances,
                      },
                    }
                  : {}),
                ...(json.data.bankInfo
                  ? {
                      bankInfo: {
                        accountHolderName: json.data.bankInfo.accountHolderName ?? '',
                        bankName: json.data.bankInfo.bankName ?? '',
                        accountNumber: json.data.bankInfo.accountNumber ?? '',
                        ifscCode: json.data.bankInfo.ifscCode ?? '',
                        branchName: json.data.bankInfo.branchName ?? '',
                        panNumber: json.data.bankInfo.panNumber ?? '',
                        uanNumber: json.data.bankInfo.uanNumber ?? '',
                        esicNumber: json.data.bankInfo.esicNumber ?? '',
                      },
                    }
                  : {}),
              }
            : prev
        );
      }
    } catch {
      // Ignore if user lacks sensitive-info view permission
    }
  }, []);

  const columns = useMemo<ColumnDef<EmployeeRow, unknown>[]>(
    () => [
      {
        accessorKey: 'employeeCode',
        header: 'Code',
        cell: ({ row }) => (
          <Link
            href={`/employees/${row.original._id}`}
            className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            {row.original.employeeCode}
          </Link>
        ),
      },
      {
        accessorKey: 'firstName',
        header: 'Employee',
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <Avatar
              src={row.original.profilePhoto}
              sx={{ width: 32, height: 32, fontSize: 12, bgcolor: '#2563eb' }}
            >
              {row.original.firstName[0]}
              {row.original.lastName[0]}
            </Avatar>
            <div>
              <Link
                href={`/employees/${row.original._id}`}
                className="font-medium text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
              >
                {row.original.firstName} {row.original.lastName}
              </Link>
              <p className="text-xs text-slate-500">{row.original.email}</p>
            </div>
          </div>
        ),
      },
      {
        id: 'department',
        header: 'Department',
        cell: ({ row }) => row.original.department?.name || '—',
      },
      {
        id: 'designation',
        header: 'Designation',
        cell: ({ row }) => row.original.designation?.title || '—',
      },
      {
        id: 'branch',
        header: 'Branch',
        cell: ({ row }) => row.original.branch?.name || '—',
      },
      {
        accessorKey: 'employmentStatus',
        header: 'Status',
        cell: ({ row }) => {
          const st = row.original.employmentStatus;
          return (
            <Chip
              label={st.replace(/_/g, ' ')}
              size="small"
              color={
                st === 'ACTIVE'
                  ? 'success'
                  : st === 'PROBATION'
                  ? 'warning'
                  : 'default'
              }
              variant="outlined"
            />
          );
        },
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <Tooltip title="View Profile">
              <Link href={`/employees/${row.original._id}`}>
                <IconButton size="small">
                  <Eye className="h-4 w-4" />
                </IconButton>
              </Link>
            </Tooltip>
            {can('EMPLOYEE', 'EDIT') && (
              <Tooltip title="Edit Employee">
                <IconButton
                  size="small"
                  onClick={() => handleOpenEdit(row.original)}
                >
                  <Edit3 className="h-4 w-4" />
                </IconButton>
              </Tooltip>
            )}
            {can('EMPLOYEE', 'DELETE') && (
              <Tooltip title="Delete Employee">
                <IconButton
                  size="small"
                  color="error"
                  onClick={() => setDeleteTarget(row.original)}
                >
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </Tooltip>
            )}
          </div>
        ),
      },
    ],
    [can, handleOpenEdit]
  );

  const editInitialValues = useMemo<EmployeeInitialValues | undefined>(
    () =>
      editing
        ? {
            _id: editing._id,
            employeeCode: editing.employeeCode,
            firstName: editing.firstName,
            lastName: editing.lastName,
            email: editing.email,
            mobileNumber: editing.mobileNumber,
            dateOfBirth: editing.dateOfBirth,
            gender: editing.gender,
            maritalStatus: editing.maritalStatus,
            bloodGroup: editing.bloodGroup,
            department: editing.department?._id,
            designation: editing.designation?._id,
            branch: editing.branch?._id,
            shift: editing.shift?._id,
            reportingManager: editing.reportingManager?._id,
            joiningDate: editing.joiningDate,
            employmentType: editing.employmentType,
            employmentStatus: editing.employmentStatus,
            address: editing.address,
            emergencyContact: editing.emergencyContact,
            salaryInfo: editing.salaryInfo,
            bankInfo: editing.bankInfo,
          }
        : undefined,
    [editing]
  );

  return (
    <PermissionGuard moduleCode="EMPLOYEE" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Employee Management
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Directory, onboarding, profiles, and organizational assignments
            </p>
          </div>

          {can('EMPLOYEE', 'CREATE') && (
            <Button
              variant="contained"
              startIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditing(null);
                setDialogMode('create');
              }}
              sx={{ textTransform: 'none' }}
            >
              Add Employee
            </Button>
          )}
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TextField
            select
            label="Filter by Department"
            size="small"
            fullWidth
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value);
              setPage(1);
            }}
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
            label="Filter by Status"
            size="small"
            fullWidth
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <MenuItem value="">All Statuses</MenuItem>
            <MenuItem value="ACTIVE">Active</MenuItem>
            <MenuItem value="PROBATION">Probation</MenuItem>
            <MenuItem value="ON_LEAVE">On Leave</MenuItem>
            <MenuItem value="RESIGNED">Resigned</MenuItem>
            <MenuItem value="TERMINATED">Terminated</MenuItem>
          </TextField>
        </div>

        <DataTable
          columns={columns}
          data={employees}
          isLoading={loading}
          searchPlaceholder="Search by name, code, or email..."
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          page={page}
          limit={limit}
          totalPages={totalPages}
          totalItems={totalItems}
          onPageChange={setPage}
          onLimitChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
          emptyTitle="No employees found"
          emptyDescription="Add your first employee or adjust your search filters."
        />

        <EmployeeFormDialog
          open={dialogMode !== null}
          mode={dialogMode ?? 'create'}
          options={options}
          initialValues={editInitialValues}
          onClose={() => {
            setDialogMode(null);
            setEditing(null);
          }}
          onSubmit={handleSave}
        />

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete Employee"
          description={`Are you sure you want to delete ${deleteTarget?.firstName} ${deleteTarget?.lastName} (${deleteTarget?.employeeCode})?`}
          confirmLabel="Delete"
          confirmColor="error"
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </PermissionGuard>
  );
}
