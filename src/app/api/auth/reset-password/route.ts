import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { requireAuth } from '@/lib/rbac';
import { resetUserPassword } from '@/services/auth.service';
import { resetPasswordSchema } from '@/validations/auth.validation';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const parsed = resetPasswordSchema.parse(body);

    const ipAddress =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || undefined;
    const userAgent = req.headers.get('user-agent') || undefined;

    await resetUserPassword(user.id, parsed.newPassword, {
      ipAddress,
      userAgent,
    });

    return apiSuccess({ message: 'Password updated successfully' });
  } catch (error) {
    return handleApiError(error);
  }
}
