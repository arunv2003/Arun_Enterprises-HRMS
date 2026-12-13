import { getAuthTokenFromCookies, verifyAuthToken } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import { ForbiddenError, UnauthorizedError } from '@/lib/errors';
import { Employee } from '@/models/Employee';
import { RolePermission } from '@/models/RolePermission';
import { User } from '@/models/User';
import '@/models/Role';
import '@/models/Module';

export type DynamicPermissionMap = Record<string, Record<string, boolean>>;

export interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  roleId: string;
  roleCode: string;
  roleName: string;
  isSuperAdmin: boolean;
  employeeId?: string;
  employeeStatus?: string;
  permissions: DynamicPermissionMap;
}

function mapActionsObject(rawActions: unknown): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  if (!rawActions) return result;
  if (rawActions instanceof Map) {
    for (const [k, v] of rawActions.entries()) {
      result[String(k).toUpperCase()] = Boolean(v);
    }
    return result;
  }
  if (typeof rawActions === 'object') {
    for (const [k, v] of Object.entries(rawActions as Record<string, unknown>)) {
      result[String(k).toUpperCase()] = Boolean(v);
    }
  }
  return result;
}

function hasActionInRecord(
  actions: Record<string, boolean>,
  action: string
): boolean {
  const normalized = action.toUpperCase();
  if (actions['MANAGE']) return true;
  if (normalized === 'VIEW') {
    return Boolean(actions['VIEW'] || actions['VIEW_OWN'] || actions['VIEW_ALL']);
  }
  if (normalized === 'VIEW_OWN') {
    return Boolean(actions['VIEW_OWN'] || actions['VIEW'] || actions['VIEW_ALL']);
  }
  if (normalized === 'VIEW_ALL') {
    return Boolean(actions['VIEW_ALL']);
  }
  return Boolean(actions[normalized]);
}

export function checkPermissionInMap(
  permissions: DynamicPermissionMap | undefined,
  moduleCode: string,
  action: string,
  isSuperAdmin = false
): boolean {
  if (isSuperAdmin) return true;
  if (!permissions) return false;
  const mod = permissions[moduleCode.toUpperCase()];
  if (!mod) return false;
  return hasActionInRecord(mod, action);
}

/**
 * Dynamic server-side permission check against fresh MongoDB RolePermission records.
 * Example: await hasPermission(userId, "EMPLOYEE", "VIEW")
 */
export async function hasPermission(
  userId: string,
  moduleCode: string,
  action: string
): Promise<boolean> {
  await connectDB();

  const user = await User.findById(userId).populate('role').lean();
  if (!user || !user.isActive) return false;

  const roleDoc = user.role as unknown as {
    _id: { toString(): string };
    isActive: boolean;
    isSuperAdmin?: boolean;
    code?: string;
  } | null;

  if (!roleDoc || !roleDoc.isActive) return false;

  const empQuery = user.employee
    ? { _id: user.employee }
    : { $or: [{ user: user._id }, { email: user.email.toLowerCase() }] };
  const employee = await Employee.findOne(empQuery)
    .select('_id employmentStatus')
    .lean();
  if (employee && employee.employmentStatus !== 'ACTIVE') return false;

  if (roleDoc.isSuperAdmin || roleDoc.code === 'SUPER_ADMIN') return true;

  const rp = await RolePermission.findOne({
    role: roleDoc._id,
    moduleCode: moduleCode.toUpperCase(),
  }).lean();

  if (!rp) return false;
  const actions = mapActionsObject(rp.actions);
  return hasActionInRecord(actions, action);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = await getAuthTokenFromCookies();
  if (!token) return null;

  const payload = await verifyAuthToken(token);
  if (!payload) return null;

  await connectDB();
  const user = await User.findById(payload.userId).populate('role').lean();
  if (!user || !user.isActive) return null;

  const roleDoc = user.role as unknown as {
    _id: { toString(): string };
    code: string;
    name: string;
    isActive: boolean;
    isSuperAdmin?: boolean;
  } | null;

  if (!roleDoc || !roleDoc.isActive) return null;

  const empQuery = user.employee
    ? { _id: user.employee }
    : { $or: [{ user: user._id }, { email: user.email.toLowerCase() }] };

  const [rolePermissions, employee] = await Promise.all([
    RolePermission.find({ role: roleDoc._id }).lean(),
    Employee.findOne(empQuery).select('_id employmentStatus').lean(),
  ]);

  const permissions: DynamicPermissionMap = {};
  for (const rp of rolePermissions) {
    permissions[rp.moduleCode.toUpperCase()] = mapActionsObject(rp.actions);
  }

  return {
    id: user._id.toString(),
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: user.avatarUrl,
    roleId: roleDoc._id.toString(),
    roleCode: roleDoc.code,
    roleName: roleDoc.name,
    isSuperAdmin: Boolean(roleDoc.isSuperAdmin || roleDoc.code === 'SUPER_ADMIN'),
    employeeId: employee?._id
      ? employee._id.toString()
      : user.employee
        ? user.employee.toString()
        : undefined,
    employeeStatus: employee?.employmentStatus,
    permissions,
  };
}

export async function requireAuth(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new UnauthorizedError('Authentication required');
  }
  if (user.employeeStatus && user.employeeStatus !== 'ACTIVE') {
    throw new ForbiddenError(
      `Access denied: Employee status is ${user.employeeStatus}. Only ACTIVE employees can perform actions.`
    );
  }
  return user;
}

export async function requirePermission(
  moduleCode: string,
  action: string
): Promise<SessionUser> {
  const user = await requireAuth();
  if (
    !checkPermissionInMap(
      user.permissions,
      moduleCode,
      action,
      user.isSuperAdmin
    )
  ) {
    throw new ForbiddenError(
      `Missing permission: ${moduleCode.toUpperCase()}:${action.toUpperCase()}`
    );
  }
  return user;
}

/**
 * Record-level restriction for employee data:
 * Allows employees to view their own record unless they have broader EMPLOYEE VIEW/MANAGE permission.
 */
export function canAccessEmployeeRecord(
  sessionUser: SessionUser,
  targetEmployeeId: string,
  requiredAction = 'VIEW'
): boolean {
  if (sessionUser.isSuperAdmin) return true;
  if (
    sessionUser.employeeId &&
    sessionUser.employeeId === targetEmployeeId &&
    (requiredAction.toUpperCase() === 'VIEW' ||
      requiredAction.toUpperCase() === 'VIEW_OWN')
  ) {
    return true;
  }
  const effectiveAction =
    requiredAction.toUpperCase() === 'VIEW' ? 'VIEW_ALL' : requiredAction;
  return checkPermissionInMap(
    sessionUser.permissions,
    'EMPLOYEE',
    effectiveAction,
    sessionUser.isSuperAdmin
  );
}
