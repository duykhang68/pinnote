#!/usr/bin/env node
/**
 * publish-internal-techblog.mjs — đăng/ cập nhật một bài Internal Techblog
 * (Admin-only engineering diary) vào D1 `pinnotedb` qua bảng
 * `internal_techblog_posts`, idempotent theo `slug` (upsert).
 *
 * Cách dùng:
 *   node scripts/publish-internal-techblog.mjs --file=content/internal-techblog/0001-....md \
 *     --slug=0001-session-prm143-prompt-tracker \
 *     --title="Nhật kí lập trình: ..." --summary="..." \
 *     --tags="Automation,Hạ tầng" --prompt-id=PRM-144 --commit-sha=<sha40> \
 *     [--terminal-file=log.txt] [--author=you@example.com] [--dry-run]
 *
 * Chế độ mặc định: wrangler d1 execute pinnotedb --remote (cần wrangler đã
 * đăng nhập). Chế độ --api: POST https://shday.app/api/admin/internal-techblog
 * với header x-internal-token lấy từ env INTERNAL_TECHBLOG_TOKEN.
 * Bỏ qua --slug/--title/--summary thì script suy từ file (tên file / H1 /
 * đoạn văn đầu tiên).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback = '') => {
  const hit = args.find((a) => a.startsWith(`${name}=`));
  return hit ? hit.slice(name.length + 1) : fallback;
};
const has = (name) => args.includes(name);

const file = opt('--file');
if (!file) {
  console.error('[techblog] ERROR: thiếu --file=<đường dẫn markdown>.');
  process.exit(1);
}
const contentMd = readFileSync(file, 'utf8');
if (!contentMd.trim()) {
  console.error(`[techblog] ERROR: file ${file} rỗng.`);
  process.exit(1);
}

const slugify = (s) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);

const firstHeading = contentMd.match(/^#\s+(.+)$/m)?.[1]?.trim();
const firstParagraph = contentMd
  .split('\n')
  .map((l) => l.trim())
  .find((l) => l && !l.startsWith('#') && !l.startsWith('```') && !l.startsWith('>') && !l.startsWith('|'));

const slug = (opt('--slug') || slugify(path.basename(file).replace(/\.md$/i, ''))).trim();
const title = (opt('--title') || firstHeading || slug).trim().slice(0, 300);
const summary = (opt('--summary') || firstParagraph || '').trim().slice(0, 1000);
const tags = opt('--tags').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 20);
const promptIdRaw = opt('--prompt-id').trim().toUpperCase();
const promptId = /^[A-Z]{2,}-\d+$/.test(promptIdRaw) ? promptIdRaw : null;
const commitShaRaw = opt('--commit-sha').trim().toLowerCase();
const commitSha = /^[a-f0-9]{7,40}$/.test(commitShaRaw) ? commitShaRaw : null;
const author = (opt('--author') || 'internal-publish-script').trim();
const terminalFile = opt('--terminal-file');
const terminalLogExcerpt = terminalFile ? readFileSync(terminalFile, 'utf8').slice(0, 100_000) : null;

if (!/^[a-z0-9][a-z0-9-_]{1,120}$/.test(slug)) {
  console.error(`[techblog] ERROR: slug không hợp lệ: "${slug}".`);
  process.exit(1);
}

// Kết luận bắt buộc cuối mỗi bài (AGENTS.md): khối link Production / Nội bộ /
// Backend / GitHub. Script tự chèn nếu file nguồn chưa có marker; truyền
// --internal-url / --api-url / --run-url theo bề mặt của từng task.
const FOOTER_MARKER = '<!-- production-links-footer -->';
function buildLinksFooter(body) {
  if (body.includes(FOOTER_MARKER)) return body;
  const lines = [
    `- 🌐 **Production (công khai):** ${opt('--prod-url', 'https://shday.app')}`,
  ];
  const internalUrl = opt('--internal-url');
  if (internalUrl) lines.push(`- 🔒 **Nội bộ (Admin-only):** ${internalUrl}`);
  const apiUrl = opt('--api-url');
  if (apiUrl) lines.push(`- ⚙️ **Backend / API:** ${apiUrl}`);
  const footerLinks = [...lines];
  if (commitSha) {
    let repoPath = 'duykhang68/pinnote';
    try {
      const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
      const m = remote.match(/github\.com[:/]([^/]+)\/([^/.]+)/);
      if (m) repoPath = `${m[1]}/${m[2]}`;
    } catch { /* giữ mặc định pinnote */ }
    footerLinks.push(`- **GitHub commit:** https://github.com/${repoPath}/commit/${commitSha}`);
  }
  const runUrl = opt('--run-url');
  if (runUrl) footerLinks.push(`- **GitHub Actions run:** ${runUrl}`);
  return `${body.trimEnd()}\n\n${FOOTER_MARKER}\n---\n\n## Liên kết Production / Nội bộ — Production / Internal links\n\n${footerLinks.join('\n')}\n`;
}
const finalContentMd = buildLinksFooter(contentMd);

const post = { slug, title, summary, contentMd: finalContentMd, terminalLogExcerpt, tags, promptId, commitSha, author };

if (has('--dry-run')) {
  console.log(JSON.stringify({ ...post, contentMd: `[${finalContentMd.length} chars]` }, null, 2));
  console.log('[techblog] DRY-RUN: không ghi D1.');
  process.exit(0);
}

if (has('--api')) {
  const token = process.env.INTERNAL_TECHBLOG_TOKEN || '';
  if (!token) {
    console.error('[techblog] ERROR: chế độ --api cần env INTERNAL_TECHBLOG_TOKEN.');
    process.exit(1);
  }
  const base = (opt('--api-base') || 'https://shday.app').replace(/\/+$/, '');
  const resp = await fetch(`${base}/api/admin/internal-techblog`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-internal-token': token },
    body: JSON.stringify(post),
  });
  const text = await resp.text();
  console.log(`[techblog] POST ${base}/api/admin/internal-techblog → HTTP ${resp.status}`);
  console.log(text.slice(0, 500));
  if (!resp.ok) process.exit(1);
  process.exit(0);
}

// Chế độ wrangler: upsert trực tiếp D1 pinnotedb --remote.
const sqlEscape = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
const nowIso = new Date().toISOString();
const sql = [
  `INSERT INTO internal_techblog_posts
     (slug, title, summary, content_md, terminal_log_excerpt, tags_json, prompt_id, commit_sha, author, created_at, updated_at)
   VALUES (${sqlEscape(slug)}, ${sqlEscape(title)}, ${sqlEscape(summary)}, ${sqlEscape(finalContentMd)},
     ${sqlEscape(terminalLogExcerpt)}, ${sqlEscape(JSON.stringify(tags))}, ${sqlEscape(promptId)},
     ${sqlEscape(commitSha)}, ${sqlEscape(author)}, ${sqlEscape(nowIso)}, ${sqlEscape(nowIso)})
   ON CONFLICT(slug) DO UPDATE SET
     title = excluded.title, summary = excluded.summary, content_md = excluded.content_md,
     terminal_log_excerpt = excluded.terminal_log_excerpt, tags_json = excluded.tags_json,
     prompt_id = excluded.prompt_id, commit_sha = excluded.commit_sha,
     author = excluded.author, updated_at = excluded.updated_at;`,
  '',
].join('\n');

const tmpDir = mkdtempSync(path.join(tmpdir(), 'internal-techblog-'));
const sqlPath = path.join(tmpDir, 'upsert.sql');
try {
  writeFileSync(sqlPath, sql);
  const out = execFileSync(
    'npx',
    ['wrangler', 'd1', 'execute', 'pinnotedb', '--remote', '--file', sqlPath],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  console.log(out.trim().split('\n').filter((l) => /success|Executed|commands/i.test(l)).join('\n') || '[techblog] wrangler OK');
  console.log(`[techblog] đã upsert bài "${slug}" vào pinnotedb.internal_techblog_posts (prompt=${promptId ?? '-'} commit=${commitSha?.slice(0, 7) ?? '-'}).`);
} catch (err) {
  console.error(`[techblog] ERROR: wrangler thất bại: ${err.stderr?.toString().slice(0, 800) || err.message}`);
  process.exit(1);
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}
