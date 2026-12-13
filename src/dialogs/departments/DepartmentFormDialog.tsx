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

interface DepartmentFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialValues?: {
    name: string;
    code: string;
    description?: string;
    isActive: boolean;
  };
  onClose: () => void;
  onSubmit: (values: {
    name: string;
    code: string;
    description: string;
    isActive: boolean;
  }) => Promise<void>;
}

export function DepartmentFormDialog({
  open,
  mode,
  initialValues,
  onClose,
  onSubmit,
}: DepartmentFormDialogProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialValues?.name ?? '');
      setCode(initialValues?.code ?? '');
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
        description: description.trim(),
        isActive,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>
        {mode === 'create' ? 'New Department' : 'Edit Department'}
      </DialogTitle>
      <DialogContent className="flex flex-col gap-3 pt-2">
        <TextField
          label="Department Name"
          required
          size="small"
          margin="dense"
          fullWidth
          slotProps={{ htmlInput: { minLength: 2, maxLength: 80 } }}
          error={name.length > 0 && name.trim().length < 2}
          helperText={
            name.length > 0 && name.trim().length < 2
              ? 'Must be at least 2 characters'
              : undefined
          }
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {mode === 'create' && (
          <TextField
            label="Department Code (e.g. ENG)"
            required
            size="small"
            margin="dense"
            fullWidth
            slotProps={{ htmlInput: { minLength: 2, maxLength: 20 } }}
            error={code.length > 0 && code.trim().length < 2}
            helperText={
              code.length > 0 && code.trim().length < 2
                ? 'Must be at least 2 characters'
                : undefined
            }
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
        )}
        <TextField
          label="Description"
          size="small"
          margin="dense"
          fullWidth
          multiline
          rows={2}
          slotProps={{ htmlInput: { maxLength: 300 } }}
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
            name.trim().length > 80 ||
            (mode === 'create' && (code.trim().length < 2 || code.trim().length > 20)) ||
            submitting
          }
        >
          {submitting ? 'Saving...' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
