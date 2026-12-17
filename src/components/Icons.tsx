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

export function FolderSymbolIcon({ symbol = 'folder', className = 'w-4 h-4 flex-shrink-0' }: { symbol?: string; className?: string }) {
  switch (symbol) {
    case 'area':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 20V9l5 3V9l5 3V9l5 3V5h3v15H3z" />
          <line x1="7" y1="16" x2="7" y2="16.01" />
          <line x1="12" y1="16" x2="12" y2="16.01" />
          <line x1="17" y1="16" x2="17" y2="16.01" />
        </svg>
      );
    case 'line':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="13" width="20" height="5" rx="2.5" />
          <circle cx="6" cy="15.5" r="1" />
          <circle cx="12" cy="15.5" r="1" />
          <circle cx="18" cy="15.5" r="1" />
          <rect x="5" y="7" width="5" height="6" rx="0.8" />
          <path d="M14 9h6m0 0l-2-2m2 2l-2 2" />
        </svg>
      );
    case 'panel':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="3" width="14" height="18" rx="1.5" />
          <line x1="9" y1="7" x2="15" y2="7" />
          <circle cx="9" cy="11" r="0.8" fill="currentColor" />
          <circle cx="12" cy="11" r="0.8" fill="currentColor" />
          <line x1="15.5" y1="12.5" x2="15.5" y2="15.5" />
        </svg>
      );
    case 'utility':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="13 2 4 14 12 14 11 22 20 10 12 10 13 2" />
        </svg>
      );
    case 'machine':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3.2" />
          <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33h.09a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v.09a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
        </svg>
      );
    case 'network':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="6" rx="1.2" />
          <rect x="3" y="14" width="18" height="6" rx="1.2" />
          <circle cx="7" cy="7" r="0.8" fill="currentColor" />
          <circle cx="7" cy="17" r="0.8" fill="currentColor" />
        </svg>
      );
    case 'tank':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 7c0-2.2 2.7-4 6-4s6 1.8 6 4v10c0 2.2-2.7 4-6 4s-6-1.8-6-4V7z" />
          <path d="M6 7c0 2.2 2.7 4 6 4s6-1.8 6-4" />
        </svg>
      );
    default:
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 6.5A1.5 1.5 0 014.5 5h4.38a1.5 1.5 0 011.14.53l1.2 1.42a1.5 1.5 0 001.14.53h7.14A1.5 1.5 0 0121 8.98v9.52A1.5 1.5 0 0119.5 20h-15A1.5 1.5 0 013 18.5v-12z" />
        </svg>
      );
  }
}

export function EquipIcon({ type = 'PLC', className = 'w-4 h-4 flex-shrink-0' }: { type?: string; className?: string }) {
  if (type === 'HMI') {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="12.5" rx="1.5" />
        <line x1="8" y1="20" x2="16" y2="20" />
        <line x1="12" y1="16.5" x2="12" y2="20" />
        <polyline points="7 11.5 10 9 13 11 17 7.5" />
      </svg>
    );
  }
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <line x1="9" y1="4" x2="9" y2="20" />
      <line x1="15" y1="4" x2="15" y2="20" />
      <circle cx="6" cy="8" r="0.8" fill="currentColor" />
      <circle cx="12" cy="8" r="0.8" fill="currentColor" />
    </svg>
  );
}
