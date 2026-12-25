/**
 * Mã giảm giá (`/super-prompt-admin/api/prompt-codes`): tạo, đối chiếu và tắt trên Polar Discounts.
 *
 * Khách nhập mã ở trang thanh toán của Polar và Polar tự trừ tiền, nên mã chỉ có thật khi nằm trên Polar.
 * `synced` chỉ được ghi khi Polar đã trả về mã giảm giá. Lúc tạo thì giữ chỗ trong D1 trước, rồi mới gọi Polar:
 *   Polar từ chối:          bỏ chỗ đã giữ, báo đúng lý do;
 *   không rõ đã nhận chưa: để `error`; lần xem sau tìm lại trên Polar bằng metadata.prompt_code_id.
 *
 * Discount codes. Polar owns the discount; D1 only maps a code to its Polar discount ID.
 */
import { type Database, type Plan, type SuperPromptEnv, fail, json, loadPlans, nowSec, polarFetch } from './superPrompt.ts';
import { audit } from './superPromptDrm.ts';

/** Polar chỉ nhận chữ và số, không nhận "-" hay "_". */
const CODE = /^[A-Z0-9]{3,32}$/;
const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** Ghim bản API, vì `amounts` thay cho `amount` + `currency` ở các bản mới. */
const VERSION = { 'polar-version': '2027-01' };
/** Lệnh gọi Polar dừng sau 8 giây, nên quá mốc này mà vẫn `pending` là đã đứt giữa chừng. */
const PENDING_FOR = 60;
const MAX_PAGES = 20;

interface CodeRow {
  id: string; code: string; kind: 'percentage' | 'fixed'; value: number; currency: string; productId: string | null; maxRedemptions: number | null;
  startsAt: number | null; endsAt: number | null; polarId: string | null; status: 'pending' | 'synced' | 'error' | 'disabled'; error: string | null; redemptions: number; createdAt: number;
}
interface Discount {
  id: string; code: string | null; type: string; basis_points?: number; amounts?: Record<string, number>; redemptions_count: number;
  max_redemptions: number | null; starts_at: string | null; ends_at: string | null; metadata?: Record<string, unknown>;
}
const COLUMNS = `id, code, kind, value, currency, product_id AS productId, max_redemptions AS maxRedemptions, starts_at AS startsAt, ends_at AS endsAt,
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

async function discounts(env: SuperPromptEnv): Promise<Discount[]> {
  const found: Discount[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const { status, data } = await polarCall(env, `/v1/discounts/?${new URLSearchParams({ limit: '100', page: String(page) })}`);
    const body = data as { items?: Discount[]; pagination?: { max_page?: number } } | null;
    if (status !== 200 || !Array.isArray(body?.items)) throw new PolarError('polar_unavailable', true);
    found.push(...body.items);
    if (page >= (body.pagination?.max_page ?? 1)) return found;
  }
  // Thiếu trang thì không được kết luận mã nào đã mất.
  throw new PolarError('polar_unavailable', true);
}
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
  const same = found.type === row.kind && found.code?.toUpperCase() === row.code && value !== undefined && value > 0;
  // Đã tắt ở đây mà Polar vẫn còn: phải hiện ra để tắt lại.
  const error = row.status === 'disabled' ? 'still_on_polar' : same ? null : 'changed_on_polar';
  const next = { status: error ? 'error' : 'synced', error, value: same ? value : row.value, max: found.max_redemptions, starts: seconds(found.starts_at), ends: seconds(found.ends_at), used: found.redemptions_count };
  if (row.polarId === found.id && row.status === next.status && row.error === next.error && row.value === next.value && row.maxRedemptions === next.max && row.startsAt === next.starts && row.endsAt === next.ends && row.redemptions === next.used) return;
  await db.prepare(
    `UPDATE OR IGNORE super_prompt_codes SET polar_discount_id = ?, status = ?, error = ?, value = ?, max_redemptions = ?, starts_at = ?, ends_at = ?, redemptions = ?, updated_at = ? WHERE id = ? AND status = ?`
  ).bind(found.id, next.status, next.error, next.value, next.max, next.starts, next.ends, next.used, now, row.id, row.status).run();
}

const rowsOf = async (db: Database): Promise<CodeRow[]> => (await db.prepare(`SELECT ${COLUMNS} FROM super_prompt_codes ORDER BY status = 'disabled', created_at DESC LIMIT 500`).all<CodeRow>()).results;

async function planOf(env: SuperPromptEnv): Promise<Plan | null> {
  try {
    return (await loadPlans(env))[0] ?? null;
  } catch {
    throw new PolarError('polar_unavailable', true);
  }
}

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
  const plan = await planOf(env).catch(() => null);
  return json({ ok: true, polarError, plan: plan && { name: plan.name, amount: plan.amount, currency: plan.currency }, codes: rows });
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
  if (input.scope !== undefined && input.scope !== 'product' && input.scope !== 'organization') return fail(400, 'bad_scope');

  let plan: Plan | null;
  try { plan = await planOf(env); } catch (error) { return refuse(error); }
  if (!plan) return fail(409, 'no_plan');
  if (type === 'fixed' && (value as number) >= plan.amount) return fail(400, 'amount_too_high');

  const id = crypto.randomUUID();
  const currency = plan.currency.toLowerCase();
  // 10% là 1000 basis points; VND không có đơn vị lẻ nên số tiền gửi đi đúng bằng số đồng.
  const units = type === 'percentage' ? (value as number) * 100 : (value as number);
  const productId = input.scope === 'organization' ? null : plan.id;
  const [max, starts, ends] = [maxRedemptions ?? null, startsAt ?? null, endsAt ?? null];
  const held = await db.prepare(
    `INSERT INTO super_prompt_codes (id, code, kind, value, currency, product_id, max_redemptions, starts_at, ends_at, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10) ON CONFLICT DO NOTHING RETURNING id`
  ).bind(id, code, type, units, currency, productId, max, starts, ends, now).first();
  if (!held) return fail(409, 'duplicate_code');

  let made: Discount;
  try {
    const { status, data } = await polarCall(env, '/v1/discounts/', {
      method: 'POST',
      body: JSON.stringify({
        name: code, code, type, duration: 'once',
        ...(type === 'percentage' ? { basis_points: units } : { amounts: { [currency]: units } }),
        products: productId ? [productId] : null, max_redemptions: max, starts_at: iso(starts), ends_at: iso(ends),
        metadata: { app: 'super-prompt', prompt_code_id: id },
      }),
    });
    made = data as Discount;
    if (status !== 201 || !ID.test(String(made?.id)) || made.code?.toUpperCase() !== code || valueOf(made, currency) !== units) throw new PolarError('polar_unavailable', true);
  } catch (error) {
    if (error instanceof PolarError && !error.unsure) await db.prepare('DELETE FROM super_prompt_codes WHERE id = ? AND polar_discount_id IS NULL').bind(id).run();
    else await db.prepare("UPDATE super_prompt_codes SET status = 'error', error = 'polar_unavailable', updated_at = ? WHERE id = ? AND status = 'pending'").bind(nowSec(), id).run();
    return refuse(error);
  }
  await db.prepare("UPDATE super_prompt_codes SET status = 'synced', error = NULL, polar_discount_id = ?, updated_at = ? WHERE id = ?").bind(made.id, nowSec(), id).run();
  await audit(db, actor, 'code_created', code, { type, value: units, currency });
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
  if (route === '/prompt-codes') return method === 'GET' ? list(env, db) : method === 'POST' ? create(env, db, input, actor) : fail(405, 'METHOD_NOT_ALLOWED');
  const id = /^\/prompt-codes\/([0-9a-f-]{36})$/.exec(route)?.[1];
  if (!id || !ID.test(id)) return null;
  return method === 'DELETE' ? disable(env, db, id, actor) : fail(405, 'METHOD_NOT_ALLOWED');
}
