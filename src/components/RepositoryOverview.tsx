'use client';

import React, { useMemo, useState } from 'react';
import type {
  ActivityDailyStat,
  ActivityLogRecord,
  SystemStatus,
  TreeNodeRecord,
} from '@/lib/domain/types';
import { isPanelNode } from '@/lib/domain/registry';

interface RepositoryOverviewProps {
  nodes: TreeNodeRecord[];
  logs: ActivityLogRecord[];
  dailyActivityStats: ActivityDailyStat[];
  systemStatus: SystemStatus;
  allowEdit: boolean;
  onCreateFolder: () => void;
  onCreateEquipment: () => void;
  onSelectNode: (nodeId: string) => void;
  onOpenActivityLog: () => void;
  onQuickFilterEquipment: (key: 'brand' | 'type', value: string) => void;
}

type MixTab = 'brand' | 'type' | 'software';

function formatDayShort(isoDay: string): string {
  const [, mm, dd] = isoDay.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const idx = Math.max(0, Math.min(11, parseInt(mm, 10) - 1));
  return `${parseInt(dd, 10)} ${months[idx]}`;
}

function formatSizeMB(totalBytes: number, fallbackMB: number): string {
  const mb = totalBytes > 0 ? totalBytes / (1024 * 1024) : fallbackMB;
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 10) return `${mb.toFixed(1)} MB`;
  return `${mb.toFixed(2)} MB`;
}

export function RepositoryOverview({
  nodes,
  logs,
  dailyActivityStats,
  systemStatus,
  allowEdit,
  onCreateFolder,
  onCreateEquipment,
  onSelectNode,
  onOpenActivityLog,
  onQuickFilterEquipment,
}: RepositoryOverviewProps) {
  const [mixTab, setMixTab] = useState<MixTab>('brand');
  const [recentOpen, setRecentOpen] = useState(true);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  const metrics = useMemo(() => {
    const folders = nodes.filter((n) => n.kind === 'folder');
    const equips = nodes.filter((n) => n.kind === 'equipment');
    const rootAreas = folders
      .filter((n) => !n.parentId)
      .sort((a, b) => a.name.localeCompare(b.name));

    const childrenMap = new Map<string, TreeNodeRecord[]>();
    for (const n of nodes) {
      if (!n.parentId) continue;
      const list = childrenMap.get(n.parentId) || [];
      list.push(n);
      childrenMap.set(n.parentId, list);
    }

    const collectSubtree = (rootId: string): TreeNodeRecord[] => {
      const out: TreeNodeRecord[] = [];
      const stack = [...(childrenMap.get(rootId) || [])];
      while (stack.length > 0) {
        const cur = stack.pop()!;
        out.push(cur);
        const kids = childrenMap.get(cur.id);
        if (kids && kids.length > 0) stack.push(...kids);
      }
      return out;
    };

    let totalVersions = 0;
    let totalBytes = 0;
    let fallbackMB = 0;
    for (const eq of equips) {
      const vs = eq.versions || [];
      totalVersions += vs.length;
      for (const v of vs) {
        totalBytes += v.sizeBytes || 0;
        fallbackMB += v.sizeMB || 0;
      }
    }

    const totalEquip = equips.length;

    // Area coverage breakdown
    const areaRows = rootAreas.map((area) => {
      const desc = collectSubtree(area.id);
      const areaEquips = desc.filter((d) => d.kind === 'equipment');
      const areaPanels = desc.filter((d) => d.kind === 'folder' && isPanelNode(d)).length + (isPanelNode(area) ? 1 : 0);
      const areaBacked = areaEquips.filter((e) => (e.versions?.length || 0) > 0).length;
      const areaCheckedOut = areaEquips.filter((e) => e.status === 'checked_out').length;
      const pct = areaEquips.length > 0 ? Math.round((areaBacked / areaEquips.length) * 100) : 0;
      return {
        id: area.id,
        name: area.name,
        panels: areaPanels,
        equips: areaEquips.length,
        backed: areaBacked,
        checkedOut: areaCheckedOut,
        pct,
      };
    });

    // Fleet mix counts
    const countBy = (getter: (e: TreeNodeRecord) => string | undefined | null) => {
      const map = new Map<string, number>();
      for (const eq of equips) {
        const key = (getter(eq) || '').trim() || 'Lainnya';
        map.set(key, (map.get(key) || 0) + 1);
      }
      return Array.from(map.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([label, count]) => ({
          label,
          count,
          pct: totalEquip > 0 ? Math.round((count / totalEquip) * 100) : 0,
        }));
    };

    const brandMix = countBy((e) => e.brand);
    const typeMix = countBy((e) => e.equipType);
    const softwareMix = countBy((e) => e.software);

    // 30-day activity trend directly from full-month Neon SQL aggregation
    const trend30d = dailyActivityStats.map((d) => ({
      ...d,
      label: formatDayShort(d.day),
    }));
    let total30d = 0;
    let version30d = 0;
    let downloads30d = 0;
    for (const d of trend30d) {
      total30d += d.total;
      version30d += d.version;
      downloads30d += d.download;
    }
    const maxDaily = Math.max(1, ...trend30d.map((d) => d.total));

    // Recent program/version changes (fallback to all logs if no VERSION logs yet)
    const versionLogs = logs.filter((l) => l.category === 'VERSION');
    const recentLogs = (versionLogs.length > 0 ? versionLogs : logs).slice(0, 5);

    // Map node target label -> id for clickable recent logs (supports "Panel / Equipment" and plain name)
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const equipByName = new Map<string, string>();
    for (const n of nodes) {
      const parent = n.parentId ? nodeById.get(n.parentId) : undefined;
      if (n.kind === 'equipment' && parent) {
        equipByName.set(`${parent.name} / ${n.name}`.toLowerCase(), n.id);
      }
      const plainKey = n.name.toLowerCase();
      if (!equipByName.has(plainKey)) {
        equipByName.set(plainKey, n.id);
      }
    }

    return {
      totalVersions,
      archiveSizeLabel: formatSizeMB(totalBytes, fallbackMB),
      areaRows,
      brandMix,
      typeMix,
      softwareMix,
      trend30d,
      maxDaily,
      total30d,
      version30d,
      downloads30d,
      recentLogs,
      equipByName,
    };
  }, [nodes, logs, dailyActivityStats]);

  const activeMix =
    mixTab === 'brand' ? metrics.brandMix : mixTab === 'type' ? metrics.typeMix : metrics.softwareMix;

  return (
    <div className="space-y-5">
      {/* HERO HEADER */}
      <section className="ra-card prn2-hero-card p-5 lg:px-6 lg:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="text-[11px] font-semibold uppercase tracking-[0.08em]"
              style={{ color: 'var(--text-muted)' }}
            >
              PT Prakarsa Alam Segar • PRN2
            </span>
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <span
                className={`status-dot ${
                  systemStatus.databaseConnected && systemStatus.driveConnected ? 'dot-synced' : 'dot-locked'
                }`}
              />
              {metrics.totalVersions} Versi • {metrics.archiveSizeLabel}
            </span>
          </div>
          <h1 className="text-[21px] font-bold tracking-tight mt-1">Repository Overview</h1>
        </div>
        {allowEdit && (
          <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0">
            <button type="button" onClick={onCreateFolder} className="btn-outline">
              + Area / Item
            </button>
            <button type="button" onClick={onCreateEquipment} className="btn-crimson">
              + Equipment
            </button>
          </div>
        )}
      </section>

      {/* ROW 1: AREA COVERAGE + FLEET COMPOSITION */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Area Coverage */}
        <div className="ra-card p-5 lg:col-span-7 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span
              className="text-[11px] font-bold uppercase tracking-[0.08em]"
              style={{ color: 'var(--text-muted)' }}
            >
              Cakupan per Area
            </span>
            <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
              {metrics.areaRows.length} Area
            </span>
          </div>

          {metrics.areaRows.length === 0 ? (
            <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Belum ada area terdaftar.
            </div>
          ) : (
            <div>
              {metrics.areaRows.map((area) => (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => onSelectNode(area.id)}
                  className="w-full py-2.5 px-2 -mx-2 rounded-[8px] flex items-center justify-between gap-3 text-left bg-transparent border-0 border-b last:border-b-0 cursor-pointer transition-colors hover:bg-[var(--bg-row-hover)]"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="min-w-0 flex items-center gap-2.5 flex-1">
                    <span
                      className={`status-dot flex-shrink-0 ${
                        area.checkedOut > 0
                          ? 'dot-locked'
                          : area.equips > 0 && area.backed === area.equips
                          ? 'dot-synced'
                          : ''
                      }`}
                      style={
                        area.checkedOut === 0 && (area.equips === 0 || area.backed < area.equips)
                          ? { backgroundColor: area.equips === 0 ? 'var(--border-strong)' : '#D97706' }
                          : undefined
                      }
                    />
                    <span className="text-[13px] font-semibold truncate">{area.name}</span>
                  </div>

                  <div className="flex items-center gap-4 flex-shrink-0">
                    <span className="text-[11.5px] font-mono hidden sm:inline" style={{ color: 'var(--text-muted)' }}>
                      {area.panels} Panel
                    </span>
                    <div className="w-24 flex items-center gap-2">
                      <div
                        className="flex-1 h-1.5 rounded-full overflow-hidden"
                        style={{ backgroundColor: 'var(--border-hairline)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${area.pct}%`,
                            backgroundColor: area.checkedOut > 0 ? 'var(--crimson)' : 'var(--steel-blue)',
                          }}
                        />
                      </div>
                      <span className="text-[11px] font-mono w-9 text-right" style={{ color: 'var(--text-secondary)' }}>
                        {area.backed}/{area.equips}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Fleet Composition */}
        <div className="ra-card p-5 lg:col-span-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-bold uppercase tracking-[0.08em]"
              style={{ color: 'var(--text-muted)' }}
            >
              Komposisi Aset
            </span>
            <div
              className="inline-flex p-0.5 rounded-[8px] text-[11px]"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              {(
                [
                  { id: 'brand', label: 'Merk' },
                  { id: 'type', label: 'Tipe' },
                  { id: 'software', label: 'Software' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMixTab(t.id)}
                  className="px-2 py-0.5 rounded-[6px] font-medium cursor-pointer border-none transition-colors"
                  style={
                    mixTab === t.id
                      ? {
                          backgroundColor: 'var(--bg-card)',
                          color: 'var(--text-primary)',
                          boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                        }
                      : { backgroundColor: 'transparent', color: 'var(--text-muted)' }
                  }
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {activeMix.length === 0 ? (
            <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Belum ada data equipment.
            </div>
          ) : (
            <div className="space-y-2.5">
              {activeMix.slice(0, 6).map((item, idx) => {
                const canFilter = (mixTab === 'brand' || mixTab === 'type') && item.label !== 'Lainnya';
                const barColor =
                  idx === 0
                    ? 'var(--steel-blue)'
                    : idx === 1
                    ? 'var(--crimson)'
                    : 'rgba(15, 98, 172, 0.58)';
                return (
                  <button
                    key={item.label}
                    type="button"
                    disabled={!canFilter}
                    onClick={() => {
                      if (canFilter) onQuickFilterEquipment(mixTab, item.label);
                    }}
                    className={`w-full text-left bg-transparent border-none p-0 space-y-1 ${
                      canFilter ? 'cursor-pointer group' : 'cursor-default'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[12px]">
                      <span
                        className={`font-medium truncate pr-2 ${canFilter ? 'group-hover:underline' : ''}`}
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {item.label}
                      </span>
                      <span className="font-mono text-[11.5px] flex-shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {item.count} ({item.pct}%)
                      </span>
                    </div>
                    <div
                      className="w-full h-1.5 rounded-full overflow-hidden"
                      style={{ backgroundColor: 'var(--border-hairline)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(4, item.pct)}%`, backgroundColor: barColor }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ROW 2: 30-DAY INTERACTIVE ACTIVITY */}
      {(() => {
        const hoveredDay = hoveredDayIdx !== null ? metrics.trend30d[hoveredDayIdx] : null;
        const tooltipAlignClass =
          hoveredDayIdx !== null
            ? hoveredDayIdx < 5
              ? 'translate-x-0'
              : hoveredDayIdx > 24
              ? '-translate-x-full'
              : '-translate-x-1/2'
            : '-translate-x-1/2';

        return (
          <section className="ra-card overflow-visible p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="text-[11px] font-bold uppercase tracking-[0.08em]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Aktivitas 30 Hari
                </span>
                <span
                  className="text-[11px] font-mono px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {metrics.total30d} Total
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--crimson)' }} />
                  Versi <strong style={{ color: 'var(--text-primary)' }}>{metrics.version30d}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--steel-blue)' }} />
                  Download <strong style={{ color: 'var(--text-primary)' }}>{metrics.downloads30d}</strong>
                </span>
              </div>
            </div>

            {/* Interactive Chart Area */}
            <div
              className="relative pt-3 pb-1 select-none"
              onMouseLeave={() => setHoveredDayIdx(null)}
            >
              {/* Floating Cursor Tooltip */}
              {hoveredDay && hoveredDayIdx !== null && (
                <div
                  className={`pointer-events-none absolute -top-2 z-30 transition-all duration-150 ${tooltipAlignClass}`}
                  style={{
                    left: `${((hoveredDayIdx + 0.5) / metrics.trend30d.length) * 100}%`,
                  }}
                >
                  <div
                    className="rounded-[10px] px-3 py-2 text-[11.5px] whitespace-nowrap shadow-lg"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      border: '1px solid var(--border-strong)',
                      boxShadow: 'var(--shadow-menu)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-4 pb-1 mb-1 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                      <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {hoveredDay.label}
                      </span>
                      <span className="font-mono font-bold" style={{ color: 'var(--steel-blue)' }}>
                        {hoveredDay.total}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--crimson)' }} />
                        Versi: <strong style={{ color: 'var(--text-primary)' }}>{hoveredDay.version}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--steel-blue)' }} />
                        DL: <strong style={{ color: 'var(--text-primary)' }}>{hoveredDay.download}</strong>
                      </span>
                      {hoveredDay.explorer > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                          Lain: <strong style={{ color: 'var(--text-primary)' }}>{hoveredDay.explorer}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Reference Gridlines + Bars */}
              <div className="relative h-[112px]">
                {/* Subtle Horizontal Guide Lines */}
                <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                  {[metrics.maxDaily, Math.ceil(metrics.maxDaily / 2), 0].map((tick, idx) => (
                    <div
                      key={idx}
                      className="w-full flex items-center gap-2"
                      style={{
                        borderTop: idx < 2 ? '1px dashed var(--border-hairline)' : '1px solid var(--border-hairline)',
                      }}
                    >
                      <span
                        className="text-[9.5px] font-mono -mt-3 ml-auto pr-0.5 opacity-65"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {idx < 2 ? tick : ''}
                      </span>
                    </div>
                  ))}
                </div>

                {/* 30 Interactive Columns */}
                <div className="relative z-10 h-full flex items-end gap-[3px] sm:gap-1 pr-5">
                  {metrics.trend30d.map((d, idx) => {
                    const isHovered = hoveredDayIdx === idx;
                    const isDimmed = hoveredDayIdx !== null && !isHovered;
                    const totalHeightPct =
                      d.total > 0 ? Math.max(12, Math.round((d.total / metrics.maxDaily) * 100)) : 5;
                    const verShare = d.total > 0 ? (d.version / d.total) * 100 : 0;
                    const dlShare = d.total > 0 ? (d.download / d.total) * 100 : 0;
                    const expShare = d.total > 0 ? Math.max(0, 100 - verShare - dlShare) : 0;

                    return (
                      <div
                        key={d.day}
                        onMouseEnter={() => setHoveredDayIdx(idx)}
                        onFocus={() => setHoveredDayIdx(idx)}
                        onClick={() => setHoveredDayIdx((prev) => (prev === idx ? null : idx))}
                        className="flex-1 h-full flex flex-col justify-end relative cursor-pointer rounded-[5px] transition-colors duration-150"
                        style={{
                          backgroundColor: isHovered ? 'var(--steel-blue-soft)' : 'transparent',
                        }}
                      >
                        {/* Bar */}
                        <div
                          className="w-full rounded-t-[4px] overflow-hidden flex flex-col justify-end transition-all duration-200"
                          style={{
                            height: `${totalHeightPct}%`,
                            opacity: d.total === 0 ? (isHovered ? 0.75 : 0.35) : isDimmed ? 0.42 : 1,
                            transform: isHovered ? 'scaleX(1.12)' : 'scaleX(1)',
                            boxShadow: isHovered && d.total > 0 ? '0 0 12px rgba(15, 98, 172, 0.32)' : 'none',
                          }}
                        >
                          {d.total === 0 ? (
                            <div className="w-full h-full" style={{ backgroundColor: 'var(--border-strong)' }} />
                          ) : (
                            <>
                              {expShare > 0 && (
                                <div
                                  className="w-full"
                                  style={{
                                    height: `${expShare}%`,
                                    backgroundColor: 'rgba(100, 116, 139, 0.55)',
                                  }}
                                />
                              )}
                              {dlShare > 0 && (
                                <div
                                  className="w-full"
                                  style={{
                                    height: `${dlShare}%`,
                                    backgroundColor: 'var(--steel-blue)',
                                  }}
                                />
                              )}
                              {verShare > 0 && (
                                <div
                                  className="w-full"
                                  style={{
                                    height: `${verShare}%`,
                                    backgroundColor: 'var(--crimson)',
                                  }}
                                />
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* X-Axis Labels */}
            <div
              className="flex items-center justify-between text-[10.5px] font-mono pr-5"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>{metrics.trend30d[0]?.label}</span>
              <span className="hidden sm:inline">{metrics.trend30d[10]?.label}</span>
              <span className="hidden sm:inline">{metrics.trend30d[20]?.label}</span>
              <span>Hari Ini</span>
            </div>
          </section>
        );
      })()}

      {/* ROW 3: RECENT PROGRAM CHANGES */}
      <section className="ra-card overflow-hidden">
        <div
          className="px-5 py-3.5 flex items-center justify-between gap-3 border-b"
          style={{ borderColor: recentOpen ? 'var(--border-hairline)' : 'transparent' }}
        >
          <button
            type="button"
            onClick={() => setRecentOpen((v) => !v)}
            className="inline-flex items-center gap-2 bg-transparent border-none p-0 cursor-pointer"
            aria-expanded={recentOpen}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`transition-transform duration-200 ${recentOpen ? 'rotate-90' : ''}`}
              style={{ color: 'var(--text-muted)' }}
            >
              <polyline points="6 4 10 8 6 12" />
            </svg>
            <span
              className="text-[11px] font-bold uppercase tracking-[0.08em]"
              style={{ color: 'var(--text-muted)' }}
            >
              Perubahan Terbaru
            </span>
          </button>
          <button type="button" onClick={onOpenActivityLog} className="ra-link text-[12px]">
            Lihat Semua →
          </button>
        </div>

        {recentOpen && (
          <div>
            {metrics.recentLogs.length === 0 ? (
              <div className="py-7 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Belum ada riwayat aktivitas.
              </div>
            ) : (
              metrics.recentLogs.map((log) => {
                const targetId = metrics.equipByName.get((log.target || '').toLowerCase());
                const actLower = (log.action || '').toLowerCase();
                const isCancel = actLower.includes('cancel') || actLower.includes('batal');
                const isCheckOut = !isCancel && actLower.includes('check-out');
                const isCheckIn = actLower.includes('check-in') || actLower.includes('upload') || actLower.includes('restore');

                const shortAction = isCancel
                  ? 'Batal Check-Out'
                  : isCheckOut
                  ? 'Check-Out'
                  : actLower.includes('check-in')
                  ? 'Check-In'
                  : actLower.includes('restore')
                  ? 'Restore'
                  : log.action;

                const badgeStyle: React.CSSProperties = isCheckOut
                  ? { backgroundColor: 'var(--crimson-soft)', color: 'var(--crimson)' }
                  : isCancel
                  ? { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }
                  : isCheckIn
                  ? { backgroundColor: 'rgba(22, 163, 74, 0.10)', color: '#15803D' }
                  : { backgroundColor: 'var(--steel-blue-soft)', color: 'var(--steel-blue)' };

                const dotColor = isCheckOut
                  ? 'var(--crimson)'
                  : isCancel
                  ? 'var(--text-muted)'
                  : isCheckIn
                  ? '#16A34A'
                  : 'var(--steel-blue)';

                const shortUser = (log.engineer || '').replace(/\s*\([^)]*\)\s*$/, '').trim() || log.engineer;

                return (
                  <div
                    key={log.id}
                    className="px-5 py-3.5 border-b last:border-b-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-6 hover:bg-[var(--bg-row-hover)] transition-colors"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="min-w-0 flex-1 flex items-start gap-3">
                      <span
                        className="w-2 h-2 rounded-full flex-shrink-0 mt-[7px]"
                        style={{ backgroundColor: dotColor }}
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {targetId ? (
                            <button
                              type="button"
                              onClick={() => onSelectNode(targetId)}
                              className="text-[13px] font-semibold bg-transparent border-none p-0 cursor-pointer hover:underline text-left"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {log.target}
                            </button>
                          ) : (
                            <span className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {log.target}
                            </span>
                          )}
                          <span
                            className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md flex-shrink-0"
                            style={badgeStyle}
                          >
                            {shortAction}
                          </span>
                        </div>
                        {log.detail && (
                          <p
                            className="text-[12px] truncate leading-relaxed"
                            style={{ color: 'var(--text-muted)' }}
                            title={log.detail}
                          >
                            {log.detail}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 pl-5 sm:pl-0 flex-shrink-0">
                      <span className="font-mono text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                        {log.timestamp}
                      </span>
                      <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                        {shortUser}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>
    </div>
  );
}
