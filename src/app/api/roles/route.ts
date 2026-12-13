import { NextRequest } from 'next/server';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { createRole, listRoles } from '@/services/role.service';
import { createRoleSchema } from '@/validations/role.validation';

export async function GET() {
  try {
    await requirePermission('ROLE', 'VIEW');
    const roles = await listRoles();
    return apiSuccess(roles);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('ROLE', 'CREATE');
    const body = await req.json();
    const parsed = createRoleSchema.parse(body);
    const role = await createRole(parsed, actor);
    return apiCreated(role);
  } catch (error) {
    return handleApiError(error);
  }
}
