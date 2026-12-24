#!/usr/bin/env node
/**
 * Đồng bộ prompt từ Google Sheets vào D1 của Super Prompt, đã khử dữ liệu nhạy cảm.
 *
 *   node scripts/super-prompt-sync.mjs                    # chạy thử, không ghi gì
 *   node scripts/super-prompt-sync.mjs --apply --local    # ghi D1 trên máy
 *   node scripts/super-prompt-sync.mjs --apply --remote   # ghi D1 production
 *   thêm --publish-low để bản rủi ro thấp được đăng ngay; mặc định mọi bản chờ duyệt
 *
 * Bản gốc chỉ nằm trong bộ nhớ của tiến trình này: không ghi ra file, không gửi lên Cloudflare,
 * không in ra màn hình. Vị trí Sheet và danh sách tên riêng đọc từ ~/.config/super-prompt/
 * (quyền 0600), không nằm trong repo vì repo công khai.
 *
 * Reads the Sheets on the owner's machine, sanitizes in memory, and writes only the
 * sanitized rows to D1. Source text is never written to disk, printed, or uploaded.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILTIN_RULES, assess, previewOf, sanitize } from '../worker/superPromptSanitizer.ts';

const DB = 'pinnotedb';
const sha = (value) => createHash('sha256').update(value).digest('hex');
const cell = (row, index) => String(row[index] ?? '').trim();

const TOPICS = [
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
export function topicOf(category, title) {
  for (const text of [category, title]) for (const [id, pattern] of TOPICS) if (pattern.test(text)) return id;
  return 'features';
}

/** Một dòng Sheet → { key, category, title, summary, body }; null khi dòng trống. */
export function readRow(source, row) {
  if (source === 'ios') {
    const [id, module, platform, title, guide, trap, files] = [0, 1, 2, 3, 4, 5, 6].map((index) => cell(row, index));
    if (!title || !guide) return null;
    const body = [`# ${title}`, `Nền tảng: ${platform}`, `## Hướng dẫn\n${guide}`, trap && `## Lỗi dễ bị từ chối và lưu ý\n${trap}`, files && `## File và cấu hình liên quan\n${files}`].filter(Boolean).join('\n\n');
    return { key: `${id}|${title}`, category: module, title, summary: '', body };
  }
  const [id, date, category, title, , summary, , body] = [0, 1, 2, 3, 4, 5, 6, 7].map((index) => cell(row, index));
  return title && body ? { key: `${id}|${date}|${title}`, category, title, summary, body } : null;
}

/** Bản ghi D1 đã khử. Không có trường nào chứa bản gốc. Lỗi khử thì trả null, không ghi. */
export function toRecord(source, item, rules, { publishLow = false, position = 0 } = {}) {
  let parts;
  try {
    parts = [item.title, item.summary, item.body].map((text) => sanitize(text, rules));
  } catch {
    return null;
  }
  const [title, summary, body] = parts;
  const preview = previewOf(body.text);
  const { risk, flags } = assess({ title: title.text, summary: summary.text, body: body.text, preview }, parts.some((part) => part.secretFound), rules);
  return {
    id: `p-${sha(`${source}|${item.key}`).slice(0, 16)}`,
    source_id: source,
    topic_id: topicOf(item.category, item.title),
    title: title.text.slice(0, 200),
    summary: summary.text.slice(0, 600),
    preview_text: preview,
    sanitized_body: body.text,
    placeholders_json: JSON.stringify(body.placeholders),
    source_hash: sha([item.title, item.summary, item.body].join('\u0000')),
    risk_level: risk,
    risk_flags_json: JSON.stringify(flags),
    publish_status: publishLow && risk === 'low' ? 'approved' : 'review_required',
    position,
  };
}

/** Chỉ các nhãn đã biết trước mới được lấy; ghi chú và nhãn lạ bị bỏ. */
const DASH_KEYS = new Map([
  ['tổng số prompt', 'total'], ['skill & governance', 'agents'], ['ui & ux / layout', 'ui'], ['ui & ux', 'ui'], ['hạ tầng & cache', 'infra'],
  ['ci/cd hotfix', 'fixes'], ['tính năng & đồng bộ', 'features'], ['tổng cộng', 'total'], ['tỷ lệ triển khai', 'applied_percent'],
]);
const DASH_COLUMNS = ['count', 'share_percent', 'applied', 'ready'];
const number = (text) => (/^\d{1,9}(?:[.,]\d+)?%?$/.test(text.trim()) ? Number(text.trim().replace('%', '').replace(',', '.')) : null);

export function dashboardMetrics(rows) {
  const metrics = new Map();
  const put = (group, key, value) => { if (value !== null && !metrics.has(`${group}|${key}`)) metrics.set(`${group}|${key}`, { group, key, value }); };
  rows.forEach((row, index) => {
    const labels = row.map((value) => DASH_KEYS.get(String(value).trim().toLowerCase()));
    if (labels.filter(Boolean).length >= 3) labels.forEach((key, column) => key && put('summary', key, number(cell(rows[index + 1] ?? [], column))));
    else if (labels[1]) DASH_COLUMNS.forEach((name, offset) => put(name, labels[1], number(cell(row, offset + 2))));
  });
  return [...metrics.values()];
}

const q = (value) => (value === null ? 'NULL' : typeof value === 'number' ? String(value) : `'${String(value).replace(/\u0000/g, '').replace(/'/g, "''")}'`);
const COLUMNS = ['id', 'source_id', 'topic_id', 'title', 'summary', 'preview_text', 'sanitized_body', 'placeholders_json', 'source_hash', 'risk_level', 'risk_flags_json', 'publish_status', 'position'];

/**
 * Ghi đè an toàn: bản đã chặn thì vẫn chặn; nội dung không đổi thì giữ quyết định của
 * người duyệt; nội dung đổi thì quay lại cổng rủi ro.
 */
export function promptSql(record, now) {
  const same = 'prompts.title = excluded.title AND prompts.summary = excluded.summary AND prompts.sanitized_body = excluded.sanitized_body';
  const keep = `prompts.publish_status = 'blocked' OR (${same} AND prompts.reviewed_at IS NOT NULL)`;
  return `INSERT INTO prompts (${COLUMNS.join(', ')}, created_at, updated_at) VALUES (${COLUMNS.map((name) => q(record[name])).join(', ')}, ${now}, ${now})
ON CONFLICT (id) DO UPDATE SET publish_status = CASE WHEN ${keep} THEN prompts.publish_status ELSE excluded.publish_status END,
reviewed_at = CASE WHEN ${keep} THEN prompts.reviewed_at ELSE NULL END,
${COLUMNS.filter((name) => !['id', 'source_id', 'publish_status'].includes(name)).map((name) => `${name} = excluded.${name}`).join(', ')}, updated_at = ${now};`;
}

function privateJson(name) {
  const file = path.join(homedir(), '.config', 'super-prompt', name);
  if ((statSync(file).mode & 0o077) !== 0) throw new Error(`${name} phải có quyền 0600`);
  return JSON.parse(readFileSync(file, 'utf8'));
}

function main() {
  const args = new Set(process.argv.slice(2));
  const apply = args.has('--apply');
  if (apply && args.has('--local') === args.has('--remote')) throw new Error('Chọn đúng một trong --local hoặc --remote');
  const target = args.has('--remote') ? '--remote' : '--local';
  const quiet = { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] };
  const gws = (...command) => JSON.parse(execFileSync('gwscli', ['sheets', ...command], quiet));
  const wrangler = (...command) => execFileSync('npx', ['wrangler', 'd1', 'execute', DB, target, ...command], quiet);

  const sources = privateJson('sources.json');
  const terms = privateJson('terms.json');
  const known = apply ? JSON.parse(wrangler('--json', '--command', "SELECT pattern, match_mode, placeholder FROM sanitize_rules WHERE kind = 'literal' AND enabled = 1"))[0].results : [];
  const rules = [...new Map([...known, ...terms].map((rule) => [rule.pattern.toLowerCase(), rule])).values()];
  if (terms.length === 0) throw new Error('Danh sách tên riêng đang trống, dừng để không lộ tên dự án');

  const rows = (source) => {
    const { spreadsheetId, gid } = sources[source];
    const book = gws('get_spreadsheet', '--spreadsheetId', spreadsheetId);
    const tab = (book.content ?? book).sheets.find((sheet) => (sheet.properties.sheetId ?? 0) === gid);
    if (!tab) throw new Error(`Không thấy tab của nguồn ${source}`);
    return gws('get_values', '--spreadsheetId', spreadsheetId, '--range', `${tab.properties.title}!A1:Z5000`).values ?? [];
  };

  const now = Math.floor(Date.now() / 1000);
  const sql = [];
  const tally = {};
  const labels = { ios: ['Prompt iOS', 'prompts'], general: ['Prompt chung', 'prompts'], dashboard: ['Thống kê', 'dashboard'] };
  const register = (source, total, skipped) => sql.push(`INSERT INTO prompt_sources (id, label, kind, locator_hash, last_synced_at, last_total, last_skipped)
VALUES (${[source, ...labels[source], sha(JSON.stringify(sources[source])), now, total, skipped].map(q).join(', ')})
ON CONFLICT (id) DO UPDATE SET locator_hash = excluded.locator_hash, last_synced_at = excluded.last_synced_at, last_total = excluded.last_total, last_skipped = excluded.last_skipped;`);

  for (const [id, placeholder, note] of BUILTIN_RULES) sql.push(`INSERT INTO sanitize_rules (id, kind, pattern, placeholder, note, updated_at) VALUES (${[id, 'builtin', id, placeholder, note, now].map(q).join(', ')}) ON CONFLICT (id) DO UPDATE SET placeholder = excluded.placeholder, note = excluded.note;`);
  for (const rule of terms) sql.push(`INSERT INTO sanitize_rules (id, kind, pattern, match_mode, placeholder, updated_at) VALUES (${[`lit-${sha(rule.pattern.toLowerCase()).slice(0, 12)}`, 'literal', rule.pattern, rule.match_mode, rule.placeholder, now].map(q).join(', ')}) ON CONFLICT (id) DO NOTHING;`);

  const seen = new Set();
  for (const source of ['ios', 'general']) {
    const count = { total: 0, low: 0, medium: 0, high: 0, failed: 0, duplicate: 0 };
    const records = [];
    rows(source).slice(1).forEach((row, position) => {
      const item = readRow(source, row);
      if (!item) return;
      const record = toRecord(source, item, rules, { publishLow: args.has('--publish-low'), position });
      if (!record) { count.failed += 1; return; }
      const content = sha(record.sanitized_body);
      if (seen.has(content) || seen.has(record.id)) { count.duplicate += 1; return; }
      seen.add(content).add(record.id);
      count.total += 1;
      count[record.risk_level] += 1;
      records.push(promptSql(record, now));
    });
    register(source, count.total, count.failed + count.duplicate);
    sql.push(...records);
    tally[source] = count;
  }
  const metrics = dashboardMetrics(rows('dashboard'));
  register('dashboard', metrics.length, 0);
  for (const { group, key, value } of metrics) sql.push(`INSERT INTO prompt_dashboard_snapshots (source_id, captured_at, metric_group, metric_key, metric_value) VALUES (${['dashboard', now, group, key, value].map(q).join(', ')});`);
  tally.dashboard = { metrics: metrics.length };

  console.log(JSON.stringify(tally));
  if (!apply) { console.log('Chạy thử: chưa ghi gì. Thêm --apply --local hoặc --apply --remote để ghi.'); return; }
  const dir = mkdtempSync(path.join(tmpdir(), 'sp-sync-'));
  try {
    const file = path.join(dir, 'sync.sql');
    writeFileSync(file, `${sql.join('\n')}\n`, { mode: 0o600 });
    wrangler('--yes', '--file', file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(wrangler('--json', '--command', 'SELECT source_id, publish_status, risk_level, COUNT(*) AS n FROM prompts GROUP BY 1, 2, 3').replace(/\s+/g, ' ').match(/"results": (\[.*?\])/)?.[1] ?? '');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) {
    // Không in stderr của lệnh con: có thể chứa vị trí Sheet hoặc nội dung.
    console.error(`[super-prompt-sync] dừng, không ghi gì thêm: ${error?.status !== undefined ? 'lệnh con thất bại' : error?.message}`);
    process.exit(1);
  }
}
