import { NextResponse } from 'next/server';
import { formatActorLabel } from '@/lib/auth/rbac';
import { getSessionUser } from '@/lib/auth/session';
import {
  buildDriveDirectDownloadUrl,
  ensureDriveFilePublicRead,
  fetchDriveFileStream,
  isDriveConfigured,
} from '@/lib/gdrive/client';
import { formatNodeLogTarget } from '@/lib/domain/registry';
import { findVersionById, recordActivityLog } from '@/lib/store/repository';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await context.params;
    const found = await findVersionById(id);
    if (!found) {
      return NextResponse.json({ error: 'Versi file tidak ditemukan.' }, { status: 404 });
    }

    const { version, node, parentName } = found;

    await recordActivityLog(
      'DOWNLOAD',
      'Download Backup',
      formatNodeLogTarget(node, parentName),
      `Mengunduh ${version.fileName} (${version.version} • ${version.sizeMB.toFixed(1)} MB)`,
      formatActorLabel(user)
    );

    // Option A — Zero-Bandwidth Vercel Direct Download via Google Drive (HTTP 302 Redirect)
    if (version.driveFileId && isDriveConfigured()) {
      try {
        await ensureDriveFilePublicRead(version.driveFileId);
        return NextResponse.redirect(buildDriveDirectDownloadUrl(version.driveFileId), {
          status: 302,
          headers: {
            'Cache-Control': 'no-store',
          },
        });
      } catch (permErr) {
        console.warn(
          'Public-link permission failed, falling back to proxied Drive stream:',
          permErr
        );
        const driveRes = await fetchDriveFileStream(version.driveFileId);
        if (driveRes.ok && driveRes.body) {
          return new Response(driveRes.body, {
            status: 200,
            headers: {
              'Content-Type': driveRes.headers.get('content-type') || 'application/octet-stream',
              'Content-Disposition': `attachment; filename="${encodeURIComponent(version.fileName)}"`,
              'Cache-Control': 'no-store',
            },
          });
        }
      }
    }

    // Fallback manifest download for demo/baseline items without a Drive binary yet
    const manifest = [
      'PRN2 AUTOMATION DATABASE — ARCHIVE MANIFEST',
      '===========================================',
      `Equipment   : ${node.name}`,
      `Type / Brand: ${node.equipType || '-'} / ${node.brand || '-'}`,
      `Model       : ${node.cpuModel || '-'}`,
      `Software    : ${node.software || '-'} ${node.softwareVer || ''}`.trim(),
      `Program File: ${version.fileName}`,
      `Version     : ${version.version}`,
      `Uploaded By : ${version.engineer}`,
      `Timestamp   : ${version.timestamp}`,
      `Change Note : ${version.note}`,
      '',
      '(File biner belum di-upload ke Google Drive untuk versi seed ini.)',
    ].join('\n');

    return new Response(manifest, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(`${version.fileName}_${version.version}.txt`)}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('GET /api/versions/[id]/download error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Download gagal' },
      { status: 500 }
    );
  }
}
