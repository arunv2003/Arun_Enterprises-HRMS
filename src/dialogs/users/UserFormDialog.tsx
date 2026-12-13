'use client';

import React, { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import { Eye, EyeOff } from 'lucide-react';

export interface RoleOption {
  _id: string;
  name: string;
  code: string;
}

interface UserFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  roles: RoleOption[];
  initialValues?: {
    firstName: string;
    lastName: string;
    email: string;
    roleId: string;
    isActive: boolean;
  };
  onClose: () => void;
  onSubmit: (values: {
    firstName: string;
    lastName: string;
    email: string;
    password?: string;
    roleId: string;
    isActive: boolean;
  }) => Promise<void>;
}

export function UserFormDialog({
  open,
  mode,
  roles,
  initialValues,
  onClose,
  onSubmit,
}: UserFormDialogProps) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [roleId, setRoleId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setFirstName(initialValues?.firstName ?? '');
      setLastName(initialValues?.lastName ?? '');
      setEmail(initialValues?.email ?? '');
      setPassword('');
      setShowPassword(false);
      setRoleId(initialValues?.roleId ?? roles[0]?._id ?? '');
      setIsActive(initialValues?.isActive ?? true);
    }
  }, [open, initialValues, roles]);

  const handleSave = async () => {
    setSubmitting(true);
    try {
      await onSubmit({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        ...(mode === 'create' ? { password } : {}),
        roleId,
        isActive,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const valid =
    firstName.trim().length >= 2 &&
    firstName.trim().length <= 50 &&
    lastName.trim().length >= 2 &&
    lastName.trim().length <= 50 &&
    Boolean(roleId) &&
    (mode === 'edit' ||
      (isEmailValid &&
        email.trim().length >= 5 &&
        email.trim().length <= 100 &&
        password.length >= 8 &&
        password.length <= 64));

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{mode === 'create' ? 'Add New User' : 'Edit User'}</DialogTitle>
      <DialogContent className="flex flex-col gap-3 pt-2">
        <TextField
          label="First Name"
          required
          size="small"
          margin="dense"
          fullWidth
          slotProps={{ htmlInput: { minLength: 2, maxLength: 50 } }}
          error={firstName.length > 0 && firstName.trim().length < 2}
          helperText={
            firstName.length > 0 && firstName.trim().length < 2
              ? 'Must be 2 to 50 characters'
              : undefined
          }
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
        />
        <TextField
          label="Last Name"
          required
          size="small"
          margin="dense"
          fullWidth
          slotProps={{ htmlInput: { minLength: 2, maxLength: 50 } }}
          error={lastName.length > 0 && lastName.trim().length < 2}
          helperText={
            lastName.length > 0 && lastName.trim().length < 2
              ? 'Must be 2 to 50 characters'
              : undefined
          }
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
        />
        {mode === 'create' && (
          <>
            <TextField
              label="Work Email"
              required
              type="email"
              size="small"
              margin="dense"
              fullWidth
              slotProps={{ htmlInput: { minLength: 5, maxLength: 100 } }}
              error={email.length > 0 && !isEmailValid}
              helperText={
                email.length > 0 && !isEmailValid
                  ? 'Enter a valid email address'
                  : undefined
              }
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <TextField
              label="Initial Password (min 8 chars)"
              required
              type={showPassword ? 'text' : 'password'}
              size="small"
              margin="dense"
              fullWidth
              error={password.length > 0 && (password.length < 8 || password.length > 64)}
              helperText={
                password.length > 0 && (password.length < 8 || password.length > 64)
                  ? 'Password must be 8 to 64 characters'
                  : undefined
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              slotProps={{
                htmlInput: { minLength: 8, maxLength: 64 },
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
            />
          </>
        )}
        <TextField
          select
          label="Assigned Role"
          required
          size="small"
          margin="dense"
          fullWidth
          value={roleId}
          onChange={(e) => setRoleId(e.target.value)}
        >
          {roles.map((r) => (
            <MenuItem key={r._id} value={r._id}>
              {r.name}
            </MenuItem>
          ))}
        </TextField>
        <FormControlLabel
          control={
            <Switch
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
          }
          label="Account Active"
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={submitting}>
          Cancel
        </Button>
        <Button onClick={handleSave} variant="contained" disabled={!valid || submitting}>
          {submitting ? 'Saving...' : mode === 'create' ? 'Create User' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
