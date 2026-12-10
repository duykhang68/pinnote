#!/usr/bin/env node
/**
 * update-changelog.mjs — ghi nhận MỖI phiên deploy thành công vào changelog.md.
 *
 * Nguồn sự thật: <root>/changelog.md — deploy-log kỹ thuật NỘI BỘ, chỉ nằm ở
 * repo gốc (KHÔNG copy ra public/ nữa). Hai mặt hiển thị sinh từ file này bằng
 * scripts/generate-changelog-data.mjs: public /changelog (chỉ feat/fix/perf)
 * và internal /admin/internal-changelog trong Admin Zone (toàn bộ, để rollback).
 *
 * CÔNG THỨC PHIÊN BẢN (khi không có --version / CHANGELOG_VERSION thủ công):
 *   v<YYYY>.<MM>.<DD>.<N>+<ordinal>.<shortSha>          (CalVer + build metadata)
 *   - YYYY.MM.DD : ngày deploy theo Asia/Ho_Chi_Minh (GMT+7).
 *   - N          : 1 + số mục đã ghi trong cùng ngày đó trong changelog.md
 *                  (đếm các heading `## [vYYYY.MM.DD.<k>+...`), tối thiểu 1.
 *   - ordinal    : `git rev-list --count <commit>` — số thứ tự tuyệt đối của
 *                  commit trong lịch sử, đơn điệu theo thời gian.
 *   - shortSha   : 7 ký tự đầu của commit được deploy (SHA đầy đủ nằm ở marker).
 *   Tính đơn điệu: (ngày, N) tăng nghiêm ngặt theo thời gian nên chuỗi phiên bản
 *   tăng nghiêm ngặt; redeploy cùng một commit vẫn nhận N mới nhưng giữ nguyên
 *   `+<ordinal>.<shortSha>` để chứng minh dùng lại đúng mã nguồn đó.
 *   Có --version/CHANGELOG_VERSION hợp lệ thì dùng nguyên văn (người quản lý tự
 *   đặt), không tự sinh.
 *
 * Idempotency: mỗi mục có marker HTML `<!-- deploy-entry sha=... version=... run=... -->`.
 * Chạy lại cùng (commit + run id) không tạo mục trùng; chạy local (không có run id)
 * thì trùng theo commit. Mục mới nhất luôn nằm ngay dưới <!-- ENTRIES:START -->.
 *
 * Dùng trong CI: workflow "Deploy to Cloudflare Pages" gọi script này SAU bước
 * deploy thành công (env GITHUB_SHA/GITHUB_RUN_ID/... có sẵn); script tự gọi
 * generate-changelog-data.mjs để sinh dữ liệu public /changelog + internal
 * /admin/internal-changelog, rồi workflow commit ngược changelog.md + file
 * đã sinh với đuôi "[skip ci]" để không kích hoạt vòng deploy mới.
 *
 * Chạy tay: `npm run changelog` (sau khi một phiên deploy đã thành công),
 *   node scripts/update-changelog.mjs --dry-run        # xem trước, không ghi file
 *   node scripts/update-changelog.mjs --version=v3.0.0 # đặt phiên bản thủ công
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
const root = opt('--root', process.env.CHANGELOG_ROOT || path.resolve(scriptDir, '..'));
const dryRun = has('--dry-run');
const allowFailed = has('--allow-failed');
const status = (opt('--status', process.env.CHANGELOG_STATUS || 'SUCCESS')).toUpperCase();
const changelogPath = path.join(root, 'changelog.md');
// Nội bộ: changelog.md KHÔNG còn được copy ra public/ (tránh lộ /changelog.md).
// Internal only: changelog.md is no longer copied to public/ (no exposed /changelog.md).
const TZ = 'Asia/Ho_Chi_Minh';

function fail(msg) {
  console.error(`[changelog] ERROR: ${msg}`);
  process.exit(1);
}
function git(...gitArgs) {
  return execFileSync('git', gitArgs, { cwd: root, encoding: 'utf8' }).trim();
}
function tryGit(...gitArgs) {
  try {
    return execFileSync('git', gitArgs, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch { return ''; }
}

/** Tách Date thành YYYY/MM/DD/HH/mm/ss theo múi giờ Việt Nam. */
function vnParts(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t).value;
  return { y: get('year'), mo: get('month'), d: get('day'), h: get('hour'), mi: get('minute'), s: get('second') };
}
const pad2 = (n) => String(n).padStart(2, '0');

function bootstrapHeader() {
  return `# PinNote — Deploy Changelog (NỘI BỘ · INTERNAL)

> Deploy-log kỹ thuật nội bộ: mỗi mục là MỘT phiên deploy thành công lên production.
> File này KHÔNG được phục vụ public (/changelog.md đã gỡ); nó sinh dữ liệu cho
> public /changelog (chỉ tính năng) và Admin Zone /admin/internal-changelog
> (toàn bộ để rollback) qua scripts/generate-changelog-data.mjs.
> Đừng sửa tay các mục do hệ thống sinh.
>
> **Tự động:** GitHub Actions gọi \`scripts/update-changelog.mjs\` sau mỗi phiên
> deploy thành công rồi commit ngược file này + dữ liệu đã sinh ([skip ci]).
> **Chạy tay:** \`npm run changelog\` · \`node scripts/update-changelog.mjs --dry-run\`
>
> **Công thức phiên bản tự sinh:** \`v<YYYY>.<MM>.<DD>.<N>+<ordinal>.<shortSha>\`
> — ngày deploy (GMT+7), N = số thứ tự phiên trong ngày, ordinal = tổng số
> commit tính tới commit được deploy, shortSha = 7 ký tự đầu của SHA.
> Đặt tay bằng \`--version=vX.Y.Z\` hoặc biến môi trường \`CHANGELOG_VERSION\`.
> Chi tiết thuật toán: đầu file \`scripts/update-changelog.mjs\`.

<!-- ENTRIES:START -->
<!-- ENTRIES:END -->
`;
}

// --- Bối cảnh deploy -------------------------------------------------------
if (status !== 'SUCCESS' && status !== 'FAILED') fail(`--status không hợp lệ: "${status}" (chỉ SUCCESS/FAILED)`);
if (status === 'FAILED' && !allowFailed) fail('changelog chỉ ghi phiên deploy THÀNH CÔNG — thêm --allow-failed nếu cố ý ghi phiên thất bại.');

const headSha = (process.env.GITHUB_SHA || tryGit('rev-parse', 'HEAD') || '').toLowerCase();
if (!/^[0-9a-f]{40}$/.test(headSha)) fail(`không xác định được commit SHA (nhận được "${headSha}"). Đang ở trong git repo chưa?`);
const shortSha = headSha.slice(0, 7);
const ordinal = Number(tryGit('rev-list', '--count', headSha) || 0);
const runId = process.env.GITHUB_RUN_ID || '';
const runAttempt = process.env.GITHUB_RUN_ATTEMPT || '';
const runUrl =
  process.env.DEPLOY_RUN_URL ||
  (runId && process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${runId}`
    : 'local (chạy tay sau phiên deploy thành công, không có run URL)');
const trigger = process.env.GITHUB_EVENT_NAME || 'local (npm run changelog)';
const actor = process.env.GITHUB_TRIGGERING_ACTOR || '';
const deployUrl = process.env.DEPLOY_URL || 'https://shday.app/';

// --- Đọc changelog hiện tại + chống trùng ---------------------------------
const existing = existsSync(changelogPath) ? readFileSync(changelogPath, 'utf8') : bootstrapHeader();
if (!existing.includes('<!-- ENTRIES:START -->')) fail('changelog.md thiếu marker <!-- ENTRIES:START --> — hãy khôi phục header gốc trước khi sinh mục mới.');

const markerRe = /<!-- deploy-entry sha=([0-9a-f]{40}) version=(\S+) run=(\S*) -->/g;
const markers = [...existing.matchAll(markerRe)].map((m) => ({ sha: m[1], version: m[2], run: m[3] }));
const already = markers.find((m) => m.sha === headSha && (runId ? m.run === runId : true));
if (already) {
  console.log(`[changelog] commit ${shortSha} (run=${runId || 'local'}) đã có mục ${already.version} — không tạo trùng.`);
  if (!dryRun) {
    writeFileSync(changelogPath, existing.endsWith('\n') ? existing : `${existing}\n`);
    regenerateChangelogData();
  }
  process.exit(0);
}

/** Sinh lại dữ liệu public + internal từ changelog.md (trừ khi --no-generate-data). */
function regenerateChangelogData() {
  if (has('--no-generate-data')) return;
  const genScript = path.join(scriptDir, 'generate-changelog-data.mjs');
  execFileSync(process.execPath, [genScript, `--root=${root}`], { cwd: root, stdio: 'inherit' });
}

// --- Commit thuộc phiên này ------------------------------------------------
const lastSha = markers[0]?.sha && markers[0].sha !== headSha ? markers[0].sha : '';
let lastIsAncestor = false;
if (lastSha) {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', lastSha, headSha], { cwd: root, stdio: 'ignore' });
    lastIsAncestor = true;
  } catch { lastIsAncestor = false; }
}
const range = lastIsAncestor ? `${lastSha}..${headSha}` : '';
// Khi không có "phiên trước" (redeploy cùng commit / mục đầu tiên): chỉ chính
// commit HEAD, KHÔNG dùng `git log <sha>` trần vì nó đi hết tổ tiên.
const headParent = tryGit('rev-parse', `${headSha}^`);
const logSpec = range || (headParent ? `${headSha}^..${headSha}` : headSha);

const RECORD_SEP = '\x1e';
const FIELD_SEP = '\x1f';
const rawLog = git('log', '--reverse', '--format=%H%x1f%h%x1f%an%x1f%ae%x1f%aI%x1f%s%x1f%b%x1e', logSpec);
const commits = rawLog.split(RECORD_SEP).map((r) => r.trim()).filter(Boolean).map((r) => {
  const [hash, short, author, email, dateIso, subject, ...bodyParts] = r.split(FIELD_SEP);
  return { hash, short, author, email, dateIso, subject: subject || '', body: bodyParts.join(FIELD_SEP).trim() };
});

// --- Thống kê file thay đổi (net diff của cả phiên) ------------------------
const diffBase = lastIsAncestor ? lastSha : (tryGit('rev-parse', `${headSha}^`) || '');
const numstatRaw = diffBase ? tryGit('diff', '--numstat', diffBase, headSha) : tryGit('show', '--numstat', '--format=', headSha);
const nameStatusRaw = diffBase ? tryGit('diff', '--name-status', diffBase, headSha) : tryGit('show', '--name-status', '--format=', headSha);
const statusByPath = new Map();
for (const line of nameStatusRaw.split('\n').filter(Boolean)) {
  const [st, ...rest] = line.split('\t');
  statusByPath.set(rest.join('\t'), st);
}
const fileRows = numstatRaw.split('\n').filter(Boolean).map((line) => {
  const [adds, dels, ...rest] = line.split('\t');
  const file = rest.join('\t');
  return { file, status: statusByPath.get(file) || 'M', adds: adds === '-' ? null : Number(adds), dels: dels === '-' ? null : Number(dels) };
});
const totalAdds = fileRows.reduce((n, r) => n + (r.adds || 0), 0);
const totalDels = fileRows.reduce((n, r) => n + (r.dels || 0), 0);
const binaryCount = fileRows.filter((r) => r.adds === null).length;

// --- Phiên bản: thủ công nếu có, không thì tự sinh theo CalVer ------------
const dateOverride = opt('--date', '');
let version;
const manualVersion = opt('--version', process.env.CHANGELOG_VERSION || '').trim();
if (manualVersion) {
  version = manualVersion.startsWith('v') ? manualVersion : `v${manualVersion}`;
  if (!/^v\d+\.\d+\.\d+(\.\d+)?(\+[0-9A-Za-z.-]+)?$/.test(version)) fail(`--version không hợp lệ: "${manualVersion}" (mẫu: v2026.12.10.6+8.abc1234 hoặc v3.0.0)`);
  if (existing.includes(`## [${version}]`)) fail(`phiên bản ${version} đã tồn tại trong changelog.md.`);
} else {
  let y, mo, d;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateOverride)) {
    [y, mo, d] = dateOverride.split('-');
  } else {
    const p = vnParts(new Date());
    [y, mo, d] = [p.y, p.mo, p.d];
  }
  const datePrefix = `${y}.${mo}.${d}`;
  const sameDayCount = [...existing.matchAll(new RegExp(`^## \\[v${datePrefix.replaceAll('.', '\\.')}\\.(\\d+)\\+`, 'gm'))].length;
  version = `v${datePrefix}.${sameDayCount + 1}+${ordinal}.${shortSha}`;
}

// --- Dựng mục changelog -----------------------------------------------------
const now = new Date();
const np = vnParts(now);
const whenVn = `${np.y}-${np.mo}-${np.d} ${np.h}:${np.mi}:${np.s} GMT+7`;
const GROUP_ORDER = ['feat', 'fix', 'perf', 'refactor', 'docs', 'style', 'test', 'chore', 'build', 'ci', 'revert'];
const groups = new Map();
for (const c of commits) {
  const m = c.subject.match(/^\s*([\w-]+)(?:\(([^)]+)\))?!?:\s*(.*)$/);
  const type = m ? m[1] : 'other';
  const scope = m?.[2] ? `(${m[2]}) ` : '';
  const label = m ? `${scope}${m[3]}` : c.subject;
  if (!groups.has(type)) groups.set(type, []);
  groups.get(type).push({ c, label });
}
const orderedTypes = [
  ...GROUP_ORDER.filter((t) => groups.has(t)),
  ...[...groups.keys()].filter((t) => !GROUP_ORDER.includes(t)),
];

function fileTable(rows) {
  const MAX = 60;
  if (rows.length <= MAX) {
    return [
      '| Trạng thái | File | + | − |',
      '|---|---|---:|---:|',
      ...rows.map((r) => `| ${r.status} | \`${r.file}\` | ${r.adds ?? 'binary'} | ${r.dels ?? 'binary'} |`),
    ].join('\n');
  }
  const byDir = new Map();
  for (const r of rows) {
    const dir = r.file.includes('/') ? r.file.split('/')[0] : '(gốc repo)';
    const cur = byDir.get(dir) || { files: 0, adds: 0, dels: 0, binary: 0 };
    cur.files += 1;
    if (r.adds === null) cur.binary += 1; else { cur.adds += r.adds; cur.dels += r.dels; }
    byDir.set(dir, cur);
  }
  return [
    `Phiên có ${rows.length} file thay đổi (> ${MAX}) — tổng hợp theo thư mục gốc; danh sách đầy đủ nằm trong từng commit.`,
    '',
    '| Thư mục | Số file | + | − | Binary |',
    '|---|---:|---:|---:|---:|',
    ...[...byDir.entries()].sort((a, b) => b[1].files - a[1].files)
      .map(([dir, v]) => `| \`${dir}\` | ${v.files} | ${v.adds} | ${v.dels} | ${v.binary || ''} |`),
  ].join('\n');
}

const entryLines = [
  `## [${version}] — ${commits.length === 1 ? commits[0].subject : `${commits.length} commits lên production`}`,
  `<!-- deploy-entry sha=${headSha} version=${version} run=${runId} -->`,
  '',
  `- **Trạng thái:** ${status === 'SUCCESS' ? '✅ SUCCESS — deploy thành công' : '❌ FAILED'}`,
  `- **Thời điểm ghi nhận:** ${whenVn} (${now.toISOString()})`,
  `- **Commit deploy:** \`${headSha}\` (ordinal ${ordinal})`,
  `- **Phiên GitHub Actions:** ${runUrl}${runAttempt ? ` — attempt ${runAttempt}` : ''}${trigger ? ` · trigger: \`${trigger}\`` : ''}${actor ? ` · kích hoạt bởi: ${actor}` : ''}`,
  `- **Production:** ${deployUrl} (GitHub Pages, custom domain \`pinnote.shday.app\`)`,
  `- **Quy mô phiên:** ${commits.length} commit · ${fileRows.length} file thay đổi · +${totalAdds} / −${totalDels} dòng${binaryCount ? ` · ${binaryCount} binary` : ''}`,
  `- **Tác giả commit:** ${[...new Set(commits.map((c) => c.author))].join(', ')}`,
  '',
  '### Commit trong phiên',
  '',
  ...orderedTypes.flatMap((t) => [
    `**${t}**`,
    '',
    ...groups.get(t).map(({ c, label }) => `- \`${c.short}\` ${label}`),
    '',
  ]),
  ...commits.filter((c) => c.body).map((c) => `Chi tiết từ body commit \`${c.short}\`:\n\n${c.body.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => `- ${l}`).join('\n')}\n`),
  '### File thay đổi',
  '',
  fileTable(fileRows),
  '',
];

const entry = entryLines.join('\n');
if (dryRun) {
  console.log(entry);
  console.log(`[changelog] DRY-RUN: sẽ ghi phiên bản ${version} — không sửa file nào.`);
  process.exit(0);
}

const insertAt = existing.indexOf('<!-- ENTRIES:START -->') + '<!-- ENTRIES:START -->'.length;
const updated = `${existing.slice(0, insertAt)}\n${entry}${existing.slice(insertAt).replace(/^\n+/, '\n')}`;
writeFileSync(changelogPath, updated.endsWith('\n') ? updated : `${updated}\n`);
regenerateChangelogData();
console.log(`[changelog] đã ghi ${version} vào changelog.md (nội bộ) + sinh dữ liệu public/internal (${commits.length} commit, ${fileRows.length} file, +${totalAdds}/−${totalDels}).`);
