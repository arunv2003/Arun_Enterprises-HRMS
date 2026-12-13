import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { MODULES, ROLES } from '@/config/constants';
import { hashPassword, signAuthToken, verifyAuthToken, verifyPassword } from '@/lib/auth';
import { canAccessEmployeeRecord, hasPermission, type SessionUser } from '@/lib/rbac';
import { Attendance } from '@/models/Attendance';
import { AuditLog } from '@/models/AuditLog';
import { Department } from '@/models/Department';
import { Employee } from '@/models/Employee';
import { Module } from '@/models/Module';
import { Role } from '@/models/Role';
import { User } from '@/models/User';
import { getDashboardData } from '@/services/dashboard.service';
import {
  backfillEmployeeCodes,
  createEmployee,
  deleteEmployee,
  getEmployeeSensitiveInfo,
  listEmployees,
  updateEmployeeSensitiveInfo,
} from '@/services/employee.service';
import {
  assignRoleToUser,
  createModule,
  createRole,
  deleteRole,
  duplicateRole,
  ensureDefaultRolesAndPermissions,
  getRoleWithPermissions,
  updateRole,
  updateRolePermissions,
} from '@/services/role.service';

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

describe('Dynamic RBAC & HRMS Foundation', () => {
  it('hashes and verifies passwords and signs/verifies JWT tokens', async () => {
    const hash = await hashPassword('SecurePass@123');
    expect(hash).not.toBe('SecurePass@123');
    expect(await verifyPassword('SecurePass@123', hash)).toBe(true);
    expect(await verifyPassword('WrongPass', hash)).toBe(false);

    const token = await signAuthToken({
      userId: '507f1f77bcf86cd799439011',
      email: 'test@company.com',
      roleCode: ROLES.HR_MANAGER,
      roleId: '507f1f77bcf86cd799439012',
    });

    const payload = await verifyAuthToken(token);
    expect(payload).not.toBeNull();
    expect(payload?.email).toBe('test@company.com');
    expect(payload?.roleCode).toBe(ROLES.HR_MANAGER);
  });

  it('seeds dynamic Module, Role, and RolePermission documents idempotently', async () => {
    await ensureDefaultRolesAndPermissions();
    await ensureDefaultRolesAndPermissions();

    const rolesCount = await Role.countDocuments();
    const modulesCount = await Module.countDocuments();

    expect(rolesCount).toBe(10);
    expect(modulesCount).toBe(23);
  });

  it('evaluates hasPermission(userId, module, action) dynamically from MongoDB', async () => {
    const empRole = await Role.findOne({ code: ROLES.EMPLOYEE });
    const payrollRole = await Role.findOne({ code: ROLES.PAYROLL_MANAGER });
    expect(empRole).not.toBeNull();
    expect(payrollRole).not.toBeNull();

    const hash = await hashPassword('Test@1234');
    const empUser = await User.create({
      email: 'emp1@company.com',
      passwordHash: hash,
      firstName: 'Emp',
      lastName: 'One',
      role: empRole!._id,
    });
    const payrollUser = await User.create({
      email: 'payroll1@company.com',
      passwordHash: hash,
      firstName: 'Payroll',
      lastName: 'Mgr',
      role: payrollRole!._id,
    });

    expect(await hasPermission(empUser._id.toString(), 'DASHBOARD', 'VIEW')).toBe(true);
    expect(await hasPermission(empUser._id.toString(), 'EMPLOYEE', 'CREATE')).toBe(false);
    expect(await hasPermission(empUser._id.toString(), 'PAYROLL', 'APPROVE')).toBe(false);

    expect(await hasPermission(payrollUser._id.toString(), 'PAYROLL', 'APPROVE')).toBe(true);
    expect(await hasPermission(payrollUser._id.toString(), 'EMPLOYEE', 'VIEW')).toBe(true);
    expect(await hasPermission(payrollUser._id.toString(), 'EMPLOYEE', 'DELETE')).toBe(false);
  });

  it('supports dynamic module creation, role duplication, permission updates, and audit logging', async () => {
    const superAdminRole = await Role.findOne({ code: ROLES.SUPER_ADMIN });
    const actor = {
      id: '507f1f77bcf86cd799439011',
      email: 'admin@company.com',
      roleCode: ROLES.SUPER_ADMIN,
      roleId: superAdminRole!._id.toString(),
      isSuperAdmin: true,
    };

    // Dynamically add a new module & custom action without modifying code
    const newMod = await createModule(
      {
        code: 'TRAVEL_DESK',
        name: 'Travel Desk',
        category: 'Talent & Operations',
        supportedActions: ['VIEW', 'CREATE', 'APPROVE', 'BOOK'],
        sortOrder: 99,
      },
      actor
    );
    expect(newMod.code).toBe('TRAVEL_DESK');

    const customRole = await createRole(
      {
        name: 'Travel Coordinator',
        code: 'TRAVEL_COORD',
        description: 'Manages corporate travel',
        isActive: true,
        permissions: {
          TRAVEL_DESK: { VIEW: true, CREATE: true, APPROVE: false, BOOK: true },
        },
      },
      actor
    );

    const fetched = await getRoleWithPermissions(customRole._id);
    expect(fetched.permissions.TRAVEL_DESK?.BOOK).toBe(true);
    expect(fetched.permissions.TRAVEL_DESK?.APPROVE).toBe(false);

    // Duplicate role with its permissions
    const cloned = await duplicateRole(
      customRole._id,
      { name: 'Travel Lead', code: 'TRAVEL_LEAD' },
      actor
    );
    expect(cloned.permissions.TRAVEL_DESK?.BOOK).toBe(true);

    // Update cloned role permissions
    const updatedCloned = await updateRolePermissions(
      cloned._id,
      { TRAVEL_DESK: { VIEW: true, CREATE: true, APPROVE: true, BOOK: true } },
      actor
    );
    expect(updatedCloned.permissions.TRAVEL_DESK?.APPROVE).toBe(true);

    // Audit log recorded
    const logs = await AuditLog.find({ module: MODULES.ROLE }).lean();
    expect(logs.length).toBeGreaterThanOrEqual(4);

    // Cleanup custom roles
    await deleteRole(customRole._id, actor);
    await deleteRole(cloned._id, actor);
  });

  it('enforces security rules: protects Super Admin, blocks self-role change & privilege escalation', async () => {
    const superAdminRole = await Role.findOne({ code: ROLES.SUPER_ADMIN });
    const adminRole = await Role.findOne({ code: ROLES.ADMIN });
    const empRole = await Role.findOne({ code: ROLES.EMPLOYEE });
    const hash = await hashPassword('Test@1234');

    const adminUser = await User.create({
      email: 'sec-admin@company.com',
      passwordHash: hash,
      firstName: 'Sec',
      lastName: 'Admin',
      role: adminRole!._id,
    });
    const targetUser = await User.create({
      email: 'sec-emp@company.com',
      passwordHash: hash,
      firstName: 'Sec',
      lastName: 'Emp',
      role: empRole!._id,
    });

    const nonSuperActor = {
      id: adminUser._id.toString(),
      email: adminUser.email,
      roleCode: ROLES.ADMIN,
      roleId: adminRole!._id.toString(),
      isSuperAdmin: false,
    };

    // Cannot deactivate or restrict Super Admin
    await expect(
      updateRole(superAdminRole!._id.toString(), { isActive: false }, nonSuperActor)
    ).rejects.toThrow('Super Admin role cannot be deactivated');

    await expect(
      updateRolePermissions(superAdminRole!._id.toString(), {}, nonSuperActor)
    ).rejects.toThrow('Super Admin privileges are protected');

    // Cannot delete system role
    await expect(
      deleteRole(empRole!._id.toString(), nonSuperActor)
    ).rejects.toThrow('System and Super Admin roles cannot be deleted');

    // Cannot change own role
    await expect(
      assignRoleToUser(
        { userId: adminUser._id.toString(), roleId: empRole!._id.toString() },
        nonSuperActor
      )
    ).rejects.toThrow('You cannot change your own assigned role');

    // Non-SuperAdmin cannot assign Super Admin role (privilege escalation)
    await expect(
      assignRoleToUser(
        { userId: targetUser._id.toString(), roleId: superAdminRole!._id.toString() },
        nonSuperActor
      )
    ).rejects.toThrow('Only a Super Admin can assign the Super Admin role');

    // Cannot modify own role's permissions
    await expect(
      updateRolePermissions(adminRole!._id.toString(), {}, nonSuperActor)
    ).rejects.toThrow('You cannot modify permissions for your own assigned role');
  });

  it('enforces record-level employee data access', () => {
    const employeeSession: SessionUser = {
      id: 'u1',
      email: 'e1@company.com',
      firstName: 'E',
      lastName: '1',
      roleId: 'r1',
      roleCode: 'EMPLOYEE',
      roleName: 'Employee',
      isSuperAdmin: false,
      employeeId: 'emp-100',
      permissions: { DASHBOARD: { VIEW: true } },
    };

    expect(canAccessEmployeeRecord(employeeSession, 'emp-100', 'VIEW')).toBe(true);
    expect(canAccessEmployeeRecord(employeeSession, 'emp-200', 'VIEW')).toBe(false);
    expect(canAccessEmployeeRecord(employeeSession, 'emp-100', 'EDIT')).toBe(false);
  });

  it('computes dashboard KPIs and hides sensitive salary/password fields by default', async () => {
    const dept = await Department.create({ name: 'Engineering Test', code: 'ENG-TEST' });
    const today = new Date();
    const emp = await Employee.create({
      employeeCode: 'EMP-TEST-1',
      firstName: 'Aarav',
      lastName: 'Sharma',
      email: 'aarav@company.com',
      mobileNumber: '+919876543210',
      dateOfBirth: new Date(1995, today.getMonth(), today.getDate()),
      joiningDate: new Date(today.getFullYear() - 2, today.getMonth(), today.getDate()),
      employmentType: 'FULL_TIME',
      employmentStatus: 'ACTIVE',
      department: dept._id,
      salaryInfo: { ctc: 1200000, basicSalary: 50000 },
    });

    const publicEmp = await Employee.findById(emp._id).lean();
    expect(publicEmp?.salaryInfo).toBeUndefined();

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    await Attendance.create({
      employee: emp._id,
      date: startOfToday,
      status: 'PRESENT',
      isLate: true,
      lateMinutes: 15,
    });

    const dashboard = await getDashboardData();
    expect(dashboard.kpis.totalEmployees).toBeGreaterThanOrEqual(1);
    expect(dashboard.kpis.presentToday).toBeGreaterThanOrEqual(1);
    expect(dashboard.attendanceStatistics).toHaveLength(7);
  });

  it('creates, lists with pagination, updates sensitive salary/bank info, and deletes employees', async () => {
    const actor = {
      id: '507f1f77bcf86cd799439011',
      email: 'admin@company.com',
      roleCode: ROLES.SUPER_ADMIN,
    };

    const created = await createEmployee(
      {
        employeeCode: 'EMP-9001',
        firstName: 'Priya',
        lastName: 'Verma',
        email: 'priya.verma@company.com',
        mobileNumber: '+919876500001',
        joiningDate: '2025-01-15',
        employmentType: 'FULL_TIME',
        employmentStatus: 'ACTIVE',
        createUserAccount: true,
        userPassword: 'Password@123',
      },
      actor
    );

    expect(created).not.toBeNull();
    expect(created?.employeeCode).toBe('EMP-9001');

    const listed = await listEmployees({ page: 1, limit: 10, search: 'Priya' });
    expect(listed.items.some((e) => e.employeeCode === 'EMP-9001')).toBe(true);
    expect(listed.meta.total).toBeGreaterThanOrEqual(1);

    const empId = created!._id.toString();
    await updateEmployeeSensitiveInfo(
      empId,
      {
        salaryInfo: { ctc: 1500000, basicSalary: 60000, hra: 24000, allowances: 16000 },
        bankInfo: { bankName: 'HDFC Bank', ifscCode: 'HDFC0001234' },
      },
      actor
    );

    const sensitive = await getEmployeeSensitiveInfo(empId);
    expect(sensitive.salaryInfo.ctc).toBe(1500000);
    expect(sensitive.bankInfo.ifscCode).toBe('HDFC0001234');

    await deleteEmployee(empId, actor);
  });

  it('auto-generates sequential EMP0001, EMP0002 employee IDs and backfills legacy codes', async () => {
    const actor = {
      id: '507f1f77bcf86cd799439011',
      email: 'admin@company.com',
      roleCode: ROLES.SUPER_ADMIN,
    };

    // Clean employees from earlier tests so sequence starts predictably
    await Employee.deleteMany({});
    const { Counter } = await import('@/models/Counter');
    await Counter.deleteMany({});

    // Seed a legacy-formatted employee
    await Employee.create({
      employeeCode: 'LEGACY-1',
      firstName: 'Legacy',
      lastName: 'User',
      email: 'legacy.user@company.com',
      mobileNumber: '+919876500010',
      joiningDate: new Date('2024-01-01'),
      employmentType: 'FULL_TIME',
      employmentStatus: 'ACTIVE',
    });

    const backfill = await backfillEmployeeCodes();
    expect(backfill.updated).toBe(1);

    const legacyAfter = await Employee.findOne({ email: 'legacy.user@company.com' });
    expect(legacyAfter?.employeeCode).toBe('EMP0001');

    const autoEmp1 = await createEmployee(
      {
        firstName: 'Auto',
        lastName: 'One',
        email: 'auto.one@company.com',
        mobileNumber: '+919876500011',
        joiningDate: '2025-02-01',
        employmentType: 'FULL_TIME',
        employmentStatus: 'ACTIVE',
        createUserAccount: false,
      },
      actor
    );
    expect(autoEmp1?.employeeCode).toBe('EMP0002');

    const autoEmp2 = await createEmployee(
      {
        firstName: 'Auto',
        lastName: 'Two',
        email: 'auto.two@company.com',
        mobileNumber: '+919876500012',
        joiningDate: '2025-02-02',
        employmentType: 'FULL_TIME',
        employmentStatus: 'ACTIVE',
        createUserAccount: false,
      },
      actor
    );
    expect(autoEmp2?.employeeCode).toBe('EMP0003');
  });
});
