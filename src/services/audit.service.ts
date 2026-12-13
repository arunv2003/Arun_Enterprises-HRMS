import { AuditLog } from '@/models/AuditLog';

export interface AuditEntryInput {
  actorUserId?: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  module: string;
  resourceType?: string;
  resourceId?: string;
  description: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

export async function recordAuditLog(entry: AuditEntryInput): Promise<void> {
  try {
    await AuditLog.create(entry);
  } catch (error) {
    // Audit logging should never crash the primary business transaction
    console.error('[AUDIT_LOG_ERROR]', error);
  }
}
