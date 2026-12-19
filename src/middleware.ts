import { NextResponse, type NextRequest } from 'next/server';
import {
  getClearSessionCookieOptions,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  SESSION_REFRESH_THRESHOLD_SECONDS,
  signSessionToken,
  verifySessionDetails,
} from '@/lib/auth/session';

const PUBLIC_PATHS = ['/login', '/api/auth/login', '/api/auth/logout'];
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://lh3.googleusercontent.com https://drive.google.com https://*.googleusercontent.com",
  "connect-src 'self' https://www.googleapis.com https://*.googleapis.com",
  "font-src 'self' data:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function applySecurityHeaders(response: NextResponse, isPrivateData: boolean): NextResponse {
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.headers.set('Content-Security-Policy', CSP_HEADER);

  if (process.env.NODE_ENV === 'production') {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  if (isPrivateData) {
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    response.headers.set('Pragma', 'no-cache');
  }

  return response;
}

function isSameOriginValid(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true; // Same-origin non-CORS or server-to-server requests without Origin header
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const requestHost = (
      request.headers.get('x-forwarded-host') ||
      request.headers.get('host') ||
      request.nextUrl.host
    )
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(originHost && requestHost && originHost === requestHost);
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip Next.js internals & static assets
  if (
    pathname.startsWith('/_next') ||
    pathname === '/favicon.ico' ||
    pathname === '/icon.svg'
  ) {
    return NextResponse.next();
  }

  // CSRF Origin protection for all mutating API requests
  if (pathname.startsWith('/api/') && MUTATING_METHODS.has(request.method)) {
    if (!isSameOriginValid(request)) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: 'Permintaan ditolak (CSRF origin mismatch).' },
          { status: 403 }
        ),
        true
      );
    }
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionDetails(token);

  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    if (pathname === '/login' && session) {
      return applySecurityHeaders(NextResponse.redirect(new URL('/', request.url)), true);
    }
    const res = NextResponse.next();
    if (pathname === '/login' && token && !session) {
      res.cookies.set(getClearSessionCookieOptions());
    }
    return applySecurityHeaders(res, pathname.startsWith('/api/'));
  }

  if (!session) {
    if (pathname.startsWith('/api/')) {
      const res = NextResponse.json(
        { error: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.' },
        { status: 401 }
      );
      if (token) res.cookies.set(getClearSessionCookieOptions());
      return applySecurityHeaders(res, true);
    }
    const loginUrl = new URL('/login', request.url);
    if (token) {
      loginUrl.searchParams.set('reason', 'idle');
    }
    const res = NextResponse.redirect(loginUrl);
    if (token) res.cookies.set(getClearSessionCookieOptions());
    return applySecurityHeaders(res, true);
  }

  // Authenticated request: slide the 30-minute idle window if token is >= 5 minutes old
  const res = NextResponse.next();
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    pathname !== '/api/auth/keepalive' &&
    nowSec - session.iat >= SESSION_REFRESH_THRESHOLD_SECONDS
  ) {
    try {
      const { token: freshToken, maxAge } = await signSessionToken(session.user, {
        absExp: session.absExp,
      });
      res.cookies.set({
        ...getSessionCookieOptions(maxAge),
        value: freshToken,
      });
    } catch {
      // Absolute session lifetime reached — next request will cleanly redirect to /login
    }
  }

  return applySecurityHeaders(res, true);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg).*)'],
};
