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
import { PerformanceReview } from '@/models/PerformanceReview';
import { recordAuditLog } from '@/services/audit.service';
import { reviewActionSchema } from '@/validations/performance.validation';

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
    const actor = await requirePermission('PERFORMANCE', 'VIEW');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid review ID');
    }

    const review = await PerformanceReview.findById(id);
    if (!review) throw new NotFoundError('Performance review not found');

    const parsed = reviewActionSchema.parse(await req.json());
    const can = (act: string) =>
      actor.isSuperAdmin || checkPermissionInMap(actor.permissions, 'PERFORMANCE', act);

    const myEmployeeId = await resolveMyEmployeeId(
      actor.id,
      actor.employeeId,
      actor.email
    );
    const isOwner = Boolean(myEmployeeId && review.employee.toString() === myEmployeeId);
    const isAssignedReviewer = Boolean(
      myEmployeeId && review.reviewer?.toString() === myEmployeeId
    );

    if (parsed.action === 'SELF_ASSESS') {
      if (!isOwner && !can('EDIT') && !can('MANAGE')) {
        throw new ForbiddenError('Only the employee or an admin can submit self-assessment');
      }
      if (review.status === 'APPROVED') {
        throw new ValidationError('Approved reviews cannot be modified');
      }
      if (parsed.goals) review.goals = parsed.goals;
      if (parsed.selfRating !== undefined) review.selfRating = parsed.selfRating;
      if (parsed.selfComments !== undefined) review.selfComments = parsed.selfComments;
      review.selfSubmittedAt = new Date();
      if (review.status === 'NOT_STARTED') {
        review.status = 'SELF_SUBMITTED';
      }
    } else if (parsed.action === 'MANAGER_REVIEW') {
      if (!isAssignedReviewer && !can('EDIT') && !can('APPROVE') && !can('MANAGE')) {
        throw new ForbiddenError('Missing permission to submit manager review');
      }
      if (review.status === 'APPROVED') {
        throw new ValidationError('Approved reviews cannot be modified');
      }
      if (parsed.goals) review.goals = parsed.goals;
      if (parsed.managerRating !== undefined) review.managerRating = parsed.managerRating;
      if (parsed.managerComments !== undefined) {
        review.managerComments = parsed.managerComments;
      }
      review.finalRating =
        parsed.finalRating ?? parsed.managerRating ?? review.managerRating;
      review.managerReviewedAt = new Date();
      review.status = 'MANAGER_REVIEWED';
    } else if (parsed.action === 'APPROVE') {
      if (!can('APPROVE') && !can('MANAGE')) {
        throw new ForbiddenError('Missing permission: PERFORMANCE:APPROVE');
      }
      if (parsed.finalRating !== undefined) review.finalRating = parsed.finalRating;
      if (!review.finalRating) {
        review.finalRating = review.managerRating ?? review.selfRating;
      }
      review.status = 'APPROVED';
      review.approvedBy = new mongoose.Types.ObjectId(actor.id);
      review.approvedAt = new Date();
    } else if (parsed.action === 'UPDATE_GOALS') {
      if (!can('EDIT') && !can('MANAGE') && !isOwner) {
        throw new ForbiddenError('Missing permission to update goals');
      }
      if (parsed.goals) review.goals = parsed.goals;
      if (parsed.reviewer !== undefined) {
        review.reviewer = parsed.reviewer
          ? new mongoose.Types.ObjectId(parsed.reviewer)
          : undefined;
      }
    }

    await review.save();

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: parsed.action === 'APPROVE' ? 'APPROVE' : 'UPDATE',
      module: 'PERFORMANCE',
      resourceType: 'PerformanceReview',
      resourceId: review._id.toString(),
      description: `Performance review action: ${parsed.action}`,
    });

    return apiSuccess(review.toObject());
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
      throw new ValidationError('Invalid review ID');
    }

    const deleted = await PerformanceReview.findByIdAndDelete(id).lean();
    if (!deleted) throw new NotFoundError('Performance review not found');

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'PERFORMANCE',
      resourceType: 'PerformanceReview',
      resourceId: id,
      description: `Deleted performance review ${id}`,
    });

    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
