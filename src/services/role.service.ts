import mongoose from 'mongoose';
import { DEFAULT_ACTIONS, MODULES, ROLES } from '@/config/constants';
import { connectDB } from '@/lib/db';
import { ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { Module } from '@/models/Module';
import { Role } from '@/models/Role';
import { RolePermission } from '@/models/RolePermission';
import { User } from '@/models/User';
import type {
  AssignRoleInput,
  CreateModuleInput,
  CreateRoleInput,
  DuplicateRoleInput,
  UpdateRoleInput,
} from '@/validations/role.validation';
import { recordAuditLog } from './audit.service';

export interface ActorContext {
  id: string;
  email: string;
  roleCode: string;
  roleId?: string;
  isSuperAdmin?: boolean;
}

const INITIAL_MODULES: Array<{
  code: string;
  name: string;
  category: string;
  sortOrder: number;
  supportedActions?: string[];
}> = [
  { code: 'DASHBOARD', name: 'Dashboard', category: 'Overview', sortOrder: 1, supportedActions: ['VIEW', 'EXPORT'] },
  { code: 'NOTIFICATION', name: 'Notifications', category: 'Overview', sortOrder: 2, supportedActions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'MANAGE'] },
  { code: 'EMPLOYEE', name: 'Employee Management', category: 'Organization', sortOrder: 10 },
  { code: 'DEPARTMENT', name: 'Department Management', category: 'Organization', sortOrder: 11 },
  { code: 'DESIGNATION', name: 'Designation Management', category: 'Organization', sortOrder: 12 },
  { code: 'BRANCH', name: 'Branch Management', category: 'Organization', sortOrder: 13 },
  { code: 'ATTENDANCE', name: 'Attendance Management', category: 'Time & Leave', sortOrder: 20 },
  { code: 'LEAVE', name: 'Leave Management', category: 'Time & Leave', sortOrder: 21 },
  { code: 'SHIFT', name: 'Shift Management', category: 'Time & Leave', sortOrder: 22 },
  { code: 'HOLIDAY', name: 'Holiday Management', category: 'Time & Leave', sortOrder: 23 },
  { code: 'PAYROLL', name: 'Payroll Management', category: 'Payroll & Finance', sortOrder: 30 },
  { code: 'SALARY_STRUCTURE', name: 'Salary Structure', category: 'Payroll & Finance', sortOrder: 31 },
  { code: 'PAYSLIP', name: 'Payslip Management', category: 'Payroll & Finance', sortOrder: 32 },
  { code: 'EXPENSE', name: 'Expense Management', category: 'Payroll & Finance', sortOrder: 33 },
  { code: 'RECRUITMENT', name: 'Recruitment Management', category: 'Talent & Operations', sortOrder: 40 },
  { code: 'PERFORMANCE', name: 'Performance Management', category: 'Talent & Operations', sortOrder: 41 },
  { code: 'TRAINING', name: 'Training Management', category: 'Talent & Operations', sortOrder: 42 },
  { code: 'ASSET', name: 'Asset Management', category: 'Talent & Operations', sortOrder: 43 },
  { code: 'REPORT', name: 'Reports & Analytics', category: 'Reports & Admin', sortOrder: 50, supportedActions: ['VIEW', 'EXPORT', 'MANAGE'] },
  { code: 'USER', name: 'User Management', category: 'Reports & Admin', sortOrder: 51 },
  { code: 'ROLE', name: 'Roles & Permissions', category: 'Reports & Admin', sortOrder: 52, supportedActions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'ASSIGN', 'MANAGE'] },
  { code: 'COMPANY_SETTING', name: 'Company Settings', category: 'Reports & Admin', sortOrder: 53, supportedActions: ['VIEW', 'EDIT', 'MANAGE'] },
  { code: 'AUDIT_LOG', name: 'Audit Logs', category: 'Reports & Admin', sortOrder: 54, supportedActions: ['VIEW', 'EXPORT'] },
];

const INITIAL_ROLES: Array<{
  code: string;
  name: string;
  description: string;
  isSuperAdmin?: boolean;
}> = [
  { code: 'SUPER_ADMIN', name: 'Super Admin', description: 'Unrestricted system administrator', isSuperAdmin: true },
  { code: 'ADMIN', name: 'Admin', description: 'Organization-wide administrator' },
  { code: 'HR_MANAGER', name: 'HR Manager', description: 'Head of Human Resources' },
  { code: 'HR_EXECUTIVE', name: 'HR Executive', description: 'HR operations & onboarding' },
  { code: 'DEPARTMENT_MANAGER', name: 'Department Manager', description: 'Department head & approver' },
  { code: 'TEAM_LEADER', name: 'Team Leader', description: 'Team supervisor' },
  { code: 'EMPLOYEE', name: 'Employee', description: 'Standard employee self-service' },
  { code: 'ACCOUNTANT', name: 'Accountant', description: 'Finance & expense accounting' },
  { code: 'PAYROLL_MANAGER', name: 'Payroll Manager', description: 'Payroll & statutory compliance' },
  { code: 'RECRUITER', name: 'Recruiter', description: 'Talent acquisition & hiring' },
];

function buildInitialRoleGrants(roleCode: string, allModuleCodes: string[]): Record<string, string[]> {
  if (roleCode === 'SUPER_ADMIN') {
    return Object.fromEntries(allModuleCodes.map((m) => [m, [...DEFAULT_ACTIONS]]));
  }
  switch (roleCode) {
    case 'ADMIN':
      return {
        DASHBOARD: ['VIEW', 'EXPORT'],
        NOTIFICATION: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
        EMPLOYEE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'EXPORT', 'IMPORT', 'MANAGE'],
        DEPARTMENT: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'MANAGE'],
        DESIGNATION: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'MANAGE'],
        BRANCH: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'MANAGE'],
        ATTENDANCE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'REJECT', 'EXPORT'],
        LEAVE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'REJECT', 'EXPORT'],
        SHIFT: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'ASSIGN'],
        HOLIDAY: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE'],
        PAYROLL: ['VIEW', 'VIEW_ALL', 'APPROVE', 'EXPORT'],
        SALARY_STRUCTURE: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'EXPORT'],
        PAYSLIP: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'EXPORT'],
        EXPENSE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'APPROVE', 'REJECT', 'EXPORT'],
        RECRUITMENT: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'],
        PERFORMANCE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'APPROVE', 'EXPORT'],
        TRAINING: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'ASSIGN'],
        ASSET: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'ASSIGN', 'EXPORT'],
        REPORT: ['VIEW', 'EXPORT'],
        USER: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'ASSIGN'],
        ROLE: ['VIEW', 'CREATE', 'EDIT', 'ASSIGN'],
        COMPANY_SETTING: ['VIEW', 'EDIT'],
        AUDIT_LOG: ['VIEW', 'EXPORT'],
      };
    case 'HR_MANAGER':
      return {
        DASHBOARD: ['VIEW', 'EXPORT'],
        NOTIFICATION: ['VIEW', 'CREATE'],
        EMPLOYEE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'EXPORT', 'IMPORT', 'MANAGE'],
        DEPARTMENT: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE'],
        DESIGNATION: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE'],
        BRANCH: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE'],
        ATTENDANCE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'APPROVE', 'REJECT', 'EXPORT'],
        LEAVE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'APPROVE', 'REJECT', 'EXPORT'],
        SHIFT: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'ASSIGN'],
        HOLIDAY: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE'],
        PAYROLL: ['VIEW', 'VIEW_ALL', 'EXPORT'],
        SALARY_STRUCTURE: ['VIEW', 'VIEW_ALL', 'EXPORT'],
        PAYSLIP: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'EXPORT'],
        EXPENSE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'APPROVE', 'REJECT', 'EXPORT'],
        RECRUITMENT: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'],
        PERFORMANCE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'APPROVE', 'EXPORT'],
        TRAINING: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'ASSIGN'],
        ASSET: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'ASSIGN', 'EXPORT'],
        REPORT: ['VIEW', 'EXPORT'],
        USER: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT'],
        AUDIT_LOG: ['VIEW'],
      };
    case 'HR_EXECUTIVE':
      return {
        DASHBOARD: ['VIEW'],
        NOTIFICATION: ['VIEW'],
        EMPLOYEE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'EXPORT'],
        DEPARTMENT: ['VIEW', 'VIEW_ALL'],
        DESIGNATION: ['VIEW', 'VIEW_ALL'],
        BRANCH: ['VIEW', 'VIEW_ALL'],
        ATTENDANCE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'EXPORT'],
        LEAVE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'EXPORT'],
        SHIFT: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'ASSIGN'],
        HOLIDAY: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT'],
        RECRUITMENT: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'EXPORT'],
        TRAINING: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'ASSIGN'],
        ASSET: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'ASSIGN'],
        REPORT: ['VIEW', 'EXPORT'],
      };
    case 'DEPARTMENT_MANAGER':
      return {
        DASHBOARD: ['VIEW'],
        NOTIFICATION: ['VIEW'],
        EMPLOYEE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL'],
        DEPARTMENT: ['VIEW', 'VIEW_ALL'],
        ATTENDANCE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'APPROVE', 'REJECT', 'EXPORT'],
        LEAVE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'APPROVE', 'REJECT', 'EXPORT'],
        PERFORMANCE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'APPROVE', 'EXPORT'],
        EXPENSE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'APPROVE', 'REJECT'],
        TRAINING: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'ASSIGN'],
        REPORT: ['VIEW', 'EXPORT'],
      };
    case 'TEAM_LEADER':
      return {
        DASHBOARD: ['VIEW'],
        NOTIFICATION: ['VIEW'],
        EMPLOYEE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL'],
        ATTENDANCE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'APPROVE', 'REJECT'],
        LEAVE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'APPROVE', 'REJECT'],
        PERFORMANCE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT'],
      };
    case 'PAYROLL_MANAGER':
      return {
        DASHBOARD: ['VIEW', 'EXPORT'],
        NOTIFICATION: ['VIEW'],
        EMPLOYEE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL'],
        ATTENDANCE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'EXPORT'],
        LEAVE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'EXPORT'],
        PAYROLL: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'APPROVE', 'REJECT', 'EXPORT', 'MANAGE'],
        SALARY_STRUCTURE: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
        PAYSLIP: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'EXPORT', 'MANAGE'],
        EXPENSE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'APPROVE', 'EXPORT'],
        REPORT: ['VIEW', 'EXPORT'],
      };
    case 'ACCOUNTANT':
      return {
        DASHBOARD: ['VIEW'],
        NOTIFICATION: ['VIEW'],
        EMPLOYEE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL'],
        PAYROLL: ['VIEW', 'VIEW_ALL', 'EXPORT'],
        PAYSLIP: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'EXPORT'],
        EXPENSE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE', 'EDIT', 'APPROVE', 'REJECT', 'EXPORT'],
        REPORT: ['VIEW', 'EXPORT'],
      };
    case 'RECRUITER':
      return {
        DASHBOARD: ['VIEW'],
        NOTIFICATION: ['VIEW'],
        EMPLOYEE: ['VIEW', 'VIEW_OWN', 'VIEW_ALL', 'CREATE'],
        DEPARTMENT: ['VIEW', 'VIEW_ALL'],
        DESIGNATION: ['VIEW', 'VIEW_ALL'],
        BRANCH: ['VIEW', 'VIEW_ALL'],
        RECRUITMENT: ['VIEW', 'VIEW_ALL', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'REJECT', 'EXPORT', 'MANAGE'],
      };
    case 'EMPLOYEE':
    default:
      return {
        DASHBOARD: ['VIEW'],
        NOTIFICATION: ['VIEW'],
        ATTENDANCE: ['VIEW', 'VIEW_OWN', 'CREATE'],
        LEAVE: ['VIEW', 'VIEW_OWN', 'CREATE'],
        HOLIDAY: ['VIEW', 'VIEW_ALL'],
        PAYSLIP: ['VIEW', 'VIEW_OWN', 'EXPORT'],
        EXPENSE: ['VIEW', 'VIEW_OWN', 'CREATE'],
        PERFORMANCE: ['VIEW', 'VIEW_OWN'],
        TRAINING: ['VIEW', 'VIEW_OWN'],
        ASSET: ['VIEW', 'VIEW_OWN'],
      };
  }
}

export async function ensureDefaultRolesAndPermissions() {
  await connectDB();

  for (const modSpec of INITIAL_MODULES) {
    await Module.updateOne(
      { code: modSpec.code },
      {
        $setOnInsert: {
          code: modSpec.code,
          name: modSpec.name,
          category: modSpec.category,
          sortOrder: modSpec.sortOrder,
          supportedActions: modSpec.supportedActions ?? [...DEFAULT_ACTIONS],
          isActive: true,
        },
      },
      { upsert: true }
    );
  }

  const allModules = await Module.find({ isActive: true }).lean();
  const moduleByCode = new Map(allModules.map((m) => [m.code, m]));

  for (const roleSpec of INITIAL_ROLES) {
    let roleDoc = await Role.findOne({ code: roleSpec.code });
    if (!roleDoc) {
      roleDoc = await Role.create({
        name: roleSpec.name,
        code: roleSpec.code,
        description: roleSpec.description,
        isSystem: true,
        isSuperAdmin: Boolean(roleSpec.isSuperAdmin),
        isActive: true,
      });

      const grants = buildInitialRoleGrants(
        roleSpec.code,
        allModules.map((m) => m.code)
      );

      const rpDocs = [];
      for (const [modCode, grantedActions] of Object.entries(grants)) {
        const mod = moduleByCode.get(modCode);
        if (!mod) continue;
        const actionsMap: Record<string, boolean> = {};
        for (const act of mod.supportedActions) {
          actionsMap[act] = grantedActions.includes(act);
        }
        rpDocs.push({
          role: roleDoc._id,
          module: mod._id,
          moduleCode: mod.code,
          actions: actionsMap,
        });
      }
      if (rpDocs.length > 0) {
        await RolePermission.insertMany(rpDocs);
      }
    }
  }
}

export async function listModules() {
  await connectDB();
  const defaultActionModuleCodes = INITIAL_MODULES.filter(
    (m) => !m.supportedActions
  ).map((m) => m.code);
  await Module.updateMany(
    { code: { $in: defaultActionModuleCodes } },
    { $addToSet: { supportedActions: { $each: ['VIEW_OWN', 'VIEW_ALL'] } } }
  );
  return Module.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
}

export async function createModule(input: CreateModuleInput, actor: ActorContext) {
  await connectDB();
  const existing = await Module.findOne({ code: input.code });
  if (existing) {
    throw new ConflictError(`Module with code ${input.code} already exists`);
  }

  const mod = await Module.create({
    ...input,
    supportedActions: input.supportedActions ?? [...DEFAULT_ACTIONS],
    isActive: true,
  });

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'CREATE',
    module: MODULES.ROLE,
    resourceType: 'Module',
    resourceId: mod._id.toString(),
    description: `Registered dynamic module ${mod.name} (${mod.code})`,
  });

  return mod.toObject();
}

export async function listRoles() {
  await connectDB();
  const [roles, userCounts, permDocs] = await Promise.all([
    Role.find().sort({ isSystem: -1, name: 1 }).lean(),
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    RolePermission.find().lean(),
  ]);

  const userCountMap = new Map<string, number>();
  for (const uc of userCounts) {
    if (uc._id) userCountMap.set(uc._id.toString(), uc.count);
  }

  const permCountMap = new Map<string, number>();
  for (const rp of permDocs) {
    const rId = rp.role.toString();
    let count = 0;
    const actionsObj =
      rp.actions instanceof Map
        ? Object.fromEntries(rp.actions)
        : (rp.actions as Record<string, boolean>);
    for (const val of Object.values(actionsObj)) {
      if (val) count += 1;
    }
    permCountMap.set(rId, (permCountMap.get(rId) ?? 0) + count);
  }

  return roles.map((r) => ({
    ...r,
    _id: r._id.toString(),
    userCount: userCountMap.get(r._id.toString()) ?? 0,
    permissionCount: r.isSuperAdmin
      ? -1
      : (permCountMap.get(r._id.toString()) ?? 0),
  }));
}

export async function getRoleWithPermissions(roleId: string) {
  await connectDB();
  const role = await Role.findById(roleId).lean();
  if (!role) throw new NotFoundError('Role not found');

  const rolePermissions = await RolePermission.find({ role: role._id }).lean();
  const permissions: Record<string, Record<string, boolean>> = {};

  for (const rp of rolePermissions) {
    const actionsObj =
      rp.actions instanceof Map
        ? Object.fromEntries(rp.actions)
        : (rp.actions as Record<string, boolean>);
    permissions[rp.moduleCode] = actionsObj;
  }

  return {
    ...role,
    _id: role._id.toString(),
    permissions,
  };
}

async function upsertRolePermissionsDocs(
  roleId: string,
  permissionsInput: Record<string, Record<string, boolean>>
) {
  const modules = await Module.find({ isActive: true }).lean();
  const moduleByCode = new Map(modules.map((m) => [m.code, m]));

  const roleObjectId = new mongoose.Types.ObjectId(roleId);
  const ops = [];
  for (const [modCodeRaw, actions] of Object.entries(permissionsInput)) {
    const modCode = modCodeRaw.toUpperCase();
    const mod = moduleByCode.get(modCode);
    if (!mod) continue;

    const normalizedActions: Record<string, boolean> = {};
    for (const [actKey, actVal] of Object.entries(actions)) {
      normalizedActions[actKey.toUpperCase()] = Boolean(actVal);
    }

    ops.push({
      updateOne: {
        filter: { role: roleObjectId, module: mod._id },
        update: {
          $set: {
            role: roleObjectId,
            module: mod._id,
            moduleCode: mod.code,
            actions: new Map(Object.entries(normalizedActions)),
          },
        },
        upsert: true,
      },
    });
  }

  if (ops.length > 0) {
    await RolePermission.bulkWrite(ops);
  }
}

export async function createRole(input: CreateRoleInput, actor: ActorContext) {
  await connectDB();
  const existing = await Role.findOne({
    $or: [{ code: input.code }, { name: input.name }],
  });
  if (existing) {
    throw new ConflictError('A role with this name or code already exists');
  }

  const role = await Role.create({
    name: input.name,
    code: input.code,
    description: input.description,
    isActive: input.isActive,
    isSystem: false,
    isSuperAdmin: false,
  });

  if (input.permissions && Object.keys(input.permissions).length > 0) {
    await upsertRolePermissionsDocs(role._id.toString(), input.permissions);
  }

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'CREATE',
    module: MODULES.ROLE,
    resourceType: 'Role',
    resourceId: role._id.toString(),
    description: `Created role ${role.name} (${role.code})`,
  });

  return getRoleWithPermissions(role._id.toString());
}

export async function updateRole(
  id: string,
  input: UpdateRoleInput,
  actor: ActorContext
) {
  await connectDB();
  const role = await Role.findById(id);
  if (!role) throw new NotFoundError('Role not found');

  if (role.isSuperAdmin || role.code === ROLES.SUPER_ADMIN) {
    if (input.isActive === false) {
      throw new ForbiddenError('Super Admin role cannot be deactivated');
    }
  }

  if (input.name !== undefined) role.name = input.name;
  if (input.description !== undefined) role.description = input.description;
  if (input.isActive !== undefined) role.isActive = input.isActive;

  await role.save();

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'EDIT',
    module: MODULES.ROLE,
    resourceType: 'Role',
    resourceId: role._id.toString(),
    description: `Updated role ${role.name} (${role.code})`,
  });

  return getRoleWithPermissions(role._id.toString());
}

export async function updateRolePermissions(
  roleId: string,
  permissionsInput: Record<string, Record<string, boolean>>,
  actor: ActorContext
) {
  await connectDB();
  const role = await Role.findById(roleId);
  if (!role) throw new NotFoundError('Role not found');

  // Security Rule: Protect Super Admin from privilege removal
  if (role.isSuperAdmin || role.code === ROLES.SUPER_ADMIN) {
    throw new ForbiddenError(
      'Super Admin privileges are protected and cannot be restricted'
    );
  }

  // Security Rule: Prevent users from granting themselves permissions
  if (actor.roleId && actor.roleId === role._id.toString() && !actor.isSuperAdmin) {
    throw new ForbiddenError(
      'You cannot modify permissions for your own assigned role'
    );
  }

  await upsertRolePermissionsDocs(role._id.toString(), permissionsInput);

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'EDIT',
    module: MODULES.ROLE,
    resourceType: 'RolePermission',
    resourceId: role._id.toString(),
    description: `Updated module permissions for role ${role.name} (${role.code})`,
    metadata: { updatedModules: Object.keys(permissionsInput) },
  });

  return getRoleWithPermissions(role._id.toString());
}

export async function duplicateRole(
  sourceRoleId: string,
  input: DuplicateRoleInput,
  actor: ActorContext
) {
  await connectDB();
  const sourceRole = await Role.findById(sourceRoleId).lean();
  if (!sourceRole) throw new NotFoundError('Source role not found');

  const existing = await Role.findOne({
    $or: [{ code: input.code }, { name: input.name }],
  });
  if (existing) {
    throw new ConflictError('A role with this name or code already exists');
  }

  const newRole = await Role.create({
    name: input.name,
    code: input.code,
    description: input.description ?? `Cloned from ${sourceRole.name}`,
    isSystem: false,
    isSuperAdmin: false,
    isActive: true,
  });

  const sourcePerms = await RolePermission.find({ role: sourceRole._id }).lean();
  if (sourcePerms.length > 0) {
    await RolePermission.insertMany(
      sourcePerms.map((sp) => ({
        role: newRole._id,
        module: sp.module,
        moduleCode: sp.moduleCode,
        actions: sp.actions,
      }))
    );
  }

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'CREATE',
    module: MODULES.ROLE,
    resourceType: 'Role',
    resourceId: newRole._id.toString(),
    description: `Duplicated role ${sourceRole.name} into ${newRole.name} (${newRole.code})`,
  });

  return getRoleWithPermissions(newRole._id.toString());
}

export async function deleteRole(id: string, actor: ActorContext) {
  await connectDB();
  const role = await Role.findById(id);
  if (!role) throw new NotFoundError('Role not found');

  if (role.isSystem || role.isSuperAdmin) {
    throw new ForbiddenError('System and Super Admin roles cannot be deleted');
  }

  const assignedUsersCount = await User.countDocuments({ role: role._id });
  if (assignedUsersCount > 0) {
    throw new ConflictError(
      `Cannot delete role: ${assignedUsersCount} user(s) are currently assigned to it`
    );
  }

  await RolePermission.deleteMany({ role: role._id });
  await role.deleteOne();

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'DELETE',
    module: MODULES.ROLE,
    resourceType: 'Role',
    resourceId: id,
    description: `Deleted custom role ${role.name} (${role.code})`,
  });
}

export async function getUsersByRole(roleId: string) {
  await connectDB();
  const role = await Role.findById(roleId).lean();
  if (!role) throw new NotFoundError('Role not found');

  return User.find({ role: role._id })
    .select('firstName lastName email isActive avatarUrl lastLoginAt')
    .sort({ firstName: 1 })
    .lean();
}

export async function assignRoleToUser(
  input: AssignRoleInput,
  actor: ActorContext
) {
  await connectDB();

  // Security Rule: Prevent users from changing their own role
  if (input.userId === actor.id) {
    throw new ForbiddenError('You cannot change your own assigned role');
  }

  const [targetUser, targetRole] = await Promise.all([
    User.findById(input.userId).populate('role'),
    Role.findById(input.roleId),
  ]);

  if (!targetUser) throw new NotFoundError('Target user not found');
  if (!targetRole || !targetRole.isActive) {
    throw new NotFoundError('Target role not found or inactive');
  }

  // Security Rule: Prevent privilege escalation to Super Admin
  if (targetRole.isSuperAdmin && !actor.isSuperAdmin) {
    throw new ForbiddenError(
      'Only a Super Admin can assign the Super Admin role'
    );
  }

  const currentRole = targetUser.role as unknown as {
    name?: string;
    isSuperAdmin?: boolean;
  } | null;

  if (currentRole?.isSuperAdmin && !actor.isSuperAdmin) {
    throw new ForbiddenError(
      'Only a Super Admin can modify another Super Admin user'
    );
  }

  const previousRoleName = currentRole?.name ?? 'None';
  targetUser.role = targetRole._id;
  await targetUser.save();

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.roleCode,
    action: 'ASSIGN',
    module: MODULES.ROLE,
    resourceType: 'User',
    resourceId: targetUser._id.toString(),
    description: `Assigned role ${targetRole.name} to ${targetUser.email} (previous: ${previousRoleName})`,
  });

  return {
    userId: targetUser._id.toString(),
    email: targetUser.email,
    roleId: targetRole._id.toString(),
    roleName: targetRole.name,
  };
}
