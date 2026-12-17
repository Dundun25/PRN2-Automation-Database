import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  bigint,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { ConfigBlockInstance, NodeDetail, PanelSpec } from '@/lib/domain/types';

export const assetClasses = pgTable('asset_classes', {
  id: text('id').primaryKey(), // 'PLC', 'HMI', 'Panel', etc.
  label: text('label').notNull(),
  kind: text('kind').notNull(), // 'equipment' | 'folder'
  hasVersioning: boolean('has_versioning').notNull().default(false),
  defaultBrand: text('default_brand').notNull().default('Mitsubishi'),
  defaultBlocks: jsonb('default_blocks').$type<string[]>().notNull().default([]),
  allowedBlocks: jsonb('allowed_blocks').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const nodes = pgTable(
  'nodes',
  {
    id: text('id').primaryKey(),
    parentId: text('parent_id'),
    kind: text('kind').notNull(), // 'folder' | 'equipment'
    classId: text('class_id').notNull(),
    name: text('name').notNull(),

    // Folder fields
    folderType: text('folder_type'),
    symbol: text('symbol'),
    panelSpec: jsonb('panel_spec').$type<PanelSpec | null>(),

    // Equipment fields
    equipType: text('equip_type'),
    brand: text('brand'),
    cpuModel: text('cpu_model'),
    software: text('software'),
    softwareVer: text('software_ver'),
    fileName: text('file_name'),
    allowedExtension: text('allowed_extension'),
    currentVersion: text('current_version'),
    status: text('status').default('synced'), // 'synced' | 'checked_out'
    checkedOutBy: text('checked_out_by'),
    checkedOutTime: text('checked_out_time'),
    checkedOutNote: text('checked_out_note'),

    // Indexed search helper columns
    primaryIp: text('primary_ip'),

    // Dynamic 3-layer config blocks & general detail
    configBlocks: jsonb('config_blocks').$type<ConfigBlockInstance[]>().notNull().default([]),
    detail: jsonb('detail').$type<NodeDetail>().notNull().default({}),

    // Linked Google Drive folder ID (keeps Drive folder structure synced with Plant Explorer)
    driveFolderId: text('drive_folder_id'),

    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_nodes_parent_id').on(table.parentId),
    index('idx_nodes_kind').on(table.kind),
    index('idx_nodes_primary_ip').on(table.primaryIp),
  ]
);

export const nodeVersions = pgTable(
  'node_versions',
  {
    id: text('id').primaryKey(),
    nodeId: text('node_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    version: text('version').notNull(),
    fileName: text('file_name').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull().default(0),
    driveFileId: text('drive_file_id'),
    driveWebViewLink: text('drive_web_view_link'),
    sha256: text('sha256'),
    engineer: text('engineer').notNull(),
    note: text('note').notNull(),
    timestampLabel: text('timestamp_label').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_node_versions_node_id').on(table.nodeId)]
);

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: text('id').primaryKey(),
    category: text('category').notNull(), // 'VERSION' | 'EXPLORER' | 'DOWNLOAD'
    action: text('action').notNull(),
    target: text('target').notNull(),
    detail: text('detail').notNull(),
    engineer: text('engineer').notNull(),
    timestampLabel: text('timestamp_label').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_activity_logs_category').on(table.category)]
);

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  username: text('username').notNull().unique(),
  displayName: text('display_name').notNull(),
  role: text('role').notNull().default('engineer'), // 'admin' | 'supervisor' | 'engineer'
  shift: text('shift').notNull().default('Shift 1'),
  passwordHash: text('password_hash').notNull(),
  active: integer('active').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// ============================================================================
// SELF-GROWING BRAND CATALOG TABLES (PLC / HMI Models, Software & Versions)
// Automatically populated whenever technicians add or edit equipment.
// ============================================================================
export const catalogModels = pgTable(
  'catalog_models',
  {
    id: text('id').primaryKey(),
    brand: text('brand').notNull(),
    equipType: text('equip_type').notNull(), // 'PLC' | 'HMI'
    modelName: text('model_name').notNull(),
    usageCount: integer('usage_count').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_catalog_models_brand_type_name').on(
      table.brand,
      table.equipType,
      table.modelName
    ),
    index('idx_catalog_models_brand').on(table.brand),
  ]
);

export const catalogSoftwares = pgTable(
  'catalog_softwares',
  {
    id: text('id').primaryKey(),
    brand: text('brand').notNull(),
    equipType: text('equip_type').notNull(), // 'PLC' | 'HMI'
    softwareName: text('software_name').notNull(),
    usageCount: integer('usage_count').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_catalog_softwares_brand_type_name').on(
      table.brand,
      table.equipType,
      table.softwareName
    ),
    index('idx_catalog_softwares_brand').on(table.brand),
  ]
);

export const catalogSoftwareVersions = pgTable(
  'catalog_software_versions',
  {
    id: text('id').primaryKey(),
    brand: text('brand').notNull(),
    softwareName: text('software_name').notNull(),
    version: text('version').notNull(),
    usageCount: integer('usage_count').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_catalog_sw_versions_brand_sw_ver').on(
      table.brand,
      table.softwareName,
      table.version
    ),
    index('idx_catalog_sw_versions_sw').on(table.brand, table.softwareName),
  ]
);
