import { MODULES, PERMISSION_ACTIONS } from '@/config/constants';
import { apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { getDashboardData } from '@/services/dashboard.service';

export async function GET() {
  try {
    await requirePermission(MODULES.DASHBOARD, PERMISSION_ACTIONS.VIEW);
    const data = await getDashboardData();
    return apiSuccess(data);
  } catch (error) {
    return handleApiError(error);
  }
}
