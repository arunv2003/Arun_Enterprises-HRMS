import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError } from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import { AuditLog } from '@/models/AuditLog';

export async function GET(req: NextRequest) {
  try {
    const actor = await requirePermission('AUDIT_LOG', 'VIEW');
    await connectDB();

    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 20)));
    const search = (searchParams.get('search') || '').trim();
    const mod = (searchParams.get('module') || '').trim().toUpperCase();
    const action = (searchParams.get('action') || '').trim().toUpperCase();
    const startDate = (searchParams.get('startDate') || '').trim();
    const endDate = (searchParams.get('endDate') || '').trim();

    const filter: Record<string, unknown> = {};
    if (mod) filter.module = mod;
    if (action) filter.action = action;
    if (startDate || endDate) {
      const createdAt: Record<string, Date> = {};
      if (startDate) createdAt.$gte = new Date(`${startDate}T00:00:00.000Z`);
      if (endDate) createdAt.$lte = new Date(`${endDate}T23:59:59.999Z`);
      filter.createdAt = createdAt;
    }
    if (search) {
      filter.$or = [
        { actorEmail: { $regex: search, $options: 'i' } },
        { module: { $regex: search, $options: 'i' } },
        { action: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { resourceId: { $regex: search, $options: 'i' } },
      ];
    }

    const [logs, total, modules, actions] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
      AuditLog.distinct('module'),
      AuditLog.distinct('action'),
    ]);

    const canExport =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'AUDIT_LOG', 'EXPORT') ||
      checkPermissionInMap(actor.permissions, 'AUDIT_LOG', 'MANAGE');

    return apiSuccess({
      items: logs,
      modules: modules.sort(),
      actions: actions.sort(),
      canExport,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
