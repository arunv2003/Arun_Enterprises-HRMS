import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { apiCreated, apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import {
  ConflictError,
  handleApiError,
  NotFoundError,
  ValidationError,
} from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Candidate } from '@/models/Candidate';
import '@/models/Department';
import '@/models/Employee';
import { JobOpening } from '@/models/JobOpening';
import { recordAuditLog } from '@/services/audit.service';
import { createCandidateSchema } from '@/validations/recruitment.validation';

export async function GET(req: NextRequest) {
  try {
    await requirePermission('RECRUITMENT', 'VIEW');
    await connectDB();

    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 20)));
    const jobOpening = searchParams.get('jobOpening')?.trim() || '';
    const stage = searchParams.get('stage')?.trim() || '';
    const source = searchParams.get('source')?.trim() || '';
    const interviewsOnly = searchParams.get('interviewsOnly') === '1';
    const search = searchParams.get('search')?.trim() || '';

    if (jobOpening && !mongoose.Types.ObjectId.isValid(jobOpening)) {
      throw new ValidationError('Invalid jobOpening ID');
    }

    const filter: Record<string, unknown> = {};
    if (jobOpening) filter.jobOpening = new mongoose.Types.ObjectId(jobOpening);
    if (stage) filter.stage = stage;
    if (source) filter.source = source;
    if (interviewsOnly) {
      filter.interviewDate = { $ne: null };
      filter.stage = { $nin: ['HIRED', 'REJECTED'] };
    }
    if (search) {
      filter.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { currentCompany: { $regex: search, $options: 'i' } },
      ];
    }

    const [items, total, stageAgg, scheduledInterviewCount] = await Promise.all([
      Candidate.find(filter)
        .populate({
          path: 'jobOpening',
          select: 'title code status department',
          populate: { path: 'department', select: 'name' },
        })
        .populate('interviewer', 'firstName lastName employeeCode')
        .sort(interviewsOnly ? { interviewDate: 1 } : { createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Candidate.countDocuments(filter),
      Candidate.aggregate([
        { $group: { _id: '$stage', count: { $sum: 1 } } },
      ]),
      Candidate.countDocuments({
        $or: [
          { stage: 'INTERVIEW' },
          { interviewDate: { $ne: null }, stage: { $nin: ['HIRED', 'REJECTED'] } },
        ],
      }),
    ]);

    const stageCounts: Record<string, number> = {
      APPLIED: 0,
      SCREENING: 0,
      INTERVIEW: 0,
      OFFERED: 0,
      HIRED: 0,
      REJECTED: 0,
    };
    for (const row of stageAgg) {
      if (row._id) stageCounts[row._id] = row.count ?? 0;
    }

    return apiSuccess({
      items,
      stageCounts,
      scheduledInterviewCount,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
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

    const parsed = createCandidateSchema.parse(await req.json());
    if (!mongoose.Types.ObjectId.isValid(parsed.jobOpening)) {
      throw new ValidationError('Invalid job opening ID');
    }

    const job = await JobOpening.findById(parsed.jobOpening).lean();
    if (!job) {
      throw new NotFoundError('Job opening not found');
    }

    const email = parsed.email.toLowerCase();
    const dup = await Candidate.findOne({
      jobOpening: parsed.jobOpening,
      email,
    }).lean();
    if (dup) {
      throw new ConflictError(
        `Candidate with email "${email}" already applied for this job opening`
      );
    }

    const created = await Candidate.create({
      ...parsed,
      email,
      currentCompany: parsed.currentCompany || undefined,
      resumeUrl: parsed.resumeUrl || undefined,
      notes: parsed.notes || undefined,
      createdBy: actor.id,
    });

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'RECRUITMENT',
      resourceType: 'Candidate',
      resourceId: created._id.toString(),
      description: `Added candidate ${created.firstName} ${created.lastName} for ${job.title}`,
    });

    return apiCreated(created.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}
