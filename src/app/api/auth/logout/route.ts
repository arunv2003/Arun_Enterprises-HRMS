import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { getSessionUser } from '@/lib/rbac';
import { logoutCurrentUser } from '@/services/auth.service';

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    const ipAddress =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || undefined;
    const userAgent = req.headers.get('user-agent') || undefined;

    await logoutCurrentUser(
      session
        ? {
            userId: session.id,
            email: session.email,
            roleCode: session.roleCode,
          }
        : undefined,
      { ipAddress, userAgent }
    );

    return apiSuccess({ message: 'Logged out successfully' });
  } catch (error) {
    return handleApiError(error);
  }
}
