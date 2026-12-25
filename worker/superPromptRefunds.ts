/**
 * Yêu cầu hoàn tiền (`/api/super-prompt/refund-request`): đối chiếu với Rental terms rồi mới gọi Polar.
 *
 * Tiền chỉ tự động được hoàn khi server TỰ chứng minh được một trong hai trường hợp:
 *   duplicate_payment: cùng khách, cùng MỘT prompt, có đơn đã trả khác cách đơn này không quá 1 giờ;
 *   provider_fault:    đơn đã trả mà lượt thuê chưa từng mở.
 * Lời khách kể không phải bằng chứng: mọi trường hợp còn lại chờ người xem (`manual_review`).
 *
 * Chống hoàn hai lần: mỗi đơn một dòng, chuyển sang `refunding` bằng một câu lệnh nguyên tử trước khi gọi
 * Polar, và hai đơn trùng nhau dùng chung `pair_key`. Không biết chắc Polar đã nhận hay chưa thì
 * dừng ở chờ người xem, không gửi lại. Người xem quyết định ở mục Refunds của trang quản trị (`refundsAdmin`).
 */
import { type Database, type SuperPromptEnv, fail, json, nowSec, polar, polarFetch } from './superPrompt.ts';
import { type Visitor, audit, superPromptRefund } from './superPromptDrm.ts';

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const REASONS = { duplicate_payment: 'duplicate', provider_fault: 'service_disruption' } as const;
type Reason = keyof typeof REASONS;
type Decision = 'eligible' | 'manual_review' | 'ineligible';
interface Verdict { decision: Decision; rule: string; pair?: string }

const DUPLICATE_WINDOW = 3600;
/** Webhook có thể tới chậm: chưa đủ thời gian này thì chưa kết luận là lỗi mở khóa. */
const UNLOCK_GRACE = 600;
const MAX_AGE = 30 * 86_400;
const AUTO_PER_DAY = 5;
const TRIES_PER_HOUR = 6;

export interface Order {
  id: string; status: string; checkout_id: string | null; product_id: string | null; customer_id: string; created_at: string; currency: string;
  net_amount: number; total_amount?: number; invoice_number?: string; refunded_amount: number; refundable_amount?: number;
  customer?: { email?: string }; product?: { organization_id?: string; metadata?: Record<string, unknown> } | null;
}
const timeOf = (order: Order): number => Math.floor(Date.parse(order.created_at) / 1000);
export const isOurs = (order: Order, env: SuperPromptEnv): boolean => order.product?.metadata?.app === 'super-prompt'
  && (!env.POLAR_ORGANIZATION_ID || order.product.organization_id === undefined || order.product.organization_id === env.POLAR_ORGANIZATION_ID);

/** Nhận mã đơn hoặc mã thanh toán. null khi Polar không có; lỗi khác được ném ra. */
export async function findOrder(env: SuperPromptEnv, code: string): Promise<Order | null> {
  try {
    return (await polar(env, `/v1/orders/${code}`)) as unknown as Order;
  } catch (error) {
    if (!(error instanceof Error) || !/^POLAR_HTTP_(?:404|422)$/.test(error.message)) throw error;
  }
  const list = (await polar(env, `/v1/orders/?${new URLSearchParams({ checkout_id: code, limit: '1' })}`)).items as Order[] | undefined;
  return list?.[0] ?? null;
}

/** Giới hạn số lần tra đơn theo IP, dùng chung cho hoàn tiền và trang tài khoản. */
export async function tooManyTries(db: Database, visitor: Visitor): Promise<boolean> {
  const now = nowSec();
  await db.prepare('DELETE FROM refund_attempts WHERE at < ?').bind(now - 86_400).run();
  const tries = await db.prepare('SELECT COUNT(*) AS n FROM refund_attempts WHERE ip_hash = ? AND at > ?').bind(visitor.ip, now - 3600).first<{ n: number }>();
  if ((tries?.n ?? 0) >= TRIES_PER_HOUR) return true;
  await db.prepare('INSERT INTO refund_attempts (ip_hash, at) VALUES (?, ?)').bind(visitor.ip, now).run();
  return false;
}

/** Đối chiếu điều khoản. Chỉ dùng dữ liệu của Polar và D1. */
async function evaluate(env: SuperPromptEnv, db: Database, order: Order, reason: Reason): Promise<Verdict> {
  const now = nowSec();
  if (order.status !== 'paid' || order.refunded_amount > 0) return { decision: 'manual_review', rule: 'order_not_plain_paid' };
  if (now - timeOf(order) > MAX_AGE) return { decision: 'manual_review', rule: 'order_too_old' };
  if (reason === 'duplicate_payment') {
    const query = new URLSearchParams({ customer_id: order.customer_id, product_id: order.product_id ?? '', limit: '100' });
    const others = ((await polar(env, `/v1/orders/?${query}`)).items as Order[] | undefined ?? [])
      .filter((other) => other.id !== order.id && other.customer_id === order.customer_id && other.product_id === order.product_id && other.status === 'paid' && other.refunded_amount === 0
        && Math.abs(timeOf(other) - timeOf(order)) <= DUPLICATE_WINDOW)
      .sort((a, b) => timeOf(a) - timeOf(b) || a.id.localeCompare(b.id));
    // Mỗi đơn mở một prompt: hai đơn cho hai prompt khác nhau là mua hai lần, không phải trả trùng.
    const promptOf = async (item: Order): Promise<string | null> => (await db.prepare('SELECT prompt_id AS id FROM rental_sessions WHERE order_id = ? OR checkout_id = ? LIMIT 1').bind(item.id, item.checkout_id).first<{ id: string | null }>())?.id ?? null;
    const wanted = await promptOf(order);
    for (const other of others) {
      if (wanted === null || (await promptOf(other)) !== wanted) continue;
      // Đơn kia phải còn được giữ lại, nếu không khách mất cả hai lượt mà vẫn được hoàn hết.
      const leaving = await db.prepare("SELECT 1 AS yes FROM refund_requests WHERE order_id = ? AND status IN ('refunding', 'refunded')").bind(other.id).first();
      if (!leaving) return { decision: 'eligible', rule: 'duplicate_verified', pair: [order.id, other.id].sort().join('|') };
    }
    return { decision: 'ineligible', rule: 'no_duplicate_found' };
  }
  const rental = await db.prepare('SELECT started_at AS startedAt FROM rental_sessions WHERE order_id = ? OR checkout_id = ? LIMIT 1').bind(order.id, order.checkout_id).first<{ startedAt: number | null }>();
  if (rental?.startedAt != null) return { decision: 'manual_review', rule: 'rental_was_opened' };
  if (now - timeOf(order) < UNLOCK_GRACE) return { decision: 'ineligible', rule: 'still_opening' };
  return { decision: 'eligible', rule: 'never_unlocked' };
}

interface Row { id: string; status: string; decision: string; rule: string; syncedAt: number | null }
const READ = 'SELECT id, status, decision, rule, synced_at AS syncedAt FROM refund_requests';
const answer = (row: Row): Response => json({ ok: true, request: row });

/** Kết quả gọi Polar. `unsure`: không biết Polar đã nhận hay chưa (mất mạng, quá giờ, lỗi 5xx). */
interface Reply { error: string | null; unsure: boolean; data: Record<string, unknown> }
async function callRefunds(env: SuperPromptEnv, query: string, body?: Record<string, unknown>): Promise<Reply> {
  const reply = (error: string | null, unsure = false, data: Record<string, unknown> = {}): Reply => ({ error, unsure, data });
  try {
    const res = await polarFetch(env, `/v1/refunds/${query}`, body && { method: 'POST', body: JSON.stringify(body) });
    if (res.ok) return reply(null, false, (await res.json()) as Record<string, unknown>);
    if (res.status >= 500) return reply('polar_unavailable', true);
    if (res.status === 401) return reply('polar_unauthorized');
    if (res.status === 429) return reply('polar_unavailable');
    // 403 cũng là câu trả lời của Polar cho đơn đã hoàn hết, nên phải đọc nội dung.
    if (res.status === 403) return reply(/scope/i.test(await res.text().catch(() => '')) ? 'missing_polar_refund_scope' : 'polar_rejected');
    return reply(res.status === 422 ? 'polar_invalid' : 'polar_rejected');
  } catch (error) {
    return error instanceof Error && error.message === 'POLAR_NOT_CONFIGURED' ? reply('polar_not_configured') : reply('polar_unavailable', true);
  }
}

/**
 * Gửi lệnh hoàn cho dòng đã được giành quyền (`refunding`). Trả mã lỗi, hoặc null khi Polar đã nhận.
 * Polar không có idempotency key cho refund: khóa thật là trạng thái `refunding` trong D1. idempotency_key nằm trong
 * metadata để tìm lại đúng lệnh này khi mất phản hồi (xem `check`).
 */
async function sendRefund(env: SuperPromptEnv, db: Database, row: { id: string; reason: Reason; rule: string; amount: number }, order: Order, actor = 'system'): Promise<string | null> {
  const { amount, rule } = row;
  const { error, unsure, data } = await callRefunds(env, '', { order_id: order.id, reason: REASONS[row.reason], amount, comment: `Rental terms: ${rule}`, metadata: { app: 'super-prompt', request_id: row.id, idempotency_key: row.id, rule } });
  if (error) {
    // Polar từ chối rõ ràng: chắc chắn chưa hoàn, được duyệt lại. Không biết chắc: giữ nguyên, không tự gửi lại.
    console.error('[super-prompt-refund] send', error);
    await db.prepare("UPDATE refund_requests SET decision = 'manual_review', rule = ?1, status = ?2, pair_key = CASE WHEN ?2 = 'waiting' THEN NULL ELSE pair_key END, updated_at = ?3 WHERE id = ?4 AND status = 'refunding'")
      .bind(unsure ? 'polar_unknown' : 'polar_rejected', unsure ? 'refunding' : 'waiting', nowSec(), row.id).run();
    await audit(db, actor, 'refund_failed', order.id, { rule, error });
    return unsure ? 'polar_unknown' : error;
  }
  await db.prepare('UPDATE refund_requests SET refund_id = ?, updated_at = ? WHERE id = ?').bind(String(data.id ?? ''), nowSec(), row.id).run();
  await audit(db, actor, 'refund_sent', order.id, { rule, amount, currency: order.currency });
  // Tiền đã trả lại thì thu hồi ngay; webhook order.refunded tới sau chỉ xác nhận.
  if (data.status === 'succeeded') await superPromptRefund(db, 'refund.created', { order_id: order.id, status: 'succeeded', amount, currency: order.currency });
  return null;
}

async function submit(request: Request, env: SuperPromptEnv, db: Database, visitor: Visitor): Promise<Response> {
  const input = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const code = typeof input?.order === 'string' ? input.order.trim().toLowerCase() : '';
  const email = typeof input?.email === 'string' ? input.email.normalize('NFC').trim().toLowerCase() : '';
  const reason = typeof input?.reason === 'string' && Object.hasOwn(REASONS, input.reason) ? (input.reason as Reason) : null;
  if (!input || !UUID.test(code) || !/^[^\s@]{1,64}@[^\s@]{3,190}$/.test(email)) return fail(400, 'BAD_FORM');
  if (input.accepted !== true) return fail(400, 'TERMS_NOT_ACCEPTED');
  // Đổi ý hay đã xem không nằm trong điều khoản, nên không cần hỏi Polar.
  if (input.reason === 'viewed') return json({ ok: true, request: { id: null, status: 'closed', decision: 'ineligible', rule: 'time_viewed', syncedAt: null } });
  if (!reason) return fail(400, 'BAD_FORM');
  const note = typeof input.note === 'string' ? input.note.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 500) : '';

  const now = nowSec();
  if (await tooManyTries(db, visitor)) return fail(429, 'TOO_MANY');

  let order: Order | null;
  let verdict: Verdict;
  try {
    order = await findOrder(env, code);
    // Cùng một câu trả lời cho "không có đơn" và "sai email", để không dò được đơn của người khác.
    if (!order || !isOurs(order, env) || order.customer?.email?.trim().toLowerCase() !== email) return json({ ok: true, request: { id: null, status: 'closed', decision: 'ineligible', rule: 'not_matched', syncedAt: null } });
    const done = await db.prepare(`${READ} WHERE order_id = ? AND status IN ('refunding', 'refunded')`).bind(order.id).first<Row>();
    if (done) return answer(done);
    verdict = await evaluate(env, db, order, reason);
  } catch (error) {
    console.error('[super-prompt-refund] check', error instanceof Error ? error.message : 'error');
    // Không dùng 5xx: Cloudflare thay nội dung phản hồi 502 nên trang sẽ mất mã lỗi.
    return fail(424, error instanceof Error && /^POLAR_HTTP_40[13]$/.test(error.message) ? 'POLAR_NO_PERMISSION' : 'POLAR_UNAVAILABLE');
  }
  if (verdict.decision === 'eligible') {
    const auto = await db.prepare("SELECT COUNT(*) AS n FROM refund_requests WHERE decision = 'eligible' AND status IN ('refunding', 'refunded') AND updated_at > ?").bind(now - 86_400).first<{ n: number }>();
    if ((auto?.n ?? 0) >= AUTO_PER_DAY) verdict = { decision: 'manual_review', rule: 'daily_limit' };
  }
  const amount = order.refundable_amount ?? order.net_amount - order.refunded_amount;
  if (verdict.decision === 'eligible' && !(Number.isInteger(amount) && amount > 0)) verdict = { decision: 'manual_review', rule: 'nothing_to_refund' };

  const status = { eligible: 'refunding', manual_review: 'waiting', ineligible: 'closed' }[verdict.decision];
  let row: Row | null = null;
  try {
    // Giành quyền xử lý đơn này. Đơn đang hoàn, đã hoàn hoặc đã có người quyết định thì câu lệnh không đổi gì và trả rỗng.
    row = await db.prepare(
      `INSERT INTO refund_requests (id, order_id, reason, note, decision, rule, status, pair_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (order_id) DO UPDATE SET reason = excluded.reason, note = excluded.note, decision = excluded.decision, rule = excluded.rule, status = excluded.status,
         pair_key = excluded.pair_key, updated_at = excluded.updated_at WHERE refund_requests.status IN ('closed', 'waiting') AND refund_requests.decided_at IS NULL
       RETURNING id, status, decision, rule, synced_at AS syncedAt`
    ).bind(crypto.randomUUID(), order.id, reason, note, verdict.decision, verdict.rule, status, verdict.pair ?? null, now, now).first<Row>();
  } catch (error) {
    // pair_key trùng: đơn còn lại của cặp này đang được hoàn.
    if (!verdict.pair) throw error;
    return json({ ok: true, request: { id: null, status: 'closed', decision: 'ineligible', rule: 'pair_already_refunded', syncedAt: null } });
  }
  if (!row) {
    const current = await db.prepare(`${READ} WHERE order_id = ?`).bind(order.id).first<Row>();
    return current ? answer(current) : fail(409, 'BUSY');
  }
  await audit(db, 'customer', `refund_${verdict.decision}`, order.id, { rule: verdict.rule, reason });
  if (verdict.decision !== 'eligible') return answer(row);

  // Lượt thuê chưa nhận được webhook thì chưa có mã đơn; ghi vào để thu hồi đúng lượt.
  if (order.checkout_id) await db.prepare('UPDATE rental_sessions SET order_id = ? WHERE checkout_id = ? AND order_id IS NULL').bind(order.id, order.checkout_id).run();
  await sendRefund(env, db, { id: row.id, reason, rule: verdict.rule, amount }, order);
  return answer((await db.prepare(`${READ} WHERE id = ?`).bind(row.id).first<Row>())!);
}

/**
 * GET không có mã: các đơn của chính trình duyệt này, để điền sẵn vào form.
 * GET ?id=: trạng thái một yêu cầu; mã là UUID ngẫu nhiên chỉ người gửi có.
 */
export async function refundApi(request: Request, env: SuperPromptEnv, db: Database, visitor: Visitor, url: URL): Promise<Response> {
  if (request.method === 'POST') return submit(request, env, db, visitor);
  const id = url.searchParams.get('id');
  if (id !== null) {
    const row = UUID.test(id) ? await db.prepare(`${READ} WHERE id = ?`).bind(id).first<Row>() : null;
    return row ? answer(row) : fail(404, 'NOT_FOUND');
  }
  const orders = visitor.session
    ? (await db.prepare("SELECT COALESCE(order_id, checkout_id) AS id, created_at AS at FROM rental_sessions WHERE session_hash = ? AND (order_id IS NOT NULL OR status = 'paid') ORDER BY created_at DESC LIMIT 10").bind(visitor.session).all()).results
    : [];
  return json({ ok: true, orders });
}

// --- Quản trị: chỉ gọi sau khi cổng đã xác nhận phiên admin ---

/** Sau khoảng này mà Polar vẫn không có lệnh hoàn nào mang mã yêu cầu thì coi như lệnh chưa tới nơi. */
const LOST_AFTER = 120;
interface Case { id: string; orderId: string; reason: Reason; status: string; rule: string; updatedAt: number }
interface PolarRefund { id: string; status: string; amount: number; currency: string; metadata?: Record<string, unknown> }
const refuse = (error: string): Response => json({ ok: false, error }, /^polar_|^missing_/.test(error) ? 424 : error === 'not_found' ? 404 : error === 'bad_reason' ? 400 : 409);
const caseOf = (db: Database, id: string): Promise<Case | null> => db.prepare('SELECT id, order_id AS orderId, reason, status, rule, updated_at AS updatedAt FROM refund_requests WHERE id = ?').bind(id).first<Case>();

async function overview(env: SuperPromptEnv, db: Database): Promise<Response> {
  const bucket = "CASE WHEN q.status = 'closed' THEN 'rejected' WHEN q.status = 'waiting' OR (q.status = 'refunding' AND q.rule = 'polar_unknown') THEN 'pending' ELSE 'approved' END";
  const [rows, probe] = await Promise.all([
    db.prepare(`SELECT q.id, q.order_id AS "order", q.reason, q.note, q.rule, q.decided_rule AS decidedRule, q.status, ${bucket} AS bucket, q.refund_id AS refundId, q.created_at AS at, q.synced_at AS syncedAt,
        q.decided_at AS decidedAt, q.decided_by AS decidedBy, q.decided_note AS decidedNote, o.amount, o.currency, o.email_hint AS email, o.paid_at AS paidAt, r.started_at AS openedAt, p.title AS prompt
      FROM refund_requests q LEFT JOIN super_prompt_orders o ON o.order_id = q.order_id LEFT JOIN rental_sessions r ON r.checkout_id = o.checkout_id LEFT JOIN prompts p ON p.id = r.prompt_id
      ORDER BY (bucket = 'pending') DESC, q.updated_at DESC LIMIT 300`).all(),
    // Lệnh hoàn rỗng: Polar kiểm quyền refunds:write trước rồi báo thiếu trường (422), nên không thể hoàn khoản nào.
    callRefunds(env, '', {}),
  ]);
  return json({ ok: true, polarError: probe.error === 'polar_invalid' ? null : (probe.error ?? 'polar_unavailable'), requests: rows.results });
}

/** Đơn đã được hoàn ở nơi khác (ví dụ ngay trên Polar): ghi theo Polar, không gửi lệnh mới. */
const adopt = (db: Database, order: Order): Promise<boolean> => superPromptRefund(db, 'order.refunded', { id: order.id, checkout_id: order.checkout_id, status: order.status, refunded_amount: order.refunded_amount, currency: order.currency });

async function approve(env: SuperPromptEnv, db: Database, row: Case, actor: string): Promise<Response> {
  if (row.status === 'refunded') return refuse('already_refunded');
  if (row.status === 'refunding') return refuse('refund_in_progress');
  let order: Order | null;
  let pair: string | null = null;
  try {
    order = UUID.test(row.orderId) ? await findOrder(env, row.orderId) : null;
    if (!order || order.id !== row.orderId || !isOurs(order, env)) return refuse('order_not_found');
    if (order.status === 'refunded') { await adopt(db, order); return refuse('already_refunded'); }
    if (order.status !== 'paid' && order.status !== 'partially_refunded') return refuse('order_not_paid');
    if (row.reason === 'duplicate_payment') pair = (await evaluate(env, db, order, row.reason)).pair ?? null;
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    console.error('[super-prompt-refund] approve', message || 'error');
    return refuse(message === 'POLAR_NOT_CONFIGURED' ? 'polar_not_configured' : /_40[13]$/.test(message) ? 'polar_unauthorized' : 'polar_unavailable');
  }
  const sent = await callRefunds(env, `?${new URLSearchParams({ order_id: order.id, limit: '100' })}`);
  if (sent.error || !Array.isArray(sent.data.items)) return refuse(sent.error ?? 'polar_unavailable');
  if ((sent.data.items as PolarRefund[]).some((item) => item.status === 'pending')) return refuse('refund_in_progress');
  const amount = order.refundable_amount ?? order.net_amount - order.refunded_amount;
  if (!(Number.isInteger(amount) && amount > 0)) return refuse('nothing_to_refund');

  const now = nowSec();
  let claimed: unknown;
  try {
    // Một câu lệnh vừa kiểm vừa giành quyền: bấm hai lần, hoặc khách gửi lại cùng lúc, chỉ một bên đi tiếp.
    claimed = await db.prepare(
      `UPDATE refund_requests SET status = 'refunding', decision = 'manual_review', decided_rule = CASE WHEN rule IN ('admin_rejected', 'polar_rejected') THEN COALESCE(decided_rule, rule) ELSE rule END,
         rule = 'admin_approved', pair_key = ?1, decided_at = ?2, decided_by = ?3, decided_note = '', updated_at = ?2
       WHERE id = ?4 AND status IN ('waiting', 'closed')
         AND NOT EXISTS (SELECT 1 FROM refund_requests x WHERE x.id <> ?4 AND x.status IN ('refunding', 'refunded') AND instr(x.pair_key, ?5) > 0) RETURNING id`
    ).bind(pair, now, actor, row.id, order.id).first();
  } catch (error) {
    if (!pair) throw error;
    return refuse('pair_already_refunded');
  }
  if (!claimed) return refuse((await caseOf(db, row.id))?.status === row.status ? 'pair_already_refunded' : 'refund_in_progress');
  await audit(db, actor, 'refund_approved', order.id, { rule: row.rule, amount, currency: order.currency });
  if (order.checkout_id) await db.prepare('UPDATE rental_sessions SET order_id = ? WHERE checkout_id = ? AND order_id IS NULL').bind(order.id, order.checkout_id).run();
  const error = await sendRefund(env, db, { id: row.id, reason: row.reason, rule: 'admin_approved', amount }, order, actor);
  return error ? refuse(error) : json({ ok: true, status: (await caseOf(db, row.id))?.status });
}

async function reject(db: Database, row: Case, input: Record<string, unknown>, actor: string): Promise<Response> {
  const note = typeof input.note === 'string' ? input.note.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() : '';
  if (note.length < 3 || note.length > 300) return refuse('bad_reason');
  const done = await db.prepare(
    `UPDATE refund_requests SET status = 'closed', decision = 'ineligible', decided_rule = COALESCE(decided_rule, rule), rule = 'admin_rejected', pair_key = NULL, decided_at = ?1, decided_by = ?2, decided_note = ?3, updated_at = ?1
     WHERE id = ?4 AND status = 'waiting' RETURNING id`
  ).bind(nowSec(), actor, note, row.id).first();
  if (!done) return refuse(row.status === 'refunded' ? 'already_refunded' : 'not_pending');
  await audit(db, actor, 'refund_rejected', row.orderId, { rule: row.rule });
  return json({ ok: true, status: 'closed' });
}

/** Hỏi Polar kết quả của lệnh hoàn chưa rõ. Chỉ đọc Polar, không gửi lệnh hoàn. */
async function check(env: SuperPromptEnv, db: Database, row: Case, actor: string): Promise<Response> {
  if (row.status !== 'refunding') return refuse(row.status === 'refunded' ? 'already_refunded' : 'not_pending');
  const { error, data } = await callRefunds(env, `?${new URLSearchParams({ order_id: row.orderId, limit: '100' })}`);
  if (error || !Array.isArray(data.items)) return refuse(error ?? 'polar_unavailable');
  // Một yêu cầu có thể gửi vài lần sau khi bị từ chối: lấy lệnh còn hiệu lực trước.
  const mine = (data.items as PolarRefund[]).filter((item) => item.metadata?.request_id === row.id);
  const found = mine.find((item) => item.status === 'succeeded') ?? mine.find((item) => item.status === 'pending');
  if (!found && mine.length === 0 && nowSec() - row.updatedAt < LOST_AFTER) return refuse('polar_unknown');
  if (found) {
    await db.prepare("UPDATE refund_requests SET refund_id = ?, rule = CASE WHEN rule = 'polar_unknown' THEN 'admin_approved' ELSE rule END, updated_at = ? WHERE id = ?").bind(found.id, nowSec(), row.id).run();
    if (found.status === 'succeeded') await superPromptRefund(db, 'refund.updated', { order_id: row.orderId, status: 'succeeded', amount: found.amount, currency: found.currency });
  } else {
    await db.prepare("UPDATE refund_requests SET status = 'waiting', decision = 'manual_review', rule = 'polar_rejected', pair_key = NULL, updated_at = ? WHERE id = ? AND status = 'refunding'").bind(nowSec(), row.id).run();
  }
  await audit(db, actor, 'refund_checked', row.orderId, { found: found?.status ?? 'none' });
  return json({ ok: true, status: (await caseOf(db, row.id))?.status });
}

/** `/super-prompt-admin/api/refunds*`. Trả null khi không phải đường dẫn của phần này. */
export async function refundsAdmin(env: SuperPromptEnv, db: Database, method: string, route: string, input: Record<string, unknown>, actor: string): Promise<Response | null> {
  if (method === 'GET') return route === '/refunds' ? overview(env, db) : null;
  const [, id, action] = /^\/refunds\/([0-9a-f-]{36})\/(approve|reject|check)$/.exec(route) ?? [];
  if (!action) return null;
  const row = await caseOf(db, id);
  if (!row) return refuse('not_found');
  return action === 'approve' ? approve(env, db, row, actor) : action === 'reject' ? reject(db, row, input, actor) : check(env, db, row, actor);
}
