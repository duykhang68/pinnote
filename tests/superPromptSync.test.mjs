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
const IOS_TRIGGER = 'https://script.google.com/macros/s/iOS-123/exec';
const TRIGGER = 'https://script.google.com/macros/s/AbC-123/exec';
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
  for (const name of ['0019_super_prompt_rentals', '0020_super_prompt_library', '0021_super_prompt_admin_sso', '0022_super_prompt_topics_sync']) sqlite.exec(readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), 'utf8'));
  sqlite.exec("INSERT INTO sanitize_rules (id, kind, pattern, placeholder, updated_at) VALUES ('lit-1', 'literal', 'Acme Notes', '<YOUR_PROJECT>', 1)");
  const statement = (sql, values = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
    run: async () => sqlite.prepare(sql).run(...values),
  });
  const full = { PINNOTE_DB: { prepare: (sql) => statement(sql) }, SHIPKIT_SECRET_TOKEN: IOS_SECRET, SHIPKIT_WEBHOOK_URL: IOS_TRIGGER, PRM_SECRET_TOKEN: SECRET, PRM_WEBHOOK_URL: TRIGGER, ...env };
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
async function runProject(world, sheets, call = (gas) => gas.spSync_(true), secret, sources) {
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
      ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text) => ({ text, setMimeType() { return this; } }) },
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

test('nút Sync ngay: gọi cả hai Apps Script bằng chữ ký riêng, không gửi secret, có giờ nghỉ, báo đúng nguồn lỗi', async (t) => {
  const world = setup(t);
  const calls = [];
  let replies = {};
  t.mock.method(globalThis, 'fetch', async (url, init) => { calls.push([url, init.body]); return Response.json(replies[url] ?? { superPrompt: true, ok: true }); });
  assert.equal((await world.admin('/sync', {})).status, 200);
  assert.deepEqual(calls.map(([url]) => url), [IOS_TRIGGER, TRIGGER]);
  for (const [index, secret] of [IOS_SECRET, SECRET].entries()) {
    const { action, ts, sig } = JSON.parse(calls[index][1]);
    assert.equal(action, 'super-prompt-sync');
    assert.equal(sig, createHmac('sha256', secret).update(`trigger.${ts}`).digest('hex'));
    assert.ok(!calls[index][1].includes(secret));
  }
  assert.equal((await world.admin('/sync', {})).status, 429);
  world.tick(31_000);
  // Script cũ chưa có phần đồng bộ trả lời như thế này.
  replies = { [IOS_TRIGGER]: { ok: false, error: 'Unauthorized' }, [TRIGGER]: { superPrompt: true, ok: false } };
  assert.equal((await world.admin('/sync', {})).status, 502);
  assert.deepEqual(['ios', 'general', 'dashboard'].map((id) => world.source(id).last_error), ['SCRIPT_NOT_READY', 'TRIGGER_FAILED', 'TRIGGER_FAILED']);
  for (const env of [{ PRM_WEBHOOK_URL: 'https://evil.example/exec' }, { SHIPKIT_SECRET_TOKEN: '' }]) {
    const closed = setup(t, env);
    assert.equal((await closed.admin('/sync', {})).status, 503);
    assert.equal((await closed.admin('/overview')).data.syncReady, false);
  }
});

test('phía Apps Script: đúng chữ ký thì chạy, sai thì không gửi gì, yêu cầu khác trả về cho doPost cũ', async (t) => {
  const world = setup(t);
  const event = (body) => (gas) => { const out = gas.spHandle({ postData: { contents: JSON.stringify(body) } }); return out && JSON.parse(out.text); };
  const main = { all_code: { spreadsheetId: 'B', gid: 0 } };
  const ts = String(Date.now());
  const signed = { action: 'super-prompt-sync', ts, sig: createHmac('sha256', SECRET).update(`trigger.${ts}`).digest('hex') };
  const sheets = rows(prompt(1, 'UI & UX', 'Một', LONG));
  assert.deepEqual((await runProject(world, sheets, event(signed), SECRET, main)).result, { superPrompt: true, ok: true });
  assert.equal(world.count(), 1);
  const denied = await runProject(world, sheets, event({ ...signed, sig: 'sai' }), SECRET, main);
  assert.deepEqual([denied.result, denied.requests.length], [{ superPrompt: true, ok: false }, 0]);
  assert.equal((await runProject(world, sheets, event({ token: 'x', rows: [] }), SECRET, main)).result, null);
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
