import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { ForbiddenError, handleApiError, ValidationError } from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import '@/models/Department';
import '@/models/Designation';
import { Employee } from '@/models/Employee';
import { Expense } from '@/models/Expense';
import '@/models/User';
import { recordAuditLog } from '@/services/audit.service';
import { createExpenseSchema } from '@/validations/expense.validation';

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
    const actor = await requirePermission('EXPENSE', 'VIEW');
    await connectDB();

    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 15)));
    const status = searchParams.get('status')?.trim() || '';
    const category = searchParams.get('category')?.trim() || '';
    const employeeIdParam = searchParams.get('employeeId')?.trim() || '';
    const search = searchParams.get('search')?.trim() || '';

    if (employeeIdParam && !mongoose.Types.ObjectId.isValid(employeeIdParam)) {
      throw new ValidationError('Invalid employeeId');
    }

    const can = (act: string) =>
      actor.isSuperAdmin || checkPermissionInMap(actor.permissions, 'EXPENSE', act);

    const canViewAll = can('VIEW_ALL') || can('MANAGE');
    const myEmployeeId = await resolveMyEmployeeId(
      actor.id,
      actor.employeeId,
      actor.email
    );

    const filter: Record<string, unknown> = {};
    let employeeOptions: Array<{
      _id: string;
      firstName: string;
      lastName: string;
      employeeCode: string;
    }> = [];

    if (canViewAll) {
      const emps = await Employee.find({
        employmentStatus: { $in: ['ACTIVE', 'PROBATION', 'ON_LEAVE'] },
      })
        .select('_id firstName lastName employeeCode')
        .sort({ firstName: 1, lastName: 1 })
        .lean();
      employeeOptions = emps.map((e) => ({
        _id: e._id.toString(),
        firstName: e.firstName,
        lastName: e.lastName,
        employeeCode: e.employeeCode,
      }));
      if (employeeIdParam) {
        filter.employee = new mongoose.Types.ObjectId(employeeIdParam);
      }
    } else {
      if (!myEmployeeId) {
        return apiSuccess({
          items: [],
          myEmployeeId: null,
          employeeOptions: [],
          summary: {
            totalCount: 0,
            totalAmount: 0,
            pendingAmount: 0,
            approvedAmount: 0,
            reimbursedAmount: 0,
          },
          capabilities: {
            canViewAll: false,
            canCreate: can('CREATE'),
            canEdit: can('EDIT'),
            canDelete: can('DELETE'),
            canApprove: can('APPROVE'),
            canReject: can('REJECT'),
            canExport: can('EXPORT'),
          },
          meta: { page, limit, total: 0, totalPages: 1 },
        });
      }
      if (employeeIdParam && employeeIdParam !== myEmployeeId) {
        throw new ForbiddenError('You can only view your own expenses');
      }
      filter.employee = new mongoose.Types.ObjectId(myEmployeeId);
    }

    if (status) filter.status = status;
    if (category) filter.category = category;
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { merchant: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    const [items, total, agg] = await Promise.all([
      Expense.find(filter)
        .populate({
          path: 'employee',
          select: 'firstName lastName employeeCode email department',
          populate: { path: 'department', select: 'name code' },
        })
        .populate('approvedBy', 'firstName lastName email')
        .populate('reimbursedBy', 'firstName lastName email')
        .sort({ expenseDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Expense.countDocuments(filter),
      Expense.aggregate([
        { $match: filter },
        {
          $group: {
            _id: '$status',
            amount: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    let totalCount = 0;
    let totalAmount = 0;
    let pendingAmount = 0;
    let approvedAmount = 0;
    let reimbursedAmount = 0;

    for (const row of agg) {
      totalCount += row.count ?? 0;
      totalAmount += row.amount ?? 0;
      if (row._id === 'PENDING') pendingAmount += row.amount ?? 0;
      else if (row._id === 'APPROVED') approvedAmount += row.amount ?? 0;
      else if (row._id === 'REIMBURSED') reimbursedAmount += row.amount ?? 0;
    }

    return apiSuccess({
      items,
      myEmployeeId: myEmployeeId ?? null,
      employeeOptions,
      summary: {
        totalCount,
        totalAmount,
        pendingAmount,
        approvedAmount,
        reimbursedAmount,
      },
      capabilities: {
        canViewAll,
        canCreate: can('CREATE'),
        canEdit: can('EDIT'),
        canDelete: can('DELETE'),
        canApprove: can('APPROVE'),
        canReject: can('REJECT'),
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
    const actor = await requirePermission('EXPENSE', 'CREATE');
    await connectDB();

    const parsed = createExpenseSchema.parse(await req.json());
    const canViewAll =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'EXPENSE', 'VIEW_ALL') ||
      checkPermissionInMap(actor.permissions, 'EXPENSE', 'MANAGE');

    const myEmployeeId = await resolveMyEmployeeId(
      actor.id,
      actor.employeeId,
      actor.email
    );

    let targetEmployeeId = myEmployeeId;
    if (parsed.employeeId) {
      if (!mongoose.Types.ObjectId.isValid(parsed.employeeId)) {
        throw new ValidationError('Invalid employeeId');
      }
      if (!canViewAll && parsed.employeeId !== myEmployeeId) {
        throw new ForbiddenError('You can only submit expense claims for yourself');
      }
      targetEmployeeId = parsed.employeeId;
    }

    if (!targetEmployeeId) {
      throw new ValidationError('No linked employee profile found for your account');
    }

    const expenseDate = new Date(parsed.expenseDate);
    if (Number.isNaN(expenseDate.getTime())) {
      throw new ValidationError('Invalid expense date');
    }

    const created = await Expense.create({
      employee: targetEmployeeId,
      title: parsed.title,
      category: parsed.category,
      amount: parsed.amount,
      currency: 'INR',
      expenseDate,
      merchant: parsed.merchant || undefined,
      description: parsed.description || undefined,
      receiptUrl: parsed.receiptUrl || undefined,
      status: 'PENDING',
    });

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'EXPENSE',
      resourceType: 'Expense',
      resourceId: created._id.toString(),
      description: `Submitted expense claim "${created.title}" (${created.amount} INR)`,
    });

    return apiCreated(created.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}
