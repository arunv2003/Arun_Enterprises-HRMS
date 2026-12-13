import { NextRequest } from 'next/server';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { createModule, listModules } from '@/services/role.service';
import { createModuleSchema } from '@/validations/role.validation';

export async function GET() {
  try {
    await requirePermission('ROLE', 'VIEW');
    const modules = await listModules();
    return apiSuccess(modules);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('ROLE', 'MANAGE');
    const body = await req.json();
    const parsed = createModuleSchema.parse(body);
    const created = await createModule(parsed, actor);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
