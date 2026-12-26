'use client';

import React, { useMemo, useState } from 'react';
import type { ActivityLogRecord, SystemStatus, TreeNodeRecord } from '@/lib/domain/types';
import { isPanelNode } from '@/lib/domain/registry';

interface RepositoryOverviewProps {
  nodes: TreeNodeRecord[];
  logs: ActivityLogRecord[];
  systemStatus: SystemStatus;
  allowEdit: boolean;
  onCreateFolder: () => void;
  onCreateEquipment: () => void;
  onSelectNode: (nodeId: string) => void;
  onOpenActivityLog: () => void;
  onQuickFilterEquipment: (key: 'brand' | 'type', value: string) => void;
}

type MixTab = 'brand' | 'type' | 'software';

function parseWibDayKey(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  // Format "YYYY-MM-DD HH:mm" or ISO "YYYY-MM-DDTHH:mm..."
  const m = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

function getTodayWibDate(): Date {
  const now = new Date();
  const wibMs = now.getTime() + 7 * 60 * 60 * 1000;
  const wib = new Date(wibMs);
  return new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()));
}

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

  const metrics = useMemo(() => {
    const folders = nodes.filter((n) => n.kind === 'folder');
    const equips = nodes.filter((n) => n.kind === 'equipment');
    const panels = folders.filter((n) => isPanelNode(n));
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

    const checkedOutEquips = equips.filter((e) => e.status === 'checked_out');
    const unbackedEquips = equips.filter(
      (e) => e.status !== 'checked_out' && (!e.versions || e.versions.length === 0)
    );
    const backedUpEquips = equips.filter(
      (e) => e.status !== 'checked_out' && (e.versions?.length || 0) > 0
    );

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
    const readyPct = totalEquip > 0 ? Math.round((backedUpEquips.length / totalEquip) * 100) : 0;
    const checkedOutPct = totalEquip > 0 ? Math.round((checkedOutEquips.length / totalEquip) * 100) : 0;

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

    // 14-day activity trend (WIB)
    const today = getTodayWibDate();
    const dayKeys: string[] = [];
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(today.getTime() - i * 86400000);
      dayKeys.push(d.toISOString().slice(0, 10));
    }
    const dayCounts = new Map<string, { total: number; version: number; download: number }>();
    for (const k of dayKeys) dayCounts.set(k, { total: 0, version: 0, download: 0 });

    const cutoff30 = new Date(today.getTime() - 29 * 86400000).toISOString().slice(0, 10);
    let checkIns30d = 0;
    let downloads30d = 0;

    for (const log of logs) {
      const key = parseWibDayKey(log.timestamp) || parseWibDayKey(log.createdAt);
      if (!key) continue;
      if (key >= cutoff30) {
        const act = (log.action || '').toLowerCase();
        if (act.includes('check-in') || act.includes('upload') || act.includes('restore')) checkIns30d += 1;
        if (log.category === 'DOWNLOAD' || act.includes('download')) downloads30d += 1;
      }
      const bucket = dayCounts.get(key);
      if (bucket) {
        bucket.total += 1;
        if (log.category === 'VERSION') bucket.version += 1;
        if (log.category === 'DOWNLOAD') bucket.download += 1;
      }
    }

    const trend14d = dayKeys.map((k) => ({
      day: k,
      label: formatDayShort(k),
      ...dayCounts.get(k)!,
    }));
    const maxDaily = Math.max(1, ...trend14d.map((d) => d.total));

    // Recent program/version changes (fallback to all logs if no VERSION logs yet)
    const versionLogs = logs.filter((l) => l.category === 'VERSION');
    const recentLogs = (versionLogs.length > 0 ? versionLogs : logs).slice(0, 5);

    // Map equipment name -> id for clickable recent logs
    const equipByName = new Map<string, string>();
    for (const n of nodes) {
      equipByName.set(n.name.toLowerCase(), n.id);
    }

    return {
      totalAreas: rootAreas.length,
      totalPanels: panels.length,
      totalEquip,
      totalVersions,
      archiveSizeLabel: formatSizeMB(totalBytes, fallbackMB),
      backedUpCount: backedUpEquips.length,
      checkedOutEquips,
      unbackedEquips,
      readyPct,
      checkedOutPct,
      areaRows,
      brandMix,
      typeMix,
      softwareMix,
      trend14d,
      maxDaily,
      checkIns30d,
      downloads30d,
      recentLogs,
      equipByName,
    };
  }, [nodes, logs]);

  const activeMix =
    mixTab === 'brand' ? metrics.brandMix : mixTab === 'type' ? metrics.typeMix : metrics.softwareMix;

  const ringRadius = 42;
  const ringCirc = 2 * Math.PI * ringRadius;
  const readyLen = (metrics.readyPct / 100) * ringCirc;
  const checkedOutLen = (metrics.checkedOutPct / 100) * ringCirc;

  const attentionCount = metrics.checkedOutEquips.length + metrics.unbackedEquips.length;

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

      {/* ROW 1: BACKUP READINESS + ATTENTION & 14D ACTIVITY */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Backup Readiness Card */}
        <div className="ra-card p-5 lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span
              className="text-[11px] font-bold uppercase tracking-[0.08em]"
              style={{ color: 'var(--text-muted)' }}
            >
              Kesehatan Backup
            </span>
            <span
              className="text-[11px] font-mono px-2 py-0.5 rounded-full"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              {metrics.totalEquip} Equipment
            </span>
          </div>

          <div className="flex items-center gap-5">
            <div className="relative w-[104px] h-[104px] flex-shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 104 104">
                <circle
                  cx="52"
                  cy="52"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--border-hairline)"
                  strokeWidth="9"
                />
                {readyLen > 0 && (
                  <circle
                    cx="52"
                    cy="52"
                    r={ringRadius}
                    fill="none"
                    stroke="#16A34A"
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={`${readyLen} ${ringCirc}`}
                    strokeDashoffset={0}
                    style={{ transition: 'stroke-dasharray 600ms var(--ease-out-expo)' }}
                  />
                )}
                {checkedOutLen > 0 && (
                  <circle
                    cx="52"
                    cy="52"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--crimson)"
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={`${checkedOutLen} ${ringCirc}`}
                    strokeDashoffset={-readyLen}
                    style={{ transition: 'stroke-dasharray 600ms var(--ease-out-expo)' }}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[22px] font-bold font-mono leading-none">{metrics.readyPct}%</span>
                <span className="text-[10px] font-medium mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Siap
                </span>
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="inline-flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
                  <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
                  Ter-backup
                </span>
                <span className="font-mono font-semibold">{metrics.backedUpCount}</span>
              </div>
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="inline-flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--crimson)' }} />
                  Check-Out
                </span>
                <span
                  className="font-mono font-semibold"
                  style={{ color: metrics.checkedOutEquips.length > 0 ? 'var(--crimson)' : 'var(--text-primary)' }}
                >
                  {metrics.checkedOutEquips.length}
                </span>
              </div>
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="inline-flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  Tanpa File
                </span>
                <span
                  className="font-mono font-semibold"
                  style={{ color: metrics.unbackedEquips.length > 0 ? '#D97706' : 'var(--text-primary)' }}
                >
                  {metrics.unbackedEquips.length}
                </span>
              </div>
            </div>
          </div>

          <div
            className="pt-3 border-t flex items-center justify-between text-[11.5px]"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
          >
            <span>
              <strong style={{ color: 'var(--text-primary)' }}>{metrics.totalAreas}</strong> Area •{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{metrics.totalPanels}</strong> Panel
            </span>
            <span className="font-mono">{metrics.archiveSizeLabel}</span>
          </div>
        </div>

        {/* Attention Needed + 14-Day Activity Card */}
        <div className="ra-card p-5 lg:col-span-7 flex flex-col justify-between gap-4">
          {/* Actionable Alerts */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span
                className="text-[11px] font-bold uppercase tracking-[0.08em]"
                style={{ color: 'var(--text-muted)' }}
              >
                Perlu Perhatian
              </span>
              {attentionCount > 0 ? (
                <span
                  className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: 'var(--crimson-soft)',
                    color: 'var(--crimson)',
                  }}
                >
                  {attentionCount} Item
                </span>
              ) : (
                <span className="text-[11px] font-medium text-[#16A34A]">Semua Aman</span>
              )}
            </div>

            {attentionCount === 0 ? (
              <div
                className="rounded-[10px] px-3.5 py-2.5 flex items-center gap-2.5 text-[12.5px]"
                style={{
                  backgroundColor: 'rgba(22, 163, 74, 0.08)',
                  border: '1px solid rgba(22, 163, 74, 0.22)',
                  color: 'var(--text-primary)',
                }}
              >
                <span className="status-dot dot-synced flex-shrink-0" />
                <span>Seluruh equipment tersinkronisasi dan memiliki arsip program.</span>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[112px] overflow-y-auto pr-1">
                {metrics.checkedOutEquips.map((eq) => (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => onSelectNode(eq.id)}
                    className="w-full text-left rounded-[9px] px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--crimson-soft)',
                      border: '1px solid rgba(205, 22, 63, 0.22)',
                    }}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="status-dot dot-locked flex-shrink-0" />
                      <span className="text-[12.5px] font-semibold truncate">{eq.name}</span>
                      <span className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                        • {eq.checkedOutBy || 'User'}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono flex-shrink-0" style={{ color: 'var(--crimson)' }}>
                      Check-Out
                    </span>
                  </button>
                ))}
                {metrics.unbackedEquips.slice(0, 3).map((eq) => (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => onSelectNode(eq.id)}
                    className="w-full text-left rounded-[9px] px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors hover:opacity-90"
                    style={{
                      backgroundColor: 'rgba(217, 119, 6, 0.08)',
                      border: '1px solid rgba(217, 119, 6, 0.22)',
                    }}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0" />
                      <span className="text-[12.5px] font-semibold truncate">{eq.name}</span>
                    </div>
                    <span className="text-[11px] font-mono flex-shrink-0 text-amber-600">Tanpa File</span>
                  </button>
                ))}
                {metrics.unbackedEquips.length > 3 && (
                  <div className="text-[11px] pl-1" style={{ color: 'var(--text-muted)' }}>
                    +{metrics.unbackedEquips.length - 3} equipment lain belum memiliki file
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 14-Day Activity Sparkline */}
          <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className="text-[11px] font-bold uppercase tracking-[0.08em]"
                style={{ color: 'var(--text-muted)' }}
              >
                Aktivitas 14 Hari
              </span>
              <div className="flex items-center gap-3 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <span>
                  Update 30h: <strong style={{ color: 'var(--text-primary)' }}>{metrics.checkIns30d}</strong>
                </span>
                <span>
                  Download 30h: <strong style={{ color: 'var(--text-primary)' }}>{metrics.downloads30d}</strong>
                </span>
              </div>
            </div>

            <div className="flex items-end gap-1.5 h-[46px] pt-1">
              {metrics.trend14d.map((d) => {
                const heightPct = d.total > 0 ? Math.max(18, Math.round((d.total / metrics.maxDaily) * 100)) : 8;
                return (
                  <div
                    key={d.day}
                    className="flex-1 h-full flex flex-col justify-end group relative"
                    title={`${d.label}: ${d.total} aktivitas`}
                  >
                    <div
                      className="w-full rounded-t-[4px] transition-all duration-300"
                      style={{
                        height: `${heightPct}%`,
                        background:
                          d.total > 0
                            ? 'linear-gradient(180deg, var(--steel-blue) 0%, rgba(15, 98, 172, 0.55) 100%)'
                            : 'var(--border-hairline)',
                        opacity: d.total > 0 ? 0.92 : 0.45,
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
              <span>{metrics.trend14d[0]?.label}</span>
              <span>Hari Ini</span>
            </div>
          </div>
        </div>
      </section>

      {/* ROW 2: AREA COVERAGE + FLEET COMPOSITION */}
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
            <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {metrics.areaRows.map((area) => (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => onSelectNode(area.id)}
                  className="w-full py-2.5 px-2 -mx-2 rounded-[8px] flex items-center justify-between gap-3 text-left bg-transparent border-none cursor-pointer transition-colors hover:bg-[var(--bg-row-hover)]"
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

      {/* ROW 3: RECENT PROGRAM CHANGES */}
      <section className="ra-card overflow-hidden">
        <div
          className="px-5 py-3 flex items-center justify-between gap-3 border-b"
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
          <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
            {metrics.recentLogs.length === 0 ? (
              <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Belum ada riwayat aktivitas.
              </div>
            ) : (
              metrics.recentLogs.map((log) => {
                const targetId = metrics.equipByName.get((log.target || '').toLowerCase());
                return (
                  <div
                    key={log.id}
                    className="px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[12.5px] hover:bg-[var(--bg-row-hover)] transition-colors"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span
                        className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0"
                        style={{
                          backgroundColor:
                            log.action.toLowerCase().includes('check-out')
                              ? 'var(--crimson-soft)'
                              : 'var(--steel-blue-soft)',
                          color:
                            log.action.toLowerCase().includes('check-out')
                              ? 'var(--crimson)'
                              : 'var(--steel-blue)',
                        }}
                      >
                        {log.action}
                      </span>
                      {targetId ? (
                        <button
                          type="button"
                          onClick={() => onSelectNode(targetId)}
                          className="font-semibold truncate bg-transparent border-none p-0 cursor-pointer hover:underline text-left"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {log.target}
                        </button>
                      ) : (
                        <span className="font-semibold truncate">{log.target}</span>
                      )}
                      {log.detail && (
                        <span className="truncate hidden md:inline" style={{ color: 'var(--text-muted)' }}>
                          — {log.detail}
                        </span>
                      )}
                    </div>
                    <div
                      className="flex items-center gap-3 text-[11.5px] flex-shrink-0"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span>{log.engineer}</span>
                      <span className="font-mono">{log.timestamp}</span>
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
