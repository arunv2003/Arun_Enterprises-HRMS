import { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import {
  deletePayrollRun,
  getPayrollDetails,
  transitionPayroll,
} from '@/services/payroll.service';

const transitionSchema = z.object({
  action: z.enum(['SUBMIT', 'APPROVE', 'REJECT', 'MARK_PAID', 'RECALCULATE']),
  notes: z.string().trim().max(500).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requirePermission('PAYROLL', 'VIEW');
    const { id } = await context.params;
    const details = await getPayrollDetails(id);
    return apiSuccess(details);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requirePermission('PAYROLL', 'VIEW');
    const { id } = await context.params;
    const parsed = transitionSchema.parse(await req.json());
    const updated = await transitionPayroll(actor, id, parsed.action, parsed.notes);
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requirePermission('PAYROLL', 'DELETE');
    const { id } = await context.params;
    const result = await deletePayrollRun(actor, id);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
