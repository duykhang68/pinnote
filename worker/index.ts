/**
 * PinNote backend (Cloudflare Pages advanced mode `_worker.js`).
 *
 * Same Pages project + same domain as the static frontend (no CORS, no second
 * deployment). `dist/_routes.json` limits this Worker to `/api/*`, so static
 * pages never pay a Worker hop (CLS = 0 untouched).
 *
 * Storage (bindings in wrangler.jsonc):
 *   PINNOTE_DB    → D1 database `pinnotedb`  (vault, payments, tracking, media index)
 *   PINNOTE_MEDIA → R2 bucket   `pinnote-media` (images / audio / video)
 *
 * Routes (auth = Firebase ID token in `Authorization: Bearer …`, same check
 * as server.ts `verifyFirebaseIdToken`):
 *   GET    /api/health                 → D1 + R2 binding status
 *   GET    /api/v1/vault               → read the caller's vault   (auth)
 *   PUT    /api/v1/vault               → write the caller's vault  (auth)
 *   POST   /api/v1/media               → upload to R2 (raw body, ?filename=) (auth)
 *   GET    /api/v1/media/:id           → stream from R2 (id is an unguessable UUID)
 *   DELETE /api/v1/media/:id           → delete (owner or admin) (auth)
 *   POST   /api/v1/vkey/license              → VKey trial/paid Ed25519 token (device-bound)
 *   GET    /api/admin/vkey-download-report   → VKey DMG download analytics (admin, CORS for /cta)
 *   GET    /api/v1/payments/polar/status   → Polar readiness (env-gated, no auth)
 *   POST   /api/v1/payments/polar/checkout → Polar hosted checkout (auth, binds Google sub/email)
 *   POST   /api/v1/payments/polar/webhook  → Polar webhook (Standard Webhooks HMAC, D1 grant)
 *   POST   /api/webhooks/polar             → alias of the webhook route above
 *   GET    /api/netlog/transactions        → NetLog V2 GAS proxy (auth, token server-side)
 * Any other /api/* route: proxied to ORIGIN_URL when set (legacy Node backend),
 * otherwise a bilingual JSON 404.
 */
import firebaseConfig from '../firebase-applet-config.json';
import { superPromptOrderPaid } from './superPrompt';
import { koreanOrderPaid, koreanRefund } from './koreanLessons';
import { superPromptRefund } from './superPromptDrm';
import { recordOrder } from './superPromptAccount';
import { getDailyLimitWindowState, DAILY_LIMIT_WINDOW_END_ISO } from '../src/lib/promoCodes';
import { ACADEMIC_REJECT_COPY, evaluateAcademicIdentity, type AcademicRejectCode } from '../src/lib/academicEligibility';
import { NETLOG_CATEGORIES } from '../src/types/netlog';
import { FINPOCKET_CATEGORIES, FINPOCKET_CATEGORY_KEYS, FINPOCKET_CHECKLIST_ITEMS } from '../src/types/finpocket';
// Build-time snapshot produced by `npm run arch:sync`. The Worker cannot read
// the repo filesystem, so this embedded copy is what the one-time INIT_AUTO
// bootstrap and Manual Sync persist into D1.
import { ARCHITECTURE_MARKDOWN, ARCHITECTURE_META } from './architecture.generated';
import { handleVKeyLicense } from './vkeyLicense';
import { handleVKeyDownloadReport, vkeyPreflight, withVKeyCors } from './vkeyReport';

interface D1Result<T = unknown> { results?: T[] }
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  run(): Promise<unknown>;
  all<T = unknown>(): Promise<D1Result<T>>;
  first<T = unknown>(): Promise<T | null>;
}
interface D1Database { prepare(query: string): D1PreparedStatement }
interface R2ObjectBody {
  body: ReadableStream;
  httpEtag: string;
  size: number;
}
interface R2Bucket {
  put(key: string, value: ReadableStream | ArrayBuffer, opts?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<R2ObjectBody | null>;
  delete(key: string): Promise<void>;
  head(key: string): Promise<unknown>;
}

export interface Env {
  ORIGIN_URL?: string;
  ADMIN_EMAILS?: string;
  // Internal Techblog publish token (scripts/publish-internal-techblog.mjs POSTs
  // with x-internal-token; unset = script token auth disabled, Admin SSO only).
  INTERNAL_TECHBLOG_TOKEN?: string;
  PINNOTE_DB?: D1Database;
  // Google Sheet "Locale_Admin Zone" -> D1 sync (set qua Pages secrets;
  // thiếu một trong hai = endpoint sync trả 503 'chưa cấu hình', không vỡ gì khác)
  GOOGLE_SA_CLIENT_EMAIL?: string;
  GOOGLE_SA_PRIVATE_KEY?: string;
  // Toàn bộ JSON service account (secret GOOGLE_SHEETS_SA_JSON) — ưu tiên hơn cặp trên.
  GOOGLE_SHEETS_SA_JSON?: string;
  // Google Search Console (Admin → Analytics): JSON service account riêng cho
  // GSC (tuỳ chọn). Không đặt = dùng lại GOOGLE_SHEETS_SA_JSON / cặp GOOGLE_SA_*.
  // Khóa chỉ đọc ở server; client chỉ gửi email SA để đối chiếu.
  GSC_SA_JSON?: string;
  PINNOTE_MEDIA?: R2Bucket;
  // Polar (secrets via Pages secret put; product vars in wrangler.jsonc)
  POLAR_ENV?: string;
  POLAR_ACCESS_TOKEN?: string;
  POLAR_WEBHOOK_SECRET?: string;
  POLAR_API_BASE_URL?: string;
  APP_BASE_URL?: string;
  POLAR_PRODUCT_PRO_MONTHLY?: string;
  POLAR_PRODUCT_PRO_YEARLY?: string;
  POLAR_PRODUCT_STUDENT?: string;
  POLAR_PRODUCT_LIFETIME?: string;
  POLAR_PRODUCT_PACK_3?: string;
  POLAR_PRODUCT_DAILY_LIMIT?: string;
  POLAR_PRODUCT_WORDBREAK_LIFETIME?: string;
  POLAR_CHECKOUT_LINK_MONTHLY?: string;
  POLAR_CHECKOUT_LINK_YEARLY?: string;
  POLAR_CHECKOUT_LINK_PACK_3?: string;
  POLAR_CHECKOUT_LINK_STUDENT?: string;
  POLAR_CHECKOUT_LINK_LIFETIME?: string;
  POLAR_CHECKOUT_LINK_DAILY_LIMIT?: string;
  // VKey (macOS) licensing: public Polar identifiers + Ed25519 signing seed.
  POLAR_ORGANIZATION_ID?: string;
  VKEY_LICENSE_BENEFIT_ID?: string;
  POLAR_CHECKOUT_LINK_VKEY?: string;
  VKEY_ED25519_PRIVATE_KEY?: string;
  // VietQR receiver (public display values, served via the status endpoint)
  VIETQR_BANK_BIN?: string;
  VIETQR_ACCOUNT_NO?: string;
  VIETQR_ACCOUNT_NAME?: string;
  // NetLog (V2): GAS Web App proxy secrets (Pages secrets, never in repo).
  // Unset either value = NetLog data source not configured (empty state).
  NETLOG_GAS_URL?: string;
  NETLOG_GAS_TOKEN?: string;
  // Architecture sync (optional): when a GitHub fine-grained PAT is set, the
  // Manual Sync endpoint also writes architecture.md back to the repo so the
  // local file and the D1 snapshot stay identical. Unset = D1-only sync.
  ARCH_SYNC_GITHUB_TOKEN?: string;
  ARCH_SYNC_GITHUB_REPO?: string;
  ARCH_SYNC_GITHUB_BRANCH?: string;
}

const MAX_MEDIA_BYTES = 10 * 1024 * 1024;
const MAX_VAULT_BYTES = 2 * 1024 * 1024;
const ALLOWED_MEDIA = /^(image\/(png|jpe?g|gif|webp|avif|svg\+xml)|audio\/[\w.+-]+|video\/(mp4|webm|quicktime))$/;
const DEFAULT_ADMIN_EMAILS = ['tamsudev.com@gmail.com'];

// PRM-247: `provider` = 'google.com' when the Firebase account carries the
// Google provider; anything else (password / anonymous) never qualifies for
// academic verification.
interface Identity { sub: string; email: string; name: string; isAdmin: boolean; emailVerified: boolean; provider: string }

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    // PRM-159: auth-bearing JSON must never be served stale by mobile/edge
    // caches right after an OAuth callback — no-store + Vary on the inputs
    // that change the payload (Bearer token / accepted language).
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'Authorization, Accept-Language', ...extra },
  });
}

type ApiLang = 'vi' | 'en';
function requestLang(request: Request): ApiLang {
  const accept = (request.headers.get('accept-language') || '').toLowerCase();
  return accept.startsWith('en') ? 'en' : 'vi';
}
// Single-language errors (PRM-153): exactly one message, chosen by
// Accept-Language (vi default), plus a stable code for clients to translate.
function err(status: number, code: string, vi: string, en: string, lang: ApiLang = 'vi'): Response {
  return json({ ok: false, error: { code, message: lang === 'en' ? en : vi } }, status);
}

async function verifyIdentity(request: Request, env: Env): Promise<Identity | null> {
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const ip = clientIp(request);
  const fail = async (): Promise<null> => {
    const retryAfter = await countAuthFailure(env, ip);
    if (retryAfter > 0) throw new AuthRateLimitedError(retryAfter);
    return null;
  };
  if (token.length < 40 || token.startsWith('pn_live_')) return fail();
  const apiKey = (firebaseConfig as { apiKey?: string }).apiKey;
  if (!apiKey) return null;
  try {
    const tokenHash = await sha256Hex(token);
    if (await authNegCacheHas(tokenHash)) return fail();
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: token }) }
    );
    // Google-side failure (5xx / network throw below): do not count against
    // the client and do not negative-cache — valid users must not be locked
    // out by a Google outage.
    if (resp.status >= 500) return null;
    if (!resp.ok) {
      await authNegCachePut(tokenHash);
      return fail();
    }
    const payload = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; displayName?: string; emailVerified?: boolean; providerUserInfo?: Array<{ providerId?: string; rawId?: string; email?: string }> }>;
    };
    const user = payload.users?.[0];
    if (!user?.localId) {
      await authNegCachePut(tokenHash);
      return fail();
    }
    const g = user.providerUserInfo?.find((p) => p.providerId === 'google.com');
    const sub = String(g?.rawId || user.localId).trim();
    const email = String(g?.email || user.email || '').trim().toLowerCase();
    const admins = new Set([
      ...DEFAULT_ADMIN_EMAILS,
      ...String(env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    ]);
    return { sub, email, name: String(user.displayName || '').trim(), isAdmin: Boolean(user.emailVerified) && admins.has(email), emailVerified: Boolean(user.emailVerified), provider: g?.rawId ? 'google.com' : String(user.providerUserInfo?.[0]?.providerId || 'anonymous') };
  } catch (error) {
    if (error instanceof AuthRateLimitedError) throw error;
    return null;
  }
}

const needAuth = (lang: ApiLang = 'vi') => err(401, 'AUTH_REQUIRED', 'Cần đăng nhập Google SSO.', 'Sign in with Google SSO.', lang);

// CWE-307: throttle repeated FAILED auth attempts per IP, counted in D1
// (auth_fail_counts, table `0011_auth_fail_counts.sql`) so the counter is
// global — an in-isolate Map undercounts because requests spread across
// isolates. Only failures are counted, so a valid token (legit user, even
// behind shared NAT) is never throttled; >60 failures in the current minute
// bucket turns further bad attempts into 429 + Retry-After. IPs are stored
// SHA-256-hashed; writes stop once over the limit (read-only past it).
class AuthRateLimitedError extends Error {
  readonly retryAfter: number;
  constructor(retryAfter: number) {
    super('AUTH_RATE_LIMITED');
    this.retryAfter = retryAfter;
  }
}
const AUTH_FAIL_LIMIT = 60;
function clientIp(request: Request): string {
  // CF-Connecting-IP is set by Cloudflare at the edge; never trust XFF here.
  return request.headers.get('cf-connecting-ip')?.trim() || 'unknown';
}
async function countAuthFailure(env: Env, ip: string): Promise<number> {
  const db = env.PINNOTE_DB;
  if (!db) return 0;
  const nowSec = Math.floor(Date.now() / 1000);
  const bucket = Math.floor(nowSec / 60);
  const retryAfter = Math.max(1, 60 - (nowSec % 60));
  try {
    const ipHash = await sha256Hex(ip);
    const existing = await db
      .prepare('SELECT fail_count FROM auth_fail_counts WHERE ip_hash = ? AND minute_bucket = ?')
      .bind(ipHash, bucket)
      .first<{ fail_count: number }>();
    if ((existing?.fail_count ?? 0) >= AUTH_FAIL_LIMIT) return retryAfter;
    const inserted = await db
      .prepare(
        `INSERT INTO auth_fail_counts (ip_hash, minute_bucket, fail_count) VALUES (?, ?, 1)
         ON CONFLICT(ip_hash, minute_bucket) DO UPDATE SET fail_count = fail_count + 1
         RETURNING fail_count`,
      )
      .bind(ipHash, bucket)
      .first<{ fail_count: number }>();
    const count = inserted?.fail_count ?? 0;
    if (count === 1) {
      // Amortized GC: once per IP per minute, drop buckets older than 2 min.
      await db
        .prepare('DELETE FROM auth_fail_counts WHERE minute_bucket < ?')
        .bind(bucket - 2)
        .run()
        .catch(() => undefined);
    }
    return count > AUTH_FAIL_LIMIT ? retryAfter : 0;
  } catch {
    return 0;
  }
}
// Negative cache: a token Google already rejected is not re-verified for 60s
// (stops quota burn on accounts:lookup). Keyed by SHA-256(token) — the raw
// token is never stored. Cache API needs no binding; failures fail open.
type AuthNegCache = {
  match: (key: Request) => Promise<unknown>;
  put: (key: Request, value: Response) => Promise<unknown>;
};
function authNegCache(): AuthNegCache | null {
  try {
    return (globalThis as { caches?: { default?: AuthNegCache } }).caches?.default ?? null;
  } catch {
    return null;
  }
}
function authNegCacheKey(tokenHash: string): Request {
  return new Request(`https://pinnote-auth-negcache.invalid/${tokenHash}`);
}
async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function authNegCacheHas(tokenHash: string): Promise<boolean> {
  const cache = authNegCache();
  if (!cache) return false;
  try {
    return Boolean(await cache.match(authNegCacheKey(tokenHash)));
  } catch {
    return false;
  }
}
async function authNegCachePut(tokenHash: string): Promise<void> {
  const cache = authNegCache();
  if (!cache) return;
  try {
    await cache.put(
      authNegCacheKey(tokenHash),
      new Response('{"ok":false}', {
        headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60' },
      }),
    );
  } catch {
    /* Cache API unavailable — rate limiting still applies */
  }
}
const noDb = (lang: ApiLang = 'vi') => err(503, 'DB_NOT_BOUND', 'Chưa gắn D1 pinnotedb.', 'D1 binding pinnotedb is not attached.', lang);
const noR2 = (lang: ApiLang = 'vi') => err(503, 'R2_NOT_BOUND', 'Chưa gắn R2 pinnote-media.', 'R2 binding pinnote-media is not attached.', lang);

async function handleVault(request: Request, env: Env): Promise<Response> {
  if (!env.PINNOTE_DB) return noDb();
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth();
  if (request.method === 'GET') {
    const row = await env.PINNOTE_DB.prepare(
      'SELECT vault_json, version, updated_at FROM account_vaults WHERE google_sub = ?'
    ).bind(who.sub).first<{ vault_json: string; version: number; updated_at: string }>();
    if (!row) return json({ ok: true, vault: null });
    return json({ ok: true, vault: JSON.parse(row.vault_json), version: row.version, updatedAt: row.updated_at });
  }
  if (request.method === 'PUT') {
    const raw = await request.text();
    if (raw.length > MAX_VAULT_BYTES) {
      return err(413, 'VAULT_TOO_LARGE', 'Vault vượt 2MB.', 'Vault exceeds 2MB.');
    }
    let body: { vault?: unknown };
    try { body = JSON.parse(raw); } catch { return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.', requestLang(request)); }
    if (body.vault === undefined) return err(400, 'VAULT_REQUIRED', 'Thiếu trường vault.', 'Missing "vault" field.', requestLang(request));
    const now = new Date().toISOString();
    // PRM-153: never trust a client-sent planTier — the D1 entitlement is
    // the only source of truth for plan_tier.
    const entitlement = await resolveEntitlement(env.PINNOTE_DB, who);
    await env.PINNOTE_DB.prepare(
      `INSERT INTO account_vaults (google_sub, email, plan_tier, vault_json, version, updated_at)
       VALUES (?, ?, ?, ?, 1, ?)
       ON CONFLICT(google_sub) DO UPDATE SET
         email = excluded.email, vault_json = excluded.vault_json, plan_tier = excluded.plan_tier,
         version = account_vaults.version + 1, updated_at = excluded.updated_at`
    ).bind(who.sub, who.email, entitlement.isPro ? 'pro' : 'free', JSON.stringify(body.vault), now).run();
    return json({ ok: true, updatedAt: now });
  }
  return err(405, 'METHOD_NOT_ALLOWED', 'Phương thức không hỗ trợ.', 'Method not allowed.');
}

async function handleMedia(request: Request, env: Env, url: URL): Promise<Response> {
  if (!env.PINNOTE_DB) return noDb();
  if (!env.PINNOTE_MEDIA) return noR2();
  const idMatch = url.pathname.match(/^\/api\/v1\/media\/([0-9a-f-]{36})$/);

  if (request.method === 'POST' && url.pathname === '/api/v1/media') {
    const who = await verifyIdentity(request, env);
    if (!who) return needAuth();
    const contentType = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_MEDIA.test(contentType)) {
      return err(415, 'MEDIA_TYPE_UNSUPPORTED', 'Chỉ nhận ảnh/âm thanh/video.', 'Only image/audio/video uploads are accepted.');
    }
    const declared = Number(request.headers.get('content-length') || 0);
    if (declared > MAX_MEDIA_BYTES) {
      return err(413, 'MEDIA_TOO_LARGE', 'Tệp vượt 10MB.', 'File exceeds 10MB.');
    }
    const buf = await request.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > MAX_MEDIA_BYTES) {
      return err(413, 'MEDIA_SIZE_INVALID', 'Kích thước tệp không hợp lệ (≤ 10MB).', 'Invalid file size (≤ 10MB).');
    }
    const id = crypto.randomUUID();
    const ext = (contentType.split('/')[1] || 'bin').replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
    const ym = new Date().toISOString().slice(0, 7).replace('-', '');
    const key = `u/${who.sub}/${ym}/${id}.${ext}`;
    const filename = (url.searchParams.get('filename') || '').slice(0, 120);
    await env.PINNOTE_MEDIA.put(key, buf, { httpMetadata: { contentType } });
    await env.PINNOTE_DB.prepare(
      'INSERT INTO media_assets (id, r2_key, owner_sub, filename, content_type, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).bind(id, key, who.sub, filename, contentType, buf.byteLength, new Date().toISOString()).run();
    return json({ ok: true, id, url: `/api/v1/media/${id}`, contentType, size: buf.byteLength }, 201);
  }

  if (idMatch && (request.method === 'GET' || request.method === 'HEAD')) {
    const row = await env.PINNOTE_DB.prepare(
      'SELECT r2_key, content_type FROM media_assets WHERE id = ?'
    ).bind(idMatch[1]).first<{ r2_key: string; content_type: string }>();
    if (!row) return err(404, 'MEDIA_NOT_FOUND', 'Không tìm thấy tệp.', 'Media not found.');
    const obj = await env.PINNOTE_MEDIA.get(row.r2_key);
    if (!obj) return err(404, 'MEDIA_NOT_FOUND', 'Không tìm thấy tệp.', 'Media not found.');
    return new Response(request.method === 'HEAD' ? null : obj.body, {
      headers: {
        'content-type': row.content_type,
        'content-length': String(obj.size),
        etag: obj.httpEtag,
        'cache-control': 'public, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; sandbox",
      },
    });
  }

  if (idMatch && request.method === 'DELETE') {
    const who = await verifyIdentity(request, env);
    if (!who) return needAuth();
    const row = await env.PINNOTE_DB.prepare(
      'SELECT r2_key, owner_sub FROM media_assets WHERE id = ?'
    ).bind(idMatch[1]).first<{ r2_key: string; owner_sub: string }>();
    if (!row) return err(404, 'MEDIA_NOT_FOUND', 'Không tìm thấy tệp.', 'Media not found.');
    if (row.owner_sub !== who.sub && !who.isAdmin) {
      return err(403, 'FORBIDDEN', 'Bạn không sở hữu tệp này.', 'You do not own this file.');
    }
    await env.PINNOTE_MEDIA.delete(row.r2_key);
    await env.PINNOTE_DB.prepare('DELETE FROM media_assets WHERE id = ?').bind(idMatch[1]).run();
    return json({ ok: true });
  }

  return err(405, 'METHOD_NOT_ALLOWED', 'Phương thức không hỗ trợ.', 'Method not allowed.');
}

// --- Polar.sh card payments (Pages-native port of server.ts; env-gated) ---
type PolarPlanId = 'monthly' | 'yearly' | 'pack-3' | 'student' | 'lifetime' | 'daily-limit' | 'wordbreak-lifetime';
const POLAR_PLAN_IDS: PolarPlanId[] = ['monthly', 'yearly', 'pack-3', 'student', 'lifetime', 'daily-limit', 'wordbreak-lifetime'];
const POLAR_PLAN_TIER: Record<PolarPlanId, string> = {
  monthly: 'Pro Monthly', yearly: 'Pro Yearly', 'pack-3': 'Pro Yearly', student: 'Pro Yearly', lifetime: 'Lifetime', 'daily-limit': 'Pro Monthly',
  'wordbreak-lifetime': 'Lifetime',
};
const POLAR_PLAN_AMOUNT: Record<PolarPlanId, number> = { monthly: 5, yearly: 48, 'pack-3': 60, student: 18, lifetime: 99, 'daily-limit': 1, 'wordbreak-lifetime': 29.99 };

// PRM-153: entitlement resolution straight from D1 — the single source of
// truth shared by /api/auth/me, the vault writer and the sync endpoints.
// A paid Polar row counts only while granted, unrevoked and unexpired
// (expires_at stored as ISO-Z; compared against strftime so the string
// comparison is chronological). Email fallback matches a paid row only
// for verified emails. A live Retention Pro trial also counts.
interface EntitlementInfo {
  isPro: boolean;
  planId: string | null;
  planTier: string | null;
  source: 'admin' | 'polar' | 'trial' | 'free';
  expiresAt: string | null;
}
const ENTITLEMENT_SQL = `SELECT plan_id, plan_tier, expires_at FROM polar_payments
  WHERE status = 'paid' AND granted = 1 AND revoked_at IS NULL
    AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
async function resolveEntitlement(db: D1Database, who: Identity): Promise<EntitlementInfo> {
  if (who.isAdmin) return { isPro: true, planId: null, planTier: 'admin', source: 'admin', expiresAt: null };
  const orderBy = ' ORDER BY (expires_at IS NOT NULL), expires_at DESC, created_at DESC LIMIT 1';
  let row = await db.prepare(`${ENTITLEMENT_SQL} AND google_sub = ?${orderBy}`).bind(who.sub)
    .first<{ plan_id: string; plan_tier: string; expires_at: string | null }>();
  if (!row && who.emailVerified && who.email) {
    row = await db.prepare(`${ENTITLEMENT_SQL} AND lower(user_email) = ?${orderBy}`).bind(who.email)
      .first<{ plan_id: string; plan_tier: string; expires_at: string | null }>();
  }
  if (row) return { isPro: true, planId: row.plan_id, planTier: row.plan_tier, source: 'polar', expiresAt: row.expires_at };
  const trial = await db.prepare('SELECT pro_trial_until FROM retention_balances WHERE user_id = ?').bind(who.sub)
    .first<{ pro_trial_until: string | null }>();
  if (trial?.pro_trial_until && trial.pro_trial_until > new Date().toISOString()) {
    return { isPro: true, planId: null, planTier: 'Pro Trial', source: 'trial', expiresAt: trial.pro_trial_until };
  }
  return { isPro: false, planId: null, planTier: null, source: 'free', expiresAt: null };
}

// Expiry per plan (PRM-153): the $1 flash plan ends at the daily-limit
// window end (never lifetime); monthly renews extend from the current
// expiry when still valid, otherwise from now.
function polarExpiresAt(planId: PolarPlanId, now: Date, existingExpiresAt?: string | null): string | null {
  if (planId === 'lifetime' || planId === 'wordbreak-lifetime') return null;
  if (planId === 'daily-limit') return new Date(DAILY_LIMIT_WINDOW_END_ISO).toISOString();
  const days = planId === 'monthly' ? 32 : 370;
  const existing = existingExpiresAt ? Date.parse(existingExpiresAt) : NaN;
  const base = Number.isFinite(existing) && existing > now.getTime() ? existing : now.getTime();
  return new Date(base + days * 86_400_000).toISOString();
}

function polarProductId(env: Env, planId: PolarPlanId): string {
  switch (planId) {
    case 'monthly': return env.POLAR_PRODUCT_PRO_MONTHLY?.trim() ?? '';
    case 'yearly': return env.POLAR_PRODUCT_PRO_YEARLY?.trim() ?? '';
    case 'pack-3': return env.POLAR_PRODUCT_PACK_3?.trim() || env.POLAR_PRODUCT_PRO_YEARLY?.trim() || '';
    case 'student': return env.POLAR_PRODUCT_STUDENT?.trim() ?? '';
    case 'lifetime': return env.POLAR_PRODUCT_LIFETIME?.trim() ?? '';
    case 'daily-limit': return env.POLAR_PRODUCT_DAILY_LIMIT?.trim() ?? '';
    case 'wordbreak-lifetime': return env.POLAR_PRODUCT_WORDBREAK_LIFETIME?.trim() ?? '';
  }
}
function polarCheckoutLink(env: Env, planId: PolarPlanId): string {
  switch (planId) {
    case 'monthly': return env.POLAR_CHECKOUT_LINK_MONTHLY?.trim() ?? '';
    case 'yearly': return env.POLAR_CHECKOUT_LINK_YEARLY?.trim() ?? '';
    case 'pack-3': return env.POLAR_CHECKOUT_LINK_PACK_3?.trim() ?? '';
    case 'student': return env.POLAR_CHECKOUT_LINK_STUDENT?.trim() ?? '';
    case 'lifetime': return env.POLAR_CHECKOUT_LINK_LIFETIME?.trim() ?? '';
    case 'daily-limit': return env.POLAR_CHECKOUT_LINK_DAILY_LIMIT?.trim() ?? '';
    case 'wordbreak-lifetime': return '';
  }
}
function polarPlanFromProductId(env: Env, productId: string): PolarPlanId | '' {
  if (!productId) return '';
  for (const planId of POLAR_PLAN_IDS) if (polarProductId(env, planId) === productId) return planId;
  return '';
}
function polarReadiness(env: Env) {
  const missing: string[] = [];
  if (!env.POLAR_ACCESS_TOKEN?.trim()) missing.push('POLAR_ACCESS_TOKEN');
  if (!env.POLAR_WEBHOOK_SECRET?.trim()) missing.push('POLAR_WEBHOOK_SECRET');
  const envNames: Record<PolarPlanId, string> = {
    monthly: 'POLAR_PRODUCT_PRO_MONTHLY', yearly: 'POLAR_PRODUCT_PRO_YEARLY',
    'pack-3': 'POLAR_PRODUCT_PACK_3', student: 'POLAR_PRODUCT_STUDENT', lifetime: 'POLAR_PRODUCT_LIFETIME', 'daily-limit': 'POLAR_PRODUCT_DAILY_LIMIT',
    'wordbreak-lifetime': 'POLAR_PRODUCT_WORDBREAK_LIFETIME',
  };
  const products = {} as Record<PolarPlanId, boolean>;
  const checkoutLinks = {} as Partial<Record<PolarPlanId, string>>;
  for (const planId of POLAR_PLAN_IDS) {
    const configured = Boolean(polarProductId(env, planId));
    products[planId] = configured;
    if (!configured && planId !== 'pack-3') missing.push(envNames[planId]);
    const link = polarCheckoutLink(env, planId);
    if (link) checkoutLinks[planId] = link;
  }
  const anyProduct = Object.values(products).some(Boolean);
  const vietqr = {
    configured: Boolean(env.VIETQR_BANK_BIN?.trim() && env.VIETQR_ACCOUNT_NO?.trim()),
    bankBin: env.VIETQR_BANK_BIN?.trim() ?? '',
    accountNumber: env.VIETQR_ACCOUNT_NO?.trim() ?? '',
    accountName: env.VIETQR_ACCOUNT_NAME?.trim() ?? '',
  };
  return {
    enabled: Boolean(env.POLAR_ACCESS_TOKEN?.trim()) && anyProduct,
    env: env.POLAR_ENV?.trim().toLowerCase() === 'production' ? 'production' as const : 'sandbox' as const,
    products, checkoutLinks, missing, vietqr,
  };
}
function handlePolarStatus(env: Env): Response {
  const data = polarReadiness(env);
  // PRM-247: the Student static checkout link must never be public — paying
  // through it skips the academic verification gate. Student checkout is
  // only created server-side (handlePolarCheckout) after verification.
  delete data.checkoutLinks.student;
  return json({ ok: true, data });
}

// --- PRM-247: academic verification (Student/Educator), no third party ---
// Google SSO identity (provider + verified flag) + strict academic domain
// check, then a D1 binding of the academic email to exactly one Google sub.
type AcademicCheck =
  | { ok: true; email: string; domain: string; verifiedAt: string; method: 'google_sso_domain' | 'admin_test'; expiresAt?: string }
  | { ok: false; code: AcademicRejectCode | 'ACADEMIC_STORE_UNAVAILABLE'; domain: string };

// PRM-248: one-shot admin test window. A verified admin (server-side admin
// list, Google provider) may start it exactly once via
// POST /api/v1/academic/verify {"test":true}; it then counts as a verified
// academic binding for 30 minutes (method 'admin_test'). The row keeps
// method 'admin_test' forever after, so the window can never be reopened —
// once it lapses the account falls back to the normal domain rules.
const ACADEMIC_ADMIN_TEST_MS = 30 * 60_000;
type AdminTestState = { state: 'none' } | { state: 'active'; startedAt: string } | { state: 'used' };
async function readAdminTestState(db: D1Database, sub: string, nowMs: number): Promise<AdminTestState> {
  const row = await db.prepare('SELECT status, method, verified_at FROM academic_verifications WHERE google_sub = ?').bind(sub)
    .first<{ status: string; method: string; verified_at: string | null }>();
  if (!row || row.method !== 'admin_test') return { state: 'none' };
  const started = row.verified_at ? Date.parse(row.verified_at) : NaN;
  if (row.status === 'verified' && Number.isFinite(started) && nowMs - started < ACADEMIC_ADMIN_TEST_MS) {
    return { state: 'active', startedAt: row.verified_at as string };
  }
  return { state: 'used' };
}

async function recordAcademicRejection(db: D1Database, sub: string, domain: string, code: string, nowIso: string): Promise<void> {
  // Rejected rows keep only domain + reason (no email) and drop any earlier
  // binding: the binding always follows the account's current identity.
  await db.prepare(
    `INSERT INTO academic_verifications (google_sub, email, domain, status, reason, attempts, verified_at, last_checked_at, created_at)
     VALUES (?, NULL, ?, 'rejected', ?, 1, NULL, ?, ?)
     ON CONFLICT(google_sub) DO UPDATE SET email = NULL, domain = excluded.domain, status = 'rejected', reason = excluded.reason,
       attempts = academic_verifications.attempts + 1, verified_at = NULL, last_checked_at = excluded.last_checked_at`
  ).bind(sub, domain.slice(0, 253), code, nowIso, nowIso).run();
}

async function verifyAcademicBinding(env: Env, who: Identity, opts: { startAdminTest?: boolean } = {}): Promise<AcademicCheck> {
  const db = env.PINNOTE_DB;
  const verdict = evaluateAcademicIdentity({ email: who.email, emailVerified: who.emailVerified, provider: who.provider });
  if (!db) return { ok: false, code: 'ACADEMIC_STORE_UNAVAILABLE', domain: verdict.domain };
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  try {
    if (who.isAdmin && who.emailVerified && who.provider === 'google.com') {
      const test = await readAdminTestState(db, who.sub, nowMs);
      if (test.state === 'active') {
        await db.prepare('UPDATE academic_verifications SET attempts = attempts + 1, last_checked_at = ? WHERE google_sub = ?').bind(nowIso, who.sub).run();
        return { ok: true, email: who.email, domain: verdict.domain, verifiedAt: test.startedAt, method: 'admin_test',
          expiresAt: new Date(Date.parse(test.startedAt) + ACADEMIC_ADMIN_TEST_MS).toISOString() };
      }
      if (test.state === 'none' && opts.startAdminTest) {
        await db.prepare(
          `INSERT INTO academic_verifications (google_sub, email, domain, status, reason, method, attempts, verified_at, last_checked_at, created_at)
           VALUES (?, ?, ?, 'verified', NULL, 'admin_test', 1, ?, ?, ?)
           ON CONFLICT(google_sub) DO UPDATE SET email = excluded.email, domain = excluded.domain, status = 'verified', reason = NULL,
             method = 'admin_test', attempts = academic_verifications.attempts + 1, verified_at = excluded.verified_at,
             last_checked_at = excluded.last_checked_at`
        ).bind(who.sub, who.email, verdict.domain, nowIso, nowIso, nowIso).run();
        return { ok: true, email: who.email, domain: verdict.domain, verifiedAt: nowIso, method: 'admin_test',
          expiresAt: new Date(nowMs + ACADEMIC_ADMIN_TEST_MS).toISOString() };
      }
      // 'used' (or no test requested): normal rules below; a rejection keeps
      // method 'admin_test' on the row, so the window stays consumed.
    }
    if (!verdict.ok) {
      await recordAcademicRejection(db, who.sub, verdict.domain, verdict.code, nowIso);
      return { ok: false, code: verdict.code, domain: verdict.domain };
    }
    const taken = await db.prepare(
      "SELECT google_sub FROM academic_verifications WHERE email = ? AND status = 'verified' AND google_sub <> ? LIMIT 1"
    ).bind(verdict.email, who.sub).first<{ google_sub: string }>();
    if (taken) {
      await recordAcademicRejection(db, who.sub, verdict.domain, 'EMAIL_ALREADY_BOUND', nowIso);
      return { ok: false, code: 'EMAIL_ALREADY_BOUND', domain: verdict.domain };
    }
    try {
      await db.prepare(
        `INSERT INTO academic_verifications (google_sub, email, domain, status, reason, attempts, verified_at, last_checked_at, created_at)
         VALUES (?, ?, ?, 'verified', NULL, 1, ?, ?, ?)
         ON CONFLICT(google_sub) DO UPDATE SET
           verified_at = CASE WHEN academic_verifications.status = 'verified' AND academic_verifications.email = excluded.email
                              THEN academic_verifications.verified_at ELSE excluded.verified_at END,
           email = excluded.email, domain = excluded.domain, status = 'verified', reason = NULL,
           attempts = academic_verifications.attempts + 1, last_checked_at = excluded.last_checked_at`
      ).bind(who.sub, verdict.email, verdict.domain, nowIso, nowIso, nowIso).run();
    } catch (error) {
      // Partial unique index on verified email: a concurrent bind from
      // another Google account wins the race → this one is rejected.
      if (/UNIQUE/i.test(String((error as Error)?.message || error))) {
        await recordAcademicRejection(db, who.sub, verdict.domain, 'EMAIL_ALREADY_BOUND', nowIso);
        return { ok: false, code: 'EMAIL_ALREADY_BOUND', domain: verdict.domain };
      }
      throw error;
    }
    const row = await db.prepare('SELECT verified_at FROM academic_verifications WHERE google_sub = ?').bind(who.sub)
      .first<{ verified_at: string | null }>();
    return { ok: true, email: verdict.email, domain: verdict.domain, verifiedAt: row?.verified_at || nowIso, method: 'google_sso_domain' };
  } catch {
    return { ok: false, code: 'ACADEMIC_STORE_UNAVAILABLE', domain: verdict.domain };
  }
}

function academicRejectResponse(check: Extract<AcademicCheck, { ok: false }>, lang: ApiLang): Response {
  if (check.code === 'ACADEMIC_STORE_UNAVAILABLE') {
    return err(503, 'ACADEMIC_STORE_UNAVAILABLE',
      'Chưa xác minh được email học thuật lúc này — thử lại sau ít phút.',
      'Academic verification is unavailable right now — try again in a few minutes.', lang);
  }
  const copy = ACADEMIC_REJECT_COPY[check.code];
  return json({
    ok: false,
    error: { code: check.code, title: lang === 'en' ? copy.title.en : copy.title.vi, message: lang === 'en' ? copy.body.en : copy.body.vi },
    data: { status: 'rejected', domain: check.domain },
  }, 403);
}

async function handleAcademicVerify(request: Request, env: Env): Promise<Response> {
  const lang = requestLang(request);
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth(lang);
  let startAdminTest = false;
  try {
    const body = JSON.parse((await request.text()) || '{}') as { test?: unknown };
    startAdminTest = body?.test === true;
  } catch { /* empty / invalid body = plain verification */ }
  const check = await verifyAcademicBinding(env, who, { startAdminTest });
  if (!check.ok) return academicRejectResponse(check, lang);
  return json({
    ok: true,
    data: {
      status: 'verified', email: check.email, domain: check.domain, verifiedAt: check.verifiedAt,
      method: check.method, expiresAt: check.expiresAt ?? null, boundTo: 'google',
    },
  });
}

async function academicBindingVerified(db: D1Database, sub: string): Promise<boolean> {
  // PRM-248: an admin test binding only counts inside its 30-minute window.
  const cutoff = new Date(Date.now() - ACADEMIC_ADMIN_TEST_MS).toISOString();
  const row = await db.prepare(
    "SELECT 1 AS ok FROM academic_verifications WHERE google_sub = ? AND status = 'verified' AND (method <> 'admin_test' OR verified_at > ?) LIMIT 1"
  ).bind(sub, cutoff).first<{ ok: number }>();
  return Boolean(row?.ok);
}

const NETLOG_EMPTY_SUMMARY = {
  netBalance: 0,
  totalIncome: 0,
  totalExpense: 0,
  savingsRate: 0,
  transactionCount: 0,
  lastSyncedAt: null,
};

/**
 * HSBC Sao Kê (formerly NetLog V2) data proxy: signed-in owner browser →
 * this Worker (Firebase Bearer, owner-admin only) → GAS reader Web App
 * (server-side token) → HSBC statement sheet (READ-ONLY). Manual category
 * labels live in pinnotedb.netlog_labels and are merged into each response;
 * the source sheet is never written by this app.
 */
const NETLOG_LABELS_TABLE_DDL =
  'CREATE TABLE IF NOT EXISTS netlog_labels (tx_id TEXT PRIMARY KEY, category TEXT NOT NULL, updated_at TEXT NOT NULL)';

async function handleNetlogTransactions(request: Request, env: Env, url: URL): Promise<Response> {
  const lang = requestLang(request);
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth(lang);
  if (!who.isAdmin) {
    return err(403, 'NETLOG_FORBIDDEN', 'Tài khoản này không có quyền xem sao kê.', 'This account cannot view statements.', lang);
  }
  const statsSince = await readStatReset(env, 'netlog');
  const gasUrl = env.NETLOG_GAS_URL?.trim() ?? '';
  const gasToken = env.NETLOG_GAS_TOKEN?.trim() ?? '';
  if (!gasUrl || !gasToken) {
    return json({ ok: true, configured: false, statsSince, summary: NETLOG_EMPTY_SUMMARY, transactions: [] });
  }

  const typeParam = String(url.searchParams.get('type') || 'ALL').toUpperCase();
  const type = typeParam === 'IN' || typeParam === 'OUT' ? typeParam : 'ALL';
  let limit = Number.parseInt(url.searchParams.get('limit') || '200', 10);
  if (!Number.isFinite(limit) || limit < 1) limit = 200;
  if (limit > 500) limit = 500;
  const search = String(url.searchParams.get('search') || '').trim().slice(0, 100);

  // Edge cache (60s) keyed by owner identity: GAS calls are the slow part of
  // every page load, and statement data only changes when the watcher syncs
  // (1-minute scale), so 60s matches the client poll without extra staleness.
  // Auth is always verified before lookup.
  const cache = (caches as unknown as { default: Cache }).default;
  const cacheKey = new URL(request.url);
  cacheKey.searchParams.set('_owner', who.sub);
  // The reset baseline is part of the cache key so a fresh reset can never be
  // served from an entry created before it (old entries age out in 60s).
  cacheKey.searchParams.set('_stat', statsSince || 'none');
  const cached = await cache.match(new Request(cacheKey.toString(), { method: 'GET' })).catch(() => null);
  if (cached) return cached;

  let target: URL;
  try {
    target = new URL(gasUrl);
  } catch {
    return err(503, 'NETLOG_NOT_CONFIGURED', 'Nguồn dữ liệu sao kê chưa cấu hình đúng.', 'Statement data source is misconfigured.', lang);
  }
  target.searchParams.set('token', gasToken);
  target.searchParams.set('type', type);
  target.searchParams.set('limit', String(limit));
  if (search) target.searchParams.set('search', search);

  let upstream: Response;
  try {
    upstream = await fetch(target.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: { accept: 'application/json' },
    });
  } catch {
    return err(502, 'NETLOG_UPSTREAM_UNREACHABLE', 'Không kết nối được nguồn dữ liệu sao kê — thử lại sau.', 'Could not reach the statement data source — retry later.', lang);
  }
  if (!upstream.ok) {
    return err(
      502,
      'NETLOG_UPSTREAM_ERROR',
      `Nguồn dữ liệu sao kê trả lỗi (HTTP ${upstream.status}) — thử lại sau.`,
      `Statement data source returned an error (HTTP ${upstream.status}) — retry later.`,
      lang
    );
  }
  const data = await upstream.json().catch(() => null) as {
    ok?: boolean;
    configured?: boolean;
    summary?: unknown;
    transactions?: unknown;
    error?: unknown;
  } | null;
  if (!data || data.ok !== true) {
    const upstreamError = typeof data?.error === 'string' ? data.error.slice(0, 60) : '';
    return err(
      502,
      'NETLOG_UPSTREAM_ERROR',
      `Nguồn dữ liệu sao kê từ chối yêu cầu${upstreamError ? ` (${upstreamError})` : ''} — thử lại sau.`,
      `Statement data source rejected the request${upstreamError ? ` (${upstreamError})` : ''} — retry later.`,
      lang
    );
  }

  const rawTransactions = (Array.isArray(data.transactions) ? data.transactions : []) as Array<Record<string, unknown>>;
  let transactions = rawTransactions;
  if (env.PINNOTE_DB && rawTransactions.length > 0) {
    try {
      await env.PINNOTE_DB.prepare(NETLOG_LABELS_TABLE_DDL).run();
      const labelRows = await env.PINNOTE_DB.prepare('SELECT tx_id, category FROM netlog_labels').all<{ tx_id: string; category: string }>();
      const labels = new Map<string, string>();
      for (const row of labelRows.results ?? []) labels.set(String(row.tx_id), String(row.category));
      if (labels.size > 0) {
        transactions = rawTransactions.map((tx) => {
          const category = typeof tx.messageId === 'string' ? labels.get(tx.messageId) : undefined;
          return category ? { ...tx, category } : tx;
        });
      }
    } catch {
      // Labels are optional enrichment — never fail the statement read.
    }
  }

  // GAS returns sheet rows as-is without dedup by tx_id: if the sheet ever
  // repeats a tx_id, the UI would double-count it and React keys collide.
  // Keep the first occurrence (GAS sorts newest-first, so it is freshest).
  const seenTxIds = new Set<string>();
  transactions = transactions.filter((tx) => {
    const id = typeof tx.messageId === 'string' ? tx.messageId : '';
    if (!id) return true;
    if (seenTxIds.has(id)) return false;
    seenTxIds.add(id);
    return true;
  });

  const payload = {
    ok: true,
    configured: data.configured !== false,
    statsSince,
    summary: data.summary ?? NETLOG_EMPTY_SUMMARY,
    transactions,
  };
  const response = json(payload);
  // Store a clone with a shared-cacheable header for the 60s edge cache.
  // The cache key embeds the owner sub, so entries are never shared
  // across identities even though the URL itself is identical.
  void cache.put(
    new Request(cacheKey.toString(), { method: 'GET' }),
    new Response(JSON.stringify(payload), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=60',
      },
    })
  ).catch(() => undefined);
  return response;
}

async function handleNetlogCategory(request: Request, env: Env): Promise<Response> {
  const lang = requestLang(request);
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth(lang);
  if (!who.isAdmin) {
    return err(403, 'NETLOG_FORBIDDEN', 'Tài khoản này không có quyền gắn nhãn sao kê.', 'This account cannot label statements.', lang);
  }
  if (!env.PINNOTE_DB) return noDb(lang);
  let body: { txId?: unknown; category?: unknown };
  try {
    body = JSON.parse(await request.text()) as { txId?: unknown; category?: unknown };
  } catch {
    return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.', lang);
  }
  const txId = String(body.txId || '').trim();
  const category = String(body.category || '').trim();
  if (!txId || txId.length > 128) {
    return err(400, 'INVALID_TX', 'Mã giao dịch không hợp lệ.', 'Invalid transaction id.', lang);
  }
  // Fixed list labels plus free-text custom labels (the 'Khác'/Other flow):
  // any non-empty trimmed name up to 75 chars. Admin-only endpoint above.
  // Display surfaces truncate long custom chips (full text in title attr).
  if (!category || category.length > 75) {
    return err(400, 'INVALID_CATEGORY', 'Nhãn phân loại không hợp lệ (tối đa 75 ký tự).', 'Invalid category (up to 75 characters).', lang);
  }
  await env.PINNOTE_DB.prepare(NETLOG_LABELS_TABLE_DDL).run();
  await env.PINNOTE_DB.prepare(
    'INSERT INTO netlog_labels (tx_id, category, updated_at) VALUES (?, ?, ?) ' +
    'ON CONFLICT(tx_id) DO UPDATE SET category = excluded.category, updated_at = excluded.updated_at'
  ).bind(txId, category, new Date().toISOString()).run();
  return json({ ok: true, data: { txId, category } });
}

const FINPOCKET_DDL = [
  'CREATE TABLE IF NOT EXISTS finpocket_transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL CHECK (type IN (\'in\', \'out\')), amount INTEGER NOT NULL CHECK (amount > 0), account TEXT NOT NULL, category_key TEXT NOT NULL, note TEXT NOT NULL DEFAULT \'\', occurred_at TEXT NOT NULL, created_at TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS finpocket_budgets (category_key TEXT PRIMARY KEY, monthly_limit INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS finpocket_hidden (tx_id TEXT PRIMARY KEY, hidden_at TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS finpocket_checklist (item_id TEXT PRIMARY KEY, done INTEGER NOT NULL DEFAULT 0)',
];

// DDL only needs to run once per Worker isolate; the flag removes four D1
// round-trips from every bootstrap request (including cache hits).
let finpocketTablesReady = false;

async function ensureFinpocketTables(env: Env): Promise<void> {
  if (finpocketTablesReady || !env.PINNOTE_DB) return;
  for (const ddl of FINPOCKET_DDL) {
    await env.PINNOTE_DB.prepare(ddl).run();
  }
  finpocketTablesReady = true;
}

// Statistics reset baseline per surface. A row means "count figures from
// reset_at onward"; no row means all-time statistics. Ledger rows are never
// deleted — this only moves the aggregation start point.
const STAT_RESETS_DDL =
  'CREATE TABLE IF NOT EXISTS stat_resets (scope TEXT PRIMARY KEY, reset_at TEXT NOT NULL, updated_at TEXT NOT NULL)';
let statResetsReady = false;

async function ensureStatResets(env: Env): Promise<void> {
  if (statResetsReady || !env.PINNOTE_DB) return;
  await env.PINNOTE_DB.prepare(STAT_RESETS_DDL).run();
  statResetsReady = true;
}

async function readStatReset(env: Env, scope: 'netlog' | 'finpocket'): Promise<string | null> {
  if (!env.PINNOTE_DB) return null;
  try {
    await ensureStatResets(env);
    const row = await env.PINNOTE_DB.prepare('SELECT reset_at FROM stat_resets WHERE scope = ?')
      .bind(scope)
      .first<{ reset_at: string }>();
    return row && typeof row.reset_at === 'string' ? row.reset_at : null;
  } catch {
    return null;
  }
}

async function handleStatsReset(request: Request, env: Env, scope: 'netlog' | 'finpocket'): Promise<Response> {
  const lang = requestLang(request);
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth(lang);
  if (!who.isAdmin) {
    return err(403, 'STATS_FORBIDDEN', 'Tài khoản này không có quyền đặt lại thống kê.', 'This account cannot reset statistics.', lang);
  }
  if (!env.PINNOTE_DB) return noDb(lang);
  let body: { since?: unknown };
  try {
    body = JSON.parse(await request.text()) as { since?: unknown };
  } catch {
    return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.', lang);
  }
  const raw = body?.since;
  let since: string | null = null;
  if (raw !== null && raw !== undefined && String(raw).trim() !== '') {
    const parsed = new Date(String(raw));
    if (Number.isNaN(parsed.getTime())) {
      return err(400, 'INVALID_SINCE', 'Mốc thời gian không hợp lệ.', 'Invalid reset time.', lang);
    }
    const year = parsed.getFullYear();
    if (year < 2000 || year > 2100) {
      return err(400, 'INVALID_SINCE', 'Mốc thời gian nằm ngoài phạm vi cho phép.', 'Reset time is outside the allowed range.', lang);
    }
    since = parsed.toISOString();
  }
  await ensureStatResets(env);
  if (since) {
    const nowIso = new Date().toISOString();
    await env.PINNOTE_DB.prepare(
      'INSERT INTO stat_resets (scope, reset_at, updated_at) VALUES (?, ?, ?) ' +
      'ON CONFLICT(scope) DO UPDATE SET reset_at = excluded.reset_at, updated_at = excluded.updated_at'
    ).bind(scope, since, nowIso).run();
  } else {
    await env.PINNOTE_DB.prepare('DELETE FROM stat_resets WHERE scope = ?').bind(scope).run();
  }
  return json({ ok: true, data: { scope, statsSince: since } });
}

function finpocketDisplayTime(isoValue: string): string {
  const date = new Date(isoValue);
  if (isNaN(date.getTime())) return isoValue;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(date);
  const p: Record<string, string> = {};
  for (const part of parts) p[part.type] = part.value;
  return `${p.day}-${p.month}-${p.year} ${p.hour}:${p.minute}:${p.second}`;
}

function finpocketSortKey(displayTime: string): string {
  // dd-MM-yyyy HH:mm:ss -> yyyy-MM-dd HH:mm:ss (lexicographically sortable)
  const m = displayTime.match(/^(\d{2})-(\d{2})-(\d{4})[ ](.+)$/);
  return m ? `${m[3]}-${m[2]}-${m[1]} ${m[4]}` : displayTime;
}

async function handleFinpocketBootstrap(request: Request, env: Env): Promise<Response> {
  const lang = requestLang(request);
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth(lang);
  if (!who.isAdmin) {
    return err(403, 'FINPOCKET_FORBIDDEN', 'Tài khoản này không có quyền xem ví tài chính.', 'This account cannot view the finance wallet.', lang);
  }
  if (!env.PINNOTE_DB) return noDb(lang);

  const statsSince = await readStatReset(env, 'finpocket');
  const cache = (caches as unknown as { default: Cache }).default;
  const cacheKey = new URL(request.url);
  cacheKey.searchParams.set('_owner', who.sub);
  // Reset baseline participates in the cache key so a just-saved reset is
  // never masked by an entry created before it.
  cacheKey.searchParams.set('_stat', statsSince || 'none');
  const cached = await cache.match(new Request(cacheKey.toString(), { method: 'GET' })).catch(() => null);
  if (cached) return cached;
  await ensureFinpocketTables(env);

  // HSBC statement rows via the existing GAS reader (server-side token).
  let gasTransactions: Array<Record<string, unknown>> = [];
  let configured = false;
  const gasUrl = env.NETLOG_GAS_URL?.trim() ?? '';
  const gasToken = env.NETLOG_GAS_TOKEN?.trim() ?? '';
  if (gasUrl && gasToken) {
    try {
      const target = new URL(gasUrl);
      target.searchParams.set('token', gasToken);
      target.searchParams.set('type', 'ALL');
      target.searchParams.set('limit', '500');
      const upstream = await fetch(target.toString(), { method: 'GET', redirect: 'follow', headers: { accept: 'application/json' } });
      if (upstream.ok) {
        const data = await upstream.json().catch(() => null) as { ok?: boolean; configured?: boolean; transactions?: unknown } | null;
        if (data?.ok === true) {
          configured = data.configured !== false;
          gasTransactions = (Array.isArray(data.transactions) ? data.transactions : []) as Array<Record<string, unknown>>;
        }
      }
    } catch {
      // GAS unreachable: fall through with manual rows only.
    }
  }

  // Merge manual category labels (netlog_labels) onto GAS rows.
  const labelRows = await env.PINNOTE_DB.prepare('SELECT tx_id, category FROM netlog_labels').all<{ tx_id: string; category: string }>().catch(() => ({ results: [] as Array<{ tx_id: string; category: string }> }));
  const labels = new Map<string, string>();
  for (const row of labelRows.results ?? []) labels.set(String(row.tx_id), String(row.category));

  const hiddenRows = await env.PINNOTE_DB.prepare('SELECT tx_id FROM finpocket_hidden').all<{ tx_id: string }>();
  const hidden = new Set((hiddenRows.results ?? []).map((r) => String(r.tx_id)));

  const emailTransactions = gasTransactions
    .filter((tx) => !(typeof tx.messageId === 'string' && hidden.has(tx.messageId)))
    .map((tx) => {
      const category = typeof tx.messageId === 'string' ? labels.get(tx.messageId) : undefined;
      return { ...tx, source: 'email', ...(category ? { category } : {}) };
    });

  const manualRows = await env.PINNOTE_DB.prepare(
    'SELECT id, type, amount, account, category_key, note, occurred_at, created_at FROM finpocket_transactions ORDER BY occurred_at DESC, id DESC'
  ).all<{ id: number; type: string; amount: number; account: string; category_key: string; note: string; occurred_at: string; created_at: string }>();
  const labelByKey = new Map(FINPOCKET_CATEGORIES.map((c) => [c.key, c.label]));
  const manualTransactions = (manualRows.results ?? []).map((row) => ({
    messageId: `manual_${row.id}`,
    time: finpocketDisplayTime(String(row.occurred_at)),
    amount: row.type === 'out' ? -Number(row.amount) : Number(row.amount),
    type: row.type === 'out' ? 'OUT' : 'IN',
    rawContent: String(row.note || ''),
    bank: String(row.account),
    ingestedAt: String(row.created_at),
    source: 'manual',
    categoryKey: String(row.category_key),
    category: labelByKey.get(String(row.category_key)) ?? String(row.category_key),
  }));

  const merged = [...emailTransactions, ...manualTransactions].sort((a, b) => {
    const ka = finpocketSortKey(String((a as Record<string, unknown>).time || ''));
    const kb = finpocketSortKey(String((b as Record<string, unknown>).time || ''));
    return kb.localeCompare(ka);
  });

  const budgetRows = await env.PINNOTE_DB.prepare('SELECT category_key, monthly_limit FROM finpocket_budgets').all<{ category_key: string; monthly_limit: number }>();
  const budgets: Record<string, number> = {};
  for (const row of budgetRows.results ?? []) budgets[String(row.category_key)] = Number(row.monthly_limit);

  const checklistRows = await env.PINNOTE_DB.prepare('SELECT item_id, done FROM finpocket_checklist').all<{ item_id: string; done: number }>();
  const checklist: Record<string, boolean> = {};
  for (const row of checklistRows.results ?? []) checklist[String(row.item_id)] = Number(row.done) === 1;

  const payload = { ok: true, configured, statsSince, transactions: merged, budgets, checklist };
  const response = json(payload);
  void cache.put(
    new Request(cacheKey.toString(), { method: 'GET' }),
    new Response(JSON.stringify(payload), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60' },
    })
  ).catch(() => undefined);
  return response;
}

async function handleFinpocketCreateTransaction(request: Request, env: Env): Promise<Response> {
  const lang = requestLang(request);
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth(lang);
  if (!who.isAdmin) return err(403, 'FINPOCKET_FORBIDDEN', 'Tài khoản này không có quyền sửa ví tài chính.', 'This account cannot edit the finance wallet.', lang);
  if (!env.PINNOTE_DB) return noDb(lang);
  await ensureFinpocketTables(env);
  let body: { type?: unknown; amount?: unknown; account?: unknown; categoryKey?: unknown; note?: unknown; occurredAt?: unknown };
  try {
    body = JSON.parse(await request.text()) as typeof body;
  } catch {
    return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.', lang);
  }
  const type = body.type === 'out' ? 'out' : body.type === 'in' ? 'in' : '';
  const amount = Number(body.amount);
  const account = String(body.account || '').trim().slice(0, 60);
  const categoryKey = String(body.categoryKey || '').trim();
  const note = String(body.note || '').trim().slice(0, 500);
  const occurredParsed = body.occurredAt ? new Date(String(body.occurredAt)) : new Date();
  if (!type || !Number.isInteger(amount) || amount <= 0 || !account || !(FINPOCKET_CATEGORY_KEYS as string[]).includes(categoryKey)) {
    return err(400, 'INVALID_TRANSACTION', 'Dữ liệu giao dịch không hợp lệ.', 'Invalid transaction data.', lang);
  }
  const occurredAt = isNaN(occurredParsed.getTime()) ? new Date() : occurredParsed;
  const result = await env.PINNOTE_DB.prepare(
    'INSERT INTO finpocket_transactions (type, amount, account, category_key, note, occurred_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).bind(type, amount, account, categoryKey, note, occurredAt.toISOString(), new Date().toISOString()).run() as { meta?: { last_row_id?: number } };
  const id = Number(result?.meta?.last_row_id || 0);
  return json({
    ok: true,
    data: {
      messageId: `manual_${id}`, type: type === 'out' ? 'OUT' : 'IN', amount: type === 'out' ? -amount : amount,
      account, categoryKey, note, occurredAt: occurredAt.toISOString(),
    },
  });
}

async function handleFinpocketDeleteTransaction(request: Request, env: Env, rawId: string): Promise<Response> {
  const lang = requestLang(request);
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth(lang);
  if (!who.isAdmin) return err(403, 'FINPOCKET_FORBIDDEN', 'Tài khoản này không có quyền sửa ví tài chính.', 'This account cannot edit the finance wallet.', lang);
  if (!env.PINNOTE_DB) return noDb(lang);
  await ensureFinpocketTables(env);
  const id = decodeURIComponent(rawId || '').trim();
  if (!id || id.length > 128) return err(400, 'INVALID_TX', 'Mã giao dịch không hợp lệ.', 'Invalid transaction id.', lang);
  const manualMatch = id.match(/^manual_(\d+)$/);
  if (manualMatch) {
    await env.PINNOTE_DB.prepare('DELETE FROM finpocket_transactions WHERE id = ?').bind(Number(manualMatch[1])).run();
  } else {
    await env.PINNOTE_DB.prepare(
      'INSERT INTO finpocket_hidden (tx_id, hidden_at) VALUES (?, ?) ON CONFLICT(tx_id) DO NOTHING'
    ).bind(id, new Date().toISOString()).run();
  }
  return json({ ok: true, data: { txId: id } });
}

async function handleFinpocketBudget(request: Request, env: Env): Promise<Response> {
  const lang = requestLang(request);
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth(lang);
  if (!who.isAdmin) return err(403, 'FINPOCKET_FORBIDDEN', 'Tài khoản này không có quyền sửa ví tài chính.', 'This account cannot edit the finance wallet.', lang);
  if (!env.PINNOTE_DB) return noDb(lang);
  await ensureFinpocketTables(env);
  let body: { categoryKey?: unknown; monthlyLimit?: unknown };
  try {
    body = JSON.parse(await request.text()) as typeof body;
  } catch {
    return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.', lang);
  }
  const categoryKey = String(body.categoryKey || '').trim();
  const monthlyLimit = Number(body.monthlyLimit);
  if (!(FINPOCKET_CATEGORY_KEYS as string[]).includes(categoryKey) || !Number.isInteger(monthlyLimit) || monthlyLimit < 0) {
    return err(400, 'INVALID_BUDGET', 'Dữ liệu ngân sách không hợp lệ.', 'Invalid budget data.', lang);
  }
  await env.PINNOTE_DB.prepare(
    'INSERT INTO finpocket_budgets (category_key, monthly_limit) VALUES (?, ?) ' +
    'ON CONFLICT(category_key) DO UPDATE SET monthly_limit = excluded.monthly_limit'
  ).bind(categoryKey, monthlyLimit).run();
  return json({ ok: true, data: { categoryKey, monthlyLimit } });
}

async function handleFinpocketChecklist(request: Request, env: Env): Promise<Response> {
  const lang = requestLang(request);
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth(lang);
  if (!who.isAdmin) return err(403, 'FINPOCKET_FORBIDDEN', 'Tài khoản này không có quyền sửa ví tài chính.', 'This account cannot edit the finance wallet.', lang);
  if (!env.PINNOTE_DB) return noDb(lang);
  await ensureFinpocketTables(env);
  let body: { itemId?: unknown; done?: unknown };
  try {
    body = JSON.parse(await request.text()) as typeof body;
  } catch {
    return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.', lang);
  }
  const itemId = String(body.itemId || '').trim();
  const known = FINPOCKET_CHECKLIST_ITEMS.some((item) => String(item.id) === itemId);
  if (!known || typeof body.done !== 'boolean') {
    return err(400, 'INVALID_CHECKLIST', 'Dữ liệu checklist không hợp lệ.', 'Invalid checklist data.', lang);
  }
  await env.PINNOTE_DB.prepare(
    'INSERT INTO finpocket_checklist (item_id, done) VALUES (?, ?) ' +
    'ON CONFLICT(item_id) DO UPDATE SET done = excluded.done'
  ).bind(itemId, body.done ? 1 : 0).run();
  return json({ ok: true, data: { itemId, done: body.done } });
}

async function handlePolarCheckout(request: Request, env: Env): Promise<Response> {
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth();
  let body: { planId?: string };
  try { body = JSON.parse(await request.text()) as { planId?: string }; } catch { return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.'); }
  const planId = String(body.planId || '') as PolarPlanId;
  if (!POLAR_PLAN_IDS.includes(planId)) return err(400, 'INVALID_PLAN', 'Plan không hợp lệ.', 'Invalid plan.');
  let academicDomain = '';
  if (planId === 'student') {
    // PRM-247: authoritative gate — Google provider + verified email +
    // strict academic domain + one-account D1 binding (client checks are UX).
    const check = await verifyAcademicBinding(env, who);
    if (!check.ok) return academicRejectResponse(check, requestLang(request));
    academicDomain = check.domain;
  }
  if (planId === 'daily-limit' && getDailyLimitWindowState().status !== 'open') {
    return err(503, 'DAILY_LIMIT_WINDOW_CLOSED',
      'Flash sale Daily Limit $1 đã đóng — gói này hiện ngừng bán.',
      'The $1 Daily Limit flash sale has ended — this plan is no longer sold.');
  }
  const productId = polarProductId(env, planId);
  const token = env.POLAR_ACCESS_TOKEN?.trim() ?? '';
  if (!token || !productId) {
    return err(503, 'POLAR_NOT_CONFIGURED',
      'Thanh toán thẻ quốc tế qua Polar chưa được cấu hình — hãy dùng QR/chuyển khoản.',
      'International card payments via Polar are not configured yet — please use QR/bank transfer.');
  }
  const appBase = (env.APP_BASE_URL?.trim() || new URL(request.url).origin).replace(/\/+$/, '');
  const apiBase = (env.POLAR_API_BASE_URL?.trim() || (env.POLAR_ENV?.trim().toLowerCase() === 'production' ? 'https://api.polar.sh' : 'https://sandbox-api.polar.sh')).replace(/\/+$/, '');
  const successPath = planId.startsWith('wordbreak-') ? '/word-break' : '/checkout';
  let payload: { id?: string; url?: string } | null = null;
  try {
    const upstream = await fetch(`${apiBase}/v1/checkouts`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        products: [productId],
        success_url: `${appBase}${successPath}?status=success&plan=${planId}&checkout_id={CHECKOUT_ID}`,
        customer_email: who.email,
        external_customer_id: who.sub,
        metadata: {
          sub: who.sub, google_id: who.sub, user_id: who.sub, plan_id: planId, pricing_plan_id: planId,
          ...(academicDomain ? { academic_domain: academicDomain, academic_method: 'google_sso_domain' } : {}),
        },
      }),
    });
    payload = (await upstream.json().catch(() => null)) as { id?: string; url?: string } | null;
    if (!upstream.ok || !payload?.id || !payload?.url) return err(502, 'POLAR_CHECKOUT_FAILED', 'Không tạo được phiên thanh toán Polar — thử lại sau hoặc dùng QR.', 'Could not create a Polar checkout — retry later or use QR.');
  } catch {
    return err(502, 'POLAR_CHECKOUT_FAILED', 'Không kết nối được Polar — thử lại sau hoặc dùng QR.', 'Could not reach Polar — retry later or use QR.');
  }
  if (env.PINNOTE_DB) {
    const nowIso = new Date().toISOString();
    try {
      await env.PINNOTE_DB.prepare(
        `INSERT INTO polar_payments (id, checkout_id, order_id, event_id, event_type, google_sub, user_email, plan_id, plan_tier, amount_usd, currency, status, granted, created_at, updated_at)
         VALUES (?, ?, NULL, '', 'checkout.session.created', ?, ?, ?, ?, ?, 'USD', 'pending', 0, ?, ?)
         ON CONFLICT(id) DO NOTHING`
      ).bind(`polar-${payload.id}`, payload.id, who.sub, who.email, planId, POLAR_PLAN_TIER[planId], POLAR_PLAN_AMOUNT[planId], nowIso, nowIso).run();
    } catch { /* pending row is best-effort; webhook metadata still binds the grant */ }
  }
  return json({ ok: true, data: { checkoutId: payload.id, url: payload.url } }, 201);
}

function b64ToBytes(b64: string): Uint8Array | null {
  try {
    const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
    const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
    const bin = atob(padded);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch { return null; }
}
function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
async function verifyPolarSignature(env: Env, req: Request, rawBody: string): Promise<boolean> {
  const secret = env.POLAR_WEBHOOK_SECRET?.trim() ?? '';
  const webhookId = req.headers.get('webhook-id') || '';
  const timestamp = req.headers.get('webhook-timestamp') || '';
  const signature = req.headers.get('webhook-signature') || '';
  const ts = Number(timestamp);
  if (!secret || !webhookId || !Number.isFinite(ts)) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) return false;
  const provided: Uint8Array[] = [];
  for (const part of signature.split(/\s+/)) {
    const b64 = part.trim().startsWith('v1,') ? part.trim().slice(3) : part.trim();
    if (!b64) continue;
    const bytes = b64ToBytes(b64);
    if (bytes) provided.push(bytes);
  }
  if (!provided.length) return false;
  const candidates: Uint8Array[] = [new TextEncoder().encode(secret)];
  const prefixIdx = secret.startsWith('polar_whs_') ? 9 : secret.startsWith('whsec_') ? 5 : secret.lastIndexOf('_');
  if (prefixIdx >= 0) {
    const decoded = b64ToBytes(secret.slice(prefixIdx + 1));
    if (decoded) candidates.push(decoded);
  }
  // PRM-153: encode both parts to UTF-8 bytes first — rawBody.length is a
  // UTF-16 length and undercounts multibyte (e.g. Vietnamese) characters,
  // which truncated the signed payload and broke HMAC verification.
  const signedPrefix = new TextEncoder().encode(`${webhookId}.${timestamp}.`);
  const bodyBytes = new TextEncoder().encode(rawBody);
  const signedBody = new Uint8Array(signedPrefix.byteLength + bodyBytes.byteLength);
  signedBody.set(signedPrefix);
  signedBody.set(bodyBytes, signedPrefix.byteLength);
  for (const candidate of candidates) {
    try {
      const key = await crypto.subtle.importKey('raw', candidate as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const expected = new Uint8Array(await crypto.subtle.sign('HMAC', key, signedBody as BufferSource));
      if (provided.some((p) => bytesEqual(p, expected))) return true;
    } catch { /* try next candidate */ }
  }
  return false;
}

async function handlePolarWebhook(request: Request, env: Env): Promise<Response> {
  if (!env.POLAR_WEBHOOK_SECRET?.trim()) return err(503, 'POLAR_WEBHOOK_NOT_CONFIGURED', 'Webhook chưa được cấu hình.', 'Webhook is not configured.');
  const rawBody = await request.text();
  if (!(await verifyPolarSignature(env, request, rawBody))) {
    return err(403, 'INVALID_SIGNATURE', 'Chữ ký webhook không hợp lệ.', 'Invalid webhook signature.');
  }
  const webhookId = request.headers.get('webhook-id') || '';
  let event: { type?: string; data?: Record<string, unknown> };
  try { event = JSON.parse(rawBody) as { type?: string; data?: Record<string, unknown> }; }
  catch { return err(400, 'INVALID_WEBHOOK_BODY', 'Nội dung webhook không hợp lệ.', 'Invalid webhook body.'); }
  const eventType = String(event.type || '');
  const data = (event.data ?? {}) as Record<string, unknown>;
  const db = env.PINNOTE_DB;
  const lang = requestLang(request);
  // PRM-153: any D1 failure here must surface as 500 so Polar retries —
  // never acknowledge (200) an event we could not durably record, and
  // never mark it processed before its writes succeed.
  const dbFailed = () => err(500, 'WEBHOOK_DB_FAILED', 'Không ghi được webhook vào cơ sở dữ liệu.', 'Could not record the webhook in the database.', lang);
  if (db && webhookId) {
    try {
      const seen = await db.prepare('SELECT event_id FROM processed_webhook_events WHERE event_id = ?').bind(webhookId).first();
      if (seen) return json({ ok: true, data: { received: true, duplicate: true } });
    } catch { return dbFailed(); }
  }
  const metadata = (data.metadata ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' && v ? v : '');
  const checkoutId = str(data.checkout_id) || (eventType.startsWith('checkout') ? str(data.id) : '');
  const orderId = eventType.startsWith('order') ? str(data.id) : '';
  const customerEmail = str(data.customer_email) || str((data.customer as Record<string, unknown> | undefined)?.email).toLowerCase();
  let pending: { google_sub: string; user_email: string; plan_id: string; expires_at: string | null } | null = null;
  if (db && checkoutId) {
    try {
      pending = await db.prepare('SELECT google_sub, user_email, plan_id, expires_at FROM polar_payments WHERE checkout_id = ? ORDER BY created_at DESC LIMIT 1').bind(checkoutId).first();
    } catch { return dbFailed(); }
  }
  let sub = str(metadata.sub) || str(metadata.google_id) || str(metadata.user_id) || str(data.external_customer_id) || str(data.customer_external_id) || pending?.google_sub || '';
  if (!sub && db && customerEmail) {
    try {
      const byEmail = await db.prepare('SELECT google_sub FROM account_vaults WHERE lower(email) = ? LIMIT 1').bind(customerEmail).first<{ google_sub: string }>();
      sub = byEmail?.google_sub || '';
    } catch { return dbFailed(); }
  }
  const productId = str(data.product_id) || (Array.isArray(data.products) && typeof data.products[0] === 'string' ? String(data.products[0]) : '');
  const planIdRaw = str(metadata.plan_id) || str(metadata.pricing_plan_id) || pending?.plan_id || polarPlanFromProductId(env, productId);
  const planId = (POLAR_PLAN_IDS.includes(planIdRaw as PolarPlanId) ? planIdRaw : '') as PolarPlanId | '';
  // Retired or unknown product (e.g. an archived Polar product): acknowledge
  // the event but never grant, and never fall through to the plan-less
  // revoke below (that would strip unrelated PinNote Pro grants).
  const unknownProduct = !planId && (Boolean(planIdRaw) || Boolean(productId && !polarPlanFromProductId(env, productId)));
  const isPaid = eventType === 'order.paid' || eventType === 'checkout.succeeded' || eventType === 'subscription.active'
    || (eventType === 'order.created' && data.status === 'paid')
    || (eventType === 'checkout.updated' && data.status === 'succeeded');
  const nowIso = new Date().toISOString();
  const isRefunded = eventType === 'order.refunded' || (eventType === 'order.updated' && data.status === 'refunded');
  const isRevoked = !isRefunded && (
    eventType === 'subscription.revoked' || eventType === 'subscription.canceled'
    || eventType === 'subscription.past_due' || eventType === 'subscription.unpaid');
  let granted = false;
  // PRM-247: server-side truth for the Student price — a paid student order
  // grants only when that Google sub holds a verified academic binding.
  // Anything else (leaked static link, order made outside /checkout) is
  // recorded as failed + `:academic_hold` marker (granted = 0) so
  // /admin/revenue flags it (Polar paid vs ledger failed = STATUS_MISMATCH)
  // for a manual refund/review instead of silently unlocking Pro Yearly.
  let academicHold = false;
  if (db && sub && planId === 'student' && isPaid) {
    try { academicHold = !(await academicBindingVerified(db, sub)); } catch { return dbFailed(); }
  }
  if (db && sub && planId && isPaid && academicHold) {
    const amountRaw = data.total_amount ?? data.amount;
    const amountUsd = typeof amountRaw === 'number' && Number.isFinite(amountRaw) ? Math.round(amountRaw) / 100 : POLAR_PLAN_AMOUNT[planId];
    const email = customerEmail || pending?.user_email || '';
    // status CHECK (0007) allows pending|paid|failed|revoked|refunded: the
    // hold is stored as failed + granted 0 with an `:academic_hold` marker.
    const holdEventType = `${eventType}:academic_hold`;
    try {
      let updated = 0;
      if (checkoutId) {
        const res = await db.prepare(
          `UPDATE polar_payments SET status = 'failed', granted = 0, order_id = ?, event_id = ?, event_type = ?, amount_usd = ?, updated_at = ?
           WHERE checkout_id = ? AND NOT (status = 'paid' AND granted = 1)`
        ).bind(orderId || null, webhookId, holdEventType, amountUsd, nowIso, checkoutId).run() as { meta?: { changes?: number } };
        updated = res?.meta?.changes ?? 0;
      }
      if (!updated) {
        await db.prepare(
          `INSERT INTO polar_payments (id, checkout_id, order_id, event_id, event_type, google_sub, user_email, plan_id, plan_tier, amount_usd, currency, status, granted, created_at, updated_at, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'USD', 'failed', 0, ?, ?, NULL)
           ON CONFLICT(id) DO NOTHING`
        ).bind(orderId ? `polar-${orderId}` : checkoutId ? `polar-${checkoutId}` : `polar-${webhookId}`, checkoutId || null, orderId || null, webhookId, holdEventType, sub, email, planId, POLAR_PLAN_TIER[planId], amountUsd, nowIso, nowIso).run();
      }
    } catch { return dbFailed(); }
  } else if (db && sub && planId && isPaid) {
    const amountRaw = data.total_amount ?? data.amount;
    const amountUsd = typeof amountRaw === 'number' && Number.isFinite(amountRaw) ? Math.round(amountRaw) / 100 : POLAR_PLAN_AMOUNT[planId];
    const email = customerEmail || pending?.user_email || '';
    const expiresAt = polarExpiresAt(planId, new Date(nowIso), pending?.expires_at);
    try {
      // PRM-153: flip the pending checkout row in place (one row per
      // transaction); insert only when no row exists for this checkout.
      let updated = 0;
      if (checkoutId) {
        const res = await db.prepare(
          `UPDATE polar_payments SET status = 'paid', granted = 1, order_id = ?, event_id = ?, event_type = ?,
             user_email = CASE WHEN ? <> '' THEN ? ELSE user_email END, amount_usd = ?, expires_at = ?, revoked_at = NULL, updated_at = ?
           WHERE checkout_id = ?`
        ).bind(orderId || null, webhookId, eventType, email, email, amountUsd, expiresAt, nowIso, checkoutId).run() as { meta?: { changes?: number } };
        updated = res?.meta?.changes ?? 0;
      }
      if (!updated) {
        await db.prepare(
          `INSERT INTO polar_payments (id, checkout_id, order_id, event_id, event_type, google_sub, user_email, plan_id, plan_tier, amount_usd, currency, status, granted, created_at, updated_at, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'USD', 'paid', 1, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET order_id = excluded.order_id, event_id = excluded.event_id, event_type = excluded.event_type,
             status = 'paid', granted = 1, amount_usd = excluded.amount_usd, expires_at = excluded.expires_at, revoked_at = NULL, updated_at = excluded.updated_at`
        ).bind(orderId ? `polar-${orderId}` : pending ? `polar-${checkoutId}` : `polar-${webhookId}`, checkoutId || null, orderId || null, webhookId, eventType, sub, email, planId, POLAR_PLAN_TIER[planId], amountUsd, nowIso, nowIso, expiresAt).run();
      }
      // Unlock Pro on the existing vault row (never clobbers vault_json; new subs pick the
      // grant up via polar_payments once they sync a vault).
      await db.prepare('UPDATE account_vaults SET plan_tier = ?, email = CASE WHEN ? <> \'\' THEN ? ELSE email END, updated_at = ? WHERE google_sub = ?')
        .bind('pro', email, email, nowIso, sub).run();
      granted = true;
      // Server-side truth: revenue event recorded here (webhook), never from
      // client payloads. Best-effort — insertMonetizationEvent swallows errors.
      await insertMonetizationEvent(env, {
        eventName: 'checkout_complete',
        userSub: sub || null,
        anonId: null,
        gate: null,
        planId: monetizationPlanId(planId),
        provider: 'polar',
        route: '/checkout',
        metaJson: sanitiseMonetizationMeta({ amount_usd: amountUsd }),
      });
    } catch { return dbFailed(); }
  } else if (db && sub && !unknownProduct && (isRevoked || isRefunded)) {
    try {
      const newStatus = isRefunded ? 'refunded' : 'revoked';
      if (planId) {
        await db.prepare('UPDATE polar_payments SET status = ?, granted = 0, revoked_at = ?, updated_at = ? WHERE google_sub = ? AND plan_id = ? AND status = \'paid\'')
          .bind(newStatus, nowIso, nowIso, sub, planId).run();
      } else {
        await db.prepare('UPDATE polar_payments SET status = ?, granted = 0, revoked_at = ?, updated_at = ? WHERE google_sub = ? AND status = \'paid\'')
          .bind(newStatus, nowIso, nowIso, sub).run();
      }
      const remaining = await db.prepare(
        `SELECT COUNT(*) AS n FROM polar_payments WHERE google_sub = ? AND status = 'paid' AND granted = 1 AND revoked_at IS NULL
           AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`
      ).bind(sub).first<{ n: number }>();
      if (!remaining?.n) {
        await db.prepare("UPDATE account_vaults SET plan_tier = 'free', updated_at = ? WHERE google_sub = ?").bind(nowIso, sub).run();
      }
      granted = false;
    } catch { return dbFailed(); }
  }
  // Super Prompt hourly rental: activates the rental opened from shday.app/, never a PinNote plan.
  if (db && eventType === 'order.paid' && !planId) {
    try { granted = await superPromptOrderPaid(db as unknown as Parameters<typeof superPromptOrderPaid>[0], data) || await koreanOrderPaid(db as unknown as Parameters<typeof koreanOrderPaid>[0], data); } catch { return dbFailed(); }
  }
  // Order book behind /account: checkout, order, buyer email (hashed) and status.
  if (db && ['order.created', 'order.paid', 'order.refunded'].includes(eventType)) {
    try { await recordOrder(db as unknown as Parameters<typeof recordOrder>[0], data); } catch { return dbFailed(); }
  }
  let revoked = false;
  if (db && (eventType === 'order.refunded' || eventType === 'refund.created' || eventType === 'refund.updated')) {
    try { revoked = await superPromptRefund(db as unknown as Parameters<typeof superPromptRefund>[0], eventType, data) || await koreanRefund(db as unknown as Parameters<typeof koreanRefund>[0], eventType, data); } catch { return dbFailed(); }
  }
  // Only reached after every D1 write above succeeded (or none was needed):
  // now it is safe to record the event as processed.
  if (db && webhookId) {
    try {
      await db.prepare('INSERT INTO processed_webhook_events (event_id, event_type, received_at) VALUES (?, ?, ?) ON CONFLICT(event_id) DO NOTHING')
        .bind(webhookId, eventType, nowIso).run();
    } catch { return dbFailed(); }
  }
  return json({ ok: true, data: { received: true, duplicate: false, granted, revoked } });
}

// --- Cloud note sync over D1 account_vaults (PRM-153) ---
// Client contract (src/lib/googleSyncClient.ts): every endpoint answers
// { ok, data: { folders?, syncedAt, manualQuota, manualSyncRemaining } };
// manual-quota exhaustion answers 429 with error.code
// 'MANUAL_SYNC_LIMIT_REACHED' + error.manualQuota. planTier sent by the
// client is ignored — plan_tier always comes from resolveEntitlement().
const MANUAL_SYNC_DAILY_LIMIT = 3;

interface SyncFolderLike {
  id?: string;
  updatedAt?: number;
  createdAt?: number;
  notes?: Array<{ updatedAt?: number }>;
  [key: string]: unknown;
}
function folderStamp(folder: SyncFolderLike): number {
  if (typeof folder.updatedAt === 'number' && folder.updatedAt > 0) return folder.updatedAt;
  let max = 0;
  for (const note of folder.notes ?? []) if (typeof note?.updatedAt === 'number') max = Math.max(max, note.updatedAt);
  return max;
}
// Per-folder last-write-wins by updatedAt (ties favour the incoming copy).
function mergeSyncFolders(serverFolders: SyncFolderLike[], clientFolders: SyncFolderLike[]): SyncFolderLike[] {
  const byId = new Map<string, SyncFolderLike>();
  for (const f of serverFolders) if (f?.id) byId.set(f.id, f);
  for (const f of clientFolders) {
    if (!f?.id) continue;
    const existing = byId.get(f.id);
    if (!existing || folderStamp(f) > folderStamp(existing)) byId.set(f.id, f); // ties favour the server copy: a replayed/equal-stamp client payload can never clobber the vault
  }
  // Client order first (device-local arrangement), server-only extras appended.
  const ordered: SyncFolderLike[] = [];
  const seen = new Set<string>();
  for (const f of clientFolders) {
    if (f?.id && byId.has(f.id) && !seen.has(f.id)) { ordered.push(byId.get(f.id) as SyncFolderLike); seen.add(f.id); }
  }
  for (const [id, f] of byId) if (!seen.has(id)) ordered.push(f);
  return ordered;
}
function foldersFromVaultJson(raw: string): SyncFolderLike[] {
  try {
    const parsed = JSON.parse(raw) as { folders?: SyncFolderLike[] } | SyncFolderLike[];
    if (Array.isArray(parsed)) return parsed;
    return Array.isArray(parsed?.folders) ? parsed.folders : [];
  } catch { return []; }
}
// Server-owned date key (UTC YYYY-MM-DD): never taken from the client, so a
// device clock change cannot reset the daily manual-sync allowance.
function serverDateKey(): string { return new Date().toISOString().slice(0, 10); }
interface ManualQuotaState { dateKey: string; used: number; limit: 3; remaining: number; lastManualSyncAt: string | null }
async function manualQuotaState(db: D1Database, sub: string, usedOverride?: number): Promise<ManualQuotaState> {
  const dateKey = serverDateKey();
  const row = await db.prepare('SELECT used, updated_at FROM manual_sync_usage WHERE google_sub = ? AND date_key = ?')
    .bind(sub, dateKey).first<{ used: number; updated_at: string }>();
  const used = Math.min(MANUAL_SYNC_DAILY_LIMIT, Math.max(0, usedOverride ?? row?.used ?? 0));
  return { dateKey, used, limit: MANUAL_SYNC_DAILY_LIMIT, remaining: Math.max(0, MANUAL_SYNC_DAILY_LIMIT - used), lastManualSyncAt: row?.updated_at ?? null };
}
async function storeSyncSnapshot(db: D1Database, who: Identity, folders: SyncFolderLike[], isPro: boolean): Promise<string> {
  const now = new Date().toISOString();
  await db.prepare(
    `INSERT INTO account_vaults (google_sub, email, plan_tier, vault_json, version, updated_at)
     VALUES (?, ?, ?, ?, 1, ?)
     ON CONFLICT(google_sub) DO UPDATE SET
       email = excluded.email, vault_json = excluded.vault_json, plan_tier = excluded.plan_tier,
       version = account_vaults.version + 1, updated_at = excluded.updated_at`
  ).bind(who.sub, who.email, isPro ? 'pro' : 'free', JSON.stringify({ folders }), now).run();
  return now;
}
async function handleCloudSync(request: Request, env: Env, mode: 'login' | 'auto' | 'manual'): Promise<Response> {
  const lang = requestLang(request);
  if (!env.PINNOTE_DB) return noDb(lang);
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth(lang);
  const raw = await request.text();
  if (raw.length > MAX_VAULT_BYTES) return err(413, 'VAULT_TOO_LARGE', 'Dữ liệu đồng bộ vượt 2MB.', 'Sync payload exceeds 2MB.', lang);
  let body: { folders?: unknown };
  try { body = JSON.parse(raw) as { folders?: unknown }; } catch { return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.', lang); }
  const clientFolders = Array.isArray(body.folders) ? (body.folders as SyncFolderLike[]) : [];
  const db = env.PINNOTE_DB;
  const quota = await manualQuotaState(db, who.sub);
  if (mode === 'manual' && quota.remaining <= 0) {
    return json({
      ok: false,
      error: {
        code: 'MANUAL_SYNC_LIMIT_REACHED',
        message: lang === 'en' ? 'Daily manual sync limit reached (3/3 used today). Resets tomorrow.' : 'Đã hết lượt đồng bộ thủ công hôm nay (3/3). Hôm mai sẽ được làm mới.',
        manualQuota: quota,
        manualSyncRemaining: quota.remaining,
      },
    }, 429);
  }
  try {
  const entitlement = await resolveEntitlement(db, who);
  const existing = await db.prepare('SELECT vault_json FROM account_vaults WHERE google_sub = ?').bind(who.sub)
    .first<{ vault_json: string }>();
  const serverFolders = existing ? foldersFromVaultJson(existing.vault_json) : [];
  const merged = mergeSyncFolders(serverFolders, clientFolders);
  await storeSyncSnapshot(db, who, merged, entitlement.isPro);
  let finalQuota = quota;
  if (mode === 'manual') {
    const now = new Date().toISOString();
    await db.prepare(
      `INSERT INTO manual_sync_usage (google_sub, date_key, used, updated_at) VALUES (?, ?, 1, ?)
       ON CONFLICT(google_sub, date_key) DO UPDATE SET used = manual_sync_usage.used + 1, updated_at = excluded.updated_at`
    ).bind(who.sub, quota.dateKey, now).run();
    finalQuota = await manualQuotaState(db, who.sub);
  }
  const syncedAt = Date.now();
  const saved = await db.prepare('SELECT version, updated_at FROM account_vaults WHERE google_sub = ?').bind(who.sub)
    .first<{ version: number; updated_at: string }>().catch(() => null);
  return json({
    ok: true,
    data: {
      ...(mode === 'auto' ? {} : { folders: merged }),
      syncedAt,
      updatedAt: saved?.updated_at ?? new Date(syncedAt).toISOString(),
      version: saved?.version ?? null,
      manualQuota: finalQuota,
      manualSyncRemaining: finalQuota.remaining,
    },
  });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return err(500, 'SYNC_WRITE_FAILED', `Đồng bộ thất bại khi ghi D1: ${detail}`, `Cloud sync failed while writing D1: ${detail}`, lang);
  }
}

// --- First-party route analytics + demographics (D1 pinnotedb) ---
type TrafficType = 'human' | 'googlebot' | 'ai_bot' | 'bot';
const GOOGLE_BOT_RE = /(Googlebot|Google-InspectionTool|AdsBot-Google|GoogleOther|Mediapartners-Google|Storebot-Google)/i;
const AI_BOT_RE = /(GPTBot|ChatGPT-User|ClaudeBot|anthropic-ai|PerplexityBot|Applebot|Bytespider|CCBot|Google-Extended|cohere-ai|Meta-ExternalAgent|Amazonbot)/i;
const OTHER_BOT_RE = /(bingbot|YandexBot|DuckDuckBot|Baidu|Slurp|bot|crawl|spider|HeadlessChrome|Lighthouse|curl|python-requests|python-urllib|wget|axios|node-fetch|Go-http-client|Java\/|okhttp|Pingdom|UptimeRobot|StatusCake|monitoring)/i;

function classifyTraffic(ua: string, webdriver: boolean): { type: TrafficType; botName: string | null } {
  const g = ua.match(GOOGLE_BOT_RE);
  if (g) return { type: 'googlebot', botName: g[1] };
  const ai = ua.match(AI_BOT_RE);
  if (ai) return { type: 'ai_bot', botName: ai[1] };
  const b = ua.match(OTHER_BOT_RE);
  if (b) return { type: 'bot', botName: b[1] };
  if (webdriver) return { type: 'bot', botName: 'Automation (webdriver)' };
  if (!ua.trim()) return { type: 'bot', botName: 'No UA' };
  return { type: 'human', botName: null };
}
function parseDevice(ua: string): { device: string; os: string; browser: string; model: string } {
  const device = /iPad|Tablet|(Android(?!.*Mobile))/i.test(ua) ? 'tablet' : /Mobi|Android|iPhone|iPod/i.test(ua) ? 'mobile' : 'desktop';
  const os = /Windows/i.test(ua) ? 'Windows' : /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Android/i.test(ua) ? 'Android' : /Macintosh|Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : '';
  const browser = /Edg\//i.test(ua) ? 'Edge' : /Chrome\//i.test(ua) ? 'Chrome' : /Firefox\//i.test(ua) ? 'Firefox' : /Safari\//i.test(ua) ? 'Safari' : '';
  // Brand-ready device model for proposals (iPhone vs Samsung vs …). UA never
  // exposes the exact iPhone model, so Apple phones report as "iPhone".
  let model = '';
  if (/iPhone/i.test(ua)) model = 'iPhone';
  else if (/iPad/i.test(ua)) model = 'iPad';
  else if (/SM-(G|S|A|N|F|M|X)\w+/i.test(ua) || /Samsung/i.test(ua)) model = 'Samsung';
  else if (/Pixel/i.test(ua)) model = 'Google Pixel';
  else if (/Xiaomi|Redmi|POCO/i.test(ua)) model = 'Xiaomi';
  else if (/OPPO|CPH\d+/i.test(ua)) model = 'Oppo';
  else if (/Vivo|V\d{4}/i.test(ua)) model = 'Vivo';
  else if (/Huawei|HONOR/i.test(ua)) model = 'Huawei';
  else if (/Android/i.test(ua)) model = 'Android (khác)';
  else if (/Macintosh|Mac OS/i.test(ua)) model = 'Mac';
  else if (/Windows/i.test(ua)) model = 'Windows PC';
  else if (/CrOS/i.test(ua)) model = 'Chromebook';
  else if (/Linux/i.test(ua)) model = 'Linux';
  return { device, os, browser, model };
}
function layoutMode(viewportWidth: number): string {
  if (!viewportWidth || viewportWidth <= 0) return '';
  if (viewportWidth >= 1024) return 'desktop';
  if (viewportWidth >= 600) return 'duo';
  return 'single';
}
async function ipHashOf(request: Request): Promise<string> {
  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '';
  if (!ip) return '';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`pinnote-ip:${ip}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
async function visitorHash(request: Request, ua: string): Promise<string> {
  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '';
  const day = new Date().toISOString().slice(0, 10); // daily-rotating, privacy-safe
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${ip}|${ua}|${day}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
function cfField(request: Request, header: string): string {
  const cf = (request as Request & { cf?: Record<string, unknown> }).cf;
  const fromCf = cf?.[header === 'cf-ipcountry' ? 'country' : header === 'cf-ipcity' ? 'city' : header === 'cf-region' ? 'region' : ''];
  if (typeof fromCf === 'string' && fromCf) return fromCf;
  return request.headers.get(header) || '';
}
interface TrackBody {
  path?: string; fullUrl?: string; full_url?: string; referrer?: string; tab?: string;
  utmSource?: string; utmMedium?: string; utmCampaign?: string;
  language?: string; webdriver?: boolean; durationMs?: number; dwellOnly?: boolean;
  viewport?: { w?: number; h?: number };
  sub?: string | null; sessionId?: string;
  adEvent?: { spotId?: string; campaignName?: string; type?: string };
  demographics?: { ageGroup?: string; gender?: string; location?: string; displayName?: string };
}

async function handleTrack(request: Request, env: Env): Promise<Response> {
  if (!env.PINNOTE_DB) return noDb();
  let body: TrackBody = {};
  try { body = JSON.parse(await request.text()) as TrackBody; } catch { return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.'); }
  const ua = request.headers.get('user-agent') || '';
  const { type, botName } = classifyTraffic(ua, body.webdriver === true);
  const vhash = await visitorHash(request, ua);
  const fullUrl = String(body.fullUrl || body.full_url || '').slice(0, 500);
  let path = String(body.path || '').slice(0, 200);
  if (!path.startsWith('/')) {
    try { path = new URL(fullUrl || request.url).pathname; } catch { path = '/'; }
  }
  path = path.split('?')[0].split('#')[0] || '/';
  const sub = typeof body.sub === 'string' && body.sub.trim() ? body.sub.trim().slice(0, 128) : null;
  const nowIso = new Date().toISOString();
  const { device, os, browser, model } = parseDevice(ua);
  const viewportW = typeof body.viewport?.w === 'number' && body.viewport.w > 0 ? Math.round(body.viewport.w) : null;
  const viewportH = typeof body.viewport?.h === 'number' && body.viewport.h > 0 ? Math.round(body.viewport.h) : null;
  const layout = layoutMode(viewportW ?? 0);
  const ipHash = await ipHashOf(request);
  const country = cfField(request, 'cf-ipcountry');
  const city = cfField(request, 'cf-ipcity');
  const region = cfField(request, 'cf-region');
  const durationMs = typeof body.durationMs === 'number' && Number.isFinite(body.durationMs) && body.durationMs > 0
    ? Math.min(24 * 60 * 60 * 1000, Math.round(body.durationMs)) : null;
  try {
    if (body.dwellOnly) {
      await env.PINNOTE_DB.prepare(
        `UPDATE route_pageviews SET duration_ms = ? WHERE id = (
           SELECT id FROM route_pageviews WHERE visitor_hash = ? AND path = ? ORDER BY created_at DESC LIMIT 1)`
      ).bind(durationMs, vhash, path).run();
    } else {
      await env.PINNOTE_DB.prepare(
        `INSERT INTO route_pageviews (path, full_url, visitor_hash, user_id, traffic_type, bot_name, referrer, utm_source, utm_medium, utm_campaign, country, city, region, device_type, os, browser, language, duration_ms, created_at, device_model, layout_mode, viewport_width, viewport_height, ip_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(path, fullUrl, vhash, sub, type, botName, String(body.referrer || '').slice(0, 500),
        String(body.utmSource || '').slice(0, 120), String(body.utmMedium || '').slice(0, 120), String(body.utmCampaign || '').slice(0, 120),
        country, city, region, device, os, browser, String(body.language || '').slice(0, 32), durationMs, nowIso,
        model, layout, viewportW, viewportH, ipHash).run();
    }
    if (body.adEvent?.spotId && (body.adEvent.type === 'impression' || body.adEvent.type === 'click')) {
      await env.PINNOTE_DB.prepare(
        'INSERT INTO ad_spot_events (spot_id, campaign_name, route_path, event_type, traffic_type, visitor_hash, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(String(body.adEvent.spotId).slice(0, 80), String(body.adEvent.campaignName || '').slice(0, 120), path, body.adEvent.type, type, vhash, sub, nowIso).run();
    }
    // PRM-153: demographics are only written for a verified Firebase
    // identity, keyed by the token's sub — never by a client-sent body.sub.
    const verifiedWho = type === 'human' ? await verifyIdentity(request, env) : null;
    if (verifiedWho && type === 'human') {
      const demo = body.demographics ?? {};
      const ageGroup = String(demo.ageGroup || '').trim().slice(0, 32);
      const gender = String(demo.gender || '').trim().slice(0, 32);
      const location = String(demo.location || '').trim().slice(0, 120) || city;
      const displayName = String(demo.displayName || '').trim().slice(0, 120);
      await env.PINNOTE_DB.prepare(
        `INSERT INTO user_demographics (user_id, display_name, age_group, gender, location_city, country, primary_device, preferred_lang, total_visits, last_seen_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           display_name = CASE WHEN excluded.display_name <> '' THEN excluded.display_name ELSE user_demographics.display_name END,
           age_group = CASE WHEN excluded.age_group <> '' THEN excluded.age_group ELSE user_demographics.age_group END,
           gender = CASE WHEN excluded.gender <> '' THEN excluded.gender ELSE user_demographics.gender END,
           location_city = CASE WHEN excluded.location_city <> '' THEN excluded.location_city ELSE user_demographics.location_city END,
           country = CASE WHEN excluded.country <> '' THEN excluded.country ELSE user_demographics.country END,
           primary_device = excluded.primary_device,
           preferred_lang = CASE WHEN excluded.preferred_lang <> '' THEN excluded.preferred_lang ELSE user_demographics.preferred_lang END,
           total_visits = user_demographics.total_visits + 1,
           last_seen_at = excluded.last_seen_at,
           updated_at = excluded.updated_at`
      ).bind(verifiedWho.sub, displayName, ageGroup || 'Chưa cập nhật', gender || 'Chưa cập nhật', location, country, device,
        String(body.language || '').slice(0, 32), nowIso, nowIso).run();
    }
  } catch {
    return err(500, 'TRACK_FAILED', 'Không ghi được thống kê.', 'Could not record analytics.');
  }
  return json({ ok: true, data: { trafficType: type } });
}

function windowSince(windowKey: string): string {
  const now = Date.now();
  if (windowKey === 'today') return new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z').toISOString();
  if (windowKey === '7d') return new Date(now - 7 * 86400000).toISOString();
  if (windowKey === '30d') return new Date(now - 30 * 86400000).toISOString();
  return '';
}
async function requireAdmin(request: Request, env: Env): Promise<Response | null> {
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth();
  if (!who.isAdmin) return err(403, 'FORBIDDEN', 'Chỉ Admin mới xem được báo cáo analytics.', 'Only admins can view analytics reports.');
  return null;
}

// --- Monetization funnel telemetry (AGENTS.md: Monetization & Funnel Telemetry) ---
// Client events are non-blocking/silent-fail: insert is deferred via
// ctx.waitUntil and the client always gets an immediate 204. Revenue events
// (`checkout_complete`, `trial_redeem`) are server-side truth only: Polar
// webhook, retention exchange, and admin-verified VietQR approval.
const MONETIZATION_CLIENT_EVENTS = new Set(['paywall_impression', 'paywall_click', 'checkout_start', 'trial_expire']);
const MONETIZATION_ALL_EVENTS = new Set([...MONETIZATION_CLIENT_EVENTS, 'checkout_complete', 'trial_redeem']);
const MONETIZATION_GATES = new Set(['focus', 'themes', 'snapshot', 'api', 'pdf', 'note_limit', 'ads']);
const MONETIZATION_PLANS = new Set(['monthly', 'yearly', 'student', 'pack-3', 'lifetime', 'daily-limit']);
const MONETIZATION_PROVIDERS = new Set(['polar', 'vietqr', 'retention']);
const MONETIZATION_META_DENY = /email|ip|card|token|secret|password|passwd|name|phone/i;

function monetizationSafeId(value: unknown): string | null {
  const s = typeof value === 'string' ? value.trim() : '';
  return /^[A-Za-z0-9._-]{1,128}$/.test(s) ? s : null;
}

function monetizationPlanId(value: unknown): string | null {
  const s = typeof value === 'string' ? value.trim() : '';
  return MONETIZATION_PLANS.has(s) ? s : null;
}

function sanitiseMonetizationMeta(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 20)) {
    if (MONETIZATION_META_DENY.test(k)) continue;
    if (typeof v === 'string') out[k] = v.slice(0, 120);
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean') out[k] = v;
  }
  const json = JSON.stringify(out);
  return json.length > 1000 ? json.slice(0, 1000) : json;
}

interface MonetizationEventRow {
  eventName: string;
  userSub: string | null;
  anonId: string | null;
  gate: string | null;
  planId: string | null;
  provider: string | null;
  route: string | null;
  metaJson: string | null;
}

async function insertMonetizationEvent(env: Env, ev: MonetizationEventRow): Promise<void> {
  if (!env.PINNOTE_DB) return;
  try {
    await env.PINNOTE_DB.prepare(
      `INSERT INTO monetization_events (event_name, user_sub, anon_id, gate, plan_id, provider, route, meta_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(ev.eventName, ev.userSub, ev.anonId, ev.gate, ev.planId, ev.provider, ev.route, ev.metaJson).run();
  } catch {
    // Best-effort telemetry: never break payment/grant flows.
  }
}


interface UiSettingsConfig {
  defaultLang: 'en' | 'vi';
  toggleEnabled: boolean;
  adminMode: 'vi-force' | 'follow';
}

async function readUiSettings(env: Env): Promise<{ config: UiSettingsConfig; version: string }> {
  const config: UiSettingsConfig = { defaultLang: 'en', toggleEnabled: true, adminMode: 'vi-force' };
  let version = '1';
  if (!env.PINNOTE_DB) return { config, version };
  try {
    const { results } = await env.PINNOTE_DB.prepare('SELECT key, value FROM ui_settings').all<{ key: string; value: string }>();
    for (const row of results ?? []) {
      if (row.key === 'public_default_lang') config.defaultLang = row.value === 'vi' ? 'vi' : 'en';
      else if (row.key === 'public_toggle_enabled') config.toggleEnabled = row.value !== '0';
      else if (row.key === 'admin_lang_mode') config.adminMode = row.value === 'follow' ? 'follow' : 'vi-force';
      else if (row.key === 'i18n_version') version = row.value;
    }
  } catch {
    // Bảng ui_settings chưa có (trước migration 0014): dùng mặc định.
  }
  return { config, version };
}

async function bumpUiVersion(env: Env): Promise<string> {
  const version = new Date().toISOString();
  if (env.PINNOTE_DB) {
    try {
      await env.PINNOTE_DB.prepare(
        `INSERT INTO ui_settings (key, value, updated_at) VALUES ('i18n_version', ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      ).bind(version).run();
    } catch {
      // Không có bảng settings: version suy từ dữ liệu vẫn đổi qua updated_at.
    }
  }
  return version;
}

/**
 * GET /api/i18n?scope=public|admin|all (và alias cũ /api/i18n/translations):
 * dictionary en->vi + rows chi tiết + config hiển thị + stats, có version để
 * frontend chỉ cập nhật cache khi dữ liệu thật sự thay đổi.
 */
async function handleUiTranslations(env: Env, url: URL): Promise<Response> {
  const allowed = new Set(['public', 'admin', 'pricing']);
  const rawScope = (url.searchParams.get('scope') || 'all').trim();
  const scopes = rawScope === 'all'
    ? ['public', 'admin', 'pricing']
    : [...new Set(rawScope.split(',').map((s) => s.trim()).filter((s) => allowed.has(s)))];
  const list = scopes.length ? scopes : ['public'];
  const { config, version } = await readUiSettings(env);
  const empty = {
    ok: false, scopes: list, version, config,
    stats: { total: 0, auto: 0, verified: 0, missingVi: 0 },
    count: 0, translations: {} as Record<string, string>, rows: [] as unknown[],
  };
  if (!env.PINNOTE_DB) return json(empty, 200, { 'cache-control': 'public, max-age=300, stale-while-revalidate=3600' });
  try {
    const placeholders = list.map(() => '?').join(',');
    const query = (withStatus: boolean) => env.PINNOTE_DB!
      .prepare(
        `SELECT source_key, scope, en_text, vi_text${withStatus ? ', status' : ''}, source_file, note
         FROM ui_translations WHERE scope IN (${placeholders}) ORDER BY scope, en_text LIMIT 5000`
      )
      .bind(...list)
      .all<{ source_key: string; scope: string; en_text: string; vi_text: string; status?: string; source_file: string | null; note: string | null }>();
    let results;
    try {
      results = (await query(true)).results ?? [];
    } catch {
      results = (await query(false)).results ?? [];
    }
    const translations: Record<string, string> = {};
    const rows = results.map((r) => {
      translations[r.en_text] = r.vi_text;
      return {
        sourceKey: r.source_key, scope: r.scope, en: r.en_text, vi: r.vi_text,
        status: r.status === 'VERIFIED' ? 'VERIFIED' : 'AUTO',
        file: r.source_file ?? '', note: r.note ?? '',
      };
    });
    const stats = {
      total: rows.length,
      auto: rows.filter((r) => r.status === 'AUTO').length,
      verified: rows.filter((r) => r.status === 'VERIFIED').length,
      missingVi: rows.filter((r) => !r.vi || r.vi === r.en).length,
    };
    const effectiveVersion = version !== '1' ? version : `${rows.length}`;
    return json(
      { ok: true, scopes: list, version: effectiveVersion, config, stats, count: rows.length, translations, rows },
      200,
      { 'cache-control': 'public, max-age=300, stale-while-revalidate=3600' }
    );
  } catch {
    return json({ ...empty, version }, 200, { 'cache-control': 'public, max-age=60' });
  }
}

const UI_TRANSLATIONS_SHEET_ID = '1G9-faWEhH1j4M1sdiydYawqV6AoZndnis2lNNnSj_Cs';

function uiTranslationScopeOf(file: string): string {
  if (/admin/i.test(file)) return 'admin';
  if (/pricing|checkout/i.test(file)) return 'pricing';
  return 'public';
}

async function uiTranslationSourceKey(enText: string): Promise<string> {
  const slug = enText
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(enText));
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 10);
  return slug ? `${slug}-${hash}` : hash;
}

function base64urlEncode(data: string | Uint8Array): string {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  let binary = '';
  bytes.forEach((b) => { binary += String.fromCharCode(b); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

type GoogleTokenResult =
  | { ok: true; token: string }
  | { ok: false; reason: 'missing' | 'failed'; detail: string };

type GoogleSaCredentials =
  | { ok: true; email: string; pem: string; source: string }
  | { ok: false; reason: 'missing' | 'failed'; detail: string };

/**
 * Service Account credentials come from Pages secrets only — never from the
 * client. `jsonSecrets` (full SA JSON) are tried in order, then the
 * GOOGLE_SA_CLIENT_EMAIL / GOOGLE_SA_PRIVATE_KEY pair.
 */
function readGoogleSaCredentials(
  env: Env,
  jsonSecrets: Array<'GSC_SA_JSON' | 'GOOGLE_SHEETS_SA_JSON'>
): GoogleSaCredentials {
  for (const name of jsonSecrets) {
    const raw = env[name];
    if (typeof raw !== 'string' || !raw.trim()) continue;
    try {
      const parsed = JSON.parse(raw) as { client_email?: string; private_key?: string };
      if (parsed.client_email && parsed.private_key) {
        return { ok: true, email: parsed.client_email, pem: parsed.private_key.replace(/\\n/g, '\n'), source: name };
      }
    } catch {
      return { ok: false, reason: 'failed', detail: `${name} không phải JSON hợp lệ.` };
    }
  }
  const pairEmail = env.GOOGLE_SA_CLIENT_EMAIL;
  const pairPem = env.GOOGLE_SA_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (pairEmail && pairPem) return { ok: true, email: pairEmail, pem: pairPem, source: 'GOOGLE_SA_CLIENT_EMAIL' };
  return { ok: false, reason: 'missing', detail: `Chưa cấu hình secret ${jsonSecrets.join(' / ')} trên Pages.` };
}

async function googleSheetsAccessTokenDetailed(env: Env): Promise<GoogleTokenResult> {
  const creds = readGoogleSaCredentials(env, ['GOOGLE_SHEETS_SA_JSON']);
  if (!creds.ok) {
    return creds.reason === 'missing'
      ? { ok: false, reason: 'missing', detail: 'Chưa cấu hình secret GOOGLE_SHEETS_SA_JSON trên Pages.' }
      : creds;
  }
  return googleAccessTokenFor(creds.email, creds.pem, 'https://www.googleapis.com/auth/spreadsheets');
}

/** Exchange a Service Account JWT (RS256) for an access token on `scope`. */
async function googleAccessTokenFor(email: string, pem: string, scope: string): Promise<GoogleTokenResult> {
  try {
    const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey(
      'pkcs8',
      der,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${base64urlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${base64urlEncode(
      JSON.stringify({
        iss: email,
        scope,
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600,
      })
    )}`;
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
    const assertion = `${unsigned}.${base64urlEncode(new Uint8Array(signature))}`;
    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    });
    const body = (await resp.json().catch(() => ({}))) as { access_token?: string; error?: string; error_description?: string };
    if (!resp.ok || !body.access_token) {
      return {
        ok: false,
        reason: 'failed',
        detail: `Google token endpoint HTTP ${resp.status}${body.error_description ? `: ${body.error_description}` : body.error ? `: ${body.error}` : ''}`,
      };
    }
    return { ok: true, token: body.access_token };
  } catch (error) {
    return {
      ok: false,
      reason: 'failed',
      detail: `Ký JWT thất bại: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

export async function googleSheetsAccessToken(env: Env): Promise<string | null> {
  const result = await googleSheetsAccessTokenDetailed(env);
  return result.ok ? result.token : null;
}

// --- Google Search Console connection (Admin → Analytics) ---------------
// "Connected" is only ever reported after a real Search Console API call
// (sites.get) made with the server-side Service Account succeeds for the
// property. The client sends just the SA email + property URL; the private
// key never leaves Pages secrets.
const GSC_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
const GSC_SETTINGS_KEY = 'gsc_connection';
const GSC_SA_EMAIL_RE = /^[a-z0-9][a-z0-9-]{0,62}@[a-z0-9][a-z0-9-]{0,62}\.iam\.gserviceaccount\.com$/;
const GSC_FETCH_TIMEOUT_MS = 8000;

interface GscStoredConnection {
  serviceAccountEmail: string;
  propertyUrl: string;
  siteUrl: string;
  permissionLevel: string;
  verifiedAt: string;
}

type GscVerifyResult =
  | { ok: true; serviceAccountEmail: string; propertyUrl: string; siteUrl: string; permissionLevel: string }
  | { ok: false; status: number; code: string; vi: string; en: string };

function gscFail(status: number, code: string, vi: string, en: string): GscVerifyResult {
  return { ok: false, status, code, vi, en };
}

/** `https://shday.app` → `https://shday.app/`; `sc-domain:shday.app` kept as-is. */
function normalizeGscProperty(input: string): string | null {
  const s = input.trim();
  if (/^sc-domain:[a-z0-9.-]+\.[a-z]{2,}$/i.test(s)) return s.toLowerCase();
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.search || u.hash || u.username || u.password) return null;
    const path = u.pathname.endsWith('/') ? u.pathname : `${u.pathname}/`;
    return `${u.protocol}//${u.host.toLowerCase()}${path}`;
  } catch {
    return null;
  }
}

/** The other GSC property form for the same host (URL-prefix ↔ Domain property). */
function alternateGscProperty(property: string): string | null {
  if (property.startsWith('sc-domain:')) return `https://${property.slice('sc-domain:'.length)}/`;
  try {
    const u = new URL(property);
    return u.pathname === '/' ? `sc-domain:${u.hostname}` : null;
  } catch {
    return null;
  }
}

async function verifyGscConnection(env: Env, rawEmail: string, rawProperty: string): Promise<GscVerifyResult> {
  const saEmail = rawEmail.trim().toLowerCase();
  if (!GSC_SA_EMAIL_RE.test(saEmail)) {
    return gscFail(400, 'GSC_BAD_EMAIL',
      'Email Service Account không đúng định dạng. Email hợp lệ có dạng ten-sa@ten-project.iam.gserviceaccount.com.',
      'Invalid Service Account email. Expected name@project.iam.gserviceaccount.com.');
  }
  const property = normalizeGscProperty(rawProperty);
  if (!property) {
    return gscFail(400, 'GSC_BAD_PROPERTY',
      'URL thuộc tính GSC không hợp lệ. Hãy dùng dạng https://shday.app hoặc sc-domain:shday.app.',
      'Invalid GSC property URL. Use https://shday.app or sc-domain:shday.app.');
  }
  const creds = readGoogleSaCredentials(env, ['GSC_SA_JSON', 'GOOGLE_SHEETS_SA_JSON']);
  if (!creds.ok) {
    return creds.reason === 'missing'
      ? gscFail(503, 'GSC_NO_CREDENTIALS',
        'Server chưa có khóa Service Account. Cần đặt secret GSC_SA_JSON (JSON key của Service Account) trên Cloudflare Pages rồi deploy lại.',
        'The server has no Service Account key. Set the GSC_SA_JSON secret (the Service Account JSON key) on Cloudflare Pages and redeploy.')
      : gscFail(503, 'GSC_BAD_CREDENTIALS',
        `Khóa Service Account trên server bị lỗi: ${creds.detail}`,
        `The server Service Account key is malformed: ${creds.detail}`);
  }
  if (creds.email.toLowerCase() !== saEmail) {
    return gscFail(422, 'GSC_EMAIL_MISMATCH',
      `Email bạn nhập không khớp Service Account đang cấu hình trên server (${creds.email}). Hãy nhập đúng email này, hoặc thay secret trên server bằng khóa của Service Account bạn muốn dùng.`,
      `The email does not match the Service Account configured on the server (${creds.email}). Enter that email, or replace the server secret with the key of the Service Account you want.`);
  }
  const token = await googleAccessTokenFor(creds.email, creds.pem, GSC_SCOPE);
  if (!token.ok) {
    return gscFail(502, 'GSC_TOKEN_FAILED',
      `Google từ chối cấp quyền cho Service Account (khóa có thể đã bị xoá hoặc thu hồi). Chi tiết: ${token.detail}`,
      `Google refused to authorize the Service Account (the key may be deleted or revoked). Details: ${token.detail}`);
  }

  const candidates = [property, alternateGscProperty(property)].filter((c): c is string => Boolean(c));
  let lastFail: GscVerifyResult | null = null;
  for (const candidate of candidates) {
    let resp: Response;
    try {
      resp = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(candidate)}`, {
        headers: { authorization: `Bearer ${token.token}` },
        signal: AbortSignal.timeout(GSC_FETCH_TIMEOUT_MS),
      });
    } catch {
      return gscFail(504, 'GSC_TIMEOUT',
        'Google Search Console không phản hồi kịp. Vui lòng thử lại sau ít phút.',
        'Google Search Console did not respond in time. Please try again in a few minutes.');
    }
    const body = (await resp.json().catch(() => ({}))) as {
      siteUrl?: string;
      permissionLevel?: string;
      error?: { message?: string; status?: string; details?: Array<{ reason?: string }> };
    };
    if (resp.ok) {
      const level = body.permissionLevel || '';
      if (level && level !== 'siteUnverifiedUser') {
        return { ok: true, serviceAccountEmail: creds.email, propertyUrl: property, siteUrl: body.siteUrl || candidate, permissionLevel: level };
      }
      lastFail = gscFail(422, 'GSC_UNVERIFIED',
        `Service Account đã được thêm nhưng thuộc tính ${candidate} chưa được xác minh quyền sở hữu trong Google Search Console.`,
        `The Service Account was added, but property ${candidate} is not ownership-verified in Google Search Console.`);
      continue;
    }
    const message = body.error?.message || '';
    const reasons = (body.error?.details ?? []).map((d) => d.reason || '').join(' ');
    if (resp.status === 403 && /SERVICE_DISABLED|accessNotConfigured|has not been used|is disabled/i.test(`${reasons} ${message}`)) {
      const enableUrl = message.match(/https:\/\/console\.developers\.google\.com\/[^\s"]+/)?.[0]?.replace(/[.,)]+$/, '') ?? '';
      return gscFail(422, 'GSC_API_DISABLED',
        `Google Search Console API chưa được bật trong Google Cloud project của Service Account. Hãy bật "Google Search Console API"${enableUrl ? ` tại ${enableUrl}` : ''} rồi thử lại sau vài phút.`,
        `The Google Search Console API is not enabled in the Service Account's Google Cloud project. Enable "Google Search Console API"${enableUrl ? ` at ${enableUrl}` : ''} and retry in a few minutes.`);
    }
    if (resp.status === 403 || resp.status === 404) {
      lastFail = gscFail(422, 'GSC_NO_ACCESS',
        `Service Account ${creds.email} chưa có quyền truy cập thuộc tính ${property} trong Google Search Console. Vào GSC → Cài đặt → Người dùng và quyền → Thêm người dùng, dán email này với quyền "Bị hạn chế" hoặc "Đầy đủ".`,
        `Service Account ${creds.email} has no access to property ${property} in Google Search Console. Go to GSC → Settings → Users and permissions → Add user, paste this email with "Restricted" or "Full" permission.`);
      continue;
    }
    return gscFail(502, 'GSC_UPSTREAM',
      `Google Search Console trả lỗi HTTP ${resp.status}${message ? `: ${message}` : ''}.`,
      `Google Search Console returned HTTP ${resp.status}${message ? `: ${message}` : ''}.`);
  }
  return lastFail ?? gscFail(502, 'GSC_UPSTREAM', 'Không xác minh được thuộc tính GSC.', 'Could not verify the GSC property.');
}

async function readGscConnection(env: Env): Promise<GscStoredConnection | null> {
  if (!env.PINNOTE_DB) return null;
  try {
    const row = await env.PINNOTE_DB.prepare('SELECT value FROM ui_settings WHERE key = ?').bind(GSC_SETTINGS_KEY).first<{ value: string }>();
    if (!row?.value) return null;
    const parsed = JSON.parse(row.value) as Partial<GscStoredConnection>;
    if (!parsed.serviceAccountEmail || !parsed.propertyUrl) return null;
    return {
      serviceAccountEmail: parsed.serviceAccountEmail,
      propertyUrl: parsed.propertyUrl,
      siteUrl: parsed.siteUrl || parsed.propertyUrl,
      permissionLevel: parsed.permissionLevel || '',
      verifiedAt: parsed.verifiedAt || '',
    };
  } catch {
    return null;
  }
}

async function writeGscConnection(env: Env, record: GscStoredConnection): Promise<boolean> {
  if (!env.PINNOTE_DB) return false;
  try {
    await env.PINNOTE_DB.prepare(
      `INSERT INTO ui_settings (key, value, updated_at) VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    ).bind(GSC_SETTINGS_KEY, JSON.stringify(record)).run();
    return true;
  } catch {
    return false;
  }
}

function gscFailResponse(result: Extract<GscVerifyResult, { ok: false }>, lang: ApiLang): Response {
  return json({ ok: false, error: { code: result.code, message: lang === 'en' ? result.en : result.vi } }, result.status);
}

/**
 * POST /api/admin/gsc/verify (Admin SSO) — body { serviceAccountEmail, propertyUrl }.
 * Real check: server SA key → OAuth token (webmasters.readonly) → Search
 * Console sites.get. Only a success is persisted (D1 ui_settings.gsc_connection).
 */
async function handleAdminGscVerify(request: Request, env: Env): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  const lang = requestLang(request);
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(await request.text()) as Record<string, unknown>;
  } catch {
    return err(400, 'BAD_JSON', 'Body không phải JSON hợp lệ.', 'Body is not valid JSON.', lang);
  }
  const email = typeof body.serviceAccountEmail === 'string' ? body.serviceAccountEmail.slice(0, 200) : '';
  const property = typeof body.propertyUrl === 'string' ? body.propertyUrl.slice(0, 200) : '';
  const result = await verifyGscConnection(env, email, property);
  if (!result.ok) return gscFailResponse(result, lang);
  const record: GscStoredConnection = {
    serviceAccountEmail: result.serviceAccountEmail,
    propertyUrl: result.propertyUrl,
    siteUrl: result.siteUrl,
    permissionLevel: result.permissionLevel,
    verifiedAt: new Date().toISOString(),
  };
  const persisted = await writeGscConnection(env, record);
  return json({ ok: true, data: { connected: true, persisted, ...record } });
}

/**
 * GET /api/admin/gsc/status (Admin SSO) — re-verifies the saved connection
 * live against the Search Console API, so a revoked key or removed user
 * drops back to "not connected" instead of showing a stale badge.
 */
async function handleAdminGscStatus(request: Request, env: Env): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  const lang = requestLang(request);
  const saved = await readGscConnection(env);
  if (!saved) {
    return json({ ok: true, data: { connected: false, serviceAccountEmail: '', propertyUrl: '', siteUrl: '', permissionLevel: '', verifiedAt: '' } });
  }
  const result = await verifyGscConnection(env, saved.serviceAccountEmail, saved.propertyUrl);
  if (!result.ok) {
    return json({
      ok: true,
      data: {
        connected: false,
        ...saved,
        error: { code: result.code, message: lang === 'en' ? result.en : result.vi },
      },
    });
  }
  const record: GscStoredConnection = {
    serviceAccountEmail: result.serviceAccountEmail,
    propertyUrl: result.propertyUrl,
    siteUrl: result.siteUrl,
    permissionLevel: result.permissionLevel,
    verifiedAt: new Date().toISOString(),
  };
  await writeGscConnection(env, record);
  return json({ ok: true, data: { connected: true, ...record } });
}

/**
 * POST /api/i18n/sync-from-sheet (Admin SSO): đọc Google Sheet
 * "Locale_Admin Zone" bằng Service Account (FORMATTED_VALUE — lấy chữ đã
 * dịch kể cả kết quả GOOGLETRANSLATE) rồi UPSERT vào D1 ui_translations.
 * Đây là đường (b) "Sync Now" ở /admin/i18n; đường (a) cron chạy cùng logic
 * qua GitHub Actions (scripts/sync-sheet-to-d1.mjs) vì Cloudflare Pages
 * không hỗ trợ scheduled handler.
 */
async function handleSyncUiTranslationsFromSheet(request: Request, env: Env): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.PINNOTE_DB) return json({ ok: false, error: 'D1 chưa cấu hình.' }, 503);
  let stage = 'lấy Google access token';
  try {
    const tokenResult = await googleSheetsAccessTokenDetailed(env);
    if (!tokenResult.ok) {
      const status = tokenResult.reason === 'missing' ? 503 : 502;
      return json({ ok: false, stage, error: tokenResult.detail }, status);
    }
    stage = 'đọc Google Sheet';
    const sheetResp = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${UI_TRANSLATIONS_SHEET_ID}/values/${encodeURIComponent('Sheet1!A2:F')}`,
      { headers: { authorization: `Bearer ${tokenResult.token}` } }
    );
    if (!sheetResp.ok) {
      const snippet = (await sheetResp.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200);
      return json(
        { ok: false, stage, error: `Đọc Sheet thất bại (HTTP ${sheetResp.status})${snippet ? `: ${snippet}` : ''}` },
        502
      );
    }
    const sheetBody = (await sheetResp.json().catch(() => ({}))) as { values?: string[][] };
    const rows = sheetBody.values ?? [];

    stage = 'chuẩn hoá dòng dịch';
    const statements: D1PreparedStatement[] = [];
    let skipped = 0;
    for (const cols of rows) {
      const file = (cols[1] ?? '').trim();
      const en = (cols[3] ?? '').trim();
      let vi = (cols[4] ?? '').trim();
      const note = (cols[5] ?? '').trim().slice(0, 500);
      if (!en || !vi || vi.startsWith('#')) { skipped++; continue; }
      if (vi.startsWith('giữ nguyên')) vi = en;
      const scope = uiTranslationScopeOf(file);
      const sourceKey = await uiTranslationSourceKey(en);
      const status = note.includes('VERIFIED') ? 'VERIFIED' : 'AUTO';
      statements.push(
        env.PINNOTE_DB.prepare(
          `INSERT INTO ui_translations (scope, source_key, en_text, vi_text, status, source_file, note)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(scope, source_key) DO UPDATE SET en_text = excluded.en_text, vi_text = excluded.vi_text, status = excluded.status, source_file = excluded.source_file, note = excluded.note, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`
        ).bind(scope, sourceKey, en, vi, status, file || null, note || null)
      );
      if (statements.length >= 100) {
        stage = 'ghi D1 theo lô (batch 100)';
        await runD1Statements(env.PINNOTE_DB, statements.splice(0, statements.length));
        stage = 'chuẩn hoá dòng dịch';
      }
    }
    stage = 'ghi D1 theo lô (batch 100)';
    await runD1Statements(env.PINNOTE_DB, statements);
    stage = 'bump version';
    const version = await bumpUiVersion(env);
    const updatedAt = new Date().toISOString();
    return json({
      ok: true,
      syncedCount: rows.length - skipped,
      upserted: rows.length - skipped,
      skipped,
      sheetRows: rows.length,
      version,
      updatedAt,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return json({ ok: false, stage, error: `Đồng bộ thất bại ở bước "${stage}": ${message}` }, 502);
  }
}

/**
 * Ghi nhiều statement D1 bằng batch() theo lô để KHÔNG chạm giới hạn
 * subrequest/CPU khi sync 700+ dòng trong một request (chạy .run() tuần tự
 * 712 lần là nguyên nhân sync treo/lỗi trên production). Kiểu
 * D1Database.batch chưa có trong workers-types của repo nên truy cập qua
 * giao diện hẹp tự khai báo; runtime không có batch thì fallback tuần tự.
 */
async function runD1Statements(db: D1Database, statements: D1PreparedStatement[]): Promise<void> {
  if (!statements.length) return;
  const batch = (db as unknown as { batch?: (stmts: D1PreparedStatement[]) => Promise<unknown> }).batch;
  if (typeof batch === 'function') {
    await batch.call(db, statements);
    return;
  }
  for (const stmt of statements) await stmt.run();
}

async function fetchUiSheetRows(env: Env): Promise<{ token: string; rows: string[][] } | null> {
  const token = await googleSheetsAccessToken(env).catch(() => null);
  if (!token) return null;
  const resp = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${UI_TRANSLATIONS_SHEET_ID}/values/${encodeURIComponent('Sheet1!A:F')}`,
    { headers: { authorization: `Bearer ${token}` } }
  );
  if (!resp.ok) return null;
  const body = (await resp.json().catch(() => ({}))) as { values?: string[][] };
  return { token, rows: body.values ?? [] };
}

/**
 * POST /api/admin/i18n/override (Admin SSO): sửa nhanh 1 dòng dịch.
 * Cập nhật D1 (status=VERIFIED) và ghi ngược ô tương ứng trên Google Sheet
 * (cột Vietnamese + Note=VERIFIED) khi cấu hình được Service Account.
 */
async function handleAdminI18nOverride(request: Request, env: Env): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.PINNOTE_DB) return json({ ok: false, error: 'D1 chưa cấu hình.' }, 503);
  let body: Record<string, unknown> = {};
  try { body = JSON.parse(await request.text()) as Record<string, unknown>; } catch {
    return json({ ok: false, error: 'Body không phải JSON.' }, 400);
  }
  const enText = typeof body.enText === 'string' ? body.enText.trim() : '';
  const viText = typeof body.viText === 'string' ? body.viText.trim() : '';
  const scope = typeof body.scope === 'string' && ['public', 'admin', 'pricing'].includes(body.scope) ? body.scope : null;
  if (!enText || !viText) return json({ ok: false, error: 'Thiếu enText hoặc viText.' }, 400);
  const found = (await env.PINNOTE_DB.prepare(
    `SELECT id, scope FROM ui_translations WHERE en_text = ?${scope ? ' AND scope = ?' : ''} ORDER BY id LIMIT 1`
  ).bind(...(scope ? [enText, scope] : [enText])).all<{ id: number; scope: string }>()).results?.[0];
  if (!found) return json({ ok: false, error: 'Không tìm thấy dòng dịch với enText đã cho.' }, 404);
  await env.PINNOTE_DB.prepare(
    `UPDATE ui_translations SET vi_text = ?, status = 'VERIFIED', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(viText, found.id).run();

  let sheetSynced = false;
  const sheet = await fetchUiSheetRows(env).catch(() => null);
  if (sheet) {
    const rowIndex = sheet.rows.findIndex((cols) => (cols[3] ?? '').trim() === enText);
    if (rowIndex >= 1) {
      const sheetRow = rowIndex + 1;
      const put = async (range: string, values: string[][]) => {
        await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${UI_TRANSLATIONS_SHEET_ID}/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
          {
            method: 'PUT',
            headers: { authorization: `Bearer ${sheet.token}`, 'content-type': 'application/json' },
            body: JSON.stringify({ values }),
          }
        );
      };
      await put(`Sheet1!E${sheetRow}`, [[viText]]);
      await put(`Sheet1!F${sheetRow}`, [['VERIFIED']]);
      sheetSynced = true;
    }
  }
  const version = await bumpUiVersion(env);
  return json({ ok: true, id: found.id, scope: found.scope, sheetSynced, version });
}

/** POST /api/admin/i18n/settings (Admin SSO): lưu cấu hình ngôn ngữ động. */
async function handleAdminI18nSettings(request: Request, env: Env): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.PINNOTE_DB) return json({ ok: false, error: 'D1 chưa cấu hình.' }, 503);
  let body: Record<string, unknown> = {};
  try { body = JSON.parse(await request.text()) as Record<string, unknown>; } catch {
    return json({ ok: false, error: 'Body không phải JSON.' }, 400);
  }
  const updates: Array<[string, string]> = [];
  if (body.defaultLang === 'en' || body.defaultLang === 'vi') updates.push(['public_default_lang', body.defaultLang]);
  if (typeof body.toggleEnabled === 'boolean') updates.push(['public_toggle_enabled', body.toggleEnabled ? '1' : '0']);
  if (body.adminMode === 'vi-force' || body.adminMode === 'follow') updates.push(['admin_lang_mode', body.adminMode]);
  if (!updates.length) return json({ ok: false, error: 'Không có trường cấu hình hợp lệ.' }, 400);
  for (const [key, value] of updates) {
    await env.PINNOTE_DB.prepare(
      `INSERT INTO ui_settings (key, value, updated_at) VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    ).bind(key, value).run();
  }
  const version = await bumpUiVersion(env);
  const { config } = await readUiSettings(env);
  return json({ ok: true, config, version });
}

/** POST /api/admin/i18n/clear-cache (Admin SSO): bump version để client/edge lấy dữ liệu mới. */
async function handleAdminI18nClearCache(request: Request, env: Env): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  const version = await bumpUiVersion(env);
  return json({ ok: true, version, message: 'Đã bump version — frontend tải lại /api/i18n sẽ nhận bản mới nhất.' });
}

async function handleTrackMonetization(request: Request, env: Env, ctx?: { waitUntil(promise: Promise<unknown>): void }): Promise<Response> {
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(await request.text()) as Record<string, unknown>;
  } catch {
    return new Response(null, { status: 204 });
  }
  const eventName = typeof body.eventName === 'string' ? body.eventName : '';
  if (!MONETIZATION_ALL_EVENTS.has(eventName)) return new Response(null, { status: 204 });

  // Optional identity: a verified Bearer token pins user_sub to the token
  // subject; `checkout_complete` from the client endpoint additionally
  // requires a verified ADMIN (the VietQR approval path sends the admin
  // token together with the buyer sub it approves).
  let verifiedSub: string | null = null;
  let verifiedAdmin = false;
  if (request.headers.get('Authorization')) {
    try {
      const who = await verifyIdentity(request, env);
      if (who) {
        verifiedSub = who.sub;
        verifiedAdmin = who.isAdmin;
      }
    } catch {
      // Unverified token: fall back to the sanitised payload ids below.
    }
  }
  if (eventName === 'trial_redeem') return new Response(null, { status: 204 });
  if (eventName === 'checkout_complete' && !verifiedAdmin) return new Response(null, { status: 204 });

  const gateRaw = typeof body.gate === 'string' ? body.gate : '';
  const providerRaw = typeof body.provider === 'string' ? body.provider : '';
  const ev: MonetizationEventRow = {
    eventName,
    userSub: verifiedSub ?? monetizationSafeId(body.userSub),
    anonId: monetizationSafeId(body.anonId),
    gate: MONETIZATION_GATES.has(gateRaw) ? gateRaw : null,
    planId: monetizationPlanId(body.planId),
    provider: MONETIZATION_PROVIDERS.has(providerRaw) ? providerRaw : null,
    route: typeof body.route === 'string' ? body.route.slice(0, 200) : null,
    metaJson: sanitiseMonetizationMeta(body.meta),
  };
  const insertPromise = insertMonetizationEvent(env, ev);
  if (ctx) ctx.waitUntil(insertPromise);
  else await insertPromise;
  return new Response(null, { status: 204 });
}

async function handleAdminMonetizationFunnel(request: Request, env: Env, url: URL): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.PINNOTE_DB) return noDb();
  const daysRaw = Number(url.searchParams.get('days') || '7');
  const days = daysRaw === 14 || daysRaw === 30 ? daysRaw : 7;
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const db = env.PINNOTE_DB;
  const uidExpr = 'COALESCE(user_sub, anon_id)';
  try {
    const totals = await db.prepare(
      `SELECT event_name, COUNT(*) AS n, COUNT(DISTINCT ${uidExpr}) AS users
       FROM monetization_events WHERE created_at >= ? GROUP BY event_name ORDER BY event_name`
    ).bind(since).all<{ event_name: string; n: number; users: number }>();
    const byGate = await db.prepare(
      `SELECT COALESCE(gate, '(none)') AS gate, event_name, COUNT(*) AS n
       FROM monetization_events WHERE created_at >= ? GROUP BY gate, event_name ORDER BY n DESC LIMIT 100`
    ).bind(since).all<{ gate: string; event_name: string; n: number }>();
    const byPlan = await db.prepare(
      `SELECT COALESCE(plan_id, '(none)') AS plan_id, event_name, COUNT(*) AS n
       FROM monetization_events WHERE created_at >= ? GROUP BY plan_id, event_name ORDER BY n DESC LIMIT 100`
    ).bind(since).all<{ plan_id: string; event_name: string; n: number }>();
    const byProvider = await db.prepare(
      `SELECT COALESCE(provider, '(none)') AS provider, event_name, COUNT(*) AS n
       FROM monetization_events WHERE created_at >= ? GROUP BY provider, event_name ORDER BY n DESC LIMIT 100`
    ).bind(since).all<{ provider: string; event_name: string; n: number }>();
    const daily = await db.prepare(
      `SELECT date(created_at) AS day, event_name, COUNT(*) AS n
       FROM monetization_events WHERE created_at >= ? GROUP BY day, event_name ORDER BY day, event_name`
    ).bind(since).all<{ day: string; event_name: string; n: number }>();
    // Trial cohort: redeemed users, how many later expired, how many later
    // paid (checkout_complete after their first trial_redeem). Join prefers
    // user_sub (same COALESCE uid) with anon_id fallback via the expression.
    const trialRow = await db.prepare(
      `WITH redeemed AS (
         SELECT ${uidExpr} AS uid, MIN(created_at) AS first_trial
         FROM monetization_events
         WHERE event_name = 'trial_redeem' AND created_at >= ? AND ${uidExpr} IS NOT NULL
         GROUP BY uid
       )
       SELECT
         (SELECT COUNT(*) FROM redeemed) AS redeemed_users,
         (SELECT COUNT(*) FROM redeemed r WHERE EXISTS (
           SELECT 1 FROM monetization_events e
           WHERE e.event_name = 'trial_expire' AND ${uidExpr} = r.uid)) AS expired_users,
         (SELECT COUNT(*) FROM redeemed r WHERE EXISTS (
           SELECT 1 FROM monetization_events e
           WHERE e.event_name = 'checkout_complete' AND ${uidExpr} = r.uid AND e.created_at >= r.first_trial)) AS converted_users`
    ).bind(since).first<{ redeemed_users: number; expired_users: number; converted_users: number }>();
    return json({
      ok: true,
      data: {
        days,
        since,
        totals: totals.results,
        byGate: byGate.results,
        byPlan: byPlan.results,
        byProvider: byProvider.results,
        daily: daily.results,
        trial: {
          redeemedUsers: trialRow?.redeemed_users ?? 0,
          expiredUsers: trialRow?.expired_users ?? 0,
          convertedUsers: trialRow?.converted_users ?? 0,
        },
      },
    });
  } catch {
    return err(500, 'MONETIZATION_FUNNEL_FAILED', 'Không đọc được dữ liệu phễu monetization.', 'Could not read monetization funnel data.');
  }
}
// ---------------------------------------------------------------------------
// Admin: Polar revenue & reconciliation — /api/admin/polar/revenue
// Auth: Admin SSO Bearer (401 unauthenticated, 403 non-admin).
// Sources are real only — no mock / placeholder numbers:
//   1. Polar API (POLAR_ACCESS_TOKEN, scopes orders:read + metrics:read):
//      /v1/metrics (dashboard-equivalent totals + periods) and /v1/orders
//      (transaction rows with IDs, statuses, amounts, product, checkout).
//   2. D1 pinnotedb.polar_payments: the webhook ledger — what actually granted
//      access. Reconciled against Polar by order_id, then checkout_id.
// Every section carries its own status/code, so a missing scope or an
// unreachable API is reported as unavailable instead of fabricated data.
// ---------------------------------------------------------------------------
const POLAR_REVENUE_MAX_DAYS = 92;
const POLAR_ORDERS_MAX_PAGES = 10; // ≤ 1,000 orders per window
const POLAR_REVENUE_INTERVALS = new Set(['day', 'week', 'month']);

interface PolarApiOrder {
  id: string;
  created_at: string;
  status: string;
  paid: boolean;
  subtotal_amount: number;
  discount_amount: number;
  net_amount: number;
  tax_amount: number;
  total_amount: number;
  refunded_amount: number;
  refunded_tax_amount: number;
  currency: string;
  billing_reason: string;
  platform_fee_amount?: number;
  platform_fee_currency?: string | null;
  invoice_number?: string | null;
  checkout_id?: string | null;
  subscription_id?: string | null;
  customer?: { email?: string | null; name?: string | null } | null;
  product?: { id?: string; name?: string | null; is_recurring?: boolean } | null;
  product_id?: string | null;
}

interface PolarApiMetricsPeriod {
  timestamp: string;
  orders?: number | null;
  revenue?: number | null;
  net_revenue?: number | null;
  cumulative_revenue?: number | null;
  net_cumulative_revenue?: number | null;
  average_order_value?: number | null;
  net_average_order_value?: number | null;
  checkouts?: number | null;
  succeeded_checkouts?: number | null;
  one_time_products?: number | null;
  one_time_products_revenue?: number | null;
  one_time_products_net_revenue?: number | null;
  new_subscriptions?: number | null;
  new_subscriptions_revenue?: number | null;
  new_subscriptions_net_revenue?: number | null;
  renewed_subscriptions?: number | null;
  renewed_subscriptions_revenue?: number | null;
  renewed_subscriptions_net_revenue?: number | null;
  canceled_subscriptions?: number | null;
  active_subscriptions?: number | null;
  monthly_recurring_revenue?: number | null;
}

type PolarFetchResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number | null; code: string };

function polarErrorCode(status: number): string {
  if (status === 401) return 'TOKEN_INVALID';
  if (status === 403) return 'SCOPE_MISSING';
  if (status === 404) return 'NOT_FOUND';
  if (status === 422) return 'BAD_REQUEST';
  if (status === 429) return 'RATE_LIMITED';
  return `HTTP_${status}`;
}

async function polarApiGet<T>(
  apiBase: string,
  token: string,
  apiPath: string,
  params: Record<string, string>,
): Promise<PolarFetchResult<T>> {
  const qs = new URLSearchParams(params).toString();
  try {
    const resp = await fetch(`${apiBase}${apiPath}${qs ? `?${qs}` : ''}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
    });
    if (!resp.ok) return { ok: false, status: resp.status, code: polarErrorCode(resp.status) };
    return { ok: true, data: (await resp.json()) as T };
  } catch {
    return { ok: false, status: null, code: 'NETWORK' };
  }
}

// Per-isolate organization cache keyed by API base + token hash-free prefix:
// the token itself never leaves this module.
let polarOrgCache: { key: string; id: string | null } | null = null;

async function polarResolveOrganizationId(apiBase: string, token: string): Promise<string | null> {
  const key = `${apiBase}|${token.slice(-8)}`;
  if (polarOrgCache?.key === key) return polarOrgCache.id;
  try {
    const resp = await fetch(`${apiBase}/v1/organizations/?limit=1`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
    });
    if (!resp.ok) return null;
    const body = (await resp.json()) as { items?: Array<{ id?: string }> };
    const id = body.items?.[0]?.id ?? null;
    polarOrgCache = { key, id };
    return id;
  } catch {
    return null;
  }
}

interface PolarRevenueLedgerRow {
  id: string;
  checkout_id: string | null;
  order_id: string | null;
  event_type: string;
  user_email: string;
  plan_id: string;
  plan_tier: string;
  amount_usd: number | null;
  currency: string | null;
  status: string;
  granted: number;
  created_at: string;
  updated_at: string;
  expires_at: string | null;
  revoked_at: string | null;
}

interface PolarRevenueIssue {
  code: string;
  severity: 'high' | 'medium' | 'low';
}

interface PolarRevenueReconRow {
  key: string;
  orderId: string | null;
  checkoutId: string | null;
  createdAt: string;
  polarStatus: string | null;
  ledgerStatus: string | null;
  granted: number | null;
  planId: string | null;
  productName: string | null;
  customerEmail: string | null;
  currency: string;
  totalCents: number | null;
  netCents: number | null;
  refundedCents: number | null;
  ledgerAmountUsd: number | null;
  billingReason: string | null;
  issues: PolarRevenueIssue[];
}

function polarLedgerStatusIssue(polarStatus: string, ledgerStatus: string): PolarRevenueIssue | null {
  if (polarStatus === 'paid') {
    if (ledgerStatus === 'paid') return null;
    if (ledgerStatus === 'pending') return { code: 'GRANT_MISSING', severity: 'high' };
    return { code: 'STATUS_MISMATCH', severity: 'high' };
  }
  if (polarStatus === 'partially_refunded' || polarStatus === 'refunded') {
    if (ledgerStatus === 'refunded' || ledgerStatus === 'revoked') return null;
    return { code: 'REFUND_NOT_APPLIED', severity: 'high' };
  }
  if (polarStatus === 'void') {
    return ledgerStatus === 'paid' ? { code: 'VOID_STILL_GRANTED', severity: 'high' } : null;
  }
  // pending / draft: a still-pending ledger row is consistent; a paid ledger
  // row without a completed Polar order is worth a manual look.
  return ledgerStatus === 'paid' ? { code: 'PAID_WITHOUT_POLAR_ORDER', severity: 'medium' } : null;
}

async function handleAdminPolarRevenue(request: Request, env: Env, url: URL): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.PINNOTE_DB) return noDb();
  const token = env.POLAR_ACCESS_TOKEN?.trim() ?? '';
  if (!token) {
    return err(503, 'POLAR_NOT_CONFIGURED',
      'Chưa cấu hình POLAR_ACCESS_TOKEN trên Pages secrets — không có nguồn dữ liệu doanh thu Polar.',
      'POLAR_ACCESS_TOKEN is not configured on Pages secrets — no Polar revenue source available.');
  }

  const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
  const todayGmt7 = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const to = isDate(url.searchParams.get('to') || '') ? String(url.searchParams.get('to')) : todayGmt7;
  const fromParam = url.searchParams.get('from') || '';
  const fromDefault = new Date(Date.parse(`${to}T00:00:00Z`) - 29 * 86400_000).toISOString().slice(0, 10);
  const from = isDate(fromParam) ? fromParam : fromDefault;
  const intervalParam = url.searchParams.get('interval') || 'day';
  const interval = POLAR_REVENUE_INTERVALS.has(intervalParam) ? intervalParam : 'day';
  const fromMs = Date.parse(`${from}T00:00:00Z`);
  const toMs = Date.parse(`${to}T00:00:00Z`);
  if (fromMs > toMs) {
    return err(400, 'INVALID_RANGE', 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.', 'Start date must be on or before the end date.');
  }
  const days = Math.round((toMs - fromMs) / 86400_000) + 1;
  if (days > POLAR_REVENUE_MAX_DAYS) {
    return err(400, 'RANGE_TOO_LARGE',
      `Khoảng thời gian tối đa ${POLAR_REVENUE_MAX_DAYS} ngày mỗi lần đối soát.`,
      `The reconciliation window is limited to ${POLAR_REVENUE_MAX_DAYS} days.`);
  }

  const apiBase = (env.POLAR_API_BASE_URL?.trim()
    || (env.POLAR_ENV?.trim().toLowerCase() === 'production' ? 'https://api.polar.sh' : 'https://sandbox-api.polar.sh')
  ).replace(/\/+$/, '');
  const organizationId = await polarResolveOrganizationId(apiBase, token);
  const orgParams: Record<string, string> = organizationId ? { organization_id: organizationId } : {};

  // Polar API reads run in parallel; each one fails independently.
  const [metricsRes, ordersRes] = await Promise.all([
    polarApiGet<{ periods?: PolarApiMetricsPeriod[]; totals?: PolarApiMetricsPeriod }>(apiBase, token, '/v1/metrics/', {
      start_date: from, end_date: to, timezone: 'Asia/Ho_Chi_Minh', interval, ...orgParams,
    }),
    (async (): Promise<{ pages: number; truncated: boolean; items: PolarApiOrder[] } & (
      | { ok: true; totalCount: number | null }
      | { ok: false; status: number | null; code: string }
    )> => {
      const items: PolarApiOrder[] = [];
      let pages = 0;
      let totalCount: number | null = null;
      for (let page = 1; page <= POLAR_ORDERS_MAX_PAGES; page++) {
        const res = await polarApiGet<{ items?: PolarApiOrder[]; pagination?: { total_count?: number; max_page?: number } }>(
          apiBase, token, '/v1/orders/', {
            limit: '100',
            page: String(page),
            sorting: '-created_at',
            created_after: `${from}T00:00:00.000Z`,
            created_before: `${to}T23:59:59.999Z`,
            ...orgParams,
          },
        );
        if (!res.ok) {
          if (page === 1) return { ok: false, status: res.status, code: res.code, pages, truncated: false, items };
          break;
        }
        pages = page;
        const rows = res.data.items ?? [];
        items.push(...rows);
        if (typeof res.data.pagination?.total_count === 'number') totalCount = res.data.pagination.total_count;
        const maxPage = res.data.pagination?.max_page ?? 0;
        if (rows.length === 0 || page >= maxPage) break;
      }
      return {
        ok: true,
        pages,
        truncated: Boolean(totalCount !== null && items.length < totalCount),
        items,
        totalCount,
      };
    })(),
  ]);

  let ledgerRows: PolarRevenueLedgerRow[] = [];
  let ledgerError: string | null = null;
  try {
    const res = await env.PINNOTE_DB.prepare(
      `SELECT id, checkout_id, order_id, event_type, user_email, plan_id, plan_tier, amount_usd, currency,
              status, granted, created_at, updated_at, expires_at, revoked_at
       FROM polar_payments
       WHERE created_at >= ? AND created_at <= ?
       ORDER BY created_at DESC
       LIMIT 5000`
    ).bind(`${from}T00:00:00.000Z`, `${to}T23:59:59.999Z`).all<PolarRevenueLedgerRow>();
    ledgerRows = res.results ?? [];
  } catch {
    ledgerError = 'QUERY_FAILED';
  }

  const orders = ordersRes.ok ? ordersRes.items : [];
  const normOrders = orders.map((o) => ({
    id: o.id,
    createdAt: o.created_at,
    status: o.status,
    paid: o.paid,
    currency: (o.currency || 'usd').toUpperCase(),
    customerEmail: o.customer?.email ?? null,
    customerName: o.customer?.name ?? null,
    productId: o.product?.id ?? o.product_id ?? null,
    productName: o.product?.name ?? null,
    planId: polarPlanFromProductId(env, o.product_id || o.product?.id || '') || null,
    billingReason: o.billing_reason ?? null,
    subtotalCents: o.subtotal_amount ?? null,
    discountCents: o.discount_amount ?? null,
    netCents: o.net_amount ?? null,
    taxCents: o.tax_amount ?? null,
    totalCents: o.total_amount ?? null,
    refundedCents: o.refunded_amount ?? null,
    platformFeeCents: typeof o.platform_fee_amount === 'number' ? o.platform_fee_amount : null,
    checkoutId: o.checkout_id ?? null,
    subscriptionId: o.subscription_id ?? null,
    invoiceNumber: o.invoice_number ?? null,
  }));

  // --- Reconciliation: Polar order ⇄ D1 webhook ledger -------------------
  const orderById = new Map(orders.map((o) => [o.id, o]));
  const orderByCheckout = new Map<string, PolarApiOrder>();
  for (const o of orders) if (o.checkout_id) orderByCheckout.set(o.checkout_id, o);
  const ledgerByOrder = new Map<string, PolarRevenueLedgerRow>();
  const ledgerByCheckout = new Map<string, PolarRevenueLedgerRow>();
  for (const row of ledgerRows) {
    if (row.order_id) ledgerByOrder.set(row.order_id, row);
    if (row.checkout_id) ledgerByCheckout.set(row.checkout_id, row);
  }
  const usedLedger = new Set<string>();
  const reconRows: PolarRevenueReconRow[] = [];
  const issueCodeCounts: Record<string, number> = {};

  const pushIssue = (row: PolarRevenueReconRow, issue: PolarRevenueIssue) => {
    row.issues.push(issue);
    issueCodeCounts[issue.code] = (issueCodeCounts[issue.code] ?? 0) + 1;
  };

  for (const o of orders) {
    const ledger = (o.id ? ledgerByOrder.get(o.id) : undefined)
      || (o.checkout_id ? ledgerByCheckout.get(o.checkout_id) : undefined);
    if (ledger) usedLedger.add(ledger.id);
    const row: PolarRevenueReconRow = {
      key: `order:${o.id}`,
      orderId: o.id,
      checkoutId: o.checkout_id ?? null,
      createdAt: o.created_at,
      polarStatus: o.status,
      ledgerStatus: ledger?.status ?? null,
      granted: ledger?.granted ?? null,
      planId: polarPlanFromProductId(env, o.product_id || o.product?.id || '') || ledger?.plan_id || null,
      productName: o.product?.name ?? null,
      customerEmail: o.customer?.email ?? ledger?.user_email ?? null,
      currency: (o.currency || 'usd').toUpperCase(),
      totalCents: o.total_amount ?? null,
      netCents: o.net_amount ?? null,
      refundedCents: o.refunded_amount ?? null,
      ledgerAmountUsd: ledger?.amount_usd ?? null,
      billingReason: o.billing_reason ?? null,
      issues: [],
    };
    if (!ledger) {
      if (o.status === 'paid' || o.status === 'partially_refunded' || o.status === 'refunded') {
        pushIssue(row, { code: 'MISSING_IN_LEDGER', severity: 'high' });
      }
    } else {
      const statusIssue = polarLedgerStatusIssue(o.status, ledger.status);
      if (statusIssue) pushIssue(row, statusIssue);
      if (
        row.currency === 'USD'
        && typeof o.total_amount === 'number'
        && typeof ledger.amount_usd === 'number'
        && Math.abs(ledger.amount_usd * 100 - o.total_amount) >= 1
      ) {
        pushIssue(row, { code: 'AMOUNT_MISMATCH', severity: 'medium' });
      }
    }
    reconRows.push(row);
  }

  for (const ledger of ledgerRows) {
    if (usedLedger.has(ledger.id)) continue;
    const row: PolarRevenueReconRow = {
      key: `ledger:${ledger.id}`,
      orderId: ledger.order_id,
      checkoutId: ledger.checkout_id,
      createdAt: ledger.created_at,
      polarStatus: null,
      ledgerStatus: ledger.status,
      granted: ledger.granted,
      planId: ledger.plan_id,
      productName: null,
      customerEmail: ledger.user_email || null,
      currency: (ledger.currency || 'USD').toUpperCase(),
      totalCents: null,
      netCents: null,
      refundedCents: null,
      ledgerAmountUsd: ledger.amount_usd,
      billingReason: null,
      issues: [],
    };
    if (ledger.status === 'paid' || ledger.granted === 1) {
      pushIssue(row, { code: 'MISSING_IN_POLAR', severity: 'high' });
    } else if (ledger.status === 'pending') {
      pushIssue(row, { code: 'ABANDONED_CHECKOUT', severity: 'low' });
    }
    reconRows.push(row);
  }

  reconRows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));

  const matchedCount = reconRows.filter((r) => r.polarStatus && r.ledgerStatus).length;
  const cleanCount = reconRows.filter((r) => r.issues.length === 0).length;
  const severityCounts = { high: 0, medium: 0, low: 0 };
  for (const r of reconRows) {
    const worst = r.issues.some((i) => i.severity === 'high') ? 'high'
      : r.issues.some((i) => i.severity === 'medium') ? 'medium'
        : r.issues.length > 0 ? 'low' : null;
    if (worst) severityCounts[worst]++;
  }

  // --- Aggregates ---------------------------------------------------------
  // Product breakdown from live Polar orders (window, includes tax in gross).
  const productMap = new Map<string, {
    planId: string | null; productName: string | null; orders: number; paidOrders: number;
    refundedOrders: number; grossCents: number; netCents: number; refundedCents: number;
  }>();
  for (const o of orders) {
    const planId = polarPlanFromProductId(env, o.product_id || o.product?.id || '') || null;
    const key = planId || o.product?.name || o.product_id || '(unknown)';
    const agg = productMap.get(key) ?? {
      planId, productName: o.product?.name ?? null, orders: 0, paidOrders: 0, refundedOrders: 0,
      grossCents: 0, netCents: 0, refundedCents: 0,
    };
    agg.orders++;
    if (o.status === 'paid') agg.paidOrders++;
    if (o.status === 'refunded' || o.status === 'partially_refunded') agg.refundedOrders++;
    if (o.status !== 'void' && o.status !== 'draft' && o.status !== 'pending') {
      agg.grossCents += o.total_amount ?? 0;
      agg.netCents += (o.net_amount ?? 0) - (o.refunded_amount ?? 0);
      agg.refundedCents += o.refunded_amount ?? 0;
    }
    productMap.set(key, agg);
  }
  const productBreakdown = [...productMap.entries()]
    .map(([key, v]) => ({ key, ...v }))
    .sort((a, b) => b.grossCents - a.grossCents);

  // Ledger breakdown by plan/status (D1 truth for what was granted).
  const ledgerMap = new Map<string, { planId: string; status: string; rows: number; granted: number; amountUsd: number }>();
  for (const row of ledgerRows) {
    const key = `${row.plan_id}|${row.status}`;
    const agg = ledgerMap.get(key) ?? { planId: row.plan_id, status: row.status, rows: 0, granted: 0, amountUsd: 0 };
    agg.rows++;
    agg.granted += row.granted ? 1 : 0;
    agg.amountUsd += typeof row.amount_usd === 'number' ? row.amount_usd : 0;
    ledgerMap.set(key, agg);
  }
  const ledgerBreakdown = [...ledgerMap.values()].sort((a, b) => b.rows - a.rows);

  const metricsPeriods = metricsRes.ok
    ? (metricsRes.data.periods ?? []).map((p) => ({
      timestamp: p.timestamp,
      orders: p.orders ?? null,
      revenue: p.revenue ?? null,
      netRevenue: p.net_revenue ?? null,
      averageOrderValue: p.average_order_value ?? null,
      netAverageOrderValue: p.net_average_order_value ?? null,
      checkouts: p.checkouts ?? null,
      succeededCheckouts: p.succeeded_checkouts ?? null,
      oneTimeProducts: p.one_time_products ?? null,
      oneTimeProductsRevenue: p.one_time_products_revenue ?? null,
      newSubscriptions: p.new_subscriptions ?? null,
      newSubscriptionsRevenue: p.new_subscriptions_revenue ?? null,
      renewedSubscriptions: p.renewed_subscriptions ?? null,
      renewedSubscriptionsRevenue: p.renewed_subscriptions_revenue ?? null,
      canceledSubscriptions: p.canceled_subscriptions ?? null,
      activeSubscriptions: p.active_subscriptions ?? null,
      monthlyRecurringRevenue: p.monthly_recurring_revenue ?? null,
    }))
    : null;
  const metricsTotals = metricsRes.ok && metricsRes.data.totals
    ? {
      orders: metricsRes.data.totals.orders ?? null,
      revenue: metricsRes.data.totals.revenue ?? null,
      netRevenue: metricsRes.data.totals.net_revenue ?? null,
      cumulativeRevenue: metricsRes.data.totals.cumulative_revenue ?? null,
      netCumulativeRevenue: metricsRes.data.totals.net_cumulative_revenue ?? null,
      averageOrderValue: metricsRes.data.totals.average_order_value ?? null,
      netAverageOrderValue: metricsRes.data.totals.net_average_order_value ?? null,
      checkouts: metricsRes.data.totals.checkouts ?? null,
      succeededCheckouts: metricsRes.data.totals.succeeded_checkouts ?? null,
      oneTimeProducts: metricsRes.data.totals.one_time_products ?? null,
      oneTimeProductsRevenue: metricsRes.data.totals.one_time_products_revenue ?? null,
      newSubscriptions: metricsRes.data.totals.new_subscriptions ?? null,
      newSubscriptionsRevenue: metricsRes.data.totals.new_subscriptions_revenue ?? null,
      renewedSubscriptions: metricsRes.data.totals.renewed_subscriptions ?? null,
      renewedSubscriptionsRevenue: metricsRes.data.totals.renewed_subscriptions_revenue ?? null,
      canceledSubscriptions: metricsRes.data.totals.canceled_subscriptions ?? null,
      activeSubscriptions: metricsRes.data.totals.active_subscriptions ?? null,
      monthlyRecurringRevenue: metricsRes.data.totals.monthly_recurring_revenue ?? null,
    }
    : null;

  const orderSum = {
    totalCents: normOrders.reduce((n, o) => n + (o.status !== 'void' && o.status !== 'draft' && o.status !== 'pending' ? (o.totalCents ?? 0) : 0), 0),
    netCents: normOrders.reduce((n, o) => n + (o.status !== 'void' && o.status !== 'draft' && o.status !== 'pending' ? (o.netCents ?? 0) - (o.refundedCents ?? 0) : 0), 0),
    refundedCents: normOrders.reduce((n, o) => n + (o.refundedCents ?? 0), 0),
    paidOrders: normOrders.filter((o) => o.status === 'paid').length,
    refundedOrders: normOrders.filter((o) => o.status === 'refunded' || o.status === 'partially_refunded').length,
  };

  return json({
    ok: true,
    data: {
      fetchedAt: new Date().toISOString(),
      window: { from, to, interval, days, timezone: 'Asia/Ho_Chi_Minh' },
      polar: {
        apiBase,
        organizationId,
        metrics: metricsRes.ok ? { ok: true, periods: metricsPeriods, totals: metricsTotals } : { ok: false, code: metricsRes.code },
        orders: ordersRes.ok
          ? { ok: true, pages: ordersRes.pages, truncated: ordersRes.truncated, totalCount: ordersRes.totalCount }
          : { ok: false, code: ordersRes.code },
      },
      orders: normOrders,
      orderSum,
      ledger: ledgerRows.map((r) => ({
        id: r.id,
        checkoutId: r.checkout_id,
        orderId: r.order_id,
        eventType: r.event_type,
        email: r.user_email,
        planId: r.plan_id,
        planTier: r.plan_tier,
        amountUsd: r.amount_usd,
        currency: r.currency,
        status: r.status,
        granted: r.granted,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        expiresAt: r.expires_at,
        revokedAt: r.revoked_at,
      })),
      ledgerError,
      reconciliation: {
        summary: {
          polarOrders: orders.length,
          ledgerRows: ledgerRows.length,
          matched: matchedCount,
          clean: cleanCount,
          diverged: reconRows.length - cleanCount,
          severity: severityCounts,
          issueCounts: issueCodeCounts,
        },
        rows: reconRows,
      },
      productBreakdown,
      ledgerBreakdown,
      limits: { maxDays: POLAR_REVENUE_MAX_DAYS, maxOrderPages: POLAR_ORDERS_MAX_PAGES },
    },
  });
}

interface PageviewRow { path: string; traffic_type: string; bot_name: string | null; visitor_hash: string; referrer: string; duration_ms: number | null; country: string; city: string; device_type: string; created_at: string }

// ---------------------------------------------------------------------------
// Internal Techblog (Admin-only engineering journal) — /api/admin/internal-techblog
// Auth: verified Admin Google SSO (Bearer Firebase ID token, same allowlist as
// /api/analytics/*) OR x-internal-token matching env INTERNAL_TECHBLOG_TOKEN
// (used by scripts/publish-internal-techblog.mjs). Unauthenticated → 401,
// authenticated non-admin → 403. Posts are NEVER served on any public route.
function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

type AdminGate = { author: string } | { denied: Response };

async function requireAdminOrPublishToken(request: Request, env: Env): Promise<AdminGate> {
  const token = (request.headers.get('x-internal-token') || '').trim();
  if (token && env.INTERNAL_TECHBLOG_TOKEN && timingSafeEqualStr(token, env.INTERNAL_TECHBLOG_TOKEN)) {
    return { author: 'internal-publish-script' };
  }
  const who = await verifyIdentity(request, env);
  if (!who) return { denied: needAuth() };
  if (!who.isAdmin) {
    return { denied: err(403, 'FORBIDDEN', 'Chỉ Admin mới truy cập được Internal Techblog.', 'Only admins can access the Internal Techblog.') };
  }
  return { author: who.email || who.sub };
}

interface InternalTechblogRow {
  id: number; slug: string; title: string; summary: string; content_md: string;
  terminal_log_excerpt: string | null; tags_json: string; prompt_id: string | null;
  commit_sha: string | null; author: string; created_at: string; updated_at: string;
}

function techblogRowToPost(row: InternalTechblogRow, withContent: boolean) {
  let tags: string[] = [];
  try { const parsed = JSON.parse(row.tags_json); if (Array.isArray(parsed)) tags = parsed.filter((t) => typeof t === 'string'); } catch { tags = []; }
  const post: Record<string, unknown> = {
    id: row.id, slug: row.slug, title: row.title, summary: row.summary, tags,
    promptId: row.prompt_id, commitSha: row.commit_sha, author: row.author,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
  if (withContent) {
    post.contentMd = row.content_md;
    post.terminalLogExcerpt = row.terminal_log_excerpt;
  }
  return post;
}

const TECHBLOG_MAX_CONTENT_CHARS = 500_000;

async function handleInternalTechblog(request: Request, env: Env, url: URL): Promise<Response> {
  const gate = await requireAdminOrPublishToken(request, env);
  if ('denied' in gate) return gate.denied;
  if (!env.PINNOTE_DB) return noDb();

  if (request.method === 'GET') {
    const slug = (url.searchParams.get('slug') || '').trim();
    if (slug) {
      const row = await env.PINNOTE_DB.prepare(
        `SELECT id, slug, title, summary, content_md, terminal_log_excerpt, tags_json, prompt_id, commit_sha, author, created_at, updated_at
         FROM internal_techblog_posts WHERE slug = ?`
      ).bind(slug).first<InternalTechblogRow>();
      if (!row) return err(404, 'POST_NOT_FOUND', 'Không tìm thấy bài viết nội bộ này.', 'Internal post not found.');
      return json({ ok: true, post: techblogRowToPost(row, true) });
    }
    const search = (url.searchParams.get('search') || '').trim().slice(0, 120);
    const tag = (url.searchParams.get('tag') || '').trim().slice(0, 60);
    const { results } = await env.PINNOTE_DB.prepare(
      `SELECT id, slug, title, summary, content_md, terminal_log_excerpt, tags_json, prompt_id, commit_sha, author, created_at, updated_at
       FROM internal_techblog_posts
       WHERE (? = '' OR title LIKE '%' || ? || '%' OR summary LIKE '%' || ? || '%' OR slug LIKE '%' || ? || '%' OR prompt_id LIKE '%' || ? || '%')
         AND (? = '' OR tags_json LIKE '%"' || ? || '"%')
       ORDER BY created_at DESC, id DESC LIMIT 100`
    ).bind(search, search, search, search, search, tag, tag).all<InternalTechblogRow>();
    const posts = (results ?? []).map((r) => techblogRowToPost(r, false));
    return json({ ok: true, posts, count: posts.length });
  }

  if (request.method === 'POST') {
    const raw = await request.text();
    if (raw.length > TECHBLOG_MAX_CONTENT_CHARS + 65536) {
      return err(413, 'POST_TOO_LARGE', 'Bài viết vượt quá 500KB nội dung.', 'Post exceeds 500KB of content.');
    }
    let body: Record<string, unknown>;
    try { body = JSON.parse(raw) as Record<string, unknown>; } catch { return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.'); }
    const slug = String(body.slug || '').trim().toLowerCase();
    const title = String(body.title || '').trim().slice(0, 300);
    const contentMd = String(body.contentMd || '');
    if (!/^[a-z0-9][a-z0-9-_]{1,120}$/.test(slug)) {
      return err(400, 'BAD_SLUG', 'Slug phải gồm chữ thường, số, dấu gạch nối/gạch dưới.', 'Slug must use lowercase letters, digits, hyphens/underscores.');
    }
    if (!title) return err(400, 'TITLE_REQUIRED', 'Thiếu tiêu đề bài viết.', 'Post title is required.');
    if (!contentMd.trim()) return err(400, 'CONTENT_REQUIRED', 'Thiếu nội dung Markdown.', 'Markdown content is required.');
    if (contentMd.length > TECHBLOG_MAX_CONTENT_CHARS) {
      return err(413, 'POST_TOO_LARGE', 'Bài viết vượt quá 500KB nội dung.', 'Post exceeds 500KB of content.');
    }
    const summary = String(body.summary || '').trim().slice(0, 1000);
    const terminalLogExcerpt = typeof body.terminalLogExcerpt === 'string' && body.terminalLogExcerpt.trim()
      ? body.terminalLogExcerpt.slice(0, 100_000)
      : null;
    const tags = (Array.isArray(body.tags) ? body.tags : [])
      .filter((t): t is string => typeof t === 'string')
      .map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 20);
    const promptIdRaw = String(body.promptId || '').trim().toUpperCase();
    const promptId = /^[A-Z]{2,}-\d+$/.test(promptIdRaw) ? promptIdRaw : null;
    const commitShaRaw = String(body.commitSha || '').trim().toLowerCase();
    const commitSha = /^[a-f0-9]{7,40}$/.test(commitShaRaw) ? commitShaRaw : null;
    const nowIso = new Date().toISOString();
    try {
      await env.PINNOTE_DB.prepare(
        `INSERT INTO internal_techblog_posts
           (slug, title, summary, content_md, terminal_log_excerpt, tags_json, prompt_id, commit_sha, author, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(slug) DO UPDATE SET
           title = excluded.title, summary = excluded.summary, content_md = excluded.content_md,
           terminal_log_excerpt = excluded.terminal_log_excerpt, tags_json = excluded.tags_json,
           prompt_id = excluded.prompt_id, commit_sha = excluded.commit_sha,
           author = excluded.author, updated_at = excluded.updated_at`
      ).bind(slug, title, summary, contentMd, terminalLogExcerpt, JSON.stringify(tags), promptId, commitSha, gate.author, nowIso, nowIso).run();
    } catch {
      return err(500, 'POST_SAVE_FAILED', 'Không ghi được bài techblog nội bộ.', 'Could not save the internal techblog post.');
    }
    return json({ ok: true, post: { slug, title, promptId, commitSha, author: gate.author, updatedAt: nowIso } });
  }

  return err(405, 'METHOD_NOT_ALLOWED', 'Phương thức này không được hỗ trợ.', 'Method not allowed.');
}

// ---------------------------------------------------------------------------
// Living architecture sitemap — Admin-only D1 snapshot + Manual Sync.
//
// One-time bootstrap: the FIRST authenticated admin GET persists the
// build-time snapshot with arch_init_scanned = 1 and never auto-scans again
// (subsequent GETs are a single SELECT). Manual Sync re-persists the current
// build snapshot with sync_source = MANUAL. No cron, no scheduled trigger,
// no request-time filesystem scanning — zero recurring CPU/IO.
// ---------------------------------------------------------------------------
const ARCHITECTURE_DDL =
  'CREATE TABLE IF NOT EXISTS system_architecture_sync (' +
  'id INTEGER PRIMARY KEY CHECK (id = 1), ' +
  'arch_init_scanned INTEGER NOT NULL DEFAULT 0, ' +
  'init_scanned_at TEXT, ' +
  'last_synced_at TEXT NOT NULL, ' +
  'sync_source TEXT NOT NULL, ' +
  'commit_sha TEXT NOT NULL, ' +
  'markdown_content TEXT NOT NULL)';
let architectureTableReady = false;

interface ArchitectureRow {
  arch_init_scanned: number;
  init_scanned_at: string | null;
  last_synced_at: string;
  sync_source: string;
  commit_sha: string;
  markdown_content: string;
}

async function ensureArchitectureTable(env: Env): Promise<void> {
  if (architectureTableReady || !env.PINNOTE_DB) return;
  await env.PINNOTE_DB.prepare(ARCHITECTURE_DDL).run();
  architectureTableReady = true;
}

function architecturePayload(row: ArchitectureRow) {
  return {
    archInitScanned: Number(row.arch_init_scanned) === 1,
    initScannedAt: row.init_scanned_at,
    lastSyncedAt: row.last_synced_at,
    syncSource: row.sync_source,
    commitSha: row.commit_sha,
    markdownContent: row.markdown_content,
  };
}

async function readArchitectureRow(env: Env): Promise<ArchitectureRow | null> {
  if (!env.PINNOTE_DB) return null;
  return await env.PINNOTE_DB.prepare(
    'SELECT arch_init_scanned, init_scanned_at, last_synced_at, sync_source, commit_sha, markdown_content ' +
    'FROM system_architecture_sync WHERE id = 1'
  ).first<ArchitectureRow>();
}

/** Persist the build snapshot. INIT_AUTO never overwrites an existing init time. */
async function persistArchitecture(env: Env, source: 'INIT_AUTO' | 'MANUAL'): Promise<ArchitectureRow | null> {
  if (!env.PINNOTE_DB) return null;
  await ensureArchitectureTable(env);
  const nowIso = new Date().toISOString();
  const commitSha = ARCHITECTURE_META.commitSha || 'unknown';
  if (source === 'INIT_AUTO') {
    await env.PINNOTE_DB.prepare(
      'INSERT INTO system_architecture_sync ' +
      '(id, arch_init_scanned, init_scanned_at, last_synced_at, sync_source, commit_sha, markdown_content) ' +
      'VALUES (1, 1, ?, ?, ?, ?, ?) ' +
      'ON CONFLICT(id) DO UPDATE SET ' +
      'arch_init_scanned = 1, ' +
      'init_scanned_at = COALESCE(system_architecture_sync.init_scanned_at, excluded.init_scanned_at), ' +
      'last_synced_at = excluded.last_synced_at, ' +
      'sync_source = excluded.sync_source, ' +
      'commit_sha = excluded.commit_sha, ' +
      'markdown_content = excluded.markdown_content'
    ).bind(nowIso, nowIso, source, commitSha, ARCHITECTURE_MARKDOWN).run();
  } else {
    await env.PINNOTE_DB.prepare(
      'INSERT INTO system_architecture_sync ' +
      '(id, arch_init_scanned, init_scanned_at, last_synced_at, sync_source, commit_sha, markdown_content) ' +
      'VALUES (1, 1, ?, ?, ?, ?, ?) ' +
      'ON CONFLICT(id) DO UPDATE SET ' +
      'arch_init_scanned = 1, ' +
      'last_synced_at = excluded.last_synced_at, ' +
      'sync_source = excluded.sync_source, ' +
      'commit_sha = excluded.commit_sha, ' +
      'markdown_content = excluded.markdown_content'
    ).bind(nowIso, nowIso, source, commitSha, ARCHITECTURE_MARKDOWN).run();
  }
  return await readArchitectureRow(env);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/**
 * Optional GitHub write-back (only when ARCH_SYNC_GITHUB_TOKEN is configured).
 * Uses the contents API on the deploy branch; [skip ci] prevents a deploy loop.
 */
async function pushArchitectureToGitHub(env: Env): Promise<{ synced: boolean; reason?: string }> {
  const token = env.ARCH_SYNC_GITHUB_TOKEN?.trim();
  if (!token) return { synced: false, reason: 'PAT_NOT_CONFIGURED' };
  const repo = (env.ARCH_SYNC_GITHUB_REPO || 'duykhang68/pinnote').trim();
  const branch = (env.ARCH_SYNC_GITHUB_BRANCH || 'main').trim();
  const api = `https://api.github.com/repos/${repo}/contents/architecture.md`;
  const headers = {
    authorization: `Bearer ${token}`,
    accept: 'application/vnd.github+json',
    'content-type': 'application/json',
    'user-agent': 'pinnote-arch-sync',
  };
  try {
    let sha: string | undefined;
    const head = await fetch(`${api}?ref=${encodeURIComponent(branch)}`, { headers });
    if (head.ok) {
      const data = (await head.json()) as { sha?: string };
      sha = data.sha;
    } else if (head.status !== 404) {
      return { synced: false, reason: `GITHUB_${head.status}` };
    }
    const put = await fetch(api, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: `docs(architecture): manual sync ${ARCHITECTURE_META.commitSha} [skip ci]`,
        content: bytesToBase64(new TextEncoder().encode(ARCHITECTURE_MARKDOWN)),
        branch,
        ...(sha ? { sha } : {}),
      }),
    });
    if (!put.ok) return { synced: false, reason: `GITHUB_${put.status}` };
    return { synced: true };
  } catch {
    return { synced: false, reason: 'GITHUB_REQUEST_FAILED' };
  }
}

async function handleArchitecture(request: Request, env: Env): Promise<Response> {
  const lang = requestLang(request);
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth(lang);
  if (!who.isAdmin) {
    return err(403, 'ARCHITECTURE_FORBIDDEN', 'Tài khoản này không có quyền xem sitemap kiến trúc.', 'This account cannot view the architecture sitemap.', lang);
  }
  if (!env.PINNOTE_DB) return noDb(lang);
  try {
    await ensureArchitectureTable(env);
    if (request.method === 'GET') {
      let row = await readArchitectureRow(env);
      if (!row || Number(row.arch_init_scanned) !== 1) {
        // Strict one-time bootstrap: runs only while the persistent flag is
        // unset. Once arch_init_scanned = 1 this branch never executes again.
        row = await persistArchitecture(env, 'INIT_AUTO');
      }
      if (!row) return err(500, 'ARCHITECTURE_UNAVAILABLE', 'Không đọc được sitemap kiến trúc.', 'Could not read the architecture sitemap.', lang);
      return json({ ok: true, data: architecturePayload(row) });
    }
    if (request.method === 'POST') {
      const row = await persistArchitecture(env, 'MANUAL');
      if (!row) return err(500, 'ARCHITECTURE_SYNC_FAILED', 'Không ghi được sitemap kiến trúc.', 'Could not persist the architecture sitemap.', lang);
      const github = await pushArchitectureToGitHub(env);
      return json({ ok: true, data: { ...architecturePayload(row), github } });
    }
    return err(405, 'METHOD_NOT_ALLOWED', 'Phương thức này không được hỗ trợ.', 'Method not allowed.', lang);
  } catch {
    return err(500, 'ARCHITECTURE_ERROR', 'Lỗi đồng bộ sitemap kiến trúc.', 'Architecture sync error.', lang);
  }
}

// ---------------------------------------------------------------------------
// Silent role hydration — GET /api/auth/me
// Authoritative identity + role payload for the frontend global role store.
// Identity/admin come from the verified Firebase token (same allowlist as
// every other route); `pro` comes from granted Polar payments in D1.
// Unauthenticated → 401. This endpoint never grants access by itself — every
// protected route still enforces its own 401/403 checks independently.
async function handleAuthMe(request: Request, env: Env): Promise<Response> {
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth(requestLang(request));
  const isAdmin = who.isAdmin;
  // PRM-153: server-side D1 entitlement (paid Polar row still valid, or a
  // live Retention Pro trial). Email fallback requires a verified email.
  let entitlement: EntitlementInfo = isAdmin
    ? { isPro: true, planId: null, planTier: 'admin', source: 'admin', expiresAt: null }
    : { isPro: false, planId: null, planTier: null, source: 'free', expiresAt: null };
  // Fail-closed: a D1 error degrades to free, never pro.
  if (env.PINNOTE_DB && !isAdmin) {
    entitlement = await resolveEntitlement(env.PINNOTE_DB, who)
      .catch((): EntitlementInfo => ({ isPro: false, planId: null, planTier: null, source: 'free', expiresAt: null }));
  }
  const isPro = entitlement.isPro;
  const role = isAdmin ? 'admin' : isPro ? 'pro' : 'free';
  const zones = isAdmin
    ? ['internal-techblog', 'admin', 'pro-features']
    : isPro ? ['pro-features'] : [];
  return json({
    ok: true,
    authenticated: true,
    user: { id: who.sub, email: who.email, name: who.name || who.email.split('@')[0] || '' },
    role,
    entitlement,
    permissions: { isAdmin, isPro: isPro || isAdmin, zones },
    verifiedAt: Date.now(),
  });
}

async function handleAnalyticsRoutes(request: Request, env: Env, url: URL): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.PINNOTE_DB) return noDb();
  const since = windowSince(url.searchParams.get('window') || '30d');
  const { results } = await env.PINNOTE_DB.prepare(
    `SELECT path, traffic_type, bot_name, visitor_hash, referrer, duration_ms, country, city, device_type, created_at
     FROM route_pageviews WHERE (? = '' OR created_at >= ?) ORDER BY created_at DESC LIMIT 50000`
  ).bind(since, since).all<PageviewRow>();
  const rows = results ?? [];
  let human = 0, googlebot = 0, bots = 0;
  const byPath = new Map<string, { path: string; humanViews: number; googlebotHits: number; botHits: number; visitors: Set<string>; dwellSum: number; dwellCount: number; referrers: Map<string, number> }>();
  for (const r of rows) {
    if (r.traffic_type === 'human') human++; else if (r.traffic_type === 'googlebot') googlebot++; else bots++;
    let g = byPath.get(r.path);
    if (!g) { g = { path: r.path, humanViews: 0, googlebotHits: 0, botHits: 0, visitors: new Set(), dwellSum: 0, dwellCount: 0, referrers: new Map() }; byPath.set(r.path, g); }
    if (r.traffic_type === 'human') {
      g.humanViews++;
      if (r.visitor_hash) g.visitors.add(r.visitor_hash);
      if (typeof r.duration_ms === 'number' && r.duration_ms > 0) { g.dwellSum += r.duration_ms; g.dwellCount++; }
      if (r.referrer) g.referrers.set(r.referrer, (g.referrers.get(r.referrer) ?? 0) + 1);
    } else if (r.traffic_type === 'googlebot') g.googlebotHits++; else g.botHits++;
  }
  const routes = [...byPath.values()].map((g) => {
    let topReferrer = '';
    let topN = 0;
    for (const [ref, n] of g.referrers) if (n > topN) { topN = n; topReferrer = ref; }
    return {
      path: g.path, humanViews: g.humanViews, uniqueVisitors: g.visitors.size,
      googlebotHits: g.googlebotHits, botHits: g.botHits,
      avgDwellMs: g.dwellCount ? Math.round(g.dwellSum / g.dwellCount) : 0, topReferrer,
    };
  }).sort((a, b) => b.humanViews - a.humanViews || a.path.localeCompare(b.path));
  const total = rows.length;
  const mostCrawled = [...routes].sort((a, b) => b.googlebotHits - a.googlebotHits)[0] ?? null;
  return json({
    ok: true,
    data: {
      kpis: {
        totalVisits: total, humanVisitors: human, googlebotCrawls: googlebot, otherBots: bots,
        humanRatioPct: total ? Math.round((human / total) * 1000) / 10 : 0,
        activeRoutes: routes.length,
      },
      breakdown: { human, googlebot, bots },
      routes,
      mostVisitedRoute: routes.find((r) => r.humanViews > 0)?.path ?? null,
      mostCrawledRoute: mostCrawled && mostCrawled.googlebotHits > 0 ? mostCrawled.path : null,
      recentHits: rows.slice(0, 20).map((r) => ({
        path: r.path, trafficType: r.traffic_type, botName: r.bot_name,
        country: r.country, city: r.city, deviceType: r.device_type, createdAt: r.created_at,
      })),
    },
  });
}

async function handleAnalyticsBrand(request: Request, env: Env, url: URL): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.PINNOTE_DB) return noDb();
  const since = windowSince(url.searchParams.get('window') || '30d');
  const spot = url.searchParams.get('spot') || '';
  const route = url.searchParams.get('route') || '';
  const { results: adRows } = await env.PINNOTE_DB.prepare(
    `SELECT spot_id, campaign_name, route_path, event_type, traffic_type, visitor_hash, created_at
     FROM ad_spot_events WHERE (? = '' OR created_at >= ?) AND (? = '' OR spot_id = ?) AND (? = '' OR route_path = ?)
     ORDER BY created_at DESC LIMIT 50000`
  ).bind(since, since, spot, spot, route, route).all<Record<string, string>>();
  const events = adRows ?? [];
  const humanEvents = events.filter((e) => e.traffic_type === 'human');
  const impressions = humanEvents.filter((e) => e.event_type === 'impression').length;
  const clicks = humanEvents.filter((e) => e.event_type === 'click').length;
  const { results: demoRows } = await env.PINNOTE_DB.prepare(
    `SELECT age_group, gender, location_city, country, primary_device, preferred_lang, total_visits FROM user_demographics
     WHERE (? = '' OR last_seen_at >= ?)`
  ).bind(since, since).all<Record<string, string>>();
  const demos = demoRows ?? [];
  const pctBuckets = (pick: (r: Record<string, string>) => string, labels: Record<string, { vi: string; en: string }>) => {
    const counts = new Map<string, number>();
    for (const r of demos) { const k = pick(r) || '__unspecified__'; counts.set(k, (counts.get(k) ?? 0) + 1); }
    const total = Math.max(1, demos.length);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([key, count]) => ({
      key, labelVi: labels[key]?.vi ?? key, labelEn: labels[key]?.en ?? key,
      count, pct: Math.round((count / total) * 1000) / 10,
    }));
  };
  const { results: pvRows } = await env.PINNOTE_DB.prepare(
    `SELECT path, created_at, device_model, layout_mode, ip_hash FROM route_pageviews
     WHERE traffic_type = 'human' AND (? = '' OR created_at >= ?) AND (? = '' OR path = ?) LIMIT 50000`
  ).bind(since, since, route, route).all<{ path: string; created_at: string; device_model: string; layout_mode: string; ip_hash: string }>();
  const routeCounts = new Map<string, number>();
  const modelCounts = new Map<string, number>();
  const layoutCounts = new Map<string, number>();
  const ipSet = new Set<string>();
  const hourCounts = new Array<number>(24).fill(0);
  for (const r of pvRows ?? []) {
    routeCounts.set(r.path, (routeCounts.get(r.path) ?? 0) + 1);
    if (r.device_model) modelCounts.set(r.device_model, (modelCounts.get(r.device_model) ?? 0) + 1);
    if (r.layout_mode) layoutCounts.set(r.layout_mode, (layoutCounts.get(r.layout_mode) ?? 0) + 1);
    if (r.ip_hash) ipSet.add(r.ip_hash);
    const hour = new Date(new Date(r.created_at).getTime() + 7 * 3600000).getUTCHours();
    hourCounts[hour]++;
  }
  const pvTotal = Math.max(1, pvRows?.length ?? 0);
  const countBuckets = (m: Map<string, number>, labels: Record<string, { vi: string; en: string }>) =>
    [...m.entries()].sort((a, b) => b[1] - a[1]).map(([key, count]) => ({
      key, labelVi: labels[key]?.vi ?? key, labelEn: labels[key]?.en ?? key,
      count, pct: Math.round((count / pvTotal) * 1000) / 10,
    }));
  return json({
    ok: true,
    data: {
      ads: {
        humanImpressions: impressions, humanClicks: clicks,
        ctrPct: impressions ? Math.round((clicks / impressions) * 10000) / 100 : 0,
        uniqueHumanReach: new Set(humanEvents.map((e) => e.visitor_hash).filter(Boolean)).size,
        botEventsFiltered: events.length - humanEvents.length, totalEvents: events.length,
      },
      demographics: {
        totalUsers: demos.length, totalVisits: demos.reduce((s, r) => s + (Number(r.total_visits) || 0), 0),
        ageGroups: pctBuckets((r) => String(r.age_group || ''), {
          '18-24': { vi: '18–24', en: '18–24' }, '25-34': { vi: '25–34', en: '25–34' },
          '35-44': { vi: '35–44', en: '35–44' }, '45-54': { vi: '45–54', en: '45–54' }, '55+': { vi: '55+', en: '55+' },
          'under-18': { vi: 'Dưới 18', en: 'Under 18' }, 'Chưa cập nhật': { vi: 'Chưa cập nhật', en: 'Unspecified' },
        }),
        genders: pctBuckets((r) => String(r.gender || ''), {
          female: { vi: 'Nữ', en: 'Female' }, male: { vi: 'Nam', en: 'Male' },
          other: { vi: 'Khác', en: 'Other' }, 'prefer-not-to-say': { vi: 'Không muốn nêu', en: 'Prefer not to say' },
          'Chưa cập nhật': { vi: 'Chưa cập nhật', en: 'Unspecified' },
        }),
        locations: pctBuckets((r) => String(r.location_city || ''), {}),
        countries: pctBuckets((r) => String(r.country || ''), {}),
        devices: pctBuckets((r) => String(r.primary_device || ''), {
          mobile: { vi: 'Mobile', en: 'Mobile' }, desktop: { vi: 'Desktop', en: 'Desktop' }, tablet: { vi: 'Tablet', en: 'Tablet' },
        }),
      },
      topRoutes: [...routeCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([path, count]) => ({ path, count })),
      peakHours: hourCounts.map((count, hour) => ({ hour, count })),
      deviceModels: countBuckets(modelCounts, {
        iPhone: { vi: 'iPhone', en: 'iPhone' }, iPad: { vi: 'iPad', en: 'iPad' },
        Samsung: { vi: 'Samsung', en: 'Samsung' }, 'Google Pixel': { vi: 'Google Pixel', en: 'Google Pixel' },
        Xiaomi: { vi: 'Xiaomi', en: 'Xiaomi' }, Oppo: { vi: 'Oppo', en: 'Oppo' }, Vivo: { vi: 'Vivo', en: 'Vivo' },
        Huawei: { vi: 'Huawei', en: 'Huawei' }, 'Android (khác)': { vi: 'Android (khác)', en: 'Android (other)' },
        Mac: { vi: 'Mac', en: 'Mac' }, 'Windows PC': { vi: 'Windows PC', en: 'Windows PC' },
        Chromebook: { vi: 'Chromebook', en: 'Chromebook' }, Linux: { vi: 'Linux', en: 'Linux' },
      }),
      layouts: countBuckets(layoutCounts, {
        duo: { vi: 'iPhone Duo (2 màn hình)', en: 'iPhone Duo (dual-screen)' },
        single: { vi: 'Một màn hình (single)', en: 'Single-screen' },
        desktop: { vi: 'Desktop rộng', en: 'Desktop wide' },
      }),
      uniqueIps: ipSet.size,
    },
  });
}

// --- Demographics sync + Word-Break daily hints (50/day, +10 if complete) ---
const HINT_BASE_DAILY_LIMIT = 50;
const HINT_DEMOGRAPHICS_BONUS = 10;
function gmt7DayKey(now = new Date()): string {
  return new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10);
}
function demographicsComplete(row: { age_group?: string; gender?: string; location_city?: string } | null): boolean {
  if (!row) return false;
  const filled = (v?: string) => { const s = v?.trim() ?? ''; return s.length > 0 && s !== 'Chưa cập nhật'; };
  return filled(row.age_group) && filled(row.gender) && filled(row.location_city);
}
async function handleDemographicsSync(request: Request, env: Env): Promise<Response> {
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth();
  if (!env.PINNOTE_DB) return noDb();
  let body: { ageGroup?: string; gender?: string; location?: string; displayName?: string };
  try { body = JSON.parse(await request.text()) as typeof body; } catch { return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.'); }
  const nowIso = new Date().toISOString();
  const ageGroup = String(body.ageGroup || '').trim().slice(0, 32);
  const gender = String(body.gender || '').trim().slice(0, 32);
  const location = String(body.location || '').trim().slice(0, 120);
  const displayName = String(body.displayName || '').trim().slice(0, 120);
  try {
    await env.PINNOTE_DB.prepare(
      `INSERT INTO user_demographics (user_id, display_name, age_group, gender, location_city, country, primary_device, preferred_lang, total_visits, last_seen_at, updated_at)
       VALUES (?, ?, ?, ?, ?, '', '', '', 0, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         display_name = CASE WHEN excluded.display_name <> '' THEN excluded.display_name ELSE user_demographics.display_name END,
         age_group = CASE WHEN excluded.age_group <> '' THEN excluded.age_group ELSE user_demographics.age_group END,
         gender = CASE WHEN excluded.gender <> '' THEN excluded.gender ELSE user_demographics.gender END,
         location_city = CASE WHEN excluded.location_city <> '' THEN excluded.location_city ELSE user_demographics.location_city END,
         updated_at = excluded.updated_at`
    ).bind(who.sub, displayName, ageGroup || 'Chưa cập nhật', gender || 'Chưa cập nhật', location, nowIso, nowIso).run();
    const row = await env.PINNOTE_DB.prepare('SELECT display_name, age_group, gender, location_city, updated_at FROM user_demographics WHERE user_id = ?')
      .bind(who.sub).first<{ display_name: string; age_group: string; gender: string; location_city: string; updated_at: string }>();
    const complete = demographicsComplete(row);
    const cleanField = (v?: string) => { const s = (v ?? '').trim(); return s === 'Chưa cập nhật' ? '' : s; };
    return json({
      ok: true,
      data: {
        complete,
        bonusHints: complete ? HINT_DEMOGRAPHICS_BONUS : 0,
        dailyHintLimit: HINT_BASE_DAILY_LIMIT + (complete ? HINT_DEMOGRAPHICS_BONUS : 0),
        ageGroup: cleanField(row?.age_group),
        gender: cleanField(row?.gender),
        location: cleanField(row?.location_city),
        displayName: cleanField(row?.display_name),
      },
      updatedAt: row?.updated_at ?? nowIso,
    });
  } catch {
    return err(500, 'DEMOGRAPHICS_SAVE_FAILED', 'Không lưu được thông tin nhân khẩu học.', 'Could not save demographics.');
  }
}
async function handleDemographicsGet(request: Request, env: Env): Promise<Response> {
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth();
  if (!env.PINNOTE_DB) return noDb();
  const row = await env.PINNOTE_DB.prepare('SELECT display_name, age_group, gender, location_city, updated_at FROM user_demographics WHERE user_id = ?')
    .bind(who.sub).first<{ display_name: string; age_group: string; gender: string; location_city: string; updated_at: string }>().catch(() => null);
  const cleanField = (v?: string) => { const s = (v ?? '').trim(); return s === 'Chưa cập nhật' ? '' : s; };
  const complete = demographicsComplete(row);
  return json({
    ok: true,
    data: {
      complete,
      bonusHints: complete ? HINT_DEMOGRAPHICS_BONUS : 0,
      dailyHintLimit: HINT_BASE_DAILY_LIMIT + (complete ? HINT_DEMOGRAPHICS_BONUS : 0),
      ageGroup: cleanField(row?.age_group),
      gender: cleanField(row?.gender),
      location: cleanField(row?.location_city),
      displayName: cleanField(row?.display_name),
    },
    updatedAt: row?.updated_at ?? null,
  });
}
async function hintEntitlement(env: Env, sub: string): Promise<{ complete: boolean; limit: number; baseLimit: number; retentionHintPool: number }> {
  let complete = false;
  try {
    const row = await env.PINNOTE_DB!.prepare('SELECT age_group, gender, location_city FROM user_demographics WHERE user_id = ?')
      .bind(sub).first<{ age_group: string; gender: string; location_city: string }>();
    complete = demographicsComplete(row);
  } catch { /* treat as incomplete */ }
  let retentionHintPool = 0;
  try {
    const bal = await env.PINNOTE_DB!.prepare('SELECT bonus_hints FROM retention_balances WHERE user_id = ?')
      .bind(sub).first<{ bonus_hints: number }>();
    retentionHintPool = Math.max(0, bal?.bonus_hints ?? 0);
  } catch { /* no retention ledger yet */ }
  const baseLimit = HINT_BASE_DAILY_LIMIT + (complete ? HINT_DEMOGRAPHICS_BONUS : 0);
  return { complete, limit: baseLimit + retentionHintPool, baseLimit, retentionHintPool };
}
async function handleWordBreakHintStatus(request: Request, env: Env): Promise<Response> {
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth();
  if (!env.PINNOTE_DB) return noDb();
  const { complete, limit, retentionHintPool } = await hintEntitlement(env, who.sub);
  const day = gmt7DayKey();
  let used = 0;
  try {
    const row = await env.PINNOTE_DB.prepare('SELECT hint_count FROM word_break_hint_usage WHERE user_id = ? AND usage_date = ?')
      .bind(who.sub, day).first<{ hint_count: number }>();
    used = row?.hint_count ?? 0;
  } catch { /* ignore */ }
  return json({ ok: true, data: { used, limit, remaining: Math.max(0, limit - used), complete, bonusHints: complete ? HINT_DEMOGRAPHICS_BONUS : 0, retentionHintPool, day } });
}
async function handleWordBreakHintConsume(request: Request, env: Env): Promise<Response> {
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth();
  if (!env.PINNOTE_DB) return noDb();
  const { complete, limit, baseLimit } = await hintEntitlement(env, who.sub);
  const day = gmt7DayKey();
  const nowIso = new Date().toISOString();
  try {
    await env.PINNOTE_DB.prepare(
      `INSERT INTO word_break_hint_usage (user_id, usage_date, hint_count, bonus_applied, updated_at)
       VALUES (?, ?, 0, ?, ?) ON CONFLICT(user_id, usage_date) DO NOTHING`
    ).bind(who.sub, day, complete ? 1 : 0, nowIso).run();
    const row = await env.PINNOTE_DB.prepare('SELECT hint_count FROM word_break_hint_usage WHERE user_id = ? AND usage_date = ?')
      .bind(who.sub, day).first<{ hint_count: number }>();
    const used = row?.hint_count ?? 0;
    if (used >= limit) {
      return json({
        ok: true,
        data: { allowed: false, used, limit, remaining: 0, complete, bonusHints: complete ? HINT_DEMOGRAPHICS_BONUS : 0, day },
      });
    }
    await env.PINNOTE_DB.prepare(
      `UPDATE word_break_hint_usage SET hint_count = hint_count + 1, bonus_applied = ?, updated_at = ?
       WHERE user_id = ? AND usage_date = ?`
    ).bind(complete ? 1 : 0, nowIso, who.sub, day).run();
    // Hints beyond the daily base+demographics limit spend the retention pool.
    if (used >= baseLimit) {
      await env.PINNOTE_DB.prepare(
        'UPDATE retention_balances SET bonus_hints = bonus_hints - 1, updated_at = ? WHERE user_id = ? AND bonus_hints > 0'
      ).bind(nowIso, who.sub).run();
    }
    return json({
      ok: true,
      data: { allowed: true, used: used + 1, limit, remaining: Math.max(0, limit - used - 1), complete, bonusHints: complete ? HINT_DEMOGRAPHICS_BONUS : 0, day },
    });
  } catch {
    return err(500, 'HINT_CONSUME_FAILED', 'Không ghi được lượt hint.', 'Could not record hint usage.');
  }
}

// --- Retention Time ledger + exchange (PRM-147) ---
// Seconds are client-reported active-play deltas, hard-capped server-side:
// a sync may credit at most the wall-clock elapsed since the previous sync
// (+30s grace, ≤120s per request), and syncs <5s apart credit nothing —
// so inflating `deltaSeconds` cannot mint redeemable time.
interface RetentionBalanceRow {
  total_seconds: number; available_seconds: number; redeemed_seconds: number;
  bonus_hints: number; pro_trial_until: string | null; last_sync_at: string | null;
}
async function ensureRetentionBalance(env: Env, who: Identity): Promise<void> {
  const nowIso = new Date().toISOString();
  await env.PINNOTE_DB!.prepare(
    `INSERT INTO retention_balances (user_id, email, created_at, updated_at)
     VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO NOTHING`
  ).bind(who.sub, who.email, nowIso, nowIso).run();
}
async function retentionPayload(env: Env, sub: string) {
  const bal = await env.PINNOTE_DB!.prepare(
    'SELECT total_seconds, available_seconds, redeemed_seconds, bonus_hints, pro_trial_until, last_sync_at FROM retention_balances WHERE user_id = ?'
  ).bind(sub).first<RetentionBalanceRow>();
  const tiers = await env.PINNOTE_DB!.prepare(
    'SELECT id, cost_seconds, reward_key, reward_value, title_vi, title_en, description_vi, description_en FROM retention_exchange_tiers WHERE enabled = 1 ORDER BY sort_order ASC, cost_seconds ASC'
  ).all();
  const hist = await env.PINNOTE_DB!.prepare(
    'SELECT id, tier_id, cost_seconds, reward_key, reward_value, created_at FROM retention_redemptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20'
  ).bind(sub).all();
  return {
    totalSeconds: bal?.total_seconds ?? 0,
    availableSeconds: bal?.available_seconds ?? 0,
    redeemedSeconds: bal?.redeemed_seconds ?? 0,
    hintBonusPool: bal?.bonus_hints ?? 0,
    proTrialUntil: bal?.pro_trial_until ?? null,
    lastSyncAt: bal?.last_sync_at ?? null,
    tiers: (tiers.results ?? []).map((t) => {
      const r = t as unknown as Record<string, unknown>;
      return {
        id: String(r.id), costSeconds: Number(r.cost_seconds), rewardKey: String(r.reward_key),
        rewardValue: Number(r.reward_value), titleVi: String(r.title_vi), titleEn: String(r.title_en),
        descriptionVi: String(r.description_vi ?? ''), descriptionEn: String(r.description_en ?? ''),
      };
    }),
    history: (hist.results ?? []).map((h) => {
      const r = h as unknown as Record<string, unknown>;
      return {
        id: String(r.id), tierId: String(r.tier_id), costSeconds: Number(r.cost_seconds),
        rewardKey: String(r.reward_key), rewardValue: Number(r.reward_value), createdAt: String(r.created_at),
      };
    }),
  };
}
async function handleRetentionStatus(request: Request, env: Env): Promise<Response> {
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth();
  if (!env.PINNOTE_DB) return noDb();
  await ensureRetentionBalance(env, who);
  return json({ ok: true, data: await retentionPayload(env, who.sub) });
}
async function handleRetentionSync(request: Request, env: Env): Promise<Response> {
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth();
  if (!env.PINNOTE_DB) return noDb();
  let body: { deltaSeconds?: unknown };
  try { body = JSON.parse(await request.text()) as { deltaSeconds?: unknown }; }
  catch { return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.'); }
  const delta = Number(body.deltaSeconds);
  if (!Number.isFinite(delta) || delta < 0) return err(400, 'BAD_DELTA', 'Số giây đồng bộ không hợp lệ.', 'Invalid sync delta.');
  await ensureRetentionBalance(env, who);
  const now = new Date();
  const nowIso = now.toISOString();
  const bal = await env.PINNOTE_DB.prepare('SELECT last_sync_at FROM retention_balances WHERE user_id = ?')
    .bind(who.sub).first<{ last_sync_at: string | null }>();
  let applied = 0;
  if (delta > 0) {
    const lastMs = bal?.last_sync_at ? Date.parse(bal.last_sync_at) : NaN;
    const elapsedSec = Number.isFinite(lastMs) ? Math.max(0, Math.floor((now.getTime() - lastMs) / 1000)) : 300;
    if (elapsedSec >= 5) {
      const cap = Math.min(120, elapsedSec + 30);
      applied = Math.min(Math.floor(delta), cap);
    }
  }
  if (applied > 0) {
    await env.PINNOTE_DB.prepare(
      `UPDATE retention_balances SET total_seconds = total_seconds + ?, available_seconds = available_seconds + ?,
       last_sync_at = ?, updated_at = ? WHERE user_id = ?`
    ).bind(applied, applied, nowIso, nowIso, who.sub).run();
  } else if (delta === 0) {
    await env.PINNOTE_DB.prepare('UPDATE retention_balances SET last_sync_at = ?, updated_at = ? WHERE user_id = ?')
      .bind(nowIso, nowIso, who.sub).run();
  }
  const data = await retentionPayload(env, who.sub);
  return json({ ok: true, data: { ...data, creditedSeconds: applied } });
}
async function handleRetentionExchange(request: Request, env: Env): Promise<Response> {
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth();
  if (!env.PINNOTE_DB) return noDb();
  let body: { tierId?: unknown; idempotencyKey?: unknown };
  try { body = JSON.parse(await request.text()) as { tierId?: unknown; idempotencyKey?: unknown }; }
  catch { return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.'); }
  const tierId = String(body.tierId || '').trim().slice(0, 64);
  const idem = String(body.idempotencyKey || '').trim().slice(0, 96);
  if (!tierId || !idem) return err(400, 'BAD_REQUEST', 'Thiếu gói đổi hoặc khoá chống trùng.', 'Missing tier or idempotency key.');
  await ensureRetentionBalance(env, who);
  const existing = await env.PINNOTE_DB.prepare(
    'SELECT id FROM retention_redemptions WHERE user_id = ? AND idempotency_key = ?'
  ).bind(who.sub, idem).first<{ id: string }>();
  if (existing) {
    return json({ ok: true, data: { ...(await retentionPayload(env, who.sub)), duplicate: true } });
  }
  const tier = await env.PINNOTE_DB.prepare(
    'SELECT id, cost_seconds, reward_key, reward_value FROM retention_exchange_tiers WHERE id = ? AND enabled = 1'
  ).bind(tierId).first<{ id: string; cost_seconds: number; reward_key: string; reward_value: number }>();
  if (!tier) return err(404, 'TIER_NOT_FOUND', 'Không tìm thấy gói đổi này.', 'Exchange tier not found.');
  const cost = Math.floor(Number(tier.cost_seconds));
  const value = Math.floor(Number(tier.reward_value));
  if (!['hint_bonus', 'pro_trial_days'].includes(tier.reward_key) || cost <= 0 || value <= 0) {
    return err(400, 'TIER_INVALID', 'Gói đổi không hợp lệ.', 'Invalid exchange tier.');
  }
  const nowIso = new Date().toISOString();
  let grantSql: string;
  const grantBinds: unknown[] = [];
  if (tier.reward_key === 'hint_bonus') {
    grantSql = 'bonus_hints = bonus_hints + ?';
    grantBinds.push(value);
  } else {
    const bal = await env.PINNOTE_DB.prepare('SELECT pro_trial_until FROM retention_balances WHERE user_id = ?')
      .bind(who.sub).first<{ pro_trial_until: string | null }>();
    const baseMs = bal?.pro_trial_until && bal.pro_trial_until > nowIso ? Date.parse(bal.pro_trial_until) : Date.now();
    const untilIso = new Date(baseMs + value * 86400000).toISOString();
    grantSql = 'pro_trial_until = ?';
    grantBinds.push(untilIso);
  }
  // Atomic conditional spend: deducts + grants only when the balance covers it.
  const upd = await env.PINNOTE_DB.prepare(
    `UPDATE retention_balances SET available_seconds = available_seconds - ?, redeemed_seconds = redeemed_seconds + ?,
     ${grantSql}, updated_at = ? WHERE user_id = ? AND available_seconds >= ?`
  ).bind(cost, cost, ...grantBinds, nowIso, who.sub, cost).run() as { meta?: { changes?: number } };
  if (!upd?.meta || (upd.meta.changes ?? 0) < 1) {
    return err(409, 'INSUFFICIENT_BALANCE', 'Thời gian tích luỹ chưa đủ cho gói này.', 'Not enough accumulated retention time for this tier.');
  }
  const redemptionId = crypto.randomUUID();
  try {
    await env.PINNOTE_DB.prepare(
      'INSERT INTO retention_redemptions (id, user_id, tier_id, cost_seconds, reward_key, reward_value, idempotency_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(redemptionId, who.sub, tier.id, cost, tier.reward_key, value, idem, nowIso).run();
  } catch {
    // Idempotent duplicate won the race — refund the spend exactly once.
    await env.PINNOTE_DB.prepare(
      `UPDATE retention_balances SET available_seconds = available_seconds + ?, redeemed_seconds = redeemed_seconds - ?,
       bonus_hints = CASE WHEN ? = 'hint_bonus' THEN MAX(0, bonus_hints - ?) ELSE bonus_hints END, updated_at = ? WHERE user_id = ?`
    ).bind(cost, cost, tier.reward_key, tier.reward_key === 'hint_bonus' ? value : 0, nowIso, who.sub).run();
    return json({ ok: true, data: { ...(await retentionPayload(env, who.sub)), duplicate: true } });
  }
  if (tier.reward_key === 'pro_trial_days') {
    // Server-side truth for trial conversion: recorded at the exchange
    // endpoint (post-deduction), never from client payloads.
    await insertMonetizationEvent(env, {
      eventName: 'trial_redeem',
      userSub: who.sub,
      anonId: null,
      gate: null,
      planId: null,
      provider: 'retention',
      route: '/word-break/labubu',
      metaJson: sanitiseMonetizationMeta({ tier_days: value, tier_id: tier.id }),
    });
  }
  return json({ ok: true, data: { ...(await retentionPayload(env, who.sub)), duplicate: false, grantedTierId: tier.id } });
}

async function proxyToOrigin(request: Request, env: Env, url: URL): Promise<Response> {
  if (!env.ORIGIN_URL) {
    return err(404, 'ROUTE_NOT_FOUND', 'Không có API này.', 'No such API route.');
  }
  const originUrl = `${env.ORIGIN_URL.replace(/\/+$/, '')}${url.pathname}${url.search}`;
  const headers = new Headers(request.headers);
  headers.set('x-forwarded-host', url.host);
  headers.set('x-forwarded-proto', url.protocol.replace(':', ''));
  const init: RequestInit = { method: request.method, headers, redirect: 'manual' };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
    (init as { duplex?: string }).duplex = 'half';
  }
  try {
    const upstream = await fetch(originUrl, init);
    const h = new Headers(upstream.headers);
    h.set('x-pinnote-edge', 'cloudflare-worker');
    return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: h });
  } catch {
    return err(502, 'ORIGIN_UNREACHABLE',
      'Máy chủ API tạm thời không kết nối được — ghi chú vẫn lưu an toàn trên thiết bị này.',
      'API server is temporarily unreachable — your notes remain safely stored on this device.');
  }
}

export default {
  async fetch(request: Request, env: Env, ctx?: { waitUntil(promise: Promise<unknown>): void }): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/api/health') {
        let db = false;
        if (env.PINNOTE_DB) {
          try { await env.PINNOTE_DB.prepare('SELECT 1').first(); db = true; } catch { db = false; }
        }
        return json({ ok: db, d1: db, r2: Boolean(env.PINNOTE_MEDIA), service: 'pinnote-edge' });
      }
      if (url.pathname === '/api/v1/vkey/license' && request.method === 'POST') return await handleVKeyLicense(request, env);
      if (request.method === 'OPTIONS'
        && (url.pathname === '/api/auth/me' || url.pathname === '/api/admin/vkey-download-report')) {
        return vkeyPreflight(request);
      }
      if (url.pathname === '/api/admin/vkey-download-report' && request.method === 'GET') {
        const denied = await requireAdmin(request, env);
        if (denied) return withVKeyCors(denied, request);
        return withVKeyCors(await handleVKeyDownloadReport(request, env, url), request);
      }
      if (url.pathname === '/api/v1/payments/polar/status' && request.method === 'GET') return handlePolarStatus(env);
      if (url.pathname === '/api/v1/payments/polar/checkout' && request.method === 'POST') return await handlePolarCheckout(request, env);
      if (url.pathname === '/api/v1/academic/verify' && request.method === 'POST') return await handleAcademicVerify(request, env);
      if ((url.pathname === '/api/v1/payments/polar/webhook' || url.pathname === '/api/webhooks/polar') && request.method === 'POST') return await handlePolarWebhook(request, env);
      if (url.pathname === '/api/track' && request.method === 'POST') return await handleTrack(request, env);
      if (url.pathname === '/api/track/monetization' && request.method === 'POST') return await handleTrackMonetization(request, env, ctx);
      if (url.pathname === '/api/admin/monetization-funnel' && request.method === 'GET') return await handleAdminMonetizationFunnel(request, env, url);
      if (url.pathname === '/api/admin/polar/revenue' && request.method === 'GET') return await handleAdminPolarRevenue(request, env, url);
      if (url.pathname === '/api/admin/gsc/status' && request.method === 'GET') return await handleAdminGscStatus(request, env);
      if (url.pathname === '/api/admin/gsc/verify' && request.method === 'POST') return await handleAdminGscVerify(request, env);
      if (url.pathname === '/api/i18n/translations' && request.method === 'GET') return await handleUiTranslations(env, url);
      if (url.pathname === '/api/i18n/sync-from-sheet' && request.method === 'POST') return await handleSyncUiTranslationsFromSheet(request, env);
      if (url.pathname === '/api/i18n' && request.method === 'GET') return await handleUiTranslations(env, url);
      if (url.pathname === '/api/admin/i18n/sync' && request.method === 'POST') return await handleSyncUiTranslationsFromSheet(request, env);
      if (url.pathname === '/api/admin/i18n/override' && request.method === 'POST') return await handleAdminI18nOverride(request, env);
      if (url.pathname === '/api/admin/i18n/settings' && request.method === 'POST') return await handleAdminI18nSettings(request, env);
      if (url.pathname === '/api/admin/i18n/clear-cache' && request.method === 'POST') return await handleAdminI18nClearCache(request, env);
      if (url.pathname === '/api/auth/me' && request.method === 'GET') return withVKeyCors(await handleAuthMe(request, env), request);
      if (url.pathname === '/api/netlog/transactions' && request.method === 'GET') return await handleNetlogTransactions(request, env, url);
      if (url.pathname === '/api/netlog/transactions/category' && request.method === 'POST') return await handleNetlogCategory(request, env);
      if (url.pathname === '/api/netlog/stats-reset' && request.method === 'POST') return await handleStatsReset(request, env, 'netlog');
      if (url.pathname === '/api/finpocket/bootstrap' && request.method === 'GET') return await handleFinpocketBootstrap(request, env);
      if (url.pathname === '/api/finpocket/transactions' && request.method === 'POST') return await handleFinpocketCreateTransaction(request, env);
      if (url.pathname.startsWith('/api/finpocket/transactions/') && request.method === 'DELETE') return await handleFinpocketDeleteTransaction(request, env, url.pathname.slice('/api/finpocket/transactions/'.length));
      if (url.pathname === '/api/finpocket/budgets' && request.method === 'PUT') return await handleFinpocketBudget(request, env);
      if (url.pathname === '/api/finpocket/checklist' && request.method === 'PUT') return await handleFinpocketChecklist(request, env);
      if (url.pathname === '/api/finpocket/stats-reset' && request.method === 'POST') return await handleStatsReset(request, env, 'finpocket');
      if ((url.pathname === '/api/admin/architecture' || url.pathname === '/orangev2/api/architecture') && (request.method === 'GET' || request.method === 'POST')) return await handleArchitecture(request, env);
      if ((url.pathname === '/api/admin/architecture/sync' || url.pathname === '/orangev2/api/architecture/sync') && request.method === 'POST') return await handleArchitecture(request, env);
      if (url.pathname === '/api/admin/internal-techblog') return await handleInternalTechblog(request, env, url);
      if (url.pathname === '/api/analytics/routes' && request.method === 'GET') return await handleAnalyticsRoutes(request, env, url);
      if (url.pathname === '/api/analytics/brand' && request.method === 'GET') return await handleAnalyticsBrand(request, env, url);
      if (url.pathname === '/api/demographics' && request.method === 'POST') return await handleDemographicsSync(request, env);
      if (url.pathname === '/api/demographics' && request.method === 'GET') return await handleDemographicsGet(request, env);
      if (url.pathname === '/api/word-break/hint/status' && request.method === 'GET') return await handleWordBreakHintStatus(request, env);
      if (url.pathname === '/api/word-break/hint' && request.method === 'POST') return await handleWordBreakHintConsume(request, env);
      if (url.pathname === '/api/retention/status' && request.method === 'GET') return await handleRetentionStatus(request, env);
      if (url.pathname === '/api/retention/sync' && request.method === 'POST') return await handleRetentionSync(request, env);
      if (url.pathname === '/api/retention/exchange' && request.method === 'POST') return await handleRetentionExchange(request, env);
      if (url.pathname === '/api/v1/health' && request.method === 'GET') return json({ ok: true, mode: 'cloudflare-d1' });
      if (url.pathname === '/api/v1/sync/login' && request.method === 'POST') return await handleCloudSync(request, env, 'login');
      if (url.pathname === '/api/v1/sync/auto' && request.method === 'POST') return await handleCloudSync(request, env, 'auto');
      if (url.pathname === '/api/v1/sync/manual' && request.method === 'POST') return await handleCloudSync(request, env, 'manual');
      if (url.pathname === '/api/v1/vault') return await handleVault(request, env);
      if (url.pathname === '/api/v1/media' || url.pathname.startsWith('/api/v1/media/')) {
        return await handleMedia(request, env, url);
      }
      if (url.pathname.startsWith('/api/')) return await proxyToOrigin(request, env, url);
      return new Response('Not Found', { status: 404 });
    } catch (error) {
      if (error instanceof AuthRateLimitedError) {
        return json(
          {
            ok: false,
            error: {
              code: 'AUTH_RATE_LIMITED',
              message:
                requestLang(request) === 'en'
                  ? 'Too many failed authentication attempts. Try again in a few minutes.'
                  : 'Quá nhiều lần xác thực thất bại. Thử lại sau ít phút.',
            },
          },
          429,
          { 'retry-after': String(error.retryAfter) },
        );
      }
      return err(500, 'INTERNAL_ERROR', 'Lỗi máy chủ.', 'Server error.');
    }
  },
};
