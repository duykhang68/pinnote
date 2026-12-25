/**
 * API quản trị Super Prompt (`/super-prompt-admin/api/*`): duyệt prompt và sửa luật khử.
 *
 * Nằm dưới trang quản trị để cookie `sp_admin_session` (Path riêng) gửi kèm được.
 * Cổng (gateway.ts) phải xác nhận phiên của superPromptAuth.ts TRƯỚC khi gọi hàm này.
 * Không trả về vị trí Google Sheet; chỉ có tên nguồn và thời điểm đồng bộ.
 *
 * Admin API. The gateway must confirm the `sp_admin_session` session before calling this.
 */
import { type Database, fail, json, nowSec } from './superPrompt.ts';
import { codesAdmin } from './superPromptCodes.ts';
import { koreanAdmin } from './koreanLessons.ts';
import { accessAdmin } from './superPromptDrm.ts';
import { refundsAdmin } from './superPromptRefunds.ts';
import { usageReport } from './superPromptUsage.ts';
import { type SyncEnv, resetSync, syncReady, triggerSync } from './superPromptSync.ts';
import { type LiteralRule, assess, literalRegExp, previewOf, sanitize } from './superPromptSanitizer.ts';

const PREFIX = '/super-prompt-admin/api';
const ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const PROMPT_ID = /^p-[0-9a-f]{16}$/;

export const isSuperPromptAdminApi = (pathname: string): boolean => pathname === PREFIX || pathname.startsWith(`${PREFIX}/`);

interface PromptRow {
  id: string;
  title: string;
  summary: string;
  sanitized_body: string;
  risk_level: string;
  risk_flags_json: string;
}

async function loadRules(db: Database): Promise<LiteralRule[]> {
  return (await db.prepare("SELECT pattern, match_mode, placeholder FROM sanitize_rules WHERE kind = 'literal' AND enabled = 1").all<LiteralRule>()).results;
}

/**
 * Trạng thái hiện trên trang. `draft` là bản rủi ro thấp chưa ai xem, `review_required` là bản
 * cần người quyết định; trong bảng cả hai đều là publish_status = 'review_required'.
 */
const STATUS = `CASE WHEN p.publish_status = 'review_required' AND p.risk_level = 'low' AND p.reviewed_at IS NULL THEN 'draft' ELSE p.publish_status END`;

/** Trạng thái đồng bộ hiện tại của từng nguồn. */
const SOURCES = `SELECT source_key AS key, kind, last_synced_at AS syncedAt, last_total AS total, last_inserted AS inserted, last_updated AS updated,
      last_skipped AS skipped, last_failed AS failed, sync_pending AS pending, last_error AS error,
      CASE WHEN last_error IS NOT NULL THEN 'error' WHEN sync_pending > 0 THEN 'partial' WHEN last_synced_at IS NULL THEN 'never' ELSE 'ok' END AS status FROM prompt_sources WHERE source_key IS NOT NULL ORDER BY source_key DESC`;

async function overview(db: Database, env: SyncEnv): Promise<Response> {
  const now = nowSec();
  const [sources, topics, metrics, rentals, masked, trend] = await Promise.all([
    db.prepare(SOURCES).all(),
    db.prepare('SELECT id, name_en AS en, name_vi AS vi FROM prompt_topics ORDER BY position').all(),
    db.prepare(`SELECT metric_group AS grp, metric_key AS key, metric_value AS value FROM prompt_dashboard_snapshots
      WHERE captured_at = (SELECT MAX(captured_at) FROM prompt_dashboard_snapshots) ORDER BY id`).all(),
    db.prepare("SELECT COUNT(DISTINCT session_hash) AS n FROM rental_sessions WHERE status = 'paid' AND expires_at > ?").bind(now).first<{ n: number }>(),
    db.prepare("SELECT COUNT(*) AS n FROM prompts WHERE placeholders_json <> '[]'").bind().first<{ n: number }>(),
    db.prepare(`SELECT at, total FROM (SELECT captured_at AS at, metric_value AS total, LAG(metric_value) OVER (ORDER BY captured_at) AS before
      FROM prompt_dashboard_snapshots WHERE metric_group = 'summary' AND metric_key = 'total') WHERE before IS NOT total ORDER BY at DESC LIMIT 12`).all(),
  ]);
  return json({ ok: true, syncReady: syncReady(env), masked: masked?.n ?? 0, trend: trend.results, sources: sources.results, topics: topics.results, metrics: metrics.results, activeRentals: rentals?.n ?? 0 });
}

/** Trang Sync report: trạng thái hiện tại, tổng 7 ngày và 200 lần chạy gần nhất. */
async function syncReport(db: Database, env: SyncEnv): Promise<Response> {
  const [sources, week, runs] = await Promise.all([
    db.prepare(SOURCES).all(),
    db.prepare(`SELECT COUNT(*) AS runs, COALESCE(SUM(status = 'ok'), 0) AS ok, COALESCE(SUM(inserted), 0) AS inserted, COALESCE(SUM(updated), 0) AS updated
      FROM prompt_sync_runs WHERE started_at > ?`).bind(nowSec() - 7 * 86_400).first(),
    db.prepare(`SELECT r.id, s.source_key AS source, r.trigger_kind AS trigger, r.started_at AS startedAt, r.finished_at AS finishedAt, r.status, r.error,
      r.total, r.inserted, r.updated, r.skipped, r.failed, r.pending, r.changes_json AS changes
      FROM prompt_sync_runs r JOIN prompt_sources s ON s.id = r.source_id ORDER BY r.id DESC LIMIT 200`).all<{ changes: string }>(),
  ]);
  return json({ ok: true, syncReady: syncReady(env), sources: sources.results, week, runs: runs.results.map((run) => ({ ...run, changes: JSON.parse(run.changes) as unknown })) });
}

/** Danh mục đầy đủ (không có nội dung prompt). Trang quản trị tự lọc và đếm để số luôn khớp danh sách. */
async function list(db: Database): Promise<Response> {
  const rows = (await db.prepare(
    `SELECT p.id, p.title, substr(p.summary, 1, 160) AS summary, s.source_key AS source, COALESCE(p.topic_slug, p.topic_id) AS topic, p.source_tag AS tag,
       p.risk_level AS risk, p.risk_flags_json AS flags, ${STATUS} AS status,
       (SELECT COALESCE(SUM(json_extract(value, '$.count')), 0) FROM json_each(p.placeholders_json)) AS masked
     FROM prompts p JOIN prompt_sources s ON s.id = p.source_id
     ORDER BY CASE p.risk_level WHEN 'low' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, p.position`
  ).all<{ flags: string }>()).results;
  return json({ ok: true, prompts: rows.map((row) => ({ ...row, flags: JSON.parse(row.flags) as string[] })) });
}

async function detail(db: Database, id: string): Promise<Response> {
  const row = await db.prepare(
    `SELECT p.id, p.title, p.summary, s.source_key AS source, COALESCE(p.topic_slug, p.topic_id) AS topic, p.topic_id AS publicTopic, p.source_tag AS tag,
       p.preview_text AS preview, p.sanitized_body AS body, p.placeholders_json AS placeholders, p.risk_level AS risk, p.risk_flags_json AS flags,
       ${STATUS} AS status, p.updated_at AS updatedAt FROM prompts p JOIN prompt_sources s ON s.id = p.source_id WHERE p.id = ?`
  ).bind(id).first<{ placeholders: string; flags: string }>();
  if (!row) return fail(404, 'NOT_FOUND');
  return json({ ok: true, prompt: { ...row, placeholders: JSON.parse(row.placeholders) as unknown, flags: JSON.parse(row.flags) as unknown } });
}

/** Các cảnh báo mà người duyệt được quyền bỏ qua. Mọi cảnh báo khác là nghi lộ thật. */
const OVERRIDABLE = new Set(['unknown_name', 'too_short', 'secret_replaced']);

async function review(db: Database, id: string, action: unknown): Promise<Response> {
  if (action !== 'approve' && action !== 'block' && action !== 'hold') return fail(400, 'BAD_ACTION');
  const now = nowSec();
  if (action !== 'approve') {
    const status = action === 'block' ? 'blocked' : 'review_required';
    const row = await db.prepare('UPDATE prompts SET publish_status = ?, reviewed_at = ?, updated_at = ? WHERE id = ? RETURNING id')
      .bind(status, now, now, id).first();
    return row ? json({ ok: true, status }) : fail(404, 'NOT_FOUND');
  }
  const row = await db.prepare('SELECT id, title, summary, sanitized_body, risk_level, risk_flags_json FROM prompts WHERE id = ?').bind(id).first<PromptRow>();
  if (!row) return fail(404, 'NOT_FOUND');
  // Khử lại bằng bộ luật hiện tại, vì luật có thể đã đổi từ lần đồng bộ trước.
  const rules = await loadRules(db);
  const title = sanitize(row.title, rules);
  const summary = sanitize(row.summary, rules);
  const body = sanitize(row.sanitized_body, rules);
  const preview = previewOf(body.text);
  const secret = title.secretFound || summary.secretFound || body.secretFound || (JSON.parse(row.risk_flags_json) as string[]).includes('secret_replaced');
  const { risk, flags } = assess({ title: title.text, summary: summary.text, body: body.text, preview }, secret, rules);
  const leaks = flags.filter((flag) => !OVERRIDABLE.has(flag));
  if (leaks.length > 0) return json({ ok: false, error: 'LEAK_FOUND', flags: leaks }, 409);
  await db.prepare(
    `UPDATE prompts SET title = ?, summary = ?, sanitized_body = ?, preview_text = ?, placeholders_json = ?, risk_level = ?, risk_flags_json = ?,
       publish_status = 'approved', reviewed_at = ?, updated_at = ? WHERE id = ?`
  ).bind(title.text, summary.text, body.text, preview, JSON.stringify(body.placeholders), risk, JSON.stringify(flags), now, now, id).run();
  return json({ ok: true, status: 'approved' });
}

/** Duyệt một lượt các bản nháp đang hiện trên màn hình; bản nào không còn là rủi ro thấp thì bị bỏ qua. */
async function approveLow(db: Database, ids: unknown): Promise<Response> {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 5000 || !ids.every((id) => typeof id === 'string' && PROMPT_ID.test(id))) return fail(400, 'BAD_IDS');
  const now = nowSec();
  const rows = (await db.prepare(
    `UPDATE prompts SET publish_status = 'approved', reviewed_at = ?1, updated_at = ?1
     WHERE publish_status = 'review_required' AND risk_level = 'low' AND risk_flags_json = '[]' AND reviewed_at IS NULL
       AND id IN (SELECT value FROM json_each(?2)) RETURNING id`
  ).bind(now, JSON.stringify(ids)).all<{ id: string }>()).results;
  return json({ ok: true, approved: rows.length });
}

async function rules(db: Database): Promise<Response> {
  const rows = await db.prepare(
    `SELECT id, kind, pattern, match_mode AS mode, placeholder, enabled, note FROM sanitize_rules ORDER BY kind DESC, pattern LIMIT 1000`
  ).all();
  return json({ ok: true, rules: rows.results });
}

async function saveRule(db: Database, input: Record<string, unknown>): Promise<Response> {
  const id = input.id === undefined ? `lit-${crypto.randomUUID()}` : String(input.id);
  const pattern = String(input.pattern ?? '').normalize('NFC').trim();
  const mode = input.mode === 'word' ? 'word' : 'loose';
  const placeholder = String(input.placeholder ?? '');
  const enabled = input.enabled === false ? 0 : 1;
  if (!ID.test(id) || pattern.length < 3 || pattern.length > 80 || /[<>\n]/.test(pattern) || !/^<YOUR_[A-Z_]{2,30}>$/.test(placeholder)) return fail(400, 'BAD_RULE');
  const existing = await db.prepare('SELECT kind FROM sanitize_rules WHERE id = ?').bind(id).first<{ kind: string }>();
  if (existing && existing.kind !== 'literal') return fail(403, 'BUILTIN_RULE');
  const rule: LiteralRule = { pattern, match_mode: mode, placeholder };
  const now = nowSec();

  // Gỡ khỏi trang công khai trước, ghi luật sau: đứt giữa chừng thì vẫn an toàn.
  let held = 0;
  if (enabled) {
    const matcher = literalRegExp(rule);
    const rows = (await db.prepare("SELECT id, title, summary, preview_text, sanitized_body, publish_status FROM prompts WHERE publish_status <> 'blocked'")
      .all<{ id: string; title: string; summary: string; preview_text: string; sanitized_body: string; publish_status: string }>()).results;
    for (const row of rows) {
      matcher.lastIndex = 0;
      if (!matcher.test([row.title, row.summary, row.preview_text, row.sanitized_body].join('\n').replace(/<[A-Z_]+>/g, ' '))) continue;
      await db.prepare(
        `UPDATE prompts SET publish_status = 'review_required', reviewed_at = NULL, risk_level = 'high', risk_flags_json = '["private_name"]', updated_at = ? WHERE id = ?`
      ).bind(now, row.id).run();
      if (row.publish_status === 'approved') held += 1;
    }
  }
  await db.prepare(
    `INSERT INTO sanitize_rules (id, kind, pattern, match_mode, placeholder, enabled, note, updated_at) VALUES (?, 'literal', ?, ?, ?, ?, '', ?)
     ON CONFLICT (id) DO UPDATE SET pattern = excluded.pattern, match_mode = excluded.match_mode, placeholder = excluded.placeholder,
       enabled = excluded.enabled, updated_at = excluded.updated_at`
  ).bind(id, pattern, mode, placeholder, enabled, now).run();
  return json({ ok: true, id, held });
}

/** Chỉ gọi sau khi cổng đã xác nhận phiên admin. */
export async function superPromptAdminApi(request: Request, env: SyncEnv, url: URL, actor = 'admin'): Promise<Response> {
  const db = env.PINNOTE_DB;
  if (!db) return fail(503, 'NO_DATABASE');
  const route = url.pathname.slice(PREFIX.length);
  try {
    if (request.method === 'GET') {
      if (route === '/overview') return await overview(db, env);
      if (route === '/prompts') return await list(db);
      if (route === '/rules') return await rules(db);
      if (route === '/sync-report') return await syncReport(db, env);
      if (route === '/usage') return await usageReport(db);
      const access = (await accessAdmin(db, 'GET', route, {}, actor)) ?? (await codesAdmin(env, db, 'GET', route, { refresh: url.searchParams.get('refresh') }, actor)) ?? (await refundsAdmin(env, db, 'GET', route, {}, actor)) ?? (await koreanAdmin(env, db, 'GET', route, actor));
      if (access) return access;
      const one = /^\/prompts\/([a-z0-9-]+)$/.exec(route);
      return one && ID.test(one[1]) ? await detail(db, one[1]) : fail(404, 'NOT_FOUND');
    }
    if (request.method !== 'POST' && request.method !== 'DELETE') return fail(405, 'METHOD_NOT_ALLOWED');
    if (request.headers.get('origin') !== url.origin) return fail(403, 'FORBIDDEN');
    if (request.method === 'DELETE') return (await codesAdmin(env, db, 'DELETE', route, {}, actor)) ?? fail(405, 'METHOD_NOT_ALLOWED');
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') return fail(400, 'BAD_JSON');
    const access = (await accessAdmin(db, 'POST', route, body, actor)) ?? (await codesAdmin(env, db, 'POST', route, body, actor)) ?? (await refundsAdmin(env, db, 'POST', route, body, actor)) ?? (await koreanAdmin(env, db, 'POST', route, actor, body));
    if (access) return access;
    if (route === '/sync') return await triggerSync(env, db, body.sources, body.auto === true ? 'auto' : 'button');
    if (route === '/sync/reset') return await resetSync(db, body.sources);
    if (route === '/rules') return await saveRule(db, body);
    if (route === '/prompts/approve-low') return await approveLow(db, body.ids);
    const one = /^\/prompts\/([a-z0-9-]+)\/review$/.exec(route);
    return one && ID.test(one[1]) ? await review(db, one[1], body.action) : fail(404, 'NOT_FOUND');
  } catch (error) {
    console.error('[super-prompt-admin]', error instanceof Error ? error.message : 'error');
    return fail(500, 'SERVER_ERROR');
  }
}
