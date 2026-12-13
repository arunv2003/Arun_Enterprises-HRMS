'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import { Download, Eye } from 'lucide-react';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { DataTable } from '@/components/ui/DataTable';

interface AuditRow {
  _id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  module: string;
  resourceType?: string;
  resourceId?: string;
  description: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

const ACTION_COLOR_MAP: Record<
  string,
  'primary' | 'success' | 'warning' | 'error' | 'info' | 'default'
> = {
  CREATE: 'success',
  APPROVE: 'success',
  UPDATE: 'info',
  EDIT: 'info',
  REJECT: 'warning',
  DELETE: 'error',
  LOGIN: 'primary',
  LOGOUT: 'default',
};

export function AuditLogsView() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [modules, setModules] = useState<string[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [canExport, setCanExport] = useState(false);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [detailLog, setDetailLog] = useState<AuditRow | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });
      if (search.trim()) qs.set('search', search.trim());
      if (moduleFilter) qs.set('module', moduleFilter);
      if (actionFilter) qs.set('action', actionFilter);
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);

      const res = await fetch(`/api/audit-logs?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setLogs(json.data.items ?? []);
        if (Array.isArray(json.data.modules)) setModules(json.data.modules);
        if (Array.isArray(json.data.actions)) setActions(json.data.actions);
        setCanExport(Boolean(json.data.canExport));
        setTotalPages(json.data.meta?.totalPages ?? 1);
        setTotalItems(json.data.meta?.total ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, moduleFilter, actionFilter, startDate, endDate]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const exportCsv = () => {
    const header = [
      'Timestamp',
      'Actor Email',
      'Role',
      'Module',
      'Action',
      'Resource',
      'Description',
      'IP Address',
    ];
    const rows = logs.map((l) => [
      new Date(l.createdAt).toISOString(),
      l.actorEmail,
      l.actorRole,
      l.module,
      l.action,
      l.resourceType ? `${l.resourceType}${l.resourceId ? ` (${l.resourceId})` : ''}` : '',
      l.description,
      l.ipAddress ?? '',
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-logs-page-${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = useMemo<ColumnDef<AuditRow, unknown>[]>(
    () => [
      {
        accessorKey: 'createdAt',
        header: 'Timestamp',
        cell: ({ row }) =>
          new Date(row.original.createdAt).toLocaleString('en-IN', {
            dateStyle: 'short',
            timeStyle: 'short',
          }),
      },
      {
        accessorKey: 'actorEmail',
        header: 'Actor',
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-slate-900 dark:text-white">
              {row.original.actorEmail}
            </div>
            <div className="text-xs text-slate-500">{row.original.actorRole}</div>
          </div>
        ),
      },
      {
        accessorKey: 'module',
        header: 'Module',
        cell: ({ row }) => (
          <Chip label={row.original.module} size="small" variant="outlined" />
        ),
      },
      {
        accessorKey: 'action',
        header: 'Action',
        cell: ({ row }) => (
          <Chip
            label={row.original.action}
            size="small"
            color={ACTION_COLOR_MAP[row.original.action] ?? 'primary'}
            variant="outlined"
          />
        ),
      },
      { accessorKey: 'description', header: 'Description' },
      {
        id: 'inspect',
        header: 'Details',
        enableSorting: false,
        cell: ({ row }) => (
          <Tooltip title="Inspect Log">
            <IconButton size="small" onClick={() => setDetailLog(row.original)}>
              <Eye className="h-4 w-4" />
            </IconButton>
          </Tooltip>
        ),
      },
    ],
    []
  );

  return (
    <PermissionGuard moduleCode="AUDIT_LOG" action="VIEW" pageMode>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Audit Logs
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Immutable security and operational activity trail ({totalItems} events)
            </p>
          </div>
          {canExport && logs.length > 0 && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<Download className="h-4 w-4" />}
              onClick={exportCsv}
              sx={{ textTransform: 'none' }}
            >
              Export CSV
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <TextField
            select
            label="Module"
            size="small"
            sx={{ minWidth: 160 }}
            value={moduleFilter}
            onChange={(e) => {
              setModuleFilter(e.target.value);
              setPage(1);
            }}
          >
            <MenuItem value="">All Modules</MenuItem>
            {modules.map((m) => (
              <MenuItem key={m} value={m}>
                {m}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Action"
            size="small"
            sx={{ minWidth: 140 }}
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
          >
            <MenuItem value="">All Actions</MenuItem>
            {actions.map((a) => (
              <MenuItem key={a} value={a}>
                {a}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            label="From Date"
            type="date"
            size="small"
            slotProps={{ inputLabel: { shrink: true } }}
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
          />
          <TextField
            label="To Date"
            type="date"
            size="small"
            slotProps={{ inputLabel: { shrink: true } }}
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <DataTable
          columns={columns}
          data={logs}
          isLoading={loading}
          searchPlaceholder="Search by actor, module, action, description..."
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          page={page}
          limit={limit}
          totalPages={totalPages}
          totalItems={totalItems}
          onPageChange={setPage}
          onLimitChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
        />

        <Dialog
          open={Boolean(detailLog)}
          onClose={() => setDetailLog(null)}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle className="flex items-center justify-between gap-2">
            <span>Audit Event Details</span>
            {detailLog && (
              <Chip
                label={`${detailLog.module} • ${detailLog.action}`}
                size="small"
                color={ACTION_COLOR_MAP[detailLog.action] ?? 'primary'}
                variant="outlined"
              />
            )}
          </DialogTitle>
          {detailLog && (
            <DialogContent dividers className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
                <div>
                  <span className="text-slate-500">Actor</span>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {detailLog.actorEmail} ({detailLog.actorRole})
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Timestamp</span>
                  <p className="font-medium">
                    {new Date(detailLog.createdAt).toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Resource</span>
                  <p>
                    {detailLog.resourceType || '—'}{' '}
                    {detailLog.resourceId ? `(${detailLog.resourceId})` : ''}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">IP Address</span>
                  <p>{detailLog.ipAddress || '—'}</p>
                </div>
              </div>
              <div>
                <span className="text-slate-500">Description</span>
                <p className="mt-0.5 text-sm text-slate-900 dark:text-white">
                  {detailLog.description}
                </p>
              </div>
              {detailLog.userAgent && (
                <div>
                  <span className="text-slate-500">User Agent</span>
                  <p className="mt-0.5 break-all text-slate-600 dark:text-slate-300">
                    {detailLog.userAgent}
                  </p>
                </div>
              )}
              {detailLog.metadata && Object.keys(detailLog.metadata).length > 0 && (
                <div>
                  <span className="text-slate-500">Metadata</span>
                  <pre className="mt-1 max-h-48 overflow-auto rounded bg-slate-900 p-2.5 text-[11px] text-slate-100">
                    {JSON.stringify(detailLog.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </DialogContent>
          )}
          <DialogActions>
            <Button onClick={() => setDetailLog(null)}>Close</Button>
          </DialogActions>
        </Dialog>
      </div>
    </PermissionGuard>
  );
}
