import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError, NotFoundError, ValidationError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { TrainingEnrollment } from '@/models/TrainingEnrollment';
import { TrainingProgram } from '@/models/TrainingProgram';
import { recordAuditLog } from '@/services/audit.service';
import { updateProgramSchema } from '@/validations/training.validation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('TRAINING', 'EDIT');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid program ID');
    }

    const program = await TrainingProgram.findById(id);
    if (!program) throw new NotFoundError('Training program not found');

    const parsed = updateProgramSchema.parse(await req.json());
    Object.assign(program, {
      ...parsed,
      department:
        parsed.department !== undefined ? parsed.department || undefined : program.department,
      startDate:
        parsed.startDate !== undefined ? new Date(parsed.startDate) : program.startDate,
      endDate: parsed.endDate !== undefined ? new Date(parsed.endDate) : program.endDate,
    });

    await program.save();

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'UPDATE',
      module: 'TRAINING',
      resourceType: 'TrainingProgram',
      resourceId: program._id.toString(),
      description: `Updated training program ${program.title}`,
    });

    return apiSuccess(program.toObject());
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
      throw new ValidationError('Invalid program ID');
    }

    const program = await TrainingProgram.findById(id).lean();
    if (!program) throw new NotFoundError('Training program not found');

    await Promise.all([
      TrainingEnrollment.deleteMany({ program: id }),
      TrainingProgram.deleteOne({ _id: id }),
    ]);

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'TRAINING',
      resourceType: 'TrainingProgram',
      resourceId: id,
      description: `Deleted training program ${program.title}`,
    });

    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
