import crypto from 'crypto';
import { MODULES, type RoleCode } from '@/config/constants';
import {
  clearAuthCookie,
  setAuthCookie,
  signAuthToken,
  verifyPassword,
  hashPassword,
} from '@/lib/auth';
import { connectDB } from '@/lib/db';
import { ForbiddenError, NotFoundError, UnauthorizedError, ValidationError } from '@/lib/errors';
import { sendLoginOtpEmail } from '@/lib/mailer';
import { Employee } from '@/models/Employee';
import { User, type IUser } from '@/models/User';
import '@/models/Role';
import { recordAuditLog } from './audit.service';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

const OTP_VALIDITY_SECONDS = 120;

function hashOtpCode(otp: string): string {
  return crypto.createHash('sha256').update(otp).digest('hex');
}

interface PopulatedRole {
  _id: { toString(): string };
  code: RoleCode;
  name: string;
  isActive: boolean;
  permissions: unknown;
}

async function assertLinkedEmployeeActive(user: IUser) {
  const query = user.employee
    ? { _id: user.employee }
    : { $or: [{ user: user._id }, { email: user.email.toLowerCase() }] };
  const employee = await Employee.findOne(query)
    .select('_id employmentStatus')
    .lean();
  if (employee && employee.employmentStatus !== 'ACTIVE') {
    throw new ForbiddenError(
      `Access denied: Employee status is ${employee.employmentStatus}. Only ACTIVE employees can sign in.`
    );
  }
}

async function issueSessionForUser(
  user: IUser,
  description: string,
  meta: RequestMeta = {}
) {
  const roleDoc = user.role as unknown as PopulatedRole | null;

  if (!roleDoc || !roleDoc.isActive) {
    throw new UnauthorizedError('Assigned role is inactive or missing');
  }

  const token = await signAuthToken({
    userId: user._id.toString(),
    email: user.email,
    roleCode: roleDoc.code,
    roleId: roleDoc._id.toString(),
    employeeId: user.employee ? user.employee.toString() : undefined,
  });

  user.lastLoginAt = new Date();
  await user.save();

  await setAuthCookie(token);

  await recordAuditLog({
    actorUserId: user._id.toString(),
    actorEmail: user.email,
    actorRole: roleDoc.code,
    action: 'LOGIN',
    module: MODULES.USER,
    resourceType: 'User',
    resourceId: user._id.toString(),
    description,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return {
    id: user._id.toString(),
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: user.avatarUrl,
    roleId: roleDoc._id.toString(),
    roleCode: roleDoc.code,
    roleName: roleDoc.name,
    employeeId: user.employee ? user.employee.toString() : undefined,
  };
}

export async function loginWithEmailPassword(
  email: string,
  password: string,
  meta: RequestMeta = {}
) {
  await connectDB();

  const user = await User.findOne({ email: email.toLowerCase() })
    .select('+passwordHash')
    .populate('role');

  if (!user) {
    throw new UnauthorizedError('Invalid email or password');
  }

  if (!user.isActive) {
    throw new UnauthorizedError('Your account has been deactivated. Contact HR or Admin.');
  }

  const isPasswordValid = await verifyPassword(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  await assertLinkedEmployeeActive(user);

  return issueSessionForUser(user, `User ${user.email} signed in`, meta);
}

export async function sendLoginOtp(email: string) {
  await connectDB();

  const user = await User.findOne({ email: email.toLowerCase() }).populate('role');
  if (!user) {
    throw new NotFoundError('No account found with this email address');
  }

  if (!user.isActive) {
    throw new UnauthorizedError('Your account has been deactivated. Contact HR or Admin.');
  }

  const roleDoc = user.role as unknown as PopulatedRole | null;
  if (!roleDoc || !roleDoc.isActive) {
    throw new UnauthorizedError('Assigned role is inactive or missing');
  }

  await assertLinkedEmployeeActive(user);

  const otp = crypto.randomInt(100000, 1000000).toString();
  user.loginOtpHash = hashOtpCode(otp);
  user.loginOtpExpiresAt = new Date(Date.now() + OTP_VALIDITY_SECONDS * 1000);
  await user.save();

  await sendLoginOtpEmail(user.email, otp, user.firstName);

  return { expiresInSeconds: OTP_VALIDITY_SECONDS };
}

export async function verifyLoginOtp(
  email: string,
  otp: string,
  meta: RequestMeta = {}
) {
  await connectDB();

  const user = await User.findOne({ email: email.toLowerCase() })
    .select('+loginOtpHash +loginOtpExpiresAt')
    .populate('role');

  if (!user) {
    throw new UnauthorizedError('Invalid email or OTP');
  }

  if (!user.isActive) {
    throw new UnauthorizedError('Your account has been deactivated. Contact HR or Admin.');
  }

  if (!user.loginOtpHash || !user.loginOtpExpiresAt) {
    throw new UnauthorizedError('No active OTP found. Please request a new OTP.');
  }

  if (user.loginOtpExpiresAt.getTime() < Date.now()) {
    user.loginOtpHash = undefined;
    user.loginOtpExpiresAt = undefined;
    await user.save();
    throw new UnauthorizedError('OTP has expired. Please request a new OTP.');
  }

  const providedHash = Buffer.from(hashOtpCode(otp));
  const storedHash = Buffer.from(user.loginOtpHash);
  const isMatch =
    providedHash.length === storedHash.length &&
    crypto.timingSafeEqual(providedHash, storedHash);

  if (!isMatch) {
    throw new UnauthorizedError('Invalid OTP code');
  }

  // Expire/clear OTP immediately on successful verification
  user.loginOtpHash = undefined;
  user.loginOtpExpiresAt = undefined;

  await assertLinkedEmployeeActive(user);

  return issueSessionForUser(
    user,
    `User ${user.email} signed in via email OTP`,
    meta
  );
}

export async function logoutCurrentUser(
  actor?: { userId: string; email: string; roleCode: string },
  meta: RequestMeta = {}
) {
  await clearAuthCookie();

  if (actor) {
    await connectDB();
    await recordAuditLog({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.roleCode,
      action: 'LOGOUT',
      module: MODULES.USER,
      resourceType: 'User',
      resourceId: actor.userId,
      description: `User ${actor.email} signed out`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  meta: RequestMeta = {}
) {
  await connectDB();

  const user = await User.findById(userId).select('+passwordHash').populate('role');
  if (!user) {
    throw new NotFoundError('User not found');
  }

  const isMatch = await verifyPassword(currentPassword, user.passwordHash);
  if (!isMatch) {
    throw new ValidationError('Current password is incorrect');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.passwordChangedAt = new Date();
  await user.save();

  const roleDoc = user.role as unknown as { code: string } | null;

  await recordAuditLog({
    actorUserId: user._id.toString(),
    actorEmail: user.email,
    actorRole: roleDoc?.code ?? 'UNKNOWN',
    action: 'CHANGE_PASSWORD',
    module: MODULES.USER,
    resourceType: 'User',
    resourceId: user._id.toString(),
    description: `User ${user.email} changed their password`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });
}

export async function resetUserPassword(
  userId: string,
  newPassword: string,
  meta: RequestMeta = {}
) {
  await connectDB();

  const user = await User.findById(userId).populate('role');
  if (!user) {
    throw new NotFoundError('User not found');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.passwordChangedAt = new Date();
  await user.save();

  const roleDoc = user.role as unknown as { code: string } | null;

  await recordAuditLog({
    actorUserId: user._id.toString(),
    actorEmail: user.email,
    actorRole: roleDoc?.code ?? 'UNKNOWN',
    action: 'RESET_PASSWORD',
    module: MODULES.USER,
    resourceType: 'User',
    resourceId: user._id.toString(),
    description: `User ${user.email} reset password after email OTP verification`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });
}
