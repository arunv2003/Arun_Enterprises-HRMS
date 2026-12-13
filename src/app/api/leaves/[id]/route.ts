import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { actOnLeave } from '@/services/leave.service';
import { leaveActionSchema } from '@/validations/leave.validation';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requirePermission('LEAVE', 'VIEW');
    const { id } = await context.params;
    const parsed = leaveActionSchema.parse(await req.json());
    const updated = await actOnLeave(actor, id, parsed);
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
