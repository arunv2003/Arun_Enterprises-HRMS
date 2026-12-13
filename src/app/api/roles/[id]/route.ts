import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import {
  deleteRole,
  getRoleWithPermissions,
  updateRole,
} from '@/services/role.service';
import { updateRoleSchema } from '@/validations/role.validation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    await requirePermission('ROLE', 'VIEW');
    const { id } = await context.params;
    const role = await getRoleWithPermissions(id);
    return apiSuccess(role);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('ROLE', 'EDIT');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateRoleSchema.parse(body);
    const updated = await updateRole(id, parsed, actor);
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('ROLE', 'DELETE');
    const { id } = await context.params;
    await deleteRole(id, actor);
    return apiSuccess({ message: 'Role deleted successfully' });
  } catch (error) {
    return handleApiError(error);
  }
}
