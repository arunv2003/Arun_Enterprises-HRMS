import { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { ConflictError, handleApiError, ValidationError } from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import { SalaryStructure } from '@/models/SalaryStructure';
import { recordAuditLog } from '@/services/audit.service';

const structureSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(100),
  code: z.string().trim().min(2, 'Code is required').max(30),
  description: z.string().trim().max(300).optional(),
  basicPercent: z.coerce.number().min(0).max(100),
  hraPercent: z.coerce.number().min(0).max(100),
  allowancesPercent: z.coerce.number().min(0).max(100),
  pfApplicable: z.boolean().default(true),
  esiApplicable: z.boolean().default(true),
  ptApplicable: z.boolean().default(true),
  tdsApplicable: z.boolean().default(true),
  lateDeductionEnabled: z.boolean().default(true),
  lateGraceCount: z.coerce.number().min(0).max(31).default(3),
  lateEveryN: z.coerce.number().min(1).max(31).default(3),
  latePenaltyDays: z.coerce.number().min(0).max(1).default(0.5),
  halfDayWeight: z.coerce.number().min(0).max(1).default(0.5),
  paidHolidayEnabled: z.boolean().default(true),
  paidWeekOffEnabled: z.boolean().default(true),
  sandwichRuleEnabled: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export async function GET() {
  try {
    const actor = await requirePermission('SALARY_STRUCTURE', 'VIEW');
    await connectDB();

    const items = await SalaryStructure.find()
      .sort({ isActive: -1, name: 1 })
      .lean();

    const can = (act: string) =>
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'SALARY_STRUCTURE', act);

    return apiSuccess({
      items,
      capabilities: {
        canCreate: can('CREATE'),
        canEdit: can('EDIT'),
        canDelete: can('DELETE'),
        canExport: can('EXPORT'),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('SALARY_STRUCTURE', 'CREATE');
    await connectDB();

    const parsed = structureSchema.parse(await req.json());
    const totalPct = parsed.basicPercent + parsed.hraPercent + parsed.allowancesPercent;
    if (Math.abs(totalPct - 100) > 0.01) {
      throw new ValidationError(
        `Basic + HRA + Allowances percentages must equal 100% (currently ${totalPct}%)`
      );
    }

    const normalizedCode = parsed.code.toUpperCase();
    const existing = await SalaryStructure.findOne({ code: normalizedCode }).lean();
    if (existing) {
      throw new ConflictError(`Salary structure code "${normalizedCode}" already exists`);
    }

    const created = await SalaryStructure.create({
      ...parsed,
      code: normalizedCode,
    });

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'SALARY_STRUCTURE',
      resourceType: 'SalaryStructure',
      resourceId: created._id.toString(),
      description: `Created salary structure ${created.name} (${created.code})`,
    });

    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
