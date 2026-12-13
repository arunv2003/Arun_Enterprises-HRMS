import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError, NotFoundError, ValidationError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Candidate } from '@/models/Candidate';
import { recordAuditLog } from '@/services/audit.service';
import { updateCandidateSchema } from '@/validations/recruitment.validation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('RECRUITMENT', 'EDIT');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid candidate ID');
    }

    const candidate = await Candidate.findById(id);
    if (!candidate) {
      throw new NotFoundError('Candidate not found');
    }

    const parsed = updateCandidateSchema.parse(await req.json());

    if (parsed.jobOpening !== undefined) {
      if (!mongoose.Types.ObjectId.isValid(parsed.jobOpening)) {
        throw new ValidationError('Invalid job opening ID');
      }
      candidate.jobOpening = new mongoose.Types.ObjectId(parsed.jobOpening);
    }
    if (parsed.firstName !== undefined) candidate.firstName = parsed.firstName;
    if (parsed.lastName !== undefined) candidate.lastName = parsed.lastName;
    if (parsed.email !== undefined) candidate.email = parsed.email.toLowerCase();
    if (parsed.phone !== undefined) candidate.phone = parsed.phone;
    if (parsed.currentCompany !== undefined) {
      candidate.currentCompany = parsed.currentCompany || undefined;
    }
    if (parsed.experienceYears !== undefined) {
      candidate.experienceYears = parsed.experienceYears;
    }
    if (parsed.expectedCtc !== undefined) candidate.expectedCtc = parsed.expectedCtc;
    if (parsed.offeredCtc !== undefined) candidate.offeredCtc = parsed.offeredCtc;
    if (parsed.noticePeriodDays !== undefined) {
      candidate.noticePeriodDays = parsed.noticePeriodDays;
    }
    if (parsed.source !== undefined) candidate.source = parsed.source;
    if (parsed.resumeUrl !== undefined) {
      candidate.resumeUrl = parsed.resumeUrl || undefined;
    }
    if (parsed.stage !== undefined) candidate.stage = parsed.stage;
    if (parsed.rating !== undefined) candidate.rating = parsed.rating;
    if (parsed.interviewDate !== undefined) {
      candidate.interviewDate = parsed.interviewDate
        ? new Date(parsed.interviewDate)
        : undefined;
      if (
        candidate.interviewDate &&
        (candidate.stage === 'APPLIED' || candidate.stage === 'SCREENING')
      ) {
        candidate.stage = 'INTERVIEW';
      }
    }
    if (parsed.interviewMode !== undefined) {
      candidate.interviewMode = parsed.interviewMode;
    }
    if (parsed.interviewer !== undefined) {
      candidate.interviewer = parsed.interviewer
        ? new mongoose.Types.ObjectId(parsed.interviewer)
        : undefined;
    }
    if (parsed.interviewFeedback !== undefined) {
      candidate.interviewFeedback = parsed.interviewFeedback || undefined;
    }
    if (parsed.offerJoiningDate !== undefined) {
      candidate.offerJoiningDate = parsed.offerJoiningDate
        ? new Date(parsed.offerJoiningDate)
        : undefined;
    }
    if (parsed.notes !== undefined) candidate.notes = parsed.notes || undefined;
    if (parsed.rejectionReason !== undefined) {
      candidate.rejectionReason = parsed.rejectionReason || undefined;
    }

    await candidate.save();

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'UPDATE',
      module: 'RECRUITMENT',
      resourceType: 'Candidate',
      resourceId: candidate._id.toString(),
      description: `Updated candidate ${candidate.firstName} ${candidate.lastName} (Stage: ${candidate.stage})`,
    });

    return apiSuccess(candidate.toObject());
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
      throw new ValidationError('Invalid candidate ID');
    }

    const deleted = await Candidate.findByIdAndDelete(id).lean();
    if (!deleted) {
      throw new NotFoundError('Candidate not found');
    }

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'RECRUITMENT',
      resourceType: 'Candidate',
      resourceId: id,
      description: `Deleted candidate ${deleted.firstName} ${deleted.lastName}`,
    });

    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
