'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import TextField from '@mui/material/TextField';

export interface ShiftEmployeeOption {
  _id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
}

interface AssignShiftDialogProps {
  open: boolean;
  shiftName: string;
  employees: ShiftEmployeeOption[];
  initialSelectedIds: string[];
  onClose: () => void;
  onSubmit: (employeeIds: string[]) => Promise<void>;
}

export function AssignShiftDialog({
  open,
  shiftName,
  employees,
  initialSelectedIds,
  onClose,
  onSubmit,
}: AssignShiftDialogProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedIds(initialSelectedIds);
      setSearch('');
    }
  }, [open, initialSelectedIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        `${e.firstName} ${e.lastName}`.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q)
    );
  }, [employees, search]);

  const toggleEmployee = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSave = async () => {
    setSubmitting(true);
    try {
      await onSubmit(selectedIds);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Assign Employees — {shiftName}</DialogTitle>
      <DialogContent className="flex flex-col gap-3 pt-2">
        <TextField
          size="small"
          margin="dense"
          placeholder="Search employee by name or code..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
          {filtered.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">
              No active employees found
            </p>
          ) : (
            filtered.map((emp) => (
              <div key={emp._id}>
                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      checked={selectedIds.includes(emp._id)}
                      onChange={() => toggleEmployee(emp._id)}
                    />
                  }
                  label={
                    <span className="text-sm text-slate-800 dark:text-slate-200">
                      {emp.firstName} {emp.lastName}{' '}
                      <span className="text-xs text-slate-500">
                        ({emp.employeeCode})
                      </span>
                    </span>
                  }
                />
              </div>
            ))
          )}
        </div>
        <p className="text-xs text-slate-500">
          {selectedIds.length} employee(s) selected
        </p>
      </DialogContent>
      <DialogActions className="px-6 pb-4">
        <Button onClick={onClose} color="inherit" disabled={submitting}>
          Cancel
        </Button>
        <Button onClick={handleSave} variant="contained" disabled={submitting}>
          {submitting ? 'Saving...' : 'Save Assignments'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
