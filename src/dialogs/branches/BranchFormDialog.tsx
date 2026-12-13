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
import { BranchLocationMapPicker } from '@/components/maps/BranchLocationMapPicker';

interface BranchFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialValues?: {
    name: string;
    code: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
    latitude?: number;
    longitude?: number;
    radius?: number;
    isHeadOffice: boolean;
    isActive: boolean;
  };
  onClose: () => void;
  onSubmit: (values: {
    name: string;
    code: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
    latitude?: number;
    longitude?: number;
    radius: number;
    isHeadOffice: boolean;
    isActive: boolean;
  }) => Promise<void>;
}

export function BranchFormDialog({
  open,
  mode,
  initialValues,
  onClose,
  onSubmit,
}: BranchFormDialogProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [latitude, setLatitude] = useState<number | undefined>(28.6139);
  const [longitude, setLongitude] = useState<number | undefined>(77.209);
  const [radius, setRadius] = useState<number>(100);
  const [isHeadOffice, setIsHeadOffice] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialValues?.name ?? '');
      setCode(initialValues?.code ?? '');
      setAddress(initialValues?.address ?? '');
      setCity(initialValues?.city ?? '');
      setState(initialValues?.state ?? '');
      setPostalCode(initialValues?.postalCode ?? '');
      setLatitude(initialValues?.latitude ?? 28.6139);
      setLongitude(initialValues?.longitude ?? 77.209);
      setRadius(initialValues?.radius ?? 100);
      setIsHeadOffice(initialValues?.isHeadOffice ?? false);
      setIsActive(initialValues?.isActive ?? true);
    }
  }, [open, initialValues]);

  const handleSave = async () => {
    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        address: address.trim(),
        city: city.trim(),
        state: state.trim(),
        postalCode: postalCode.trim(),
        latitude,
        longitude,
        radius: Number(radius) || 100,
        isHeadOffice,
        isActive,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const valid =
    name.trim().length >= 2 &&
    name.trim().length <= 80 &&
    address.trim().length >= 5 &&
    address.trim().length <= 250 &&
    city.trim().length >= 2 &&
    city.trim().length <= 60 &&
    state.trim().length >= 2 &&
    state.trim().length <= 60 &&
    postalCode.trim().length >= 4 &&
    postalCode.trim().length <= 12 &&
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    radius >= 10 &&
    radius <= 50000 &&
    (mode === 'edit' || (code.trim().length >= 2 && code.trim().length <= 20));

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{mode === 'create' ? 'New Branch' : 'Edit Branch'}</DialogTitle>
      <DialogContent className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
        <TextField
          label="Branch Name"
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
            label="Branch Code"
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
          label="Address"
          required
          size="small"
          margin="dense"
          fullWidth
          className="sm:col-span-2"
          slotProps={{ htmlInput: { minLength: 5, maxLength: 250 } }}
          error={address.length > 0 && address.trim().length < 5}
          helperText={
            address.length > 0 && address.trim().length < 5
              ? 'Must be at least 5 characters'
              : undefined
          }
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
        <TextField
          label="City"
          required
          size="small"
          margin="dense"
          fullWidth
          slotProps={{ htmlInput: { minLength: 2, maxLength: 60 } }}
          error={city.length > 0 && city.trim().length < 2}
          helperText={
            city.length > 0 && city.trim().length < 2
              ? 'Must be at least 2 characters'
              : undefined
          }
          value={city}
          onChange={(e) => setCity(e.target.value)}
        />
        <TextField
          label="State"
          required
          size="small"
          margin="dense"
          fullWidth
          slotProps={{ htmlInput: { minLength: 2, maxLength: 60 } }}
          error={state.length > 0 && state.trim().length < 2}
          helperText={
            state.length > 0 && state.trim().length < 2
              ? 'Must be at least 2 characters'
              : undefined
          }
          value={state}
          onChange={(e) => setState(e.target.value)}
        />
        <TextField
          label="Postal Code"
          required
          size="small"
          margin="dense"
          fullWidth
          slotProps={{ htmlInput: { minLength: 4, maxLength: 12 } }}
          error={postalCode.length > 0 && postalCode.trim().length < 4}
          helperText={
            postalCode.length > 0 && postalCode.trim().length < 4
              ? 'Must be 4 to 12 characters'
              : undefined
          }
          value={postalCode}
          onChange={(e) => setPostalCode(e.target.value)}
        />
        <TextField
          label="Geofence Radius (meters)"
          required
          type="number"
          size="small"
          margin="dense"
          fullWidth
          slotProps={{ htmlInput: { min: 10, max: 50000 } }}
          error={radius < 10 || radius > 50000}
          value={radius}
          onChange={(e) => setRadius(Number(e.target.value))}
        />
        <BranchLocationMapPicker
          latitude={latitude}
          longitude={longitude}
          radius={radius}
          autoLocateOnMount={mode === 'create'}
          onChange={({ latitude: lat, longitude: lng }) => {
            setLatitude(lat);
            setLongitude(lng);
          }}
          onAddressResolved={(fields) => {
            setAddress((fields.address ?? '').slice(0, 250));
            setCity((fields.city ?? '').slice(0, 60));
            setState((fields.state ?? '').slice(0, 60));
            setPostalCode((fields.postalCode ?? '').slice(0, 12));
          }}
        />
        <div className="flex items-center gap-4 sm:col-span-2">
          <FormControlLabel
            control={
              <Switch
                checked={isHeadOffice}
                onChange={(e) => setIsHeadOffice(e.target.checked)}
              />
            }
            label="Head Office"
          />
          <FormControlLabel
            control={
              <Switch checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            }
            label="Active"
          />
        </div>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={submitting}>
          Cancel
        </Button>
        <Button onClick={handleSave} variant="contained" disabled={!valid || submitting}>
          {submitting ? 'Saving...' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
