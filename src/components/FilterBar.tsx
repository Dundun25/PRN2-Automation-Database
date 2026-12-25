'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';

export interface FilterFieldOption {
  value: string;
  label?: string;
  count?: number;
}

export interface FilterFieldDef {
  key: string;
  label: string;
  type: 'select' | 'text';
  options?: FilterFieldOption[];
  placeholder?: string;
}

export interface ActiveFilter {
  key: string;
  value: string;
}

interface FilterBarProps {
  fields: FilterFieldDef[];
  filters: ActiveFilter[];
  onChange: (next: ActiveFilter[]) => void;
  className?: string;
}

/**
 * Vercel-inspired composable Add Filter bar.
 * Supports two-step popover (Field -> Value) + active removable pills.
 */
export function FilterBar({ fields, filters, onChange, className = '' }: FilterBarProps) {
  const [open, setOpen] = useState(false);
  const [selectedFieldKey, setSelectedFieldKey] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedField = useMemo(
    () => fields.find((f) => f.key === selectedFieldKey) || null,
    [fields, selectedFieldKey]
  );

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSelectedFieldKey(null);
        setQuery('');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setSelectedFieldKey(null);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open, selectedFieldKey]);

  const applyFilter = (key: string, rawValue: string) => {
    const value = rawValue.trim();
    if (!value) return;
    const exists = filters.some(
      (f) => f.key === key && f.value.toLowerCase() === value.toLowerCase()
    );
    if (!exists) {
      onChange([...filters, { key, value }]);
    }
    setOpen(false);
    setSelectedFieldKey(null);
    setQuery('');
  };

  const removeFilter = (idx: number) => {
    onChange(filters.filter((_, i) => i !== idx));
  };

  const visibleFields = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return fields;
    return fields.filter((f) => f.label.toLowerCase().includes(q));
  }, [fields, query]);

  const visibleOptions = useMemo(() => {
    if (!selectedField || selectedField.type !== 'select') return [];
    const opts = selectedField.options || [];
    const q = query.trim().toLowerCase();
    if (!q) return opts;
    return opts.filter((o) => (o.label || o.value).toLowerCase().includes(q));
  }, [selectedField, query]);

  const getFieldLabel = (key: string) => fields.find((f) => f.key === key)?.label || key;
  const getValueLabel = (key: string, value: string) => {
    const field = fields.find((f) => f.key === key);
    const opt = field?.options?.find((o) => o.value === value);
    return opt?.label || value;
  };

  return (
    <div ref={containerRef} className={`relative flex flex-wrap items-center gap-2 ${className}`}>
      {/* Add Filter trigger pill */}
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setSelectedFieldKey(null);
          setQuery('');
        }}
        className="prn2-filter-btn"
      >
        <svg
          className="w-3.5 h-3.5 opacity-80"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <line x1="4" y1="6" x2="20" y2="6" />
          <line x1="7" y1="12" x2="17" y2="12" />
          <line x1="10" y1="18" x2="14" y2="18" />
        </svg>
        <span>Add Filter</span>
      </button>

      {/* Active filter pills */}
      {filters.map((f, idx) => (
        <span key={`${f.key}-${f.value}-${idx}`} className="prn2-filter-pill">
          <span style={{ color: 'var(--text-muted)' }}>{getFieldLabel(f.key)}</span>
          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
            {getValueLabel(f.key, f.value)}
          </span>
          <button
            type="button"
            onClick={() => removeFilter(idx)}
            aria-label={`Hapus filter ${getFieldLabel(f.key)}`}
            className="ml-0.5 w-4 h-4 rounded-full inline-flex items-center justify-center hover:bg-[var(--bg-subtle)] text-[11px] bg-transparent border-none cursor-pointer transition-colors"
            style={{ color: 'var(--text-muted)' }}
          >
            ×
          </button>
        </span>
      ))}

      {filters.length > 1 && (
        <button
          type="button"
          onClick={() => onChange([])}
          className="text-[11.5px] font-medium px-2 py-1 rounded-full bg-transparent border-none cursor-pointer transition-colors hover:bg-[var(--bg-subtle)]"
          style={{ color: 'var(--text-muted)' }}
        >
          Reset
        </button>
      )}

      {/* Vercel-style two-step popover */}
      {open && (
        <div
          className="prn2-dropdown absolute left-0 top-full mt-2 z-50 w-[256px] rounded-xl overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-menu)',
          }}
        >
          {!selectedField ? (
            <>
              <div className="px-3 py-2 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter by..."
                  className="w-full bg-transparent border-none outline-none text-[12.5px]"
                  style={{ color: 'var(--text-primary)' }}
                />
              </div>
              <div className="p-1.5 max-h-[240px] overflow-y-auto space-y-0.5">
                {visibleFields.map((field) => (
                  <button
                    key={field.key}
                    type="button"
                    onClick={() => {
                      setSelectedFieldKey(field.key);
                      setQuery('');
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[12.5px] font-medium bg-transparent border-none cursor-pointer transition-colors hover:bg-[var(--bg-row-hover)]"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <span>{field.label}</span>
                    <svg
                      className="w-3.5 h-3.5 opacity-55"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>
                ))}
                {visibleFields.length === 0 && (
                  <div className="px-2.5 py-3 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    Tidak ditemukan
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div
                className="px-2.5 py-2 border-b flex items-center gap-1.5"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFieldKey(null);
                    setQuery('');
                  }}
                  aria-label="Kembali"
                  className="w-6 h-6 rounded-md inline-flex items-center justify-center bg-transparent border-none cursor-pointer hover:bg-[var(--bg-subtle)]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                </button>
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && selectedField.type === 'text' && query.trim()) {
                      e.preventDefault();
                      applyFilter(selectedField.key, query);
                    }
                  }}
                  placeholder={selectedField.placeholder || `${selectedField.label}...`}
                  className="w-full bg-transparent border-none outline-none text-[12.5px]"
                  style={{ color: 'var(--text-primary)' }}
                />
              </div>

              {selectedField.type === 'text' ? (
                <div className="p-2 flex items-center justify-between gap-2">
                  <span className="text-[11.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {query.trim() ? `Tekan Enter` : `Ketik ${selectedField.label.toLowerCase()}`}
                  </span>
                  <button
                    type="button"
                    disabled={!query.trim()}
                    onClick={() => applyFilter(selectedField.key, query)}
                    className="btn-crimson !h-7 !px-2.5 !text-[11.5px]"
                  >
                    Terapkan
                  </button>
                </div>
              ) : (
                <div className="p-1.5 max-h-[240px] overflow-y-auto space-y-0.5">
                  {visibleOptions.map((opt) => {
                    const alreadyActive = filters.some(
                      (f) => f.key === selectedField.key && f.value === opt.value
                    );
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => applyFilter(selectedField.key, opt.value)}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12.5px] bg-transparent border-none cursor-pointer transition-colors hover:bg-[var(--bg-row-hover)]"
                        style={{
                          color: alreadyActive ? 'var(--steel-blue)' : 'var(--text-primary)',
                          fontWeight: alreadyActive ? 600 : 400,
                        }}
                      >
                        <span className="truncate">{opt.label || opt.value}</span>
                        {opt.count !== undefined && (
                          <span
                            className="font-mono text-[10.5px] px-1.5 py-0.5 rounded-md flex-shrink-0"
                            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                          >
                            {opt.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {visibleOptions.length === 0 && (
                    <div className="px-2.5 py-3 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      Tidak ada opsi
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Helper to apply ActiveFilter[] against any row array using a per-field matcher.
 * Multiple filters on the same key use OR; filters across different keys use AND.
 */
export function applyTableFilters<T>(
  rows: T[],
  filters: ActiveFilter[],
  matchers: Record<string, (row: T, value: string) => boolean>
): T[] {
  if (filters.length === 0) return rows;
  const grouped = new Map<string, string[]>();
  for (const f of filters) {
    const list = grouped.get(f.key) || [];
    list.push(f.value);
    grouped.set(f.key, list);
  }
  return rows.filter((row) => {
    for (const [key, values] of grouped.entries()) {
      const fn = matchers[key];
      if (!fn) continue;
      if (!values.some((v) => fn(row, v))) return false;
    }
    return true;
  });
}

/** Helper to build unique sorted select options with counts from a row list. */
export function buildFilterOptions(values: Array<string | null | undefined>): FilterFieldOption[] {
  const counts = new Map<string, number>();
  for (const raw of values) {
    const v = (raw || '').trim();
    if (!v || v === '-') continue;
    counts.set(v, (counts.get(v) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([value, count]) => ({ value, count }));
}
