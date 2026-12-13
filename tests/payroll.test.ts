import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { SessionUser } from '@/lib/rbac';
import { Employee } from '@/models/Employee';
import { Payslip } from '@/models/Payslip';

let currentActor: SessionUser;

vi.mock('@/lib/rbac', async () => {
  const actual = await vi.importActual<typeof import('@/lib/rbac')>('@/lib/rbac');
  return {
    ...actual,
    requirePermission: vi.fn(async (moduleCode: string, action: string) => {
      if (
        !actual.checkPermissionInMap(
          currentActor.permissions,
          moduleCode,
          action,
          currentActor.isSuperAdmin
        )
      ) {
        const { ForbiddenError } = await import('@/lib/errors');
        throw new ForbiddenError(`Missing permission: ${moduleCode}:${action}`);
      }
      return currentActor;
    }),
  };
});

import { POST as runPayrollPost } from '@/app/api/payroll/route';
import { PATCH as transitionPayrollPatch } from '@/app/api/payroll/[id]/route';
import { GET as listPayslipsGet } from '@/app/api/payslips/route';

let mongoServer: MongoMemoryServer;

function makeActor(overrides: Partial<SessionUser>): SessionUser {
  return {
    id: new mongoose.Types.ObjectId().toString(),
    email: 'user@company.com',
    firstName: 'Test',
    lastName: 'User',
    roleId: new mongoose.Types.ObjectId().toString(),
    roleCode: 'EMPLOYEE',
    roleName: 'Employee',
    isSuperAdmin: false,
    permissions: {},
    ...overrides,
  };
}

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

describe('Payroll & Payslip Role-Based Workflows', () => {
  it('enforces role permissions across payroll generation, approval, payment, and payslip scoping', async () => {
    const emp1 = await Employee.create({
      employeeCode: 'EMP201',
      firstName: 'Neha',
      lastName: 'Kapoor',
      email: 'neha@company.com',
      mobileNumber: '9876500001',
      joiningDate: new Date('2025-01-01T00:00:00.000Z'),
      employmentType: 'FULL_TIME',
      employmentStatus: 'ACTIVE',
      salaryInfo: {
        ctc: 1200000,
        basicSalary: 50000,
        hra: 25000,
        allowances: 25000,
      },
    });

    const emp2 = await Employee.create({
      employeeCode: 'EMP202',
      firstName: 'Karan',
      lastName: 'Mehta',
      email: 'karan@company.com',
      mobileNumber: '9876500002',
      joiningDate: new Date('2025-01-01T00:00:00.000Z'),
      employmentType: 'FULL_TIME',
      employmentStatus: 'ACTIVE',
      salaryInfo: {
        ctc: 600000,
        basicSalary: 25000,
        hra: 12500,
        allowances: 12500,
      },
    });

    // 1. ACCOUNTANT (VIEW, VIEW_ALL, EXPORT only) cannot create payroll
    currentActor = makeActor({
      roleCode: 'ACCOUNTANT',
      permissions: {
        PAYROLL: { VIEW: true, VIEW_ALL: true, EXPORT: true },
        PAYSLIP: { VIEW: true, VIEW_OWN: true, VIEW_ALL: true, EXPORT: true },
      },
    });

    const deniedCreate = await runPayrollPost(
      new NextRequest('http://localhost/api/payroll', {
        method: 'POST',
        body: JSON.stringify({ month: 12, year: 2026 }),
      })
    );
    expect(deniedCreate.status).toBe(403);

    // 2. PAYROLL_MANAGER creates, submits, approves, and marks payroll paid
    currentActor = makeActor({
      roleCode: 'PAYROLL_MANAGER',
      permissions: {
        PAYROLL: {
          VIEW: true,
          VIEW_ALL: true,
          CREATE: true,
          EDIT: true,
          APPROVE: true,
          REJECT: true,
          EXPORT: true,
          MANAGE: true,
        },
      },
    });

    const createRes = await runPayrollPost(
      new NextRequest('http://localhost/api/payroll', {
        method: 'POST',
        body: JSON.stringify({ month: 12, year: 2026, notes: 'Dec run' }),
      })
    );
    const createJson = await createRes.json();
    expect(createRes.status).toBe(201);
    expect(createJson.data.status).toBe('DRAFT');
    expect(createJson.data.totalEmployees).toBe(2);
    expect(createJson.data.totalGrossPay).toBe(150000);

    const payrollId = createJson.data._id;

    // Submit -> Approve -> Mark Paid
    const submitRes = await transitionPayrollPatch(
      new NextRequest(`http://localhost/api/payroll/${payrollId}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'SUBMIT' }),
      }),
      { params: Promise.resolve({ id: payrollId }) }
    );
    expect((await submitRes.json()).data.status).toBe('PENDING_APPROVAL');

    const approveRes = await transitionPayrollPatch(
      new NextRequest(`http://localhost/api/payroll/${payrollId}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'APPROVE' }),
      }),
      { params: Promise.resolve({ id: payrollId }) }
    );
    expect((await approveRes.json()).data.status).toBe('APPROVED');

    const paidRes = await transitionPayrollPatch(
      new NextRequest(`http://localhost/api/payroll/${payrollId}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'MARK_PAID' }),
      }),
      { params: Promise.resolve({ id: payrollId }) }
    );
    expect((await paidRes.json()).data.status).toBe('PAID');

    const paidSlips = await Payslip.find({ payroll: payrollId }).lean();
    expect(paidSlips.every((s) => s.paymentStatus === 'PAID')).toBe(true);

    // 3. EMPLOYEE (PAYSLIP: VIEW_OWN only) only sees their own payslip
    currentActor = makeActor({
      roleCode: 'EMPLOYEE',
      email: 'neha@company.com',
      employeeId: emp1._id.toString(),
      permissions: {
        PAYSLIP: { VIEW: true, VIEW_OWN: true, EXPORT: true },
      },
    });

    const empSlipRes = await listPayslipsGet(
      new NextRequest('http://localhost/api/payslips')
    );
    const empSlipJson = await empSlipRes.json();
    expect(empSlipRes.status).toBe(200);
    expect(empSlipJson.data.canViewAll).toBe(false);
    expect(empSlipJson.data.items).toHaveLength(1);
    expect(empSlipJson.data.items[0].employee._id).toBe(emp1._id.toString());

    // Employee cannot view another employee's payslip
    const forbiddenSlipRes = await listPayslipsGet(
      new NextRequest(`http://localhost/api/payslips?employeeId=${emp2._id.toString()}`)
    );
    expect(forbiddenSlipRes.status).toBe(403);
  });
});
