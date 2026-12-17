import { NextResponse } from 'next/server';
import { canManageUsers, type UserRole } from '@/lib/auth/rbac';
import { getSessionUser } from '@/lib/auth/session';
import { createUserAccount, listUsers } from '@/lib/auth/users';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canManageUsers(me.role)) {
      return NextResponse.json({ error: 'Akses ditolak. Hanya Admin yang dapat mengelola user.' }, { status: 403 });
    }
    const users = await listUsers();
    return NextResponse.json({ users });
  } catch (err) {
    console.error('GET /api/users error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memuat daftar user.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canManageUsers(me.role)) {
      return NextResponse.json({ error: 'Akses ditolak. Hanya Admin yang dapat menambah user.' }, { status: 403 });
    }

    const body = (await request.json()) as {
      username?: string;
      displayName?: string;
      role?: UserRole;
      shift?: string;
      password?: string;
    };

    const created = await createUserAccount({
      username: body.username || '',
      displayName: body.displayName || '',
      role: (body.role || 'technician') as UserRole,
      shift: body.shift || 'Shift 1',
      password: body.password || '',
    });
    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal membuat user.' },
      { status: 400 }
    );
  }
}
