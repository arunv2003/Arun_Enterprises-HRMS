import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '@/lib/errors';
import { checkPermissionInMap, type SessionUser } from '@/lib/rbac';
import { Attendance } from '@/models/Attendance';
import { CompanySetting } from '@/models/CompanySetting';
import { Employee } from '@/models/Employee';
import { Holiday } from '@/models/Holiday';
import { LeaveApplication } from '@/models/LeaveApplication';
import '@/models/LeaveType';
import { Payroll } from '@/models/Payroll';
import { Payslip } from '@/models/Payslip';
import { SalaryStructure } from '@/models/SalaryStructure';
import { recordAuditLog } from '@/services/audit.service';

const DEFAULT_WORKING_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
const DAY_CODES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function toDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

interface StructureRules {
  lateDeductionEnabled: boolean;
  lateGraceCount: number;
  lateEveryN: number;
  latePenaltyDays: number;
  halfDayWeight: number;
  paidHolidayEnabled: boolean;
  paidWeekOffEnabled: boolean;
  sandwichRuleEnabled: boolean;
}

const DEFAULT_STRUCTURE_RULES: StructureRules = {
  lateDeductionEnabled: true,
  lateGraceCount: 3,
  lateEveryN: 3,
  latePenaltyDays: 0.5,
  halfDayWeight: 0.5,
  paidHolidayEnabled: true,
  paidWeekOffEnabled: true,
  sandwichRuleEnabled: false,
};

type DayKind =
  | 'PRESENT'
  | 'HALF_DAY'
  | 'PAID_LEAVE'
  | 'UNPAID_LEAVE'
  | 'ABSENT'
  | 'HOLIDAY'
  | 'WEEKOFF';

interface EmpAttendanceSummary {
  totalDaysInMonth: number;
  workingDays: number;
  presentDays: number;
  halfDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  leaveDays: number;
  holidayDays: number;
  weekOffDays: number;
  absentDays: number;
  lateDays: number;
  lateLopDays: number;
  lopDays: number;
  paidDays: number;
  basisDays: number;
}

function computeEmployeeAttendanceSummary(params: {
  year: number;
  month: number;
  todayKey: string;
  workingDaysSet: Set<string>;
  publicHolidayKeys: Set<string>;
  attendanceMap: Map<string, { status: string; isLate: boolean }>;
  leaveMap: Map<string, { isPaid: boolean; isHalfDay: boolean }>;
  rules: StructureRules;
}): EmpAttendanceSummary {
  const {
    year,
    month,
    todayKey,
    workingDaysSet,
    publicHolidayKeys,
    attendanceMap,
    leaveMap,
    rules,
  } = params;

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const dayKinds: DayKind[] = new Array(daysInMonth + 1);
  let scheduledWorkingDays = 0;
  let lateDays = 0;
  let actualWorkedOrLeave = 0;

  for (let d = 1; d <= daysInMonth; d += 1) {
    const dt = new Date(Date.UTC(year, month - 1, d));
    const key = toDayKey(dt);
    const dayCode = DAY_CODES[dt.getUTCDay()] ?? 'MON';
    const isWorkingDay = workingDaysSet.has(dayCode);
    const isPublicHoliday = publicHolidayKeys.has(key);
    const att = attendanceMap.get(key);
    const lv = leaveMap.get(key);

    if (isWorkingDay && !isPublicHoliday) {
      scheduledWorkingDays += 1;
    }

    if (att) {
      if (att.isLate && (att.status === 'PRESENT' || att.status === 'HALF_DAY')) {
        lateDays += 1;
      }
      switch (att.status) {
        case 'PRESENT':
          dayKinds[d] = 'PRESENT';
          actualWorkedOrLeave += 1;
          break;
        case 'HALF_DAY':
          dayKinds[d] = 'HALF_DAY';
          actualWorkedOrLeave += 0.5;
          break;
        case 'ON_LEAVE':
          dayKinds[d] = lv && !lv.isPaid ? 'UNPAID_LEAVE' : 'PAID_LEAVE';
          if (!lv || lv.isPaid) actualWorkedOrLeave += 1;
          break;
        case 'HOLIDAY':
          dayKinds[d] = 'HOLIDAY';
          break;
        case 'WEEKEND':
          dayKinds[d] = 'WEEKOFF';
          break;
        case 'ABSENT':
          dayKinds[d] = 'ABSENT';
          break;
        default:
          dayKinds[d] = 'PRESENT';
      }
      continue;
    }

    if (isPublicHoliday) {
      dayKinds[d] = 'HOLIDAY';
    } else if (!isWorkingDay) {
      dayKinds[d] = 'WEEKOFF';
    } else if (lv) {
      dayKinds[d] = lv.isPaid
        ? lv.isHalfDay
          ? 'HALF_DAY'
          : 'PAID_LEAVE'
        : lv.isHalfDay
          ? 'HALF_DAY'
          : 'UNPAID_LEAVE';
      if (lv.isPaid) actualWorkedOrLeave += lv.isHalfDay ? 0.5 : 1;
    } else if (key > todayKey) {
      dayKinds[d] = 'PRESENT';
    } else {
      dayKinds[d] = 'ABSENT';
    }
  }

  // Sandwich rule: if a weekoff/holiday block is flanked on both sides by ABSENT or UNPAID_LEAVE,
  // treat those intervening weekoff/holiday days as ABSENT.
  if (rules.sandwichRuleEnabled) {
    const isUnpaidAbsence = (k?: DayKind) => k === 'ABSENT' || k === 'UNPAID_LEAVE';
    let idx = 1;
    while (idx <= daysInMonth) {
      if (dayKinds[idx] === 'WEEKOFF' || dayKinds[idx] === 'HOLIDAY') {
        const start = idx;
        while (
          idx <= daysInMonth &&
          (dayKinds[idx] === 'WEEKOFF' || dayKinds[idx] === 'HOLIDAY')
        ) {
          idx += 1;
        }
        const end = idx - 1;
        if (
          start > 1 &&
          end < daysInMonth &&
          isUnpaidAbsence(dayKinds[start - 1]) &&
          isUnpaidAbsence(dayKinds[end + 1])
        ) {
          for (let j = start; j <= end; j += 1) {
            dayKinds[j] = 'ABSENT';
          }
        }
      } else {
        idx += 1;
      }
    }
  }

  let presentDays = 0;
  let halfDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let holidayDays = 0;
  let weekOffDays = 0;
  let absentDays = 0;
  let attendanceLopDays = 0;

  for (let d = 1; d <= daysInMonth; d += 1) {
    const dt = new Date(Date.UTC(year, month - 1, d));
    const key = toDayKey(dt);
    const lv = leaveMap.get(key);
    const kind = dayKinds[d];

    if (kind === 'PRESENT') {
      presentDays += 1;
    } else if (kind === 'HALF_DAY') {
      halfDays += 1;
      if (lv && lv.isHalfDay && lv.isPaid) {
        presentDays += 0.5;
        paidLeaveDays += 0.5;
      } else {
        presentDays += rules.halfDayWeight;
        attendanceLopDays += 1 - rules.halfDayWeight;
      }
    } else if (kind === 'PAID_LEAVE') {
      paidLeaveDays += 1;
    } else if (kind === 'UNPAID_LEAVE') {
      unpaidLeaveDays += 1;
      attendanceLopDays += 1;
    } else if (kind === 'HOLIDAY') {
      if (rules.paidHolidayEnabled) {
        holidayDays += 1;
      } else {
        attendanceLopDays += 1;
      }
    } else if (kind === 'WEEKOFF') {
      if (rules.paidWeekOffEnabled) {
        weekOffDays += 1;
      }
    } else if (kind === 'ABSENT') {
      absentDays += 1;
      attendanceLopDays += 1;
    }
  }

  let lateLopDays = 0;
  if (rules.lateDeductionEnabled && lateDays > rules.lateGraceCount) {
    const excessLates = lateDays - rules.lateGraceCount;
    const triggers = Math.floor(excessLates / Math.max(1, rules.lateEveryN));
    lateLopDays = round2(triggers * rules.latePenaltyDays);
  }

  const workingDays = Math.max(1, scheduledWorkingDays);
  const basisDays = rules.paidWeekOffEnabled ? daysInMonth : workingDays;

  // If employee has zero actual worked days and zero paid leave in the entire month,
  // they do not earn paid weekoffs/holidays or future days for that month (Net Pay = 0).
  if (actualWorkedOrLeave === 0) {
    return {
      totalDaysInMonth: daysInMonth,
      workingDays,
      presentDays: 0,
      halfDays,
      paidLeaveDays: 0,
      unpaidLeaveDays: round2(unpaidLeaveDays),
      leaveDays: round2(unpaidLeaveDays),
      holidayDays: 0,
      weekOffDays: 0,
      absentDays: absentDays + holidayDays + weekOffDays,
      lateDays,
      lateLopDays: 0,
      lopDays: basisDays,
      paidDays: 0,
      basisDays,
    };
  }

  const totalLopDays = Math.min(basisDays, round2(attendanceLopDays + lateLopDays));
  const paidDays = Math.max(0, round2(basisDays - totalLopDays));

  return {
    totalDaysInMonth: daysInMonth,
    workingDays,
    presentDays: round2(presentDays),
    halfDays,
    paidLeaveDays: round2(paidLeaveDays),
    unpaidLeaveDays: round2(unpaidLeaveDays),
    leaveDays: round2(paidLeaveDays + unpaidLeaveDays),
    holidayDays,
    weekOffDays,
    absentDays,
    lateDays,
    lateLopDays,
    lopDays: totalLopDays,
    paidDays,
    basisDays,
  };
}

export async function listPayrolls(params: {
  page?: number;
  limit?: number;
  year?: number;
  status?: string;
}) {
  await connectDB();
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 15));

  const filter: Record<string, unknown> = {};
  if (params.year) filter.year = params.year;
  if (params.status) filter.status = params.status;

  const [items, total] = await Promise.all([
    Payroll.find(filter)
      .populate('processedBy', 'firstName lastName email')
      .populate('approvedBy', 'firstName lastName email')
      .sort({ year: -1, month: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Payroll.countDocuments(filter),
  ]);

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getPayrollDetails(payrollId: string) {
  await connectDB();
  if (!mongoose.Types.ObjectId.isValid(payrollId)) {
    throw new ValidationError('Invalid payroll ID');
  }

  const payroll = await Payroll.findById(payrollId)
    .populate('processedBy', 'firstName lastName email')
    .populate('approvedBy', 'firstName lastName email')
    .lean();

  if (!payroll) {
    throw new NotFoundError('Payroll run not found');
  }

  const payslips = await Payslip.find({ payroll: payroll._id })
    .populate('employee', 'firstName lastName employeeCode email department designation')
    .sort({ createdAt: 1 })
    .lean();

  return { payroll, payslips };
}

interface StatutoryConfigValues {
  pfEmployeeRate?: number;
  pfEmployerRate?: number;
  pfWageCeiling?: number;
  esiEmployeeRate?: number;
  esiEmployerRate?: number;
  esiWageCeiling?: number;
  professionalTaxEnabled?: boolean;
  tdsEnabled?: boolean;
}

function buildEmployeePayslipPayload(params: {
  emp: {
    _id: mongoose.Types.ObjectId;
    branch?: mongoose.Types.ObjectId;
    salaryInfo?: {
      ctc?: number;
      basicSalary?: number;
      hra?: number;
      allowances?: number;
      salaryStructure?: mongoose.Types.ObjectId;
    };
  };
  month: number;
  year: number;
  todayKey: string;
  workingDaysSet: Set<string>;
  holidays: Array<{ date: Date; branch?: mongoose.Types.ObjectId }>;
  attendanceMap: Map<string, { status: string; isLate: boolean }>;
  leaveMap: Map<string, { isPaid: boolean; isHalfDay: boolean }>;
  structure?: {
    _id: mongoose.Types.ObjectId;
    name?: string;
    code?: string;
    basicPercent?: number;
    hraPercent?: number;
    allowancesPercent?: number;
    pfApplicable?: boolean;
    esiApplicable?: boolean;
    ptApplicable?: boolean;
    tdsApplicable?: boolean;
    lateDeductionEnabled?: boolean;
    lateGraceCount?: number;
    lateEveryN?: number;
    latePenaltyDays?: number;
    halfDayWeight?: number;
    paidHolidayEnabled?: boolean;
    paidWeekOffEnabled?: boolean;
    sandwichRuleEnabled?: boolean;
  };
  useStructureSplitOverride?: boolean;
  stat: StatutoryConfigValues;
}) {
  const {
    emp,
    month,
    year,
    todayKey,
    workingDaysSet,
    holidays,
    attendanceMap,
    leaveMap,
    structure,
    useStructureSplitOverride,
    stat,
  } = params;

  const empBranchId = emp.branch ? emp.branch.toString() : undefined;
  const publicHolidayKeys = new Set<string>();
  for (const h of holidays) {
    const hBranch = h.branch ? h.branch.toString() : undefined;
    if (!hBranch || (empBranchId && hBranch === empBranchId)) {
      publicHolidayKeys.add(toDayKey(new Date(h.date)));
    }
  }

  const rules: StructureRules = {
    lateDeductionEnabled:
      structure?.lateDeductionEnabled ?? DEFAULT_STRUCTURE_RULES.lateDeductionEnabled,
    lateGraceCount: structure?.lateGraceCount ?? DEFAULT_STRUCTURE_RULES.lateGraceCount,
    lateEveryN: structure?.lateEveryN ?? DEFAULT_STRUCTURE_RULES.lateEveryN,
    latePenaltyDays:
      structure?.latePenaltyDays ?? DEFAULT_STRUCTURE_RULES.latePenaltyDays,
    halfDayWeight: structure?.halfDayWeight ?? DEFAULT_STRUCTURE_RULES.halfDayWeight,
    paidHolidayEnabled:
      structure?.paidHolidayEnabled ?? DEFAULT_STRUCTURE_RULES.paidHolidayEnabled,
    paidWeekOffEnabled:
      structure?.paidWeekOffEnabled ?? DEFAULT_STRUCTURE_RULES.paidWeekOffEnabled,
    sandwichRuleEnabled:
      structure?.sandwichRuleEnabled ?? DEFAULT_STRUCTURE_RULES.sandwichRuleEnabled,
  };

  const summary = computeEmployeeAttendanceSummary({
    year,
    month,
    todayKey,
    workingDaysSet,
    publicHolidayKeys,
    attendanceMap,
    leaveMap,
    rules,
  });

  const salary = emp.salaryInfo;
  const monthlyCtc = salary?.ctc ? round2(salary.ctc / 12) : 0;
  const basicSalary =
    !useStructureSplitOverride && salary?.basicSalary !== undefined
      ? round2(salary.basicSalary)
      : round2(monthlyCtc * ((structure?.basicPercent ?? 50) / 100));
  const hra =
    !useStructureSplitOverride && salary?.hra !== undefined
      ? round2(salary.hra)
      : round2(monthlyCtc * ((structure?.hraPercent ?? 25) / 100));
  const allowances =
    !useStructureSplitOverride && salary?.allowances !== undefined
      ? round2(salary.allowances)
      : round2(monthlyCtc * ((structure?.allowancesPercent ?? 25) / 100));

  const grossPay = round2(basicSalary + hra + allowances);
  const perDayGross = grossPay > 0 ? grossPay / summary.basisDays : 0;
  const attendanceLopDays = Math.max(0, round2(summary.lopDays - summary.lateLopDays));
  const lossOfPay =
    perDayGross > 0 && attendanceLopDays > 0
      ? round2(perDayGross * attendanceLopDays)
      : 0;
  const lateDeduction =
    perDayGross > 0 && summary.lateLopDays > 0
      ? round2(perDayGross * summary.lateLopDays)
      : 0;

  const earnedRatio = summary.basisDays > 0 ? summary.paidDays / summary.basisDays : 0;
  const earnedBasic = round2(basicSalary * earnedRatio);
  const earnedGross = Math.max(0, round2(grossPay - lossOfPay - lateDeduction));

  const pfApplicable = structure?.pfApplicable ?? true;
  const esiApplicable = structure?.esiApplicable ?? true;
  const ptApplicable = structure?.ptApplicable ?? true;
  const tdsApplicable = structure?.tdsApplicable ?? true;

  const pfCeiling = stat.pfWageCeiling ?? 15000;
  const pfWage = pfCeiling > 0 ? Math.min(earnedBasic, pfCeiling) : earnedBasic;
  const pfEmployee =
    pfApplicable && earnedGross > 0
      ? round2((pfWage * (stat.pfEmployeeRate ?? 12)) / 100)
      : 0;
  const pfEmployer =
    pfApplicable && earnedGross > 0
      ? round2((pfWage * (stat.pfEmployerRate ?? 12)) / 100)
      : 0;

  const esiCeiling = stat.esiWageCeiling ?? 21000;
  const esiEligible =
    esiApplicable && earnedGross > 0 && (esiCeiling <= 0 || grossPay <= esiCeiling);
  const esiEmployee = esiEligible
    ? round2((earnedGross * (stat.esiEmployeeRate ?? 0.75)) / 100)
    : 0;
  const esiEmployer = esiEligible
    ? round2((earnedGross * (stat.esiEmployerRate ?? 3.25)) / 100)
    : 0;

  const professionalTax =
    ptApplicable && stat.professionalTaxEnabled && earnedGross > 0
      ? earnedGross > 15000
        ? 200
        : earnedGross > 10000
          ? 150
          : 0
      : 0;

  const annualProjected = earnedGross * 12;
  const tds =
    tdsApplicable && stat.tdsEnabled && earnedGross > 0 && annualProjected > 700000
      ? round2(((annualProjected - 700000) * 0.1) / 12)
      : 0;

  const totalDeductions = round2(
    pfEmployee + esiEmployee + professionalTax + tds + lossOfPay + lateDeduction
  );
  const netPay = Math.max(0, round2(grossPay - totalDeductions));

  return {
    basicSalary,
    hra,
    allowances,
    grossPay,
    pfEmployee,
    pfEmployer,
    esiEmployee,
    esiEmployer,
    professionalTax,
    tds,
    lossOfPay,
    lateDeduction,
    totalDeductions,
    netPay,
    totalDaysInMonth: summary.totalDaysInMonth,
    workingDays: summary.workingDays,
    presentDays: summary.presentDays,
    halfDays: summary.halfDays,
    leaveDays: summary.leaveDays,
    paidLeaveDays: summary.paidLeaveDays,
    unpaidLeaveDays: summary.unpaidLeaveDays,
    holidayDays: summary.holidayDays,
    weekOffDays: summary.weekOffDays,
    absentDays: summary.absentDays,
    lateDays: summary.lateDays,
    lateLopDays: summary.lateLopDays,
    paidDays: summary.paidDays,
    lopDays: summary.lopDays,
  };
}

async function generatePayslipsForPayroll(
  payrollId: mongoose.Types.ObjectId,
  month: number,
  year: number
) {
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 1));
  const todayKey = toDayKey(new Date());

  const [employees, setting, structures, attendanceRecords, holidays, approvedLeaves] =
    await Promise.all([
      Employee.find({
        employmentStatus: { $in: ['ACTIVE', 'PROBATION', 'ON_LEAVE'] },
      })
        .select('+salaryInfo _id firstName lastName employeeCode branch')
        .lean(),
      CompanySetting.findOne().select('workingDays statutoryConfig').lean(),
      SalaryStructure.find({ isActive: true }).lean(),
      Attendance.find({
        date: { $gte: monthStart, $lt: monthEnd },
      })
        .select('employee date status isLate')
        .lean(),
      Holiday.find({
        isActive: true,
        type: 'PUBLIC',
        date: { $gte: monthStart, $lt: monthEnd },
      })
        .select('date branch')
        .lean(),
      LeaveApplication.find({
        status: 'APPROVED',
        startDate: { $lt: monthEnd },
        endDate: { $gte: monthStart },
      })
        .populate('leaveType', 'isPaid')
        .select('employee startDate endDate isHalfDay leaveType')
        .lean(),
    ]);

  const structureMap = new Map(structures.map((s) => [s._id.toString(), s]));
  const workingDaysList =
    Array.isArray(setting?.workingDays) && setting.workingDays.length > 0
      ? setting.workingDays
      : DEFAULT_WORKING_DAYS;
  const workingDaysSet = new Set(workingDaysList);

  const attendanceByEmp = new Map<
    string,
    Map<string, { status: string; isLate: boolean }>
  >();
  for (const rec of attendanceRecords) {
    const empId = rec.employee.toString();
    const map = attendanceByEmp.get(empId) ?? new Map();
    map.set(toDayKey(new Date(rec.date)), {
      status: rec.status,
      isLate: Boolean(rec.isLate),
    });
    attendanceByEmp.set(empId, map);
  }

  const leaveByEmp = new Map<
    string,
    Map<string, { isPaid: boolean; isHalfDay: boolean }>
  >();
  for (const lv of approvedLeaves) {
    const empId = lv.employee.toString();
    const map = leaveByEmp.get(empId) ?? new Map();
    const leaveTypeObj = lv.leaveType as unknown as { isPaid?: boolean } | null;
    const isPaid = leaveTypeObj?.isPaid !== false;
    const start = new Date(Math.max(new Date(lv.startDate).getTime(), monthStart.getTime()));
    const end = new Date(
      Math.min(new Date(lv.endDate).getTime(), monthEnd.getTime() - 86400000)
    );
    for (
      let t = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
      t <= Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
      t += 86400000
    ) {
      map.set(toDayKey(new Date(t)), {
        isPaid,
        isHalfDay: Boolean(lv.isHalfDay),
      });
    }
    leaveByEmp.set(empId, map);
  }

  const stat = setting?.statutoryConfig ?? {
    pfEmployeeRate: 12,
    pfEmployerRate: 12,
    pfWageCeiling: 15000,
    esiEmployeeRate: 0.75,
    esiEmployerRate: 3.25,
    esiWageCeiling: 21000,
    professionalTaxEnabled: true,
    tdsEnabled: true,
  };

  await Payslip.deleteMany({ $or: [{ payroll: payrollId }, { month, year }] });

  const payslipDocs: Array<Record<string, unknown>> = [];
  let totalGrossPay = 0;
  let totalDeductions = 0;
  let totalNetPay = 0;

  for (const emp of employees) {
    const empId = emp._id.toString();
    const salary = emp.salaryInfo;
    const structure = salary?.salaryStructure
      ? structureMap.get(salary.salaryStructure.toString())
      : undefined;

    const payload = buildEmployeePayslipPayload({
      emp,
      month,
      year,
      todayKey,
      workingDaysSet,
      holidays,
      attendanceMap: attendanceByEmp.get(empId) ?? new Map(),
      leaveMap: leaveByEmp.get(empId) ?? new Map(),
      structure,
      stat,
    });

    totalGrossPay = round2(totalGrossPay + payload.grossPay);
    totalDeductions = round2(totalDeductions + payload.totalDeductions);
    totalNetPay = round2(totalNetPay + payload.netPay);

    payslipDocs.push({
      payroll: payrollId,
      employee: emp._id,
      month,
      year,
      ...payload,
      paymentStatus: 'PENDING',
    });
  }

  if (payslipDocs.length > 0) {
    await Payslip.insertMany(payslipDocs);
  }

  return {
    totalEmployees: employees.length,
    totalGrossPay,
    totalDeductions,
    totalNetPay,
  };
}

export async function runMonthlyPayroll(
  actor: SessionUser,
  input: { month: number; year: number; notes?: string }
) {
  await connectDB();

  const existing = await Payroll.findOne({
    month: input.month,
    year: input.year,
  }).lean();
  if (existing) {
    throw new ConflictError(
      `Payroll for ${String(input.month).padStart(2, '0')}/${input.year} already exists`
    );
  }

  const payroll = await Payroll.create({
    month: input.month,
    year: input.year,
    status: 'DRAFT',
    processedBy: actor.id,
    notes: input.notes,
  });

  const totals = await generatePayslipsForPayroll(
    payroll._id,
    input.month,
    input.year
  );

  payroll.totalEmployees = totals.totalEmployees;
  payroll.totalGrossPay = totals.totalGrossPay;
  payroll.totalDeductions = totals.totalDeductions;
  payroll.totalNetPay = totals.totalNetPay;
  await payroll.save();

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'CREATE',
    module: 'PAYROLL',
    resourceType: 'Payroll',
    resourceId: payroll._id.toString(),
    description: `Generated payroll draft for ${String(input.month).padStart(2, '0')}/${input.year} (${totals.totalEmployees} employees)`,
  });

  return payroll.toObject();
}

export async function transitionPayroll(
  actor: SessionUser,
  payrollId: string,
  action: 'SUBMIT' | 'APPROVE' | 'REJECT' | 'MARK_PAID' | 'RECALCULATE',
  notes?: string
) {
  await connectDB();
  if (!mongoose.Types.ObjectId.isValid(payrollId)) {
    throw new ValidationError('Invalid payroll ID');
  }

  const payroll = await Payroll.findById(payrollId);
  if (!payroll) {
    throw new NotFoundError('Payroll run not found');
  }

  const can = (act: string) =>
    actor.isSuperAdmin || checkPermissionInMap(actor.permissions, 'PAYROLL', act);

  if (action === 'RECALCULATE') {
    if (!can('EDIT') && !can('MANAGE')) {
      throw new ForbiddenError('Missing permission: PAYROLL:EDIT');
    }
    if (payroll.status !== 'DRAFT') {
      throw new ValidationError('Only DRAFT payroll runs can be recalculated');
    }
    const totals = await generatePayslipsForPayroll(
      payroll._id,
      payroll.month,
      payroll.year
    );
    payroll.totalEmployees = totals.totalEmployees;
    payroll.totalGrossPay = totals.totalGrossPay;
    payroll.totalDeductions = totals.totalDeductions;
    payroll.totalNetPay = totals.totalNetPay;
    payroll.processedBy = new mongoose.Types.ObjectId(actor.id);
    if (notes !== undefined) payroll.notes = notes;
    await payroll.save();
  } else if (action === 'SUBMIT') {
    if (!can('EDIT') && !can('CREATE') && !can('MANAGE')) {
      throw new ForbiddenError('Missing permission: PAYROLL:EDIT');
    }
    if (payroll.status !== 'DRAFT') {
      throw new ValidationError('Only DRAFT payroll can be submitted for approval');
    }
    payroll.status = 'PENDING_APPROVAL';
    if (notes !== undefined) payroll.notes = notes;
    await payroll.save();
  } else if (action === 'APPROVE') {
    if (!can('APPROVE')) {
      throw new ForbiddenError('Missing permission: PAYROLL:APPROVE');
    }
    if (!['DRAFT', 'PROCESSING', 'PENDING_APPROVAL'].includes(payroll.status)) {
      throw new ValidationError(`Cannot approve payroll in ${payroll.status} status`);
    }
    payroll.status = 'APPROVED';
    payroll.approvedBy = new mongoose.Types.ObjectId(actor.id);
    payroll.approvedAt = new Date();
    if (notes !== undefined) payroll.notes = notes;
    await payroll.save();
  } else if (action === 'REJECT') {
    if (!can('REJECT')) {
      throw new ForbiddenError('Missing permission: PAYROLL:REJECT');
    }
    if (payroll.status !== 'PENDING_APPROVAL') {
      throw new ValidationError('Only PENDING_APPROVAL payroll can be rejected');
    }
    payroll.status = 'DRAFT';
    if (notes !== undefined) payroll.notes = notes;
    await payroll.save();
  } else if (action === 'MARK_PAID') {
    if (!can('MANAGE') && !can('APPROVE')) {
      throw new ForbiddenError('Missing permission: PAYROLL:MANAGE or PAYROLL:APPROVE');
    }
    if (payroll.status !== 'APPROVED') {
      throw new ValidationError('Only APPROVED payroll can be marked as PAID');
    }
    const now = new Date();
    payroll.status = 'PAID';
    payroll.paidAt = now;
    if (notes !== undefined) payroll.notes = notes;
    await payroll.save();
    await Payslip.updateMany(
      { payroll: payroll._id },
      { $set: { paymentStatus: 'PAID', paidAt: now } }
    );
  }

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: action === 'APPROVE' ? 'APPROVE' : action === 'REJECT' ? 'REJECT' : 'UPDATE',
    module: 'PAYROLL',
    resourceType: 'Payroll',
    resourceId: payroll._id.toString(),
    description: `Payroll ${String(payroll.month).padStart(2, '0')}/${payroll.year} action: ${action}`,
  });

  return payroll.toObject();
}

export async function deletePayrollRun(actor: SessionUser, payrollId: string) {
  await connectDB();
  if (!mongoose.Types.ObjectId.isValid(payrollId)) {
    throw new ValidationError('Invalid payroll ID');
  }
  const payroll = await Payroll.findById(payrollId);
  if (!payroll) {
    throw new NotFoundError('Payroll run not found');
  }
  if (payroll.status !== 'DRAFT') {
    throw new ValidationError('Only DRAFT payroll runs can be deleted');
  }

  await Promise.all([
    Payslip.deleteMany({ payroll: payroll._id }),
    Payroll.deleteOne({ _id: payroll._id }),
  ]);

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'DELETE',
    module: 'PAYROLL',
    resourceType: 'Payroll',
    resourceId: payrollId,
    description: `Deleted draft payroll for ${String(payroll.month).padStart(2, '0')}/${payroll.year}`,
  });

  return { deleted: true };
}

async function computeSingleEmployeePayslip(params: {
  employeeId: string;
  month: number;
  year: number;
  salaryStructureId?: string;
}) {
  await connectDB();
  const { employeeId, month, year, salaryStructureId } = params;
  if (!mongoose.Types.ObjectId.isValid(employeeId)) {
    throw new ValidationError('Invalid employee ID');
  }

  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 1));
  const todayKey = toDayKey(new Date());

  const [emp, setting, attendanceRecords, holidays, approvedLeaves, overrideStructure] =
    await Promise.all([
      Employee.findById(employeeId)
        .select('+salaryInfo _id firstName lastName employeeCode email branch')
        .lean(),
      CompanySetting.findOne().select('workingDays statutoryConfig').lean(),
      Attendance.find({
        employee: employeeId,
        date: { $gte: monthStart, $lt: monthEnd },
      })
        .select('date status isLate')
        .lean(),
      Holiday.find({
        isActive: true,
        type: 'PUBLIC',
        date: { $gte: monthStart, $lt: monthEnd },
      })
        .select('date branch')
        .lean(),
      LeaveApplication.find({
        employee: employeeId,
        status: 'APPROVED',
        startDate: { $lt: monthEnd },
        endDate: { $gte: monthStart },
      })
        .populate('leaveType', 'isPaid')
        .select('startDate endDate isHalfDay leaveType')
        .lean(),
      salaryStructureId && mongoose.Types.ObjectId.isValid(salaryStructureId)
        ? SalaryStructure.findById(salaryStructureId).lean()
        : Promise.resolve(null),
    ]);

  if (!emp) {
    throw new NotFoundError('Employee not found');
  }

  const assignedStructure =
    !overrideStructure && emp.salaryInfo?.salaryStructure
      ? await SalaryStructure.findById(emp.salaryInfo.salaryStructure).lean()
      : null;

  const structure = overrideStructure ?? assignedStructure ?? undefined;
  const workingDaysList =
    Array.isArray(setting?.workingDays) && setting.workingDays.length > 0
      ? setting.workingDays
      : DEFAULT_WORKING_DAYS;
  const workingDaysSet = new Set(workingDaysList);

  const attendanceMap = new Map<string, { status: string; isLate: boolean }>();
  for (const rec of attendanceRecords) {
    attendanceMap.set(toDayKey(new Date(rec.date)), {
      status: rec.status,
      isLate: Boolean(rec.isLate),
    });
  }

  const leaveMap = new Map<string, { isPaid: boolean; isHalfDay: boolean }>();
  for (const lv of approvedLeaves) {
    const leaveTypeObj = lv.leaveType as unknown as { isPaid?: boolean } | null;
    const isPaid = leaveTypeObj?.isPaid !== false;
    const start = new Date(Math.max(new Date(lv.startDate).getTime(), monthStart.getTime()));
    const end = new Date(
      Math.min(new Date(lv.endDate).getTime(), monthEnd.getTime() - 86400000)
    );
    for (
      let t = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
      t <= Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
      t += 86400000
    ) {
      leaveMap.set(toDayKey(new Date(t)), {
        isPaid,
        isHalfDay: Boolean(lv.isHalfDay),
      });
    }
  }

  const stat = setting?.statutoryConfig ?? {
    pfEmployeeRate: 12,
    pfEmployerRate: 12,
    pfWageCeiling: 15000,
    esiEmployeeRate: 0.75,
    esiEmployerRate: 3.25,
    esiWageCeiling: 21000,
    professionalTaxEnabled: true,
    tdsEnabled: true,
  };

  const payload = buildEmployeePayslipPayload({
    emp,
    month,
    year,
    todayKey,
    workingDaysSet,
    holidays,
    attendanceMap,
    leaveMap,
    structure: structure ?? undefined,
    useStructureSplitOverride: Boolean(overrideStructure),
    stat,
  });

  return {
    employee: {
      _id: emp._id.toString(),
      firstName: emp.firstName,
      lastName: emp.lastName,
      employeeCode: emp.employeeCode,
      email: emp.email,
      ctc: emp.salaryInfo?.ctc ?? 0,
      assignedStructureId: emp.salaryInfo?.salaryStructure?.toString() ?? '',
    },
    structure: structure
      ? {
        _id: structure._id.toString(),
        name: structure.name,
        code: structure.code,
      }
      : null,
    month,
    year,
    payslip: payload,
  };
}

export async function previewEmployeeSalary(params: {
  employeeId: string;
  month: number;
  year: number;
  salaryStructureId?: string;
}) {
  return computeSingleEmployeePayslip(params);
}

export async function generateSingleEmployeePayslip(
  actor: SessionUser,
  params: {
    employeeId: string;
    month: number;
    year: number;
    salaryStructureId?: string;
  }
) {
  const result = await computeSingleEmployeePayslip(params);

  let payroll = await Payroll.findOne({ month: params.month, year: params.year });
  if (payroll && payroll.status !== 'DRAFT') {
    throw new ValidationError(
      `Payroll for ${String(params.month).padStart(2, '0')}/${params.year} is ${payroll.status} and cannot be modified`
    );
  }

  if (!payroll) {
    payroll = await Payroll.create({
      month: params.month,
      year: params.year,
      status: 'DRAFT',
      processedBy: actor.id,
      notes: 'Generated via Employee Salary Calculator',
    });
  }

  const savedPayslip = await Payslip.findOneAndUpdate(
    { payroll: payroll._id, employee: result.employee._id },
    {
      $set: {
        payroll: payroll._id,
        employee: result.employee._id,
        month: params.month,
        year: params.year,
        ...result.payslip,
        paymentStatus: 'PENDING',
      },
    },
    { upsert: true, new: true }
  ).lean();

  const allSlips = await Payslip.find({ payroll: payroll._id })
    .select('grossPay totalDeductions netPay')
    .lean();
  payroll.totalEmployees = allSlips.length;
  payroll.totalGrossPay = round2(allSlips.reduce((sum, s) => sum + (s.grossPay ?? 0), 0));
  payroll.totalDeductions = round2(
    allSlips.reduce((sum, s) => sum + (s.totalDeductions ?? 0), 0)
  );
  payroll.totalNetPay = round2(allSlips.reduce((sum, s) => sum + (s.netPay ?? 0), 0));
  await payroll.save();

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'UPDATE',
    module: 'PAYROLL',
    resourceType: 'Payslip',
    resourceId: savedPayslip?._id?.toString(),
    description: `Generated salary for ${result.employee.firstName} ${result.employee.lastName} (${result.employee.employeeCode}) for ${String(params.month).padStart(2, '0')}/${params.year}`,
  });

  return {
    ...result,
    payrollId: payroll._id.toString(),
    payslipId: savedPayslip?._id?.toString(),
  };
}
