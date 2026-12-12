#!/usr/bin/env node
/**
 * sync-sheet-to-d1.mjs — Bước 4 trong locale-map.md (đường Cron/CI):
 * đọc Google Sheet "Locale_Admin Zone" (FORMATTED_VALUE: lấy chữ đã dịch,
 * kể cả kết quả GOOGLETRANSLATE, không lấy công thức) rồi UPSERT vào D1
 * `pinnotedb.ui_translations` qua `wrangler d1 execute --remote`.
 *
 *   node scripts/sync-sheet-to-d1.mjs [--dry-run]
 *
 * Dùng bởi GitHub Actions cron (.github/workflows/i18n-sheet-sync.yml,
 * cần secrets GOOGLE_SA_JSON + CLOUDFLARE_API_TOKEN/ACCOUNT_ID) hoặc chạy tay.
 * Cùng logic với endpoint POST /api/i18n/sync-from-sheet trong Worker
 * (nút Sync Now ở /admin/i18n) nhưng thực thi bằng Node + wrangler.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readSheetValues } from './lib-google-sheet.mjs';

const SHEET_ID = '1G9-faWEhH1j4M1sdiydYawqV6AoZndnis2lNNnSj_Cs';
const dryRun = process.argv.includes('--dry-run');

function scopeOf(file) {
  if (/admin/i.test(file)) return 'admin';
  if (/pricing|checkout/i.test(file)) return 'pricing';
  return 'public';
}
function sourceKey(en) {
  const slug = en.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '');
  const hash = createHash('sha256').update(en).digest('hex').slice(0, 10);
  return slug ? `${slug}-${hash}` : hash;
}
const esc = (s) => String(s).replace(/'/g, "''");

const values = await readSheetValues(SHEET_ID, 'Sheet1!A2:F');
const rows = [];
let skipped = 0;
for (const cols of values) {
  const file = (cols[1] ?? '').trim();
  const en = (cols[3] ?? '').trim();
  let vi = (cols[4] ?? '').trim();
  const note = (cols[5] ?? '').trim().slice(0, 500);
  if (!en || !vi) { skipped++; continue; }
  if (vi.startsWith('#')) { skipped++; continue; } // ô lỗi công thức chưa dịch xong
  if (vi.startsWith('giữ nguyên')) vi = en;
  rows.push({ scope: scopeOf(file), key: sourceKey(en), en, vi, file: file || null, note: note || null });
}
console.log(`[sheet->d1] Đọc ${values.length} dòng từ Sheet1, upsert ${rows.length} (bỏ qua ${skipped} dòng trống/lỗi).`);
if (dryRun) { console.log('[sheet->d1] --dry-run: không ghi D1.'); process.exit(0); }
if (!rows.length) { console.log('[sheet->d1] Không có dòng hợp lệ — dừng.'); process.exit(0); }

const sql = rows.map((r) =>
  `INSERT INTO ui_translations (scope, source_key, en_text, vi_text, source_file, note) VALUES ('${esc(r.scope)}', '${esc(r.key)}', '${esc(r.en)}', '${esc(r.vi)}', ${r.file ? `'${esc(r.file)}'` : 'NULL'}, ${r.note ? `'${esc(r.note)}'` : 'NULL'}) ON CONFLICT(scope, source_key) DO UPDATE SET en_text = excluded.en_text, vi_text = excluded.vi_text, source_file = excluded.source_file, note = excluded.note, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');`
).join('\n') + '\n';

const dir = mkdtempSync(path.join(tmpdir(), 'sheet-to-d1-'));
const sqlFile = path.join(dir, 'sync.sql');
writeFileSync(sqlFile, sql, 'utf8');
try {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'pinnotedb', '--remote', `--file=${sqlFile}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  console.log(out.slice(-1500));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log('[sheet->d1] Xong. Edge/frontend cache hết hạn tự nhiên theo cache-control (60s) hoặc lần tải sau.');
