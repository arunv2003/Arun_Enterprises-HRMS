import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { AUTH_COOKIE_NAME, type RoleCode } from '@/config/constants';
import { getEnv } from '@/config/env';

export interface AuthTokenPayload {
  userId: string;
  email: string;
  roleCode: RoleCode;
  roleId: string;
  employeeId?: string;
}

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(getEnv().jwtSecret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(
  password: string,
  hashedPassword: string
): Promise<boolean> {
  return bcrypt.compare(password, hashedPassword);
}

export async function signAuthToken(payload: AuthTokenPayload): Promise<string> {
  const { jwtExpiresIn } = getEnv();
  return new SignJWT({
    userId: payload.userId,
    email: payload.email,
    roleCode: payload.roleCode,
    roleId: payload.roleId,
    ...(payload.employeeId ? { employeeId: payload.employeeId } : {}),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(jwtExpiresIn)
    .sign(getSecretKey());
}

export async function verifyAuthToken(
  token: string
): Promise<AuthTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      typeof payload.userId !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.roleCode !== 'string' ||
      typeof payload.roleId !== 'string'
    ) {
      return null;
    }

    return {
      userId: payload.userId,
      email: payload.email,
      roleCode: payload.roleCode as RoleCode,
      roleId: payload.roleId,
      employeeId:
        typeof payload.employeeId === 'string' ? payload.employeeId : undefined,
    };
  } catch {
    return null;
  }
}

export async function setAuthCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: getEnv().isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });
}

export async function clearAuthCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, '', {
    httpOnly: true,
    secure: getEnv().isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export async function getAuthTokenFromCookies(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(AUTH_COOKIE_NAME)?.value ?? null;
}
