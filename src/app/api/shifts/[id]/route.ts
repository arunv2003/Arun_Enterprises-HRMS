import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { ConflictError, handleApiError, NotFoundError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Employee } from '@/models/Employee';
import { Shift } from '@/models/Shift';
import { recordAuditLog } from '@/services/audit.service';
import { updateShiftSchema } from '@/validations/shift.validation';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requirePermission('SHIFT', 'EDIT');
    await connectDB();
    const { id } = await context.params;
    const parsed = updateShiftSchema.parse(await req.json());

    if (parsed.code) {
      const dup = await Shift.findOne({
        code: parsed.code,
        _id: { $ne: id },
      }).lean();
      if (dup) {
        throw new ConflictError(`Shift code "${parsed.code}" already exists`);
      }
    }

    const updated = await Shift.findByIdAndUpdate(id, parsed, {
      new: true,
    }).lean();
    if (!updated) {
      throw new NotFoundError('Shift not found');
    }

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'EDIT',
      module: 'SHIFT',
      resourceType: 'Shift',
      resourceId: id,
      description: `Updated shift ${updated.name} (${updated.code})`,
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requirePermission('SHIFT', 'DELETE');
    await connectDB();
    const { id } = await context.params;

    const existing = await Shift.findById(id).lean();
    if (!existing) {
      throw new NotFoundError('Shift not found');
    }

    await Employee.updateMany({ shift: id }, { $unset: { shift: 1 } });
    await Shift.findByIdAndDelete(id);

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'SHIFT',
      resourceType: 'Shift',
      resourceId: id,
      description: `Deleted shift ${existing.name} (${existing.code})`,
    });

    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
