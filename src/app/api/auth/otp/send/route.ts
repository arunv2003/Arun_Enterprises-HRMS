import { NextRequest } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { handleApiError } from '@/lib/errors';
import { sendLoginOtp } from '@/services/auth.service';
import { sendOtpSchema } from '@/validations/auth.validation';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = sendOtpSchema.parse(body);

    const result = await sendLoginOtp(parsed.email);

    return apiSuccess({
      message: 'OTP sent to your email address',
      expiresInSeconds: result.expiresInSeconds,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
