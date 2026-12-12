#!/usr/bin/env node
/**
 * push-locale-to-sheet.mjs — khi LOCALE.tsv trên main có dòng mới, append các
 * dòng đó lên Sheet1 của Google Sheet "Locale_Admin Zone" (Bước 3 trong
 * locale-map.md). Dùng bởi .github/workflows/i18n-extract.yml; chạy tay bằng
 * `node scripts/push-locale-to-sheet.mjs` sau khi thêm dòng vào LOCALE.tsv.
 *
 * Chỉ append dòng có STT chưa xuất hiện trên Sheet; cột Vietnamese điền công
 * thức =IF(D<row>="","",GOOGLETRANSLATE(D<row>,"en","vi")) (USER_ENTERED),
 * Note = AUTO_TRANSLATED (giữ VERIFIED nếu dòng TSV đã được duyệt tay).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { appendRowsToSheet, putValues, readSheetValues } from './lib-google-sheet.mjs';

const SHEET_ID = '1G9-faWEhH1j4M1sdiydYawqV6AoZndnis2lNNnSj_Cs';
const tsvPath = path.resolve(process.argv.find((a) => a.startsWith('--tsv='))?.slice(6) || 'LOCALE.tsv');

const lines = readFileSync(tsvPath, 'utf8').split(/\r?\n/).filter((l) => l !== '');
const header = lines[0].split('\t');
const col = Object.fromEntries(header.map((h, i) => [h.trim(), i]));
const tsvRows = lines.slice(1).map((l) => l.split('\t'));

const sheetRows = await readSheetValues(SHEET_ID, 'Sheet1!A:A');
const sheetStts = new Set(sheetRows.map((r) => String(r[0] ?? '').trim()));
const missing = tsvRows.filter((c) => c[col.STT] && !sheetStts.has(String(c[col.STT]).trim()));
console.log(`[tsv->sheet] TSV ${tsvRows.length} dòng, Sheet ${sheetRows.length} dòng, còn thiếu ${missing.length}.`);
if (!missing.length) process.exit(0);

const values = missing.map((c) => [
  String(c[col.STT] ?? '').trim(),
  String(c[col.File] ?? '').trim(),
  String(c[col.Line] ?? '').trim(),
  String(c[col.English] ?? '').trim(),
  '',
  String(c[col.Note] ?? '').includes('VERIFIED') ? 'VERIFIED' : 'AUTO_TRANSLATED',
]);
const firstRow = await appendRowsToSheet(SHEET_ID, values);
const formulas = values.map((_, i) => [`=IF(D${firstRow + i}="","",GOOGLETRANSLATE(D${firstRow + i},"en","vi"))`]);
await putValues(SHEET_ID, `Sheet1!E${firstRow}:E${firstRow + formulas.length - 1}`, formulas, 'USER_ENTERED');
console.log(`[tsv->sheet] Đã append ${values.length} dòng từ dòng ${firstRow} kèm công thức GOOGLETRANSLATE.`);
