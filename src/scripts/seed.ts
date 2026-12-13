import mongoose from 'mongoose';
import { ROLES } from '@/config/constants';
import { hashPassword } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import { Branch } from '@/models/Branch';
import { CompanySetting } from '@/models/CompanySetting';
import { Department } from '@/models/Department';
import { Designation } from '@/models/Designation';
import { Employee } from '@/models/Employee';
import { Role } from '@/models/Role';
import { User } from '@/models/User';
import { ensureDefaultRolesAndPermissions } from '@/services/role.service';

async function seed() {
  console.log('Connecting to MongoDB...');
  await connectDB();

  console.log('Seeding roles and permissions...');
  await ensureDefaultRolesAndPermissions();

  // Single-company settings
  const existingCompany = await CompanySetting.findOne();
  if (!existingCompany) {
    await CompanySetting.create({
      companyName: 'Acme Technologies Pvt. Ltd.',
      legalName: 'Acme Technologies Private Limited',
      email: 'hr@acmetech.in',
      phone: '+91 80 4000 1000',
      website: 'https://acmetech.in',
      address: {
        line1: '100 Outer Ring Road, Bellandur',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        postalCode: '560103',
      },
      workingDays: ['MON', 'TUE', 'WED', 'THU', 'FRI'],
      financialYearStartMonth: 4,
      currency: 'INR',
      timezone: 'Asia/Kolkata',
    });
    console.log('Created default CompanySetting.');
  }

  // Head Office Branch
  let hq = await Branch.findOne({ code: 'HQ-BLR' });
  if (!hq) {
    hq = await Branch.create({
      name: 'Bengaluru Head Office',
      code: 'HQ-BLR',
      address: '100 Outer Ring Road, Bellandur',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      postalCode: '560103',
      email: 'blr@acmetech.in',
      isHeadOffice: true,
    });
  }

  // Core Departments
  const deptSpecs = [
    { name: 'Human Resources', code: 'HR', description: 'People Operations & Talent' },
    { name: 'Engineering', code: 'ENG', description: 'Product & Platform Engineering' },
    { name: 'Finance & Payroll', code: 'FIN', description: 'Accounting, Payroll & Compliance' },
  ];
  for (const spec of deptSpecs) {
    await Department.updateOne(
      { code: spec.code },
      { $setOnInsert: spec },
      { upsert: true }
    );
  }
  const hrDept = await Department.findOne({ code: 'HR' });

  // Core Designation
  let adminDesig = await Designation.findOne({ code: 'SYS-ADMIN' });
  if (!adminDesig) {
    adminDesig = await Designation.create({
      title: 'System Administrator',
      code: 'SYS-ADMIN',
      level: 10,
      department: hrDept?._id,
    });
  }

  // Super Admin User & Employee
  const superAdminRole = await Role.findOne({ code: ROLES.SUPER_ADMIN });
  if (!superAdminRole) {
    throw new Error('SUPER_ADMIN role was not seeded');
  }

  const adminEmail = 'admin@company.com';
  let adminUser = await User.findOne({ email: adminEmail });
  if (!adminUser) {
    const passwordHash = await hashPassword('Admin@123456');
    const adminEmployee = await Employee.create({
      employeeCode: 'EMP0001',
      firstName: 'System',
      lastName: 'Administrator',
      email: adminEmail,
      mobileNumber: '+919999999999',
      joiningDate: new Date('2024-01-01'),
      employmentType: 'FULL_TIME',
      employmentStatus: 'ACTIVE',
      department: hrDept?._id,
      designation: adminDesig._id,
      branch: hq._id,
    });

    adminUser = await User.create({
      email: adminEmail,
      passwordHash,
      firstName: 'System',
      lastName: 'Administrator',
      role: superAdminRole._id,
      employee: adminEmployee._id,
      isActive: true,
    });

    adminEmployee.user = adminUser._id;
    await adminEmployee.save();
    console.log('Created default SUPER_ADMIN user: admin@company.com / Admin@123456');
  }

  console.log('Seed completed successfully.');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
