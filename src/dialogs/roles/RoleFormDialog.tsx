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

interface RoleFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit' | 'duplicate';
  initialName?: string;
  initialCode?: string;
  initialDescription?: string;
  initialActive?: boolean;
  isSuperAdmin?: boolean;
  onClose: () => void;
  onSubmit: (values: {
    name: string;
    code: string;
    description: string;
    isActive: boolean;
  }) => Promise<void>;
}

export function RoleFormDialog({
  open,
  mode,
  initialName = '',
  initialCode = '',
  initialDescription = '',
  initialActive = true,
  isSuperAdmin = false,
  onClose,
  onSubmit,
}: RoleFormDialogProps) {
  const [name, setName] = useState(initialName);
  const [code, setCode] = useState(initialCode);
  const [description, setDescription] = useState(initialDescription);
  const [isActive, setIsActive] = useState(initialActive);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setCode(initialCode);
      setDescription(initialDescription);
      setIsActive(initialActive);
    }
  }, [open, initialName, initialCode, initialDescription, initialActive]);

  const title =
    mode === 'create'
      ? 'Create Custom Role'
      : mode === 'duplicate'
      ? 'Duplicate Role & Permissions'
      : 'Edit Role';

  const handleConfirm = async () => {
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

  const canSubmit =
    name.trim().length >= 2 &&
    name.trim().length <= 60 &&
    (mode === 'edit' || (code.trim().length >= 2 && code.trim().length <= 40));

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent className="flex flex-col gap-3 pt-2">
        <TextField
          label={mode === 'duplicate' ? 'New Role Name' : 'Role Name'}
          required
          fullWidth
          size="small"
          margin="dense"
          slotProps={{ htmlInput: { minLength: 2, maxLength: 60 } }}
          error={name.length > 0 && name.trim().length < 2}
          helperText={
            name.length > 0 && name.trim().length < 2
              ? 'Must be 2 to 60 characters'
              : undefined
          }
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {mode !== 'edit' && (
          <TextField
            label={mode === 'duplicate' ? 'New Role Code' : 'Role Code'}
            required
            fullWidth
            size="small"
            margin="dense"
            slotProps={{ htmlInput: { minLength: 2, maxLength: 40 } }}
            error={code.length > 0 && code.trim().length < 2}
            helperText={
              code.length > 0 && code.trim().length < 2
                ? 'Must be 2 to 40 characters'
                : undefined
            }
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
        )}
        <TextField
          label="Description"
          fullWidth
          size="small"
          margin="dense"
          multiline
          rows={2}
          slotProps={{ htmlInput: { maxLength: 300 } }}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        {mode === 'edit' && !isSuperAdmin && (
          <FormControlLabel
            control={
              <Switch
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
            }
            label="Role Active"
          />
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={submitting}>
          Cancel
        </Button>
        <Button
          onClick={handleConfirm}
          variant="contained"
          disabled={!canSubmit || submitting}
        >
          {submitting
            ? 'Saving...'
            : mode === 'create'
            ? 'Create'
            : mode === 'duplicate'
            ? 'Duplicate'
            : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
