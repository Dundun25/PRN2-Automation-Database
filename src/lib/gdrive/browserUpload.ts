export interface DirectUploadResult {
  mode: 'drive' | 'demo';
  driveFileId: string | null;
  driveWebViewLink: string | null;
  sizeBytes: number;
  standardFileName?: string;
}

/**
 * Option A: Zero-Bandwidth Vercel Direct Resumable Upload
 * 1. Requests a single-file Google Drive resumable `sessionUri` from Vercel API (~200 bytes).
 * 2. PUTs the actual PLC/HMI binary file directly from the browser to Google Drive with live progress.
 */
export async function uploadFileDirectToDrive(params: {
  nodeId: string;
  file: File;
  version: string;
  bypassExtension?: boolean;
  isInitial?: boolean;
  onProgress?: (pct: number, loaded: number, total: number) => void;
}): Promise<DirectUploadResult> {
  const { nodeId, file, version, bypassExtension, isInitial, onProgress } = params;

  const sessionRes = await fetch(`/api/nodes/${encodeURIComponent(nodeId)}/upload-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: file.name,
      version,
      fileSize: file.size,
      mimeType: file.type || 'application/octet-stream',
      bypassExtension: Boolean(bypassExtension),
      isInitial: Boolean(isInitial),
    }),
  });

  if (!sessionRes.ok) {
    const err = await sessionRes.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal memulai sesi upload.');
  }

  const sessionData = (await sessionRes.json()) as {
    mode: 'drive' | 'demo';
    sessionUri: string | null;
    driveFileName?: string;
  };

  if (sessionData.mode !== 'drive' || !sessionData.sessionUri) {
    onProgress?.(100, file.size, file.size);
    return {
      mode: 'demo',
      driveFileId: null,
      driveWebViewLink: null,
      sizeBytes: file.size,
      standardFileName: sessionData.driveFileName,
    };
  }

  // Direct browser -> Google Drive PUT (zero Vercel bandwidth!)
  const uploaded = await new Promise<{ id: string; webViewLink?: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', sessionData.sessionUri!, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) {
        const pct = Math.min(100, (evt.loaded / evt.total) * 100);
        onProgress?.(pct, evt.loaded, evt.total);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const json = JSON.parse(xhr.responseText || '{}');
          resolve({ id: json.id, webViewLink: json.webViewLink });
        } catch {
          reject(new Error('Upload selesai tetapi respons Google Drive tidak valid.'));
        }
      } else {
        reject(new Error(`Upload ke Google Drive gagal (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Koneksi ke Google Drive terputus saat upload.'));
    };

    xhr.send(file);
  });

  onProgress?.(100, file.size, file.size);
  return {
    mode: 'drive',
    driveFileId: uploaded.id,
    driveWebViewLink: uploaded.webViewLink || null,
    sizeBytes: file.size,
    standardFileName: sessionData.driveFileName,
  };
}

/**
 * Direct browser -> Google Drive upload into a node's hidden `.config` subfolder
 * (photos now, extensible for PDFs/wiring diagrams/documents later) with zero Vercel bandwidth.
 */
export async function uploadConfigFileDirectToDrive(params: {
  nodeId: string;
  file: File | Blob;
  fileName: string;
  assetKind?: 'photo' | 'document' | 'other';
  onProgress?: (pct: number, loaded: number, total: number) => void;
}): Promise<DirectUploadResult> {
  const { nodeId, file, fileName, assetKind = 'photo', onProgress } = params;
  const mimeType = file.type || 'application/octet-stream';

  const sessionRes = await fetch(`/api/nodes/${encodeURIComponent(nodeId)}/config-upload-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName,
      fileSize: file.size,
      mimeType,
      assetKind,
    }),
  });

  if (!sessionRes.ok) {
    const err = await sessionRes.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal memulai sesi upload .config.');
  }

  const sessionData = (await sessionRes.json()) as {
    mode: 'drive' | 'demo';
    sessionUri: string | null;
    driveFileName?: string;
  };

  if (sessionData.mode !== 'drive' || !sessionData.sessionUri) {
    onProgress?.(100, file.size, file.size);
    return {
      mode: 'demo',
      driveFileId: null,
      driveWebViewLink: null,
      sizeBytes: file.size,
      standardFileName: sessionData.driveFileName,
    };
  }

  const uploaded = await new Promise<{ id: string; webViewLink?: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', sessionData.sessionUri!, true);
    xhr.setRequestHeader('Content-Type', mimeType);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) {
        const pct = Math.min(100, (evt.loaded / evt.total) * 100);
        onProgress?.(pct, evt.loaded, evt.total);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const json = JSON.parse(xhr.responseText || '{}');
          resolve({ id: json.id, webViewLink: json.webViewLink });
        } catch {
          reject(new Error('Upload .config selesai tetapi respons Google Drive tidak valid.'));
        }
      } else {
        reject(new Error(`Upload .config ke Google Drive gagal (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Koneksi ke Google Drive terputus saat upload .config.'));
    };

    xhr.send(file);
  });

  onProgress?.(100, file.size, file.size);
  return {
    mode: 'drive',
    driveFileId: uploaded.id,
    driveWebViewLink: uploaded.webViewLink || null,
    sizeBytes: file.size,
    standardFileName: sessionData.driveFileName,
  };
}
