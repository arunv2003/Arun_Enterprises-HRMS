import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError, NotFoundError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Holiday } from '@/models/Holiday';
import { recordAuditLog } from '@/services/audit.service';
import { updateHolidaySchema } from '@/validations/holiday.validation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('HOLIDAY', 'EDIT');
    await connectDB();
    const { id } = await context.params;
    const parsed = updateHolidaySchema.parse(await req.json());

    const updateData: Record<string, unknown> = { ...parsed };
    if (parsed.date) {
      const d = new Date(parsed.date);
      updateData.date = d;
      updateData.year = d.getFullYear();
    }
    if (parsed.branch === '') updateData.branch = undefined;

    const updated = await Holiday.findByIdAndUpdate(id, updateData, { new: true })
      .populate('branch', 'name code city')
      .lean();

    if (!updated) throw new NotFoundError('Holiday not found');

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'EDIT',
      module: 'HOLIDAY',
      resourceType: 'Holiday',
      resourceId: id,
      description: `Updated holiday ${updated.name}`,
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('HOLIDAY', 'DELETE');
    await connectDB();
    const { id } = await context.params;

    const deleted = await Holiday.findByIdAndDelete(id);
    if (!deleted) throw new NotFoundError('Holiday not found');

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'HOLIDAY',
      resourceType: 'Holiday',
      resourceId: id,
      description: `Deleted holiday ${deleted.name}`,
    });

    return apiSuccess({ message: 'Holiday deleted' });
  } catch (error) {
    return handleApiError(error);
  }
}
