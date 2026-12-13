import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import {
  getRoleWithPermissions,
  updateRolePermissions,
} from '@/services/role.service';
import { updateRolePermissionsSchema } from '@/validations/role.validation';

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

export async function PUT(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('ROLE', 'EDIT');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateRolePermissionsSchema.parse(body);
    const updated = await updateRolePermissions(id, parsed.permissions, actor);
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
