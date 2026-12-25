/**
 * Khóa tiếng Hàn (`/api/korean/*`): thuê từng bài, mỗi lần trả tiền mở đúng một bài trong thời hạn của bài đó.
 *
 * - Nguồn là tab KOREAN COURSE. Quản trị bấm Sync: ghi D1, rồi tạo hoặc nối một sản phẩm Polar cho mỗi bài.
 * - `content_markdown` chỉ được đọc khỏi D1 khi có lượt thuê `active` còn hạn của đúng bài và đúng trình duyệt.
 * - Lượt thuê gắn với cookie riêng `kr_rental`; không dùng chung quyền với lượt thuê prompt.
 * - Đếm vi phạm, chặn IP và nhật ký dùng chung với Super Prompt (superPromptDrm.ts).
 *
 * Korean lessons rented one at a time. Content never leaves D1 without a live rental of that exact lesson.
 */
import { type Database, type SuperPromptEnv, fail, json, loadRate, nowSec, polar } from './superPrompt.ts';
import { sha256 } from './superPromptAuth.ts';
import { PolarError, polarCall } from './superPromptCodes.ts';
import { type Visitor, audit, blockedNow, reportViolations, visitorOf } from './superPromptDrm.ts';
import { type SyncEnv, SyncError, readTabNamed } from './superPromptSync.ts';

const PREFIX = '/api/korean';
const PAGE = '/korean-course';
const TAB = 'KOREAN COURSE';
const TYPE = 'korean_lesson';
const COOKIE = 'kr_rental';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 90;
/** Thanh toán bỏ dở quá 7 ngày thì thôi hỏi Polar. */
const PENDING_TTL = 60 * 60 * 24 * 7;
const CHECKOUTS_PER_MINUTE = 30;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const isKoreanApi = (pathname: string): boolean => pathname === PREFIX || pathname.startsWith(`${PREFIX}/`);

const tokenOf = (request: Request): string | null => new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(request.headers.get('cookie') ?? '')?.[1] ?? null;
const newToken = (): string => Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');

// --- Quyền xem ---

/** Điều kiện duy nhất để mở nội dung. ?1 = phiên, ?2 = giờ server. */
const LIVE = "r.session_id = ?1 AND r.status = 'active' AND r.expires_at > ?2";
export const SELLABLE = "l.status = 'published' AND l.sync_status = 'synced' AND l.polar_product_id IS NOT NULL";

interface Listed { id: string; slug: string; title: string; level: string; topic: string; summary: string; price: number; hours: number; drm: number; onSale: number; expiresAt: number | null; pending: number; refunded: number }
/** Danh sách và trạng thái khóa. Câu SQL này không bao giờ đọc content_markdown. */
async function lessonsOf(db: Database, session: string | null, slug: string | null = null): Promise<Listed[]> {
  return (await db.prepare(
    `SELECT l.lesson_id AS id, l.slug, l.title, l.level, l.topic, l.summary_preview AS summary, l.price_vnd AS price, l.duration_hours AS hours, l.drm_enabled AS drm, (${SELLABLE}) AS onSale,
       (SELECT MAX(r.expires_at) FROM korean_lesson_rentals r WHERE r.lesson_id = l.lesson_id AND ${LIVE}) AS expiresAt,
       EXISTS (SELECT 1 FROM korean_lesson_rentals r WHERE r.lesson_id = l.lesson_id AND r.session_id = ?1 AND r.status = 'pending' AND r.created_at > ?2 - ${PENDING_TTL}) AS pending,
       COALESCE((SELECT r.status = 'refunded' FROM korean_lesson_rentals r WHERE r.lesson_id = l.lesson_id AND r.session_id = ?1 AND r.status <> 'pending' ORDER BY r.created_at DESC LIMIT 1), 0) AS refunded
     FROM korean_lessons l
     WHERE (?3 IS NULL OR l.slug = ?3) AND (l.status = 'published' OR EXISTS (SELECT 1 FROM korean_lesson_rentals r WHERE r.lesson_id = l.lesson_id AND ${LIVE}))
     ORDER BY l.position, l.lesson_id LIMIT 500`
  ).bind(session, nowSec(), slug).all<Listed>()).results;
}
const shown = (row: Listed): Record<string, unknown> => ({ ...row, drm: row.drm === 1, onSale: row.onSale === 1, pending: row.pending === 1, refunded: row.refunded === 1 && !row.expiresAt, open: row.expiresAt !== null });

const list = async (db: Database, session: string | null): Promise<Response> => json({ ok: true, now: nowSec(), lessons: (await lessonsOf(db, session)).map(shown) });

async function detail(db: Database, session: string | null, slug: string): Promise<Response> {
  const [lesson] = await lessonsOf(db, session, slug);
  if (!lesson) return fail(404, 'NOT_FOUND');
  const now = nowSec();
  // Nội dung chỉ ra khỏi D1 qua phép nối với lượt thuê còn hạn, kiểm lại ngay trong câu lệnh này.
  const paid = session ? await db.prepare(
    `SELECT l.content_markdown AS body, r.expires_at AS expiresAt FROM korean_lessons l JOIN korean_lesson_rentals r ON r.lesson_id = l.lesson_id
     WHERE l.slug = ?3 AND ${LIVE} ORDER BY r.expires_at DESC LIMIT 1`
  ).bind(session, now, slug).first<{ body: string; expiresAt: number }>() : null;
  return json({ ok: true, now, lesson: { ...shown({ ...lesson, expiresAt: paid?.expiresAt ?? null }), ...(paid ? { body: paid.body } : {}) }, ...(paid && session && lesson.drm ? { mark: session.slice(0, 8).toUpperCase() } : {}) });
}

// --- Thanh toán ---

/** Mở lượt đã trả tiền. Chỉ đổi được lượt chưa từng mở, nên webhook gửi lại hay trang hỏi lại đều không cộng thêm giờ. */
async function activate(db: Database, checkoutId: string, productId: string, orderId: string | null, email = ''): Promise<boolean> {
  const row = await db.prepare(
    `UPDATE korean_lesson_rentals SET status = 'active', order_id = COALESCE(?1, order_id), buyer_email = CASE WHEN ?2 <> '' THEN ?2 ELSE buyer_email END, started_at = ?3, expires_at = ?3 + hours * 3600
     WHERE checkout_id = ?4 AND product_id = ?5 AND started_at IS NULL AND status IN ('pending', 'expired') RETURNING id`
  ).bind(orderId, email, nowSec(), checkoutId, productId).first();
  return row !== null;
}

/** Webhook `order.paid`, gọi SAU khi đã kiểm chữ ký. Trả true khi vừa mở một bài. Lỗi D1 được ném ra để Polar gửi lại. */
export async function koreanOrderPaid(db: Database, order: Record<string, unknown>): Promise<boolean> {
  const metadata = ((order.product as Record<string, unknown> | null | undefined)?.metadata ?? {}) as Record<string, unknown>;
  if (metadata.type !== TYPE) return false;
  const [orderId, checkoutId, productId] = [order.id, order.checkout_id, order.product_id];
  if (typeof orderId !== 'string' || typeof checkoutId !== 'string' || typeof productId !== 'string') return false;
  const email = (order.customer as { email?: unknown } | null | undefined)?.email;
  const hint = typeof email === 'string' ? email.trim().toLowerCase().replace(/^(.)[^@]*/, '$1***') : '';
  if (await activate(db, checkoutId, productId, orderId, hint)) return true;
  // Trang đã mở trước webhook: chỉ ghi thêm mã đơn, để hoàn tiền tìm lại được.
  await db.prepare("UPDATE korean_lesson_rentals SET order_id = ?1, buyer_email = ?2 WHERE checkout_id = ?3 AND product_id = ?4 AND order_id IS NULL").bind(orderId, hint, checkoutId, productId).run();
  return false;
}

/** Hoàn tiền: khóa ngay lượt của đúng đơn đó. `refund.*` chỉ tính khi tiền đã trả lại. Hoàn một phần cũng kết thúc lượt thuê. */
export async function koreanRefund(db: Database, type: string, data: Record<string, unknown>): Promise<boolean> {
  const isOrder = type === 'order.refunded';
  const orderId = isOrder ? data.id : data.order_id;
  if (typeof orderId !== 'string' || (!isOrder && data.status !== 'succeeded')) return false;
  const now = nowSec();
  const row = await db.prepare(
    `UPDATE korean_lesson_rentals SET status = 'refunded', order_id = COALESCE(order_id, ?1), expires_at = MIN(COALESCE(expires_at, ?2), ?2)
     WHERE (order_id = ?1 OR checkout_id = ?3) AND status <> 'refunded' RETURNING lesson_id AS lesson`
  ).bind(orderId, now, isOrder && typeof data.checkout_id === 'string' ? data.checkout_id : null).first<{ lesson: string }>();
  if (!row) return false;
  await audit(db, 'polar', 'refund_revoked', orderId, { lesson: row.lesson });
  return true;
}

interface Pending { checkoutId: string; productId: string }
const pendingOf = async (db: Database, session: string, slug: string | null): Promise<Pending[]> => (await db.prepare(
  `SELECT r.checkout_id AS checkoutId, r.product_id AS productId FROM korean_lesson_rentals r JOIN korean_lessons l ON l.lesson_id = r.lesson_id
   WHERE r.session_id = ?1 AND r.status = 'pending' AND r.created_at > ?2 AND (?3 IS NULL OR l.slug = ?3) ORDER BY r.created_at DESC LIMIT 5`
).bind(session, nowSec() - PENDING_TTL, slug).all<Pending>()).results;

/** Hỏi Polar về một lượt đang chờ: mở nếu đã trả, đóng nếu đã hỏng. */
async function settle(env: SuperPromptEnv, db: Database, row: Pending): Promise<Record<string, unknown>> {
  const found = await polar(env, `/v1/checkouts/${encodeURIComponent(row.checkoutId)}`);
  if (found.status === 'succeeded' && found.product_id === row.productId) await activate(db, row.checkoutId, row.productId, null);
  else if (found.status === 'expired' || found.status === 'failed') await db.prepare("UPDATE korean_lesson_rentals SET status = 'expired' WHERE checkout_id = ? AND status = 'pending'").bind(row.checkoutId).run();
  return found;
}

async function refresh(env: SuperPromptEnv, db: Database, session: string | null): Promise<Response> {
  for (const row of session ? await pendingOf(db, session, null) : []) {
    try { await settle(env, db, row); } catch (error) { console.error('[korean] refresh', error instanceof Error ? error.message : 'error'); }
  }
  return list(db, session);
}

async function checkout(request: Request, env: SuperPromptEnv, db: Database, origin: string): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { lesson?: unknown } | null;
  const slug = typeof body?.lesson === 'string' && SLUG.test(body.lesson) ? body.lesson : '';
  const lesson = slug ? await db.prepare(`SELECT l.lesson_id AS id, l.price_vnd AS price, l.duration_hours AS hours, l.polar_product_id AS product FROM korean_lessons l WHERE l.slug = ? AND ${SELLABLE}`)
    .bind(slug).first<{ id: string; price: number; hours: number; product: string }>() : null;
  if (!lesson) return fail(400, 'NOT_FOR_SALE');
  const now = nowSec();
  const token = tokenOf(request) ?? newToken();
  const session = await sha256(token);
  let id = '';
  let url = '';
  try {
    for (const row of await pendingOf(db, session, slug)) {
      const found = await settle(env, db, row);
      if (found.status === 'open' && typeof found.url === 'string' && found.url.startsWith('https://')) return json({ ok: true, url: found.url });
      if (found.status !== 'expired' && found.status !== 'failed') return fail(409, 'PAYMENT_PENDING');
    }
    if ((await lessonsOf(db, session, slug))[0]?.expiresAt) return fail(409, 'RENTAL_ACTIVE');
    const recent = await db.prepare('SELECT COUNT(*) AS n FROM korean_lesson_rentals WHERE created_at > ?').bind(now - 60).first<{ n: number }>();
    if ((recent?.n ?? 0) >= CHECKOUTS_PER_MINUTE) return fail(429, 'BUSY');
    const created = await polar(env, '/v1/checkouts/', {
      method: 'POST',
      body: JSON.stringify({
        products: [lesson.product], currency: 'vnd', success_url: `${origin}${PAGE}?l=${slug}&checkout_id={CHECKOUT_ID}`, return_url: `${origin}${PAGE}?l=${slug}`,
        metadata: { type: TYPE, lesson_id: lesson.id, session_id: session.slice(0, 16) },
      }),
    });
    // Giá trên Polar phải đúng bằng giá đang hiện cho khách.
    if (created.amount !== lesson.price || String(created.currency).toLowerCase() !== 'vnd') return fail(409, 'PRICE_MISMATCH');
    id = typeof created.id === 'string' ? created.id : '';
    url = typeof created.url === 'string' && created.url.startsWith('https://') ? created.url : '';
  } catch (error) {
    console.error('[korean] checkout', error instanceof Error ? error.message : 'error');
    return fail(424, 'POLAR_UNAVAILABLE');
  }
  if (!id || !url) return fail(424, 'POLAR_UNAVAILABLE');
  // Hai tab bấm cùng lúc: chỉ một lượt được ghi, lượt kia không nhận được địa chỉ thanh toán.
  const saved = await db.prepare(
    `INSERT INTO korean_lesson_rentals (id, lesson_id, session_id, product_id, hours, checkout_id, created_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
     WHERE NOT EXISTS (SELECT 1 FROM korean_lesson_rentals WHERE session_id = ?3 AND lesson_id = ?2 AND ((status = 'pending' AND created_at > ?8) OR (status = 'active' AND expires_at > ?7))) RETURNING id`
  ).bind(crypto.randomUUID(), lesson.id, session, lesson.product, lesson.hours, id, now, now - PENDING_TTL).first();
  if (!saved) return fail(409, 'PAYMENT_PENDING');
  return json({ ok: true, url }, 200, { 'set-cookie': `${COOKIE}=${token}; Path=${PREFIX}; Max-Age=${COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax` });
}

/** Chỉ tính vi phạm khi đang thuê một bài có bật chống sao chép. */
async function violations(request: Request, db: Database, visitor: Visitor): Promise<Response> {
  const renting = visitor.session ? await db.prepare(`SELECT 1 AS ok FROM korean_lesson_rentals r JOIN korean_lessons l ON l.lesson_id = r.lesson_id WHERE ${LIVE} AND l.drm_enabled = 1 LIMIT 1`).bind(visitor.session, nowSec()).first() : null;
  return reportViolations(db, visitor, await request.json().catch(() => null), renting !== null);
}

export async function koreanApi(request: Request, env: SuperPromptEnv, url: URL): Promise<Response> {
  const route = url.pathname.slice(PREFIX.length);
  const db = env.PINNOTE_DB;
  if (!db) return fail(503, 'NO_DATABASE');
  try {
    const token = tokenOf(request);
    const session = token ? await sha256(token) : null;
    const visitor = await visitorOf(request, db, session);
    const blocked = await blockedNow(db, visitor);
    if (blocked) return blocked;
    if (request.method === 'GET') {
      if (route === '/lessons') return await list(db, session);
      const slug = /^\/lessons\/([a-z0-9-]{1,80})$/.exec(route)?.[1];
      return slug && SLUG.test(slug) ? await detail(db, session, slug) : fail(404, 'NOT_FOUND');
    }
    if (request.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED');
    if (request.headers.get('origin') !== url.origin) return fail(403, 'FORBIDDEN');
    if (route === '/checkout') return await checkout(request, env, db, url.origin);
    if (route === '/refresh') return await refresh(env, db, session);
    if (route === '/drm') return await violations(request, db, visitor);
    return fail(404, 'NOT_FOUND');
  } catch (error) {
    console.error('[korean]', error instanceof Error ? error.message : 'error');
    return fail(500, 'SERVER_ERROR');
  }
}

// --- Đồng bộ tab KOREAN COURSE ---

export interface Lesson { id: string; slug: string; title: string; level: string; topic: string; summary: string; content: string; hours: number; price: number; drm: boolean; status: 'draft' | 'published' | 'archived'; position: number }
/** Tên cột trong Sheet, chấp nhận cả tên trong thiết kế ban đầu. Cột trùng tên thì lấy cột đầu. */
const HEADERS: Record<string, readonly string[]> = {
  id: ['lesson_id'], slug: ['slug'], title: ['title'], level: ['level'], topic: ['topic'], summary: ['preview_summary', 'summary_preview'], content: ['raw_body', 'content_markdown'],
  price: ['price_vnd'], hours: ['rental_duration_hours', 'duration_hours'], drm: ['drm_enabled'], status: ['status'],
};
const whole = (text: string, empty: number): number => (text === '' ? empty : /^\d[\d.,\s]*(?:₫|đ|vnd)?$/i.test(text) ? Number(text.replace(/\D/g, '')) : NaN);

/** Đọc cả tab. Dòng hỏng được báo theo lesson_id và không ghi, các dòng khác vẫn chạy. */
export function readLessons(values: ReadonlyArray<readonly unknown[]>): { lessons: Lesson[]; bad: Array<{ id: string; error: string }> } {
  const head = (values[0] ?? []).map((name) => String(name ?? '').trim().toLowerCase());
  const column = Object.fromEntries(Object.entries(HEADERS).map(([key, names]) => [key, head.findIndex((name) => names.includes(name))]));
  if (['id', 'slug', 'title', 'summary', 'content', 'price', 'drm', 'status'].some((key) => column[key] < 0)) throw new SyncError(424, 'columns_missing');
  const lessons: Lesson[] = [];
  const bad: Array<{ id: string; error: string }> = [];
  values.slice(1).forEach((row, index) => {
    const at = (key: string): string => (column[key] < 0 ? '' : String(row[column[key]] ?? '').normalize('NFC').trim());
    const id = at('id').toUpperCase();
    if (!id) return;
    const [price, hours] = [whole(at('price'), 200_000), whole(at('hours'), 1)];
    const error = !/^[A-Z0-9][A-Z0-9-]{1,30}$/.test(id) ? 'bad_id' : !SLUG.test(at('slug')) || at('slug').length > 80 ? 'bad_slug' : !at('title') || !at('content') ? 'empty_content'
      : !(price >= 20_000 && price <= 50_000_000) ? 'bad_price' : !(hours >= 1 && hours <= 24) ? 'bad_hours'
        : lessons.some((lesson) => lesson.id === id || lesson.slug === at('slug')) ? 'duplicate' : null;
    if (error) { bad.push({ id: id.slice(0, 32), error }); return; }
    // Chỉ đúng chữ FALSE mới tắt chống sao chép. Chỉ đúng chữ published mới mở bán.
    const status = at('status').toLowerCase();
    lessons.push({ id, slug: at('slug'), title: at('title').slice(0, 200), level: at('level').slice(0, 40), topic: at('topic').slice(0, 60), summary: at('summary').slice(0, 600), content: at('content'), hours, price,
      drm: at('drm').toUpperCase() !== 'FALSE', status: status === 'published' || status === 'archived' ? status : 'draft', position: index });
  });
  return { lessons, bad };
}

interface Price { amount_type?: string; price_amount?: number; price_currency?: string; is_archived?: boolean }
interface Product { id: string; is_archived?: boolean; organization_id?: string; metadata?: Record<string, unknown>; prices?: Price[] }
const SCOPE = 'missing_polar_product_scope';
const vndOf = (product: Product): number | undefined => product.prices?.find((price) => price.amount_type === 'fixed' && price.is_archived !== true && price.price_currency?.toLowerCase() === 'vnd')?.price_amount;

async function products(env: SuperPromptEnv): Promise<Product[]> {
  const found: Product[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const { status, data } = await polarCall(env, `/v1/products/?${new URLSearchParams({ is_archived: 'false', limit: '100', page: String(page), 'metadata[type]': TYPE })}`, {}, SCOPE);
    const body = data as { items?: Product[]; pagination?: { max_page?: number } } | null;
    if (status !== 200 || !Array.isArray(body?.items)) throw new PolarError('polar_unavailable', true);
    found.push(...body.items.filter((item) => item.metadata?.type === TYPE && (!env.POLAR_ORGANIZATION_ID || item.organization_id === env.POLAR_ORGANIZATION_ID)));
    if (page >= (body.pagination?.max_page ?? 1)) return found;
  }
  throw new PolarError('polar_unavailable', true);
}

/** Sản phẩm Polar của một bài: nối cái đã có, sửa giá nếu lệch, chưa có thì tạo. external_id chặn tạo trùng. */
async function productFor(env: SuperPromptEnv, lesson: Pick<Lesson, 'id' | 'title' | 'price'>, known: Product[]): Promise<string> {
  const existing = known.find((item) => item.metadata?.lesson_id === lesson.id);
  if (existing && vndOf(existing) === lesson.price) return existing.id;
  // Polar bắt buộc có giá USD (tiền mặc định của tổ chức). Khách luôn trả giá VND.
  const rate = await loadRate();
  if (!rate) throw new PolarError('rate_unavailable');
  const prices = [{ amount_type: 'fixed', price_currency: 'usd', price_amount: Math.round((lesson.price / rate.vndPerUsd) * 100) }, { amount_type: 'fixed', price_currency: 'vnd', price_amount: lesson.price }];
  const { status, data } = existing
    ? await polarCall(env, `/v1/products/${existing.id}`, { method: 'PATCH', body: JSON.stringify({ prices }) }, SCOPE)
    : await polarCall(env, '/v1/products/', {
        method: 'POST',
        body: JSON.stringify({
          name: Array.from(`${lesson.id} · ${lesson.title}`).slice(0, 64).join(''), prices, visibility: 'private', external_id: `korean-${lesson.id}`, metadata: { type: TYPE, lesson_id: lesson.id },
          description: 'Read this Korean lesson in the browser you pay from. The countdown starts when payment is confirmed. One payment opens one lesson.',
        }),
      }, SCOPE);
  const made = data as Product | null;
  if ((status !== 200 && status !== 201) || !made || !UUID.test(String(made.id)) || made.metadata?.lesson_id !== lesson.id || vndOf(made) !== lesson.price) throw new PolarError('polar_unavailable', true);
  return made.id;
}

/**
 * Ghi bài học. Đổi nội dung thì vẫn bán; đổi giá thì ngừng bán (`pending`) tới khi giá trên Polar khớp lại.
 * `updated_at` chỉ đổi khi bài thật sự đổi, vì sitemap dùng nó làm lastmod.
 * Trạng thái: thao tác sau cùng thắng. Sheet không đổi cột status thì giữ lựa chọn trong trang quản trị.
 * Phần chữ cũng vậy: bài đã sửa trong trang quản trị được giữ (KEEP) tới khi Sheet đổi phần chữ của bài đó.
 */
const TEXTS = ['title', 'level', 'topic', 'summary_preview', 'content_markdown'] as const;
type Texts = Pick<Lesson, 'title' | 'level' | 'topic' | 'summary' | 'content'>;
const textHash = ({ title, level, topic, summary, content }: Texts): Promise<string> => sha256(JSON.stringify([title, level, topic, summary, content]));
const KEEP = 'korean_lessons.sheet_hash = ?14';
const UPSERT = `INSERT INTO korean_lessons (lesson_id, slug, title, level, topic, summary_preview, content_markdown, duration_hours, price_vnd, drm_enabled, status, sheet_status, position, updated_at)
  VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11, ?12, ?13)
  ON CONFLICT (lesson_id) DO UPDATE SET slug = excluded.slug, ${TEXTS.map((name) => `${name} = CASE WHEN ${KEEP} THEN korean_lessons.${name} ELSE excluded.${name} END`).join(', ')}, sheet_hash = CASE WHEN ${KEEP} THEN korean_lessons.sheet_hash ELSE '' END,
    duration_hours = excluded.duration_hours, sync_status = CASE WHEN korean_lessons.price_vnd = excluded.price_vnd THEN korean_lessons.sync_status ELSE 'pending' END, price_vnd = excluded.price_vnd,
    drm_enabled = excluded.drm_enabled, status = CASE WHEN korean_lessons.sheet_status = excluded.sheet_status THEN korean_lessons.status ELSE excluded.status END, sheet_status = excluded.sheet_status, position = excluded.position,
    updated_at = CASE WHEN korean_lessons.slug = excluded.slug AND (${KEEP} OR (${TEXTS.map((name) => `korean_lessons.${name} = excluded.${name}`).join(' AND ')}))
      AND korean_lessons.duration_hours = excluded.duration_hours
      AND korean_lessons.price_vnd = excluded.price_vnd AND (korean_lessons.sheet_status = excluded.sheet_status OR korean_lessons.status = excluded.status) THEN korean_lessons.updated_at ELSE excluded.updated_at END`;

async function sync(env: SuperPromptEnv & SyncEnv, db: Database, actor: string): Promise<Response> {
  let read;
  try {
    read = readLessons(await readTabNamed(env, TAB));
    if (read.lessons.length === 0) throw new SyncError(424, read.bad.length ? 'no_valid_rows' : 'sheet_empty');
  } catch (error) {
    if (!(error instanceof SyncError)) throw error;
    return json({ ok: false, error: error.message, bad: read?.bad ?? [] }, 424);
  }
  const { lessons, bad } = read;
  const now = nowSec();
  // Bài không còn trong Sheet thì gỡ; người đang thuê vẫn đọc hết giờ. Có lại trong Sheet thì theo status của Sheet.
  await db.prepare("UPDATE korean_lessons SET status = 'archived', sheet_status = '', updated_at = ? WHERE sheet_status <> '' AND lesson_id NOT IN (SELECT value FROM json_each(?))").bind(now, JSON.stringify([...lessons, ...bad].map(({ id }) => id))).run();
  // Dòng hỏng thì ngừng bán tới khi sửa xong, nhưng giữ nguyên trạng thái.
  for (const { id, error } of bad) await db.prepare("UPDATE korean_lessons SET sync_status = 'error', sync_error = ? WHERE lesson_id = ?").bind(error, id).run();
  let known: Product[] = [];
  let down: PolarError | null = null;
  try { known = await products(env); } catch (error) { down = error instanceof PolarError ? error : new PolarError('polar_unavailable', true); }
  const results: Array<{ id: string; status: 'synced' | 'error'; error?: string }> = bad.map(({ id, error }) => ({ id, status: 'error', error }));
  for (const lesson of lessons) {
    let error: string | null = null;
    let product: string | null = null;
    try {
      await db.prepare(UPSERT).bind(lesson.id, lesson.slug, lesson.title, lesson.level, lesson.topic, lesson.summary, lesson.content, lesson.hours, lesson.price, lesson.drm ? 1 : 0, lesson.status, lesson.position, now, await textHash(lesson)).run();
      if (down) throw down;
      product = await productFor(env, lesson, known);
      await db.prepare("UPDATE korean_lessons SET polar_product_id = ?, sync_status = 'synced', sync_error = NULL WHERE lesson_id = ? AND price_vnd = ?").bind(product, lesson.id, lesson.price).run();
    } catch (caught) {
      error = caught instanceof PolarError ? caught.message : 'd1_error';
      console.error('[korean-sync]', lesson.id, error);
      // Không chắc sản phẩm trên Polar còn đúng thì không bán.
      await db.prepare("UPDATE korean_lessons SET sync_status = 'error', sync_error = ? WHERE lesson_id = ?").bind(error, lesson.id).run();
    }
    results.push(error ? { id: lesson.id, status: 'error', error } : { id: lesson.id, status: 'synced' });
  }
  await audit(db, actor, 'korean_synced', '', { total: results.length, failed: results.filter((row) => row.status === 'error').length });
  return json({ ok: true, results });
}

// --- Mở bán và gỡ bài ---

interface Stored { id: string; slug: string; title: string; content: string; price: number; status: string }
const STORED = 'SELECT lesson_id AS id, slug, title, content_markdown AS content, price_vnd AS price, status FROM korean_lessons';

/** Kiểm đủ điều kiện, chắc chắn có sản phẩm Polar đúng giá, rồi mới mở bán. Trả mã lỗi, hoặc null khi đã mở. */
async function publishOne(env: SuperPromptEnv, db: Database, row: Stored, known: Product[]): Promise<string | null> {
  if (!row.title.trim() || !row.content.trim()) return 'empty_content';
  if (!SLUG.test(row.slug)) return 'bad_slug';
  if (!(row.price > 0)) return 'bad_price';
  let product: string;
  try { product = await productFor(env, row, known); } catch (error) {
    if (!(error instanceof PolarError)) throw error;
    return error.message;
  }
  // Bài vừa bị lần đồng bộ khác đổi giá hoặc nội dung thì không mở bán bản chưa kiểm.
  const done = await db.prepare(
    `UPDATE korean_lessons SET status = 'published', polar_product_id = ?, sync_status = 'synced', sync_error = NULL, updated_at = ? WHERE lesson_id = ? AND price_vnd = ? AND slug = ? AND content_markdown = ? RETURNING lesson_id`
  ).bind(product, nowSec(), row.id, row.price, row.slug, row.content).first();
  return done ? null : 'changed';
}

async function publish(env: SuperPromptEnv, db: Database, id: string | null, actor: string): Promise<Response> {
  // Mở bán tất cả chỉ lấy bản nháp: bài đã gỡ là do người quản trị chủ động gỡ.
  const rows = (await db.prepare(`${STORED} WHERE ${id ? 'lesson_id = ?1' : "?1 IS NULL AND status = 'draft'"} ORDER BY position`).bind(id).all<Stored>()).results;
  if (id && !rows.length) return fail(404, 'NOT_FOUND');
  let known: Product[] = [];
  try { if (rows.length) known = await products(env); } catch (error) { return fail(424, error instanceof PolarError ? error.message : 'polar_unavailable'); }
  const results: Array<{ id: string; status: 'published' | 'error'; error?: string }> = [];
  for (const row of rows) {
    const error = await publishOne(env, db, row, known);
    if (error) results.push({ id: row.id, status: 'error', error });
    else {
      results.push({ id: row.id, status: 'published' });
      await audit(db, actor, 'korean_published', row.id);
    }
  }
  const [only] = results;
  return id && only.error ? fail(only.error === 'changed' ? 409 : ['empty_content', 'bad_slug', 'bad_price'].includes(only.error) ? 422 : 424, only.error) : json({ ok: true, results });
}

/** Gỡ khỏi trang công khai và ngừng bán ngay. Người đang thuê vẫn đọc hết giờ đã trả tiền. */
async function archive(db: Database, id: string, actor: string): Promise<Response> {
  const row = await db.prepare("UPDATE korean_lessons SET status = 'archived', updated_at = ? WHERE lesson_id = ? RETURNING lesson_id").bind(nowSec(), id).first();
  if (!row) return fail(404, 'NOT_FOUND');
  await audit(db, actor, 'korean_archived', id);
  return json({ ok: true, status: 'archived' });
}

/** Nối lại hoặc sửa giá sản phẩm Polar của một bài. Hỏng thì ngừng bán bài đó, giống lần đồng bộ cả tab. */
async function syncPolar(env: SuperPromptEnv, db: Database, id: string, actor: string): Promise<Response> {
  const row = await db.prepare(`${STORED} WHERE lesson_id = ?`).bind(id).first<Stored>();
  if (!row) return fail(404, 'NOT_FOUND');
  let product: string;
  try { product = await productFor(env, row, await products(env)); } catch (error) {
    if (!(error instanceof PolarError)) throw error;
    await db.prepare("UPDATE korean_lessons SET sync_status = 'error', sync_error = ? WHERE lesson_id = ?").bind(error.message, id).run();
    return fail(424, error.message);
  }
  const done = await db.prepare("UPDATE korean_lessons SET polar_product_id = ?, sync_status = 'synced', sync_error = NULL WHERE lesson_id = ? AND price_vnd = ? RETURNING lesson_id").bind(product, id, row.price).first();
  if (!done) return fail(409, 'changed');
  await audit(db, actor, 'korean_synced', id);
  return json({ ok: true });
}

const LIMITS = { title: 200, level: 40, topic: 60, summary: 600, body: 100_000 } as const;
/**
 * Lưu phần chữ của bài, không đổi trạng thái bán, giá hay slug. updatedAt là bản người soạn đang xem: bài đã đổi
 * ở nơi khác thì từ chối, không ghi đè.
 */
async function save(db: Database, id: string, input: Record<string, unknown>, actor: string): Promise<Response> {
  const text = {} as Record<keyof typeof LIMITS, string>;
  for (const key of Object.keys(LIMITS) as Array<keyof typeof LIMITS>) {
    const value = input[key];
    if (typeof value !== 'string') return fail(400, 'BAD_LESSON');
    text[key] = value.normalize('NFC').replace(/\r\n?/g, '\n').trim();
    if (text[key].length > LIMITS[key]) return fail(422, 'too_long');
  }
  if (!Number.isInteger(input.updatedAt)) return fail(400, 'BAD_LESSON');
  if (!text.title || !text.body) return fail(422, 'empty_content');
  const now = await db.prepare('SELECT title, level, topic, summary_preview AS summary, content_markdown AS content FROM korean_lessons WHERE lesson_id = ?').bind(id).first<Texts>();
  if (!now) return fail(404, 'NOT_FOUND');
  // Lần sửa đầu tiên: bản đang lưu chính là bản của Sheet. updated_at luôn tăng để hai tab không cùng lưu được.
  const row = await db.prepare(
    `UPDATE korean_lessons SET title = ?1, level = ?2, topic = ?3, summary_preview = ?4, content_markdown = ?5, sheet_hash = CASE WHEN sheet_hash = '' THEN ?6 ELSE sheet_hash END,
       updated_at = MAX(?7, updated_at + 1) WHERE lesson_id = ?8 AND updated_at = ?9 RETURNING lesson_id`
  ).bind(text.title, text.level, text.topic, text.summary, text.body, await textHash(now), nowSec(), id, input.updatedAt).first();
  if (!row) return fail(409, 'stale');
  await audit(db, actor, 'korean_saved', id);
  return adminLesson(db, id);
}

async function overview(db: Database): Promise<Response> {
  const now = nowSec();
  const [lessons, rentals] = await Promise.all([
    db.prepare(`SELECT l.lesson_id AS id, l.slug, l.title, l.topic, l.level, l.price_vnd AS price, l.duration_hours AS hours, l.drm_enabled AS drm, l.status, l.sync_status AS sync, l.sync_error AS error, l.polar_product_id AS product, l.updated_at AS updatedAt,
        (SELECT COUNT(*) FROM korean_lesson_rentals r WHERE r.lesson_id = l.lesson_id AND r.started_at IS NOT NULL) AS sold FROM korean_lessons l ORDER BY l.position, l.lesson_id LIMIT 500`).bind().all(),
    db.prepare(`SELECT r.lesson_id AS lesson, r.order_id AS "order", r.buyer_email AS email, substr(r.session_id, 1, 8) AS account, CASE WHEN r.status = 'active' AND r.expires_at <= ? THEN 'expired' ELSE r.status END AS status, r.started_at AS startedAt, r.expires_at AS expiresAt
        FROM korean_lesson_rentals r WHERE r.started_at IS NOT NULL OR r.order_id IS NOT NULL ORDER BY r.created_at DESC LIMIT 100`).bind(now).all(),
  ]);
  return json({ ok: true, now, lessons: lessons.results, rentals: rentals.results });
}

/** Xem trước: toàn bộ nội dung cho quản trị viên, kể cả bản nháp. Không đụng tới quyền xem của trang công khai. */
async function adminLesson(db: Database, id: string): Promise<Response> {
  const lesson = await db.prepare(`SELECT lesson_id AS id, slug, title, topic, level, summary_preview AS summary, content_markdown AS body, price_vnd AS price, duration_hours AS hours, status,
    drm_enabled AS drm, sync_status AS sync, sync_error AS error, polar_product_id AS product, updated_at AS updatedAt, sheet_hash <> '' AS edited FROM korean_lessons WHERE lesson_id = ?`).bind(id).first();
  return lesson ? json({ ok: true, lesson }) : fail(404, 'NOT_FOUND');
}

/** `/super-prompt-admin/api/korean*`. Trả null khi không phải đường dẫn của phần này. Chỉ gọi sau khi cổng đã xác nhận phiên admin. */
export async function koreanAdmin(env: SuperPromptEnv & SyncEnv, db: Database, method: string, route: string, actor: string, body: Record<string, unknown> = {}): Promise<Response | null> {
  if (method === 'GET' && route === '/korean') return overview(db);
  const lesson = /^\/korean\/lessons\/([A-Z0-9][A-Z0-9-]{1,30})$/.exec(route);
  if (method === 'GET' && lesson) return adminLesson(db, lesson[1]);
  if (method !== 'POST') return null;
  if (route === '/korean/sync') return sync(env, db, actor);
  if (route === '/korean/publish-all') return publish(env, db, null, actor);
  const [, id, action] = /^\/korean\/lessons\/([A-Z0-9][A-Z0-9-]{1,30})\/(publish|archive|save|sync-polar)$/.exec(route) ?? [];
  if (action === 'publish') return publish(env, db, id, actor);
  if (action === 'archive') return archive(db, id, actor);
  if (action === 'save') return save(db, id, body, actor);
  if (action === 'sync-polar') return syncPolar(env, db, id, actor);
  return null;
}
