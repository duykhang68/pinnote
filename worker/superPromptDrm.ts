/**
 * Super Prompt: chặn truy cập khi sao chép nhiều lần, thu hồi lượt thuê khi hoàn tiền, và
 * phần quản trị "DRM & Access".
 *
 * Giới hạn thật: trình duyệt phải nhận chữ thì mới hiện được chữ, nên phần chống sao chép ở
 * trang (site/sp/guard.js) chỉ cản người dùng thông thường. Phần chắc chắn nằm ở đây: server
 * đếm vi phạm, chặn IP và phiên, và không trả nội dung khi lượt thuê đã bị thu hồi.
 *
 * IP chỉ tồn tại trong bộ nhớ của yêu cầu; D1 giữ bản băm có muối.
 */
import { type Database, fail, json, nowSec } from './superPrompt.ts';

/** Điểm do server quyết định theo loại; trang chỉ gửi tên loại. */
const POINTS: Record<string, number> = { copy: 1, cut: 1, contextmenu: 1, drag: 1, save: 1, print: 3, screenshot: 3, blur: 0, hidden: 0 };
const MAX_EVENTS = 10;
const MAX_PER_MINUTE = 60;
const KEEP_DAYS = 30;

interface Settings { limit: number; minutes: number; hours: number; salt: string }
export interface Visitor { ip: string; hint: string; session: string | null }

const settings = async (db: Database): Promise<Settings> => {
  const row = await db.prepare('SELECT point_limit AS "limit", window_minutes AS minutes, block_hours AS hours, ip_salt AS salt FROM drm_settings WHERE id = 1').first<Settings>();
  if (!row?.salt) throw new Error('DRM_SETTINGS_MISSING');
  return row;
};

/** Muối riêng trong D1, chỉ dùng ở server. */
export const drmSalt = async (db: Database): Promise<string> => (await settings(db)).salt;

/** IPv6 lấy khối /64, vì một máy đổi phần sau liên tục. */
function network(ip: string): { key: string; hint: string } {
  if (!ip.includes(':')) return { key: ip, hint: ip ? `${ip.split('.').slice(0, 2).join('.')}.*.*` : '' };
  const [head, tail] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  const block = groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, ''));
  return { key: `${block.join(':')}::/64`, hint: `${block.slice(0, 2).join(':')}:*` };
}
async function hashIp(salt: string, key: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${key}`));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
const code = (hash: string): string => hash.slice(0, 8).toUpperCase();

/** Ai đang gọi: IP do Cloudflare ghi vào header, khách không tự đặt được. */
export async function visitorOf(request: Request, db: Database, session: string | null): Promise<Visitor> {
  const { salt } = await settings(db);
  const { key, hint } = network(request.headers.get('cf-connecting-ip')?.trim() ?? '');
  return { ip: await hashIp(salt, key || 'unknown'), hint, session };
}

const blockedResponse = (ip: string, until: number): Response => json({ ok: false, error: 'DRM_BLOCKED', until, code: code(ip) }, 403);

/** Cổng chặn, chạy trước mọi API công khai. Chặn cả IP lẫn phiên, nên đổi mạng cũng không qua được. */
export async function blockedNow(db: Database, visitor: Visitor): Promise<Response | null> {
  const row = await db.prepare(
    `SELECT ip_hash AS ip, expires_at AS until FROM blocked_ips WHERE lifted_at IS NULL AND expires_at > ? AND (ip_hash = ? OR session_hash = ?) ORDER BY expires_at DESC LIMIT 1`
  ).bind(nowSec(), visitor.ip, visitor.session).first<{ ip: string; until: number }>();
  return row ? blockedResponse(row.ip, row.until) : null;
}

export async function audit(db: Database, actor: string, action: string, target: string, detail: Record<string, unknown> = {}): Promise<void> {
  await db.prepare('INSERT INTO audit_logs (at, actor, action, target, detail_json) VALUES (?, ?, ?, ?, ?)').bind(nowSec(), actor, action, target, JSON.stringify(detail)).run();
}

/** `POST /drm`: chỉ tính với phiên đang thuê, vì chỉ phiên đó mới có nội dung để sao chép. */
export async function reportViolations(db: Database, visitor: Visitor, input: unknown, renting: boolean): Promise<Response> {
  const events = (input as { events?: unknown } | null)?.events;
  if (!Array.isArray(events) || events.length === 0 || events.length > MAX_EVENTS) return fail(400, 'BAD_EVENTS');
  const known = events.filter((event): event is { kind: string; prompt?: unknown } => typeof event?.kind === 'string' && Object.hasOwn(POINTS, event.kind));
  if (known.length !== events.length) return fail(400, 'BAD_EVENTS');
  const { session } = visitor;
  if (!session || !renting) return json({ ok: true, points: 0 });
  const now = nowSec();
  const { limit, minutes, hours } = await settings(db);
  const recent = await db.prepare('SELECT COUNT(*) AS n FROM drm_violations WHERE session_hash = ? AND created_at > ?').bind(session, now - 60).first<{ n: number }>();
  if ((recent?.n ?? 0) < MAX_PER_MINUTE) {
    for (const { kind, prompt } of known) {
      await db.prepare('INSERT INTO drm_violations (session_hash, ip_hash, kind, points, prompt_id, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(session, visitor.ip, kind, POINTS[kind], typeof prompt === 'string' && /^[a-z0-9-]{1,80}$/.test(prompt) ? prompt : null, now).run();
    }
    await db.prepare('DELETE FROM drm_violations WHERE created_at < ?').bind(now - KEEP_DAYS * 86_400).run();
  }
  // Đã được gỡ cấm thì tính lại từ lúc gỡ, để không bị chặn lại vì điểm cũ.
  const total = await db.prepare(
    `SELECT COALESCE(SUM(points), 0) AS points FROM drm_violations WHERE session_hash = ?1
       AND created_at > MAX(?2, COALESCE((SELECT MAX(lifted_at) FROM blocked_ips WHERE session_hash = ?1), 0))`
  ).bind(session, now - minutes * 60).first<{ points: number }>();
  const points = total?.points ?? 0;
  if (points < limit) return json({ ok: true, points, limit });
  const until = now + hours * 3600;
  const added = await db.prepare(
    `INSERT INTO blocked_ips (ip_hash, ip_hint, session_hash, reason, points, created_at, expires_at) SELECT ?1, ?2, ?3, 'copy_limit', ?4, ?5, ?6
     WHERE NOT EXISTS (SELECT 1 FROM blocked_ips WHERE ip_hash = ?1 AND lifted_at IS NULL AND expires_at > ?5) RETURNING id`
  ).bind(visitor.ip, visitor.hint, session, points, now, until).first();
  if (added) await audit(db, 'system', 'ip_blocked', code(visitor.ip), { points, hours, session: code(session) });
  return blockedResponse(visitor.ip, until);
}

/**
 * Hoàn tiền trên Polar, gọi SAU khi đã kiểm chữ ký. Hoàn một phần cũng kết thúc lượt thuê, đúng như
 * điều khoản đã ghi. `refund.*` chỉ tính khi tiền đã trả lại (succeeded). Trả true khi vừa thu hồi.
 */
export async function superPromptRefund(db: Database, type: string, data: Record<string, unknown>): Promise<boolean> {
  const isOrder = type === 'order.refunded';
  const orderId = isOrder ? data.id : data.order_id;
  if (typeof orderId !== 'string') return false;
  // Yêu cầu hoàn tiền của khách (nếu có) theo cùng trạng thái. synced_at chỉ ghi khi chính Polar báo về.
  if (isOrder || data.status === 'succeeded') {
    await db.prepare("UPDATE refund_requests SET status = 'refunded', synced_at = CASE WHEN ?1 THEN COALESCE(synced_at, ?2) ELSE synced_at END, updated_at = ?2 WHERE order_id = ?3").bind(isOrder ? 1 : 0, nowSec(), orderId).run();
  }
  if (!isOrder && data.status === 'succeeded') await db.prepare("UPDATE super_prompt_orders SET status = 'refunded', refunded_at = COALESCE(refunded_at, ?1), updated_at = ?1 WHERE order_id = ?2 AND status = 'paid'").bind(nowSec(), orderId).run();
  const checkoutId = isOrder && typeof data.checkout_id === 'string' ? data.checkout_id : null;
  const rental = await db.prepare('SELECT checkout_id, revoked_at FROM rental_sessions WHERE order_id = ? OR checkout_id = ? LIMIT 1').bind(orderId, checkoutId).first<{ checkout_id: string; revoked_at: number | null }>();
  if (!rental || rental.revoked_at !== null) return false;
  if (!isOrder && data.status !== 'succeeded') {
    await audit(db, 'polar', 'refund_waiting', orderId, { type, status: String(data.status ?? '') });
    return false;
  }
  const now = nowSec();
  const revoked = await db.prepare(
    `UPDATE rental_sessions SET status = 'closed', revoked_at = ?1, revoked_reason = 'refund', order_id = COALESCE(order_id, ?2), expires_at = MIN(COALESCE(expires_at, ?1), ?1)
     WHERE checkout_id = ?3 AND revoked_at IS NULL RETURNING checkout_id`
  ).bind(now, orderId, rental.checkout_id).first();
  if (!revoked) return false;
  await audit(db, 'polar', 'refund_revoked', orderId, { type, partial: data.status === 'partially_refunded', amount: Number(data.refunded_amount ?? data.amount ?? 0), currency: String(data.currency ?? '') });
  return true;
}

// --- Quản trị: chỉ gọi sau khi cổng đã xác nhận phiên admin ---

async function accessOverview(db: Database): Promise<Response> {
  const now = nowSec();
  const day = now - 86_400;
  const [config, blocks, accounts, log, stats, refunds] = await Promise.all([
    settings(db),
    db.prepare(`SELECT id, substr(ip_hash, 1, 8) AS code, ip_hint AS hint, substr(session_hash, 1, 8) AS account, reason, points, created_at AS createdAt, expires_at AS until, lifted_at AS liftedAt
      FROM blocked_ips ORDER BY (lifted_at IS NULL AND expires_at > ?) DESC, id DESC LIMIT 200`).bind(now).all(),
    db.prepare(`SELECT substr(r.session_hash, 1, 16) AS id, COUNT(CASE WHEN r.status = 'paid' OR r.revoked_at IS NOT NULL THEN 1 END) AS rentals, COUNT(r.revoked_at) AS revoked,
        MAX(r.created_at) AS lastAt, MAX(CASE WHEN r.status = 'paid' THEN r.expires_at END) AS until,
        (SELECT COALESCE(SUM(v.points), 0) FROM drm_violations v WHERE v.session_hash = r.session_hash) AS points
      FROM rental_sessions r WHERE r.session_hash NOT LIKE 'deleted-%' GROUP BY r.session_hash ORDER BY lastAt DESC LIMIT 200`).all(),
    db.prepare('SELECT id, at, actor, action, target, detail_json AS detail FROM audit_logs ORDER BY id DESC LIMIT 100').all<{ detail: string }>(),
    db.prepare(`SELECT (SELECT COUNT(*) FROM blocked_ips WHERE lifted_at IS NULL AND expires_at > ?1) AS blocked, (SELECT COUNT(*) FROM drm_violations WHERE points > 0 AND created_at > ?2) AS violations,
        (SELECT COUNT(*) FROM rental_sessions WHERE status = 'paid' AND expires_at > ?1) AS renting, (SELECT COUNT(*) FROM rental_sessions WHERE revoked_reason = 'refund') AS refunded`).bind(now, day).first(),
    db.prepare(`SELECT order_id AS "order", reason, note, decision, rule, status, created_at AS at FROM refund_requests ORDER BY (status = 'waiting' OR rule = 'polar_unknown') DESC, updated_at DESC LIMIT 100`).all(),
  ]);
  return json({ ok: true, now, stats, settings: { limit: config.limit, minutes: config.minutes, hours: config.hours }, refunds: refunds.results, blocks: blocks.results, accounts: accounts.results,
    audit: log.results.map((row) => ({ ...row, detail: JSON.parse(row.detail) as unknown })) });
}

async function unblock(db: Database, id: unknown, actor: string): Promise<Response> {
  if (!Number.isInteger(id)) return fail(400, 'BAD_ID');
  const now = nowSec();
  const row = await db.prepare('UPDATE blocked_ips SET lifted_at = ?1, lifted_by = ?2 WHERE id = ?3 AND lifted_at IS NULL AND expires_at > ?1 RETURNING ip_hash AS ip').bind(now, actor, id).first<{ ip: string }>();
  if (!row) return fail(404, 'NOT_FOUND');
  await audit(db, actor, 'ip_unblocked', code(row.ip));
  return json({ ok: true });
}

async function saveSettings(db: Database, input: Record<string, unknown>, actor: string): Promise<Response> {
  const [limit, minutes, hours] = [input.limit, input.minutes, input.hours];
  const within = (value: unknown, low: number, high: number): boolean => Number.isInteger(value) && (value as number) >= low && (value as number) <= high;
  if (!within(limit, 3, 100) || !within(minutes, 1, 1440) || !within(hours, 1, 720)) return fail(400, 'BAD_SETTINGS');
  await db.prepare('UPDATE drm_settings SET point_limit = ?, window_minutes = ?, block_hours = ? WHERE id = 1').bind(limit, minutes, hours).run();
  await audit(db, actor, 'settings_changed', '', { limit, minutes, hours });
  return json({ ok: true });
}

/** Đổi một IP khách gửi tới thành mã để tìm trong danh sách. IP không được lưu hay ghi log. */
async function lookup(db: Database, ip: unknown): Promise<Response> {
  if (typeof ip !== 'string' || !/^[0-9a-f.:]{3,45}$/i.test(ip.trim())) return fail(400, 'BAD_IP');
  const { salt } = await settings(db);
  return json({ ok: true, code: (await hashIp(salt, network(ip.trim()).key)).slice(0, 8) });
}

/**
 * Xóa "tài khoản": trình duyệt đã thuê. Phải gõ lại đúng mã của tài khoản. Mọi lượt thuê bị thu hồi và
 * tách khỏi trình duyệt đó; dòng đơn hàng được giữ để đối chiếu với Polar.
 */
async function deleteAccount(db: Database, input: Record<string, unknown>, actor: string): Promise<Response> {
  const { id, confirm } = input;
  if (typeof id !== 'string' || !/^[0-9a-f]{16}$/.test(id)) return fail(400, 'BAD_ID');
  if (typeof confirm !== 'string' || confirm.trim().toUpperCase() !== code(id)) return fail(400, 'CONFIRM_MISMATCH');
  const found = (await db.prepare('SELECT DISTINCT session_hash AS hash FROM rental_sessions WHERE substr(session_hash, 1, 16) = ? LIMIT 2').bind(id).all<{ hash: string }>()).results;
  if (found.length !== 1) return fail(404, 'NOT_FOUND');
  const [{ hash }] = found;
  const now = nowSec();
  const rows = (await db.prepare(
    `UPDATE rental_sessions SET status = 'closed', revoked_at = COALESCE(revoked_at, ?1), revoked_reason = COALESCE(revoked_reason, 'account_deleted'),
       expires_at = MIN(COALESCE(expires_at, ?1), ?1), session_hash = 'deleted-' || checkout_id WHERE session_hash = ?2 RETURNING checkout_id`
  ).bind(now, hash).all()).results;
  await db.prepare('DELETE FROM drm_violations WHERE session_hash = ?').bind(hash).run();
  await db.prepare('UPDATE blocked_ips SET session_hash = NULL WHERE session_hash = ?').bind(hash).run();
  await db.prepare('UPDATE super_prompt_orders SET session_hash = NULL WHERE session_hash = ?').bind(hash).run();
  for (const table of ['usage_events', 'usage_user_route_stats']) await db.prepare(`DELETE FROM ${table} WHERE account_key = ?`).bind(`r-${id}`).run();
  await audit(db, actor, 'account_deleted', code(id), { rentals: rows.length });
  return json({ ok: true, rentals: rows.length });
}

/** `/super-prompt-admin/api/access*`. Trả null khi không phải đường dẫn của phần này. */
export async function accessAdmin(db: Database, method: string, route: string, input: Record<string, unknown>, actor: string): Promise<Response | null> {
  if (method === 'GET') return route === '/access' ? accessOverview(db) : null;
  if (route === '/access/unblock') return unblock(db, input.id, actor);
  if (route === '/access/settings') return saveSettings(db, input, actor);
  if (route === '/access/lookup') return lookup(db, input.ip);
  if (route === '/access/delete-account') return deleteAccount(db, input, actor);
  return null;
}
