import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { hashPassword } from '@/lib/auth';
import { checkPermissionInMap, type SessionUser } from '@/lib/rbac';
import { Employee } from '@/models/Employee';
import { Role } from '@/models/Role';
import { User } from '@/models/User';
import {
  actOnLeave,
  applyForLeave,
  ensureDefaultLeaveTypes,
  getLeaveBalancesForEmployee,
  listLeaves,
  syncLeaveTypesFromCompanyPolicy,
} from '@/services/leave.service';

let mongoServer: MongoMemoryServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongoServer.getUri();
  await mongoose.connect(process.env.MONGODB_URI);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('Employee Leave Application Workflow', () => {
  it('allows an employee to apply for leave, prevents overlaps, tracks balances, and supports cancel/approve', async () => {
    const empRole = await Role.create({
      name: 'Employee',
      code: 'EMPLOYEE',
      isSystem: true,
      isActive: true,
    });
    const hrRole = await Role.create({
      name: 'HR Manager',
      code: 'HR_MANAGER',
      isSystem: true,
      isActive: true,
    });

    const emp1 = await Employee.create({
      employeeCode: 'EMP001',
      firstName: 'Aarav',
      lastName: 'Sharma',
      email: 'aarav@company.com',
      mobileNumber: '9876543210',
      joiningDate: new Date('2025-01-01T00:00:00.000Z'),
      employmentType: 'FULL_TIME',
      employmentStatus: 'ACTIVE',
    });

    const emp2 = await Employee.create({
      employeeCode: 'EMP002',
      firstName: 'Priya',
      lastName: 'Verma',
      email: 'priya@company.com',
      mobileNumber: '9876543211',
      joiningDate: new Date('2025-01-01T00:00:00.000Z'),
      employmentType: 'FULL_TIME',
      employmentStatus: 'ACTIVE',
    });

    const passwordHash = await hashPassword('Pass@123');
    const user1 = await User.create({
      email: 'aarav@company.com',
      passwordHash,
      firstName: 'Aarav',
      lastName: 'Sharma',
      role: empRole._id,
      employee: emp1._id,
    });

    const hrUser = await User.create({
      email: 'hr@company.com',
      passwordHash,
      firstName: 'Neha',
      lastName: 'Kapoor',
      role: hrRole._id,
    });

    const employeeActor: SessionUser = {
      id: user1._id.toString(),
      email: user1.email,
      firstName: user1.firstName,
      lastName: user1.lastName,
      roleId: empRole._id.toString(),
      roleCode: 'EMPLOYEE',
      roleName: 'Employee',
      isSuperAdmin: false,
      employeeId: emp1._id.toString(),
      permissions: {
        LEAVE: { VIEW: true, CREATE: true },
      },
    };

    const hrActor: SessionUser = {
      id: hrUser._id.toString(),
      email: hrUser.email,
      firstName: hrUser.firstName,
      lastName: hrUser.lastName,
      roleId: hrRole._id.toString(),
      roleCode: 'HR_MANAGER',
      roleName: 'HR Manager',
      isSuperAdmin: false,
      permissions: {
        LEAVE: { VIEW: true, CREATE: true, APPROVE: true, REJECT: true },
      },
    };

    const leaveTypes = await ensureDefaultLeaveTypes();
    expect(leaveTypes.length).toBeGreaterThanOrEqual(4);
    const casual = leaveTypes.find((lt) => lt.code === 'CL')!;
    const sick = leaveTypes.find((lt) => lt.code === 'SL')!;

    // 1. Employee applies for 2-day Casual Leave
    const created = await applyForLeave(employeeActor, {
      leaveTypeId: casual._id.toString(),
      startDate: '2026-12-15',
      endDate: '2026-12-16',
      isHalfDay: false,
      reason: 'Attending family function out of town',
    });
    expect(created).toBeTruthy();
    expect(created!.totalDays).toBe(2);
    expect(created!.status).toBe('PENDING');

    // 2. Overlapping leave should be rejected
    await expect(
      applyForLeave(employeeActor, {
        leaveTypeId: sick._id.toString(),
        startDate: '2026-12-16',
        endDate: '2026-12-17',
        isHalfDay: false,
        reason: 'Medical appointment',
      })
    ).rejects.toThrow(/overlapping/i);

    // 3. Employee cannot apply on behalf of another employee
    await expect(
      applyForLeave(employeeActor, {
        leaveTypeId: casual._id.toString(),
        startDate: '2026-12-20',
        endDate: '2026-12-20',
        isHalfDay: false,
        reason: 'Personal work',
        employeeId: emp2._id.toString(),
      })
    ).rejects.toThrow(/only apply leave for yourself/i);

    // 4. Balance reflects 2 pending days for Casual Leave
    const balances = await getLeaveBalancesForEmployee(emp1._id.toString(), 2026);
    const casualBal = balances.find((b) => b.leaveType.code === 'CL')!;
    expect(casualBal.pendingDays).toBe(2);
    expect(casualBal.remainingDays).toBe(casual.daysPerYear - 2);

    // 5. Employee cannot approve their own leave
    await expect(
      actOnLeave(employeeActor, created!._id.toString(), { action: 'APPROVE' })
    ).rejects.toThrow(/permission/i);

    // 6. HR approves the leave
    const approved = await actOnLeave(hrActor, created!._id.toString(), {
      action: 'APPROVE',
      comments: 'Approved',
    });
    expect(approved.status).toBe('APPROVED');

    // 7. Employee applies for half-day Sick Leave and then cancels it
    const halfDay = await applyForLeave(employeeActor, {
      leaveTypeId: sick._id.toString(),
      startDate: '2026-12-22',
      endDate: '2026-12-22',
      isHalfDay: true,
      reason: 'Dental checkup in the morning',
    });
    expect(halfDay!.totalDays).toBe(0.5);

    const cancelled = await actOnLeave(employeeActor, halfDay!._id.toString(), {
      action: 'CANCEL',
    });
    expect(cancelled.status).toBe('CANCELLED');

    // 8. Employee lists only their own leaves
    const listed = await listLeaves(employeeActor, { page: 1, limit: 15, scope: 'all' });
    expect(listed.canViewAll).toBe(false);
    expect(listed.items.length).toBe(2);

    // 9. Syncing CompanySetting leavePolicy updates LeaveType quotas & balances
    await syncLeaveTypesFromCompanyPolicy({
      casualLeaveDays: 18,
      sickLeaveDays: 8,
      earnedLeaveDays: 20,
      lossOfPayDays: 0,
    });
    const updatedBalances = await getLeaveBalancesForEmployee(emp1._id.toString(), 2026);
    const updatedCL = updatedBalances.find((b) => b.leaveType.code === 'CL')!;
    const updatedSL = updatedBalances.find((b) => b.leaveType.code === 'SL')!;
    const updatedEL = updatedBalances.find((b) => b.leaveType.code === 'EL')!;
    expect(updatedCL.totalAllowed).toBe(18);
    expect(updatedCL.remainingDays).toBe(16); // 18 - 2 approved
    expect(updatedSL.totalAllowed).toBe(8);
    expect(updatedEL.totalAllowed).toBe(20);

    // 10. Weekly leave days (Sat/Sun) are excluded when applying across a weekend
    // 2026-12-18 (Fri) to 2026-12-21 (Mon) -> Fri + Mon = 2 working days
    const crossWeekend = await applyForLeave(employeeActor, {
      leaveTypeId: casual._id.toString(),
      startDate: '2026-12-18',
      endDate: '2026-12-21',
      isHalfDay: false,
      reason: 'Long weekend travel',
    });
    expect(crossWeekend!.totalDays).toBe(2);

    // Applying solely on a weekly leave day (Sunday 2026-12-27) fails
    await expect(
      applyForLeave(employeeActor, {
        leaveTypeId: casual._id.toString(),
        startDate: '2026-12-27',
        endDate: '2026-12-27',
        isHalfDay: false,
        reason: 'Sunday test',
      })
    ).rejects.toThrow(/weekly leave/i);

    // 11. VIEW_OWN vs VIEW_ALL scoping
    const ownOnlyPerms = { LEAVE: { VIEW_OWN: true, CREATE: true } };
    const allViewPerms = { LEAVE: { VIEW_ALL: true } };
    expect(checkPermissionInMap(ownOnlyPerms, 'LEAVE', 'VIEW')).toBe(true);
    expect(checkPermissionInMap(ownOnlyPerms, 'LEAVE', 'VIEW_OWN')).toBe(true);
    expect(checkPermissionInMap(ownOnlyPerms, 'LEAVE', 'VIEW_ALL')).toBe(false);
    expect(checkPermissionInMap(allViewPerms, 'LEAVE', 'VIEW')).toBe(true);
    expect(checkPermissionInMap(allViewPerms, 'LEAVE', 'VIEW_ALL')).toBe(true);

    const emp2Actor: SessionUser = {
      id: new mongoose.Types.ObjectId().toString(),
      email: 'priya@company.com',
      firstName: 'Priya',
      lastName: 'Verma',
      roleId: empRole._id.toString(),
      roleCode: 'EMPLOYEE',
      roleName: 'Employee',
      isSuperAdmin: false,
      employeeId: emp2._id.toString(),
      permissions: ownOnlyPerms,
    };
    await applyForLeave(emp2Actor, {
      leaveTypeId: casual._id.toString(),
      startDate: '2026-12-23',
      endDate: '2026-12-23',
      isHalfDay: false,
      reason: 'Priya personal leave',
    });

    const emp2Listed = await listLeaves(emp2Actor, { page: 1, limit: 15, scope: 'all' });
    expect(emp2Listed.canViewAll).toBe(false);
    expect(emp2Listed.items.length).toBe(1);

    const hrViewerActor: SessionUser = {
      ...hrActor,
      permissions: { LEAVE: { VIEW_ALL: true } },
    };
    const hrListed = await listLeaves(hrViewerActor, { page: 1, limit: 15, scope: 'all' });
    expect(hrListed.canViewAll).toBe(true);
    expect(hrListed.items.length).toBeGreaterThanOrEqual(4);
  });
});
