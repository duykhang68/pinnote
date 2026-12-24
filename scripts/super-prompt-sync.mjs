#!/usr/bin/env node
/**
 * Đồng bộ prompt từ Google Sheets vào D1 của Super Prompt, đã khử dữ liệu nhạy cảm.
 *
 *   node scripts/super-prompt-sync.mjs                    # chạy thử, không ghi gì
 *   node scripts/super-prompt-sync.mjs --apply --local    # ghi D1 trên máy
 *   node scripts/super-prompt-sync.mjs --apply --remote   # ghi D1 production
 *   thêm --full để ghi lại cả những dòng không đổi (tự bật khi danh sách tên riêng có mục mới)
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
import { BUILTIN_RULES } from '../worker/superPromptSanitizer.ts';
import { UPSERT, dashboardMetrics, readRow, toRecord, upsertValues } from '../worker/superPromptSync.ts';

const DB = 'pinnotedb';
const sha = (value) => createHash('sha256').update(value).digest('hex');

const q = (value) => (typeof value === 'number' ? String(value) : `'${String(value).replace(/\u0000/g, '').replace(/'/g, "''")}'`);
/** Câu upsert dùng chung với Worker, điền sẵn giá trị để chạy bằng `wrangler d1 execute --file`. */
export function promptSql(record, now) {
  const values = upsertValues(record, now);
  let index = 0;
  return `${UPSERT.replace(/\?/g, () => q(values[index++]))};`;
}

function privateJson(name) {
  const file = path.join(homedir(), '.config', 'super-prompt', name);
  if ((statSync(file).mode & 0o077) !== 0) throw new Error(`${name} phải có quyền 0600`);
  return JSON.parse(readFileSync(file, 'utf8'));
}

async function main() {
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

  // Luật mới thì phải khử lại mọi dòng, kể cả dòng không đổi.
  const patterns = new Set(known.map((rule) => rule.pattern.toLowerCase()));
  const full = !apply || args.has('--full') || terms.some((rule) => !patterns.has(rule.pattern.toLowerCase()));
  const stored = new Map(apply ? JSON.parse(wrangler('--json', '--command', 'SELECT id, source_hash FROM prompts'))[0].results.map((row) => [row.id, row.source_hash]) : []);

  const now = Math.floor(Date.now() / 1000);
  const sql = [];
  const tally = {};
  const labels = { ios: ['Prompt iOS', 'prompts'], general: ['Prompt chung', 'prompts'], dashboard: ['Thống kê', 'dashboard'] };
  const register = (source, { total, inserted = 0, updated = 0, failed = 0 }) => sql.push(`INSERT INTO prompt_sources (id, label, kind, locator_hash, last_synced_at, last_total, last_inserted, last_updated, last_skipped, last_failed, last_error)
VALUES (${[source, ...labels[source], sha(JSON.stringify(sources[source])), now, total, inserted, updated, total - inserted - updated - failed, failed].map(q).join(', ')}, ${failed ? "'SANITIZE_FAILED'" : 'NULL'})
ON CONFLICT (id) DO UPDATE SET sync_pending = 0, ${['locator_hash', 'last_synced_at', 'last_total', 'last_inserted', 'last_updated', 'last_skipped', 'last_failed', 'last_error'].map((name) => `${name} = excluded.${name}`).join(', ')};`,
    `INSERT INTO prompt_sync_runs (source_id, trigger_kind, started_at, finished_at, status, error, total, inserted, updated, skipped, failed)
VALUES (${[source, 'script', now, now, failed ? 'error' : 'ok'].map(q).join(', ')}, ${failed ? "'SANITIZE_FAILED'" : 'NULL'}, ${[total, inserted, updated, total - inserted - updated - failed, failed].join(', ')});`);

  for (const [id, placeholder, note] of BUILTIN_RULES) sql.push(`INSERT INTO sanitize_rules (id, kind, pattern, placeholder, note, updated_at) VALUES (${[id, 'builtin', id, placeholder, note, now].map(q).join(', ')}) ON CONFLICT (id) DO UPDATE SET placeholder = excluded.placeholder, note = excluded.note;`);
  for (const rule of terms) sql.push(`INSERT INTO sanitize_rules (id, kind, pattern, match_mode, placeholder, updated_at) VALUES (${[`lit-${sha(rule.pattern.toLowerCase()).slice(0, 12)}`, 'literal', rule.pattern, rule.match_mode, rule.placeholder, now].map(q).join(', ')}) ON CONFLICT (id) DO NOTHING;`);

  const seen = new Set();
  for (const source of ['ios', 'general']) {
    const count = { total: 0, inserted: 0, updated: 0, unchanged: 0, duplicate: 0, failed: 0, low: 0, medium: 0, high: 0 };
    const records = [];
    for (const row of rows(source).slice(1)) {
      const item = readRow(source, row);
      if (!item) continue;
      count.total += 1;
      const record = await toRecord(source, item, rules, { publishLow: args.has('--publish-low') });
      if (!record) { count.failed += 1; continue; }
      if (seen.has(record.content_hash) || seen.has(record.id)) { count.duplicate += 1; continue; }
      seen.add(record.content_hash).add(record.id);
      count[record.risk_level] += 1;
      const before = stored.get(record.id);
      if (!full && before === record.source_hash) { count.unchanged += 1; continue; }
      count[before === undefined ? 'inserted' : 'updated'] += 1;
      records.push(promptSql(record, now));
    }
    register(source, count);
    sql.push(...records);
    tally[source] = count;
  }
  const metrics = dashboardMetrics(rows('dashboard'));
  register('dashboard', { total: metrics.length });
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
  try { await main(); } catch (error) {
    // Không in stderr của lệnh con: có thể chứa vị trí Sheet hoặc nội dung.
    console.error(`[super-prompt-sync] dừng, không ghi gì thêm: ${error?.status !== undefined ? 'lệnh con thất bại' : error?.message}`);
    process.exit(1);
  }
}
