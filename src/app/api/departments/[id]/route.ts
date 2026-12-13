import { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError, NotFoundError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Department } from '@/models/Department';
import { recordAuditLog } from '@/services/audit.service';

const updateDeptSchema = z.object({
  name: z.string().trim().min(2).optional(),
  description: z.string().trim().optional(),
  isActive: z.boolean().optional(),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('DEPARTMENT', 'EDIT');
    await connectDB();
    const { id } = await context.params;
    const parsed = updateDeptSchema.parse(await req.json());
    const updated = await Department.findByIdAndUpdate(id, parsed, { new: true });
    if (!updated) throw new NotFoundError('Department not found');

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'EDIT',
      module: 'DEPARTMENT',
      resourceType: 'Department',
      resourceId: id,
      description: `Updated department ${updated.name}`,
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('DEPARTMENT', 'DELETE');
    await connectDB();
    const { id } = await context.params;
    const deleted = await Department.findByIdAndDelete(id);
    if (!deleted) throw new NotFoundError('Department not found');

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'DEPARTMENT',
      resourceType: 'Department',
      resourceId: id,
      description: `Deleted department ${deleted.name}`,
    });

    return apiSuccess({ message: 'Department deleted' });
  } catch (error) {
    return handleApiError(error);
  }
}
