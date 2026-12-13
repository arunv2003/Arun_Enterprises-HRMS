import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import {
  ConflictError,
  ForbiddenError,
  handleApiError,
  ValidationError,
} from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import { Asset } from '@/models/Asset';
import { Branch } from '@/models/Branch';
import '@/models/Department';
import { Employee } from '@/models/Employee';
import { recordAuditLog } from '@/services/audit.service';
import { createAssetSchema } from '@/validations/asset.validation';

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
    const actor = await requirePermission('ASSET', 'VIEW');
    await connectDB();

    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 15)));
    const category = searchParams.get('category')?.trim() || '';
    const status = searchParams.get('status')?.trim() || '';
    const assignedTo = searchParams.get('assignedTo')?.trim() || '';
    const search = searchParams.get('search')?.trim() || '';

    if (assignedTo && !mongoose.Types.ObjectId.isValid(assignedTo)) {
      throw new ValidationError('Invalid employee ID');
    }

    const can = (act: string) =>
      actor.isSuperAdmin || checkPermissionInMap(actor.permissions, 'ASSET', act);
    const canViewAll = can('VIEW_ALL') || can('MANAGE');

    const myEmployeeId = await resolveMyEmployeeId(
      actor.id,
      actor.employeeId,
      actor.email
    );

    const filter: Record<string, unknown> = {};
    if (category) filter.category = category;
    if (status) filter.status = status;

    if (canViewAll) {
      if (assignedTo) filter.assignedTo = new mongoose.Types.ObjectId(assignedTo);
    } else {
      if (!myEmployeeId) {
        return apiSuccess({
          items: [],
          summary: {
            total: 0,
            available: 0,
            assigned: 0,
            maintenance: 0,
            totalValue: 0,
          },
          options: { employees: [], branches: [] },
          capabilities: {
            canViewAll: false,
            canCreate: can('CREATE'),
            canEdit: can('EDIT'),
            canDelete: can('DELETE'),
            canAssign: can('ASSIGN'),
            canExport: can('EXPORT'),
          },
          meta: { page, limit, total: 0, totalPages: 1 },
        });
      }
      if (assignedTo && assignedTo !== myEmployeeId) {
        throw new ForbiddenError('You can only view assets assigned to you');
      }
      filter.assignedTo = new mongoose.Types.ObjectId(myEmployeeId);
    }

    if (search) {
      filter.$or = [
        { assetTag: { $regex: search, $options: 'i' } },
        { name: { $regex: search, $options: 'i' } },
        { brand: { $regex: search, $options: 'i' } },
        { modelName: { $regex: search, $options: 'i' } },
        { serialNumber: { $regex: search, $options: 'i' } },
      ];
    }

    const [items, total, agg, employees, branches] = await Promise.all([
      Asset.find(filter)
        .populate({
          path: 'assignedTo',
          select: 'firstName lastName employeeCode email department',
          populate: { path: 'department', select: 'name' },
        })
        .populate('branch', 'name code city')
        .populate('history.employee', 'firstName lastName employeeCode')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Asset.countDocuments(filter),
      Asset.aggregate([
        { $match: filter },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            value: { $sum: { $ifNull: ['$purchaseCost', 0] } },
          },
        },
      ]),
      canViewAll
        ? Employee.find({ employmentStatus: { $in: ['ACTIVE', 'PROBATION', 'ON_LEAVE'] } })
            .select('_id firstName lastName employeeCode')
            .sort({ firstName: 1 })
            .lean()
        : Promise.resolve([]),
      Branch.find({ isActive: true }).select('name code city').sort({ name: 1 }).lean(),
    ]);

    let available = 0;
    let assigned = 0;
    let maintenance = 0;
    let totalCount = 0;
    let totalValue = 0;

    for (const row of agg) {
      totalCount += row.count ?? 0;
      totalValue += row.value ?? 0;
      if (row._id === 'AVAILABLE') available += row.count ?? 0;
      else if (row._id === 'ASSIGNED') assigned += row.count ?? 0;
      else if (row._id === 'MAINTENANCE') maintenance += row.count ?? 0;
    }

    return apiSuccess({
      items,
      summary: {
        total: totalCount,
        available,
        assigned,
        maintenance,
        totalValue,
      },
      options: { employees, branches },
      capabilities: {
        canViewAll,
        canCreate: can('CREATE'),
        canEdit: can('EDIT') || can('MANAGE'),
        canDelete: can('DELETE') || can('MANAGE'),
        canAssign: can('ASSIGN') || can('EDIT') || can('MANAGE'),
        canExport: can('EXPORT'),
      },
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
    const actor = await requirePermission('ASSET', 'CREATE');
    await connectDB();

    const parsed = createAssetSchema.parse(await req.json());
    const assetTag = parsed.assetTag.toUpperCase();
    const dup = await Asset.findOne({ assetTag }).lean();
    if (dup) {
      throw new ConflictError(`Asset tag "${assetTag}" already exists`);
    }

    const isAssigned = Boolean(parsed.assignedTo);
    const history: Array<Record<string, unknown>> = [
      {
        action: 'CREATED',
        date: new Date(),
        notes: 'Asset added to inventory',
        actor: actor.id,
      },
    ];
    if (isAssigned && parsed.assignedTo) {
      history.push({
        action: 'ASSIGNED',
        employee: parsed.assignedTo,
        date: new Date(),
        notes: 'Assigned on creation',
        actor: actor.id,
      });
    }

    const created = await Asset.create({
      ...parsed,
      assetTag,
      status: isAssigned ? 'ASSIGNED' : parsed.status,
      assignedTo: parsed.assignedTo || undefined,
      assignedAt: isAssigned ? new Date() : undefined,
      branch: parsed.branch || undefined,
      purchaseDate: parsed.purchaseDate ? new Date(parsed.purchaseDate) : undefined,
      warrantyExpiry: parsed.warrantyExpiry
        ? new Date(parsed.warrantyExpiry)
        : undefined,
      history,
      createdBy: actor.id,
    });

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'ASSET',
      resourceType: 'Asset',
      resourceId: created._id.toString(),
      description: `Created asset ${created.name} (${created.assetTag})`,
    });

    return apiCreated(created.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}
