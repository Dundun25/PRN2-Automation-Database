import { NextResponse } from 'next/server';
import { getClearSessionCookieOptions } from '@/lib/auth/session';

export async function POST() {
  const response = NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store' } }
  );
  response.cookies.set(getClearSessionCookieOptions());
  return response;
}
