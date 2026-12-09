import type { BackupSnapshot, Folder } from '../types/notes';

export function countWordsAndChars(text: string): { words: number; chars: number } {
  const chars = text.length;
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  return { words, chars };
}

export function countFolderWords(folders: Folder[]): number {
  return folders.reduce((sum, folder) => {
    return (
      sum +
      folder.notes.reduce((noteSum, note) => noteSum + countWordsAndChars(note.content).words, 0)
    );
  }, 0);
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function dateStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}`;
}

export function exportNotesAsTxt(folders: Folder[]): void {
  const lines: string[] = [
    `PINNOTE — DUAL-SCREEN QUICK NOTES EXPORT`,
    `Generated: ${new Date().toLocaleString()}`,
    `========================================`,
    '',
  ];

  folders.forEach((folder) => {
    lines.push(`[FOLDER: ${folder.name}]`);
    lines.push('----------------------------------------');
    folder.notes.forEach((note, idx) => {
      lines.push(`${idx + 1}. ${note.title}`);
      lines.push(note.content.trim() ? note.content : '(Empty)');
      lines.push('');
    });
    lines.push('');
  });

  triggerDownload(`pinnote-notes-${dateStamp()}.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
}

export function exportNotesAsJson(folders: Folder[], activeFolderId: string): void {
  const payload = {
    app: 'PinNote',
    format: 'sticky-notes-pro-v1',
    exportedAt: new Date().toISOString(),
    activeFolderId,
    folders,
  };
  triggerDownload(
    `pinnote-notes-${dateStamp()}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8'
  );
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function createBackupSnapshot(
  folders: Folder[],
  activeFolderId: string,
  passphrase?: string,
  label?: string
): Promise<BackupSnapshot> {
  const now = Date.now();
  const rawPayload = JSON.stringify(
    {
      app: 'Sticky Notes Pro',
      format: 'sticky-notes-pro-snapshot-v1',
      createdAt: new Date(now).toISOString(),
      activeFolderId,
      folders,
    },
    null,
    2
  );

  const trimmedPass = passphrase?.trim() ?? '';
  let finalPayload = rawPayload;
  let encrypted = false;

  if (trimmedPass && typeof crypto !== 'undefined' && crypto.subtle) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(trimmedPass, salt);
    const cipherBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      new TextEncoder().encode(rawPayload)
    );
    finalPayload = JSON.stringify(
      {
        app: 'Sticky Notes Pro',
        format: 'sticky-notes-pro-encrypted-v1',
        algorithm: 'AES-256-GCM',
        kdf: 'PBKDF2-SHA256',
        salt: toBase64(salt),
        iv: toBase64(iv),
        ciphertext: toBase64(new Uint8Array(cipherBuffer)),
      },
      null,
      2
    );
    encrypted = true;
  }

  return {
    id: `snap-${now}`,
    createdAt: now,
    label: label?.trim() || (encrypted ? 'Encrypted Snapshot' : 'JSON Snapshot'),
    encrypted,
    folderCount: folders.length,
    totalWords: countFolderWords(folders),
    payload: finalPayload,
  };
}

export async function restoreFromSnapshotPayload(
  payload: string,
  passphrase?: string
): Promise<{ folders: Folder[]; activeFolderId: string }> {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(payload);
  } catch {
    throw new Error('Invalid JSON backup file.');
  }

  if (parsed.format === 'sticky-notes-pro-encrypted-v1') {
    const trimmedPass = passphrase?.trim() ?? '';
    if (!trimmedPass) {
      throw new Error('This snapshot is encrypted. Enter your passphrase to restore.');
    }
    if (typeof crypto === 'undefined' || !crypto.subtle) {
      throw new Error('Web Crypto API is unavailable in this context.');
    }
    try {
      const salt = fromBase64(String(parsed.salt));
      const iv = fromBase64(String(parsed.iv));
      const ciphertext = fromBase64(String(parsed.ciphertext));
      const key = await deriveAesKey(trimmedPass, salt);
      const plainBuffer = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as BufferSource },
        key,
        ciphertext as BufferSource
      );
      parsed = JSON.parse(new TextDecoder().decode(plainBuffer));
    } catch {
      throw new Error('Decryption failed. Check your passphrase and try again.');
    }
  }

  if (!Array.isArray(parsed.folders) || parsed.folders.length === 0) {
    throw new Error('Snapshot does not contain valid folders.');
  }

  const folders = parsed.folders as Folder[];
  const activeFolderId =
    typeof parsed.activeFolderId === 'string' &&
    folders.some((f) => f.id === parsed.activeFolderId)
      ? parsed.activeFolderId
      : folders[0].id;

  return { folders, activeFolderId };
}

export function downloadSnapshotFile(snapshot: BackupSnapshot): void {
  const suffix = snapshot.encrypted ? 'encrypted' : 'snapshot';
  triggerDownload(
    `sticky-notes-${suffix}-${snapshot.id}.json`,
    snapshot.payload,
    'application/json;charset=utf-8'
  );
}
