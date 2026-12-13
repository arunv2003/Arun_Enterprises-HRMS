import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import {
  ConflictError,
  ForbiddenError,
  handleApiError,
  NotFoundError,
  ValidationError,
} from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import '@/models/Department';
import '@/models/Designation';
import { Employee } from '@/models/Employee';
import { PerformanceCycle } from '@/models/PerformanceCycle';
import { PerformanceReview } from '@/models/PerformanceReview';
import { recordAuditLog } from '@/services/audit.service';
import { createReviewSchema } from '@/validations/performance.validation';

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

export async function GET(req: NextRequest) {
  try {
    const actor = await requirePermission('PERFORMANCE', 'VIEW');
    await connectDB();

    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 15)));
    const cycle = searchParams.get('cycle')?.trim() || '';
    const employee = searchParams.get('employee')?.trim() || '';
    const status = searchParams.get('status')?.trim() || '';

    if (cycle && !mongoose.Types.ObjectId.isValid(cycle)) {
      throw new ValidationError('Invalid cycle ID');
    }
    if (employee && !mongoose.Types.ObjectId.isValid(employee)) {
      throw new ValidationError('Invalid employee ID');
    }

    const canViewAll =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'PERFORMANCE', 'VIEW_ALL') ||
      checkPermissionInMap(actor.permissions, 'PERFORMANCE', 'MANAGE');

    const myEmployeeId = await resolveMyEmployeeId(
      actor.id,
      actor.employeeId,
      actor.email
    );

    const filter: Record<string, unknown> = {};
    if (cycle) filter.cycle = new mongoose.Types.ObjectId(cycle);
    if (status) filter.status = status;

    if (canViewAll) {
      if (employee) filter.employee = new mongoose.Types.ObjectId(employee);
    } else {
      if (!myEmployeeId) {
        return apiSuccess({
          items: [],
          myEmployeeId: null,
          summary: { total: 0, selfSubmitted: 0, approved: 0, avgRating: 0 },
          meta: { page, limit, total: 0, totalPages: 1 },
        });
      }
      if (employee && employee !== myEmployeeId) {
        throw new ForbiddenError('You can only view your own performance reviews');
      }
      filter.$or = [
        { employee: new mongoose.Types.ObjectId(myEmployeeId) },
        { reviewer: new mongoose.Types.ObjectId(myEmployeeId) },
      ];
    }

    const [items, total, agg] = await Promise.all([
      PerformanceReview.find(filter)
        .populate('cycle', 'name code periodType status startDate endDate')
        .populate({
          path: 'employee',
          select: 'firstName lastName employeeCode email department designation',
          populate: [
            { path: 'department', select: 'name' },
            { path: 'designation', select: 'title' },
          ],
        })
        .populate('reviewer', 'firstName lastName employeeCode')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      PerformanceReview.countDocuments(filter),
      PerformanceReview.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            selfSubmitted: {
              $sum: { $cond: [{ $eq: ['$status', 'SELF_SUBMITTED'] }, 1, 0] },
            },
            approved: {
              $sum: { $cond: [{ $eq: ['$status', 'APPROVED'] }, 1, 0] },
            },
            avgRating: { $avg: '$finalRating' },
          },
        },
      ]),
    ]);

    const summary = agg[0]
      ? {
          total: agg[0].total ?? 0,
          selfSubmitted: agg[0].selfSubmitted ?? 0,
          approved: agg[0].approved ?? 0,
          avgRating: agg[0].avgRating ? Math.round(agg[0].avgRating * 10) / 10 : 0,
        }
      : { total: 0, selfSubmitted: 0, approved: 0, avgRating: 0 };

    return apiSuccess({
      items,
      myEmployeeId: myEmployeeId ?? null,
      summary,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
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

    const parsed = createReviewSchema.parse(await req.json());
    if (!mongoose.Types.ObjectId.isValid(parsed.cycle)) {
      throw new ValidationError('Invalid cycle ID');
    }

    const cycle = await PerformanceCycle.findById(parsed.cycle).lean();
    if (!cycle) throw new NotFoundError('Performance cycle not found');

    const defaultGoals =
      parsed.goals && parsed.goals.length > 0
        ? parsed.goals
        : [
            { title: 'Core Role Deliverables & Quality', weight: 50, achievedPercent: 0 },
            { title: 'Team Collaboration & Ownership', weight: 25, achievedPercent: 0 },
            { title: 'Learning & Process Improvement', weight: 25, achievedPercent: 0 },
          ];

    if (parsed.bulkAll) {
      const employees = await Employee.find({
        employmentStatus: { $in: ['ACTIVE', 'PROBATION'] },
      })
        .select('_id reportingManager')
        .lean();

      const existingReviews = await PerformanceReview.find({ cycle: parsed.cycle })
        .select('employee')
        .lean();
      const existingSet = new Set(existingReviews.map((r) => r.employee.toString()));

      const docs = employees
        .filter((e) => !existingSet.has(e._id.toString()))
        .map((e) => ({
          cycle: parsed.cycle,
          employee: e._id,
          reviewer: e.reportingManager || undefined,
          goals: defaultGoals,
          status: 'NOT_STARTED',
        }));

      if (docs.length > 0) {
        await PerformanceReview.insertMany(docs);
      }

      await recordAuditLog({
        actorUserId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.roleCode,
        action: 'CREATE',
        module: 'PERFORMANCE',
        resourceType: 'PerformanceReview',
        description: `Initialized ${docs.length} performance reviews for cycle ${cycle.name}`,
      });

      return apiCreated({ createdCount: docs.length });
    }

    if (!parsed.employee || !mongoose.Types.ObjectId.isValid(parsed.employee)) {
      throw new ValidationError('Employee ID is required');
    }

    const dup = await PerformanceReview.findOne({
      cycle: parsed.cycle,
      employee: parsed.employee,
    }).lean();
    if (dup) {
      throw new ConflictError('A review for this employee already exists in this cycle');
    }

    const emp = await Employee.findById(parsed.employee).select('reportingManager').lean();
    const created = await PerformanceReview.create({
      cycle: parsed.cycle,
      employee: parsed.employee,
      reviewer: parsed.reviewer || emp?.reportingManager || undefined,
      goals: defaultGoals,
      status: 'NOT_STARTED',
    });

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'PERFORMANCE',
      resourceType: 'PerformanceReview',
      resourceId: created._id.toString(),
      description: `Created performance review for cycle ${cycle.name}`,
    });

    return apiCreated(created.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}
