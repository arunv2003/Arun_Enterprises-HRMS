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
import { Employee } from '@/models/Employee';
import { Expense } from '@/models/Expense';
import '@/models/User';
import { recordAuditLog } from '@/services/audit.service';
import {
  expenseActionSchema,
  updateExpenseSchema,
} from '@/validations/expense.validation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function resolveMyEmployeeId(
  userId: string,
  sessionEmployeeId?: string,
  email?: string
): Promise<string | undefined> {
  if (sessionEmployeeId) return sessionEmployeeId;
  const byUser = await Employee.findOne({ user: userId }).select('_id').lean();
  if (byUser?._id) return byUser._id.toString();
  if (email) {
    const byEmail = await Employee.findOne({ email: email.toLowerCase() })
      .select('_id')
      .lean();
    if (byEmail?._id) return byEmail._id.toString();
  }
  return undefined;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('EXPENSE', 'VIEW');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid expense ID');
    }

    const expense = await Expense.findById(id);
    if (!expense) {
      throw new NotFoundError('Expense claim not found');
    }

    const body = await req.json();
    const can = (act: string) =>
      actor.isSuperAdmin || checkPermissionInMap(actor.permissions, 'EXPENSE', act);

    if (typeof body.action === 'string') {
      const parsedAction = expenseActionSchema.parse(body);

      if (parsedAction.action === 'APPROVE') {
        if (!can('APPROVE') && !can('MANAGE')) {
          throw new ForbiddenError('Missing permission: EXPENSE:APPROVE');
        }
        if (expense.status !== 'PENDING') {
          throw new ValidationError(`Cannot approve expense in ${expense.status} status`);
        }
        expense.status = 'APPROVED';
        expense.approvedBy = new mongoose.Types.ObjectId(actor.id);
        expense.approvedAt = new Date();
        expense.rejectionReason = undefined;
      } else if (parsedAction.action === 'REJECT') {
        if (!can('REJECT') && !can('APPROVE') && !can('MANAGE')) {
          throw new ForbiddenError('Missing permission: EXPENSE:REJECT');
        }
        if (expense.status !== 'PENDING') {
          throw new ValidationError(`Cannot reject expense in ${expense.status} status`);
        }
        expense.status = 'REJECTED';
        expense.approvedBy = new mongoose.Types.ObjectId(actor.id);
        expense.approvedAt = new Date();
        expense.rejectionReason = parsedAction.rejectionReason || 'Rejected by approver';
      } else if (parsedAction.action === 'MARK_REIMBURSED') {
        if (!can('APPROVE') && !can('MANAGE')) {
          throw new ForbiddenError('Missing permission to mark expense as reimbursed');
        }
        if (expense.status !== 'APPROVED') {
          throw new ValidationError('Only APPROVED expenses can be marked as reimbursed');
        }
        expense.status = 'REIMBURSED';
        expense.reimbursedBy = new mongoose.Types.ObjectId(actor.id);
        expense.reimbursedAt = new Date();
        expense.reimbursementRef = parsedAction.reimbursementRef || undefined;
      }

      await expense.save();

      await recordAuditLog({
        actorUserId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.roleCode,
        action:
          parsedAction.action === 'APPROVE'
            ? 'APPROVE'
            : parsedAction.action === 'REJECT'
              ? 'REJECT'
              : 'UPDATE',
        module: 'EXPENSE',
        resourceType: 'Expense',
        resourceId: expense._id.toString(),
        description: `Expense "${expense.title}" action: ${parsedAction.action}`,
      });

      return apiSuccess(expense.toObject());
    }

    const myEmployeeId = await resolveMyEmployeeId(
      actor.id,
      actor.employeeId,
      actor.email
    );
    const isOwner = Boolean(myEmployeeId && expense.employee.toString() === myEmployeeId);
    if (!can('EDIT') && !can('MANAGE') && !isOwner) {
      throw new ForbiddenError('Missing permission to edit this expense');
    }
    if (expense.status !== 'PENDING') {
      throw new ValidationError('Only PENDING expense claims can be edited');
    }

    const parsedUpdate = updateExpenseSchema.parse(body);
    if (parsedUpdate.title !== undefined) expense.title = parsedUpdate.title;
    if (parsedUpdate.category !== undefined) expense.category = parsedUpdate.category;
    if (parsedUpdate.amount !== undefined) expense.amount = parsedUpdate.amount;
    if (parsedUpdate.expenseDate !== undefined) {
      const dt = new Date(parsedUpdate.expenseDate);
      if (Number.isNaN(dt.getTime())) {
        throw new ValidationError('Invalid expense date');
      }
      expense.expenseDate = dt;
    }
    if (parsedUpdate.merchant !== undefined) {
      expense.merchant = parsedUpdate.merchant || undefined;
    }
    if (parsedUpdate.description !== undefined) {
      expense.description = parsedUpdate.description || undefined;
    }
    if (parsedUpdate.receiptUrl !== undefined) {
      expense.receiptUrl = parsedUpdate.receiptUrl || undefined;
    }

    await expense.save();

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'UPDATE',
      module: 'EXPENSE',
      resourceType: 'Expense',
      resourceId: expense._id.toString(),
      description: `Updated expense claim "${expense.title}"`,
    });

    return apiSuccess(expense.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('EXPENSE', 'VIEW');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid expense ID');
    }

    const expense = await Expense.findById(id);
    if (!expense) {
      throw new NotFoundError('Expense claim not found');
    }

    const can = (act: string) =>
      actor.isSuperAdmin || checkPermissionInMap(actor.permissions, 'EXPENSE', act);
    const myEmployeeId = await resolveMyEmployeeId(
      actor.id,
      actor.employeeId,
      actor.email
    );
    const isOwner = Boolean(myEmployeeId && expense.employee.toString() === myEmployeeId);

    if (!can('DELETE') && !can('MANAGE') && !isOwner) {
      throw new ForbiddenError('Missing permission to delete this expense');
    }
    if (expense.status !== 'PENDING') {
      throw new ValidationError('Only PENDING expense claims can be deleted');
    }

    await Expense.deleteOne({ _id: expense._id });

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'EXPENSE',
      resourceType: 'Expense',
      resourceId: id,
      description: `Deleted expense claim "${expense.title}"`,
    });

    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
