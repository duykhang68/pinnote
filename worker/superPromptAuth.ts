/**
 * Đăng nhập riêng của `/super-prompt-admin`, tách hẳn khỏi `/admin-only`.
 *
 * Luồng: trang đăng nhập mở cửa sổ Google → nhận ID token → POST
 * `/super-prompt-admin/auth/session` → server kiểm chữ ký, hạn và danh sách admin
 * trong D1 → cấp cookie `sp_admin_session`. Cookie là chuỗi ngẫu nhiên, D1 chỉ giữ mã băm.
 *
 * Mọi quyền đều đọc từ cookie này. Cookie của `/admin-only` không được đọc tới, và
 * cookie này có Path riêng nên `/admin-only` cũng không bao giờ nhận được.
 *
 * Own sign-in for `/super-prompt-admin`: verified Google ID token in, opaque D1 session out.
 */
import { type Database, fail, json, nowSec } from './superPrompt.ts';

export const ADMIN_PAGE = '/super-prompt-admin';
export const SESSION_COOKIE = 'sp_admin_session';
export const SESSION_TTL = 12 * 60 * 60;
/** Chỉ nhận token của lượt đăng nhập vừa xong, không nhận phiên Google cũ của app khác. */
const FRESH_SIGN_IN = 5 * 60;
const CLOCK_SKEW = 60;
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export const isAdminPagePath = (pathname: string): boolean => pathname === ADMIN_PAGE || pathname.startsWith(`${ADMIN_PAGE}/`) || pathname === `${ADMIN_PAGE}.html`;

export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function decodePart(part: string): Uint8Array<ArrayBuffer> {
  const text = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
  return bytes;
}
const decodeJson = (part: string): Record<string, unknown> => JSON.parse(new TextDecoder().decode(decodePart(part))) as Record<string, unknown>;

interface Jwk extends JsonWebKey {
  kid?: string;
}
let keyCache: { until: number; keys: Jwk[] } | null = null;

async function signingKey(kid: string): Promise<CryptoKey | null> {
  const find = () => keyCache?.keys.find((key) => key.kid === kid);
  if (!keyCache || Date.now() > keyCache.until || !find()) {
    const res = await fetch(JWKS_URL, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`JWKS_HTTP_${res.status}`);
    const age = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? '300');
    keyCache = { until: Date.now() + Math.min(age, 6 * 3600) * 1000, keys: ((await res.json()) as { keys?: Jwk[] }).keys ?? [] };
  }
  const jwk = find();
  return jwk ? crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']) : null;
}

/** Email đã xác minh của lượt đăng nhập Google vừa xong; null khi token sai ở bất kỳ điểm nào. */
export async function verifiedEmail(idToken: string, projectId: string): Promise<string | null> {
  const parts = idToken.split('.');
  if (!projectId || parts.length !== 3 || idToken.length > 8192) return null;
  let header: Record<string, unknown>;
  let claims: Record<string, unknown>;
  let signature: Uint8Array<ArrayBuffer>;
  try {
    header = decodeJson(parts[0]);
    claims = decodeJson(parts[1]);
    signature = decodePart(parts[2]);
  } catch {
    return null;
  }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;
  const key = await signingKey(header.kid);
  if (!key || !(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signature, new TextEncoder().encode(`${parts[0]}.${parts[1]}`)))) return null;
  const now = nowSec();
  const at = (name: string): number => (typeof claims[name] === 'number' ? (claims[name] as number) : NaN);
  const provider = (claims.firebase as { sign_in_provider?: unknown } | undefined)?.sign_in_provider;
  const valid = claims.aud === projectId && claims.iss === `https://securetoken.google.com/${projectId}` && typeof claims.sub === 'string' && claims.sub !== ''
    && at('exp') > now && at('iat') <= now + CLOCK_SKEW && at('auth_time') <= now + CLOCK_SKEW && now - at('auth_time') <= FRESH_SIGN_IN
    && provider === 'google.com' && claims.email_verified === true && typeof claims.email === 'string';
  return valid ? (claims.email as string).trim().toLowerCase() : null;
}

function sessionToken(request: Request): string | null {
  return new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(request.headers.get('cookie') ?? '')?.[1] ?? null;
}

/** Mã ngắn của admin đang đăng nhập (phiên còn hạn VÀ email vẫn trong danh sách), để ghi nhật ký. Lỗi nào cũng là không có quyền. */
export async function adminActor(request: Request, db: Database | undefined): Promise<string | null> {
  const token = sessionToken(request);
  if (!token || !db) return null;
  try {
    const row = await db.prepare(
      `SELECT a.email_hash AS who FROM super_prompt_admin_sessions s JOIN super_prompt_admins a ON a.email_hash = s.email_hash
       WHERE s.token_hash = ? AND s.expires_at > ?`
    ).bind(await sha256(token), nowSec()).first<{ who: string }>();
    return row?.who ? `admin:${row.who.slice(0, 8)}` : null;
  } catch {
    return null;
  }
}

const cookie = (value: string, maxAge: number): string => `${SESSION_COOKIE}=${value}; Path=${ADMIN_PAGE}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

async function signIn(request: Request, db: Database, projectId: string): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { idToken?: unknown } | null;
  if (typeof body?.idToken !== 'string') return fail(400, 'BAD_REQUEST');
  let email: string | null;
  try {
    email = await verifiedEmail(body.idToken, projectId);
  } catch (error) {
    console.error('[super-prompt-auth]', error instanceof Error ? error.message : 'error');
    return fail(503, 'PROVIDER_UNAVAILABLE');
  }
  if (!email) return fail(401, 'INVALID_SIGN_IN');
  const emailHash = await sha256(email);
  const admin = await db.prepare('SELECT 1 AS ok FROM super_prompt_admins WHERE email_hash = ?').bind(emailHash).first<{ ok: number }>();
  if (admin?.ok !== 1) return fail(403, 'NOT_ADMIN');
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const now = nowSec();
  await db.prepare('DELETE FROM super_prompt_admin_sessions WHERE expires_at <= ?').bind(now).run();
  await db.prepare('INSERT INTO super_prompt_admin_sessions (token_hash, email_hash, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), emailHash, now, now + SESSION_TTL).run();
  return json({ ok: true }, 200, { 'set-cookie': cookie(token, SESSION_TTL) });
}

/** `/super-prompt-admin/auth/*`: cấp và thu hồi phiên. Chỉ nhận lệnh từ chính trang này. */
export async function adminAuthApi(request: Request, db: Database | undefined, url: URL, projectId: string): Promise<Response> {
  if (request.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED');
  if (request.headers.get('origin') !== url.origin) return fail(403, 'FORBIDDEN');
  if (!db) return fail(503, 'NO_DATABASE');
  const route = url.pathname.slice(`${ADMIN_PAGE}/auth`.length);
  try {
    if (route === '/session') return await signIn(request, db, projectId);
    if (route !== '/logout') return fail(404, 'NOT_FOUND');
    const token = sessionToken(request);
    if (token) await db.prepare('DELETE FROM super_prompt_admin_sessions WHERE token_hash = ?').bind(await sha256(token)).run();
    return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
  } catch (error) {
    console.error('[super-prompt-auth]', error instanceof Error ? error.message : 'error');
    return fail(500, 'SERVER_ERROR');
  }
}
