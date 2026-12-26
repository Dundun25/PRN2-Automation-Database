import { and, desc, eq, gte, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '@/db';
import {
  activityLogs,
  catalogModels,
  catalogSoftwares,
  catalogSoftwareVersions,
  nodes,
  nodeVersions,
} from '@/db/schema';
import { buildTechnicalSvgUri, createSeedActivityLogs, createSeedNodes } from '@/db/seed-data';
import {
  appendBypassTag,
  assetClassRegistry,
  buildStandardProgramFileName,
  configBlockRegistry,
  enrichNodeSummaries,
  extractFileExtension,
  formatNodeLogTarget,
  formatNowWib,
  getNextVersionString,
  normalizeExtension,
  sanitizeConfigBlocks,
} from '@/lib/domain/registry';
import type {
  ActivityCategory,
  ActivityDailyStat,
  ActivityLogRecord,
  ConfigBlockInstance,
  EquipmentCatalog,
  NodeDetail,
  NodeVersionRecord,
  PanelSpec,
  SystemStatus,
  TreeNodeRecord,
} from '@/lib/domain/types';
import {
  buildDriveImageUrl,
  ensureDriveFilePublicRead,
  ensureDriveFolder,
  findDriveFolder,
  getDriveRootFolderId,
  isDriveConfigured,
  trashDriveItem,
  updateDriveFolder,
} from '@/lib/gdrive/client';

// ============================================================================
// IN-MEMORY FALLBACK STORE (used seamlessly before DATABASE_URL is configured)
// ============================================================================
declare global {
  // eslint-disable-next-line no-var
  var __prn2DemoStore:
    | {
        nodes: TreeNodeRecord[];
        logs: ActivityLogRecord[];
      }
    | undefined;
}

function getDemoStore() {
  if (!globalThis.__prn2DemoStore) {
    globalThis.__prn2DemoStore = {
      nodes: createSeedNodes(),
      logs: createSeedActivityLogs(),
    };
  }
  return globalThis.__prn2DemoStore;
}

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function getSystemStatus(): SystemStatus {
  const databaseConnected = isDatabaseConfigured();
  const driveConnected = isDriveConfigured();
  return {
    databaseConnected,
    driveConnected,
    mode: databaseConnected ? 'production' : 'demo',
  };
}

// ============================================================================
// READ OPERATIONS
// ============================================================================
export async function listAllNodes(): Promise<TreeNodeRecord[]> {
  if (!isDatabaseConfigured()) {
    return getDemoStore().nodes.map((n) => enrichNodeSummaries(n));
  }

  const db = getDb();
  const [nodeRows, verRows] = await Promise.all([
    db.select().from(nodes),
    db.select().from(nodeVersions).orderBy(desc(nodeVersions.createdAt)),
  ]);

  const versionsByNode = new Map<string, NodeVersionRecord[]>();
  for (const v of verRows) {
    const list = versionsByNode.get(v.nodeId) || [];
    list.push({
      id: v.id,
      nodeId: v.nodeId,
      version: v.version,
      fileName: v.fileName,
      sizeBytes: Number(v.sizeBytes || 0),
      sizeMB: +(Number(v.sizeBytes || 0) / (1024 * 1024)).toFixed(2),
      driveFileId: v.driveFileId,
      driveWebViewLink: v.driveWebViewLink,
      sha256: v.sha256,
      engineer: v.engineer,
      note: v.note,
      timestamp: v.timestampLabel,
      createdAt: v.createdAt.toISOString(),
    });
    versionsByNode.set(v.nodeId, list);
  }

  return nodeRows.map((row) =>
    enrichNodeSummaries({
      id: row.id,
      parentId: row.parentId,
      kind: row.kind as 'folder' | 'equipment',
      classId: row.classId,
      name: row.name,
      folderType: row.folderType ?? undefined,
      symbol: row.symbol ?? undefined,
      panelSpec: row.panelSpec ?? undefined,
      equipType: row.equipType ?? undefined,
      brand: row.brand ?? undefined,
      cpuModel: row.cpuModel ?? undefined,
      software: row.software ?? undefined,
      softwareVer: row.softwareVer ?? undefined,
      fileName: row.fileName ?? undefined,
      allowedExtension:
        row.allowedExtension ||
        (row.kind === 'equipment' ? extractFileExtension(row.fileName) || null : null),
      currentVersion: row.currentVersion ?? undefined,
      status: (row.status as 'synced' | 'checked_out') ?? 'synced',
      checkedOutBy: row.checkedOutBy,
      checkedOutTime: row.checkedOutTime,
      checkedOutNote: row.checkedOutNote,
      configBlocks: (row.configBlocks as ConfigBlockInstance[]) ?? [],
      detail: (row.detail as NodeDetail) ?? {},
      driveFolderId: row.driveFolderId,
      versions: versionsByNode.get(row.id) || [],
      updatedAt: row.updatedAt.toISOString(),
    })
  );
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ACTIVITY_LOG_RETENTION = 10000;

function getTodayWibDayKey(): string {
  const nowWib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return nowWib.toISOString().slice(0, 10);
}

function getWibDayKeyFromRecord(log: ActivityLogRecord): string | null {
  const raw = (log.timestamp || log.createdAt || '').trim();
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export async function listActivityLogs(limit = 200): Promise<ActivityLogRecord[]> {
  const safeLimit = Math.min(200, Math.max(1, limit));
  if (!isDatabaseConfigured()) {
    return getDemoStore().logs.slice(0, safeLimit);
  }
  const db = getDb();
  const rows = await db
    .select()
    .from(activityLogs)
    .orderBy(desc(activityLogs.createdAt))
    .limit(safeLimit);
  return rows.map((r) => ({
    id: r.id,
    timestamp: r.timestampLabel,
    category: r.category as ActivityCategory,
    action: r.action,
    target: r.target,
    detail: r.detail,
    engineer: r.engineer,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function queryActivityLogs(opts: {
  fromDate?: string | null;
  toDate?: string | null;
  limit?: number;
}): Promise<{ logs: ActivityLogRecord[]; totalMatched: number }> {
  const safeLimit = Math.min(200, Math.max(1, opts.limit ?? 200));
  const fromDate = opts.fromDate && ISO_DATE_RE.test(opts.fromDate) ? opts.fromDate : null;
  const toDate = opts.toDate && ISO_DATE_RE.test(opts.toDate) ? opts.toDate : null;

  if (!isDatabaseConfigured()) {
    const filtered = getDemoStore().logs.filter((log) => {
      const day = getWibDayKeyFromRecord(log);
      if (!day) return true;
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      return true;
    });
    return {
      logs: filtered.slice(0, safeLimit),
      totalMatched: filtered.length,
    };
  }

  const db = getDb();
  const conditions = [];
  if (fromDate) {
    conditions.push(gte(activityLogs.createdAt, new Date(`${fromDate}T00:00:00+07:00`)));
  }
  if (toDate) {
    conditions.push(lte(activityLogs.createdAt, new Date(`${toDate}T23:59:59.999+07:00`)));
  }
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(activityLogs)
      .where(whereClause)
      .orderBy(desc(activityLogs.createdAt))
      .limit(safeLimit),
    db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(activityLogs)
      .where(whereClause),
  ]);

  return {
    logs: rows.map((r) => ({
      id: r.id,
      timestamp: r.timestampLabel,
      category: r.category as ActivityCategory,
      action: r.action,
      target: r.target,
      detail: r.detail,
      engineer: r.engineer,
      createdAt: r.createdAt.toISOString(),
    })),
    totalMatched: countRows[0]?.cnt ?? rows.length,
  };
}

export async function getActivityDailyStats(days = 30): Promise<ActivityDailyStat[]> {
  const safeDays = Math.min(90, Math.max(7, days));
  const todayKey = getTodayWibDayKey();
  const todayUtc = new Date(`${todayKey}T00:00:00Z`);
  const dayKeys: string[] = [];
  for (let i = safeDays - 1; i >= 0; i -= 1) {
    const d = new Date(todayUtc.getTime() - i * 86400000);
    dayKeys.push(d.toISOString().slice(0, 10));
  }

  const map = new Map<string, ActivityDailyStat>();
  for (const day of dayKeys) {
    map.set(day, { day, total: 0, version: 0, download: 0, explorer: 0 });
  }

  const startKey = dayKeys[0];

  if (!isDatabaseConfigured()) {
    for (const log of getDemoStore().logs) {
      const key = getWibDayKeyFromRecord(log);
      if (!key || key < startKey) continue;
      const bucket = map.get(key);
      if (!bucket) continue;
      bucket.total += 1;
      if (log.category === 'VERSION') bucket.version += 1;
      else if (log.category === 'DOWNLOAD') bucket.download += 1;
      else bucket.explorer += 1;
    }
    return dayKeys.map((k) => map.get(k)!);
  }

  const db = getDb();
  const startUtc = new Date(`${startKey}T00:00:00+07:00`);
  const dayExpr = sql<string>`to_char(${activityLogs.createdAt} AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')`;

  const rows = await db
    .select({
      day: dayExpr,
      category: activityLogs.category,
      cnt: sql<number>`count(*)::int`,
    })
    .from(activityLogs)
    .where(gte(activityLogs.createdAt, startUtc))
    .groupBy(dayExpr, activityLogs.category);

  for (const r of rows) {
    const bucket = map.get(r.day);
    if (!bucket) continue;
    const n = Number(r.cnt) || 0;
    bucket.total += n;
    if (r.category === 'VERSION') bucket.version += n;
    else if (r.category === 'DOWNLOAD') bucket.download += n;
    else bucket.explorer += n;
  }

  return dayKeys.map((k) => map.get(k)!);
}

// ============================================================================
// SELF-GROWING BRAND CATALOG (Models, Software, Versions)
// ============================================================================
export async function recordEquipmentCatalog(input: {
  brand?: string | null;
  equipType?: string | null;
  cpuModel?: string | null;
  software?: string | null;
  softwareVer?: string | null;
}): Promise<void> {
  if (!isDatabaseConfigured()) return;

  const brand = (input.brand || '').trim();
  const equipType = (input.equipType || 'PLC').trim() || 'PLC';
  const cpuModel = (input.cpuModel || '').trim();
  const software = (input.software || '').trim();
  const softwareVer = (input.softwareVer || '').trim();
  if (!brand) return;

  const db = getDb();
  const now = new Date();

  try {
    if (cpuModel) {
      await db
        .insert(catalogModels)
        .values({
          id: genId('cmod'),
          brand,
          equipType,
          modelName: cpuModel,
          usageCount: 1,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [catalogModels.brand, catalogModels.equipType, catalogModels.modelName],
          set: {
            usageCount: sql`${catalogModels.usageCount} + 1`,
            updatedAt: now,
          },
        });
    }

    if (software) {
      await db
        .insert(catalogSoftwares)
        .values({
          id: genId('csw'),
          brand,
          equipType,
          softwareName: software,
          usageCount: 1,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [catalogSoftwares.brand, catalogSoftwares.equipType, catalogSoftwares.softwareName],
          set: {
            usageCount: sql`${catalogSoftwares.usageCount} + 1`,
            updatedAt: now,
          },
        });
    }

    if (software && softwareVer) {
      await db
        .insert(catalogSoftwareVersions)
        .values({
          id: genId('cver'),
          brand,
          softwareName: software,
          version: softwareVer,
          usageCount: 1,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            catalogSoftwareVersions.brand,
            catalogSoftwareVersions.softwareName,
            catalogSoftwareVersions.version,
          ],
          set: {
            usageCount: sql`${catalogSoftwareVersions.usageCount} + 1`,
            updatedAt: now,
          },
        });
    }
  } catch (err) {
    // Non-fatal: never block equipment creation/update if catalog table isn't migrated yet
    console.warn('recordEquipmentCatalog skipped:', err);
  }
}

export async function getEquipmentCatalog(
  existingNodes?: TreeNodeRecord[]
): Promise<EquipmentCatalog> {
  const modelMap = new Map<string, { brand: string; equipType: string; modelName: string; usageCount: number }>();
  const swMap = new Map<string, { brand: string; equipType: string; softwareName: string; usageCount: number }>();
  const verMap = new Map<string, { brand: string; softwareName: string; version: string; usageCount: number }>();

  const upsertModel = (brand: string, equipType: string, modelName: string, usageCount: number) => {
    const b = brand.trim();
    const t = (equipType || 'PLC').trim();
    const m = modelName.trim();
    if (!b || !m) return;
    const key = `${b.toLowerCase()}|${t.toLowerCase()}|${m.toLowerCase()}`;
    const prev = modelMap.get(key);
    if (!prev) modelMap.set(key, { brand: b, equipType: t, modelName: m, usageCount });
    else prev.usageCount = Math.max(prev.usageCount, usageCount);
  };

  const upsertSw = (brand: string, equipType: string, softwareName: string, usageCount: number) => {
    const b = brand.trim();
    const t = (equipType || 'PLC').trim();
    const s = softwareName.trim();
    if (!b || !s) return;
    const key = `${b.toLowerCase()}|${t.toLowerCase()}|${s.toLowerCase()}`;
    const prev = swMap.get(key);
    if (!prev) swMap.set(key, { brand: b, equipType: t, softwareName: s, usageCount });
    else prev.usageCount = Math.max(prev.usageCount, usageCount);
  };

  const upsertVer = (brand: string, softwareName: string, version: string, usageCount: number) => {
    const b = brand.trim();
    const s = softwareName.trim();
    const v = version.trim();
    if (!b || !s || !v) return;
    const key = `${b.toLowerCase()}|${s.toLowerCase()}|${v.toLowerCase()}`;
    const prev = verMap.get(key);
    if (!prev) verMap.set(key, { brand: b, softwareName: s, version: v, usageCount });
    else prev.usageCount = Math.max(prev.usageCount, usageCount);
  };

  // 1. Read persisted catalog tables from Neon Postgres when connected
  if (isDatabaseConfigured()) {
    try {
      const db = getDb();
      const [mRows, sRows, vRows] = await Promise.all([
        db.select().from(catalogModels).orderBy(desc(catalogModels.usageCount)),
        db.select().from(catalogSoftwares).orderBy(desc(catalogSoftwares.usageCount)),
        db.select().from(catalogSoftwareVersions).orderBy(desc(catalogSoftwareVersions.usageCount)),
      ]);
      for (const r of mRows) upsertModel(r.brand, r.equipType, r.modelName, r.usageCount);
      for (const r of sRows) upsertSw(r.brand, r.equipType, r.softwareName, r.usageCount);
      for (const r of vRows) upsertVer(r.brand, r.softwareName, r.version, r.usageCount);
    } catch (err) {
      console.warn('getEquipmentCatalog DB read fallback:', err);
    }
  }

  // 2. Always merge live equipment nodes so existing & seeded entries are immediately suggested
  const nodeList = existingNodes ?? (await listAllNodes());
  for (const n of nodeList) {
    if (n.kind !== 'equipment') continue;
    const brand = (n.brand || '').trim();
    const equipType = (n.equipType || n.classId || 'PLC').trim();
    if (!brand) continue;
    if (n.cpuModel) upsertModel(brand, equipType, n.cpuModel, 1);
    if (n.software) upsertSw(brand, equipType, n.software, 1);
    if (n.software && n.softwareVer) upsertVer(brand, n.software, n.softwareVer, 1);
  }

  const byPopThenAlpha = <T extends { usageCount: number }>(
    arr: T[],
    labelFn: (item: T) => string
  ) =>
    arr.sort(
      (a, b) =>
        b.usageCount - a.usageCount ||
        labelFn(a).localeCompare(labelFn(b), 'id', { sensitivity: 'base' })
    );

  return {
    models: byPopThenAlpha(Array.from(modelMap.values()), (x) => x.modelName),
    softwares: byPopThenAlpha(Array.from(swMap.values()), (x) => x.softwareName),
    softwareVersions: byPopThenAlpha(Array.from(verMap.values()), (x) => x.version),
  };
}

export async function recordActivityLog(
  category: ActivityCategory,
  action: string,
  target: string,
  detail: string,
  engineer = 'Syahdan Hanif (Shift 1)'
): Promise<ActivityLogRecord> {
  const entry: ActivityLogRecord = {
    id: genId('log'),
    timestamp: formatNowWib(),
    category,
    action,
    target,
    detail,
    engineer,
    createdAt: new Date().toISOString(),
  };

  if (!isDatabaseConfigured()) {
    const store = getDemoStore();
    store.logs.unshift(entry);
    if (store.logs.length > MAX_ACTIVITY_LOG_RETENTION) {
      store.logs.length = MAX_ACTIVITY_LOG_RETENTION;
    }
    return entry;
  }

  const db = getDb();
  await db.insert(activityLogs).values({
    id: entry.id,
    category: entry.category,
    action: entry.action,
    target: entry.target,
    detail: entry.detail,
    engineer: entry.engineer,
    timestampLabel: entry.timestamp,
  });

  // Periodic lightweight retention cap at 10,000 rows (~5 MB max on Neon)
  if (Math.random() < 0.05) {
    try {
      await db.execute(sql`
        DELETE FROM activity_logs
        WHERE id IN (
          SELECT id FROM activity_logs
          ORDER BY created_at DESC
          OFFSET ${MAX_ACTIVITY_LOG_RETENTION}
        )
      `);
    } catch {
      // Non-fatal cleanup
    }
  }
  return entry;
}

// ============================================================================
// GOOGLE DRIVE FOLDER PATH SYNCHRONIZATION
// ============================================================================
export const NODE_CONFIG_FOLDER_NAME = '.config';

export async function ensureNodeDriveFolder(nodeId: string): Promise<string | null> {
  if (!isDriveConfigured()) return null;

  const all = await listAllNodes();
  const byId = new Map(all.map((n) => [n.id, n]));
  const target = byId.get(nodeId);
  if (!target) return null;

  // Build chain from root down to target
  const chain: TreeNodeRecord[] = [];
  let cur: TreeNodeRecord | undefined = target;
  while (cur) {
    chain.unshift(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }

  let parentDriveId = getDriveRootFolderId();
  for (const item of chain) {
    if (item.driveFolderId) {
      parentDriveId = item.driveFolderId;
      continue;
    }
    const createdDriveId = await ensureDriveFolder(item.name, parentDriveId);
    parentDriveId = createdDriveId;

    // Ensure hidden .config subfolder inside every folder, sub-item, and equipment
    // (never stored in Neon `nodes`, so it stays hidden in Plant Explorer UI)
    try {
      await ensureDriveFolder(NODE_CONFIG_FOLDER_NAME, createdDriveId);
    } catch (err) {
      console.warn(`Could not pre-create ${NODE_CONFIG_FOLDER_NAME} for "${item.name}":`, err);
    }

    // Persist driveFolderId back to DB / Demo store
    if (!isDatabaseConfigured()) {
      const storeNode = getDemoStore().nodes.find((n) => n.id === item.id);
      if (storeNode) storeNode.driveFolderId = createdDriveId;
    } else {
      await getDb()
        .update(nodes)
        .set({ driveFolderId: createdDriveId, updatedAt: new Date() })
        .where(eq(nodes.id, item.id));
    }
  }

  return parentDriveId;
}

/**
 * Ensures the hidden `.config` subfolder exists inside a node's Google Drive folder
 * (works for any folder item, sub-item, or equipment — including existing nodes).
 */
export async function ensureNodeConfigDriveFolder(nodeId: string): Promise<string | null> {
  if (!isDriveConfigured()) return null;
  const nodeFolderId = await ensureNodeDriveFolder(nodeId);
  if (!nodeFolderId) return null;
  return ensureDriveFolder(NODE_CONFIG_FOLDER_NAME, nodeFolderId);
}

// ============================================================================
// CREATE / UPDATE / DELETE NODES
// ============================================================================
export interface CreateNodeInput {
  kind: 'folder' | 'equipment';
  parentId: string | null;
  name: string;
  // Folder fields
  folderType?: string;
  symbol?: string;
  // Equipment fields
  classId?: string;
  brand?: string;
  cpuModel?: string;
  software?: string;
  softwareVer?: string;
  fileName?: string;
  allowedExtension?: string | null;
  configBlocks?: ConfigBlockInstance[];
  engineer?: string;
}

export async function createNode(input: CreateNodeInput): Promise<TreeNodeRecord> {
  const nowStr = formatNowWib();
  const engineer = input.engineer || 'Syahdan Hanif (Shift 1)';

  let record: TreeNodeRecord;
  if (input.kind === 'folder') {
    const folderType = (input.folderType || 'Item').trim();
    const symbol = input.symbol || 'folder';
    const isPanel = symbol === 'panel' || folderType.toLowerCase().includes('panel');
    record = {
      id: genId('fld'),
      parentId: input.parentId || null,
      kind: 'folder',
      classId: isPanel ? 'Panel' : folderType,
      name: input.name.trim(),
      folderType,
      symbol,
      panelSpec: isPanel
        ? {
            panelCode: input.name.trim().split(' ')[0] || input.name.trim(),
            panelCategory: 'Control Panel',
            enclosureSpec: '',
            safetyDrawing: '',
            powerSource: '380VAC 3P+N+PE 50Hz',
            incomingBreaker: '',
            controlVoltage: '24VDC',
            networkSwitch: '',
            keyPic: '',
          }
        : null,
      configBlocks: [],
      driveFolderId: null,
      detail: {
        image: buildTechnicalSvgUri(
          isPanel ? 'panel' : 'floorplan',
          input.name.trim().toUpperCase(),
          `${folderType.toUpperCase()} — PRN2`
        ),
        location: '',
        description: '',
        customNote: '',
        updatedAt: nowStr,
      },
    };
  } else {
    const classId = input.classId || 'PLC';
    const cls = assetClassRegistry.get(classId);
    const brand = (input.brand || '').trim() || cls.defaultBrand;
    const cpuModel = (input.cpuModel || '').trim();
    const allExisting = await listAllNodes();
    const parentNode = input.parentId ? allExisting.find((n) => n.id === input.parentId) : null;
    const detectedExt =
      normalizeExtension(input.allowedExtension) ||
      extractFileExtension(input.fileName) ||
      null;
    const fileName = buildStandardProgramFileName({
      parentName: parentNode?.name,
      equipmentName: input.name.trim(),
      version: 'v1.0',
      extension: detectedExt,
    });
    const cleanedBlocks = sanitizeConfigBlocks(input.configBlocks || []);
    const nodeId = genId('eq');

    record = enrichNodeSummaries({
      id: nodeId,
      parentId: input.parentId || null,
      kind: 'equipment',
      classId: cls.id,
      equipType: cls.id,
      name: input.name.trim(),
      brand,
      cpuModel,
      software: (input.software || '').trim(),
      softwareVer: (input.softwareVer || '').trim(),
      fileName,
      allowedExtension: detectedExt,
      currentVersion: 'v1.0',
      status: 'synced',
      checkedOutBy: null,
      checkedOutTime: null,
      checkedOutNote: null,
      configBlocks: cleanedBlocks,
      driveFolderId: null,
      detail: {
        image: buildTechnicalSvgUri('panel', input.name.trim().toUpperCase(), `${brand} ${cpuModel}`.trim()),
        location: '',
        description: '',
        customNote: '',
        updatedAt: nowStr,
      },
      versions: [
        {
          id: genId('ver'),
          nodeId,
          version: 'v1.0',
          fileName,
          sizeBytes: 0,
          sizeMB: 0,
          driveFileId: null,
          driveWebViewLink: null,
          sha256: null,
          engineer,
          note: 'Initial baseline registration in PRN2 Automation Database.',
          timestamp: nowStr,
          createdAt: new Date().toISOString(),
        },
      ],
    });
  }

  if (!isDatabaseConfigured()) {
    getDemoStore().nodes.push(record);
  } else {
    const db = getDb();
    await db.insert(nodes).values({
      id: record.id,
      parentId: record.parentId,
      kind: record.kind,
      classId: record.classId,
      name: record.name,
      folderType: record.folderType ?? null,
      symbol: record.symbol ?? null,
      panelSpec: record.panelSpec ?? null,
      equipType: record.equipType ?? null,
      brand: record.brand ?? null,
      cpuModel: record.cpuModel ?? null,
      software: record.software ?? null,
      softwareVer: record.softwareVer ?? null,
      fileName: record.fileName ?? null,
      allowedExtension: record.allowedExtension ?? null,
      currentVersion: record.currentVersion ?? null,
      status: record.status ?? 'synced',
      primaryIp: record.ip && record.ip !== '-' ? record.ip : null,
      configBlocks: record.configBlocks,
      detail: record.detail,
      driveFolderId: null,
    });

    if (record.versions && record.versions.length > 0) {
      const v0 = record.versions[0];
      await db.insert(nodeVersions).values({
        id: v0.id,
        nodeId: record.id,
        version: v0.version,
        fileName: v0.fileName,
        sizeBytes: v0.sizeBytes,
        driveFileId: null,
        driveWebViewLink: null,
        sha256: null,
        engineer: v0.engineer,
        note: v0.note,
        timestampLabel: v0.timestamp,
      });
    }
  }

  // Self-growing brand catalog: learn model, software & version automatically
  if (record.kind === 'equipment') {
    await recordEquipmentCatalog({
      brand: record.brand,
      equipType: record.equipType,
      cpuModel: record.cpuModel,
      software: record.software,
      softwareVer: record.softwareVer,
    });
  }

  // Mirror folder in Google Drive if configured (non-blocking error handling)
  if (isDriveConfigured()) {
    try {
      record.driveFolderId = await ensureNodeDriveFolder(record.id);
    } catch (err) {
      console.error('Drive folder sync failed on createNode:', err);
    }
  }

  const logParentName =
    record.kind === 'equipment' && record.parentId
      ? (await listAllNodes()).find((n) => n.id === record.parentId)?.name ?? null
      : null;

  await recordActivityLog(
    'EXPLORER',
    record.kind === 'folder' ? 'Create Item' : 'Add Equipment',
    formatNodeLogTarget(record, logParentName),
    record.kind === 'folder'
      ? `Menambahkan ${record.folderType} baru ke Plant Explorer.`
      : `Menambahkan ${record.equipType} ${record.model} (${record.fileName}).`,
    engineer
  );

  return record;
}

export interface UpdateNodeInput {
  name?: string;
  parentId?: string | null;
  folderType?: string;
  symbol?: string;
  panelSpec?: PanelSpec | null;
  classId?: string;
  brand?: string;
  cpuModel?: string;
  software?: string;
  softwareVer?: string;
  fileName?: string;
  allowedExtension?: string | null;
  configBlocks?: ConfigBlockInstance[];
  detail?: NodeDetail;
  engineer?: string;
}

export async function updateNode(
  nodeId: string,
  patch: UpdateNodeInput
): Promise<TreeNodeRecord | null> {
  const all = await listAllNodes();
  const existing = all.find((n) => n.id === nodeId);
  if (!existing) return null;

  const prevName = existing.name;
  const prevParentId = existing.parentId;
  const cleanedBlocks =
    patch.configBlocks !== undefined ? sanitizeConfigBlocks(patch.configBlocks) : existing.configBlocks;

  const nextAllowedExt =
    patch.allowedExtension !== undefined
      ? normalizeExtension(patch.allowedExtension) || null
      : existing.allowedExtension ?? null;

  const nextName = patch.name !== undefined ? patch.name.trim() : existing.name;
  const nextFolderType =
    patch.folderType !== undefined ? patch.folderType.trim() : existing.folderType;
  const nextSymbol = patch.symbol !== undefined ? patch.symbol : existing.symbol;

  let nextClassId = patch.classId !== undefined ? patch.classId : existing.classId;
  let nextPanelSpec = patch.panelSpec !== undefined ? patch.panelSpec : existing.panelSpec;
  if (
    existing.kind === 'folder' &&
    (patch.folderType !== undefined || patch.symbol !== undefined) &&
    patch.panelSpec === undefined
  ) {
    const nextIsPanel =
      nextSymbol === 'panel' || (nextFolderType || '').toLowerCase().includes('panel');
    nextClassId = nextIsPanel ? 'Panel' : nextFolderType || 'Item';
    nextPanelSpec = nextIsPanel
      ? existing.panelSpec || {
          panelCode: nextName.split(' ')[0] || nextName,
          panelCategory: 'Control Panel',
          enclosureSpec: '',
          safetyDrawing: '',
          powerSource: '380VAC 3P+N+PE 50Hz',
          incomingBreaker: '',
          controlVoltage: '24VDC',
          networkSwitch: '',
          keyPic: '',
        }
      : null;
  }

  const updated: TreeNodeRecord = enrichNodeSummaries({
    ...existing,
    name: nextName,
    parentId: patch.parentId !== undefined ? patch.parentId : existing.parentId,
    folderType: nextFolderType,
    symbol: nextSymbol,
    panelSpec: nextPanelSpec,
    classId: nextClassId,
    equipType: patch.classId !== undefined ? patch.classId : existing.equipType,
    brand: patch.brand !== undefined ? patch.brand.trim() : existing.brand,
    cpuModel: patch.cpuModel !== undefined ? patch.cpuModel.trim() : existing.cpuModel,
    software: patch.software !== undefined ? patch.software.trim() : existing.software,
    softwareVer: patch.softwareVer !== undefined ? patch.softwareVer.trim() : existing.softwareVer,
    fileName: patch.fileName !== undefined ? patch.fileName.trim() || existing.fileName : existing.fileName,
    allowedExtension: nextAllowedExt,
    configBlocks: cleanedBlocks,
    detail:
      patch.detail !== undefined
        ? {
            ...existing.detail,
            ...patch.detail,
            image: patch.detail.imageDriveFileId
              ? buildDriveImageUrl(patch.detail.imageDriveFileId)
              : patch.detail.image !== undefined
                ? patch.detail.image
                : existing.detail?.image,
            imageDriveFileId:
              patch.detail.imageDriveFileId !== undefined
                ? patch.detail.imageDriveFileId
                : patch.detail.image === ''
                  ? null
                  : (existing.detail?.imageDriveFileId ?? null),
            updatedAt: formatNowWib(),
          }
        : existing.detail,
  });

  // Sync Google Drive `.config` photo permission & clean up replaced/deleted Drive photo
  if (patch.detail !== undefined && isDriveConfigured()) {
    const prevImageDriveId = existing.detail?.imageDriveFileId || null;
    const nextImageDriveId = updated.detail?.imageDriveFileId || null;
    if (nextImageDriveId && nextImageDriveId !== prevImageDriveId) {
      try {
        await ensureDriveFilePublicRead(nextImageDriveId);
      } catch (err) {
        console.warn('Could not set public-link permission on .config photo:', err);
      }
    }
    if (prevImageDriveId && prevImageDriveId !== nextImageDriveId) {
      try {
        await trashDriveItem(prevImageDriveId);
      } catch (err) {
        console.warn('Could not trash previous .config photo:', err);
      }
    }
  }

  if (!isDatabaseConfigured()) {
    const store = getDemoStore();
    const idx = store.nodes.findIndex((n) => n.id === nodeId);
    if (idx !== -1) store.nodes[idx] = updated;
  } else {
    await getDb()
      .update(nodes)
      .set({
        name: updated.name,
        parentId: updated.parentId,
        folderType: updated.folderType ?? null,
        symbol: updated.symbol ?? null,
        panelSpec: updated.panelSpec ?? null,
        classId: updated.classId,
        equipType: updated.equipType ?? null,
        brand: updated.brand ?? null,
        cpuModel: updated.cpuModel ?? null,
        software: updated.software ?? null,
        softwareVer: updated.softwareVer ?? null,
        fileName: updated.fileName ?? null,
        allowedExtension: updated.allowedExtension ?? null,
        primaryIp: updated.ip && updated.ip !== '-' ? updated.ip : null,
        configBlocks: updated.configBlocks,
        detail: updated.detail,
        updatedAt: new Date(),
      })
      .where(eq(nodes.id, nodeId));
  }

  // Self-growing brand catalog: learn updated model, software & version automatically
  if (updated.kind === 'equipment') {
    await recordEquipmentCatalog({
      brand: updated.brand,
      equipType: updated.equipType,
      cpuModel: updated.cpuModel,
      software: updated.software,
      softwareVer: updated.softwareVer,
    });
  }

  // Keep Google Drive folder name/location synced if Drive is active
  if (isDriveConfigured() && existing.driveFolderId) {
    try {
      const nameChanged = updated.name !== prevName;
      const parentChanged = updated.parentId !== prevParentId;
      if (nameChanged || parentChanged) {
        const oldParentDriveId = prevParentId
          ? all.find((n) => n.id === prevParentId)?.driveFolderId || getDriveRootFolderId()
          : getDriveRootFolderId();
        const newParentDriveId = updated.parentId
          ? (await ensureNodeDriveFolder(updated.parentId)) || getDriveRootFolderId()
          : getDriveRootFolderId();
        await updateDriveFolder(existing.driveFolderId, {
          name: nameChanged ? updated.name : undefined,
          oldParentId: parentChanged ? oldParentDriveId : undefined,
          newParentId: parentChanged ? newParentDriveId : undefined,
        });
      }
    } catch (err) {
      console.error('Drive folder update sync failed:', err);
    }
  }

  const actionLabel =
    patch.parentId !== undefined && patch.parentId !== prevParentId && !patch.detail
      ? 'Move Location'
      : patch.detail
        ? 'Update Detail'
        : updated.kind === 'folder'
          ? 'Edit Item'
          : 'Edit Equipment';

  const updatedParentName = updated.parentId
    ? all.find((n) => n.id === updated.parentId)?.name ?? null
    : null;
  const logTarget = formatNodeLogTarget(updated, updatedParentName);

  await recordActivityLog(
    'EXPLORER',
    actionLabel,
    logTarget,
    `Memperbarui ${logTarget}${updated.kind === 'equipment' ? ` (${updated.configBlocks.length} konfigurasi)` : ''}.`,
    patch.engineer
  );

  return updated;
}

export async function deleteNodeCascade(
  nodeId: string,
  engineer = 'Syahdan Hanif (Shift 1)'
): Promise<{ deletedCount: number; targetName: string } | null> {
  const all = await listAllNodes();
  const byId = new Map(all.map((n) => [n.id, n]));
  const target = byId.get(nodeId);
  if (!target) return null;

  const idsToRemove = new Set<string>([nodeId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of all) {
      if (n.parentId && idsToRemove.has(n.parentId) && !idsToRemove.has(n.id)) {
        idsToRemove.add(n.id);
        changed = true;
      }
    }
  }

  // Synchronize deletion with Google Drive (moves folder & all nested program files to Drive Trash)
  if (isDriveConfigured()) {
    try {
      let targetDriveFolderId = target.driveFolderId || null;

      // Fallback lookup by folder path in case target was created before driveFolderId was persisted
      if (!targetDriveFolderId) {
        const chain: TreeNodeRecord[] = [];
        let cur: TreeNodeRecord | undefined = target;
        while (cur) {
          chain.unshift(cur);
          cur = cur.parentId ? byId.get(cur.parentId) : undefined;
        }
        let parentDriveId: string | null = getDriveRootFolderId();
        for (const item of chain) {
          if (item.driveFolderId) {
            parentDriveId = item.driveFolderId;
          } else if (parentDriveId) {
            parentDriveId = await findDriveFolder(item.name, parentDriveId);
          }
        }
        targetDriveFolderId = parentDriveId;
      }

      if (targetDriveFolderId) {
        // Trashing the target folder removes it and every nested subfolder/file in Drive
        await trashDriveItem(targetDriveFolderId);
      } else {
        // If target folder itself wasn't in Drive, clean up any descendant folders/files that were
        const trashedIds = new Set<string>();
        for (const id of idsToRemove) {
          const item = byId.get(id);
          if (!item) continue;
          if (item.driveFolderId && !trashedIds.has(item.driveFolderId)) {
            await trashDriveItem(item.driveFolderId);
            trashedIds.add(item.driveFolderId);
          } else if (item.versions && item.versions.length > 0) {
            for (const v of item.versions) {
              if (v.driveFileId && !trashedIds.has(v.driveFileId)) {
                await trashDriveItem(v.driveFileId);
                trashedIds.add(v.driveFileId);
              }
            }
          }
        }
      }
    } catch (err) {
      console.error('Drive folder delete sync failed:', err);
    }
  }

  const idList = Array.from(idsToRemove);
  if (!isDatabaseConfigured()) {
    const store = getDemoStore();
    store.nodes = store.nodes.filter((n) => !idsToRemove.has(n.id));
  } else {
    await getDb().delete(nodes).where(inArray(nodes.id, idList));
  }

  const targetParentName = target.parentId ? byId.get(target.parentId)?.name ?? null : null;
  const deleteTargetLabel = formatNodeLogTarget(target, targetParentName);

  await recordActivityLog(
    'EXPLORER',
    'Delete Item',
    deleteTargetLabel,
    `Menghapus ${deleteTargetLabel} (${idList.length} node total).`,
    engineer
  );

  return { deletedCount: idList.length, targetName: target.name };
}

// ============================================================================
// VERSION CONTROL: CHECK-OUT, CANCEL CHECK-OUT, CHECK-IN, RESTORE
// ============================================================================
export class ConflictError extends Error {
  statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

export async function checkOutEquipment(
  nodeId: string,
  engineer: string,
  note: string
): Promise<TreeNodeRecord | null> {
  const nowStr = formatNowWib();

  if (!isDatabaseConfigured()) {
    const storeNodes = getDemoStore().nodes;
    const storeNode = storeNodes.find((n) => n.id === nodeId && n.kind === 'equipment');
    if (!storeNode) return null;
    if (storeNode.status === 'checked_out') {
      throw new ConflictError(
        `Equipment sudah di-Check-Out oleh ${storeNode.checkedOutBy || 'user lain'}${storeNode.checkedOutTime ? ` (${storeNode.checkedOutTime})` : ''}.`
      );
    }
    storeNode.status = 'checked_out';
    storeNode.checkedOutBy = engineer;
    storeNode.checkedOutTime = nowStr;
    storeNode.checkedOutNote = note;
    const demoParentName = storeNode.parentId
      ? storeNodes.find((n) => n.id === storeNode.parentId)?.name ?? null
      : null;
    await recordActivityLog(
      'VERSION',
      'Check-Out Lock',
      formatNodeLogTarget(storeNode, demoParentName),
      `Dikunci untuk edit — ${note}`,
      engineer
    );
    return enrichNodeSummaries({ ...storeNode });
  }

  const db = getDb();
  // Atomic row-level lock: succeeds ONLY if the row is NOT already checked_out.
  const locked = await db
    .update(nodes)
    .set({
      status: 'checked_out',
      checkedOutBy: engineer,
      checkedOutTime: nowStr,
      checkedOutNote: note,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(nodes.id, nodeId),
        eq(nodes.kind, 'equipment'),
        or(isNull(nodes.status), ne(nodes.status, 'checked_out'))
      )
    )
    .returning({ id: nodes.id, name: nodes.name, parentId: nodes.parentId });

  if (locked.length === 0) {
    // Either node does not exist, or another user already checked it out!
    const current = await db
      .select({
        id: nodes.id,
        status: nodes.status,
        checkedOutBy: nodes.checkedOutBy,
        checkedOutTime: nodes.checkedOutTime,
      })
      .from(nodes)
      .where(eq(nodes.id, nodeId))
      .limit(1);

    if (current.length === 0) return null;
    if (current[0].status === 'checked_out') {
      throw new ConflictError(
        `Equipment sudah di-Check-Out oleh ${current[0].checkedOutBy || 'user lain'}${current[0].checkedOutTime ? ` (${current[0].checkedOutTime})` : ''}.`
      );
    }
    return null;
  }

  const all = await listAllNodes();
  const lockedNode = all.find((n) => n.id === nodeId) || null;
  const lockedParentName = locked[0].parentId
    ? all.find((n) => n.id === locked[0].parentId)?.name ?? null
    : null;
  await recordActivityLog(
    'VERSION',
    'Check-Out Lock',
    formatNodeLogTarget({ kind: 'equipment', name: locked[0].name }, lockedParentName),
    `Dikunci untuk edit — ${note}`,
    engineer
  );
  return lockedNode;
}

export async function cancelCheckOutEquipment(
  nodeId: string,
  engineer = 'Syahdan Hanif (Shift 1)'
): Promise<TreeNodeRecord | null> {
  const all = await listAllNodes();
  const eqNode = all.find((n) => n.id === nodeId && n.kind === 'equipment');
  if (!eqNode) return null;
  if (eqNode.status !== 'checked_out') {
    throw new ConflictError('Equipment sudah tidak dalam status Check-Out.');
  }

  const prevEng = eqNode.checkedOutBy || '-';
  eqNode.status = 'synced';
  eqNode.checkedOutBy = null;
  eqNode.checkedOutTime = null;
  eqNode.checkedOutNote = null;

  if (!isDatabaseConfigured()) {
    const storeNode = getDemoStore().nodes.find((n) => n.id === nodeId);
    if (storeNode) Object.assign(storeNode, eqNode);
  } else {
    const unlocked = await getDb()
      .update(nodes)
      .set({
        status: 'synced',
        checkedOutBy: null,
        checkedOutTime: null,
        checkedOutNote: null,
        updatedAt: new Date(),
      })
      .where(and(eq(nodes.id, nodeId), eq(nodes.status, 'checked_out')))
      .returning({ id: nodes.id });

    if (unlocked.length === 0) {
      throw new ConflictError('Equipment sudah tidak dalam status Check-Out.');
    }
  }

  const cancelParentName = eqNode.parentId
    ? all.find((n) => n.id === eqNode.parentId)?.name ?? null
    : null;
  await recordActivityLog(
    'VERSION',
    'Cancel Check-Out',
    formatNodeLogTarget(eqNode, cancelParentName),
    `Lock dibatalkan (sebelumnya dikunci oleh ${prevEng}).`,
    engineer
  );
  return eqNode;
}

export interface AttachInitialFileInput {
  fileName: string;
  sizeBytes: number;
  driveFileId: string | null;
  driveWebViewLink: string | null;
  sha256: string | null;
  engineer?: string;
}

export async function attachInitialVersionFile(
  nodeId: string,
  input: AttachInitialFileInput
): Promise<TreeNodeRecord | null> {
  const all = await listAllNodes();
  const eqNode = all.find((n) => n.id === nodeId && n.kind === 'equipment');
  if (!eqNode) return null;

  const parentNode = eqNode.parentId ? all.find((n) => n.id === eqNode.parentId) : null;
  const uploadedExt = extractFileExtension(input.fileName);
  const resolvedAllowedExt = normalizeExtension(eqNode.allowedExtension) || uploadedExt || null;
  const finalFileName = buildStandardProgramFileName({
    parentName: parentNode?.name,
    equipmentName: eqNode.name,
    version: eqNode.currentVersion || 'v1.0',
    extension: uploadedExt || resolvedAllowedExt,
  });
  const sizeBytes = Math.max(0, Number(input.sizeBytes || 0));
  const targetVer = eqNode.versions?.[0];

  eqNode.fileName = finalFileName;
  eqNode.allowedExtension = resolvedAllowedExt;
  if (targetVer) {
    targetVer.fileName = finalFileName;
    targetVer.sizeBytes = sizeBytes;
    targetVer.sizeMB = +(sizeBytes / (1024 * 1024)).toFixed(2);
    targetVer.driveFileId = input.driveFileId;
    targetVer.driveWebViewLink = input.driveWebViewLink;
    targetVer.sha256 = input.sha256;
    targetVer.note = 'Initial program push (v1.0) uploaded to repository.';
  }

  if (!isDatabaseConfigured()) {
    const storeNode = getDemoStore().nodes.find((n) => n.id === nodeId);
    if (storeNode) {
      storeNode.fileName = finalFileName;
      storeNode.allowedExtension = resolvedAllowedExt;
      if (storeNode.versions?.[0] && targetVer) {
        Object.assign(storeNode.versions[0], targetVer);
      }
    }
  } else {
    const db = getDb();
    await db
      .update(nodes)
      .set({
        fileName: finalFileName,
        allowedExtension: resolvedAllowedExt,
        updatedAt: new Date(),
      })
      .where(eq(nodes.id, nodeId));

    if (targetVer) {
      await db
        .update(nodeVersions)
        .set({
          fileName: finalFileName,
          sizeBytes,
          driveFileId: input.driveFileId,
          driveWebViewLink: input.driveWebViewLink,
          sha256: input.sha256,
          note: 'Initial program push (v1.0) uploaded to repository.',
        })
        .where(eq(nodeVersions.id, targetVer.id));
    }
  }

  await recordActivityLog(
    'VERSION',
    'Initial Push v1.0',
    formatNodeLogTarget(eqNode, parentNode?.name),
    `Upload program awal ${finalFileName} (${(sizeBytes / (1024 * 1024)).toFixed(2)} MB).`,
    input.engineer || 'Syahdan Hanif (Shift 1)'
  );

  return eqNode;
}

export interface CheckInVersionInput {
  version: string;
  fileName: string;
  sizeBytes: number;
  driveFileId: string | null;
  driveWebViewLink: string | null;
  sha256: string | null;
  engineer: string;
  note: string;
  bypassExtension?: boolean;
}

export async function checkInEquipmentVersion(
  nodeId: string,
  input: CheckInVersionInput
): Promise<TreeNodeRecord | null> {
  const all = await listAllNodes();
  const eqNode = all.find((n) => n.id === nodeId && n.kind === 'equipment');
  if (!eqNode) return null;

  const parentNode = eqNode.parentId ? all.find((n) => n.id === eqNode.parentId) : null;
  const uploadedExt = extractFileExtension(input.fileName);
  const existingAllowedExt = normalizeExtension(eqNode.allowedExtension);
  const nextAllowedExt = existingAllowedExt || uploadedExt || null;

  const finalFileName = buildStandardProgramFileName({
    parentName: parentNode?.name,
    equipmentName: eqNode.name,
    version: input.version.trim(),
    extension: uploadedExt || nextAllowedExt,
  });

  const finalNote = appendBypassTag(input.note, Boolean(input.bypassExtension));
  const nowStr = formatNowWib();
  const newVer: NodeVersionRecord = {
    id: genId('ver'),
    nodeId,
    version: input.version.trim(),
    fileName: finalFileName,
    sizeBytes: input.sizeBytes || 0,
    sizeMB: +(Math.max(0, input.sizeBytes || 0) / (1024 * 1024)).toFixed(2),
    driveFileId: input.driveFileId,
    driveWebViewLink: input.driveWebViewLink,
    sha256: input.sha256,
    engineer: input.engineer,
    note: finalNote,
    timestamp: nowStr,
    createdAt: new Date().toISOString(),
  };

  eqNode.fileName = newVer.fileName;
  eqNode.allowedExtension = nextAllowedExt;
  eqNode.currentVersion = newVer.version;
  eqNode.status = 'synced';
  eqNode.checkedOutBy = null;
  eqNode.checkedOutTime = null;
  eqNode.checkedOutNote = null;
  eqNode.detail = { ...eqNode.detail, updatedAt: nowStr };
  eqNode.versions = [newVer, ...(eqNode.versions || [])];

  if (!isDatabaseConfigured()) {
    const storeNode = getDemoStore().nodes.find((n) => n.id === nodeId);
    if (storeNode) Object.assign(storeNode, eqNode);
  } else {
    const db = getDb();
    await db.insert(nodeVersions).values({
      id: newVer.id,
      nodeId,
      version: newVer.version,
      fileName: newVer.fileName,
      sizeBytes: newVer.sizeBytes,
      driveFileId: newVer.driveFileId,
      driveWebViewLink: newVer.driveWebViewLink,
      sha256: newVer.sha256,
      engineer: newVer.engineer,
      note: newVer.note,
      timestampLabel: newVer.timestamp,
    });
    await db
      .update(nodes)
      .set({
        fileName: eqNode.fileName,
        allowedExtension: nextAllowedExt,
        currentVersion: eqNode.currentVersion,
        status: 'synced',
        checkedOutBy: null,
        checkedOutTime: null,
        checkedOutNote: null,
        detail: eqNode.detail,
        updatedAt: new Date(),
      })
      .where(eq(nodes.id, nodeId));
  }

  await recordActivityLog(
    'VERSION',
    'Check-In Version',
    formatNodeLogTarget(eqNode, parentNode?.name),
    `Upload versi ${newVer.version} (${newVer.fileName}) — ${newVer.note}`,
    newVer.engineer
  );
  return eqNode;
}

export async function restoreEquipmentVersion(
  nodeId: string,
  targetVersion: string,
  reason: string,
  engineer = 'Syahdan Hanif (Shift 1)'
): Promise<TreeNodeRecord | null> {
  const all = await listAllNodes();
  const eqNode = all.find((n) => n.id === nodeId && n.kind === 'equipment');
  if (!eqNode) return null;

  if (eqNode.status === 'checked_out') {
    throw new ConflictError(
      `Tidak dapat Restore: equipment sedang di-Check-Out oleh ${eqNode.checkedOutBy || 'user lain'}.`
    );
  }

  const snap = (eqNode.versions || []).find((v) => v.version === targetVersion);
  if (!snap) return null;

  const nextVer = getNextVersionString(eqNode.currentVersion);
  const finalReason = reason.trim() || `Rollback ke versi stabil ${snap.version}`;

  return checkInEquipmentVersion(nodeId, {
    version: nextVer,
    fileName: snap.fileName,
    sizeBytes: snap.sizeBytes,
    driveFileId: snap.driveFileId,
    driveWebViewLink: snap.driveWebViewLink,
    sha256: snap.sha256,
    engineer,
    note: `[RESTORE dari ${snap.version}] ${finalReason}`,
  });
}

export async function findVersionById(versionId: string): Promise<{
  version: NodeVersionRecord;
  node: TreeNodeRecord;
  parentName: string | null;
} | null> {
  const all = await listAllNodes();
  for (const n of all) {
    const v = (n.versions || []).find((item) => item.id === versionId);
    if (v) {
      const parentName = n.parentId ? all.find((p) => p.id === n.parentId)?.name ?? null : null;
      return { version: v, node: n, parentName };
    }
  }
  return null;
}

export { configBlockRegistry };
