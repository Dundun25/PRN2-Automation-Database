'use client';

import React, { useEffect, useRef, useState } from 'react';
import { assetClassRegistry, configBlockRegistry } from '@/lib/domain/registry';
import type { ConfigBlockInstance, ConfigBlockType } from '@/lib/domain/types';

function parseIpv4Octets(val = ''): [string, string, string, string] {
  const parts = String(val || '').split('.');
  return [0, 1, 2, 3].map((i) =>
    parts[i] !== undefined ? parts[i].replace(/\D/g, '').slice(0, 3) : ''
  ) as [string, string, string, string];
}

function Ipv4OctetInput({
  value,
  disabled = false,
  onChange,
}: {
  value: string;
  disabled?: boolean;
  onChange: (val: string) => void;
}) {
  const octets = parseIpv4Octets(value);
  const refs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ];

  const emitOctets = (next: string[]) => {
    const combined = next.some((o) => o.length > 0) ? next.join('.') : '';
    onChange(combined);
  };

  const handleInput = (idx: number, raw: string) => {
    let digits = raw.replace(/\D/g, '').slice(0, 3);
    if (digits !== '' && parseInt(digits, 10) > 255) digits = '255';
    const next = [...octets];
    next[idx] = digits;
    emitOctets(next);
    if (digits.length === 3 && idx < 3) {
      refs[idx + 1].current?.focus();
      refs[idx + 1].current?.select();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    if (e.key === '.' || (e.key === 'ArrowRight' && el.selectionStart === el.value.length)) {
      if (idx < 3) {
        e.preventDefault();
        refs[idx + 1].current?.focus();
        refs[idx + 1].current?.select();
      }
    } else if (
      (e.key === 'Backspace' && el.value === '') ||
      (e.key === 'ArrowLeft' && el.selectionStart === 0)
    ) {
      if (idx > 0) {
        e.preventDefault();
        const prev = refs[idx - 1].current;
        if (prev) {
          prev.focus();
          prev.setSelectionRange(prev.value.length, prev.value.length);
        }
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text') || '';
    if (!text.includes('.')) return;
    e.preventDefault();
    const parsed = parseIpv4Octets(text).map((d) =>
      d !== '' && parseInt(d, 10) > 255 ? '255' : d
    );
    emitOctets(parsed);
  };

  return (
    <div className={`ipv4-box ${disabled ? 'disabled' : ''}`}>
      {octets.map((oct, i) => (
        <React.Fragment key={i}>
          <input
            ref={refs[i]}
            type="text"
            inputMode="numeric"
            maxLength={3}
            disabled={disabled}
            value={oct}
            onChange={(e) => handleInput(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={handlePaste}
            className="ipv4-octet"
            aria-label={`octet ${i + 1}`}
          />
          {i < 3 && <span className="ipv4-dot">.</span>}
        </React.Fragment>
      ))}
    </div>
  );
}

interface ConfigBlocksEditorProps {
  classId: string;
  blocks: ConfigBlockInstance[];
  onChange: (next: ConfigBlockInstance[]) => void;
}

export function ConfigBlocksEditor({ classId, blocks, onChange }: ConfigBlocksEditorProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

  const allowedBlocks = assetClassRegistry.getAllowedBlocks(classId);

  const addBlock = (type: ConfigBlockType) => {
    setMenuOpen(false);
    onChange([...blocks, configBlockRegistry.create(type)]);
  };

  const removeBlock = (idx: number) => {
    const next = [...blocks];
    next.splice(idx, 1);
    onChange(next);
  };

  const updateTitle = (idx: number, title: string) => {
    const next = blocks.map((b, i) => (i === idx ? { ...b, title } : b));
    onChange(next);
  };

  const updateField = (idx: number, key: string, value: string) => {
    const next = blocks.map((b, i) =>
      i === idx ? { ...b, values: { ...(b.values || {}), [key]: value } } : b
    );
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div
        className="flex items-center justify-between gap-2 pb-1.5 border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <span
          className="text-[11px] font-bold uppercase tracking-[0.06em]"
          style={{ color: 'var(--text-muted)' }}
        >
          Konfigurasi
        </span>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="btn-outline-blue !h-7 !px-2.5 !text-[12px]"
          >
            <span>+ Tambah</span>
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {menuOpen && (
            <div className="header-dropdown">
              {allowedBlocks.map((def) => (
                <button
                  key={def.type}
                  type="button"
                  onClick={() => addBlock(def.type)}
                  className="ctx-item"
                >
                  <span>{def.label}</span>
                </button>
              ))}
              <div className="my-1 border-t" style={{ borderColor: 'var(--border-hairline)' }} />
              <button
                type="button"
                onClick={() => addBlock('custom')}
                className="ctx-item"
              >
                <span>Konfigurasi Kustom</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {blocks.length === 0 ? (
        <div
          className="py-4 px-3 rounded-[3px] text-center text-[12px]"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            border: '1px dashed var(--border-input)',
            color: 'var(--text-muted)',
          }}
        >
          Belum ada konfigurasi.
        </div>
      ) : (
        <div className="space-y-2.5">
          {blocks.map((blk, idx) => {
            const def = configBlockRegistry.get(blk.blockType);
            const vals = blk.values || {};
            const headerLabel =
              blk.blockType === 'custom'
                ? blk.title || 'Konfigurasi Kustom'
                : def?.label || 'Konfigurasi';

            if (blk.blockType === 'custom') {
              return (
                <div key={blk.id} className="config-block-card">
                  <div className="config-block-header">
                    <span className="text-[12px] font-semibold">{headerLabel}</span>
                    <button
                      type="button"
                      onClick={() => removeBlock(idx)}
                      className="ra-link text-[11.5px] !text-[var(--crimson)]"
                    >
                      Hapus
                    </button>
                  </div>
                  <div className="config-block-body grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11.5px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                        Parameter
                      </label>
                      <input
                        type="text"
                        value={blk.title || ''}
                        onChange={(e) => updateTitle(idx, e.target.value)}
                        placeholder="Modul Ekspansi / Catatan"
                        className="ra-input w-full !text-[12.5px] !py-1.5"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11.5px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                        Deskripsi
                      </label>
                      <input
                        type="text"
                        value={vals.description || ''}
                        onChange={(e) => updateField(idx, 'description', e.target.value)}
                        placeholder="Isi deskripsi parameter"
                        className="ra-input w-full !text-[12.5px] !py-1.5"
                      />
                    </div>
                  </div>
                </div>
              );
            }

            if (blk.blockType === 'ethernet_ip') {
              const isDhcp = vals.ipMode === 'dhcp';
              const radioName = `ipmode-${blk.id}`;
              return (
                <div key={blk.id} className="config-block-card">
                  <div className="config-block-header">
                    <span className="text-[12px] font-semibold">{headerLabel}</span>
                    <button
                      type="button"
                      onClick={() => removeBlock(idx)}
                      className="ra-link text-[11.5px] !text-[var(--crimson)]"
                    >
                      Hapus
                    </button>
                  </div>
                  <div className="config-block-body space-y-3">
                    <div className="space-y-1.5">
                      <label className="flex items-center gap-2 text-[12.5px] cursor-pointer select-none">
                        <input
                          type="radio"
                          name={radioName}
                          checked={isDhcp}
                          onChange={() => updateField(idx, 'ipMode', 'dhcp')}
                          className="w-3.5 h-3.5 accent-[var(--steel-blue)] cursor-pointer"
                        />
                        <span>Obtain an IP address automatically</span>
                      </label>
                      <label className="flex items-center gap-2 text-[12.5px] cursor-pointer select-none">
                        <input
                          type="radio"
                          name={radioName}
                          checked={!isDhcp}
                          onChange={() => updateField(idx, 'ipMode', 'static')}
                          className="w-3.5 h-3.5 accent-[var(--steel-blue)] cursor-pointer"
                        />
                        <span>Use the following IP address:</span>
                      </label>
                    </div>

                    <div className="ipv4-group space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                        <label className="text-[12px] font-medium" style={{ color: 'var(--text-muted)' }}>
                          IP address:
                        </label>
                        <Ipv4OctetInput
                          value={vals.ip || ''}
                          disabled={isDhcp}
                          onChange={(v) => updateField(idx, 'ip', v)}
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                        <label className="text-[12px] font-medium" style={{ color: 'var(--text-muted)' }}>
                          Subnet mask:
                        </label>
                        <Ipv4OctetInput
                          value={vals.subnet || '255.255.255.0'}
                          disabled={isDhcp}
                          onChange={(v) => updateField(idx, 'subnet', v)}
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                        <label className="text-[12px] font-medium" style={{ color: 'var(--text-muted)' }}>
                          Default gateway:
                        </label>
                        <Ipv4OctetInput
                          value={vals.gateway || ''}
                          disabled={isDhcp}
                          onChange={(v) => updateField(idx, 'gateway', v)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11.5px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                          VLAN
                        </label>
                        <input
                          type="text"
                          value={vals.vlan || ''}
                          onChange={(e) => updateField(idx, 'vlan', e.target.value)}
                          placeholder="VLAN 10"
                          className="ra-input w-full !text-[12.5px] !py-1.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11.5px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                          Port
                        </label>
                        <input
                          type="text"
                          value={vals.port || ''}
                          onChange={(e) => updateField(idx, 'port', e.target.value)}
                          placeholder="5002"
                          className="ra-input w-full !text-[12.5px] !py-1.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11.5px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                          Protocol / Driver
                        </label>
                        <input
                          type="text"
                          value={vals.protocol || ''}
                          onChange={(e) => updateField(idx, 'protocol', e.target.value)}
                          placeholder="SLMP / MC Protocol"
                          className="ra-input w-full !text-[12.5px] !py-1.5"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            const visibleFields = (def?.fields || []).filter(
              (f) => !f.showWhen || f.showWhen(vals)
            );
            return (
              <div key={blk.id} className="config-block-card">
                <div className="config-block-header">
                  <span className="text-[12px] font-semibold">{headerLabel}</span>
                  <button
                    type="button"
                    onClick={() => removeBlock(idx)}
                    className="ra-link text-[11.5px] !text-[var(--crimson)]"
                  >
                    Hapus
                  </button>
                </div>
                <div className="config-block-body grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {visibleFields.map((f) => {
                    if (f.inputType === 'select') {
                      const curVal =
                        vals[f.key] !== undefined ? vals[f.key] : f.defaultValue || '';
                      return (
                        <div key={f.key} className={f.span === 2 ? 'sm:col-span-2' : ''}>
                          <label className="block text-[11.5px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                            {f.label}
                          </label>
                          <select
                            value={curVal}
                            onChange={(e) => updateField(idx, f.key, e.target.value)}
                            className={`ra-input w-full !text-[12.5px] !py-1.5 ${f.mono ? 'font-mono' : ''}`}
                          >
                            {(f.options || []).map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    }
                    if (f.inputType === 'ipv4') {
                      return (
                        <div
                          key={f.key}
                          className={`${f.span === 2 ? 'sm:col-span-2' : ''} flex flex-col sm:flex-row sm:items-center justify-between gap-1.5`}
                        >
                          <label className="text-[12px] font-medium" style={{ color: 'var(--text-muted)' }}>
                            {f.label}:
                          </label>
                          <Ipv4OctetInput
                            value={vals[f.key] || ''}
                            onChange={(v) => updateField(idx, f.key, v)}
                          />
                        </div>
                      );
                    }
                    return (
                      <div key={f.key} className={f.span === 2 ? 'sm:col-span-2' : ''}>
                        <label className="block text-[11.5px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                          {f.label}
                        </label>
                        <input
                          type="text"
                          value={vals[f.key] || ''}
                          onChange={(e) => updateField(idx, f.key, e.target.value)}
                          placeholder={f.placeholder || ''}
                          className={`ra-input w-full !text-[12.5px] !py-1.5 ${f.mono ? 'font-mono' : ''}`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
