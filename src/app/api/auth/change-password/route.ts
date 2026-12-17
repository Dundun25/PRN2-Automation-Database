import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth/session';
import { changeOwnPassword } from '@/lib/auth/users';

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = (await request.json()) as {
      currentPassword?: string;
      newPassword?: string;
    };
    await changeOwnPassword(user.id, body.currentPassword || '', body.newPassword || '');
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal mengubah password.' },
      { status: 400 }
    );
  }
}
