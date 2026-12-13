import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError } from '@/lib/errors';
import { requireAuth } from '@/lib/rbac';
import '@/models/Branch';
import '@/models/Department';
import '@/models/Designation';
import { Employee } from '@/models/Employee';
import '@/models/SalaryStructure';
import '@/models/Shift';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const lite = req.nextUrl.searchParams.get('lite') === '1';

    if (lite) {
      return apiSuccess({ user });
    }

    await connectDB();
    const empQuery = user.employeeId
      ? { _id: user.employeeId }
      : { $or: [{ user: user.id }, { email: user.email.toLowerCase() }] };

    const employee = await Employee.findOne(empQuery)
      .select('+salaryInfo +bankInfo')
      .populate('department', 'name code')
      .populate('designation', 'title code level')
      .populate('branch', 'name code city state')
      .populate('shift', 'name code startTime endTime')
      .populate('reportingManager', 'firstName lastName employeeCode email')
      .populate(
        'salaryInfo.salaryStructure',
        'name code basicPercent hraPercent allowancesPercent'
      )
      .lean();

    return apiSuccess({
      user: {
        ...user,
        ...(employee?._id && !user.employeeId
          ? { employeeId: employee._id.toString() }
          : {}),
      },
      employee: employee ?? null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
