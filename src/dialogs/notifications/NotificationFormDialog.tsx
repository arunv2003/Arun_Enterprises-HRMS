'use client';

import React, { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';

export interface NotificationRecipientOption {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
}

interface NotificationFormDialogProps {
  open: boolean;
  users: NotificationRecipientOption[];
  onClose: () => void;
  onSubmit: (values: {
    target: 'ALL' | 'USER';
    recipientId?: string;
    title: string;
    message: string;
    type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
  }) => Promise<void>;
}

export function NotificationFormDialog({
  open,
  users,
  onClose,
  onSubmit,
}: NotificationFormDialogProps) {
  const [target, setTarget] = useState<'ALL' | 'USER'>('ALL');
  const [recipientId, setRecipientId] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR'>('INFO');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTarget('ALL');
      setRecipientId(users[0]?._id ?? '');
      setTitle('');
      setMessage('');
      setType('INFO');
    }
  }, [open, users]);

  const valid =
    title.trim().length >= 2 &&
    title.trim().length <= 150 &&
    message.trim().length >= 2 &&
    message.trim().length <= 1000 &&
    (target === 'ALL' || Boolean(recipientId));

  const handleSave = async () => {
    setSubmitting(true);
    try {
      await onSubmit({
        target,
        ...(target === 'USER' ? { recipientId } : {}),
        title: title.trim(),
        message: message.trim(),
        type,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Create Notification</DialogTitle>
      <DialogContent className="flex flex-col gap-3 pt-2">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            select
            label="Send To"
            size="small"
            margin="dense"
            fullWidth
            value={target}
            onChange={(e) => setTarget(e.target.value as 'ALL' | 'USER')}
          >
            <MenuItem value="ALL">All Active Users</MenuItem>
            {users.length > 0 && <MenuItem value="USER">Specific User</MenuItem>}
          </TextField>

          <TextField
            select
            label="Type"
            size="small"
            margin="dense"
            fullWidth
            value={type}
            onChange={(e) =>
              setType(e.target.value as 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR')
            }
          >
            <MenuItem value="INFO">Info</MenuItem>
            <MenuItem value="SUCCESS">Success</MenuItem>
            <MenuItem value="WARNING">Warning</MenuItem>
            <MenuItem value="ERROR">Alert / Error</MenuItem>
          </TextField>
        </div>

        {target === 'USER' && (
          <TextField
            select
            label="Recipient User"
            required
            size="small"
            margin="dense"
            fullWidth
            value={recipientId}
            onChange={(e) => setRecipientId(e.target.value)}
          >
            {users.map((u) => (
              <MenuItem key={u._id} value={u._id}>
                {u.firstName} {u.lastName} ({u.email})
              </MenuItem>
            ))}
          </TextField>
        )}

        <TextField
          label="Title"
          required
          size="small"
          margin="dense"
          fullWidth
          slotProps={{ htmlInput: { minLength: 2, maxLength: 150 } }}
          error={title.length > 0 && title.trim().length < 2}
          helperText={
            title.length > 0 && title.trim().length < 2
              ? 'Title must be 2 to 150 characters'
              : undefined
          }
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Monthly Payroll Processed"
        />

        <TextField
          label="Message"
          required
          size="small"
          margin="dense"
          fullWidth
          multiline
          rows={3}
          slotProps={{ htmlInput: { minLength: 2, maxLength: 1000 } }}
          error={message.length > 0 && message.trim().length < 2}
          helperText={
            message.length > 0 && message.trim().length < 2
              ? 'Message must be 2 to 1000 characters'
              : undefined
          }
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Write your notification message..."
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={submitting}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleSave}
          disabled={!valid || submitting}
        >
          {submitting ? 'Sending...' : 'Send Notification'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
