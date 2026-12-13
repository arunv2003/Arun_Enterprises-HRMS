import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { z } from 'zod';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import {
  ConflictError,
  handleApiError,
  NotFoundError,
  ValidationError,
} from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';
import { Candidate } from '@/models/Candidate';
import { Employee } from '@/models/Employee';
import { JobOpening } from '@/models/JobOpening';
import { recordAuditLog } from '@/services/audit.service';
import { generateNextEmployeeCode } from '@/services/employee.service';

const hireSchema = z.object({
  offeredCtc: z.coerce.number().min(0).optional(),
  joiningDate: z.string().trim().optional(),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const actor = await requirePermission('RECRUITMENT', 'EDIT');
    await connectDB();

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid candidate ID');
    }

    const candidate = await Candidate.findById(id);
    if (!candidate) {
      throw new NotFoundError('Candidate not found');
    }
    if (candidate.hiredEmployee) {
      throw new ConflictError('Candidate has already been hired and onboarded as an employee');
    }

    const parsed = hireSchema.parse(await req.json().catch(() => ({})));
    const job = await JobOpening.findById(candidate.jobOpening).lean();

    const existingEmp = await Employee.findOne({
      email: candidate.email.toLowerCase(),
    }).lean();
    if (existingEmp) {
      throw new ConflictError(
        `An employee with email "${candidate.email}" already exists (${existingEmp.employeeCode})`
      );
    }

    const employeeCode = await generateNextEmployeeCode();
    const ctc = parsed.offeredCtc ?? candidate.offeredCtc ?? candidate.expectedCtc;
    const joiningDate = parsed.joiningDate
      ? new Date(parsed.joiningDate)
      : candidate.offerJoiningDate ?? new Date();

    const employee = await Employee.create({
      employeeCode,
      firstName: candidate.firstName,
      lastName: candidate.lastName,
      email: candidate.email.toLowerCase(),
      mobileNumber: candidate.phone,
      department: job?.department || undefined,
      designation: job?.designation || undefined,
      branch: job?.branch || undefined,
      employmentType: job?.employmentType ?? 'FULL_TIME',
      employmentStatus: 'ACTIVE',
      joiningDate,
      ...(ctc !== undefined ? { salaryInfo: { ctc } } : {}),
    });

    candidate.stage = 'HIRED';
    candidate.hiredEmployee = employee._id;
    if (ctc !== undefined) candidate.offeredCtc = ctc;
    candidate.offerJoiningDate = joiningDate;
    await candidate.save();

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'APPROVE',
      module: 'RECRUITMENT',
      resourceType: 'Candidate',
      resourceId: candidate._id.toString(),
      description: `Hired candidate ${candidate.firstName} ${candidate.lastName} as Employee ${employee.employeeCode}`,
    });

    return apiSuccess({
      candidate: candidate.toObject(),
      employee: {
        _id: employee._id.toString(),
        employeeCode: employee.employeeCode,
        firstName: employee.firstName,
        lastName: employee.lastName,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
