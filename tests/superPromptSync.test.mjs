import assert from 'node:assert/strict';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import vm from 'node:vm';
import { superPromptAdminApi } from '../worker/superPromptAdmin.ts';
import { SYNC_PATH, superPromptSync, topicOf, topicSlugOf } from '../worker/superPromptSync.ts';

// Mọi tên và khóa đều bịa ra cho test. Apps Script thật (gas/super-prompt-sync.gs) chạy trong vm.
const IOS_SECRET = randomBytes(16).toString('hex');
const SECRET = randomBytes(16).toString('hex');
const SHEETS = { ios: { spreadsheetId: 'A'.repeat(30), gid: 7 }, general: { spreadsheetId: 'B'.repeat(30), gid: 0 }, dashboard: { spreadsheetId: 'B'.repeat(30), gid: 9 } };
const LONG = 'Viết lại phần kiểm tra dữ liệu đầu vào cho rõ ràng và có test đi kèm. '.repeat(8);
const GAS = readFileSync(new URL('../gas/super-prompt-sync.gs', import.meta.url), 'utf8');
const prompt = (n, category, title, body, status = 'mới') => [`PRM-${n}`, '2026-12-25', category, title, '/route', 'tóm tắt', status, body, 'done'];

function setup(t, env = {}) {
  let clock = 1_800_000_000_000;
  t.mock.method(Date, 'now', () => clock);
  const logs = [];
  t.mock.method(console, 'error', (...args) => logs.push(args.join(' ')));
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const name of ['0019_super_prompt_rentals', '0020_super_prompt_library', '0021_super_prompt_admin_sso', '0022_super_prompt_topics_sync', '0023_super_prompt_sync_runs']) sqlite.exec(readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), 'utf8'));
  sqlite.exec("INSERT INTO sanitize_rules (id, kind, pattern, placeholder, updated_at) VALUES ('lit-1', 'literal', 'Acme Notes', '<YOUR_PROJECT>', 1)");
  const statement = (sql, values = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
    run: async () => sqlite.prepare(sql).run(...values),
  });
  const full = { PINNOTE_DB: { prepare: (sql) => statement(sql) }, SHIPKIT_SECRET_TOKEN: IOS_SECRET, PRM_SECRET_TOKEN: SECRET, SUPER_PROMPT_SHEETS: JSON.stringify(SHEETS), GOOGLE_SHEETS_SA_JSON: '{}', sheetsToken: async () => 'tok', ...env };
  const post = async (payload, { ts = String(++clock), secret = SECRET, sign = (text) => createHmac('sha256', secret).update(text).digest('hex'), body = JSON.stringify(payload), headers } = {}) => {
    const res = await superPromptSync(new Request(`https://shday.app${SYNC_PATH}`, { method: 'POST', body, headers: headers ?? { 'x-sp-timestamp': ts, 'x-sp-signature': sign(`sync.${ts}.${body}`) } }), full);
    const text = await res.text();
    return { status: res.status, text, data: JSON.parse(text) };
  };
  const admin = async (path, body) => {
    const url = new URL(`https://shday.app/super-prompt-admin/api${path}`);
    const res = await superPromptAdminApi(new Request(url, body === undefined ? {} : { method: 'POST', headers: { origin: url.origin }, body: JSON.stringify(body) }), full, url);
    const text = await res.text();
    return { status: res.status, text, data: JSON.parse(text) };
  };
  const count = () => sqlite.prepare('SELECT COUNT(*) AS n FROM prompts').get().n;
  const source = (id = 'general') => ({ ...sqlite.prepare('SELECT * FROM prompt_sources WHERE id = ?').get(id) });
  return { sqlite, env: full, post, admin, count, source, logs, tick: (ms) => { clock += ms; } };
}

/**
 * Chạy Apps Script thật với dịch vụ Google giả. UrlFetchApp đồng bộ, Worker bất đồng bộ,
 * nên các yêu cầu được gom lại rồi phát lại: chạy script tới khi mọi phản hồi đã có.
 */
async function runScript(world, sheets, call) {
  const ios = await runProject(world, sheets, call, IOS_SECRET, { ios: { spreadsheetId: 'A', gid: 7 } });
  const main = await runProject(world, sheets, call, SECRET, { all_code: { spreadsheetId: 'B', gid: 0 }, smart_dashboard: { spreadsheetId: 'B', gid: 9 } });
  return { result: ios.result && main.result, requests: [...ios.requests, ...main.requests] };
}
async function runProject(world, sheets, call = (gas) => gas.spSync_(), secret, sources) {
  const answers = [];
  const store = { SP_SYNC_SECRET: secret, SP_SOURCES: JSON.stringify(sources) };
  const requests = [];
  for (;;) {
    let at = 0;
    let wanted = null;
    const props = { ...store };
    const bytes = (buffer) => [...buffer].map((byte) => (byte > 127 ? byte - 256 : byte));
    const tab = (gid, values) => ({ getSheetId: () => gid, getDataRange: () => ({ getDisplayValues: () => values }) });
    const context = vm.createContext({
      console: { error: () => {} }, Date,
      PropertiesService: { getScriptProperties: () => ({ getProperty: (name) => props[name] ?? null, setProperty: (name, value) => { props[name] = value; } }) },
      LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
      DriveApp: { getFileById: () => ({ getLastUpdated: () => new Date(1) }) },
      SpreadsheetApp: { openById: (id) => ({ getSheets: () => (id === 'A' ? [tab(7, sheets.ios)] : [tab(0, sheets.all), tab(9, sheets.dash)]) }) },
      Utilities: {
        DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
        computeDigest: (_, text) => bytes(createHash('sha256').update(text, 'utf8').digest()),
        computeHmacSha256Signature: (text, key) => bytes(createHmac('sha256', key).update(text, 'utf8').digest()),
      },
      UrlFetchApp: { fetch: (url, options) => {
        const answer = answers[at++];
        if (answer) return { getResponseCode: () => answer.status, getContentText: () => answer.text };
        wanted ??= { url, options };
        throw new Error('CHỜ');
      } },
    });
    vm.runInContext(GAS, context);
    const result = call(context);
    if (!wanted) return { result, requests, props };
    assert.equal(wanted.url, `https://shday.app${SYNC_PATH}`);
    const res = await superPromptSync(new Request(wanted.url, { method: 'POST', body: wanted.options.payload, headers: wanted.options.headers }), world.env);
    answers.push({ status: res.status, text: await res.text() });
    requests.push(JSON.parse(wanted.options.payload));
    world.tick(5);
  }
}

const HEAD = ['Mã', 'Ngày', 'Nhóm', 'Hạng mục', 'Route', 'Tóm tắt', 'TT', 'Nội dung', 'Status'];
const IOS = [['Mã', 'Giai đoạn'], ['SHIP-2', '03 / MONETIZATION', 'iOS', 'Gói tháng', LONG, '', '', 'x'], ['SHIP-1', '05 / POST-LAUNCH', 'iOS', 'Sau khi lên', `${LONG} khác`, 'Bẫy', '', 'x']];
const DASH = [['', 'Skill & Governance', '9', '5.3%', '6', '3', 'ghi chú Acme Notes'], ['', 'UI & UX', '57', '33.7%', '8', '49', '']];
const rows = (...list) => ({ ios: IOS, all: [HEAD, ...list], dash: DASH });

test('nhãn chính thức của Sheet quyết định chủ đề, không bị tiêu đề kéo đi', () => {
  assert.equal(topicOf('Tính năng & Đồng bộ', 'Sửa lỗi iOS'), 'features');
  assert.equal(topicOf('UI & UX', 'Polar'), 'ui');
  assert.equal(topicOf('Hạ tầng & Cache', 'x'), 'infra');
  assert.equal(topicOf('CI/CD Hotfix', 'x'), 'fixes');
  assert.equal(topicOf('Skill & Governance', 'x'), 'agents');
  assert.deepEqual(['01 / ZERO TO BUILD', '02 / COMPLIANCE', '03 / MONETIZATION', '04 / SUBMISSION', '05 / POST-LAUNCH'].map((name) => topicSlugOf('ios', name, 'x')),
    ['ios-build', 'ios-compliance', 'ios-monetization', 'ios-submission', 'ios-post-launch']);
});

test('từ chối khi thiếu cấu hình, thiếu hoặc sai chữ ký, quá giờ, nội dung bị sửa; không ghi gì', async (t) => {
  const world = setup(t);
  const good = { source: 'all_code', action: 'manifest', hashes: ['a'.repeat(64)] };
  assert.equal((await world.post(good, { headers: {} })).status, 401);
  assert.equal((await world.post(good, { secret: 'x'.repeat(40) })).status, 401);
  assert.equal((await world.post(good, { ts: String(1_800_000_000_000 - 301_000) })).status, 401);
  assert.equal((await world.post(good, { sign: () => createHmac('sha256', SECRET).update('khác').digest('hex') })).status, 401);
  assert.equal((await world.post(good, { sign: () => 'zz' })).status, 401);
  assert.equal(world.source().sync_cursor, 0);
  for (const bad of [undefined, '', 'ngan']) assert.equal((await setup(t, { PRM_SECRET_TOKEN: bad }).post(good)).status, 503);
});

test('gửi lại yêu cầu cũ đúng chữ ký vẫn bị từ chối; nguồn và nội dung lạ bị từ chối', async (t) => {
  const { post } = setup(t);
  const good = { source: 'all_code', action: 'manifest', hashes: ['a'.repeat(64)] };
  const ts = '1800000000001';
  assert.equal((await post(good, { ts })).status, 200);
  assert.equal((await post(good, { ts })).status, 409);
  assert.equal((await post({ ...good, source: 'general' })).status, 401);
  assert.equal((await post({ ...good, source: 'constructor' })).status, 401);
  assert.equal((await post({ ...good, hashes: [] })).status, 400);
  assert.equal((await post({ source: 'all_code', action: 'rows', rows: Array(11).fill([]) })).status, 400);
  assert.equal((await post(null, { body: 'không phải json' })).status, 401);
});

test('Apps Script thật → Worker: khử trước khi ghi, lần sau chỉ gửi dòng đổi', async (t) => {
  const world = setup(t);
  const first = rows(prompt(3, 'Tính năng & Đồng bộ', 'Sửa Acme Notes', `${LONG} Acme Notes`), prompt(2, 'Acme Notes iOS', 'Bài hai', `${LONG} hai`), prompt(1, 'UI & UX', '', 'thiếu tiêu đề'));
  const run = await runScript(world, first);
  assert.equal(run.result, true);
  assert.equal(world.count(), 4);
  const stored = JSON.stringify(world.sqlite.prepare('SELECT * FROM prompts').all());
  assert.ok(!/acme/i.test(stored));
  assert.ok(!/raw/i.test(Object.keys(world.sqlite.prepare('SELECT * FROM prompts').get()).join()));
  assert.deepEqual({ ...world.sqlite.prepare("SELECT topic_slug AS slug, topic_id AS topic, source_tag AS tag FROM prompts WHERE title = 'Bài hai'").get() }, { slug: 'apple', topic: 'apple', tag: '<YOUR_PROJECT> iOS' });
  assert.deepEqual([world.source().last_inserted, world.source().last_updated, world.source().last_skipped, world.source().sync_pending], [2, 0, 0, 0]);
  assert.equal(world.source('dashboard').last_total, 8);

  // Chỉ đổi cột trạng thái: không có dòng nào được gửi.
  const same = await runScript(world, rows(...first.all.slice(1).map((row) => row.with(6, 'Đã áp dụng'))));
  assert.deepEqual(same.requests.filter((request) => request.source !== 'smart_dashboard').map((request) => request.action), ['manifest', 'manifest']);
  assert.deepEqual([world.source().last_inserted, world.source().last_updated, world.source().last_skipped], [0, 0, 2]);

  // Đổi nội dung một dòng, thêm một dòng trùng nội dung.
  const next = await runScript(world, rows(prompt(4, 'UI & UX', 'Trùng', `${LONG} hai`), first.all[1], prompt(2, 'Acme Notes iOS', 'Bài hai', `${LONG} hai, đã sửa`)));
  assert.equal(next.requests.filter((request) => request.source === 'all_code' && request.action === 'rows').flatMap((request) => request.rows).length, 2);
  assert.equal(world.count(), 4);
  assert.deepEqual([world.source().last_updated, world.source().last_skipped], [1, 2]);
  assert.equal(world.sqlite.prepare('SELECT COUNT(DISTINCT captured_at) AS n FROM prompt_dashboard_snapshots').get().n, 1);
  assert.ok(!/acme/i.test(world.logs.join()));
});

test('đồng bộ không tự đăng; bản đã duyệt đổi nội dung thì về chờ duyệt; bản bị chặn vẫn bị chặn', async (t) => {
  const world = setup(t);
  const risky = `${LONG} khóa ghp_${'a1B2'.repeat(9)}`;
  await runScript(world, rows(prompt(1, 'UI & UX', 'Rủi ro', risky), prompt(2, 'UI & UX', 'Sạch', LONG)));
  const status = () => Object.fromEntries(world.sqlite.prepare("SELECT title, publish_status || ':' || risk_level AS s FROM prompts WHERE source_id = 'general'").all().map((row) => [row.title, row.s]));
  assert.deepEqual(status(), { 'Rủi ro': 'review_required:high', 'Sạch': 'review_required:low' });
  const shown = (await world.admin('/prompts')).data.prompts.filter((row) => row.source === 'all_code');
  assert.deepEqual(Object.fromEntries(shown.map((row) => [row.title, row.status])), { 'Rủi ro': 'review_required', 'Sạch': 'draft' });
  const id = Object.fromEntries(shown.map((row) => [row.title, row.id]));
  assert.equal((await world.admin('/prompts/approve-low', { ids: Object.values(id) })).data.approved, 1);
  assert.equal((await world.admin(`/prompts/${id['Rủi ro']}/review`, { action: 'block' })).status, 200);
  await runScript(world, rows(prompt(1, 'UI & UX', 'Rủi ro', `${risky} thêm`), prompt(2, 'UI & UX', 'Sạch', `${LONG} ghp_${'a1B2'.repeat(9)}`)));
  assert.deepEqual(status(), { 'Rủi ro': 'blocked:high', 'Sạch': 'review_required:high' });
});

test('không có luật che thì dừng và báo lỗi; lần đồng bộ dở hiện số dòng còn thiếu', async (t) => {
  const world = setup(t);
  world.sqlite.exec('UPDATE sanitize_rules SET enabled = 0');
  const run = await runScript(world, rows(prompt(1, 'UI & UX', 'Một', LONG)));
  assert.equal(run.result, false);
  assert.equal(world.count(), 0);
  const { data, text } = await world.admin('/overview');
  const source = data.sources.find((row) => row.key === 'all_code');
  assert.deepEqual([source.error, source.pending, source.syncedAt], ['RULES_EMPTY', 1, null]);
  assert.ok(!/locator|cursor|spreadsheet/i.test(text));
});

test('mỗi nguồn chỉ nhận secret của mình', async (t) => {
  const { post, source } = setup(t);
  const ask = (name) => ({ source: name, action: 'manifest', hashes: ['a'.repeat(64)] });
  assert.equal((await post(ask('ios'), { secret: SECRET })).status, 401);
  assert.equal((await post(ask('all_code'), { secret: IOS_SECRET })).status, 401);
  assert.equal((await post({ source: 'smart_dashboard', action: 'rows', rows: DASH }, { secret: IOS_SECRET })).status, 401);
  assert.deepEqual(['ios', 'general', 'dashboard'].map((id) => source(id).sync_cursor), [0, 0, 0]);
  assert.equal((await post(ask('ios'), { secret: IOS_SECRET })).status, 200);
  assert.equal((await post(ask('all_code'))).status, 200);
});

/** Google Sheets giả: trả đúng dạng của API, hoặc phản hồi lỗi cho từng tab. */
function google(t, sheets, broken = {}) {
  const calls = [];
  const tabs = { A: [[7, "Kho 'iOS'", 'ios']], B: [[0, 'Chung', 'all'], [9, 'Thống kê', 'dash']] };
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = new URL(input);
    calls.push(url.pathname);
    assert.equal(url.origin, 'https://sheets.googleapis.com');
    assert.equal(init.headers.authorization, 'Bearer tok');
    const [, , , book, , range] = url.pathname.split('/');
    const list = tabs[book[0]];
    if (!range) return Response.json({ sheets: list.map(([sheetId, title]) => ({ properties: sheetId ? { sheetId, title } : { title } })) });
    const [, , name] = list.find(([, title]) => decodeURIComponent(range) === `'${title.replace(/'/g, "''")}'!A1:H5000`);
    if (broken[name]) return broken[name]();
    return Response.json({ values: sheets[name] });
  });
  return calls;
}
const outcome = (res) => Object.fromEntries(res.data.results.map(({ source, status, error }) => [source, error ?? status]));

test('nút Sync ngay: Worker tự đọc cả 3 tab, khử rồi ghi, báo số dòng từng nguồn', async (t) => {
  const world = setup(t);
  const sheets = rows(prompt(1, 'UI & UX', 'Sửa Acme Notes', `${LONG} Acme Notes`), prompt(2, 'UI & UX', 'Khóa', `${LONG} ghp_${'a1B2'.repeat(9)}`));
  google(t, sheets);
  const first = await world.admin('/sync', {});
  assert.deepEqual(first.data.results.map(({ source, status, inserted, updated }) => [source, status, inserted, updated]), [['ios', 'ok', 2, 0], ['all_code', 'ok', 2, 0], ['smart_dashboard', 'ok', 8, 0]]);
  assert.ok(!/acme|ghp_/i.test(JSON.stringify(world.sqlite.prepare('SELECT * FROM prompts').all())));
  assert.equal(world.sqlite.prepare("SELECT COUNT(*) AS n FROM prompts WHERE publish_status = 'approved'").get().n, 0);
  assert.deepEqual((await world.admin('/overview')).data.sources.map((row) => row.status), ['ok', 'ok', 'ok']);
  assert.deepEqual(outcome(await world.admin('/sync', {})), { ios: 'busy', all_code: 'busy', smart_dashboard: 'busy' });
  world.tick(31_000);
  assert.deepEqual((await world.admin('/sync', { sources: ['all_code'] })).data.results, [{ source: 'all_code', status: 'ok', inserted: 0, updated: 0, skipped: 2, failed: 0 }]);
  // Nút này và Apps Script băm giống nhau nên không ghi đè qua lại.
  const pushed = await runScript(world, sheets);
  assert.equal(pushed.requests.filter((request) => request.action === 'rows' && request.source !== 'smart_dashboard').length, 0);
});

test('mỗi nguồn báo mã lỗi riêng, nguồn khác vẫn chạy; thử lại ngay được và về trạng thái ok', async (t) => {
  const timeout = () => { throw Object.assign(new Error('x'), { name: 'TimeoutError' }); };
  const cases = [
    ['auth_401_403', () => new Response('{}', { status: 403 })], ['auth_401_403', () => new Response('{}', { status: 401 })], ['sheet_http_error', () => new Response('', { status: 500 })],
    ['invalid_json_or_html', () => new Response('<html>Sign in</html>')], ['timeout', timeout], ['sheet_empty', () => Response.json({})],
  ];
  for (const [code, reply] of cases) {
    const world = setup(t);
    const sheets = rows(prompt(1, 'UI & UX', 'Một', LONG));
    const broken = { all: reply };
    google(t, sheets, broken);
    assert.deepEqual(outcome(await world.admin('/sync', {})), { ios: 'ok', all_code: code, smart_dashboard: 'ok' });
    const bad = (await world.admin('/overview')).data.sources.find((row) => row.key === 'all_code');
    assert.deepEqual([bad.status, bad.error], ['error', code]);
    delete broken.all;
    assert.deepEqual(outcome(await world.admin('/sync', { sources: ['all_code'] })), { all_code: 'ok' });
    assert.equal(world.source().last_error, null);
    assert.equal(world.count(), 3);
  }
});

test('thiếu cấu hình, khóa Google hỏng, lỗi D1; xóa trạng thái kẹt; nguồn lạ bị từ chối', async (t) => {
  for (const env of [{ SUPER_PROMPT_SHEETS: undefined }, { SUPER_PROMPT_SHEETS: '{"ios":{}}' }, { GOOGLE_SHEETS_SA_JSON: '' }]) {
    const closed = setup(t, env);
    assert.deepEqual(outcome(await closed.admin('/sync', { sources: ['ios'] })), { ios: 'missing_secret' });
    assert.equal((await closed.admin('/overview')).data.syncReady, false);
  }
  assert.deepEqual(outcome(await setup(t, { sheetsToken: async () => null }).admin('/sync', { sources: ['ios'] })), { ios: 'google_login_failed' });
  const world = setup(t);
  google(t, rows(prompt(1, 'UI & UX', 'Acme Notes bí mật', LONG)));
  world.sqlite.exec("CREATE TRIGGER hong BEFORE INSERT ON prompts BEGIN SELECT RAISE(ABORT, 'Acme Notes'); END");
  assert.deepEqual(outcome(await world.admin('/sync', { sources: ['all_code'] })), { all_code: 'sanitizer_or_d1_error' });
  assert.ok(!/acme/i.test(world.logs.join()));
  assert.equal(world.source().sync_pending, 1);
  assert.equal((await world.admin('/sync/reset', { sources: ['all_code'] })).status, 200);
  assert.deepEqual([world.source().last_error, world.source().sync_pending], [null, 0]);
  for (const path of ['/sync', '/sync/reset']) for (const sources of [['general'], [], 'ios']) assert.equal((await world.admin(path, { sources })).status, 400);
});

test('số liệu Smart Dashboard: tỷ lệ che, xu hướng, không lộ vị trí Sheet hay tên riêng', async (t) => {
  const world = setup(t);
  const list = [prompt(1, 'UI & UX', 'Sửa Acme Notes', `${LONG} Acme Notes`), prompt(2, 'UI & UX', 'Sạch', LONG.replaceAll('test', 'bài'))];
  const board = (total) => ({ ...rows(...list), dash: [['', 'Tổng số prompt', 'Skill & Governance', 'UI & UX'], ['', String(total), '9', '57'], ...DASH] });
  await runScript(world, board(700));
  world.tick(60_000);
  await runScript(world, board(703));
  const { data, text } = await world.admin('/overview');
  assert.equal(data.syncReady, true);
  assert.equal(data.masked, 1);
  assert.deepEqual(data.trend.map((row) => row.total), [703, 700]);
  assert.ok(!/acme|spreadsheet|locator|script\.google|gid/i.test(text));
  for (const secret of [SECRET, IOS_SECRET]) assert.ok(!text.includes(secret));
});

test('Sync report: ghi từng lần chạy của nút, tự động và Apps Script; tiêu đề đã khử; dọn sau 30 ngày', async (t) => {
  const world = setup(t);
  const broken = {};
  const sheets = rows(prompt(1, 'UI & UX', 'Sửa Acme Notes', LONG));
  google(t, sheets, broken);
  await world.admin('/sync', { sources: ['all_code'] });
  world.tick(31_000);
  broken.all = () => new Response('', { status: 403 });
  await world.admin('/sync', { sources: ['all_code'], auto: true });
  const { data, text } = await world.admin('/sync-report');
  assert.deepEqual(data.runs.map(({ source, trigger, status, error, inserted }) => [source, trigger, status, error, inserted]), [['all_code', 'auto', 'error', 'auth_401_403', 0], ['all_code', 'button', 'ok', null, 1]]);
  assert.deepEqual(data.runs[1].changes.map(({ title, kind }) => [title, kind]), [['Sửa <YOUR_PROJECT>', 'new']]);
  assert.deepEqual({ ...data.week }, { runs: 2, ok: 1, inserted: 1, updated: 0 });
  assert.ok(!/acme|locator|spreadsheet|changes_json|source_hash/i.test(text));

  // Apps Script gửi hai bước nhưng chỉ tính là một lần chạy.
  world.tick(60_000);
  await runScript(world, rows(sheets.all[1], prompt(2, 'UI & UX', 'Hai', `${LONG} hai`)));
  const pushed = (await world.admin('/sync-report')).data.runs.filter((run) => run.trigger === 'apps_script' && run.source === 'all_code');
  assert.deepEqual(pushed.map(({ status, total, inserted, skipped, pending, changes }) => [status, total, inserted, skipped, pending, changes.length]), [['ok', 2, 1, 1, 0, 1]]);

  world.tick(31 * 86_400_000);
  delete broken.all;
  await world.admin('/sync', { sources: ['ios'] });
  assert.equal((await world.admin('/sync-report')).data.runs.length, 1);
});
