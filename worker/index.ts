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
 *   GET    /api/v1/payments/polar/status   → Polar readiness (env-gated, no auth)
 *   POST   /api/v1/payments/polar/checkout → Polar hosted checkout (auth, binds Google sub/email)
 *   POST   /api/v1/payments/polar/webhook  → Polar webhook (Standard Webhooks HMAC, D1 grant)
 *   POST   /api/webhooks/polar             → alias of the webhook route above
 * Any other /api/* route: proxied to ORIGIN_URL when set (legacy Node backend),
 * otherwise a bilingual JSON 404.
 */
import firebaseConfig from '../firebase-applet-config.json';
import { getDailyLimitWindowState } from '../src/lib/promoCodes';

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
  PINNOTE_DB?: D1Database;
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
  POLAR_CHECKOUT_LINK_MONTHLY?: string;
  POLAR_CHECKOUT_LINK_YEARLY?: string;
  POLAR_CHECKOUT_LINK_PACK_3?: string;
  POLAR_CHECKOUT_LINK_STUDENT?: string;
  POLAR_CHECKOUT_LINK_LIFETIME?: string;
  POLAR_CHECKOUT_LINK_DAILY_LIMIT?: string;
}

const MAX_MEDIA_BYTES = 10 * 1024 * 1024;
const MAX_VAULT_BYTES = 2 * 1024 * 1024;
const ALLOWED_MEDIA = /^(image\/(png|jpe?g|gif|webp|avif|svg\+xml)|audio\/[\w.+-]+|video\/(mp4|webm|quicktime))$/;
const DEFAULT_ADMIN_EMAILS = ['tamsudev.com@gmail.com'];

interface Identity { sub: string; email: string; isAdmin: boolean }

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });
}

function err(status: number, code: string, vi: string, en: string): Response {
  return json({ ok: false, error: { code, message: `${vi} · ${en}` } }, status);
}

async function verifyIdentity(request: Request, env: Env): Promise<Identity | null> {
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (token.length < 40 || token.startsWith('pn_live_')) return null;
  const apiKey = (firebaseConfig as { apiKey?: string }).apiKey;
  if (!apiKey) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: token }) }
    );
    if (!resp.ok) return null;
    const payload = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; providerUserInfo?: Array<{ providerId?: string; rawId?: string; email?: string }> }>;
    };
    const user = payload.users?.[0];
    if (!user?.localId) return null;
    const g = user.providerUserInfo?.find((p) => p.providerId === 'google.com');
    const sub = String(g?.rawId || user.localId).trim();
    const email = String(g?.email || user.email || '').trim().toLowerCase();
    const admins = new Set([
      ...DEFAULT_ADMIN_EMAILS,
      ...String(env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    ]);
    return { sub, email, isAdmin: Boolean(user.emailVerified) && admins.has(email) };
  } catch {
    return null;
  }
}

const needAuth = () => err(401, 'AUTH_REQUIRED', 'Cần đăng nhập Google SSO.', 'Sign in with Google SSO.');
const noDb = () => err(503, 'DB_NOT_BOUND', 'Chưa gắn D1 pinnotedb.', 'D1 binding pinnotedb is not attached.');
const noR2 = () => err(503, 'R2_NOT_BOUND', 'Chưa gắn R2 pinnote-media.', 'R2 binding pinnote-media is not attached.');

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
    let body: { vault?: unknown; planTier?: string };
    try { body = JSON.parse(raw); } catch { return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.'); }
    if (body.vault === undefined) return err(400, 'VAULT_REQUIRED', 'Thiếu trường vault.', 'Missing "vault" field.');
    const now = new Date().toISOString();
    await env.PINNOTE_DB.prepare(
      `INSERT INTO account_vaults (google_sub, email, plan_tier, vault_json, version, updated_at)
       VALUES (?, ?, ?, ?, 1, ?)
       ON CONFLICT(google_sub) DO UPDATE SET
         email = excluded.email, vault_json = excluded.vault_json,
         version = account_vaults.version + 1, updated_at = excluded.updated_at`
    ).bind(who.sub, who.email, body.planTier === 'pro' ? 'pro' : 'free', JSON.stringify(body.vault), now).run();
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
type PolarPlanId = 'monthly' | 'yearly' | 'pack-3' | 'student' | 'lifetime' | 'daily-limit';
const POLAR_PLAN_IDS: PolarPlanId[] = ['monthly', 'yearly', 'pack-3', 'student', 'lifetime', 'daily-limit'];
const POLAR_PLAN_TIER: Record<PolarPlanId, string> = {
  monthly: 'Pro Monthly', yearly: 'Pro Yearly', 'pack-3': 'Pro Yearly', student: 'Pro Yearly', lifetime: 'Lifetime', 'daily-limit': 'Pro Monthly',
};
const POLAR_PLAN_AMOUNT: Record<PolarPlanId, number> = { monthly: 5, yearly: 48, 'pack-3': 60, student: 18, lifetime: 99, 'daily-limit': 1 };

function polarProductId(env: Env, planId: PolarPlanId): string {
  switch (planId) {
    case 'monthly': return env.POLAR_PRODUCT_PRO_MONTHLY?.trim() ?? '';
    case 'yearly': return env.POLAR_PRODUCT_PRO_YEARLY?.trim() ?? '';
    case 'pack-3': return env.POLAR_PRODUCT_PACK_3?.trim() || env.POLAR_PRODUCT_PRO_YEARLY?.trim() || '';
    case 'student': return env.POLAR_PRODUCT_STUDENT?.trim() ?? '';
    case 'lifetime': return env.POLAR_PRODUCT_LIFETIME?.trim() ?? '';
    case 'daily-limit': return env.POLAR_PRODUCT_DAILY_LIMIT?.trim() ?? '';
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
  return {
    enabled: Boolean(env.POLAR_ACCESS_TOKEN?.trim()) && anyProduct,
    env: env.POLAR_ENV?.trim().toLowerCase() === 'production' ? 'production' as const : 'sandbox' as const,
    products, checkoutLinks, missing,
  };
}
function handlePolarStatus(env: Env): Response {
  return json({ ok: true, data: polarReadiness(env) });
}

async function handlePolarCheckout(request: Request, env: Env): Promise<Response> {
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth();
  let body: { planId?: string };
  try { body = JSON.parse(await request.text()) as { planId?: string }; } catch { return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.'); }
  const planId = String(body.planId || '') as PolarPlanId;
  if (!POLAR_PLAN_IDS.includes(planId)) return err(400, 'INVALID_PLAN', 'Plan không hợp lệ.', 'Invalid plan.');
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
  let payload: { id?: string; url?: string } | null = null;
  try {
    const upstream = await fetch(`${apiBase}/v1/checkouts`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        products: [productId],
        success_url: `${appBase}/pricing?polar=success&checkout_id={CHECKOUT_ID}`,
        customer_email: who.email,
        external_customer_id: who.sub,
        metadata: { sub: who.sub, google_id: who.sub, user_id: who.sub, plan_id: planId, pricing_plan_id: planId },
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
  const signed = new TextEncoder().encode(`${webhookId}.${timestamp}.`);
  const signedBody = new Uint8Array(signed.length + rawBody.length);
  signedBody.set(signed);
  signedBody.set(new TextEncoder().encode(rawBody), signed.length);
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
    return err(400, 'INVALID_WEBHOOK_SIGNATURE', 'Chữ ký webhook không hợp lệ.', 'Invalid webhook signature.');
  }
  const webhookId = request.headers.get('webhook-id') || '';
  let event: { type?: string; data?: Record<string, unknown> };
  try { event = JSON.parse(rawBody) as { type?: string; data?: Record<string, unknown> }; }
  catch { return err(400, 'INVALID_WEBHOOK_BODY', 'Nội dung webhook không hợp lệ.', 'Invalid webhook body.'); }
  const eventType = String(event.type || '');
  const data = (event.data ?? {}) as Record<string, unknown>;
  const db = env.PINNOTE_DB;
  if (db && webhookId) {
    try {
      const seen = await db.prepare('SELECT event_id FROM processed_webhook_events WHERE event_id = ?').bind(webhookId).first();
      if (seen) return json({ ok: true, data: { received: true, duplicate: true } });
    } catch { /* table check best-effort */ }
  }
  const metadata = (data.metadata ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' && v ? v : '');
  const checkoutId = str(data.checkout_id) || (eventType.startsWith('checkout') ? str(data.id) : '');
  const orderId = eventType.startsWith('order') ? str(data.id) : '';
  const customerEmail = str(data.customer_email) || str((data.customer as Record<string, unknown> | undefined)?.email).toLowerCase();
  let pending: { google_sub: string; user_email: string; plan_id: string } | null = null;
  if (db && checkoutId) {
    try {
      pending = await db.prepare('SELECT google_sub, user_email, plan_id FROM polar_payments WHERE checkout_id = ? ORDER BY created_at DESC LIMIT 1').bind(checkoutId).first();
    } catch { /* ignore */ }
  }
  let sub = str(metadata.sub) || str(metadata.google_id) || str(metadata.user_id) || str(data.external_customer_id) || str(data.customer_external_id) || pending?.google_sub || '';
  if (!sub && db && customerEmail) {
    try {
      const byEmail = await db.prepare('SELECT google_sub FROM account_vaults WHERE lower(email) = ? LIMIT 1').bind(customerEmail).first<{ google_sub: string }>();
      sub = byEmail?.google_sub || '';
    } catch { /* ignore */ }
  }
  const productId = str(data.product_id) || (Array.isArray(data.products) && typeof data.products[0] === 'string' ? String(data.products[0]) : '');
  const planIdRaw = str(metadata.plan_id) || str(metadata.pricing_plan_id) || pending?.plan_id || polarPlanFromProductId(env, productId);
  const planId = (POLAR_PLAN_IDS.includes(planIdRaw as PolarPlanId) ? planIdRaw : '') as PolarPlanId | '';
  const isPaid = eventType === 'order.paid' || eventType === 'checkout.succeeded' || eventType === 'subscription.active'
    || (eventType === 'order.created' && data.status === 'paid')
    || (eventType === 'checkout.updated' && data.status === 'succeeded');
  const nowIso = new Date().toISOString();
  let granted = false;
  if (db && sub && planId && isPaid) {
    const amountRaw = data.total_amount ?? data.amount;
    const amountUsd = typeof amountRaw === 'number' && Number.isFinite(amountRaw) ? Math.round(amountRaw) / 100 : POLAR_PLAN_AMOUNT[planId];
    const email = customerEmail || pending?.user_email || '';
    try {
      await db.prepare(
        `INSERT INTO polar_payments (id, checkout_id, order_id, event_id, event_type, google_sub, user_email, plan_id, plan_tier, amount_usd, currency, status, granted, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'USD', 'paid', 1, ?, ?)
         ON CONFLICT(id) DO UPDATE SET order_id = excluded.order_id, event_id = excluded.event_id, event_type = excluded.event_type,
           status = 'paid', granted = 1, amount_usd = excluded.amount_usd, updated_at = excluded.updated_at`
      ).bind(orderId ? `polar-${orderId}` : pending ? `polar-${checkoutId}` : `polar-${webhookId}`, checkoutId || null, orderId || null, webhookId, eventType, sub, email, planId, POLAR_PLAN_TIER[planId], amountUsd, nowIso, nowIso).run();
      // Unlock Pro on the existing vault row (never clobbers vault_json; new subs pick the
      // grant up via polar_payments once they sync a vault).
      await db.prepare('UPDATE account_vaults SET plan_tier = ?, email = CASE WHEN ? <> \'\' THEN ? ELSE email END, updated_at = ? WHERE google_sub = ?')
        .bind('pro', email, email, nowIso, sub).run();
      granted = true;
    } catch { /* D1 write failure surfaces as granted=false; Polar retries the webhook */ }
  } else if (db && sub && planId && eventType === 'subscription.revoked') {
    try {
      await db.prepare("UPDATE polar_payments SET status = 'failed', granted = 0, updated_at = ? WHERE google_sub = ? AND plan_id = ? AND status = 'paid'")
        .bind(nowIso, sub, planId).run();
      const remaining = await db.prepare("SELECT COUNT(*) AS n FROM polar_payments WHERE google_sub = ? AND status = 'paid' AND granted = 1").bind(sub).first<{ n: number }>();
      if (!remaining?.n) {
        await db.prepare("UPDATE account_vaults SET plan_tier = 'free', updated_at = ? WHERE google_sub = ?").bind(nowIso, sub).run();
      }
    } catch { /* best-effort downgrade */ }
  }
  if (db && webhookId) {
    try {
      await db.prepare('INSERT INTO processed_webhook_events (event_id, event_type, received_at) VALUES (?, ?, ?) ON CONFLICT(event_id) DO NOTHING')
        .bind(webhookId, eventType, nowIso).run();
    } catch { /* ignore */ }
  }
  return json({ ok: true, data: { received: true, duplicate: false, granted } });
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
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/api/health') {
        let db = false;
        if (env.PINNOTE_DB) {
          try { await env.PINNOTE_DB.prepare('SELECT 1').first(); db = true; } catch { db = false; }
        }
        return json({ ok: db, d1: db, r2: Boolean(env.PINNOTE_MEDIA), service: 'pinnote-edge' });
      }
      if (url.pathname === '/api/v1/payments/polar/status' && request.method === 'GET') return handlePolarStatus(env);
      if (url.pathname === '/api/v1/payments/polar/checkout' && request.method === 'POST') return await handlePolarCheckout(request, env);
      if ((url.pathname === '/api/v1/payments/polar/webhook' || url.pathname === '/api/webhooks/polar') && request.method === 'POST') return await handlePolarWebhook(request, env);
      if (url.pathname === '/api/v1/vault') return await handleVault(request, env);
      if (url.pathname === '/api/v1/media' || url.pathname.startsWith('/api/v1/media/')) {
        return await handleMedia(request, env, url);
      }
      if (url.pathname.startsWith('/api/')) return await proxyToOrigin(request, env, url);
      return new Response('Not Found', { status: 404 });
    } catch {
      return err(500, 'INTERNAL_ERROR', 'Lỗi máy chủ.', 'Server error.');
    }
  },
};
