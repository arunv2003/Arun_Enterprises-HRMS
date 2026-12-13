import { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError, NotFoundError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Branch } from '@/models/Branch';
import { recordAuditLog } from '@/services/audit.service';

const updateBranchSchema = z.object({
  name: z.string().trim().min(2).optional(),
  address: z.string().trim().min(2).optional(),
  city: z.string().trim().min(2).optional(),
  state: z.string().trim().min(2).optional(),
  postalCode: z.string().trim().min(3).optional(),
  phone: z.string().trim().optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  radius: z
    .number()
    .min(10, 'Radius must be at least 10 meters')
    .max(50000, 'Radius must be at most 50,000 meters')
    .optional(),
  isHeadOffice: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('BRANCH', 'EDIT');
    await connectDB();
    const { id } = await context.params;
    const parsed = updateBranchSchema.parse(await req.json());
    const updated = await Branch.findByIdAndUpdate(id, parsed, { new: true });
    if (!updated) throw new NotFoundError('Branch not found');

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'EDIT',
      module: 'BRANCH',
      resourceType: 'Branch',
      resourceId: id,
      description: `Updated branch ${updated.name}`,
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('BRANCH', 'DELETE');
    await connectDB();
    const { id } = await context.params;
    const deleted = await Branch.findByIdAndDelete(id);
    if (!deleted) throw new NotFoundError('Branch not found');

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'BRANCH',
      resourceType: 'Branch',
      resourceId: id,
      description: `Deleted branch ${deleted.name}`,
    });

    return apiSuccess({ message: 'Branch deleted' });
  } catch (error) {
    return handleApiError(error);
  }
}
