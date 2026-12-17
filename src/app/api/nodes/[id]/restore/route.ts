import { NextResponse } from 'next/server';
import { restoreEquipmentVersion } from '@/lib/store/repository';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      targetVersion: string;
      reason?: string;
      engineer?: string;
    };

    if (!body.targetVersion) {
      return NextResponse.json({ error: 'Versi target wajib dipilih.' }, { status: 400 });
    }

    const updated = await restoreEquipmentVersion(
      id,
      body.targetVersion,
      body.reason || '',
      body.engineer || 'Syahdan Hanif (Shift 1)'
    );

    if (!updated) {
      return NextResponse.json({ error: 'Equipment atau versi tidak ditemukan.' }, { status: 404 });
    }

    return NextResponse.json({ node: updated });
  } catch (err) {
    console.error('POST /api/nodes/[id]/restore error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Restore gagal' },
      { status: 500 }
    );
  }
}
