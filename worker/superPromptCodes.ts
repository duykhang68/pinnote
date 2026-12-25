/**
 * Mã giảm giá (`/super-prompt-admin/api/prompt-codes`): tạo, đối chiếu và tắt trên Polar Discounts.
 * Danh sách sản phẩm để chọn (`/super-prompt-admin/api/polar/products`) luôn lấy từ Polar; Polar lỗi thì báo lỗi, không có danh sách dự phòng.
 *
 * Khách nhập mã ở trang thanh toán của Polar và Polar tự trừ tiền, nên mã chỉ có thật khi nằm trên Polar.
 * `synced` chỉ được ghi khi Polar đã trả về mã giảm giá. Lúc tạo thì giữ chỗ trong D1 trước, rồi mới gọi Polar:
 *   Polar từ chối:          bỏ chỗ đã giữ, báo đúng lý do;
 *   không rõ đã nhận chưa: để `error`; lần xem sau tìm lại trên Polar bằng metadata.prompt_code_id.
 *
 * Discount codes. Polar owns the discount; D1 only maps a code to its Polar discount ID.
 */
import { type Database, type SuperPromptEnv, fail, json, nowSec, polarFetch } from './superPrompt.ts';
import { audit } from './superPromptDrm.ts';

/** Polar chỉ nhận chữ và số, không nhận "-" hay "_". */
const CODE = /^[A-Z0-9]{3,32}$/;
const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** Ghim bản API, vì `amounts` thay cho `amount` + `currency` ở các bản mới. */
const VERSION = { 'polar-version': '2027-01' };
/** Lệnh gọi Polar dừng sau 8 giây, nên quá mốc này mà vẫn `pending` là đã đứt giữa chừng. */
const PENDING_FOR = 60;
const MAX_PAGES = 20;
const FEED_TTL = 45;
const MAX_PRODUCTS = 50;

interface Target { id: string; name: string }
interface CodeRow {
  id: string; code: string; kind: 'percentage' | 'fixed'; value: number; currency: string; products: string | null; maxRedemptions: number | null;
  startsAt: number | null; endsAt: number | null; polarId: string | null; status: 'pending' | 'synced' | 'error' | 'disabled'; error: string | null; redemptions: number; createdAt: number;
}
interface Discount {
  id: string; code: string | null; type: string; basis_points?: number; amounts?: Record<string, number>; redemptions_count: number;
  max_redemptions: number | null; starts_at: string | null; ends_at: string | null; metadata?: Record<string, unknown>;
  /** Rỗng là áp dụng cho mọi sản phẩm. */
  products?: Target[];
}
const COLUMNS = `id, code, kind, value, currency, products, max_redemptions AS maxRedemptions, starts_at AS startsAt, ends_at AS endsAt,
  polar_discount_id AS polarId, status, error, redemptions, created_at AS createdAt`;

/** `unsure`: không biết Polar đã làm hay chưa (mất mạng, quá giờ, lỗi 5xx). */
export class PolarError extends Error {
  readonly unsure: boolean;
  readonly detail: string;
  constructor(code: string, unsure = false, detail = '') {
    super(code);
    this.unsure = unsure;
    this.detail = detail;
  }
}

/** Gọi Polar bằng bản API đã ghim. 404 được trả về, lỗi khác được ném ra; scope là mã báo khi token thiếu quyền. */
export async function polarCall(env: SuperPromptEnv, path: string, init: RequestInit = {}, scope = 'missing_polar_discount_scope'): Promise<{ status: number; data: unknown }> {
  let res: Response;
  let data: unknown;
  try {
    res = await polarFetch(env, path, { ...init, headers: VERSION });
    data = res.status === 204 ? null : await res.json().catch(() => null);
  } catch (error) {
    if (error instanceof Error && error.message === 'POLAR_NOT_CONFIGURED') throw new PolarError('polar_not_configured');
    throw new PolarError('polar_unavailable', true);
  }
  if (res.ok || res.status === 404) return { status: res.status, data };
  if (res.status === 401) throw new PolarError('polar_unauthorized');
  if (res.status === 403) throw new PolarError(scope);
  if (res.status === 429) throw new PolarError('polar_unavailable');
  if (res.status >= 500) throw new PolarError('polar_unavailable', true);
  const detail = (data as { detail?: unknown } | null)?.detail;
  const text = Array.isArray(detail) ? detail.map((item: { msg?: unknown }) => String(item?.msg ?? '')).join(' ') : '';
  throw /already exists/i.test(text) ? new PolarError('duplicate_code') : new PolarError('polar_rejected', false, text.slice(0, 200));
}

/** Không dùng 401 (trang sẽ tải lại) hay 502 (Cloudflare thay nội dung phản hồi). */
function refuse(error: unknown): Response {
  const known = error instanceof PolarError ? error : new PolarError('polar_unavailable', true);
  console.error('[super-prompt-codes]', known.message);
  return json({ ok: false, error: known.message, ...(known.detail ? { detail: known.detail } : {}) }, known.message === 'duplicate_code' ? 409 : known.message === 'polar_rejected' ? 422 : 424);
}

async function pages<T>(env: SuperPromptEnv, path: string, query: Record<string, string> = {}, scope?: string): Promise<T[]> {
  const found: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const { status, data } = await polarCall(env, `${path}?${new URLSearchParams({ ...query, limit: '100', page: String(page) })}`, {}, scope);
    const body = data as { items?: T[]; pagination?: { max_page?: number } } | null;
    if (status !== 200 || !Array.isArray(body?.items)) throw new PolarError('polar_unavailable', true);
    found.push(...body.items);
    if (page >= (body.pagination?.max_page ?? 1)) return found;
  }
  // Thiếu trang thì không được kết luận mã hay sản phẩm nào đã mất.
  throw new PolarError('polar_unavailable', true);
}
const discounts = (env: SuperPromptEnv): Promise<Discount[]> => pages(env, '/v1/discounts/');

// --- Sản phẩm đang bán trên Polar ---

interface Price { amount_type?: string; price_amount?: number; price_currency?: string; is_archived?: boolean }
interface Product { id: string; name: string; is_archived?: boolean; organization_id?: string; metadata?: Record<string, unknown>; prices?: Price[] }
interface Feed { at: number; items: Product[] }
let feed: Feed | null = null;

/** Lưu đệm 45 giây trong bộ nhớ của Worker. Chỉ lưu khi Polar trả đủ; lỗi thì ném ra, không dùng lại danh sách cũ. */
async function productFeed(env: SuperPromptEnv, force = false): Promise<Feed> {
  if (!force && feed && nowSec() - feed.at < FEED_TTL) return feed;
  feed = null;
  const items = (await pages<Product>(env, '/v1/products/', { is_archived: 'false' }, 'missing_polar_product_scope'))
    .filter((item) => item.is_archived !== true && (!env.POLAR_ORGANIZATION_ID || item.organization_id === env.POLAR_ORGANIZATION_ID));
  feed = { at: nowSec(), items };
  return feed;
}

/** Khách trả VND khi sản phẩm có giá VND, còn lại theo giá cố định đầu tiên. Sản phẩm không có giá cố định thì trả null. */
function priceOf(product: Product): { amount: number; currency: string } | null {
  const fixed = (product.prices ?? []).filter((item) => item.amount_type === 'fixed' && item.is_archived !== true);
  const price = fixed.find((item) => item.price_currency?.toLowerCase() === 'vnd') ?? fixed[0];
  return typeof price?.price_amount === 'number' && price.price_currency ? { amount: price.price_amount, currency: price.price_currency.toUpperCase() } : null;
}

const GROUPS = ['super-prompt', 'korean', 'other'];

async function products(env: SuperPromptEnv, db: Database, force: boolean): Promise<Response> {
  let current: Feed;
  try { current = await productFeed(env, force); } catch (error) { return refuse(error); }
  const { results } = await db.prepare('SELECT lesson_id AS id, title, status, position, polar_product_id AS product FROM korean_lessons WHERE polar_product_id IS NOT NULL')
    .bind().all<{ id: string; title: string; status: string; position: number; product: string }>();
  const lessons = new Map(results.map((lesson) => [lesson.product, lesson]));
  const items = current.items.map((item) => {
    const lesson = lessons.get(item.id);
    const group = lesson || item.metadata?.type === 'korean_lesson' ? 'korean' : item.metadata?.app === 'super-prompt' ? 'super-prompt' : 'other';
    // Tên trên Polar bị cắt ở 64 ký tự, nên bài học lấy tên đầy đủ trong D1.
    return { id: item.id, name: lesson ? `${lesson.id} · ${lesson.title}` : item.name, group, lessonId: lesson?.id ?? null, onSale: group !== 'korean' || lesson?.status === 'published', position: lesson?.position ?? 0, ...(priceOf(item) ?? { amount: null, currency: null }) };
  }).sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.position - b.position || a.name.localeCompare(b.name));
  return json({ ok: true, fetchedAt: current.at, ttl: FEED_TTL, products: items.map(({ position: _, ...item }) => item) });
}

// --- Đối chiếu ---

const targetsOf = (row: CodeRow): Target[] => (row.products ? (JSON.parse(row.products) as Target[]) : []);
const sameTargets = (a: ReadonlyArray<{ id: string }>, b: ReadonlyArray<{ id: string }>): boolean => a.length === b.length && a.every(({ id }) => b.some((item) => item.id === id));
const stored = (list: Target[]): string | null => (list.length ? JSON.stringify(list.map(({ id, name }) => ({ id, name }))) : null);
const pick = (list: Discount[], row: CodeRow): Discount | undefined => list.find((item) => item.id === row.polarId) ?? list.find((item) => item.metadata?.prompt_code_id === row.id);

const seconds = (value: string | null): number | null => (value ? Math.floor(Date.parse(value) / 1000) : null);
const valueOf = (item: Discount, currency: string): number | undefined => (item.type === 'percentage' ? item.basis_points : item.amounts?.[currency]);

/** Đưa một dòng trong D1 về đúng với Polar. */
async function reconcile(db: Database, row: CodeRow, list: Discount[], now: number): Promise<void> {
  const found = pick(list, row);
  if (!found) {
    if (row.status === 'disabled' || (row.status === 'pending' && now - row.createdAt < PENDING_FOR)) return;
    const error = row.polarId ? 'missing_on_polar' : 'not_created';
    if (row.status !== 'error' || row.error !== error) await db.prepare("UPDATE super_prompt_codes SET status = 'error', error = ?, updated_at = ? WHERE id = ? AND status = ?").bind(error, now, row.id, row.status).run();
    return;
  }
  const value = valueOf(found, row.currency);
  // Mã riêng một sản phẩm mà trên Polar mất danh sách thì thành giảm giá mọi sản phẩm, nên phải báo lệch.
  const scoped = Array.isArray(found.products) && sameTargets(found.products, targetsOf(row));
  const same = found.type === row.kind && found.code?.toUpperCase() === row.code && value !== undefined && value > 0 && scoped;
  // Đã tắt ở đây mà Polar vẫn còn: phải hiện ra để tắt lại.
  const error = row.status === 'disabled' ? 'still_on_polar' : same ? null : 'changed_on_polar';
  const next = { status: error ? 'error' : 'synced', error, value: same ? value : row.value, max: found.max_redemptions, starts: seconds(found.starts_at), ends: seconds(found.ends_at), used: found.redemptions_count, products: scoped ? stored(found.products ?? []) : row.products };
  if (row.polarId === found.id && row.status === next.status && row.error === next.error && row.value === next.value && row.maxRedemptions === next.max && row.startsAt === next.starts && row.endsAt === next.ends && row.redemptions === next.used && row.products === next.products) return;
  await db.prepare(
    `UPDATE OR IGNORE super_prompt_codes SET polar_discount_id = ?, status = ?, error = ?, value = ?, max_redemptions = ?, starts_at = ?, ends_at = ?, redemptions = ?, products = ?, updated_at = ? WHERE id = ? AND status = ?`
  ).bind(found.id, next.status, next.error, next.value, next.max, next.starts, next.ends, next.used, next.products, now, row.id, row.status).run();
}

const rowsOf = async (db: Database): Promise<CodeRow[]> => (await db.prepare(`SELECT ${COLUMNS} FROM super_prompt_codes ORDER BY status = 'disabled', created_at DESC LIMIT 500`).all<CodeRow>()).results;

async function list(env: SuperPromptEnv, db: Database): Promise<Response> {
  let rows = await rowsOf(db);
  let polarError: string | null = null;
  try {
    const remote = await discounts(env);
    for (const row of rows) await reconcile(db, row, remote, nowSec());
    rows = await rowsOf(db);
  } catch (error) {
    if (!(error instanceof PolarError)) throw error;
    console.error('[super-prompt-codes]', error.message);
    polarError = error.message;
    // Chưa hỏi được Polar thì không nói là đang đồng bộ.
    rows = rows.map((row) => (row.status === 'synced' ? { ...row, status: 'error', error: error.message } : row));
  }
  return json({ ok: true, polarError, codes: rows.map((row) => ({ ...row, products: targetsOf(row) })) });
}

const optional = (value: unknown, low: number, high: number): value is number | null | undefined => value == null || (Number.isSafeInteger(value) && (value as number) >= low && (value as number) <= high);
const iso = (value: number | null): string | null => (value === null ? null : new Date(value * 1000).toISOString());

/** 8 ký tự ngẫu nhiên, bỏ 0, O, 1, I vì dễ đọc nhầm. 32 ký tự nên chia byte không bị lệch. */
function randomCode(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => letters[byte % letters.length]).join('');
}

async function create(env: SuperPromptEnv, db: Database, input: Record<string, unknown>, actor: string): Promise<Response> {
  const now = nowSec();
  const typed = input.code === undefined ? '' : input.code;
  // Để trống thì tự sinh; có nhập thì dùng đúng mã đã nhập.
  const code = typeof typed !== 'string' ? '' : typed.trim().toUpperCase() || randomCode();
  const { type, value, maxRedemptions, startsAt, endsAt } = input;
  if (!CODE.test(code)) return fail(400, 'bad_code');
  if (type !== 'percentage' && type !== 'fixed') return fail(400, 'bad_type');
  if (!Number.isSafeInteger(value) || (value as number) < 1 || (type === 'percentage' && (value as number) > 100)) return fail(400, 'bad_value');
  if (!optional(maxRedemptions, 1, 2_147_483_647)) return fail(400, 'bad_limit');
  if (!optional(startsAt, 0, 4_102_444_800) || !optional(endsAt, now + 60, 4_102_444_800) || (startsAt != null && endsAt != null && startsAt >= endsAt)) return fail(400, 'bad_dates');
  // Phải nói rõ: hoặc mọi sản phẩm, hoặc danh sách sản phẩm. Thiếu danh sách không bao giờ được hiểu là mọi sản phẩm.
  const ids = input.product_ids;
  if (input.scope === 'organization' ? ids !== undefined : input.scope !== undefined || !Array.isArray(ids) || ids.length < 1 || ids.length > MAX_PRODUCTS || !ids.every((item) => typeof item === 'string' && ID.test(item)) || new Set(ids).size !== ids.length) return fail(400, 'bad_scope');
  const wanted = (ids ?? []) as string[];

  let targets: Product[];
  try {
    const find = async (force: boolean): Promise<Product[]> => {
      const { items } = await productFeed(env, force);
      return wanted.length ? items.filter((item) => wanted.includes(item.id)) : items;
    };
    targets = await find(false);
    // Sản phẩm vừa tạo có thể chưa có trong bộ đệm.
    if (targets.length < wanted.length) targets = await find(true);
  } catch (error) { return refuse(error); }
  if (targets.length < wanted.length) return fail(409, 'unknown_product');

  let currency = 'vnd';
  if (type === 'fixed') {
    // Số tiền chỉ trừ được ở đúng loại tiền của nó. Mã cho mọi sản phẩm tính bằng VND.
    const all = targets.map(priceOf);
    const prices = wanted.length ? all : all.filter((price) => price?.currency === 'VND');
    const first = prices[0];
    if (!first || prices.some((price) => price?.currency !== first.currency)) return fail(409, 'no_price');
    if (prices.some((price) => (value as number) >= price!.amount)) return fail(400, 'amount_too_high');
    currency = first.currency.toLowerCase();
  }

  const id = crypto.randomUUID();
  // 10% là 1000 basis points; số tiền đã ở đơn vị nhỏ nhất của loại tiền (VND: đồng, USD: cent).
  const units = type === 'percentage' ? (value as number) * 100 : (value as number);
  const chosen = wanted.length ? stored(targets) : null;
  const [max, starts, ends] = [maxRedemptions ?? null, startsAt ?? null, endsAt ?? null];
  const held = await db.prepare(
    `INSERT INTO super_prompt_codes (id, code, kind, value, currency, product_id, max_redemptions, starts_at, ends_at, created_at, updated_at, products)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10, ?11) ON CONFLICT DO NOTHING RETURNING id`
  ).bind(id, code, type, units, currency, wanted.length === 1 ? wanted[0] : null, max, starts, ends, now, chosen).first();
  if (!held) return fail(409, 'duplicate_code');

  let made: Discount;
  try {
    const { status, data } = await polarCall(env, '/v1/discounts/', {
      method: 'POST',
      body: JSON.stringify({
        name: code, code, type, duration: 'once',
        ...(type === 'percentage' ? { basis_points: units } : { amounts: { [currency]: units } }),
        products: wanted.length ? wanted : null, max_redemptions: max, starts_at: iso(starts), ends_at: iso(ends),
        metadata: { app: 'super-prompt', prompt_code_id: id },
      }),
    });
    made = data as Discount;
    if (status !== 201 || !ID.test(String(made?.id)) || made.code?.toUpperCase() !== code || valueOf(made, currency) !== units
      || !Array.isArray(made.products) || !sameTargets(made.products, wanted.map((item) => ({ id: item })))) throw new PolarError('polar_unavailable', true);
  } catch (error) {
    if (error instanceof PolarError && !error.unsure) await db.prepare('DELETE FROM super_prompt_codes WHERE id = ? AND polar_discount_id IS NULL').bind(id).run();
    else await db.prepare("UPDATE super_prompt_codes SET status = 'error', error = 'polar_unavailable', updated_at = ? WHERE id = ? AND status = 'pending'").bind(nowSec(), id).run();
    return refuse(error);
  }
  await db.prepare("UPDATE super_prompt_codes SET status = 'synced', error = NULL, polar_discount_id = ?, updated_at = ? WHERE id = ?").bind(made.id, nowSec(), id).run();
  await audit(db, actor, 'code_created', code, { type, value: units, currency, products: wanted.length || 'all' });
  return json({ ok: true, id, code, polarId: made.id, status: 'synced' }, 201);
}

/** Polar không có nút tắt, nên tắt là xóa mã giảm giá trên Polar. D1 chỉ đổi sau khi Polar đã xóa xong. */
async function disable(env: SuperPromptEnv, db: Database, id: string, actor: string): Promise<Response> {
  const row = await db.prepare(`SELECT ${COLUMNS} FROM super_prompt_codes WHERE id = ? AND status <> 'disabled'`).bind(id).first<CodeRow>();
  if (!row) return fail(404, 'NOT_FOUND');
  if (row.status === 'pending' && nowSec() - row.createdAt < PENDING_FOR) return fail(409, 'code_busy');
  try {
    const target = row.polarId ?? pick(await discounts(env), row)?.id;
    // 404: đã bị xóa thẳng trên Polar.
    if (target) await polarCall(env, `/v1/discounts/${encodeURIComponent(target)}`, { method: 'DELETE' });
  } catch (error) {
    return refuse(error);
  }
  await db.prepare("UPDATE super_prompt_codes SET status = 'disabled', error = NULL, updated_at = ? WHERE id = ?").bind(nowSec(), id).run();
  await audit(db, actor, 'code_disabled', row.code);
  return json({ ok: true, status: 'disabled' });
}

/** Trả null khi không phải đường dẫn của phần này. Chỉ gọi sau khi cổng đã xác nhận phiên admin và Origin. */
export async function codesAdmin(env: SuperPromptEnv, db: Database, method: string, route: string, input: Record<string, unknown>, actor: string): Promise<Response | null> {
  if (route === '/polar/products') return method === 'GET' ? products(env, db, input.refresh === '1') : fail(405, 'METHOD_NOT_ALLOWED');
  if (route === '/prompt-codes') return method === 'GET' ? list(env, db) : method === 'POST' ? create(env, db, input, actor) : fail(405, 'METHOD_NOT_ALLOWED');
  const id = /^\/prompt-codes\/([0-9a-f-]{36})$/.exec(route)?.[1];
  if (!id || !ID.test(id)) return null;
  return method === 'DELETE' ? disable(env, db, id, actor) : fail(405, 'METHOD_NOT_ALLOWED');
}
