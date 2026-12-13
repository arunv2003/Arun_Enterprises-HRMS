import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { getUsersByRole } from '@/services/role.service';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    await requirePermission('ROLE', 'VIEW');
    const { id } = await context.params;
    const users = await getUsersByRole(id);
    return apiSuccess(users);
  } catch (error) {
    return handleApiError(error);
  }
}
