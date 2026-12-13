import { NextRequest } from 'next/server';
import { z } from 'zod';
import { hashPassword } from '@/lib/auth';
import { apiCreated, apiPaginated } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { ConflictError, ForbiddenError, handleApiError, NotFoundError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Role } from '@/models/Role';
import { User } from '@/models/User';
import { recordAuditLog } from '@/services/audit.service';

const createUserSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8),
  roleId: z.string().min(1),
  isActive: z.boolean().optional().default(true),
});

export async function GET(req: NextRequest) {
  try {
    await requirePermission('USER', 'VIEW');
    await connectDB();

    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 15)));
    const search = (searchParams.get('search') || '').trim();
    const roleId = (searchParams.get('roleId') || '').trim();
    const status = (searchParams.get('status') || '').trim();

    const filter: Record<string, unknown> = {};
    if (roleId) filter.role = roleId;
    if (status === 'ACTIVE') filter.isActive = true;
    else if (status === 'INACTIVE') filter.isActive = false;
    if (search) {
      filter.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .populate('role', 'name code isSuperAdmin')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    return apiPaginated(users, {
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
    const actor = await requirePermission('USER', 'CREATE');
    await connectDB();

    const body = await req.json();
    const parsed = createUserSchema.parse(body);

    const [existing, role] = await Promise.all([
      User.findOne({ email: parsed.email }),
      Role.findById(parsed.roleId),
    ]);

    if (existing) throw new ConflictError('A user with this email already exists');
    if (!role || !role.isActive) throw new NotFoundError('Selected role not found');
    if (role.isSuperAdmin && !actor.isSuperAdmin) {
      throw new ForbiddenError('Only a Super Admin can create a Super Admin user');
    }

    const passwordHash = await hashPassword(parsed.password);
    const created = await User.create({
      firstName: parsed.firstName,
      lastName: parsed.lastName,
      email: parsed.email,
      passwordHash,
      role: role._id,
      isActive: parsed.isActive,
    });

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'USER',
      resourceType: 'User',
      resourceId: created._id.toString(),
      description: `Created user ${created.email} with role ${role.name}`,
    });

    const populated = await User.findById(created._id)
      .populate('role', 'name code isSuperAdmin')
      .lean();
    return apiCreated(populated);
  } catch (error) {
    return handleApiError(error);
  }
}
