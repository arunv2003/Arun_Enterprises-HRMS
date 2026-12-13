import { NextRequest } from 'next/server';
import { getEnv } from '@/config/env';
import { apiSuccess } from '@/lib/api-response';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { handleApiError, ValidationError } from '@/lib/errors';
import { requireAuth } from '@/lib/rbac';

export async function POST(req: NextRequest) {
  try {
    await requireAuth();
    const { fileDataUri, folder } = await req.json();

    if (!fileDataUri || typeof fileDataUri !== 'string') {
      throw new ValidationError('fileDataUri is required');
    }

    const { cloudinaryCloudName, cloudinaryApiKey, cloudinaryApiSecret } = getEnv();
    if (!cloudinaryCloudName || !cloudinaryApiKey || !cloudinaryApiSecret) {
      throw new ValidationError(
        'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in .env'
      );
    }

    const uploaded = await uploadToCloudinary(fileDataUri, folder || 'hrms/employees');
    return apiSuccess(uploaded);
  } catch (error) {
    return handleApiError(error);
  }
}
