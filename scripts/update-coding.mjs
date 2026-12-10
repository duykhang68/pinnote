#!/usr/bin/env node
/**
 * update-coding.mjs — tự động ghi nội dung task vừa code vào coding.md.
 *
 * Quy tắc thường trực (AGENTS.md): sau mỗi task code xong, trước khi commit,
 * agent chạy `npm run coding:update` (hoặc script này trực tiếp) để thêm
 * MỘT mục mới nhất vào coding.md ngay dưới marker <!-- CODING-TASKS:START -->.
 *
 * Idempotency: mỗi mục mang marker
 *   <!-- coding-task id=<slug>-<YYYYMMDD-HHmmss>-<shortSha|worktree> -->
 * Chạy lại với cùng --id thì thay thế mục cũ (không nhân bản). Không có --id
 * thì id được sinh từ thời điểm VN + short SHA của HEAD (hoặc "worktree"
 * khi còn thay đổi chưa commit).
 *
 * Nội dung mục: tóm tắt task (VI trước, EN sau), bảng file thay đổi kèm
 * +/- dòng (binary liệt kê tên), và diff nguyên văn của task đó trong
 * khối code fence đủ dài để không vỡ bởi fence lồng bên trong.
 * Kiểm tra cổng song ngữ/CI (tsc + build) thuộc trách nhiệm của agent
 * TRƯỚC khi chạy script này — script không tự commit/push.
 *
 * Dùng:
 *   node scripts/update-coding.mjs --title-vi="..." --title-en="..." \
 *     --summary-vi="..." --summary-en="..." [--id=<slug>]
 *   node scripts/update-coding.mjs --dry-run ...   # xem trước, không ghi
 *   npm run coding:update -- --title-vi=... --title-en=...
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`${name}=`));
  return hit ? hit.slice(name.length + 1) : fallback;
};
const has = (name) => args.includes(name);

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = opt('--root', process.env.CODING_ROOT || path.resolve(scriptDir, '..'));
const codingPath = path.join(root, 'coding.md');
const dryRun = has('--dry-run');
const TZ = 'Asia/Ho_Chi_Minh';

function fail(msg) {
  console.error(`[coding] ERROR: ${msg}`);
  process.exit(1);
}
function tryGit(...gitArgs) {
  try {
    return execFileSync('git', gitArgs, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}
function execGit(...gitArgs) {
  return execFileSync('git', gitArgs, { cwd: root, encoding: 'utf8' });
}

/** Tách Date thành YYYY/MM/DD/HH/mm/ss theo múi giờ Việt Nam (GMT+7). */
function vnParts(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t).value;
  return { y: get('year'), mo: get('month'), d: get('day'), h: get('hour'), mi: get('minute'), s: get('second') };
}
const slugify = (s) =>
  s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'task';

const titleVi = opt('--title-vi', '').trim();
const titleEn = opt('--title-en', '').trim();
const summaryVi = opt('--summary-vi', '').trim();
const summaryEn = opt('--summary-en', '').trim();
if (!titleVi && !titleEn) fail('thiếu --title-vi / --title-en mô tả task vừa code.');

const now = new Date();
const np = vnParts(now);
const whenVn = `${np.y}-${np.mo}-${np.d} ${np.h}:${np.mi}:${np.s} GMT+7`;
const headSha = tryGit('rev-parse', 'HEAD');
const shortSha = headSha ? headSha.slice(0, 7) : 'worktree';
const stamp = `${np.y}${np.mo}${np.d}-${np.h}${np.mi}${np.s}`;
const taskId = opt('--id', `${slugify(titleVi || titleEn)}-${stamp}-${shortSha}`);

if (!existsSync(codingPath)) fail(`không tìm thấy ${path.relative(root, codingPath)} ở gốc repo.`);
const existing = readFileSync(codingPath, 'utf8');
if (!existing.includes('<!-- CODING-TASKS:START -->')) {
  fail('coding.md thiếu marker <!-- CODING-TASKS:START --> — chèn marker một lần dưới header "## Nội dung file nguyên văn…" rồi chạy lại.');
}

// --- Phạm vi thay đổi của task ---------------------------------------------
const statusPorcelain = tryGit('status', '--porcelain');
const dirty = statusPorcelain.length > 0;
let diffText = '';
let fileRows = [];
if (dirty) {
  // Task chưa commit: diff working tree (kèm file chưa tracked mới qua diff --no-index bỏ qua — chỉ liệt kê tên).
  diffText = tryGit('diff', 'HEAD', '--', '.');
  const numstat = tryGit('diff', '--numstat', 'HEAD');
  const nameStatus = tryGit('diff', '--name-status', 'HEAD');
  const statusByPath = new Map();
  for (const line of nameStatus.split('\n').filter(Boolean)) {
    const [st, ...rest] = line.split('\t');
    statusByPath.set(rest.join('\t'), st);
  }
  fileRows = numstat.split('\n').filter(Boolean).map((line) => {
    const [adds, dels, ...rest] = line.split('\t');
    const file = rest.join('\t');
    return { file, status: statusByPath.get(file) || 'M', adds: adds === '-' ? null : Number(adds), dels: dels === '-' ? null : Number(dels) };
  });
  const untracked = statusPorcelain
    .split('\n')
    .filter((l) => l.startsWith('??'))
    .map((l) => l.slice(3).trim())
    .filter(Boolean);
  for (const f of untracked) fileRows.push({ file: f, status: 'A?', adds: null, dels: null });
} else if (headSha) {
  diffText = tryGit('show', '--format=', headSha);
  const numstat = tryGit('show', '--numstat', '--format=', headSha);
  const nameStatus = tryGit('show', '--name-status', '--format=', headSha);
  const statusByPath = new Map();
  for (const line of nameStatus.split('\n').filter(Boolean)) {
    const [st, ...rest] = line.split('\t');
    statusByPath.set(rest.join('\t'), st);
  }
  fileRows = numstat.split('\n').filter(Boolean).map((line) => {
    const [adds, dels, ...rest] = line.split('\t');
    const file = rest.join('\t');
    return { file, status: statusByPath.get(file) || 'M', adds: adds === '-' ? null : Number(adds), dels: dels === '-' ? null : Number(dels) };
  });
}
const totalAdds = fileRows.reduce((n, r) => n + (r.adds || 0), 0);
const totalDels = fileRows.reduce((n, r) => n + (r.dels || 0), 0);

const longestFenceRun = Math.max(0, ...(diffText.match(/`+/g) || []).map((m) => m.length));
const fence = '`'.repeat(Math.max(3, longestFenceRun + 1));

const entryLines = [
  `## [${taskId}] ${titleVi || titleEn}`,
  `<!-- coding-task id=${taskId} -->`,
  '',
  `- **Thời điểm ghi nhận:** ${whenVn} (${now.toISOString()})`,
  `- **HEAD lúc ghi:** \`${headSha || '(chưa xác định)'}\`${dirty ? ' · thay đổi đang ở working tree (chưa commit — diff của task này)' : ' · diff của commit HEAD'}`,
  `- **Quy mô task:** ${fileRows.length} file · +${totalAdds} / −${totalDels} dòng`,
  '',
  '### Tóm tắt task / Task summary',
  '',
  ...(titleEn && titleEn !== titleVi ? [`- **EN:** ${titleEn}`] : []),
  ...(summaryVi ? [`- **VI:** ${summaryVi}`] : []),
  ...(summaryEn ? [`- **EN:** ${summaryEn}`] : []),
  '',
  '### File thay đổi',
  '',
  '| Trạng thái | File | + | − |',
  '|---|---|---:|---:|',
  ...fileRows.map((r) => `| ${r.status} | \`${r.file}\` | ${r.adds ?? 'binary'} | ${r.dels ?? 'binary'} |`),
  '',
  '### Nội dung code nguyên văn của task',
  '',
  `${fence}diff`,
  diffText || '(không có diff — file nhị phân hoặc task rỗng)',
  fence,
  '',
];
const entry = entryLines.join('\n');

// --- Chèn/thay thế tại marker (idempotent theo --id) -------------------------
const markerStart = '<!-- CODING-TASKS:START -->';
const insertAt = existing.indexOf(markerStart) + markerStart.length;
const rest = existing.slice(insertAt);
const existingEntryRe = new RegExp(`\\n## \\[[^\\]]*\\][\\s\\S]*?<!-- coding-task id=${taskId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} -->[\\s\\S]*?(?=\\n## \\[|<!-- CODING-TASKS:END -->|$)`);
let updated;
if (existingEntryRe.test(`\n${rest}`)) {
  updated = existing.replace(new RegExp(`\\n## \\[[^\\]]*\\][\\s\\S]*?<!-- coding-task id=${taskId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} -->[\\s\\S]*?(?=\\n## \\[|<!-- CODING-TASKS:END -->)`), '');
  const at = updated.indexOf(markerStart) + markerStart.length;
  updated = `${updated.slice(0, at)}\n${entry}${updated.slice(at).replace(/^\n+/, '\n')}`;
} else {
  updated = `${existing.slice(0, insertAt)}\n${entry}${rest.replace(/^\n+/, '\n')}`;
}

if (dryRun) {
  console.log(entry);
  console.log(`[coding] DRY-RUN: sẽ ghi mục ${taskId} vào coding.md — không sửa file nào.`);
  process.exit(0);
}
writeFileSync(codingPath, updated.endsWith('\n') ? updated : `${updated}\n`);
console.log(`[coding] đã ghi mục ${taskId} vào coding.md (${fileRows.length} file, +${totalAdds}/−${totalDels}${dirty ? ', working-tree diff' : ''}).`);
