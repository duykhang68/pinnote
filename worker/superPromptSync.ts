/**
 * Đồng bộ delta Google Sheets → D1 cho Super Prompt.
 *
 * `POST /api/super-prompt/sync`: Apps Script gửi, xác thực bằng HMAC-SHA256 trên
 * `sync.<ms>.<body>`, khóa là secret của đúng nguồn đó (xem GROUPS). Hai bước cho mỗi nguồn:
 *   1. manifest: gửi SHA-256 của mọi dòng, nhận lại các mã mà D1 chưa có;
 *   2. rows: chỉ gửi những dòng đó, khử trong bộ nhớ rồi mới ghi.
 * Nút "Sync ngay" (triggerSync) làm cùng hai bước đó nhưng Worker tự đọc Sheet bằng service account.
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
  /** Secret (tối thiểu 32 ký tự) mà Apps Script của tab iOS dùng để ký. */
  SHIPKIT_SECRET_TOKEN?: string;
  /** Secret mà Apps Script của tab code chung và tab thống kê dùng để ký. */
  PRM_SECRET_TOKEN?: string;
  /** Vị trí 3 tab: `{"ios":{"spreadsheetId":"...","gid":0},"general":{...},"dashboard":{...}}`. */
  SUPER_PROMPT_SHEETS?: string;
  /** Service account đọc Sheet; cổng truyền vào qua sheetsToken. */
  GOOGLE_SHEETS_SA_JSON?: string;
  sheetsToken?: () => Promise<string | null>;
}

/** Mỗi Apps Script có secret riêng và chỉ được gửi các nguồn của mình. */
const GROUPS = [
  { secret: 'SHIPKIT_SECRET_TOKEN', ids: ['ios'] },
  { secret: 'PRM_SECRET_TOKEN', ids: ['general', 'dashboard'] },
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
/** `crypto.subtle.verify` so sánh trong thời gian cố định. */
async function verified(secret: string, message: string, signature: string): Promise<boolean> {
  if (!HASH.test(signature)) return false;
  const bytes = Uint8Array.from(signature.match(/../g)!, (pair) => parseInt(pair, 16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, bytes, new TextEncoder().encode(message));
}

// --- Ghi D1 ---

const loadRules = async (db: Database): Promise<LiteralRule[]> =>
  (await db.prepare("SELECT pattern, match_mode, placeholder FROM sanitize_rules WHERE kind = 'literal' AND enabled = 1").all<LiteralRule>()).results;

interface Tally { inserted: number; updated: number; skipped: number; failed: number }
/** Prompt vừa đổi, cho trang Sync report. Tiêu đề là bản đã khử. */
interface Change { id: string; title: string; kind: 'new' | 'updated' }
interface Written { tally: Tally; changes: Change[] }
/** Lỗi có mã an toàn để ghi vào D1 và trả ra ngoài. */
export class SyncError extends Error {
  readonly status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
}

const noteError = (db: Database, id: SourceId, code: string): Promise<unknown> => db.prepare('UPDATE prompt_sources SET last_error = ? WHERE id = ?').bind(code, id).run();

/** Bước 1: so mã băm, trả về những dòng D1 chưa có. */
async function manifest(db: Database, id: SourceId, input: readonly string[]): Promise<string[]> {
  const known = new Set((await db.prepare('SELECT source_hash AS h FROM prompts WHERE source_id = ?').bind(id).all<{ h: string }>()).results.map((row) => row.h));
  const missing = [...new Set(input)].filter((hash) => !known.has(hash));
  await db.prepare(
    `UPDATE prompt_sources SET last_total = ?1, last_skipped = ?1 - ?2, sync_pending = ?2, last_inserted = 0, last_updated = 0, last_failed = 0, last_error = NULL,
       last_synced_at = CASE WHEN ?2 = 0 THEN ?3 ELSE last_synced_at END WHERE id = ?4`
  ).bind(input.length, missing.length, nowSec(), id).run();
  return missing;
}

/** Bước 2: khử rồi ghi các dòng thay đổi. */
async function rows(db: Database, id: SourceId, input: unknown[][]): Promise<Written> {
  const rules = await loadRules(db);
  if (rules.length === 0) {
    // Không có danh sách tên riêng thì không thể khử đủ: dừng, không ghi.
    throw new SyncError(503, 'RULES_EMPTY');
  }
  const now = nowSec();
  const tally = { inserted: 0, updated: 0, skipped: 0, failed: 0 };
  const changes: Change[] = [];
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
    changes.push({ id: String(record.id), title: String(record.title), kind: exists ? 'updated' : 'new' });
  }
  await db.prepare(
    `UPDATE prompt_sources SET last_inserted = last_inserted + ?1, last_updated = last_updated + ?2, last_skipped = last_skipped + ?3, last_failed = last_failed + ?4,
       last_error = CASE WHEN ?4 > 0 THEN 'SANITIZE_FAILED' ELSE last_error END, sync_pending = MAX(0, sync_pending - ?5),
       last_synced_at = CASE WHEN sync_pending <= ?5 THEN ?6 ELSE last_synced_at END WHERE id = ?7`
  ).bind(tally.inserted, tally.updated, tally.skipped, tally.failed, input.length, now, id).run();
  return { tally, changes };
}

/** Tab thống kê: chỉ thêm ảnh chụp mới khi có số thay đổi. */
async function dashboard(db: Database, input: unknown[][]): Promise<Tally> {
  const metrics = dashboardMetrics(input);
  if (metrics.length === 0) throw new SyncError(422, 'DASHBOARD_EMPTY');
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
  return { inserted, updated, skipped, failed: 0 };
}

function parse(text: string): { source?: unknown; action?: unknown; hashes?: unknown; rows?: unknown } | null {
  try {
    const value = JSON.parse(text) as unknown;
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

// --- Lịch sử đồng bộ (trang Sync report) ---

type Trigger = 'button' | 'auto' | 'apps_script';
interface Run extends Partial<Tally> { status: 'ok' | 'partial' | 'error'; error?: string; total?: number; pending?: number; changes?: Change[]; startedAt?: number }
const MAX_LISTED = 50;
const KEEP_DAYS = 30;

/** Ghi một lần chạy. Lịch sử hỏng không được làm hỏng việc đồng bộ. */
async function logRun(db: Database, id: SourceId, trigger: Trigger, run: Run): Promise<void> {
  const now = nowSec();
  try {
    await db.prepare(
      `INSERT INTO prompt_sync_runs (source_id, trigger_kind, started_at, finished_at, status, error, total, inserted, updated, skipped, failed, pending, changes_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, trigger, run.startedAt ?? now, now, run.status, run.error ?? null, run.total ?? 0, run.inserted ?? 0, run.updated ?? 0, run.skipped ?? 0, run.failed ?? 0,
      run.pending ?? 0, JSON.stringify((run.changes ?? []).slice(0, MAX_LISTED))).run();
    await db.prepare('DELETE FROM prompt_sync_runs WHERE started_at < ?').bind(now - KEEP_DAYS * 86_400).run();
  } catch {
    console.error('[super-prompt-sync] RUN_LOG', id);
  }
}
/** Apps Script gửi mỗi lần tối đa 10 dòng: cộng dồn vào lần chạy đang dở. */
async function appendRun(db: Database, id: SourceId, count: number, tally: Tally, changes: Change[]): Promise<void> {
  try {
    const open = await db.prepare("SELECT id, changes_json AS changes FROM prompt_sync_runs WHERE source_id = ? AND trigger_kind = 'apps_script' ORDER BY id DESC LIMIT 1").bind(id).first<{ id: number; changes: string }>();
    if (!open) return;
    await db.prepare(
      `UPDATE prompt_sync_runs SET inserted = inserted + ?, updated = updated + ?, skipped = skipped + ?, failed = failed + ?, finished_at = ?,
         status = CASE WHEN pending <= ? THEN 'ok' ELSE 'partial' END, pending = MAX(0, pending - ?), changes_json = ? WHERE id = ?`
    ).bind(tally.inserted, tally.updated, tally.skipped, tally.failed, nowSec(), count, count,
      JSON.stringify([...(JSON.parse(open.changes) as Change[]), ...changes].slice(0, MAX_LISTED)), open.id).run();
  } catch {
    console.error('[super-prompt-sync] RUN_LOG', id);
  }
}

/** Ghi mã lỗi của nguồn. Không ghi nội dung lỗi lạ: có thể chứa chữ của bản gốc. */
async function record(db: Database, id: SourceId, error: unknown): Promise<string> {
  const code = error instanceof SyncError ? error.message : 'sanitizer_or_d1_error';
  console.error('[super-prompt-sync]', id, code);
  await noteError(db, id, code).catch(() => undefined);
  return code;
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
    if (input.action === 'manifest' && id !== 'dashboard') {
      const { hashes } = input;
      if (!Array.isArray(hashes) || hashes.length === 0 || hashes.length > MAX_HASHES || !hashes.every((hash) => typeof hash === 'string' && HASH.test(hash))) return fail(400, 'BAD_MANIFEST');
      const missing = await manifest(db, id, hashes as string[]);
      await logRun(db, id, 'apps_script', { status: missing.length ? 'partial' : 'ok', total: hashes.length, skipped: hashes.length - missing.length, pending: missing.length });
      return json({ ok: true, missing });
    }
    const batch = input.rows;
    const limit = id === 'dashboard' ? 200 : MAX_ROWS;
    if (input.action !== 'rows' || !Array.isArray(batch) || batch.length === 0 || batch.length > limit || !batch.every(Array.isArray)) return fail(400, 'BAD_ROWS');
    if (id === 'dashboard') {
      const tally = await dashboard(db, batch as unknown[][]);
      await logRun(db, id, 'apps_script', { status: 'ok', total: tally.inserted + tally.updated + tally.skipped, ...tally });
      return json({ ok: true, ...tally });
    }
    const { tally, changes } = await rows(db, id, batch as unknown[][]);
    await appendRun(db, id, batch.length, tally, changes);
    return json({ ok: true, ...tally });
  } catch (error) {
    const code = await record(db, id, error);
    await logRun(db, id, 'apps_script', { status: 'error', error: code });
    return fail(error instanceof SyncError ? error.status : 500, code);
  }
}

// --- Nút "Sync ngay": Worker tự đọc Sheet ---

interface Place { spreadsheetId: string; gid: number }
type Places = Record<SourceId, Place>;
/** Số dòng thay đổi tối đa mỗi lần bấm; phần còn lại hiện là "chưa nhận được" và lần sau làm tiếp. */
const MAX_CHANGES = 150;

function placesOf(env: SyncEnv): Places | null {
  try {
    const places = JSON.parse(env.SUPER_PROMPT_SHEETS ?? '') as Places;
    const valid = Object.values(SOURCE_IDS).every((id) => /^[\w-]{20,100}$/.test(places[id]?.spreadsheetId) && Number.isInteger(places[id].gid));
    return valid ? places : null;
  } catch {
    return null;
  }
}
export const syncReady = (env: SyncEnv): boolean => placesOf(env) !== null && Boolean(env.GOOGLE_SHEETS_SA_JSON?.trim()) && env.sheetsToken !== undefined;

async function sheetsGet<T>(path: string, token: string): Promise<T> {
  let res: Response;
  let text: string;
  try {
    res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${path}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(25_000) });
    text = await res.text();
  } catch (error) {
    throw new SyncError(424, error instanceof Error && /^(?:Timeout|Abort)Error$/.test(error.name) ? 'timeout' : 'sheet_http_error');
  }
  if (!res.ok) throw new SyncError(424, [401, 403, 404].includes(res.status) ? 'auth_401_403' : 'sheet_http_error');
  try {
    return JSON.parse(text) as T;
  } catch {
    // Trang đăng nhập HTML hoặc JSON hỏng.
    throw new SyncError(424, 'invalid_json_or_html');
  }
}
async function readTab({ spreadsheetId, gid }: Pick<Place, 'spreadsheetId'> & { gid: number | string }, token: string, last = 'H'): Promise<unknown[][]> {
  const book = await sheetsGet<{ sheets?: Array<{ properties: { sheetId?: number; title: string } }> }>(`${spreadsheetId}?fields=sheets.properties(sheetId,title)`, token);
  const tab = book.sheets?.find(({ properties }) => (typeof gid === 'string' ? properties.title.trim() === gid : (properties.sheetId ?? 0) === gid));
  if (!tab) throw new SyncError(424, 'tab_missing');
  const range = encodeURIComponent(`'${tab.properties.title.replace(/'/g, "''")}'!A1:${last}${MAX_HASHES}`);
  return (await sheetsGet<{ values?: unknown[][] }>(`${spreadsheetId}/values/${range}`, token)).values ?? [];
}

/** Đọc một tab khác theo tên, trong cùng bảng tính với tab code chung. */
export async function readTabNamed(env: SyncEnv, title: string): Promise<unknown[][]> {
  const places = placesOf(env);
  if (!places || !syncReady(env)) throw new SyncError(503, 'missing_secret');
  const token = await env.sheetsToken!().catch(() => null);
  if (!token) throw new SyncError(424, 'google_login_failed');
  return readTab({ spreadsheetId: places.general.spreadsheetId, gid: title }, token, 'Z');
}

async function syncSource(db: Database, id: SourceId, place: Place, token: string): Promise<Written & { total: number; pending: number }> {
  const values = await readTab(place, token);
  if (id === 'dashboard') {
    const tally = await dashboard(db, values.slice(0, 200));
    return { tally, changes: [], total: tally.inserted + tally.updated + tally.skipped, pending: 0 };
  }
  const byHash = new Map<string, unknown[]>();
  for (const row of values.slice(1)) {
    const item = readRow(id, row);
    if (item) byHash.set(await sha(item.fingerprint), row);
  }
  // Sheet trống bất thường thì báo lỗi, không coi là đã đồng bộ.
  if (byHash.size === 0) throw new SyncError(424, 'sheet_empty');
  const missing = await manifest(db, id, [...byHash.keys()]);
  const unchanged = byHash.size - missing.length;
  if (missing.length === 0) return { tally: { inserted: 0, updated: 0, skipped: unchanged, failed: 0 }, changes: [], total: byHash.size, pending: 0 };
  const { tally, changes } = await rows(db, id, missing.slice(0, MAX_CHANGES).map((hash) => byHash.get(hash)!));
  return { tally: { ...tally, skipped: tally.skipped + unchanged }, changes, total: byHash.size, pending: Math.max(0, missing.length - MAX_CHANGES) };
}

type SourceKey = keyof typeof SOURCE_IDS;
/** Danh sách nguồn trong yêu cầu; bỏ trống là cả ba, có tên lạ thì null. */
function sourcesOf(input: unknown): SourceKey[] | null {
  const all = Object.keys(SOURCE_IDS) as SourceKey[];
  if (input === undefined) return all;
  return Array.isArray(input) && input.length > 0 && input.every((key) => all.includes(key as SourceKey)) ? [...new Set(input as SourceKey[])] : null;
}

/**
 * Đồng bộ các nguồn được chọn. Mỗi nguồn có kết quả và mã lỗi riêng, nguồn lỗi không chặn nguồn khác.
 * Nguồn vừa chạy xong phải nghỉ 30 giây; nguồn đang lỗi thì được thử lại ngay.
 * Luôn trả 200 kèm kết quả từng nguồn. Chỉ gọi sau khi đã xác nhận phiên admin.
 */
export async function triggerSync(env: SyncEnv, db: Database, input: unknown, trigger: 'button' | 'auto'): Promise<Response> {
  const keys = sourcesOf(input);
  if (!keys) return fail(400, 'UNKNOWN_SOURCE');
  const places = placesOf(env);
  const ready = places !== null && syncReady(env);
  const now = nowSec();
  const token = ready ? await env.sheetsToken!().catch(() => null) : null;
  const results = [];
  for (const key of keys) {
    const id = SOURCE_IDS[key];
    const claimed = await db.prepare('UPDATE prompt_sources SET triggered_at = ?1 WHERE id = ?2 AND (triggered_at <= ?1 - ?3 OR last_error IS NOT NULL) RETURNING id')
      .bind(now, id, TRIGGER_COOLDOWN).first();
    if (!claimed) { results.push({ source: key, status: 'busy' }); continue; }
    const startedAt = nowSec();
    try {
      if (!ready) throw new SyncError(503, 'missing_secret');
      if (!token) throw new SyncError(424, 'google_login_failed');
      const { tally, changes, total, pending } = await syncSource(db, id, places[id], token);
      const status = pending > 0 ? 'partial' : 'ok';
      await logRun(db, id, trigger, { status, startedAt, total, pending, changes, ...tally });
      results.push({ source: key, status, ...tally });
    } catch (error) {
      const code = await record(db, id, error);
      await logRun(db, id, trigger, { status: 'error', error: code, startedAt });
      results.push({ source: key, status: 'error', error: code });
    }
  }
  return json({ ok: true, results });
}

/** Xóa trạng thái lỗi hoặc dở dang của một nguồn. Không đụng tới prompt đã lưu. */
export async function resetSync(db: Database, input: unknown): Promise<Response> {
  const keys = sourcesOf(input);
  if (!keys) return fail(400, 'UNKNOWN_SOURCE');
  await db.prepare('UPDATE prompt_sources SET last_error = NULL, sync_pending = 0, triggered_at = 0 WHERE id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(keys.map((key) => SOURCE_IDS[key]))).run();
  return json({ ok: true });
}
