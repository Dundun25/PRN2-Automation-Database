'use client';

import React, { useState } from 'react';
import { getRoleLabel, type SessionUser, type UserRecord, type UserRole } from '@/lib/auth/rbac';

interface Props {
  currentUser: SessionUser;
  users: UserRecord[];
  onRefresh: () => Promise<void>;
  onToast: (message: string, type?: 'info' | 'success' | 'error') => void;
}

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'visitor', label: 'Visitor' },
  { value: 'technician', label: 'Technician' },
  { value: 'engineer', label: 'Engineer' },
  { value: 'admin', label: 'Admin' },
];

const GROUP_OPTIONS = ['Group A', 'Group B', 'Group C', 'Non-Shift'];

function normalizeGroupOption(raw: string): string {
  if (GROUP_OPTIONS.includes(raw)) return raw;
  const lower = (raw || '').trim().toLowerCase();
  if (lower === 'non-shift') return 'Non-Shift';
  if (lower === 'shift 2' || lower === 'group b') return 'Group B';
  if (lower === 'shift 3' || lower === 'group c') return 'Group C';
  return 'Group A';
}

export function UserManagementPanel({ currentUser, users, onRefresh, onToast }: Props) {
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<{
    mode: 'create' | 'edit';
    targetId: string | null;
    username: string;
    displayName: string;
    role: UserRole;
    shift: string;
    password: string;
    active: boolean;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserRecord | null>(null);

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [u.username, u.displayName, u.role, u.shift].join(' ').toLowerCase().includes(q);
  });

  const openCreate = () =>
    setModal({
      mode: 'create',
      targetId: null,
      username: '',
      displayName: '',
      role: 'technician',
      shift: 'Group A',
      password: '',
      active: true,
    });

  const openEdit = (u: UserRecord) =>
    setModal({
      mode: 'edit',
      targetId: u.id,
      username: u.username,
      displayName: u.displayName,
      role: u.role,
      shift: normalizeGroupOption(u.shift),
      password: '',
      active: u.active,
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    setBusy(true);
    try {
      const res =
        modal.mode === 'create'
          ? await fetch('/api/users', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                username: modal.username.trim().toLowerCase(),
                displayName: modal.displayName.trim(),
                role: modal.role,
                shift: modal.shift,
                password: modal.password,
              }),
            })
          : await fetch(`/api/users/${modal.targetId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                displayName: modal.displayName.trim(),
                role: modal.role,
                shift: modal.shift,
                active: modal.active,
                ...(modal.password.trim() ? { password: modal.password } : {}),
              }),
            });

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan user.');

      await onRefresh();
      setModal(null);
      onToast(
        modal.mode === 'create'
          ? `User "${modal.username}" berhasil ditambahkan.`
          : `User "${modal.username}" berhasil diperbarui.`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Terjadi kesalahan.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/users/${deleteTarget.id}`, { method: 'DELETE' });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus user.');
      await onRefresh();
      setDeleteTarget(null);
      onToast(`User "${deleteTarget.username}" dihapus.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Terjadi kesalahan.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const roleBadgeStyle = (role: UserRole): React.CSSProperties => {
    if (role === 'admin') {
      return {
        backgroundColor: 'var(--crimson-soft)',
        color: 'var(--crimson)',
        border: '1px solid var(--crimson)',
      };
    }
    if (role === 'engineer') {
      return {
        backgroundColor: 'var(--steel-blue-soft)',
        color: 'var(--steel-blue)',
        border: '1px solid var(--border-strong)',
      };
    }
    return {
      backgroundColor: 'var(--bg-subtle)',
      color: 'var(--text-secondary)',
      border: '1px solid var(--border-hairline)',
    };
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-7">
      <div className="max-w-[1060px] mx-auto space-y-5 prn2-view-enter">
        <section className="ra-card prn2-hero-card p-5 lg:px-6 lg:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
              Administrasi Akses • RBAC
            </div>
            <h1 className="text-[20px] font-bold tracking-tight mt-0.5">User Management</h1>
          </div>
          <div className="flex items-center gap-2.5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari username, nama, role..."
              className="ra-input !h-8 w-52 text-xs"
            />
            <button type="button" onClick={openCreate} className="btn-crimson">
              + Tambah User
            </button>
          </div>
        </section>

        <section className="ra-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr
                  className="border-b text-[11px] font-semibold uppercase tracking-wider"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                >
                  <th className="py-2.5 px-5">Username</th>
                  <th className="py-2.5 px-4">Nama Lengkap</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Group</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr
                      key={u.id}
                      className="border-b hover:bg-[var(--bg-row-hover)]"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <td className="py-3 px-5 font-mono text-[13px] font-semibold">
                        {u.username}
                        {isSelf && (
                          <span
                            className="ml-2 text-[10px] font-sans px-1.5 py-0.5 rounded-[2px]"
                            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                          >
                            Anda
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[13px]">{u.displayName}</td>
                      <td className="py-3 px-4">
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded-[2px] text-[11px] font-semibold"
                          style={roleBadgeStyle(u.role)}
                        >
                          {getRoleLabel(u.role)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                        {u.shift}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                          <span className={`status-dot ${u.active ? 'dot-synced' : 'dot-locked'}`} />
                          <span>{u.active ? 'Aktif' : 'Nonaktif'}</span>
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right space-x-2">
                        <button type="button" onClick={() => openEdit(u)} className="ra-link text-xs">
                          Edit
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(u)}
                            className="text-xs font-medium bg-transparent border-none cursor-pointer hover:underline"
                            style={{ color: 'var(--crimson)' }}
                          >
                            Hapus
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      Tidak ada user yang cocok.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* CREATE / EDIT USER MODAL */}
      {modal && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="ra-card w-full max-w-[460px] overflow-hidden">
            <div
              className="px-6 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <h3 className="text-[17px] font-semibold" style={{ color: 'var(--crimson)' }}>
                {modal.mode === 'create' ? 'Tambah User' : `Edit User — ${modal.username}`}
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="btn-outline !h-7 !w-7 !p-0 !border-transparent"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {modal.mode === 'create' && (
                <div>
                  <label className="block text-[12px] font-semibold mb-1.5">Username</label>
                  <input
                    type="text"
                    required
                    value={modal.username}
                    onChange={(e) => setModal({ ...modal, username: e.target.value })}
                    placeholder="username"
                    className="ra-input w-full font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block text-[12px] font-semibold mb-1.5">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={modal.displayName}
                  onChange={(e) => setModal({ ...modal, displayName: e.target.value })}
                  placeholder="Nama lengkap"
                  className="ra-input w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-semibold mb-1.5">Role</label>
                  <select
                    value={modal.role}
                    disabled={modal.targetId === currentUser.id}
                    onChange={(e) => setModal({ ...modal, role: e.target.value as UserRole })}
                    className="ra-input w-full"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-semibold mb-1.5">Group</label>
                  <select
                    value={modal.shift}
                    onChange={(e) => setModal({ ...modal, shift: e.target.value })}
                    className="ra-input w-full"
                  >
                    {GROUP_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-semibold mb-1.5">
                  {modal.mode === 'create' ? 'Password' : 'Password Baru'}
                </label>
                <input
                  type="password"
                  required={modal.mode === 'create'}
                  minLength={modal.mode === 'create' || modal.password ? 6 : undefined}
                  value={modal.password}
                  onChange={(e) => setModal({ ...modal, password: e.target.value })}
                  placeholder={modal.mode === 'create' ? 'Minimal 6 karakter' : 'Kosongkan jika tetap'}
                  className="ra-input w-full"
                />
              </div>

              {modal.mode === 'edit' && modal.targetId !== currentUser.id && (
                <label className="flex items-center gap-2 text-[12.5px] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={modal.active}
                    onChange={(e) => setModal({ ...modal, active: e.target.checked })}
                  />
                  <span>Akun aktif</span>
                </label>
              )}

              <div
                className="pt-3 border-t flex justify-end gap-2.5"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <button type="button" onClick={() => setModal(null)} className="btn-slate">
                  Batal
                </button>
                <button type="submit" disabled={busy} className="btn-crimson">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE USER CONFIRM */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="ra-card w-full max-w-[420px] overflow-hidden">
            <div
              className="px-6 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <h3 className="text-[17px] font-semibold" style={{ color: 'var(--crimson)' }}>
                Hapus User
              </h3>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn-outline !h-7 !w-7 !p-0 !border-transparent"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
                Hapus akun <strong>{deleteTarget.displayName}</strong> (
                <span className="font-mono">{deleteTarget.username}</span>)?
              </p>
              <div
                className="pt-3 border-t flex justify-end gap-2.5"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <button type="button" onClick={() => setDeleteTarget(null)} className="btn-slate">
                  Batal
                </button>
                <button type="button" disabled={busy} onClick={handleDelete} className="btn-crimson">
                  Hapus
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
