'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const WARNING_BEFORE_MS = 2 * 60 * 1000; // Show warning modal during final 2 minutes
const KEEPALIVE_INTERVAL_MS = 10 * 60 * 1000; // Slide server JWT every 10 min of active work (0 DB queries)
const ACTIVITY_THROTTLE_MS = 5 * 1000;

export const PRN2_ACTIVITY_STORAGE_KEY = 'prn2_last_activity_at';
export const PRN2_LOGOUT_STORAGE_KEY = 'prn2_force_logout_at';

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Industrial Safety Idle Session Guard
 * - Enforces 30-minute idle auto-logout with a 2-minute countdown warning modal.
 * - Syncs activity & logout events across all open browser tabs via localStorage.
 * - Immediately locks on wake-from-sleep if elapsed idle time >= 30 minutes.
 * - Periodically slides the server-side JWT via /api/auth/keepalive while actively working.
 */
export function IdleSessionGuard() {
  const [warningSeconds, setWarningSeconds] = useState<number | null>(null);
  const [extending, setExtending] = useState(false);

  const lastActivityRef = useRef<number>(Date.now());
  const lastKeepaliveRef = useRef<number>(Date.now());
  const lastStorageWriteRef = useRef<number>(0);
  const warningActiveRef = useRef<boolean>(false);
  const loggingOutRef = useRef<boolean>(false);

  const performLogout = useCallback(async (reason: 'idle' | 'manual' = 'idle') => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    try {
      localStorage.setItem(PRN2_LOGOUT_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
    try {
      await fetch('/api/auth/logout', { method: 'POST', keepalive: true });
    } catch {
      // ignore network errors during forced logout
    }
    const target = reason === 'idle' ? '/login?reason=idle' : '/login';
    // Hard navigation guarantees all in-memory React state & plant data are wiped
    window.location.replace(target);
  }, []);

  const extendSession = useCallback(async () => {
    setExtending(true);
    try {
      const res = await fetch('/api/auth/keepalive', { method: 'POST', cache: 'no-store' });
      if (!res.ok) {
        await performLogout('idle');
        return;
      }
      const now = Date.now();
      lastActivityRef.current = now;
      lastKeepaliveRef.current = now;
      warningActiveRef.current = false;
      setWarningSeconds(null);
      try {
        localStorage.setItem(PRN2_ACTIVITY_STORAGE_KEY, String(now));
      } catch {
        // ignore
      }
    } catch {
      await performLogout('idle');
    } finally {
      setExtending(false);
    }
  }, [performLogout]);

  useEffect(() => {
    const now = Date.now();
    lastActivityRef.current = now;
    lastKeepaliveRef.current = now;
    try {
      localStorage.setItem(PRN2_ACTIVITY_STORAGE_KEY, String(now));
    } catch {
      // ignore
    }

    const recordActivity = () => {
      // Once the 2-minute warning modal is showing, require explicit button click to stay logged in
      if (warningActiveRef.current || loggingOutRef.current) return;
      const t = Date.now();
      lastActivityRef.current = t;
      if (t - lastStorageWriteRef.current >= ACTIVITY_THROTTLE_MS) {
        lastStorageWriteRef.current = t;
        try {
          localStorage.setItem(PRN2_ACTIVITY_STORAGE_KEY, String(t));
        } catch {
          // ignore
        }
      }
    };

    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'scroll',
      'touchstart',
      'click',
    ];
    for (const evt of events) {
      window.addEventListener(evt, recordActivity, { passive: true });
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === PRN2_LOGOUT_STORAGE_KEY && e.newValue) {
        if (!loggingOutRef.current) {
          loggingOutRef.current = true;
          window.location.replace('/login?reason=idle');
        }
        return;
      }
      if (e.key === PRN2_ACTIVITY_STORAGE_KEY && e.newValue) {
        const ts = Number(e.newValue);
        if (Number.isFinite(ts) && ts > lastActivityRef.current) {
          lastActivityRef.current = ts;
          if (warningActiveRef.current && Date.now() - ts < IDLE_TIMEOUT_MS - WARNING_BEFORE_MS) {
            warningActiveRef.current = false;
            setWarningSeconds(null);
          }
        }
      }
    };
    window.addEventListener('storage', onStorage);

    const checkIdle = () => {
      if (loggingOutRef.current) return;
      const t = Date.now();
      const idleMs = t - lastActivityRef.current;
      const remainingMs = IDLE_TIMEOUT_MS - idleMs;

      if (remainingMs <= 0) {
        void performLogout('idle');
        return;
      }

      if (remainingMs <= WARNING_BEFORE_MS) {
        warningActiveRef.current = true;
        setWarningSeconds(Math.ceil(remainingMs / 1000));
      } else if (warningActiveRef.current) {
        warningActiveRef.current = false;
        setWarningSeconds(null);
      }

      // Silently slide server-side 30-min JWT every 10 min when user has been active
      if (
        !warningActiveRef.current &&
        t - lastKeepaliveRef.current >= KEEPALIVE_INTERVAL_MS &&
        lastActivityRef.current > lastKeepaliveRef.current
      ) {
        lastKeepaliveRef.current = t;
        void fetch('/api/auth/keepalive', { method: 'POST', cache: 'no-store' }).then((res) => {
          if (res.status === 401) {
            void performLogout('idle');
          }
        });
      }
    };

    const intervalId = window.setInterval(checkIdle, 1000);
    const onResume = () => {
      if (document.visibilityState === 'visible') {
        checkIdle();
      }
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', checkIdle);

    return () => {
      window.clearInterval(intervalId);
      for (const evt of events) {
        window.removeEventListener(evt, recordActivity);
      }
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', checkIdle);
    };
  }, [performLogout]);

  if (warningSeconds === null) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="idle-warning-title"
    >
      <div className="ra-card w-full max-w-[420px] overflow-hidden shadow-xl">
        <div
          className="px-5 py-3.5 border-b flex items-center gap-2.5"
          style={{
            backgroundColor: 'var(--crimson-soft)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <span className="status-dot dot-locked" />
          <h2
            id="idle-warning-title"
            className="text-[13.5px] font-bold tracking-tight"
            style={{ color: 'var(--crimson)' }}
          >
            Peringatan Keamanan — Sesi Akan Berakhir
          </h2>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-primary)' }}>
            Tidak ada aktivitas terdeteksi selama hampir 30 menit. Demi keamanan sistem PLC &amp;
            database, sesi Anda akan otomatis keluar dalam:
          </p>

          <div
            className="py-3 rounded-[3px] text-center font-mono text-[26px] font-bold tracking-wider border"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-strong)',
              color: 'var(--crimson)',
            }}
          >
            {formatCountdown(warningSeconds)}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={extending}
              onClick={() => void performLogout('manual')}
              className="btn-slate"
            >
              Logout Sekarang
            </button>
            <button
              type="button"
              disabled={extending}
              onClick={() => void extendSession()}
              className="btn-crimson"
            >
              {extending ? 'Memperpanjang...' : 'Tetap Masuk'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
