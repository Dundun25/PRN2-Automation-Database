import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  getClearSessionCookieOptions,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionDetails,
} from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

/**
 * Lightweight sliding-session keepalive endpoint (ZERO Neon DB queries).
 * Extends the 30-minute idle JWT window when the user is actively working
 * or clicks "Tetap Masuk" in the idle warning modal, while strictly honoring
 * the 12-hour absolute maximum session lifetime.
 */
export async function POST() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionDetails(token);

  if (!session) {
    const res = NextResponse.json(
      { error: 'Sesi telah berakhir. Silakan login kembali.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
    res.cookies.set(getClearSessionCookieOptions());
    return res;
  }

  try {
    const { token: freshToken, maxAge } = await signSessionToken(session.user, {
      absExp: session.absExp,
    });
    const res = NextResponse.json(
      {
        ok: true,
        expiresInSeconds: maxAge,
        absExp: session.absExp,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    res.cookies.set({
      ...getSessionCookieOptions(maxAge),
      value: freshToken,
    });
    return res;
  } catch {
    const res = NextResponse.json(
      { error: 'Sesi telah mencapai batas maksimum. Silakan login kembali.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
    res.cookies.set(getClearSessionCookieOptions());
    return res;
  }
}
