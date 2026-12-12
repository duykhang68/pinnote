#!/usr/bin/env node
/**
 * extract-locale.mjs — quét chuỗi EN mới trong src/** và append vào LOCALE.tsv
 * (Bước 2 trong locale-map.md). Chỉ THÊM dòng mới, không đụng dòng cũ.
 *
 *   node scripts/extract-locale.mjs [--dry-run] [--sheet] [--tsv=LOCALE.tsv]
 *
 * --dry-run: chỉ báo cáo số chuỗi mới, không ghi file/sheet.
 * --sheet: append các dòng mới lên Sheet1 của Google Sheet
 *   "Locale_Admin Zone" bằng Service Account (GOOGLE_APPLICATION_CREDENTIALS
 *   hoặc mặc định ~/Desktop/pinnote/google-sa.json), cột Vietnamese được điền
 *   công thức =GOOGLETRANSLATE(D<row>,"en","vi") và Note = AUTO_TRANSLATED
 *   (admin sửa tay rồi đổi nhãn thành VERIFIED).
 *
 * Mẫu chuỗi nhận diện: pick({ vi, en }) · pick('vi', 'en') · t("English") ·
 * placeholder/title/aria-label="English...". Chuỗi trùng en_text trong TSV
 * hiện có hoặc trùng trong chính lần quét được bỏ qua.
 */
import { execFileSync } from 'node:child_process';
import { createSign } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback = '') => {
  const hit = args.find((a) => a.startsWith(`${name}=`));
  return hit ? hit.slice(name.length + 1) : fallback;
};
const has = (name) => args.includes(name);
const dryRun = has('--dry-run');
const pushSheet = has('--sheet');
const tsvPath = path.resolve(opt('--tsv', 'LOCALE.tsv'));
const SHEET_ID = '1G9-faWEhH1j4M1sdiydYawqV6AoZndnis2lNNnSj_Cs';

const LIT = String.raw`'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|` + '`(?:[^`\\\\]|\\\\.)*`';
const dec = (m) => m.slice(1, -1).replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, '\\').replace(/[\t\r\n]+/g, ' ').trim();

function usable(en) {
  if (!en || en.length < 2) return false;
  if (!/[A-Za-z]{2,}/.test(en)) return false;
  if (/^https?:\/\//.test(en) || en.includes('@') && !en.includes(' ')) return false;
  if (!en.includes(' ') && /^[\w\-./:@%${}]+$/.test(en)) return false; // 1 token định dạng/code
  if (/^[${}\s]*$/.test(en)) return false;
  return true;
}

function* walk(dir) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) yield* walk(full);
    else if (/\.tsx?$/.test(ent.name)) yield full;
  }
}

const tsvLines = readFileSync(tsvPath, 'utf8').split(/\r?\n/).filter((l) => l !== '');
const header = tsvLines[0].split('\t');
const colIdx = Object.fromEntries(header.map((h, i) => [h.trim(), i]));
const known = new Set();
let maxStt = 0;
for (const line of tsvLines.slice(1)) {
  const c = line.split('\t');
  if (c[colIdx.English]) known.add(c[colIdx.English]);
  const stt = Number(c[colIdx.STT]);
  if (Number.isFinite(stt)) maxStt = Math.max(maxStt, stt);
}

const patterns = [
  { re: new RegExp(String.raw`pick\(\s*\{\s*vi:\s*(${LIT})\s*,\s*en:\s*(${LIT})\s*\}\)`, 'gs'), enGroup: 2, viGroup: 1 },
  { re: new RegExp(String.raw`pick\(\s*\{\s*en:\s*(${LIT})\s*,\s*vi:\s*(${LIT})\s*\}\)`, 'gs'), enGroup: 1, viGroup: 2 },
  { re: new RegExp(String.raw`pick\(\s*(${LIT})\s*,\s*(${LIT})\s*\)`, 'gs'), enGroup: 2, viGroup: 1 },
  { re: new RegExp(String.raw`\bt\(\s*(${LIT})`, 'g'), enGroup: 1, viGroup: 0 },
  { re: new RegExp(String.raw`\b(?:placeholder|title|aria-label)="([^"]+)"`, 'g'), enGroup: 1, viGroup: 0, raw: true },
];

const found = new Map(); // en -> {file,line,vi}
for (const file of walk(path.resolve('src'))) {
  const text = readFileSync(file, 'utf8');
  const rel = path.relative(process.cwd(), file).split(path.sep).join('/');
  const spans = [];
  for (const { re, enGroup, viGroup, raw } of patterns) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (spans.some(([s, e]) => m.index < e && s < m.index + m[0].length)) continue;
      spans.push([m.index, m.index + m[0].length]);
      const en = raw ? m[enGroup].trim() : dec(m[enGroup]);
      const vi = viGroup ? dec(m[viGroup]) : '';
      if (!usable(en) || known.has(en) || found.has(en)) continue;
      found.set(en, { file: rel, line: text.slice(0, m.index).split('\n').length, vi });
    }
  }
}

const newRows = [...found.entries()].map(([en, info]) => ({ en, ...info }));
console.log(`[i18n:extract] ${newRows.length} chuỗi EN mới (TSV hiện có ${known.size} keys, max STT ${maxStt})`);
for (const r of newRows.slice(0, 20)) console.log(`  + ${r.file}:${r.line}  ${r.en.slice(0, 80)}`);
if (dryRun) { console.log('[i18n:extract] --dry-run: không ghi file/sheet.'); process.exit(0); }
if (!newRows.length) { console.log('[i18n:extract] Không có chuỗi mới — không thay đổi gì.'); process.exit(0); }

const startStt = maxStt + 1;
const tsvNew = newRows.map((r, i) => [String(startStt + i), r.file, String(r.line), r.en.replace(/\t/g, ' '), r.vi.replace(/\t/g, ' '), 'extract-auto'].join('\t'));
writeFileSync(tsvPath, [...tsvLines, ...tsvNew].join('\n') + '\n', 'utf8');
console.log(`[i18n:extract] Đã append ${tsvNew.length} dòng vào ${path.basename(tsvPath)}.`);

if (pushSheet) {
  const { appendRowsToSheet } = await import('./lib-google-sheet.mjs');
  const firstRow = await appendRowsToSheet(SHEET_ID, newRows.map((r, i) => [String(startStt + i), r.file, String(r.line), r.en, '', 'AUTO_TRANSLATED']));
  // Điền công thức GOOGLETRANSLATE cho cột Vietnamese của các dòng vừa append.
  const { putValues } = await import('./lib-google-sheet.mjs');
  const formulas = newRows.map((_, i) => [`=IF(D${firstRow + i}="","",GOOGLETRANSLATE(D${firstRow + i},"en","vi"))`]);
  await putValues(SHEET_ID, `Sheet1!E${firstRow}:E${firstRow + formulas.length - 1}`, formulas, 'USER_ENTERED');
  console.log(`[i18n:extract] Đã append lên Google Sheet từ dòng ${firstRow} + công thức GOOGLETRANSLATE.`);
}
