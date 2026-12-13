import { apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { ensureDefaultLeaveTypes } from '@/services/leave.service';

export async function GET() {
  try {
    await requirePermission('LEAVE', 'VIEW');
    const leaveTypes = await ensureDefaultLeaveTypes();
    return apiSuccess(leaveTypes);
  } catch (error) {
    return handleApiError(error);
  }
}
