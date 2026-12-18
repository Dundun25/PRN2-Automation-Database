import { NextResponse } from 'next/server';
import {
  canCancelCheckOut,
  canCheckOutIn,
  formatActorLabel,
} from '@/lib/auth/rbac';
import { getSessionUser } from '@/lib/auth/session';
import { extractFileExtension, normalizeExtension } from '@/lib/domain/registry';
import {
  ensureDriveFilePublicRead,
  getDriveFileMetadata,
  isDriveConfigured,
} from '@/lib/gdrive/client';
import { checkInEquipmentVersion, listAllNodes } from '@/lib/store/repository';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canCheckOutIn(user.role)) {
      return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
    }

    const { id } = await context.params;
    const all = await listAllNodes();
    const existing = all.find((n) => n.id === id && n.kind === 'equipment');
    if (!existing) {
      return NextResponse.json({ error: 'Equipment tidak ditemukan.' }, { status: 404 });
    }
    if (existing.status !== 'checked_out') {
      return NextResponse.json(
        {
          error: 'Check-In ditolak: status Check-Out sudah tidak aktif (mungkin sudah di-Check-In atau di-Unlock).',
          conflict: true,
        },
        { status: 409 }
      );
    }
    if (existing.checkedOutBy && !canCancelCheckOut(user, existing.checkedOutBy)) {
      return NextResponse.json(
        { error: `Equipment sedang di-Check-Out oleh ${existing.checkedOutBy}.`, conflict: true },
        { status: 409 }
      );
    }

    const body = (await request.json()) as {
      version: string;
      fileName: string;
      sizeBytes?: number;
      hasFile?: boolean;
      bypassExtension?: boolean;
      driveFileId?: string | null;
      driveWebViewLink?: string | null;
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

    const requiredExt = normalizeExtension(existing.allowedExtension);
    const uploadedExt = extractFileExtension(body.fileName);
    if (requiredExt && !body.bypassExtension && uploadedExt !== requiredExt) {
      return NextResponse.json(
        {
          error: `Ekstensi file tidak sesuai (${uploadedExt || 'tanpa ekstensi'}). Harus ${requiredExt} atau centang Bypass.`,
        },
        { status: 400 }
      );
    }

    let sizeBytes = Number(body.sizeBytes || 0);
    let driveFileId = body.driveFileId || null;
    let driveWebViewLink = body.driveWebViewLink || null;
    let sha256: string | null = null;

    // Verify uploaded file metadata & grant public-link read permission for zero-bandwidth direct downloads
    if (driveFileId && isDriveConfigured()) {
      try {
        const [meta] = await Promise.all([
          getDriveFileMetadata(driveFileId),
          ensureDriveFilePublicRead(driveFileId).catch((err) => {
            console.warn('Could not set public-link permission on Check-In file:', err);
          }),
        ]);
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
      engineer: formatActorLabel(user),
      note: body.note,
      bypassExtension: Boolean(body.bypassExtension),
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
