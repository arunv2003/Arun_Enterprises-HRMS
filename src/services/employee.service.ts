import { hashPassword } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import { ConflictError, NotFoundError } from '@/lib/errors';
import { Attendance } from '@/models/Attendance';
import { AuditLog } from '@/models/AuditLog';
import { Branch } from '@/models/Branch';
import { Counter } from '@/models/Counter';
import { Department } from '@/models/Department';
import { Designation } from '@/models/Designation';
import { Employee } from '@/models/Employee';
import { LeaveApplication } from '@/models/LeaveApplication';
import { Role } from '@/models/Role';
import { SalaryStructure } from '@/models/SalaryStructure';
import { Shift } from '@/models/Shift';
import { User } from '@/models/User';
import type {
  CreateEmployeeInput,
  UpdateEmployeeInput,
  UpdateEmployeeSensitiveInput,
} from '@/validations/employee.validation';
import { recordAuditLog } from './audit.service';

export interface ListEmployeesParams {
  page: number;
  limit: number;
  search?: string;
  department?: string;
  branch?: string;
  status?: string;
  employeeId?: string;
}

export async function listEmployees(params: ListEmployeesParams) {
  await connectDB();

  const filter: Record<string, unknown> = {};
  if (params.employeeId) {
    filter._id = params.employeeId;
  }
  if (params.search?.trim()) {
    const q = params.search.trim();
    filter.$or = [
      { firstName: { $regex: q, $options: 'i' } },
      { lastName: { $regex: q, $options: 'i' } },
      { employeeCode: { $regex: q, $options: 'i' } },
      { email: { $regex: q, $options: 'i' } },
    ];
  }
  if (params.department) filter.department = params.department;
  if (params.branch) filter.branch = params.branch;
  if (params.status) filter.employmentStatus = params.status;

  const [items, total] = await Promise.all([
    Employee.find(filter)
      .populate('department', 'name code')
      .populate('designation', 'title code')
      .populate('branch', 'name code city')
      .populate('shift', 'name code startTime endTime')
      .populate('reportingManager', 'firstName lastName employeeCode')
      .sort({ createdAt: -1 })
      .skip((params.page - 1) * params.limit)
      .limit(params.limit)
      .lean(),
    Employee.countDocuments(filter),
  ]);

  return {
    items,
    meta: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function getEmployeeOptions() {
  await connectDB();
  const [departments, designations, branches, shifts, managers, roles, salaryStructures] = await Promise.all([
    Department.find({ isActive: true }).select('name code').sort({ name: 1 }).lean(),
    Designation.find({ isActive: true }).select('title code level').sort({ level: 1, title: 1 }).lean(),
    Branch.find({ isActive: true }).select('name code city').sort({ isHeadOffice: -1, name: 1 }).lean(),
    Shift.find({ isActive: true }).select('name code startTime endTime').sort({ name: 1 }).lean(),
    Employee.find({ employmentStatus: { $in: ['ACTIVE', 'PROBATION'] } })
      .select('firstName lastName employeeCode')
      .sort({ firstName: 1 })
      .lean(),
    Role.find({ isActive: true, isSuperAdmin: false }).select('name code').sort({ name: 1 }).lean(),
    SalaryStructure.find({ isActive: true })
      .select('name code basicPercent hraPercent allowancesPercent')
      .sort({ name: 1 })
      .lean(),
  ]);

  return { departments, designations, branches, shifts, managers, roles, salaryStructures };
}

const EMPLOYEE_CODE_COUNTER_ID = 'employeeCode';
const CANONICAL_EMPLOYEE_CODE_RE = /^EMP(\d{4,})$/;

export function formatEmployeeCode(seq: number): string {
  return `EMP${String(seq).padStart(4, '0')}`;
}

async function getMaxExistingEmployeeSeq(): Promise<number> {
  const existing = await Employee.find({
    employeeCode: { $regex: /^EMP-?\d+$/i },
  })
    .select('employeeCode')
    .lean();

  let maxSeq = 0;
  for (const emp of existing) {
    const match = emp.employeeCode?.match(/^EMP-?(\d+)$/i);
    if (match?.[1]) {
      const num = Number.parseInt(match[1], 10);
      if (!Number.isNaN(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }
  return maxSeq;
}

export async function generateNextEmployeeCode(): Promise<string> {
  await connectDB();

  const existingCounter = await Counter.findById(EMPLOYEE_CODE_COUNTER_ID).lean();
  if (!existingCounter) {
    const maxSeq = await getMaxExistingEmployeeSeq();
    await Counter.findOneAndUpdate(
      { _id: EMPLOYEE_CODE_COUNTER_ID },
      { $setOnInsert: { seq: maxSeq } },
      { upsert: true, new: true }
    );
  }

  for (let attempt = 0; attempt < 50; attempt += 1) {
    const updated = await Counter.findOneAndUpdate(
      { _id: EMPLOYEE_CODE_COUNTER_ID },
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    const candidate = formatEmployeeCode(updated.seq);
    const exists = await Employee.exists({ employeeCode: candidate });
    if (!exists) {
      return candidate;
    }
  }

  throw new Error('Unable to generate a unique employee code');
}

export async function backfillEmployeeCodes(): Promise<{
  total: number;
  updated: number;
}> {
  await connectDB();

  const employees = await Employee.find({})
    .sort({ createdAt: 1, _id: 1 })
    .select('_id employeeCode')
    .lean();

  const usedCodes = new Set<string>();
  const needsAssignment: Array<{ _id: unknown; currentCode?: string }> = [];

  for (const emp of employees) {
    const code = emp.employeeCode?.trim().toUpperCase();
    if (code && CANONICAL_EMPLOYEE_CODE_RE.test(code) && !usedCodes.has(code)) {
      usedCodes.add(code);
    } else {
      needsAssignment.push({ _id: emp._id, currentCode: code });
    }
  }

  let nextSeq = 1;
  let updatedCount = 0;

  for (const item of needsAssignment) {
    let candidate = formatEmployeeCode(nextSeq);
    while (usedCodes.has(candidate)) {
      nextSeq += 1;
      candidate = formatEmployeeCode(nextSeq);
    }
    usedCodes.add(candidate);
    nextSeq += 1;

    await Employee.updateOne(
      { _id: item._id },
      { $set: { employeeCode: candidate } }
    );
    updatedCount += 1;
  }

  let maxSeq = 0;
  for (const code of usedCodes) {
    const match = code.match(CANONICAL_EMPLOYEE_CODE_RE);
    if (match?.[1]) {
      const n = Number.parseInt(match[1], 10);
      if (n > maxSeq) maxSeq = n;
    }
  }

  await Counter.findOneAndUpdate(
    { _id: EMPLOYEE_CODE_COUNTER_ID },
    { $set: { seq: maxSeq } },
    { upsert: true }
  );

  return { total: employees.length, updated: updatedCount };
}

export async function createEmployee(
  input: CreateEmployeeInput,
  actor: { id: string; email: string; roleCode: string }
) {
  await connectDB();

  const employeeCode = input.employeeCode?.trim()
    ? input.employeeCode.trim().toUpperCase()
    : await generateNextEmployeeCode();

  const existing = await Employee.findOne({
    $or: [{ employeeCode }, { email: input.email }],
  });
  if (existing) {
    throw new ConflictError(
      'An employee with this code or email already exists'
    );
  }

  const {
    employeeCode: _ignoredCode,
    createUserAccount,
    userPassword,
    roleId,
    department,
    designation,
    branch,
    shift,
    reportingManager,
    dateOfBirth,
    joiningDate,
    salaryInfo,
    bankInfo,
    ...rest
  } = input;

  const hasSalaryInfo =
    salaryInfo &&
    (salaryInfo.ctc !== undefined ||
      salaryInfo.basicSalary !== undefined ||
      salaryInfo.hra !== undefined ||
      salaryInfo.allowances !== undefined ||
      Boolean(salaryInfo.salaryStructure));

  const hasBankInfo =
    bankInfo &&
    Object.values(bankInfo).some((v) => typeof v === 'string' && v.trim().length > 0);

  const employee = await Employee.create({
    ...rest,
    employeeCode,
    department: department || undefined,
    designation: designation || undefined,
    branch: branch || undefined,
    shift: shift || undefined,
    reportingManager: reportingManager || undefined,
    dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
    joiningDate: new Date(joiningDate),
    ...(hasSalaryInfo
      ? {
          salaryInfo: {
            ctc: salaryInfo.ctc,
            basicSalary: salaryInfo.basicSalary,
            hra: salaryInfo.hra,
            allowances: salaryInfo.allowances,
            salaryStructure: salaryInfo.salaryStructure || undefined,
          },
        }
      : {}),
    ...(hasBankInfo
      ? {
          bankInfo: {
            accountHolderName: bankInfo.accountHolderName || undefined,
            bankName: bankInfo.bankName || undefined,
            accountNumber: bankInfo.accountNumber || undefined,
            ifscCode: bankInfo.ifscCode ? bankInfo.ifscCode.toUpperCase() : undefined,
            branchName: bankInfo.branchName || undefined,
            panNumber: bankInfo.panNumber ? bankInfo.panNumber.toUpperCase() : undefined,
            uanNumber: bankInfo.uanNumber || undefined,
            esicNumber: bankInfo.esicNumber || undefined,
          },
        }
      : {}),
  });

  if (createUserAccount && userPassword) {
    const existingUser = await User.findOne({ email: input.email });
    if (!existingUser) {
      let targetRole = roleId
        ? await Role.findById(roleId)
        : await Role.findOne({ code: 'EMPLOYEE' });
      if (!targetRole) {
        targetRole = await Role.findOne({ code: 'EMPLOYEE' });
      }
      if (targetRole && !targetRole.isSuperAdmin) {
        const passwordHash = await hashPassword(userPassword);
        const user = await User.create({
          email: input.email,
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          role: targetRole._id,
          employee: employee._id,
          isActive: true,
        });
        employee.user = user._id;
        await employee.save();
      }
    }
  }

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'CREATE',
    module: 'EMPLOYEE',
    resourceType: 'Employee',
    resourceId: employee._id.toString(),
    description: `Created employee ${employee.firstName} ${employee.lastName} (${employee.employeeCode})`,
  });

  return Employee.findById(employee._id)
    .populate('department', 'name code')
    .populate('designation', 'title code')
    .populate('branch', 'name code city')
    .populate('reportingManager', 'firstName lastName employeeCode')
    .lean();
}

export async function getEmployeeProfile(id: string) {
  await connectDB();

  const employee = await Employee.findById(id)
    .populate('department', 'name code')
    .populate('designation', 'title code level')
    .populate('branch', 'name code city state')
    .populate('reportingManager', 'firstName lastName employeeCode email')
    .lean();

  if (!employee) {
    throw new NotFoundError('Employee not found');
  }

  const [attendance, leaves, activityLogs] = await Promise.all([
    Attendance.find({ employee: employee._id })
      .sort({ date: -1 })
      .limit(30)
      .lean(),
    LeaveApplication.find({ employee: employee._id })
      .sort({ startDate: -1 })
      .limit(20)
      .lean(),
    AuditLog.find({ resourceId: employee._id.toString() })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
  ]);

  return {
    employee,
    attendance,
    leaves,
    activityLogs,
  };
}

export async function updateEmployee(
  id: string,
  input: UpdateEmployeeInput,
  actor: { id: string; email: string; roleCode: string }
) {
  await connectDB();

  const existing = await Employee.findById(id);
  if (!existing) throw new NotFoundError('Employee not found');

  const updateData: Record<string, unknown> = { ...input };
  delete updateData.createUserAccount;
  delete updateData.userPassword;
  delete updateData.roleId;

  if (input.department === '') updateData.department = undefined;
  if (input.designation === '') updateData.designation = undefined;
  if (input.branch === '') updateData.branch = undefined;
  if (input.shift === '') updateData.shift = undefined;
  if (input.reportingManager === '') updateData.reportingManager = undefined;
  if (input.dateOfBirth) updateData.dateOfBirth = new Date(input.dateOfBirth);
  if (input.joiningDate) updateData.joiningDate = new Date(input.joiningDate);
  if (input.salaryInfo) {
    updateData.salaryInfo = {
      ctc: input.salaryInfo.ctc,
      basicSalary: input.salaryInfo.basicSalary,
      hra: input.salaryInfo.hra,
      allowances: input.salaryInfo.allowances,
      salaryStructure: input.salaryInfo.salaryStructure || undefined,
    };
  }
  if (input.bankInfo) {
    updateData.bankInfo = {
      accountHolderName: input.bankInfo.accountHolderName || undefined,
      bankName: input.bankInfo.bankName || undefined,
      accountNumber: input.bankInfo.accountNumber || undefined,
      ifscCode: input.bankInfo.ifscCode ? input.bankInfo.ifscCode.toUpperCase() : undefined,
      branchName: input.bankInfo.branchName || undefined,
      panNumber: input.bankInfo.panNumber ? input.bankInfo.panNumber.toUpperCase() : undefined,
      uanNumber: input.bankInfo.uanNumber || undefined,
      esicNumber: input.bankInfo.esicNumber || undefined,
    };
  }

  const updated = await Employee.findByIdAndUpdate(id, updateData, { new: true })
    .populate('department', 'name code')
    .populate('designation', 'title code')
    .populate('branch', 'name code city')
    .populate('shift', 'name code startTime endTime')
    .populate('reportingManager', 'firstName lastName employeeCode')
    .lean();

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'EDIT',
    module: 'EMPLOYEE',
    resourceType: 'Employee',
    resourceId: id,
    description: `Updated employee ${existing.firstName} ${existing.lastName} (${existing.employeeCode})`,
  });

  return updated;
}

export async function deleteEmployee(
  id: string,
  actor: { id: string; email: string; roleCode: string }
) {
  await connectDB();
  const employee = await Employee.findById(id);
  if (!employee) throw new NotFoundError('Employee not found');

  await employee.deleteOne();

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'DELETE',
    module: 'EMPLOYEE',
    resourceType: 'Employee',
    resourceId: id,
    description: `Deleted employee ${employee.firstName} ${employee.lastName} (${employee.employeeCode})`,
  });
}

export async function getEmployeeSensitiveInfo(id: string) {
  await connectDB();
  const emp = await Employee.findById(id)
    .select('+salaryInfo +bankInfo')
    .lean();
  if (!emp) throw new NotFoundError('Employee not found');
  return {
    salaryInfo: emp.salaryInfo ?? {},
    bankInfo: emp.bankInfo ?? {},
  };
}

export async function updateEmployeeSensitiveInfo(
  id: string,
  input: UpdateEmployeeSensitiveInput,
  actor: { id: string; email: string; roleCode: string }
) {
  await connectDB();
  const emp = await Employee.findById(id).select('+salaryInfo +bankInfo');
  if (!emp) throw new NotFoundError('Employee not found');

  if (input.salaryInfo) {
    emp.salaryInfo = { ...emp.salaryInfo, ...input.salaryInfo };
  }
  if (input.bankInfo) {
    emp.bankInfo = { ...emp.bankInfo, ...input.bankInfo };
  }
  await emp.save();

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'EDIT',
    module: 'EMPLOYEE',
    resourceType: 'Employee',
    resourceId: id,
    description: `Updated salary/bank details for ${emp.employeeCode}`,
  });

  return {
    salaryInfo: emp.salaryInfo ?? {},
    bankInfo: emp.bankInfo ?? {},
  };
}
