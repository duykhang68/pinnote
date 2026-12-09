import type { PlanTier, UserRole } from '../types/admin';
import type {
  AdminUserApiOverride,
  ApiAddOnPackId,
  ApiKeyRecord,
  ApiRequestLogEntry,
  ApiScope,
  ApiUsageSummary,
  ApiWebhookRecord,
  EffectiveApiEntitlement,
  PaidApiStateSnapshot,
} from '../types/api';
import type { Folder } from '../types/notes';
import {
  API_ADDON_PACKS,
  getCurrentMonthKey,
  resolveEffectiveApiEntitlement,
  validateOriginList,
  validateSafeWebhookUrl,
} from './apiTierPolicy';
import { getFirebaseIdToken } from './googleAuth';

export const PAID_API_STORAGE_KEY = 'pinnote_paid_api_state_v1';

// Seed realistic masked (hashed-only, zero plaintext) baseline API state aligned with Admin Directory users
function createSeededPaidApiState(): PaidApiStateSnapshot {
  const monthKey = getCurrentMonthKey();
  const nowIso = new Date().toISOString();
  const twoHoursAgo = new Date(Date.now() - 2 * 3600_000).toISOString();
  const sixHoursAgo = new Date(Date.now() - 6 * 3600_000).toISOString();

  return {
    keys: [
      {
        id: 'key-seed-minh-01',
        googleSub: '109283746519283746510',
        userEmail: 'minh.nguyen@studio.vn',
        label: 'Astro Personal Blog Feed',
        keyPrefix: 'pn_live_9f2a…4c81',
        keyHash: '8a1f4c7e902b3d6f81c2e4a5b7d9031f2e4c6a8b0d1e2f3a4b5c6d7e8f9a0b1c',
        scopes: ['notes:read', 'export:read'],
        allowedOrigins: ['https://minh.studio.vn'],
        status: 'active',
        createdAt: '2026-04-12T08:30:00.000Z',
        expiresAt: null,
        lastUsedAt: twoHoursAgo,
        revokedAt: null,
        requestCount: 18420,
      },
      {
        id: 'key-seed-linh-01',
        googleSub: '114829301948273645129',
        userEmail: 'linh.tran@designlab.io',
        label: 'iPad & Mac CLI Sync',
        keyPrefix: 'pn_live_4b7e…e19d',
        keyHash: '3c5e7a9b1d3f5a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f1a3c5e7b9d1f3a5c',
        scopes: ['notes:read', 'notes:write', 'notes:sync', 'export:read'],
        allowedOrigins: ['https://designlab.io'],
        status: 'active',
        createdAt: '2026-04-28T14:15:00.000Z',
        expiresAt: '2027-04-28T14:15:00.000Z',
        lastUsedAt: sixHoursAgo,
        revokedAt: null,
        requestCount: 6290,
      },
    ],
    webhooks: [
      {
        id: 'wh-seed-minh-01',
        googleSub: '109283746519283746510',
        url: 'https://api.vercel.com/v1/integrations/deploy/prj_minhstudio',
        events: ['note.pinned', 'note.updated'],
        secretPreview: 'whsec_8f21…a93c',
        active: true,
        createdAt: '2026-04-14T09:00:00.000Z',
        lastTriggeredAt: twoHoursAgo,
        lastStatusCode: 200,
      },
    ],
    overrides: {
      '109283746519283746510': {
        googleSub: '109283746519283746510',
        userEmail: 'minh.nguyen@studio.vn',
        apiSuspended: false,
        bonusCredits: 100_000,
        activeAddOns: ['credits-100k', 'webhook-relay-pack'],
        updatedAt: '2026-05-01T10:00:00.000Z',
        updatedBy: 'tamsudev.com@gmail.com',
        note: 'Early builder credit top-up + Vercel rebuild relay',
      },
      '103948576102938475602': {
        googleSub: '103948576102938475602',
        userEmail: 'an.le@product.co',
        apiSuspended: false,
        bonusCredits: 0,
        activeAddOns: ['personal-site-feed-pass'],
        updatedAt: '2026-05-08T11:10:00.000Z',
        updatedBy: 'an.le@product.co',
        note: 'Activated Personal Site Feed Pass ($9/yr)',
      },
    },
    usageBySub: {
      '109283746519283746510': {
        googleSub: '109283746519283746510',
        monthKey,
        requestsThisMonth: 18420,
        syncOpsThisMonth: 3120,
        payloadBytesThisMonth: 42_810_240,
        requestsLastMinute: 3,
        activeKeyCount: 1,
        webhookCount: 1,
      },
      '114829301948273645129': {
        googleSub: '114829301948273645129',
        monthKey,
        requestsThisMonth: 6290,
        syncOpsThisMonth: 4110,
        payloadBytesThisMonth: 11_420_000,
        requestsLastMinute: 1,
        activeKeyCount: 1,
        webhookCount: 0,
      },
    },
    logs: [
      {
        id: 'apilog-seed-01',
        timestamp: twoHoursAgo,
        googleSub: '109283746519283746510',
        userEmail: 'minh.nguyen@studio.vn',
        keyPrefix: 'pn_live_9f2a…4c81',
        method: 'GET',
        endpoint: '/api/v1/export?format=markdown',
        statusCode: 200,
        payloadBytes: 4280,
        latencyMs: 14,
        surface: 'personal-site',
      },
      {
        id: 'apilog-seed-02',
        timestamp: sixHoursAgo,
        googleSub: '114829301948273645129',
        userEmail: 'linh.tran@designlab.io',
        keyPrefix: 'pn_live_4b7e…e19d',
        method: 'POST',
        endpoint: '/api/v1/notes/sync',
        statusCode: 200,
        payloadBytes: 1890,
        latencyMs: 21,
        surface: 'device',
      },
      {
        id: 'apilog-seed-03',
        timestamp: nowIso,
        googleSub: '109283746519283746510',
        userEmail: 'minh.nguyen@studio.vn',
        keyPrefix: 'pn_live_9f2a…4c81',
        method: 'GET',
        endpoint: '/api/v1/notes?pinned=true',
        statusCode: 200,
        payloadBytes: 2140,
        latencyMs: 9,
        surface: 'personal-site',
      },
    ],
  };
}

export function loadPaidApiStateSync(): PaidApiStateSnapshot {
  try {
    const raw = window.localStorage.getItem(PAID_API_STORAGE_KEY);
    if (!raw) {
      const seeded = createSeededPaidApiState();
      savePaidApiStateSync(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as Partial<PaidApiStateSnapshot>;
    return {
      keys: Array.isArray(parsed.keys) ? parsed.keys : [],
      webhooks: Array.isArray(parsed.webhooks) ? parsed.webhooks : [],
      overrides: parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
      usageBySub: parsed.usageBySub && typeof parsed.usageBySub === 'object' ? parsed.usageBySub : {},
      logs: Array.isArray(parsed.logs) ? parsed.logs.slice(0, 150) : [],
    };
  } catch {
    return createSeededPaidApiState();
  }
}

export function savePaidApiStateSync(state: PaidApiStateSnapshot): void {
  try {
    window.localStorage.setItem(PAID_API_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

async function sha256HexBrowser(raw: string): Promise<string> {
  const bytes = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function randomHexBrowser(byteCount: number): string {
  const arr = new Uint8Array(byteCount);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function maskKey(plaintext: string): string {
  return `${plaintext.slice(0, 12)}…${plaintext.slice(-4)}`;
}

async function authFetchJson<T>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<{ ok: true; data: T } | { ok: false; error: string; status: number; offline?: boolean }> {
  const idToken = await getFirebaseIdToken();
  if (!idToken) {
    return { ok: false, error: 'Not signed in with Firebase Auth', status: 401, offline: true };
  }
  try {
    const resp = await fetch(path, {
      method: options.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const text = await resp.text();
    let json: { ok?: boolean; data?: T; error?: { message?: string } } = {};
    try {
      json = JSON.parse(text) as typeof json;
    } catch {
      return { ok: false, error: 'Non-JSON server response', status: resp.status, offline: true };
    }
    if (!resp.ok || !json.ok) {
      return {
        ok: false,
        error: json.error?.message || `HTTP ${resp.status}`,
        status: resp.status,
      };
    }
    return { ok: true, data: json.data as T };
  } catch {
    return { ok: false, error: 'API server unreachable — using local fallback', status: 0, offline: true };
  }
}

export async function mirrorWorkspaceToApi(
  folders: Folder[],
  planTier: PlanTier
): Promise<boolean> {
  const result = await authFetchJson<{ mirroredNotes: number }>('/api/v1/workspace/mirror', {
    method: 'POST',
    body: { folders, planTier },
  });
  return result.ok;
}

export interface AccountApiStateResult {
  entitlement: EffectiveApiEntitlement;
  usage: ApiUsageSummary;
  keys: ApiKeyRecord[];
  webhooks: ApiWebhookRecord[];
  recentLogs: ApiRequestLogEntry[];
  source: 'server' | 'local';
}

export async function fetchAccountApiState(
  googleSub: string,
  planTier: PlanTier,
  role: UserRole,
  localSnapshot: PaidApiStateSnapshot
): Promise<AccountApiStateResult> {
  const remote = await authFetchJson<{
    entitlement: EffectiveApiEntitlement;
    usage: ApiUsageSummary;
    keys: ApiKeyRecord[];
    webhooks: ApiWebhookRecord[];
    recentLogs: ApiRequestLogEntry[];
  }>('/api/v1/account/state');

  if (remote.ok) {
    return { ...remote.data, source: 'server' };
  }

  const override = localSnapshot.overrides[googleSub] ?? null;
  const entitlement = resolveEffectiveApiEntitlement(planTier, role, override);
  const keys = localSnapshot.keys.filter((k) => k.googleSub === googleSub);
  const webhooks = localSnapshot.webhooks.filter((w) => w.googleSub === googleSub);
  const recentLogs = localSnapshot.logs.filter((l) => l.googleSub === googleSub).slice(0, 30);
  const existingUsage = localSnapshot.usageBySub[googleSub];
  const usage: ApiUsageSummary = {
    googleSub,
    monthKey: getCurrentMonthKey(),
    requestsThisMonth: existingUsage?.requestsThisMonth ?? 0,
    syncOpsThisMonth: existingUsage?.syncOpsThisMonth ?? 0,
    payloadBytesThisMonth: existingUsage?.payloadBytesThisMonth ?? 0,
    requestsLastMinute: existingUsage?.requestsLastMinute ?? 0,
    activeKeyCount: keys.filter((k) => k.status === 'active').length,
    webhookCount: webhooks.filter((w) => w.active).length,
  };

  return { entitlement, usage, keys, webhooks, recentLogs, source: 'local' };
}

export async function createPaidApiKey(params: {
  googleSub: string;
  userEmail: string;
  planTier: PlanTier;
  role: UserRole;
  label: string;
  scopes: ApiScope[];
  expiresInDays: number;
  allowedOriginsRaw: string;
  localSnapshot: PaidApiStateSnapshot;
}): Promise<
  | { ok: true; key: ApiKeyRecord; plaintextKey: string; nextSnapshot: PaidApiStateSnapshot; source: 'server' | 'local' }
  | { ok: false; error: string }
> {
  const remote = await authFetchJson<{ key: ApiKeyRecord; plaintextKey: string }>('/api/v1/keys', {
    method: 'POST',
    body: {
      label: params.label,
      scopes: params.scopes,
      expiresInDays: params.expiresInDays,
      allowedOrigins: params.allowedOriginsRaw,
    },
  });

  if (remote.ok) {
    const nextSnapshot: PaidApiStateSnapshot = {
      ...params.localSnapshot,
      keys: [remote.data.key, ...params.localSnapshot.keys.filter((k) => k.id !== remote.data.key.id)],
    };
    savePaidApiStateSync(nextSnapshot);
    return {
      ok: true,
      key: remote.data.key,
      plaintextKey: remote.data.plaintextKey,
      nextSnapshot,
      source: 'server',
    };
  }

  if (!remote.offline) {
    return { ok: false, error: remote.error };
  }

  // Local-first SHA-256 fallback (never persists plaintext key!)
  const entitlement = resolveEffectiveApiEntitlement(
    params.planTier,
    params.role,
    params.localSnapshot.overrides[params.googleSub] ?? null
  );
  if (!entitlement.apiEnabled) {
    return {
      ok: false,
      error: 'Upgrade to Pro/Lifetime or activate the Personal Site Feed Pass to issue API keys.',
    };
  }
  const activeCount = params.localSnapshot.keys.filter(
    (k) => k.googleSub === params.googleSub && k.status === 'active'
  ).length;
  if (activeCount >= entitlement.maxActiveKeys) {
    return {
      ok: false,
      error: `Maximum active keys (${entitlement.maxActiveKeys}) reached. Revoke an unused key first.`,
    };
  }
  const filteredScopes = params.scopes.filter((s) => entitlement.allowedScopes.includes(s));
  if (filteredScopes.length === 0) {
    return { ok: false, error: 'Select at least one scope enabled on your plan.' };
  }

  const plaintextKey = `pn_live_${randomHexBrowser(24)}`;
  const keyHash = await sha256HexBrowser(plaintextKey);
  const expiresAt =
    params.expiresInDays > 0 && params.expiresInDays <= 730
      ? new Date(Date.now() + params.expiresInDays * 86_400_000).toISOString()
      : null;

  const record: ApiKeyRecord = {
    id: `key-${Date.now()}-${randomHexBrowser(3)}`,
    googleSub: params.googleSub,
    userEmail: params.userEmail,
    label: params.label.trim().slice(0, 48) || 'Personal Sync Key',
    keyPrefix: maskKey(plaintextKey),
    keyHash,
    scopes: filteredScopes,
    allowedOrigins: validateOriginList(params.allowedOriginsRaw),
    status: 'active',
    createdAt: new Date().toISOString(),
    expiresAt,
    lastUsedAt: null,
    revokedAt: null,
    requestCount: 0,
  };

  const nextSnapshot: PaidApiStateSnapshot = {
    ...params.localSnapshot,
    keys: [record, ...params.localSnapshot.keys],
  };
  savePaidApiStateSync(nextSnapshot);
  return { ok: true, key: record, plaintextKey, nextSnapshot, source: 'local' };
}

export async function rotatePaidApiKey(
  keyId: string,
  localSnapshot: PaidApiStateSnapshot
): Promise<
  | { ok: true; key: ApiKeyRecord; plaintextKey: string; nextSnapshot: PaidApiStateSnapshot }
  | { ok: false; error: string }
> {
  const remote = await authFetchJson<{
    revokedKeyId: string;
    key: ApiKeyRecord;
    plaintextKey: string;
  }>(`/api/v1/keys/${encodeURIComponent(keyId)}/rotate`, { method: 'POST' });

  if (remote.ok) {
    const nowIso = new Date().toISOString();
    const nextKeys = localSnapshot.keys.map((k) =>
      k.id === keyId ? { ...k, status: 'revoked' as const, revokedAt: nowIso } : k
    );
    const nextSnapshot: PaidApiStateSnapshot = {
      ...localSnapshot,
      keys: [remote.data.key, ...nextKeys],
    };
    savePaidApiStateSync(nextSnapshot);
    return { ok: true, key: remote.data.key, plaintextKey: remote.data.plaintextKey, nextSnapshot };
  }

  if (!remote.offline) {
    return { ok: false, error: remote.error };
  }

  const existing = localSnapshot.keys.find((k) => k.id === keyId);
  if (!existing || existing.status !== 'active') {
    return { ok: false, error: 'Active API key not found.' };
  }
  const plaintextKey = `pn_live_${randomHexBrowser(24)}`;
  const keyHash = await sha256HexBrowser(plaintextKey);
  const nowIso = new Date().toISOString();
  const rotated: ApiKeyRecord = {
    ...existing,
    id: `key-${Date.now()}-${randomHexBrowser(3)}`,
    keyPrefix: maskKey(plaintextKey),
    keyHash,
    status: 'active',
    createdAt: nowIso,
    lastUsedAt: null,
    revokedAt: null,
    requestCount: 0,
  };
  const nextKeys = localSnapshot.keys.map((k) =>
    k.id === keyId ? { ...k, status: 'revoked' as const, revokedAt: nowIso } : k
  );
  const nextSnapshot: PaidApiStateSnapshot = {
    ...localSnapshot,
    keys: [rotated, ...nextKeys],
  };
  savePaidApiStateSync(nextSnapshot);
  return { ok: true, key: rotated, plaintextKey, nextSnapshot };
}

export async function revokePaidApiKey(
  keyId: string,
  localSnapshot: PaidApiStateSnapshot
): Promise<{ ok: true; nextSnapshot: PaidApiStateSnapshot } | { ok: false; error: string }> {
  const remote = await authFetchJson<{ revokedKeyId: string }>(
    `/api/v1/keys/${encodeURIComponent(keyId)}`,
    { method: 'DELETE' }
  );
  if (!remote.ok && !remote.offline) {
    return { ok: false, error: remote.error };
  }

  const nowIso = new Date().toISOString();
  const nextSnapshot: PaidApiStateSnapshot = {
    ...localSnapshot,
    keys: localSnapshot.keys.map((k) =>
      k.id === keyId ? { ...k, status: 'revoked' as const, revokedAt: nowIso } : k
    ),
  };
  savePaidApiStateSync(nextSnapshot);
  return { ok: true, nextSnapshot };
}

export async function createPaidApiWebhook(params: {
  googleSub: string;
  planTier: PlanTier;
  role: UserRole;
  url: string;
  events: Array<'note.updated' | 'note.pinned' | 'sync.completed'>;
  localSnapshot: PaidApiStateSnapshot;
}): Promise<
  | { ok: true; webhook: ApiWebhookRecord; signingSecret: string; nextSnapshot: PaidApiStateSnapshot }
  | { ok: false; error: string }
> {
  const check = validateSafeWebhookUrl(params.url);
  if (!check.ok) {
    return { ok: false, error: check.reason };
  }

  const remote = await authFetchJson<{ webhook: ApiWebhookRecord; signingSecret: string }>(
    '/api/v1/webhooks',
    {
      method: 'POST',
      body: { url: check.href, events: params.events },
    }
  );
  if (remote.ok) {
    const nextSnapshot: PaidApiStateSnapshot = {
      ...params.localSnapshot,
      webhooks: [remote.data.webhook, ...params.localSnapshot.webhooks],
    };
    savePaidApiStateSync(nextSnapshot);
    return {
      ok: true,
      webhook: remote.data.webhook,
      signingSecret: remote.data.signingSecret,
      nextSnapshot,
    };
  }
  if (!remote.offline) {
    return { ok: false, error: remote.error };
  }

  const entitlement = resolveEffectiveApiEntitlement(
    params.planTier,
    params.role,
    params.localSnapshot.overrides[params.googleSub] ?? null
  );
  const activeWebhooks = params.localSnapshot.webhooks.filter(
    (w) => w.googleSub === params.googleSub && w.active
  ).length;
  if (!entitlement.apiEnabled || activeWebhooks >= entitlement.maxWebhooks) {
    return {
      ok: false,
      error: `Webhook limit (${entitlement.maxWebhooks}) reached for your active plan.`,
    };
  }

  const signingSecret = `whsec_${randomHexBrowser(16)}`;
  const webhook: ApiWebhookRecord = {
    id: `wh-${Date.now()}-${randomHexBrowser(3)}`,
    googleSub: params.googleSub,
    url: check.href,
    events: params.events.length > 0 ? params.events : ['note.pinned'],
    secretPreview: `${signingSecret.slice(0, 10)}…${signingSecret.slice(-4)}`,
    active: true,
    createdAt: new Date().toISOString(),
    lastTriggeredAt: null,
    lastStatusCode: null,
  };

  const nextSnapshot: PaidApiStateSnapshot = {
    ...params.localSnapshot,
    webhooks: [webhook, ...params.localSnapshot.webhooks],
  };
  savePaidApiStateSync(nextSnapshot);
  return { ok: true, webhook, signingSecret, nextSnapshot };
}

export async function deletePaidApiWebhook(
  webhookId: string,
  localSnapshot: PaidApiStateSnapshot
): Promise<{ ok: true; nextSnapshot: PaidApiStateSnapshot } | { ok: false; error: string }> {
  const remote = await authFetchJson<{ deletedWebhookId: string }>(
    `/api/v1/webhooks/${encodeURIComponent(webhookId)}`,
    { method: 'DELETE' }
  );
  if (!remote.ok && !remote.offline) {
    return { ok: false, error: remote.error };
  }
  const nextSnapshot: PaidApiStateSnapshot = {
    ...localSnapshot,
    webhooks: localSnapshot.webhooks.filter((w) => w.id !== webhookId),
  };
  savePaidApiStateSync(nextSnapshot);
  return { ok: true, nextSnapshot };
}

export async function testPaidApiWebhook(
  webhookId: string,
  localSnapshot: PaidApiStateSnapshot
): Promise<
  | {
      ok: true;
      signatureHeader: string;
      payload: Record<string, unknown>;
      nextSnapshot: PaidApiStateSnapshot;
    }
  | { ok: false; error: string }
> {
  const remote = await authFetchJson<{
    signatureHeader: string;
    payload: Record<string, unknown>;
  }>(`/api/v1/webhooks/${encodeURIComponent(webhookId)}/test`, { method: 'POST' });

  const nowIso = new Date().toISOString();
  const nextSnapshot: PaidApiStateSnapshot = {
    ...localSnapshot,
    webhooks: localSnapshot.webhooks.map((w) =>
      w.id === webhookId ? { ...w, lastTriggeredAt: nowIso, lastStatusCode: 200 } : w
    ),
  };
  savePaidApiStateSync(nextSnapshot);

  if (remote.ok) {
    return {
      ok: true,
      signatureHeader: remote.data.signatureHeader,
      payload: remote.data.payload,
      nextSnapshot,
    };
  }
  if (!remote.offline) {
    return { ok: false, error: remote.error };
  }

  const wh = localSnapshot.webhooks.find((w) => w.id === webhookId);
  const samplePayload = {
    event: wh?.events[0] ?? 'note.pinned',
    googleSub: wh?.googleSub ?? 'local',
    timestamp: nowIso,
    note: { id: 'quick-n1', title: 'Pinned Note', pinned: true },
  };
  const sig = await sha256HexBrowser(JSON.stringify(samplePayload));
  return {
    ok: true,
    signatureHeader: `sha256=${sig}`,
    payload: samplePayload,
    nextSnapshot,
  };
}

export async function activatePaidApiAddOn(params: {
  packId: ApiAddOnPackId;
  googleSub: string;
  userEmail: string;
  localSnapshot: PaidApiStateSnapshot;
}): Promise<
  | { ok: true; override: AdminUserApiOverride; nextSnapshot: PaidApiStateSnapshot }
  | { ok: false; error: string }
> {
  const pack = API_ADDON_PACKS.find((p) => p.id === params.packId);
  if (!pack) {
    return { ok: false, error: 'Add-on pack not found.' };
  }

  const remote = await authFetchJson<{ override: AdminUserApiOverride }>('/api/v1/addons/activate', {
    method: 'POST',
    body: { packId: params.packId },
  });

  if (remote.ok) {
    const nextSnapshot: PaidApiStateSnapshot = {
      ...params.localSnapshot,
      overrides: {
        ...params.localSnapshot.overrides,
        [params.googleSub]: remote.data.override,
      },
    };
    savePaidApiStateSync(nextSnapshot);
    return { ok: true, override: remote.data.override, nextSnapshot };
  }

  if (!remote.offline) {
    return { ok: false, error: remote.error };
  }

  const current = params.localSnapshot.overrides[params.googleSub] ?? {
    googleSub: params.googleSub,
    userEmail: params.userEmail,
    apiSuspended: false,
    bonusCredits: 0,
    activeAddOns: [],
    updatedAt: new Date().toISOString(),
    updatedBy: params.userEmail,
  };

  const nextAddOns = current.activeAddOns.includes(pack.id)
    ? current.activeAddOns
    : [...current.activeAddOns, pack.id];
  const nextBonus =
    pack.billingCycle === 'one-time' ? current.bonusCredits + pack.grantsCredits : current.bonusCredits;

  const updated: AdminUserApiOverride = {
    ...current,
    activeAddOns: nextAddOns,
    bonusCredits: nextBonus,
    updatedAt: new Date().toISOString(),
    updatedBy: params.userEmail,
    note: `Activated ${pack.name}`,
  };

  const nextSnapshot: PaidApiStateSnapshot = {
    ...params.localSnapshot,
    overrides: {
      ...params.localSnapshot.overrides,
      [params.googleSub]: updated,
    },
  };
  savePaidApiStateSync(nextSnapshot);
  return { ok: true, override: updated, nextSnapshot };
}

export async function fetchAdminApiOps(
  localSnapshot: PaidApiStateSnapshot
): Promise<PaidApiStateSnapshot> {
  const remote = await authFetchJson<PaidApiStateSnapshot>('/api/v1/admin/api-ops');
  if (!remote.ok) {
    return localSnapshot;
  }

  // Merge remote server telemetry cleanly with local persisted directory keys/overrides
  const keyMap = new Map<string, ApiKeyRecord>();
  for (const k of localSnapshot.keys) keyMap.set(k.id, k);
  for (const k of remote.data.keys) keyMap.set(k.id, k);

  const whMap = new Map<string, ApiWebhookRecord>();
  for (const w of localSnapshot.webhooks) whMap.set(w.id, w);
  for (const w of remote.data.webhooks) whMap.set(w.id, w);

  const merged: PaidApiStateSnapshot = {
    keys: Array.from(keyMap.values()),
    webhooks: Array.from(whMap.values()),
    overrides: { ...localSnapshot.overrides, ...remote.data.overrides },
    usageBySub: { ...localSnapshot.usageBySub, ...remote.data.usageBySub },
    logs: [...remote.data.logs, ...localSnapshot.logs]
      .filter((item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx)
      .slice(0, 150),
  };
  savePaidApiStateSync(merged);
  return merged;
}

export async function updateAdminUserApiOverride(params: {
  googleSub: string;
  userEmail: string;
  actorEmail: string;
  patch: Partial<
    Pick<
      AdminUserApiOverride,
      'apiSuspended' | 'customMonthlyQuota' | 'customRateLimitPerMinute' | 'bonusCredits' | 'activeAddOns' | 'note'
    >
  >;
  localSnapshot: PaidApiStateSnapshot;
}): Promise<{ ok: true; override: AdminUserApiOverride; nextSnapshot: PaidApiStateSnapshot }> {
  const remote = await authFetchJson<{ override: AdminUserApiOverride }>(
    `/api/v1/admin/api-ops/${encodeURIComponent(params.googleSub)}`,
    {
      method: 'PATCH',
      body: { ...params.patch, userEmail: params.userEmail },
    }
  );

  const existing = params.localSnapshot.overrides[params.googleSub] ?? {
    googleSub: params.googleSub,
    userEmail: params.userEmail,
    apiSuspended: false,
    bonusCredits: 0,
    activeAddOns: [],
    updatedAt: new Date().toISOString(),
    updatedBy: params.actorEmail,
  };

  const override: AdminUserApiOverride = remote.ok
    ? remote.data.override
    : {
        ...existing,
        ...params.patch,
        userEmail: params.userEmail || existing.userEmail,
        updatedAt: new Date().toISOString(),
        updatedBy: params.actorEmail,
      };

  const nextSnapshot: PaidApiStateSnapshot = {
    ...params.localSnapshot,
    overrides: {
      ...params.localSnapshot.overrides,
      [params.googleSub]: override,
    },
  };
  savePaidApiStateSync(nextSnapshot);
  return { ok: true, override, nextSnapshot };
}

export interface PlaygroundResponse {
  status: number;
  ok: boolean;
  latencyMs: number;
  headers: Record<string, string>;
  bodyText: string;
  contentType: string;
}

/**
 * Executes a real HTTP request against the Express /api/v1/* Paid API endpoints
 * using a user-supplied `pn_live_*` Bearer key and returns live headers & response payload.
 */
export async function executeLiveApiPlaygroundRequest(params: {
  method: 'GET' | 'POST';
  path: string;
  apiKey: string;
  bodyJson?: string;
}): Promise<PlaygroundResponse> {
  const start = performance.now();
  const safePath = params.path.startsWith('/api/v1/') ? params.path : '/api/v1/health';
  const headers: Record<string, string> = {
    'X-PinNote-Surface': 'playground',
  };
  if (params.apiKey.trim()) {
    headers.Authorization = `Bearer ${params.apiKey.trim()}`;
  }
  if (params.method === 'POST') {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const resp = await fetch(safePath, {
      method: params.method,
      headers,
      body: params.method === 'POST' ? params.bodyJson || '{}' : undefined,
    });
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    const rawText = await resp.text();
    const contentType = resp.headers.get('content-type') || 'text/plain';
    let formatted = rawText;
    if (contentType.includes('application/json')) {
      try {
        formatted = JSON.stringify(JSON.parse(rawText), null, 2);
      } catch {
        formatted = rawText;
      }
    }

    const pickedHeaders: Record<string, string> = {};
    for (const h of [
      'content-type',
      'x-ratelimit-limit',
      'x-ratelimit-remaining',
      'x-ratelimit-reset',
      'x-quota-limit',
      'x-quota-remaining',
      'retry-after',
    ]) {
      const val = resp.headers.get(h);
      if (val !== null) pickedHeaders[h] = val;
    }

    return {
      status: resp.status,
      ok: resp.ok,
      latencyMs,
      headers: pickedHeaders,
      bodyText: formatted,
      contentType,
    };
  } catch (err) {
    return {
      status: 0,
      ok: false,
      latencyMs: Math.max(1, Math.round(performance.now() - start)),
      headers: {},
      bodyText: JSON.stringify(
        {
          ok: false,
          error: {
            code: 'NETWORK_ERROR',
            message: err instanceof Error ? err.message : 'Unable to reach /api/v1 endpoint.',
          },
        },
        null,
        2
      ),
      contentType: 'application/json',
    };
  }
}
