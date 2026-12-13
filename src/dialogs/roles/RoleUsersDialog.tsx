'use client';

import React from 'react';
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import { TableSkeleton } from '@/components/ui/LoadingSkeleton';

export interface AssignedRoleUser {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  isActive: boolean;
  avatarUrl?: string;
}

interface RoleUsersDialogProps {
  open: boolean;
  roleName?: string;
  users: AssignedRoleUser[];
  loading: boolean;
  onClose: () => void;
}

export function RoleUsersDialog({
  open,
  roleName,
  users,
  loading,
  onClose,
}: RoleUsersDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Users Assigned to {roleName}</DialogTitle>
      <DialogContent>
        {loading ? (
          <TableSkeleton rows={3} />
        ) : users.length === 0 ? (
          <p className="py-4 text-sm text-slate-500">
            No users assigned to this role.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {users.map((u) => (
              <li key={u._id} className="flex items-center justify-between py-2.5">
                <div className="flex items-center gap-2.5">
                  <Avatar src={u.avatarUrl} sx={{ width: 32, height: 32, fontSize: 12 }}>
                    {u.firstName[0]}
                  </Avatar>
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {u.firstName} {u.lastName}
                    </p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </div>
                </div>
                <Chip
                  label={u.isActive ? 'Active' : 'Inactive'}
                  size="small"
                  color={u.isActive ? 'success' : 'default'}
                />
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
