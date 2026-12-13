'use client';

import React, { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';

interface ShiftFormValues {
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  breakMinutes: number;
  description?: string;
  isActive: boolean;
}

interface ShiftFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialValues?: ShiftFormValues;
  onClose: () => void;
  onSubmit: (values: ShiftFormValues) => Promise<void>;
}

export function ShiftFormDialog({
  open,
  mode,
  initialValues,
  onClose,
  onSubmit,
}: ShiftFormDialogProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('18:30');
  const [graceMinutes, setGraceMinutes] = useState(15);
  const [breakMinutes, setBreakMinutes] = useState(60);
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialValues?.name ?? '');
      setCode(initialValues?.code ?? '');
      setStartTime(initialValues?.startTime ?? '09:30');
      setEndTime(initialValues?.endTime ?? '18:30');
      setGraceMinutes(initialValues?.graceMinutes ?? 15);
      setBreakMinutes(initialValues?.breakMinutes ?? 60);
      setDescription(initialValues?.description ?? '');
      setIsActive(initialValues?.isActive ?? true);
    }
  }, [open, initialValues]);

  const handleSave = async () => {
    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        startTime,
        endTime,
        graceMinutes: Math.max(0, Number(graceMinutes)),
        breakMinutes: Math.max(0, Number(breakMinutes)),
        description: description.trim() || undefined,
        isActive,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{mode === 'create' ? 'Add Shift' : 'Edit Shift'}</DialogTitle>
      <DialogContent className="flex flex-col gap-3 pt-2">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            label="Shift Name"
            required
            size="small"
            margin="dense"
            placeholder="e.g. General Shift"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <TextField
            label="Shift Code"
            required
            size="small"
            margin="dense"
            placeholder="e.g. GS"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
          <TextField
            label="Start Time"
            type="time"
            required
            size="small"
            slotProps={{ inputLabel: { shrink: true } }}
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
          />
          <TextField
            label="End Time"
            type="time"
            required
            size="small"
            slotProps={{ inputLabel: { shrink: true } }}
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
          />
          <TextField
            label="Grace Period (minutes)"
            type="number"
            size="small"
            inputProps={{ min: 0, max: 180 }}
            value={graceMinutes}
            onChange={(e) => setGraceMinutes(Number(e.target.value))}
          />
          <TextField
            label="Break Duration (minutes)"
            type="number"
            size="small"
            inputProps={{ min: 0, max: 240 }}
            value={breakMinutes}
            onChange={(e) => setBreakMinutes(Number(e.target.value))}
          />
        </div>

        <TextField
          label="Description"
          multiline
          minRows={2}
          size="small"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <FormControlLabel
          control={
            <Switch
              size="small"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
          }
          label="Active Shift"
        />
      </DialogContent>
      <DialogActions className="px-6 pb-4">
        <Button onClick={onClose} color="inherit" disabled={submitting}>
          Cancel
        </Button>
        <Button
          onClick={handleSave}
          variant="contained"
          disabled={submitting || !name.trim() || !code.trim()}
        >
          {submitting ? 'Saving...' : mode === 'create' ? 'Create Shift' : 'Save Changes'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
