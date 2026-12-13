'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import { Eye, EyeOff } from 'lucide-react';
import {
  createEmployeeSchema,
  type CreateEmployeeInput,
} from '@/validations/employee.validation';

export interface EmployeeOptionsData {
  departments: Array<{ _id: string; name: string; code: string }>;
  designations: Array<{ _id: string; title: string; code: string }>;
  branches: Array<{ _id: string; name: string; code: string; city: string }>;
  shifts?: Array<{ _id: string; name: string; code: string; startTime: string; endTime: string }>;
  managers: Array<{ _id: string; firstName: string; lastName: string; employeeCode: string }>;
  roles: Array<{ _id: string; name: string; code: string }>;
  salaryStructures?: Array<{
    _id: string;
    name: string;
    code: string;
    basicPercent: number;
    hraPercent: number;
    allowancesPercent: number;
  }>;
}

export interface EmployeeInitialValues {
  _id?: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  mobileNumber: string;
  dateOfBirth?: string;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  maritalStatus?: 'SINGLE' | 'MARRIED' | 'DIVORCED' | 'WIDOWED';
  bloodGroup?: string;
  department?: string;
  designation?: string;
  branch?: string;
  shift?: string;
  reportingManager?: string;
  joiningDate: string;
  employmentType: 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERN';
  employmentStatus: 'ACTIVE' | 'PROBATION' | 'ON_LEAVE' | 'RESIGNED' | 'TERMINATED';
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

interface EmployeeFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  options: EmployeeOptionsData;
  initialValues?: EmployeeInitialValues;
  onClose: () => void;
  onSubmit: (values: CreateEmployeeInput) => Promise<void>;
}

const BLOOD_GROUP_OPTIONS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

const RELATIONSHIP_OPTIONS = [
  'Sister',
  'Brother',
  'Father',
  'Mother',
  'Self',
  'Relative',
] as const;

function getMaxDobDate(): string {
  const now = new Date();
  const year = now.getFullYear() - 18;
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function EmployeeFormDialog({
  open,
  mode,
  options,
  initialValues,
  onClose,
  onSubmit,
}: EmployeeFormDialogProps) {
  const [showPassword, setShowPassword] = useState(false);
  const maxDob = getMaxDobDate();

  const defaultRoleId =
    options.roles.find((r) => r.code === 'EMPLOYEE')?._id ??
    options.roles[0]?._id ??
    '';

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<CreateEmployeeInput>({
    resolver: zodResolver(createEmployeeSchema) as never,
    defaultValues: {
      employeeCode: '',
      firstName: '',
      lastName: '',
      email: '',
      mobileNumber: '',
      joiningDate: new Date().toISOString().slice(0, 10),
      employmentType: 'FULL_TIME',
      employmentStatus: 'ACTIVE',
      createUserAccount: mode === 'create',
      roleId: defaultRoleId,
    },
  });

  const createUserAccount = watch('createUserAccount');
  const watchedSalaryStructure = watch('salaryInfo.salaryStructure');
  const watchedCtc = watch('salaryInfo.ctc');
  const lastResetKeyRef = useRef<string>('');

  const applySalarySplit = (ctcAmount: number | undefined, structId: string | undefined) => {
    if (ctcAmount === undefined || Number.isNaN(ctcAmount) || ctcAmount <= 0) {
      setValue('salaryInfo.basicSalary', undefined, { shouldDirty: true });
      setValue('salaryInfo.hra', undefined, { shouldDirty: true });
      setValue('salaryInfo.allowances', undefined, { shouldDirty: true });
      return;
    }
    const struct = options.salaryStructures?.find((s) => String(s._id) === String(structId ?? ''));
    const basicPct = struct?.basicPercent ?? 50;
    const hraPct = struct?.hraPercent ?? 25;
    const allowPct = struct?.allowancesPercent ?? 25;
    const monthly = ctcAmount / 12;
    const basic = Math.round((monthly * basicPct) / 100);
    const hra = Math.round((monthly * hraPct) / 100);
    const allowances =
      Math.abs(basicPct + hraPct + allowPct - 100) < 0.01
        ? Math.max(0, Math.round(monthly) - basic - hra)
        : Math.round((monthly * allowPct) / 100);
    setValue('salaryInfo.basicSalary', basic, { shouldDirty: true });
    setValue('salaryInfo.hra', hra, { shouldDirty: true });
    setValue('salaryInfo.allowances', allowances, { shouldDirty: true });
  };

  useEffect(() => {
    if (!open) {
      lastResetKeyRef.current = '';
      return;
    }

    const resetKey = `${mode}:${initialValues?._id ?? 'new'}`;
    if (lastResetKeyRef.current !== resetKey) {
      lastResetKeyRef.current = resetKey;
      reset({
        employeeCode: initialValues?.employeeCode ?? '',
        firstName: initialValues?.firstName ?? '',
        lastName: initialValues?.lastName ?? '',
        email: initialValues?.email ?? '',
        mobileNumber: initialValues?.mobileNumber ?? '',
        dateOfBirth: initialValues?.dateOfBirth
          ? initialValues.dateOfBirth.slice(0, 10)
          : '',
        gender: initialValues?.gender,
        maritalStatus: initialValues?.maritalStatus,
        bloodGroup: initialValues?.bloodGroup ?? '',
        department: initialValues?.department ?? '',
        designation: initialValues?.designation ?? '',
        branch: initialValues?.branch ?? '',
        shift: initialValues?.shift ?? '',
        reportingManager: initialValues?.reportingManager ?? '',
        joiningDate: initialValues?.joiningDate
          ? initialValues.joiningDate.slice(0, 10)
          : new Date().toISOString().slice(0, 10),
        employmentType: initialValues?.employmentType ?? 'FULL_TIME',
        employmentStatus: initialValues?.employmentStatus ?? 'ACTIVE',
        address: {
          currentAddress: initialValues?.address?.currentAddress ?? '',
          city: initialValues?.address?.city ?? '',
          state: initialValues?.address?.state ?? '',
          postalCode: initialValues?.address?.postalCode ?? '',
        },
        emergencyContact: {
          name: initialValues?.emergencyContact?.name ?? '',
          relationship: initialValues?.emergencyContact?.relationship ?? '',
          phone: initialValues?.emergencyContact?.phone ?? '',
        },
        createUserAccount: mode === 'create',
        userPassword: '',
        roleId: defaultRoleId,
        salaryInfo: {
          salaryStructure: initialValues?.salaryInfo?.salaryStructure || 'DEFAULT',
          ctc: initialValues?.salaryInfo?.ctc,
          basicSalary: initialValues?.salaryInfo?.basicSalary,
          hra: initialValues?.salaryInfo?.hra,
          allowances: initialValues?.salaryInfo?.allowances,
        },
        bankInfo: {
          accountHolderName: initialValues?.bankInfo?.accountHolderName ?? '',
          bankName: initialValues?.bankInfo?.bankName ?? '',
          accountNumber: initialValues?.bankInfo?.accountNumber ?? '',
          ifscCode: initialValues?.bankInfo?.ifscCode ?? '',
          branchName: initialValues?.bankInfo?.branchName ?? '',
          panNumber: initialValues?.bankInfo?.panNumber ?? '',
          uanNumber: initialValues?.bankInfo?.uanNumber ?? '',
          esicNumber: initialValues?.bankInfo?.esicNumber ?? '',
        },
      });
    } else {
      if (initialValues?.salaryInfo && !dirtyFields.salaryInfo) {
        setValue('salaryInfo', {
          salaryStructure: initialValues.salaryInfo.salaryStructure || 'DEFAULT',
          ctc: initialValues.salaryInfo.ctc,
          basicSalary: initialValues.salaryInfo.basicSalary,
          hra: initialValues.salaryInfo.hra,
          allowances: initialValues.salaryInfo.allowances,
        });
      }
      if (initialValues?.bankInfo && !dirtyFields.bankInfo) {
        setValue('bankInfo', {
          accountHolderName: initialValues.bankInfo.accountHolderName ?? '',
          bankName: initialValues.bankInfo.bankName ?? '',
          accountNumber: initialValues.bankInfo.accountNumber ?? '',
          ifscCode: initialValues.bankInfo.ifscCode ?? '',
          branchName: initialValues.bankInfo.branchName ?? '',
          panNumber: initialValues.bankInfo.panNumber ?? '',
          uanNumber: initialValues.bankInfo.uanNumber ?? '',
          esicNumber: initialValues.bankInfo.esicNumber ?? '',
        });
      }
    }
  }, [
    open,
    mode,
    initialValues,
    defaultRoleId,
    reset,
    setValue,
    dirtyFields.salaryInfo,
    dirtyFields.bankInfo,
  ]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        {mode === 'create' ? 'Add New Employee' : 'Edit Employee'}
      </DialogTitle>
      <form
        onSubmit={handleSubmit((values) => {
          const normalizedValues: CreateEmployeeInput = {
            ...values,
            salaryInfo: values.salaryInfo
              ? {
                  ...values.salaryInfo,
                  salaryStructure:
                    values.salaryInfo.salaryStructure === 'DEFAULT'
                      ? undefined
                      : values.salaryInfo.salaryStructure,
                }
              : undefined,
          };
          if (mode === 'create') {
            const { employeeCode: _omitted, ...rest } = normalizedValues;
            return onSubmit(rest);
          }
          return onSubmit(normalizedValues);
        })}
        noValidate
      >
        <DialogContent dividers className="space-y-5">
          <div>
            <p className="mb-3 text-xs font-bold tracking-wider text-slate-500 uppercase">
              Basic Information
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {mode === 'edit' && (
                <TextField
                  label="Employee ID"
                  size="small"
                  fullWidth
                  disabled
                  {...register('employeeCode')}
                />
              )}
              <TextField
                label="First Name"
                required
                size="small"
                fullWidth
                slotProps={{ htmlInput: { maxLength: 50 } }}
                error={Boolean(errors.firstName)}
                helperText={errors.firstName?.message}
                {...register('firstName')}
              />
              <TextField
                label="Last Name"
                required
                size="small"
                fullWidth
                slotProps={{ htmlInput: { maxLength: 50 } }}
                error={Boolean(errors.lastName)}
                helperText={errors.lastName?.message}
                {...register('lastName')}
              />
              <TextField
                label="Work Email"
                required
                type="email"
                size="small"
                fullWidth
                slotProps={{ htmlInput: { maxLength: 100 } }}
                error={Boolean(errors.email)}
                helperText={errors.email?.message}
                {...register('email')}
              />
              <TextField
                label="Mobile Number"
                required
                size="small"
                fullWidth
                slotProps={{ htmlInput: { maxLength: 15 } }}
                error={Boolean(errors.mobileNumber)}
                helperText={errors.mobileNumber?.message}
                {...register('mobileNumber')}
              />
              <TextField
                label="Date of Birth"
                type="date"
                size="small"
                fullWidth
                slotProps={{
                  inputLabel: { shrink: true },
                  htmlInput: { max: maxDob },
                }}
                error={Boolean(errors.dateOfBirth)}
                helperText={errors.dateOfBirth?.message}
                {...register('dateOfBirth')}
              />
              <Controller
                name="gender"
                control={control}
                render={({ field }) => (
                  <TextField
                    select
                    label="Gender"
                    size="small"
                    fullWidth
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  >
                    <MenuItem value="">Select</MenuItem>
                    <MenuItem value="MALE">Male</MenuItem>
                    <MenuItem value="FEMALE">Female</MenuItem>
                    <MenuItem value="OTHER">Other</MenuItem>
                  </TextField>
                )}
              />
              <Controller
                name="maritalStatus"
                control={control}
                render={({ field }) => (
                  <TextField
                    select
                    label="Marital Status"
                    size="small"
                    fullWidth
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  >
                    <MenuItem value="">Select</MenuItem>
                    <MenuItem value="SINGLE">Single</MenuItem>
                    <MenuItem value="MARRIED">Married</MenuItem>
                    <MenuItem value="DIVORCED">Divorced</MenuItem>
                    <MenuItem value="WIDOWED">Widowed</MenuItem>
                  </TextField>
                )}
              />
              <Controller
                name="bloodGroup"
                control={control}
                render={({ field }) => (
                  <TextField
                    select
                    label="Blood Group"
                    size="small"
                    fullWidth
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  >
                    <MenuItem value="">Select</MenuItem>
                    {BLOOD_GROUP_OPTIONS.map((bg) => (
                      <MenuItem key={bg} value={bg}>
                        {bg}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
            </div>
          </div>

          <Divider />

          <div>
            <p className="mb-3 text-xs font-bold tracking-wider text-slate-500 uppercase">
              Employment & Organization
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Controller
                name="department"
                control={control}
                render={({ field }) => (
                  <TextField
                    select
                    label="Department"
                    size="small"
                    fullWidth
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  >
                    <MenuItem value="">Unassigned</MenuItem>
                    {options.departments.map((d) => (
                      <MenuItem key={d._id} value={d._id}>
                        {d.name}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
              <Controller
                name="designation"
                control={control}
                render={({ field }) => (
                  <TextField
                    select
                    label="Designation"
                    size="small"
                    fullWidth
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  >
                    <MenuItem value="">Unassigned</MenuItem>
                    {options.designations.map((d) => (
                      <MenuItem key={d._id} value={d._id}>
                        {d.title}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
              <Controller
                name="branch"
                control={control}
                render={({ field }) => (
                  <TextField
                    select
                    label="Branch"
                    size="small"
                    fullWidth
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  >
                    <MenuItem value="">Unassigned</MenuItem>
                    {options.branches.map((b) => (
                      <MenuItem key={b._id} value={b._id}>
                        {b.name} ({b.city})
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
              <Controller
                name="shift"
                control={control}
                render={({ field }) => (
                  <TextField
                    select
                    label="Shift"
                    size="small"
                    fullWidth
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  >
                    <MenuItem value="">Unassigned</MenuItem>
                    {(options.shifts ?? []).map((s) => (
                      <MenuItem key={s._id} value={s._id}>
                        {s.name} ({s.startTime} – {s.endTime})
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
              <Controller
                name="reportingManager"
                control={control}
                render={({ field }) => (
                  <TextField
                    select
                    label="Reporting Manager"
                    size="small"
                    fullWidth
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  >
                    <MenuItem value="">None</MenuItem>
                    {options.managers.map((m) => (
                      <MenuItem key={m._id} value={m._id}>
                        {m.firstName} {m.lastName} ({m.employeeCode})
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
              <TextField
                label="Joining Date"
                required
                type="date"
                size="small"
                fullWidth
                slotProps={{ inputLabel: { shrink: true } }}
                error={Boolean(errors.joiningDate)}
                helperText={errors.joiningDate?.message}
                {...register('joiningDate')}
              />
              <Controller
                name="employmentType"
                control={control}
                render={({ field }) => (
                  <TextField
                    select
                    label="Employment Type"
                    size="small"
                    fullWidth
                    value={field.value}
                    onChange={field.onChange}
                  >
                    <MenuItem value="FULL_TIME">Full Time</MenuItem>
                    <MenuItem value="PART_TIME">Part Time</MenuItem>
                    <MenuItem value="CONTRACT">Contract</MenuItem>
                    <MenuItem value="INTERN">Intern</MenuItem>
                  </TextField>
                )}
              />
              <Controller
                name="employmentStatus"
                control={control}
                render={({ field }) => (
                  <TextField
                    select
                    label="Employment Status"
                    size="small"
                    fullWidth
                    value={field.value}
                    onChange={field.onChange}
                  >
                    <MenuItem value="ACTIVE">Active</MenuItem>
                    <MenuItem value="PROBATION">Probation</MenuItem>
                    <MenuItem value="ON_LEAVE">On Leave</MenuItem>
                    <MenuItem value="RESIGNED">Resigned</MenuItem>
                    <MenuItem value="TERMINATED">Terminated</MenuItem>
                  </TextField>
                )}
              />
            </div>
          </div>

          <Divider />

          <div>
            <p className="mb-3 text-xs font-bold tracking-wider text-slate-500 uppercase">
              Address & Emergency Contact
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <TextField
                label="Current Address"
                size="small"
                fullWidth
                className="sm:col-span-2"
                slotProps={{ htmlInput: { maxLength: 250 } }}
                error={Boolean(errors.address?.currentAddress)}
                helperText={errors.address?.currentAddress?.message}
                {...register('address.currentAddress')}
              />
              <TextField
                label="City"
                size="small"
                fullWidth
                slotProps={{ htmlInput: { maxLength: 60 } }}
                error={Boolean(errors.address?.city)}
                helperText={errors.address?.city?.message}
                {...register('address.city')}
              />
              <TextField
                label="Emergency Contact Name"
                size="small"
                fullWidth
                slotProps={{ htmlInput: { maxLength: 80 } }}
                error={Boolean(errors.emergencyContact?.name)}
                helperText={errors.emergencyContact?.name?.message}
                {...register('emergencyContact.name')}
              />
              <Controller
                name="emergencyContact.relationship"
                control={control}
                render={({ field }) => (
                  <TextField
                    select
                    label="Relationship"
                    size="small"
                    fullWidth
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  >
                    <MenuItem value="">Select</MenuItem>
                    {RELATIONSHIP_OPTIONS.map((rel) => (
                      <MenuItem key={rel} value={rel}>
                        {rel}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
              <TextField
                label="Emergency Phone"
                size="small"
                fullWidth
                slotProps={{ htmlInput: { maxLength: 15 } }}
                error={Boolean(errors.emergencyContact?.phone)}
                helperText={errors.emergencyContact?.phone?.message}
                {...register('emergencyContact.phone')}
              />
            </div>
          </div>

          <Divider />
          <div className="space-y-3">
            <p className="text-xs font-bold tracking-wider text-slate-500 uppercase">
              Salary Information (Optional)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Controller
                    name="salaryInfo.salaryStructure"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        select
                        label="Salary Structure"
                        size="small"
                        fullWidth
                        slotProps={{
                          inputLabel: { shrink: true },
                          select: { displayEmpty: true },
                        }}
                        value={field.value ? String(field.value) : 'DEFAULT'}
                        onChange={(e) => {
                          const structId = e.target.value;
                          field.onChange(structId);
                          applySalarySplit(
                            watchedCtc !== undefined ? Number(watchedCtc) : undefined,
                            structId
                          );
                        }}
                      >
                        <MenuItem value="DEFAULT">Default (50% / 25% / 25%)</MenuItem>
                        {(options.salaryStructures ?? []).map((s) => (
                          <MenuItem key={s._id} value={String(s._id)}>
                            {s.name} ({s.basicPercent}% / {s.hraPercent}% / {s.allowancesPercent}%)
                          </MenuItem>
                        ))}
                      </TextField>
                    )}
                  />
                  <Controller
                    name="salaryInfo.ctc"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        label="Annual CTC (INR)"
                        type="number"
                        size="small"
                        fullWidth
                        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: 0, step: 'any' } }}
                        error={Boolean(errors.salaryInfo?.ctc)}
                        helperText={errors.salaryInfo?.ctc?.message}
                        value={field.value ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const nextCtc = raw === '' ? undefined : Number(raw);
                          field.onChange(nextCtc);
                          applySalarySplit(nextCtc, watchedSalaryStructure);
                        }}
                      />
                    )}
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Controller
                    name="salaryInfo.basicSalary"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        label="Monthly Basic (INR)"
                        type="number"
                        size="small"
                        fullWidth
                        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: 0, step: 'any' } }}
                        error={Boolean(errors.salaryInfo?.basicSalary)}
                        helperText={errors.salaryInfo?.basicSalary?.message}
                        value={field.value ?? ''}
                        onChange={(e) =>
                          field.onChange(e.target.value === '' ? undefined : Number(e.target.value))
                        }
                      />
                    )}
                  />
                  <Controller
                    name="salaryInfo.hra"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        label="Monthly HRA (INR)"
                        type="number"
                        size="small"
                        fullWidth
                        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: 0, step: 'any' } }}
                        error={Boolean(errors.salaryInfo?.hra)}
                        helperText={errors.salaryInfo?.hra?.message}
                        value={field.value ?? ''}
                        onChange={(e) =>
                          field.onChange(e.target.value === '' ? undefined : Number(e.target.value))
                        }
                      />
                    )}
                  />
                  <Controller
                    name="salaryInfo.allowances"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        label="Monthly Allowances (INR)"
                        type="number"
                        size="small"
                        fullWidth
                        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: 0, step: 'any' } }}
                        error={Boolean(errors.salaryInfo?.allowances)}
                        helperText={errors.salaryInfo?.allowances?.message}
                        value={field.value ?? ''}
                        onChange={(e) =>
                          field.onChange(e.target.value === '' ? undefined : Number(e.target.value))
                        }
                      />
                    )}
                  />
                </div>
              </div>

          <Divider />
          <div className="space-y-3">
            <p className="text-xs font-bold tracking-wider text-slate-500 uppercase">
              Bank &amp; Statutory Details (Optional)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField
                label="Bank Name"
                size="small"
                fullWidth
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 100 } }}
                {...register('bankInfo.bankName')}
              />
              <TextField
                label="Account Number"
                size="small"
                fullWidth
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 30 } }}
                {...register('bankInfo.accountNumber')}
              />
              <TextField
                label="IFSC Code"
                size="small"
                fullWidth
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 20 } }}
                {...register('bankInfo.ifscCode')}
              />
              <TextField
                label="Account Holder Name"
                size="small"
                fullWidth
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 100 } }}
                {...register('bankInfo.accountHolderName')}
              />
              <TextField
                label="Branch Name"
                size="small"
                fullWidth
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 100 } }}
                {...register('bankInfo.branchName')}
              />
              <TextField
                label="PAN Number"
                size="small"
                fullWidth
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 20 } }}
                {...register('bankInfo.panNumber')}
              />
              <TextField
                label="UAN Number"
                size="small"
                fullWidth
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 30 } }}
                {...register('bankInfo.uanNumber')}
              />
              <TextField
                label="ESIC Number"
                size="small"
                fullWidth
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 30 } }}
                {...register('bankInfo.esicNumber')}
              />
            </div>
          </div>

          {mode === 'create' && (
            <>
              <Divider />
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                    HRMS Login & Role Permissions
                  </p>
                  <Controller
                    name="createUserAccount"
                    control={control}
                    render={({ field }) => (
                      <FormControlLabel
                        control={
                          <Switch
                            size="small"
                            checked={Boolean(field.value)}
                            onChange={(e) => field.onChange(e.target.checked)}
                          />
                        }
                        label={
                          <span className="text-xs font-medium">
                            Enable HRMS Login Account
                          </span>
                        }
                      />
                    )}
                  />
                </div>

                {createUserAccount && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Controller
                      name="roleId"
                      control={control}
                      render={({ field }) => (
                        <TextField
                          select
                          label="System Role"
                          required
                          size="small"
                          fullWidth
                          error={Boolean(errors.roleId)}
                          helperText={errors.roleId?.message}
                          value={field.value ?? ''}
                          onChange={field.onChange}
                        >
                          {options.roles.map((r) => (
                            <MenuItem key={r._id} value={r._id}>
                              {r.name}
                            </MenuItem>
                          ))}
                        </TextField>
                      )}
                    />
                    <TextField
                      label="Initial Login Password (min 8 chars)"
                      required
                      type={showPassword ? 'text' : 'password'}
                      size="small"
                      fullWidth
                      error={Boolean(errors.userPassword)}
                      helperText={errors.userPassword?.message}
                      slotProps={{
                        htmlInput: { maxLength: 64 },
                        input: {
                          endAdornment: (
                            <InputAdornment position="end">
                              <IconButton
                                size="small"
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                onClick={() => setShowPassword((prev) => !prev)}
                                edge="end"
                              >
                                {showPassword ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </IconButton>
                            </InputAdornment>
                          ),
                        },
                      }}
                      {...register('userPassword')}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} color="inherit" disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={isSubmitting}>
            {isSubmitting
              ? 'Saving...'
              : mode === 'create'
              ? 'Create Employee'
              : 'Save Changes'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
