import { NextResponse } from 'next/server';
import { getClearSessionCookieOptions, getSessionUser } from '@/lib/auth/session';
import { isUserActive } from '@/lib/auth/users';
import {
  getActivityDailyStats,
  getEquipmentCatalog,
  getSystemStatus,
  listActivityLogs,
  listAllNodes,
} from '@/lib/store/repository';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // Defense-in-depth: independently enforce session + active user status (never rely solely on middleware)
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const active = await isUserActive(user.id);
    if (!active) {
      const res = NextResponse.json(
        { error: 'Akun Anda telah dinonaktifkan. Silakan hubungi Admin.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
      res.cookies.set(getClearSessionCookieOptions());
      return res;
    }

    const [nodes, logs, dailyActivityStats] = await Promise.all([
      listAllNodes(),
      listActivityLogs(200),
      getActivityDailyStats(30),
    ]);
    const catalog = await getEquipmentCatalog(nodes);
    return NextResponse.json(
      {
        nodes,
        logs,
        dailyActivityStats,
        catalog,
        status: getSystemStatus(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/bootstrap error:', err);
    return NextResponse.json(
      { error: 'Gagal memuat data repositori.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
