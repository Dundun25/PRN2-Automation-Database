'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  canCancelCheckOut,
  canCheckOutIn,
  canCreateOrEditNode,
  canManageUsers,
  canMoveOrDeleteNode,
  canRestoreVersion,
  formatActorLabel,
  getRoleLabel,
  type SessionUser,
  type UserRecord,
} from '@/lib/auth/rbac';
import {
  assetClassRegistry,
  buildStandardProgramFileName,
  configBlockRegistry,
  EQUIPMENT_BRAND_OPTIONS,
  extractFileExtension,
  getNextVersionString,
  isPanelNode,
  normalizeExtension,
  PRESET_FOLDER_TYPES,
} from '@/lib/domain/registry';
import type {
  ActivityDailyStat,
  ActivityLogRecord,
  ConfigBlockInstance,
  EquipmentCatalog,
  PanelSpec,
  SystemStatus,
  TreeNodeRecord,
} from '@/lib/domain/types';
import {
  uploadConfigFileDirectToDrive,
  uploadFileDirectToDrive,
} from '@/lib/gdrive/browserUpload';
import { AutocompleteInput, type AutocompleteOption } from './AutocompleteInput';
import { ConfigBlocksDisplay } from './ConfigBlocksDisplay';
import { ConfigBlocksEditor } from './ConfigBlocksEditor';
import { RepositoryOverview } from './RepositoryOverview';
import {
  applyTableFilters,
  buildFilterOptions,
  FilterBar,
  type ActiveFilter,
  type FilterFieldDef,
} from './FilterBar';
import { EquipIcon, FolderSymbolIcon, WingsLogo } from './Icons';
import { IdleSessionGuard, PRN2_LOGOUT_STORAGE_KEY } from './IdleSessionGuard';
import { UserManagementPanel } from './UserManagementPanel';

interface Props {
  currentUser: SessionUser;
  initialUsers: UserRecord[];
  initialNodes: TreeNodeRecord[];
  initialLogs: ActivityLogRecord[];
  initialDailyActivityStats: ActivityDailyStat[];
  initialCatalog: EquipmentCatalog;
  initialStatus: SystemStatus;
}

interface ToastItem {
  id: string;
  message: string;
  type: 'info' | 'success' | 'error';
}

function compressImageToDataUrl(file: File, maxWidth = 960, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
        resolve(dataUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function PRN2WorkspaceApp({
  currentUser,
  initialUsers,
  initialNodes,
  initialLogs,
  initialDailyActivityStats,
  initialCatalog,
  initialStatus,
}: Props) {
  const router = useRouter();
  const [nodes, setNodes] = useState<TreeNodeRecord[]>(initialNodes);
  const [logs, setLogs] = useState<ActivityLogRecord[]>(initialLogs);
  const [dailyActivityStats, setDailyActivityStats] = useState<ActivityDailyStat[]>(initialDailyActivityStats);
  const [logDateFrom, setLogDateFrom] = useState('');
  const [logDateTo, setLogDateTo] = useState('');
  const [rangeLogs, setRangeLogs] = useState<ActivityLogRecord[] | null>(null);
  const [rangeTotalMatched, setRangeTotalMatched] = useState<number | null>(null);
  const [logQueryLoading, setLogQueryLoading] = useState(false);
  const [usersList, setUsersList] = useState<UserRecord[]>(initialUsers);
  const [catalog, setCatalog] = useState<EquipmentCatalog>(initialCatalog);
  const [status, setStatus] = useState<SystemStatus>(initialStatus);

  const isAdmin = currentUser.role === 'admin';
  const allowCheckOutIn = canCheckOutIn(currentUser.role);
  const allowEdit = canCreateOrEditNode(currentUser.role);
  const allowMoveDelete = canMoveOrDeleteNode(currentUser.role);
  const allowRestore = canRestoreVersion(currentUser.role);
  const allowManageUsers = canManageUsers(currentUser.role);
  const actorLabel = formatActorLabel(currentUser);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const [activeTab, setActiveTab] = useState<'repo' | 'log' | 'users'>('repo');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [treeSearch, setTreeSearch] = useState('');
  const [rootEquipFilters, setRootEquipFilters] = useState<ActiveFilter[]>([]);
  const [subFolderFilters, setSubFolderFilters] = useState<ActiveFilter[]>([]);
  const [folderEquipFilters, setFolderEquipFilters] = useState<ActiveFilter[]>([]);
  const [versionFilters, setVersionFilters] = useState<ActiveFilter[]>([]);
  const [logFilters, setLogFilters] = useState<ActiveFilter[]>([]);
  const [rootEquipOpen, setRootEquipOpen] = useState(true);
  const [subFolderOpen, setSubFolderOpen] = useState(true);
  const [folderEquipOpen, setFolderEquipOpen] = useState(true);
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(true);
  const [activityLogOpen, setActivityLogOpen] = useState(true);

  useEffect(() => {
    setSubFolderFilters([]);
    setFolderEquipFilters([]);
    setVersionFilters([]);
  }, [selectedNodeId]);
  const [sidebarWidth, setSidebarWidth] = useState(324);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isResizing, setIsResizing] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [passwordModal, setPasswordModal] = useState<{
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  } | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Active modals
  const [folderModal, setFolderModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    targetId: string | null;
    name: string;
    parentId: string;
    folderType: string;
    symbol: string;
  } | null>(null);

  const [equipModal, setEquipModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    targetId: string | null;
    name: string;
    parentId: string;
    classId: string;
    brandSelect: string;
    customBrand: string;
    cpuModel: string;
    software: string;
    softwareVer: string;
    fileName: string;
    allowedExtension: string;
    configBlocks: ConfigBlockInstance[];
    initialFile: File | null;
    uploading: boolean;
    uploadPct: number;
  } | null>(null);

  const [detailModal, setDetailModal] = useState<{
    open: boolean;
    nodeId: string;
    tab: 'general' | 'specific';
    image: string;
    imageDriveFileId: string | null;
    pendingImageFile: Blob | null;
    pendingImageName: string;
    location: string;
    description: string;
    customNote: string;
    panelSpec: PanelSpec;
    panelBlocks: ConfigBlockInstance[];
    equipClassId: string;
    brandSelect: string;
    customBrand: string;
    cpuModel: string;
    software: string;
    softwareVer: string;
    fileName: string;
    allowedExtension: string;
    equipBlocks: ConfigBlockInstance[];
  } | null>(null);

  const [moveModal, setMoveModal] = useState<{ nodeId: string; parentId: string } | null>(null);
  const [deleteModal, setDeleteModal] = useState<{ nodeId: string } | null>(null);
  const [checkOutModal, setCheckOutModal] = useState<{
    nodeId: string;
    engineer: string;
    note: string;
  } | null>(null);
  const [checkInModal, setCheckInModal] = useState<{
    nodeId: string;
    version: string;
    engineer: string;
    note: string;
    file: File | null;
    bypassExtension: boolean;
    uploadPct: number;
    uploading: boolean;
  } | null>(null);
  const [restoreModal, setRestoreModal] = useState<{
    nodeId: string;
    version: string;
    reason: string;
  } | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ src: string; caption: string } | null>(null);

  const resizerDragging = useRef(false);

  const addToast = (message: string, type: ToastItem['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  };

  const detailImageInputRef = useRef<HTMLInputElement>(null);
  const lastRefreshAtRef = useRef<number>(Date.now());
  const [syncing, setSyncing] = useState(false);

  const refreshData = async (showSpinner = false) => {
    if (showSpinner) setSyncing(true);
    try {
      const res = await fetch('/api/bootstrap', { cache: 'no-store' });
      if (res.status === 401) {
        router.replace('/login');
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setNodes(data.nodes || []);
      setLogs(data.logs || []);
      if (Array.isArray(data.dailyActivityStats)) setDailyActivityStats(data.dailyActivityStats);
      if (data.catalog) setCatalog(data.catalog);
      if (data.status) setStatus(data.status);
      lastRefreshAtRef.current = Date.now();
    } finally {
      if (showSpinner) setSyncing(false);
    }
  };

  const runLogDateQuery = async (from: string, to: string) => {
    if (!from && !to) {
      setRangeLogs(null);
      setRangeTotalMatched(null);
      return;
    }
    if (from && to && from > to) {
      addToast('Tanggal mulai tidak boleh melebihi tanggal akhir.', 'error');
      return;
    }
    setLogQueryLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '200' });
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const res = await fetch(`/api/logs?${qs.toString()}`, { cache: 'no-store' });
      if (res.status === 401) {
        router.replace('/login');
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || 'Gagal mengambil log pada rentang tanggal.', 'error');
        return;
      }
      setRangeLogs(Array.isArray(data.logs) ? data.logs : []);
      setRangeTotalMatched(typeof data.totalMatched === 'number' ? data.totalMatched : null);
    } catch {
      addToast('Gagal menghubungi server untuk query log.', 'error');
    } finally {
      setLogQueryLoading(false);
    }
  };

  // Zero-waste freshness: sync automatically when user returns to this tab (throttled to 60s)
  useEffect(() => {
    const syncIfStale = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastRefreshAtRef.current < 60_000) return;
      void refreshData(false);
    };
    window.addEventListener('focus', syncIfStale);
    document.addEventListener('visibilitychange', syncIfStale);
    return () => {
      window.removeEventListener('focus', syncIfStale);
      document.removeEventListener('visibilitychange', syncIfStale);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshUsers = async () => {
    if (!allowManageUsers) return;
    const res = await fetch('/api/users', { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as { users?: UserRecord[] };
    setUsersList(data.users || []);
  };

  const handleLogout = async () => {
    try {
      localStorage.setItem(PRN2_LOGOUT_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore
    }
    try {
      await fetch('/api/auth/logout', { method: 'POST', keepalive: true });
    } catch {
      // ignore
    }
    window.location.replace('/login');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordModal) return;
    if (passwordModal.newPassword !== passwordModal.confirmPassword) {
      addToast('Konfirmasi password baru tidak cocok.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: passwordModal.currentPassword,
          newPassword: passwordModal.newPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal mengubah password.');
      setPasswordModal(null);
      addToast('Password berhasil diubah.', 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Gagal mengubah password.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const resolveBrand = (brandSelect: string, customBrand: string) =>
    (brandSelect === '__OTHER__' ? customBrand : brandSelect).trim();

  const getModelOptions = (brand: string, equipType: string): AutocompleteOption[] => {
    const b = brand.trim().toLowerCase();
    const t = equipType.trim().toLowerCase();
    const seen = new Set<string>();
    const result: AutocompleteOption[] = [];

    // Primary: exact brand + equipType
    for (const m of catalog.models) {
      if (b && m.brand.toLowerCase() !== b) continue;
      if (t && m.equipType.toLowerCase() !== t) continue;
      const key = m.modelName.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({
        value: m.modelName,
        meta: m.usageCount > 1 ? `${m.usageCount}×` : undefined,
      });
    }
    return result;
  };

  const getSoftwareOptions = (brand: string, equipType: string): AutocompleteOption[] => {
    const b = brand.trim().toLowerCase();
    const t = equipType.trim().toLowerCase();
    const seen = new Set<string>();
    const result: AutocompleteOption[] = [];

    // Primary: same brand + equipType, then same brand (other equipType)
    const primary = catalog.softwares.filter(
      (s) => (!b || s.brand.toLowerCase() === b) && (!t || s.equipType.toLowerCase() === t)
    );
    const secondary = catalog.softwares.filter(
      (s) => (!b || s.brand.toLowerCase() === b) && t && s.equipType.toLowerCase() !== t
    );
    for (const s of [...primary, ...secondary]) {
      const key = s.softwareName.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({
        value: s.softwareName,
        meta: s.usageCount > 1 ? `${s.usageCount}×` : undefined,
      });
    }
    return result;
  };

  const getSoftwareVersionOptions = (brand: string, software: string): AutocompleteOption[] => {
    const b = brand.trim().toLowerCase();
    const sw = software.trim().toLowerCase();
    const seen = new Set<string>();
    const result: AutocompleteOption[] = [];

    const primary = catalog.softwareVersions.filter(
      (v) => (!b || v.brand.toLowerCase() === b) && (!sw || v.softwareName.toLowerCase() === sw)
    );
    const secondary = sw
      ? catalog.softwareVersions.filter(
          (v) => v.softwareName.toLowerCase() === sw && b && v.brand.toLowerCase() !== b
        )
      : [];
    for (const v of [...primary, ...secondary]) {
      const key = v.version.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({
        value: v.version,
        meta: v.usageCount > 1 ? `${v.usageCount}×` : undefined,
      });
    }
    return result;
  };

  const handleDetailImageFile = async (file: File | null | undefined) => {
    if (!file || !detailModal) return;
    if (!file.type.startsWith('image/')) {
      addToast('File harus berupa gambar (JPG, PNG, WebP, SVG).', 'error');
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file);
      const blob = await fetch(compressed).then((r) => r.blob());
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
      const normalizedName = `${baseName}.jpg`;
      setDetailModal((prev) =>
        prev
          ? {
              ...prev,
              image: compressed,
              pendingImageFile: blob,
              pendingImageName: normalizedName,
            }
          : prev
      );
      addToast('Foto berhasil dimuat. Klik "Simpan Detail" untuk menyimpan.', 'info');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Gagal memproses gambar.', 'error');
    }
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!resizerDragging.current) return;
      const scale = window.innerWidth >= 640 ? 1.1 : 1;
      setSidebarWidth(Math.min(500, Math.max(240, Math.round(e.clientX / scale))));
    };
    const onUp = () => {
      resizerDragging.current = false;
      setIsResizing(false);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) || null : null;

  const getChildren = (parentId: string | null) =>
    nodes
      .filter((n) => n.parentId === parentId)
      .sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

  const getAncestors = (nodeId: string | null): TreeNodeRecord[] => {
    const chain: TreeNodeRecord[] = [];
    let cur = nodeId ? nodeMap.get(nodeId) : undefined;
    while (cur) {
      chain.unshift(cur);
      cur = cur.parentId ? nodeMap.get(cur.parentId) : undefined;
    }
    return chain;
  };

  const getDescendantIds = (rootId: string): string[] => {
    const res: string[] = [];
    const stack = [rootId];
    while (stack.length) {
      const id = stack.pop()!;
      for (const child of nodes.filter((n) => n.parentId === id)) {
        res.push(child.id);
        stack.push(child.id);
      }
    }
    return res;
  };

  const countEquipRecursive = (folderId: string) =>
    getDescendantIds(folderId).filter((id) => nodeMap.get(id)?.kind === 'equipment').length;

  const visibleSearchSet = useMemo(() => {
    const q = treeSearch.trim().toLowerCase();
    if (!q) return null;
    const set = new Set<string>();
    for (const n of nodes) {
      const blockText = (n.configBlocks || [])
        .map((b) => `${b.title || ''} ${Object.values(b.values || {}).join(' ')}`)
        .join(' ');
      const hay = [
        n.name,
        n.folderType,
        n.equipType,
        n.brand,
        n.model,
        n.cpuModel,
        n.software,
        n.ip,
        n.fileName,
        n.panelSpec?.panelCode,
        blockText,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (hay.includes(q)) {
        set.add(n.id);
        getAncestors(n.id).forEach((a) => set.add(a.id));
      }
    }
    return set;
  }, [nodes, treeSearch]);

  const folderOptions = useMemo(() => {
    const out: Array<{ id: string; label: string }> = [];
    const walk = (pid: string | null, depth: number) => {
      for (const k of getChildren(pid).filter((n) => n.kind === 'folder')) {
        out.push({
          id: k.id,
          label: `${'\u00A0\u00A0'.repeat(depth * 2)}${depth > 0 ? '└ ' : ''}${k.name} [${k.folderType || 'Item'}]`,
        });
        walk(k.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  }, [nodes]);

  // ================= MODAL OPENERS =================
  const openCreateFolder = (presetParentId?: string | null) => {
    const fallbackParent =
      presetParentId !== undefined
        ? presetParentId || ''
        : selectedNode
          ? selectedNode.kind === 'folder'
            ? selectedNode.id
            : selectedNode.parentId || ''
          : '';
    setFolderModal({
      open: true,
      mode: 'create',
      targetId: null,
      name: '',
      parentId: fallbackParent,
      folderType: 'Panel',
      symbol: 'panel',
    });
  };

  const openEditFolder = (node: TreeNodeRecord) => {
    setFolderModal({
      open: true,
      mode: 'edit',
      targetId: node.id,
      name: node.name,
      parentId: node.parentId || '',
      folderType: node.folderType || 'Item',
      symbol: node.symbol || 'folder',
    });
  };

  const openCreateEquipment = (presetParentId?: string | null) => {
    const fallbackParent =
      presetParentId !== undefined
        ? presetParentId || ''
        : selectedNode
          ? selectedNode.kind === 'folder'
            ? selectedNode.id
            : selectedNode.parentId || ''
          : nodes.find((n) => n.kind === 'folder')?.id || '';
    const cls = assetClassRegistry.get('PLC');
    setEquipModal({
      open: true,
      mode: 'create',
      targetId: null,
      name: '',
      parentId: fallbackParent,
      classId: cls.id,
      brandSelect: cls.defaultBrand,
      customBrand: '',
      cpuModel: '',
      software: '',
      softwareVer: '',
      fileName: '',
      allowedExtension: '',
      configBlocks: cls.createDefaultConfigBlocks(configBlockRegistry),
      initialFile: null,
      uploading: false,
      uploadPct: 0,
    });
  };

  const openEditEquipment = (node: TreeNodeRecord) => {
    const rawBrand = node.brand || 'Mitsubishi';
    const isKnown = (EQUIPMENT_BRAND_OPTIONS as readonly string[]).includes(rawBrand);
    setEquipModal({
      open: true,
      mode: 'edit',
      targetId: node.id,
      name: node.name,
      parentId: node.parentId || '',
      classId: node.classId || node.equipType || 'PLC',
      brandSelect: isKnown ? rawBrand : '__OTHER__',
      customBrand: isKnown ? '' : rawBrand,
      cpuModel: node.cpuModel || '',
      software: node.software || '',
      softwareVer: node.softwareVer || '',
      fileName: node.fileName || '',
      allowedExtension: normalizeExtension(node.allowedExtension) || extractFileExtension(node.fileName) || '',
      configBlocks: (node.configBlocks || []).map((b) => ({
        ...b,
        values: { ...(b.values || {}) },
      })),
      initialFile: null,
      uploading: false,
      uploadPct: 0,
    });
  };

  const openDetail = (node: TreeNodeRecord, initialTab: 'general' | 'specific' = 'general') => {
    const rawBrand = node.brand || 'Mitsubishi';
    const isKnown = (EQUIPMENT_BRAND_OPTIONS as readonly string[]).includes(rawBrand);
    setDetailModal({
      open: true,
      nodeId: node.id,
      tab: isPanelNode(node) || node.kind === 'equipment' ? initialTab : 'general',
      image: node.detail?.image || '',
      imageDriveFileId: node.detail?.imageDriveFileId ?? null,
      pendingImageFile: null,
      pendingImageName: '',
      location: node.detail?.location || '',
      description: node.detail?.description || '',
      customNote: node.detail?.customNote || '',
      panelSpec: { ...(node.panelSpec || {}) },
      panelBlocks: (node.configBlocks || []).map((b) => ({ ...b, values: { ...(b.values || {}) } })),
      equipClassId: node.classId || node.equipType || 'PLC',
      brandSelect: isKnown ? rawBrand : '__OTHER__',
      customBrand: isKnown ? '' : rawBrand,
      cpuModel: node.cpuModel || '',
      software: node.software || '',
      softwareVer: node.softwareVer || '',
      fileName: node.fileName || '',
      allowedExtension: normalizeExtension(node.allowedExtension) || extractFileExtension(node.fileName) || '',
      equipBlocks: (node.configBlocks || []).map((b) => ({ ...b, values: { ...(b.values || {}) } })),
    });
  };

  // ================= API SUBMIT HANDLERS =================
  const handleFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderModal || !folderModal.name.trim()) return;
    setBusy(true);
    try {
      const payload = {
        kind: 'folder' as const,
        name: folderModal.name.trim(),
        parentId: folderModal.parentId || null,
        folderType: folderModal.folderType.trim() || 'Item',
        symbol: folderModal.symbol,
      };
      const res =
        folderModal.mode === 'edit' && folderModal.targetId
          ? await fetch(`/api/nodes/${folderModal.targetId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            })
          : await fetch('/api/nodes', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });
      if (!res.ok) throw new Error('Gagal menyimpan item.');
      const data = await res.json();
      await refreshData();
      if (data.node?.id) {
        setSelectedNodeId(data.node.id);
        setExpandedIds((prev) => ({ ...prev, [data.node.id]: true, ...(payload.parentId ? { [payload.parentId]: true } : {}) }));
      }
      setFolderModal(null);
      addToast(`Item "${payload.name}" berhasil disimpan.`, 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Terjadi kesalahan.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEquipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!equipModal || !equipModal.name.trim()) return;
    setBusy(true);
    try {
      const resolvedBrand =
        equipModal.brandSelect === '__OTHER__'
          ? equipModal.customBrand.trim() || 'Lainnya'
          : equipModal.brandSelect;
      const initialFile = equipModal.mode === 'create' ? equipModal.initialFile : null;
      const payload: Record<string, unknown> = {
        kind: 'equipment' as const,
        name: equipModal.name.trim(),
        parentId: equipModal.parentId || null,
        classId: equipModal.classId,
        brand: resolvedBrand,
        cpuModel: equipModal.cpuModel.trim(),
        software: equipModal.software.trim(),
        softwareVer: equipModal.softwareVer.trim(),
        fileName: initialFile?.name || equipModal.fileName.trim(),
        configBlocks: equipModal.configBlocks,
      };
      if (equipModal.mode === 'create' || isAdmin) {
        const ext =
          normalizeExtension(equipModal.allowedExtension) ||
          extractFileExtension(initialFile?.name);
        if (ext || isAdmin) {
          payload.allowedExtension = ext || null;
        }
      }
      const res =
        equipModal.mode === 'edit' && equipModal.targetId
          ? await fetch(`/api/nodes/${equipModal.targetId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            })
          : await fetch('/api/nodes', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Gagal menyimpan equipment.');
      }
      const data = await res.json();

      // If an initial program file was selected, upload it directly to Google Drive & attach to v1.0
      if (initialFile && data.node?.id) {
        setEquipModal((prev) => (prev ? { ...prev, uploading: true, uploadPct: 8 } : null));
        const uploadRes = await uploadFileDirectToDrive({
          nodeId: data.node.id,
          file: initialFile,
          version: 'v1.0',
          isInitial: true,
          onProgress: (pct) => {
            setEquipModal((prev) => (prev ? { ...prev, uploadPct: Math.round(pct) } : null));
          },
        });
        const attachRes = await fetch(`/api/nodes/${data.node.id}/initial-version`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: initialFile.name,
            sizeBytes: uploadRes.sizeBytes,
            driveFileId: uploadRes.driveFileId,
            driveWebViewLink: uploadRes.driveWebViewLink,
          }),
        });
        if (!attachRes.ok) {
          throw new Error('Equipment tersimpan, tetapi gagal menyimpan metadata file program awal.');
        }
      }

      await refreshData();
      if (data.node?.id) {
        setSelectedNodeId(data.node.id);
        if (payload.parentId) setExpandedIds((prev) => ({ ...prev, [String(payload.parentId)]: true }));
      }
      setEquipModal(null);
      addToast(
        initialFile
          ? `Equipment "${payload.name}" & program awal v1.0 berhasil disimpan.`
          : `Equipment "${payload.name}" berhasil disimpan.`,
        'success'
      );
    } catch (err) {
      setEquipModal((prev) => (prev ? { ...prev, uploading: false } : null));
      addToast(err instanceof Error ? err.message : 'Terjadi kesalahan.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDetailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailModal) return;
    const node = nodeMap.get(detailModal.nodeId);
    if (!node) return;
    setBusy(true);
    try {
      let nextImage = detailModal.image;
      let nextImageDriveFileId = detailModal.image ? detailModal.imageDriveFileId : null;

      // Upload new photo directly from browser -> Google Drive `.config/` (zero Vercel bandwidth & zero base64 in Neon)
      if (detailModal.pendingImageFile && status.driveConnected) {
        const uploaded = await uploadConfigFileDirectToDrive({
          nodeId: node.id,
          file: detailModal.pendingImageFile,
          fileName: detailModal.pendingImageName || 'photo.jpg',
          assetKind: 'photo',
        });
        if (uploaded.mode === 'drive' && uploaded.driveFileId) {
          nextImageDriveFileId = uploaded.driveFileId;
          nextImage = '';
        }
      }

      const body: Record<string, unknown> = {
        detail: {
          image: nextImage,
          imageDriveFileId: nextImageDriveFileId,
          location: detailModal.location.trim(),
          description: detailModal.description.trim(),
          customNote: detailModal.customNote.trim(),
        },
      };
      if (isPanelNode(node)) {
        body.panelSpec = detailModal.panelSpec;
        body.configBlocks = detailModal.panelBlocks;
      }
      if (node.kind === 'equipment') {
        body.classId = detailModal.equipClassId;
        body.brand =
          detailModal.brandSelect === '__OTHER__'
            ? detailModal.customBrand.trim() || 'Lainnya'
            : detailModal.brandSelect;
        body.cpuModel = detailModal.cpuModel.trim();
        body.software = detailModal.software.trim();
        body.softwareVer = detailModal.softwareVer.trim();
        if (isAdmin) {
          body.allowedExtension = normalizeExtension(detailModal.allowedExtension) || null;
        }
        body.configBlocks = detailModal.equipBlocks;
      }

      const res = await fetch(`/api/nodes/${node.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Gagal menyimpan detail.');
      }
      await refreshData();
      setDetailModal(null);
      addToast(`Detail "${node.name}" berhasil disimpan.`, 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Terjadi kesalahan.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveModal) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/nodes/${moveModal.nodeId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parentId: moveModal.parentId || null }),
      });
      if (!res.ok) throw new Error('Gagal memindahkan lokasi.');
      await refreshData();
      setMoveModal(null);
      addToast('Lokasi berhasil dipindahkan.', 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Terjadi kesalahan.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteModal) return;
    setBusy(true);
    try {
      const target = nodeMap.get(deleteModal.nodeId);
      const res = await fetch(`/api/nodes/${deleteModal.nodeId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Gagal menghapus item.');
      await refreshData();
      if (selectedNodeId === deleteModal.nodeId) {
        setSelectedNodeId(target?.parentId || null);
      }
      setDeleteModal(null);
      addToast(`"${target?.name || 'Item'}" berhasil dihapus.`, 'info');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Terjadi kesalahan.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const executeCheckOut = async (nodeId: string, note: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/nodes/${nodeId}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status === 409 || res.status === 404) {
          setCheckOutModal(null);
          await refreshData();
        }
        throw new Error(errData.error || 'Check-Out gagal.');
      }
      await refreshData();
      setCheckOutModal(null);
      addToast('Equipment berhasil di-Check-Out.', 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Terjadi kesalahan.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkOutModal) return;
    const eq = nodeMap.get(checkOutModal.nodeId);
    const { nodeId, note } = checkOutModal;
    setConfirmModal({
      title: 'Konfirmasi Check-Out',
      message: `Kunci "${eq?.name || 'equipment'}" untuk modifikasi program?`,
      confirmLabel: 'Ya, Check-Out',
      onConfirm: () => executeCheckOut(nodeId, note),
    });
  };

  const executeCancelCheckOut = async (nodeId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/nodes/${nodeId}/checkout`, { method: 'DELETE' });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status === 409 || res.status === 404) {
          await refreshData();
        }
        throw new Error(errData.error || 'Gagal membatalkan Check-Out.');
      }
      await refreshData();
      addToast('Lock Check-Out dibatalkan.', 'info');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Terjadi kesalahan.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelCheckOut = (nodeId: string) => {
    const eq = nodeMap.get(nodeId);
    const isForce =
      isAdmin &&
      eq?.checkedOutBy &&
      eq.checkedOutBy.toLowerCase() !== actorLabel.toLowerCase();
    setConfirmModal({
      title: isForce ? 'Konfirmasi Force Unlock' : 'Konfirmasi Batalkan Lock',
      message: isForce
        ? `Paksa buka kunci "${eq?.name || 'equipment'}" milik ${eq?.checkedOutBy}?`
        : `Batalkan Check-Out pada "${eq?.name || 'equipment'}"?`,
      confirmLabel: isForce ? 'Ya, Force Unlock' : 'Ya, Batalkan',
      onConfirm: () => executeCancelCheckOut(nodeId),
    });
  };

  const executeCheckIn = async (snapshot: {
    nodeId: string;
    version: string;
    note: string;
    file: File;
    bypassExtension: boolean;
  }) => {
    const eq = nodeMap.get(snapshot.nodeId);
    if (!eq) return;

    setCheckInModal((prev) => (prev ? { ...prev, uploading: true, uploadPct: 5 } : null));
    try {
      const uploadRes = await uploadFileDirectToDrive({
        nodeId: eq.id,
        file: snapshot.file,
        version: snapshot.version,
        bypassExtension: snapshot.bypassExtension,
        onProgress: (pct) => {
          setCheckInModal((prev) => (prev ? { ...prev, uploadPct: Math.round(pct) } : null));
        },
      });

      const res = await fetch(`/api/nodes/${eq.id}/checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: snapshot.version,
          fileName: snapshot.file.name,
          sizeBytes: uploadRes.sizeBytes,
          hasFile: true,
          bypassExtension: snapshot.bypassExtension,
          driveFileId: uploadRes.driveFileId,
          driveWebViewLink: uploadRes.driveWebViewLink,
          note: snapshot.note,
        }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status === 409 || res.status === 404) {
          setCheckInModal(null);
          await refreshData();
        }
        throw new Error(errData.error || 'Check-In gagal.');
      }
      await refreshData();
      setCheckInModal(null);
      addToast(`${eq.name} berhasil Check-In ke ${snapshot.version}.`, 'success');
    } catch (err) {
      setCheckInModal((prev) => (prev ? { ...prev, uploading: false } : null));
      await refreshData();
      addToast(err instanceof Error ? err.message : 'Check-In gagal.', 'error');
    }
  };

  const handleCheckInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkInModal) return;
    const eq = nodeMap.get(checkInModal.nodeId);
    if (!eq) return;

    if (!checkInModal.file) {
      addToast('File program baru wajib dipilih sebelum Check-In.', 'error');
      return;
    }

    const requiredExt = normalizeExtension(eq.allowedExtension);
    const uploadedExt = extractFileExtension(checkInModal.file.name);
    if (requiredExt && !checkInModal.bypassExtension && uploadedExt !== requiredExt) {
      addToast(`Ekstensi file harus ${requiredExt} atau centang Bypass.`, 'error');
      return;
    }

    const parentNode = eq.parentId ? nodeMap.get(eq.parentId) : null;
    const previewFile = buildStandardProgramFileName({
      parentName: parentNode?.name,
      equipmentName: eq.name,
      version: checkInModal.version,
      extension: uploadedExt || requiredExt,
    });
    const snapshot = {
      nodeId: checkInModal.nodeId,
      version: checkInModal.version,
      note: checkInModal.note,
      file: checkInModal.file,
      bypassExtension: checkInModal.bypassExtension,
    };

    setConfirmModal({
      title: 'Konfirmasi Check-In',
      message: `Upload versi ${snapshot.version} (${previewFile})${snapshot.bypassExtension ? ' [Bypass]' : ''}?`,
      confirmLabel: 'Ya, Upload & Check-In',
      onConfirm: () => executeCheckIn(snapshot),
    });
  };

  const handleRestoreSubmit = async () => {
    if (!restoreModal) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/nodes/${restoreModal.nodeId}/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetVersion: restoreModal.version,
          reason: restoreModal.reason,
        }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status === 409 || res.status === 404) {
          setRestoreModal(null);
          await refreshData();
        }
        throw new Error(errData.error || 'Restore gagal.');
      }
      await refreshData();
      setRestoreModal(null);
      addToast(`Berhasil restore dari versi ${restoreModal.version}.`, 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Restore gagal.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const triggerDownload = (versionId: string) => {
    window.location.href = `/api/versions/${encodeURIComponent(versionId)}/download`;
    setTimeout(() => refreshData(), 800);
  };

  // ================= TREE BRANCH RENDERER =================
  const renderTreeBranch = (parentId: string | null) => {
    const kids = getChildren(parentId).filter(
      (n) => !visibleSearchSet || visibleSearchSet.has(n.id)
    );
    return kids.map((node) => {
      const isActive = selectedNodeId === node.id;
      if (node.kind === 'folder') {
        const subKids = getChildren(node.id);
        const isExpanded = treeSearch.trim() ? true : Boolean(expandedIds[node.id]);
        return (
          <div key={node.id}>
            <div
              onClick={() => {
                setSelectedNodeId(node.id);
                setActiveTab('repo');
                setMobileDrawerOpen(false);
              }}
              className={`tree-node-row ${isActive ? 'active' : ''}`}
            >
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedIds((prev) => ({ ...prev, [node.id]: !prev[node.id] }));
                  }}
                  className="w-4 h-4 flex items-center justify-center opacity-75 hover:opacity-100 bg-transparent border-none text-inherit cursor-pointer flex-shrink-0"
                >
                  {subKids.length > 0 ? (
                    <svg
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-white/25 inline-block" />
                  )}
                </button>
                <FolderSymbolIcon symbol={node.symbol} />
                <span className="text-[12.5px] font-medium truncate">{node.name}</span>
              </div>
              <span className="tree-type-pill">{node.folderType || 'Item'}</span>
            </div>
            {isExpanded && subKids.length > 0 && (
              <div className="tree-children-group">{renderTreeBranch(node.id)}</div>
            )}
          </div>
        );
      }

      const isLocked = node.status === 'checked_out';
      return (
        <div
          key={node.id}
          onClick={() => {
            setSelectedNodeId(node.id);
            setActiveTab('repo');
            setMobileDrawerOpen(false);
          }}
          className={`tree-node-row ${isActive ? 'active' : ''}`}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1 pl-1">
            <span className={`status-dot ${isLocked ? 'dot-locked' : 'dot-synced'}`} />
            <EquipIcon type={node.equipType} />
            <span className="text-[12.5px] font-mono truncate">{node.name}</span>
          </div>
          <span className="font-mono text-[10.5px] opacity-80">{node.currentVersion}</span>
        </div>
      );
    });
  };

  // ================= FILTERED LOGS =================
  const activeLogSource = rangeLogs ?? logs;
  const filteredLogs = useMemo(
    () =>
      applyTableFilters(activeLogSource, logFilters, {
        category: (l, val) => l.category === val,
        action: (l, val) => l.action === val,
        target: (l, val) => l.target === val,
        engineer: (l, val) => l.engineer === val,
        detail: (l, val) =>
          `${l.detail} ${l.target} ${l.engineer} ${l.action}`.toLowerCase().includes(val.toLowerCase()),
      }),
    [activeLogSource, logFilters]
  );

  const allEquips = useMemo(() => nodes.filter((n) => n.kind === 'equipment'), [nodes]);
  const allFolders = useMemo(() => nodes.filter((n) => n.kind === 'folder'), [nodes]);

  return (
    <div
      className="h-full flex flex-col overflow-hidden"
      onClick={() => {
        setHeaderMenuOpen(false);
        setProfileMenuOpen(false);
      }}
    >
      {/* TOP HEADER — Clean floating glass topbar with pill tabs & sleek profile */}
      <header
        style={{ backgroundColor: 'var(--bg-topbar)', borderBottom: '1px solid var(--border-hairline)' }}
        className="h-16 px-4 lg:px-6 flex items-center justify-between gap-4 flex-shrink-0 z-30 backdrop-blur-md"
      >
        <div className="flex items-center gap-3 min-w-0">
          {activeTab === 'repo' && (
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
                  setSidebarOpen((v) => !v);
                } else {
                  setMobileDrawerOpen((v) => !v);
                }
              }}
              title="Plant Explorer"
              aria-label="Toggle Plant Explorer"
              className="header-icon-btn -ml-1"
            >
              <span className="flex flex-col items-start justify-center gap-[4px] w-[18px]">
                <span
                  className="block h-[1.7px] rounded-full bg-current transition-all duration-200"
                  style={{ width: '18px' }}
                />
                <span
                  className="block h-[1.7px] rounded-full bg-current transition-all duration-200"
                  style={{ width: sidebarOpen ? '13px' : '18px' }}
                />
                <span
                  className="block h-[1.7px] rounded-full bg-current transition-all duration-200"
                  style={{ width: sidebarOpen ? '18px' : '13px' }}
                />
              </span>
            </button>
          )}

          <div
            onClick={() => {
              setSelectedNodeId(null);
              setActiveTab('repo');
            }}
            className="flex items-center gap-2.5 cursor-pointer select-none flex-shrink-0"
          >
            <WingsLogo className="h-8 w-auto" />
            <div className="font-display font-bold text-[14.5px] leading-[1.08] tracking-[-0.02em]" style={{ color: 'var(--crimson)' }}>
              <div>PRN2</div>
              <div>Automation</div>
            </div>
          </div>

          <div className="hidden md:block h-6 w-px mx-2 flex-shrink-0" style={{ backgroundColor: 'var(--border-hairline)' }} />

          <nav className="hidden md:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('repo')}
              className={`top-tab ${activeTab === 'repo' ? 'active' : ''}`}
            >
              <span>Repository</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('log')}
              className={`top-tab ${activeTab === 'log' ? 'active' : ''}`}
            >
              <span>Activity Log</span>
            </button>
            {allowManageUsers && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('users');
                  void refreshUsers();
                }}
                className={`top-tab ${activeTab === 'users' ? 'active' : ''}`}
              >
                <span>Users</span>
                <span
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-muted)',
                  }}
                  className="font-mono text-[11px] px-1.5 py-0.5 rounded-md"
                >
                  {usersList.length}
                </span>
              </button>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void refreshData(true)}
            title="Sinkronkan data"
            aria-label="Sinkronkan data"
            className="header-icon-btn"
          >
            <svg
              className={`w-[17px] h-[17px] ${syncing ? 'animate-spin' : ''}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
          </button>

          <div
            className="relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setProfileMenuOpen((v) => !v)}
              title={currentUser.displayName}
              aria-label="Profil pengguna"
              className="prn2-profile-pill"
            >
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-white flex-shrink-0"
                style={{ background: 'var(--blue-grad)' }}
              >
                <svg
                  className="w-4 h-4"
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
              </span>
              <span className="hidden sm:inline text-[13px] font-semibold max-w-[135px] truncate">
                {currentUser.displayName}
              </span>
            </button>

            {profileMenuOpen && (
              <div className="header-dropdown right-0">
                <div
                  className="px-3.5 py-2.5 border-b text-[11.5px]"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                >
                  <div className="font-semibold text-[13px]" style={{ color: 'var(--text-primary)' }}>
                    {currentUser.displayName}
                  </div>
                  <div className="font-mono text-[11px] mt-0.5">
                    @{currentUser.username} • {getRoleLabel(currentUser.role)} • {currentUser.shift}
                  </div>
                </div>

                {/* Theme Toggle Switch neatly hidden inside profile dropdown */}
                <div
                  onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors hover:bg-[var(--bg-row-hover)]"
                >
                  <span className="flex items-center gap-2 text-[12.5px] font-medium" style={{ color: 'var(--text-primary)' }}>
                    {theme === 'dark' ? (
                      <svg className="w-4 h-4" style={{ color: 'var(--steel-blue)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" style={{ color: 'var(--steel-blue)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="5" />
                        <line x1="12" y1="1" x2="12" y2="3" />
                        <line x1="12" y1="21" x2="12" y2="23" />
                        <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                        <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                        <line x1="1" y1="12" x2="3" y2="12" />
                        <line x1="21" y1="12" x2="23" y2="12" />
                        <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                        <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                      </svg>
                    )}
                    <span>Dark Mode</span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={theme === 'dark'}
                    aria-label="Toggle dark mode"
                    data-checked={theme === 'dark'}
                    onClick={(e) => {
                      e.stopPropagation();
                      setTheme((t) => (t === 'light' ? 'dark' : 'light'));
                    }}
                    className="prn2-theme-switch"
                  >
                    <span className="prn2-theme-switch-thumb" />
                  </button>
                </div>

                <div className="my-1 border-t" style={{ borderColor: 'var(--border-hairline)' }} />

                {allowManageUsers && (
                  <button
                    type="button"
                    className="ctx-item md:hidden"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setActiveTab('users');
                      void refreshUsers();
                    }}
                  >
                    <span>Users</span>
                  </button>
                )}
                <button
                  type="button"
                  className="ctx-item"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setPasswordModal({ currentPassword: '', newPassword: '', confirmPassword: '' });
                  }}
                >
                  <span>Ganti Password</span>
                </button>
                <div className="my-1 border-t" style={{ borderColor: 'var(--border-hairline)' }} />
                <div
                  className="px-3.5 py-1.5 flex items-center gap-1.5 font-mono text-[10.5px]"
                  style={{ color: 'var(--text-subtle)' }}
                >
                  <span className={`status-dot ${status.databaseConnected ? 'dot-synced' : 'dot-info'}`} />
                  <span>{status.databaseConnected ? 'Neon' : 'Demo'}</span>
                  <span>•</span>
                  <span>{status.driveConnected ? 'Drive' : 'Local'}</span>
                </div>
                <div className="my-1 border-t" style={{ borderColor: 'var(--border-hairline)' }} />
                <button
                  type="button"
                  className="ctx-item danger"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    void handleLogout();
                  }}
                >
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 flex overflow-hidden relative">
        {activeTab === 'repo' ? (
          <div className="flex-1 flex overflow-hidden relative">
            {mobileDrawerOpen && (
              <div
                onClick={() => setMobileDrawerOpen(false)}
                className="fixed inset-0 bg-black/45 z-30 lg:hidden"
              />
            )}

            {/* PLANT EXPLORER SIDEBAR — Docked full-height Navy-Blue gradient panel */}
            <aside
              style={{ ['--sidebar-w' as string]: `${sidebarWidth}px` }}
              className={`navy-explorer fixed inset-y-0 left-0 z-40 overflow-hidden flex-shrink-0 w-[var(--sidebar-w)] ${
                isResizing ? '' : 'prn2-sidebar-transition'
              } ${mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'} ${
                sidebarOpen
                  ? 'lg:static lg:translate-x-0 lg:w-[var(--sidebar-w)] lg:opacity-100'
                  : 'lg:static lg:-translate-x-4 lg:w-0 lg:opacity-0 lg:border-r-0 lg:pointer-events-none'
              }`}
            >
              <div style={{ width: `${sidebarWidth}px` }} className="h-full flex flex-col">
                <div
                  style={{ backgroundColor: 'var(--navy-header)', borderBottom: '1px solid var(--navy-border)' }}
                  className="px-3.5 py-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-white/85">
                      Plant Explorer
                    </span>
                    <div className="flex items-center gap-1.5">
                      {allowEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => openCreateFolder()}
                            className="navy-toolbar-btn"
                          >
                            + Item
                          </button>
                          <button
                            type="button"
                            onClick={() => openCreateEquipment()}
                            className="navy-toolbar-btn crimson"
                          >
                            + Equipment
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const anyCollapsed = allFolders.some((f) => !expandedIds[f.id]);
                          const next: Record<string, boolean> = {};
                          allFolders.forEach((f) => {
                            next[f.id] = anyCollapsed;
                          });
                          setExpandedIds(next);
                        }}
                        className="navy-toolbar-btn !px-1.5"
                        title="Expand / Collapse"
                      >
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                          <polyline points="7 15 12 20 17 15" />
                          <polyline points="7 9 12 4 17 9" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <input
                      type="text"
                      value={treeSearch}
                      onChange={(e) => setTreeSearch(e.target.value)}
                      placeholder="Cari Area, Panel, Equipment, IP..."
                      style={{
                        backgroundColor: 'rgba(255,255,255,0.09)',
                        border: '1px solid rgba(255,255,255,0.18)',
                      }}
                      className="w-full h-8 px-3 pr-7 rounded-lg text-[12.5px] text-white placeholder-white/50 focus:outline-none focus:border-white/50 transition-colors"
                    />
                    {treeSearch && (
                      <button
                        type="button"
                        onClick={() => setTreeSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-white/70 hover:text-white text-xs bg-transparent border-none cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2.5 space-y-0.5">
                  <div
                    onClick={() => {
                      setSelectedNodeId(null);
                      setMobileDrawerOpen(false);
                    }}
                    className={`tree-node-row ${selectedNodeId === null ? 'active' : ''} mb-1.5`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FolderSymbolIcon symbol="area" />
                      <span className="text-[12.5px] font-semibold truncate">PRN2 Plant Root</span>
                    </div>
                    <span className="font-mono text-[10.5px] opacity-80">{allEquips.length} eq</span>
                  </div>
                  {renderTreeBranch(null)}
                </div>
              </div>
            </aside>

            {/* RESIZER */}
            {sidebarOpen && (
              <div
                onMouseDown={(e) => {
                  resizerDragging.current = true;
                  setIsResizing(true);
                  document.body.style.userSelect = 'none';
                  document.body.style.cursor = 'col-resize';
                  e.preventDefault();
                }}
                className={`sidebar-resizer hidden lg:block ${isResizing ? 'dragging' : ''}`}
              />
            )}

            {/* RIGHT WORKSPACE */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-7">
              <div key={selectedNodeId ?? 'root'} className="max-w-[1220px] mx-auto space-y-5 prn2-view-enter">
                {/* BREADCRUMB */}
                {selectedNode && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                    <button type="button" onClick={() => setSelectedNodeId(null)} className="ra-link text-xs">
                      PRN2 Plant Root
                    </button>
                    {getAncestors(selectedNode.id).map((anc, idx, arr) => (
                      <React.Fragment key={anc.id}>
                        <span className="opacity-45">/</span>
                        {idx === arr.length - 1 ? (
                          <span className="font-semibold">{anc.name}</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedNodeId(anc.id)}
                            className="ra-link text-xs"
                          >
                            {anc.name}
                          </button>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                )}

                {/* VIEW A: ROOT OVERVIEW */}
                {!selectedNode && (
                  <>
                    <RepositoryOverview
                      nodes={nodes}
                      logs={logs}
                      dailyActivityStats={dailyActivityStats}
                      systemStatus={status}
                      allowEdit={allowEdit}
                      onCreateFolder={() => openCreateFolder(null)}
                      onCreateEquipment={() => openCreateEquipment()}
                      onSelectNode={(nodeId) => {
                        setSelectedNodeId(nodeId);
                        setActiveTab('repo');
                      }}
                      onOpenActivityLog={() => setActiveTab('log')}
                      onQuickFilterEquipment={(key, value) => {
                        setRootEquipOpen(true);
                        setRootEquipFilters((prev) => {
                          const exists = prev.some((f) => f.key === key && f.value === value);
                          if (exists) return prev;
                          return [...prev.filter((f) => f.key !== key), { key, value }];
                        });
                      }}
                    />

                    {(() => {
                        const getParentName = (eq: TreeNodeRecord) => {
                          const anc = getAncestors(eq.id).slice(0, -1);
                          return anc.length > 0 ? anc[anc.length - 1].name : 'PRN2 Plant Root';
                        };
                        const filteredRootEquips = applyTableFilters(allEquips, rootEquipFilters, {
                          type: (eq, val) => (eq.equipType || '') === val,
                          brand: (eq, val) => (eq.brand || '') === val,
                          model: (eq, val) => (eq.model || '') === val,
                          location: (eq, val) => getParentName(eq) === val,
                          status: (eq, val) => (eq.status || 'synced') === val,
                          name: (eq, val) =>
                            `${eq.name} ${eq.fileName || ''}`.toLowerCase().includes(val.toLowerCase()),
                        });
                        const rootEquipFields: FilterFieldDef[] = [
                          { key: 'type', label: 'Tipe', type: 'select', options: buildFilterOptions(allEquips.map((e) => e.equipType)) },
                          { key: 'brand', label: 'Merk', type: 'select', options: buildFilterOptions(allEquips.map((e) => e.brand)) },
                          { key: 'model', label: 'Model', type: 'select', options: buildFilterOptions(allEquips.map((e) => e.model)) },
                          { key: 'location', label: 'Lokasi', type: 'select', options: buildFilterOptions(allEquips.map(getParentName)) },
                          {
                            key: 'status',
                            label: 'Status',
                            type: 'select',
                            options: [
                              { value: 'synced', label: 'Synced', count: allEquips.filter((e) => e.status !== 'checked_out').length },
                              { value: 'checked_out', label: 'Checked-Out', count: allEquips.filter((e) => e.status === 'checked_out').length },
                            ],
                          },
                          { key: 'name', label: 'Nama / File', type: 'text', placeholder: 'Cari nama atau file...' },
                        ];
                        return (
                          <section className="space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2.5 px-1">
                              <div className="flex flex-wrap items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => setRootEquipOpen((v) => !v)}
                                  className="inline-flex items-center gap-1.5 bg-transparent border-none p-0 cursor-pointer text-left"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  <svg
                                    className={`w-4 h-4 transition-transform duration-200 ${rootEquipOpen ? 'rotate-90' : ''}`}
                                    style={{ color: 'var(--text-muted)' }}
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <polyline points="9 18 15 12 9 6" />
                                  </svg>
                                  <h2 className="text-[14.5px] font-bold tracking-tight">Daftar Equipment</h2>
                                </button>
                                <FilterBar
                                  fields={rootEquipFields}
                                  filters={rootEquipFilters}
                                  onChange={setRootEquipFilters}
                                />
                              </div>
                              <span
                                className="text-[11.5px] font-mono px-2.5 py-0.5 rounded-full"
                                style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-hairline)', color: 'var(--text-muted)' }}
                              >
                                {filteredRootEquips.length} Unit
                              </span>
                            </div>

                            {rootEquipOpen && (
                              <div className="space-y-2">
                                {filteredRootEquips.map((eq) => {
                                  const isHmi = eq.equipType === 'HMI';
                                  const isLocked = eq.status === 'checked_out';
                                  const ancestorChain = getAncestors(eq.id).slice(0, -1);
                                  const parentNode = ancestorChain.length > 0 ? ancestorChain[ancestorChain.length - 1] : null;
                                  const masterParents = ancestorChain.slice(0, -1);
                                  return (
                                    <div
                                      key={eq.id}
                                      onClick={() => setSelectedNodeId(eq.id)}
                                      className="prn2-equip-row px-4 py-3 cursor-pointer flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-4"
                                    >
                                      <div className="flex items-center gap-3.5 min-w-0 lg:w-[34%]">
                                        <div
                                          className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                                            isHmi ? 'prn2-icon-tile-hmi' : 'prn2-icon-tile-plc'
                                          }`}
                                        >
                                          <EquipIcon type={eq.equipType} className="w-6 h-6" />
                                        </div>
                                        <div className="min-w-0">
                                          <div className="font-mono text-[13.5px] font-semibold truncate">{eq.name}</div>
                                          <div className="text-[11.5px] font-mono truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                            {eq.fileName}
                                          </div>
                                        </div>
                                      </div>

                                      <div className="min-w-0 lg:w-[24%]">
                                        <div className="text-[13px] font-medium truncate">{eq.model}</div>
                                        <div className="text-[11.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                          {eq.firmware}
                                        </div>
                                      </div>

                                      <div className="min-w-0 lg:w-[23%]">
                                        {parentNode ? (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setSelectedNodeId(parentNode.id);
                                              setExpandedIds((prev) => {
                                                const next = { ...prev };
                                                for (const anc of ancestorChain) {
                                                  next[anc.id] = true;
                                                }
                                                return next;
                                              });
                                            }}
                                            className="ra-link text-left max-w-full group"
                                          >
                                            <FolderSymbolIcon symbol={parentNode.symbol} className="w-4 h-4 flex-shrink-0" />
                                            <span className="text-[12.5px] font-semibold truncate">{parentNode.name}</span>
                                          </button>
                                        ) : (
                                          <span className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                                            PRN2 Plant Root
                                          </span>
                                        )}
                                        {masterParents.length > 0 && (
                                          <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                            {masterParents.map((m) => m.name).join(' / ')}
                                          </div>
                                        )}
                                      </div>

                                      <div className="flex items-center justify-between lg:justify-end gap-2.5 lg:flex-1">
                                        <div className="flex items-center gap-2">
                                          <span
                                            className="font-mono text-[11.5px] font-semibold px-2 py-0.5 rounded-md"
                                            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
                                          >
                                            {eq.currentVersion}
                                          </span>
                                          <span
                                            className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap"
                                            style={{
                                              backgroundColor: isLocked ? 'var(--crimson-soft)' : 'rgba(22, 163, 74, 0.12)',
                                              color: isLocked ? 'var(--crimson)' : 'var(--dot-green)',
                                            }}
                                          >
                                            <span className={`status-dot ${isLocked ? 'dot-locked' : 'dot-synced'}`} />
                                            <span>{isLocked ? 'Checked-Out' : 'Synced'}</span>
                                          </span>
                                        </div>

                                        <div className="flex items-center gap-0.5">
                                          {eq.versions?.[0] && (
                                            <button
                                              type="button"
                                              title={`Download ${eq.currentVersion}`}
                                              aria-label={`Download ${eq.name}`}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                triggerDownload(eq.versions![0].id);
                                              }}
                                              className="header-icon-btn !w-8 !h-8"
                                            >
                                              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                                <polyline points="7 10 12 15 17 10" />
                                                <line x1="12" y1="15" x2="12" y2="3" />
                                              </svg>
                                            </button>
                                          )}
                                          <svg className="w-4 h-4 opacity-40 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                            <polyline points="9 18 15 12 9 6" />
                                          </svg>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                                {filteredRootEquips.length === 0 && (
                                  <div className="ra-card p-6 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                                    Tidak ada equipment yang cocok dengan filter.
                                  </div>
                                )}
                              </div>
                            )}
                          </section>
                        );
                      })()}
                  </>
                )}

                {/* VIEW B: FOLDER / PANEL */}
                {selectedNode && selectedNode.kind === 'folder' && (
                  <>
                    <section className="ra-card prn2-hero-card p-5 lg:px-6 lg:py-5 space-y-4">
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="w-12 h-12 rounded-xl prn2-icon-tile-folder flex items-center justify-center flex-shrink-0">
                            <FolderSymbolIcon symbol={selectedNode.symbol} className="w-6 h-6" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h1 className="text-[20px] font-bold tracking-tight">{selectedNode.name}</h1>
                              <span className="proto-port-tag">{selectedNode.folderType || 'Item'}</span>
                            </div>
                            {selectedNode.detail?.location && (
                              <div className="text-[12px] mt-1" style={{ color: 'var(--text-muted)' }}>
                                {selectedNode.detail.location}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => openDetail(selectedNode, 'general')}
                            className="btn-outline"
                          >
                            Detail{isPanelNode(selectedNode) ? ' & Spec' : ''}
                          </button>
                          {allowEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openCreateFolder(selectedNode.id)}
                                className="btn-outline"
                              >
                                + Sub-Item
                              </button>
                              <button
                                type="button"
                                onClick={() => openCreateEquipment(selectedNode.id)}
                                className="btn-crimson"
                              >
                                + Equipment
                              </button>
                              <div className="relative" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => setHeaderMenuOpen((v) => !v)}
                                  className="btn-outline !w-9 !px-0"
                                >
                                  ⋮
                                </button>
                                {headerMenuOpen && (
                                  <div className="header-dropdown">
                                    <button
                                      type="button"
                                      className="ctx-item"
                                      onClick={() => {
                                        setHeaderMenuOpen(false);
                                        openEditFolder(selectedNode);
                                      }}
                                    >
                                      <span>Edit Item</span>
                                    </button>
                                    {allowMoveDelete && (
                                      <>
                                        <button
                                          type="button"
                                          className="ctx-item"
                                          onClick={() => {
                                            setHeaderMenuOpen(false);
                                            setMoveModal({ nodeId: selectedNode.id, parentId: selectedNode.parentId || '' });
                                          }}
                                        >
                                          <span>Pindahkan</span>
                                        </button>
                                        <div className="my-1 border-t" style={{ borderColor: 'var(--border-hairline)' }} />
                                        <button
                                          type="button"
                                          className="ctx-item danger"
                                          onClick={() => {
                                            setHeaderMenuOpen(false);
                                            setDeleteModal({ nodeId: selectedNode.id });
                                          }}
                                        >
                                          <span>Hapus</span>
                                        </button>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {selectedNode.detail?.description && (
                        <p className="text-[13px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                          {selectedNode.detail.description}
                        </p>
                      )}

                      {isPanelNode(selectedNode) && selectedNode.panelSpec && (
                        <div
                          className="pt-3 border-t grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        >
                          <div>
                            <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>Enclosure</div>
                            <div className="text-[12.5px] font-medium mt-0.5">{selectedNode.panelSpec.enclosureSpec || '-'}</div>
                          </div>
                          <div>
                            <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>Incoming Breaker</div>
                            <div className="text-[12.5px] font-mono font-medium mt-0.5">{selectedNode.panelSpec.incomingBreaker || '-'}</div>
                          </div>
                          <div>
                            <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>Control Voltage &amp; UPS</div>
                            <div className="text-[12.5px] font-medium mt-0.5">{selectedNode.panelSpec.controlVoltage || '-'}</div>
                          </div>
                          <div>
                            <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>Network Switch OT</div>
                            <div className="text-[12.5px] font-mono font-medium mt-0.5">{selectedNode.panelSpec.networkSwitch || '-'}</div>
                          </div>
                        </div>
                      )}
                    </section>

                    {isPanelNode(selectedNode) && selectedNode.configBlocks.length > 0 && (
                      <section className="ra-card overflow-hidden">
                        <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
                          <span className="text-[14px] font-semibold">Konfigurasi Panel</span>
                          {allowEdit && (
                            <button
                              type="button"
                              onClick={() => openDetail(selectedNode, 'specific')}
                              className="ra-link text-[12px]"
                            >
                              Edit
                            </button>
                          )}
                        </div>
                        <ConfigBlocksDisplay blocks={selectedNode.configBlocks} />
                      </section>
                    )}

                    {/* Sub-folders — Full-width Equipment-style rows with collapsible toggle & FilterBar */}
                    {(() => {
                      const rawSubFolders = getChildren(selectedNode.id).filter((k) => k.kind === 'folder');
                      if (rawSubFolders.length === 0) return null;
                      const filteredSubFolders = applyTableFilters(rawSubFolders, subFolderFilters, {
                        type: (sf, val) => (sf.folderType || 'Item') === val,
                        hasEquip: (sf, val) =>
                          val === 'with_equip'
                            ? countEquipRecursive(sf.id) > 0
                            : countEquipRecursive(sf.id) === 0,
                        name: (sf, val) =>
                          `${sf.name} ${sf.detail?.location || ''}`.toLowerCase().includes(val.toLowerCase()),
                      });
                      const subFolderFields: FilterFieldDef[] = [
                        { key: 'type', label: 'Tipe', type: 'select', options: buildFilterOptions(rawSubFolders.map((s) => s.folderType || 'Item')) },
                        {
                          key: 'hasEquip',
                          label: 'Equipment',
                          type: 'select',
                          options: [
                            { value: 'with_equip', label: 'Ada Equipment', count: rawSubFolders.filter((s) => countEquipRecursive(s.id) > 0).length },
                            { value: 'empty', label: 'Kosong', count: rawSubFolders.filter((s) => countEquipRecursive(s.id) === 0).length },
                          ],
                        },
                        { key: 'name', label: 'Nama', type: 'text', placeholder: 'Cari sub-lokasi / panel...' },
                      ];
                      return (
                        <section className="space-y-2.5">
                          <div className="px-1 flex flex-wrap items-center justify-between gap-2.5">
                            <div className="flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                onClick={() => setSubFolderOpen((v) => !v)}
                                className="inline-flex items-center gap-1.5 bg-transparent border-none p-0 cursor-pointer text-left"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                <svg
                                  className={`w-4 h-4 transition-transform duration-200 ${subFolderOpen ? 'rotate-90' : ''}`}
                                  style={{ color: 'var(--text-muted)' }}
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <polyline points="9 18 15 12 9 6" />
                                </svg>
                                <h2 className="text-[14.5px] font-bold tracking-tight">Sub-Lokasi / Panel</h2>
                              </button>
                              <FilterBar
                                fields={subFolderFields}
                                filters={subFolderFilters}
                                onChange={setSubFolderFilters}
                              />
                            </div>
                            <span
                              className="text-[11.5px] font-mono px-2.5 py-0.5 rounded-full"
                              style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-hairline)', color: 'var(--text-muted)' }}
                            >
                              {filteredSubFolders.length} Item
                            </span>
                          </div>

                          {subFolderOpen && (
                            <div className="space-y-2">
                              {filteredSubFolders.map((sf) => {
                                const eqCount = countEquipRecursive(sf.id);
                                const childSubCount = getChildren(sf.id).filter((k) => k.kind === 'folder').length;
                                return (
                                  <div
                                    key={sf.id}
                                    onClick={() => {
                                      setSelectedNodeId(sf.id);
                                      setExpandedIds((prev) => ({ ...prev, [selectedNode.id]: true }));
                                    }}
                                    className="prn2-equip-row px-4 py-3 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                  >
                                    <div className="flex items-center gap-3.5 min-w-0 sm:w-[46%]">
                                      <div className="w-10 h-10 rounded-xl prn2-icon-tile-folder flex items-center justify-center flex-shrink-0">
                                        <FolderSymbolIcon symbol={sf.symbol} className="w-5 h-5" />
                                      </div>
                                      <div className="min-w-0">
                                        <div className="font-semibold text-[13.5px] truncate">{sf.name}</div>
                                        {sf.detail?.location && (
                                          <div className="text-[11.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                            {sf.detail.location}
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-between sm:justify-end gap-3 flex-1">
                                      <span className="proto-port-tag">{sf.folderType || 'Item'}</span>
                                      <div className="flex items-center gap-2 font-mono text-[12px]">
                                        {childSubCount > 0 && (
                                          <span
                                            className="px-2 py-0.5 rounded-md"
                                            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                                          >
                                            {childSubCount} Sub
                                          </span>
                                        )}
                                        <span
                                          className="px-2.5 py-0.5 rounded-full font-semibold"
                                          style={{ backgroundColor: 'var(--steel-blue-soft)', color: 'var(--steel-blue)' }}
                                        >
                                          {eqCount} Equipment
                                        </span>
                                      </div>
                                      <svg className="w-4 h-4 opacity-40 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                        <polyline points="9 18 15 12 9 6" />
                                      </svg>
                                    </div>
                                  </div>
                                );
                              })}
                              {filteredSubFolders.length === 0 && (
                                <div className="ra-card p-6 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                                  Tidak ada sub-lokasi yang cocok dengan filter.
                                </div>
                              )}
                            </div>
                          )}
                        </section>
                      );
                    })()}

                    {/* Equipment in folder — Collapsible & Filterable */}
                    {(() => {
                      const rawFolderEquips = getChildren(selectedNode.id).filter((k) => k.kind === 'equipment');
                      const filteredFolderEquips = applyTableFilters(rawFolderEquips, folderEquipFilters, {
                        type: (eq, val) => (eq.equipType || '') === val,
                        brand: (eq, val) => (eq.brand || '') === val,
                        status: (eq, val) => (eq.status || 'synced') === val,
                        name: (eq, val) =>
                          `${eq.name} ${eq.fileName || ''} ${eq.model || ''}`.toLowerCase().includes(val.toLowerCase()),
                      });
                      const folderEquipFields: FilterFieldDef[] = [
                        { key: 'type', label: 'Tipe', type: 'select', options: buildFilterOptions(rawFolderEquips.map((e) => e.equipType)) },
                        { key: 'brand', label: 'Merk', type: 'select', options: buildFilterOptions(rawFolderEquips.map((e) => e.brand)) },
                        {
                          key: 'status',
                          label: 'Status',
                          type: 'select',
                          options: [
                            { value: 'synced', label: 'Synced', count: rawFolderEquips.filter((e) => e.status !== 'checked_out').length },
                            { value: 'checked_out', label: 'Checked-Out', count: rawFolderEquips.filter((e) => e.status === 'checked_out').length },
                          ],
                        },
                        { key: 'name', label: 'Nama / File', type: 'text', placeholder: 'Cari nama atau file...' },
                      ];
                      return (
                        <section className="space-y-2.5">
                          <div className="px-1 flex flex-wrap items-center justify-between gap-2.5">
                            <div className="flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                onClick={() => setFolderEquipOpen((v) => !v)}
                                className="inline-flex items-center gap-1.5 bg-transparent border-none p-0 cursor-pointer text-left"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                <svg
                                  className={`w-4 h-4 transition-transform duration-200 ${folderEquipOpen ? 'rotate-90' : ''}`}
                                  style={{ color: 'var(--text-muted)' }}
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <polyline points="9 18 15 12 9 6" />
                                </svg>
                                <h2 className="text-[14.5px] font-bold tracking-tight">Equipment di Lokasi Ini</h2>
                              </button>
                              {rawFolderEquips.length > 0 && (
                                <FilterBar
                                  fields={folderEquipFields}
                                  filters={folderEquipFilters}
                                  onChange={setFolderEquipFilters}
                                />
                              )}
                            </div>
                            <span
                              className="text-[11.5px] font-mono px-2.5 py-0.5 rounded-full"
                              style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-hairline)', color: 'var(--text-muted)' }}
                            >
                              {filteredFolderEquips.length} Unit
                            </span>
                          </div>

                          {folderEquipOpen && (
                            rawFolderEquips.length === 0 ? (
                              <div className="ra-card p-6 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                                Belum ada equipment di lokasi ini.
                              </div>
                            ) : filteredFolderEquips.length === 0 ? (
                              <div className="ra-card p-6 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                                Tidak ada equipment yang cocok dengan filter.
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {filteredFolderEquips.map((eq) => {
                                  const isHmi = eq.equipType === 'HMI';
                                  const isLocked = eq.status === 'checked_out';
                                  return (
                                    <div
                                      key={eq.id}
                                      onClick={() => setSelectedNodeId(eq.id)}
                                      className="prn2-equip-row px-4 py-3 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                    >
                                      <div className="flex items-center gap-3 min-w-0">
                                        <div
                                          className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                                            isHmi ? 'prn2-icon-tile-hmi' : 'prn2-icon-tile-plc'
                                          }`}
                                        >
                                          <EquipIcon type={eq.equipType} className="w-6 h-6" />
                                        </div>
                                        <div className="min-w-0">
                                          <div className="font-mono font-semibold text-[13.5px] truncate">{eq.name}</div>
                                          <div className="text-[12px] truncate" style={{ color: 'var(--text-muted)' }}>
                                            {eq.model} {eq.ip && eq.ip !== '-' ? `• ${eq.ip}` : ''}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-2.5 flex-shrink-0">
                                        <span
                                          className="font-mono text-[11.5px] font-semibold px-2 py-0.5 rounded-md"
                                          style={{ backgroundColor: 'var(--bg-subtle)' }}
                                        >
                                          {eq.currentVersion}
                                        </span>
                                        <span
                                          className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full"
                                          style={{
                                            backgroundColor: isLocked ? 'var(--crimson-soft)' : 'rgba(22, 163, 74, 0.12)',
                                            color: isLocked ? 'var(--crimson)' : 'var(--dot-green)',
                                          }}
                                        >
                                          <span className={`status-dot ${isLocked ? 'dot-locked' : 'dot-synced'}`} />
                                          <span>{isLocked ? 'Checked-Out' : 'Synced'}</span>
                                        </span>
                                        {eq.versions?.[0] && (
                                          <button
                                            type="button"
                                            title={`Download ${eq.currentVersion}`}
                                            aria-label={`Download ${eq.name}`}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              triggerDownload(eq.versions![0].id);
                                            }}
                                            className="header-icon-btn !w-8 !h-8"
                                          >
                                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                              <polyline points="7 10 12 15 17 10" />
                                              <line x1="12" y1="15" x2="12" y2="3" />
                                            </svg>
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )
                          )}
                        </section>
                      );
                    })()}
                  </>
                )}

                {/* VIEW C: EQUIPMENT */}
                {selectedNode && selectedNode.kind === 'equipment' && (
                  <>
                    <section className="ra-card prn2-hero-card p-5 lg:px-6 lg:py-5 space-y-4">
                      <div className="flex flex-col gap-3.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div
                              className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 ${
                                selectedNode.equipType === 'HMI' ? 'prn2-icon-tile-hmi' : 'prn2-icon-tile-plc'
                              }`}
                            >
                              <EquipIcon type={selectedNode.equipType} className="w-7 h-7" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-[20px] font-bold font-mono tracking-tight">{selectedNode.name}</h1>
                                <span className="proto-port-tag">{selectedNode.equipType}</span>
                                <span
                                  className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap"
                                  style={{
                                    backgroundColor:
                                      selectedNode.status === 'checked_out'
                                        ? 'var(--crimson-soft)'
                                        : 'rgba(22, 163, 74, 0.12)',
                                    color:
                                      selectedNode.status === 'checked_out'
                                        ? 'var(--crimson)'
                                        : 'var(--dot-green)',
                                  }}
                                >
                                  <span
                                    className={`status-dot ${
                                      selectedNode.status === 'checked_out' ? 'dot-locked' : 'dot-synced'
                                    }`}
                                  />
                                  {selectedNode.status === 'checked_out' ? 'Checked-Out' : 'Synced'}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] mt-1" style={{ color: 'var(--text-muted)' }}>
                                <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                                  {selectedNode.model}
                                </span>
                                <span>•</span>
                                <span className="font-mono">
                                  {selectedNode.fileName} ({selectedNode.currentVersion})
                                </span>
                                {selectedNode.ip && selectedNode.ip !== '-' && (
                                  <>
                                    <span>•</span>
                                    <span className="font-mono">{selectedNode.ip}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {allowEdit && (
                            <div className="relative flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => setHeaderMenuOpen((v) => !v)}
                                className="btn-outline !w-8 !px-0"
                              >
                                ⋮
                              </button>
                              {headerMenuOpen && (
                                <div className="header-dropdown">
                                  <button
                                    type="button"
                                    className="ctx-item"
                                    onClick={() => {
                                      setHeaderMenuOpen(false);
                                      openEditEquipment(selectedNode);
                                    }}
                                  >
                                    <span>Edit Equipment</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="ctx-item"
                                    onClick={() => {
                                      setHeaderMenuOpen(false);
                                      openDetail(selectedNode, 'specific');
                                    }}
                                  >
                                    <span>Konfigurasi</span>
                                  </button>
                                  {allowMoveDelete && (
                                    <>
                                      <button
                                        type="button"
                                        className="ctx-item"
                                        onClick={() => {
                                          setHeaderMenuOpen(false);
                                          setMoveModal({ nodeId: selectedNode.id, parentId: selectedNode.parentId || '' });
                                        }}
                                      >
                                        <span>Pindahkan</span>
                                      </button>
                                      <div className="my-1 border-t" style={{ borderColor: 'var(--border-hairline)' }} />
                                      <button
                                        type="button"
                                        className="ctx-item danger"
                                        onClick={() => {
                                          setHeaderMenuOpen(false);
                                          setDeleteModal({ nodeId: selectedNode.id });
                                        }}
                                      >
                                        <span>Hapus</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {selectedNode.versions?.[0] && (
                            <button
                              type="button"
                              onClick={() => triggerDownload(selectedNode.versions![0].id)}
                              className="btn-outline-blue"
                            >
                              Download {selectedNode.currentVersion}
                            </button>
                          )}

                          {allowCheckOutIn &&
                            (selectedNode.status === 'checked_out' ? (
                              canCancelCheckOut(currentUser, selectedNode.checkedOutBy) && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCheckInModal({
                                        nodeId: selectedNode.id,
                                        version: getNextVersionString(selectedNode.currentVersion),
                                        engineer: actorLabel,
                                        note: selectedNode.checkedOutNote || '',
                                        file: null,
                                        bypassExtension: false,
                                        uploadPct: 0,
                                        uploading: false,
                                      })
                                    }
                                    className="btn-crimson"
                                  >
                                    Check-In
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleCancelCheckOut(selectedNode.id)}
                                    className="btn-outline"
                                  >
                                    {currentUser.role === 'admin' &&
                                    selectedNode.checkedOutBy?.split(' (')[0].trim().toLowerCase() !==
                                      currentUser.displayName.trim().toLowerCase()
                                      ? 'Force Unlock'
                                      : 'Batalkan Lock'}
                                  </button>
                                </>
                              )
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setCheckOutModal({
                                    nodeId: selectedNode.id,
                                    engineer: actorLabel,
                                    note: '',
                                  })
                                }
                                className="btn-crimson"
                              >
                                Check-Out
                              </button>
                            ))}

                          <button
                            type="button"
                            onClick={() => openDetail(selectedNode, 'general')}
                            className="btn-outline"
                          >
                            Detail
                          </button>
                        </div>
                      </div>

                      {selectedNode.status === 'checked_out' && (
                        <div
                          className="p-3.5 rounded-[3px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]"
                          style={{
                            backgroundColor: 'var(--crimson-soft)',
                            border: '1px solid var(--crimson)',
                          }}
                        >
                          <div className="space-y-0.5">
                            <div className="font-semibold" style={{ color: 'var(--crimson)' }}>
                              Dikunci oleh {selectedNode.checkedOutBy} • {selectedNode.checkedOutTime}
                            </div>
                            <div>{selectedNode.checkedOutNote}</div>
                          </div>
                        </div>
                      )}

                      <div
                        className="pt-3 border-t grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <div>
                          <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>Tipe &amp; Merk</div>
                          <div className="text-[13px] font-semibold mt-0.5">
                            {selectedNode.equipType} • {selectedNode.brand || '-'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>Model</div>
                          <div className="text-[13px] font-mono font-semibold mt-0.5">{selectedNode.cpuModel || '-'}</div>
                        </div>
                        <div>
                          <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>Software</div>
                          <div className="text-[13px] font-medium mt-0.5">
                            {selectedNode.software || '-'}{' '}
                            {selectedNode.softwareVer && (
                              <span className="font-mono text-[12px]" style={{ color: 'var(--text-muted)' }}>
                                {selectedNode.softwareVer}
                              </span>
                            )}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>File Program</div>
                          <div className="text-[13px] font-mono font-semibold mt-0.5 truncate" style={{ color: 'var(--steel-blue)' }}>
                            {selectedNode.fileName || '-'}
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Konfigurasi Cards */}
                    <section className="ra-card overflow-hidden">
                      <div className="px-5 py-3 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
                        <span className="text-[13.5px] font-semibold">Konfigurasi</span>
                        {allowEdit && (
                          <button
                            type="button"
                            onClick={() => openDetail(selectedNode, 'specific')}
                            className="ra-link text-[12px]"
                          >
                            Edit
                          </button>
                        )}
                      </div>
                      <ConfigBlocksDisplay blocks={selectedNode.configBlocks || []} />
                    </section>

                    {/* Version History */}
                    {(() => {
                      const allVersions = selectedNode.versions || [];
                      const filteredVersions = applyTableFilters(allVersions, versionFilters, {
                        version: (v, val) => v.version === val,
                        engineer: (v, val) => v.engineer === val,
                        note: (v, val) => v.note.toLowerCase().includes(val.toLowerCase()),
                      });
                      const versionFields: FilterFieldDef[] = [
                        { key: 'version', label: 'Versi', type: 'select', options: buildFilterOptions(allVersions.map((v) => v.version)) },
                        { key: 'engineer', label: 'User', type: 'select', options: buildFilterOptions(allVersions.map((v) => v.engineer)) },
                        { key: 'note', label: 'Catatan', type: 'text', placeholder: 'Cari catatan / WO...' },
                      ];
                      return (
                        <section className="ra-card overflow-visible">
                          <div className="px-5 py-3.5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                            <div className="flex items-center gap-3 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setVersionHistoryOpen((v) => !v)}
                                className="inline-flex items-center gap-2 bg-transparent border-none p-0 cursor-pointer text-left"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                <svg
                                  className={`w-4 h-4 transition-transform duration-200 ${versionHistoryOpen ? 'rotate-90' : ''}`}
                                  style={{ color: 'var(--text-muted)' }}
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <polyline points="9 18 15 12 9 6" />
                                </svg>
                                <span className="text-[14px] font-bold tracking-tight">Version History</span>
                              </button>
                              <FilterBar
                                fields={versionFields}
                                filters={versionFilters}
                                onChange={setVersionFilters}
                              />
                            </div>
                            <span className="text-[12px] font-mono" style={{ color: 'var(--text-muted)' }}>
                              {selectedNode.fileName}
                            </span>
                          </div>
                          {versionHistoryOpen && (
                            <div className="overflow-x-auto">
                              <table className="w-full border-collapse text-left">
                                <thead>
                                  <tr className="border-b text-[11px] font-semibold uppercase tracking-wider" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                                    <th className="py-2.5 px-5 w-28">Versi</th>
                                    <th className="py-2.5 px-4 w-44">Waktu</th>
                                    <th className="py-2.5 px-4 w-44">User</th>
                                    <th className="py-2.5 px-4">Catatan / Work Order</th>
                                    <th className="py-2.5 px-4 w-24">Ukuran</th>
                                    <th className="py-2.5 px-5 w-36 text-right">Aksi</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {filteredVersions.map((v) => {
                                    const isLatest = allVersions[0]?.id === v.id;
                                    return (
                                      <tr key={v.id} className="border-b hover:bg-[var(--bg-row-hover)]" style={{ borderColor: 'var(--border-hairline)' }}>
                                        <td className="py-3 px-5">
                                          <div className="flex items-center gap-1.5">
                                            <span className="font-mono font-semibold text-[13px]">{v.version}</span>
                                            {isLatest && (
                                              <span
                                                className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[4px]"
                                                style={{ backgroundColor: 'var(--steel-blue-soft)', color: 'var(--steel-blue)' }}
                                              >
                                                LATEST
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                        <td className="py-3 px-4 text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                                          {v.timestamp}
                                        </td>
                                        <td className="py-3 px-4 text-[13px]">{v.engineer}</td>
                                        <td className="py-3 px-4 text-[13px]">{v.note}</td>
                                        <td className="py-3 px-4 font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                                          {v.sizeMB > 0 ? `${v.sizeMB.toFixed(1)} MB` : '-'}
                                        </td>
                                        <td className="py-3 px-5 text-right">
                                          <div className="inline-flex items-center gap-3">
                                            <button type="button" onClick={() => triggerDownload(v.id)} className="ra-link text-xs">
                                              Download
                                            </button>
                                            {!isLatest && allowRestore && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setRestoreModal({ nodeId: selectedNode.id, version: v.version, reason: '' })
                                                }
                                                className="ra-link text-xs !text-[var(--crimson)]"
                                              >
                                                Restore
                                              </button>
                                            )}
                                          </div>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                  {filteredVersions.length === 0 && (
                                    <tr>
                                      <td colSpan={6} className="py-6 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                                        Tidak ada versi yang cocok dengan filter.
                                      </td>
                                    </tr>
                                  )}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </section>
                      );
                    })()}
                  </>
                )}
              </div>
            </div>
          </div>
        ) : activeTab === 'users' && allowManageUsers ? (
          <UserManagementPanel
            currentUser={currentUser}
            users={usersList}
            onRefresh={refreshUsers}
            onToast={addToast}
          />
        ) : (
          /* ACTIVITY LOG VIEW */
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-7">
            <div className="max-w-[1220px] mx-auto space-y-5 prn2-view-enter">
              <section className="ra-card prn2-hero-card p-5 lg:px-6 lg:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <h1 className="text-[20px] font-bold tracking-tight">Activity Log</h1>
                  <span
                    className="text-[11.5px] font-mono px-2.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-muted)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    {rangeLogs !== null && rangeTotalMatched !== null
                      ? `${filteredLogs.length} / ${rangeTotalMatched} Log`
                      : `${filteredLogs.length} / ${logs.length} Log`}
                  </span>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runLogDateQuery(logDateFrom, logDateTo);
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input
                    type="date"
                    aria-label="Dari Tanggal"
                    value={logDateFrom}
                    onChange={(e) => setLogDateFrom(e.target.value)}
                    className="ra-input !h-8 !text-xs font-mono w-[142px]"
                  />
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    —
                  </span>
                  <input
                    type="date"
                    aria-label="Sampai Tanggal"
                    value={logDateTo}
                    onChange={(e) => setLogDateTo(e.target.value)}
                    className="ra-input !h-8 !text-xs font-mono w-[142px]"
                  />
                  <button
                    type="submit"
                    disabled={logQueryLoading || (!logDateFrom && !logDateTo)}
                    className="btn-crimson !h-8 !px-3.5 !text-xs disabled:opacity-50"
                  >
                    {logQueryLoading ? 'Memuat...' : 'Terapkan'}
                  </button>
                  {(logDateFrom || logDateTo || rangeLogs !== null) && (
                    <button
                      type="button"
                      disabled={logQueryLoading}
                      onClick={() => {
                        setLogDateFrom('');
                        setLogDateTo('');
                        setRangeLogs(null);
                        setRangeTotalMatched(null);
                      }}
                      className="btn-outline !h-8 !px-3 !text-xs"
                    >
                      Reset
                    </button>
                  )}
                </form>
              </section>

              <section className="ra-card overflow-visible">
                <div className="px-5 py-3.5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ borderColor: 'var(--border-hairline)' }}>
                  <button
                    type="button"
                    onClick={() => setActivityLogOpen((v) => !v)}
                    className="inline-flex items-center gap-2 bg-transparent border-none p-0 cursor-pointer text-left"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <svg
                      className={`w-4 h-4 transition-transform duration-200 ${activityLogOpen ? 'rotate-90' : ''}`}
                      style={{ color: 'var(--text-muted)' }}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                    <span className="text-[14px] font-bold tracking-tight">Riwayat Aktivitas</span>
                  </button>
                  <FilterBar
                    fields={[
                      {
                        key: 'category',
                        label: 'Kategori',
                        type: 'select',
                        options: [
                          { value: 'VERSION', label: 'Version Control', count: activeLogSource.filter((l) => l.category === 'VERSION').length },
                          { value: 'EXPLORER', label: 'Explorer & Detail', count: activeLogSource.filter((l) => l.category === 'EXPLORER').length },
                          { value: 'DOWNLOAD', label: 'Download', count: activeLogSource.filter((l) => l.category === 'DOWNLOAD').length },
                        ],
                      },
                      { key: 'action', label: 'Aksi', type: 'select', options: buildFilterOptions(activeLogSource.map((l) => l.action)) },
                      { key: 'target', label: 'Target', type: 'select', options: buildFilterOptions(activeLogSource.map((l) => l.target)) },
                      { key: 'engineer', label: 'User', type: 'select', options: buildFilterOptions(activeLogSource.map((l) => l.engineer)) },
                      { key: 'detail', label: 'Keterangan', type: 'text', placeholder: 'Cari keterangan...' },
                    ]}
                    filters={logFilters}
                    onChange={setLogFilters}
                  />
                </div>
                {activityLogOpen && (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b text-[11px] font-semibold uppercase tracking-wider" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                        <th className="py-2.5 px-5 w-44">Waktu</th>
                        <th className="py-2.5 px-4 w-40">Aksi</th>
                        <th className="py-2.5 px-4 w-48">Target</th>
                        <th className="py-2.5 px-4">Keterangan</th>
                        <th className="py-2.5 px-5 w-44">Engineer</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLogs.map((log) => (
                        <tr key={log.id} className="border-b hover:bg-[var(--bg-row-hover)]" style={{ borderColor: 'var(--border-hairline)' }}>
                          <td className="py-3 px-5 font-mono text-xs" style={{ color: 'var(--text-muted)' }}>{log.timestamp}</td>
                          <td className="py-3 px-4 text-xs font-semibold">{log.action}</td>
                          <td className="py-3 px-4 font-mono text-[12.5px] font-semibold">{log.target}</td>
                          <td className="py-3 px-4 text-[13px]">{log.detail}</td>
                          <td className="py-3 px-5 text-xs">{log.engineer}</td>
                        </tr>
                      ))}
                      {filteredLogs.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                            Tidak ada log yang cocok.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                )}
              </section>
            </div>
          </div>
        )}
      </main>

      {/* MODAL: ADD / EDIT FOLDER */}
      {folderModal && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="ra-card w-full max-w-[540px] max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
              <h3 className="text-[18px] font-semibold" style={{ color: 'var(--crimson)' }}>
                {folderModal.mode === 'edit' ? 'Edit Item' : 'Add New Item'}
              </h3>
              <button type="button" onClick={() => setFolderModal(null)} className="btn-outline !h-7 !w-7 !p-0 !border-transparent">
                ✕
              </button>
            </div>
            <form onSubmit={handleFolderSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[12px] font-semibold mb-1.5">Nama Item</label>
                    <input
                      type="text"
                      required
                      value={folderModal.name}
                      onChange={(e) => setFolderModal({ ...folderModal, name: e.target.value })}
                      placeholder="Line 03 - Cup Noodle"
                      className="ra-input w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold mb-1.5">Lokasi Induk</label>
                    <select
                      value={folderModal.parentId}
                      onChange={(e) => setFolderModal({ ...folderModal, parentId: e.target.value })}
                      className="ra-input w-full"
                    >
                      <option value="">(PRN2 Plant Root)</option>
                      {folderOptions
                        .filter((o) => o.id !== folderModal.targetId)
                        .map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[12px] font-semibold mb-1.5">Tipe</label>
                  <input
                    type="text"
                    required
                    value={folderModal.folderType}
                    onChange={(e) => setFolderModal({ ...folderModal, folderType: e.target.value })}
                    className="ra-input w-full font-mono mb-2"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_FOLDER_TYPES.map((p) => (
                      <button
                        key={p.type}
                        type="button"
                        onClick={() => setFolderModal({ ...folderModal, folderType: p.type, symbol: p.symbol })}
                        className={`preset-type-chip ${folderModal.folderType === p.type ? 'selected' : ''}`}
                      >
                        {p.type}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="px-6 py-3.5 border-t flex justify-end gap-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <button type="button" onClick={() => setFolderModal(null)} className="btn-slate">
                  Batal
                </button>
                <button type="submit" disabled={busy} className="btn-crimson">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT EQUIPMENT */}
      {equipModal && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="ra-card w-full max-w-[760px] max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
              <h3 className="text-[18px] font-semibold" style={{ color: 'var(--crimson)' }}>
                {equipModal.mode === 'edit' ? `Edit — ${equipModal.name}` : 'Add Equipment'}
              </h3>
              <button type="button" onClick={() => setEquipModal(null)} className="btn-outline !h-7 !w-7 !p-0 !border-transparent">
                ✕
              </button>
            </div>
            <form onSubmit={handleEquipSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                <div className="space-y-3">
                  <div className="spec-group-title">Identitas</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[12px] font-semibold mb-1.5">Nama Equipment</label>
                      <input
                        type="text"
                        required
                        value={equipModal.name}
                        onChange={(e) => setEquipModal({ ...equipModal, name: e.target.value })}
                        placeholder="PLC_Steamer_L01"
                        className="ra-input w-full font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] font-semibold mb-1.5">Lokasi Induk (Panel / Area)</label>
                      <select
                        required
                        value={equipModal.parentId}
                        onChange={(e) => setEquipModal({ ...equipModal, parentId: e.target.value })}
                        className="ra-input w-full"
                      >
                        {folderOptions.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="spec-group-title">Perangkat &amp; Software</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[12px] font-semibold mb-1.5">Tipe Perangkat</label>
                      <select
                        value={equipModal.classId}
                        onChange={(e) => {
                          const nextCls = assetClassRegistry.get(e.target.value);
                          setEquipModal({
                            ...equipModal,
                            classId: nextCls.id,
                            brandSelect: !equipModal.cpuModel ? nextCls.defaultBrand : equipModal.brandSelect,
                          });
                        }}
                        className="ra-input w-full"
                      >
                        {assetClassRegistry.listEquipmentClasses().map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[12px] font-semibold mb-1.5">Merk</label>
                      <select
                        value={equipModal.brandSelect}
                        onChange={(e) => setEquipModal({ ...equipModal, brandSelect: e.target.value })}
                        className="ra-input w-full"
                      >
                        {EQUIPMENT_BRAND_OPTIONS.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                        <option value="__OTHER__">Other</option>
                      </select>
                    </div>
                  </div>

                  {equipModal.brandSelect === '__OTHER__' && (
                    <div>
                      <label className="block text-[12px] font-semibold mb-1.5">Nama Merk</label>
                      <input
                        type="text"
                        required
                        value={equipModal.customBrand}
                        onChange={(e) => setEquipModal({ ...equipModal, customBrand: e.target.value })}
                        placeholder="Panasonic, Fuji Electric, LS Electric..."
                        className="ra-input w-full"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[12px] font-semibold mb-1.5">Model PLC / HMI</label>
                      <AutocompleteInput
                        value={equipModal.cpuModel}
                        onChange={(next) => setEquipModal({ ...equipModal, cpuModel: next })}
                        options={getModelOptions(
                          resolveBrand(equipModal.brandSelect, equipModal.customBrand),
                          equipModal.classId
                        )}
                        placeholder="FX5U-32MR/ES, TM221, cMT2108X2"
                        className="font-mono"
                        emptyHint="Simpan ke katalog"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] font-semibold mb-1.5">Ekstensi File</label>
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={equipModal.allowedExtension}
                        onChange={(e) => setEquipModal({ ...equipModal, allowedExtension: e.target.value })}
                        placeholder={isAdmin ? '.gx3, .gxw, .exob' : 'Otomatis dari file'}
                        className="ra-input w-full font-mono disabled:opacity-65"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[12px] font-semibold mb-1.5">Software Pemrograman</label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <AutocompleteInput
                          value={equipModal.software}
                          onChange={(next) => setEquipModal({ ...equipModal, software: next })}
                          options={getSoftwareOptions(
                            resolveBrand(equipModal.brandSelect, equipModal.customBrand),
                            equipModal.classId
                          )}
                          placeholder="GX Works3, EcoStruxure, EasyBuilder Pro"
                          emptyHint="Simpan ke katalog"
                        />
                      </div>
                      <div>
                        <AutocompleteInput
                          value={equipModal.softwareVer}
                          onChange={(next) => setEquipModal({ ...equipModal, softwareVer: next })}
                          options={getSoftwareVersionOptions(
                            resolveBrand(equipModal.brandSelect, equipModal.customBrand),
                            equipModal.software
                          )}
                          placeholder="v1.106L"
                          className="font-mono"
                          emptyHint="Versi baru"
                        />
                      </div>
                    </div>
                  </div>
                  {equipModal.mode === 'create' && (
                    <div className="space-y-2">
                      <label className="block text-[12px] font-semibold">
                        File Program Awal <span className="font-normal" style={{ color: 'var(--text-muted)' }}>(v1.0)</span>
                      </label>
                      <input
                        type="file"
                        disabled={equipModal.uploading}
                        onChange={(e) => {
                          const picked = e.target.files?.[0] || null;
                          const detected = extractFileExtension(picked?.name);
                          setEquipModal((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  initialFile: picked,
                                  fileName: picked ? picked.name : '',
                                  allowedExtension: detected || prev.allowedExtension,
                                }
                              : null
                          );
                        }}
                        className="ra-input w-full text-xs"
                      />
                      {equipModal.uploading && (
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs font-mono">
                            <span>Uploading v1.0...</span>
                            <span>{equipModal.uploadPct}%</span>
                          </div>
                          <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--progress-track)' }}>
                            <div
                              className="h-full transition-all duration-150"
                              style={{ backgroundColor: 'var(--steel-blue)', width: `${equipModal.uploadPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <ConfigBlocksEditor
                  classId={equipModal.classId}
                  blocks={equipModal.configBlocks}
                  onChange={(next) => setEquipModal({ ...equipModal, configBlocks: next })}
                />
              </div>

              <div className="px-6 py-3.5 border-t flex justify-end gap-2.5 flex-shrink-0" style={{ borderColor: 'var(--border-hairline)' }}>
                <button
                  type="button"
                  disabled={equipModal.uploading}
                  onClick={() => setEquipModal(null)}
                  className="btn-slate"
                >
                  Batal
                </button>
                <button type="submit" disabled={busy || equipModal.uploading} className="btn-crimson">
                  {equipModal.uploading ? 'Uploading...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DETAIL & SPEC */}
      {detailModal && (() => {
        const node = nodeMap.get(detailModal.nodeId);
        if (!node) return null;
        const hasSpecific = isPanelNode(node) || node.kind === 'equipment';
        return (
          <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
            <div className="ra-card w-full max-w-[760px] max-h-[92vh] flex flex-col overflow-hidden">
              <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
                <h3 className="text-[18px] font-semibold truncate" style={{ color: 'var(--crimson)' }}>
                  {node.name}
                </h3>
                <button type="button" onClick={() => setDetailModal(null)} className="btn-outline !h-7 !w-7 !p-0 !border-transparent">
                  ✕
                </button>
              </div>

              {hasSpecific && (
                <div className="detail-tab-bar flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setDetailModal({ ...detailModal, tab: 'general' })}
                    className={`detail-tab-btn ${detailModal.tab === 'general' ? 'active' : ''}`}
                  >
                    General
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailModal({ ...detailModal, tab: 'specific' })}
                    className={`detail-tab-btn ${detailModal.tab === 'specific' ? 'active' : ''}`}
                  >
                    {node.kind === 'equipment' ? `Spesifik ${node.equipType}` : 'Spesifik Panel'}
                  </button>
                </div>
              )}

              <form onSubmit={handleDetailSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                  {detailModal.tab === 'general' ? (
                    <>
                      <input
                        ref={detailImageInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleDetailImageFile(e.target.files?.[0]);
                          e.currentTarget.value = '';
                        }}
                      />
                      {detailModal.image ? (
                        <div className="space-y-2">
                          <div
                            className="relative h-48 rounded-[3px] overflow-hidden border group"
                            style={{ borderColor: 'var(--border-hairline)' }}
                          >
                            <img
                              src={detailModal.image}
                              alt={node.name}
                              onClick={() => setLightboxImg({ src: detailModal.image, caption: node.name })}
                              className="w-full h-full object-cover cursor-zoom-in"
                            />
                            {allowEdit && (
                              <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => detailImageInputRef.current?.click()}
                                  className="h-7 px-2.5 text-[11.5px] font-semibold rounded-[3px] border shadow-sm cursor-pointer"
                                  style={{
                                    backgroundColor: 'var(--bg-surface)',
                                    color: 'var(--text-primary)',
                                    borderColor: 'var(--border-strong)',
                                  }}
                                >
                                  Ganti Foto
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDetailModal({
                                      ...detailModal,
                                      image: '',
                                      imageDriveFileId: null,
                                      pendingImageFile: null,
                                      pendingImageName: '',
                                    })
                                  }
                                  className="h-7 px-2 text-[11.5px] font-semibold rounded-[3px] border shadow-sm cursor-pointer"
                                  style={{
                                    backgroundColor: 'var(--bg-surface)',
                                    color: 'var(--crimson)',
                                    borderColor: 'var(--border-strong)',
                                  }}
                                >
                                  Hapus
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : allowEdit ? (
                        <button
                          type="button"
                          onClick={() => detailImageInputRef.current?.click()}
                          className="w-full h-32 rounded-[3px] border border-dashed flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-row-hover)]"
                          style={{
                            borderColor: 'var(--border-strong)',
                            backgroundColor: 'var(--bg-subtle)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          <svg className="w-5 h-5 opacity-75" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                            <rect x="3" y="5" width="18" height="14" rx="2" />
                            <circle cx="8.5" cy="10" r="1.5" />
                            <polyline points="21 15 16 10 5 19" />
                          </svg>
                          <span className="text-[12.5px] font-medium" style={{ color: 'var(--text-primary)' }}>
                            Upload Foto
                          </span>
                        </button>
                      ) : null}
                      <div>
                        <label className="block text-[12px] font-semibold mb-1.5">Lokasi</label>
                        <input
                          type="text"
                          value={detailModal.location}
                          onChange={(e) => setDetailModal({ ...detailModal, location: e.target.value })}
                          className="ra-input w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-semibold mb-1.5">Deskripsi</label>
                        <textarea
                          rows={3}
                          value={detailModal.description}
                          onChange={(e) => setDetailModal({ ...detailModal, description: e.target.value })}
                          className="ra-input w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-semibold mb-1.5">Kustom Note</label>
                        <textarea
                          rows={3}
                          value={detailModal.customNote}
                          onChange={(e) => setDetailModal({ ...detailModal, customNote: e.target.value })}
                          className="ra-input w-full font-mono text-[12.5px]"
                        />
                      </div>
                    </>
                  ) : isPanelNode(node) ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-[12px] font-semibold mb-1.5">Kode Panel</label>
                          <input
                            type="text"
                            value={detailModal.panelSpec.panelCode || ''}
                            onChange={(e) =>
                              setDetailModal({ ...detailModal, panelSpec: { ...detailModal.panelSpec, panelCode: e.target.value } })
                            }
                            className="ra-input w-full font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[12px] font-semibold mb-1.5">Enclosure &amp; IP Rating</label>
                          <input
                            type="text"
                            value={detailModal.panelSpec.enclosureSpec || ''}
                            onChange={(e) =>
                              setDetailModal({ ...detailModal, panelSpec: { ...detailModal.panelSpec, enclosureSpec: e.target.value } })
                            }
                            className="ra-input w-full"
                          />
                        </div>
                        <div>
                          <label className="block text-[12px] font-semibold mb-1.5">Incoming Breaker</label>
                          <input
                            type="text"
                            value={detailModal.panelSpec.incomingBreaker || ''}
                            onChange={(e) =>
                              setDetailModal({ ...detailModal, panelSpec: { ...detailModal.panelSpec, incomingBreaker: e.target.value } })
                            }
                            className="ra-input w-full font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[12px] font-semibold mb-1.5">Network Switch OT</label>
                          <input
                            type="text"
                            value={detailModal.panelSpec.networkSwitch || ''}
                            onChange={(e) =>
                              setDetailModal({ ...detailModal, panelSpec: { ...detailModal.panelSpec, networkSwitch: e.target.value } })
                            }
                            className="ra-input w-full font-mono"
                          />
                        </div>
                      </div>
                      <ConfigBlocksEditor
                        classId="Panel"
                        blocks={detailModal.panelBlocks}
                        onChange={(next) => setDetailModal({ ...detailModal, panelBlocks: next })}
                      />
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-[12px] font-semibold mb-1.5">Tipe Perangkat</label>
                          <select
                            value={detailModal.equipClassId}
                            onChange={(e) => setDetailModal({ ...detailModal, equipClassId: e.target.value })}
                            className="ra-input w-full"
                          >
                            {assetClassRegistry.listEquipmentClasses().map((c) => (
                              <option key={c.id} value={c.id}>{c.label}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[12px] font-semibold mb-1.5">Merk</label>
                          <select
                            value={detailModal.brandSelect}
                            onChange={(e) => setDetailModal({ ...detailModal, brandSelect: e.target.value })}
                            className="ra-input w-full"
                          >
                            {EQUIPMENT_BRAND_OPTIONS.map((b) => (
                              <option key={b} value={b}>{b}</option>
                            ))}
                            <option value="__OTHER__">Other</option>
                          </select>
                        </div>
                      </div>
                      {detailModal.brandSelect === '__OTHER__' && (
                        <div>
                          <label className="block text-[12px] font-semibold mb-1.5">Nama Merk</label>
                          <input
                            type="text"
                            required
                            value={detailModal.customBrand}
                            onChange={(e) => setDetailModal({ ...detailModal, customBrand: e.target.value })}
                            className="ra-input w-full"
                          />
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-[12px] font-semibold mb-1.5">Model PLC / HMI</label>
                          <AutocompleteInput
                            value={detailModal.cpuModel}
                            onChange={(next) => setDetailModal({ ...detailModal, cpuModel: next })}
                            options={getModelOptions(
                              resolveBrand(detailModal.brandSelect, detailModal.customBrand),
                              detailModal.equipClassId
                            )}
                            className="font-mono"
                            emptyHint="Simpan ke katalog"
                          />
                        </div>
                        <div>
                          <label className="block text-[12px] font-semibold mb-1.5">Ekstensi File</label>
                          <input
                            type="text"
                            disabled={!isAdmin}
                            value={detailModal.allowedExtension}
                            onChange={(e) => setDetailModal({ ...detailModal, allowedExtension: e.target.value })}
                            placeholder={isAdmin ? '.gx3, .gxw, .exob' : 'Otomatis'}
                            className="ra-input w-full font-mono disabled:opacity-65"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[12px] font-semibold mb-1.5">Software Pemrograman</label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <AutocompleteInput
                              value={detailModal.software}
                              onChange={(next) => setDetailModal({ ...detailModal, software: next })}
                              options={getSoftwareOptions(
                                resolveBrand(detailModal.brandSelect, detailModal.customBrand),
                                detailModal.equipClassId
                              )}
                              emptyHint="Simpan ke katalog"
                            />
                          </div>
                          <div>
                            <AutocompleteInput
                              value={detailModal.softwareVer}
                              onChange={(next) => setDetailModal({ ...detailModal, softwareVer: next })}
                              options={getSoftwareVersionOptions(
                                resolveBrand(detailModal.brandSelect, detailModal.customBrand),
                                detailModal.software
                              )}
                              className="font-mono"
                              emptyHint="Versi baru"
                            />
                          </div>
                        </div>
                      </div>
                      <ConfigBlocksEditor
                        classId={detailModal.equipClassId}
                        blocks={detailModal.equipBlocks}
                        onChange={(next) => setDetailModal({ ...detailModal, equipBlocks: next })}
                      />
                    </div>
                  )}
                </div>

                <div className="px-6 py-3.5 border-t flex justify-end gap-2.5 flex-shrink-0" style={{ borderColor: 'var(--border-hairline)' }}>
                  <button type="button" onClick={() => setDetailModal(null)} className="btn-slate">
                    Tutup
                  </button>
                  {allowEdit && (
                    <button type="submit" disabled={busy} className="btn-crimson">
                      Simpan Detail
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* MODAL: CHECK-OUT */}
      {checkOutModal && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="ra-card w-full max-w-[480px] overflow-hidden">
            <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
              <h3 className="text-[18px] font-semibold" style={{ color: 'var(--crimson)' }}>Check-Out to Edit</h3>
              <button type="button" onClick={() => setCheckOutModal(null)} className="btn-outline !h-7 !w-7 !p-0 !border-transparent">✕</button>
            </div>
            <form onSubmit={handleCheckOutSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-[12px] font-semibold mb-1.5">User</label>
                <div
                  className="ra-input w-full flex items-center justify-between"
                  style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                >
                  <span>{actorLabel}</span>
                  <span className="font-mono text-[11px]">{getRoleLabel(currentUser.role)}</span>
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-semibold mb-1.5">Work Order / Tujuan Modifikasi</label>
                <textarea
                  rows={2}
                  required
                  value={checkOutModal.note}
                  onChange={(e) => setCheckOutModal({ ...checkOutModal, note: e.target.value })}
                  placeholder="WO-2026-1205 • Penyesuaian interlock sensor..."
                  className="ra-input w-full"
                />
              </div>
              <div className="pt-3 border-t flex justify-end gap-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <button type="button" onClick={() => setCheckOutModal(null)} className="btn-slate">Batal</button>
                <button type="submit" disabled={busy} className="btn-crimson">Check-Out</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CHECK-IN NEW VERSION (WITH DIRECT RESUMABLE UPLOAD TO GOOGLE DRIVE) */}
      {checkInModal && (() => {
        const eq = nodeMap.get(checkInModal.nodeId);
        const requiredExt = normalizeExtension(eq?.allowedExtension);
        const pickedExt = extractFileExtension(checkInModal.file?.name);
        const extMismatch = Boolean(
          checkInModal.file && requiredExt && pickedExt !== requiredExt
        );
        const blockedByExt = extMismatch && !checkInModal.bypassExtension;

        return (
          <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
            <div className="ra-card w-full max-w-[520px] overflow-hidden">
              <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
                <h3 className="text-[18px] font-semibold" style={{ color: 'var(--crimson)' }}>Check-In New Version</h3>
                <button type="button" disabled={checkInModal.uploading} onClick={() => setCheckInModal(null)} className="btn-outline !h-7 !w-7 !p-0 !border-transparent">✕</button>
              </div>
              <form onSubmit={handleCheckInSubmit} className="p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[12px] font-semibold mb-1.5">Versi Baru</label>
                    <input
                      type="text"
                      required
                      value={checkInModal.version}
                      onChange={(e) => setCheckInModal({ ...checkInModal, version: e.target.value })}
                      className="ra-input w-full font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold mb-1.5">User</label>
                    <div
                      className="ra-input w-full flex items-center truncate"
                      style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                    >
                      {actorLabel}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-[12px] font-semibold">
                      File Program Baru <span style={{ color: 'var(--crimson)' }}>*</span>
                    </label>
                    {requiredExt && (
                      <span className="proto-port-tag font-mono">{requiredExt}</span>
                    )}
                  </div>
                  <input
                    type="file"
                    required
                    accept={requiredExt && !checkInModal.bypassExtension ? requiredExt : undefined}
                    disabled={checkInModal.uploading}
                    onChange={(e) => setCheckInModal({ ...checkInModal, file: e.target.files?.[0] || null })}
                    className="ra-input w-full text-xs"
                  />
                  {blockedByExt && (
                    <div className="text-[11.5px] font-medium" style={{ color: 'var(--crimson)' }}>
                      Ekstensi tidak sesuai ({pickedExt || 'tanpa ekstensi'}). Harus {requiredExt}.
                    </div>
                  )}
                  <label className="inline-flex items-center gap-2 text-[12px] cursor-pointer select-none" style={{ color: 'var(--text-muted)' }}>
                    <input
                      type="checkbox"
                      disabled={checkInModal.uploading}
                      checked={checkInModal.bypassExtension}
                      onChange={(e) =>
                        setCheckInModal({ ...checkInModal, bypassExtension: e.target.checked })
                      }
                    />
                    <span>Bypass ekstensi</span>
                  </label>
                </div>

                {checkInModal.uploading && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-mono">
                      <span>Uploading...</span>
                      <span>{checkInModal.uploadPct}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--progress-track)' }}>
                      <div
                        className="h-full transition-all duration-150"
                        style={{ backgroundColor: 'var(--steel-blue)', width: `${checkInModal.uploadPct}%` }}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[12px] font-semibold mb-1.5">Catatan Perubahan</label>
                  <textarea
                    rows={3}
                    required
                    value={checkInModal.note}
                    onChange={(e) => setCheckInModal({ ...checkInModal, note: e.target.value })}
                    className="ra-input w-full"
                  />
                </div>

                <div className="pt-3 border-t flex justify-end gap-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                  <button type="button" disabled={checkInModal.uploading} onClick={() => setCheckInModal(null)} className="btn-slate">Batal</button>
                  <button
                    type="submit"
                    disabled={checkInModal.uploading || !checkInModal.file || blockedByExt}
                    className="btn-crimson disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {checkInModal.uploading ? 'Uploading...' : 'Upload & Check-In'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* MODAL: RESTORE */}
      {restoreModal && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="ra-card w-full max-w-[460px] overflow-hidden">
            <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
              <h3 className="text-[18px] font-semibold" style={{ color: 'var(--crimson)' }}>Restore Version</h3>
              <button type="button" onClick={() => setRestoreModal(null)} className="btn-outline !h-7 !w-7 !p-0 !border-transparent">✕</button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
                Kembalikan program ke snapshot versi <strong>{restoreModal.version}</strong> sebagai revisi terbaru?
              </p>
              <input
                type="text"
                value={restoreModal.reason}
                onChange={(e) => setRestoreModal({ ...restoreModal, reason: e.target.value })}
                placeholder="Alasan rollback..."
                className="ra-input w-full"
              />
              <div className="pt-3 border-t flex justify-end gap-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <button type="button" onClick={() => setRestoreModal(null)} className="btn-slate">Batal</button>
                <button type="button" disabled={busy} onClick={handleRestoreSubmit} className="btn-crimson">Restore</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: MOVE */}
      {moveModal && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="ra-card w-full max-w-[460px] overflow-hidden">
            <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
              <h3 className="text-[18px] font-semibold" style={{ color: 'var(--crimson)' }}>Move Location</h3>
              <button type="button" onClick={() => setMoveModal(null)} className="btn-outline !h-7 !w-7 !p-0 !border-transparent">✕</button>
            </div>
            <form onSubmit={handleMoveSubmit} className="p-6 space-y-4">
              <select
                value={moveModal.parentId}
                onChange={(e) => setMoveModal({ ...moveModal, parentId: e.target.value })}
                className="ra-input w-full"
              >
                <option value="">(PRN2 Plant Root)</option>
                {folderOptions
                  .filter((o) => o.id !== moveModal.nodeId && !getDescendantIds(moveModal.nodeId).includes(o.id))
                  .map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
              </select>
              <div className="pt-3 border-t flex justify-end gap-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <button type="button" onClick={() => setMoveModal(null)} className="btn-slate">Batal</button>
                <button type="submit" disabled={busy} className="btn-crimson">Pindahkan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DELETE */}
      {deleteModal && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="ra-card w-full max-w-[440px] overflow-hidden">
            <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
              <h3 className="text-[18px] font-semibold" style={{ color: 'var(--crimson)' }}>Delete Confirmation</h3>
              <button type="button" onClick={() => setDeleteModal(null)} className="btn-outline !h-7 !w-7 !p-0 !border-transparent">✕</button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
                Hapus <strong>{nodeMap.get(deleteModal.nodeId)?.name}</strong> beserta seluruh isinya?
              </p>
              <div className="pt-3 border-t flex justify-end gap-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <button type="button" onClick={() => setDeleteModal(null)} className="btn-slate">Batal</button>
                <button type="button" disabled={busy} onClick={handleDeleteConfirm} className="btn-crimson">Hapus</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CHANGE PASSWORD */}
      {passwordModal && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="ra-card w-full max-w-[420px] overflow-hidden">
            <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
              <h3 className="text-[17px] font-semibold" style={{ color: 'var(--crimson)' }}>Ganti Password</h3>
              <button type="button" onClick={() => setPasswordModal(null)} className="btn-outline !h-7 !w-7 !p-0 !border-transparent">✕</button>
            </div>
            <form onSubmit={handleChangePassword} className="p-6 space-y-4">
              <div>
                <label className="block text-[12px] font-semibold mb-1.5">Password Saat Ini</label>
                <input
                  type="password"
                  required
                  value={passwordModal.currentPassword}
                  onChange={(e) => setPasswordModal({ ...passwordModal, currentPassword: e.target.value })}
                  className="ra-input w-full"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold mb-1.5">Password Baru</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passwordModal.newPassword}
                  onChange={(e) => setPasswordModal({ ...passwordModal, newPassword: e.target.value })}
                  placeholder="Minimal 6 karakter"
                  className="ra-input w-full"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold mb-1.5">Konfirmasi Password Baru</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passwordModal.confirmPassword}
                  onChange={(e) => setPasswordModal({ ...passwordModal, confirmPassword: e.target.value })}
                  className="ra-input w-full"
                />
              </div>
              <div className="pt-3 border-t flex justify-end gap-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <button type="button" onClick={() => setPasswordModal(null)} className="btn-slate">Batal</button>
                <button type="submit" disabled={busy} className="btn-crimson">Simpan Password</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ACTION CONFIRMATION */}
      {confirmModal && (
        <div className="fixed inset-0 bg-black/60 z-[65] flex items-center justify-center p-4">
          <div className="ra-card w-full max-w-[440px] overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
              <h3 className="text-[17px] font-semibold" style={{ color: 'var(--crimson)' }}>
                {confirmModal.title}
              </h3>
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="btn-outline !h-7 !w-7 !p-0 !border-transparent"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-[13px] break-words" style={{ color: 'var(--text-primary)' }}>
                {confirmModal.message}
              </p>
              <div className="pt-3 border-t flex justify-end gap-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <button type="button" onClick={() => setConfirmModal(null)} className="btn-slate">
                  Batal
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const action = confirmModal.onConfirm;
                    setConfirmModal(null);
                    void action();
                  }}
                  className="btn-crimson"
                >
                  {confirmModal.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LIGHTBOX */}
      {lightboxImg && (
        <div
          onClick={() => setLightboxImg(null)}
          className="fixed inset-0 bg-black/85 z-[70] flex items-center justify-center p-6"
        >
          <img
            src={lightboxImg.src}
            alt={lightboxImg.caption}
            className="max-w-full max-h-[85vh] object-contain rounded-[3px] border border-white/20"
          />
        </div>
      )}

      {/* 30-MINUTE IDLE AUTO-LOGOUT GUARD */}
      <IdleSessionGuard />

      {/* TOASTS */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="ra-card prn2-toast px-4 py-2.5 shadow-lg flex items-center gap-2.5 text-[12.5px] pointer-events-auto max-w-sm"
            style={{
              borderLeft: `3px solid ${
                t.type === 'error' ? 'var(--crimson)' : t.type === 'success' ? 'var(--dot-green)' : 'var(--steel-blue)'
              }`,
            }}
          >
            <span className={`status-dot ${t.type === 'error' ? 'dot-locked' : t.type === 'success' ? 'dot-synced' : 'dot-info'}`} />
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
