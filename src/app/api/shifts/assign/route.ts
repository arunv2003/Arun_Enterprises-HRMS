import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError, NotFoundError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Employee } from '@/models/Employee';
import { Shift } from '@/models/Shift';
import { recordAuditLog } from '@/services/audit.service';
import { assignShiftSchema } from '@/validations/shift.validation';

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('SHIFT', 'ASSIGN');
    await connectDB();

    const parsed = assignShiftSchema.parse(await req.json());
    const shift = await Shift.findById(parsed.shiftId).lean();
    if (!shift) {
      throw new NotFoundError('Shift not found');
    }

    // Unassign employees previously on this shift who are no longer selected
    await Employee.updateMany(
      { shift: shift._id, _id: { $nin: parsed.employeeIds } },
      { $unset: { shift: 1 } }
    );

    if (parsed.employeeIds.length > 0) {
      await Employee.updateMany(
        { _id: { $in: parsed.employeeIds } },
        { $set: { shift: shift._id } }
      );
    }

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'ASSIGN',
      module: 'SHIFT',
      resourceType: 'Shift',
      resourceId: shift._id.toString(),
      description: `Assigned ${parsed.employeeIds.length} employee(s) to shift ${shift.name}`,
    });

    return apiSuccess({
      shiftId: shift._id.toString(),
      assignedCount: parsed.employeeIds.length,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
