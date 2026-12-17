import { NextResponse } from 'next/server';
import { getDriveFileMetadata, isDriveConfigured } from '@/lib/gdrive/client';
import { checkInEquipmentVersion } from '@/lib/store/repository';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      version: string;
      fileName: string;
      sizeBytes?: number;
      hasFile?: boolean;
      driveFileId?: string | null;
      driveWebViewLink?: string | null;
      engineer?: string;
      note: string;
    };

    if (!body.version?.trim() || !body.note?.trim()) {
      return NextResponse.json(
        { error: 'Versi baru dan catatan perubahan wajib diisi.' },
        { status: 400 }
      );
    }

    if (isDriveConfigured() && !body.driveFileId) {
      return NextResponse.json(
        { error: 'File program baru wajib di-upload sebelum Check-In.' },
        { status: 400 }
      );
    }

    if (!isDriveConfigured() && !body.hasFile && !body.driveFileId && !Number(body.sizeBytes || 0)) {
      return NextResponse.json(
        { error: 'File program baru wajib dipilih sebelum Check-In.' },
        { status: 400 }
      );
    }

    let sizeBytes = Number(body.sizeBytes || 0);
    let driveFileId = body.driveFileId || null;
    let driveWebViewLink = body.driveWebViewLink || null;
    let sha256: string | null = null;

    // Verify uploaded file metadata directly from Google Drive when driveFileId is provided
    if (driveFileId && isDriveConfigured()) {
      try {
        const meta = await getDriveFileMetadata(driveFileId);
        sizeBytes = meta.size || sizeBytes;
        driveWebViewLink = meta.webViewLink || driveWebViewLink;
        sha256 = meta.sha256Checksum || null;
      } catch (err) {
        console.warn('Could not verify Drive metadata after direct upload:', err);
      }
    }

    const updated = await checkInEquipmentVersion(id, {
      version: body.version,
      fileName: body.fileName || 'Program.prg',
      sizeBytes,
      driveFileId,
      driveWebViewLink,
      sha256,
      engineer: body.engineer || 'Syahdan Hanif (Shift 1)',
      note: body.note,
    });

    if (!updated) {
      return NextResponse.json({ error: 'Equipment tidak ditemukan.' }, { status: 404 });
    }

    return NextResponse.json({ node: updated });
  } catch (err) {
    console.error('POST /api/nodes/[id]/checkin error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Check-In gagal' },
      { status: 500 }
    );
  }
}
