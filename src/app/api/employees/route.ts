import { NextRequest } from 'next/server';
import { apiCreated, apiPaginated } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError } from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import { Employee } from '@/models/Employee';
import { createEmployee, listEmployees } from '@/services/employee.service';
import { createEmployeeSchema } from '@/validations/employee.validation';

export async function GET(req: NextRequest) {
  try {
    const actor = await requirePermission('EMPLOYEE', 'VIEW');
    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 15)));
    const search = searchParams.get('search') || undefined;
    const department = searchParams.get('department') || undefined;
    const branch = searchParams.get('branch') || undefined;
    const status = searchParams.get('status') || undefined;

    const canViewAll =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'EMPLOYEE', 'VIEW_ALL');

    let scopedEmployeeId: string | undefined;
    if (!canViewAll) {
      await connectDB();
      scopedEmployeeId = actor.employeeId;
      if (!scopedEmployeeId) {
        const emp = await Employee.findOne({ email: actor.email.toLowerCase() })
          .select('_id')
          .lean();
        scopedEmployeeId = emp?._id?.toString();
      }
      if (!scopedEmployeeId) {
        return apiPaginated([], { page, limit, total: 0, totalPages: 1 });
      }
    }

    const result = await listEmployees({
      page,
      limit,
      search,
      department,
      branch,
      status,
      employeeId: scopedEmployeeId,
    });

    return apiPaginated(result.items, result.meta);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('EMPLOYEE', 'CREATE');
    const body = await req.json();
    const parsed = createEmployeeSchema.parse(body);
    const created = await createEmployee(parsed, actor);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
