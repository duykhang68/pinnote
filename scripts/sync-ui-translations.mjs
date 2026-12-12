#!/usr/bin/env node
/**
 * sync-ui-translations.mjs — đồng bộ LOCALE.tsv vào D1 `pinnotedb.ui_translations`.
 *
 * Cách dùng:
 *   node scripts/sync-ui-translations.mjs [--tsv=LOCALE.tsv] [--dry-run] [--local]
 * Mặc định ghi vào D1 remote qua `wrangler d1 execute pinnotedb --remote`;
 * --local ghi vào D1 local (wrangler dev/miniflare). --dry-run chỉ in thống kê
 * và rollback bằng cách không thực thi câu lệnh nào (chỉ sinh SQL để kiểm tra).
 *
 * Quy tắc:
 * - scope: file thuộc Admin Zone -> 'admin'; file pricing/checkout -> 'pricing';
 *   còn lại -> 'public'.
 * - source_key: slug(en_text) rút gọn + '-' + sha256(en_text)[:10] (xác định,
 *   chạy lại không nhân bản dòng; UNIQUE(scope, source_key)).
 * - Dòng cột Vietnamese trống: bỏ qua. Dòng ghi chú "giữ nguyên: ..." ở cột
 *   Vietnamese: vi_text = en_text (cố tình giữ tiếng Anh).
 * - Upsert: ON CONFLICT(scope, source_key) DO UPDATE ...
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback = '') => {
  const hit = args.find((a) => a.startsWith(`${name}=`));
  return hit ? hit.slice(name.length + 1) : fallback;
};
const has = (name) => args.includes(name);

const tsvPath = path.resolve(opt('--tsv', 'LOCALE.tsv'));
const dryRun = has('--dry-run');
const local = has('--local');

function scopeOf(file) {
  if (/admin/i.test(file)) return 'admin';
  if (/pricing|checkout/i.test(file)) return 'pricing';
  return 'public';
}

function sourceKey(enText) {
  const slug = enText
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  const hash = createHash('sha256').update(enText).digest('hex').slice(0, 10);
  return slug ? `${slug}-${hash}` : hash;
}

const esc = (s) => s.replace(/'/g, "''");

const lines = readFileSync(tsvPath, 'utf8').split(/\r?\n/).filter((l) => l.trim() !== '');
const header = lines[0].split('\t');
const col = Object.fromEntries(header.map((h, i) => [h.trim(), i]));
for (const required of ['File', 'English', 'Vietnamese']) {
  if (!(required in col)) {
    console.error(`[i18n:sync] ERROR: LOCALE.tsv thiếu cột "${required}" (header: ${header.join(' | ')})`);
    process.exit(1);
  }
}

const rows = [];
let skippedBlank = 0;
let keptEnglish = 0;
for (const line of lines.slice(1)) {
  const cells = line.split('\t');
  const file = (cells[col.File] ?? '').trim();
  const en = (cells[col.English] ?? '').trim();
  let vi = (cells[col.Vietnamese] ?? '').trim();
  const note = (cells[col.Note] ?? '').trim().slice(0, 500);
  if (!en) continue;
  if (!vi) { skippedBlank++; continue; }
  if (vi.startsWith('giữ nguyên')) { vi = en; keptEnglish++; }
  rows.push({ scope: scopeOf(file), key: sourceKey(en), en, vi, file: file || null, note: note || null });
}

const byScope = {};
for (const r of rows) byScope[r.scope] = (byScope[r.scope] ?? 0) + 1;
console.log(`[i18n:sync] ${rows.length} dòng sẽ upsert (bỏ trống: ${skippedBlank}, giữ EN có chủ đích: ${keptEnglish}) theo scope: ${JSON.stringify(byScope)}`);

if (dryRun) {
  console.log('[i18n:sync] --dry-run: không thực thi SQL.');
  process.exit(0);
}

const statements = rows.map((r) =>
  `INSERT INTO ui_translations (scope, source_key, en_text, vi_text, status, source_file, note) VALUES ('${esc(r.scope)}', '${esc(r.key)}', '${esc(r.en)}', '${esc(r.vi)}', '${(r.note ?? '').includes('VERIFIED') ? 'VERIFIED' : 'AUTO'}', ${r.file ? `'${esc(r.file)}'` : 'NULL'}, ${r.note ? `'${esc(r.note)}'` : 'NULL'}) ON CONFLICT(scope, source_key) DO UPDATE SET en_text = excluded.en_text, vi_text = excluded.vi_text, status = excluded.status, source_file = excluded.source_file, note = excluded.note, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');`
);

const dir = mkdtempSync(path.join(tmpdir(), 'ui-translations-'));
const sqlFile = path.join(dir, 'sync.sql');
writeFileSync(sqlFile, statements.join('\n') + '\n', 'utf8');
try {
  const wranglerArgs = ['d1', 'execute', 'pinnotedb', local ? '--local' : '--remote', `--file=${sqlFile}`];
  console.log(`[i18n:sync] chạy: npx wrangler ${wranglerArgs.join(' ')}`);
  const out = execFileSync('npx', ['wrangler', ...wranglerArgs], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  console.log(out.slice(-2000));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log('[i18n:sync] xong.');
