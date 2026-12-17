'use client';

import React from 'react';
import { configBlockRegistry } from '@/lib/domain/registry';
import type { ConfigBlockInstance } from '@/lib/domain/types';

export function ConfigBlocksDisplay({ blocks }: { blocks: ConfigBlockInstance[] }) {
  if (!blocks || blocks.length === 0) {
    return (
      <div className="p-5 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
        Belum ada konfigurasi.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
      {blocks.map((blk) => {
        const def = configBlockRegistry.get(blk.blockType);
        const title =
          blk.blockType === 'custom'
            ? blk.title || 'Konfigurasi Kustom'
            : def?.label || blk.title || 'Konfigurasi';
        const rows = def ? def.getSummaryRows(blk) : [];

        return (
          <div
            key={blk.id}
            className="p-3.5 rounded-[3px] border space-y-2"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-subtle)',
            }}
          >
            <div className="text-[12.5px] font-semibold tracking-tight">{title}</div>
            <div className="space-y-1">
              {rows.length > 0 ? (
                rows.map((r, i) =>
                  r.label ? (
                    <div
                      key={`${r.label}-${i}`}
                      className="flex items-baseline justify-between gap-2 text-[12px] leading-snug"
                    >
                      <span className="flex-shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {r.label}
                      </span>
                      <span
                        className={`text-right break-words ${r.mono ? 'font-mono text-[11.5px]' : ''}`}
                      >
                        {r.value}
                      </span>
                    </div>
                  ) : (
                    <div
                      key={i}
                      className="text-[12px] leading-relaxed break-words"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {r.value}
                    </div>
                  )
                )
              ) : (
                <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  -
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
