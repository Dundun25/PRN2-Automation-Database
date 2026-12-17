import { NextResponse } from 'next/server';
import { authenticateUser } from '@/lib/auth/users';
import { getSessionCookieOptions, signSessionToken } from '@/lib/auth/session';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string; password?: string };
    const result = await authenticateUser(body.username || '', body.password || '');

    if (!result.user) {
      return NextResponse.json(
        { error: result.error || 'Login gagal.' },
        { status: 401 }
      );
    }

    const token = await signSessionToken(result.user);
    const response = NextResponse.json({ user: result.user });
    response.cookies.set({
      ...getSessionCookieOptions(),
      value: token,
    });
    return response;
  } catch (err) {
    console.error('POST /api/auth/login error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Login gagal.' },
      { status: 500 }
    );
  }
}
