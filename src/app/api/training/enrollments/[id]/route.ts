import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import {
  ForbiddenError,
  handleApiError,
  NotFoundError,
  ValidationError,
} from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import { Employee } from '@/models/Employee';
import { TrainingEnrollment } from '@/models/TrainingEnrollment';
import { recordAuditLog } from '@/services/audit.service';
import { updateEnrollmentSchema } from '@/validations/training.validation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function resolveMyEmployeeId(
  userId: string,
  sessionEmployeeId?: string,
  email?: string
): Promise<string | undefined> {
  if (sessionEmployeeId) return sessionEmployeeId;
  const byUser = await Employee.findOne({ user: userId }).select('_id').lean();
  if (byUser?._id) return byUser._id.toString();
  if (email) {
    const byEmail = await Employee.findOne({ email: email.toLowerCase() })
      .select('_id')
      .lean();
    if (byEmail?._id) return byEmail._id.toString();
  }
  return undefined;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('TRAINING', 'VIEW');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid enrollment ID');
    }

    const enrollment = await TrainingEnrollment.findById(id);
    if (!enrollment) throw new NotFoundError('Training enrollment not found');

    const can = (act: string) =>
      actor.isSuperAdmin || checkPermissionInMap(actor.permissions, 'TRAINING', act);
    const myEmployeeId = await resolveMyEmployeeId(
      actor.id,
      actor.employeeId,
      actor.email
    );
    const isOwner = Boolean(
      myEmployeeId && enrollment.employee.toString() === myEmployeeId
    );

    if (!isOwner && !can('EDIT') && !can('ASSIGN') && !can('MANAGE')) {
      throw new ForbiddenError('Missing permission to update training progress');
    }

    const parsed = updateEnrollmentSchema.parse(await req.json());
    if (parsed.progressPercent !== undefined) {
      enrollment.progressPercent = parsed.progressPercent;
      if (parsed.progressPercent === 100 && !parsed.status) {
        enrollment.status = 'COMPLETED';
        enrollment.completedAt = new Date();
      } else if (
        parsed.progressPercent > 0 &&
        parsed.progressPercent < 100 &&
        !parsed.status &&
        enrollment.status === 'ENROLLED'
      ) {
        enrollment.status = 'IN_PROGRESS';
      }
    }
    if (parsed.status !== undefined) {
      enrollment.status = parsed.status;
      if (parsed.status === 'COMPLETED') {
        enrollment.progressPercent = 100;
        enrollment.completedAt = enrollment.completedAt ?? new Date();
      }
    }
    if (parsed.score !== undefined) enrollment.score = parsed.score;
    if (parsed.certificateUrl !== undefined) {
      enrollment.certificateUrl = parsed.certificateUrl || undefined;
    }
    if (parsed.feedback !== undefined) {
      enrollment.feedback = parsed.feedback || undefined;
    }

    await enrollment.save();

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'UPDATE',
      module: 'TRAINING',
      resourceType: 'TrainingEnrollment',
      resourceId: enrollment._id.toString(),
      description: `Updated training progress (${enrollment.progressPercent}%, ${enrollment.status})`,
    });

    return apiSuccess(enrollment.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('TRAINING', 'DELETE');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid enrollment ID');
    }

    const deleted = await TrainingEnrollment.findByIdAndDelete(id).lean();
    if (!deleted) throw new NotFoundError('Training enrollment not found');

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'TRAINING',
      resourceType: 'TrainingEnrollment',
      resourceId: id,
      description: `Removed training enrollment ${id}`,
    });

    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
