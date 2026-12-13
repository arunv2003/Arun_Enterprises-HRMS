import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { z } from 'zod';
import { apiCreated, apiPaginated, apiSuccess } from '@/lib/api-response';
import { connectDB } from '@/lib/db';
import { ForbiddenError, handleApiError, ValidationError } from '@/lib/errors';
import { checkPermissionInMap, requirePermission } from '@/lib/rbac';
import { Attendance } from '@/models/Attendance';
import { Branch } from '@/models/Branch';
import { CompanySetting } from '@/models/CompanySetting';
import { Employee } from '@/models/Employee';
import { Holiday } from '@/models/Holiday';
import { Shift } from '@/models/Shift';
import { recordAuditLog } from '@/services/audit.service';

const markAttendanceSchema = z.object({
  action: z.enum(['CHECK_IN', 'CHECK_OUT', 'MANUAL']).default('CHECK_IN'),
  employeeId: z.string().trim().optional(),
  date: z.string().trim().optional(),
  status: z
    .enum(['PRESENT', 'ABSENT', 'HALF_DAY', 'ON_LEAVE', 'HOLIDAY', 'WEEKEND'])
    .default('PRESENT'),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  notes: z.string().trim().max(300, 'Notes must be at most 300 characters').optional(),
});

function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function getMinutesInTimeZone(date: Date, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24;
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    return hour * 60 + minute;
  } catch {
    return date.getUTCHours() * 60 + date.getUTCMinutes();
  }
}

function parseShiftMinutes(hhmm: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function toDayStart(dateStr?: string): Date {
  const isoDay = (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr))
    ? dateStr
    : new Date().toISOString().slice(0, 10);
  return new Date(`${isoDay}T00:00:00.000Z`);
}

interface EmployeeOptionItem {
  _id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
  branch?: string;
}

async function resolveActorEmployeeId(
  userId: string,
  sessionEmployeeId?: string,
  email?: string
): Promise<string | undefined> {
  if (sessionEmployeeId) return sessionEmployeeId;
  const byUser = await Employee.findOne({ user: userId }).select('_id').lean();
  if (byUser?._id) return byUser._id.toString();
  if (email) {
    const byEmail = await Employee.findOne({ email: email.toLowerCase() })
      .select('_id')
      .lean();
    if (byEmail?._id) return byEmail._id.toString();
  }
  return undefined;
}

async function getSubordinateEmployees(
  managerEmployeeId: string
): Promise<EmployeeOptionItem[]> {
  const visited = new Set<string>([managerEmployeeId]);
  const subordinates: EmployeeOptionItem[] = [];
  let frontier: string[] = [managerEmployeeId];

  while (frontier.length > 0) {
    const directReports = await Employee.find({
      reportingManager: { $in: frontier },
    })
      .select('_id firstName lastName employeeCode branch')
      .lean();

    const nextFrontier: string[] = [];
    for (const emp of directReports) {
      const id = emp._id.toString();
      if (visited.has(id)) continue;
      visited.add(id);
      subordinates.push({
        _id: id,
        firstName: emp.firstName,
        lastName: emp.lastName,
        employeeCode: emp.employeeCode,
        branch: emp.branch ? emp.branch.toString() : undefined,
      });
      nextFrontier.push(id);
    }
    frontier = nextFrontier;
  }

  subordinates.sort((a, b) =>
    `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)
  );
  return subordinates;
}

function buildBranchHolidayFilter(
  baseFilter: Record<string, unknown>,
  branchIds: string[]
): Record<string, unknown> {
  const uniqueBranches = Array.from(new Set(branchIds.filter(Boolean)));
  if (uniqueBranches.length === 0) {
    return {
      ...baseFilter,
      $or: [{ branch: null }, { branch: { $exists: false } }],
    };
  }
  return {
    ...baseFilter,
    $or: [
      { branch: null },
      { branch: { $exists: false } },
      { branch: { $in: uniqueBranches } },
    ],
  };
}

export async function GET(req: NextRequest) {
  try {
    const actor = await requirePermission('ATTENDANCE', 'VIEW');
    await connectDB();

    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 15)));
    const statusParam = searchParams.get('status');
    const monthParam = searchParams.get('month'); // YYYY-MM
    const employeeIdParam = searchParams.get('employeeId')?.trim() || '';

    if (employeeIdParam && !mongoose.Types.ObjectId.isValid(employeeIdParam)) {
      throw new ValidationError('Invalid employeeId filter');
    }

    const canViewAll =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'ATTENDANCE', 'VIEW_ALL');

    const myEmployeeId = await resolveActorEmployeeId(
      actor.id,
      actor.employeeId,
      actor.email
    );

    const subordinates =
      !canViewAll && myEmployeeId
        ? await getSubordinateEmployees(myEmployeeId)
        : [];
    const isReportingManager = !canViewAll && subordinates.length > 0;
    const canSelectEmployee = canViewAll || isReportingManager;

    let employeeOptions: Array<{
      _id: string;
      firstName: string;
      lastName: string;
      employeeCode: string;
    }> = [];

    const filter: Record<string, unknown> = {};
    let selectedBranchIds: string[] | null = null;

    if (canViewAll) {
      const allEmployees = await Employee.find({
        employmentStatus: { $in: ['ACTIVE', 'PROBATION', 'ON_LEAVE'] },
      })
        .select('_id firstName lastName employeeCode branch')
        .sort({ firstName: 1, lastName: 1 })
        .lean();

      employeeOptions = allEmployees.map((emp) => ({
        _id: emp._id.toString(),
        firstName: emp.firstName,
        lastName: emp.lastName,
        employeeCode: emp.employeeCode,
      }));

      if (employeeIdParam) {
        filter.employee = employeeIdParam;
        const targetEmp = await Employee.findById(employeeIdParam)
          .select('branch')
          .lean();
        selectedBranchIds = targetEmp?.branch ? [targetEmp.branch.toString()] : [];
      }
    } else if (isReportingManager && myEmployeeId) {
      const myEmpDoc = await Employee.findById(myEmployeeId)
        .select('_id firstName lastName employeeCode branch')
        .lean();

      const selfOption = myEmpDoc
        ? {
            _id: myEmpDoc._id.toString(),
            firstName: myEmpDoc.firstName,
            lastName: myEmpDoc.lastName,
            employeeCode: myEmpDoc.employeeCode,
            branch: myEmpDoc.branch ? myEmpDoc.branch.toString() : undefined,
          }
        : null;

      const teamOptions = selfOption ? [selfOption, ...subordinates] : subordinates;
      const allowedIdSet = new Set(teamOptions.map((e) => e._id));

      employeeOptions = teamOptions.map(({ _id, firstName, lastName, employeeCode }) => ({
        _id,
        firstName,
        lastName,
        employeeCode,
      }));

      if (employeeIdParam) {
        if (!allowedIdSet.has(employeeIdParam)) {
          throw new ForbiddenError(
            'You can only view attendance for yourself or your reporting employees'
          );
        }
        filter.employee = employeeIdParam;
        const targetOpt = teamOptions.find((e) => e._id === employeeIdParam);
        selectedBranchIds = targetOpt?.branch ? [targetOpt.branch] : [];
      } else {
        filter.employee = { $in: Array.from(allowedIdSet) };
        selectedBranchIds = teamOptions
          .map((e) => e.branch)
          .filter((b): b is string => Boolean(b));
      }
    } else {
      if (!myEmployeeId) {
        return apiPaginated([], { page, limit, total: 0, totalPages: 1 });
      }
      if (employeeIdParam && employeeIdParam !== myEmployeeId) {
        throw new ForbiddenError('You can only view your own attendance');
      }
      filter.employee = myEmployeeId;
      const empBranchDoc = await Employee.findById(myEmployeeId)
        .select('branch')
        .lean();
      selectedBranchIds = empBranchDoc?.branch
        ? [empBranchDoc.branch.toString()]
        : [];
    }

    if (statusParam) {
      filter.status = statusParam;
    }

    let monthStart: Date;
    let monthEnd: Date;
    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      const y = Number(monthParam.slice(0, 4));
      const m = Number(monthParam.slice(5, 7));
      monthStart = new Date(Date.UTC(y, m - 1, 1));
      monthEnd = new Date(Date.UTC(y, m, 1));
      filter.date = { $gte: monthStart, $lt: monthEnd };
    } else {
      const now = new Date();
      monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    }

    const todayDate = toDayStart();

    const baseHolidayFilter: Record<string, unknown> = {
      isActive: true,
      date: { $gte: monthStart, $lt: monthEnd },
    };
    const holidayFilter =
      selectedBranchIds !== null
        ? buildBranchHolidayFilter(baseHolidayFilter, selectedBranchIds)
        : baseHolidayFilter;

    const [items, total, todayRecord, companySetting, holidays] = await Promise.all([
      Attendance.find(filter)
        .populate('employee', 'firstName lastName employeeCode')
        .sort({ date: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Attendance.countDocuments(filter),
      myEmployeeId
        ? Attendance.findOne({ employee: myEmployeeId, date: todayDate }).lean()
        : Promise.resolve(null),
      CompanySetting.findOne().select('workingDays').lean(),
      Holiday.find(holidayFilter)
        .select('name date type branch')
        .populate('branch', 'name')
        .sort({ date: 1 })
        .lean(),
    ]);

    const workingDays =
      Array.isArray(companySetting?.workingDays) && companySetting.workingDays.length > 0
        ? companySetting.workingDays
        : ['MON', 'TUE', 'WED', 'THU', 'FRI'];

    return apiSuccess({
      items,
      todayRecord,
      canViewAll,
      isReportingManager,
      canSelectEmployee,
      myEmployeeId: myEmployeeId ?? null,
      employeeOptions,
      workingDays,
      holidays,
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
    const actor = await requirePermission('ATTENDANCE', 'CREATE');
    await connectDB();

    const parsed = markAttendanceSchema.parse(await req.json());
    const myEmployeeId = await resolveActorEmployeeId(actor.id, actor.employeeId);

    const canManageOthers =
      actor.isSuperAdmin ||
      checkPermissionInMap(actor.permissions, 'ATTENDANCE', 'EDIT') ||
      checkPermissionInMap(actor.permissions, 'ATTENDANCE', 'MANAGE');

    let targetEmployeeId = myEmployeeId;
    if (parsed.employeeId && parsed.employeeId !== myEmployeeId) {
      if (!canManageOthers) {
        throw new ForbiddenError('You can only mark your own attendance');
      }
      targetEmployeeId = parsed.employeeId;
    }

    if (!targetEmployeeId) {
      throw new ValidationError(
        'No employee profile is linked to your account. Please contact HR.'
      );
    }

    const targetDate = toDayStart(
      parsed.action === 'MANUAL' && canManageOthers ? parsed.date : undefined
    );
    const now = new Date();

    let computedDistanceMeters: number | undefined;
    if (parsed.action === 'CHECK_IN' || parsed.action === 'CHECK_OUT') {
      const empDoc = await Employee.findById(targetEmployeeId)
        .select('branch')
        .lean();
      if (empDoc?.branch) {
        const branchDoc = await Branch.findById(empDoc.branch)
          .select('name latitude longitude radius')
          .lean();
        if (
          branchDoc &&
          typeof branchDoc.latitude === 'number' &&
          typeof branchDoc.longitude === 'number'
        ) {
          if (
            typeof parsed.latitude !== 'number' ||
            typeof parsed.longitude !== 'number'
          ) {
            throw new ValidationError(
              `Location access is required to mark attendance at branch "${branchDoc.name}".`
            );
          }
          computedDistanceMeters = Math.round(
            calculateDistanceMeters(
              parsed.latitude,
              parsed.longitude,
              branchDoc.latitude,
              branchDoc.longitude
            )
          );
          const allowedRadius = branchDoc.radius ?? 100;
          if (computedDistanceMeters > allowedRadius) {
            throw new ValidationError(
              `You are outside your assigned branch (${branchDoc.name}) radius. Current distance: ${computedDistanceMeters}m, Allowed radius: ${allowedRadius}m.`
            );
          }
        }
      }
    }

    if (parsed.action === 'CHECK_OUT') {
      const existing = await Attendance.findOne({
        employee: targetEmployeeId,
        date: targetDate,
      });
      if (!existing || !existing.checkIn) {
        throw new ValidationError('Please check in first before checking out');
      }
      if (existing.checkOut) {
        throw new ValidationError('You have already checked out for today');
      }

      existing.checkOut = now;
      existing.workMinutes = Math.max(
        0,
        Math.round((now.getTime() - existing.checkIn.getTime()) / 60000)
      );
      if (typeof parsed.latitude === 'number') existing.latitude = parsed.latitude;
      if (typeof parsed.longitude === 'number') existing.longitude = parsed.longitude;
      if (typeof computedDistanceMeters === 'number') {
        existing.distanceMeters = computedDistanceMeters;
      }
      if (parsed.notes) {
        existing.notes = parsed.notes;
      }
      await existing.save();

      await recordAuditLog({
        actorUserId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.roleCode,
        action: 'UPDATE',
        module: 'ATTENDANCE',
        resourceType: 'Attendance',
        resourceId: existing._id.toString(),
        description: `Checked out at ${now.toISOString()}`,
      });

      return apiSuccess(existing);
    }

    if (parsed.action === 'MANUAL') {
      if (!canManageOthers) {
        throw new ForbiddenError('Manual attendance entry requires EDIT permission');
      }
      const record = await Attendance.findOneAndUpdate(
        { employee: targetEmployeeId, date: targetDate },
        {
          employee: targetEmployeeId,
          date: targetDate,
          status: parsed.status,
          isManual: true,
          ...(parsed.notes ? { notes: parsed.notes } : {}),
        },
        { upsert: true, new: true }
      ).lean();

      await recordAuditLog({
        actorUserId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.roleCode,
        action: 'CREATE',
        module: 'ATTENDANCE',
        resourceType: 'Attendance',
        resourceId: record._id.toString(),
        description: `Marked manual attendance (${parsed.status}) for ${targetDate.toISOString().slice(0, 10)}`,
      });

      return apiCreated(record);
    }

    // Default: CHECK_IN
    const existing = await Attendance.findOne({
      employee: targetEmployeeId,
      date: targetDate,
    }).lean();

    if (existing?.checkIn) {
      throw new ValidationError('Attendance is already marked for today');
    }

    let shiftId: string | undefined;
    let isLate = false;
    let lateMinutes = 0;

    const [empForShift, companySetting] = await Promise.all([
      Employee.findById(targetEmployeeId).select('shift').lean(),
      CompanySetting.findOne().select('timezone').lean(),
    ]);

    if (empForShift?.shift) {
      const shiftDoc = await Shift.findById(empForShift.shift)
        .select('startTime graceMinutes isActive')
        .lean();
      if (shiftDoc && shiftDoc.isActive) {
        shiftId = shiftDoc._id.toString();
        const shiftStartMins = parseShiftMinutes(shiftDoc.startTime);
        if (shiftStartMins !== null) {
          const tz = companySetting?.timezone || 'Asia/Kolkata';
          const checkInMins = getMinutesInTimeZone(now, tz);
          const graceCutoff = shiftStartMins + (shiftDoc.graceMinutes ?? 0);
          if (checkInMins > graceCutoff) {
            isLate = true;
            lateMinutes = Math.max(1, checkInMins - shiftStartMins);
          }
        }
      }
    }

    const created = await Attendance.create({
      employee: targetEmployeeId,
      date: targetDate,
      ...(shiftId ? { shift: shiftId } : {}),
      checkIn: now,
      status: 'PRESENT',
      isLate,
      lateMinutes,
      isManual: false,
      ...(typeof parsed.latitude === 'number' ? { latitude: parsed.latitude } : {}),
      ...(typeof parsed.longitude === 'number' ? { longitude: parsed.longitude } : {}),
      ...(typeof computedDistanceMeters === 'number'
        ? { distanceMeters: computedDistanceMeters }
        : {}),
      notes: parsed.notes,
    });

    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'CREATE',
      module: 'ATTENDANCE',
      resourceType: 'Attendance',
      resourceId: created._id.toString(),
      description: `Marked attendance (Check-In${isLate ? `, Late by ${lateMinutes}m` : ''}) for ${targetDate.toISOString().slice(0, 10)}`,
    });

    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
