'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WingsLogo } from '@/components/Icons';

const REASON_MESSAGES: Record<string, string> = {
  idle: 'Sesi Anda berakhir otomatis setelah 30 menit tidak aktif demi keamanan sistem.',
  inactive: 'Akun Anda telah dinonaktifkan oleh Admin. Silakan hubungi Admin.',
  expired: 'Sesi login telah berakhir. Silakan masuk kembali.',
};

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const reason = params.get('reason') || '';
      if (reason && REASON_MESSAGES[reason]) {
        setNotice(REASON_MESSAGES[reason]);
      }
    } catch {
      // ignore
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Username atau password salah.');
        setLoading(false);
        return;
      }
      router.replace('/');
      router.refresh();
    } catch {
      setError('Gagal terhubung ke server.');
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* 2px Crimson Accent Bar */}
      <div style={{ backgroundColor: 'var(--crimson)' }} className="h-[2px] w-full flex-shrink-0" />

      <div className="flex-1 flex items-center justify-center p-4">
        <div className="ra-card prn2-modal-card w-full max-w-[390px] overflow-hidden">
          <div
            className="px-6 py-5 border-b flex items-center gap-3"
            style={{
              backgroundColor: 'var(--bg-topbar)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <WingsLogo className="h-8 w-auto" />
            <div className="leading-tight">
              <h1 className="font-display font-bold text-[15px] tracking-[-0.015em]">
                PRN2 Automation Database
              </h1>
              <div
                className="text-[10px] font-medium tracking-[0.06em] uppercase mt-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                PT Prakarsa Alam Segar
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {notice && !error && (
              <div
                className="px-3.5 py-2.5 rounded-[3px] text-[12.5px] font-medium"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                {notice}
              </div>
            )}

            {error && (
              <div
                className="px-3.5 py-2.5 rounded-[3px] text-[12.5px] font-medium"
                style={{
                  backgroundColor: 'var(--crimson-soft)',
                  border: '1px solid var(--crimson)',
                  color: 'var(--crimson)',
                }}
              >
                {error}
              </div>
            )}

            <div>
              <label className="block text-[12px] font-semibold mb-1.5">Username</label>
              <input
                type="text"
                required
                autoFocus
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username"
                className="ra-input w-full font-mono"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold mb-1.5">Password</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="ra-input w-full"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-crimson w-full !h-9 justify-center mt-2"
            >
              {loading ? 'Memverifikasi...' : 'Masuk'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
