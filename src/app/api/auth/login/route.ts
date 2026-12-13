import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { loginWithEmailPassword } from '@/services/auth.service';
import { loginSchema } from '@/validations/auth.validation';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.parse(body);

    const ipAddress =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      undefined;
    const userAgent = req.headers.get('user-agent') || undefined;

    const user = await loginWithEmailPassword(parsed.email, parsed.password, {
      ipAddress,
      userAgent,
    });

    return apiSuccess({ user });
  } catch (error) {
    return handleApiError(error);
  }
}
