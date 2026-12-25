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
 * dừng ở chờ người xem, không gửi lại.
 */
import { type Database, type SuperPromptEnv, fail, json, nowSec, polar } from './superPrompt.ts';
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
    // Giành quyền xử lý đơn này. Đơn đang hoàn hoặc đã hoàn thì câu lệnh không đổi gì và trả rỗng.
    row = await db.prepare(
      `INSERT INTO refund_requests (id, order_id, reason, note, decision, rule, status, pair_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (order_id) DO UPDATE SET reason = excluded.reason, note = excluded.note, decision = excluded.decision, rule = excluded.rule, status = excluded.status,
         pair_key = excluded.pair_key, updated_at = excluded.updated_at WHERE refund_requests.status IN ('closed', 'waiting')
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
  try {
    const refund = await polar(env, '/v1/refunds/', {
      method: 'POST',
      body: JSON.stringify({ order_id: order.id, reason: REASONS[reason], amount, comment: `Rental terms: ${verdict.rule}`, metadata: { app: 'super-prompt', request_id: row.id, rule: verdict.rule } }),
    });
    await db.prepare('UPDATE refund_requests SET refund_id = ?, updated_at = ? WHERE id = ?').bind(String(refund.id ?? ''), nowSec(), row.id).run();
    await audit(db, 'system', 'refund_sent', order.id, { rule: verdict.rule, amount, currency: order.currency });
    // Tiền đã trả lại thì thu hồi ngay; webhook order.refunded tới sau chỉ xác nhận.
    if (refund.status === 'succeeded') await superPromptRefund(db, 'refund.created', { order_id: order.id, status: 'succeeded', amount, currency: order.currency });
  } catch (error) {
    // 4xx: Polar chắc chắn chưa hoàn. Lỗi khác: không biết, nên không được tự gửi lại.
    const message = error instanceof Error ? error.message : '';
    const rejected = /^POLAR_HTTP_4/.test(message);
    console.error('[super-prompt-refund] send', message || 'error');
    await db.prepare("UPDATE refund_requests SET decision = 'manual_review', rule = ?1, status = ?2, pair_key = CASE WHEN ?2 = 'waiting' THEN NULL ELSE pair_key END, updated_at = ?3 WHERE id = ?4 AND status = 'refunding'")
      .bind(rejected ? 'polar_rejected' : 'polar_unknown', rejected ? 'waiting' : 'refunding', nowSec(), row.id).run();
    await audit(db, 'system', 'refund_failed', order.id, { rule: verdict.rule, error: message.slice(0, 40) });
  }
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
