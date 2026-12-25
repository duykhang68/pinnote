import assert from 'node:assert/strict';
import { createHash, createHmac, generateKeyPairSync, randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { build } from 'esbuild';

// Chạy qua cổng thật (gateway) với D1 trong bộ nhớ, Google Sheets giả và Polar giả.
const ORIGIN = 'https://shday.app';
const SECRET = `whsec_${randomBytes(24).toString('base64')}`;
const sha = (text) => createHash('sha256').update(text).digest('hex');
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const bundle = (await build({ entryPoints: [new URL('../worker/gateway.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', target: 'es2022', logLevel: 'silent' })).outputFiles[0].text;
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const HEAD = ['lesson_id', 'slug', 'topic', 'title', 'preview_summary', 'raw_body', 'price_vnd', 'rental_duration_hours', 'polar_product_id', 'drm_enabled', 'status', 'updated_at', 'sync_status', 'updated_at'];
const line = (n, over = {}) => Object.values({ id: `KR-00${n}`, slug: `bai-${n}`, topic: 'Nhập môn', title: `Bài ${n}`, summary: `Tóm tắt ${n}`, body: `# NOI-DUNG-${n}`, price: '200,000 ₫', hours: '1', product: '(điền sau khi tạo trên Polar)', drm: 'TRUE', status: 'published', at: '2026-12-25', sync: 'PENDING', again: '', ...over });

async function setup(t, { sync = true } = {}) {
  let clock = 1_800_000_000;
  let number = 0;
  const sheet = { rows: [HEAD, line(1), line(2), ['', '', '', '', '', '', '', '', '', 'FALSE']] };
  const products = new Map();
  const checkouts = new Map();
  const mode = { write: 201, priceOff: 0 };
  t.mock.method(Date, 'now', () => clock * 1000);
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    const { pathname, hostname } = new URL(input);
    if (hostname === 'oauth2.googleapis.com') return Response.json({ access_token: 'google', expires_in: 3600 });
    if (hostname === 'sheets.googleapis.com') return Response.json(pathname.includes('/values/') ? { values: sheet.rows } : { sheets: [{ properties: { sheetId: 5, title: 'Prompt_Archive' } }, { properties: { sheetId: 9, title: 'KOREAN COURSE' } }] });
    if (hostname === 'open.er-api.com') return Response.json({ result: 'success', time_last_update_unix: clock, rates: { VND: 26000 } });
    const body = init.body ? JSON.parse(init.body) : null;
    if (pathname.startsWith('/v1/products/')) {
      if ((init.method ?? 'GET') === 'GET') return Response.json({ items: [...products.values()], pagination: { max_page: 1 } });
      if (mode.write !== 201) return Response.json({}, { status: mode.write });
      const row = init.method === 'PATCH' ? { ...products.get(pathname.split('/').pop()), prices: body.prices } : { ...body, id: uuid(number += 1) };
      products.set(row.id, row);
      return Response.json(row, { status: init.method === 'PATCH' ? 200 : 201 });
    }
    if (pathname === '/v1/checkouts/') {
      const id = `co-${number += 1}`;
      const amount = products.get(body.products[0]).prices.find((price) => price.price_currency === 'vnd').price_amount + mode.priceOff;
      checkouts.set(id, { id, status: 'open', product_id: body.products[0], amount, currency: 'vnd', sent: body, url: `https://polar.sh/${id}` });
      return Response.json(checkouts.get(id), { status: 201 });
    }
    if (pathname.startsWith('/v1/checkouts/')) return Response.json(checkouts.get(pathname.split('/').pop()));
    return Response.json({}, { status: 404 });
  });
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON; CREATE TABLE processed_webhook_events (event_id TEXT PRIMARY KEY, event_type TEXT, received_at TEXT); CREATE TABLE polar_payments (google_sub TEXT, user_email TEXT, plan_id TEXT, expires_at TEXT, checkout_id TEXT, created_at TEXT); CREATE TABLE account_vaults (google_sub TEXT, email TEXT)');
  for (const name of readdirSync(new URL('../migrations/', import.meta.url)).filter((file) => /^00(?:19|2\d|3\d)_super_prompt/.test(file)).sort()) sqlite.exec(readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8'));
  const admin = randomBytes(32).toString('hex');
  sqlite.prepare('INSERT INTO super_prompt_admins VALUES (?, 1)').run(sha('admin@example.com'));
  sqlite.prepare('INSERT INTO super_prompt_admin_sessions VALUES (?, ?, 1, ?)').run(sha(admin), sha('admin@example.com'), clock + 86_400 * 60);
  const statement = (sql, values = []) => ({ bind: (...next) => statement(sql, next), first: async () => sqlite.prepare(sql).get(...values) ?? null, all: async () => ({ results: sqlite.prepare(sql).all(...values) }), run: async () => sqlite.prepare(sql).run(...values) });
  const place = { spreadsheetId: 'x'.repeat(30), gid: 5 };
  const env = { PINNOTE_DB: { prepare: (sql) => statement(sql) }, POLAR_ACCESS_TOKEN: 'x', POLAR_ENV: 'production', POLAR_WEBHOOK_SECRET: SECRET, SUPER_PROMPT_SHEETS: JSON.stringify({ ios: place, general: place, dashboard: place }),
    GOOGLE_SHEETS_SA_JSON: JSON.stringify({ client_email: 'sa@test.iam.gserviceaccount.com', private_key: privateKey }), ASSETS: { fetch: async () => new Response('', { status: 404 }) } };
  const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(`${bundle}\n//${Math.random()}`).toString('base64')}`);
  const call = async (path, { body, cookie = '', origin = ORIGIN, headers = {}, raw, ip = '203.0.113.7' } = {}) => {
    const res = await worker.fetch(new Request(ORIGIN + path, { method: body === undefined && raw === undefined ? 'GET' : 'POST', headers: { cookie, 'cf-connecting-ip': ip, ...(body === undefined ? {} : { origin }), ...headers }, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) }), env, {});
    const text = await res.text();
    return { status: res.status, text, data: text ? JSON.parse(text) : null, cookie: res.headers.get('set-cookie')?.split(';')[0], raw: res.headers.get('set-cookie') };
  };
  const hook = (type, data, { id = `evt-${Math.random()}`, key = SECRET } = {}) => {
    const raw = JSON.stringify({ type, data });
    return call('/api/v1/payments/polar/webhook', { raw, headers: { 'webhook-id': id, 'webhook-timestamp': String(clock), 'webhook-signature': `v1,${createHmac('sha256', key).update(`${id}.${clock}.${raw}`).digest('base64')}` } });
  };
  const manage = (path, body) => call(`/super-prompt-admin/api${path}`, { cookie: `sp_admin_session=${admin}`, body });
  const read = (n, cookie) => call(`/api/korean/lessons/bai-${n}`, { cookie });
  const open = (n, cookie) => call('/api/korean/checkout', { body: { lesson: `bai-${n}` }, cookie });
  let orders = 0;
  const orderFor = (id) => { const { product_id } = checkouts.get(id); return { id: `order-${orders += 1}`, checkout_id: id, product_id, product: { metadata: products.get(product_id).metadata }, customer: { email: 'Khach@Example.com' }, currency: 'vnd', total_amount: 200000 }; };
  const buy = async (n, cookie) => {
    const res = await open(n, cookie);
    assert.equal(res.status, 200, res.text);
    const id = [...checkouts.keys()].at(-1);
    checkouts.get(id).status = 'succeeded';
    const order = orderFor(id);
    assert.equal((await hook('order.paid', order)).data.data.granted, true);
    return { cookie: res.cookie ?? cookie, order, raw: res.raw };
  };
  if (sync) assert.deepEqual((await manage('/korean/sync', {})).data.results, [{ id: 'KR-001', status: 'synced' }, { id: 'KR-002', status: 'synced' }]);
  return { call, hook, manage, read, open, buy, orderFor, sheet, products, checkouts, mode, sqlite, pass: (sec) => { clock += sec; }, now: () => clock };
}

test('đồng bộ: mỗi bài một sản phẩm Polar 200.000đ, chạy lại không tạo thêm', async (t) => {
  const { products, manage, sqlite, sheet } = await setup(t);
  assert.equal(products.size, 2);
  const [first] = products.values();
  assert.deepEqual([first.metadata, first.external_id, first.visibility], [{ type: 'korean_lesson', lesson_id: 'KR-001' }, 'korean-KR-001', 'private']);
  assert.deepEqual(first.prices.map((price) => [price.price_currency, price.price_amount]), [['usd', 769], ['vnd', 200000]]);
  await manage('/korean/sync', {});
  assert.equal(products.size, 2);
  assert.deepEqual({ ...sqlite.prepare("SELECT price_vnd, duration_hours, drm_enabled, status, sync_status, polar_product_id FROM korean_lessons WHERE lesson_id = 'KR-001'").get() },
    { price_vnd: 200000, duration_hours: 1, drm_enabled: 1, status: 'published', sync_status: 'synced', polar_product_id: first.id });
  // Đổi giá trong Sheet thì giá Polar đổi theo, vẫn là sản phẩm cũ.
  sheet.rows[1] = line(1, { price: '250.000đ' });
  await manage('/korean/sync', {});
  assert.deepEqual([products.size, products.get(first.id).prices[1].price_amount], [2, 250000]);
});

test('thiếu quyền products:write: báo đúng lỗi, không giả lập, không bán', async (t) => {
  const { mode, manage, call, open } = await setup(t, { sync: false });
  mode.write = 403;
  const { data } = await manage('/korean/sync', {});
  assert.deepEqual(data.results.map((row) => row.error), ['missing_polar_product_scope', 'missing_polar_product_scope']);
  assert.ok((await call('/api/korean/lessons')).data.lessons.every((lesson) => !lesson.onSale));
  assert.deepEqual((await open(1)).data.error, 'NOT_FOR_SALE');
});

test('trả tiền bài 1 chỉ mở bài 1; bài 2 vẫn khóa và không lộ nội dung; hết giờ thì khóa', async (t) => {
  const { buy, read, call, pass, now, sqlite } = await setup(t);
  for (const res of [await call('/api/korean/lessons'), await read(1)]) assert.ok(!res.text.includes('NOI-DUNG'));
  const { cookie, raw } = await buy(1);
  assert.match(raw, /^kr_rental=[0-9a-f]{64}; Path=\/api\/korean; .*HttpOnly; Secure; SameSite=Lax$/);
  const mine = await read(1, cookie);
  assert.deepEqual([mine.data.lesson.body, mine.data.lesson.expiresAt, mine.data.mark.length], ['# NOI-DUNG-1', now() + 3600, 8]);
  const other = await read(2, cookie);
  assert.deepEqual([other.data.lesson.open, 'body' in other.data.lesson], [false, false]);
  const all = await call('/api/korean/lessons', { cookie });
  assert.deepEqual(all.data.lessons.map((lesson) => lesson.open), [true, false]);
  assert.ok(!all.text.includes('NOI-DUNG') && !other.text.includes('NOI-DUNG'));
  assert.ok(!(await read(1)).text.includes('NOI-DUNG'), 'trình duyệt khác không đọc được');
  assert.ok(!(await read(1, `sp_rental=${cookie.split('=')[1]}`)).text.includes('NOI-DUNG'), 'cookie của Super Prompt không mở được');
  assert.equal(sqlite.prepare('SELECT buyer_email FROM korean_lesson_rentals').get().buyer_email, 'k***@example.com');
  pass(3600);
  const late = await read(1, cookie);
  assert.deepEqual([late.data.lesson.open, late.text.includes('NOI-DUNG')], [false, false]);
});

test('hai bài thuê cùng lúc có giờ riêng; hoàn tiền một đơn chỉ khóa đúng bài đó', async (t) => {
  const { buy, read, hook, pass, now, call } = await setup(t);
  const first = await buy(1);
  pass(600);
  const { cookie, order } = await buy(2, first.cookie);
  assert.deepEqual([(await read(1, cookie)).data.lesson.expiresAt, (await read(2, cookie)).data.lesson.expiresAt], [now() + 3000, now() + 3600]);
  assert.equal((await hook('order.refunded', { ...first.order, status: 'refunded' }, { key: `whsec_${randomBytes(24).toString('base64')}` })).status, 403);
  assert.equal((await read(1, cookie)).data.lesson.open, true, 'chữ ký giả không thu hồi được');
  const done = await hook('order.refunded', { ...first.order, status: 'refunded' }, { id: 'evt-r' });
  assert.equal(done.data.data.revoked, true);
  const locked = await read(1, cookie);
  assert.deepEqual([locked.data.lesson.open, locked.data.lesson.refunded, locked.text.includes('NOI-DUNG')], [false, true, false]);
  assert.equal((await read(2, cookie)).data.lesson.open, true);
  assert.equal((await hook('order.refunded', { ...first.order }, { id: 'evt-r' })).data.data.duplicate, true);
  assert.equal((await hook('order.paid', first.order, { id: 'evt-p' })).data.data.granted, false, 'order.paid gửi lại không mở lại được');
  await call('/api/korean/refresh', { cookie, body: {} });
  assert.equal((await read(1, cookie)).data.lesson.open, false);
  assert.equal((await hook('refund.updated', { order_id: order.id, status: 'pending' })).data.data.revoked, false);
  assert.equal((await read(2, cookie)).data.lesson.open, true, 'tiền chưa trả lại thì chưa khóa');
  assert.equal((await hook('refund.updated', { order_id: order.id, status: 'succeeded' })).data.data.revoked, true);
  assert.equal((await read(2, cookie)).data.lesson.open, false);
});

test('webhook gửi lại hoặc tới sau trang không cộng thêm giờ; hoàn tiền trước khi order.paid tới thì không mở', async (t) => {
  const { open, checkouts, orderFor, call, hook, read, now, pass, sqlite } = await setup(t);
  const { cookie } = await open(1);
  const [id] = checkouts.keys();
  checkouts.get(id).status = 'succeeded';
  await call('/api/korean/refresh', { cookie, body: {} });
  const until = now() + 3600;
  pass(60);
  const order = orderFor(id);
  assert.equal((await hook('order.paid', order)).data.data.granted, false);
  assert.equal((await read(1, cookie)).data.lesson.expiresAt, until);
  assert.equal(sqlite.prepare('SELECT order_id FROM korean_lesson_rentals').get().order_id, order.id);
  await open(2, cookie);
  const second = orderFor([...checkouts.keys()].at(-1));
  assert.equal((await hook('order.refunded', { ...second, status: 'refunded' })).data.data.revoked, true);
  assert.equal((await hook('order.paid', second)).data.data.granted, false);
  assert.equal((await read(2, cookie)).data.lesson.open, false);
});

test('thanh toán: mở lại phiên đang dở, không cho mua trùng, gửi đúng bài và giá', async (t) => {
  const { open, buy, checkouts, mode, call, sqlite } = await setup(t);
  const first = await open(1);
  const { sent } = [...checkouts.values()][0];
  assert.deepEqual([sent.currency, sent.metadata.lesson_id, sent.success_url], ['vnd', 'KR-001', 'https://shday.app/korean-course?l=bai-1&checkout_id={CHECKOUT_ID}']);
  assert.equal((await open(1, first.cookie)).data.url, first.data.url);
  assert.equal(checkouts.size, 1);
  const { cookie } = await buy(2, first.cookie);
  assert.deepEqual((await open(2, cookie)).data.error, 'RENTAL_ACTIVE');
  mode.priceOff = -1000;
  assert.deepEqual((await open(1)).data.error, 'PRICE_MISMATCH');
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM korean_lesson_rentals').get().n, 2);
  assert.equal((await call('/api/korean/checkout', { body: { lesson: 'bai-1' }, origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('/api/korean/checkout', { body: { lesson: "bai-1' OR 1" } })).status, 400);
});

test('chống sao chép: quá ngưỡng thì chặn cả hai trang; bài tắt DRM thì không tính', async (t) => {
  const { buy, call, read, sheet, manage } = await setup(t);
  const { cookie } = await buy(1);
  const violate = (kinds) => call('/api/korean/drm', { cookie, body: { events: kinds.map((kind) => ({ kind, prompt: 'bai-1' })) } });
  sheet.rows[1] = line(1, { drm: 'FALSE' });
  await manage('/korean/sync', {});
  assert.equal((await violate(['screenshot'])).data.points, 0);
  assert.equal((await read(1, cookie)).data.mark, undefined);
  sheet.rows[1] = line(1);
  await manage('/korean/sync', {});
  assert.equal((await violate(['screenshot', 'print', 'copy'])).data.points, 7);
  assert.equal((await violate(['screenshot'])).data.error, 'DRM_BLOCKED');
  const blocked = await read(1, cookie);
  assert.deepEqual([blocked.status, blocked.text.includes('NOI-DUNG')], [403, false]);
  assert.equal((await call('/api/super-prompt/catalog')).status, 403);
});

test('bản nháp không hiện; gỡ khỏi Sheet thì ngừng bán nhưng người đang thuê đọc hết giờ', async (t) => {
  const { sheet, manage, call, buy, read, open } = await setup(t);
  const { cookie } = await buy(1);
  sheet.rows = [HEAD, line(2, { status: 'draft' })];
  await manage('/korean/sync', {});
  assert.deepEqual((await call('/api/korean/lessons')).data.lessons, []);
  assert.equal((await read(2)).status, 404);
  assert.equal((await read(1, cookie)).data.lesson.body, '# NOI-DUNG-1');
  for (const n of [1, 2]) assert.equal((await open(n)).data.error, 'NOT_FOR_SALE');
});

test('dòng hỏng được báo riêng và không ghi; Sheet trống hay thiếu cột thì giữ nguyên dữ liệu', async (t) => {
  const { sheet, manage, call } = await setup(t);
  sheet.rows = [HEAD, line(1), line(2, { price: 'miễn phí' }), line(3, { slug: 'Bài 3' }), line(4, { slug: 'bai-1' }), line(5, { body: '' })];
  assert.deepEqual((await manage('/korean/sync', {})).data.results.map((row) => [row.id, row.error ?? row.status]), [['KR-002', 'bad_price'], ['KR-003', 'bad_slug'], ['KR-004', 'duplicate'], ['KR-005', 'empty_content'], ['KR-001', 'synced']]);
  for (const [rows, error] of [[[HEAD], 'sheet_empty'], [[HEAD.slice(0, 4), line(1)], 'columns_missing']]) {
    sheet.rows = rows;
    assert.equal((await manage('/korean/sync', {})).data.error, error);
  }
  // Bài 2 hỏng giá: vẫn thấy nhưng không bán được.
  assert.deepEqual((await call('/api/korean/lessons')).data.lessons.map((lesson) => lesson.onSale), [true, false]);
});

test('chưa đăng nhập quản trị thì không xem, không đồng bộ được', async (t) => {
  const { call } = await setup(t);
  assert.equal((await call('/super-prompt-admin/api/korean')).status, 401);
  assert.equal((await call('/super-prompt-admin/api/korean/sync', { body: {} })).status, 401);
});

const status = async (manage) => (await manage('/korean')).data.lessons.map((row) => `${row.id} ${row.status} ${row.sync}`);

test('Publish đưa bài lên ngay ở dạng khóa, Archive gỡ ngay; người đang thuê vẫn đọc hết giờ', async (t) => {
  const { sheet, manage, call, buy, read, open, sqlite } = await setup(t, { sync: false });
  sheet.rows = [HEAD, line(1, { status: 'draft' }), line(2, { status: 'draft' })];
  await manage('/korean/sync', {});
  assert.deepEqual((await call('/api/korean/lessons')).data.lessons, []);
  assert.equal((await manage('/korean/lessons/KR-001/publish', {})).status, 200);
  const shown = await call('/api/korean/lessons');
  assert.deepEqual(shown.data.lessons.map((lesson) => [lesson.slug, lesson.open, lesson.onSale, lesson.price, lesson.summary]), [['bai-1', false, true, 200000, 'Tóm tắt 1']]);
  assert.ok(!shown.text.includes('NOI-DUNG') && !(await read(1)).text.includes('NOI-DUNG'));
  const { cookie } = await buy(1);
  assert.equal((await manage('/korean/lessons/KR-001/archive', {})).data.status, 'archived');
  assert.deepEqual((await call('/api/korean/lessons')).data.lessons, []);
  assert.equal((await open(1)).data.error, 'NOT_FOR_SALE');
  assert.equal((await read(1, cookie)).data.lesson.body, '# NOI-DUNG-1');
  assert.equal((await manage('/korean/lessons/KR-009/publish', {})).status, 404);
  assert.deepEqual(sqlite.prepare("SELECT action FROM audit_logs WHERE action IN ('korean_published', 'korean_archived') ORDER BY id").all().map((row) => row.action), ['korean_published', 'korean_archived']);
});

test('đồng bộ lại không ghi đè nút bấm; đổi status trong Sheet thì theo Sheet', async (t) => {
  const { sheet, manage } = await setup(t, { sync: false });
  sheet.rows = [HEAD, line(1, { status: 'draft' }), line(2, { status: 'published' })];
  await manage('/korean/sync', {});
  await manage('/korean/lessons/KR-001/publish', {});
  await manage('/korean/lessons/KR-002/archive', {});
  await manage('/korean/sync', {});
  assert.deepEqual(await status(manage), ['KR-001 published synced', 'KR-002 archived synced']);
  sheet.rows = [HEAD, line(1, { status: 'archived' }), line(2, { price: 'hỏng' })];
  await manage('/korean/sync', {});
  assert.deepEqual(await status(manage), ['KR-001 archived synced', 'KR-002 archived error']);
  sheet.rows = [HEAD, line(2)];
  await manage('/korean/sync', {});
  sheet.rows = [HEAD, line(1), line(2)];
  await manage('/korean/sync', {});
  assert.deepEqual(await status(manage), ['KR-001 published synced', 'KR-002 archived synced'], 'bài có lại trong Sheet thì theo Sheet');
});

test('Publish bị chặn khi thiếu dữ liệu hoặc Polar từ chối; chưa có sản phẩm thì tự tạo', async (t) => {
  const { sheet, manage, call, mode, products, sqlite } = await setup(t, { sync: false });
  sheet.rows = [HEAD, line(1, { status: 'draft' }), line(2, { status: 'draft' })];
  mode.write = 403;
  await manage('/korean/sync', {});
  const refused = await manage('/korean/lessons/KR-001/publish', {});
  assert.deepEqual([refused.status, refused.data.error], [424, 'missing_polar_product_scope']);
  assert.deepEqual((await call('/api/korean/lessons')).data.lessons, []);
  mode.write = 201;
  assert.equal((await manage('/korean/lessons/KR-001/publish', {})).status, 200);
  assert.deepEqual([...products.values()].map((row) => [row.metadata.lesson_id, row.prices[1].price_amount]), [['KR-001', 200000]]);
  for (const [column, value, error] of [['content_markdown', ' ', 'empty_content'], ['title', '', 'empty_content'], ['slug', '', 'bad_slug']]) {
    const old = sqlite.prepare(`SELECT ${column} AS v FROM korean_lessons WHERE lesson_id = 'KR-002'`).get().v;
    sqlite.prepare(`UPDATE korean_lessons SET ${column} = ? WHERE lesson_id = 'KR-002'`).run(value);
    assert.equal((await manage('/korean/lessons/KR-002/publish', {})).data.error, error);
    sqlite.prepare(`UPDATE korean_lessons SET ${column} = ? WHERE lesson_id = 'KR-002'`).run(old);
  }
  assert.equal((await call('/api/korean/lessons')).data.lessons.length, 1);
});

test('mở bán tất cả: chỉ lấy bản nháp, bài hỏng được báo riêng, bài đã gỡ giữ nguyên', async (t) => {
  const { sheet, manage, sqlite, call } = await setup(t, { sync: false });
  sheet.rows = [HEAD, ...[1, 2, 3].map((n) => line(n, { status: 'draft' }))];
  await manage('/korean/sync', {});
  await manage('/korean/lessons/KR-003/archive', {});
  sqlite.prepare("UPDATE korean_lessons SET content_markdown = '' WHERE lesson_id = 'KR-002'").run();
  assert.deepEqual((await manage('/korean/publish-all', {})).data.results, [{ id: 'KR-001', status: 'published' }, { id: 'KR-002', status: 'error', error: 'empty_content' }]);
  assert.deepEqual(await status(manage), ['KR-001 published synced', 'KR-002 draft synced', 'KR-003 archived synced']);
  for (const path of ['/korean/publish-all', '/korean/lessons/KR-001/archive']) assert.equal((await call(`/super-prompt-admin/api${path}`, { body: {} })).status, 401);
});

test('xem trước: chỉ quản trị viên đọc được bản nháp, trang công khai vẫn khóa', async (t) => {
  const { sheet, manage, call, buy, read } = await setup(t);
  const { cookie } = await buy(2);
  sheet.rows = [HEAD, line(1, { status: 'draft' }), line(2)];
  await manage('/korean/sync', {});
  const seen = await manage('/korean/lessons/KR-001');
  assert.deepEqual([seen.status, seen.data.lesson.body, seen.data.lesson.status], [200, '# NOI-DUNG-1', 'draft']);
  for (const other of ['', cookie, cookie.replace('kr_rental', 'sp_admin_session')]) {
    const res = await call('/super-prompt-admin/api/korean/lessons/KR-001', { cookie: other });
    assert.deepEqual([res.status, res.text.includes('NOI-DUNG')], [401, false]);
  }
  assert.equal((await read(1)).status, 404);
  assert.equal((await manage('/korean/lessons/KR-009')).status, 404);
});

test('đồng bộ lại không đổi updated_at của bài không đổi, để lastmod trong sitemap đúng', async (t) => {
  const { manage, sheet, sqlite, pass, now } = await setup(t);
  const times = () => sqlite.prepare('SELECT updated_at AS at FROM korean_lessons ORDER BY lesson_id').all().map(({ at }) => at);
  const [before] = times();
  pass(600);
  sheet.rows[2] = line(2, { body: '# NOI-DUNG-MOI' });
  await manage('/korean/sync', {});
  assert.deepEqual(times(), [before, now()]);
});

test('lưu trong trang quản trị: chặn khách và bản cũ, đồng bộ giữ bản đã sửa tới khi Sheet đổi', async (t) => {
  const { manage, call, sheet, buy, read } = await setup(t);
  const get = async () => (await manage('/korean/lessons/KR-001')).data.lesson;
  const old = await get();
  const text = { title: 'Tên mới', level: 'TOPIK 5', topic: 'Kinh tế', summary: 'Mô tả', body: '## BAN-SUA', updatedAt: old.updatedAt };
  assert.equal((await call('/super-prompt-admin/api/korean/lessons/KR-001/save', { body: text })).status, 401);
  assert.equal((await manage('/korean/lessons/KR-001/save', { ...text, body: ' ' })).data.error, 'empty_content');
  assert.equal((await manage('/korean/lessons/KR-001/save', { ...text, title: 'a'.repeat(201) })).data.error, 'too_long');
  assert.equal((await manage('/korean/lessons/KR-001/save', text)).data.lesson.body, '## BAN-SUA');
  assert.equal((await manage('/korean/lessons/KR-001/save', text)).data.error, 'stale');
  assert.equal((await read(1)).text.includes('BAN-SUA'), false);
  const { cookie } = await buy(1);
  assert.equal((await read(1, cookie)).data.lesson.body, '## BAN-SUA');
  await manage('/korean/sync', {});
  assert.deepEqual([(await get()).body, (await get()).edited], ['## BAN-SUA', 1]);
  sheet.rows[1] = line(1, { body: '# SHEET-MOI' });
  await manage('/korean/sync', {});
  assert.deepEqual([(await get()).body, (await get()).edited], ['# SHEET-MOI', 0]);
  assert.equal((await manage('/korean/lessons/KR-001/sync-polar', {})).status, 200);
});

test('bộ vẽ: I. rồi 1. rồi a) rồi gạch đầu dòng; bảng ASCII thẳng cột với chữ Hàn', async () => {
  const window = { SP: {} };
  new Function('window', readFileSync(new URL('../site/sp/lesson.js', import.meta.url), 'utf8'))(window);
  const { outline, wire } = window.SP;
  const blocks = outline('# KR-001 · Tên\n\n## 1. Mục tiêu\n- Ý rời\n\n## 2. Ngữ pháp\n1. **Một**\n   - Sắc thái\n   - Ví dụ\n2. Hai\n   - Chỉ một ý\n\n### ① Con\n#### Nhỏ\n| A | B |\n| :--- | --- |\n| 경기 | x |');
  assert.deepEqual(blocks.map(({ label, kind }) => label ?? kind), ['I.', '-', 'II.', '1.', 'a)', 'b)', '2.', '-', '1.', 'a)', 'table']);
  const width = (text) => [...text].reduce((sum, c) => sum + (/[\u4e00-\u9fff\uac00-\ud7a3]/.test(c) ? 2 : 1), 0);
  const lines = wire([['Từ vựng', 'Hanja', 'Nghĩa'], ['경기 침체', '景氣沈滯', 'Suy thoái kinh tế '.repeat(8)]]);
  assert.ok(lines[1].includes('TỪ VỰNG'));
  assert.deepEqual([new Set(lines.map(width)).size, width(lines[0]) <= 92], [1, true]);
});
