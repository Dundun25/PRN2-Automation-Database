import { NextRequest, NextResponse } from 'next/server';
import { getClearSessionCookieOptions, getSessionUser } from '@/lib/auth/session';
import { isUserActive } from '@/lib/auth/users';
import { queryActivityLogs } from '@/lib/store/repository';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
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

    const { searchParams } = req.nextUrl;
    const fromDate = searchParams.get('from');
    const toDate = searchParams.get('to');
    const limitParam = parseInt(searchParams.get('limit') || '200', 10);
    const limit = Number.isFinite(limitParam) ? Math.min(200, Math.max(1, limitParam)) : 200;

    if (fromDate && toDate && fromDate > toDate) {
      return NextResponse.json(
        { error: 'Tanggal mulai tidak boleh melebihi tanggal akhir.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const result = await queryActivityLogs({ fromDate, toDate, limit });
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('GET /api/logs error:', err);
    return NextResponse.json(
      { error: 'Gagal mengambil activity log.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
