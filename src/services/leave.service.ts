import { connectDB } from '@/lib/db';
import { ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors';
import { checkPermissionInMap, type SessionUser } from '@/lib/rbac';
import { CompanySetting } from '@/models/CompanySetting';
import { Employee } from '@/models/Employee';
import { LeaveApplication } from '@/models/LeaveApplication';
import { LeaveType } from '@/models/LeaveType';
import { User } from '@/models/User';
import { recordAuditLog } from '@/services/audit.service';
import type { ApplyLeaveInput, LeaveActionInput } from '@/validations/leave.validation';

const DEFAULT_LEAVE_TYPES = [
  {
    name: 'Casual Leave',
    code: 'CL',
    description: 'For personal errands, short breaks, or unforeseen situations',
    daysPerYear: 12,
    isPaid: true,
    allowHalfDay: true,
    isActive: true,
  },
  {
    name: 'Sick Leave',
    code: 'SL',
    description: 'For medical recovery, doctor visits, or health-related absence',
    daysPerYear: 10,
    isPaid: true,
    allowHalfDay: true,
    isActive: true,
  },
  {
    name: 'Earned Leave',
    code: 'EL',
    description: 'Planned annual vacation or privilege leave',
    daysPerYear: 15,
    isPaid: true,
    allowHalfDay: false,
    isActive: true,
  },
  {
    name: 'Loss of Pay',
    code: 'LWP',
    description: 'Unpaid leave when paid leave balances are exhausted',
    daysPerYear: 0,
    isPaid: false,
    allowHalfDay: true,
    isActive: true,
  },
];

export interface LeavePolicyInput {
  casualLeaveDays?: number;
  sickLeaveDays?: number;
  earnedLeaveDays?: number;
  lossOfPayDays?: number;
}

function buildLeaveTypeDefinitions(policy?: LeavePolicyInput) {
  const daysByCode: Record<string, number | undefined> = {
    CL: policy?.casualLeaveDays,
    SL: policy?.sickLeaveDays,
    EL: policy?.earnedLeaveDays,
    LWP: policy?.lossOfPayDays,
  };
  return DEFAULT_LEAVE_TYPES.map((def) => ({
    ...def,
    daysPerYear: daysByCode[def.code] ?? def.daysPerYear,
  }));
}

export async function syncLeaveTypesFromCompanyPolicy(policy?: LeavePolicyInput) {
  await connectDB();
  const defs = buildLeaveTypeDefinitions(policy);
  await LeaveType.bulkWrite(
    defs.map((def) => ({
      updateOne: {
        filter: { code: def.code },
        update: {
          $set: { daysPerYear: def.daysPerYear },
          $setOnInsert: {
            name: def.name,
            code: def.code,
            description: def.description,
            isPaid: def.isPaid,
            allowHalfDay: def.allowHalfDay,
            isActive: def.isActive,
          },
        },
        upsert: true,
      },
    }))
  );
}

function getPolicyDaysForCode(
  code: string,
  policy?: LeavePolicyInput | null
): number | undefined {
  if (!policy) return undefined;
  switch (code.toUpperCase()) {
    case 'CL':
      return policy.casualLeaveDays;
    case 'SL':
      return policy.sickLeaveDays;
    case 'EL':
      return policy.earnedLeaveDays;
    case 'LWP':
      return policy.lossOfPayDays;
    default:
      return undefined;
  }
}

export async function ensureDefaultLeaveTypes() {
  await connectDB();
  const [count, setting] = await Promise.all([
    LeaveType.countDocuments(),
    CompanySetting.findOne().select('leavePolicy').lean(),
  ]);
  if (count === 0) {
    await LeaveType.insertMany(buildLeaveTypeDefinitions(setting?.leavePolicy));
  }
  const leaveTypes = await LeaveType.find({ isActive: true }).sort({ name: 1 }).lean();
  if (!setting?.leavePolicy) return leaveTypes;
  return leaveTypes.map((lt) => {
    const policyDays = getPolicyDaysForCode(lt.code, setting.leavePolicy);
    return typeof policyDays === 'number' ? { ...lt, daysPerYear: policyDays } : lt;
  });
}

export async function resolveEmployeeIdForActor(actor: {
  id: string;
  email: string;
  employeeId?: string;
}): Promise<string | undefined> {
  if (actor.employeeId) return actor.employeeId;

  const user = await User.findById(actor.id).select('employee').lean();
  if (user?.employee) return user.employee.toString();

  const emp = await Employee.findOne({ email: actor.email.toLowerCase() })
    .select('_id')
    .lean();
  return emp?._id?.toString();
}

function toUtcDayStart(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

const DAY_CODES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
const DEFAULT_WORKING_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI'];

function calculateWorkingLeaveDays(
  start: Date,
  end: Date,
  isHalfDay: boolean,
  workingDays: string[]
): number {
  const activeSet = new Set(
    workingDays.length > 0 ? workingDays : DEFAULT_WORKING_DAYS
  );
  if (isHalfDay) {
    const code = DAY_CODES[start.getUTCDay()] ?? 'MON';
    return activeSet.has(code) ? 0.5 : 0;
  }
  let count = 0;
  const cursor = new Date(start.getTime());
  while (cursor.getTime() <= end.getTime()) {
    const code = DAY_CODES[cursor.getUTCDay()] ?? 'MON';
    if (activeSet.has(code)) count += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

export async function getLeaveBalancesForEmployee(employeeId: string, year?: number) {
  await connectDB();
  const targetYear = year ?? new Date().getUTCFullYear();
  const yearStart = new Date(Date.UTC(targetYear, 0, 1));
  const yearEnd = new Date(Date.UTC(targetYear + 1, 0, 1));

  const [leaveTypes, applications, setting] = await Promise.all([
    ensureDefaultLeaveTypes(),
    LeaveApplication.find({
      employee: employeeId,
      status: { $in: ['APPROVED', 'PENDING'] },
      startDate: { $gte: yearStart, $lt: yearEnd },
    })
      .select('leaveType totalDays status')
      .lean(),
    CompanySetting.findOne().select('leavePolicy').lean(),
  ]);

  const usageMap = new Map<string, { used: number; pending: number }>();
  for (const app of applications) {
    const key = app.leaveType.toString();
    const current = usageMap.get(key) ?? { used: 0, pending: 0 };
    if (app.status === 'APPROVED') current.used += app.totalDays;
    else if (app.status === 'PENDING') current.pending += app.totalDays;
    usageMap.set(key, current);
  }

  return leaveTypes.map((lt) => {
    const key = lt._id.toString();
    const usage = usageMap.get(key) ?? { used: 0, pending: 0 };
    const policyDays = getPolicyDaysForCode(lt.code, setting?.leavePolicy);
    const totalAllowed = typeof policyDays === 'number' ? policyDays : lt.daysPerYear;
    const remainingDays =
      totalAllowed > 0
        ? Math.max(0, totalAllowed - usage.used - usage.pending)
        : null;
    return {
      leaveType: { ...lt, daysPerYear: totalAllowed },
      usedDays: usage.used,
      pendingDays: usage.pending,
      totalAllowed,
      remainingDays,
    };
  });
}

export async function listLeaves(
  actor: SessionUser,
  params: {
    page?: number;
    limit?: number;
    status?: string;
    leaveTypeId?: string;
    employeeId?: string;
    scope?: 'mine' | 'all';
  }
) {
  await connectDB();
  const leaveTypes = await ensureDefaultLeaveTypes();

  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 15));

  const canViewAll =
    actor.isSuperAdmin ||
    checkPermissionInMap(actor.permissions, 'LEAVE', 'VIEW_ALL');

  const myEmployeeId = await resolveEmployeeIdForActor(actor);

  const filter: Record<string, unknown> = {};
  if (!canViewAll || params.scope === 'mine') {
    if (!myEmployeeId) {
      return {
        items: [],
        leaveTypes,
        balances: [],
        canViewAll,
        hasEmployeeProfile: false,
        meta: { page, limit, total: 0, totalPages: 1 },
      };
    }
    filter.employee = myEmployeeId;
  } else if (params.employeeId) {
    filter.employee = params.employeeId;
  }

  if (params.status) filter.status = params.status;
  if (params.leaveTypeId) filter.leaveType = params.leaveTypeId;

  const [items, total, balances, setting] = await Promise.all([
    LeaveApplication.find(filter)
      .populate('employee', 'firstName lastName employeeCode email')
      .populate('leaveType', 'name code isPaid allowHalfDay')
      .populate('approvalHistory.approver', 'firstName lastName email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    LeaveApplication.countDocuments(filter),
    myEmployeeId ? getLeaveBalancesForEmployee(myEmployeeId) : Promise.resolve([]),
    CompanySetting.findOne().select('workingDays').lean(),
  ]);

  const workingDays =
    Array.isArray(setting?.workingDays) && setting.workingDays.length > 0
      ? setting.workingDays
      : DEFAULT_WORKING_DAYS;

  return {
    items,
    leaveTypes,
    balances,
    workingDays,
    canViewAll,
    hasEmployeeProfile: Boolean(myEmployeeId),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function applyForLeave(actor: SessionUser, input: ApplyLeaveInput) {
  await connectDB();

  const myEmployeeId = await resolveEmployeeIdForActor(actor);
  const canManageOthers =
    actor.isSuperAdmin ||
    checkPermissionInMap(actor.permissions, 'LEAVE', 'EDIT') ||
    checkPermissionInMap(actor.permissions, 'LEAVE', 'MANAGE');

  let targetEmployeeId = myEmployeeId;
  if (input.employeeId && input.employeeId !== myEmployeeId) {
    if (!canManageOthers) {
      throw new ForbiddenError('You can only apply leave for yourself');
    }
    targetEmployeeId = input.employeeId;
  }

  if (!targetEmployeeId) {
    throw new ValidationError(
      'No employee profile is linked to your account. Please contact HR.'
    );
  }

  const leaveType = await LeaveType.findById(input.leaveTypeId).lean();
  if (!leaveType || !leaveType.isActive) {
    throw new ValidationError('Selected leave type is invalid or inactive');
  }

  if (input.isHalfDay && !leaveType.allowHalfDay) {
    throw new ValidationError(`Half-day is not allowed for ${leaveType.name}`);
  }

  const setting = await CompanySetting.findOne().select('workingDays').lean();
  const workingDays =
    Array.isArray(setting?.workingDays) && setting.workingDays.length > 0
      ? setting.workingDays
      : DEFAULT_WORKING_DAYS;

  const start = toUtcDayStart(input.startDate);
  const end = toUtcDayStart(input.endDate);
  const totalDays = calculateWorkingLeaveDays(
    start,
    end,
    input.isHalfDay,
    workingDays
  );

  if (totalDays <= 0) {
    throw new ValidationError(
      'Selected dates fall entirely on configured weekly leave days'
    );
  }

  const overlapping = await LeaveApplication.findOne({
    employee: targetEmployeeId,
    status: { $in: ['PENDING', 'APPROVED'] },
    startDate: { $lte: end },
    endDate: { $gte: start },
  }).lean();

  if (overlapping) {
    throw new ValidationError(
      'You already have a pending or approved leave overlapping these dates'
    );
  }

  const balances = await getLeaveBalancesForEmployee(
    targetEmployeeId,
    start.getUTCFullYear()
  );
  const matched = balances.find(
    (b) => b.leaveType._id.toString() === leaveType._id.toString()
  );
  if (
    matched &&
    matched.totalAllowed > 0 &&
    matched.remainingDays !== null &&
    totalDays > matched.remainingDays
  ) {
    throw new ValidationError(
      `Insufficient ${leaveType.name} balance. Requested: ${totalDays} day(s), Available: ${matched.remainingDays} day(s).`
    );
  }

  const created = await LeaveApplication.create({
    employee: targetEmployeeId,
    leaveType: leaveType._id,
    startDate: start,
    endDate: end,
    totalDays,
    isHalfDay: input.isHalfDay,
    reason: input.reason,
    status: 'PENDING',
    currentApprovalLevel: 1,
  });

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'CREATE',
    module: 'LEAVE',
    resourceType: 'LeaveApplication',
    resourceId: created._id.toString(),
    description: `Applied for ${leaveType.name} (${totalDays} day${totalDays === 1 ? '' : 's'}) from ${input.startDate} to ${input.endDate}`,
  });

  return LeaveApplication.findById(created._id)
    .populate('employee', 'firstName lastName employeeCode email')
    .populate('leaveType', 'name code isPaid allowHalfDay')
    .lean();
}

export async function actOnLeave(
  actor: SessionUser,
  leaveId: string,
  input: LeaveActionInput
) {
  await connectDB();

  const leave = await LeaveApplication.findById(leaveId);
  if (!leave) {
    throw new NotFoundError('Leave application not found');
  }

  const myEmployeeId = await resolveEmployeeIdForActor(actor);
  const canManage =
    actor.isSuperAdmin || checkPermissionInMap(actor.permissions, 'LEAVE', 'MANAGE');

  if (input.action === 'CANCEL') {
    const isOwner = Boolean(myEmployeeId && leave.employee.toString() === myEmployeeId);
    if (!isOwner && !canManage) {
      throw new ForbiddenError('You can only cancel your own leave applications');
    }
    if (leave.status === 'REJECTED' || leave.status === 'CANCELLED') {
      throw new ValidationError(`Cannot cancel a ${leave.status.toLowerCase()} leave`);
    }
    leave.status = 'CANCELLED';
    await leave.save();

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CANCEL',
      module: 'LEAVE',
      resourceType: 'LeaveApplication',
      resourceId: leave._id.toString(),
      description: 'Cancelled leave application',
    });

    return leave;
  }

  const requiredPerm = input.action === 'APPROVE' ? 'APPROVE' : 'REJECT';
  if (
    !actor.isSuperAdmin &&
    !checkPermissionInMap(actor.permissions, 'LEAVE', requiredPerm)
  ) {
    throw new ForbiddenError(`You do not have permission to ${requiredPerm.toLowerCase()} leaves`);
  }

  if (leave.status !== 'PENDING') {
    throw new ValidationError(`Leave application is already ${leave.status.toLowerCase()}`);
  }

  const nextStatus = input.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
  leave.status = nextStatus;
  leave.approvalHistory.push({
    level: leave.currentApprovalLevel,
    approver: actor.id as unknown as typeof leave.approvalHistory[number]['approver'],
    status: nextStatus,
    comments: input.comments,
    actedAt: new Date(),
  });
  await leave.save();

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: input.action,
    module: 'LEAVE',
    resourceType: 'LeaveApplication',
    resourceId: leave._id.toString(),
    description: `${nextStatus} leave application${input.comments ? `: ${input.comments}` : ''}`,
  });

  return leave;
}
