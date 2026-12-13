import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { ForbiddenError, handleApiError } from '@/lib/errors';
import {
  canAccessEmployeeRecord,
  requireAuth,
  requirePermission,
} from '@/lib/rbac';
import {
  deleteEmployee,
  getEmployeeProfile,
  updateEmployee,
} from '@/services/employee.service';
import { updateEmployeeSchema } from '@/validations/employee.validation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;
    if (!canAccessEmployeeRecord(session, id, 'VIEW')) {
      throw new ForbiddenError('You do not have permission to view this employee');
    }
    const profile = await getEmployeeProfile(id);
    return apiSuccess(profile);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('EMPLOYEE', 'EDIT');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateEmployeeSchema.parse(body);
    const updated = await updateEmployee(id, parsed, actor);
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('EMPLOYEE', 'DELETE');
    const { id } = await context.params;
    await deleteEmployee(id, actor);
    return apiSuccess({ message: 'Employee deleted successfully' });
  } catch (error) {
    return handleApiError(error);
  }
}
