import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createHmac, randomBytes } from 'node:crypto';
import { build } from 'esbuild';
import { planFromProduct, superPromptApi } from '../worker/superPrompt.ts';

const ORIGIN = 'https://shday.app';
const ORG = 'org-sp';
const PLAN = '11111111-1111-4111-8111-111111111111';
const SECRET = 'NOI-DUNG-TRA-PHI';
const product = (over = {}) => ({
  id: PLAN, name: '1 hour', organization_id: ORG, is_archived: false, is_recurring: false,
  metadata: { app: 'super-prompt', rental_hours: 1 }, prices: [{ amount_type: 'fixed', price_amount: 192, price_currency: 'usd' }, { amount_type: 'fixed', price_amount: 50000, price_currency: 'vnd' }], ...over,
});

function database() {
  const sqlite = new DatabaseSync(':memory:');
  for (const name of ['0019_super_prompt_rentals', '0020_super_prompt_library', '0024_super_prompt_rental_order', '0025_super_prompt_drm', '0026_super_prompt_usage', '0027_super_prompt_refund_requests', '0028_super_prompt_accounts', '0030_super_prompt_rental_prompt', '0032_super_prompt_refund_review']) sqlite.exec(readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), 'utf8'));
  sqlite.exec("INSERT INTO prompt_sources (id, label, kind, locator_hash) VALUES ('general', 'Chung', 'prompts', 'x')");
  const add = sqlite.prepare(`INSERT INTO prompts (id, source_id, topic_id, title, summary, preview_text, sanitized_body, source_hash, risk_level, publish_status, created_at, updated_at)
    VALUES (?, 'general', 'ui', ?, 'Tóm tắt', 'Xem trước', ?, ?, ?, ?, 1, 1)`);
  add.run('a', 'Prompt A', SECRET, 'a'.repeat(64), 'low', 'approved');
  add.run('nhap', 'Chờ duyệt', SECRET, 'b'.repeat(64), 'high', 'review_required');
  add.run('chan', 'Đã chặn', SECRET, 'c'.repeat(64), 'low', 'blocked');
  const statement = (sql, values = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
    run: async () => sqlite.prepare(sql).run(...values),
  });
  return { sqlite, prepare: (sql) => statement(sql) };
}

/** Server thật + D1 trong bộ nhớ + Polar giả ở tầng fetch. */
function setup(t) {
  let clock = 1_800_000_000;
  let number = 0;
  const checkouts = new Map();
  const mode = { down: false, rateAge: 3600 };
  t.mock.method(Date, 'now', () => clock * 1000);
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    if (mode.down) return new Response('{}', { status: 503 });
    const { pathname, hostname } = new URL(input);
    if (hostname === 'open.er-api.com') return Response.json({ result: 'success', time_last_update_unix: clock - mode.rateAge, rates: { VND: 26045.3 } });
    if (pathname === '/v1/products/') {
      return Response.json({ items: [product(), product({ id: 'x', organization_id: 'khac' }), product({ id: 'vkey', metadata: {} })] });
    }
    if (pathname === '/v1/checkouts/' && init.method === 'POST') {
      const id = `co-${number += 1}`;
      checkouts.set(id, { id, status: 'open', back: JSON.parse(init.body).success_url, currency: JSON.parse(init.body).currency, product_id: JSON.parse(init.body).products[0], url: `https://polar.sh/checkout/${id}` });
      return Response.json(checkouts.get(id), { status: 201 });
    }
    return Response.json(checkouts.get(pathname.split('/').pop()) ?? {}, { status: 200 });
  });
  const db = database();
  const env = { PINNOTE_DB: db, POLAR_ACCESS_TOKEN: 'x', POLAR_ORGANIZATION_ID: ORG, POLAR_ENV: 'production' };
  const send = async (path, { cookie = '', body, origin = ORIGIN } = {}) => {
    const url = new URL(`/api/super-prompt${path}`, ORIGIN);
    const headers = { cookie, ...(body === undefined ? {} : { origin }) };
    const res = await superPromptApi(new Request(url, body === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(body) }), env, url);
    const text = await res.text();
    return { status: res.status, text, data: JSON.parse(text), cookie: res.headers.get('set-cookie') };
  };
  const buy = async (cookie = '') => {
    const res = await send('/checkout', { body: { planId: PLAN, prompt: 'a' }, cookie });
    assert.equal(res.status, 200, res.text);
    return { id: `co-${number}`, cookie: res.cookie.split(';')[0], raw: res.cookie };
  };
  return { db, send, buy, checkouts, mode, pass: (sec) => { clock += sec; }, now: () => clock };
}

test('gói giờ chỉ nhận sản phẩm trả một lần có đủ metadata', () => {
  assert.deepEqual(planFromProduct(product()), { id: PLAN, name: '1 hour', hours: 1, amount: 50000, currency: 'VND' });
  assert.equal(planFromProduct(product({ prices: [{ amount_type: 'fixed', price_amount: 192, price_currency: 'usd' }] })).currency, 'USD');
  for (const over of [{ metadata: {} }, { metadata: { app: 'super-prompt' } }, { metadata: { app: 'super-prompt', rental_hours: -1 } },
    { metadata: { app: 'super-prompt', rental_hours: 3 } }, { metadata: { app: 'super-prompt', rental_hours: '24' } }, { is_archived: true }, { is_recurring: true }, { prices: [] }]) assert.equal(planFromProduct(product(over)), null);
});

test('khách chưa thuê không nhận được nội dung trả phí ở bất kỳ API nào', async (t) => {
  const { send } = setup(t);
  const catalog = await send('/catalog');
  assert.deepEqual(catalog.data.prompts, [{ id: 'a', topic: 'ui', topicEn: 'UI and UX', topicVi: 'Giao diện và trải nghiệm', title: 'Prompt A', summary: 'Tóm tắt' }]);
  assert.deepEqual(catalog.data.plans.map((plan) => plan.id), [PLAN]);
  for (const cookie of ['', `sp_rental=${'a'.repeat(64)}`, 'sp_rental=x']) {
    const res = await send('/prompts/a', { cookie });
    assert.equal(res.data.open, false);
    assert.equal('body' in res.data.prompt, false);
    assert.ok(!res.text.includes(SECRET) && !catalog.text.includes(SECRET));
  }
  for (const id of ['nhap', 'chan']) assert.equal((await send(`/prompts/${id}`)).status, 404, id);
});

test('trả tiền xong mới mở, đúng số giờ, hết giờ khóa cả API', async (t) => {
  const { send, buy, checkouts, pass, now } = setup(t);
  const order = await buy();
  assert.match(order.raw, /HttpOnly; Secure; SameSite=Lax/);
  assert.equal((await send('/rental/refresh', { body: {}, cookie: order.cookie })).data.active, false);
  assert.equal((await send('/prompts/a', { cookie: order.cookie })).data.open, false);

  checkouts.get(order.id).status = 'succeeded';
  const paid = await send('/rental/refresh', { body: {}, cookie: order.cookie });
  assert.equal(paid.data.active, true);
  assert.equal(paid.data.expiresAt, now() + 3600);
  const opened = await send('/prompts/a', { cookie: order.cookie });
  assert.equal(opened.data.prompt.body, SECRET);
  assert.deepEqual(Object.keys(opened.data.prompt).sort(), ['body', 'id', 'preview', 'summary', 'title', 'topic'], 'không có raw_body, source_hash hay cờ rủi ro');
  assert.equal((await send('/prompts/nhap', { cookie: order.cookie })).status, 404, 'đã thuê cũng không mở được bản chờ duyệt');

  pass(1800);
  assert.equal((await send('/rental/refresh', { body: {}, cookie: order.cookie })).data.expiresAt, now() + 1800, 'gọi lại không cộng thêm giờ');
  pass(1799);
  assert.equal((await send('/prompts/a', { cookie: order.cookie })).data.open, true);
  pass(1);
  const over = await send('/prompts/a', { cookie: order.cookie });
  assert.equal(over.data.open, false);
  assert.ok(!over.text.includes(SECRET));
  assert.equal((await send('/rental', { cookie: order.cookie })).data.active, false);
});

test('đang thuê thì không mua thêm được; hết giờ mới mua lại; trình duyệt khác không dùng ké', async (t) => {
  const { send, buy, checkouts, pass, now, db } = setup(t);
  const first = await buy();
  assert.equal(checkouts.get(first.id).currency, 'vnd');
  checkouts.get(first.id).status = 'succeeded';
  const { data } = await send('/rental/refresh', { body: {}, cookie: first.cookie });
  const again = await send('/checkout', { body: { planId: PLAN, prompt: 'a' }, cookie: first.cookie });
  assert.deepEqual([again.status, again.data.error, checkouts.size], [409, 'RENTAL_ACTIVE', 1]);
  pass(3599);
  assert.equal((await send('/checkout', { body: { planId: PLAN, prompt: 'a' }, cookie: first.cookie })).status, 409);
  pass(1);
  assert.equal(data.expiresAt, now());
  const second = await buy(first.cookie);
  assert.equal(second.cookie, first.cookie);
  checkouts.get(second.id).status = 'succeeded';
  assert.equal((await send('/rental/refresh', { body: {}, cookie: first.cookie })).data.expiresAt, now() + 3600, 'lượt sau đúng 1 giờ');
  const other = await buy();
  assert.notEqual(other.cookie, first.cookie);
  assert.equal((await send('/rental/refresh', { body: {}, cookie: other.cookie })).data.active, false);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM rental_sessions WHERE status = 'paid'").get().n, 2);
});

test('mỗi trình duyệt chỉ có một phiên thanh toán: mở lại trang cũ, đã trả thì chờ xác nhận, hỏng thì tạo mới', async (t) => {
  const { send, buy, checkouts, mode } = setup(t);
  const order = await buy();
  const ask = () => send('/checkout', { body: { planId: PLAN, prompt: 'a' }, cookie: order.cookie });
  assert.deepEqual([(await ask()).data.url, checkouts.size], [`https://polar.sh/checkout/${order.id}`, 1]);
  checkouts.get(order.id).status = 'confirmed';
  assert.equal((await ask()).data.error, 'PAYMENT_PENDING');
  mode.down = true;
  assert.equal((await ask()).status, 502, 'Polar lỗi thì không mở lượt mới');
  mode.down = false;
  checkouts.get(order.id).status = 'expired';
  assert.deepEqual([(await ask()).status, checkouts.size], [200, 2]);
  // Hai tab bấm cùng lúc sau khi lượt cũ hỏng: chỉ một địa chỉ được trả ra.
  checkouts.get('co-2').status = 'expired';
  const both = await Promise.all([ask(), ask()]);
  assert.equal(new Set(both.filter((res) => res.status === 200).map((res) => res.data.url)).size, 1);
});

const bundle = (await build({ entryPoints: [new URL('../worker/gateway.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', target: 'es2022', logLevel: 'silent' })).outputFiles[0].text;

test('webhook order.paid qua cổng thật: mở đúng giờ, gửi lại không cộng thêm, sai chữ ký bị 403', async (t) => {
  const { send, buy, db, pass, now } = setup(t);
  db.sqlite.exec('CREATE TABLE processed_webhook_events (event_id TEXT PRIMARY KEY, event_type TEXT, received_at TEXT); CREATE TABLE polar_payments (google_sub TEXT, user_email TEXT, plan_id TEXT, expires_at TEXT, checkout_id TEXT, created_at TEXT)');
  const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(bundle).toString('base64')}`);
  const secret = `whsec_${randomBytes(24).toString('base64')}`;
  const env = { PINNOTE_DB: db, POLAR_WEBHOOK_SECRET: secret };
  const hook = async (data, { id = `msg-${Math.random()}`, type = 'order.paid', key = secret } = {}) => {
    const body = JSON.stringify({ type, data });
    const ts = String(now());
    const signature = `v1,${createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64')}`;
    const res = await worker.fetch(new Request(`${ORIGIN}/api/v1/payments/polar/webhook`, { method: 'POST', body, headers: { 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': signature } }), env, {});
    return { status: res.status, data: await res.json() };
  };
  const order = await buy();
  const paid = (over = {}) => ({ id: 'order-1', checkout_id: order.id, product_id: PLAN, product: { metadata: { app: 'super-prompt', rental_hours: '1' } }, ...over });
  const rental = async () => (await send('/rental', { cookie: order.cookie })).data;

  const forged = await hook(paid(), { key: 'whsec_sai' });
  assert.deepEqual([forged.status, forged.data.error.code], [403, 'INVALID_SIGNATURE']);
  for (const bad of [{ product: { metadata: {} } }, { product: { metadata: { app: 'super-prompt', rental_hours: '0' } } }, { product: { metadata: { app: 'super-prompt', rental_hours: '3' } } }, { product: null }, { product_id: 'khac' }, { checkout_id: 'la' }]) {
    assert.equal((await hook(paid(bad))).data.data.granted, false);
  }
  assert.equal((await hook(paid(), { type: 'order.created' })).data.data.granted, false);
  assert.equal((await rental()).active, false);

  const first = await hook(paid());
  assert.deepEqual([first.status, first.data.data.granted], [200, true]);
  const { expiresAt } = await rental();
  assert.equal(expiresAt, now() + 3600);
  pass(600);
  assert.equal((await hook(paid())).data.data.granted, false);
  await send('/rental/refresh', { body: {}, cookie: order.cookie });
  assert.equal((await rental()).expiresAt, expiresAt, 'webhook gửi lại không cộng thêm giờ');
  assert.equal(db.sqlite.prepare('SELECT order_id AS o FROM rental_sessions').get().o, 'order-1');
  pass(3000);
  assert.equal((await rental()).active, false);
});

test('tỷ giá chỉ để hiển thị; tỷ giá quá cũ thì bỏ', async (t) => {
  const { send, mode, pass } = setup(t);
  assert.equal((await send('/catalog')).data.rate.vndPerUsd, 26045.3);
  pass(4 * 3600);
  mode.rateAge = 4 * 86_400;
  assert.equal((await send('/catalog')).data.rate, null);
});

test('Polar lỗi hoặc sai sản phẩm thì không mở; lệnh ghi từ trang khác bị chặn', async (t) => {
  const { send, buy, checkouts, mode, db } = setup(t);
  const order = await buy();
  Object.assign(checkouts.get(order.id), { status: 'succeeded', product_id: 'san-pham-khac' });
  assert.equal((await send('/rental/refresh', { body: {}, cookie: order.cookie })).data.active, false);
  mode.down = true;
  const down = await send('/rental/refresh', { body: {}, cookie: order.cookie });
  assert.equal(down.status, 502);
  assert.equal((await send('/prompts/a', { cookie: order.cookie })).data.open, false);
  mode.down = false;
  assert.equal((await send('/checkout', { body: { planId: PLAN, prompt: 'a' }, origin: 'https://evil.com' })).status, 403);
  assert.equal((await send('/checkout', { body: { planId: '22222222-2222-4222-8222-222222222222', prompt: 'a' } })).status, 400);
  const row = db.sqlite.prepare('SELECT session_hash FROM rental_sessions').get();
  assert.ok(!order.cookie.includes(row.session_hash), 'chỉ lưu bản băm của cookie');
});

test('trang tĩnh không chứa nội dung prompt và không có dữ liệu mẫu', () => {
  for (const name of ['index.html', 'super-prompt-admin.html', 'sp/app.js', 'sp/admin.js', 'sp/common.js', 'sp/guard.js', 'sp/beacon.js', 'sp/access.js', 'sp/usage.js', 'rental-policy.html']) {
    const text = readFileSync(new URL(`../site/${name}`, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /innerHTML|insertAdjacentHTML|style="/, name);
  }
  const css = readFileSync(new URL('../site/sp/app.css', import.meta.url), 'utf8');
  assert.match(css, /--accent: #00a82d/);
  assert.doesNotMatch(css, /gradient|box-shadow: (?!none)|border-radius: (?!0)/);
});

test('trang công khai không còn chọn giờ và chỉ có đúng một nút thuê, trong trang của từng prompt', () => {
  const read = (name) => readFileSync(new URL(`../site/${name}`, import.meta.url), 'utf8');
  const [page, app] = [read('index.html'), read('sp/app.js')];
  assert.doesNotMatch(page + app + read('sp/common.js'), /Choose time|Choose your time|Chọn giờ|Chọn thời gian|pickTime|type: 'radio'/);
  assert.doesNotMatch(page, /Rent 1h|data-t="rent"/, 'thanh trên không có nút thuê');
  assert.match(page, /<div class="timer locked" id="timer">/);
  assert.equal(app.match(/onclick: rent\b/g).length, 1);
  assert.equal(app.match(/t\('rent'\)/g).length, 1);
});

test('nút khóa tiếng Hàn đứng ngay sau đồng hồ, có đủ hai ngôn ngữ và đủ tương phản', () => {
  const read = (name) => readFileSync(new URL(`../site/${name}`, import.meta.url), 'utf8');
  assert.match(read('index.html'), /<div class="status">\s*<div class="timer locked" id="timer">.*<\/div>\s*<a class="cta" href="\/korean-course"><span data-t="krCta">[^<]+<\/span><small data-t="krCtaPrice">[^<]+<\/small><\/a>\s*<\/div>/);
  for (const key of ['krCta', 'krCtaPrice']) assert.match(read('sp/common.js'), new RegExp(`${key}: \\['[^']+', '[^']+'\\]`));
  const rule = read('sp/home.css').match(/^\.cta \{.*\}$/m)[0];
  assert.match(rule, /background: #00a82d; color: #fff/);
  assert.ok(Number(rule.match(/font-size: (\d+)px/)[1]) >= 18.67 && /font-weight: 700/.test(rule), 'chữ trắng trên #00a82d cần cỡ chữ lớn, đậm');
  assert.doesNotMatch(rule, /radius|shadow/);
});

test('hướng dẫn không có nút thuê hay link; danh sách và khối giá đứng sau; API danh sách không có nội dung', async (t) => {
  const app = readFileSync(new URL('../site/sp/app.js', import.meta.url), 'utf8');
  const guide = app.slice(app.indexOf('function guidePart()'), app.indexOf('/** Phần 2:'));
  const common = readFileSync(new URL('../site/sp/common.js', import.meta.url), 'utf8');
  assert.match(guide, /SP\.flow\(/);
  assert.doesNotMatch(common.slice(common.indexOf('function flow('), common.indexOf('async function api(')), /onclick|'button'|href/);
  assert.doesNotMatch(guide, /onclick|'button'|href|rent\b|checkout/);
const page = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  assert.ok(page.indexOf('id="guide"') < page.indexOf('id="offer"') && page.indexOf('id="offer"') < page.indexOf('id="rental-terms"'), 'thứ tự: hướng dẫn, lưới thẻ, điều khoản');
  assert.doesNotMatch(page, /class="(?:app|side|list|nav)"/, 'không còn bố cục cột');
  const { send } = setup(t);
  const catalog = await send('/catalog');
  for (const prompt of catalog.data.prompts) assert.deepEqual(Object.keys(prompt).sort(), ['id', 'summary', 'title', 'topic', 'topicEn', 'topicVi']);
});

test('mục Rental terms không có nút thuê; thanh toán xong quay lại đúng prompt, địa chỉ lạ bị bỏ qua', async (t) => {
  const read = (name) => readFileSync(new URL(`../site/${name}`, import.meta.url), 'utf8');
  const app = read('sp/app.js');
  const terms = app.slice(app.indexOf('function termsPart()'), app.indexOf('/** Phần 1:'));
  assert.match(terms, /refundShort/);
  assert.doesNotMatch(terms, /'button'|onclick|t\('rent'\)|checkout|planPanel/);
  assert.match(app, /\$\('rental-terms'\)\.replaceChildren\(\.\.\.\[\.\.\.termsPart\(\), pastPart\(\)\]/);
  assert.match(read('index.html'), /href="\/#rental-terms"/);
  const { send, checkouts } = setup(t);
  await send('/checkout', { body: { planId: PLAN, prompt: 'a' } });
  assert.deepEqual([...checkouts.values()].map((row) => row.back), [`${ORIGIN}/?p=a&checkout_id={CHECKOUT_ID}`]);
  for (const prompt of ['x&next=https://evil.com', 'nhap', 'chan', '', undefined, 5]) assert.equal((await send('/checkout', { body: { planId: PLAN, prompt } })).data.error, 'UNKNOWN_PROMPT', String(prompt));
  assert.equal(checkouts.size, 1);
});

test('một lần trả chỉ mở đúng một prompt; prompt khác vẫn khóa ở API; lượt không rõ prompt không mở gì', async (t) => {
  const { db, send, buy, checkouts, pass, now } = setup(t);
  db.sqlite.exec("INSERT INTO prompts (id, source_id, topic_id, title, sanitized_body, preview_text, source_hash, risk_level, publish_status, created_at, updated_at) SELECT 'b', source_id, topic_id, 'Prompt B', 'NOI-DUNG-B', 'Xem trước B', source_hash, 'low', 'approved', 1, 1 FROM prompts WHERE id = 'a'");
  const order = await buy();
  checkouts.get(order.id).status = 'succeeded';
  const { data } = await send('/rental/refresh', { body: {}, cookie: order.cookie });
  assert.deepEqual(data.open, { a: now() + 3600 });
  assert.equal((await send('/prompts/a', { cookie: order.cookie })).data.prompt.body, SECRET);
  const other = await send('/prompts/b', { cookie: order.cookie });
  assert.equal(other.data.open, false);
  assert.ok(!other.text.includes('NOI-DUNG-B') && !('mark' in other.data));
  assert.equal((await send('/checkout', { body: { planId: PLAN, prompt: 'b' }, cookie: order.cookie })).data.error, 'RENTAL_ACTIVE', 'đang thuê thì chưa mua thêm');
  pass(3600);
  const second = await send('/checkout', { body: { planId: PLAN, prompt: 'b' }, cookie: order.cookie });
  assert.equal(second.status, 200);
  checkouts.get('co-2').status = 'succeeded';
  assert.deepEqual((await send('/rental/refresh', { body: {}, cookie: order.cookie })).data.open, { b: now() + 3600 });
  assert.equal((await send('/prompts/b', { cookie: order.cookie })).data.prompt.body, 'NOI-DUNG-B');
  assert.equal((await send('/prompts/a', { cookie: order.cookie })).data.open, false);
  db.sqlite.exec('UPDATE rental_sessions SET prompt_id = NULL');
  for (const id of ['a', 'b']) assert.equal((await send(`/prompts/${id}`, { cookie: order.cookie })).data.open, false);
});

test('mở trang thanh toán cho prompt A rồi đổi sang B thì được trang của B, không bị đưa về A', async (t) => {
  const { db, send, buy, checkouts } = setup(t);
  db.sqlite.exec("INSERT INTO prompts (id, source_id, topic_id, title, sanitized_body, source_hash, risk_level, publish_status, created_at, updated_at) SELECT 'b', source_id, topic_id, 'Prompt B', 'B', source_hash, 'low', 'approved', 1, 1 FROM prompts WHERE id = 'a'");
  const first = await buy();
  const b = await send('/checkout', { body: { planId: PLAN, prompt: 'b' }, cookie: first.cookie });
  assert.equal(b.data.url, 'https://polar.sh/checkout/co-2');
  assert.match(checkouts.get('co-2').back, /\?p=b&/);
  assert.equal((await send('/checkout', { body: { planId: PLAN, prompt: 'a' }, cookie: first.cookie })).data.url, 'https://polar.sh/checkout/co-1');
  assert.equal(checkouts.size, 2);
});
