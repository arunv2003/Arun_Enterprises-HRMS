import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import {
  ForbiddenError,
  handleApiError,
  NotFoundError,
  ValidationError,
} from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import '@/models/Department';
import { Employee } from '@/models/Employee';
import { TrainingEnrollment } from '@/models/TrainingEnrollment';
import { TrainingProgram } from '@/models/TrainingProgram';
import { recordAuditLog } from '@/services/audit.service';
import { enrollSchema } from '@/validations/training.validation';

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
    const actor = await requirePermission('TRAINING', 'VIEW');
    await connectDB();

    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 15)));
    const program = searchParams.get('program')?.trim() || '';
    const employee = searchParams.get('employee')?.trim() || '';
    const status = searchParams.get('status')?.trim() || '';

    if (program && !mongoose.Types.ObjectId.isValid(program)) {
      throw new ValidationError('Invalid program ID');
    }
    if (employee && !mongoose.Types.ObjectId.isValid(employee)) {
      throw new ValidationError('Invalid employee ID');
    }

    const canViewAll =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'TRAINING', 'VIEW_ALL') ||
      checkPermissionInMap(actor.permissions, 'TRAINING', 'MANAGE');

    const myEmployeeId = await resolveMyEmployeeId(
      actor.id,
      actor.employeeId,
      actor.email
    );

    const filter: Record<string, unknown> = {};
    if (program) filter.program = new mongoose.Types.ObjectId(program);
    if (status) filter.status = status;

    if (canViewAll) {
      if (employee) filter.employee = new mongoose.Types.ObjectId(employee);
    } else {
      if (!myEmployeeId) {
        return apiSuccess({
          items: [],
          myEmployeeId: null,
          summary: { total: 0, inProgress: 0, completed: 0 },
          meta: { page, limit, total: 0, totalPages: 1 },
        });
      }
      if (employee && employee !== myEmployeeId) {
        throw new ForbiddenError('You can only view your own training enrollments');
      }
      filter.employee = new mongoose.Types.ObjectId(myEmployeeId);
    }

    const [items, total, agg] = await Promise.all([
      TrainingEnrollment.find(filter)
        .populate('program', 'title code category mode durationHours startDate endDate status')
        .populate({
          path: 'employee',
          select: 'firstName lastName employeeCode email department',
          populate: { path: 'department', select: 'name' },
        })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      TrainingEnrollment.countDocuments(filter),
      TrainingEnrollment.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            inProgress: {
              $sum: { $cond: [{ $eq: ['$status', 'IN_PROGRESS'] }, 1, 0] },
            },
            completed: {
              $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] },
            },
          },
        },
      ]),
    ]);

    const summary = agg[0]
      ? {
          total: agg[0].total ?? 0,
          inProgress: agg[0].inProgress ?? 0,
          completed: agg[0].completed ?? 0,
        }
      : { total: 0, inProgress: 0, completed: 0 };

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
    const actor = await requirePermission('TRAINING', 'VIEW');
    const canAssign =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'TRAINING', 'ASSIGN') ||
      checkPermissionInMap(actor.permissions, 'TRAINING', 'CREATE') ||
      checkPermissionInMap(actor.permissions, 'TRAINING', 'MANAGE');

    if (!canAssign) {
      throw new ForbiddenError('Missing permission to assign training');
    }

    await connectDB();
    const parsed = enrollSchema.parse(await req.json());
    if (!mongoose.Types.ObjectId.isValid(parsed.program)) {
      throw new ValidationError('Invalid program ID');
    }

    const program = await TrainingProgram.findById(parsed.program).lean();
    if (!program) throw new NotFoundError('Training program not found');

    const validEmpIds = parsed.employees.filter((id) =>
      mongoose.Types.ObjectId.isValid(id)
    );
    const existing = await TrainingEnrollment.find({
      program: parsed.program,
      employee: { $in: validEmpIds },
    })
      .select('employee')
      .lean();
    const existingSet = new Set(existing.map((e) => e.employee.toString()));

    const docs = validEmpIds
      .filter((empId) => !existingSet.has(empId))
      .map((empId) => ({
        program: parsed.program,
        employee: empId,
        status: 'ENROLLED',
        progressPercent: 0,
        assignedBy: actor.id,
      }));

    if (docs.length > 0) {
      await TrainingEnrollment.insertMany(docs);
    }

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'TRAINING',
      resourceType: 'TrainingEnrollment',
      description: `Enrolled ${docs.length} employee(s) into "${program.title}"`,
    });

    return apiCreated({ enrolledCount: docs.length });
  } catch (error) {
    return handleApiError(error);
  }
}
