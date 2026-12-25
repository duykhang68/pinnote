/**
 * Super Prompt: API cho thuê prompt theo giờ (`/api/super-prompt/*`).
 *
 * - Quyền xem chỉ dựa vào `rental_sessions.expires_at` và giờ của server.
 * - Nội dung trả phí (`body`) chỉ rời server khi phiên thuê còn hạn.
 * - Gói bán lấy từ Polar: sản phẩm một lần có metadata `app = super-prompt`
 *   và `rental_hours = 1`. Không có gói thì không mở được thanh toán.
 * - Một lần trả tiền mở ĐÚNG MỘT prompt trong 1 giờ (`rental_sessions.prompt_id`). Lượt không rõ prompt thì
 *   không mở gì.
 * - Mỗi trình duyệt chỉ có một lượt thuê: đang thuê hoặc đang thanh toán thì không mở lượt mới,
 *   nên giờ không bao giờ cộng dồn. Hết giờ mới mua lại được.
 * - Phiên thuê gắn với cookie HttpOnly của trình duyệt đã bấm thanh toán, nên
 *   biết checkout_id thôi thì không nhận được quyền.
 *
 * Super Prompt hourly rental API. Access depends only on the server clock and
 * `rental_sessions`; paid text never leaves the server without a live rental.
 */
import { audit, blockedNow, reportViolations, visitorOf } from './superPromptDrm.ts';
import { accountApi, recordCheckout, userOf } from './superPromptAccount.ts';
import { refundApi } from './superPromptRefunds.ts';
import { trackToken } from './superPromptUsage.ts';

const PREFIX = '/api/super-prompt';
const COOKIE = 'sp_rental';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 90;
/** Thời lượng thuê cố định. Sản phẩm Polar ghi số giờ khác đều bị bỏ qua. */
const RENTAL_HOURS = 1;
const PREVIEW_LIMIT = 400;
/** Thanh toán bỏ dở quá 7 ngày thì thôi hỏi Polar. */
const PENDING_TTL = 60 * 60 * 24 * 7;
/** Trần tạo phiên thanh toán mỗi phút, tính chung mọi khách. */
const CHECKOUTS_PER_MINUTE = 30;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface Database {
  prepare(sql: string): Statement;
}

export interface SuperPromptEnv {
  PINNOTE_DB?: Database;
  POLAR_ACCESS_TOKEN?: string;
  POLAR_ORGANIZATION_ID?: string;
  POLAR_ENV?: string;
  POLAR_API_BASE_URL?: string;
  /** Cổng truyền vào từ firebase-applet-config.json; không phải bí mật. */
  FIREBASE_PROJECT_ID?: string;
}

export interface Plan {
  id: string;
  name: string;
  hours: number;
  amount: number;
  currency: string;
}

interface RentalRow {
  checkout_id: string;
  product_id: string;
  hours: number;
  status: string;
  created_at: number;
  started_at: number | null;
  expires_at: number | null;
  prompt_id?: string | null;
  title?: string | null;
}

export const nowSec = (): number => Math.floor(Date.now() / 1000);

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      'x-robots-tag': 'noindex',
      ...headers,
    },
  });
}

export const fail = (status: number, code: string): Response => json({ ok: false, error: code }, status);

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function sessionToken(request: Request): string | null {
  const match = new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(request.headers.get('cookie') ?? '');
  return match ? match[1] : null;
}

function newToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Gọi Polar và trả nguyên phản hồi; ném lỗi khi thiếu cấu hình hoặc mất mạng. */
export async function polarFetch(env: SuperPromptEnv, path: string, init: RequestInit = {}): Promise<Response> {
  const token = env.POLAR_ACCESS_TOKEN?.trim();
  if (!token) throw new Error('POLAR_NOT_CONFIGURED');
  const production = env.POLAR_ENV?.trim().toLowerCase() === 'production';
  const base = (env.POLAR_API_BASE_URL?.trim() || (production ? 'https://api.polar.sh' : 'https://sandbox-api.polar.sh')).replace(/\/+$/, '');
  return fetch(`${base}${path}`, {
    ...init,
    headers: { ...(init.headers as Record<string, string> | undefined), authorization: `Bearer ${token}`, accept: 'application/json', 'content-type': 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
}

/** Như trên, nhưng ném lỗi khi phản hồi không phải 2xx. */
export async function polar(env: SuperPromptEnv, path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const res = await polarFetch(env, path, init);
  if (!res.ok) throw new Error(`POLAR_HTTP_${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

/** Đọc một sản phẩm Polar thành gói giờ; null khi không phải gói của Super Prompt. */
export function planFromProduct(product: Record<string, unknown>): Plan | null {
  const metadata = (product.metadata ?? {}) as Record<string, unknown>;
  if (metadata.app !== 'super-prompt' || product.is_archived === true || product.is_recurring === true) return null;
  const hours = Number(metadata.rental_hours);
  if (hours !== RENTAL_HOURS) return null;
  const prices = (Array.isArray(product.prices) ? product.prices : []) as Array<Record<string, unknown>>;
  // Bán bằng VND khi sản phẩm có giá VND. Giá còn lại chỉ có vì Polar bắt buộc tiền mặc định của tổ chức.
  const fixed = prices.filter((item) => item.amount_type === 'fixed' && item.is_archived !== true);
  const price = fixed.find((item) => String(item.price_currency).toLowerCase() === 'vnd') ?? fixed[0];
  if (!price || typeof price.price_amount !== 'number' || typeof product.id !== 'string') return null;
  return { id: product.id, name: String(product.name ?? ''), hours, amount: price.price_amount, currency: String(price.price_currency ?? 'usd').toUpperCase() };
}

let planCache: { at: number; plans: Plan[] } | null = null;

export async function loadPlans(env: SuperPromptEnv): Promise<Plan[]> {
  if (planCache && Date.now() - planCache.at < 60_000) return planCache.plans;
  const query = new URLSearchParams({ is_archived: 'false', limit: '100', 'metadata[app]': 'super-prompt' });
  const data = await polar(env, `/v1/products/?${query}`);
  const items = (Array.isArray(data.items) ? data.items : []) as Array<Record<string, unknown>>;
  const plans = items
    .filter((item) => !env.POLAR_ORGANIZATION_ID || item.organization_id === env.POLAR_ORGANIZATION_ID)
    .map(planFromProduct)
    .filter((plan): plan is Plan => plan !== null)
    .sort((a, b) => a.hours - b.hours);
  planCache = { at: Date.now(), plans };
  return plans;
}

export interface Rate { vndPerUsd: number; at: number }
let rateCache: { at: number; rate: Rate } | null = null;

/** Tỷ giá trong ngày, chỉ để hiện số tương đương; tiền thu luôn là giá VND của Polar. Không có tỷ giá mới thì trả null, không đoán. */
export async function loadRate(): Promise<Rate | null> {
  if (rateCache && Date.now() - rateCache.at < 3 * 3_600_000) return rateCache.rate;
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(4000), cf: { cacheTtl: 10_800, cacheEverything: true } } as RequestInit);
    const data = (await res.json()) as { result?: unknown; time_last_update_unix?: unknown; rates?: { VND?: unknown } };
    const rate = { vndPerUsd: Number(data.rates?.VND), at: Number(data.time_last_update_unix) };
    if (!res.ok || data.result !== 'success' || !(rate.vndPerUsd > 1000) || !(nowSec() - rate.at < 3 * 86_400)) return null;
    rateCache = { at: Date.now(), rate };
    return rate;
  } catch {
    return null;
  }
}

async function catalog(env: SuperPromptEnv, db: Database): Promise<Response> {
  const [prompts, plans] = await Promise.all([
    db.prepare(
      `SELECT p.id, p.topic_id AS topic, t.name_en AS topicEn, t.name_vi AS topicVi, p.title, p.summary
       FROM prompts p JOIN prompt_topics t ON t.id = p.topic_id
       WHERE p.publish_status = 'approved' ORDER BY t.position, p.position LIMIT 1000`
    ).all<{ id: string; topic: string; topicEn: string; topicVi: string; title: string; summary: string }>(),
    loadPlans(env).catch((error: unknown) => {
      console.error('[super-prompt] plans', error instanceof Error ? error.message : 'error');
      return null;
    }),
  ]);
  // plans = null: Polar không trả lời, khác với [] là chưa mở bán.
  const rate = plans?.some((plan) => plan.currency === 'VND') ? await loadRate() : null;
  return json({ ok: true, prompts: prompts.results, plans, rate });
}

/** Giờ hết hạn của lượt đang thuê. Có promptId thì chỉ tính lượt của đúng prompt đó. */
async function expiry(db: Database, hash: string | null, promptId: string | null = null): Promise<number> {
  if (!hash) return 0;
  const row = await db.prepare("SELECT MAX(expires_at) AS until FROM rental_sessions WHERE session_hash = ?1 AND status = 'paid' AND (?2 IS NULL OR prompt_id = ?2)")
    .bind(hash, promptId).first<{ until: number | null }>();
  return row?.until ?? 0;
}

/** Lượt gần nhất của trình duyệt này đã bị thu hồi (hoàn tiền). Mua lượt mới thì trở lại bình thường. */
async function wasRevoked(db: Database, hash: string | null, promptId: string | null = null): Promise<boolean> {
  if (!hash) return false;
  const row = await db.prepare("SELECT revoked_at AS at FROM rental_sessions WHERE session_hash = ?1 AND (?2 IS NULL OR prompt_id = ?2) AND (status = 'paid' OR revoked_at IS NOT NULL) ORDER BY created_at DESC, revoked_at IS NOT NULL LIMIT 1")
    .bind(hash, promptId).first<{ at: number | null }>();
  return row?.at != null;
}

async function promptDetail(db: Database, id: string, hash: string | null): Promise<Response> {
  const until = await expiry(db, hash, id);
  const now = nowSec();
  const open = until > now;
  // Khi khóa, câu SQL không đọc `sanitized_body`, nên không có đường nào để lộ.
  const row = await db.prepare(
    `SELECT id, topic_id AS topic, title, summary, preview_text AS preview${open ? ', sanitized_body AS body' : ''}
     FROM prompts WHERE id = ? AND publish_status = 'approved'`
  ).bind(id).first<{ id: string; topic: string; title: string; summary: string; preview: string; body?: string }>();
  if (!row) return fail(404, 'NOT_FOUND');
  if (!open && (await wasRevoked(db, hash, id))) return fail(403, 'RENT_REVOKED');
  // mark: mã in chìm trên nội dung, trùng với mã tài khoản trong trang quản trị.
  return json({ ok: true, open, now, expiresAt: open ? until : null, ...(open && hash ? { mark: hash.slice(0, 8).toUpperCase() } : {}), prompt: { ...row, preview: row.preview.slice(0, PREVIEW_LIMIT) } });
}

async function rental(db: Database, hash: string | null): Promise<Response> {
  const now = nowSec();
  const rows = hash
    ? (await db.prepare(
        `SELECT r.checkout_id, r.product_id, r.hours, r.status, r.created_at, r.started_at, r.expires_at, r.prompt_id, p.title FROM rental_sessions r
         LEFT JOIN prompts p ON p.id = r.prompt_id WHERE r.session_hash = ? ORDER BY r.created_at DESC LIMIT 50`
      ).bind(hash).all<RentalRow>()).results
    : [];
  const paid = rows.filter((row) => row.status === 'paid');
  const until = await expiry(db, hash);
  return json({
    ok: true,
    now,
    active: until > now,
    // Chỉ những prompt này đang mở, kèm giờ hết hạn của từng cái.
    open: Object.fromEntries(paid.filter((row) => row.prompt_id && (row.expires_at ?? 0) > now).map((row) => [row.prompt_id, row.expires_at])),
    revoked: until <= now && (await wasRevoked(db, hash)),
    ...(hash && rows.length > 0 ? { track: await trackToken(db, hash) } : {}),
    expiresAt: until || null,
    pending: rows.some((row) => row.status === 'pending' && now - row.created_at < PENDING_TTL),
    history: paid.map((row) => ({ hours: row.hours, startedAt: row.started_at, expiresAt: row.expires_at, title: row.title })),
  });
}

/**
 * Mở lượt thuê đã trả tiền. Câu lệnh chỉ đổi được lượt chưa mở, nên gọi lại bao nhiêu lần
 * (webhook gửi lại, trang hỏi lại) cũng chỉ tính giờ một lần. Trả về true khi vừa mở.
 */
async function activate(db: Database, checkoutId: string, productId: string, orderId: string | null): Promise<boolean> {
  const last = "COALESCE((SELECT MAX(r.expires_at) FROM rental_sessions r WHERE r.session_hash = rental_sessions.session_hash AND r.prompt_id IS rental_sessions.prompt_id AND r.status = 'paid'), 0)";
  const row = await db.prepare(
    `UPDATE rental_sessions SET status = 'paid', order_id = COALESCE(?1, order_id), hours = ?2,
       started_at = MAX(?3, ${last}), expires_at = MAX(?3, ${last}) + ?2 * 3600
     WHERE checkout_id = ?4 AND product_id = ?5 AND status <> 'paid' AND revoked_at IS NULL RETURNING checkout_id`
  ).bind(orderId, RENTAL_HOURS, nowSec(), checkoutId, productId).first();
  return row !== null;
}

/**
 * Webhook `order.paid` của Polar, gọi SAU khi worker/index.ts đã kiểm chữ ký. Chỉ nhận sản phẩm của
 * Super Prompt và lượt thanh toán do trang này tạo ra; đơn khác trả false. Lỗi D1 được ném ra để Polar gửi lại.
 */
export async function superPromptOrderPaid(db: Database, order: Record<string, unknown>): Promise<boolean> {
  const metadata = ((order.product as Record<string, unknown> | null | undefined)?.metadata ?? {}) as Record<string, unknown>;
  if (metadata.app !== 'super-prompt' || Number(metadata.rental_hours) !== RENTAL_HOURS) return false;
  const [orderId, checkoutId, productId] = [order.id, order.checkout_id, order.product_id];
  if (typeof orderId !== 'string' || typeof checkoutId !== 'string' || typeof productId !== 'string') return false;
  if (await activate(db, checkoutId, productId, orderId)) return true;
  // Trả tiền cho lượt đã bị thu hồi (tài khoản vừa bị xóa): không mở, ghi lại để admin hoàn tiền.
  const revoked = await db.prepare('SELECT 1 AS ok FROM rental_sessions WHERE checkout_id = ? AND revoked_at IS NOT NULL AND order_id IS NULL').bind(checkoutId).first();
  if (revoked) await audit(db, 'polar', 'paid_after_revoke', orderId);
  // Trang đã mở trước webhook: chỉ ghi thêm mã đơn.
  await db.prepare('UPDATE rental_sessions SET order_id = ? WHERE checkout_id = ? AND product_id = ? AND order_id IS NULL').bind(orderId, checkoutId, productId).run();
  return false;
}

/**
 * Hỏi Polar về các lượt thanh toán còn chờ của trình duyệt này. Giờ thuê bắt
 * đầu khi server xác nhận đã trả tiền. Bình thường không có hai lượt cùng lúc; nếu khách vẫn trả
 * được lượt thứ hai (phiên cũ trước khi có luật này) thì nối tiếp, không nuốt tiền của khách.
 * Câu UPDATE chỉ chạy được một lần cho mỗi checkout.
 */
async function refresh(env: SuperPromptEnv, db: Database, hash: string | null): Promise<Response> {
  if (!hash) return rental(db, null);
  const pending = (await db.prepare(
    `SELECT checkout_id, product_id, hours FROM rental_sessions WHERE session_hash = ? AND status = 'pending' AND created_at > ?
     ORDER BY created_at DESC LIMIT 5`
  ).bind(hash, nowSec() - PENDING_TTL).all<RentalRow>()).results;
  let failed = false;
  for (const row of pending) {
    try {
      const checkout = await polar(env, `/v1/checkouts/${encodeURIComponent(row.checkout_id)}`);
      if (checkout.status === 'succeeded' && checkout.product_id === row.product_id) {
        await activate(db, row.checkout_id, row.product_id, null);
      } else if (checkout.status === 'expired' || checkout.status === 'failed') {
        await db.prepare("UPDATE rental_sessions SET status = 'closed' WHERE checkout_id = ? AND status = 'pending'").bind(row.checkout_id).run();
      }
    } catch (error) {
      failed = true;
      console.error('[super-prompt] refresh', error instanceof Error ? error.message : 'error');
    }
  }
  const current = await rental(db, hash);
  return failed && !((await current.clone().json()) as { active: boolean }).active ? fail(502, 'POLAR_UNAVAILABLE') : current;
}

/** Lượt thanh toán đang dở của trình duyệt này: mở lại đúng trang cũ, báo đang xác nhận, hoặc đóng nếu đã hỏng. */
async function openCheckout(env: SuperPromptEnv, db: Database, hash: string, promptId: string): Promise<Response | null> {
  const rows = (await db.prepare("SELECT checkout_id FROM rental_sessions WHERE session_hash = ? AND prompt_id = ? AND status = 'pending' AND created_at > ? ORDER BY created_at DESC LIMIT 5")
    .bind(hash, promptId, nowSec() - PENDING_TTL).all<{ checkout_id: string }>()).results;
  for (const { checkout_id: id } of rows) {
    const found = await polar(env, `/v1/checkouts/${encodeURIComponent(id)}`);
    if (found.status === 'open' && typeof found.url === 'string' && found.url.startsWith('https://')) return json({ ok: true, url: found.url });
    if (found.status === 'expired' || found.status === 'failed') {
      await db.prepare("UPDATE rental_sessions SET status = 'closed' WHERE checkout_id = ? AND status = 'pending'").bind(id).run();
    } else return fail(409, 'PAYMENT_PENDING');
  }
  return null;
}

async function checkout(request: Request, env: SuperPromptEnv, db: Database, origin: string): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { planId?: unknown; prompt?: unknown } | null;
  const planId = typeof body?.planId === 'string' && UUID.test(body.planId) ? body.planId : '';
  // Thanh toán xong thì quay lại đúng prompt vừa bấm thuê.
  const promptId = typeof body?.prompt === 'string' && body.prompt.length <= 80 ? body.prompt : '';
  const listed = promptId ? await db.prepare("SELECT id FROM prompts WHERE id = ? AND publish_status = 'approved'").bind(promptId).first<{ id: string }>() : null;
  if (!listed) return fail(400, 'UNKNOWN_PROMPT');
  const back = `p=${encodeURIComponent(listed.id)}`;
  const now = nowSec();
  const known = sessionToken(request);
  const knownHash = known ? await sha256(known) : null;
  if ((await expiry(db, knownHash)) > now) return fail(409, 'RENTAL_ACTIVE');
  const user = await userOf(request, db);
  let url = '';
  let id = '';
  let plan: Plan | undefined;
  try {
    plan = (await loadPlans(env)).find((item) => item.id === planId);
    if (!plan) return fail(400, 'UNKNOWN_PLAN');
    const unfinished = knownHash ? await openCheckout(env, db, knownHash, promptId) : null;
    if (unfinished) return unfinished;
    const recent = await db.prepare('SELECT COUNT(*) AS n FROM rental_sessions WHERE created_at > ?').bind(now - 60).first<{ n: number }>();
    if ((recent?.n ?? 0) >= CHECKOUTS_PER_MINUTE) return fail(429, 'BUSY');
    const created = await polar(env, '/v1/checkouts/', {
      method: 'POST',
      body: JSON.stringify({
        products: [plan.id],
        currency: plan.currency.toLowerCase(),
        // Đang đăng nhập thì điền sẵn email, để đơn khớp với tài khoản.
        ...(user ? { customer_email: user.email } : {}),
        success_url: `${origin}/?${back}&checkout_id={CHECKOUT_ID}`,
        return_url: `${origin}/?${back}`,
        metadata: { app: 'super-prompt', rental_hours: plan.hours, prompt_id: promptId },
      }),
    });
    id = typeof created.id === 'string' ? created.id : '';
    url = typeof created.url === 'string' && created.url.startsWith('https://') ? created.url : '';
  } catch (error) {
    console.error('[super-prompt] checkout', error instanceof Error ? error.message : 'error');
    return fail(502, 'POLAR_UNAVAILABLE');
  }
  if (!id || !url) return fail(502, 'POLAR_UNAVAILABLE');
  const token = known ?? newToken();
  // Hai tab bấm cùng lúc: chỉ một lượt được ghi, lượt kia không bao giờ nhận được địa chỉ thanh toán.
  const saved = await db.prepare(
    `INSERT INTO rental_sessions (checkout_id, session_hash, product_id, hours, created_at, prompt_id) SELECT ?1, ?2, ?3, ?4, ?5, ?7
     WHERE NOT EXISTS (SELECT 1 FROM rental_sessions WHERE session_hash = ?2 AND ((status = 'pending' AND prompt_id = ?7 AND created_at > ?6) OR (status = 'paid' AND expires_at > ?5))) RETURNING checkout_id`
  ).bind(id, await sha256(token), plan.id, plan.hours, now, now - PENDING_TTL, promptId).first();
  if (!saved) return fail(409, 'PAYMENT_PENDING');
  await recordCheckout(db, id, await sha256(token), plan.amount, plan.currency);
  return json({ ok: true, url }, 200, {
    'set-cookie': `${COOKIE}=${token}; Path=${PREFIX}; Max-Age=${COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
  });
}

export function isSuperPromptApi(pathname: string): boolean {
  return pathname === PREFIX || pathname.startsWith(`${PREFIX}/`);
}

export async function superPromptApi(request: Request, env: SuperPromptEnv, url: URL): Promise<Response> {
  const route = url.pathname.slice(PREFIX.length);
  const db = env.PINNOTE_DB;
  if (!db) return fail(503, 'NO_DATABASE');
  try {
    const token = sessionToken(request);
    const hash = token ? await sha256(token) : null;
    const visitor = await visitorOf(request, db, hash);
    // Người bị chặn vì sao chép vẫn phải gửi được yêu cầu hoàn tiền cho đơn trả trùng.
    if (route === '/refund-request' && (request.method === 'GET' || (request.method === 'POST' && request.headers.get('origin') === url.origin))) return await refundApi(request, env, db, visitor, url);
    const account = await accountApi(request, env, db, visitor, url, route);
    if (account) return account;
    const blocked = await blockedNow(db, visitor);
    if (blocked) return blocked;
    if (request.method === 'GET') {
      if (route === '/catalog') return await catalog(env, db);
      if (route === '/rental') return await rental(db, hash);
      const prompt = /^\/prompts\/([a-z0-9][a-z0-9-]{0,79})$/.exec(route);
      if (prompt) return await promptDetail(db, prompt[1], hash);
      return fail(404, 'NOT_FOUND');
    }
    if (request.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED');
    // Chỉ nhận lệnh ghi từ chính trang này.
    if (request.headers.get('origin') !== url.origin) return fail(403, 'FORBIDDEN');
    if (route === '/checkout') return await checkout(request, env, db, url.origin);
    if (route === '/rental/refresh') return await refresh(env, db, hash);
    if (route === '/drm') return await reportViolations(db, visitor, await request.json().catch(() => null), (await expiry(db, hash)) > nowSec());
    return fail(404, 'NOT_FOUND');
  } catch (error) {
    console.error('[super-prompt]', error instanceof Error ? error.message : 'error');
    return fail(500, 'SERVER_ERROR');
  }
}
