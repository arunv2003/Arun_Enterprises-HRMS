import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { CompanySetting } from '@/models/CompanySetting';
import { recordAuditLog } from '@/services/audit.service';
import { syncLeaveTypesFromCompanyPolicy } from '@/services/leave.service';

const DEFAULT_LEAVE_POLICY = {
  casualLeaveDays: 12,
  sickLeaveDays: 10,
  earnedLeaveDays: 15,
  lossOfPayDays: 0,
};

export async function GET() {
  try {
    await requirePermission('COMPANY_SETTING', 'VIEW');
    await connectDB();
    const setting = await CompanySetting.findOne().lean();
    if (setting) {
      if (!setting.leavePolicy) {
        setting.leavePolicy = { ...DEFAULT_LEAVE_POLICY };
      }
      if (!Array.isArray(setting.workingDays) || setting.workingDays.length === 0) {
        setting.workingDays = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
      }
    }
    return apiSuccess(setting);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const actor = await requirePermission('COMPANY_SETTING', 'EDIT');
    await connectDB();
    const body = await req.json();

    const existing = await CompanySetting.findOne();
    const updated = existing
      ? await CompanySetting.findByIdAndUpdate(existing._id, body, { new: true }).lean()
      : (await CompanySetting.create(body)).toObject();

    if (updated?.leavePolicy) {
      await syncLeaveTypesFromCompanyPolicy(updated.leavePolicy);
    }

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'EDIT',
      module: 'COMPANY_SETTING',
      resourceType: 'CompanySetting',
      description: 'Updated company and statutory settings',
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
