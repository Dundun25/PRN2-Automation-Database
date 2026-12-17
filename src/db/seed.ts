import { loadEnvConfig } from '@next/env';
import { getDb, isDatabaseConfigured } from './index';
import { activityLogs, assetClasses, nodes, nodeVersions } from './schema';
import { createSeedActivityLogs, createSeedNodes } from './seed-data';
import { assetClassRegistry } from '@/lib/domain/registry';

loadEnvConfig(process.cwd());

async function main() {
  if (!isDatabaseConfigured()) {
    console.error('DATABASE_URL is not set. Please copy .env.example to .env.local and set DATABASE_URL.');
    process.exit(1);
  }

  const db = getDb();
  console.log('Seeding PRN2 Automation Database on Neon Postgres...');

  // 1. Seed Asset Classes
  const classesToSeed = [
    assetClassRegistry.get('PLC'),
    assetClassRegistry.get('HMI'),
    assetClassRegistry.get('Panel'),
  ];
  for (const cls of classesToSeed) {
    await db
      .insert(assetClasses)
      .values({
        id: cls.id,
        label: cls.label,
        kind: cls.kind,
        hasVersioning: cls.hasVersioning,
        defaultBrand: cls.defaultBrand,
        defaultBlocks: cls.defaultBlocks,
        allowedBlocks: cls.allowedBlocks,
      })
      .onConflictDoNothing();
  }

  // 2. Seed Nodes & Versions
  const seedNodes = createSeedNodes();
  for (const n of seedNodes) {
    await db
      .insert(nodes)
      .values({
        id: n.id,
        parentId: n.parentId,
        kind: n.kind,
        classId: n.classId,
        name: n.name,
        folderType: n.folderType ?? null,
        symbol: n.symbol ?? null,
        panelSpec: n.panelSpec ?? null,
        equipType: n.equipType ?? null,
        brand: n.brand ?? null,
        cpuModel: n.cpuModel ?? null,
        software: n.software ?? null,
        softwareVer: n.softwareVer ?? null,
        fileName: n.fileName ?? null,
        currentVersion: n.currentVersion ?? null,
        status: n.status ?? 'synced',
        checkedOutBy: n.checkedOutBy ?? null,
        checkedOutTime: n.checkedOutTime ?? null,
        checkedOutNote: n.checkedOutNote ?? null,
        primaryIp: n.ip && n.ip !== '-' ? n.ip : null,
        configBlocks: n.configBlocks ?? [],
        detail: n.detail ?? {},
        driveFolderId: n.driveFolderId ?? null,
      })
      .onConflictDoNothing();

    if (n.versions && n.versions.length > 0) {
      for (const v of n.versions) {
        await db
          .insert(nodeVersions)
          .values({
            id: v.id,
            nodeId: n.id,
            version: v.version,
            fileName: v.fileName,
            sizeBytes: v.sizeBytes,
            driveFileId: v.driveFileId,
            driveWebViewLink: v.driveWebViewLink,
            sha256: v.sha256,
            engineer: v.engineer,
            note: v.note,
            timestampLabel: v.timestamp,
          })
          .onConflictDoNothing();
      }
    }
  }

  // 3. Seed Activity Logs
  const seedLogs = createSeedActivityLogs();
  for (const log of seedLogs) {
    await db
      .insert(activityLogs)
      .values({
        id: log.id,
        category: log.category,
        action: log.action,
        target: log.target,
        detail: log.detail,
        engineer: log.engineer,
        timestampLabel: log.timestamp,
      })
      .onConflictDoNothing();
  }

  console.log(`Seed complete: ${seedNodes.length} nodes, ${seedLogs.length} activity logs.`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
