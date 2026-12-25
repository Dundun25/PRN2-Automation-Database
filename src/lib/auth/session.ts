import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import type { SessionUser, UserRole } from './rbac';

export const SESSION_COOKIE_NAME = 'prn2_session';

/** Server-enforced idle timeout: 30 minutes of inactivity expires the JWT cryptographically. */
export const SESSION_IDLE_TIMEOUT_SECONDS = 60 * 30; // 30 minutes

/** Maximum absolute session lifetime regardless of activity (12 hours = 1 shift + overtime). */
export const SESSION_ABSOLUTE_MAX_SECONDS = 60 * 60 * 12; // 12 hours

/** Re-issue sliding session cookie once the current token is at least 5 minutes old. */
export const SESSION_REFRESH_THRESHOLD_SECONDS = 60 * 5; // 5 minutes

const JWT_ISSUER = 'prn2-automation-db';
const JWT_AUDIENCE = 'prn2-workspace';

function getJwtSecret(): Uint8Array {
  const configured = process.env.AUTH_SECRET?.trim() || process.env.DATABASE_URL?.trim();
  if (!configured) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'CRITICAL SECURITY ERROR: AUTH_SECRET (or DATABASE_URL) must be configured in production.'
      );
    }
    return new TextEncoder().encode('prn2-automation-database-dev-only-secret-key');
  }
  return new TextEncoder().encode(`prn2-jwt-v1:${configured}`);
}

export interface VerifiedSession {
  user: SessionUser;
  iat: number;
  exp: number;
  absExp: number;
}

export async function signSessionToken(
  user: SessionUser,
  options?: { absExp?: number }
): Promise<{ token: string; maxAge: number }> {
  const nowSec = Math.floor(Date.now() / 1000);
  const absExp = options?.absExp ?? nowSec + SESSION_ABSOLUTE_MAX_SECONDS;
  const remainingAbs = Math.max(0, absExp - nowSec);
  const idleTtl = Math.min(SESSION_IDLE_TIMEOUT_SECONDS, remainingAbs);

  if (idleTtl <= 0) {
    throw new Error('Sesi telah mencapai batas waktu maksimum.');
  }

  const exp = nowSec + idleTtl;

  const token = await new SignJWT({
    sub: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    shift: user.shift,
    absExp,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt(nowSec)
    .setExpirationTime(exp)
    .sign(getJwtSecret());

  return { token, maxAge: idleTtl };
}

export async function verifySessionDetails(
  token: string | undefined
): Promise<VerifiedSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });

    const id = typeof payload.sub === 'string' ? payload.sub : '';
    const username = typeof payload.username === 'string' ? payload.username : '';
    const displayName = typeof payload.displayName === 'string' ? payload.displayName : '';
    const role = payload.role as UserRole;
    const shift = typeof payload.shift === 'string' ? payload.shift : 'Group A';
    const iat = typeof payload.iat === 'number' ? payload.iat : 0;
    const exp = typeof payload.exp === 'number' ? payload.exp : 0;
    const absExp = typeof payload.absExp === 'number' ? payload.absExp : exp;

    if (!id || !username || !['admin', 'engineer', 'technician', 'visitor'].includes(role)) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec >= exp || nowSec >= absExp) {
      return null;
    }

    return {
      user: { id, username, displayName: displayName || username, role, shift },
      iat,
      exp,
      absExp,
    };
  } catch {
    return null;
  }
}

export async function verifySessionToken(
  token: string | undefined
): Promise<SessionUser | null> {
  const details = await verifySessionDetails(token);
  return details ? details.user : null;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function getSessionCookieOptions(maxAge = SESSION_IDLE_TIMEOUT_SECONDS) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  };
}

export function getClearSessionCookieOptions() {
  return {
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  };
}
