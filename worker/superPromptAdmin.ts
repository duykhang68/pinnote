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
import { type LiteralRule, assess, literalRegExp, previewOf, sanitize } from './superPromptSanitizer.ts';

const PREFIX = '/super-prompt-admin/api';
const PAGE = 50;
const ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const STATUSES = new Set(['approved', 'review_required', 'blocked']);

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

async function overview(db: Database): Promise<Response> {
  const now = nowSec();
  const [counts, sources, metrics, rentals] = await Promise.all([
    db.prepare('SELECT publish_status AS status, risk_level AS risk, COUNT(*) AS n FROM prompts GROUP BY 1, 2').all(),
    db.prepare('SELECT id, label, kind, last_synced_at AS syncedAt, last_total AS total, last_skipped AS skipped FROM prompt_sources ORDER BY id').all(),
    db.prepare(`SELECT metric_group AS grp, metric_key AS key, metric_value AS value FROM prompt_dashboard_snapshots
      WHERE captured_at = (SELECT MAX(captured_at) FROM prompt_dashboard_snapshots) ORDER BY id`).all(),
    db.prepare("SELECT COUNT(DISTINCT session_hash) AS n FROM rental_sessions WHERE status = 'paid' AND expires_at > ?").bind(now).first<{ n: number }>(),
  ]);
  return json({ ok: true, counts: counts.results, sources: sources.results, metrics: metrics.results, activeRentals: rentals?.n ?? 0 });
}

async function list(db: Database, url: URL): Promise<Response> {
  const status = url.searchParams.get('status') ?? 'review_required';
  const offset = Number(url.searchParams.get('offset') ?? '0');
  if (!STATUSES.has(status) || !Number.isInteger(offset) || offset < 0) return fail(400, 'BAD_QUERY');
  const rows = (await db.prepare(
    `SELECT id, title, summary, topic_id AS topic, risk_level AS risk, risk_flags_json AS flags FROM prompts WHERE publish_status = ?
     ORDER BY CASE risk_level WHEN 'low' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, position LIMIT ? OFFSET ?`
  ).bind(status, PAGE + 1, offset).all<{ flags: string }>()).results;
  return json({ ok: true, next: rows.length > PAGE ? offset + PAGE : null, prompts: rows.slice(0, PAGE).map((row) => ({ ...row, flags: JSON.parse(row.flags) as string[] })) });
}

async function detail(db: Database, id: string): Promise<Response> {
  const row = await db.prepare(
    `SELECT id, title, summary, topic_id AS topic, preview_text AS preview, sanitized_body AS body, placeholders_json AS placeholders,
       risk_level AS risk, risk_flags_json AS flags, publish_status AS status, reviewed_at AS reviewedAt FROM prompts WHERE id = ?`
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

/** Duyệt một lượt mọi bản rủi ro thấp đang chờ mà chưa ai giữ lại. */
async function approveLow(db: Database): Promise<Response> {
  const now = nowSec();
  const rows = (await db.prepare(
    `UPDATE prompts SET publish_status = 'approved', reviewed_at = ?1, updated_at = ?1
     WHERE publish_status = 'review_required' AND risk_level = 'low' AND risk_flags_json = '[]' AND reviewed_at IS NULL RETURNING id`
  ).bind(now).all<{ id: string }>()).results;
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
export async function superPromptAdminApi(request: Request, db: Database | undefined, url: URL): Promise<Response> {
  if (!db) return fail(503, 'NO_DATABASE');
  const route = url.pathname.slice(PREFIX.length);
  try {
    if (request.method === 'GET') {
      if (route === '/overview') return await overview(db);
      if (route === '/prompts') return await list(db, url);
      if (route === '/rules') return await rules(db);
      const one = /^\/prompts\/([a-z0-9-]+)$/.exec(route);
      return one && ID.test(one[1]) ? await detail(db, one[1]) : fail(404, 'NOT_FOUND');
    }
    if (request.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED');
    if (request.headers.get('origin') !== url.origin) return fail(403, 'FORBIDDEN');
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') return fail(400, 'BAD_JSON');
    if (route === '/rules') return await saveRule(db, body);
    if (route === '/prompts/approve-low') return await approveLow(db);
    const one = /^\/prompts\/([a-z0-9-]+)\/review$/.exec(route);
    return one && ID.test(one[1]) ? await review(db, one[1], body.action) : fail(404, 'NOT_FOUND');
  } catch (error) {
    console.error('[super-prompt-admin]', error instanceof Error ? error.message : 'error');
    return fail(500, 'SERVER_ERROR');
  }
}
