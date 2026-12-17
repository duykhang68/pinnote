/**
 * VKey (macOS) licensing: 6-month free trial (17/12/2026 → 17/06/2027) +
 * Polar-validated paid license.
 *
 * The desktop app calls POST /api/v1/vkey/license with an anonymous device
 * fingerprint (SHA-256, no personal data), its binary hash and optionally a
 * Polar license key. This Worker:
 *   1. creates the trial exactly once per device (never resets),
 *   2. validates a paid key against Polar before upgrading the plan,
 *   3. signs the entitlement with Ed25519 (`VKEY_ED25519_PRIVATE_KEY` secret).
 *
 * The app only embeds the Ed25519 PUBLIC key and verifies the token offline.
 * The private key never leaves Cloudflare Worker secrets.
 */

interface D1Result<T = unknown> { results?: T[] }
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  run(): Promise<unknown>;
  all<T = unknown>(): Promise<D1Result<T>>;
  first<T = unknown>(): Promise<T | null>;
}
interface D1Database { prepare(query: string): D1PreparedStatement }

export interface VKeyLicenseEnv {
  PINNOTE_DB?: D1Database;
  VKEY_ED25519_PRIVATE_KEY?: string;
  POLAR_ACCESS_TOKEN?: string;
  POLAR_ENV?: string;
  POLAR_API_BASE_URL?: string;
  POLAR_ORGANIZATION_ID?: string;
  VKEY_LICENSE_BENEFIT_ID?: string;
  POLAR_CHECKOUT_LINK_VKEY?: string;
}

export const VKEY_TRIAL_MONTHS = 6;

/** Cộng theo lịch tháng (giữ ngày/giờ, kẹp ngày cuối tháng) thay vì 6×30 ngày. */
export function addMonthsIso(startMs: number, months: number): string {
  const date = new Date(startMs);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const daysInMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, daysInMonth));
  return date.toISOString();
}
const PAID_TOKEN_MS = 30 * 24 * 60 * 60 * 1000;
const RATE_LIMIT_PER_MINUTE = 60;
const MAX_BODY_BYTES = 4096;

interface VKeyLicenseRow {
  device_fingerprint: string;
  plan: string;
  trial_started_at: string;
  trial_expires_at: string;
  paid_expires_at: string | null;
  license_key_hash: string | null;
  polar_customer_id: string | null;
  binary_hash: string;
  app_version: string;
  created_at: string;
  updated_at: string;
}

interface VKeyLicenseBindingRow {
  license_key_hash: string;
  device_fingerprint: string;
  bound_at: string;
}

const LICENSE_BOUND_CODE = 'LICENSE_KEY_BOUND_TO_ANOTHER_DEVICE';
const LICENSE_BOUND_MESSAGE =
  'Mã bản quyền đã được kích hoạt trên thiết bị khác. Mỗi mã chỉ dùng cho một thiết bị.';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function apiError(status: number, code: string, message: string): Response {
  return json({ ok: false, error: { code, message } }, status);
}

function textEncoder(): TextEncoder { return new TextEncoder(); }

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array | null {
  try {
    const normalized = value.trim().replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function base64UrlEncode(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder().encode(value));
  return hex(new Uint8Array(digest));
}

function isHex64(value: string): boolean {
  return /^[0-9a-f]{64}$/.test(value);
}

// PKCS#8 prefix for Ed25519 followed by the 32-byte private seed.
const ED25519_PKCS8_PREFIX = new Uint8Array([
  0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70,
  0x04, 0x22, 0x04, 0x20,
]);

async function signToken(payloadJson: string, seedBase64: string): Promise<string> {
  const seed = base64ToBytes(seedBase64);
  if (!seed || seed.length !== 32) {
    throw new Error('VKEY_ED25519_PRIVATE_KEY phải là base64 của 32-byte seed');
  }
  const pkcs8 = new Uint8Array(ED25519_PKCS8_PREFIX.length + seed.length);
  pkcs8.set(ED25519_PKCS8_PREFIX, 0);
  pkcs8.set(seed, ED25519_PKCS8_PREFIX.length);
  const key = await crypto.subtle.importKey('pkcs8', pkcs8 as BufferSource, { name: 'Ed25519' }, false, ['sign']);
  const payloadBytes = textEncoder().encode(payloadJson);
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, key, payloadBytes as BufferSource));
  return `vkey1.${base64UrlEncode(payloadBytes)}.${base64UrlEncode(signature)}`;
}

interface PolarValidation {
  ok: boolean;
  code?: string;
  expiresAt?: string | null;
  customerId?: string | null;
}

async function validatePolarLicenseKey(key: string, env: VKeyLicenseEnv): Promise<PolarValidation> {
  const organizationId = env.POLAR_ORGANIZATION_ID?.trim() ?? '';
  if (!organizationId) return { ok: false, code: 'POLAR_NOT_CONFIGURED' };
  const apiBase = (env.POLAR_API_BASE_URL?.trim()
    || (env.POLAR_ENV?.trim().toLowerCase() === 'production' ? 'https://api.polar.sh' : 'https://sandbox-api.polar.sh')
  ).replace(/\/+$/, '');
  const body: Record<string, string> = { key, organization_id: organizationId };
  if (env.VKEY_LICENSE_BENEFIT_ID?.trim()) body.benefit_id = env.VKEY_LICENSE_BENEFIT_ID.trim();
  try {
    // Customer-portal endpoint: thiết kế cho desktop app, không cần access token
    // (token không bao giờ được nhúng vào app/DMG). Worker chỉ thêm rate limit
    // và phát token Ed25519.
    const upstream = await fetch(`${apiBase}/v1/customer-portal/license-keys/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (upstream.status === 404) return { ok: false, code: 'INVALID_LICENSE_KEY' };
    if (!upstream.ok) {
      console.error('VKey: Polar license validate thất bại', upstream.status);
      return { ok: false, code: 'POLAR_UNAVAILABLE' };
    }
    const data = (await upstream.json().catch(() => null)) as { expires_at?: string | null; customer_id?: string | null } | null;
    if (!data) return { ok: false, code: 'POLAR_UNAVAILABLE' };
    return { ok: true, expiresAt: data.expires_at ?? null, customerId: data.customer_id ?? null };
  } catch {
    return { ok: false, code: 'POLAR_UNAVAILABLE' };
  }
}

async function allowRequest(db: D1Database, ipHash: string): Promise<boolean> {
  const minuteBucket = Math.floor(Date.now() / 60000);
  const row = await db.prepare(
    `INSERT INTO vkey_rate_limits (ip_hash, minute_bucket, count) VALUES (?, ?, 1)
     ON CONFLICT(ip_hash, minute_bucket) DO UPDATE SET count = count + 1
     RETURNING count`
  ).bind(ipHash, minuteBucket).first<{ count: number }>();
  if ((row?.count ?? 0) === 1) {
    await db.prepare('DELETE FROM vkey_rate_limits WHERE minute_bucket < ?')
      .bind(minuteBucket - 2).run().catch(() => undefined);
  }
  return (row?.count ?? 0) <= RATE_LIMIT_PER_MINUTE;
}

function readClientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip')?.trim() || 'unknown';
}

function clean(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLength);
}

async function findLicense(db: D1Database, fingerprint: string): Promise<VKeyLicenseRow | null> {
  return db.prepare('SELECT * FROM vkey_licenses WHERE device_fingerprint = ?')
    .bind(fingerprint)
    .first<VKeyLicenseRow>();
}

async function findBinding(db: D1Database, keyHash: string): Promise<VKeyLicenseBindingRow | null> {
  return db.prepare(
    'SELECT license_key_hash, device_fingerprint, bound_at FROM vkey_license_bindings WHERE license_key_hash = ?'
  ).bind(keyHash).first<VKeyLicenseBindingRow>();
}

/** Key hash đã nằm trên một dòng thiết bị KHÁC (dữ liệu legacy chưa backfill). */
async function findOtherKeyOwner(db: D1Database, keyHash: string, fingerprint: string): Promise<string | null> {
  const row = await db.prepare(
    `SELECT device_fingerprint FROM vkey_licenses
      WHERE license_key_hash = ? AND device_fingerprint <> ? LIMIT 1`
  ).bind(keyHash, fingerprint).first<{ device_fingerprint: string }>();
  return row?.device_fingerprint ?? null;
}

export async function handleVKeyLicense(request: Request, env: VKeyLicenseEnv): Promise<Response> {
  if (request.method !== 'POST') {
    return apiError(405, 'METHOD_NOT_ALLOWED', 'Chỉ hỗ trợ POST.');
  }
  if (!env.PINNOTE_DB) {
    return apiError(503, 'DB_NOT_BOUND', 'Chưa gắn D1 pinnotedb.');
  }
  if (!env.VKEY_ED25519_PRIVATE_KEY?.trim()) {
    return apiError(503, 'VKEY_SIGNING_NOT_CONFIGURED',
      'Chưa cấu hình khóa ký VKey trên Cloudflare Worker secrets.');
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return apiError(413, 'BODY_TOO_LARGE', 'Nội dung yêu cầu quá lớn.');
  }
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return apiError(400, 'BAD_JSON', 'JSON không hợp lệ.');
  }
  if (clean(body.app_id, 16) !== 'vkey') {
    return apiError(400, 'INVALID_APP', 'app_id không hợp lệ.');
  }
  const fingerprint = clean(body.device_fingerprint, 64).toLowerCase();
  if (!isHex64(fingerprint)) {
    return apiError(400, 'INVALID_DEVICE', 'device_fingerprint phải là SHA-256 hex.');
  }
  const binaryHash = clean(body.binary_hash, 64).toLowerCase();
  if (binaryHash && !isHex64(binaryHash)) {
    return apiError(400, 'INVALID_BINARY_HASH', 'binary_hash phải là SHA-256 hex.');
  }
  const version = clean(body.version, 32);
  const build = clean(body.build, 32);
  const licenseKey = clean(body.license_key, 200);

  const db = env.PINNOTE_DB;
  const ipHash = await sha256Hex(`vkey-rate-v1:${readClientIp(request)}`);
  if (!(await allowRequest(db, ipHash))) {
    return apiError(429, 'RATE_LIMITED', 'Quá nhiều yêu cầu — thử lại sau một phút.');
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const trialExpiresAt = addMonthsIso(now.getTime(), VKEY_TRIAL_MONTHS);

  // Trial is created exactly once per device: a reinstall or a relaunch can
  // never reset the 6 months because the row already exists.
  await db.prepare(
    `INSERT INTO vkey_licenses
       (device_fingerprint, plan, trial_started_at, trial_expires_at, paid_expires_at,
        license_key_hash, polar_customer_id, binary_hash, app_version, created_at, updated_at)
     VALUES (?, 'free_trial', ?, ?, NULL, NULL, NULL, ?, ?, ?, ?)
     ON CONFLICT(device_fingerprint) DO NOTHING`
  ).bind(fingerprint, nowIso, trialExpiresAt, binaryHash, version, nowIso, nowIso).run();

  let row = await findLicense(db, fingerprint);
  if (!row) {
    return apiError(500, 'LICENSE_STORE_FAILED', 'Không đọc được trạng thái bản quyền.');
  }

  let licenseError: string | null = null;
  if (licenseKey) {
    const validation = await validatePolarLicenseKey(licenseKey, env);
    if (validation.ok) {
      const keyHash = await sha256Hex(`vkey-key-v1:${licenseKey}`);

      // 1 key = 1 thiết bị: kiểm tra chủ sở hữu cũ (nếu có) trước khi xí chỗ.
      if (await findOtherKeyOwner(db, keyHash, fingerprint)) {
        return apiError(409, LICENSE_BOUND_CODE, LICENSE_BOUND_MESSAGE);
      }
      // Xí chỗ nguyên tử bằng PRIMARY KEY: thiết bị đầu tiên thắng, thiết bị
      // khác gọi đồng thời sẽ không ghi đè được binding.
      await db.prepare(
        `INSERT INTO vkey_license_bindings (license_key_hash, device_fingerprint, bound_at)
         VALUES (?, ?, ?)
         ON CONFLICT(license_key_hash) DO NOTHING`
      ).bind(keyHash, fingerprint, nowIso).run();
      const binding = await findBinding(db, keyHash);
      if (!binding) {
        return apiError(500, 'LICENSE_STORE_FAILED', 'Không lưu được liên kết bản quyền.');
      }
      if (binding.device_fingerprint !== fingerprint) {
        // Thiết bị khác đã thắng xí chỗ: không đụng dòng của chủ sở hữu.
        return apiError(409, LICENSE_BOUND_CODE, LICENSE_BOUND_MESSAGE);
      }

      await db.prepare(
        `UPDATE vkey_licenses
           SET plan = 'paid_polar', paid_expires_at = ?, license_key_hash = ?,
               polar_customer_id = ?, updated_at = ?
         WHERE device_fingerprint = ?`
      ).bind(validation.expiresAt ?? null, keyHash,
        validation.customerId ?? null, nowIso, fingerprint).run();
      row = await findLicense(db, fingerprint);
      if (!row) {
        return apiError(500, 'LICENSE_STORE_FAILED', 'Không cập nhật được trạng thái bản quyền.');
      }
    } else {
      licenseError = validation.code ?? 'POLAR_UNAVAILABLE';
    }
  }

  // Chỉ coi là paid khi dòng thiết bị thực sự là chủ sở hữu binding của key.
  let bindingOwner: string | null = null;
  if (row.license_key_hash) {
    const binding = await findBinding(db, row.license_key_hash);
    bindingOwner = binding?.device_fingerprint ?? null;
  }
  const paidActive = row.plan === 'paid_polar'
    && row.license_key_hash !== null
    && bindingOwner === fingerprint
    && (row.paid_expires_at === null || new Date(row.paid_expires_at).getTime() > now.getTime());
  const trialActive = new Date(row.trial_expires_at).getTime() > now.getTime();
  const plan = paidActive ? 'paid_polar' : 'free_trial';

  const payload = {
    app_id: 'vkey',
    version,
    build,
    binary_hash: binaryHash,
    device_fingerprint: fingerprint,
    plan,
    issued_at: nowIso,
    expires_at: paidActive
      ? new Date(now.getTime() + PAID_TOKEN_MS).toISOString()
      : row.trial_expires_at,
    trial_expires_at: row.trial_expires_at,
    license_expires_at: paidActive ? row.paid_expires_at : null,
  };

  let token: string;
  try {
    token = await signToken(JSON.stringify(payload), env.VKEY_ED25519_PRIVATE_KEY);
  } catch (error) {
    console.error('VKey: không ký được token', error);
    return apiError(500, 'SIGNING_FAILED', 'Không ký được chữ ký số VKey.');
  }

  return json({
    ok: true,
    data: {
      token,
      plan,
      trial_active: trialActive,
      trial_expires_at: row.trial_expires_at,
      license_expires_at: paidActive ? row.paid_expires_at : null,
      checkout_url: env.POLAR_CHECKOUT_LINK_VKEY ?? null,
      license_error: licenseError,
    },
  });
}
