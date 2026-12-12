#!/usr/bin/env node
/**
 * generate-changelog-data.mjs — sinh dữ liệu cho CẢ HAI changelog từ changelog.md.
 *
 * Nguồn sự thật duy nhất: `changelog.md` (deploy-log kỹ thuật nội bộ, chỉ ở repo
 * gốc — KHÔNG copy ra `public/` nữa, nên https://shday.app/changelog.md không còn
 * lộ file/thay đổi kỹ thuật). Script này đọc các mục nằm giữa
 * <!-- ENTRIES:START --> / <!-- ENTRIES:END --> và sinh:
 *
 *   1. INTERNAL (`/admin/internal-changelog`): mọi phiên deploy — SHA, ordinal,
 *      run URL, commit theo loại, body commit, bảng file +/− — để phục vụ
 *      rollback (`git revert <prev>..<sha>`) và điều hành dự án.
 *   2. PUBLIC (`/changelog`): chỉ commit feat/fix/perf, đã lược bỏ docs/chore/ci
 *      và metadata kỹ thuật (+ordinal.sha), tiêu đề + bullet song ngữ VI/EN.
 *
 * Đầu ra: `src/lib/changelogData.generated.ts` (đừng sửa tay — sửa script này).
 * Tự động: CI chạy sau mỗi deploy thành công (qua scripts/update-changelog.mjs
 * hoặc trực tiếp ở workflow) rồi commit ngược cùng changelog.md ([skip ci]).
 * Chạy tay: `npm run changelog:data` · `--dry-run` chỉ in thống kê, không ghi.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`${name}=`));
  return hit ? hit.slice(name.length + 1) : fallback;
};
const has = (name) => args.includes(name);

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = opt('--root', process.env.CHANGELOG_ROOT || path.resolve(scriptDir, '..'));
const dryRun = has('--dry-run');
const changelogPath = path.join(root, 'changelog.md');
const outPath = path.join(root, 'src', 'lib', 'changelogData.generated.ts');

function fail(msg) {
  console.error(`[changelog-data] ERROR: ${msg}`);
  process.exit(1);
}

if (!existsSync(changelogPath)) fail(`không thấy ${changelogPath}`);
const md = readFileSync(changelogPath, 'utf8');
const start = md.indexOf('<!-- ENTRIES:START -->');
const end = md.indexOf('<!-- ENTRIES:END -->');
if (start < 0 || end < 0 || end <= start) fail('changelog.md thiếu marker ENTRIES:START/END.');

const region = md.slice(start, end);
const entryChunks = region.split(/\n(?=## \[v)/).filter((c) => c.startsWith('## [v'));

/** Scope (commit) → nhãn hiển thị cho người dùng cuối. · Commit scope → end-user label. */
const SCOPE_VI = {
  game: 'Game', blog: 'Blog', ads: 'Quảng cáo', admin: 'Admin', seo: 'SEO',
  print: 'In ấn', guide: 'Hướng dẫn', i18n: 'Ngôn ngữ', theme: 'Giao diện',
  promo: 'Promo', payments: 'Thanh toán', routes: 'Điều hướng', tracking: 'Theo dõi đường link',
  deploy: 'Triển khai', sync: 'Đồng bộ', responsive: 'Responsive', auth: 'Đăng nhập',
  nav: 'Điều hướng', cloudflare: 'Cloudflare', ci: 'CI', branding: 'Nhận diện', labubu: 'Labubu',
};
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const cleanRest = (s) =>
  String(s || '').replace(/\s*\[skip ci\]\s*$/i, '').replace(/\s+/g, ' ').trim();
const truncate = (s, max = 110) => (s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`);

function parseEntry(chunk) {
  const lines = chunk.split('\n');
  const head = lines[0].match(/^## \[(v[^\]]+)\]/);
  const marker = chunk.match(/<!-- deploy-entry sha=([0-9a-f]{40}) version=(\S+) run=(\S*) -->/);
  if (!head || !marker) return null;
  const version = marker[2];
  const sha = marker[1];
  const pick = (re) => {
    const m = chunk.match(re);
    return m ? m[1].trim() : '';
  };

  const recorded = chunk.match(/\*\*Thời điểm ghi nhận:\*\*\s*(.+?)\s*\((\d{4}-\d{2}-\d{2}T[^)]+)\)/);
  const ordinalM = chunk.match(/\*\*Commit deploy:\*\*\s*`[0-9a-f]{40}`\s*\(ordinal\s*(\d+)\)/);
  const scaleM = chunk.match(/\*\*Quy mô phiên:\*\*\s*(\d+)\s*commit\s*·\s*(\d+)\s*file thay đổi\s*·\s*\+(\d+)\s*\/\s*−(\d+)\s*dòng(?:\s*·\s*(\d+)\s*binary)?/);
  const authorsRaw = pick(/\*\*Tác giả commit:\*\*\s*(.+)/);
  const publicVersion = version.split('+')[0];
  const dateM = publicVersion.match(/^v(\d{4})\.(\d{2})\.(\d{2})/);

  // --- Commits theo nhóm loại + body --------------------------------------
  const commits = [];
  const byShort = new Map();
  let mode = null; // 'commits' | 'body' | 'files'
  let curType = 'other';
  let bodyTarget = null;
  for (const line of lines) {
    if (line.startsWith('### Commit trong phiên')) { mode = 'commits'; continue; }
    if (line.startsWith('### File thay đổi')) { mode = 'files'; continue; }
    if (mode === 'commits') {
      const typeM = line.match(/^\*\*([a-z-]+)\*\*$/);
      if (typeM) { curType = typeM[1]; continue; }
      const bodyM = line.match(/^Chi tiết từ body commit `([0-9a-f]{7,40})`:/);
      if (bodyM) { mode = 'body'; bodyTarget = byShort.get(bodyM[1]) || null; continue; }
      const bullet = line.match(/^- `([0-9a-f]{7,40})`\s+(.*)$/);
      if (bullet) {
        const raw = bullet[2].trim();
        const scopeM = raw.match(/^\(([^)]+)\)\s*(.*)$/);
        const commit = {
          shortSha: bullet[1],
          type: curType,
          scope: scopeM ? scopeM[1] : null,
          label: scopeM ? scopeM[2] : raw,
          body: '',
        };
        commits.push(commit);
        byShort.set(commit.shortSha, commit);
      }
    } else if (mode === 'body') {
      const bodyM = line.match(/^Chi tiết từ body commit `([0-9a-f]{7,40})`:/);
      if (bodyM) { bodyTarget = byShort.get(bodyM[1]) || null; continue; }
      if (bodyTarget && line.startsWith('- ')) {
        bodyTarget.body = `${bodyTarget.body}${bodyTarget.body ? '\n' : ''}${line.slice(2).trim()}`;
      }
    }
  }
  for (const c of commits) c.body = truncate(c.body, 600);

  // --- Bảng file (đầy đủ hoặc tổng hợp theo thư mục) -----------------------
  const files = [];
  let inFiles = false;
  for (const line of lines) {
    if (line.startsWith('### File thay đổi')) { inFiles = true; continue; }
    if (!inFiles || !line.startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length === 4 && /^`[^`]+`$/.test(cells[1])) {
      const num = (s) => (s === 'binary' ? null : Number(s));
      files.push({
        status: cells[0],
        path: cells[1].slice(1, -1),
        additions: num(cells[2]),
        deletions: num(cells[3]),
      });
    } else if (cells.length === 5 && /^`[^`]+`$/.test(cells[0]) && /^\d+$/.test(cells[1])) {
      files.push({
        status: 'AGG',
        path: `${cells[0].slice(1, -1)}/`,
        additions: Number(cells[2]),
        deletions: Number(cells[3]),
        aggregated: true,
        fileCount: Number(cells[1]),
        binaryCount: cells[4] ? Number(cells[4]) : 0,
      });
    }
  }

  return {
    id: `deploy-${sha.slice(0, 7)}`,
    version,
    publicVersion,
    releaseDate: dateM ? `${dateM[1]}-${dateM[2]}-${dateM[3]}` : (recorded ? recorded[2].slice(0, 10) : ''),
    recordedAtLabel: recorded ? recorded[1] : '',
    recordedAtIso: recorded ? recorded[2] : '',
    sha,
    shortSha: sha.slice(0, 7),
    ordinal: ordinalM ? Number(ordinalM[1]) : 0,
    runId: marker[3] || '',
    runUrl: pick(/\*\*Phiên GitHub Actions:\*\*\s*(\S+)/),
    trigger: pick(/trigger:\s*`([^`]+)`/),
    actor: pick(/kích hoạt bởi:\s*(.+)$/m),
    status: /✅ SUCCESS/.test(chunk) ? 'SUCCESS' : (/❌ FAILED/.test(chunk) ? 'FAILED' : ''),
    commitCount: scaleM ? Number(scaleM[1]) : commits.length,
    fileCount: scaleM ? Number(scaleM[2]) : files.length,
    additions: scaleM ? Number(scaleM[3]) : 0,
    deletions: scaleM ? Number(scaleM[4]) : 0,
    binaryCount: scaleM && scaleM[5] ? Number(scaleM[5]) : 0,
    authors: authorsRaw ? authorsRaw.split(', ').map((s) => s.trim()).filter(Boolean) : [],
    commits,
    files,
    previousSha: null, // điền ở vòng lặp sau khi đã sắp xếp mới → cũ
  };
}

const internal = entryChunks.map(parseEntry).filter(Boolean);
for (let i = 0; i < internal.length; i++) {
  internal[i].previousSha = internal[i + 1] ? internal[i + 1].sha : null;
}

// --- Public: chỉ feat/fix/perf, bỏ metadata kỹ thuật -----------------------
const USER_TYPES = new Set(['feat', 'fix', 'perf']);
function userLine(c) {
  const rest = cleanRest(c.label);
  const scopeVi = c.scope ? (SCOPE_VI[c.scope.toLowerCase()] || cap(c.scope)) : null;
  const scopeEn = c.scope ? cap(c.scope) : null;
  const typeVi = c.type === 'fix' ? 'Sửa lỗi' : (c.type === 'perf' ? 'Cải thiện hiệu năng' : 'Tính năng mới');
  return {
    vi: scopeVi ? `${scopeVi} — ${rest}` : `${typeVi} — ${rest}`,
    en: scopeEn ? `${scopeEn} — ${rest}` : rest,
    rest,
    scopeVi,
    scopeEn,
  };
}

const publicEntries = [];
for (const e of internal) {
  const userCommits = e.commits.filter((c) => USER_TYPES.has(c.type));
  if (userCommits.length === 0) continue;
  const lines = userCommits.map(userLine);
  const first = lines.find((l, idx) => userCommits[idx].type === 'feat') || lines[0];
  const dedupe = (arr) => [...new Set(arr)];
  publicEntries.push({
    id: `auto-${e.shortSha}`,
    version: e.publicVersion,
    releaseDate: e.releaseDate,
    titleVi: truncate(first.vi),
    titleEn: truncate(first.en),
    changesVi: dedupe(lines.map((l) => l.vi)),
    changesEn: dedupe(lines.map((l) => l.en)),
    sourceSha: e.sha,
    sourceShortSha: e.shortSha,
  });
}

const generatedAt = new Date().toISOString();
const header = `/**
 * TỰ SINH — ĐỪNG SỬA TAY · GENERATED — DO NOT EDIT BY HAND
 * Sinh bởi "scripts/generate-changelog-data.mjs" từ "changelog.md" (deploy log nội bộ).
 * Generated by "scripts/generate-changelog-data.mjs" from "changelog.md" (internal deploy log).
 * Chạy lại: "npm run changelog:data" · Re-run: "npm run changelog:data"
 */
import type { InternalChangelogEntry, PublicChangelogEntry } from '../types/changelog';

export const CHANGELOG_GENERATED_AT = '${generatedAt}';

export const INTERNAL_CHANGELOG_ENTRIES: InternalChangelogEntry[] = ${JSON.stringify(internal, null, 1)};

export const PUBLIC_CHANGELOG_ENTRIES: PublicChangelogEntry[] = ${JSON.stringify(publicEntries, null, 1)};
`;

// Counts live in a SEPARATE tiny module: importing them from the entries
// module above hoists the whole ~480KB array into the main chunk (Rollup
// keeps shared modules whole), defeating the split.
const countsHeader = `/**
 * TỰ SINH — ĐỪNG SỬA TAY · GENERATED — DO NOT EDIT BY HAND
 * Sinh bởi "scripts/generate-changelog-data.mjs" cùng lúc với changelogData.generated.ts.
 * Chạy lại: "npm run changelog:data" · Re-run: "npm run changelog:data"
 */

/** Number of public entries (footer counter without importing the arrays). */
export const PUBLIC_CHANGELOG_COUNT = ${publicEntries.length};

/** Per-entry dedup keys: version + \\u0001 + sourceSha. */
export const PUBLIC_CHANGELOG_KEYS: string[] = ${JSON.stringify(publicEntries.map((e) => e.version + '\\u0001' + (e.sourceSha ?? '')))};
`;
const countsPath = path.join(path.dirname(outPath), 'changelogCounts.generated.ts');

if (dryRun) {
  console.log(`[changelog-data] DRY-RUN: ${internal.length} internal · ${publicEntries.length} public (không ghi ${path.relative(root, outPath)}).`);
  console.log(`[changelog-data] mới nhất: ${internal[0]?.version ?? '(trống)'} · public mới nhất: ${publicEntries[0]?.version ?? '(trống)'}`);
  process.exit(0);
}

mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, header.endsWith('\n') ? header : `${header}\n`);
writeFileSync(countsPath, countsHeader);
console.log(`[changelog-data] đã sinh ${path.relative(root, outPath)}: ${internal.length} mục nội bộ · ${publicEntries.length} mục public · commit ${internal.reduce((n, e) => n + e.commits.length, 0)} · file ${internal.reduce((n, e) => n + e.files.length, 0)} dòng-dữ-liệu.`);
