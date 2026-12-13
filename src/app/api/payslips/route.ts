import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { ForbiddenError, handleApiError, ValidationError } from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import { CompanySetting } from '@/models/CompanySetting';
import '@/models/Department';
import '@/models/Designation';
import { Employee } from '@/models/Employee';
import { Payroll } from '@/models/Payroll';
import { Payslip } from '@/models/Payslip';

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
    const actor = await requirePermission('PAYSLIP', 'VIEW');
    await connectDB();

    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 15)));
    const monthParam = searchParams.get('month');
    const yearParam = searchParams.get('year');
    const paymentStatus = searchParams.get('paymentStatus');
    const employeeIdParam = searchParams.get('employeeId')?.trim() || '';

    if (employeeIdParam && !mongoose.Types.ObjectId.isValid(employeeIdParam)) {
      throw new ValidationError('Invalid employeeId');
    }

    const canViewAll =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'PAYSLIP', 'VIEW_ALL');
    const canExport =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'PAYSLIP', 'EXPORT');
    const canMarkPaid =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'PAYSLIP', 'EDIT') ||
      checkPermissionInMap(actor.permissions, 'PAYSLIP', 'MANAGE') ||
      checkPermissionInMap(actor.permissions, 'PAYROLL', 'APPROVE') ||
      checkPermissionInMap(actor.permissions, 'PAYROLL', 'MANAGE');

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
        filter.employee = employeeIdParam;
      }
    } else {
      if (!myEmployeeId) {
        return apiSuccess({
          items: [],
          canViewAll: false,
          canExport,
          canMarkPaid: false,
          company: null,
          employeeOptions: [],
          meta: { page, limit, total: 0, totalPages: 1 },
        });
      }
      if (employeeIdParam && employeeIdParam !== myEmployeeId) {
        throw new ForbiddenError('You can only view your own payslips');
      }
      filter.employee = myEmployeeId;
    }

    if (monthParam) filter.month = Number(monthParam);
    if (yearParam) filter.year = Number(yearParam);
    if (paymentStatus) filter.paymentStatus = paymentStatus;

    const validPayrollIds = await Payroll.distinct('_id');
    filter.payroll = { $in: validPayrollIds };

    const [items, total, company] = await Promise.all([
      Payslip.find(filter)
        .populate({
          path: 'employee',
          select:
            'firstName lastName employeeCode email joiningDate department designation +bankInfo',
          populate: [
            { path: 'department', select: 'name code' },
            { path: 'designation', select: 'title code' },
          ],
        })
        .populate('payroll', 'status month year')
        .sort({ year: -1, month: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Payslip.countDocuments(filter),
      CompanySetting.findOne()
        .select('companyName legalName address pan tan gstin email phone')
        .lean(),
    ]);

    return apiSuccess({
      items,
      canViewAll,
      canExport,
      canMarkPaid,
      company,
      employeeOptions,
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
