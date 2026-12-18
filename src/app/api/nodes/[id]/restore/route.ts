import { NextResponse } from 'next/server';
import { canRestoreVersion, formatActorLabel } from '@/lib/auth/rbac';
import { getSessionUser } from '@/lib/auth/session';
import { ConflictError, restoreEquipmentVersion } from '@/lib/store/repository';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canRestoreVersion(user.role)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya Engineer atau Admin yang dapat melakukan Restore versi.' },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const body = (await request.json()) as {
      targetVersion: string;
      reason?: string;
    };

    if (!body.targetVersion) {
      return NextResponse.json({ error: 'Versi target wajib dipilih.' }, { status: 400 });
    }

    const updated = await restoreEquipmentVersion(
      id,
      body.targetVersion,
      body.reason || '',
      formatActorLabel(user)
    );

    if (!updated) {
      return NextResponse.json({ error: 'Equipment atau versi tidak ditemukan.' }, { status: 404 });
    }

    return NextResponse.json({ node: updated });
  } catch (err) {
    if (err instanceof ConflictError) {
      return NextResponse.json({ error: err.message, conflict: true }, { status: 409 });
    }
    console.error('POST /api/nodes/[id]/restore error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Restore gagal' },
      { status: 500 }
    );
  }
}
