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
  /**
   * True when no sync backend answered (static hosting such as GitHub Pages
   * returns 405/404 HTML instead of JSON). Notes are already saved locally;
   * callers must treat this as a completed local save, never as a retryable
   * server failure, so the UI does not loop on Retry.
   */
  backendUnavailable?: boolean;
  /**
   * True when the result only reflects device-local persistence (no Firebase
   * token, backend probe failed, or extension context). Callers must NOT
   * render this as a cloud "Synced" state — nothing reached D1.
   */
  localOnly?: boolean;
  /** ISO timestamp the server persisted the vault (verified 2xx only). */
  updatedAt?: string;
  /** True when an auto-sync attempt was skipped due to failure backoff (no network call was made). */
  suppressed?: boolean;
}

/**
 * Optional cross-origin sync backend base (split deployment: static frontend
 * + separately deployed `server.ts`). Unset (default) = same-origin `/api/...`,
 * which is exactly what a static host cannot serve — the probe below detects
 * that once and switches the whole client to local-first mode.
 */
const SYNC_API_BASE_URL = (
  (import.meta.env.VITE_SYNC_API_BASE_URL as string | undefined) || ''
)
  .trim()
  .replace(/\/+$/, '');

function syncApiUrl(path: string): string {
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return SYNC_API_BASE_URL ? `${SYNC_API_BASE_URL}${suffix}` : suffix;
}

type BackendAvailability = 'unknown' | 'available' | 'unavailable';
let backendAvailability: BackendAvailability = 'unknown';
let backendProbeInFlight: Promise<boolean> | null = null;

/** Synchronous last-known availability (for Retry-button guards in the UI). */
export function isSyncBackendUnavailable(): boolean {
  return backendAvailability === 'unavailable';
}

function markBackendUnavailable(): void {
  backendAvailability = 'unavailable';
}

/**
 * Probes the sync backend once per load (cached promise). Definitive answers
 * (non-OK or non-JSON — e.g. GitHub Pages answering a static 404/405 page)
 * are cached as `unavailable`; a thrown network error is treated as
 * unavailable for this call only and may be re-probed later.
 */
export function probeSyncBackend(): Promise<boolean> {
  if (backendAvailability === 'available') return Promise.resolve(true);
  if (backendAvailability === 'unavailable') return Promise.resolve(false);
  if (backendProbeInFlight) return backendProbeInFlight;
  backendProbeInFlight = (async (): Promise<boolean> => {
    if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') {
      backendAvailability = 'unavailable';
      return false;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2500);
    try {
      const resp = await fetch(syncApiUrl('/api/v1/health'), {
        method: 'GET',
        credentials: 'omit',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      const contentType = resp.headers.get('content-type') || '';
      if (resp.ok && contentType.includes('application/json')) {
        backendAvailability = 'available';
        return true;
      }
      backendAvailability = 'unavailable';
      return false;
    } catch {
      // Offline/transient: do not cache permanently, but report unavailable now.
      return false;
    } finally {
      window.clearTimeout(timer);
      backendProbeInFlight = null;
    }
  })();
  return backendProbeInFlight;
}

// --- Auto-sync failure backoff (stops POST spam / Retry loops) ---
let autoSyncConsecutiveFailures = 0;
let autoSyncSuppressedUntil = 0;

function recordAutoSyncFailure(): void {
  autoSyncConsecutiveFailures = Math.min(autoSyncConsecutiveFailures + 1, 6);
  const backoffMs = Math.min(30_000 * 2 ** (autoSyncConsecutiveFailures - 1), 300_000);
  autoSyncSuppressedUntil = Date.now() + backoffMs;
}

function recordAutoSyncSuccess(): void {
  autoSyncConsecutiveFailures = 0;
  autoSyncSuppressedUntil = 0;
}

function isAutoSyncSuppressed(): boolean {
  return Date.now() < autoSyncSuppressedUntil;
}

/** Remaining auto-sync backoff in ms (0 when not suppressed) — for Retry-button UI guards. */
export function getSyncBackoffRemainingMs(): number {
  return Math.max(0, autoSyncSuppressedUntil - Date.now());
}

/** Safely parses a response body; sync endpoints must answer JSON, anything else means "no backend here". */
async function parseJsonResponse(resp: Response): Promise<unknown | null> {
  try {
    const text = await resp.text();
    return text ? (JSON.parse(text) as unknown) : null;
  } catch {
    return null;
  }
}

function localFallbackResponse(googleSub: string, extra?: Partial<CloudSyncResponse>): CloudSyncResponse {
  return {
    ok: true,
    source: 'local-fallback',
    localOnly: true,
    syncedAt: Date.now(),
    manualQuota: loadManualSyncQuotaSync(googleSub),
    errorMessage: 'Chưa đồng bộ đám mây — dữ liệu mới lưu trên thiết bị này · Not cloud-synced yet — saved on this device only',
    ...extra,
  };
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
    return localFallbackResponse(googleSub);
  }

  const headers = await authHeaders();
  if (!headers) {
    return localFallbackResponse(googleSub, { errorMessage: 'Chưa có phiên đăng nhập hợp lệ để đồng bộ đám mây · No valid session for cloud sync' });
  }
  if (!(await probeSyncBackend())) {
    return localFallbackResponse(googleSub, { backendUnavailable: true });
  }

  try {
    const resp = await fetch(syncApiUrl('/api/v1/sync/login'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        folders: localFolders,
        planTier,
        originSurface: getCurrentSurface(),
        dateKey: getLocalDateKey(),
      }),
    });
    const parsed = await parseJsonResponse(resp);
    if (parsed === null) {
      markBackendUnavailable();
      return localFallbackResponse(googleSub, { backendUnavailable: true });
    }
    const json = parsed as {
      ok?: boolean;
      data?: {
        folders?: Folder[];
        syncedAt?: number;
        manualQuota?: ManualSyncQuotaState;
      };
      error?: { message?: string };
    };
    if (!resp.ok || !json.ok || !json.data) {
      recordAutoSyncFailure();
      return {
        ok: false,
        source: 'server',
        errorMessage: `HTTP ${resp.status} — ${json.error?.message || 'Đồng bộ đăng nhập thất bại · Login sync failed'}`,
      };
    }
    recordAutoSyncSuccess();
    if (json.data.manualQuota) {
      saveManualSyncQuotaSync(googleSub, json.data.manualQuota);
    }
    return {
      ok: true,
      source: 'server',
      folders: Array.isArray(json.data.folders) ? json.data.folders : undefined,
      syncedAt: json.data.syncedAt ?? Date.now(),
      updatedAt: (json.data as { updatedAt?: string }).updatedAt,
      manualQuota: json.data.manualQuota ?? loadManualSyncQuotaSync(googleSub),
    };
  } catch {
    recordAutoSyncFailure();
    return {
      ok: false,
      source: 'server',
      errorMessage: 'Lỗi mạng khi đồng bộ đăng nhập',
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
    return localFallbackResponse(googleSub);
  }

  const headers = await authHeaders();
  if (!headers) {
    return localFallbackResponse(googleSub, { errorMessage: 'Chưa có phiên đăng nhập hợp lệ để đồng bộ đám mây · No valid session for cloud sync' });
  }
  if (isAutoSyncSuppressed()) {
    // Backoff window after repeated failures: skip the network entirely so
    // editing/Retry cannot spam a failing endpoint.
    return {
      ok: false,
      source: 'local-fallback',
      suppressed: true,
      backendUnavailable: backendAvailability === 'unavailable',
      manualQuota: loadManualSyncQuotaSync(googleSub),
      errorMessage:
        'Đồng bộ tự động đang tạm dừng sau lỗi lặp lại',
    };
  }
  if (!(await probeSyncBackend())) {
    return localFallbackResponse(googleSub, { backendUnavailable: true });
  }

  try {
    const resp = await fetch(syncApiUrl('/api/v1/sync/auto'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        folders,
        planTier,
        originSurface: getCurrentSurface(),
        dateKey: getLocalDateKey(),
      }),
    });
    const parsed = await parseJsonResponse(resp);
    if (parsed === null || resp.status === 405 || resp.status === 404 || resp.status === 501) {
      markBackendUnavailable();
      return localFallbackResponse(googleSub, { backendUnavailable: true });
    }
    const json = parsed as {
      ok?: boolean;
      data?: {
        syncedAt?: number;
        manualQuota?: ManualSyncQuotaState;
      };
      error?: { message?: string };
    };
    if (!resp.ok || !json.ok || !json.data) {
      recordAutoSyncFailure();
      return {
        ok: false,
        source: 'server',
        errorMessage: `HTTP ${resp.status} — ${json.error?.message || 'Đồng bộ tự động thất bại · Auto-sync failed'}`,
      };
    }
    recordAutoSyncSuccess();
    if (json.data.manualQuota) {
      saveManualSyncQuotaSync(googleSub, json.data.manualQuota);
    }
    return {
      ok: true,
      source: 'server',
      syncedAt: json.data.syncedAt ?? Date.now(),
      updatedAt: (json.data as { updatedAt?: string }).updatedAt,
      manualQuota: json.data.manualQuota ?? loadManualSyncQuotaSync(googleSub),
    };
  } catch {
    recordAutoSyncFailure();
    return {
      ok: false,
      source: 'server',
      errorMessage: 'Lỗi mạng khi đồng bộ tự động',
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
      localOnly: true,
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
      localOnly: true,
      limitReached: !consumed.allowed,
      syncedAt: Date.now(),
      manualQuota: consumed.quota,
    };
  }

  if (!(await probeSyncBackend())) {
    const consumed = consumeLocalManualSyncQuota(googleSub);
    return {
      ok: consumed.allowed,
      source: 'local-fallback',
      localOnly: true,
      backendUnavailable: true,
      limitReached: !consumed.allowed,
      syncedAt: Date.now(),
      manualQuota: consumed.quota,
    };
  }

  try {
    const resp = await fetch(syncApiUrl('/api/v1/sync/manual'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        folders,
        planTier,
        originSurface: getCurrentSurface(),
        dateKey: getLocalDateKey(),
      }),
    });
    const parsed = await parseJsonResponse(resp);
    if (parsed === null || resp.status === 405 || resp.status === 404 || resp.status === 501) {
      markBackendUnavailable();
      const consumed = consumeLocalManualSyncQuota(googleSub);
      return {
        ok: consumed.allowed,
        source: 'local-fallback',
        backendUnavailable: true,
        limitReached: !consumed.allowed,
        syncedAt: Date.now(),
        manualQuota: consumed.quota,
      };
    }
    const json = parsed as {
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
        errorMessage: `HTTP ${resp.status} — ${json.error?.message || 'Manual sync failed. Please retry.'}`,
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
      updatedAt: (json.data as { updatedAt?: string }).updatedAt,
      manualQuota: json.data.manualQuota ?? loadManualSyncQuotaSync(googleSub),
    };
  } catch {
    return {
      ok: false,
      source: 'server',
      errorMessage:
        'Không kết nối được máy chủ đồng bộ đám mây — kiểm tra kết nối rồi thử lại.',
    };
  }
}

export interface StorageAuditItem {
  layer: { vi: string; en: string };
  active: boolean;
  scope: { vi: string; en: string };
  summary: { vi: string; en: string };
}

export const CURRENT_SYNC_STORAGE_AUDIT: readonly StorageAuditItem[] = [
  {
    layer: { vi: 'Bộ nhớ cục bộ trình duyệt (PWA)', en: 'Browser Local Storage (PWA)' },
    active: true,
    scope: { vi: 'Thiết bị · Lưu tự động tức thì 0ms', en: 'Device · Instant 0ms Auto-Save' },
    summary: {
      vi: 'Thư mục đang dùng và vault theo từng Google sub (localStorage) giúp viết ngoại tuyến độ trễ bằng không và tải lại bền vững tức thì.',
      en: 'Active folders and per-Google-sub vaults (localStorage) ensure zero-latency offline writing and instant reload durability.',
    },
  },
  {
    layer: { vi: 'Lưu trữ Chrome Extension & cầu nối MV3', en: 'Chrome Extension Storage & MV3 Bridge' },
    active: true,
    scope: { vi: 'chrome.storage.local + cầu nối cùng origin', en: 'chrome.storage.local + Same-Origin Bridge' },
    summary: {
      vi: 'Chia sẻ thư mục, clip chụp nhanh và metadata phiên đã xác thực (không bao giờ gồm token thô) giữa các tab PWA và Chrome Extension.',
      en: 'Shares folders, quick-capture clips, and verified session metadata (never raw tokens) between PWA tabs and the Chrome Extension.',
    },
  },
  {
    layer: { vi: 'Kho đám mây backend (/api/v1/sync/*)', en: 'App Backend Cloud Vault (/api/v1/sync/*)' },
    active: true,
    scope: { vi: 'Khoá nghiêm ngặt theo Google sub ID đã xác thực', en: 'Keyed strictly by verified Google sub ID' },
    summary: {
      vi: 'Khi có backend Node/Worker: xác thực bằng Firebase token, đồng bộ khi đăng nhập + sau khi sửa ghi chú, đồng bộ thủ công 3 lần/ngày do server thực thi. Trên host tĩnh (GitHub Pages) không có backend: ghi chú lưu cục bộ trên thiết bị và xuất/nhập JSON — không gửi POST nào tới /api.',
      en: 'With a Node/Worker backend: Firebase-token auth, login + post-edit auto-sync, server-enforced 3/day manual sync. On static hosting (GitHub Pages) there is no backend: notes stay device-local with JSON export/import — no POST is sent to /api.',
    },
  },
  {
    layer: { vi: 'Lưu trữ Gmail / Hộp thư đến', en: 'Gmail / Email Inbox Storage' },
    active: false,
    scope: { vi: 'Loại trừ rõ ràng (không quyền Gmail)', en: 'Explicitly Excluded (Zero Gmail Scopes)' },
    summary: {
      vi: 'PinNote không bao giờ xin quyền Gmail và không ghi ghi chú vào bản nháp hay thư trong Gmail. Chỉ dùng phạm vi userinfo.email & hồ sơ.',
      en: 'PinNote never requests Gmail permissions and never writes notes into Gmail drafts or inbox messages. Only userinfo.email & profile scopes are used.',
    },
  },
];

export const ALTERNATIVE_SYNC_APPROACHES: readonly {
  name: { vi: string; en: string };
  fit: { vi: string; en: string };
  tradeoff: { vi: string; en: string };
}[] = [
  {
    name: { vi: 'Local-First + Vault backend theo Google sub (Đang dùng)', en: 'Local-First + Backend Vault per Google sub (Active)' },
    fit: { vi: 'Mặc định tốt nhất cho PWA + Chrome Extension nhanh', en: 'Best default for fast PWAs + Chrome Extensions' },
    tradeoff: { vi: 'Ghi ngoại tuyến tức thì 0ms, hợp nhất xung đột sạch và kiểm soát tốc độ/hạn mức phía server.', en: 'Instant 0ms offline writes, clean conflict merging, and server-enforced rate/quota controls.' },
  },
  {
    name: { vi: 'Cơ sở dữ liệu đám mây có quản lý (Firestore / Postgres theo sub)', en: 'Managed Cloud Database (Firestore / Postgres per sub)' },
    fit: { vi: 'Nâng cấp bền vững đa vùng cắm-thay sau /api/v1/sync/*', en: 'Drop-in durable multi-region upgrade behind /api/v1/sync/*' },
    tradeoff: { vi: 'Giữ nguyên API client & phân vùng theo Google sub khi mở rộng vượt lưu trữ đơn node.', en: 'Preserves exact client API & Google sub partitioning when scaling beyond single-node storage.' },
  },
  {
    name: { vi: 'Sao lưu mã hoá do người dùng tự quản (AES-256 / Drive AppData)', en: 'User-Controlled Encrypted Backup (AES-256 / Drive AppData)' },
    fit: { vi: 'Kho lưu trữ cá nhân zero-knowledge, không chạm Gmail', en: 'Zero-knowledge personal archive without touching Gmail' },
    tradeoff: { vi: 'Đã hỗ trợ qua Snapshot JSON AES-256 của PinNote; Drive appDataFolder tuỳ chọn giúp Drive người dùng sạch sẽ.', en: 'Already supported via PinNote AES-256 JSON Snapshots; optional Drive appDataFolder keeps user Drive clean.' },
  },
];
