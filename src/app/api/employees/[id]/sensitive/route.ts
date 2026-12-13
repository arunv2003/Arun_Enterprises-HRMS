import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { ForbiddenError, handleApiError } from '@/lib/errors';
import { checkPermissionInMap, requireAuth } from '@/lib/rbac';
import {
  getEmployeeSensitiveInfo,
  updateEmployeeSensitiveInfo,
} from '@/services/employee.service';
import { updateEmployeeSensitiveSchema } from '@/validations/employee.validation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;

    const isOwn = session.employeeId === id;
    const canViewPayroll =
      checkPermissionInMap(session.permissions, 'PAYROLL', 'VIEW', session.isSuperAdmin) ||
      checkPermissionInMap(session.permissions, 'EMPLOYEE', 'MANAGE', session.isSuperAdmin);

    if (!isOwn && !canViewPayroll) {
      throw new ForbiddenError('Not authorized to view sensitive salary or bank details');
    }

    const data = await getEmployeeSensitiveInfo(id);
    return apiSuccess(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireAuth();
    const canEditSalary =
      checkPermissionInMap(session.permissions, 'PAYROLL', 'EDIT', session.isSuperAdmin) ||
      checkPermissionInMap(session.permissions, 'EMPLOYEE', 'MANAGE', session.isSuperAdmin);

    if (!canEditSalary) {
      throw new ForbiddenError('Not authorized to edit sensitive salary or bank details');
    }

    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateEmployeeSensitiveSchema.parse(body);
    const updated = await updateEmployeeSensitiveInfo(id, parsed, session);
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
