import { NextRequest } from 'next/server';
import { apiCreated } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { duplicateRole } from '@/services/role.service';
import { duplicateRoleSchema } from '@/validations/role.validation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('ROLE', 'CREATE');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = duplicateRoleSchema.parse(body);
    const cloned = await duplicateRole(id, parsed, actor);
    return apiCreated(cloned);
  } catch (error) {
    return handleApiError(error);
  }
}
