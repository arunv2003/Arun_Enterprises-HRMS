import { v2 as cloudinary } from 'cloudinary';
import { getEnv } from '@/config/env';

let configured = false;

function ensureCloudinaryConfigured() {
  if (configured) return;
  const { cloudinaryCloudName, cloudinaryApiKey, cloudinaryApiSecret } = getEnv();
  if (cloudinaryCloudName && cloudinaryApiKey && cloudinaryApiSecret) {
    cloudinary.config({
      cloud_name: cloudinaryCloudName,
      api_key: cloudinaryApiKey,
      api_secret: cloudinaryApiSecret,
      secure: true,
    });
    configured = true;
  }
}

export interface UploadResult {
  url: string;
  publicId: string;
  format?: string;
  bytes?: number;
}

export async function uploadToCloudinary(
  fileDataUri: string,
  folder = 'hrms/uploads'
): Promise<UploadResult> {
  ensureCloudinaryConfigured();
  const result = await cloudinary.uploader.upload(fileDataUri, {
    folder,
    resource_type: 'auto',
  });

  return {
    url: result.secure_url,
    publicId: result.public_id,
    format: result.format,
    bytes: result.bytes,
  };
}

export async function deleteFromCloudinary(publicId: string): Promise<void> {
  ensureCloudinaryConfigured();
  await cloudinary.uploader.destroy(publicId);
}
