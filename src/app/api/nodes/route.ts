import { NextResponse } from 'next/server';
import { z } from 'zod';
import { canCreateOrEditNode, formatActorLabel } from '@/lib/auth/rbac';
import { getSessionUser } from '@/lib/auth/session';
import { createNode } from '@/lib/store/repository';

const createNodeSchema = z.object({
  kind: z.enum(['folder', 'equipment']),
  parentId: z.string().nullable().optional(),
  name: z.string().min(1).max(160),
  folderType: z.string().optional(),
  symbol: z.string().optional(),
  classId: z.string().optional(),
  brand: z.string().optional(),
  cpuModel: z.string().optional(),
  software: z.string().optional(),
  softwareVer: z.string().optional(),
  fileName: z.string().optional(),
  allowedExtension: z.string().nullable().optional(),
  configBlocks: z.array(z.any()).optional(),
});

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canCreateOrEditNode(user.role)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya Engineer atau Admin yang dapat menambah item/equipment.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = createNodeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Data tidak valid', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const created = await createNode({
      ...parsed.data,
      parentId: parsed.data.parentId ?? null,
      engineer: formatActorLabel(user),
    });
    return NextResponse.json({ node: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/nodes error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create node' },
      { status: 500 }
    );
  }
}
