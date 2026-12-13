import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError, NotFoundError, ValidationError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { PerformanceCycle } from '@/models/PerformanceCycle';
import { PerformanceReview } from '@/models/PerformanceReview';
import { recordAuditLog } from '@/services/audit.service';
import { updateCycleSchema } from '@/validations/performance.validation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('PERFORMANCE', 'EDIT');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid cycle ID');
    }

    const cycle = await PerformanceCycle.findById(id);
    if (!cycle) throw new NotFoundError('Performance cycle not found');

    const parsed = updateCycleSchema.parse(await req.json());
    if (parsed.name !== undefined) cycle.name = parsed.name;
    if (parsed.periodType !== undefined) cycle.periodType = parsed.periodType;
    if (parsed.status !== undefined) cycle.status = parsed.status;
    if (parsed.description !== undefined) cycle.description = parsed.description;
    if (parsed.startDate !== undefined) cycle.startDate = new Date(parsed.startDate);
    if (parsed.endDate !== undefined) cycle.endDate = new Date(parsed.endDate);

    await cycle.save();

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'UPDATE',
      module: 'PERFORMANCE',
      resourceType: 'PerformanceCycle',
      resourceId: cycle._id.toString(),
      description: `Updated performance cycle ${cycle.name}`,
    });

    return apiSuccess(cycle.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('PERFORMANCE', 'DELETE');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid cycle ID');
    }

    const cycle = await PerformanceCycle.findById(id).lean();
    if (!cycle) throw new NotFoundError('Performance cycle not found');

    await Promise.all([
      PerformanceReview.deleteMany({ cycle: id }),
      PerformanceCycle.deleteOne({ _id: id }),
    ]);

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'PERFORMANCE',
      resourceType: 'PerformanceCycle',
      resourceId: id,
      description: `Deleted performance cycle ${cycle.name}`,
    });

    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
