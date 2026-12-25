'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WingsLogo } from '@/components/Icons';

const REASON_MESSAGES: Record<string, string> = {
  idle: 'Sesi berakhir otomatis setelah 30 menit tidak aktif.',
  inactive: 'Akun Anda sedang dinonaktifkan oleh Admin.',
  expired: 'Sesi login telah berakhir. Silakan masuk kembali.',
};

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="prn2-login-scene relative min-h-full flex-1 flex flex-col overflow-hidden select-none">
      {/* Soft drifting ambient light blobs */}
      <div
        aria-hidden="true"
        className="prn2-login-blob-1 pointer-events-none absolute -top-24 left-1/4 w-[520px] h-[520px] rounded-full blur-3xl opacity-55"
        style={{
          background: 'radial-gradient(circle, rgba(15, 98, 172, 0.28) 0%, rgba(15, 98, 172, 0) 70%)',
        }}
      />
      <div
        aria-hidden="true"
        className="prn2-login-blob-2 pointer-events-none absolute -bottom-32 right-1/5 w-[560px] h-[560px] rounded-full blur-3xl opacity-50"
        style={{
          background: 'radial-gradient(circle, rgba(255, 255, 255, 0.95) 0%, rgba(205, 22, 63, 0.08) 55%, transparent 75%)',
        }}
      />

      {/* Subtle concentric orbital rings behind the card */}
      <svg
        aria-hidden="true"
        viewBox="0 0 900 900"
        className="prn2-login-orbit pointer-events-none absolute left-1/2 top-[58%] w-[860px] h-[860px] max-w-none opacity-65"
      >
        <circle cx="450" cy="450" r="240" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="1" />
        <circle cx="450" cy="450" r="340" fill="none" stroke="rgba(255,255,255,0.50)" strokeWidth="1" strokeDasharray="6 10" />
        <circle cx="450" cy="450" r="430" fill="none" stroke="rgba(255,255,255,0.34)" strokeWidth="1" />
      </svg>

      {/* Top-left floating brand lockup */}
      <header className="relative z-10 px-6 py-5 sm:px-8 flex items-center gap-2.5">
        <WingsLogo className="h-7 w-auto" />
        <span className="font-display font-bold text-[14.5px] tracking-[-0.015em] text-[#0F172A]">
          PRN2 Automation
        </span>
      </header>

      {/* Centered frosted glass card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 pb-12">
        <div className="prn2-login-glass w-full max-w-[392px] rounded-[24px] px-7 py-8 sm:px-8 sm:py-9">
          {/* Elevated floating icon tile */}
          <div className="flex justify-center mb-5">
            <div
              className="w-12 h-12 rounded-[14px] bg-white flex items-center justify-center"
              style={{
                border: '1px solid rgba(226, 232, 240, 0.9)',
                boxShadow: '0 10px 24px -8px rgba(0, 56, 107, 0.18), 0 2px 6px rgba(15, 23, 42, 0.05)',
              }}
            >
              <svg
                className="w-5 h-5"
                style={{ color: '#00386B' }}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                <polyline points="10 17 15 12 10 7" />
                <line x1="15" y1="12" x2="3" y2="12" />
              </svg>
            </div>
          </div>

          <div className="text-center mb-6">
            <h1 className="font-display font-bold text-[21px] tracking-[-0.02em] text-[#0F172A]">
              PRN2 Automation Database
            </h1>
            <p className="text-[12.5px] mt-1 font-medium text-[#5C6672]">
              PT Prakarsa Alam Segar
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5 select-auto">
            {notice && !error && (
              <div
                className="prn2-view-enter px-3.5 py-2.5 rounded-[10px] text-[12px] font-medium text-center"
                style={{
                  backgroundColor: 'rgba(15, 98, 172, 0.08)',
                  border: '1px solid rgba(15, 98, 172, 0.22)',
                  color: '#094A82',
                }}
              >
                {notice}
              </div>
            )}

            {error && (
              <div
                className="prn2-view-enter px-3.5 py-2.5 rounded-[10px] text-[12px] font-medium text-center"
                style={{
                  backgroundColor: 'rgba(205, 22, 63, 0.08)',
                  border: '1px solid rgba(205, 22, 63, 0.28)',
                  color: '#CD163F',
                }}
              >
                {error}
              </div>
            )}

            {/* Username field */}
            <div className="prn2-login-field flex items-center gap-2.5 px-3.5 h-11">
              <svg
                className="w-4 h-4 flex-shrink-0 text-[#64748B]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <input
                type="text"
                required
                autoFocus
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username"
                className="w-full bg-transparent border-none outline-none text-[13.5px] font-mono text-[#0F172A] placeholder:font-sans placeholder:text-[#94A3B8]"
              />
            </div>

            {/* Password field */}
            <div className="prn2-login-field flex items-center gap-2.5 px-3.5 h-11">
              <svg
                className="w-4 h-4 flex-shrink-0 text-[#64748B]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full bg-transparent border-none outline-none text-[13.5px] text-[#0F172A] placeholder:text-[#94A3B8]"
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                className="p-1 text-[#64748B] hover:text-[#0F172A] bg-transparent border-none cursor-pointer transition-colors"
              >
                {showPassword ? (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="prn2-login-btn w-full h-11 mt-2 flex items-center justify-center gap-2 font-semibold text-[13.5px] cursor-pointer"
            >
              {loading ? (
                <>
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <circle cx="12" cy="12" r="9" className="opacity-25" />
                    <path d="M21 12a9 9 0 0 0-9-9" />
                  </svg>
                  <span>Memverifikasi...</span>
                </>
              ) : (
                <span>Masuk</span>
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
