import { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import { listPayrolls, runMonthlyPayroll } from '@/services/payroll.service';

const runPayrollSchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
  notes: z.string().trim().max(500).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const actor = await requirePermission('PAYROLL', 'VIEW');
    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 15)));
    const yearParam = searchParams.get('year');
    const status = searchParams.get('status') || undefined;

    const result = await listPayrolls({
      page,
      limit,
      year: yearParam ? Number(yearParam) : undefined,
      status,
    });

    const can = (act: string) =>
      actor.isSuperAdmin || checkPermissionInMap(actor.permissions, 'PAYROLL', act);

    return apiSuccess({
      items: result.items,
      meta: result.meta,
      capabilities: {
        canViewAll: can('VIEW_ALL'),
        canCreate: can('CREATE'),
        canEdit: can('EDIT'),
        canApprove: can('APPROVE'),
        canReject: can('REJECT'),
        canDelete: can('DELETE') || can('MANAGE'),
        canExport: can('EXPORT'),
        canManage: can('MANAGE'),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('PAYROLL', 'CREATE');
    const parsed = runPayrollSchema.parse(await req.json());
    const created = await runMonthlyPayroll(actor, parsed);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
