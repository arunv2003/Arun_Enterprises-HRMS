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

interface DesignationFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialValues?: {
    title: string;
    code: string;
    level: number;
    description?: string;
    isActive: boolean;
  };
  onClose: () => void;
  onSubmit: (values: {
    title: string;
    code: string;
    level: number;
    description: string;
    isActive: boolean;
  }) => Promise<void>;
}

export function DesignationFormDialog({
  open,
  mode,
  initialValues,
  onClose,
  onSubmit,
}: DesignationFormDialogProps) {
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [level, setLevel] = useState(1);
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle(initialValues?.title ?? '');
      setCode(initialValues?.code ?? '');
      setLevel(initialValues?.level ?? 1);
      setDescription(initialValues?.description ?? '');
      setIsActive(initialValues?.isActive ?? true);
    }
  }, [open, initialValues]);

  const handleSave = async () => {
    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        code: code.trim().toUpperCase(),
        level: Number(level) || 1,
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
        {mode === 'create' ? 'New Designation' : 'Edit Designation'}
      </DialogTitle>
      <DialogContent className="flex flex-col gap-3 pt-2">
        <TextField
          label="Title"
          required
          size="small"
          margin="dense"
          fullWidth
          slotProps={{ htmlInput: { minLength: 2, maxLength: 80 } }}
          error={title.length > 0 && title.trim().length < 2}
          helperText={
            title.length > 0 && title.trim().length < 2
              ? 'Must be at least 2 characters'
              : undefined
          }
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        {mode === 'create' && (
          <TextField
            label="Code (e.g. SWE-2)"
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
          label="Hierarchy Level"
          type="number"
          size="small"
          margin="dense"
          fullWidth
          slotProps={{ htmlInput: { min: 1, max: 20 } }}
          error={level < 1 || level > 20}
          helperText={level < 1 || level > 20 ? 'Must be between 1 and 20' : undefined}
          value={level}
          onChange={(e) => setLevel(Number(e.target.value))}
        />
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
            title.trim().length < 2 ||
            title.trim().length > 80 ||
            level < 1 ||
            level > 20 ||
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
