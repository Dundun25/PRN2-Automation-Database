import { NextResponse } from 'next/server';
import { deleteNodeCascade, updateNode } from '@/lib/store/repository';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const updated = await updateNode(id, body);
    if (!updated) {
      return NextResponse.json({ error: 'Item tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ node: updated });
  } catch (err) {
    console.error('PATCH /api/nodes/[id] error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update node' },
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
    const result = await deleteNodeCascade(id);
    if (!result) {
      return NextResponse.json({ error: 'Item tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error('DELETE /api/nodes/[id] error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete node' },
      { status: 500 }
    );
  }
}
