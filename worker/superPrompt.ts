/**
 * Super Prompt: API cho thuê prompt theo giờ (`/api/super-prompt/*`).
 *
 * - Quyền xem chỉ dựa vào `rental_sessions.expires_at` và giờ của server.
 * - Nội dung trả phí (`body`) chỉ rời server khi phiên thuê còn hạn.
 * - Gói bán lấy từ Polar: sản phẩm một lần có metadata `app = super-prompt`
 *   và `rental_hours = <số giờ>`. Không có gói thì không mở được thanh toán.
 * - Phiên thuê gắn với cookie HttpOnly của trình duyệt đã bấm thanh toán, nên
 *   biết checkout_id thôi thì không nhận được quyền.
 *
 * Super Prompt hourly rental API. Access depends only on the server clock and
 * `rental_sessions`; paid text never leaves the server without a live rental.
 */
const PREFIX = '/api/super-prompt';
const COOKIE = 'sp_rental';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 90;
const MAX_HOURS = 24 * 31;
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

/** Gọi Polar; ném lỗi khi thiếu cấu hình hoặc phản hồi không phải 2xx. */
async function polar(env: SuperPromptEnv, path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const token = env.POLAR_ACCESS_TOKEN?.trim();
  if (!token) throw new Error('POLAR_NOT_CONFIGURED');
  const production = env.POLAR_ENV?.trim().toLowerCase() === 'production';
  const base = (env.POLAR_API_BASE_URL?.trim() || (production ? 'https://api.polar.sh' : 'https://sandbox-api.polar.sh')).replace(/\/+$/, '');
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, accept: 'application/json', 'content-type': 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`POLAR_HTTP_${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

/** Đọc một sản phẩm Polar thành gói giờ; null khi không phải gói của Super Prompt. */
export function planFromProduct(product: Record<string, unknown>): Plan | null {
  const metadata = (product.metadata ?? {}) as Record<string, unknown>;
  if (metadata.app !== 'super-prompt' || product.is_archived === true || product.is_recurring === true) return null;
  const hours = Number(metadata.rental_hours);
  if (!Number.isFinite(hours) || hours <= 0 || hours > MAX_HOURS) return null;
  const prices = (Array.isArray(product.prices) ? product.prices : []) as Array<Record<string, unknown>>;
  const price = prices.find((item) => item.amount_type === 'fixed' && item.is_archived !== true);
  if (!price || typeof price.price_amount !== 'number' || typeof product.id !== 'string') return null;
  return { id: product.id, name: String(product.name ?? ''), hours, amount: price.price_amount, currency: String(price.price_currency ?? 'usd').toUpperCase() };
}

let planCache: { at: number; plans: Plan[] } | null = null;

async function loadPlans(env: SuperPromptEnv): Promise<Plan[]> {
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
  return json({ ok: true, prompts: prompts.results, plans });
}

async function expiry(db: Database, hash: string | null): Promise<number> {
  if (!hash) return 0;
  const row = await db.prepare("SELECT MAX(expires_at) AS until FROM rental_sessions WHERE session_hash = ? AND status = 'paid'")
    .bind(hash).first<{ until: number | null }>();
  return row?.until ?? 0;
}

async function promptDetail(db: Database, id: string, hash: string | null): Promise<Response> {
  const until = await expiry(db, hash);
  const now = nowSec();
  const open = until > now;
  // Khi khóa, câu SQL không đọc `sanitized_body`, nên không có đường nào để lộ.
  const row = await db.prepare(
    `SELECT id, topic_id AS topic, title, summary, preview_text AS preview${open ? ', sanitized_body AS body' : ''}
     FROM prompts WHERE id = ? AND publish_status = 'approved'`
  ).bind(id).first<{ id: string; topic: string; title: string; summary: string; preview: string; body?: string }>();
  if (!row) return fail(404, 'NOT_FOUND');
  return json({ ok: true, open, now, expiresAt: open ? until : null, prompt: { ...row, preview: row.preview.slice(0, PREVIEW_LIMIT) } });
}

async function rental(db: Database, hash: string | null): Promise<Response> {
  const now = nowSec();
  const rows = hash
    ? (await db.prepare(
        `SELECT checkout_id, product_id, hours, status, created_at, started_at, expires_at FROM rental_sessions
         WHERE session_hash = ? ORDER BY created_at DESC LIMIT 50`
      ).bind(hash).all<RentalRow>()).results
    : [];
  const paid = rows.filter((row) => row.status === 'paid');
  const until = await expiry(db, hash);
  return json({
    ok: true,
    now,
    active: until > now,
    expiresAt: until || null,
    pending: rows.some((row) => row.status === 'pending' && now - row.created_at < PENDING_TTL),
    history: paid.map((row) => ({ hours: row.hours, startedAt: row.started_at, expiresAt: row.expires_at })),
  });
}

/**
 * Hỏi Polar về các lượt thanh toán còn chờ của trình duyệt này. Giờ thuê bắt
 * đầu khi server xác nhận đã trả tiền; thuê thêm thì nối vào giờ đang còn.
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
        const now = nowSec();
        await db.prepare(
          `UPDATE rental_sessions SET status = 'paid',
             started_at = MAX(?1, COALESCE((SELECT MAX(r.expires_at) FROM rental_sessions r WHERE r.session_hash = ?2 AND r.status = 'paid'), 0)),
             expires_at = MAX(?1, COALESCE((SELECT MAX(r.expires_at) FROM rental_sessions r WHERE r.session_hash = ?2 AND r.status = 'paid'), 0)) + CAST(hours * 3600 AS INTEGER)
           WHERE checkout_id = ?3 AND session_hash = ?2 AND status = 'pending'`
        ).bind(now, hash, row.checkout_id).run();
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

async function checkout(request: Request, env: SuperPromptEnv, db: Database, origin: string): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { planId?: unknown } | null;
  const planId = typeof body?.planId === 'string' && UUID.test(body.planId) ? body.planId : '';
  const now = nowSec();
  let url = '';
  let id = '';
  let plan: Plan | undefined;
  try {
    plan = (await loadPlans(env)).find((item) => item.id === planId);
    if (!plan) return fail(400, 'UNKNOWN_PLAN');
    const recent = await db.prepare('SELECT COUNT(*) AS n FROM rental_sessions WHERE created_at > ?').bind(now - 60).first<{ n: number }>();
    if ((recent?.n ?? 0) >= CHECKOUTS_PER_MINUTE) return fail(429, 'BUSY');
    const created = await polar(env, '/v1/checkouts/', {
      method: 'POST',
      body: JSON.stringify({
        products: [plan.id],
        success_url: `${origin}/?checkout_id={CHECKOUT_ID}`,
        return_url: `${origin}/`,
        metadata: { app: 'super-prompt', rental_hours: plan.hours },
      }),
    });
    id = typeof created.id === 'string' ? created.id : '';
    url = typeof created.url === 'string' && created.url.startsWith('https://') ? created.url : '';
  } catch (error) {
    console.error('[super-prompt] checkout', error instanceof Error ? error.message : 'error');
    return fail(502, 'POLAR_UNAVAILABLE');
  }
  if (!id || !url) return fail(502, 'POLAR_UNAVAILABLE');
  const token = sessionToken(request) ?? newToken();
  await db.prepare('INSERT INTO rental_sessions (checkout_id, session_hash, product_id, hours, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(id, await sha256(token), plan.id, plan.hours, now).run();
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
    if (request.method === 'GET') {
      if (route === '/catalog') return await catalog(env, db);
      const token = sessionToken(request);
      const hash = token ? await sha256(token) : null;
      if (route === '/rental') return await rental(db, hash);
      const prompt = /^\/prompts\/([a-z0-9][a-z0-9-]{0,79})$/.exec(route);
      if (prompt) return await promptDetail(db, prompt[1], hash);
      return fail(404, 'NOT_FOUND');
    }
    if (request.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED');
    // Chỉ nhận lệnh ghi từ chính trang này.
    if (request.headers.get('origin') !== url.origin) return fail(403, 'FORBIDDEN');
    if (route === '/checkout') return await checkout(request, env, db, url.origin);
    if (route === '/rental/refresh') {
      const token = sessionToken(request);
      return await refresh(env, db, token ? await sha256(token) : null);
    }
    return fail(404, 'NOT_FOUND');
  } catch (error) {
    console.error('[super-prompt]', error instanceof Error ? error.message : 'error');
    return fail(500, 'SERVER_ERROR');
  }
}
