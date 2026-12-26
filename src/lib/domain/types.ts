export type NodeKind = 'folder' | 'equipment';
export type EquipmentStatus = 'synced' | 'checked_out';
export type ActivityCategory = 'VERSION' | 'EXPLORER' | 'DOWNLOAD';

export type ConfigBlockType =
  | 'ethernet_ip'
  | 'modbus_rtu'
  | 'modbus_tcp'
  | 'fieldbus'
  | 'serial_link'
  | 'usb_port'
  | 'custom';

export interface ConfigBlockInstance {
  id: string;
  blockType: ConfigBlockType;
  title: string;
  values: Record<string, string>;
}

export interface NodeConfigAsset {
  id: string;
  kind: 'photo' | 'document' | 'other';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  driveFileId: string;
  driveWebViewLink?: string | null;
  uploadedBy?: string;
  uploadedAt: string;
}

export interface NodeDetail {
  image?: string;
  imageDriveFileId?: string | null;
  configAssets?: NodeConfigAsset[];
  location?: string;
  description?: string;
  customNote?: string;
  updatedAt?: string;
}

export interface PanelSpec {
  panelCode?: string;
  panelCategory?: string;
  enclosureSpec?: string;
  safetyDrawing?: string;
  powerSource?: string;
  incomingBreaker?: string;
  controlVoltage?: string;
  networkSwitch?: string;
  keyPic?: string;
}

export interface NodeVersionRecord {
  id: string;
  nodeId: string;
  version: string;
  fileName: string;
  sizeBytes: number;
  sizeMB: number;
  driveFileId: string | null;
  driveWebViewLink: string | null;
  sha256: string | null;
  engineer: string;
  note: string;
  timestamp: string;
  createdAt: string;
}

export interface TreeNodeRecord {
  id: string;
  parentId: string | null;
  kind: NodeKind;
  classId: string; // 'Area' | 'Line' | 'Panel' | 'PLC' | 'HMI' | custom
  name: string;
  // Folder-specific
  folderType?: string;
  symbol?: string;
  panelSpec?: PanelSpec | null;
  // Equipment-specific
  equipType?: string;
  brand?: string;
  cpuModel?: string;
  software?: string;
  softwareVer?: string;
  fileName?: string;
  allowedExtension?: string | null;
  currentVersion?: string;
  status?: EquipmentStatus;
  checkedOutBy?: string | null;
  checkedOutTime?: string | null;
  checkedOutNote?: string | null;
  // Shared structured config blocks & detail
  configBlocks: ConfigBlockInstance[];
  detail: NodeDetail;
  // Derived summaries (computed from brand/cpuModel/configBlocks)
  model?: string;
  firmware?: string;
  ip?: string;
  commSlot?: string;
  // Google Drive synchronization link
  driveFolderId: string | null;
  // Versions (populated for equipment)
  versions?: NodeVersionRecord[];
  updatedAt?: string;
}

export interface ActivityLogRecord {
  id: string;
  timestamp: string;
  category: ActivityCategory;
  action: string;
  target: string;
  detail: string;
  engineer: string;
  createdAt?: string;
}

export interface ActivityDailyStat {
  day: string; // 'YYYY-MM-DD' (WIB / Asia/Jakarta)
  total: number;
  version: number;
  download: number;
  explorer: number;
}

export interface SystemStatus {
  databaseConnected: boolean;
  driveConnected: boolean;
  mode: 'production' | 'demo';
}

export interface CatalogModelEntry {
  brand: string;
  equipType: string;
  modelName: string;
  usageCount: number;
}

export interface CatalogSoftwareEntry {
  brand: string;
  equipType: string;
  softwareName: string;
  usageCount: number;
}

export interface CatalogSoftwareVersionEntry {
  brand: string;
  softwareName: string;
  version: string;
  usageCount: number;
}

export interface EquipmentCatalog {
  models: CatalogModelEntry[];
  softwares: CatalogSoftwareEntry[];
  softwareVersions: CatalogSoftwareVersionEntry[];
}
