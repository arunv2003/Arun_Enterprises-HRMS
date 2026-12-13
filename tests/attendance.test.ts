import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { SessionUser } from '@/lib/rbac';
import { Attendance } from '@/models/Attendance';
import { Employee } from '@/models/Employee';
import { Role } from '@/models/Role';

let currentActor: SessionUser;

vi.mock('@/lib/rbac', async () => {
  const actual = await vi.importActual<typeof import('@/lib/rbac')>('@/lib/rbac');
  return {
    ...actual,
    requirePermission: vi.fn(async () => currentActor),
  };
});

import { GET } from '@/app/api/attendance/route';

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
    permissions: {
      ATTENDANCE: { VIEW: true, VIEW_OWN: true },
    },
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

describe('Attendance GET scoping for VIEW_ALL and Reporting Manager', () => {
  it('supports VIEW_ALL employee selection and scopes RM to self + subordinates', async () => {
    await Role.create({
      name: 'Employee',
      code: 'EMPLOYEE',
      isSystem: true,
      isActive: true,
    });

    const rmEmp = await Employee.create({
      employeeCode: 'EMP101',
      firstName: 'Rohan',
      lastName: 'Manager',
      email: 'rohan@company.com',
      mobileNumber: '9876543201',
      joiningDate: new Date('2025-01-01T00:00:00.000Z'),
      employmentType: 'FULL_TIME',
      employmentStatus: 'ACTIVE',
    });

    const subEmp = await Employee.create({
      employeeCode: 'EMP102',
      firstName: 'Sita',
      lastName: 'Report',
      email: 'sita@company.com',
      mobileNumber: '9876543202',
      reportingManager: rmEmp._id,
      joiningDate: new Date('2025-01-01T00:00:00.000Z'),
      employmentType: 'FULL_TIME',
      employmentStatus: 'ACTIVE',
    });

    const otherEmp = await Employee.create({
      employeeCode: 'EMP103',
      firstName: 'Vikram',
      lastName: 'Other',
      email: 'vikram@company.com',
      mobileNumber: '9876543203',
      joiningDate: new Date('2025-01-01T00:00:00.000Z'),
      employmentType: 'FULL_TIME',
      employmentStatus: 'ACTIVE',
    });

    const day = new Date('2026-12-10T00:00:00.000Z');
    await Attendance.create([
      { employee: rmEmp._id, date: day, status: 'PRESENT' },
      { employee: subEmp._id, date: day, status: 'PRESENT' },
      { employee: otherEmp._id, date: day, status: 'ABSENT' },
    ]);

    // 1. Role with VIEW_ALL can see all and filter by any employee
    currentActor = makeActor({
      email: 'hr@company.com',
      roleCode: 'HR_MANAGER',
      permissions: {
        ATTENDANCE: { VIEW: true, VIEW_OWN: true, VIEW_ALL: true },
      },
    });

    const resAll = await GET(
      new NextRequest('http://localhost/api/attendance?month=2026-12')
    );
    const jsonAll = await resAll.json();
    expect(resAll.status).toBe(200);
    expect(jsonAll.data.canViewAll).toBe(true);
    expect(jsonAll.data.canSelectEmployee).toBe(true);
    expect(jsonAll.data.items).toHaveLength(3);
    expect(jsonAll.data.employeeOptions).toHaveLength(3);

    const resFiltered = await GET(
      new NextRequest(
        `http://localhost/api/attendance?month=2026-12&employeeId=${otherEmp._id.toString()}`
      )
    );
    const jsonFiltered = await resFiltered.json();
    expect(resFiltered.status).toBe(200);
    expect(jsonFiltered.data.items).toHaveLength(1);
    expect(jsonFiltered.data.items[0].employee._id).toBe(otherEmp._id.toString());

    // 2. Reporting Manager (without VIEW_ALL) can see self + subordinate, and filter by either
    currentActor = makeActor({
      email: 'rohan@company.com',
      employeeId: rmEmp._id.toString(),
      permissions: {
        ATTENDANCE: { VIEW: true, VIEW_OWN: true },
      },
    });

    const resRmAll = await GET(
      new NextRequest('http://localhost/api/attendance?month=2026-12')
    );
    const jsonRmAll = await resRmAll.json();
    expect(resRmAll.status).toBe(200);
    expect(jsonRmAll.data.canViewAll).toBe(false);
    expect(jsonRmAll.data.isReportingManager).toBe(true);
    expect(jsonRmAll.data.canSelectEmployee).toBe(true);
    expect(jsonRmAll.data.employeeOptions.map((e: { _id: string }) => e._id)).toEqual([
      rmEmp._id.toString(),
      subEmp._id.toString(),
    ]);
    expect(jsonRmAll.data.items).toHaveLength(2);

    const resRmSub = await GET(
      new NextRequest(
        `http://localhost/api/attendance?month=2026-12&employeeId=${subEmp._id.toString()}`
      )
    );
    const jsonRmSub = await resRmSub.json();
    expect(resRmSub.status).toBe(200);
    expect(jsonRmSub.data.items).toHaveLength(1);
    expect(jsonRmSub.data.items[0].employee._id).toBe(subEmp._id.toString());

    // RM cannot view unrelated employee's attendance
    const resRmForbidden = await GET(
      new NextRequest(
        `http://localhost/api/attendance?month=2026-12&employeeId=${otherEmp._id.toString()}`
      )
    );
    expect(resRmForbidden.status).toBe(403);

    // 3. Regular employee without subordinates only sees own attendance
    currentActor = makeActor({
      email: 'sita@company.com',
      employeeId: subEmp._id.toString(),
      permissions: {
        ATTENDANCE: { VIEW: true, VIEW_OWN: true },
      },
    });

    const resEmp = await GET(
      new NextRequest('http://localhost/api/attendance?month=2026-12')
    );
    const jsonEmp = await resEmp.json();
    expect(resEmp.status).toBe(200);
    expect(jsonEmp.data.canSelectEmployee).toBe(false);
    expect(jsonEmp.data.employeeOptions).toHaveLength(0);
    expect(jsonEmp.data.items).toHaveLength(1);
    expect(jsonEmp.data.items[0].employee._id).toBe(subEmp._id.toString());

    const resEmpForbidden = await GET(
      new NextRequest(
        `http://localhost/api/attendance?month=2026-12&employeeId=${rmEmp._id.toString()}`
      )
    );
    expect(resEmpForbidden.status).toBe(403);
  });
});
