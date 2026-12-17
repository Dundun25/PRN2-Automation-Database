import { NextResponse } from 'next/server';
import { cancelCheckOutEquipment, checkOutEquipment } from '@/lib/store/repository';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as { engineer?: string; note?: string };
    const engineer = (body.engineer || 'Syahdan Hanif (Shift 1)').trim();
    const note = (body.note || '').trim();
    if (!note) {
      return NextResponse.json({ error: 'Catatan Work Order wajib diisi.' }, { status: 400 });
    }
    const updated = await checkOutEquipment(id, engineer, note);
    if (!updated) {
      return NextResponse.json({ error: 'Equipment tidak ditemukan.' }, { status: 404 });
    }
    return NextResponse.json({ node: updated });
  } catch (err) {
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
    const { id } = await context.params;
    const updated = await cancelCheckOutEquipment(id);
    if (!updated) {
      return NextResponse.json({ error: 'Equipment tidak ditemukan.' }, { status: 404 });
    }
    return NextResponse.json({ node: updated });
  } catch (err) {
    console.error('DELETE /api/nodes/[id]/checkout error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Batal Check-Out gagal' },
      { status: 500 }
    );
  }
}
