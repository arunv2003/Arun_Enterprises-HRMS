'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';

export interface LeaveTypeOption {
  _id: string;
  name: string;
  code: string;
  daysPerYear: number;
  isPaid: boolean;
  allowHalfDay: boolean;
}

export interface LeaveBalanceItem {
  leaveType: LeaveTypeOption;
  usedDays: number;
  pendingDays: number;
  totalAllowed: number;
  remainingDays: number | null;
}

interface ApplyLeaveDialogProps {
  open: boolean;
  leaveTypes: LeaveTypeOption[];
  balances: LeaveBalanceItem[];
  workingDays?: string[];
  onClose: () => void;
  onSubmit: (values: {
    leaveTypeId: string;
    startDate: string;
    endDate: string;
    isHalfDay: boolean;
    reason: string;
  }) => Promise<void>;
}

const DAY_CODES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
const DEFAULT_WORKING_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI'];

export function ApplyLeaveDialog({
  open,
  leaveTypes,
  balances,
  workingDays,
  onClose,
  onSubmit,
}: ApplyLeaveDialogProps) {
  const todayStr = new Date().toISOString().slice(0, 10);

  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      const today = new Date().toISOString().slice(0, 10);
      setLeaveTypeId(leaveTypes[0]?._id ?? '');
      setStartDate(today);
      setEndDate(today);
      setIsHalfDay(false);
      setReason('');
      setError(null);
    }
  }, [open, leaveTypes]);

  const selectedLeaveType = useMemo(
    () => leaveTypes.find((lt) => lt._id === leaveTypeId),
    [leaveTypes, leaveTypeId]
  );

  const selectedBalance = useMemo(
    () => balances.find((b) => b.leaveType._id === leaveTypeId),
    [balances, leaveTypeId]
  );

  const calculatedDays = useMemo(() => {
    if (!startDate || !endDate || endDate < startDate) return 0;
    const activeSet = new Set(
      workingDays && workingDays.length > 0 ? workingDays : DEFAULT_WORKING_DAYS
    );
    const start = new Date(`${startDate}T00:00:00.000Z`);
    const end = new Date(`${endDate}T00:00:00.000Z`);
    if (isHalfDay) {
      const code = DAY_CODES[start.getUTCDay()] ?? 'MON';
      return activeSet.has(code) ? 0.5 : 0;
    }
    let count = 0;
    const cursor = new Date(start.getTime());
    while (cursor.getTime() <= end.getTime()) {
      const code = DAY_CODES[cursor.getUTCDay()] ?? 'MON';
      if (activeSet.has(code)) count += 1;
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return count;
  }, [startDate, endDate, isHalfDay, workingDays]);

  const handleToggleHalfDay = (checked: boolean) => {
    setIsHalfDay(checked);
    if (checked) {
      setEndDate(startDate);
    }
  };

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    if (isHalfDay || endDate < val) {
      setEndDate(val);
    }
  };

  const handleLeaveTypeChange = (val: string) => {
    setLeaveTypeId(val);
    const nextType = leaveTypes.find((lt) => lt._id === val);
    if (nextType && !nextType.allowHalfDay && isHalfDay) {
      setIsHalfDay(false);
    }
  };

  const handleSave = async () => {
    setError(null);
    if (!leaveTypeId) {
      setError('Please select a leave type');
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      setError('End date cannot be before start date');
      return;
    }
    if (reason.trim().length < 5) {
      setError('Please provide a reason (at least 5 characters)');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        leaveTypeId,
        startDate,
        endDate: isHalfDay ? startDate : endDate,
        isHalfDay,
        reason: reason.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit leave request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Apply for Leave</DialogTitle>
      <DialogContent className="flex flex-col gap-3 pt-2">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <TextField
          select
          label="Leave Type"
          required
          size="small"
          margin="dense"
          value={leaveTypeId}
          onChange={(e) => handleLeaveTypeChange(e.target.value)}
        >
          {leaveTypes.map((lt) => {
            const bal = balances.find((b) => b.leaveType._id === lt._id);
            const balanceLabel =
              bal && bal.remainingDays !== null
                ? ` (${bal.remainingDays} days left)`
                : lt.isPaid
                  ? ''
                  : ' (Unpaid)';
            return (
              <MenuItem key={lt._id} value={lt._id}>
                {lt.name} ({lt.code}){balanceLabel}
              </MenuItem>
            );
          })}
        </TextField>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            label="Start Date"
            type="date"
            required
            size="small"
            InputLabelProps={{ shrink: true }}
            value={startDate}
            onChange={(e) => handleStartDateChange(e.target.value)}
          />
          <TextField
            label="End Date"
            type="date"
            required
            size="small"
            InputLabelProps={{ shrink: true }}
            value={isHalfDay ? startDate : endDate}
            disabled={isHalfDay}
            inputProps={{ min: startDate }}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={isHalfDay}
                disabled={!selectedLeaveType?.allowHalfDay}
                onChange={(e) => handleToggleHalfDay(e.target.checked)}
              />
            }
            label={
              <span className="text-xs font-medium text-slate-700">
                Half-day leave (0.5 day)
              </span>
            }
          />
          <div className="text-xs font-semibold text-slate-700">
            Duration: {calculatedDays} day{calculatedDays === 1 ? '' : 's'}
            {selectedBalance && selectedBalance.remainingDays !== null && (
              <span className="ml-2 font-normal text-slate-500">
                • Available: {selectedBalance.remainingDays}d
              </span>
            )}
          </div>
        </div>

        <TextField
          label="Reason"
          required
          multiline
          minRows={3}
          size="small"
          placeholder="Briefly describe the reason for your leave..."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </DialogContent>
      <DialogActions className="px-6 pb-4">
        <Button onClick={onClose} color="inherit" disabled={submitting}>
          Cancel
        </Button>
        <Button
          onClick={handleSave}
          variant="contained"
          disabled={submitting || !leaveTypeId || calculatedDays <= 0}
        >
          {submitting ? 'Submitting...' : 'Submit Application'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
