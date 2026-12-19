import { NextResponse } from 'next/server';
import { authenticateUser } from '@/lib/auth/users';
import { getSessionCookieOptions, signSessionToken } from '@/lib/auth/session';

// Sliding-window in-memory brute-force protection per client IP + username
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

interface AttemptRecord {
  count: number;
  firstAttemptAt: number;
  blockedUntil: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __prn2LoginAttempts: Map<string, AttemptRecord> | undefined;
}

function getAttemptStore(): Map<string, AttemptRecord> {
  if (!globalThis.__prn2LoginAttempts) {
    globalThis.__prn2LoginAttempts = new Map();
  }
  return globalThis.__prn2LoginAttempts;
}

function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

function checkRateLimit(key: string): { blocked: boolean; retryAfterSec: number } {
  const store = getAttemptStore();
  const now = Date.now();
  const rec = store.get(key);
  if (!rec) return { blocked: false, retryAfterSec: 0 };

  if (rec.blockedUntil > now) {
    return {
      blocked: true,
      retryAfterSec: Math.ceil((rec.blockedUntil - now) / 1000),
    };
  }

  if (now - rec.firstAttemptAt > LOCKOUT_WINDOW_MS) {
    store.delete(key);
    return { blocked: false, retryAfterSec: 0 };
  }

  return { blocked: false, retryAfterSec: 0 };
}

function recordFailedAttempt(key: string): void {
  const store = getAttemptStore();
  const now = Date.now();
  // Prevent unbounded memory growth
  if (store.size > 5000) {
    for (const [k, v] of store.entries()) {
      if (now - v.firstAttemptAt > LOCKOUT_WINDOW_MS && v.blockedUntil <= now) {
        store.delete(k);
      }
    }
  }

  const rec = store.get(key);
  if (!rec || now - rec.firstAttemptAt > LOCKOUT_WINDOW_MS) {
    store.set(key, { count: 1, firstAttemptAt: now, blockedUntil: 0 });
    return;
  }

  rec.count += 1;
  if (rec.count >= MAX_FAILED_ATTEMPTS) {
    rec.blockedUntil = now + LOCKOUT_WINDOW_MS;
  }
  store.set(key, rec);
}

function clearFailedAttempts(key: string): void {
  getAttemptStore().delete(key);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string; password?: string };
    const cleanUsername = (body.username || '').trim().toLowerCase();
    const rateKey = `${getClientIp(request)}:${cleanUsername || '_empty_'}`;

    const limit = checkRateLimit(rateKey);
    if (limit.blocked) {
      const mins = Math.max(1, Math.ceil(limit.retryAfterSec / 60));
      return NextResponse.json(
        {
          error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${mins} menit.`,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(limit.retryAfterSec),
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    const result = await authenticateUser(body.username || '', body.password || '');

    if (!result.user) {
      recordFailedAttempt(rateKey);
      return NextResponse.json(
        { error: result.error || 'Username atau password salah.' },
        {
          status: 401,
          headers: { 'Cache-Control': 'no-store' },
        }
      );
    }

    clearFailedAttempts(rateKey);

    const { token, maxAge } = await signSessionToken(result.user);
    const response = NextResponse.json(
      { user: result.user },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    response.cookies.set({
      ...getSessionCookieOptions(maxAge),
      value: token,
    });
    return response;
  } catch (err) {
    console.error('POST /api/auth/login error:', err);
    return NextResponse.json(
      { error: 'Login gagal. Silakan coba lagi.' },
      {
        status: 500,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }
}
