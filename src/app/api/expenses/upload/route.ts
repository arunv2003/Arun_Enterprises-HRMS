import { NextRequest } from 'next/server';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { apiSuccess } from '@/lib/api-response';
import { handleApiError, ValidationError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
};

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(req: NextRequest) {
  try {
    await requirePermission('EXPENSE', 'CREATE');

    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      throw new ValidationError('Receipt file is required');
    }

    const ext = ALLOWED_MIME_TO_EXT[file.type];
    if (!ext) {
      throw new ValidationError(
        'Only JPG, PNG, WEBP, GIF, and PDF receipt files are allowed'
      );
    }

    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      throw new ValidationError('Receipt file must be between 1 byte and 5 MB');
    }

    const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'expenses');
    await fs.mkdir(uploadDir, { recursive: true });

    const filename = `receipt-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const filePath = path.join(uploadDir, filename);
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(filePath, buffer);

    const proto = req.headers.get('x-forwarded-proto') || 'http';
    const host = req.headers.get('host');
    const origin = host ? `${proto}://${host}` : req.nextUrl.origin;
    const url = `${origin}/api/expenses/receipt/${filename}`;

    return apiSuccess({
      url,
      path: `/uploads/expenses/${filename}`,
      filename,
      mimeType: file.type,
      size: file.size,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
