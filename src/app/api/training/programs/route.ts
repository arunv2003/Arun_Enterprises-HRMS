import { NextRequest } from 'next/server';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { ConflictError, handleApiError, ValidationError } from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import { Department } from '@/models/Department';
import { Employee } from '@/models/Employee';
import { TrainingEnrollment } from '@/models/TrainingEnrollment';
import { TrainingProgram } from '@/models/TrainingProgram';
import { recordAuditLog } from '@/services/audit.service';
import { createProgramSchema } from '@/validations/training.validation';

export async function GET(req: NextRequest) {
  try {
    const actor = await requirePermission('TRAINING', 'VIEW');
    await connectDB();

    const { searchParams } = req.nextUrl;
    const category = searchParams.get('category')?.trim() || '';
    const status = searchParams.get('status')?.trim() || '';
    const search = searchParams.get('search')?.trim() || '';

    const filter: Record<string, unknown> = {};
    if (category) filter.category = category;
    if (status) filter.status = status;
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
        { instructor: { $regex: search, $options: 'i' } },
      ];
    }

    const [items, enrollAgg, departments, employees] = await Promise.all([
      TrainingProgram.find(filter)
        .populate('department', 'name code')
        .sort({ startDate: -1, createdAt: -1 })
        .lean(),
      TrainingEnrollment.aggregate([
        {
          $group: {
            _id: { program: '$program', status: '$status' },
            count: { $sum: 1 },
          },
        },
      ]),
      Department.find({ isActive: true }).select('name code').sort({ name: 1 }).lean(),
      Employee.find({ employmentStatus: { $in: ['ACTIVE', 'PROBATION'] } })
        .select('_id firstName lastName employeeCode')
        .sort({ firstName: 1 })
        .lean(),
    ]);

    const statsByProgram = new Map<string, { total: number; completed: number }>();
    for (const row of enrollAgg) {
      const pId = row._id?.program?.toString();
      if (!pId) continue;
      const entry = statsByProgram.get(pId) ?? { total: 0, completed: 0 };
      entry.total += row.count ?? 0;
      if (row._id?.status === 'COMPLETED') entry.completed += row.count ?? 0;
      statsByProgram.set(pId, entry);
    }

    const enriched = items.map((p) => ({
      ...p,
      enrollmentStats: statsByProgram.get(p._id.toString()) ?? {
        total: 0,
        completed: 0,
      },
    }));

    const can = (act: string) =>
      actor.isSuperAdmin || checkPermissionInMap(actor.permissions, 'TRAINING', act);

    return apiSuccess({
      items: enriched,
      options: { departments, employees },
      capabilities: {
        canViewAll: can('VIEW_ALL') || can('MANAGE'),
        canCreate: can('CREATE'),
        canEdit: can('EDIT') || can('MANAGE'),
        canDelete: can('DELETE') || can('MANAGE'),
        canAssign: can('ASSIGN') || can('CREATE') || can('MANAGE'),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('TRAINING', 'CREATE');
    await connectDB();

    const parsed = createProgramSchema.parse(await req.json());
    const startDate = new Date(parsed.startDate);
    const endDate = new Date(parsed.endDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new ValidationError('Invalid start or end date');
    }
    if (endDate < startDate) {
      throw new ValidationError('End date must be after start date');
    }

    const code = parsed.code.toUpperCase();
    const dup = await TrainingProgram.findOne({ code }).lean();
    if (dup) {
      throw new ConflictError(`Program code "${code}" already exists`);
    }

    const created = await TrainingProgram.create({
      ...parsed,
      code,
      startDate,
      endDate,
      department: parsed.department || undefined,
      instructor: parsed.instructor || undefined,
      description: parsed.description || undefined,
      createdBy: actor.id,
    });

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'TRAINING',
      resourceType: 'TrainingProgram',
      resourceId: created._id.toString(),
      description: `Created training program ${created.title} (${created.code})`,
    });

    return apiCreated(created.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}
