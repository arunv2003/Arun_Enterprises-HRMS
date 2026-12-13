import { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiCreated, apiPaginated } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Branch } from '@/models/Branch';
import { recordAuditLog } from '@/services/audit.service';

const branchSchema = z.object({
  name: z.string().trim().min(2),
  code: z.string().trim().min(2).transform((v) => v.toUpperCase()),
  address: z.string().trim().min(2),
  city: z.string().trim().min(2),
  state: z.string().trim().min(2),
  country: z.string().trim().default('India'),
  postalCode: z.string().trim().min(3),
  phone: z.string().trim().optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  radius: z
    .number()
    .min(10, 'Radius must be at least 10 meters')
    .max(50000, 'Radius must be at most 50,000 meters')
    .default(100),
  isHeadOffice: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
});

export async function GET(req: NextRequest) {
  try {
    await requirePermission('BRANCH', 'VIEW');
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
        { city: { $regex: search, $options: 'i' } },
      ];
    }

    const [list, total] = await Promise.all([
      Branch.find(filter)
        .sort({ isHeadOffice: -1, name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Branch.countDocuments(filter),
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
    const actor = await requirePermission('BRANCH', 'CREATE');
    await connectDB();
    const parsed = branchSchema.parse(await req.json());
    const created = await Branch.create(parsed);

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'BRANCH',
      resourceType: 'Branch',
      resourceId: created._id.toString(),
      description: `Created branch ${created.name} (${created.code})`,
    });

    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
