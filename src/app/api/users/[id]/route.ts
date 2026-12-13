import { NextRequest } from 'next/server';
import { z } from 'zod';
import { hashPassword } from '@/lib/auth';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { ForbiddenError, handleApiError, NotFoundError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Role } from '@/models/Role';
import { User } from '@/models/User';
import { recordAuditLog } from '@/services/audit.service';

const updateUserSchema = z.object({
  firstName: z.string().trim().min(1).optional(),
  lastName: z.string().trim().min(1).optional(),
  roleId: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').optional(),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('USER', 'EDIT');
    await connectDB();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateUserSchema.parse(body);

    const user = await User.findById(id).populate('role');
    if (!user) throw new NotFoundError('User not found');

    if (parsed.roleId) {
      if (id === actor.id) {
        throw new ForbiddenError('You cannot change your own role');
      }
      const nextRole = await Role.findById(parsed.roleId);
      if (!nextRole || !nextRole.isActive) {
        throw new NotFoundError('Selected role not found');
      }
      if (nextRole.isSuperAdmin && !actor.isSuperAdmin) {
        throw new ForbiddenError('Only a Super Admin can assign the Super Admin role');
      }
      user.role = nextRole._id;
    }

    if (parsed.firstName !== undefined) user.firstName = parsed.firstName;
    if (parsed.lastName !== undefined) user.lastName = parsed.lastName;
    if (parsed.isActive !== undefined) {
      if (id === actor.id && parsed.isActive === false) {
        throw new ForbiddenError('You cannot deactivate your own account');
      }
      user.isActive = parsed.isActive;
    }
    if (parsed.password) {
      user.passwordHash = await hashPassword(parsed.password);
    }

    await user.save();

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'EDIT',
      module: 'USER',
      resourceType: 'User',
      resourceId: user._id.toString(),
      description: `Updated user ${user.email}`,
    });

    const updated = await User.findById(id)
      .populate('role', 'name code isSuperAdmin')
      .lean();
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('USER', 'DELETE');
    await connectDB();
    const { id } = await context.params;

    if (id === actor.id) {
      throw new ForbiddenError('You cannot delete your own account');
    }

    const user = await User.findById(id);
    if (!user) throw new NotFoundError('User not found');
    await user.deleteOne();

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'USER',
      resourceType: 'User',
      resourceId: id,
      description: `Deleted user ${user.email}`,
    });

    return apiSuccess({ message: 'User deleted successfully' });
  } catch (error) {
    return handleApiError(error);
  }
}
