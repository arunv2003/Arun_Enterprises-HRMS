'use client';

import React, { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';

export interface HolidayBranchOption {
  _id: string;
  name: string;
  city: string;
}

interface HolidayFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  branches: HolidayBranchOption[];
  initialValues?: {
    name: string;
    date: string;
    type: 'PUBLIC' | 'OPTIONAL' | 'RESTRICTED';
    branch?: string;
    description?: string;
    isActive: boolean;
  };
  onClose: () => void;
  onSubmit: (values: {
    name: string;
    date: string;
    type: 'PUBLIC' | 'OPTIONAL' | 'RESTRICTED';
    branch?: string;
    description?: string;
    isActive: boolean;
  }) => Promise<void>;
}

export function HolidayFormDialog({
  open,
  mode,
  branches,
  initialValues,
  onClose,
  onSubmit,
}: HolidayFormDialogProps) {
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [type, setType] = useState<'PUBLIC' | 'OPTIONAL' | 'RESTRICTED'>('PUBLIC');
  const [branch, setBranch] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialValues?.name ?? '');
      setDate(
        initialValues?.date
          ? initialValues.date.slice(0, 10)
          : new Date().toISOString().slice(0, 10)
      );
      setType(initialValues?.type ?? 'PUBLIC');
      setBranch(initialValues?.branch ?? '');
      setDescription(initialValues?.description ?? '');
      setIsActive(initialValues?.isActive ?? true);
    }
  }, [open, initialValues]);

  const handleSave = async () => {
    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        date,
        type,
        branch: branch || undefined,
        description: description.trim() || undefined,
        isActive,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>
        {mode === 'create' ? 'Add Holiday' : 'Edit Holiday'}
      </DialogTitle>
      <DialogContent className="flex flex-col gap-3 pt-2">
        <TextField
          label="Holiday Name"
          required
          size="small"
          margin="dense"
          fullWidth
          slotProps={{ htmlInput: { minLength: 2, maxLength: 100 } }}
          error={name.length > 0 && name.trim().length < 2}
          helperText={
            name.length > 0 && name.trim().length < 2
              ? 'Must be at least 2 characters'
              : undefined
          }
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label="Date"
          required
          type="date"
          size="small"
          margin="dense"
          fullWidth
          slotProps={{ inputLabel: { shrink: true } }}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <TextField
          select
          label="Holiday Type"
          size="small"
          margin="dense"
          fullWidth
          value={type}
          onChange={(e) =>
            setType(e.target.value as 'PUBLIC' | 'OPTIONAL' | 'RESTRICTED')
          }
        >
          <MenuItem value="PUBLIC">Public Holiday</MenuItem>
          <MenuItem value="OPTIONAL">Optional Holiday</MenuItem>
          <MenuItem value="RESTRICTED">Restricted Holiday</MenuItem>
        </TextField>
        <TextField
          select
          label="Applicable Branch"
          size="small"
          margin="dense"
          fullWidth
          value={branch || 'ALL'}
          onChange={(e) =>
            setBranch(e.target.value === 'ALL' ? '' : e.target.value)
          }
        >
          <MenuItem value="ALL">All Branches</MenuItem>
          {branches.map((b) => (
            <MenuItem key={b._id} value={b._id}>
              {b.name} ({b.city})
            </MenuItem>
          ))}
        </TextField>
        <TextField
          label="Description"
          size="small"
          margin="dense"
          fullWidth
          multiline
          slotProps={{ htmlInput: { maxLength: 300 } }}
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <FormControlLabel
          control={
            <Switch checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          }
          label="Active"
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={submitting}>
          Cancel
        </Button>
        <Button
          onClick={handleSave}
          variant="contained"
          disabled={
            name.trim().length < 2 ||
            name.trim().length > 100 ||
            !date ||
            submitting
          }
        >
          {submitting ? 'Saving...' : mode === 'create' ? 'Add Holiday' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
