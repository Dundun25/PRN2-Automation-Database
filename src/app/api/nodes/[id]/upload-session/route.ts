import { NextResponse } from 'next/server';
import {
  canCancelCheckOut,
  canCheckOutIn,
  canCreateOrEditNode,
} from '@/lib/auth/rbac';
import { getSessionUser } from '@/lib/auth/session';
import {
  buildStandardProgramFileName,
  extractFileExtension,
  normalizeExtension,
} from '@/lib/domain/registry';
import {
  initiateDirectResumableUpload,
  isDriveConfigured,
} from '@/lib/gdrive/client';
import { ensureNodeDriveFolder, listAllNodes } from '@/lib/store/repository';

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
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await context.params;
    const body = (await request.json()) as {
      fileName: string;
      version: string;
      fileSize: number;
      mimeType?: string;
      bypassExtension?: boolean;
      isInitial?: boolean;
    };

    if (body.isInitial ? !canCreateOrEditNode(user.role) : !canCheckOutIn(user.role)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Role Anda tidak diizinkan mengunggah file program.' },
        { status: 403 }
      );
    }

    const all = await listAllNodes();
    const eq = all.find((n) => n.id === id && n.kind === 'equipment');
    if (!eq) {
      return NextResponse.json({ error: 'Equipment tidak ditemukan.' }, { status: 404 });
    }

    // Prevent stale tabs from uploading orphan files when Check-Out lock was released or owned by another user
    if (!body.isInitial) {
      if (eq.status !== 'checked_out') {
        return NextResponse.json(
          {
            error: 'Status Check-Out sudah tidak aktif. Refresh halaman dan Check-Out ulang sebelum upload.',
            conflict: true,
          },
          { status: 409 }
        );
      }
      if (eq.checkedOutBy && !canCancelCheckOut(user, eq.checkedOutBy)) {
        return NextResponse.json(
          {
            error: `Equipment sedang di-Check-Out oleh ${eq.checkedOutBy}.`,
            conflict: true,
          },
          { status: 409 }
        );
      }
    }

    const parentNode = eq.parentId ? all.find((n) => n.id === eq.parentId) : null;
    const uploadedExt = extractFileExtension(body.fileName);
    const requiredExt = normalizeExtension(eq.allowedExtension);

    if (!body.isInitial && requiredExt && !body.bypassExtension && uploadedExt !== requiredExt) {
      return NextResponse.json(
        {
          error: `Ekstensi file tidak sesuai (${uploadedExt || 'tanpa ekstensi'}). Harus ${requiredExt} atau centang Bypass.`,
        },
        { status: 400 }
      );
    }

    const driveFileName = buildStandardProgramFileName({
      parentName: parentNode?.name,
      equipmentName: eq.name,
      version: body.version || 'v1.0',
      extension: uploadedExt || requiredExt,
    });

    if (!isDriveConfigured()) {
      return NextResponse.json({
        mode: 'demo',
        sessionUri: null,
        driveFileName,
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
