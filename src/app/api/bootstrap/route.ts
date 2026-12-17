import { NextResponse } from 'next/server';
import {
  getEquipmentCatalog,
  getSystemStatus,
  listActivityLogs,
  listAllNodes,
} from '@/lib/store/repository';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [nodes, logs] = await Promise.all([listAllNodes(), listActivityLogs()]);
    const catalog = await getEquipmentCatalog(nodes);
    return NextResponse.json({
      nodes,
      logs,
      catalog,
      status: getSystemStatus(),
    });
  } catch (err) {
    console.error('GET /api/bootstrap error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load repository data' },
      { status: 500 }
    );
  }
}
