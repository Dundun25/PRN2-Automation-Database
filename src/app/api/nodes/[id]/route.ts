import { NextResponse } from 'next/server';
import {
  canCreateOrEditNode,
  canMoveOrDeleteNode,
  formatActorLabel,
} from '@/lib/auth/rbac';
import { getSessionUser } from '@/lib/auth/session';
import { normalizeExtension } from '@/lib/domain/registry';
import { deleteNodeCascade, listAllNodes, updateNode } from '@/lib/store/repository';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;

    const all = await listAllNodes();
    const existing = all.find((n) => n.id === id);
    if (!existing) {
      return NextResponse.json({ error: 'Item tidak ditemukan' }, { status: 404 });
    }

    const isMoving =
      body.parentId !== undefined && (body.parentId ?? null) !== (existing.parentId ?? null);
    if (isMoving && !canMoveOrDeleteNode(user.role)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya Admin yang dapat memindahkan lokasi item/equipment.' },
        { status: 403 }
      );
    }
    if (!canCreateOrEditNode(user.role)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya Engineer atau Admin yang dapat mengedit data.' },
        { status: 403 }
      );
    }

    // Only Admin can modify allowedExtension on an equipment
    if (body.allowedExtension !== undefined && user.role !== 'admin') {
      const requestedExt = normalizeExtension(String(body.allowedExtension || ''));
      const currentExt = normalizeExtension(existing.allowedExtension);
      if (requestedExt !== currentExt) {
        return NextResponse.json(
          { error: 'Hanya Admin yang dapat mengubah ekstensi file yang diizinkan.' },
          { status: 403 }
        );
      }
      delete body.allowedExtension;
    }

    const updated = await updateNode(id, {
      ...body,
      engineer: formatActorLabel(user),
    });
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
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canMoveOrDeleteNode(user.role)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya Admin yang dapat menghapus item/equipment.' },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const result = await deleteNodeCascade(id, formatActorLabel(user));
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
