import { NextRequest } from 'next/server';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { applyForLeave, listLeaves } from '@/services/leave.service';
import { applyLeaveSchema } from '@/validations/leave.validation';

export async function GET(req: NextRequest) {
  try {
    const actor = await requirePermission('LEAVE', 'VIEW');
    const { searchParams } = req.nextUrl;

    const result = await listLeaves(actor, {
      page: Number(searchParams.get('page') || 1),
      limit: Number(searchParams.get('limit') || 15),
      status: searchParams.get('status') || undefined,
      leaveTypeId: searchParams.get('leaveTypeId') || undefined,
      employeeId: searchParams.get('employeeId') || undefined,
      scope: searchParams.get('scope') === 'mine' ? 'mine' : 'all',
    });

    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('LEAVE', 'CREATE');
    const parsed = applyLeaveSchema.parse(await req.json());
    const created = await applyForLeave(actor, parsed);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
