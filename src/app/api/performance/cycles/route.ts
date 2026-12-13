import { NextRequest } from 'next/server';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { ConflictError, handleApiError, ValidationError } from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import { Employee } from '@/models/Employee';
import { PerformanceCycle } from '@/models/PerformanceCycle';
import { PerformanceReview } from '@/models/PerformanceReview';
import { recordAuditLog } from '@/services/audit.service';
import { createCycleSchema } from '@/validations/performance.validation';

export async function GET() {
  try {
    const actor = await requirePermission('PERFORMANCE', 'VIEW');
    await connectDB();

    const [items, reviewAgg, employees] = await Promise.all([
      PerformanceCycle.find().sort({ startDate: -1, createdAt: -1 }).lean(),
      PerformanceReview.aggregate([
        {
          $group: {
            _id: { cycle: '$cycle', status: '$status' },
            count: { $sum: 1 },
          },
        },
      ]),
      Employee.find({ employmentStatus: { $in: ['ACTIVE', 'PROBATION'] } })
        .select('_id firstName lastName employeeCode reportingManager')
        .sort({ firstName: 1 })
        .lean(),
    ]);

    const statsByCycle = new Map<string, { total: number; approved: number }>();
    for (const row of reviewAgg) {
      const cId = row._id?.cycle?.toString();
      if (!cId) continue;
      const entry = statsByCycle.get(cId) ?? { total: 0, approved: 0 };
      entry.total += row.count ?? 0;
      if (row._id?.status === 'APPROVED') entry.approved += row.count ?? 0;
      statsByCycle.set(cId, entry);
    }

    const enriched = items.map((c) => ({
      ...c,
      reviewStats: statsByCycle.get(c._id.toString()) ?? { total: 0, approved: 0 },
    }));

    const can = (act: string) =>
      actor.isSuperAdmin || checkPermissionInMap(actor.permissions, 'PERFORMANCE', act);

    return apiSuccess({
      items: enriched,
      employeeOptions: employees,
      capabilities: {
        canViewAll: can('VIEW_ALL') || can('MANAGE'),
        canCreate: can('CREATE'),
        canEdit: can('EDIT') || can('MANAGE'),
        canDelete: can('DELETE') || can('MANAGE'),
        canApprove: can('APPROVE') || can('MANAGE'),
        canExport: can('EXPORT'),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('PERFORMANCE', 'CREATE');
    await connectDB();

    const parsed = createCycleSchema.parse(await req.json());
    const startDate = new Date(parsed.startDate);
    const endDate = new Date(parsed.endDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new ValidationError('Invalid start or end date');
    }
    if (endDate < startDate) {
      throw new ValidationError('End date must be after start date');
    }

    const code = parsed.code.toUpperCase();
    const dup = await PerformanceCycle.findOne({ code }).lean();
    if (dup) {
      throw new ConflictError(`Cycle code "${code}" already exists`);
    }

    const created = await PerformanceCycle.create({
      ...parsed,
      code,
      startDate,
      endDate,
      createdBy: actor.id,
    });

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'PERFORMANCE',
      resourceType: 'PerformanceCycle',
      resourceId: created._id.toString(),
      description: `Created performance cycle ${created.name} (${created.code})`,
    });

    return apiCreated(created.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}
