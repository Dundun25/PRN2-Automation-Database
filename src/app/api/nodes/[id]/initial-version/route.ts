import { NextResponse } from 'next/server';
import { getDriveFileMetadata, isDriveConfigured } from '@/lib/gdrive/client';
import { attachInitialVersionFile } from '@/lib/store/repository';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      fileName: string;
      sizeBytes?: number;
      driveFileId?: string | null;
      driveWebViewLink?: string | null;
      engineer?: string;
    };

    if (!body.fileName?.trim()) {
      return NextResponse.json({ error: 'Nama file program wajib diisi.' }, { status: 400 });
    }

    let sizeBytes = Number(body.sizeBytes || 0);
    let driveFileId = body.driveFileId || null;
    let driveWebViewLink = body.driveWebViewLink || null;
    let sha256: string | null = null;

    if (driveFileId && isDriveConfigured()) {
      try {
        const meta = await getDriveFileMetadata(driveFileId);
        sizeBytes = meta.size || sizeBytes;
        driveWebViewLink = meta.webViewLink || driveWebViewLink;
        sha256 = meta.sha256Checksum || null;
      } catch (err) {
        console.warn('Could not verify Drive metadata after initial push upload:', err);
      }
    }

    const updated = await attachInitialVersionFile(id, {
      fileName: body.fileName.trim(),
      sizeBytes,
      driveFileId,
      driveWebViewLink,
      sha256,
      engineer: body.engineer || 'Syahdan Hanif (Shift 1)',
    });

    if (!updated) {
      return NextResponse.json({ error: 'Equipment tidak ditemukan.' }, { status: 404 });
    }

    return NextResponse.json({ node: updated });
  } catch (err) {
    console.error('POST /api/nodes/[id]/initial-version error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Initial push gagal' },
      { status: 500 }
    );
  }
}
