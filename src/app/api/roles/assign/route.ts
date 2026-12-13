import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { assignRoleToUser } from '@/services/role.service';
import { assignRoleSchema } from '@/validations/role.validation';

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('ROLE', 'ASSIGN');
    const body = await req.json();
    const parsed = assignRoleSchema.parse(body);
    const result = await assignRoleToUser(parsed, actor);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
