import { NextResponse } from 'next/server';
import { canCreateOrEditNode } from '@/lib/auth/rbac';
import { getSessionUser } from '@/lib/auth/session';
import {
  initiateDirectResumableUpload,
  isDriveConfigured,
} from '@/lib/gdrive/client';
import { ensureNodeConfigDriveFolder, listAllNodes } from '@/lib/store/repository';

function sanitizeFileSegment(input: string): string {
  return input
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
}

/**
 * Zero-Bandwidth Direct Resumable Upload into a node's hidden `.config` folder on Google Drive.
 * Works for ANY node in Plant Explorer (folder item, sub-item, panel, or equipment).
 * Extensible for photos now and documents/config files in the future.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canCreateOrEditNode(user.role)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya Engineer atau Admin yang dapat mengunggah file konfigurasi.' },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const body = (await request.json()) as {
      fileName: string;
      fileSize: number;
      mimeType?: string;
      assetKind?: 'photo' | 'document' | 'other';
    };

    if (!body.fileName?.trim()) {
      return NextResponse.json({ error: 'Nama file wajib diisi.' }, { status: 400 });
    }

    const all = await listAllNodes();
    const target = all.find((n) => n.id === id);
    if (!target) {
      return NextResponse.json({ error: 'Item tidak ditemukan.' }, { status: 404 });
    }

    const kind = body.assetKind || 'photo';
    const safeOrig = sanitizeFileSegment(body.fileName) || `${kind}.bin`;
    const wibParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date());
    const pick = (t: string) => wibParts.find((p) => p.type === t)?.value || '00';
    const stamp = `${pick('year')}${pick('month')}${pick('day')}${pick('hour') === '24' ? '00' : pick('hour')}${pick('minute')}${pick('second')}`;
    const driveFileName = `${kind}_${stamp}_${safeOrig}`;

    if (!isDriveConfigured()) {
      return NextResponse.json({
        mode: 'demo',
        sessionUri: null,
        driveFileName,
        message: 'Google Drive belum dikonfigurasi. Menggunakan penyimpanan lokal mode demo.',
      });
    }

    const configFolderId = await ensureNodeConfigDriveFolder(id);
    if (!configFolderId) {
      return NextResponse.json(
        { error: 'Gagal menyiapkan folder .config di Google Drive.' },
        { status: 500 }
      );
    }

    const origin = request.headers.get('origin') || '';
    const { sessionUri } = await initiateDirectResumableUpload({
      fileName: driveFileName,
      mimeType: body.mimeType || 'application/octet-stream',
      fileSize: Number(body.fileSize || 0),
      parentFolderId: configFolderId,
      origin,
    });

    return NextResponse.json({
      mode: 'drive',
      sessionUri,
      configFolderId,
      driveFileName,
    });
  } catch (err) {
    console.error('POST /api/nodes/[id]/config-upload-session error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal membuat sesi upload .config' },
      { status: 500 }
    );
  }
}
