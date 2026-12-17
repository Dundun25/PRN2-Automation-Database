import { NextResponse } from 'next/server';
import {
  initiateDirectResumableUpload,
  isDriveConfigured,
} from '@/lib/gdrive/client';
import { ensureNodeDriveFolder } from '@/lib/store/repository';

/**
 * Option A — Zero-Bandwidth Vercel Direct Resumable Upload
 * Returns a single-file Google Drive resumable `sessionUri` so the browser
 * uploads binary program files (.gx3, .gxw, .exob, .acd) directly to Google Drive.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      fileName: string;
      version: string;
      fileSize: number;
      mimeType?: string;
    };

    if (!isDriveConfigured()) {
      return NextResponse.json({
        mode: 'demo',
        sessionUri: null,
        message: 'Google Drive belum dikonfigurasi. Menyimpan metadata revisi dalam mode demo.',
      });
    }

    const folderId = await ensureNodeDriveFolder(id);
    if (!folderId) {
      return NextResponse.json(
        { error: 'Gagal menyiapkan folder tujuan di Google Drive.' },
        { status: 500 }
      );
    }

    // Format filename cleanly in Drive with version tag: e.g. MixPress_L01_v2.5.gxw
    const cleanVer = (body.version || 'v1.0').replace(/[^a-zA-Z0-9._-]/g, '');
    const origName = (body.fileName || 'Program.bin').trim();
    const dotIdx = origName.lastIndexOf('.');
    const driveFileName =
      dotIdx > 0
        ? `${origName.slice(0, dotIdx)}_${cleanVer}${origName.slice(dotIdx)}`
        : `${origName}_${cleanVer}`;

    const origin = request.headers.get('origin') || '';
    const { sessionUri } = await initiateDirectResumableUpload({
      fileName: driveFileName,
      mimeType: body.mimeType || 'application/octet-stream',
      fileSize: Number(body.fileSize || 0),
      parentFolderId: folderId,
      origin,
    });

    return NextResponse.json({
      mode: 'drive',
      sessionUri,
      driveFolderId: folderId,
      driveFileName,
    });
  } catch (err) {
    console.error('POST /api/nodes/[id]/upload-session error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal membuat sesi upload Google Drive' },
      { status: 500 }
    );
  }
}
