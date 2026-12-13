import { NextRequest } from 'next/server';
import { apiCreated, apiPaginated } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Holiday } from '@/models/Holiday';
import '@/models/Branch';
import { recordAuditLog } from '@/services/audit.service';
import { createHolidaySchema } from '@/validations/holiday.validation';

export async function GET(req: NextRequest) {
  try {
    await requirePermission('HOLIDAY', 'VIEW');
    await connectDB();

    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 15)));
    const search = (searchParams.get('search') || '').trim();
    const yearParam = searchParams.get('year');
    const typeParam = searchParams.get('type');

    const filter: Record<string, unknown> = {};
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }
    if (yearParam) filter.year = Number(yearParam);
    if (typeParam) filter.type = typeParam;

    const [items, total] = await Promise.all([
      Holiday.find(filter)
        .populate('branch', 'name code city')
        .sort({ date: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Holiday.countDocuments(filter),
    ]);

    return apiPaginated(items, {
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
    const actor = await requirePermission('HOLIDAY', 'CREATE');
    await connectDB();

    const parsed = createHolidaySchema.parse(await req.json());
    const dateObj = new Date(parsed.date);

    const created = await Holiday.create({
      name: parsed.name,
      date: dateObj,
      year: dateObj.getFullYear(),
      type: parsed.type,
      branch: parsed.branch || undefined,
      description: parsed.description,
      isActive: parsed.isActive,
    });

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'HOLIDAY',
      resourceType: 'Holiday',
      resourceId: created._id.toString(),
      description: `Created holiday ${created.name} on ${dateObj.toISOString().slice(0, 10)}`,
    });

    const populated = await Holiday.findById(created._id)
      .populate('branch', 'name code city')
      .lean();
    return apiCreated(populated);
  } catch (error) {
    return handleApiError(error);
  }
}
