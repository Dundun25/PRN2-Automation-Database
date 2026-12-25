'use client';

import React from 'react';

export function WingsLogo({ className = 'h-9 w-auto' }: { className?: string }) {
  return (
    <div className="wings-logo-wrap">
      <svg className={className} viewBox="0 0 120 72" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="WINGS">
        <text x="60" y="25" textAnchor="middle" fill="#ED1C24" fontFamily="'Arial Black', sans-serif" fontWeight="900" fontSize="23" textLength="100" lengthAdjust="spacingAndGlyphs">
          WINGS
        </text>
        <path
          d="M10 34 L53 34 C55.5 34 56.5 36.2 56.8 41.5 C57 45 63 45 63.2 41.5 C63.5 36.2 64.5 34 67 34 L110 34 C107 39 101 41 94 41.5 C97 44.5 91 47 84 47.5 C86 50 82 52 78 52.5 L79 55 L75 56 L76 58.5 L72 59.5 C69.5 64.5 65.2 67.5 60 67.5 C54.8 67.5 50.5 64.5 48 59.5 L44 58.5 L45 56 L41 55 L42 52.5 C38 52 34 50 36 47.5 C29 47 23 44.5 26 41.5 C19 41 13 39 10 34 Z"
          fill="#ED1C24"
          stroke="#1B1B1B"
          strokeWidth="2.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d="M26 41.5 L42 41.5 M36 47.5 L46 47.5 M43 51.5 L49.5 54.5 M94 41.5 L78 41.5 M84 47.5 L74 47.5 M77 51.5 L70.5 54.5"
          stroke="#1B1B1B"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <circle cx="60" cy="56.5" r="9" fill="#FFF200" stroke="#1B1B1B" strokeWidth="2.4" />
        <circle cx="60" cy="56.5" r="7.2" fill="none" stroke="#ED1C24" strokeWidth="0.9" />
        <path
          d="M55.2 53.3 L59.2 51.9 M57.4 52.5 L57.4 61.3 M61.2 51.9 L61.2 61.3 M61.2 52.3 L64.7 53.5 M61.2 56.5 L64.2 56.5"
          stroke="#ED1C24"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function FolderSymbolIcon({
  symbol = 'folder',
  className = 'w-[19px] h-[19px] flex-shrink-0',
}: {
  symbol?: string;
  className?: string;
}) {
  switch (symbol) {
    case 'area':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 20.5V9.5l5.5 3v-3l5.5 3v-3l4.5 2.5V4.5h3.5v16H2.5z" />
          <rect x="6" y="15.5" width="2.5" height="2.2" rx="0.4" fill="currentColor" stroke="none" opacity="0.7" />
          <rect x="10.8" y="15.5" width="2.5" height="2.2" rx="0.4" fill="currentColor" stroke="none" opacity="0.7" />
          <rect x="15.6" y="15.5" width="2.5" height="2.2" rx="0.4" fill="currentColor" stroke="none" opacity="0.7" />
        </svg>
      );
    case 'line':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="13.5" width="20" height="5.5" rx="2.75" />
          <circle cx="6" cy="16.25" r="1.15" fill="currentColor" stroke="none" />
          <circle cx="12" cy="16.25" r="1.15" fill="currentColor" stroke="none" />
          <circle cx="18" cy="16.25" r="1.15" fill="currentColor" stroke="none" />
          <rect x="4.5" y="6.5" width="6" height="7" rx="1.2" />
          <path d="M13.5 9.5h7m0 0l-2.3-2.3m2.3 2.3l-2.3 2.3" />
        </svg>
      );
    case 'panel':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="2.5" width="16" height="19" rx="2" />
          <line x1="4" y1="7.5" x2="20" y2="7.5" opacity="0.55" />
          <circle cx="7.5" cy="5" r="0.9" fill="#22C55E" stroke="none" />
          <circle cx="10.5" cy="5" r="0.9" fill="#EF4444" stroke="none" />
          <rect x="13.5" y="4.2" width="3.8" height="1.6" rx="0.5" fill="currentColor" stroke="none" opacity="0.55" />
          <rect x="7" y="10.5" width="6.5" height="5" rx="0.8" opacity="0.85" />
          <line x1="16.8" y1="11.5" x2="16.8" y2="16" strokeWidth="2" />
          <line x1="7" y1="18.2" x2="17" y2="18.2" opacity="0.45" />
        </svg>
      );
    case 'utility':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="13 2 4 13.5 11.5 13.5 10.5 22 20 10.5 12.5 10.5 13 2" />
        </svg>
      );
    case 'machine':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3.4" />
          <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33h.09a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v.09a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
        </svg>
      );
    case 'network':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2.5" y="3.5" width="19" height="6.5" rx="1.5" />
          <rect x="2.5" y="14" width="19" height="6.5" rx="1.5" />
          <circle cx="6.5" cy="6.75" r="1" fill="#22C55E" stroke="none" />
          <circle cx="9.8" cy="6.75" r="1" fill="currentColor" stroke="none" opacity="0.6" />
          <circle cx="6.5" cy="17.25" r="1" fill="#22C55E" stroke="none" />
          <circle cx="9.8" cy="17.25" r="1" fill="currentColor" stroke="none" opacity="0.6" />
          <line x1="14" y1="6.75" x2="18.5" y2="6.75" opacity="0.7" />
          <line x1="14" y1="17.25" x2="18.5" y2="17.25" opacity="0.7" />
        </svg>
      );
    case 'tank':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5.5 6.5c0-2.2 2.9-4 6.5-4s6.5 1.8 6.5 4v11c0 2.2-2.9 4-6.5 4s-6.5-1.8-6.5-4v-11z" />
          <path d="M5.5 6.5c0 2.2 2.9 4 6.5 4s6.5-1.8 6.5-4" />
          <path d="M5.5 14c0 1.6 2.9 3 6.5 3s6.5-1.4 6.5-3" opacity="0.45" />
        </svg>
      );
    default:
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 6.5A2 2 0 014.5 4.5h4.6a2 2 0 011.45.62l1.2 1.26a2 2 0 001.45.62h6.3a2 2 0 012 2v8.5a2 2 0 01-2 2h-15a2 2 0 01-2-2v-11z" />
        </svg>
      );
  }
}

/**
 * Descriptive Industrial Equipment Icons
 * - HMI: Framed industrial touchscreen operator panel with live trend screen, gauge bar, and function keys.
 * - PLC: Modular DIN-rail programmable logic controller with top/bottom I/O terminal strips, CPU/IO slots, LEDs, and comm port.
 */
export function EquipIcon({
  type = 'PLC',
  className = 'w-[19px] h-[19px] flex-shrink-0',
}: {
  type?: string;
  className?: string;
}) {
  if (type === 'HMI') {
    return (
      <svg
        className={className}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="HMI"
      >
        {/* Industrial Panel Outer Bezel */}
        <rect
          x="2"
          y="3.5"
          width="24"
          height="21"
          rx="3"
          fill="currentColor"
          fillOpacity="0.10"
          stroke="currentColor"
          strokeWidth="1.75"
        />
        {/* Active Touchscreen LCD Viewport */}
        <rect
          x="5"
          y="6.2"
          width="18"
          height="12.2"
          rx="1.5"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="1.3"
        />
        {/* Live Process Trend Waveform inside HMI Screen */}
        <polyline
          points="7.2,14.8 10.2,11.6 13.1,13.6 16.4,9.4 19.6,11.2 21.2,8.8"
          stroke="currentColor"
          strokeWidth="1.55"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Process Indicator Dot on Screen */}
        <circle cx="16.4" cy="9.4" r="1.15" fill="#22C55E" />
        {/* Bottom Tactile Function Keys (F1-F4) */}
        <rect x="5.5" y="20.4" width="3.2" height="1.7" rx="0.7" fill="currentColor" opacity="0.85" />
        <rect x="10.2" y="20.4" width="3.2" height="1.7" rx="0.7" fill="currentColor" opacity="0.85" />
        <rect x="14.9" y="20.4" width="3.2" height="1.7" rx="0.7" fill="currentColor" opacity="0.85" />
        {/* Power / Comms Status LED */}
        <circle cx="21.4" cy="21.25" r="1.2" fill="#22C55E" />
      </svg>
    );
  }

  // PLC — Modular DIN-rail Industrial Controller
  return (
    <svg
      className={className}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="PLC"
    >
      {/* Top I/O Screw Terminal Strip */}
      <line x1="6.5" y1="2.3" x2="6.5" y2="5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="10" y1="2.3" x2="10" y2="5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="14" y1="2.3" x2="14" y2="5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="18" y1="2.3" x2="18" y2="5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="21.5" y1="2.3" x2="21.5" y2="5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />

      {/* Bottom I/O Screw Terminal Strip */}
      <line x1="6.5" y1="23" x2="6.5" y2="25.7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="10" y1="23" x2="10" y2="25.7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="14" y1="23" x2="14" y2="25.7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="18" y1="23" x2="18" y2="25.7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="21.5" y1="23" x2="21.5" y2="25.7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />

      {/* Main PLC Chassis */}
      <rect
        x="2.5"
        y="5"
        width="23"
        height="18"
        rx="2.6"
        fill="currentColor"
        fillOpacity="0.10"
        stroke="currentColor"
        strokeWidth="1.75"
      />

      {/* Module Slot Dividers (CPU | I/O | Comm) */}
      <line x1="10.2" y1="5.6" x2="10.2" y2="22.4" stroke="currentColor" strokeWidth="1.25" opacity="0.55" />
      <line x1="18.2" y1="5.6" x2="18.2" y2="22.4" stroke="currentColor" strokeWidth="1.25" opacity="0.55" />

      {/* CPU Status LEDs (RUN green, ERR/COM amber) */}
      <circle cx="6.4" cy="9.2" r="1.25" fill="#22C55E" />
      <circle cx="6.4" cy="12.6" r="1.1" fill="#F59E0B" />
      {/* Front Ethernet / Programming Port */}
      <rect
        x="4.8"
        y="16.2"
        width="3.2"
        height="3.6"
        rx="0.6"
        fill="currentColor"
        fillOpacity="0.32"
        stroke="currentColor"
        strokeWidth="1.1"
      />

      {/* Digital I/O Bank Matrix (Center Module) */}
      <circle cx="12.8" cy="9.2" r="0.95" fill="currentColor" opacity="0.85" />
      <circle cx="15.6" cy="9.2" r="0.95" fill="currentColor" opacity="0.85" />
      <circle cx="12.8" cy="12.4" r="0.95" fill="#22C55E" />
      <circle cx="15.6" cy="12.4" r="0.95" fill="currentColor" opacity="0.55" />
      <rect x="12.2" y="15.8" width="4" height="4.2" rx="0.7" fill="currentColor" opacity="0.22" stroke="currentColor" strokeWidth="1.1" />

      {/* Expansion I/O Vent / Terminal Lines (Right Module) */}
      <line x1="20.4" y1="9.2" x2="23.2" y2="9.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
      <line x1="20.4" y1="12.4" x2="23.2" y2="12.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
      <line x1="20.4" y1="15.6" x2="23.2" y2="15.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
      <line x1="20.4" y1="18.8" x2="23.2" y2="18.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
    </svg>
  );
}
