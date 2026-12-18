import { NextResponse } from 'next/server';
import {
  canCancelCheckOut,
  canCheckOutIn,
  formatActorLabel,
} from '@/lib/auth/rbac';
import { getSessionUser } from '@/lib/auth/session';
import {
  cancelCheckOutEquipment,
  checkOutEquipment,
  ConflictError,
  listAllNodes,
} from '@/lib/store/repository';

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
    const body = (await request.json()) as { note?: string };
    const note = (body.note || '').trim();
    if (!note) {
      return NextResponse.json({ error: 'Catatan Work Order wajib diisi.' }, { status: 400 });
    }

    const actor = formatActorLabel(user);
    const updated = await checkOutEquipment(id, actor, note);
    if (!updated) {
      return NextResponse.json({ error: 'Equipment tidak ditemukan.' }, { status: 404 });
    }
    return NextResponse.json({ node: updated });
  } catch (err) {
    if (err instanceof ConflictError) {
      return NextResponse.json({ error: err.message, conflict: true }, { status: 409 });
    }
    console.error('POST /api/nodes/[id]/checkout error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Check-Out gagal' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await context.params;
    const all = await listAllNodes();
    const existing = all.find((n) => n.id === id && n.kind === 'equipment');
    if (!existing) {
      return NextResponse.json({ error: 'Equipment tidak ditemukan.' }, { status: 404 });
    }
    if (existing.status !== 'checked_out') {
      return NextResponse.json(
        { error: 'Equipment sudah tidak dalam status Check-Out.', conflict: true },
        { status: 409 }
      );
    }

    if (!canCancelCheckOut(user, existing.checkedOutBy)) {
      return NextResponse.json(
        {
          error:
            'Anda hanya dapat membatalkan Check-Out milik sendiri. Hubungi Admin untuk Force Unlock.',
        },
        { status: 403 }
      );
    }

    const updated = await cancelCheckOutEquipment(id, formatActorLabel(user));
    if (!updated) {
      return NextResponse.json({ error: 'Equipment tidak ditemukan.' }, { status: 404 });
    }
    return NextResponse.json({ node: updated });
  } catch (err) {
    if (err instanceof ConflictError) {
      return NextResponse.json({ error: err.message, conflict: true }, { status: 409 });
    }
    console.error('DELETE /api/nodes/[id]/checkout error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Batal Check-Out gagal' },
      { status: 500 }
    );
  }
}
