import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { handleApiError, NotFoundError, ValidationError } from '@/lib/errors';
import { requirePermission } from '@/lib/rbac';

const EXT_TO_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
};

interface RouteContext {
  params: Promise<{ filename: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    await requirePermission('RECRUITMENT', 'VIEW');

    const { filename } = await context.params;
    if (!/^[a-zA-Z0-9._-]+$/.test(filename) || filename.includes('..')) {
      throw new ValidationError('Invalid filename');
    }

    const filePath = path.join(process.cwd(), 'public', 'uploads', 'resumes', filename);
    let data: Buffer;
    try {
      data = await fs.readFile(filePath);
    } catch {
      throw new NotFoundError('Resume file not found');
    }

    const ext = path.extname(filename).toLowerCase();
    const contentType = EXT_TO_MIME[ext] || 'application/octet-stream';

    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${filename}"`,
        'Cache-Control': 'private, max-age=31536000',
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
