import { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError, NotFoundError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Designation } from '@/models/Designation';
import { recordAuditLog } from '@/services/audit.service';

const updateDesigSchema = z.object({
  title: z.string().trim().min(2).optional(),
  level: z.number().int().min(1).optional(),
  description: z.string().trim().optional(),
  isActive: z.boolean().optional(),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('DESIGNATION', 'EDIT');
    await connectDB();
    const { id } = await context.params;
    const parsed = updateDesigSchema.parse(await req.json());
    const updated = await Designation.findByIdAndUpdate(id, parsed, { new: true });
    if (!updated) throw new NotFoundError('Designation not found');

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'EDIT',
      module: 'DESIGNATION',
      resourceType: 'Designation',
      resourceId: id,
      description: `Updated designation ${updated.title}`,
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('DESIGNATION', 'DELETE');
    await connectDB();
    const { id } = await context.params;
    const deleted = await Designation.findByIdAndDelete(id);
    if (!deleted) throw new NotFoundError('Designation not found');

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'DESIGNATION',
      resourceType: 'Designation',
      resourceId: id,
      description: `Deleted designation ${deleted.title}`,
    });

    return apiSuccess({ message: 'Designation deleted' });
  } catch (error) {
    return handleApiError(error);
  }
}
