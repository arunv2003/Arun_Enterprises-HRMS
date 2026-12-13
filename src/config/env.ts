const DEV_FALLBACK_JWT_SECRET = 'dev-only-enterprise-hrms-jwt-secret-change-me-32';

export function getEnv() {
  const isProd = process.env.NODE_ENV === 'production';
  const jwtSecret = process.env.JWT_SECRET || (isProd ? '' : DEV_FALLBACK_JWT_SECRET);

  if (isProd && (!jwtSecret || jwtSecret.length < 32)) {
    throw new Error('JWT_SECRET must be at least 32 characters in production.');
  }

  return {
    mongodbUri: process.env.MONGODB_URI || 'mongodb+srv://arunv2074_db_user:MkTZCRhQAKNCewrb@cluster0.zpheezk.mongodb.net/enterprise_hrms',
    jwtSecret,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
    cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
    smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
    smtpPort: Number(process.env.SMTP_PORT || 587),
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
    appName: process.env.NEXT_PUBLIC_APP_NAME || 'Enterprise HRMS',
    isProd,
  };
}
