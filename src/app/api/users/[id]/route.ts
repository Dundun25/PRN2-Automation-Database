import { NextResponse } from 'next/server';
import { canManageUsers, type UserRole } from '@/lib/auth/rbac';
import { getSessionUser } from '@/lib/auth/session';
import { deleteUserAccount, updateUserAccount } from '@/lib/auth/users';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canManageUsers(me.role)) {
      return NextResponse.json({ error: 'Akses ditolak. Hanya Admin yang dapat mengubah user.' }, { status: 403 });
    }

    const { id } = await context.params;
    const body = (await request.json()) as {
      displayName?: string;
      role?: UserRole;
      shift?: string;
      active?: boolean;
      password?: string;
    };

    if (id === me.id) {
      if (body.active === false) {
        return NextResponse.json(
          { error: 'Tidak dapat menonaktifkan akun Anda sendiri.' },
          { status: 400 }
        );
      }
      if (body.role && body.role !== 'admin') {
        return NextResponse.json(
          { error: 'Tidak dapat menurunkan role Admin akun Anda sendiri.' },
          { status: 400 }
        );
      }
    }

    const updated = await updateUserAccount(id, body);
    if (!updated) {
      return NextResponse.json({ error: 'User tidak ditemukan.' }, { status: 404 });
    }
    return NextResponse.json({ user: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memperbarui user.' },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const me = await getSessionUser();
    if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canManageUsers(me.role)) {
      return NextResponse.json({ error: 'Akses ditolak. Hanya Admin yang dapat menghapus user.' }, { status: 403 });
    }

    const { id } = await context.params;
    if (id === me.id) {
      return NextResponse.json(
        { error: 'Tidak dapat menghapus akun Anda sendiri.' },
        { status: 400 }
      );
    }

    const ok = await deleteUserAccount(id);
    if (!ok) {
      return NextResponse.json({ error: 'User tidak ditemukan.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menghapus user.' },
      { status: 500 }
    );
  }
}
