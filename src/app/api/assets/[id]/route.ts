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
import { Asset } from '@/models/Asset';
import { recordAuditLog } from '@/services/audit.service';
import {
  assetActionSchema,
  updateAssetSchema,
} from '@/validations/asset.validation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('ASSET', 'VIEW');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid asset ID');
    }

    const asset = await Asset.findById(id);
    if (!asset) throw new NotFoundError('Asset not found');

    const body = await req.json();
    const can = (act: string) =>
      actor.isSuperAdmin || checkPermissionInMap(actor.permissions, 'ASSET', act);

    if (typeof body.action === 'string') {
      if (!can('ASSIGN') && !can('EDIT') && !can('MANAGE')) {
        throw new ForbiddenError('Missing permission to update asset allocation');
      }
      const parsedAction = assetActionSchema.parse(body);

      if (parsedAction.action === 'ASSIGN') {
        if (
          !parsedAction.employeeId ||
          !mongoose.Types.ObjectId.isValid(parsedAction.employeeId)
        ) {
          throw new ValidationError('Valid employeeId is required to assign asset');
        }
        if (asset.status === 'RETIRED') {
          throw new ValidationError('Retired assets cannot be assigned');
        }
        asset.assignedTo = new mongoose.Types.ObjectId(parsedAction.employeeId);
        asset.assignedAt = new Date();
        asset.status = 'ASSIGNED';
        asset.history.push({
          action: 'ASSIGNED',
          employee: asset.assignedTo,
          date: new Date(),
          notes: parsedAction.notes || 'Assigned to employee',
          actor: new mongoose.Types.ObjectId(actor.id),
        });
      } else if (parsedAction.action === 'RETURN') {
        const prevEmp = asset.assignedTo;
        asset.assignedTo = undefined;
        asset.assignedAt = undefined;
        asset.status = 'AVAILABLE';
        if (parsedAction.condition) asset.condition = parsedAction.condition;
        asset.history.push({
          action: 'RETURNED',
          employee: prevEmp,
          date: new Date(),
          notes: parsedAction.notes || 'Returned to inventory',
          actor: new mongoose.Types.ObjectId(actor.id),
        });
      } else if (parsedAction.action === 'MAINTENANCE') {
        const prevEmp = asset.assignedTo;
        asset.assignedTo = undefined;
        asset.assignedAt = undefined;
        asset.status = 'MAINTENANCE';
        if (parsedAction.condition) asset.condition = parsedAction.condition;
        asset.history.push({
          action: 'MAINTENANCE',
          employee: prevEmp,
          date: new Date(),
          notes: parsedAction.notes || 'Sent for maintenance',
          actor: new mongoose.Types.ObjectId(actor.id),
        });
      } else if (parsedAction.action === 'MAKE_AVAILABLE') {
        asset.status = 'AVAILABLE';
        if (parsedAction.condition) asset.condition = parsedAction.condition;
        asset.history.push({
          action: 'RETURNED',
          date: new Date(),
          notes: parsedAction.notes || 'Marked available after maintenance',
          actor: new mongoose.Types.ObjectId(actor.id),
        });
      } else if (parsedAction.action === 'RETIRE') {
        const prevEmp = asset.assignedTo;
        asset.assignedTo = undefined;
        asset.assignedAt = undefined;
        asset.status = 'RETIRED';
        asset.history.push({
          action: 'RETIRED',
          employee: prevEmp,
          date: new Date(),
          notes: parsedAction.notes || 'Asset retired',
          actor: new mongoose.Types.ObjectId(actor.id),
        });
      }

      await asset.save();

      await recordAuditLog({
        actorUserId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.roleCode,
        action: 'UPDATE',
        module: 'ASSET',
        resourceType: 'Asset',
        resourceId: asset._id.toString(),
        description: `Asset ${asset.assetTag} action: ${parsedAction.action}`,
      });

      return apiSuccess(asset.toObject());
    }

    if (!can('EDIT') && !can('MANAGE')) {
      throw new ForbiddenError('Missing permission: ASSET:EDIT');
    }

    const parsed = updateAssetSchema.parse(body);
    Object.assign(asset, {
      ...parsed,
      branch: parsed.branch !== undefined ? parsed.branch || undefined : asset.branch,
      purchaseDate:
        parsed.purchaseDate !== undefined
          ? parsed.purchaseDate
            ? new Date(parsed.purchaseDate)
            : undefined
          : asset.purchaseDate,
      warrantyExpiry:
        parsed.warrantyExpiry !== undefined
          ? parsed.warrantyExpiry
            ? new Date(parsed.warrantyExpiry)
            : undefined
          : asset.warrantyExpiry,
    });

    await asset.save();

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'UPDATE',
      module: 'ASSET',
      resourceType: 'Asset',
      resourceId: asset._id.toString(),
      description: `Updated asset ${asset.name} (${asset.assetTag})`,
    });

    return apiSuccess(asset.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('ASSET', 'DELETE');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid asset ID');
    }

    const deleted = await Asset.findByIdAndDelete(id).lean();
    if (!deleted) throw new NotFoundError('Asset not found');

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'DELETE',
      module: 'ASSET',
      resourceType: 'Asset',
      resourceId: id,
      description: `Deleted asset ${deleted.name} (${deleted.assetTag})`,
    });

    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
