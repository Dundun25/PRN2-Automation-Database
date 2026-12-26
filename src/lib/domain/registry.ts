import type { ConfigBlockInstance, ConfigBlockType, TreeNodeRecord } from './types';

export const EQUIPMENT_BRAND_OPTIONS = [
  'Mitsubishi',
  'Schneider',
  'Delta',
  'Omron',
  'Allen Bradley',
  'Siemens',
  'Weintek',
  'Pro-face',
  'Keyence',
] as const;

export const SERIAL_BAUD_OPTIONS = [
  '1200',
  '2400',
  '4800',
  '9600',
  '19200',
  '38400',
  '57600',
  '115200',
] as const;

export const SERIAL_DATA_BITS_OPTIONS = ['8', '7'] as const;
export const SERIAL_PARITY_OPTIONS = ['Even', 'Odd', 'None'] as const;
export const SERIAL_STOP_BITS_OPTIONS = ['1', '2'] as const;

export const PRESET_FOLDER_TYPES = [
  { type: 'Area', symbol: 'area' },
  { type: 'Line', symbol: 'line' },
  { type: 'Panel', symbol: 'panel' },
  { type: 'Machine', symbol: 'machine' },
  { type: 'Utility', symbol: 'utility' },
  { type: 'Room / OT', symbol: 'network' },
  { type: 'Process', symbol: 'tank' },
  { type: 'Item', symbol: 'folder' },
] as const;

export const ENGINEERS_LIST = [
  'Syahdan Hanif (Shift 1)',
  'Budi Santoso (Shift 1)',
  'Rizal Mahendra (Shift 2)',
  'Dimas Kurniawan (Shift 3)',
] as const;

export interface ConfigBlockFieldSchema {
  key: string;
  label: string;
  inputType?: 'text' | 'select' | 'ipv4' | 'ipMode';
  options?: readonly string[];
  placeholder?: string;
  defaultValue?: string;
  mono?: boolean;
  span?: 1 | 2;
  rerender?: boolean;
  showWhen?: (values: Record<string, string>) => boolean;
}

export interface ConfigBlockSummaryRow {
  label: string;
  value: string;
  mono: boolean;
}

export class ConfigBlockDefinition {
  readonly type: ConfigBlockType;
  readonly label: string;
  readonly fields: ConfigBlockFieldSchema[];

  constructor(config: {
    type: ConfigBlockType;
    label: string;
    fields: ConfigBlockFieldSchema[];
  }) {
    this.type = config.type;
    this.label = config.label;
    this.fields = config.fields;
  }

  createInstance(
    initialValues: Record<string, string> = {},
    customTitle = ''
  ): ConfigBlockInstance {
    const values: Record<string, string> = {};
    for (const f of this.fields) {
      values[f.key] =
        initialValues[f.key] !== undefined
          ? String(initialValues[f.key])
          : f.defaultValue || '';
    }
    return {
      id: `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      blockType: this.type,
      title: this.type === 'custom' ? customTitle : this.label,
      values,
    };
  }

  getSummaryRows(block: ConfigBlockInstance): ConfigBlockSummaryRow[] {
    const vals = block.values || {};
    if (this.type === 'custom') {
      return [{ label: '', value: vals.description || '-', mono: false }];
    }
    if (this.type === 'ethernet_ip') {
      const isDhcp = vals.ipMode === 'dhcp';
      const rows: ConfigBlockSummaryRow[] = [
        { label: 'Mode', value: isDhcp ? 'DHCP (Auto)' : 'Static IP', mono: false },
      ];
      if (!isDhcp) {
        if (vals.ip) rows.push({ label: 'IP Address', value: vals.ip, mono: true });
        if (vals.subnet) rows.push({ label: 'Subnet Mask', value: vals.subnet, mono: true });
        if (vals.gateway) rows.push({ label: 'Default Gateway', value: vals.gateway, mono: true });
      }
      if (vals.vlan) rows.push({ label: 'VLAN', value: vals.vlan, mono: true });
      if (vals.port) rows.push({ label: 'Port', value: vals.port, mono: true });
      if (vals.protocol) rows.push({ label: 'Protocol / Driver', value: vals.protocol, mono: false });
      return rows;
    }
    if (this.type === 'modbus_rtu') {
      const rows: ConfigBlockSummaryRow[] = [];
      const role = vals.role || 'Master';
      rows.push({ label: 'Role', value: role, mono: false });
      if (role === 'Slave' && vals.slaveId) {
        rows.push({ label: 'Slave ID', value: vals.slaveId, mono: true });
      }
      if (vals.port) rows.push({ label: 'Port', value: vals.port, mono: false });
      if (vals.wiring) rows.push({ label: 'Wiring', value: vals.wiring, mono: false });
      if (vals.baudRate) rows.push({ label: 'Baud Rate', value: `${vals.baudRate} bps`, mono: true });
      const frame = [vals.dataBits, vals.parity, vals.stopBits].filter(Boolean).join('-');
      if (frame) rows.push({ label: 'Data / Parity / Stop', value: frame, mono: true });
      if (vals.peers) rows.push({ label: 'Perangkat Terhubung', value: vals.peers, mono: false });
      return rows;
    }
    if (this.type === 'modbus_tcp') {
      const rows: ConfigBlockSummaryRow[] = [];
      const role = vals.role || 'Master (Client)';
      rows.push({ label: 'Role', value: role, mono: false });
      if (role.startsWith('Slave') && vals.unitId) {
        rows.push({ label: 'Unit / Slave ID', value: vals.unitId, mono: true });
      }
      if (vals.ip) rows.push({ label: 'IP Address', value: vals.ip, mono: true });
      if (vals.subnet) rows.push({ label: 'Subnet Mask', value: vals.subnet, mono: true });
      if (vals.port) rows.push({ label: 'Port', value: vals.port, mono: true });
      if (vals.peers) rows.push({ label: 'Perangkat Terhubung', value: vals.peers, mono: false });
      return rows;
    }
    if (this.type === 'serial_link') {
      const rows: ConfigBlockSummaryRow[] = [];
      if (vals.port) rows.push({ label: 'Port', value: vals.port, mono: false });
      if (vals.protocol) rows.push({ label: 'Protokol', value: vals.protocol, mono: false });
      if (vals.baudRate) rows.push({ label: 'Baud Rate', value: `${vals.baudRate} bps`, mono: true });
      const frame = [vals.dataBits, vals.parity, vals.stopBits].filter(Boolean).join('-');
      if (frame) rows.push({ label: 'Data / Parity / Stop', value: frame, mono: true });
      return rows;
    }
    return this.fields
      .filter((f) => !f.showWhen || f.showWhen(vals))
      .map((f) => ({
        label: f.label,
        value: (vals[f.key] || '').trim(),
        mono: Boolean(f.mono),
      }))
      .filter((r) => r.value.length > 0);
  }
}

export class ConfigBlockRegistry {
  private blocks = new Map<ConfigBlockType, ConfigBlockDefinition>();

  register(config: {
    type: ConfigBlockType;
    label: string;
    fields: ConfigBlockFieldSchema[];
  }): this {
    this.blocks.set(config.type, new ConfigBlockDefinition(config));
    return this;
  }

  get(type: ConfigBlockType): ConfigBlockDefinition {
    return this.blocks.get(type) ?? this.blocks.get('custom')!;
  }

  create(
    type: ConfigBlockType,
    initialValues: Record<string, string> = {},
    customTitle = ''
  ): ConfigBlockInstance {
    return this.get(type).createInstance(initialValues, customTitle);
  }

  extractPrimaryIp(blocks: ConfigBlockInstance[] = []): string {
    const ipRegex = /\b\d{1,3}(?:\.\d{1,3}){3}\b/;
    for (const blk of blocks) {
      if (blk.values?.ipMode === 'dhcp') continue;
      if (blk.values?.ip && ipRegex.test(blk.values.ip)) {
        return blk.values.ip.match(ipRegex)![0];
      }
    }
    for (const blk of blocks) {
      const combined = Object.values(blk.values || {}).join(' ');
      const m = combined.match(ipRegex);
      if (m) return m[0];
    }
    return '-';
  }

  summarizeTitles(blocks: ConfigBlockInstance[] = []): string {
    const names = blocks
      .map((b) =>
        b.blockType === 'custom'
          ? (b.title || '').trim()
          : this.get(b.blockType)?.label || b.title || ''
      )
      .filter(Boolean);
    if (!names.length) return '-';
    return names.length > 3
      ? `${names.slice(0, 3).join(', ')} (+${names.length - 3})`
      : names.join(', ');
  }
}

export class AssetClassDefinition {
  readonly id: string;
  readonly label: string;
  readonly kind: 'equipment' | 'folder';
  readonly hasVersioning: boolean;
  readonly defaultBrand: string;
  readonly defaultBlocks: ConfigBlockType[];
  readonly allowedBlocks: ConfigBlockType[];

  constructor(config: {
    id: string;
    label: string;
    kind: 'equipment' | 'folder';
    hasVersioning?: boolean;
    defaultBrand?: string;
    defaultBlocks?: ConfigBlockType[];
    allowedBlocks?: ConfigBlockType[];
  }) {
    this.id = config.id;
    this.label = config.label;
    this.kind = config.kind;
    this.hasVersioning = Boolean(config.hasVersioning);
    this.defaultBrand = config.defaultBrand || 'Mitsubishi';
    this.defaultBlocks = config.defaultBlocks || [];
    this.allowedBlocks = config.allowedBlocks || [];
  }

  createDefaultConfigBlocks(blockRegistry: ConfigBlockRegistry): ConfigBlockInstance[] {
    return this.defaultBlocks.map((t) => blockRegistry.create(t));
  }
}

export class AssetClassRegistry {
  private classes = new Map<string, AssetClassDefinition>();

  constructor(private readonly blockRegistry: ConfigBlockRegistry) {}

  register(config: ConstructorParameters<typeof AssetClassDefinition>[0]): this {
    this.classes.set(config.id, new AssetClassDefinition(config));
    return this;
  }

  get(id: string): AssetClassDefinition {
    return this.classes.get(id) ?? this.classes.get('PLC')!;
  }

  listEquipmentClasses(): AssetClassDefinition[] {
    return Array.from(this.classes.values()).filter((c) => c.kind === 'equipment');
  }

  getAllowedBlocks(classId: string): ConfigBlockDefinition[] {
    const cls = this.get(classId);
    return cls.allowedBlocks.map((t) => this.blockRegistry.get(t));
  }
}

export const configBlockRegistry = new ConfigBlockRegistry()
  .register({
    type: 'ethernet_ip',
    label: 'Ethernet / IP',
    fields: [
      { key: 'ipMode', label: 'Mode', inputType: 'ipMode', defaultValue: 'static' },
      { key: 'ip', label: 'IP address', inputType: 'ipv4', mono: true },
      { key: 'subnet', label: 'Subnet mask', inputType: 'ipv4', mono: true, defaultValue: '255.255.255.0' },
      { key: 'gateway', label: 'Default gateway', inputType: 'ipv4', mono: true },
      { key: 'vlan', label: 'VLAN', placeholder: 'VLAN 10', mono: true },
      { key: 'port', label: 'Port', placeholder: '5002', mono: true },
      { key: 'protocol', label: 'Protocol / Driver', placeholder: 'SLMP / MC Protocol / PLC Driver', span: 2 },
    ],
  })
  .register({
    type: 'modbus_rtu',
    label: 'Modbus RTU (RS-485)',
    fields: [
      { key: 'role', label: 'Role', inputType: 'select', options: ['Master', 'Slave'], defaultValue: 'Master', rerender: true, span: 2 },
      { key: 'slaveId', label: 'Slave ID', placeholder: '1 - 247', mono: true, defaultValue: '1', showWhen: (v) => v.role === 'Slave', span: 2 },
      { key: 'port', label: 'Port / Interface', placeholder: 'CH1 RS-485 / COM2' },
      { key: 'wiring', label: 'Wiring / Mode', inputType: 'select', options: ['RS-485 2-Wire', 'RS-485 4-Wire', 'RS-232'], defaultValue: 'RS-485 2-Wire' },
      { key: 'baudRate', label: 'Baud Rate (bps)', inputType: 'select', options: SERIAL_BAUD_OPTIONS, defaultValue: '19200', mono: true },
      { key: 'dataBits', label: 'Data Bits', inputType: 'select', options: SERIAL_DATA_BITS_OPTIONS, defaultValue: '8', mono: true },
      { key: 'parity', label: 'Parity', inputType: 'select', options: SERIAL_PARITY_OPTIONS, defaultValue: 'Even' },
      { key: 'stopBits', label: 'Stop Bits', inputType: 'select', options: SERIAL_STOP_BITS_OPTIONS, defaultValue: '1', mono: true },
      { key: 'peers', label: 'Perangkat Terhubung', placeholder: 'Inverter / Temp Controller', span: 2 },
    ],
  })
  .register({
    type: 'modbus_tcp',
    label: 'Modbus TCP',
    fields: [
      { key: 'role', label: 'Role', inputType: 'select', options: ['Master (Client)', 'Slave (Server)'], defaultValue: 'Master (Client)', rerender: true, span: 2 },
      { key: 'unitId', label: 'Unit / Slave ID', placeholder: '1 - 247', mono: true, defaultValue: '1', showWhen: (v) => (v.role || '').startsWith('Slave'), span: 2 },
      { key: 'ip', label: 'IP address', inputType: 'ipv4', mono: true, span: 2 },
      { key: 'subnet', label: 'Subnet mask', inputType: 'ipv4', mono: true, defaultValue: '255.255.255.0', span: 2 },
      { key: 'port', label: 'Port', placeholder: '502', mono: true, defaultValue: '502' },
      { key: 'peers', label: 'Perangkat Terhubung', placeholder: 'Flowmeter / SCADA / Gateway' },
    ],
  })
  .register({
    type: 'fieldbus',
    label: 'Fieldbus / CC-Link',
    fields: [
      { key: 'protocol', label: 'Protokol', placeholder: 'CC-Link V2 / IE Field / Profinet' },
      { key: 'station', label: 'Station / Mode', placeholder: 'Master St. #0', mono: true },
      { key: 'speed', label: 'Kecepatan', placeholder: '2.5 Mbps / 1 Gbps', mono: true },
      { key: 'peers', label: 'Slave / Remote I/O', placeholder: 'VFD / Remote I/O Stations', span: 2 },
    ],
  })
  .register({
    type: 'serial_link',
    label: 'Serial RS-422 / RS-232',
    fields: [
      { key: 'port', label: 'Port / Interface', placeholder: 'COM1 / Mini-DIN RS-422' },
      { key: 'protocol', label: 'Protokol', placeholder: 'HMI Direct Link / Barcode' },
      { key: 'baudRate', label: 'Baud Rate (bps)', inputType: 'select', options: SERIAL_BAUD_OPTIONS, defaultValue: '38400', mono: true },
      { key: 'dataBits', label: 'Data Bits', inputType: 'select', options: SERIAL_DATA_BITS_OPTIONS, defaultValue: '7', mono: true },
      { key: 'parity', label: 'Parity', inputType: 'select', options: SERIAL_PARITY_OPTIONS, defaultValue: 'Even' },
      { key: 'stopBits', label: 'Stop Bits', inputType: 'select', options: SERIAL_STOP_BITS_OPTIONS, defaultValue: '1', mono: true },
    ],
  })
  .register({
    type: 'usb_port',
    label: 'USB Port',
    fields: [
      { key: 'note', label: 'Keterangan', placeholder: 'USB Mini-B / Programming Port', span: 2 },
    ],
  })
  .register({
    type: 'custom',
    label: 'Konfigurasi Kustom',
    fields: [
      { key: 'description', label: 'Deskripsi', placeholder: 'Isi deskripsi parameter', span: 2 },
    ],
  });

export const assetClassRegistry = new AssetClassRegistry(configBlockRegistry)
  .register({
    id: 'PLC',
    label: 'PLC',
    kind: 'equipment',
    hasVersioning: true,
    defaultBrand: 'Mitsubishi',
    defaultBlocks: ['ethernet_ip'],
    allowedBlocks: ['ethernet_ip', 'modbus_rtu', 'modbus_tcp', 'fieldbus', 'serial_link', 'usb_port'],
  })
  .register({
    id: 'HMI',
    label: 'HMI',
    kind: 'equipment',
    hasVersioning: true,
    defaultBrand: 'Weintek',
    defaultBlocks: ['ethernet_ip'],
    allowedBlocks: ['ethernet_ip', 'modbus_rtu', 'modbus_tcp', 'serial_link', 'usb_port'],
  })
  .register({
    id: 'Panel',
    label: 'Panel',
    kind: 'folder',
    hasVersioning: false,
    defaultBlocks: [],
    allowedBlocks: ['ethernet_ip', 'modbus_rtu', 'modbus_tcp', 'fieldbus'],
  });

export function enrichNodeSummaries(node: TreeNodeRecord): TreeNodeRecord {
  if (node.kind !== 'equipment') return node;
  const cls = assetClassRegistry.get(node.classId || node.equipType || 'PLC');
  const brand = (node.brand || '').trim() || cls.defaultBrand;
  const blocks = Array.isArray(node.configBlocks) ? node.configBlocks : [];
  return {
    ...node,
    classId: cls.id,
    equipType: cls.id,
    brand,
    model: `${brand} ${node.cpuModel || ''}`.trim(),
    firmware: `${node.software || ''} ${node.softwareVer || ''}`.trim() || '-',
    ip: configBlockRegistry.extractPrimaryIp(blocks),
    commSlot: configBlockRegistry.summarizeTitles(blocks),
  };
}

export function sanitizeConfigBlocks(blocks: ConfigBlockInstance[] = []): ConfigBlockInstance[] {
  return blocks
    .map((b) => {
      const cleanedValues: Record<string, string> = {};
      for (const [k, v] of Object.entries(b.values || {})) {
        cleanedValues[k] = String(v ?? '').trim();
      }
      return {
        id: b.id || `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        blockType: b.blockType || 'custom',
        title: (b.title || '').trim(),
        values: cleanedValues,
      };
    })
    .filter((b) => {
      const hasVal = Object.values(b.values).some((v) => v.length > 0);
      return b.blockType === 'custom' ? b.title.length > 0 || hasVal : hasVal;
    });
}

export function getNextVersionString(currentVer?: string): string {
  const m = String(currentVer || 'v1.0').match(/^v?(\d+)\.(\d+)$/i);
  if (!m) return 'v1.1';
  return `v${m[1]}.${parseInt(m[2], 10) + 1}`;
}

export function formatNowWib(date = new Date()): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const dd = parts.find((p) => p.type === 'day')?.value || '01';
  const monthNum = parseInt(parts.find((p) => p.type === 'month')?.value || '1', 10);
  const mmm = months[Math.max(0, Math.min(11, monthNum - 1))];
  const yyyy = parts.find((p) => p.type === 'year')?.value || String(date.getUTCFullYear());
  const rawHh = parts.find((p) => p.type === 'hour')?.value || '00';
  const hh = rawHh === '24' ? '00' : rawHh;
  const mm = parts.find((p) => p.type === 'minute')?.value || '00';
  return `${dd} ${mmm} ${yyyy}, ${hh}:${mm} WIB`;
}

export function isPanelNode(node: TreeNodeRecord | null | undefined): boolean {
  if (!node || node.kind !== 'folder') return false;
  return (
    Boolean(node.panelSpec) ||
    node.symbol === 'panel' ||
    (node.folderType || '').toLowerCase().includes('panel')
  );
}

/**
 * Normalizes a file extension to lowercase with a single leading dot (e.g. "GX3" -> ".gx3").
 */
export function normalizeExtension(raw?: string | null): string {
  const cleaned = (raw || '').trim().toLowerCase().replace(/^\.+/, '').replace(/[^a-z0-9_-]/g, '');
  return cleaned ? `.${cleaned}` : '';
}

/**
 * Extracts normalized extension from a filename (e.g. "BACKUP 11 JUNI.gx3" -> ".gx3").
 */
export function extractFileExtension(fileName?: string | null): string {
  const name = (fileName || '').trim();
  const dotIdx = name.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === name.length - 1) return '';
  return normalizeExtension(name.slice(dotIdx + 1));
}

/**
 * Formats a Date in Asia/Jakarta (WIB) as ISO YYYY-MM-DD (e.g. 2026-12-26).
 */
export function formatDateYyyyMmDd(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const yyyy = parts.find((p) => p.type === 'year')?.value || String(date.getFullYear());
  const mm = parts.find((p) => p.type === 'month')?.value || String(date.getMonth() + 1).padStart(2, '0');
  const dd = parts.find((p) => p.type === 'day')?.value || String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Formats a concise, unambiguous log target label.
 * For equipment under a panel/folder, returns "<Parent> / <Equipment>" (e.g. "MCP-CM01 / PLC-MAIN").
 */
export function formatNodeLogTarget(
  node: Pick<TreeNodeRecord, 'kind' | 'name'>,
  parentName?: string | null
): string {
  const cleanParent = (parentName || '').trim();
  const cleanName = (node.name || '').trim();
  if (node.kind === 'equipment' && cleanParent) {
    return `${cleanParent} / ${cleanName}`;
  }
  return cleanName;
}

export function sanitizeFilenameSegment(text?: string | null): string {
  return (text || '')
    .trim()
    .replace(/[/\\:*?"<>|\s]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Builds the standardized PRN2 program filename:
 * [nama_sub_item_panel]_[nama_equipment]_[versi]_[YYYY-MM-DD].[ext]
 */
export function buildStandardProgramFileName(params: {
  parentName?: string | null;
  equipmentName: string;
  version?: string | null;
  extension?: string | null;
  date?: Date;
}): string {
  const panelSeg = sanitizeFilenameSegment(params.parentName);
  const equipSeg = sanitizeFilenameSegment(params.equipmentName) || 'Equipment';
  const verSeg = sanitizeFilenameSegment(params.version || 'v1.0') || 'v1.0';
  const dateSeg = formatDateYyyyMmDd(params.date);
  const ext = normalizeExtension(params.extension);
  const base = panelSeg
    ? `${panelSeg}_${equipSeg}_${verSeg}_${dateSeg}`
    : `${equipSeg}_${verSeg}_${dateSeg}`;
  return `${base}${ext}`;
}

/**
 * Appends [Bypass] to the end of a check-in note without duplicating it.
 */
export function appendBypassTag(note: string, bypass: boolean): string {
  const trimmed = note.trim();
  if (!bypass) return trimmed;
  if (/\[Bypass\]$/i.test(trimmed)) return trimmed;
  return trimmed ? `${trimmed} [Bypass]` : '[Bypass]';
}
