import type { Folder, ManualSyncQuotaState } from '../types/notes';
import type { PlanTier } from '../types/admin';
import { getFirebaseIdToken } from './googleAuth';
import { getCurrentSurface } from './syncEngine';

export const MANUAL_SYNC_DAILY_LIMIT = 3 as const;
const MANUAL_QUOTA_KEY_PREFIX = 'pinnote_manual_sync_quota_v1_';

export function getLocalDateKey(now = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function quotaStorageKey(googleSub: string): string {
  const safe = googleSub.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return `${MANUAL_QUOTA_KEY_PREFIX}${safe}`;
}

export function loadManualSyncQuotaSync(
  googleSub: string | null,
  now = new Date()
): ManualSyncQuotaState {
  const today = getLocalDateKey(now);
  const fresh: ManualSyncQuotaState = {
    dateKey: today,
    used: 0,
    limit: MANUAL_SYNC_DAILY_LIMIT,
    remaining: MANUAL_SYNC_DAILY_LIMIT,
    lastManualSyncAt: null,
  };
  if (!googleSub || typeof window === 'undefined') return fresh;

  try {
    const raw = window.localStorage.getItem(quotaStorageKey(googleSub));
    if (!raw) return fresh;
    const parsed = JSON.parse(raw) as Partial<ManualSyncQuotaState>;
    // Clean automatic reset on daily date boundary
    if (parsed.dateKey !== today) {
      window.localStorage.setItem(quotaStorageKey(googleSub), JSON.stringify(fresh));
      return fresh;
    }
    const used = Math.min(MANUAL_SYNC_DAILY_LIMIT, Math.max(0, Number(parsed.used) || 0));
    return {
      dateKey: today,
      used,
      limit: MANUAL_SYNC_DAILY_LIMIT,
      remaining: Math.max(0, MANUAL_SYNC_DAILY_LIMIT - used),
      lastManualSyncAt: typeof parsed.lastManualSyncAt === 'string' ? parsed.lastManualSyncAt : null,
    };
  } catch {
    return fresh;
  }
}

export function saveManualSyncQuotaSync(googleSub: string, quota: ManualSyncQuotaState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(quotaStorageKey(googleSub), JSON.stringify(quota));
    const g = globalThis as unknown as {
      chrome?: { storage?: { local?: { set?: (obj: Record<string, unknown>) => void } } };
    };
    g.chrome?.storage?.local?.set?.({ [quotaStorageKey(googleSub)]: quota });
  } catch {
    // Ignore quota storage errors
  }
}

export function consumeLocalManualSyncQuota(
  googleSub: string,
  now = new Date()
): { allowed: boolean; quota: ManualSyncQuotaState } {
  const current = loadManualSyncQuotaSync(googleSub, now);
  if (current.remaining <= 0) {
    return { allowed: false, quota: current };
  }
  const nextUsed = current.used + 1;
  const next: ManualSyncQuotaState = {
    dateKey: current.dateKey,
    used: nextUsed,
    limit: MANUAL_SYNC_DAILY_LIMIT,
    remaining: Math.max(0, MANUAL_SYNC_DAILY_LIMIT - nextUsed),
    lastManualSyncAt: now.toISOString(),
  };
  saveManualSyncQuotaSync(googleSub, next);
  return { allowed: true, quota: next };
}

export interface CloudSyncResponse {
  ok: boolean;
  source: 'server' | 'local-fallback';
  limitReached?: boolean;
  errorMessage?: string;
  folders?: Folder[];
  syncedAt?: number;
  manualQuota?: ManualSyncQuotaState;
}

async function authHeaders(): Promise<Record<string, string> | null> {
  const token = await getFirebaseIdToken();
  if (!token) return null;
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

/**
 * Automatic Sync Trigger #1: Pull & merge Google-sub cloud vault right after Google SSO login.
 * Never consumes the 3/day manual sync allowance.
 */
export async function syncOnGoogleLogin(
  googleSub: string,
  localFolders: Folder[],
  planTier: PlanTier
): Promise<CloudSyncResponse> {
  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') {
    return {
      ok: true,
      source: 'local-fallback',
      syncedAt: Date.now(),
      manualQuota: loadManualSyncQuotaSync(googleSub),
    };
  }

  const headers = await authHeaders();
  if (!headers) {
    return {
      ok: true,
      source: 'local-fallback',
      syncedAt: Date.now(),
      manualQuota: loadManualSyncQuotaSync(googleSub),
    };
  }

  try {
    const resp = await fetch('/api/v1/sync/login', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        folders: localFolders,
        planTier,
        originSurface: getCurrentSurface(),
        dateKey: getLocalDateKey(),
      }),
    });
    const json = (await resp.json()) as {
      ok?: boolean;
      data?: {
        folders?: Folder[];
        syncedAt?: number;
        manualQuota?: ManualSyncQuotaState;
      };
      error?: { message?: string };
    };
    if (!resp.ok || !json.ok || !json.data) {
      return {
        ok: false,
        source: 'server',
        errorMessage: json.error?.message || 'Login sync failed',
      };
    }
    if (json.data.manualQuota) {
      saveManualSyncQuotaSync(googleSub, json.data.manualQuota);
    }
    return {
      ok: true,
      source: 'server',
      folders: Array.isArray(json.data.folders) ? json.data.folders : undefined,
      syncedAt: json.data.syncedAt ?? Date.now(),
      manualQuota: json.data.manualQuota ?? loadManualSyncQuotaSync(googleSub),
    };
  } catch {
    return {
      ok: false,
      source: 'server',
      errorMessage: 'Network error during login sync',
    };
  }
}

/**
 * Automatic Sync Trigger #2: Debounced / immediate sync right after note edits/mutations.
 * Never consumes the 3/day manual sync allowance.
 */
export async function syncAfterNoteEdit(
  googleSub: string,
  folders: Folder[],
  planTier: PlanTier
): Promise<CloudSyncResponse> {
  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') {
    return {
      ok: true,
      source: 'local-fallback',
      syncedAt: Date.now(),
      manualQuota: loadManualSyncQuotaSync(googleSub),
    };
  }

  const headers = await authHeaders();
  if (!headers) {
    return {
      ok: true,
      source: 'local-fallback',
      syncedAt: Date.now(),
      manualQuota: loadManualSyncQuotaSync(googleSub),
    };
  }

  try {
    const resp = await fetch('/api/v1/sync/auto', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        folders,
        planTier,
        originSurface: getCurrentSurface(),
        dateKey: getLocalDateKey(),
      }),
    });
    const json = (await resp.json()) as {
      ok?: boolean;
      data?: {
        syncedAt?: number;
        manualQuota?: ManualSyncQuotaState;
      };
      error?: { message?: string };
    };
    if (!resp.ok || !json.ok || !json.data) {
      return {
        ok: false,
        source: 'server',
        errorMessage: json.error?.message || 'Auto-sync failed',
      };
    }
    if (json.data.manualQuota) {
      saveManualSyncQuotaSync(googleSub, json.data.manualQuota);
    }
    return {
      ok: true,
      source: 'server',
      syncedAt: json.data.syncedAt ?? Date.now(),
      manualQuota: json.data.manualQuota ?? loadManualSyncQuotaSync(googleSub),
    };
  } catch {
    return {
      ok: false,
      source: 'server',
      errorMessage: 'Network error during auto-sync',
    };
  }
}

/**
 * Manual On-Demand Sync (Strictly capped at 3 times per day per signed-in Google account).
 * Enforced on both server (`POST /api/v1/sync/manual`) and local/extension quota state.
 */
export async function triggerManualAccountSync(
  googleSub: string,
  folders: Folder[],
  planTier: PlanTier
): Promise<CloudSyncResponse> {
  const localCheck = loadManualSyncQuotaSync(googleSub);
  if (localCheck.remaining <= 0) {
    return {
      ok: false,
      source: 'local-fallback',
      limitReached: true,
      manualQuota: localCheck,
      errorMessage: 'Daily manual sync limit reached (3/3 used today). Resets tomorrow.',
    };
  }

  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') {
    const consumed = consumeLocalManualSyncQuota(googleSub);
    return {
      ok: consumed.allowed,
      source: 'local-fallback',
      limitReached: !consumed.allowed,
      syncedAt: Date.now(),
      manualQuota: consumed.quota,
    };
  }

  const headers = await authHeaders();
  if (!headers) {
    const consumed = consumeLocalManualSyncQuota(googleSub);
    return {
      ok: consumed.allowed,
      source: 'local-fallback',
      limitReached: !consumed.allowed,
      syncedAt: Date.now(),
      manualQuota: consumed.quota,
    };
  }

  try {
    const resp = await fetch('/api/v1/sync/manual', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        folders,
        planTier,
        originSurface: getCurrentSurface(),
        dateKey: getLocalDateKey(),
      }),
    });
    const json = (await resp.json()) as {
      ok?: boolean;
      data?: {
        folders?: Folder[];
        syncedAt?: number;
        manualQuota?: ManualSyncQuotaState;
      };
      error?: { code?: string; message?: string; manualQuota?: ManualSyncQuotaState };
    };

    if (resp.status === 429 && json.error?.code === 'MANUAL_SYNC_LIMIT_REACHED') {
      const serverQuota: ManualSyncQuotaState = json.error.manualQuota ?? {
        dateKey: getLocalDateKey(),
        used: MANUAL_SYNC_DAILY_LIMIT,
        limit: MANUAL_SYNC_DAILY_LIMIT,
        remaining: 0,
        lastManualSyncAt: localCheck.lastManualSyncAt,
      };
      saveManualSyncQuotaSync(googleSub, serverQuota);
      return {
        ok: false,
        source: 'server',
        limitReached: true,
        manualQuota: serverQuota,
        errorMessage: json.error.message || 'Daily manual sync limit reached (3/3 used today).',
      };
    }

    if (!resp.ok || !json.ok || !json.data) {
      return {
        ok: false,
        source: 'server',
        errorMessage: json.error?.message || 'Manual sync failed. Please retry.',
      };
    }

    if (json.data.manualQuota) {
      saveManualSyncQuotaSync(googleSub, json.data.manualQuota);
    }

    return {
      ok: true,
      source: 'server',
      folders: Array.isArray(json.data.folders) ? json.data.folders : undefined,
      syncedAt: json.data.syncedAt ?? Date.now(),
      manualQuota: json.data.manualQuota ?? loadManualSyncQuotaSync(googleSub),
    };
  } catch {
    return {
      ok: false,
      source: 'server',
      errorMessage: 'Unable to reach cloud sync server — check connection and retry.',
    };
  }
}

export interface StorageAuditItem {
  layer: string;
  active: boolean;
  scope: string;
  summary: string;
}

export const CURRENT_SYNC_STORAGE_AUDIT: readonly StorageAuditItem[] = [
  {
    layer: 'Browser Local Storage (PWA)',
    active: true,
    scope: 'Device · Instant 0ms Auto-Save',
    summary:
      'Active folders and per-Google-sub vaults (localStorage) ensure zero-latency offline writing and instant reload durability.',
  },
  {
    layer: 'Chrome Extension Storage & MV3 Bridge',
    active: true,
    scope: 'chrome.storage.local + Same-Origin Bridge',
    summary:
      'Shares folders, quick-capture clips, and verified session metadata (never raw tokens) between PWA tabs and the Chrome Extension.',
  },
  {
    layer: 'App Backend Cloud Vault (/api/v1/sync/*)',
    active: true,
    scope: 'Keyed strictly by verified Google sub ID',
    summary:
      'Authenticated via Firebase Google ID token; runs auto-sync on Google login, auto-sync after note edits, and server-enforced 3/day manual sync.',
  },
  {
    layer: 'Gmail / Email Inbox Storage',
    active: false,
    scope: 'Explicitly Excluded (Zero Gmail Scopes)',
    summary:
      'PinNote never requests Gmail permissions and never writes notes into Gmail drafts or inbox messages. Only userinfo.email & profile scopes are used.',
  },
];

export const ALTERNATIVE_SYNC_APPROACHES: readonly {
  name: string;
  fit: string;
  tradeoff: string;
}[] = [
  {
    name: 'Local-First + Backend Vault per Google sub (Active)',
    fit: 'Best default for fast PWAs + Chrome Extensions',
    tradeoff: 'Instant 0ms offline writes, clean conflict merging, and server-enforced rate/quota controls.',
  },
  {
    name: 'Managed Cloud Database (Firestore / Postgres per sub)',
    fit: 'Drop-in durable multi-region upgrade behind /api/v1/sync/*',
    tradeoff: 'Preserves exact client API & Google sub partitioning when scaling beyond single-node storage.',
  },
  {
    name: 'User-Controlled Encrypted Backup (AES-256 / Drive AppData)',
    fit: 'Zero-knowledge personal archive without touching Gmail',
    tradeoff: 'Already supported via PinNote AES-256 JSON Snapshots; optional Drive appDataFolder keeps user Drive clean.',
  },
];
