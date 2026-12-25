/**
 * Đăng nhập của khách và trang /account (`/api/super-prompt/account*`).
 *
 * - Google qua Firebase, dùng chung bộ kiểm token với trang quản trị nhưng phiên, cookie và bảng đều riêng:
 *   cookie `sp_user` chỉ gửi tới /api/super-prompt và không có quyền gì ở /super-prompt-admin.
 * - Đăng nhập chỉ để XEM đơn. Quyền đọc prompt vẫn chỉ dựa vào lượt thuê của trình duyệt đã trả tiền.
 * - Đơn được nối với email do Polar xác nhận, không bao giờ theo email khách tự khai.
 *   Đơn của trình duyệt này nhưng mua bằng email khác thì chỉ hiện dạng che và cảnh báo.
 */
import { type Database, type SuperPromptEnv, fail, json, nowSec, polar } from './superPrompt.ts';
import { type Visitor, drmSalt } from './superPromptDrm.ts';
import { type Order, findOrder, isOurs, tooManyTries } from './superPromptRefunds.ts';
import { sha256, verifiedEmail } from './superPromptAuth.ts';

const COOKIE = 'sp_user';
const TTL = 60 * 60 * 24 * 30;
/** Trang thanh toán Polar hết hạn sau 24 giờ. */
const CHECKOUT_TTL = 86_400;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const RANK = "CASE %s WHEN 'open' THEN 0 WHEN 'pending' THEN 1 WHEN 'paid' THEN 2 WHEN 'partially_refunded' THEN 3 ELSE 4 END";
const rank = (name: string): string => RANK.replace('%s', name);

export interface User { email: string; hash: string }

const normal = (email: string): string => email.normalize('NFC').trim().toLowerCase();
const hashEmail = async (db: Database, email: string): Promise<string> => sha256(`${await drmSalt(db)}|email|${normal(email)}`);
/** `mai.tran@example.com` thành `m***@example.com`. */
const hintOf = (email: string): string => normal(email).replace(/^(.)[^@]*/, '$1***');

const cookie = (value: string, age: number): string => `${COOKIE}=${value}; Path=/api/super-prompt; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
const tokenOf = (request: Request): string | null => new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(request.headers.get('cookie') ?? '')?.[1] ?? null;

export async function userOf(request: Request, db: Database): Promise<User | null> {
  const token = tokenOf(request);
  if (!token) return null;
  return db.prepare('SELECT email, email_hash AS hash FROM super_prompt_user_sessions WHERE token_hash = ? AND expires_at > ?').bind(await sha256(token), nowSec()).first<User>();
}

/** Ghi lúc tạo phiên thanh toán. Chưa có email: email chỉ lấy từ Polar khi có đơn. */
export async function recordCheckout(db: Database, checkoutId: string, sessionHash: string, amount: number, currency: string): Promise<void> {
  const now = nowSec();
  await db.prepare("INSERT OR IGNORE INTO super_prompt_orders (checkout_id, session_hash, status, amount, currency, created_at, updated_at) VALUES (?, ?, 'open', ?, ?, ?, ?)")
    .bind(checkoutId, sessionHash, amount, currency.toLowerCase(), now, now).run();
}

/**
 * Ghi một đơn của Polar (webhook đã kiểm chữ ký, hoặc vừa đọc từ API). Trạng thái chỉ đi tới: `order.created`
 * tới trễ không kéo đơn đã trả về "đang chờ", `order.paid` gửi lại không kéo đơn đã hoàn về "đã trả".
 */
export async function recordOrder(db: Database, order: Record<string, unknown>): Promise<boolean> {
  const row = order as unknown as Order;
  if (row.product?.metadata?.app !== 'super-prompt' || typeof row.id !== 'string' || typeof row.checkout_id !== 'string') return false;
  const status = ['pending', 'paid', 'partially_refunded', 'refunded'].includes(row.status) ? row.status : null;
  if (!status) return false;
  const email = typeof row.customer?.email === 'string' ? row.customer.email : '';
  const now = nowSec();
  const created = Math.floor(Date.parse(row.created_at) / 1000) || now;
  const refunded = status === 'refunded' || status === 'partially_refunded';
  await db.prepare(
    `INSERT INTO super_prompt_orders (checkout_id, order_id, invoice_number, email_hash, email_hint, status, amount, currency, created_at, paid_at, refunded_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
     ON CONFLICT (checkout_id) DO UPDATE SET order_id = excluded.order_id, invoice_number = COALESCE(excluded.invoice_number, invoice_number),
       email_hash = COALESCE(excluded.email_hash, email_hash), email_hint = CASE WHEN excluded.email_hash IS NULL THEN email_hint ELSE excluded.email_hint END,
       status = CASE WHEN ${rank('excluded.status')} >= ${rank('super_prompt_orders.status')} THEN excluded.status ELSE super_prompt_orders.status END,
       amount = excluded.amount, currency = excluded.currency, paid_at = COALESCE(paid_at, excluded.paid_at), refunded_at = COALESCE(refunded_at, excluded.refunded_at), updated_at = excluded.updated_at`
  ).bind(row.checkout_id, row.id, typeof row.invoice_number === 'string' ? row.invoice_number : null, email ? await hashEmail(db, email) : null, email ? hintOf(email) : '', status,
    Number(row.total_amount ?? row.net_amount ?? 0), String(row.currency ?? '').toLowerCase(), created, status === 'pending' ? null : created, refunded ? now : null, now).run();
  return true;
}

/** Mã thanh toán không có trong đơn, phải hỏi riêng (quyền payments:read). Thiếu quyền thì để trống, không đoán. */
async function fillPayment(env: SuperPromptEnv, db: Database, orderId: string): Promise<boolean> {
  try {
    const { items } = (await polar(env, `/v1/payments/?${new URLSearchParams({ order_id: orderId, status: 'succeeded', limit: '1' })}`)) as { items?: Array<{ id?: unknown; order_id?: unknown }> };
    const found = items?.[0];
    if (typeof found?.id !== 'string' || found.order_id !== orderId) return true;
    await db.prepare('UPDATE super_prompt_orders SET payment_id = ? WHERE order_id = ?').bind(found.id, orderId).run();
    return true;
  } catch (error) {
    console.error('[super-prompt-account] payment', error instanceof Error ? error.message : 'error');
    return false;
  }
}

interface Row {
  checkoutId: string; orderId: string | null; paymentId: string | null; invoice: string | null; emailHash: string | null; hint: string; status: string; amount: number; currency: string;
  createdAt: number; paidAt: number | null; refundedAt: number | null; rentalStatus: string | null; startedAt: number | null; expiresAt: number | null; prompt: string | null;
}
const LIST = `SELECT o.checkout_id AS checkoutId, o.order_id AS orderId, o.payment_id AS paymentId, o.invoice_number AS invoice, o.email_hash AS emailHash, o.email_hint AS hint, o.status, o.amount, o.currency,
    o.created_at AS createdAt, o.paid_at AS paidAt, o.refunded_at AS refundedAt, r.status AS rentalStatus, r.started_at AS startedAt, r.expires_at AS expiresAt, p.title AS prompt
  FROM super_prompt_orders o LEFT JOIN rental_sessions r ON r.checkout_id = o.checkout_id LEFT JOIN prompts p ON p.id = r.prompt_id
  WHERE o.email_hash = ?1 OR (?2 IS NOT NULL AND o.session_hash = ?2) ORDER BY o.created_at DESC LIMIT 50`;
const rowsOf = async (db: Database, user: User, session: string | null): Promise<Row[]> => (await db.prepare(LIST).bind(user.hash, session).all<Row>()).results;

/** Bù phần webhook bỏ lỡ: đơn đã trả mà chưa có mã đơn, rồi tới mã thanh toán. Tối đa vài dòng mỗi lần xem. */
async function catchUp(env: SuperPromptEnv, db: Database, rows: Row[], user: User): Promise<boolean> {
  let changed = false;
  for (const row of rows.filter((item) => !item.orderId && item.rentalStatus === 'paid').slice(0, 3)) {
    try {
      const { items } = (await polar(env, `/v1/orders/?${new URLSearchParams({ checkout_id: row.checkoutId, limit: '1' })}`)) as { items?: Array<Record<string, unknown>> };
      if (items?.[0]?.checkout_id === row.checkoutId && (await recordOrder(db, items[0]))) changed = true;
    } catch (error) {
      console.error('[super-prompt-account] order', error instanceof Error ? error.message : 'error');
      break;
    }
  }
  for (const row of rows.filter((item) => item.orderId && !item.paymentId && item.emailHash === user.hash && item.status !== 'pending').slice(0, 3)) {
    if (!(await fillPayment(env, db, row.orderId!))) break;
    changed = true;
  }
  return changed;
}

async function overview(env: SuperPromptEnv, db: Database, user: User | null, session: string | null): Promise<Response> {
  if (!user) return json({ ok: true, signedIn: false });
  let rows = await rowsOf(db, user, session);
  if (await catchUp(env, db, rows, user)) rows = await rowsOf(db, user, session);
  const now = nowSec();
  const orders = rows.map((row) => {
    const status = row.status === 'open' && now - row.createdAt > CHECKOUT_TTL ? 'expired' : row.status;
    const rental = { startedAt: row.startedAt, expiresAt: row.expiresAt, active: row.rentalStatus === 'paid' && (row.expiresAt ?? 0) > now };
    const base = { status, amount: row.amount, currency: row.currency.toUpperCase(), createdAt: row.createdAt, paidAt: row.paidAt, refundedAt: row.refundedAt, rental, prompt: row.prompt };
    // Chưa có đơn thì chưa biết email mua; chỉ khi biết và khác mới là lệch.
    if (row.emailHash !== null && row.emailHash !== user.hash) return { ...base, match: 'email_mismatch', email: row.hint, checkoutId: `${row.checkoutId.slice(0, 8)}…`, orderId: row.orderId && `${row.orderId.slice(0, 8)}…`, paymentId: null, invoice: null };
    return { ...base, match: row.emailHash === null ? 'unknown' : 'ok', email: row.emailHash === null ? null : user.email, checkoutId: row.checkoutId, orderId: row.orderId, paymentId: row.paymentId, invoice: row.invoice };
  });
  return json({ ok: true, signedIn: true, email: user.email, now, orders });
}

async function signIn(request: Request, env: SuperPromptEnv, db: Database): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { idToken?: unknown } | null;
  if (typeof body?.idToken !== 'string' || !env.FIREBASE_PROJECT_ID) return fail(400, 'BAD_REQUEST');
  let email: string | null;
  try {
    email = await verifiedEmail(body.idToken, env.FIREBASE_PROJECT_ID);
  } catch (error) {
    console.error('[super-prompt-account] sign-in', error instanceof Error ? error.message : 'error');
    return fail(424, 'PROVIDER_UNAVAILABLE');
  }
  if (!email) return fail(401, 'INVALID_SIGN_IN');
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const now = nowSec();
  await db.prepare('DELETE FROM super_prompt_user_sessions WHERE expires_at <= ?').bind(now).run();
  await db.prepare('INSERT INTO super_prompt_user_sessions (token_hash, email, email_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)').bind(await sha256(token), normal(email), await hashEmail(db, email), now, now + TTL).run();
  return json({ ok: true }, 200, { 'set-cookie': cookie(token, TTL) });
}

/** Tìm đơn bằng mã. Chỉ nhận khi email trên Polar trùng email đang đăng nhập; không tiết lộ email của đơn lệch. */
async function claim(request: Request, env: SuperPromptEnv, db: Database, visitor: Visitor, user: User | null): Promise<Response> {
  if (!user) return fail(401, 'SIGN_IN_REQUIRED');
  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  const code = typeof body?.code === 'string' ? body.code.trim().toLowerCase() : '';
  if (!UUID.test(code)) return fail(400, 'BAD_CODE');
  if (await tooManyTries(db, visitor)) return fail(429, 'TOO_MANY');
  let order: Order | null;
  try {
    order = await findOrder(env, code);
  } catch (error) {
    console.error('[super-prompt-account] find', error instanceof Error ? error.message : 'error');
    return fail(424, 'POLAR_UNAVAILABLE');
  }
  if (!order || !isOurs(order, env)) return fail(404, 'NOT_FOUND');
  if (normal(order.customer?.email ?? '') !== user.email) return fail(403, 'EMAIL_MISMATCH');
  await recordOrder(db, order as unknown as Record<string, unknown>);
  return json({ ok: true });
}

/** Trả null khi không phải đường dẫn của phần này. Lệnh ghi phải tới từ chính trang này. */
export async function accountApi(request: Request, env: SuperPromptEnv, db: Database, visitor: Visitor, url: URL, route: string): Promise<Response | null> {
  if (route !== '/account' && !route.startsWith('/account/')) return null;
  if (request.method === 'GET') return route === '/account' ? overview(env, db, await userOf(request, db), visitor.session) : fail(404, 'NOT_FOUND');
  if (request.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED');
  if (request.headers.get('origin') !== url.origin) return fail(403, 'FORBIDDEN');
  if (route === '/account/session') return signIn(request, env, db);
  if (route === '/account/find') return claim(request, env, db, visitor, await userOf(request, db));
  if (route === '/account/logout') {
    const token = tokenOf(request);
    if (token) await db.prepare('DELETE FROM super_prompt_user_sessions WHERE token_hash = ?').bind(await sha256(token)).run();
    return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
  }
  return fail(404, 'NOT_FOUND');
}
