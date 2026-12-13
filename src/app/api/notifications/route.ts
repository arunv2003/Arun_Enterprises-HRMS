import { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError, NotFoundError, ValidationError } from '@/lib/errors';
import { hasPermission, requirePermission } from '@/lib/rbac';
import { Employee } from '@/models/Employee';
import { Notification } from '@/models/Notification';
import { Role } from '@/models/Role';
import { RolePermission } from '@/models/RolePermission';
import { User } from '@/models/User';
import { recordAuditLog } from '@/services/audit.service';

const createNotificationSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(150),
  message: z.string().trim().min(1, 'Message is required').max(1000),
  type: z.enum(['INFO', 'SUCCESS', 'WARNING', 'ERROR']).default('INFO'),
  target: z.enum(['ALL', 'USER']).default('ALL'),
  recipientId: z.string().trim().optional(),
});

export async function GET() {
  try {
    const user = await requirePermission('NOTIFICATION', 'VIEW');
    await connectDB();

    // Resolve subordinate user IDs where the current user is the reporting manager
    const currentUserDoc = await User.findById(user.id).select('employee').lean();
    const myEmployee =
      (currentUserDoc?.employee
        ? await Employee.findById(currentUserDoc.employee).select('_id').lean()
        : null) ?? (await Employee.findOne({ user: user.id }).select('_id').lean());

    const subordinateUserIdSet = new Set<string>();
    if (myEmployee?._id) {
      const subordinates = await Employee.find({
        reportingManager: myEmployee._id,
      })
        .select('_id user')
        .lean();

      const subordinateEmpIds = subordinates.map((e) => e._id);
      for (const emp of subordinates) {
        if (emp.user) subordinateUserIdSet.add(emp.user.toString());
      }
      if (subordinateEmpIds.length > 0) {
        const subUsers = await User.find({
          employee: { $in: subordinateEmpIds },
        })
          .select('_id')
          .lean();
        for (const u of subUsers) {
          subordinateUserIdSet.add(u._id.toString());
        }
      }
    }

    const subordinateUserIds = Array.from(subordinateUserIdSet);
    const orFilters: Record<string, unknown>[] = [
      { recipients: user.id },
      { recipient: user.id },
      { createdBy: user.id },
    ];
    if (subordinateUserIds.length > 0) {
      orFilters.push({ createdBy: { $in: subordinateUserIds } });
    }

    const rawList = await Notification.find({ $or: orFilters })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const list = rawList.map((n) => {
      const isNewFormat = Array.isArray(n.recipients) && n.recipients.length > 0;
      const isCreator = n.createdBy?.toString() === user.id;
      const isReportingManager = n.createdBy
        ? subordinateUserIdSet.has(n.createdBy.toString())
        : false;
      const isRecipient = isNewFormat
        ? n.recipients.some((r) => r.toString() === user.id)
        : n.recipient?.toString() === user.id;

      const isRead = isNewFormat
        ? isCreator ||
          !isRecipient ||
          (Array.isArray(n.readBy) &&
            n.readBy.some((r) => r.id?.toString() === user.id && r.isRead))
        : Boolean(n.isRead);

      const canSeeReadCount = isCreator || isReportingManager;
      const readCount = canSeeReadCount
        ? isNewFormat
          ? Array.isArray(n.readBy)
            ? n.readBy.filter((r) => r.isRead).length
            : 0
          : n.isRead
            ? 1
            : 0
        : undefined;

      const totalRecipients = canSeeReadCount
        ? isNewFormat
          ? n.recipients.length
          : 1
        : undefined;

      return {
        ...n,
        isRead,
        ...(canSeeReadCount ? { readCount, totalRecipients } : {}),
      };
    });

    return apiSuccess(list);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requirePermission('NOTIFICATION', 'VIEW');
    await connectDB();
    const { id } = await req.json();
    const now = new Date();

    if (id === 'ALL') {
      await Promise.all([
        Notification.updateMany(
          {
            recipients: user.id,
            'readBy.id': user.id,
            'readBy.isRead': false,
          },
          {
            $set: { 'readBy.$.isRead': true, 'readBy.$.readAt': now },
          }
        ),
        Notification.updateMany(
          {
            recipients: user.id,
            'readBy.id': { $ne: user.id },
          },
          {
            $push: { readBy: { id: user.id, isRead: true, readAt: now } },
          }
        ),
        Notification.updateMany(
          { recipient: user.id, isRead: false },
          { isRead: true, readAt: now }
        ),
      ]);
    } else if (id) {
      await Promise.all([
        Notification.updateOne(
          { _id: id, recipients: user.id, 'readBy.id': user.id },
          { $set: { 'readBy.$.isRead': true, 'readBy.$.readAt': now } }
        ),
        Notification.updateOne(
          { _id: id, recipients: user.id, 'readBy.id': { $ne: user.id } },
          { $push: { readBy: { id: user.id, isRead: true, readAt: now } } }
        ),
        Notification.updateOne(
          { _id: id, recipient: user.id },
          { isRead: true, readAt: now }
        ),
      ]);
    }

    return apiSuccess({ message: 'Notifications updated' });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('NOTIFICATION', 'CREATE');
    await connectDB();

    const body = await req.json();
    const parsed = createNotificationSchema.parse(body);

    if (parsed.target === 'USER') {
      if (!parsed.recipientId) {
        throw new ValidationError('Recipient user is required');
      }
      const recipient = await User.findById(parsed.recipientId)
        .select('_id email')
        .lean();
      if (!recipient) {
        throw new NotFoundError('Recipient user not found');
      }
      const canView = await hasPermission(
        recipient._id.toString(),
        'NOTIFICATION',
        'VIEW'
      );
      if (!canView) {
        throw new ValidationError(
          'Selected user role does not have Notification VIEW permission'
        );
      }

      const isCreator = recipient._id.toString() === actor.id;
      const now = new Date();
      const created = await Notification.create({
        recipients: [recipient._id],
        createdBy: actor.id,
        readBy: isCreator ? [{ id: actor.id, isRead: true, readAt: now }] : [],
        title: parsed.title,
        message: parsed.message,
        type: parsed.type,
      });

      await recordAuditLog({
        actorUserId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.roleCode,
        action: 'CREATE',
        module: 'NOTIFICATION',
        resourceId: created._id.toString(),
        resourceType: 'Notification',
        description: `Sent notification "${parsed.title}" to ${recipient.email}`,
      });

      return apiCreated({ count: 1, notification: created });
    }

    const [activeRoles, notifPerms] = await Promise.all([
      Role.find({ isActive: true }).select('_id isSuperAdmin code').lean(),
      RolePermission.find({ moduleCode: 'NOTIFICATION' })
        .select('role actions')
        .lean(),
    ]);

    const roleIdsWithView = new Set<string>();
    for (const rp of notifPerms) {
      const actions = rp.actions as unknown as
        | Map<string, boolean>
        | Record<string, boolean>
        | undefined;
      const canView =
        actions instanceof Map
          ? Boolean(actions.get('VIEW') || actions.get('MANAGE'))
          : Boolean(actions?.VIEW || actions?.MANAGE);
      if (canView) {
        roleIdsWithView.add(rp.role.toString());
      }
    }

    const permittedRoleIds = activeRoles
      .filter(
        (r) =>
          r.isSuperAdmin ||
          r.code === 'SUPER_ADMIN' ||
          roleIdsWithView.has(r._id.toString())
      )
      .map((r) => r._id);

    const permittedUsers = await User.find({
      isActive: true,
      role: { $in: permittedRoleIds },
    })
      .select('_id')
      .lean();

    if (permittedUsers.length === 0) {
      throw new ValidationError(
        'No active users with Notification VIEW permission found'
      );
    }

    const now = new Date();
    const created = await Notification.create({
      recipients: permittedUsers.map((u) => u._id),
      createdBy: actor.id,
      readBy: [{ id: actor.id, isRead: true, readAt: now }],
      title: parsed.title,
      message: parsed.message,
      type: parsed.type,
    });

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'NOTIFICATION',
      resourceId: created._id.toString(),
      resourceType: 'Notification',
      description: `Broadcast notification "${parsed.title}" to ${permittedUsers.length} active users`,
    });

    return apiCreated({ count: permittedUsers.length, notification: created });
  } catch (error) {
    return handleApiError(error);
  }
}
