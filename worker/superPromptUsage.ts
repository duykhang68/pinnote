/**
 * Thống kê truy cập nội bộ của shday.app (`POST /api/telemetry/track`) và số liệu cho Smart Report.
 *
 * - URL của trang không đổi: site/sp/beacon.js gửi ngầm bằng sendBeacon.
 * - Đường dẫn luôn bị bỏ query và fragment; đoạn trông như mã, email hay token bị thay bằng `:id`.
 * - Khách ẩn danh nhận một cookie HttpOnly chỉ gửi tới đường dẫn này. Người đã thuê được nhận ra bằng
 *   dấu do server ký (`trackToken`), nên trang không tự nhận mình là tài khoản khác được.
 *
 * First-party page counts. No query strings, raw IPs, cookies or user agents are stored.
 */
import { type Database, fail, json, nowSec } from './superPrompt.ts';
import { drmSalt, visitorOf } from './superPromptDrm.ts';

export const TRACK_PATH = '/api/telemetry/track';
const COOKIE = 'sp_vid';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 180;
const MAX_BODY = 2048;
const PER_MINUTE = 60;
const MAX_PATHS = 200;
const KEEP_DAYS = 30;
const MAX_DURATION = 6 * 3600 * 1000;
const PROMPT_PATH = /^\/prompts\/p-[0-9a-f]{16}$/;
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor/i;

const hex = (bytes: ArrayBuffer): string => Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
async function hmac(key: string, text: string): Promise<string> {
  const imported = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', imported, new TextEncoder().encode(text)));
}

/** Dấu nhận ra trình duyệt đã thuê: 16 ký tự đầu của mã phiên và chữ ký của server. */
export async function trackToken(db: Database, sessionHash: string): Promise<string> {
  const id = sessionHash.slice(0, 16);
  return `${id}.${(await hmac(await drmSalt(db), `track|${id}`)).slice(0, 32)}`;
}

/** null khi không phải đường dẫn hợp lệ hoặc là khu quản trị. */
export function pathKey(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 300) return null;
  const path = input.split(/[?#]/)[0].replace(/\/{2,}/g, '/').replace(/(?<=.)\/+$/, '');
  if (!/^\/[A-Za-z0-9\-._~%/@:+]*$/.test(path) || /^\/(?:admin-only|super-prompt-admin|api|site)(?:\/|$)/.test(path)) return null;
  if (PROMPT_PATH.test(path)) return path;
  const clean = path.split('/').map((part) => (/[@%:+]|^[0-9a-f-]{16,}$|^\d{6,}$/i.test(part) || part.length > 40 || (part.length >= 20 && /\d/.test(part) && /[a-z]/i.test(part) && !part.includes('-')) ? ':id' : part)).join('/');
  return clean.length <= 200 ? clean : null;
}
const hostOf = (input: unknown): string => {
  if (typeof input !== 'string' || !/^[a-z0-9.-]{1,100}$/i.test(input)) return '';
  return input.toLowerCase();
};

/** Luôn trả 204 khi bỏ qua, để không cho người gửi biết vì sao. */
const done = (headers: Record<string, string> = {}): Response => new Response(null, { status: 204, headers: { 'cache-control': 'no-store', ...headers } });

function parse(text: string): { path?: unknown; ref?: unknown; ms?: unknown; account?: unknown } | null {
  try {
    const value = JSON.parse(text) as unknown;
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

export async function trackUsage(request: Request, db: Database | undefined, url: URL): Promise<Response> {
  if (request.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED');
  if (request.headers.get('origin') !== url.origin) return fail(403, 'FORBIDDEN');
  if (!db) return fail(503, 'NO_DATABASE');
  if (Number(request.headers.get('content-length') ?? '0') > MAX_BODY) return fail(413, 'TOO_LARGE');
  const text = await request.text();
  if (text.length > MAX_BODY) return fail(413, 'TOO_LARGE');
  const input = parse(text);
  const path = pathKey(input?.path);
  if (!input || !path) return fail(400, 'BAD_PATH');
  if (BOT.test(request.headers.get('user-agent') ?? '')) return done();
  try {
    const now = nowSec();
    let account = '';
    let cookie: Record<string, string> = {};
    if (typeof input.account === 'string' && /^[0-9a-f]{16}\.[0-9a-f]{32}$/.test(input.account)) {
      const [id] = input.account.split('.');
      if (await trackToken(db, id) === input.account) account = `r-${id}`;
    }
    if (!account) {
      const known = new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{32})(?:;|$)`).exec(request.headers.get('cookie') ?? '')?.[1];
      const id = known ?? hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
      account = `v-${(await hmac(await drmSalt(db), `visitor|${id}`)).slice(0, 16)}`;
      if (!known) cookie = { 'set-cookie': `${COOKIE}=${id}; Path=/api/telemetry; Max-Age=${COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax` };
    }
    // Có `ms` là lúc rời trang: chỉ cộng thời gian, không tính thêm lượt.
    if (input.ms !== undefined) {
      const ms = Number(input.ms);
      if (!Number.isFinite(ms) || ms < 0) return fail(400, 'BAD_DURATION');
      await db.prepare('UPDATE usage_user_route_stats SET total_ms = total_ms + ? WHERE account_key = ? AND path_key = ?').bind(Math.round(Math.min(ms, MAX_DURATION)), account, path).run();
      return done();
    }
    const { ip } = await visitorOf(request, db, null);
    const recent = await db.prepare('SELECT COUNT(*) AS n FROM usage_events WHERE ip_hash = ? AND created_at > ?').bind(ip, now - 60).first<{ n: number }>();
    if ((recent?.n ?? 0) >= PER_MINUTE) return fail(429, 'TOO_MANY');
    // Mỗi tài khoản tối đa MAX_PATHS đường dẫn khác nhau, để không ai làm phình bảng bằng địa chỉ bịa.
    const counted = await db.prepare(
      `INSERT INTO usage_user_route_stats (account_key, path_key, hits, first_at, last_at) SELECT ?1, ?2, 1, ?3, ?3
       WHERE EXISTS (SELECT 1 FROM usage_user_route_stats WHERE account_key = ?1 AND path_key = ?2) OR (SELECT COUNT(*) FROM usage_user_route_stats WHERE account_key = ?1) < ?4
       ON CONFLICT (account_key, path_key) DO UPDATE SET hits = hits + 1, last_at = excluded.last_at RETURNING hits`
    ).bind(account, path, now, MAX_PATHS).first();
    if (counted) {
      const referrer = hostOf(input.ref);
      await db.prepare('INSERT INTO usage_events (account_key, path_key, referrer_host, ip_hash, created_at) VALUES (?, ?, ?, ?, ?)').bind(account, path, referrer === url.hostname ? '' : referrer, ip, now).run();
      // Dọn dần, không cần tác vụ định kỳ.
      if (Math.random() < 0.02) await db.prepare('DELETE FROM usage_events WHERE created_at < ?').bind(now - KEEP_DAYS * 86_400).run();
    }
    return done(cookie);
  } catch {
    console.error('[usage] SERVER_ERROR');
    return fail(500, 'SERVER_ERROR');
  }
}

/** Số liệu cho Smart Report. Chỉ gọi sau khi cổng đã xác nhận phiên admin. */
export async function usageReport(db: Database): Promise<Response> {
  const now = nowSec();
  const [stats, top, referrers, rows] = await Promise.all([
    db.prepare(`SELECT (SELECT COALESCE(SUM(hits), 0) FROM usage_user_route_stats) AS hits, (SELECT COUNT(DISTINCT account_key) FROM usage_events WHERE created_at > ?1) AS active,
      (SELECT COUNT(*) FROM usage_events WHERE created_at > ?2) AS today, (SELECT COUNT(*) FROM usage_user_route_stats) AS "rows"`).bind(now - 7 * 86_400, now - 86_400).first(),
    db.prepare('SELECT path_key AS path, SUM(hits) AS hits FROM usage_user_route_stats GROUP BY path_key ORDER BY hits DESC LIMIT 1').first(),
    db.prepare("SELECT referrer_host AS host, COUNT(*) AS hits FROM usage_events WHERE referrer_host <> '' GROUP BY 1 ORDER BY 2 DESC LIMIT 10").all(),
    db.prepare(`SELECT u.account_key AS account, u.path_key AS path, p.title, u.hits, u.total_ms AS ms, u.first_at AS firstAt, u.last_at AS lastAt
      FROM usage_user_route_stats u LEFT JOIN prompts p ON u.path_key = '/prompts/' || p.id ORDER BY u.hits DESC, u.last_at DESC LIMIT 2000`).all(),
  ]);
  return json({ ok: true, stats, top, referrers: referrers.results, rows: rows.results });
}
