import { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiCreated, apiPaginated } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Department } from '@/models/Department';
import { recordAuditLog } from '@/services/audit.service';

const deptSchema = z.object({
  name: z.string().trim().min(2),
  code: z.string().trim().min(2).transform((v) => v.toUpperCase()),
  description: z.string().trim().optional(),
  isActive: z.boolean().optional().default(true),
});

export async function GET(req: NextRequest) {
  try {
    await requirePermission('DEPARTMENT', 'VIEW');
    await connectDB();

    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 15)));
    const search = (searchParams.get('search') || '').trim();

    const filter: Record<string, unknown> = {};
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
      ];
    }

    const [list, total] = await Promise.all([
      Department.find(filter)
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Department.countDocuments(filter),
    ]);

    return apiPaginated(list, {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('DEPARTMENT', 'CREATE');
    await connectDB();
    const parsed = deptSchema.parse(await req.json());
    const created = await Department.create(parsed);

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'DEPARTMENT',
      resourceType: 'Department',
      resourceId: created._id.toString(),
      description: `Created department ${created.name} (${created.code})`,
    });

    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
