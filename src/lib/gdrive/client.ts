/**
 * Lightweight Google Drive API v3 Client (Zero heavy SDK bloat)
 * Designed for Vercel Free Tier:
 *  - Uses OAuth2 Refresh Token of the private Google Drive owner (works with personal @gmail.com)
 *  - Uses Option A: Direct Resumable Upload (Browser -> Google Drive) so large PLC/HMI files
 *    NEVER consume Vercel serverless payload limits (4.5 MB) or Vercel bandwidth.
 */

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';

interface CachedAccessToken {
  token: string;
  expiresAt: number;
}

let cachedToken: CachedAccessToken | null = null;

export function isDriveConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_REFRESH_TOKEN?.trim() &&
      process.env.GDRIVE_ROOT_FOLDER_ID?.trim()
  );
}

export function getDriveRootFolderId(): string {
  return process.env.GDRIVE_ROOT_FOLDER_ID?.trim() || '';
}

export async function getDriveAccessToken(): Promise<string> {
  if (!isDriveConfigured()) {
    throw new Error('Google Drive OAuth2 credentials are not configured.');
  }
  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now + 60_000) {
    return cachedToken.token;
  }

  const body = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
    refresh_token: process.env.GOOGLE_REFRESH_TOKEN!.trim(),
    grant_type: 'refresh_token',
  });

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    cache: 'no-store',
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to refresh Google Drive access token (${res.status}): ${text}`);
  }

  const data = (await res.json()) as { access_token: string; expires_in?: number };
  cachedToken = {
    token: data.access_token,
    expiresAt: now + (data.expires_in ?? 3500) * 1000,
  };
  return cachedToken.token;
}

/**
 * Create a folder in Google Drive under parentFolderId (or find existing one with same name).
 */
export async function ensureDriveFolder(
  name: string,
  parentFolderId: string
): Promise<string> {
  const token = await getDriveAccessToken();
  const safeName = name.replace(/'/g, "\\'");
  const query = `name='${safeName}' and mimeType='application/vnd.google-apps.folder' and '${parentFolderId}' in parents and trashed=false`;

  const searchRes = await fetch(
    `${DRIVE_FILES_URL}?q=${encodeURIComponent(query)}&fields=files(id,name)&pageSize=1`,
    {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    }
  );
  if (searchRes.ok) {
    const searchData = (await searchRes.json()) as { files?: Array<{ id: string }> };
    if (searchData.files && searchData.files.length > 0) {
      return searchData.files[0].id;
    }
  }

  const createRes = await fetch(`${DRIVE_FILES_URL}?fields=id`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentFolderId],
    }),
  });

  if (!createRes.ok) {
    const text = await createRes.text();
    throw new Error(`Failed to create Drive folder "${name}": ${text}`);
  }

  const created = (await createRes.json()) as { id: string };
  return created.id;
}

/**
 * Rename or move a folder in Google Drive to keep Plant Explorer in sync.
 */
export async function updateDriveFolder(
  folderId: string,
  options: { name?: string; newParentId?: string; oldParentId?: string }
): Promise<void> {
  if (!isDriveConfigured() || !folderId) return;
  const token = await getDriveAccessToken();
  const params = new URLSearchParams();
  if (options.newParentId && options.oldParentId && options.newParentId !== options.oldParentId) {
    params.set('addParents', options.newParentId);
    params.set('removeParents', options.oldParentId);
  }
  const url = `${DRIVE_FILES_URL}/${encodeURIComponent(folderId)}${params.toString() ? `?${params.toString()}` : ''}`;

  await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(options.name ? { name: options.name } : {}),
  });
}

/**
 * Find an existing non-trashed folder by exact name under parentFolderId (without creating it).
 */
export async function findDriveFolder(
  name: string,
  parentFolderId: string
): Promise<string | null> {
  if (!isDriveConfigured() || !name || !parentFolderId) return null;
  const token = await getDriveAccessToken();
  const safeName = name.replace(/'/g, "\\'");
  const query = `name='${safeName}' and mimeType='application/vnd.google-apps.folder' and '${parentFolderId}' in parents and trashed=false`;

  const searchRes = await fetch(
    `${DRIVE_FILES_URL}?q=${encodeURIComponent(query)}&fields=files(id)&pageSize=1`,
    {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    }
  );
  if (!searchRes.ok) return null;
  const data = (await searchRes.json()) as { files?: Array<{ id: string }> };
  return data.files?.[0]?.id ?? null;
}

/**
 * Move a file or folder (including all nested subfolders & files) to Google Drive Trash.
 * Using Trash removes it immediately from the active folder structure while keeping a
 * 30-day recovery safety net in Google Drive Trash.
 */
export async function trashDriveItem(fileOrFolderId: string): Promise<void> {
  if (!isDriveConfigured() || !fileOrFolderId) return;
  const token = await getDriveAccessToken();
  const res = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileOrFolderId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ trashed: true }),
  });

  // 404 means already deleted/missing in Drive — safe to ignore
  if (!res.ok && res.status !== 404) {
    const errText = await res.text();
    throw new Error(`Failed to trash Drive item "${fileOrFolderId}" (${res.status}): ${errText}`);
  }
}

/**
 * Option A: Initiate a Google Drive Resumable Upload session on the server and return
 * ONLY the authenticated single-file `sessionUri` to the browser.
 *
 * Passing the browser's `origin` header makes Google Drive echo `Access-Control-Allow-Origin`
 * on the resumable session URI so the browser can PUT the file directly to Google Drive
 * with real progress tracking and ZERO Vercel bandwidth!
 */
export async function initiateDirectResumableUpload(params: {
  fileName: string;
  mimeType: string;
  fileSize: number;
  parentFolderId: string;
  origin: string;
}): Promise<{ sessionUri: string }> {
  const token = await getDriveAccessToken();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json; charset=UTF-8',
    'X-Upload-Content-Type': params.mimeType || 'application/octet-stream',
    'X-Upload-Content-Length': String(params.fileSize),
  };
  if (params.origin) {
    headers['Origin'] = params.origin;
  }

  const res = await fetch(`${DRIVE_UPLOAD_URL}?uploadType=resumable&fields=id,name,size,webViewLink`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: params.fileName,
      parents: [params.parentFolderId],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to initiate Google Drive resumable upload (${res.status}): ${errText}`);
  }

  const sessionUri = res.headers.get('location');
  if (!sessionUri) {
    throw new Error('Google Drive did not return a resumable upload session URI.');
  }

  return { sessionUri };
}

/**
 * Fetch file metadata from Google Drive after direct browser upload completes.
 */
export async function getDriveFileMetadata(fileId: string): Promise<{
  id: string;
  name: string;
  size: number;
  webViewLink: string | null;
  sha256Checksum: string | null;
}> {
  const token = await getDriveAccessToken();
  const res = await fetch(
    `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?fields=id,name,size,webViewLink,sha256Checksum`,
    {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    }
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch Drive file metadata (${res.status})`);
  }
  const data = (await res.json()) as {
    id: string;
    name: string;
    size?: string;
    webViewLink?: string;
    sha256Checksum?: string;
  };
  return {
    id: data.id,
    name: data.name,
    size: Number(data.size || 0),
    webViewLink: data.webViewLink || null,
    sha256Checksum: data.sha256Checksum || null,
  };
}

/**
 * Option A (Zero-Bandwidth Vercel): Grant "anyone with the link (reader)" permission
 * on a Drive file so browsers can download binaries or render images directly from
 * Google Drive without passing through Vercel Fast Origin Transfer.
 */
export async function ensureDriveFilePublicRead(fileId: string): Promise<void> {
  if (!isDriveConfigured() || !fileId) return;
  if (process.env.GDRIVE_PRIVATE_ONLY?.trim().toLowerCase() === 'true') {
    throw new Error('GDRIVE_PRIVATE_ONLY mode is enabled; public-link sharing disabled.');
  }
  const token = await getDriveAccessToken();
  const res = await fetch(
    `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}/permissions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(
      `Failed to set public-link read permission on Drive file "${fileId}" (${res.status}): ${errText}`
    );
  }
}

/**
 * Direct Google Drive download URL (requires "anyone with link" reader permission).
 */
export function buildDriveDirectDownloadUrl(fileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
}

/**
 * Direct Google Drive image CDN URL for <img> rendering without Vercel bandwidth.
 */
export function buildDriveImageUrl(fileId: string, width = 1200): string {
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w${width}`;
}

/**
 * Stream a file from Google Drive for download (fallback if public-link sharing is restricted).
 */
export async function fetchDriveFileStream(fileId: string): Promise<Response> {
  const token = await getDriveAccessToken();
  return fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
}
