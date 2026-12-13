import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError, NotFoundError, ValidationError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Candidate } from '@/models/Candidate';
import { JobOpening } from '@/models/JobOpening';
import { recordAuditLog } from '@/services/audit.service';
import { updateJobSchema } from '@/validations/recruitment.validation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('RECRUITMENT', 'EDIT');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid job opening ID');
    }

    const job = await JobOpening.findById(id);
    if (!job) {
      throw new NotFoundError('Job opening not found');
    }

    const parsed = updateJobSchema.parse(await req.json());
    Object.assign(job, {
      ...parsed,
      department:
        parsed.department !== undefined ? parsed.department || undefined : job.department,
      designation:
        parsed.designation !== undefined ? parsed.designation || undefined : job.designation,
      branch: parsed.branch !== undefined ? parsed.branch || undefined : job.branch,
      hiringManager:
        parsed.hiringManager !== undefined
          ? parsed.hiringManager || undefined
          : job.hiringManager,
      closingDate:
        parsed.closingDate !== undefined
          ? parsed.closingDate
            ? new Date(parsed.closingDate)
            : undefined
          : job.closingDate,
    });

    await job.save();

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'UPDATE',
      module: 'RECRUITMENT',
      resourceType: 'JobOpening',
      resourceId: job._id.toString(),
      description: `Updated job opening ${job.title} (${job.code})`,
    });

    return apiSuccess(job.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('RECRUITMENT', 'DELETE');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid job opening ID');
    }

    const job = await JobOpening.findById(id).lean();
    if (!job) {
      throw new NotFoundError('Job opening not found');
    }

    await Promise.all([
      Candidate.deleteMany({ jobOpening: id }),
      JobOpening.deleteOne({ _id: id }),
    ]);

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'RECRUITMENT',
      resourceType: 'JobOpening',
      resourceId: id,
      description: `Deleted job opening ${job.title} (${job.code})`,
    });

    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
