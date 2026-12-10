import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import type { PlanTier, UserRole } from './src/types/admin.ts';
import type {
  AdminUserApiOverride,
  ApiAddOnPackId,
  ApiKeyRecord,
  ApiNoteItem,
  ApiRequestLogEntry,
  ApiScope,
  ApiUsageSummary,
  ApiWebhookRecord,
} from './src/types/api.ts';
import type { Folder } from './src/types/notes.ts';
import {
  API_ADDON_PACKS,
  getCurrentMonthKey,
  resolveEffectiveApiEntitlement,
  validateOriginList,
  validateSafeWebhookUrl,
} from './src/lib/apiTierPolicy.ts';
import { isOriginAllowedForApiKey } from './src/lib/appOriginPolicy.ts';
import {
  getAppBaseUrl,
  getPolarAccessToken,
  getPolarApiBaseUrl,
  getPolarProductId,
  getPolarReadiness,
  getPolarWebhookSecret,
  type PolarPlanId,
} from './src/lib/polarConfig.ts';
import type { AdSlotId, AdSurface, AdViewportBucket, DirectAdsState } from './src/types/ads.ts';
import {
  buildCampaignPerformanceReport,
  buildCampaignReportComparison,
  createSeedDirectAdsState,
  getCampaignTotals,
  getTodayIsoDate,
  parseDdMmYyyy,
  recordAdEventInState,
  sanitizeAdUrl,
  sanitizeHexColor,
  selectAdForSlot,
  type CampaignReportFilter,
} from './src/lib/adEngine.ts';
import {
  getAdSpotById,
  isAdSpotServable,
  normalizeAdSpots,
} from './src/lib/adEntitlement.ts';
import type {
  GuideDownloadAnalyticsSummary,
  GuideDownloadFormat,
  GuideDownloadLogEntry,
  UserGuideRoleId,
} from './src/types/userGuide.ts';
import {
  BILINGUAL_USER_GUIDES,
  buildBilingualGuideMarkdown,
  buildBilingualGuidePrintableHtml,
  buildGuideDownloadFilename,
  isValidTrackingCode,
} from './src/data/bilingualUserGuides.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Load public Firebase Web API key from provisioned firebase-applet-config.json for ID token verification
interface FirebaseWebConfig {
  apiKey?: string;
  projectId?: string;
}
let firebaseWebConfig: FirebaseWebConfig = {};
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    firebaseWebConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as FirebaseWebConfig;
  }
} catch {
  firebaseWebConfig = {};
}

// Strict server-side Admin RBAC allowlist
const DEFAULT_ADMIN_EMAILS = ['tamsudev.com@gmail.com'];
function parseCsvEnv(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

const SERVER_ADMIN_EMAILS = new Set<string>([
  ...DEFAULT_ADMIN_EMAILS,
  ...parseCsvEnv(process.env.ADMIN_EMAILS),
  ...parseCsvEnv(process.env.VITE_ADMIN_EMAILS),
]);
const SERVER_ADMIN_SUBS = new Set<string>([
  ...parseCsvEnv(process.env.ADMIN_SUBS),
  ...parseCsvEnv(process.env.VITE_ADMIN_SUBS),
]);

interface VerifiedSessionIdentity {
  sub: string;
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  isAdmin: boolean;
}

// Short-lived in-memory cache for verified Firebase ID tokens (60s TTL)
const tokenVerifyCache = new Map<string, { identity: VerifiedSessionIdentity; expiresAt: number }>();

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedSessionIdentity | null> {
  if (!idToken || idToken.length < 40 || idToken.startsWith('pn_live_')) return null;
  const cacheKey = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = tokenVerifyCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.identity;
  }

  const apiKey = firebaseWebConfig.apiKey;
  if (!apiKey) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const payload = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
        providerUserInfo?: Array<{ providerId?: string; rawId?: string; email?: string }>;
      }>;
    };
    const user = payload.users?.[0];
    if (!user?.localId) return null;

    const googleInfo = user.providerUserInfo?.find((p) => p.providerId === 'google.com');
    const sub = String(googleInfo?.rawId || user.localId).trim();
    const email = String(googleInfo?.email || user.email || '').trim().toLowerCase();
    const emailVerified = Boolean(user.emailVerified);
    const isAdmin =
      SERVER_ADMIN_SUBS.has(sub.toLowerCase()) ||
      (emailVerified && SERVER_ADMIN_EMAILS.has(email));

    const identity: VerifiedSessionIdentity = {
      sub,
      uid: user.localId,
      email,
      emailVerified,
      name: user.displayName || email.split('@')[0] || 'PinNote User',
      isAdmin,
    };
    tokenVerifyCache.set(cacheKey, { identity, expiresAt: Date.now() + 60_000 });
    return identity;
  } catch {
    return null;
  }
}

// --- Server-side In-Memory + Optional Local JSON Store (zero plaintext keys stored!) ---
interface AccountMirrorRecord {
  googleSub: string;
  email: string;
  name: string;
  planTier: PlanTier;
  role: UserRole;
  updatedAt: number;
  notes: ApiNoteItem[];
}

const accountMirrors = new Map<string, AccountMirrorRecord>();
const apiKeysById = new Map<string, ApiKeyRecord>();
const webhooksById = new Map<string, ApiWebhookRecord>();
const webhookSecretsById = new Map<string, string>();
const overridesBySub = new Map<string, AdminUserApiOverride>();
const usageBySub = new Map<string, ApiUsageSummary>();
const rateWindowByKey = new Map<string, number[]>();
const apiLogs: ApiRequestLogEntry[] = [];

// Direct Brand Ad Management store (server-authoritative, zero third-party ad networks).
// Durable on-disk snapshot (atomic tmp+rename) so Admin edits and recorded
// impressions/clicks survive restarts; seeded demo state only on first run.
// Override location with DIRECT_ADS_FILE (point at a persistent volume on
// ephemeral hosts). Static GitHub Pages builds never reach this code — the
// client keeps its device-local fallback there.
const DIRECT_ADS_STORE_PATH =
  process.env.DIRECT_ADS_FILE || path.resolve(process.cwd(), 'data', 'direct-ads.json');

function loadDirectAdsStore(): DirectAdsState {
  const seed = createSeedDirectAdsState();
  try {
    if (!fs.existsSync(DIRECT_ADS_STORE_PATH)) return seed;
    const parsed = JSON.parse(fs.readFileSync(DIRECT_ADS_STORE_PATH, 'utf-8')) as Partial<DirectAdsState>;
    const hasRows = (v: unknown) =>
      Array.isArray(v) && v.every((r) => r && typeof r === 'object' && typeof (r as { id?: unknown }).id === 'string');
    if (!parsed || !hasRows(parsed.advertisers) || !hasRows(parsed.campaigns) || !hasRows(parsed.creatives)) {
      return seed;
    }
    return {
      version: 1,
      governance: {
        ...seed.governance,
        ...(parsed.governance ?? {}),
        enforceNoAdsInEditor: true,
        maxActiveSlotsPerPage: 1,
      },
      spots: normalizeAdSpots(parsed.spots),
      advertisers: parsed.advertisers as DirectAdsState['advertisers'],
      campaigns: parsed.campaigns as DirectAdsState['campaigns'],
      creatives: parsed.creatives as DirectAdsState['creatives'],
      dailyMetrics: Array.isArray(parsed.dailyMetrics) ? parsed.dailyMetrics.slice(-2000) : seed.dailyMetrics,
      recentEvents: Array.isArray(parsed.recentEvents) ? parsed.recentEvents.slice(0, 120) : [],
    };
  } catch {
    return seed;
  }
}

let directAdsStore: DirectAdsState = loadDirectAdsStore();
console.log(
  `PinNote direct-ads store: loaded ${directAdsStore.advertisers.length} advertiser(s), ${directAdsStore.campaigns.length} campaign(s) from ${DIRECT_ADS_STORE_PATH}`
);

function persistDirectAdsStore(): void {
  try {
    fs.mkdirSync(path.dirname(DIRECT_ADS_STORE_PATH), { recursive: true });
    const tmpPath = `${DIRECT_ADS_STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(directAdsStore, null, 2), 'utf-8');
    fs.renameSync(tmpPath, DIRECT_ADS_STORE_PATH);
  } catch {
    // In-memory state still serves the current process if the disk is unavailable.
  }
}

// --- Polar.sh payments (durable, idempotent; inert until env-configured) ---
const POLAR_PAYMENTS_STORE_PATH =
  process.env.POLAR_PAYMENTS_FILE || path.resolve(process.cwd(), 'data', 'polar-payments.json');
const POLAR_PAYMENTS_MAX_RECORDS = 500;
const POLAR_PROCESSED_EVENTS_MAX = 1000;
const POLAR_WEBHOOK_TOLERANCE_SEC = 300;

interface PolarPaymentRecord {
  id: string;
  checkoutId?: string;
  orderId?: string;
  eventId: string;
  eventType: string;
  googleSub: string;
  userEmail: string;
  planId: PolarPlanId;
  planTier: PlanTier;
  amountUsd?: number;
  currency?: string;
  status: 'pending' | 'paid' | 'failed';
  granted: boolean;
  createdAt: string;
  updatedAt: string;
}

interface PolarPaymentsStore {
  records: PolarPaymentRecord[];
  processedEventIds: string[];
}

function loadPolarPaymentsStore(): PolarPaymentsStore {
  try {
    if (!fs.existsSync(POLAR_PAYMENTS_STORE_PATH)) return { records: [], processedEventIds: [] };
    const parsed = JSON.parse(fs.readFileSync(POLAR_PAYMENTS_STORE_PATH, 'utf-8')) as Partial<PolarPaymentsStore>;
    return {
      records: Array.isArray(parsed.records) ? parsed.records.slice(0, POLAR_PAYMENTS_MAX_RECORDS) : [],
      processedEventIds: Array.isArray(parsed.processedEventIds) ? parsed.processedEventIds.slice(0, POLAR_PROCESSED_EVENTS_MAX) : [],
    };
  } catch {
    return { records: [], processedEventIds: [] };
  }
}

let polarPaymentsStore: PolarPaymentsStore = loadPolarPaymentsStore();
console.log(
  `PinNote Polar payments: loaded ${polarPaymentsStore.records.length} record(s), ${polarPaymentsStore.processedEventIds.length} processed event(s) from ${POLAR_PAYMENTS_STORE_PATH} (enabled=${getPolarReadiness().enabled})`
);

function persistPolarPaymentsStore(): void {
  try {
    fs.mkdirSync(path.dirname(POLAR_PAYMENTS_STORE_PATH), { recursive: true });
    const tmpPath = `${POLAR_PAYMENTS_STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(polarPaymentsStore, null, 2), 'utf-8');
    fs.renameSync(tmpPath, POLAR_PAYMENTS_STORE_PATH);
  } catch {
    // In-memory state still serves the current process if the disk is unavailable.
  }
}

const POLAR_PLAN_TIER_MAP: Record<PolarPlanId, PlanTier> = {
  monthly: 'Pro Monthly',
  yearly: 'Pro Yearly',
  'pack-3': 'Pro Yearly',
  student: 'Pro Yearly',
  lifetime: 'Lifetime',
};
const POLAR_PLAN_AMOUNT_USD: Record<PolarPlanId, number> = {
  monthly: 5,
  yearly: 48,
  'pack-3': 60,
  student: 18,
  lifetime: 99,
};
const PLAN_TIER_RANK: Record<PlanTier, number> = { Free: 0, 'Pro Monthly': 1, 'Pro Yearly': 2, Lifetime: 3 };

function polarGrantTierForSub(sub: string): PlanTier | null {
  let best: PlanTier | null = null;
  for (const record of polarPaymentsStore.records) {
    if (record.googleSub !== sub || record.status !== 'paid' || !record.granted) continue;
    if (!best || PLAN_TIER_RANK[record.planTier] > PLAN_TIER_RANK[best]) best = record.planTier;
  }
  return best;
}

/** Re-applies any paid Polar grant onto the account mirror (sync writes carry client-claimed tiers). */
function applyPolarGrantToMirror(sub: string): void {
  const grantTier = polarGrantTierForSub(sub);
  if (!grantTier) return;
  const mirror = accountMirrors.get(sub);
  if (!mirror) return;
  if (PLAN_TIER_RANK[grantTier] > PLAN_TIER_RANK[mirror.planTier]) {
    mirror.planTier = grantTier;
    mirror.role = grantTier === 'Lifetime' ? 'lifetime' : 'pro';
    mirror.updatedAt = Date.now();
  }
}

function timingSafeEqualBuffers(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Standard Webhooks verification for Polar: HMAC-SHA256 over
 * `${webhook-id}.${webhook-timestamp}.${rawBody}`, signature header may carry
 * several `v1,<base64>` entries. Secret candidates: raw UTF-8 bytes and, for
 * `polar_whs_…`-style secrets, the base64-decoded remainder.
 */
function verifyPolarWebhookSignature(args: {
  secret: string;
  webhookId: string;
  timestamp: string;
  signatureHeader: string;
  rawBody: Buffer;
  nowSec?: number;
}): boolean {
  const { secret, webhookId, timestamp, signatureHeader, rawBody } = args;
  const ts = Number(timestamp);
  if (!webhookId || !Number.isFinite(ts)) return false;
  const nowSec = args.nowSec ?? Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > POLAR_WEBHOOK_TOLERANCE_SEC) return false;

  const signedContent = Buffer.concat([
    Buffer.from(`${webhookId}.${timestamp}.`, 'utf-8'),
    rawBody,
  ]);
  const secretBytesList: Buffer[] = [Buffer.from(secret, 'utf-8')];
  const knownPrefix = secret.startsWith('polar_whs_')
    ? 'polar_whs_'
    : secret.startsWith('whsec_')
      ? 'whsec_'
      : null;
  const prefixIdx = knownPrefix ? knownPrefix.length - 1 : secret.lastIndexOf('_');
  if (prefixIdx >= 0) {
    const rest = secret.slice(prefixIdx + 1);
    if (/^[A-Za-z0-9+/=_-]+$/.test(rest)) {
      try {
        secretBytesList.push(Buffer.from(rest.replace(/-/g, '+').replace(/_/g, '/'), 'base64'));
      } catch {
        // ignore undecodable candidate
      }
    }
  }
  const provided: Buffer[] = [];
  for (const part of signatureHeader.split(/\s+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const b64 = trimmed.startsWith('v1,') ? trimmed.slice(3) : trimmed;
    if (!b64) continue;
    try {
      provided.push(Buffer.from(b64.replace(/-/g, '+').replace(/_/g, '/'), 'base64'));
    } catch {
      // Ignore undecodable signature entries
    }
  }
  if (provided.length === 0) return false;

  for (const secretBytes of secretBytesList) {
    const expected = crypto.createHmac('sha256', secretBytes).update(signedContent).digest();
    if (provided.some((candidate) => timingSafeEqualBuffers(candidate, expected))) return true;
  }
  return false;
}

// --- Route tracking events (trk_api_... codes; durable, deduped by event id) ---
const ROUTE_TRACKING_STORE_PATH =
  process.env.ROUTE_TRACKING_FILE || path.resolve(process.cwd(), 'data', 'route-tracking.json');
const ROUTE_TRACKING_MAX_EVENTS = 2000;

interface RouteTrackingEventRecord {
  id: string;
  code: string;
  path: string;
  tab: string;
  sub: string | null;
  sessionId: string;
  ts: number;
}

function loadRouteTrackingStore(): RouteTrackingEventRecord[] {
  try {
    if (!fs.existsSync(ROUTE_TRACKING_STORE_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(ROUTE_TRACKING_STORE_PATH, 'utf-8')) as { events?: RouteTrackingEventRecord[] };
    return Array.isArray(parsed.events)
      ? parsed.events.filter((e) => e && typeof e.id === 'string' && typeof e.code === 'string').slice(-ROUTE_TRACKING_MAX_EVENTS)
      : [];
  } catch {
    return [];
  }
}

let routeTrackingEvents: RouteTrackingEventRecord[] = loadRouteTrackingStore();
const routeTrackingEventIds = new Set(routeTrackingEvents.map((e) => e.id));
const routeTrackingRateByIp = new Map<string, number[]>();
console.log(
  `PinNote route tracking: loaded ${routeTrackingEvents.length} event(s) from ${ROUTE_TRACKING_STORE_PATH}`
);

function persistRouteTrackingStore(): void {
  try {
    fs.mkdirSync(path.dirname(ROUTE_TRACKING_STORE_PATH), { recursive: true });
    const tmpPath = `${ROUTE_TRACKING_STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify({ events: routeTrackingEvents.slice(-ROUTE_TRACKING_MAX_EVENTS) }, null, 2), 'utf-8');
    fs.renameSync(tmpPath, ROUTE_TRACKING_STORE_PATH);
  } catch {
    // In-memory state still serves the current process if the disk is unavailable.
  }
}

const adEventRateByIp = new Map<string, number[]>();

// Google-Account-Keyed Cloud Sync Vaults & Daily 3x Manual Sync Quota (never stores notes in Gmail)
interface CloudSyncVaultRecord {
  googleSub: string;
  email: string;
  folders: Folder[];
  updatedAt: number;
  originSurface: 'pwa' | 'extension';
  lastTrigger: 'login' | 'auto-edit' | 'manual';
}

interface ServerManualSyncQuotaRecord {
  dateKey: string; // YYYY-MM-DD
  used: number;
  limit: 3;
  lastManualSyncAt: string | null;
}

const MANUAL_SYNC_DAILY_CAP = 3 as const;
const cloudVaultsBySub = new Map<string, CloudSyncVaultRecord>();
const manualSyncQuotaBySub = new Map<string, ServerManualSyncQuotaRecord>();

// Login-gated Bilingual User Guide Download Telemetry Store (8-char [A-Z0-9]{8} tracking codes)
const VALID_GUIDE_ROLES: UserGuideRoleId[] = ['admin', 'paid', 'free', 'guest'];
const GUIDE_CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const GUIDE_CODE_DIGITS = '23456789';
const GUIDE_CODE_ALL = `${GUIDE_CODE_LETTERS}${GUIDE_CODE_DIGITS}`;

function generateServerTrackingCode(): string {
  const buf = crypto.randomBytes(12);
  const chars: string[] = [
    GUIDE_CODE_LETTERS[buf[0] % GUIDE_CODE_LETTERS.length],
    GUIDE_CODE_DIGITS[buf[1] % GUIDE_CODE_DIGITS.length],
    GUIDE_CODE_LETTERS[buf[2] % GUIDE_CODE_LETTERS.length],
    GUIDE_CODE_DIGITS[buf[3] % GUIDE_CODE_DIGITS.length],
  ];
  for (let i = 4; i < 8; i += 1) {
    chars.push(GUIDE_CODE_ALL[buf[i] % GUIDE_CODE_ALL.length]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = buf[8 + (i % 4)] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

// Built-in demo rows: clearly flagged as samples and NEVER counted in metrics.
const GUIDE_DOWNLOAD_SEED_LOGS: GuideDownloadLogEntry[] = [
  {
    id: 'gdl-seed-01',
    trackingCode: 'A7K92M4X',
    guideRole: 'paid',
    format: 'html',
    userSub: '109283746519283746510',
    userEmail: 'minh.nguyen@studio.vn',
    userName: 'Minh Nguyen',
    userPlanTier: 'Lifetime',
    downloadUrl: '/api/guides/download?guide=paid&code=A7K92M4X&format=html',
    downloadedAt: '2026-05-10T08:42:15.000Z',
    surface: 'pwa',
    origin: 'seed',
    isSample: true,
  },
  {
    id: 'gdl-seed-02',
    trackingCode: 'P4N8R3Q2',
    guideRole: 'admin',
    format: 'md',
    userSub: '108472910482910482910',
    userEmail: 'tamsudev.com@gmail.com',
    userName: 'Tam Su (Founder)',
    userPlanTier: 'Lifetime',
    downloadUrl: '/api/guides/download?guide=admin&code=P4N8R3Q2&format=md',
    downloadedAt: '2026-05-10T07:18:04.000Z',
    surface: 'pwa',
    origin: 'seed',
    isSample: true,
  },
  {
    id: 'gdl-seed-03',
    trackingCode: 'F6T2W9H5',
    guideRole: 'free',
    format: 'html',
    userSub: '103948576102938475602',
    userEmail: 'an.le@product.co',
    userName: 'An Le',
    userPlanTier: 'Free',
    downloadUrl: '/api/guides/download?guide=free&code=F6T2W9H5&format=html',
    downloadedAt: '2026-05-09T19:54:31.000Z',
    surface: 'extension',
    origin: 'seed',
    isSample: true,
  },
  {
    id: 'gdl-seed-04',
    trackingCode: 'G3X7C5K8',
    guideRole: 'guest',
    format: 'md',
    userSub: '114829301948273645129',
    userEmail: 'linh.tran@designlab.io',
    userName: 'Linh Tran',
    userPlanTier: 'Pro Yearly',
    downloadUrl: '/api/guides/download?guide=guest&code=G3X7C5K8&format=md',
    downloadedAt: '2026-05-09T15:11:20.000Z',
    surface: 'pwa',
    origin: 'seed',
    isSample: true,
  },
];

// Durable on-disk store for REAL download events (survives restarts, shared
// across every device because the Admin Dashboard reads it via the API).
// Override location with GUIDE_DOWNLOADS_FILE (useful on ephemeral hosts).
const GUIDE_DOWNLOADS_STORE_PATH =
  process.env.GUIDE_DOWNLOADS_FILE ||
  path.resolve(process.cwd(), 'data', 'guide-downloads.json');
const GUIDE_DOWNLOADS_MAX_PERSISTED = 500;

function isPersistableGuideLog(raw: unknown): raw is GuideDownloadLogEntry {
  if (!raw || typeof raw !== 'object') return false;
  const e = raw as Partial<GuideDownloadLogEntry>;
  return (
    typeof e.id === 'string' &&
    isValidTrackingCode(e.trackingCode) &&
    VALID_GUIDE_ROLES.includes(e.guideRole as UserGuideRoleId) &&
    (e.format === 'html' || e.format === 'md') &&
    typeof e.userSub === 'string' && e.userSub.length > 0 &&
    typeof e.userEmail === 'string' && e.userEmail.length > 0 &&
    typeof e.downloadedAt === 'string'
  );
}

function loadPersistedGuideDownloadLogs(): GuideDownloadLogEntry[] {
  try {
    if (!fs.existsSync(GUIDE_DOWNLOADS_STORE_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(GUIDE_DOWNLOADS_STORE_PATH, 'utf-8')) as unknown;
    const rows = Array.isArray(parsed) ? parsed.filter(isPersistableGuideLog) : [];
    // Persisted rows are real events by definition, whatever an older file says.
    return rows
      .map(
        (e): GuideDownloadLogEntry => ({
          ...e,
          isSample: false,
          origin: e.origin === 'local' ? 'local' : 'api',
        })
      )
      .slice(0, GUIDE_DOWNLOADS_MAX_PERSISTED);
  } catch {
    return [];
  }
}

let persistedGuideDownloadLogs: GuideDownloadLogEntry[] = loadPersistedGuideDownloadLogs();
console.log(
  `PinNote guide-download telemetry: loaded ${persistedGuideDownloadLogs.length} persisted real event(s) from ${GUIDE_DOWNLOADS_STORE_PATH}`
);

function persistGuideDownloadLogs(): void {
  try {
    fs.mkdirSync(path.dirname(GUIDE_DOWNLOADS_STORE_PATH), { recursive: true });
    const tmpPath = `${GUIDE_DOWNLOADS_STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(persistedGuideDownloadLogs, null, 2), 'utf-8');
    fs.renameSync(tmpPath, GUIDE_DOWNLOADS_STORE_PATH);
  } catch {
    // In-memory state still serves the current process if the disk is unavailable.
  }
}

// Real persisted events first, demo rows appended (flagged, never metric-counted).
const guideDownloadLogs: GuideDownloadLogEntry[] = [
  ...persistedGuideDownloadLogs,
  ...GUIDE_DOWNLOAD_SEED_LOGS,
];

function buildGuideDownloadAnalytics(): GuideDownloadAnalyticsSummary {
  const byRole: Record<UserGuideRoleId, number> = {
    admin: 0,
    paid: 0,
    free: 0,
    guest: 0,
  };
  const uniqueSubs = new Set<string>();
  let sampleCount = 0;
  let totalDownloads = 0;
  for (const log of guideDownloadLogs) {
    if (log.isSample || log.origin === 'seed') {
      sampleCount += 1;
      continue;
    }
    totalDownloads += 1;
    byRole[log.guideRole] = (byRole[log.guideRole] ?? 0) + 1;
    uniqueSubs.add(log.userSub);
  }
  const sorted = [...guideDownloadLogs].sort((a, b) =>
    b.downloadedAt.localeCompare(a.downloadedAt)
  );
  return {
    totalDownloads,
    uniqueUsers: uniqueSubs.size,
    byRole,
    sampleCount,
    logs: sorted.slice(0, 200),
  };
}

function resolveSafeSyncDateKey(requestedDateKey?: unknown): string {
  const utcNow = new Date();
  const utcToday = utcNow.toISOString().slice(0, 10);
  if (typeof requestedDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(requestedDateKey)) {
    const reqMs = Date.parse(`${requestedDateKey}T00:00:00Z`);
    const utcMs = Date.parse(`${utcToday}T00:00:00Z`);
    // Allow client local date only within +/- 1 day of server UTC to prevent quota bypass via arbitrary dates
    if (Number.isFinite(reqMs) && Math.abs(reqMs - utcMs) <= 86_400_000) {
      return requestedDateKey;
    }
  }
  return utcToday;
}

function getManualSyncQuotaForSub(googleSub: string, dateKey: string): {
  dateKey: string;
  used: number;
  limit: 3;
  remaining: number;
  lastManualSyncAt: string | null;
} {
  const existing = manualSyncQuotaBySub.get(googleSub);
  if (!existing || existing.dateKey !== dateKey) {
    const fresh: ServerManualSyncQuotaRecord = {
      dateKey,
      used: 0,
      limit: MANUAL_SYNC_DAILY_CAP,
      lastManualSyncAt: null,
    };
    manualSyncQuotaBySub.set(googleSub, fresh);
    return { ...fresh, remaining: MANUAL_SYNC_DAILY_CAP };
  }
  const used = Math.min(MANUAL_SYNC_DAILY_CAP, Math.max(0, existing.used));
  return {
    dateKey: existing.dateKey,
    used,
    limit: MANUAL_SYNC_DAILY_CAP,
    remaining: Math.max(0, MANUAL_SYNC_DAILY_CAP - used),
    lastManualSyncAt: existing.lastManualSyncAt,
  };
}

function mergeServerFoldersByTimestamp(existing: Folder[], incoming: Folder[]): Folder[] {
  const byId = new Map<string, Folder>();
  for (const folder of existing) {
    if (folder?.id) byId.set(folder.id, folder);
  }
  for (const inc of incoming) {
    if (!inc?.id || !Array.isArray(inc.notes) || inc.notes.length !== 3) continue;
    const prev = byId.get(inc.id);
    if (!prev) {
      byId.set(inc.id, inc);
      continue;
    }
    const mergedNotes = prev.notes.map((prevNote, idx) => {
      const incNote = inc.notes[idx];
      if (!incNote) return prevNote;
      const prevTs = Math.max(prevNote.updatedAt || 0, prevNote.deletedAt || 0);
      const incTs = Math.max(incNote.updatedAt || 0, incNote.deletedAt || 0);
      return incTs >= prevTs ? incNote : prevNote;
    }) as Folder['notes'];
    byId.set(inc.id, {
      ...prev,
      name: (inc.updatedAt || 0) >= (prev.updatedAt || 0) ? inc.name : prev.name,
      updatedAt: Math.max(prev.updatedAt || 0, inc.updatedAt || 0),
      notes: mergedNotes,
    });
  }
  return Array.from(byId.values());
}

function constantTimeStringMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function maskApiKey(plaintext: string): string {
  return `${plaintext.slice(0, 12)}…${plaintext.slice(-4)}`;
}

function constantTimeHashMatch(aHex: string, bHex: string): boolean {
  try {
    const a = Buffer.from(aHex, 'hex');
    const b = Buffer.from(bHex, 'hex');
    if (a.length !== b.length || a.length === 0) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function flattenFoldersToApiNotes(folders: Folder[]): ApiNoteItem[] {
  const items: ApiNoteItem[] = [];
  for (const folder of folders) {
    if (!folder || !Array.isArray(folder.notes)) continue;
    for (const note of folder.notes) {
      if (!note) continue;
      items.push({
        id: String(note.id),
        folderId: String(folder.id),
        folderName: String(folder.name || 'Folder'),
        slotIndex: (note.slotIndex === 1 || note.slotIndex === 2 ? note.slotIndex : 0) as 0 | 1 | 2,
        title: String(note.title || ''),
        content: String(note.content || ''),
        pinned: Boolean(note.pinned),
        tags: Array.isArray(note.tags) ? note.tags.map((t) => String(t)).slice(0, 8) : [],
        updatedAt: typeof note.updatedAt === 'number' ? note.updatedAt : Date.now(),
        deletedAt: typeof note.deletedAt === 'number' ? note.deletedAt : null,
        sourceSurface: note.sourceSurface === 'extension' ? 'extension' : 'pwa',
      });
    }
  }
  return items;
}

function getOrCreateUsage(googleSub: string): ApiUsageSummary {
  const monthKey = getCurrentMonthKey();
  const existing = usageBySub.get(googleSub);
  if (existing && existing.monthKey === monthKey) {
    return existing;
  }
  const fresh: ApiUsageSummary = {
    googleSub,
    monthKey,
    requestsThisMonth: 0,
    syncOpsThisMonth: 0,
    payloadBytesThisMonth: 0,
    requestsLastMinute: 0,
    activeKeyCount: 0,
    webhookCount: 0,
  };
  usageBySub.set(googleSub, fresh);
  return fresh;
}

function refreshAccountCounts(googleSub: string): ApiUsageSummary {
  const u = getOrCreateUsage(googleSub);
  let activeKeyCount = 0;
  for (const k of apiKeysById.values()) {
    if (k.googleSub === googleSub && k.status === 'active') activeKeyCount += 1;
  }
  let webhookCount = 0;
  for (const w of webhooksById.values()) {
    if (w.googleSub === googleSub && w.active) webhookCount += 1;
  }
  u.activeKeyCount = activeKeyCount;
  u.webhookCount = webhookCount;
  return u;
}

function appendApiLog(entry: Omit<ApiRequestLogEntry, 'id' | 'timestamp'>): void {
  apiLogs.unshift({
    ...entry,
    id: `apilog-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
  });
  if (apiLogs.length > 200) {
    apiLogs.length = 200;
  }
}

function sendApiError(
  res: Response,
  status: number,
  code: string,
  message: string,
  extra?: Record<string, unknown>
): void {
  res.status(status).json({
    ok: false,
    error: {
      code,
      message,
      status,
      ...(extra ?? {}),
    },
  });
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}

// Seed founder mirror so live docs & admin inspection have crisp baseline state
const FOUNDER_SUB = '108472910482910482910';
accountMirrors.set(FOUNDER_SUB, {
  googleSub: FOUNDER_SUB,
  email: 'tamsudev.com@gmail.com',
  name: 'Tam Su (Founder)',
  planTier: 'Lifetime',
  role: 'admin',
  updatedAt: Date.now(),
  notes: [
    {
      id: 'quick-n1',
      folderId: 'quick',
      folderName: 'Quick',
      slotIndex: 0,
      title: 'Scratchpad',
      content: '# PinNote Paid API\nPinned notes sync cleanly to your personal website & devices.',
      pinned: true,
      tags: ['public', 'api'],
      updatedAt: Date.now(),
      deletedAt: null,
      sourceSurface: 'pwa',
    },
  ],
});

interface AuthenticatedApiKeyContext {
  keyRecord: ApiKeyRecord;
  account: AccountMirrorRecord;
  entitlement: ReturnType<typeof resolveEffectiveApiEntitlement>;
}

/**
 * Authenticates external Paid API calls (`Authorization: Bearer pn_live_...`),
 * enforces least-privilege scopes, sliding-window rate limits, monthly quotas, and explicit Origin CORS.
 */
function requirePaidApiKey(requiredScopes: ApiScope[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const startMs = Date.now();
    const token = getBearerToken(req);
    if (!token || !token.startsWith('pn_live_')) {
      sendApiError(
        res,
        401,
        'MISSING_OR_INVALID_API_KEY',
        'Provide a valid PinNote API key via Authorization: Bearer pn_live_...'
      );
      return;
    }

    const incomingHash = sha256Hex(token);
    let matchedKey: ApiKeyRecord | null = null;
    for (const candidate of apiKeysById.values()) {
      if (constantTimeHashMatch(candidate.keyHash, incomingHash)) {
        matchedKey = candidate;
        break;
      }
    }

    if (!matchedKey) {
      sendApiError(res, 401, 'INVALID_API_KEY', 'API key was not recognized.');
      return;
    }

    if (matchedKey.status === 'revoked') {
      sendApiError(res, 401, 'API_KEY_REVOKED', 'This API key has been revoked.');
      return;
    }

    if (matchedKey.expiresAt && new Date(matchedKey.expiresAt).getTime() <= Date.now()) {
      matchedKey.status = 'expired';
      sendApiError(res, 401, 'API_KEY_EXPIRED', 'This API key has expired. Rotate or generate a new key.');
      return;
    }

    // Strict per-key explicit CORS origin reflection (never wildcard `*` on authenticated endpoints)
    const requestOrigin = req.headers.origin;
    if (requestOrigin && isOriginAllowedForApiKey(matchedKey.allowedOrigins, requestOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin');
    }

    const account = accountMirrors.get(matchedKey.googleSub) ?? {
      googleSub: matchedKey.googleSub,
      email: matchedKey.userEmail,
      name: matchedKey.userEmail.split('@')[0] || 'PinNote User',
      planTier: 'Pro Yearly' as PlanTier,
      role: 'pro' as UserRole,
      updatedAt: Date.now(),
      notes: [],
    };
    const override = overridesBySub.get(matchedKey.googleSub) ?? null;
    const entitlement = resolveEffectiveApiEntitlement(account.planTier, account.role, override);

    if (!entitlement.apiEnabled || entitlement.apiSuspended) {
      appendApiLog({
        googleSub: matchedKey.googleSub,
        userEmail: matchedKey.userEmail,
        keyPrefix: matchedKey.keyPrefix,
        method: req.method,
        endpoint: req.path,
        statusCode: 403,
        payloadBytes: 0,
        latencyMs: Date.now() - startMs,
        surface: 'personal-site',
      });
      sendApiError(
        res,
        403,
        entitlement.apiSuspended ? 'API_ACCESS_SUSPENDED' : 'TIER_API_NOT_ENABLED',
        entitlement.apiSuspended
          ? 'API access for this account has been suspended by an administrator.'
          : 'Your current plan does not include Paid API access. Upgrade to Pro/Lifetime or activate the Personal Site Feed Pass.'
      );
      return;
    }

    for (const needed of requiredScopes) {
      if (!matchedKey.scopes.includes(needed) || !entitlement.allowedScopes.includes(needed)) {
        appendApiLog({
          googleSub: matchedKey.googleSub,
          userEmail: matchedKey.userEmail,
          keyPrefix: matchedKey.keyPrefix,
          method: req.method,
          endpoint: req.path,
          statusCode: 403,
          payloadBytes: 0,
          latencyMs: Date.now() - startMs,
          surface: 'personal-site',
        });
        sendApiError(
          res,
          403,
          'INSUFFICIENT_SCOPE',
          `This endpoint requires the "${needed}" scope on both your API key and active plan.`
        );
        return;
      }
    }

    // Sliding-window 60s rate limit enforcement
    const now = Date.now();
    const windowStart = now - 60_000;
    const timestamps = (rateWindowByKey.get(matchedKey.id) ?? []).filter((ts) => ts > windowStart);
    const limitPerMin = Math.max(1, entitlement.rateLimitPerMinute);
    const resetUnix = Math.ceil((now + 60_000) / 1000);

    res.setHeader('X-RateLimit-Limit', String(limitPerMin));
    res.setHeader('X-RateLimit-Reset', String(resetUnix));

    if (timestamps.length >= limitPerMin) {
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('Retry-After', '60');
      appendApiLog({
        googleSub: matchedKey.googleSub,
        userEmail: matchedKey.userEmail,
        keyPrefix: matchedKey.keyPrefix,
        method: req.method,
        endpoint: req.path,
        statusCode: 429,
        payloadBytes: 0,
        latencyMs: Date.now() - startMs,
        surface: 'personal-site',
      });
      sendApiError(
        res,
        429,
        'RATE_LIMIT_EXCEEDED',
        `Rate limit of ${limitPerMin} requests/minute exceeded. Retry after 60 seconds.`
      );
      return;
    }

    // Monthly quota + rollover credit pack enforcement
    const usage = refreshAccountCounts(matchedKey.googleSub);
    const quotaRemaining = Math.max(0, entitlement.totalAvailableQuota - usage.requestsThisMonth);
    res.setHeader('X-Quota-Limit', String(entitlement.totalAvailableQuota));
    res.setHeader('X-Quota-Remaining', String(Math.max(0, quotaRemaining - 1)));

    if (usage.requestsThisMonth >= entitlement.totalAvailableQuota) {
      res.setHeader('X-RateLimit-Remaining', '0');
      appendApiLog({
        googleSub: matchedKey.googleSub,
        userEmail: matchedKey.userEmail,
        keyPrefix: matchedKey.keyPrefix,
        method: req.method,
        endpoint: req.path,
        statusCode: 429,
        payloadBytes: 0,
        latencyMs: Date.now() - startMs,
        surface: 'personal-site',
      });
      sendApiError(
        res,
        429,
        'MONTHLY_QUOTA_EXCEEDED',
        `Monthly quota (${entitlement.totalAvailableQuota.toLocaleString()} requests) exhausted. Add a Credit Top-Up Pack or upgrade your tier.`
      );
      return;
    }

    // Payload size check on write/sync requests
    const contentLen = Number(req.headers['content-length'] || 0);
    const maxBytes = entitlement.maxPayloadKb * 1024;
    if (contentLen > maxBytes && maxBytes > 0) {
      sendApiError(
        res,
        413,
        'PAYLOAD_TOO_LARGE',
        `Request payload exceeds your tier limit of ${entitlement.maxPayloadKb} KB.`
      );
      return;
    }

    // Record successful metered request
    timestamps.push(now);
    rateWindowByKey.set(matchedKey.id, timestamps);
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, limitPerMin - timestamps.length)));

    matchedKey.lastUsedAt = new Date(now).toISOString();
    matchedKey.requestCount += 1;
    usage.requestsThisMonth += 1;
    usage.requestsLastMinute = timestamps.length;
    usage.payloadBytesThisMonth += contentLen;
    if (req.path.includes('/sync')) {
      usage.syncOpsThisMonth += 1;
    }

    (req as Request & { apiCtx?: AuthenticatedApiKeyContext; apiStartMs?: number }).apiCtx = {
      keyRecord: matchedKey,
      account,
      entitlement,
    };
    (req as Request & { apiStartMs?: number }).apiStartMs = startMs;
    next();
  };
}

/**
 * Authenticates PWA / Extension user management requests using verified Google SSO Firebase ID tokens.
 */
async function requireGoogleSession(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = getBearerToken(req);
  if (!token) {
    sendApiError(res, 401, 'AUTH_REQUIRED', 'Sign in with Google SSO to manage API keys and quotas.');
    return;
  }
  const identity = await verifyFirebaseIdToken(token);
  if (!identity) {
    sendApiError(res, 401, 'INVALID_SESSION_TOKEN', 'Your Google SSO session token is invalid or expired.');
    return;
  }
  (req as Request & { sessionIdentity?: VerifiedSessionIdentity }).sessionIdentity = identity;
  next();
}

async function requireAdminSession(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireGoogleSession(req, res, () => {
    const identity = (req as Request & { sessionIdentity?: VerifiedSessionIdentity }).sessionIdentity;
    if (!identity?.isAdmin) {
      sendApiError(res, 403, 'ADMIN_REQUIRED', 'Authorized Admin Google account required.');
      return;
    }
    next();
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  // Polar webhook needs the exact raw bytes for signature verification.
  app.use('/api/v1/payments/polar/webhook', express.raw({ type: '*/*', limit: '1mb' }));
  app.use(express.json({ limit: '1mb' }));

  // Optional cross-origin support ONLY for the guide-telemetry / client-ip
  // routes, so the static GitHub Pages build can talk to a separately deployed
  // backend (VITE_GUIDE_API_BASE_URL on the client). Default: no reflection
  // (same-origin only, existing behavior). Allowlist via env, exact origins:
  //   GUIDE_API_ALLOWED_ORIGINS=https://shday.app,https://pinnote.shday.app
  const guideApiAllowedOrigins = new Set(
    String(process.env.GUIDE_API_ALLOWED_ORIGINS || '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean)
  );
  const guideApiPath = (p: string) =>
    p === '/api/client-ip' ||
    p.startsWith('/api/guides/download') ||
    p.startsWith('/api/admin/guide-downloads') ||
    p === '/api/v1/client-ip' ||
    p.startsWith('/api/v1/guides/download') ||
    p.startsWith('/api/v1/admin/guide-downloads') ||
    // Split deployment (static frontend + this backend): allow the Pages
    // origin to call the sync vault + health probe cross-origin too.
    p === '/api/v1/health' ||
    p.startsWith('/api/v1/sync/');
  app.use((req, res, next) => {
    if (!guideApiPath(req.path)) return next();
    const origin = String(req.headers.origin || '');
    if (origin && guideApiAllowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Vary', 'Origin');
      if (req.method === 'OPTIONS') return res.status(204).end();
    } else if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });

  const apiRouter = express.Router();

  // Explicit CORS preflight support (never wildcard `*` on authenticated routes)
  apiRouter.options('*', (req, res) => {
    const origin = req.headers.origin;
    if (origin) {
      let allowed = false;
      for (const k of apiKeysById.values()) {
        if (k.status === 'active' && isOriginAllowedForApiKey(k.allowedOrigins, origin)) {
          allowed = true;
          break;
        }
      }
      if (allowed) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        res.setHeader('Vary', 'Origin');
      }
    }
    res.status(204).end();
  });

  // 1. Public Health & Discovery
  apiRouter.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'PinNote Paid Sync API',
      version: 'v1',
      timestamp: new Date().toISOString(),
      endpoints: [
        'GET /api/v1/notes',
        'GET /api/v1/notes/sync?since=<epochMs>',
        'POST /api/v1/notes/sync',
        'GET /api/v1/export?format=json|markdown|rss',
      ],
    });
  });

  // 2. External Paid API — Read Notes (Personal Sites, Static Blogs, Devices)
  apiRouter.get('/notes', requirePaidApiKey(['notes:read']), (req, res) => {
    const { keyRecord, account } = (req as Request & { apiCtx: AuthenticatedApiKeyContext }).apiCtx;
    const startMs = (req as Request & { apiStartMs?: number }).apiStartMs ?? Date.now();

    const folderFilter = typeof req.query.folder === 'string' ? req.query.folder.trim().toLowerCase() : '';
    const pinnedOnly = req.query.pinned === 'true';
    const tagFilter = typeof req.query.tag === 'string' ? req.query.tag.trim().toLowerCase() : '';
    const includeDeleted = req.query.includeDeleted === 'true';
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50) || 50));

    let items = account.notes.filter((n) => (includeDeleted ? true : !n.deletedAt));
    if (folderFilter) {
      items = items.filter(
        (n) =>
          n.folderId.toLowerCase() === folderFilter ||
          n.folderName.toLowerCase() === folderFilter
      );
    }
    if (pinnedOnly) {
      items = items.filter((n) => n.pinned);
    }
    if (tagFilter) {
      items = items.filter((n) => n.tags.some((t) => t.toLowerCase() === tagFilter));
    }

    items.sort((a, b) => b.updatedAt - a.updatedAt);
    const sliced = items.slice(0, limit);
    const body = {
      ok: true,
      data: {
        googleSub: account.googleSub,
        count: sliced.length,
        total: items.length,
        items: sliced,
      },
      meta: {
        syncedAt: Date.now(),
        keyPrefix: keyRecord.keyPrefix,
      },
    };
    const bytes = Buffer.byteLength(JSON.stringify(body), 'utf8');
    getOrCreateUsage(account.googleSub).payloadBytesThisMonth += bytes;
    appendApiLog({
      googleSub: account.googleSub,
      userEmail: account.email,
      keyPrefix: keyRecord.keyPrefix,
      method: 'GET',
      endpoint: '/api/v1/notes',
      statusCode: 200,
      payloadBytes: bytes,
      latencyMs: Date.now() - startMs,
      surface: req.headers['x-pinnote-surface'] === 'playground' ? 'playground' : 'personal-site',
    });
    res.json(body);
  });

  // 3. External Paid API — Incremental Pull Sync (?since=<epochMs>)
  apiRouter.get('/notes/sync', requirePaidApiKey(['notes:sync']), (req, res) => {
    const { keyRecord, account } = (req as Request & { apiCtx: AuthenticatedApiKeyContext }).apiCtx;
    const startMs = (req as Request & { apiStartMs?: number }).apiStartMs ?? Date.now();
    const since = Math.max(0, Number(req.query.since || 0) || 0);
    const includeDeleted = req.query.includeDeleted !== 'false';

    const changed = account.notes
      .filter((n) => n.updatedAt > since || (includeDeleted && n.deletedAt && n.deletedAt > since))
      .sort((a, b) => a.updatedAt - b.updatedAt);

    const activeItems = changed.filter((n) => !n.deletedAt);
    const deletedIds = changed.filter((n) => Boolean(n.deletedAt)).map((n) => n.id);
    const nextCursor =
      changed.length > 0 ? Math.max(...changed.map((n) => Math.max(n.updatedAt, n.deletedAt ?? 0))) : since || Date.now();

    const body = {
      ok: true,
      data: {
        googleSub: account.googleSub,
        since,
        nextCursor,
        hasMore: false,
        items: activeItems,
        deletedIds,
      },
      meta: {
        syncedAt: Date.now(),
        keyPrefix: keyRecord.keyPrefix,
      },
    };
    const bytes = Buffer.byteLength(JSON.stringify(body), 'utf8');
    getOrCreateUsage(account.googleSub).payloadBytesThisMonth += bytes;
    appendApiLog({
      googleSub: account.googleSub,
      userEmail: account.email,
      keyPrefix: keyRecord.keyPrefix,
      method: 'GET',
      endpoint: '/api/v1/notes/sync',
      statusCode: 200,
      payloadBytes: bytes,
      latencyMs: Date.now() - startMs,
      surface: req.headers['x-pinnote-surface'] === 'playground' ? 'playground' : 'device',
    });
    res.json(body);
  });

  // 4. External Paid API — Bi-Directional Incremental Push/Merge Sync
  apiRouter.post('/notes/sync', requirePaidApiKey(['notes:write', 'notes:sync']), (req, res) => {
    const { keyRecord, account } = (req as Request & { apiCtx: AuthenticatedApiKeyContext }).apiCtx;
    const startMs = (req as Request & { apiStartMs?: number }).apiStartMs ?? Date.now();
    const incomingItems = Array.isArray(req.body?.items) ? (req.body.items as Partial<ApiNoteItem>[]) : null;
    if (!incomingItems) {
      sendApiError(res, 400, 'INVALID_SYNC_BODY', 'Body must include an "items" array of note updates.');
      return;
    }

    const acceptedIds: string[] = [];
    const conflictedIds: string[] = [];
    const byId = new Map(account.notes.map((n) => [n.id, n]));

    for (const raw of incomingItems.slice(0, 50)) {
      if (!raw || typeof raw.id !== 'string' || !raw.id.trim()) continue;
      const incomingUpdatedAt = typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now();
      const existing = byId.get(raw.id);
      if (existing && existing.updatedAt > incomingUpdatedAt) {
        conflictedIds.push(raw.id);
        continue;
      }
      const merged: ApiNoteItem = {
        id: raw.id.trim().slice(0, 64),
        folderId: typeof raw.folderId === 'string' && raw.folderId ? raw.folderId.slice(0, 40) : existing?.folderId ?? 'quick',
        folderName: typeof raw.folderName === 'string' && raw.folderName ? raw.folderName.slice(0, 40) : existing?.folderName ?? 'Quick',
        slotIndex: (raw.slotIndex === 1 || raw.slotIndex === 2 ? raw.slotIndex : existing?.slotIndex ?? 0) as 0 | 1 | 2,
        title: typeof raw.title === 'string' ? raw.title.slice(0, 60) : existing?.title ?? 'Synced Note',
        content: typeof raw.content === 'string' ? raw.content.slice(0, 20_000) : existing?.content ?? '',
        pinned: typeof raw.pinned === 'boolean' ? raw.pinned : existing?.pinned ?? false,
        tags: Array.isArray(raw.tags)
          ? raw.tags.filter((t): t is string => typeof t === 'string').slice(0, 8)
          : existing?.tags ?? [],
        updatedAt: incomingUpdatedAt,
        deletedAt: typeof raw.deletedAt === 'number' ? raw.deletedAt : null,
        sourceSurface: 'api',
      };
      byId.set(merged.id, merged);
      acceptedIds.push(merged.id);
    }

    account.notes = Array.from(byId.values());
    account.updatedAt = Date.now();
    accountMirrors.set(account.googleSub, account);

    const body = {
      ok: true,
      data: {
        acceptedIds,
        conflictedIds,
        nextCursor: account.updatedAt,
        totalNotes: account.notes.filter((n) => !n.deletedAt).length,
      },
      meta: {
        syncedAt: Date.now(),
        keyPrefix: keyRecord.keyPrefix,
      },
    };
    const bytes = Buffer.byteLength(JSON.stringify(body), 'utf8');
    appendApiLog({
      googleSub: account.googleSub,
      userEmail: account.email,
      keyPrefix: keyRecord.keyPrefix,
      method: 'POST',
      endpoint: '/api/v1/notes/sync',
      statusCode: 200,
      payloadBytes: bytes,
      latencyMs: Date.now() - startMs,
      surface: req.headers['x-pinnote-surface'] === 'playground' ? 'playground' : 'device',
    });
    res.json(body);
  });

  // 5. External Paid API — Personal Website / Static Blog Feed Export (JSON / Markdown / RSS)
  apiRouter.get('/export', requirePaidApiKey(['export:read']), (req, res) => {
    const { keyRecord, account, entitlement } = (req as Request & { apiCtx: AuthenticatedApiKeyContext }).apiCtx;
    const startMs = (req as Request & { apiStartMs?: number }).apiStartMs ?? Date.now();
    const format = (typeof req.query.format === 'string' ? req.query.format.toLowerCase() : 'json') as
      | 'json'
      | 'markdown'
      | 'rss';

    if (format !== 'json' && format !== 'markdown' && format !== 'rss') {
      sendApiError(res, 400, 'UNSUPPORTED_FORMAT', 'Supported export formats: json, markdown, rss.');
      return;
    }
    if (!entitlement.exportFormats.includes(format)) {
      sendApiError(
        res,
        403,
        'EXPORT_FORMAT_LOCKED',
        `Format "${format}" requires Pro Yearly, Lifetime, or an active Add-On pack.`
      );
      return;
    }

    const pinnedOnly = req.query.pinned === 'true';
    const tagFilter = typeof req.query.tag === 'string' ? req.query.tag.trim().toLowerCase() : '';
    let items = account.notes.filter((n) => !n.deletedAt && n.content.trim().length > 0);
    if (pinnedOnly) items = items.filter((n) => n.pinned);
    if (tagFilter) items = items.filter((n) => n.tags.some((t) => t.toLowerCase() === tagFilter));
    items.sort((a, b) => b.updatedAt - a.updatedAt);

    if (format === 'markdown') {
      const md = items
        .map(
          (n) =>
            `---\ntitle: "${n.title.replace(/"/g, '\\"')}"\nfolder: "${n.folderName}"\npinned: ${n.pinned}\ntags: [${n.tags.map((t) => `"${t}"`).join(', ')}]\nupdatedAt: "${new Date(n.updatedAt).toISOString()}"\n---\n\n${n.content}\n`
        )
        .join('\n\n');
      const bytes = Buffer.byteLength(md, 'utf8');
      appendApiLog({
        googleSub: account.googleSub,
        userEmail: account.email,
        keyPrefix: keyRecord.keyPrefix,
        method: 'GET',
        endpoint: '/api/v1/export?format=markdown',
        statusCode: 200,
        payloadBytes: bytes,
        latencyMs: Date.now() - startMs,
        surface: 'personal-site',
      });
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.send(md);
      return;
    }

    if (format === 'rss') {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n  <channel>\n    <title>${escapeXml(account.name)} — PinNote Feed</title>\n    <link>https://pinnote.app</link>\n    <description>Personal synced notes feed powered by PinNote Paid API</description>\n${items
        .map(
          (n) =>
            `    <item>\n      <title>${escapeXml(n.title || 'Untitled Note')}</title>\n      <guid isPermaLink="false">${escapeXml(n.id)}</guid>\n      <pubDate>${new Date(n.updatedAt).toUTCString()}</pubDate>\n      <description>${escapeXml(n.content.slice(0, 600))}</description>\n    </item>`
        )
        .join('\n')}\n  </channel>\n</rss>`;
      const bytes = Buffer.byteLength(xml, 'utf8');
      appendApiLog({
        googleSub: account.googleSub,
        userEmail: account.email,
        keyPrefix: keyRecord.keyPrefix,
        method: 'GET',
        endpoint: '/api/v1/export?format=rss',
        statusCode: 200,
        payloadBytes: bytes,
        latencyMs: Date.now() - startMs,
        surface: 'personal-site',
      });
      res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
      res.send(xml);
      return;
    }

    const body = {
      ok: true,
      data: {
        format: 'json',
        exportedAt: new Date().toISOString(),
        author: account.name,
        count: items.length,
        items,
      },
    };
    const bytes = Buffer.byteLength(JSON.stringify(body), 'utf8');
    appendApiLog({
      googleSub: account.googleSub,
      userEmail: account.email,
      keyPrefix: keyRecord.keyPrefix,
      method: 'GET',
      endpoint: '/api/v1/export?format=json',
      statusCode: 200,
      payloadBytes: bytes,
      latencyMs: Date.now() - startMs,
      surface: 'personal-site',
    });
    res.json(body);
  });

  // --- Authenticated User Management Endpoints (Google SSO Firebase ID Token) ---

  // Mirror user's live PWA/Extension notes & plan tier into server-side API store
  apiRouter.post('/workspace/mirror', requireGoogleSession, (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const folders = Array.isArray(req.body?.folders) ? (req.body.folders as Folder[]) : [];
    const requestedPlan = req.body?.planTier as PlanTier | undefined;
    const validPlans: PlanTier[] = ['Free', 'Pro Monthly', 'Pro Yearly', 'Lifetime'];
    const planTier: PlanTier = identity.isAdmin
      ? 'Lifetime'
      : validPlans.includes(requestedPlan as PlanTier)
        ? (requestedPlan as PlanTier)
        : 'Free';
    const role: UserRole = identity.isAdmin
      ? 'admin'
      : planTier === 'Lifetime'
        ? 'lifetime'
        : planTier === 'Free'
          ? 'free'
          : 'pro';

    const notes = flattenFoldersToApiNotes(folders);
    accountMirrors.set(identity.sub, {
      googleSub: identity.sub,
      email: identity.email,
      name: identity.name,
      planTier,
      role,
      updatedAt: Date.now(),
      notes,
    });
    res.json({
      ok: true,
      data: {
        googleSub: identity.sub,
        mirroredNotes: notes.length,
        planTier,
      },
    });
  });

  // --- Google-Account-Keyed Cloud Sync Vault & 3/Day Manual Sync Quota ---
  function persistVaultAndMirror(
    identity: VerifiedSessionIdentity,
    folders: Folder[],
    requestedPlan: unknown,
    originSurface: 'pwa' | 'extension',
    trigger: 'login' | 'auto-edit' | 'manual',
    mergeWithExisting: boolean
  ): CloudSyncVaultRecord {
    const validPlans: PlanTier[] = ['Free', 'Pro Monthly', 'Pro Yearly', 'Lifetime'];
    const planTier: PlanTier = identity.isAdmin
      ? 'Lifetime'
      : validPlans.includes(requestedPlan as PlanTier)
        ? (requestedPlan as PlanTier)
        : 'Free';
    const role: UserRole = identity.isAdmin
      ? 'admin'
      : planTier === 'Lifetime'
        ? 'lifetime'
        : planTier === 'Free'
          ? 'free'
          : 'pro';

    const existingVault = cloudVaultsBySub.get(identity.sub);
    const nextFolders =
      mergeWithExisting && existingVault
        ? mergeServerFoldersByTimestamp(existingVault.folders, folders)
        : folders.length > 0
          ? folders
          : existingVault?.folders ?? [];

    const now = Date.now();
    const record: CloudSyncVaultRecord = {
      googleSub: identity.sub,
      email: identity.email,
      folders: nextFolders,
      updatedAt: now,
      originSurface,
      lastTrigger: trigger,
    };
    cloudVaultsBySub.set(identity.sub, record);

    accountMirrors.set(identity.sub, {
      googleSub: identity.sub,
      email: identity.email,
      name: identity.name,
      planTier,
      role,
      updatedAt: now,
      notes: flattenFoldersToApiNotes(nextFolders),
    });
    applyPolarGrantToMirror(identity.sub);

    return record;
  }

  // --- Polar.sh International Card Payments (env-gated; QR flow untouched when unconfigured) ---
  const VALID_POLAR_PLAN_IDS: PolarPlanId[] = ['monthly', 'yearly', 'pack-3', 'student', 'lifetime'];

  apiRouter.get('/payments/polar/status', (_req, res) => {
    const readiness = getPolarReadiness();
    res.json({
      ok: true,
      data: {
        enabled: readiness.enabled,
        env: readiness.env,
        products: readiness.consideredProducts,
        missing: readiness.missing,
      },
    });
  });

  apiRouter.post('/payments/polar/checkout', requireGoogleSession, async (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const planId = String(req.body?.planId || '') as PolarPlanId;
    if (!VALID_POLAR_PLAN_IDS.includes(planId)) {
      sendApiError(res, 400, 'INVALID_PLAN', 'Plan không hợp lệ. · Invalid plan.');
      return;
    }
    const productId = getPolarProductId(planId);
    const token = getPolarAccessToken();
    if (!token || !productId) {
      sendApiError(
        res,
        503,
        'POLAR_NOT_CONFIGURED',
        'Thanh toán thẻ quốc tế qua Polar chưa được cấu hình — hãy dùng QR/chuyển khoản. · International card payments via Polar are not configured yet — please use QR/bank transfer.'
      );
      return;
    }
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const appBaseUrl = getAppBaseUrl(host ? `${proto}://${host}` : undefined);
    const priorRecord = polarPaymentsStore.records.find(
      (r) => r.googleSub === identity.sub && r.planId === planId && r.status === 'pending'
    );
    try {
      const upstream = await fetch(`${getPolarApiBaseUrl()}/v1/checkouts`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          products: [productId],
          success_url: `${appBaseUrl}/pricing?polar=success&checkout_id={CHECKOUT_ID}`,
          customer_email: identity.email,
          customer_name: identity.name,
          external_customer_id: identity.sub,
          metadata: {
            sub: identity.sub,
            user_id: identity.sub,
            plan_id: planId,
            pricing_plan_id: planId,
            prior_checkout_id: priorRecord?.checkoutId ?? '',
          },
        }),
      });
      const payload = (await upstream.json().catch(() => null)) as {
        id?: string;
        url?: string;
        detail?: string;
      } | null;
      if (!upstream.ok || !payload?.id || !payload?.url) {
        sendApiError(
          res,
          502,
          'POLAR_CHECKOUT_FAILED',
          'Không tạo được phiên thanh toán Polar — thử lại sau hoặc dùng QR. · Could not create a Polar checkout — retry later or use QR.'
        );
        return;
      }
      const nowIso = new Date().toISOString();
      const record: PolarPaymentRecord = {
        id: `polar-${payload.id}`,
        checkoutId: payload.id,
        eventId: '',
        eventType: 'checkout.session.created',
        googleSub: identity.sub,
        userEmail: identity.email,
        planId,
        planTier: POLAR_PLAN_TIER_MAP[planId],
        amountUsd: POLAR_PLAN_AMOUNT_USD[planId],
        status: 'pending',
        granted: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      polarPaymentsStore.records = [record, ...polarPaymentsStore.records].slice(0, POLAR_PAYMENTS_MAX_RECORDS);
      persistPolarPaymentsStore();
      res.status(201).json({ ok: true, data: { checkoutId: payload.id, url: payload.url } });
    } catch {
      sendApiError(
        res,
        502,
        'POLAR_CHECKOUT_FAILED',
        'Không kết nối được Polar — thử lại sau hoặc dùng QR. · Could not reach Polar — retry later or use QR.'
      );
    }
  });

  apiRouter.post('/payments/polar/webhook', (req, res) => {
    const secret = getPolarWebhookSecret();
    if (!secret) {
      sendApiError(res, 503, 'POLAR_WEBHOOK_NOT_CONFIGURED', 'Webhook chưa được cấu hình. · Webhook is not configured.');
      return;
    }
    const rawBody: Buffer = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}), 'utf-8');
    const webhookId = String(req.headers['webhook-id'] || '');
    const timestamp = String(req.headers['webhook-timestamp'] || '');
    const signature = String(req.headers['webhook-signature'] || '');
    const verified = verifyPolarWebhookSignature({
      secret,
      webhookId,
      timestamp,
      signatureHeader: signature,
      rawBody,
    });
    if (!verified) {
      sendApiError(res, 400, 'INVALID_WEBHOOK_SIGNATURE', 'Chữ ký webhook không hợp lệ. · Invalid webhook signature.');
      return;
    }

    let event: { type?: string; data?: Record<string, unknown> } | null = null;
    try {
      event = JSON.parse(rawBody.toString('utf-8')) as { type?: string; data?: Record<string, unknown> };
    } catch {
      sendApiError(res, 400, 'INVALID_WEBHOOK_BODY', 'Nội dung webhook không hợp lệ. · Invalid webhook body.');
      return;
    }
    const eventType = String(event?.type || '');
    const data = (event?.data ?? {}) as Record<string, unknown>;

    // Idempotency: the same webhook-id is never granted twice.
    if (polarPaymentsStore.processedEventIds.includes(webhookId)) {
      res.json({ ok: true, data: { received: true, duplicate: true } });
      return;
    }

    const checkoutId =
      (typeof data.checkout_id === 'string' && data.checkout_id) ||
      (typeof data.id === 'string' && eventType.startsWith('checkout') ? data.id : '') ||
      '';
    const orderId =
      typeof data.id === 'string' && eventType.startsWith('order') ? data.id : '';
    const metadata = (data.metadata ?? {}) as Record<string, unknown>;
    const sub =
      (typeof metadata.sub === 'string' && metadata.sub) ||
      (typeof metadata.user_id === 'string' && metadata.user_id) ||
      (typeof data.external_customer_id === 'string' && data.external_customer_id) ||
      (typeof data.customer_external_id === 'string' && data.customer_external_id) ||
      '';
    const planIdRaw =
      (typeof metadata.plan_id === 'string' && metadata.plan_id) ||
      (typeof metadata.pricing_plan_id === 'string' && metadata.pricing_plan_id) ||
      '';
    const planId = (VALID_POLAR_PLAN_IDS.includes(planIdRaw as PolarPlanId)
      ? planIdRaw
      : '') as PolarPlanId;

    const isPaidEvent =
      eventType === 'order.paid' ||
      eventType === 'checkout.succeeded' ||
      (eventType === 'order.created' && data.status === 'paid') ||
      (eventType === 'checkout.updated' && data.status === 'succeeded');

    const pendingRecord = checkoutId
      ? polarPaymentsStore.records.find((r) => r.checkoutId === checkoutId)
      : undefined;
    const effectiveSub = sub || pendingRecord?.googleSub || '';
    const effectivePlanId = (planId || pendingRecord?.planId || '') as PolarPlanId;
    const nowIso = new Date().toISOString();

    if (isPaidEvent && effectiveSub && VALID_POLAR_PLAN_IDS.includes(effectivePlanId)) {
      const planTier = POLAR_PLAN_TIER_MAP[effectivePlanId];
      const amountRaw = data.total_amount ?? data.amount;
      const amountUsd =
        typeof amountRaw === 'number' && Number.isFinite(amountRaw)
          ? Math.round((amountRaw / 100) * 100) / 100
          : (pendingRecord?.amountUsd ?? POLAR_PLAN_AMOUNT_USD[effectivePlanId]);
      const email =
        (typeof data.customer_email === 'string' && data.customer_email) ||
        pendingRecord?.userEmail ||
        '';
      if (pendingRecord) {
        pendingRecord.status = 'paid';
        pendingRecord.granted = true;
        pendingRecord.eventId = webhookId;
        pendingRecord.eventType = eventType;
        if (orderId) pendingRecord.orderId = orderId;
        pendingRecord.amountUsd = amountUsd;
        pendingRecord.updatedAt = nowIso;
      } else {
        const record: PolarPaymentRecord = {
          id: orderId ? `polar-${orderId}` : `polar-${checkoutId || webhookId}`,
          checkoutId: checkoutId || undefined,
          orderId: orderId || undefined,
          eventId: webhookId,
          eventType,
          googleSub: effectiveSub,
          userEmail: email,
          planId: effectivePlanId,
          planTier,
          amountUsd,
          currency: typeof data.currency === 'string' ? data.currency : 'USD',
          status: 'paid',
          granted: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        polarPaymentsStore.records = [record, ...polarPaymentsStore.records].slice(0, POLAR_PAYMENTS_MAX_RECORDS);
      }
      // Grant entitlement on the account mirror (preserved across later syncs).
      const existingMirror = accountMirrors.get(effectiveSub);
      accountMirrors.set(effectiveSub, {
        googleSub: effectiveSub,
        email: email || existingMirror?.email || '',
        name: existingMirror?.name || '',
        planTier,
        role: planTier === 'Lifetime' ? 'lifetime' : 'pro',
        updatedAt: Date.now(),
        notes: existingMirror?.notes ?? [],
      });
    }

    polarPaymentsStore.processedEventIds = [
      webhookId,
      ...polarPaymentsStore.processedEventIds.filter((id) => id !== webhookId),
    ].slice(0, POLAR_PROCESSED_EVENTS_MAX);
    persistPolarPaymentsStore();
    res.json({ ok: true, data: { received: true, duplicate: false, granted: Boolean(isPaidEvent && effectiveSub) } });
  });

  // --- Route Tracking ingestion + Admin read/clear (trk_api_... codes) ---
  apiRouter.post('/tracking/route', (req, res) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const recent = (routeTrackingRateByIp.get(ip) ?? []).filter((t) => t > now - 60_000);
    if (recent.length >= 120) {
      sendApiError(res, 429, 'ROUTE_TRACKING_RATE_LIMITED', 'Quá nhiều sự kiện tracking. · Too many tracking events.');
      return;
    }
    recent.push(now);
    routeTrackingRateByIp.set(ip, recent);

    const body = (req.body ?? {}) as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const pathValue = typeof body.path === 'string' ? body.path.trim() : '';
    const id = typeof body.id === 'string' ? body.id.trim().slice(0, 80) : '';
    if (!/^trk_api_[a-z0-9][a-z0-9_-]*$/.test(code) || !pathValue.startsWith('/') || pathValue.length > 120 || !id) {
      sendApiError(res, 400, 'INVALID_ROUTE_EVENT', 'Sự kiện route không hợp lệ. · Invalid route event.');
      return;
    }
    if (routeTrackingEventIds.has(id)) {
      res.json({ ok: true, data: { duplicate: true } });
      return;
    }
    const rawTs = typeof body.ts === 'number' && Number.isFinite(body.ts) ? body.ts : now;
    const ts = Math.abs(now - rawTs) > 10 * 60_000 ? now : rawTs;
    const event: RouteTrackingEventRecord = {
      id,
      code,
      path: pathValue,
      tab: typeof body.tab === 'string' ? body.tab.slice(0, 40) : '',
      sub: typeof body.sub === 'string' && body.sub ? body.sub.slice(0, 80) : null,
      sessionId: typeof body.sessionId === 'string' ? body.sessionId.slice(0, 80) : 'unknown-session',
      ts,
    };
    routeTrackingEvents.push(event);
    if (routeTrackingEvents.length > ROUTE_TRACKING_MAX_EVENTS) {
      routeTrackingEvents = routeTrackingEvents.slice(-ROUTE_TRACKING_MAX_EVENTS);
    }
    routeTrackingEventIds.add(id);
    persistRouteTrackingStore();
    res.status(201).json({ ok: true, data: { recorded: true } });
  });

  apiRouter.get('/admin/tracking/routes', requireAdminSession, (_req, res) => {
    res.json({ ok: true, data: { events: routeTrackingEvents.slice(-ROUTE_TRACKING_MAX_EVENTS) } });
  });

  apiRouter.delete('/admin/tracking/routes', requireAdminSession, (_req, res) => {
    routeTrackingEvents = [];
    routeTrackingEventIds.clear();
    persistRouteTrackingStore();
    res.json({ ok: true, data: { cleared: true } });
  });

  // Check current sync status & remaining 3/day manual sync allowance
  apiRouter.get('/sync/status', requireGoogleSession, (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const dateKey = resolveSafeSyncDateKey(req.query.dateKey);
    const vault = cloudVaultsBySub.get(identity.sub);
    const manualQuota = getManualSyncQuotaForSub(identity.sub, dateKey);
    res.json({
      ok: true,
      data: {
        googleSub: identity.sub,
        vaultExists: Boolean(vault),
        lastSyncedAt: vault?.updatedAt ?? null,
        lastTrigger: vault?.lastTrigger ?? null,
        manualQuota,
      },
    });
  });

  // Auto-Sync Trigger #1: Pull & merge on successful Google SSO login (unlimited, separate from manual 3/day cap)
  apiRouter.post('/sync/login', requireGoogleSession, (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const incomingFolders = Array.isArray(req.body?.folders) ? (req.body.folders as Folder[]) : [];
    const originSurface: 'pwa' | 'extension' = req.body?.originSurface === 'extension' ? 'extension' : 'pwa';
    const dateKey = resolveSafeSyncDateKey(req.body?.dateKey);

    const record = persistVaultAndMirror(
      identity,
      incomingFolders,
      req.body?.planTier,
      originSurface,
      'login',
      true
    );
    const manualQuota = getManualSyncQuotaForSub(identity.sub, dateKey);

    res.json({
      ok: true,
      data: {
        trigger: 'login',
        syncedAt: record.updatedAt,
        folders: record.folders,
        manualQuota,
      },
    });
  });

  // Auto-Sync Trigger #2: Immediate / debounced sync after note edit (unlimited, separate from manual 3/day cap)
  apiRouter.post('/sync/auto', requireGoogleSession, (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const incomingFolders = Array.isArray(req.body?.folders) ? (req.body.folders as Folder[]) : [];
    const originSurface: 'pwa' | 'extension' = req.body?.originSurface === 'extension' ? 'extension' : 'pwa';
    const dateKey = resolveSafeSyncDateKey(req.body?.dateKey);

    const record = persistVaultAndMirror(
      identity,
      incomingFolders,
      req.body?.planTier,
      originSurface,
      'auto-edit',
      true
    );
    const manualQuota = getManualSyncQuotaForSub(identity.sub, dateKey);

    res.json({
      ok: true,
      data: {
        trigger: 'auto-edit',
        syncedAt: record.updatedAt,
        manualQuota,
      },
    });
  });

  // Manual Sync Trigger: On-demand sync strictly capped at 3 times per day per Google account
  apiRouter.post('/sync/manual', requireGoogleSession, (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const incomingFolders = Array.isArray(req.body?.folders) ? (req.body.folders as Folder[]) : [];
    const originSurface: 'pwa' | 'extension' = req.body?.originSurface === 'extension' ? 'extension' : 'pwa';
    const dateKey = resolveSafeSyncDateKey(req.body?.dateKey);

    const quota = getManualSyncQuotaForSub(identity.sub, dateKey);
    if (quota.remaining <= 0) {
      sendApiError(
        res,
        429,
        'MANUAL_SYNC_LIMIT_REACHED',
        'Daily manual sync limit reached (3/3 used today). Automatic login and post-edit syncs remain active; manual sync resets tomorrow.',
        { manualQuota: quota }
      );
      return;
    }

    const nextQuotaRecord: ServerManualSyncQuotaRecord = {
      dateKey,
      used: quota.used + 1,
      limit: MANUAL_SYNC_DAILY_CAP,
      lastManualSyncAt: new Date().toISOString(),
    };
    manualSyncQuotaBySub.set(identity.sub, nextQuotaRecord);

    const record = persistVaultAndMirror(
      identity,
      incomingFolders,
      req.body?.planTier,
      originSurface,
      'manual',
      true
    );

    res.json({
      ok: true,
      data: {
        trigger: 'manual',
        syncedAt: record.updatedAt,
        folders: record.folders,
        manualQuota: {
          ...nextQuotaRecord,
          remaining: Math.max(0, MANUAL_SYNC_DAILY_CAP - nextQuotaRecord.used),
        },
      },
    });
  });

  // Get user's API keys, usage, webhooks & resolved entitlement
  apiRouter.get('/account/state', requireGoogleSession, (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const mirror = accountMirrors.get(identity.sub);
    const polarGrantTier = polarGrantTierForSub(identity.sub);
    const basePlanTier: PlanTier = mirror?.planTier ?? 'Free';
    const planTier: PlanTier = identity.isAdmin
      ? 'Lifetime'
      : polarGrantTier && PLAN_TIER_RANK[polarGrantTier] > PLAN_TIER_RANK[basePlanTier]
        ? polarGrantTier
        : basePlanTier;
    const role: UserRole = identity.isAdmin
      ? 'admin'
      : planTier === 'Lifetime'
        ? 'lifetime'
        : planTier === 'Free'
          ? (mirror?.role ?? 'free')
          : 'pro';
    const override = overridesBySub.get(identity.sub) ?? null;
    const entitlement = resolveEffectiveApiEntitlement(planTier, role, override);
    const usage = refreshAccountCounts(identity.sub);

    const keys = Array.from(apiKeysById.values())
      .filter((k) => k.googleSub === identity.sub)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const webhooks = Array.from(webhooksById.values()).filter((w) => w.googleSub === identity.sub);
    const recentLogs = apiLogs.filter((l) => l.googleSub === identity.sub).slice(0, 30);

    res.json({
      ok: true,
      data: {
        entitlement,
        usage,
        keys,
        webhooks,
        recentLogs,
      },
    });
  });

  // Generate new hashed API key (plaintext returned ONCE)
  apiRouter.post('/keys', requireGoogleSession, (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const mirror = accountMirrors.get(identity.sub);
    const planTier: PlanTier = identity.isAdmin ? 'Lifetime' : mirror?.planTier ?? 'Free';
    const role: UserRole = identity.isAdmin ? 'admin' : mirror?.role ?? 'free';
    const entitlement = resolveEffectiveApiEntitlement(
      planTier,
      role,
      overridesBySub.get(identity.sub) ?? null
    );

    if (!entitlement.apiEnabled) {
      sendApiError(
        res,
        403,
        'API_NOT_ENTITLED',
        'Upgrade to Pro/Lifetime or enable the Personal Site Feed Pass to create API keys.'
      );
      return;
    }

    const usage = refreshAccountCounts(identity.sub);
    if (usage.activeKeyCount >= entitlement.maxActiveKeys) {
      sendApiError(
        res,
        403,
        'MAX_KEYS_REACHED',
        `Your plan allows up to ${entitlement.maxActiveKeys} active API keys. Revoke an unused key first.`
      );
      return;
    }

    const label = String(req.body?.label || 'Personal Sync Key').trim().slice(0, 48);
    const requestedScopes: ApiScope[] = Array.isArray(req.body?.scopes)
      ? (req.body.scopes as ApiScope[])
      : (['notes:read'] as ApiScope[]);
    const scopes: ApiScope[] = requestedScopes.filter((s): s is ApiScope =>
      entitlement.allowedScopes.includes(s)
    );
    if (scopes.length === 0) {
      sendApiError(res, 400, 'INVALID_SCOPES', 'Select at least one scope permitted by your active tier.');
      return;
    }

    const expiresInDays = Number(req.body?.expiresInDays || 0);
    const expiresAt =
      expiresInDays > 0 && expiresInDays <= 730
        ? new Date(Date.now() + expiresInDays * 86_400_000).toISOString()
        : null;
    const allowedOrigins = validateOriginList(String(req.body?.allowedOrigins || ''));

    const plaintextKey = `pn_live_${crypto.randomBytes(24).toString('hex')}`;
    const record: ApiKeyRecord = {
      id: `key-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      googleSub: identity.sub,
      userEmail: identity.email,
      label: label || 'Personal Sync Key',
      keyPrefix: maskApiKey(plaintextKey),
      keyHash: sha256Hex(plaintextKey),
      scopes,
      allowedOrigins,
      status: 'active',
      createdAt: new Date().toISOString(),
      expiresAt,
      lastUsedAt: null,
      revokedAt: null,
      requestCount: 0,
    };

    apiKeysById.set(record.id, record);
    refreshAccountCounts(identity.sub);
    res.status(201).json({
      ok: true,
      data: {
        key: record,
        plaintextKey,
      },
    });
  });

  // Rotate an existing API key (revokes old hash, issues fresh plaintext ONCE)
  apiRouter.post('/keys/:id/rotate', requireGoogleSession, (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const existing = apiKeysById.get(req.params.id);
    if (!existing || existing.googleSub !== identity.sub) {
      sendApiError(res, 404, 'KEY_NOT_FOUND', 'API key not found for your account.');
      return;
    }
    if (existing.status !== 'active') {
      sendApiError(res, 400, 'KEY_NOT_ACTIVE', 'Only active keys can be rotated.');
      return;
    }

    existing.status = 'revoked';
    existing.revokedAt = new Date().toISOString();

    const plaintextKey = `pn_live_${crypto.randomBytes(24).toString('hex')}`;
    const rotated: ApiKeyRecord = {
      ...existing,
      id: `key-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      keyPrefix: maskApiKey(plaintextKey),
      keyHash: sha256Hex(plaintextKey),
      status: 'active',
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
      revokedAt: null,
      requestCount: 0,
    };
    apiKeysById.set(rotated.id, rotated);
    refreshAccountCounts(identity.sub);

    res.json({
      ok: true,
      data: {
        revokedKeyId: existing.id,
        key: rotated,
        plaintextKey,
      },
    });
  });

  // Revoke an API key immediately
  apiRouter.delete('/keys/:id', requireGoogleSession, (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const existing = apiKeysById.get(req.params.id);
    if (!existing || (existing.googleSub !== identity.sub && !identity.isAdmin)) {
      sendApiError(res, 404, 'KEY_NOT_FOUND', 'API key not found.');
      return;
    }
    existing.status = 'revoked';
    existing.revokedAt = new Date().toISOString();
    refreshAccountCounts(existing.googleSub);
    res.json({ ok: true, data: { revokedKeyId: existing.id } });
  });

  // Register SSRF-validated HTTPS Webhook
  apiRouter.post('/webhooks', requireGoogleSession, (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const mirror = accountMirrors.get(identity.sub);
    const planTier: PlanTier = identity.isAdmin ? 'Lifetime' : mirror?.planTier ?? 'Free';
    const role: UserRole = identity.isAdmin ? 'admin' : mirror?.role ?? 'free';
    const entitlement = resolveEffectiveApiEntitlement(
      planTier,
      role,
      overridesBySub.get(identity.sub) ?? null
    );
    const usage = refreshAccountCounts(identity.sub);

    if (!entitlement.apiEnabled || entitlement.maxWebhooks <= 0) {
      sendApiError(res, 403, 'WEBHOOKS_NOT_ENTITLED', 'Your current plan does not include outgoing webhooks.');
      return;
    }
    if (usage.webhookCount >= entitlement.maxWebhooks) {
      sendApiError(
        res,
        403,
        'MAX_WEBHOOKS_REACHED',
        `Webhook limit (${entitlement.maxWebhooks}) reached. Upgrade or add the Webhook Relay Pack.`
      );
      return;
    }

    const urlCheck = validateSafeWebhookUrl(String(req.body?.url || ''));
    if (!urlCheck.ok) {
      sendApiError(res, 400, 'INVALID_WEBHOOK_URL', urlCheck.reason);
      return;
    }

    const validEvents = ['note.updated', 'note.pinned', 'sync.completed'] as const;
    const rawEvents = Array.isArray(req.body?.events) ? req.body.events : ['note.pinned'];
    const events = rawEvents.filter((e: unknown): e is (typeof validEvents)[number] =>
      validEvents.includes(e as (typeof validEvents)[number])
    );

    const signingSecret = `whsec_${crypto.randomBytes(16).toString('hex')}`;
    const webhook: ApiWebhookRecord = {
      id: `wh-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      googleSub: identity.sub,
      url: urlCheck.href,
      events: events.length > 0 ? events : ['note.pinned'],
      secretPreview: `${signingSecret.slice(0, 10)}…${signingSecret.slice(-4)}`,
      active: true,
      createdAt: new Date().toISOString(),
      lastTriggeredAt: null,
      lastStatusCode: null,
    };

    webhooksById.set(webhook.id, webhook);
    webhookSecretsById.set(webhook.id, signingSecret);
    refreshAccountCounts(identity.sub);

    res.status(201).json({
      ok: true,
      data: {
        webhook,
        signingSecret,
      },
    });
  });

  apiRouter.delete('/webhooks/:id', requireGoogleSession, (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const existing = webhooksById.get(req.params.id);
    if (!existing || (existing.googleSub !== identity.sub && !identity.isAdmin)) {
      sendApiError(res, 404, 'WEBHOOK_NOT_FOUND', 'Webhook not found.');
      return;
    }
    webhooksById.delete(existing.id);
    webhookSecretsById.delete(existing.id);
    refreshAccountCounts(existing.googleSub);
    res.json({ ok: true, data: { deletedWebhookId: existing.id } });
  });

  // Safe HMAC-signed Webhook Dry-Run Test (never makes unvalidated outbound SSRF fetches)
  apiRouter.post('/webhooks/:id/test', requireGoogleSession, (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const existing = webhooksById.get(req.params.id);
    if (!existing || existing.googleSub !== identity.sub) {
      sendApiError(res, 404, 'WEBHOOK_NOT_FOUND', 'Webhook not found.');
      return;
    }
    const secret = webhookSecretsById.get(existing.id) ?? 'whsec_test';
    const samplePayload = JSON.stringify({
      event: existing.events[0] ?? 'note.pinned',
      googleSub: identity.sub,
      timestamp: new Date().toISOString(),
      note: { id: 'quick-n1', title: 'Pinned Note', pinned: true },
    });
    const signature = crypto.createHmac('sha256', secret).update(samplePayload).digest('hex');
    existing.lastTriggeredAt = new Date().toISOString();
    existing.lastStatusCode = 200;

    res.json({
      ok: true,
      data: {
        webhookId: existing.id,
        url: existing.url,
        signatureHeader: `sha256=${signature}`,
        payload: JSON.parse(samplePayload),
      },
    });
  });

  // Activate an API Add-On Pack (linked to verified Google sub)
  apiRouter.post('/addons/activate', requireGoogleSession, (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const packId = req.body?.packId as ApiAddOnPackId;
    const pack = API_ADDON_PACKS.find((p) => p.id === packId);
    if (!pack) {
      sendApiError(res, 400, 'UNKNOWN_ADDON_PACK', 'Requested API add-on pack does not exist.');
      return;
    }
    const current = overridesBySub.get(identity.sub) ?? {
      googleSub: identity.sub,
      userEmail: identity.email,
      apiSuspended: false,
      bonusCredits: 0,
      activeAddOns: [],
      updatedAt: new Date().toISOString(),
      updatedBy: identity.email,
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
      updatedBy: identity.email,
      note: `Activated ${pack.name}`,
    };
    overridesBySub.set(identity.sub, updated);

    res.json({ ok: true, data: { override: updated } });
  });

  // --- Strictly Admin-Protected API Operations Endpoints ---
  apiRouter.get('/admin/api-ops', requireAdminSession, (_req, res) => {
    res.json({
      ok: true,
      data: {
        keys: Array.from(apiKeysById.values()),
        webhooks: Array.from(webhooksById.values()),
        overrides: Object.fromEntries(overridesBySub.entries()),
        usageBySub: Object.fromEntries(usageBySub.entries()),
        logs: apiLogs.slice(0, 100),
      },
    });
  });

  apiRouter.patch('/admin/api-ops/:sub', requireAdminSession, (req, res) => {
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const targetSub = String(req.params.sub || '').trim();
    if (!targetSub) {
      sendApiError(res, 400, 'MISSING_SUB', 'Target Google sub ID is required.');
      return;
    }

    const existing = overridesBySub.get(targetSub) ?? {
      googleSub: targetSub,
      userEmail: String(req.body?.userEmail || ''),
      apiSuspended: false,
      bonusCredits: 0,
      activeAddOns: [],
      updatedAt: new Date().toISOString(),
      updatedBy: identity.email,
    };

    const next: AdminUserApiOverride = {
      ...existing,
      userEmail: typeof req.body?.userEmail === 'string' ? req.body.userEmail : existing.userEmail,
      apiSuspended:
        typeof req.body?.apiSuspended === 'boolean' ? req.body.apiSuspended : existing.apiSuspended,
      customMonthlyQuota:
        req.body?.customMonthlyQuota === null || typeof req.body?.customMonthlyQuota === 'number'
          ? req.body.customMonthlyQuota
          : existing.customMonthlyQuota,
      customRateLimitPerMinute:
        req.body?.customRateLimitPerMinute === null ||
        typeof req.body?.customRateLimitPerMinute === 'number'
          ? req.body.customRateLimitPerMinute
          : existing.customRateLimitPerMinute,
      bonusCredits:
        typeof req.body?.bonusCredits === 'number'
          ? Math.max(0, req.body.bonusCredits)
          : existing.bonusCredits,
      activeAddOns: Array.isArray(req.body?.activeAddOns)
        ? (req.body.activeAddOns as ApiAddOnPackId[])
        : existing.activeAddOns,
      note: typeof req.body?.note === 'string' ? req.body.note.slice(0, 200) : existing.note,
      updatedAt: new Date().toISOString(),
      updatedBy: identity.email,
    };

    overridesBySub.set(targetSub, next);
    res.json({ ok: true, data: { override: next } });
  });

  // --- Direct Brand Ad Serving, Telemetry & Shareable Partner Reporting ---
  const isKnownAdSlot = (slotId: string): boolean => Boolean(getAdSpotById(directAdsStore, slotId));

  // Public sanitized ad serving (zero advertiser PII, budgets, or share tokens exposed)
  apiRouter.get('/ads/serve', (req, res) => {
    const slotId = String(req.query.slot || 'footer_strip_320x50');
    const surface: AdSurface = req.query.surface === 'extension' ? 'extension' : 'pwa';
    if (!isKnownAdSlot(slotId)) {
      sendApiError(res, 400, 'INVALID_AD_SLOT', 'Unknown ad slot identifier.');
      return;
    }
    const seed = Math.max(0, Number(req.query.seed || 0) || 0);
    const unit = selectAdForSlot({
      state: directAdsStore,
      slotId,
      surface,
      rotationSeed: seed,
    });
    res.json({
      ok: true,
      data: {
        adsEnabled: directAdsStore.governance.adsEnabled,
        collapseWhenEmpty: directAdsStore.governance.collapseWhenEmpty,
        allowHouseUpgradeFallback: directAdsStore.governance.allowHouseUpgradeFallback,
        unit,
      },
    });
  });

  // First-party ad impression & click tracking (per-IP spam throttled, strictly validated)
  apiRouter.post('/ads/events', (req, res) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const recent = (adEventRateByIp.get(ip) ?? []).filter((t) => t > now - 60_000);
    if (recent.length >= 60) {
      sendApiError(res, 429, 'AD_EVENT_RATE_LIMITED', 'Too many ad telemetry events.');
      return;
    }
    recent.push(now);
    adEventRateByIp.set(ip, recent);

    const type = req.body?.type === 'click' ? 'click' : req.body?.type === 'impression' ? 'impression' : null;
    const campaignId = typeof req.body?.campaignId === 'string' ? req.body.campaignId.trim() : '';
    const creativeId = typeof req.body?.creativeId === 'string' ? req.body.creativeId.trim() : '';
    const slotId = String(req.body?.slotId || '');
    const surface: AdSurface = req.body?.surface === 'extension' ? 'extension' : 'pwa';
    const viewportBucket: AdViewportBucket =
      req.body?.viewportBucket === 'single-390' || req.body?.viewportBucket === 'duo-780'
        ? req.body.viewportBucket
        : 'desktop';
    const userTier: 'guest' | 'free' = req.body?.userTier === 'free' ? 'free' : 'guest';

    if (!type || !campaignId || !creativeId || !isKnownAdSlot(slotId)) {
      sendApiError(res, 400, 'INVALID_AD_EVENT', 'Invalid ad telemetry payload.');
      return;
    }

    const creative = directAdsStore.creatives.find(
      (c) => c.id === creativeId && c.campaignId === campaignId
    );
    const campaign = creative
      ? directAdsStore.campaigns.find((c) => c.id === creative.campaignId)
      : undefined;
    const advertiser = campaign
      ? directAdsStore.advertisers.find((a) => a.id === campaign.advertiserId)
      : undefined;
    if (!creative || !campaign || !advertiser) {
      sendApiError(res, 404, 'AD_CREATIVE_NOT_FOUND', 'Target campaign creative not found.');
      return;
    }

    // Eligibility re-check server-side (never trust the client): creative must
    // be active, campaign active & inside its flight window, advertiser active,
    // and the event must match the booked slot + targeted surface. Slot surface
    // is intrinsic: extension slot only serves extension and vice versa.
    const slotSurface: AdSurface = getAdSpotById(directAdsStore, slotId)?.surface ?? (slotId === 'extension_footer_compact' ? 'extension' : 'pwa');
    const todayIso = getTodayIsoDate();
    const eligible =
      isAdSpotServable(directAdsStore, slotId) &&
      creative.status === 'active' &&
      creative.slotId === slotId &&
      campaign.status === 'active' &&
      advertiser.status === 'active' &&
      campaign.slotIds.includes(slotId) &&
      campaign.targetSurfaces.includes(surface) &&
      surface === slotSurface &&
      todayIso >= campaign.startDate &&
      todayIso <= campaign.endDate;
    if (!eligible) {
      sendApiError(res, 409, 'AD_NOT_ELIGIBLE', 'Ad is not currently eligible for delivery tracking.');
      return;
    }

    // Impression caps are hard delivery limits: a capped campaign must not
    // accrue further impressions (clicks on already-delivered ads still count).
    if (type === 'impression') {
      const totals = getCampaignTotals(directAdsStore, campaign.id, todayIso);
      const cappedTotal =
        campaign.impressionCapTotal > 0 && totals.totalImpressions >= campaign.impressionCapTotal;
      const cappedDaily =
        campaign.dailyImpressionCap > 0 && totals.todayImpressions >= campaign.dailyImpressionCap;
      if (cappedTotal || cappedDaily) {
        sendApiError(res, 409, 'AD_CAMPAIGN_CAPPED', 'Campaign impression cap reached.');
        return;
      }
    }

    directAdsStore = recordAdEventInState(directAdsStore, {
      type,
      campaignId,
      creativeId,
      slotId,
      surface,
      viewportBucket,
      userTier,
    });
    persistDirectAdsStore();

    res.status(201).json({ ok: true, data: { recorded: true } });
  });

  // Read-only Shareable Brand Partner Performance Report (scoped strictly to shareToken)
  apiRouter.get('/ads/report/:shareToken', (req, res) => {
    const token = String(req.params.shareToken || '').trim();
    if (!token || token.length < 12) {
      sendApiError(res, 404, 'REPORT_NOT_FOUND', 'Partner performance report not found.');
      return;
    }
    const matchedCampaign = directAdsStore.campaigns.find(
      (c) => c.shareToken && constantTimeStringMatch(c.shareToken, token)
    );
    if (!matchedCampaign) {
      sendApiError(res, 404, 'REPORT_NOT_FOUND', 'Partner performance report not found.');
      return;
    }
    // Optional filters: ?from=dd-mm-yyyy&to=dd-mm-yyyy&slot=<slotId>&surface=pwa|extension&cta=<label>
    const fromRaw = String(req.query.from || '').trim();
    const toRaw = String(req.query.to || '').trim();
    const slotRaw = String(req.query.slot || '').trim();
    const surfaceRaw = String(req.query.surface || '').trim();
    const ctaRaw = String(req.query.cta || '').trim();
    const fromIso = fromRaw ? parseDdMmYyyy(fromRaw) : undefined;
    const toIso = toRaw ? parseDdMmYyyy(toRaw) : undefined;
    if ((fromRaw && !fromIso) || (toRaw && !toIso) || (fromIso && toIso && fromIso > toIso)) {
      sendApiError(res, 400, 'INVALID_REPORT_FILTER', 'Invalid date filter — use dd-mm-yyyy and from <= to.');
      return;
    }
    if (slotRaw && slotRaw !== 'all' && !isKnownAdSlot(slotRaw)) {
      sendApiError(res, 400, 'INVALID_REPORT_FILTER', 'Invalid placement filter.');
      return;
    }
    if (surfaceRaw && surfaceRaw !== 'all' && surfaceRaw !== 'pwa' && surfaceRaw !== 'extension') {
      sendApiError(res, 400, 'INVALID_REPORT_FILTER', 'Invalid surface filter.');
      return;
    }
    const filter: CampaignReportFilter | undefined =
      fromIso || toIso || slotRaw || surfaceRaw || ctaRaw
        ? {
            fromDate: fromIso ?? undefined,
            toDate: toIso ?? undefined,
            slotId: slotRaw ? (slotRaw as CampaignReportFilter['slotId']) : undefined,
            surface: surfaceRaw ? (surfaceRaw as CampaignReportFilter['surface']) : undefined,
            ctaLabel: ctaRaw || undefined,
          }
        : undefined;
    const report = buildCampaignPerformanceReport(directAdsStore, matchedCampaign.id, new Date(), filter);
    if (!report) {
      sendApiError(res, 404, 'REPORT_NOT_FOUND', 'Unable to build report.');
      return;
    }
    // Public partner report: strip internal booking notes before leaving the
    // server. (shareToken intentionally stays — the holder already has it via
    // the URL and the client uses it for "copy share link"; advertiser contact
    // PII is already excluded by buildCampaignPerformanceReport, and detailed
    // demographics are never sent to unauthenticated share-token holders.)
    const publicCampaign = { ...report.campaign };
    delete publicCampaign.notes;
    const comparison = buildCampaignReportComparison(directAdsStore, matchedCampaign, filter, report.totals);
    res.json({ ok: true, data: { report: { ...report, campaign: publicCampaign, comparison } } });
  });

  // Strictly Admin-Protected Direct Brand Ad Management State
  apiRouter.get('/admin/ads/state', requireAdminSession, (_req, res) => {
    res.json({ ok: true, data: { state: directAdsStore } });
  });

  apiRouter.put('/admin/ads/state', requireAdminSession, (req, res) => {
    const incoming = req.body?.state as Partial<DirectAdsState> | undefined;
    if (
      !incoming ||
      !Array.isArray(incoming.advertisers) ||
      !Array.isArray(incoming.campaigns) ||
      !Array.isArray(incoming.creatives)
    ) {
      sendApiError(res, 400, 'INVALID_ADS_STATE', 'Valid advertisers, campaigns, and creatives arrays are required.');
      return;
    }

    // Sanitize all external URLs & hex colors server-side before committing
    const sanitizedAdvertisers = incoming.advertisers.slice(0, 50).map((a) => ({
      ...a,
      name: String(a.name || 'Brand Partner').trim().slice(0, 64),
      industry: String(a.industry || 'General').trim().slice(0, 48),
      contactName: String(a.contactName || '').trim().slice(0, 64),
      contactEmail: String(a.contactEmail || '').trim().slice(0, 120),
      websiteUrl: sanitizeAdUrl(a.websiteUrl) ?? 'https://pinnote.app',
      brandColor: sanitizeHexColor(a.brandColor),
      monogram: String(a.monogram || 'AD').trim().toUpperCase().slice(0, 3) || 'AD',
    }));

    const sanitizedCreatives = incoming.creatives.slice(0, 150).map((c) => ({
      ...c,
      headline: String(c.headline || 'Partner Offer').trim().slice(0, 80),
      subcopy: String(c.subcopy || '').trim().slice(0, 140),
      ctaLabel: String(c.ctaLabel || 'Learn More').trim().slice(0, 24),
      destinationUrl: sanitizeAdUrl(c.destinationUrl) ?? 'https://pinnote.app/pricing',
      accentColor: sanitizeHexColor(c.accentColor),
    }));

    directAdsStore = {
      version: 1,
      governance: {
        ...directAdsStore.governance,
        ...(incoming.governance ?? {}),
        enforceNoAdsInEditor: true,
        maxActiveSlotsPerPage: 1,
        updatedAt: new Date().toISOString(),
      },
      spots: normalizeAdSpots(incoming.spots ?? directAdsStore.spots),
      advertisers: sanitizedAdvertisers,
      campaigns: incoming.campaigns.slice(0, 100),
      creatives: sanitizedCreatives,
      dailyMetrics: Array.isArray(incoming.dailyMetrics)
        ? incoming.dailyMetrics.slice(-2000)
        : directAdsStore.dailyMetrics,
      recentEvents: Array.isArray(incoming.recentEvents)
        ? incoming.recentEvents.slice(0, 120)
        : directAdsStore.recentEvents,
    };
    persistDirectAdsStore();

    res.json({ ok: true, data: { state: directAdsStore } });
  });

  // --- Login-Gated Bilingual User Guide Download API (8-char alphanumeric tracking code) ---
  function handleAuthenticatedGuideDownload(req: Request, res: Response) {
    const startMs = Date.now();
    const identity = (req as Request & { sessionIdentity: VerifiedSessionIdentity }).sessionIdentity;
    const rawRole = String(req.body?.guide ?? req.query.guide ?? '').trim().toLowerCase();
    const rawFormat = String(req.body?.format ?? req.query.format ?? 'html').trim().toLowerCase();
    const rawCode = String(req.body?.code ?? req.query.code ?? req.query.ref ?? '').trim().toUpperCase();
    const surface = req.body?.surface === 'extension' || req.query.surface === 'extension' ? 'extension' : 'pwa';

    if (!VALID_GUIDE_ROLES.includes(rawRole as UserGuideRoleId)) {
      sendApiError(
        res,
        400,
        'INVALID_GUIDE_ROLE',
        'Supported user guides: admin, paid, free, guest.'
      );
      return;
    }

    const guideRole = rawRole as UserGuideRoleId;
    const format: GuideDownloadFormat = rawFormat === 'md' ? 'md' : 'html';
    // Every download binds a UNIQUE 8-char code: reuse the client-supplied code only when it is
    // a valid letter+digit [A-Z0-9]{8} code not already recorded; otherwise issue a fresh one.
    let trackingCode =
      isValidTrackingCode(rawCode) && !guideDownloadLogs.some((e) => e.trackingCode === rawCode)
        ? rawCode
        : generateServerTrackingCode();
    while (guideDownloadLogs.some((e) => e.trackingCode === trackingCode)) {
      trackingCode = generateServerTrackingCode();
    }
    const downloadedAt = new Date().toISOString();
    const downloadUrl = `/api/guides/download?guide=${encodeURIComponent(guideRole)}&code=${encodeURIComponent(trackingCode)}&format=${encodeURIComponent(format)}`;
    const accountMirror = accountMirrors.get(identity.sub);
    const userPlanTier = identity.isAdmin
      ? 'Lifetime'
      : accountMirror?.planTier ?? String(req.body?.planTier || 'Free').slice(0, 24);

    const logEntry: GuideDownloadLogEntry = {
      id: `gdl-${Date.now()}-${trackingCode.toLowerCase()}`,
      trackingCode,
      guideRole,
      format,
      userSub: identity.sub,
      userEmail: identity.email,
      userName: identity.name,
      userPlanTier,
      downloadUrl,
      downloadedAt,
      surface,
      origin: 'api',
      isSample: false,
    };

    guideDownloadLogs.unshift(logEntry);
    persistedGuideDownloadLogs.unshift(logEntry);
    if (persistedGuideDownloadLogs.length > GUIDE_DOWNLOADS_MAX_PERSISTED) {
      persistedGuideDownloadLogs.length = GUIDE_DOWNLOADS_MAX_PERSISTED;
    }
    // Keep the combined view bounded too (real persisted rows always retained first).
    if (guideDownloadLogs.length > GUIDE_DOWNLOADS_MAX_PERSISTED + GUIDE_DOWNLOAD_SEED_LOGS.length) {
      guideDownloadLogs.length = GUIDE_DOWNLOADS_MAX_PERSISTED + GUIDE_DOWNLOAD_SEED_LOGS.length;
    }
    persistGuideDownloadLogs();

    const guide = BILINGUAL_USER_GUIDES[guideRole];
    const meta = {
      trackingCode,
      userEmail: identity.email,
      downloadedAt,
      downloadUrl,
    };
    const fileContent =
      format === 'md'
        ? buildBilingualGuideMarkdown(guide, meta)
        : buildBilingualGuidePrintableHtml(guide, meta);
    const filename = buildGuideDownloadFilename(guideRole, trackingCode, format);
    const bytes = Buffer.byteLength(fileContent, 'utf8');

    appendApiLog({
      googleSub: identity.sub,
      userEmail: identity.email,
      keyPrefix: `GUIDE:${trackingCode}`,
      method: req.method === 'GET' ? 'GET' : 'POST',
      endpoint: downloadUrl,
      statusCode: 200,
      payloadBytes: bytes,
      latencyMs: Date.now() - startMs,
      surface,
    });

    if (req.method === 'GET' && req.query.raw === 'true') {
      res.setHeader(
        'Content-Type',
        format === 'md' ? 'text/markdown; charset=utf-8' : 'text/html; charset=utf-8'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('X-PinNote-Tracking-Code', trackingCode);
      res.send(fileContent);
      return;
    }

    res.status(201).json({
      ok: true,
      data: {
        entry: logEntry,
        filename,
        mimeType: format === 'md' ? 'text/markdown;charset=utf-8' : 'text/html;charset=utf-8',
        content: fileContent,
      },
    });
  }

  apiRouter.post('/guides/download', requireGoogleSession, handleAuthenticatedGuideDownload);
  apiRouter.get('/guides/download', requireGoogleSession, handleAuthenticatedGuideDownload);

  // --- Device/Caller IP Echo (for print/export footers; no auth, no-store) ---
  // Reflects real request metadata: first X-Forwarded-For hop when behind a
  // trusted proxy (`trust proxy` is enabled above), otherwise the socket IP.
  function handleClientIp(req: Request, res: Response) {
    const forwarded = String(req.headers['x-forwarded-for'] || '')
      .split(',')[0]
      ?.trim();
    const raw = forwarded || req.ip || req.socket.remoteAddress || '';
    const ip = raw.replace(/^::ffff:/i, '').trim();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      data: {
        ip: ip || null,
        source: forwarded ? 'x-forwarded-for' : 'socket',
      },
    });
  }
  apiRouter.get('/client-ip', handleClientIp);

  // Strictly Admin-Protected User Guide Download Telemetry
  apiRouter.get('/admin/guide-downloads', requireAdminSession, (_req, res) => {
    res.json({
      ok: true,
      data: buildGuideDownloadAnalytics(),
    });
  });

  // Direct /api/guides/download & /api/admin/guide-downloads routes matching public API contract
  app.post('/api/guides/download', requireGoogleSession, handleAuthenticatedGuideDownload);
  app.get('/api/guides/download', requireGoogleSession, handleAuthenticatedGuideDownload);
  app.get('/api/admin/guide-downloads', requireAdminSession, (_req, res) => {
    res.json({
      ok: true,
      data: buildGuideDownloadAnalytics(),
    });
  });
  app.get('/api/client-ip', handleClientIp);

  // Catch-all 404 for unknown /api/v1/* routes (always JSON, never HTML)
  apiRouter.use((_req, res) => {
    sendApiError(res, 404, 'API_ROUTE_NOT_FOUND', 'Requested PinNote API endpoint does not exist.');
  });

  app.use('/api/v1', apiRouter);

  // Global JSON error handler for /api/* routes (never leaks stack traces)
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      const isSyntaxErr = err instanceof SyntaxError && 'status' in err;
      sendApiError(
        res,
        isSyntaxErr ? 400 : 500,
        isSyntaxErr ? 'INVALID_JSON_PAYLOAD' : 'INTERNAL_SERVER_ERROR',
        isSyntaxErr
          ? 'Malformed JSON request body.'
          : 'An unexpected server error occurred while processing your API request.'
      );
      return;
    }
    next(err);
  });

  // Mount Vite middleware in development or serve static dist/ in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PinNote PWA + Paid Sync API listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PinNote server:', err);
  process.exit(1);
});
