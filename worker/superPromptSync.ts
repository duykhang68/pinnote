/**
 * Đồng bộ delta Google Sheets → D1 cho Super Prompt.
 *
 * `POST /api/super-prompt/sync`: Apps Script gửi, xác thực bằng HMAC-SHA256 trên
 * `sync.<ms>.<body>`, khóa là secret của đúng nguồn đó (xem GROUPS). Hai bước cho mỗi nguồn:
 *   1. manifest: gửi SHA-256 của mọi dòng, nhận lại các mã mà D1 chưa có;
 *   2. rows: chỉ gửi những dòng đó, khử trong bộ nhớ rồi mới ghi.
 * Bản gốc không được ghi vào D1, log hay phản hồi. Mọi bản mới hoặc đổi nội dung
 * đều chờ duyệt; đồng bộ không bao giờ tự đăng.
 *
 * Phần đầu file (đọc dòng, phân loại, tạo bản ghi, câu upsert) dùng chung với
 * scripts/super-prompt-sync.mjs để hai đường ghi cho cùng một kết quả.
 *
 * Signed delta sync. Source rows are sanitized in memory; only sanitized text is stored.
 */
import { type Database, fail, json, nowSec } from './superPrompt.ts';
import { type LiteralRule, assess, previewOf, sanitize } from './superPromptSanitizer.ts';

export const SYNC_PATH = '/api/super-prompt/sync';
/** Khóa công khai của nguồn → id trong bảng prompt_sources. */
export const SOURCE_IDS = { ios: 'ios', all_code: 'general', smart_dashboard: 'dashboard' } as const;
export type SourceId = (typeof SOURCE_IDS)[keyof typeof SOURCE_IDS];

export interface SyncEnv {
  PINNOTE_DB?: Database;
  /** Secret (tối thiểu 32 ký tự) và địa chỉ web app Apps Script của tab iOS. */
  SHIPKIT_SECRET_TOKEN?: string;
  SHIPKIT_WEBHOOK_URL?: string;
  /** Secret và địa chỉ web app Apps Script của tab code chung và tab thống kê. */
  PRM_SECRET_TOKEN?: string;
  PRM_WEBHOOK_URL?: string;
}

/** Mỗi Apps Script có secret riêng và chỉ được gửi các nguồn của mình. */
const GROUPS = [
  { secret: 'SHIPKIT_SECRET_TOKEN', url: 'SHIPKIT_WEBHOOK_URL', ids: ['ios'] },
  { secret: 'PRM_SECRET_TOKEN', url: 'PRM_WEBHOOK_URL', ids: ['general', 'dashboard'] },
] as const;
type Group = (typeof GROUPS)[number];

const MAX_BODY = 1_000_000;
const MAX_ROWS = 10;
const MAX_HASHES = 5000;
const CLOCK_SKEW_MS = 5 * 60_000;
const TRIGGER_COOLDOWN = 30;
const HASH = /^[0-9a-f]{64}$/;

const hex = (bytes: ArrayBuffer): string => Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
export const sha = async (value: string): Promise<string> => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));

// --- Đọc và phân loại một dòng Sheet ---

/** Nhóm chính thức của Sheet, cũng là các nhãn trên tab thống kê. */
const SHEET_GROUPS = new Map([
  ['skill & governance', 'agents'], ['ui & ux', 'ui'], ['ui & ux / layout', 'ui'], ['hạ tầng & cache', 'infra'],
  ['ci/cd hotfix', 'fixes'], ['tính năng & đồng bộ', 'features'],
]);
const TOPICS: ReadonlyArray<readonly [string, RegExp]> = [
  ['store', /app store|asc\b|submission|submit|testflight|release|phát hành|zero to build|post-launch|review notes/i],
  ['payments', /polar|thanh toán|payment|billing|monetiz|checkout|iap|storekit|pricing|giá\b/i],
  ['security', /auth|sso|đăng nhập|bảo mật|security|oauth|compliance|quyền/i],
  ['agents', /skill|agent|rule|governance|workflow|cli\b|context|prompt|quota/i],
  ['apple', /ios|macos|swift|xcode|iphone|ipad|widget|safari/i],
  ['content', /blog|seo|content|nội dung|landing|theme|press|sitemap/i],
  ['fixes', /hotfix|bug|fix|sửa lỗi|debug/i],
  ['infra', /hạ tầng|deploy|ci\b|ci\/cd|cloudflare|worker|cache|git\b|github|runner|devops|d1\b|domain|routing/i],
  ['ui', /ui\b|ux\b|giao diện|layout|header|breadcrumb|design|font|css/i],
];
const IOS_MODULES: ReadonlyArray<readonly [string, RegExp]> = [
  ['ios-build', /zero to build/i], ['ios-compliance', /compliance/i], ['ios-monetization', /monetiz/i], ['ios-post-launch', /post-launch/i], ['ios-submission', /submission/i],
];

/** Chủ đề công khai: nhóm chính thức của Sheet trước, rồi tới từ khóa trong nhãn, rồi tiêu đề. */
export function topicOf(category: string, title: string): string {
  const group = SHEET_GROUPS.get(category.normalize('NFC').trim().toLowerCase());
  if (group) return group;
  for (const text of [category, title]) for (const [id, pattern] of TOPICS) if (pattern.test(text)) return id;
  return 'features';
}
/** Nhóm trong trang quản trị: tab iOS giữ 5 giai đoạn của Sheet, tab chung dùng chủ đề công khai. */
export function topicSlugOf(source: string, category: string, title: string): string {
  const stage = source === 'ios' ? IOS_MODULES.find(([, pattern]) => pattern.test(category)) : undefined;
  return stage ? stage[0] : topicOf(category, title);
}

/** Các cột quyết định nội dung. Cột trạng thái, kết quả, số lần chạy không tính là thay đổi. */
const CONTENT_COLUMNS: Record<string, readonly number[]> = { ios: [0, 1, 2, 3, 4, 5, 6], general: [0, 1, 2, 3, 5, 7] };

export interface SheetItem {
  key: string;
  category: string;
  title: string;
  summary: string;
  body: string;
  /** Chuỗi để băm; gas/super-prompt-sync.gs phải ghép giống hệt. */
  fingerprint: string;
  /** Mã càng lớn càng mới, nên đứng trước. */
  position: number;
}

export function readRow(source: string, row: readonly unknown[]): SheetItem | null {
  const at = (index: number): string => String(row[index] ?? '').trim();
  const common = { fingerprint: CONTENT_COLUMNS[source].map(at).join('\u001f'), position: -Number(/(\d{1,7})\D*$/.exec(at(0))?.[1] ?? 0) };
  if (source === 'ios') {
    const [id, category, platform, title, guide, trap, files] = CONTENT_COLUMNS.ios.map(at);
    if (!title || !guide) return null;
    const body = [`# ${title}`, `Nền tảng: ${platform}`, `## Hướng dẫn\n${guide}`, trap && `## Lỗi dễ bị từ chối và lưu ý\n${trap}`, files && `## File và cấu hình liên quan\n${files}`].filter(Boolean).join('\n\n');
    return { ...common, key: `${id}|${title}`, category, title, summary: '', body };
  }
  const [id, date, category, title, summary, body] = CONTENT_COLUMNS.general.map(at);
  return title && body ? { ...common, key: `${id}|${date}|${title}`, category, title, summary, body } : null;
}

// --- Tạo bản ghi đã khử ---

export const COLUMNS = ['id', 'source_id', 'topic_id', 'topic_slug', 'source_tag', 'title', 'summary', 'preview_text', 'sanitized_body', 'placeholders_json',
  'source_hash', 'content_hash', 'risk_level', 'risk_flags_json', 'publish_status', 'position'] as const;
export type PromptRecord = Record<(typeof COLUMNS)[number], string | number>;

/** Bản ghi D1 đã khử. Không có trường nào chứa bản gốc. Lỗi khử thì trả null, không ghi. */
export async function toRecord(source: string, item: SheetItem, rules: readonly LiteralRule[], { publishLow = false } = {}): Promise<PromptRecord | null> {
  let parts;
  try {
    parts = [item.title, item.summary, item.body, item.category].map((text) => sanitize(text, rules));
  } catch {
    return null;
  }
  const [title, summary, body, tag] = parts;
  const preview = previewOf(body.text);
  const { risk, flags } = assess({ title: title.text, summary: summary.text, body: body.text, preview }, parts.some((part) => part.secretFound), rules);
  return {
    id: `p-${(await sha(`${source}|${item.key}`)).slice(0, 16)}`,
    source_id: source,
    topic_id: topicOf(item.category, item.title),
    topic_slug: topicSlugOf(source, item.category, item.title),
    source_tag: tag.text.slice(0, 80),
    title: title.text.slice(0, 200),
    summary: summary.text.slice(0, 600),
    preview_text: preview,
    sanitized_body: body.text,
    placeholders_json: JSON.stringify(body.placeholders),
    source_hash: await sha(item.fingerprint),
    content_hash: await sha(body.text),
    risk_level: risk,
    risk_flags_json: JSON.stringify(flags),
    publish_status: publishLow && risk === 'low' ? 'approved' : 'review_required',
    position: item.position,
  };
}

const SAME = 'prompts.title = excluded.title AND prompts.summary = excluded.summary AND prompts.sanitized_body = excluded.sanitized_body';
const KEEP = `prompts.publish_status = 'blocked' OR (${SAME} AND prompts.reviewed_at IS NOT NULL)`;
/**
 * Ghi đè an toàn: bản đã chặn thì vẫn chặn; nội dung không đổi thì giữ quyết định của
 * người duyệt; nội dung đổi thì quay lại cổng rủi ro. Tham số: COLUMNS, rồi giờ hai lần.
 */
export const UPSERT = `INSERT INTO prompts (${COLUMNS.join(', ')}, created_at, updated_at) VALUES (${COLUMNS.map(() => '?').join(', ')}, ?, ?)
ON CONFLICT (id) DO UPDATE SET publish_status = CASE WHEN ${KEEP} THEN prompts.publish_status ELSE excluded.publish_status END,
reviewed_at = CASE WHEN ${KEEP} THEN prompts.reviewed_at ELSE NULL END,
${COLUMNS.filter((name) => !['id', 'source_id', 'publish_status'].includes(name)).map((name) => `${name} = excluded.${name}`).join(', ')}, updated_at = excluded.updated_at`;
export const upsertValues = (record: PromptRecord, now: number): Array<string | number> => [...COLUMNS.map((name) => record[name]), now, now];

// --- Tab thống kê ---

/** Chỉ các nhãn đã biết trước mới được lấy; ghi chú và nhãn lạ bị bỏ. */
const DASH_KEYS = new Map([...SHEET_GROUPS, ['tổng số prompt', 'total'], ['tổng cộng', 'total'], ['tỷ lệ triển khai', 'applied_percent']]);
const DASH_COLUMNS = ['count', 'share_percent', 'applied', 'ready'];
const number = (value: unknown): number | null => {
  const text = String(value ?? '').trim();
  return /^\d{1,9}(?:[.,]\d+)?%?$/.test(text) ? Number(text.replace('%', '').replace(',', '.')) : null;
};
export interface Metric { group: string; key: string; value: number }

export function dashboardMetrics(rows: ReadonlyArray<readonly unknown[]>): Metric[] {
  const metrics = new Map<string, Metric>();
  const put = (group: string, key: string, value: number | null): void => { if (value !== null && !metrics.has(`${group}|${key}`)) metrics.set(`${group}|${key}`, { group, key, value }); };
  rows.forEach((row, index) => {
    const labels = Array.from(row, (value) => DASH_KEYS.get(String(value ?? '').trim().toLowerCase()));
    const first = labels[1];
    if (labels.filter(Boolean).length >= 3) labels.forEach((key, column) => key && put('summary', key, number(rows[index + 1]?.[column])));
    else if (first) DASH_COLUMNS.forEach((name, offset) => put(name, first, number(row[offset + 2])));
  });
  return [...metrics.values()];
}

// --- Chữ ký ---

function secretOf(env: SyncEnv, group: Group): string | null {
  const secret = env[group.secret]?.trim() ?? '';
  return secret.length >= 32 ? secret : null;
}
const triggerUrl = (env: SyncEnv, group: Group): string | null => {
  const url = env[group.url]?.trim() ?? '';
  return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url) ? url : null;
};
/** Đủ cấu hình cho cả hai Apps Script thì mới bật nút "Sync ngay". */
export const syncReady = (env: SyncEnv): boolean => GROUPS.every((group) => secretOf(env, group) !== null && triggerUrl(env, group) !== null);

const hmacKey = (secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> =>
  crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);

/** `crypto.subtle.verify` so sánh trong thời gian cố định. */
async function verified(secret: string, message: string, signature: string): Promise<boolean> {
  if (!HASH.test(signature)) return false;
  const bytes = Uint8Array.from(signature.match(/../g)!, (pair) => parseInt(pair, 16));
  return crypto.subtle.verify('HMAC', await hmacKey(secret, 'verify'), bytes, new TextEncoder().encode(message));
}

// --- Ghi D1 ---

const loadRules = async (db: Database): Promise<LiteralRule[]> =>
  (await db.prepare("SELECT pattern, match_mode, placeholder FROM sanitize_rules WHERE kind = 'literal' AND enabled = 1").all<LiteralRule>()).results;

const noteError = (db: Database, id: SourceId, code: string): Promise<unknown> => db.prepare('UPDATE prompt_sources SET last_error = ? WHERE id = ?').bind(code, id).run();

/** Bước 1: so mã băm, trả về những dòng D1 chưa có. */
async function manifest(db: Database, id: SourceId, input: unknown): Promise<Response> {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_HASHES || !input.every((hash) => typeof hash === 'string' && HASH.test(hash))) return fail(400, 'BAD_MANIFEST');
  const known = new Set((await db.prepare('SELECT source_hash AS h FROM prompts WHERE source_id = ?').bind(id).all<{ h: string }>()).results.map((row) => row.h));
  const missing = [...new Set(input as string[])].filter((hash) => !known.has(hash));
  await db.prepare(
    `UPDATE prompt_sources SET last_total = ?1, last_skipped = ?1 - ?2, sync_pending = ?2, last_inserted = 0, last_updated = 0, last_failed = 0, last_error = NULL,
       last_synced_at = CASE WHEN ?2 = 0 THEN ?3 ELSE last_synced_at END WHERE id = ?4`
  ).bind(input.length, missing.length, nowSec(), id).run();
  return json({ ok: true, missing });
}

/** Bước 2: khử rồi ghi các dòng thay đổi. */
async function rows(db: Database, id: SourceId, input: unknown[][]): Promise<Response> {
  const rules = await loadRules(db);
  if (rules.length === 0) {
    // Không có danh sách tên riêng thì không thể khử đủ: dừng, không ghi.
    await noteError(db, id, 'RULES_EMPTY');
    return fail(503, 'RULES_EMPTY');
  }
  const now = nowSec();
  const tally = { inserted: 0, updated: 0, skipped: 0, failed: 0 };
  for (const row of input) {
    const item = readRow(id, row);
    if (!item) { tally.skipped += 1; continue; }
    const record = await toRecord(id, item, rules);
    if (!record) { tally.failed += 1; continue; }
    const near = (await db.prepare('SELECT id FROM prompts WHERE id = ? OR content_hash = ?').bind(record.id, record.content_hash).all<{ id: string }>()).results;
    const exists = near.some((found) => found.id === record.id);
    if (!exists && near.length > 0) { tally.skipped += 1; continue; }
    await db.prepare(UPSERT).bind(...upsertValues(record, now)).run();
    tally[exists ? 'updated' : 'inserted'] += 1;
  }
  await db.prepare(
    `UPDATE prompt_sources SET last_inserted = last_inserted + ?1, last_updated = last_updated + ?2, last_skipped = last_skipped + ?3, last_failed = last_failed + ?4,
       last_error = CASE WHEN ?4 > 0 THEN 'SANITIZE_FAILED' ELSE last_error END, sync_pending = MAX(0, sync_pending - ?5),
       last_synced_at = CASE WHEN sync_pending <= ?5 THEN ?6 ELSE last_synced_at END WHERE id = ?7`
  ).bind(tally.inserted, tally.updated, tally.skipped, tally.failed, input.length, now, id).run();
  return json({ ok: true, ...tally });
}

/** Tab thống kê: chỉ thêm ảnh chụp mới khi có số thay đổi. */
async function dashboard(db: Database, input: unknown[][]): Promise<Response> {
  const metrics = dashboardMetrics(input);
  if (metrics.length === 0) {
    await noteError(db, 'dashboard', 'DASHBOARD_EMPTY');
    return fail(422, 'DASHBOARD_EMPTY');
  }
  const now = nowSec();
  const latest = new Map((await db.prepare(
    `SELECT metric_group || '|' || metric_key AS k, metric_value AS v FROM prompt_dashboard_snapshots
     WHERE source_id = 'dashboard' AND captured_at = (SELECT MAX(captured_at) FROM prompt_dashboard_snapshots WHERE source_id = 'dashboard')`
  ).all<{ k: string; v: number }>()).results.map((row) => [row.k, row.v]));
  const inserted = metrics.filter((metric) => !latest.has(`${metric.group}|${metric.key}`)).length;
  const updated = metrics.filter((metric) => latest.has(`${metric.group}|${metric.key}`) && latest.get(`${metric.group}|${metric.key}`) !== metric.value).length;
  if (inserted + updated > 0 || latest.size !== metrics.length) {
    await db.prepare(
      `INSERT OR REPLACE INTO prompt_dashboard_snapshots (source_id, captured_at, metric_group, metric_key, metric_value)
       SELECT 'dashboard', ?, json_extract(value, '$.group'), json_extract(value, '$.key'), json_extract(value, '$.value') FROM json_each(?)`
    ).bind(now, JSON.stringify(metrics)).run();
  }
  const skipped = metrics.length - inserted - updated;
  await db.prepare(
    `UPDATE prompt_sources SET last_total = ?, last_inserted = ?, last_updated = ?, last_skipped = ?, last_failed = 0, sync_pending = 0, last_error = NULL, last_synced_at = ? WHERE id = 'dashboard'`
  ).bind(metrics.length, inserted, updated, skipped, now).run();
  return json({ ok: true, inserted, updated, skipped, failed: 0 });
}

function parse(text: string): { source?: unknown; action?: unknown; hashes?: unknown; rows?: unknown } | null {
  try {
    const value = JSON.parse(text) as unknown;
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

/** Cửa nhận từ Apps Script. Tên nguồn chỉ dùng để chọn secret; chưa đúng chữ ký thì không đọc gì thêm và không chạm D1. */
export async function superPromptSync(request: Request, env: SyncEnv): Promise<Response> {
  if (request.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED');
  const db = env.PINNOTE_DB;
  if (!db) return fail(503, 'NO_DATABASE');
  const stamp = request.headers.get('x-sp-timestamp') ?? '';
  const signature = request.headers.get('x-sp-signature') ?? '';
  if (!/^\d{13}$/.test(stamp) || !HASH.test(signature) || Math.abs(Date.now() - Number(stamp)) > CLOCK_SKEW_MS) return fail(401, 'BAD_SIGNATURE');
  if (Number(request.headers.get('content-length') ?? '0') > MAX_BODY) return fail(413, 'TOO_LARGE');
  const text = await request.text();
  if (text.length > MAX_BODY) return fail(413, 'TOO_LARGE');
  const input = parse(text);
  const id = typeof input?.source === 'string' && Object.hasOwn(SOURCE_IDS, input.source) ? SOURCE_IDS[input.source as keyof typeof SOURCE_IDS] : null;
  const group = GROUPS.find(({ ids }) => (ids as readonly string[]).includes(id ?? ''));
  if (!input || !id || !group) return fail(401, 'BAD_SIGNATURE');
  const secret = secretOf(env, group);
  if (!secret) return fail(503, 'SYNC_NOT_CONFIGURED');
  if (!(await verified(secret, `sync.${stamp}.${text}`, signature))) return fail(401, 'BAD_SIGNATURE');
  try {
    // Mốc phải tăng dần: gửi lại một yêu cầu cũ (kể cả đúng chữ ký) thì bị từ chối.
    const claimed = await db.prepare('UPDATE prompt_sources SET sync_cursor = ?1 WHERE id = ?2 AND sync_cursor < ?1 RETURNING id').bind(Number(stamp), id).first();
    if (!claimed) return fail(409, 'STALE_REQUEST');
    if (input.action === 'manifest' && id !== 'dashboard') return await manifest(db, id, input.hashes);
    const batch = input.rows;
    const limit = id === 'dashboard' ? 200 : MAX_ROWS;
    if (input.action !== 'rows' || !Array.isArray(batch) || batch.length === 0 || batch.length > limit || !batch.every(Array.isArray)) return fail(400, 'BAD_ROWS');
    return id === 'dashboard' ? await dashboard(db, batch as unknown[][]) : await rows(db, id, batch as unknown[][]);
  } catch {
    // Không ghi nội dung lỗi: có thể chứa chữ của bản gốc.
    console.error('[super-prompt-sync] SERVER_ERROR', id);
    await noteError(db, id, 'SERVER_ERROR').catch(() => undefined);
    return fail(500, 'SERVER_ERROR');
  }
}

/**
 * Gọi một Apps Script. Yêu cầu chỉ mang chữ ký, không mang secret: script chưa cài phần
 * đồng bộ sẽ trả "Unauthorized" và không ghi gì vào Sheet.
 */
async function callScript(env: SyncEnv, group: Group): Promise<string | null> {
  const ts = String(Date.now());
  const sig = hex(await crypto.subtle.sign('HMAC', await hmacKey(secretOf(env, group)!, 'sign'), new TextEncoder().encode(`trigger.${ts}`)));
  try {
    const res = await fetch(triggerUrl(env, group)!, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'super-prompt-sync', ts, sig }), signal: AbortSignal.timeout(90_000),
    });
    const data = (await res.json()) as { ok?: unknown; superPrompt?: unknown };
    if (data?.superPrompt !== true) return 'SCRIPT_NOT_READY';
    return data.ok === true ? null : 'TRIGGER_FAILED';
  } catch {
    return 'TRIGGER_FAILED';
  }
}

/** Nút "Sync ngay": gọi cả hai Apps Script, chúng đọc Sheet rồi gửi về SYNC_PATH. Chỉ gọi sau khi đã xác nhận phiên admin. */
export async function triggerSync(env: SyncEnv, db: Database): Promise<Response> {
  if (!syncReady(env)) return fail(503, 'SYNC_NOT_CONFIGURED');
  const now = nowSec();
  const claimed = await db.prepare("UPDATE prompt_sources SET triggered_at = ?1 WHERE id = 'ios' AND triggered_at <= ?1 - ?2 RETURNING id").bind(now, TRIGGER_COOLDOWN).first();
  if (!claimed) return fail(429, 'SYNC_BUSY');
  const errors = await Promise.all(GROUPS.map((group) => callScript(env, group)));
  for (const [index, group] of GROUPS.entries()) {
    const error = errors[index];
    // Lỗi cụ thể do bước nhận ghi lại (ví dụ RULES_EMPTY) được giữ nguyên.
    if (error) await db.prepare(`UPDATE prompt_sources SET last_error = CASE WHEN last_error IS NULL OR last_error IN ('SCRIPT_NOT_READY', 'TRIGGER_FAILED') THEN ? ELSE last_error END
      WHERE id IN (SELECT value FROM json_each(?))`).bind(error, JSON.stringify(group.ids)).run();
  }
  return errors.some(Boolean) ? fail(502, 'SYNC_FAILED') : json({ ok: true });
}
