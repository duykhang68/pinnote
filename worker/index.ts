/**
 * PinNote backend (Cloudflare Pages advanced mode `_worker.js`).
 *
 * Same Pages project + same domain as the static frontend (no CORS, no second
 * deployment). `dist/_routes.json` limits this Worker to `/api/*`, so static
 * pages never pay a Worker hop (CLS = 0 untouched).
 *
 * Storage (bindings in wrangler.jsonc):
 *   PINNOTE_DB    → D1 database `pinnotedb`  (vault, payments, tracking, media index)
 *   PINNOTE_MEDIA → R2 bucket   `pinnote-media` (images / audio / video)
 *
 * Routes (auth = Firebase ID token in `Authorization: Bearer …`, same check
 * as server.ts `verifyFirebaseIdToken`):
 *   GET    /api/health                 → D1 + R2 binding status
 *   GET    /api/v1/vault               → read the caller's vault   (auth)
 *   PUT    /api/v1/vault               → write the caller's vault  (auth)
 *   POST   /api/v1/media               → upload to R2 (raw body, ?filename=) (auth)
 *   GET    /api/v1/media/:id           → stream from R2 (id is an unguessable UUID)
 *   DELETE /api/v1/media/:id           → delete (owner or admin) (auth)
 * Any other /api/* route: proxied to ORIGIN_URL when set (legacy Node backend),
 * otherwise a bilingual JSON 404.
 */
import firebaseConfig from '../firebase-applet-config.json';

interface D1Result<T = unknown> { results?: T[] }
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  run(): Promise<unknown>;
  all<T = unknown>(): Promise<D1Result<T>>;
  first<T = unknown>(): Promise<T | null>;
}
interface D1Database { prepare(query: string): D1PreparedStatement }
interface R2ObjectBody {
  body: ReadableStream;
  httpEtag: string;
  size: number;
}
interface R2Bucket {
  put(key: string, value: ReadableStream | ArrayBuffer, opts?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<R2ObjectBody | null>;
  delete(key: string): Promise<void>;
  head(key: string): Promise<unknown>;
}

export interface Env {
  ORIGIN_URL?: string;
  ADMIN_EMAILS?: string;
  PINNOTE_DB?: D1Database;
  PINNOTE_MEDIA?: R2Bucket;
}

const MAX_MEDIA_BYTES = 10 * 1024 * 1024;
const MAX_VAULT_BYTES = 2 * 1024 * 1024;
const ALLOWED_MEDIA = /^(image\/(png|jpe?g|gif|webp|avif|svg\+xml)|audio\/[\w.+-]+|video\/(mp4|webm|quicktime))$/;
const DEFAULT_ADMIN_EMAILS = ['tamsudev.com@gmail.com'];

interface Identity { sub: string; email: string; isAdmin: boolean }

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });
}

function err(status: number, code: string, vi: string, en: string): Response {
  return json({ ok: false, error: { code, message: `${vi} · ${en}` } }, status);
}

async function verifyIdentity(request: Request, env: Env): Promise<Identity | null> {
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (token.length < 40 || token.startsWith('pn_live_')) return null;
  const apiKey = (firebaseConfig as { apiKey?: string }).apiKey;
  if (!apiKey) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: token }) }
    );
    if (!resp.ok) return null;
    const payload = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; providerUserInfo?: Array<{ providerId?: string; rawId?: string; email?: string }> }>;
    };
    const user = payload.users?.[0];
    if (!user?.localId) return null;
    const g = user.providerUserInfo?.find((p) => p.providerId === 'google.com');
    const sub = String(g?.rawId || user.localId).trim();
    const email = String(g?.email || user.email || '').trim().toLowerCase();
    const admins = new Set([
      ...DEFAULT_ADMIN_EMAILS,
      ...String(env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    ]);
    return { sub, email, isAdmin: Boolean(user.emailVerified) && admins.has(email) };
  } catch {
    return null;
  }
}

const needAuth = () => err(401, 'AUTH_REQUIRED', 'Cần đăng nhập Google SSO.', 'Sign in with Google SSO.');
const noDb = () => err(503, 'DB_NOT_BOUND', 'Chưa gắn D1 pinnotedb.', 'D1 binding pinnotedb is not attached.');
const noR2 = () => err(503, 'R2_NOT_BOUND', 'Chưa gắn R2 pinnote-media.', 'R2 binding pinnote-media is not attached.');

async function handleVault(request: Request, env: Env): Promise<Response> {
  if (!env.PINNOTE_DB) return noDb();
  const who = await verifyIdentity(request, env);
  if (!who) return needAuth();
  if (request.method === 'GET') {
    const row = await env.PINNOTE_DB.prepare(
      'SELECT vault_json, version, updated_at FROM account_vaults WHERE google_sub = ?'
    ).bind(who.sub).first<{ vault_json: string; version: number; updated_at: string }>();
    if (!row) return json({ ok: true, vault: null });
    return json({ ok: true, vault: JSON.parse(row.vault_json), version: row.version, updatedAt: row.updated_at });
  }
  if (request.method === 'PUT') {
    const raw = await request.text();
    if (raw.length > MAX_VAULT_BYTES) {
      return err(413, 'VAULT_TOO_LARGE', 'Vault vượt 2MB.', 'Vault exceeds 2MB.');
    }
    let body: { vault?: unknown; planTier?: string };
    try { body = JSON.parse(raw); } catch { return err(400, 'BAD_JSON', 'JSON không hợp lệ.', 'Invalid JSON.'); }
    if (body.vault === undefined) return err(400, 'VAULT_REQUIRED', 'Thiếu trường vault.', 'Missing "vault" field.');
    const now = new Date().toISOString();
    await env.PINNOTE_DB.prepare(
      `INSERT INTO account_vaults (google_sub, email, plan_tier, vault_json, version, updated_at)
       VALUES (?, ?, ?, ?, 1, ?)
       ON CONFLICT(google_sub) DO UPDATE SET
         email = excluded.email, vault_json = excluded.vault_json,
         version = account_vaults.version + 1, updated_at = excluded.updated_at`
    ).bind(who.sub, who.email, body.planTier === 'pro' ? 'pro' : 'free', JSON.stringify(body.vault), now).run();
    return json({ ok: true, updatedAt: now });
  }
  return err(405, 'METHOD_NOT_ALLOWED', 'Phương thức không hỗ trợ.', 'Method not allowed.');
}

async function handleMedia(request: Request, env: Env, url: URL): Promise<Response> {
  if (!env.PINNOTE_DB) return noDb();
  if (!env.PINNOTE_MEDIA) return noR2();
  const idMatch = url.pathname.match(/^\/api\/v1\/media\/([0-9a-f-]{36})$/);

  if (request.method === 'POST' && url.pathname === '/api/v1/media') {
    const who = await verifyIdentity(request, env);
    if (!who) return needAuth();
    const contentType = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_MEDIA.test(contentType)) {
      return err(415, 'MEDIA_TYPE_UNSUPPORTED', 'Chỉ nhận ảnh/âm thanh/video.', 'Only image/audio/video uploads are accepted.');
    }
    const declared = Number(request.headers.get('content-length') || 0);
    if (declared > MAX_MEDIA_BYTES) {
      return err(413, 'MEDIA_TOO_LARGE', 'Tệp vượt 10MB.', 'File exceeds 10MB.');
    }
    const buf = await request.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > MAX_MEDIA_BYTES) {
      return err(413, 'MEDIA_SIZE_INVALID', 'Kích thước tệp không hợp lệ (≤ 10MB).', 'Invalid file size (≤ 10MB).');
    }
    const id = crypto.randomUUID();
    const ext = (contentType.split('/')[1] || 'bin').replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
    const ym = new Date().toISOString().slice(0, 7).replace('-', '');
    const key = `u/${who.sub}/${ym}/${id}.${ext}`;
    const filename = (url.searchParams.get('filename') || '').slice(0, 120);
    await env.PINNOTE_MEDIA.put(key, buf, { httpMetadata: { contentType } });
    await env.PINNOTE_DB.prepare(
      'INSERT INTO media_assets (id, r2_key, owner_sub, filename, content_type, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).bind(id, key, who.sub, filename, contentType, buf.byteLength, new Date().toISOString()).run();
    return json({ ok: true, id, url: `/api/v1/media/${id}`, contentType, size: buf.byteLength }, 201);
  }

  if (idMatch && (request.method === 'GET' || request.method === 'HEAD')) {
    const row = await env.PINNOTE_DB.prepare(
      'SELECT r2_key, content_type FROM media_assets WHERE id = ?'
    ).bind(idMatch[1]).first<{ r2_key: string; content_type: string }>();
    if (!row) return err(404, 'MEDIA_NOT_FOUND', 'Không tìm thấy tệp.', 'Media not found.');
    const obj = await env.PINNOTE_MEDIA.get(row.r2_key);
    if (!obj) return err(404, 'MEDIA_NOT_FOUND', 'Không tìm thấy tệp.', 'Media not found.');
    return new Response(request.method === 'HEAD' ? null : obj.body, {
      headers: {
        'content-type': row.content_type,
        'content-length': String(obj.size),
        etag: obj.httpEtag,
        'cache-control': 'public, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; sandbox",
      },
    });
  }

  if (idMatch && request.method === 'DELETE') {
    const who = await verifyIdentity(request, env);
    if (!who) return needAuth();
    const row = await env.PINNOTE_DB.prepare(
      'SELECT r2_key, owner_sub FROM media_assets WHERE id = ?'
    ).bind(idMatch[1]).first<{ r2_key: string; owner_sub: string }>();
    if (!row) return err(404, 'MEDIA_NOT_FOUND', 'Không tìm thấy tệp.', 'Media not found.');
    if (row.owner_sub !== who.sub && !who.isAdmin) {
      return err(403, 'FORBIDDEN', 'Bạn không sở hữu tệp này.', 'You do not own this file.');
    }
    await env.PINNOTE_MEDIA.delete(row.r2_key);
    await env.PINNOTE_DB.prepare('DELETE FROM media_assets WHERE id = ?').bind(idMatch[1]).run();
    return json({ ok: true });
  }

  return err(405, 'METHOD_NOT_ALLOWED', 'Phương thức không hỗ trợ.', 'Method not allowed.');
}

async function proxyToOrigin(request: Request, env: Env, url: URL): Promise<Response> {
  if (!env.ORIGIN_URL) {
    return err(404, 'ROUTE_NOT_FOUND', 'Không có API này.', 'No such API route.');
  }
  const originUrl = `${env.ORIGIN_URL.replace(/\/+$/, '')}${url.pathname}${url.search}`;
  const headers = new Headers(request.headers);
  headers.set('x-forwarded-host', url.host);
  headers.set('x-forwarded-proto', url.protocol.replace(':', ''));
  const init: RequestInit = { method: request.method, headers, redirect: 'manual' };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
    (init as { duplex?: string }).duplex = 'half';
  }
  try {
    const upstream = await fetch(originUrl, init);
    const h = new Headers(upstream.headers);
    h.set('x-pinnote-edge', 'cloudflare-worker');
    return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: h });
  } catch {
    return err(502, 'ORIGIN_UNREACHABLE',
      'Máy chủ API tạm thời không kết nối được — ghi chú vẫn lưu an toàn trên thiết bị này.',
      'API server is temporarily unreachable — your notes remain safely stored on this device.');
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/api/health') {
        let db = false;
        if (env.PINNOTE_DB) {
          try { await env.PINNOTE_DB.prepare('SELECT 1').first(); db = true; } catch { db = false; }
        }
        return json({ ok: db, d1: db, r2: Boolean(env.PINNOTE_MEDIA), service: 'pinnote-edge' });
      }
      if (url.pathname === '/api/v1/vault') return await handleVault(request, env);
      if (url.pathname === '/api/v1/media' || url.pathname.startsWith('/api/v1/media/')) {
        return await handleMedia(request, env, url);
      }
      if (url.pathname.startsWith('/api/')) return await proxyToOrigin(request, env, url);
      return new Response('Not Found', { status: 404 });
    } catch {
      return err(500, 'INTERNAL_ERROR', 'Lỗi máy chủ.', 'Server error.');
    }
  },
};
