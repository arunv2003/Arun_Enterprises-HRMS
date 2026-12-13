import { NextRequest } from 'next/server';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { ConflictError, handleApiError } from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import { Branch } from '@/models/Branch';
import { Candidate } from '@/models/Candidate';
import { Department } from '@/models/Department';
import { Designation } from '@/models/Designation';
import { Employee } from '@/models/Employee';
import { JobOpening } from '@/models/JobOpening';
import { recordAuditLog } from '@/services/audit.service';
import { createJobSchema } from '@/validations/recruitment.validation';

export async function GET(req: NextRequest) {
  try {
    const actor = await requirePermission('RECRUITMENT', 'VIEW');
    await connectDB();

    const { searchParams } = req.nextUrl;
    const status = searchParams.get('status')?.trim() || '';
    const department = searchParams.get('department')?.trim() || '';
    const search = searchParams.get('search')?.trim() || '';

    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    if (department) filter.department = department;
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
      ];
    }

    const [
      items,
      candidateCounts,
      departments,
      designations,
      branches,
      employees,
    ] = await Promise.all([
      JobOpening.find(filter)
        .populate('department', 'name code')
        .populate('designation', 'title code')
        .populate('branch', 'name code city')
        .populate('hiringManager', 'firstName lastName employeeCode')
        .sort({ createdAt: -1 })
        .lean(),
      Candidate.aggregate([
        {
          $group: {
            _id: { jobOpening: '$jobOpening', stage: '$stage' },
            count: { $sum: 1 },
          },
        },
      ]),
      Department.find({ isActive: true }).select('name code').sort({ name: 1 }).lean(),
      Designation.find({ isActive: true }).select('title code').sort({ title: 1 }).lean(),
      Branch.find({ isActive: true }).select('name code city').sort({ name: 1 }).lean(),
      Employee.find({ employmentStatus: { $in: ['ACTIVE', 'PROBATION'] } })
        .select('firstName lastName employeeCode')
        .sort({ firstName: 1 })
        .lean(),
    ]);

    const countByJob = new Map<string, { total: number; hired: number; active: number }>();
    for (const row of candidateCounts) {
      const jobId = row._id?.jobOpening?.toString();
      const stage = row._id?.stage;
      if (!jobId) continue;
      const entry = countByJob.get(jobId) ?? { total: 0, hired: 0, active: 0 };
      entry.total += row.count ?? 0;
      if (stage === 'HIRED') entry.hired += row.count ?? 0;
      if (stage !== 'REJECTED' && stage !== 'HIRED') entry.active += row.count ?? 0;
      countByJob.set(jobId, entry);
    }

    const enriched = items.map((job) => ({
      ...job,
      candidateStats: countByJob.get(job._id.toString()) ?? {
        total: 0,
        hired: 0,
        active: 0,
      },
    }));

    const can = (act: string) =>
      actor.isSuperAdmin || checkPermissionInMap(actor.permissions, 'RECRUITMENT', act);

    return apiSuccess({
      items: enriched,
      options: { departments, designations, branches, employees },
      capabilities: {
        canCreate: can('CREATE'),
        canEdit: can('EDIT') || can('MANAGE'),
        canDelete: can('DELETE') || can('MANAGE'),
        canApprove: can('APPROVE') || can('MANAGE'),
        canExport: can('EXPORT'),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('RECRUITMENT', 'CREATE');
    await connectDB();

    const parsed = createJobSchema.parse(await req.json());
    const code = parsed.code.toUpperCase();
    const existing = await JobOpening.findOne({ code }).lean();
    if (existing) {
      throw new ConflictError(`Job code "${code}" already exists`);
    }

    const created = await JobOpening.create({
      ...parsed,
      code,
      department: parsed.department || undefined,
      designation: parsed.designation || undefined,
      branch: parsed.branch || undefined,
      hiringManager: parsed.hiringManager || undefined,
      closingDate: parsed.closingDate ? new Date(parsed.closingDate) : undefined,
      createdBy: actor.id,
    });

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'RECRUITMENT',
      resourceType: 'JobOpening',
      resourceId: created._id.toString(),
      description: `Created job opening ${created.title} (${created.code})`,
    });

    return apiCreated(created.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}
