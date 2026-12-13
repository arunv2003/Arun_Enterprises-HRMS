import { NextRequest } from 'next/server';
import { apiCreated, apiPaginated } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { ConflictError, handleApiError } from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import { Employee } from '@/models/Employee';
import { Shift } from '@/models/Shift';
import { recordAuditLog } from '@/services/audit.service';
import { createShiftSchema } from '@/validations/shift.validation';

export async function GET(req: NextRequest) {
  try {
    const actor = await requirePermission('SHIFT', 'VIEW');
    await connectDB();

    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 15)));
    const search = (searchParams.get('search') || '').trim();
    const statusParam = searchParams.get('status');

    const canViewAll =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'SHIFT', 'VIEW_ALL');

    const filter: Record<string, unknown> = {};
    if (!canViewAll) {
      let empShiftId: string | undefined;
      if (actor.employeeId) {
        const emp = await Employee.findById(actor.employeeId)
          .select('shift')
          .lean();
        empShiftId = emp?.shift?.toString();
      } else {
        const emp = await Employee.findOne({ email: actor.email.toLowerCase() })
          .select('shift')
          .lean();
        empShiftId = emp?.shift?.toString();
      }
      if (!empShiftId) {
        return apiPaginated([], { page, limit, total: 0, totalPages: 1 });
      }
      filter._id = empShiftId;
    }

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
      ];
    }
    if (statusParam === 'ACTIVE') filter.isActive = true;
    else if (statusParam === 'INACTIVE') filter.isActive = false;

    const [shifts, total] = await Promise.all([
      Shift.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Shift.countDocuments(filter),
    ]);

    const shiftIds = shifts.map((s) => s._id);
    const assignedEmployees = await Employee.find({
      shift: { $in: shiftIds },
    })
      .select('_id firstName lastName employeeCode shift')
      .lean();

    const employeesByShift = new Map<
      string,
      Array<{ _id: string; firstName: string; lastName: string; employeeCode: string }>
    >();
    for (const emp of assignedEmployees) {
      const key = emp.shift?.toString();
      if (!key) continue;
      const list = employeesByShift.get(key) ?? [];
      list.push({
        _id: emp._id.toString(),
        firstName: emp.firstName,
        lastName: emp.lastName,
        employeeCode: emp.employeeCode,
      });
      employeesByShift.set(key, list);
    }

    const enriched = shifts.map((s) => {
      const emps = employeesByShift.get(s._id.toString()) ?? [];
      return {
        ...s,
        assignedCount: emps.length,
        assignedEmployees: emps,
      };
    });

    return apiPaginated(enriched, {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('SHIFT', 'CREATE');
    await connectDB();

    const parsed = createShiftSchema.parse(await req.json());
    const existing = await Shift.findOne({ code: parsed.code }).lean();
    if (existing) {
      throw new ConflictError(`Shift code "${parsed.code}" already exists`);
    }

    const created = await Shift.create(parsed);

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'SHIFT',
      resourceType: 'Shift',
      resourceId: created._id.toString(),
      description: `Created shift ${created.name} (${created.code}) ${created.startTime}-${created.endTime}`,
    });

    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
