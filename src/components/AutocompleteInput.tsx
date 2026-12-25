'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';

export interface AutocompleteOption {
  value: string;
  meta?: string;
}

interface AutocompleteInputProps {
  value: string;
  onChange: (next: string) => void;
  options: AutocompleteOption[];
  placeholder?: string;
  className?: string;
  emptyHint?: string;
}

function highlightMatch(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <strong style={{ color: 'var(--steel-blue)' }}>{text.slice(idx, idx + q.length)}</strong>
      {text.slice(idx + q.length)}
    </>
  );
}

export function AutocompleteInput({
  value,
  onChange,
  options,
  placeholder,
  className = '',
  emptyHint,
}: AutocompleteInputProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return options.slice(0, 12);
    // Prioritize prefix matches, then substring matches
    const starts: AutocompleteOption[] = [];
    const contains: AutocompleteOption[] = [];
    for (const opt of options) {
      const lower = opt.value.toLowerCase();
      if (lower.startsWith(q)) starts.push(opt);
      else if (lower.includes(q)) contains.push(opt);
    }
    return [...starts, ...contains].slice(0, 12);
  }, [options, value]);

  const hasExactMatch = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return true;
    return options.some((o) => o.value.toLowerCase() === q);
  }, [options, value]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [value, open]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const showDropdown = open && (filtered.length > 0 || (value.trim().length > 0 && !hasExactMatch));

  return (
    <div ref={containerRef} className="relative">
      <input
        type="text"
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (!showDropdown) {
            if (e.key === 'ArrowDown') setOpen(true);
            return;
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((prev) => (prev + 1 < filtered.length ? prev + 1 : 0));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((prev) => (prev - 1 >= 0 ? prev - 1 : filtered.length - 1));
          } else if (e.key === 'Enter' && activeIndex >= 0 && filtered[activeIndex]) {
            e.preventDefault();
            onChange(filtered[activeIndex].value);
            setOpen(false);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        placeholder={placeholder}
        autoComplete="off"
        className={`ra-input w-full ${className}`}
      />

      {showDropdown && (
        <div
          className="prn2-dropdown absolute left-0 right-0 top-full mt-1 z-[60] rounded-[6px] overflow-hidden max-h-[210px] overflow-y-auto"
          style={{
            backgroundColor: 'var(--bg-surface, var(--bg-card))',
            border: '1px solid var(--border-strong, var(--border-input))',
            boxShadow: 'var(--shadow-menu)',
          }}
        >
          {filtered.map((opt, idx) => {
            const isHighlighted = idx === activeIndex;
            return (
              <button
                key={`${opt.value}-${idx}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(opt.value);
                  setOpen(false);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className="w-full text-left px-3 py-2 text-[12.5px] flex items-center justify-between gap-2 border-none cursor-pointer transition-colors"
                style={{
                  backgroundColor: isHighlighted ? 'var(--bg-row-hover)' : 'transparent',
                  color: 'var(--text-primary)',
                }}
              >
                <span className="truncate font-mono">{highlightMatch(opt.value, value)}</span>
                {opt.meta && (
                  <span
                    className="text-[10.5px] font-mono flex-shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {opt.meta}
                  </span>
                )}
              </button>
            );
          })}

          {value.trim() && !hasExactMatch && (
            <div
              className="px-3 py-1.5 text-[11px] border-t flex items-center gap-1.5"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <span style={{ color: 'var(--steel-blue)' }} className="font-semibold">
                + Baru:
              </span>
              <span className="font-mono truncate">{value.trim()}</span>
              {emptyHint && <span className="ml-auto opacity-75">{emptyHint}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
