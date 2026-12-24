import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { promptSql } from '../scripts/super-prompt-sync.mjs';
import { superPromptAdminApi } from '../worker/superPromptAdmin.ts';
import { dashboardMetrics, readRow, toRecord } from '../worker/superPromptSync.ts';
import { assess, findLeaks, previewOf, sanitize, structureOf } from '../worker/superPromptSanitizer.ts';

// Mọi tên, mã và khóa trong file này đều bịa ra cho test.
const RULES = [
  { pattern: 'Acme Notes', match_mode: 'loose', placeholder: '<YOUR_PROJECT>' },
  { pattern: 'Tran Van Mau', match_mode: 'loose', placeholder: '<YOUR_NAME>' },
  { pattern: 'mango', match_mode: 'word', placeholder: '<YOUR_ADMIN_ROUTE>' },
];
const SHEET = `1${'AbC9'.repeat(10)}xyz`;
const UUID = '11111111-2222-4333-8444-555555555555';
const PROMPT = `# TASK: Sửa Acme Notes
## 1. YÊU CẦU CHÍNH
- **Mục tiêu:** Sửa trang https://notes.acme.app/admin-zone/users và acme-notes.pages.dev/blog cho AcmeNotes.
- **Phạm vi thư mục:** \`~/Desktop/acme-notes/src\`, /Users/tranvanmau/code, repo github.com/tranvanmau/acme-notes
- **Chi tiết kỹ thuật:**
  1. Bundle \`app.acme.notes.ios\`, commit 5d32eb6a, mã PRM-123, ${UUID}
  2. Đọc https://docs.google.com/spreadsheets/d/${SHEET}/edit#gid=998877 và mã ${SHEET} (\`gid=998877\`)
- **Definition of Done:** build 0 lỗi, giữ \`border-radius: 0px\`.
## 2. BẢO MẬT
- Liên hệ mau.tran@example.org, 0901 234 567. API_KEY=ab12cd34ef56gh78, token ghp_${'a1B2'.repeat(9)}
## 3. ROADMAP
\`\`\`text
┌──────────────────────────────┬───────────┐
│ acme-notes.pages.dev         │ Bước 1    │
│ Acme Notes ──▶ D1            │ Bước 2    │
└──────────────────────────────┴───────────┘
\`\`\``;

test('(a) tên miền, Sheet ID, email, token, tên nội bộ đều thành placeholder', () => {
  const { text, placeholders, secretFound } = sanitize(PROMPT, RULES);
  for (const leak of ['acme', 'tranvanmau', 'mau.tran', '0901', SHEET, '998877', 'ghp_', 'ab12cd34', UUID, '5d32eb6a', 'PRM-123', 'docs.google', 'Desktop']) {
    assert.ok(!text.toLowerCase().includes(leak.toLowerCase()), `còn lộ: ${leak}`);
  }
  for (const name of ['<YOUR_DOMAIN>', '<YOUR_ADMIN_ROUTE>', '<YOUR_SHEET_URL>', '<YOUR_SHEET_ID>', '<YOUR_TAB_ID>', '<YOUR_PROJECT>', '<YOUR_BUNDLE_ID>', '<YOUR_EMAIL>',
    '<YOUR_PHONE>', '<REDACTED_SECRET>', '<YOUR_LOCAL_PATH>', '<YOUR_REPO>', '<YOUR_ID>', '<YOUR_COMMIT>', '<PROMPT_ID>']) {
    assert.ok(placeholders.some((item) => item.name === name && item.count > 0), `thiếu ${name}`);
  }
  assert.equal(secretFound, true);
  assert.deepEqual(findLeaks(text, RULES), []);
});

test('(a) các kiểu khóa và cách viết khác của tên đều bị thay', () => {
  for (const key of [`sk-ant-${'aB3'.repeat(10)}`, `polar_oat_${'x9Y'.repeat(8)}`, `whsec_${'Zz1'.repeat(6)}`, `AIza${'Sy1'.repeat(12)}`, `github_pat_${'a1_'.repeat(9)}`,
    `eyJhbGciOiJI.${'eyJzdWIi'.repeat(2)}.abc_1-2`, 'password: Hunter2024x', '-----BEGIN PRIVATE KEY-----\nMIIabc\n-----END PRIVATE KEY-----']) {
    const out = sanitize(`Dùng ${key} để gọi`, RULES);
    assert.ok(out.text.includes('<REDACTED_SECRET>') && out.secretFound, key.slice(0, 12));
  }
  for (const name of ['Acme Notes', 'AcmeNotes', 'acme-notes', 'ACME_NOTES', 'acmenotes', 'AcmeNotesView']) assert.ok(!/acme/i.test(sanitize(`x ${name} y`, RULES).text), name);
  assert.equal(sanitize('mangosteen và /mango/m13', RULES).text, 'mangosteen và /<YOUR_ADMIN_ROUTE>');
});

test('không thay nhầm công nghệ công khai, tên biến và CSS', () => {
  const keep = 'Dùng https://developer.apple.com/documentation/storekit, `POLAR_ACCESS_TOKEN`, com.apple.developer.healthkit, build.sh, src/index.ts, #00A82D, 0px, 2026-12-25, http://localhost:3000/x';
  assert.equal(sanitize(keep, RULES).text, keep);
});

test('(b) giữ nguyên khung: số dòng, tiêu đề, danh sách, khối code, cạnh khung ASCII', () => {
  const { text } = sanitize(PROMPT, RULES);
  assert.equal(structureOf(text), structureOf(PROMPT));
  for (const part of ['## 1. YÊU CẦU CHÍNH', '**Mục tiêu:**', '**Phạm vi thư mục:**', '**Definition of Done:** build 0 lỗi, giữ `border-radius: 0px`.', '## 2. BẢO MẬT', '## 3. ROADMAP', '```text']) assert.ok(text.includes(part), part);
  const box = text.split('\n').filter((line) => /^[┌│└]/.test(line)).map((line) => [...line].length);
  assert.equal(new Set(box).size, 1, 'cạnh phải của khung phải thẳng');
});

test('(d) bản nghi lộ, có khóa, tên lạ hay quá ngắn đều phải chờ duyệt', async () => {
  const long = 'Viết lại phần kiểm tra dữ liệu đầu vào cho rõ ràng và có test đi kèm. '.repeat(8);
  const rate = (body, secret = false) => assess({ title: 'Tiêu đề', summary: '', body, preview: '' }, secret, RULES);
  assert.deepEqual(rate(long), { risk: 'low', flags: [] });
  assert.equal(rate(`${long} Zk3mQ9xL2vB7nR4tY8wP1sD6`).risk, 'high');
  assert.equal(rate(`${long} khach@congty.vn`).risk, 'high');
  assert.equal(rate(`${long} secret-host.congty.vn`).risk, 'high');
  assert.equal(rate(long, true).risk, 'high');
  assert.equal(rate(`${long} BananaTracker`).risk, 'medium');
  assert.equal(rate(`${long} XYTrustSecurityCopy`).risk, 'medium');
  assert.equal(rate('Ngắn').risk, 'medium');
  for (const publishLow of [true, false]) {
    const risky = await toRecord('general', readRow('general', ['PRM-1', '', 'UI', 'T', '', '', '', `${long} BananaTracker`]), RULES, { publishLow });
    assert.equal(risky.publish_status, 'review_required');
  }
  assert.equal((await toRecord('general', readRow('general', ['PRM-1', '', 'UI', 'T', '', '', '', long]), RULES)).publish_status, 'review_required', 'mặc định vẫn chờ duyệt');
});

test('(c) bản ghi không có trường bản gốc; xem trước ngắn và lấy từ bản đã khử', async () => {
  const record = await toRecord('general', readRow('general', ['PRM-1', '', 'Acme Notes', 'Sửa Acme Notes', '', 'acme-notes.pages.dev', '', PROMPT]), RULES);
  assert.ok(!Object.keys(record).some((key) => /raw/i.test(key)));
  assert.match(record.source_hash, /^[0-9a-f]{64}$/);
  assert.ok(!/acme/i.test(JSON.stringify(record)));
  assert.match(record.preview_text, /^Mục tiêu:/);
  assert.ok(record.preview_text.length <= 280 && record.preview_text.length <= record.sanitized_body.length / 5);
  assert.ok(!/<[A-Z_]*$/.test(previewOf(`${'chữ '.repeat(20)}<YOUR_PROJECT> ${'chữ '.repeat(200)}`)));
  assert.equal(readRow('general', ['PRM-1', '', '', 'Có tiêu đề']), null);
  for (const name of ['0019_super_prompt_rentals', '0020_super_prompt_library']) assert.doesNotMatch(readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), 'utf8'), /raw_body\s+TEXT/i);
});

test('bảng thống kê chỉ lấy số theo nhãn đã biết', () => {
  const metrics = dashboardMetrics([
    ['', 'TỔNG SỐ PROMPT', 'SKILL & GOVERNANCE', 'UI & UX / LAYOUT', 'BÍ MẬT ACME'], ['', '703', '9', '57', '5'],
    ['', 'UI & UX', '57', '33.7%', '8', '49', 'Ghi chú notes.acme.app'], ['', 'Acme Notes', '1', '2%', '3', '4', 'x'],
  ]);
  assert.deepEqual(metrics.slice(0, 3), [{ group: 'summary', key: 'total', value: 703 }, { group: 'summary', key: 'agents', value: 9 }, { group: 'summary', key: 'ui', value: 57 }]);
  assert.equal(metrics.length, 7);
  assert.ok(!/acme/i.test(JSON.stringify(metrics)));
});

// --- D1 thật (SQLite) + API quản trị ---
function setup() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const name of ['0019_super_prompt_rentals', '0020_super_prompt_library', '0022_super_prompt_topics_sync', '0023_super_prompt_sync_runs']) sqlite.exec(readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), 'utf8'));
  sqlite.exec("UPDATE prompt_sources SET locator_hash = 'bi-mat-vi-tri'");
  sqlite.exec("INSERT INTO sanitize_rules (id, kind, pattern, placeholder, updated_at) VALUES ('email', 'builtin', 'email', '<YOUR_EMAIL>', 1)");
  const statement = (sql, values = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
    run: async () => sqlite.prepare(sql).run(...values),
  });
  const db = { prepare: (sql) => statement(sql) };
  const call = async (path, body, origin = 'https://shday.app') => {
    const url = new URL(`https://shday.app/super-prompt-admin/api${path}`);
    const res = await superPromptAdminApi(new Request(url, body === undefined ? {} : { method: 'POST', headers: { origin }, body: JSON.stringify(body) }), { PINNOTE_DB: db }, url);
    const text = await res.text();
    return { status: res.status, text, data: JSON.parse(text) };
  };
  const long = 'Viết lại phần kiểm tra dữ liệu đầu vào cho rõ ràng và có test đi kèm. '.repeat(8);
  const save = async (key, body, options) => {
    const record = await toRecord('general', readRow('general', ['PRM-1', key, 'UI', `Bài ${key}`, '', '', '', body]), RULES, options);
    sqlite.exec(promptSql(record, 100));
    return record.id;
  };
  const status = (id) => ({ ...sqlite.prepare('SELECT publish_status AS s, risk_level AS r FROM prompts WHERE id = ?').get(id) });
  return { sqlite, call, save, status, long };
}

test('D1 từ chối đăng bản rủi ro khi chưa có người duyệt', async () => {
  const { sqlite, save, long } = setup();
  const id = await save('x', `${long} BananaTracker`);
  assert.throws(() => sqlite.prepare("UPDATE prompts SET publish_status = 'approved' WHERE id = ?").run(id), /CHECK/);
});

test('duyệt, chặn; đồng bộ lại giữ quyết định, nội dung đổi thì chờ duyệt lại', async () => {
  const { call, save, status, long } = setup();
  const a = await save('a', `${long} BananaTracker`);
  const b = await save('b', `${long} thêm`);
  assert.equal((await call('/prompts')).data.prompts.map((row) => row.status).sort().join(), 'draft,review_required');
  assert.equal((await call(`/prompts/${a}/review`, { action: 'approve' })).status, 200);
  assert.equal((await call(`/prompts/${b}/review`, { action: 'block' })).status, 200);
  await save('a', `${long} BananaTracker`); await save('b', `${long} thêm`, { publishLow: true });
  assert.equal(status(a).s, 'approved');
  assert.equal(status(b).s, 'blocked');
  await save('a', `${long} BananaTracker đổi nội dung`);
  assert.equal(status(a).s, 'review_required');
  assert.equal((await call(`/prompts/${a}/review`, { action: 'approve' }, 'https://evil.com')).status, 403);
  assert.equal((await call(`/prompts/${a}/review`, { action: 'xoa' })).status, 400);
});

test('thêm luật thì bài đã đăng có cụm đó bị gỡ ngay, duyệt lại sẽ được che', async () => {
  const { sqlite, call, save, status, long } = setup();
  const id = await save('a', `${long} dự án Chuối Vàng`);
  const other = await save('b', `${long} bài khác`);
  assert.equal((await call('/prompts/approve-low', {})).status, 400);
  assert.equal((await call('/prompts/approve-low', { ids: [id, other] })).data.approved, 2);
  const saved = await call('/rules', { pattern: 'Chuối Vàng', mode: 'loose', placeholder: '<YOUR_PROJECT>' });
  assert.equal(saved.data.held, 1);
  assert.deepEqual(status(id), { s: 'review_required', r: 'high' });
  assert.equal(status(other).s, 'approved');
  assert.equal((await call('/prompts/approve-low', { ids: [id, other] })).data.approved, 0);
  assert.equal((await call(`/prompts/${id}/review`, { action: 'approve' })).status, 200);
  assert.match(sqlite.prepare('SELECT sanitized_body AS b FROM prompts WHERE id = ?').get(id).b, /dự án <YOUR_PROJECT>$/);
  for (const bad of [{ pattern: 'ab', placeholder: '<YOUR_X>' }, { pattern: 'hop le', placeholder: 'x' }, { pattern: '<script>', placeholder: '<YOUR_PROJECT>' }]) assert.equal((await call('/rules', bad)).status, 400);
  assert.equal((await call('/rules', { id: 'email', pattern: 'email', placeholder: '<YOUR_EMAIL>', enabled: false })).status, 403);
});

test('bản còn dấu hiệu lộ thì người duyệt cũng không đăng được; API không trả vị trí Sheet', async () => {
  const { call, save, sqlite, long } = setup();
  const id = await save('a', long);
  sqlite.prepare('UPDATE prompts SET sanitized_body = ? WHERE id = ?').run(`${long} Zk3mQ9xL2vB7nR4tY8wP1sD6`, id);
  const res = await call(`/prompts/${id}/review`, { action: 'approve' });
  assert.equal(res.status, 409);
  assert.deepEqual(res.data.flags, ['secret']);
  for (const path of ['/overview', '/prompts', `/prompts/${id}`, '/rules']) assert.ok(!/bi-mat-vi-tri|locator|raw_body|source_hash/.test((await call(path)).text), path);
});
