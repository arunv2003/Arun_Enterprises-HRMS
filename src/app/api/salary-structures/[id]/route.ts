import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError, NotFoundError, ValidationError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { SalaryStructure } from '@/models/SalaryStructure';
import { recordAuditLog } from '@/services/audit.service';

const updateStructureSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(300).optional(),
  basicPercent: z.coerce.number().min(0).max(100).optional(),
  hraPercent: z.coerce.number().min(0).max(100).optional(),
  allowancesPercent: z.coerce.number().min(0).max(100).optional(),
  pfApplicable: z.boolean().optional(),
  esiApplicable: z.boolean().optional(),
  ptApplicable: z.boolean().optional(),
  tdsApplicable: z.boolean().optional(),
  lateDeductionEnabled: z.boolean().optional(),
  lateGraceCount: z.coerce.number().min(0).max(31).optional(),
  lateEveryN: z.coerce.number().min(1).max(31).optional(),
  latePenaltyDays: z.coerce.number().min(0).max(1).optional(),
  halfDayWeight: z.coerce.number().min(0).max(1).optional(),
  paidHolidayEnabled: z.boolean().optional(),
  paidWeekOffEnabled: z.boolean().optional(),
  sandwichRuleEnabled: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requirePermission('SALARY_STRUCTURE', 'EDIT');
    await connectDB();
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid salary structure ID');
    }

    const existing = await SalaryStructure.findById(id);
    if (!existing) {
      throw new NotFoundError('Salary structure not found');
    }

    const parsed = updateStructureSchema.parse(await req.json());
    const nextBasic = parsed.basicPercent ?? existing.basicPercent;
    const nextHra = parsed.hraPercent ?? existing.hraPercent;
    const nextAllowances = parsed.allowancesPercent ?? existing.allowancesPercent;
    const totalPct = nextBasic + nextHra + nextAllowances;
    if (Math.abs(totalPct - 100) > 0.01) {
      throw new ValidationError(
        `Basic + HRA + Allowances percentages must equal 100% (currently ${totalPct}%)`
      );
    }

    Object.assign(existing, parsed);
    await existing.save();

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'UPDATE',
      module: 'SALARY_STRUCTURE',
      resourceType: 'SalaryStructure',
      resourceId: existing._id.toString(),
      description: `Updated salary structure ${existing.name} (${existing.code})`,
    });

    return apiSuccess(existing);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requirePermission('SALARY_STRUCTURE', 'DELETE');
    await connectDB();
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid salary structure ID');
    }

    const deleted = await SalaryStructure.findByIdAndDelete(id).lean();
    if (!deleted) {
      throw new NotFoundError('Salary structure not found');
    }

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'SALARY_STRUCTURE',
      resourceType: 'SalaryStructure',
      resourceId: id,
      description: `Deleted salary structure ${deleted.name} (${deleted.code})`,
    });

    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
