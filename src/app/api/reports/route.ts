import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { handleApiError } from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import { Asset } from '@/models/Asset';
import { Attendance } from '@/models/Attendance';
import { Candidate } from '@/models/Candidate';
import { Department } from '@/models/Department';
import { Employee } from '@/models/Employee';
import { Expense } from '@/models/Expense';
import { JobOpening } from '@/models/JobOpening';
import { LeaveApplication } from '@/models/LeaveApplication';
import '@/models/LeaveType';
import { Payroll } from '@/models/Payroll';
import { Payslip } from '@/models/Payslip';
import { PerformanceReview } from '@/models/PerformanceReview';
import { TrainingEnrollment } from '@/models/TrainingEnrollment';
import { TrainingProgram } from '@/models/TrainingProgram';

export async function GET(req: NextRequest) {
  try {
    const actor = await requirePermission('REPORT', 'VIEW');
    await connectDB();

    const now = new Date();
    const { searchParams } = req.nextUrl;
    const month = Math.min(
      12,
      Math.max(1, Number(searchParams.get('month') || now.getMonth() + 1))
    );
    const year = Math.min(
      2100,
      Math.max(2000, Number(searchParams.get('year') || now.getFullYear()))
    );
    const departmentId = searchParams.get('department')?.trim() || '';

    const empFilter: Record<string, unknown> = {};
    if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) {
      empFilter.department = new mongoose.Types.ObjectId(departmentId);
    }

    const monthStart = new Date(Date.UTC(year, month - 1, 1));
    const monthEnd = new Date(Date.UTC(year, month, 1));
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const yearEnd = new Date(Date.UTC(year + 1, 0, 1));

    const [
      departments,
      employees,
      validPayrollIds,
      yearlyPayrolls,
      openJobsCount,
      candidateCount,
      hiredCount,
      reviewStats,
      programCount,
      enrollmentStats,
    ] = await Promise.all([
      Department.find({ isActive: true }).select('name code').sort({ name: 1 }).lean(),
      Employee.find(empFilter)
        .select('_id firstName lastName employeeCode employmentStatus employmentType department')
        .populate('department', 'name code')
        .lean(),
      Payroll.distinct('_id'),
      Payroll.find({ year }).sort({ month: 1 }).lean(),
      JobOpening.countDocuments({ status: 'OPEN' }),
      Candidate.countDocuments(),
      Candidate.countDocuments({ stage: 'HIRED' }),
      PerformanceReview.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            approved: { $sum: { $cond: [{ $eq: ['$status', 'APPROVED'] }, 1, 0] } },
            avgRating: { $avg: '$finalRating' },
          },
        },
      ]),
      TrainingProgram.countDocuments(),
      TrainingEnrollment.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
          },
        },
      ]),
    ]);

    const empIds = employees.map((e) => e._id);
    const empMatch = empIds.length > 0 ? { $in: empIds } : { $in: [] };

    const [
      attendanceRecords,
      leaveApps,
      monthPayslips,
      expenseAgg,
      assetAgg,
    ] = await Promise.all([
      Attendance.find({
        employee: empMatch,
        date: { $gte: monthStart, $lt: monthEnd },
      })
        .select('employee status isLate')
        .lean(),
      LeaveApplication.find({
        employee: empMatch,
        startDate: { $gte: yearStart, $lt: yearEnd },
      })
        .populate('leaveType', 'name code isPaid')
        .select('employee leaveType totalDays status')
        .lean(),
      Payslip.find({
        payroll: { $in: validPayrollIds },
        employee: empMatch,
        month,
        year,
      })
        .populate('employee', 'firstName lastName employeeCode')
        .lean(),
      Expense.aggregate([
        { $match: { employee: empMatch } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            amount: { $sum: '$amount' },
          },
        },
      ]),
      Asset.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            value: { $sum: { $ifNull: ['$purchaseCost', 0] } },
          },
        },
      ]),
    ]);

    // 1. Workforce analytics
    const deptCounts = new Map<string, number>();
    const empTypeCounts = new Map<string, number>();
    let activeEmployees = 0;

    for (const emp of employees) {
      if (['ACTIVE', 'PROBATION', 'ON_LEAVE'].includes(emp.employmentStatus)) {
        activeEmployees += 1;
      }
      const deptName =
        (emp.department as unknown as { name?: string } | null)?.name ?? 'Unassigned';
      deptCounts.set(deptName, (deptCounts.get(deptName) ?? 0) + 1);
      empTypeCounts.set(
        emp.employmentType,
        (empTypeCounts.get(emp.employmentType) ?? 0) + 1
      );
    }

    const headcountByDepartment = Array.from(deptCounts.entries()).map(([name, count]) => ({
      name,
      count,
    }));
    const headcountByType = Array.from(empTypeCounts.entries()).map(([name, value]) => ({
      name: name.replace(/_/g, ' '),
      value,
    }));

    // 2. Attendance analytics
    const attStatusCounts = {
      PRESENT: 0,
      HALF_DAY: 0,
      ABSENT: 0,
      ON_LEAVE: 0,
      LATE: 0,
    };
    const attByEmpMap = new Map<
      string,
      {
        employeeCode: string;
        name: string;
        present: number;
        halfDay: number;
        absent: number;
        onLeave: number;
        late: number;
      }
    >();
    for (const emp of employees) {
      attByEmpMap.set(emp._id.toString(), {
        employeeCode: emp.employeeCode,
        name: `${emp.firstName} ${emp.lastName}`,
        present: 0,
        halfDay: 0,
        absent: 0,
        onLeave: 0,
        late: 0,
      });
    }
    for (const rec of attendanceRecords) {
      const row = attByEmpMap.get(rec.employee.toString());
      if (rec.status === 'PRESENT') {
        attStatusCounts.PRESENT += 1;
        if (row) row.present += 1;
      } else if (rec.status === 'HALF_DAY') {
        attStatusCounts.HALF_DAY += 1;
        if (row) row.halfDay += 1;
      } else if (rec.status === 'ABSENT') {
        attStatusCounts.ABSENT += 1;
        if (row) row.absent += 1;
      } else if (rec.status === 'ON_LEAVE') {
        attStatusCounts.ON_LEAVE += 1;
        if (row) row.onLeave += 1;
      }
      if (rec.isLate) {
        attStatusCounts.LATE += 1;
        if (row) row.late += 1;
      }
    }

    // 3. Leave analytics
    const leaveByTypeMap = new Map<string, { name: string; days: number; count: number }>();
    const leaveByStatus: Record<string, number> = {
      PENDING: 0,
      APPROVED: 0,
      REJECTED: 0,
      CANCELLED: 0,
    };
    for (const lv of leaveApps) {
      leaveByStatus[lv.status] = (leaveByStatus[lv.status] ?? 0) + 1;
      const lt = lv.leaveType as unknown as { name?: string } | null;
      const typeName = lt?.name ?? 'Other';
      const entry = leaveByTypeMap.get(typeName) ?? { name: typeName, days: 0, count: 0 };
      entry.count += 1;
      if (lv.status === 'APPROVED') entry.days += lv.totalDays ?? 0;
      leaveByTypeMap.set(typeName, entry);
    }

    // 4. Payroll & Statutory analytics
    const payrollTrendMap = new Map(
      yearlyPayrolls.map((p) => [
        p.month,
        {
          month: p.month,
          grossPay: p.totalGrossPay ?? 0,
          deductions: p.totalDeductions ?? 0,
          netPay: p.totalNetPay ?? 0,
        },
      ])
    );
    const MONTH_LABELS = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    const payrollTrend = MONTH_LABELS.map((label, idx) => {
      const m = payrollTrendMap.get(idx + 1);
      return {
        month: label,
        grossPay: m?.grossPay ?? 0,
        deductions: m?.deductions ?? 0,
        netPay: m?.netPay ?? 0,
      };
    });

    const statutoryTotals = monthPayslips.reduce(
      (acc, s) => {
        acc.grossPay += s.grossPay ?? 0;
        acc.pfEmployee += s.pfEmployee ?? 0;
        acc.pfEmployer += s.pfEmployer ?? 0;
        acc.esiEmployee += s.esiEmployee ?? 0;
        acc.esiEmployer += s.esiEmployer ?? 0;
        acc.professionalTax += s.professionalTax ?? 0;
        acc.tds += s.tds ?? 0;
        acc.lossOfPay += s.lossOfPay ?? 0;
        acc.lateDeduction += s.lateDeduction ?? 0;
        acc.totalDeductions += s.totalDeductions ?? 0;
        acc.netPay += s.netPay ?? 0;
        return acc;
      },
      {
        grossPay: 0,
        pfEmployee: 0,
        pfEmployer: 0,
        esiEmployee: 0,
        esiEmployer: 0,
        professionalTax: 0,
        tds: 0,
        lossOfPay: 0,
        lateDeduction: 0,
        totalDeductions: 0,
        netPay: 0,
      }
    );

    const payrollRows = monthPayslips.map((s) => {
      const emp = s.employee as unknown as {
        firstName?: string;
        lastName?: string;
        employeeCode?: string;
      } | null;
      return {
        employeeCode: emp?.employeeCode ?? '—',
        name: emp ? `${emp.firstName} ${emp.lastName}` : '—',
        paidDays: s.paidDays ?? s.presentDays,
        lopDays: s.lopDays ?? 0,
        grossPay: s.grossPay ?? 0,
        pfEmployee: s.pfEmployee ?? 0,
        esiEmployee: s.esiEmployee ?? 0,
        professionalTax: s.professionalTax ?? 0,
        tds: s.tds ?? 0,
        lossOfPay: s.lossOfPay ?? 0,
        lateDeduction: s.lateDeduction ?? 0,
        netPay: s.netPay ?? 0,
        paymentStatus: s.paymentStatus,
      };
    });

    const expenseByStatus = expenseAgg.map((r) => ({
      status: r._id as string,
      count: r.count ?? 0,
      amount: r.amount ?? 0,
    }));

    const assetByStatus = assetAgg.map((r) => ({
      status: r._id as string,
      count: r.count ?? 0,
      value: r.value ?? 0,
    }));

    const canExport =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'REPORT', 'EXPORT') ||
      checkPermissionInMap(actor.permissions, 'REPORT', 'MANAGE');

    return apiSuccess({
      filters: { month, year, department: departmentId },
      departments,
      canExport,
      workforce: {
        totalEmployees: employees.length,
        activeEmployees,
        headcountByDepartment,
        headcountByType,
      },
      attendance: {
        summary: attStatusCounts,
        rows: Array.from(attByEmpMap.values()),
      },
      leave: {
        byStatus: leaveByStatus,
        byType: Array.from(leaveByTypeMap.values()),
      },
      payroll: {
        trend: payrollTrend,
        statutoryTotals,
        rows: payrollRows,
      },
      operations: {
        expenses: expenseByStatus,
        assets: assetByStatus,
        recruitment: {
          openJobs: openJobsCount,
          candidates: candidateCount,
          hired: hiredCount,
        },
        performance: {
          totalReviews: reviewStats[0]?.total ?? 0,
          approvedReviews: reviewStats[0]?.approved ?? 0,
          avgRating: reviewStats[0]?.avgRating
            ? Math.round(reviewStats[0].avgRating * 10) / 10
            : 0,
        },
        training: {
          programs: programCount,
          enrollments: enrollmentStats[0]?.total ?? 0,
          completed: enrollmentStats[0]?.completed ?? 0,
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
