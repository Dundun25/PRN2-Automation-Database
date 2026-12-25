import bcrypt from 'bcryptjs';
import { asc, eq } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '@/db';
import { users } from '@/db/schema';
import type { SessionUser, UserRecord, UserRole } from './rbac';

interface StoredDemoUser extends UserRecord {
  passwordHash: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __prn2DemoUsers: StoredDemoUser[] | undefined;
}

function genUserId(): string {
  return `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

async function getDemoUsers(): Promise<StoredDemoUser[]> {
  if (!globalThis.__prn2DemoUsers) {
    const adminHash = await bcrypt.hash('admin123', 10);
    globalThis.__prn2DemoUsers = [
      {
        id: 'usr-admin-default',
        username: 'admin',
        displayName: 'Administrator',
        role: 'admin',
        shift: 'Shift 1',
        active: true,
        passwordHash: adminHash,
        createdAt: new Date().toISOString(),
      },
    ];
  }
  return globalThis.__prn2DemoUsers;
}

function normalizeRole(role: string): UserRole {
  const r = role.trim().toLowerCase();
  if (r === 'admin') return 'admin';
  if (r === 'engineer') return 'engineer';
  if (r === 'visitor') return 'visitor';
  return 'technician';
}

/**
 * Ensures at least one default Admin user exists when the users table is empty.
 * Default credentials: username "admin" / password "admin123" (change after first login).
 */
export async function ensureDefaultAdminUser(): Promise<void> {
  if (!isDatabaseConfigured()) {
    await getDemoUsers();
    return;
  }

  const db = getDb();
  const existing = await db.select({ id: users.id }).from(users).limit(1);
  if (existing.length > 0) return;

  const passwordHash = await bcrypt.hash('admin123', 10);
  await db
    .insert(users)
    .values({
      id: 'usr-admin-default',
      username: 'admin',
      displayName: 'Administrator',
      role: 'admin',
      shift: 'Shift 1',
      passwordHash,
      active: 1,
    })
    .onConflictDoNothing();
}

export async function authenticateUser(
  username: string,
  password: string
): Promise<{ user?: SessionUser; error?: string }> {
  const cleanUsername = username.trim().toLowerCase();
  if (!cleanUsername || !password) {
    return { error: 'Username dan password wajib diisi.' };
  }

  await ensureDefaultAdminUser();

  if (!isDatabaseConfigured()) {
    const list = await getDemoUsers();
    const found = list.find((u) => u.username.toLowerCase() === cleanUsername);
    if (!found) return { error: 'Username atau password salah.' };
    const ok = await bcrypt.compare(password, found.passwordHash);
    if (!ok) return { error: 'Username atau password salah.' };
    if (!found.active) return { error: 'Akun Anda sedang dinonaktifkan oleh Admin.' };
    return {
      user: {
        id: found.id,
        username: found.username,
        displayName: found.displayName,
        role: found.role,
        shift: found.shift,
      },
    };
  }

  const db = getDb();
  const rows = await db
    .select()
    .from(users)
    .where(eq(users.username, cleanUsername))
    .limit(1);

  const row = rows[0];
  if (!row) return { error: 'Username atau password salah.' };

  const ok = await bcrypt.compare(password, row.passwordHash);
  if (!ok) return { error: 'Username atau password salah.' };
  if (row.active !== 1) return { error: 'Akun Anda sedang dinonaktifkan oleh Admin.' };

  return {
    user: {
      id: row.id,
      username: row.username,
      displayName: row.displayName,
      role: normalizeRole(row.role),
      shift: row.shift,
    },
  };
}

/**
 * Verifies that a logged-in user still exists and is active (catches mid-session Admin deactivation).
 */
export async function isUserActive(userId: string): Promise<boolean> {
  if (!userId) return false;
  if (!isDatabaseConfigured()) {
    const list = await getDemoUsers();
    const found = list.find((u) => u.id === userId);
    return Boolean(found && found.active);
  }
  const db = getDb();
  const rows = await db
    .select({ active: users.active })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rows.length > 0 && rows[0].active === 1;
}

export async function listUsers(): Promise<UserRecord[]> {
  await ensureDefaultAdminUser();

  if (!isDatabaseConfigured()) {
    const list = await getDemoUsers();
    return list.map(({ passwordHash: _ph, ...rest }) => rest);
  }

  const db = getDb();
  const rows = await db.select().from(users).orderBy(asc(users.createdAt));
  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    displayName: r.displayName,
    role: normalizeRole(r.role),
    shift: r.shift,
    active: r.active === 1,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function createUserAccount(input: {
  username: string;
  displayName: string;
  role: UserRole;
  shift: string;
  password: string;
}): Promise<UserRecord> {
  const cleanUsername = input.username.trim().toLowerCase();
  if (!cleanUsername || !/^[a-z0-9._-]{3,40}$/.test(cleanUsername)) {
    throw new Error('Username harus 3–40 karakter (huruf kecil, angka, titik, garis bawah, atau strip).');
  }
  if (!input.displayName.trim()) {
    throw new Error('Nama lengkap wajib diisi.');
  }
  if (!input.password || input.password.length < 6) {
    throw new Error('Password minimal 6 karakter.');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const id = genUserId();
  const role = normalizeRole(input.role);
  const shift = input.shift.trim() || 'Shift 1';
  const displayName = input.displayName.trim();

  if (!isDatabaseConfigured()) {
    const list = await getDemoUsers();
    if (list.some((u) => u.username.toLowerCase() === cleanUsername)) {
      throw new Error(`Username "${cleanUsername}" sudah digunakan.`);
    }
    const created: StoredDemoUser = {
      id,
      username: cleanUsername,
      displayName,
      role,
      shift,
      active: true,
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    list.push(created);
    const { passwordHash: _ph, ...pub } = created;
    return pub;
  }

  const db = getDb();
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, cleanUsername))
    .limit(1);
  if (existing.length > 0) {
    throw new Error(`Username "${cleanUsername}" sudah digunakan.`);
  }

  const [inserted] = await db
    .insert(users)
    .values({
      id,
      username: cleanUsername,
      displayName,
      role,
      shift,
      passwordHash,
      active: 1,
    })
    .returning();

  return {
    id: inserted.id,
    username: inserted.username,
    displayName: inserted.displayName,
    role: normalizeRole(inserted.role),
    shift: inserted.shift,
    active: inserted.active === 1,
    createdAt: inserted.createdAt.toISOString(),
  };
}

export async function updateUserAccount(
  userId: string,
  patch: {
    displayName?: string;
    role?: UserRole;
    shift?: string;
    active?: boolean;
    password?: string;
  }
): Promise<UserRecord | null> {
  if (patch.password !== undefined && patch.password.length > 0 && patch.password.length < 6) {
    throw new Error('Password baru minimal 6 karakter.');
  }

  if (!isDatabaseConfigured()) {
    const list = await getDemoUsers();
    const found = list.find((u) => u.id === userId);
    if (!found) return null;
    if (patch.displayName !== undefined) found.displayName = patch.displayName.trim() || found.displayName;
    if (patch.role !== undefined) found.role = normalizeRole(patch.role);
    if (patch.shift !== undefined) found.shift = patch.shift.trim() || found.shift;
    if (patch.active !== undefined) found.active = patch.active;
    if (patch.password && patch.password.length >= 6) {
      found.passwordHash = await bcrypt.hash(patch.password, 10);
    }
    const { passwordHash: _ph, ...pub } = found;
    return pub;
  }

  const db = getDb();
  const [existing] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!existing) return null;

  const updates: Partial<typeof users.$inferInsert> = {};
  if (patch.displayName !== undefined) updates.displayName = patch.displayName.trim() || existing.displayName;
  if (patch.role !== undefined) updates.role = normalizeRole(patch.role);
  if (patch.shift !== undefined) updates.shift = patch.shift.trim() || existing.shift;
  if (patch.active !== undefined) updates.active = patch.active ? 1 : 0;
  if (patch.password && patch.password.length >= 6) {
    updates.passwordHash = await bcrypt.hash(patch.password, 10);
  }

  const [updated] = await db
    .update(users)
    .set(updates)
    .where(eq(users.id, userId))
    .returning();

  return {
    id: updated.id,
    username: updated.username,
    displayName: updated.displayName,
    role: normalizeRole(updated.role),
    shift: updated.shift,
    active: updated.active === 1,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function changeOwnPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  if (!newPassword || newPassword.length < 6) {
    throw new Error('Password baru minimal 6 karakter.');
  }

  if (!isDatabaseConfigured()) {
    const list = await getDemoUsers();
    const found = list.find((u) => u.id === userId);
    if (!found) throw new Error('User tidak ditemukan.');
    const ok = await bcrypt.compare(currentPassword, found.passwordHash);
    if (!ok) throw new Error('Password saat ini salah.');
    found.passwordHash = await bcrypt.hash(newPassword, 10);
    return;
  }

  const db = getDb();
  const [existing] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!existing) throw new Error('User tidak ditemukan.');
  const ok = await bcrypt.compare(currentPassword, existing.passwordHash);
  if (!ok) throw new Error('Password saat ini salah.');

  const newHash = await bcrypt.hash(newPassword, 10);
  await db.update(users).set({ passwordHash: newHash }).where(eq(users.id, userId));
}

export async function deleteUserAccount(userId: string): Promise<boolean> {
  if (!isDatabaseConfigured()) {
    const list = await getDemoUsers();
    const idx = list.findIndex((u) => u.id === userId);
    if (idx === -1) return false;
    list.splice(idx, 1);
    return true;
  }

  const db = getDb();
  const deleted = await db.delete(users).where(eq(users.id, userId)).returning({ id: users.id });
  return deleted.length > 0;
}
