import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import {
  ForbiddenError,
  handleApiError,
  NotFoundError,
  ValidationError,
} from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import { CompanySetting } from '@/models/CompanySetting';
import '@/models/Department';
import '@/models/Designation';
import { Employee } from '@/models/Employee';
import '@/models/Payroll';
import { Payslip } from '@/models/Payslip';
import { recordAuditLog } from '@/services/audit.service';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('PAYSLIP', 'VIEW');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid payslip ID');
    }

    const [payslip, company] = await Promise.all([
      Payslip.findById(id)
        .populate({
          path: 'employee',
          select:
            'firstName lastName employeeCode email joiningDate department designation +bankInfo',
          populate: [
            { path: 'department', select: 'name code' },
            { path: 'designation', select: 'title code' },
          ],
        })
        .populate('payroll', 'status month year')
        .lean(),
      CompanySetting.findOne()
        .select('companyName legalName address pan tan gstin email phone')
        .lean(),
    ]);

    if (!payslip) {
      throw new NotFoundError('Payslip not found');
    }

    const canViewAll =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'PAYSLIP', 'VIEW_ALL');

    if (!canViewAll) {
      const empId =
        actor.employeeId ||
        (
          await Employee.findOne({
            $or: [{ user: actor.id }, { email: actor.email.toLowerCase() }],
          })
            .select('_id')
            .lean()
        )?._id?.toString();
      const slipEmp = payslip.employee as unknown as { _id?: mongoose.Types.ObjectId };
      if (!empId || slipEmp?._id?.toString() !== empId) {
        throw new ForbiddenError('You can only view your own payslips');
      }
    }

    return apiSuccess({ payslip, company });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(_req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('PAYSLIP', 'VIEW');
    const canMarkPaid =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'PAYSLIP', 'EDIT') ||
      checkPermissionInMap(actor.permissions, 'PAYSLIP', 'MANAGE') ||
      checkPermissionInMap(actor.permissions, 'PAYROLL', 'APPROVE') ||
      checkPermissionInMap(actor.permissions, 'PAYROLL', 'MANAGE');

    if (!canMarkPaid) {
      throw new ForbiddenError('Missing permission to mark payslip as paid');
    }

    await connectDB();
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid payslip ID');
    }

    const payslip = await Payslip.findById(id);
    if (!payslip) {
      throw new NotFoundError('Payslip not found');
    }

    if (payslip.paymentStatus === 'PAID') {
      return apiSuccess(payslip.toObject());
    }

    payslip.paymentStatus = 'PAID';
    payslip.paidAt = new Date();
    await payslip.save();

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'UPDATE',
      module: 'PAYSLIP',
      resourceType: 'Payslip',
      resourceId: payslip._id.toString(),
      description: `Marked payslip ${String(payslip.month).padStart(2, '0')}/${payslip.year} as PAID`,
    });

    return apiSuccess(payslip.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}
