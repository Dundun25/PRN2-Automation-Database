import { NextResponse } from 'next/server';
import { z } from 'zod';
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
  configBlocks: z.array(z.any()).optional(),
  engineer: z.string().optional(),
});

export async function POST(request: Request) {
  try {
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
