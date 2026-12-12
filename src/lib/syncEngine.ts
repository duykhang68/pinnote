import type {
  Folder,
  NoteSlot,
  QuickCaptureClipPayload,
  SyncConflictItem,
  SyncHealthStatus,
} from '../types/notes';
import type {
  ActivationLifecycleStatus,
  AdminStoreState,
  AdminUserRecord,
  PaymentOrder,
  PlanTier,
  UserRole,
} from '../types/admin';
import type { GoogleUserProfile } from './googleAuth';
import { isChromeExtensionContext, STORAGE_KEY } from './storageAdapter';
import { ADMIN_STORAGE_KEY } from './adminStore';

export const SYNC_CHANNEL_NAME = 'pinnote_sync_bus_v1';
export const SYNC_SESSION_STORAGE_KEY = 'pinnote_sync_session_envelope_v1';
export const SYNC_CLIP_QUEUE_KEY = 'pinnote_extension_clip_queue_v1';
export const SYNC_VAULT_PREFIX = 'pinnote_sub_vault_v1_';
export const EXT_BRIDGE_SOURCE_PWA = 'PINNOTE_PWA_BRIDGE';
export const EXT_BRIDGE_SOURCE_EXT = 'PINNOTE_EXT_BRIDGE';

export interface SyncSessionEnvelope {
  version: 1;
  authenticated: boolean;
  sub: string | null;
  email: string | null;
  name: string | null;
  picture: string | null;
  effectiveRole: UserRole;
  planTier: PlanTier;
  entitlementStatus: ActivationLifecycleStatus;
  originSurface: 'pwa' | 'extension';
  syncedAt: number;
  sessionExpiresAt: number | null;
  senderId: string;
}

export interface SubNoteVaultSnapshot {
  version: 1;
  googleSub: string;
  updatedAt: number;
  originSurface: 'pwa' | 'extension';
  folders: Folder[];
}

export type SyncBusEvent =
  | { type: 'SESSION_SYNC'; senderId: string; envelope: SyncSessionEnvelope }
  | { type: 'SESSION_SIGNED_OUT'; senderId: string; signedOutAt: number }
  | {
      type: 'NOTES_SYNC';
      senderId: string;
      googleSub: string | null;
      folders: Folder[];
      updatedAt: number;
      originSurface: 'pwa' | 'extension';
    }
  | {
      type: 'ENTITLEMENT_SYNC';
      senderId: string;
      targetSub?: string;
      targetEmail?: string;
      updatedAt: number;
    }
  | {
      type: 'QUICK_CAPTURE_CLIP';
      senderId: string;
      clip: QuickCaptureClipPayload;
    };

export interface AccountEntitlementSnapshot {
  planTier: PlanTier;
  effectiveRole: UserRole;
  status: ActivationLifecycleStatus;
  latestOrder: PaymentOrder | null;
  userRecord: AdminUserRecord | null;
  isLocked: boolean;
}

const CLIENT_SENDER_ID = `surface-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function getCurrentSurface(): 'pwa' | 'extension' {
  return isChromeExtensionContext() ? 'extension' : 'pwa';
}

export function getSyncSenderId(): string {
  return CLIENT_SENDER_ID;
}

interface ChromeStorageChange {
  oldValue?: unknown;
  newValue?: unknown;
}

interface ChromeBridgeGlobal {
  storage?: {
    local?: {
      get: (keys: string[], cb: (result: Record<string, unknown>) => void) => void;
      set: (items: Record<string, unknown>, cb?: () => void) => void;
      remove: (keys: string[], cb?: () => void) => void;
    };
    onChanged?: {
      addListener: (cb: (changes: Record<string, ChromeStorageChange>, areaName: string) => void) => void;
      removeListener: (cb: (changes: Record<string, ChromeStorageChange>, areaName: string) => void) => void;
    };
  };
}

function getChromeGlobal(): ChromeBridgeGlobal | null {
  try {
    const g = globalThis as unknown as { chrome?: ChromeBridgeGlobal };
    return g.chrome ?? null;
  } catch {
    return null;
  }
}

function vaultKeyForSub(sub: string): string {
  const safeSub = sub.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return `${SYNC_VAULT_PREFIX}${safeSub}`;
}

export function sanitizeClipUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function sanitizeClipTags(rawTags: string[]): string[] {
  const clean: string[] = [];
  const seen = new Set<string>();
  for (const tag of rawTags) {
    const normalized = tag.trim().replace(/^#+/, '').slice(0, 24);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(normalized);
    if (clean.length >= 6) break;
  }
  return clean;
}

/**
 * Resolves the live entitlement state for a signed-in Google account (`sub` first, then verified `email`)
 * directly from the authoritative Admin directory & activation orders queue.
 */
export function resolveAccountEntitlement(
  profile: GoogleUserProfile | null,
  adminState: AdminStoreState,
  localLicenseActive: boolean,
  localLicensePlan: string,
  localLicenseStatus?: ActivationLifecycleStatus
): AccountEntitlementSnapshot {
  if (!profile) {
    if (localLicenseActive) {
      const isLifetime = localLicensePlan.toLowerCase().includes('lifetime');
      return {
        planTier: isLifetime ? 'Lifetime' : 'Pro Yearly',
        effectiveRole: isLifetime ? 'lifetime' : 'pro',
        status: localLicenseStatus ?? 'active',
        latestOrder: null,
        userRecord: null,
        isLocked: false,
      };
    }
    return {
      planTier: 'Free',
      effectiveRole: 'guest',
      status: 'active',
      latestOrder: null,
      userRecord: null,
      isLocked: false,
    };
  }

  const normalizedSub = profile.sub.trim().toLowerCase();
  const normalizedEmail = profile.email.trim().toLowerCase();

  const userRecord =
    adminState.users.find(
      (u) => u.googleSub && u.googleSub.trim().toLowerCase() === normalizedSub
    ) ??
    adminState.users.find((u) => u.email.trim().toLowerCase() === normalizedEmail) ??
    null;

  const matchingOrders = adminState.orders
    .filter((o) => {
      const subMatch = o.googleSub && o.googleSub.trim().toLowerCase() === normalizedSub;
      const emailMatch = o.userEmail.trim().toLowerCase() === normalizedEmail;
      return Boolean(subMatch || emailMatch);
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const latestOrder = matchingOrders[0] ?? null;

  if (profile.isAdmin) {
    return {
      planTier: 'Lifetime',
      effectiveRole: 'admin',
      status: 'active',
      latestOrder,
      userRecord,
      isLocked: false,
    };
  }

  if (userRecord?.status === 'Locked') {
    return {
      planTier: 'Free',
      effectiveRole: 'free',
      status: 'revoked',
      latestOrder,
      userRecord,
      isLocked: true,
    };
  }

  // Authoritative status from userRecord or latest activation order
  if (userRecord) {
    const recStatus: ActivationLifecycleStatus =
      userRecord.entitlementStatus ??
      (latestOrder?.status === 'Pending' && userRecord.planTier === 'Free'
        ? 'pending'
        : latestOrder?.status === 'Rejected' && userRecord.planTier === 'Free'
          ? 'rejected'
          : latestOrder?.status === 'Revoked' && userRecord.planTier === 'Free'
            ? 'revoked'
            : 'active');

    if (
      recStatus === 'active' &&
      (userRecord.planTier === 'Lifetime' ||
        userRecord.planTier === 'Pro Yearly' ||
        userRecord.planTier === 'Pro Monthly')
    ) {
      return {
        planTier: userRecord.planTier,
        effectiveRole: userRecord.planTier === 'Lifetime' ? 'lifetime' : 'pro',
        status: 'active',
        latestOrder,
        userRecord,
        isLocked: false,
      };
    }

    if (recStatus === 'pending' || recStatus === 'rejected' || recStatus === 'revoked' || recStatus === 'expired') {
      return {
        planTier: 'Free',
        effectiveRole: 'free',
        status: recStatus,
        latestOrder,
        userRecord,
        isLocked: false,
      };
    }
  }

  if (latestOrder) {
    if (latestOrder.status === 'Approved') {
      return {
        planTier: latestOrder.planTier,
        effectiveRole: latestOrder.planTier === 'Lifetime' ? 'lifetime' : 'pro',
        status: 'active',
        latestOrder,
        userRecord,
        isLocked: false,
      };
    }
    if (latestOrder.status === 'Pending') {
      return {
        planTier: 'Free',
        effectiveRole: 'free',
        status: 'pending',
        latestOrder,
        userRecord,
        isLocked: false,
      };
    }
    if (latestOrder.status === 'Rejected' || latestOrder.status === 'Revoked') {
      return {
        planTier: 'Free',
        effectiveRole: 'free',
        status: latestOrder.status === 'Revoked' ? 'revoked' : 'rejected',
        latestOrder,
        userRecord,
        isLocked: false,
      };
    }
  }

  if (localLicenseActive) {
    const isLifetime = localLicensePlan.toLowerCase().includes('lifetime');
    return {
      planTier: isLifetime ? 'Lifetime' : 'Pro Yearly',
      effectiveRole: isLifetime ? 'lifetime' : 'pro',
      status: localLicenseStatus ?? 'active',
      latestOrder,
      userRecord,
      isLocked: false,
    };
  }

  return {
    planTier: 'Free',
    effectiveRole: 'free',
    status: 'active',
    latestOrder,
    userRecord,
    isLocked: false,
  };
}

/**
 * Deterministic LWW merge with concurrent edit conflict detection across PWA & Extension folders/notes.
 * Never deletes notes unexpectedly; respects `updatedAt` and `deletedAt` timestamps.
 */
export function mergeFoldersWithConflictDetection(
  localFolders: Folder[],
  remoteFolders: Folder[],
  remoteSurface: 'pwa' | 'extension'
): {
  merged: Folder[];
  conflicts: SyncConflictItem[];
  changed: boolean;
} {
  const localMap = new Map<string, Folder>();
  for (const f of localFolders) {
    localMap.set(f.id, f);
  }

  const mergedMap = new Map<string, Folder>(localMap);
  const conflicts: SyncConflictItem[] = [];
  let changed = false;

  // Concurrent conflict window: edits within 20s on different surfaces with diverging non-empty content
  const CONFLICT_WINDOW_MS = 20_000;

  for (const remoteFolder of remoteFolders) {
    const localFolder = localMap.get(remoteFolder.id);
    if (!localFolder) {
      if (!remoteFolder.deletedAt) {
        mergedMap.set(remoteFolder.id, remoteFolder);
        changed = true;
      }
      continue;
    }

    // Folder-level tombstone handling
    if (
      remoteFolder.deletedAt &&
      (!localFolder.updatedAt || remoteFolder.deletedAt >= localFolder.updatedAt)
    ) {
      if (!localFolder.isDefault) {
        mergedMap.delete(remoteFolder.id);
        changed = true;
      }
      continue;
    }

    const nextNotes = [...localFolder.notes] as [NoteSlot, NoteSlot, NoteSlot];
    let folderChanged = false;

    for (let i = 0; i < 3; i++) {
      const idx = i as 0 | 1 | 2;
      const localNote = localFolder.notes[idx];
      const remoteNote = remoteFolder.notes[idx];
      if (!remoteNote) continue;

      const contentDiffers =
        localNote.title !== remoteNote.title ||
        localNote.content !== remoteNote.content ||
        Boolean(localNote.pinned) !== Boolean(remoteNote.pinned) ||
        JSON.stringify(localNote.tags ?? []) !== JSON.stringify(remoteNote.tags ?? []) ||
        (localNote.deletedAt ?? null) !== (remoteNote.deletedAt ?? null);

      if (!contentDiffers) continue;

      const delta = Math.abs(localNote.updatedAt - remoteNote.updatedAt);
      const bothNonEmpty =
        localNote.content.trim().length > 0 &&
        remoteNote.content.trim().length > 0 &&
        localNote.content !== remoteNote.content;
      const crossSurface =
        localNote.sourceSurface &&
        remoteNote.sourceSurface &&
        localNote.sourceSurface !== remoteNote.sourceSurface;

      if (bothNonEmpty && crossSurface && delta <= CONFLICT_WINDOW_MS) {
        conflicts.push({
          id: `${remoteFolder.id}-slot-${idx}-${remoteNote.updatedAt}`,
          folderId: remoteFolder.id,
          folderName: localFolder.name,
          slotIndex: idx,
          localNote,
          remoteNote,
          detectedAt: Date.now(),
          remoteSurface,
        });
        continue;
      }

      if (remoteNote.updatedAt > localNote.updatedAt) {
        nextNotes[idx] = {
          ...remoteNote,
          slotIndex: idx,
        };
        folderChanged = true;
      }
    }

    if (folderChanged) {
      mergedMap.set(remoteFolder.id, {
        ...localFolder,
        name:
          (remoteFolder.updatedAt ?? 0) > (localFolder.updatedAt ?? 0)
            ? remoteFolder.name
            : localFolder.name,
        updatedAt: Math.max(localFolder.updatedAt ?? 0, remoteFolder.updatedAt ?? 0, Date.now()),
        notes: nextNotes,
      });
      changed = true;
    }
  }

  return {
    merged: Array.from(mergedMap.values()),
    conflicts,
    changed,
  };
}

/**
 * Applies a Quick-Capture / Chrome Extension web clip cleanly into a target folder's note slot,
 * preserving existing notes and appending safely with sanitized URL & tags.
 */
export function applyQuickCaptureClip(
  folders: Folder[],
  clip: QuickCaptureClipPayload
): {
  folders: Folder[];
  targetFolderId: string;
  targetSlotIndex: 0 | 1 | 2;
} {
  const safeUrl = sanitizeClipUrl(clip.sourceUrl);
  const safeTags = sanitizeClipTags(clip.tags);
  const targetFolder =
    folders.find((f) => f.id === clip.targetFolderId) ??
    folders.find((f) => f.id === 'quick') ??
    folders[0];

  // Prefer an empty slot, otherwise Clipboard slot (index 2) or slot 0
  let targetSlotIndex: 0 | 1 | 2 = 2;
  const emptyIdx = targetFolder.notes.findIndex(
    (n) => n.content.trim().length === 0 && !n.deletedAt
  );
  if (emptyIdx === 0 || emptyIdx === 1 || emptyIdx === 2) {
    targetSlotIndex = emptyIdx;
  }

  const stamp = new Date(clip.capturedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  const clipLines: string[] = [];
  if (clip.title.trim()) {
    clipLines.push(`### ${clip.title.trim()}`);
  }
  if (clip.text.trim()) {
    clipLines.push(clip.text.trim());
  }
  if (safeUrl) {
    clipLines.push(`- Source: [${safeUrl}](${safeUrl}) (${stamp})`);
  } else {
    clipLines.push(`> Captured via ${clip.originSurface === 'extension' ? 'Chrome Extension' : 'Quick Capture'} at ${stamp}`);
  }
  const formattedBlock = clipLines.join('\n');

  const updatedFolders = folders.map((folder) => {
    if (folder.id !== targetFolder.id) return folder;
    const nextNotes = [...folder.notes] as [NoteSlot, NoteSlot, NoteSlot];
    const current = nextNotes[targetSlotIndex];
    const existingBody = current.content.trim();
    const mergedTags = sanitizeClipTags([...(current.tags ?? []), ...safeTags]);

    nextNotes[targetSlotIndex] = {
      ...current,
      title:
        !existingBody && clip.title.trim()
          ? clip.title.trim().slice(0, 36)
          : current.title,
      content: existingBody ? `${existingBody}\n\n---\n${formattedBlock}` : formattedBlock,
      pinned: clip.pinned ? true : Boolean(current.pinned),
      tags: mergedTags,
      deletedAt: null,
      updatedAt: Date.now(),
      sourceSurface: clip.originSurface,
    };

    return {
      ...folder,
      updatedAt: Date.now(),
      notes: nextNotes,
    };
  });

  return {
    folders: updatedFolders,
    targetFolderId: targetFolder.id,
    targetSlotIndex,
  };
}

/**
 * Saves per-Google-sub workspace vault snapshot (localStorage + chrome.storage.local mirror).
 */
export function saveSubVaultSnapshot(
  googleSub: string,
  folders: Folder[],
  originSurface: 'pwa' | 'extension' = getCurrentSurface()
): SubNoteVaultSnapshot {
  const snapshot: SubNoteVaultSnapshot = {
    version: 1,
    googleSub,
    updatedAt: Date.now(),
    originSurface,
    folders,
  };
  const key = vaultKeyForSub(googleSub);
  const serialized = JSON.stringify(snapshot);
  try {
    window.localStorage.setItem(key, serialized);
  } catch {
    // Ignore storage quota errors
  }

  const chromeGlobal = getChromeGlobal();
  if (chromeGlobal?.storage?.local) {
    try {
      chromeGlobal.storage.local.set({ [key]: serialized });
    } catch {
      // Ignore extension storage quota errors
    }
  }
  return snapshot;
}

export function loadSubVaultSnapshotSync(googleSub: string): SubNoteVaultSnapshot | null {
  try {
    const raw = window.localStorage.getItem(vaultKeyForSub(googleSub));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SubNoteVaultSnapshot>;
    if (!parsed || !Array.isArray(parsed.folders)) return null;
    return {
      version: 1,
      googleSub,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      originSurface: parsed.originSurface === 'extension' ? 'extension' : 'pwa',
      folders: parsed.folders,
    };
  } catch {
    return null;
  }
}

export async function loadSubVaultFromChromeStorage(
  googleSub: string
): Promise<SubNoteVaultSnapshot | null> {
  const chromeGlobal = getChromeGlobal();
  if (!chromeGlobal?.storage?.local) return null;
  const key = vaultKeyForSub(googleSub);
  return new Promise((resolve) => {
    try {
      chromeGlobal.storage!.local!.get([key], (res) => {
        const raw = res?.[key];
        if (!raw) {
          resolve(null);
          return;
        }
        const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Partial<SubNoteVaultSnapshot>;
        if (!parsed || !Array.isArray(parsed.folders)) {
          resolve(null);
          return;
        }
        resolve({
          version: 1,
          googleSub,
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
          originSurface: parsed.originSurface === 'extension' ? 'extension' : 'pwa',
          folders: parsed.folders,
        });
      });
    } catch {
      resolve(null);
    }
  });
}

let sharedChannel: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return sharedChannel;
}

/**
 * Publishes non-sensitive session state across PWA tabs, chrome.storage.local, and MV3 content-script bridge.
 * Strictly NEVER includes raw OAuth access tokens.
 */
export function publishSessionEnvelope(envelope: Omit<SyncSessionEnvelope, 'senderId'>): void {
  const payload: SyncSessionEnvelope = {
    ...envelope,
    senderId: CLIENT_SENDER_ID,
  };
  const serialized = JSON.stringify(payload);

  try {
    window.localStorage.setItem(SYNC_SESSION_STORAGE_KEY, serialized);
  } catch {
    // Ignore quota errors
  }

  const chromeGlobal = getChromeGlobal();
  if (chromeGlobal?.storage?.local) {
    try {
      chromeGlobal.storage.local.set({ [SYNC_SESSION_STORAGE_KEY]: payload });
    } catch {
      // Ignore extension errors
    }
  }

  const ch = getBroadcastChannel();
  if (ch) {
    try {
      ch.postMessage({
        type: 'SESSION_SYNC',
        senderId: CLIENT_SENDER_ID,
        envelope: payload,
      } satisfies SyncBusEvent);
    } catch {
      // Ignore closed channel
    }
  }

  // Relay to Chrome Extension content script strictly on same origin
  if (typeof window !== 'undefined' && window.location.origin !== 'null') {
    try {
      window.postMessage(
        {
          source: EXT_BRIDGE_SOURCE_PWA,
          event: {
            type: 'SESSION_SYNC',
            senderId: CLIENT_SENDER_ID,
            envelope: payload,
          },
        },
        window.location.origin
      );
    } catch {
      // Ignore restricted frame contexts
    }
  }
}

export function broadcastSyncEvent(event: SyncBusEvent): void {
  const ch = getBroadcastChannel();
  if (ch) {
    try {
      ch.postMessage(event);
    } catch {
      // Ignore channel error
    }
  }

  if (typeof window !== 'undefined' && window.location.origin !== 'null') {
    try {
      window.postMessage(
        {
          source: EXT_BRIDGE_SOURCE_PWA,
          event,
        },
        window.location.origin
      );
    } catch {
      // Ignore postMessage restriction
    }
  }
}

export function drainQueuedExtensionClips(): QuickCaptureClipPayload[] {
  const clips: QuickCaptureClipPayload[] = [];
  try {
    const raw = window.localStorage.getItem(SYNC_CLIP_QUEUE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object' && typeof item.text === 'string') {
            clips.push({
              id: typeof item.id === 'string' ? item.id : `clip-${Date.now()}`,
              title: typeof item.title === 'string' ? item.title : 'Web Clip',
              text: item.text,
              sourceUrl: sanitizeClipUrl(typeof item.sourceUrl === 'string' ? item.sourceUrl : undefined),
              tags: Array.isArray(item.tags) ? sanitizeClipTags(item.tags) : ['clip'],
              pinned: Boolean(item.pinned),
              targetFolderId: typeof item.targetFolderId === 'string' ? item.targetFolderId : undefined,
              capturedAt: typeof item.capturedAt === 'number' ? item.capturedAt : Date.now(),
              originSurface: item.originSurface === 'extension' ? 'extension' : 'pwa',
            });
          }
        }
      }
      window.localStorage.removeItem(SYNC_CLIP_QUEUE_KEY);
    }
  } catch {
    // Ignore malformed queue
  }
  return clips;
}

export interface SyncSubscriptionHandlers {
  onRemoteNotes: (folders: Folder[], remoteSurface: 'pwa' | 'extension', googleSub: string | null) => void;
  onRemoteAdminUpdated: () => void;
  onRemoteSessionSignedOut: () => void;
  onQuickCaptureClip: (clip: QuickCaptureClipPayload) => void;
}

/**
 * Subscribes to cross-tab BroadcastChannel, localStorage storage events, chrome.storage.onChanged,
 * and strict same-origin Extension bridge postMessages.
 */
export function subscribeCrossSurfaceSync(handlers: SyncSubscriptionHandlers): () => void {
  const cleanups: Array<() => void> = [];

  // 1. BroadcastChannel (instant same-origin PWA tabs + side-panel)
  const ch = getBroadcastChannel();
  if (ch) {
    const onChannelMessage = (e: MessageEvent<SyncBusEvent>) => {
      const data = e.data;
      if (!data || typeof data !== 'object' || data.senderId === CLIENT_SENDER_ID) return;
      if (data.type === 'NOTES_SYNC' && Array.isArray(data.folders)) {
        handlers.onRemoteNotes(data.folders, data.originSurface, data.googleSub);
      } else if (data.type === 'ENTITLEMENT_SYNC') {
        handlers.onRemoteAdminUpdated();
      } else if (data.type === 'SESSION_SIGNED_OUT') {
        handlers.onRemoteSessionSignedOut();
      } else if (data.type === 'QUICK_CAPTURE_CLIP' && data.clip) {
        handlers.onQuickCaptureClip(data.clip);
      }
    };
    ch.addEventListener('message', onChannelMessage);
    cleanups.push(() => ch.removeEventListener('message', onChannelMessage));
  }

  // 2. Window storage events (fallback when BroadcastChannel unavailable across tabs)
  if (typeof window !== 'undefined') {
    const onStorage = (e: StorageEvent) => {
      if (!e.key || !e.newValue) return;
      if (e.key === ADMIN_STORAGE_KEY) {
        handlers.onRemoteAdminUpdated();
      } else if (e.key === STORAGE_KEY) {
        try {
          const parsed = JSON.parse(e.newValue) as { folders?: Folder[] };
          if (Array.isArray(parsed.folders)) {
            handlers.onRemoteNotes(parsed.folders, 'pwa', null);
          }
        } catch {
          // Ignore invalid JSON
        }
      } else if (e.key.startsWith(SYNC_VAULT_PREFIX)) {
        try {
          const parsed = JSON.parse(e.newValue) as SubNoteVaultSnapshot;
          if (Array.isArray(parsed.folders)) {
            handlers.onRemoteNotes(parsed.folders, parsed.originSurface, parsed.googleSub);
          }
        } catch {
          // Ignore invalid JSON
        }
      } else if (e.key === SYNC_CLIP_QUEUE_KEY) {
        const queued = drainQueuedExtensionClips();
        for (const clip of queued) {
          handlers.onQuickCaptureClip(clip);
        }
      }
    };
    window.addEventListener('storage', onStorage);
    cleanups.push(() => window.removeEventListener('storage', onStorage));

    // 3. Strict same-origin window.postMessage listener for Chrome Extension MV3 content-script bridge
    const onWindowMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const payload = e.data as { source?: string; event?: SyncBusEvent } | null;
      if (!payload || payload.source !== EXT_BRIDGE_SOURCE_EXT || !payload.event) return;
      const evt = payload.event;
      if (evt.senderId === CLIENT_SENDER_ID) return;
      if (evt.type === 'NOTES_SYNC' && Array.isArray(evt.folders)) {
        handlers.onRemoteNotes(evt.folders, 'extension', evt.googleSub);
      } else if (evt.type === 'ENTITLEMENT_SYNC') {
        handlers.onRemoteAdminUpdated();
      } else if (evt.type === 'SESSION_SIGNED_OUT') {
        handlers.onRemoteSessionSignedOut();
      } else if (evt.type === 'QUICK_CAPTURE_CLIP' && evt.clip) {
        handlers.onQuickCaptureClip(evt.clip);
      }
    };
    window.addEventListener('message', onWindowMessage);
    cleanups.push(() => window.removeEventListener('message', onWindowMessage));
  }

  // 4. chrome.storage.onChanged (when running inside Chrome Extension MV3)
  const chromeGlobal = getChromeGlobal();
  if (chromeGlobal?.storage?.onChanged) {
    const onChromeChanged = (changes: Record<string, ChromeStorageChange>, areaName: string) => {
      if (areaName !== 'local') return;
      if (changes[ADMIN_STORAGE_KEY]?.newValue) {
        handlers.onRemoteAdminUpdated();
      }
      if (changes[STORAGE_KEY]?.newValue) {
        try {
          const raw = changes[STORAGE_KEY].newValue;
          const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as { folders?: Folder[] };
          if (Array.isArray(parsed.folders)) {
            handlers.onRemoteNotes(parsed.folders, 'extension', null);
          }
        } catch {
          // Ignore malformed payload
        }
      }
      if (changes[SYNC_CLIP_QUEUE_KEY]?.newValue) {
        const raw = changes[SYNC_CLIP_QUEUE_KEY].newValue;
        const list = Array.isArray(raw) ? raw : [];
        for (const item of list) {
          if (item && typeof item === 'object' && typeof (item as QuickCaptureClipPayload).text === 'string') {
            handlers.onQuickCaptureClip(item as QuickCaptureClipPayload);
          }
        }
        chromeGlobal.storage?.local?.remove([SYNC_CLIP_QUEUE_KEY]);
      }
    };
    chromeGlobal.storage.onChanged.addListener(onChromeChanged);
    cleanups.push(() => chromeGlobal.storage?.onChanged?.removeListener(onChromeChanged));
  }

  return () => {
    for (const fn of cleanups) {
      fn();
    }
  };
}

export function formatSyncStatusLabel(
  status: SyncHealthStatus,
  pendingCount: number,
  conflictCount: number,
  locale: 'vi' | 'en' = 'vi',
  syncedAt: number | null = null
): string {
  const stamp = syncedAt
    ? ' · ' + new Date(syncedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '';
  if (locale === 'en') {
    switch (status) {
      case 'syncing':
        return 'Saving…';
      case 'offline':
        return pendingCount > 0 ? `Unsaved changes (${pendingCount})` : 'Unsaved changes';
      case 'pending':
        return pendingCount > 0 ? `Unsaved changes (${pendingCount})` : 'Unsaved changes';
      case 'retry':
        return 'Sync failed';
      case 'conflict':
        return `Conflict (${conflictCount})`;
      default:
        return `Synced${stamp}`;
    }
  }
  switch (status) {
    case 'syncing':
      return 'Đang lưu…';
    case 'offline':
      return pendingCount > 0 ? `Chưa lưu (${pendingCount})` : 'Chưa lưu';
    case 'pending':
      return pendingCount > 0 ? `Chưa lưu (${pendingCount}) thay đổi` : 'Chưa lưu thay đổi';
    case 'retry':
      return 'Đồng bộ thất bại';
    case 'conflict':
      return `Xung đột (${conflictCount})`;
    default:
      return `Đã đồng bộ${stamp}`;
  }
}
