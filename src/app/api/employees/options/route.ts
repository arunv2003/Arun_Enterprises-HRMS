import { apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { getEmployeeOptions } from '@/services/employee.service';

export async function GET() {
  try {
    await requirePermission('EMPLOYEE', 'VIEW');
    const options = await getEmployeeOptions();
    return apiSuccess(options);
  } catch (error) {
    return handleApiError(error);
  }
}
