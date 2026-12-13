import { connectDB } from '@/lib/db';
import { Attendance } from '@/models/Attendance';
import { AuditLog } from '@/models/AuditLog';
import { Department } from '@/models/Department';
import { Employee } from '@/models/Employee';
import { LeaveApplication } from '@/models/LeaveApplication';
import { Payroll } from '@/models/Payroll';

function getStartAndEndOfDay(date: Date) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

function getUpcomingMonthDayMatches(
  items: Array<{
    _id: { toString(): string };
    firstName: string;
    lastName: string;
    employeeCode: string;
    profilePhoto?: string;
    dateOfBirth?: Date;
    joiningDate?: Date;
    department?: { name?: string } | null;
  }>,
  field: 'dateOfBirth' | 'joiningDate',
  daysAhead = 30
) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const currentYear = today.getFullYear();

  const matches: Array<{
    id: string;
    name: string;
    employeeCode: string;
    profilePhoto?: string;
    department: string;
    date: string;
    daysUntil: number;
    years?: number;
  }> = [];

  for (const emp of items) {
    const rawDate = emp[field];
    if (!rawDate) continue;
    const d = new Date(rawDate);
    const nextOccurrence = new Date(currentYear, d.getMonth(), d.getDate());
    if (nextOccurrence < today) {
      nextOccurrence.setFullYear(currentYear + 1);
    }
    const diffDays = Math.round(
      (nextOccurrence.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays >= 0 && diffDays <= daysAhead) {
      const years =
        field === 'joiningDate'
          ? nextOccurrence.getFullYear() - d.getFullYear()
          : undefined;
      if (field === 'joiningDate' && years !== undefined && years <= 0) {
        continue;
      }
      matches.push({
        id: emp._id.toString(),
        name: `${emp.firstName} ${emp.lastName}`,
        employeeCode: emp.employeeCode,
        profilePhoto: emp.profilePhoto,
        department: emp.department?.name || 'Unassigned',
        date: nextOccurrence.toISOString(),
        daysUntil: diffDays,
        ...(years !== undefined ? { years } : {}),
      });
    }
  }

  return matches.sort((a, b) => a.daysUntil - b.daysUntil).slice(0, 6);
}

export async function getDashboardData() {
  await connectDB();

  const now = new Date();
  const { start: todayStart, end: todayEnd } = getStartAndEndOfDay(now);
  const sevenDaysAgo = new Date(todayStart);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();

  const [
    totalEmployees,
    activeEmployees,
    todayAttendance,
    pendingLeaveRequests,
    approvedLeavesToday,
    currentPayroll,
    departmentAgg,
    departments,
    recentAttendance,
    recentLogs,
    activeEmployeeDates,
  ] = await Promise.all([
    Employee.countDocuments(),
    Employee.countDocuments({
      employmentStatus: { $in: ['ACTIVE', 'PROBATION'] },
    }),
    Attendance.find({
      date: { $gte: todayStart, $lte: todayEnd },
    }).lean(),
    LeaveApplication.countDocuments({ status: 'PENDING' }),
    LeaveApplication.countDocuments({
      status: 'APPROVED',
      startDate: { $lte: todayEnd },
      endDate: { $gte: todayStart },
    }),
    Payroll.findOne({ month: currentMonth, year: currentYear }).lean(),
    Employee.aggregate([
      { $match: { employmentStatus: { $in: ['ACTIVE', 'PROBATION', 'ON_LEAVE'] } } },
      { $group: { _id: '$department', count: { $sum: 1 } } },
    ]),
    Department.find({ isActive: true }).select('name').lean(),
    Attendance.find({
      date: { $gte: sevenDaysAgo, $lte: todayEnd },
    }).lean(),
    AuditLog.find().sort({ createdAt: -1 }).limit(8).lean(),
    Employee.find({
      employmentStatus: { $in: ['ACTIVE', 'PROBATION', 'ON_LEAVE'] },
    })
      .select('firstName lastName employeeCode profilePhoto dateOfBirth joiningDate department')
      .populate('department', 'name')
      .lean(),
  ]);

  let presentToday = 0;
  let absentToday = 0;
  let onLeaveFromAttendance = 0;
  let lateArrivals = 0;

  for (const rec of todayAttendance) {
    if (rec.status === 'PRESENT' || rec.status === 'HALF_DAY') {
      presentToday += 1;
    } else if (rec.status === 'ABSENT') {
      absentToday += 1;
    } else if (rec.status === 'ON_LEAVE') {
      onLeaveFromAttendance += 1;
    }
    if (rec.isLate) {
      lateArrivals += 1;
    }
  }

  const employeesOnLeave = Math.max(onLeaveFromAttendance, approvedLeavesToday);

  const deptNameMap = new Map<string, string>();
  for (const d of departments) {
    deptNameMap.set(d._id.toString(), d.name);
  }

  const departmentWiseEmployees = departmentAgg.map((item) => ({
    department: item._id
      ? deptNameMap.get(item._id.toString()) || 'Other'
      : 'Unassigned',
    count: item.count as number,
  }));

  // Build 7-day attendance statistics
  const attendanceMap = new Map<
    string,
    { date: string; present: number; absent: number; onLeave: number; late: number }
  >();
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(todayStart);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    attendanceMap.set(key, {
      date: d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }),
      present: 0,
      absent: 0,
      onLeave: 0,
      late: 0,
    });
  }

  for (const rec of recentAttendance) {
    const key = new Date(rec.date).toISOString().slice(0, 10);
    const bucket = attendanceMap.get(key);
    if (!bucket) continue;
    if (rec.status === 'PRESENT' || rec.status === 'HALF_DAY') {
      bucket.present += 1;
    } else if (rec.status === 'ABSENT') {
      bucket.absent += 1;
    } else if (rec.status === 'ON_LEAVE') {
      bucket.onLeave += 1;
    }
    if (rec.isLate) {
      bucket.late += 1;
    }
  }

  const normalizedEmployees = activeEmployeeDates.map((e) => ({
    _id: e._id,
    firstName: e.firstName,
    lastName: e.lastName,
    employeeCode: e.employeeCode,
    profilePhoto: e.profilePhoto,
    dateOfBirth: e.dateOfBirth,
    joiningDate: e.joiningDate,
    department: e.department as unknown as { name?: string } | null,
  }));

  return {
    kpis: {
      totalEmployees,
      activeEmployees,
      presentToday,
      absentToday,
      employeesOnLeave,
      pendingLeaveRequests,
      lateArrivals,
    },
    monthlyPayrollSummary: currentPayroll
      ? {
          month: currentPayroll.month,
          year: currentPayroll.year,
          status: currentPayroll.status,
          totalEmployees: currentPayroll.totalEmployees,
          totalGrossPay: currentPayroll.totalGrossPay,
          totalDeductions: currentPayroll.totalDeductions,
          totalNetPay: currentPayroll.totalNetPay,
        }
      : {
          month: currentMonth,
          year: currentYear,
          status: 'NOT_STARTED',
          totalEmployees: 0,
          totalGrossPay: 0,
          totalDeductions: 0,
          totalNetPay: 0,
        },
    departmentWiseEmployees,
    attendanceStatistics: Array.from(attendanceMap.values()),
    recentActivities: recentLogs.map((log) => ({
      id: log._id.toString(),
      actorEmail: log.actorEmail,
      actorRole: log.actorRole,
      action: log.action,
      module: log.module,
      description: log.description,
      createdAt: log.createdAt,
    })),
    upcomingBirthdays: getUpcomingMonthDayMatches(
      normalizedEmployees,
      'dateOfBirth',
      30
    ),
    workAnniversaries: getUpcomingMonthDayMatches(
      normalizedEmployees,
      'joiningDate',
      30
    ),
  };
}
