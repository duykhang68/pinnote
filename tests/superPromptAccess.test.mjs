import assert from 'node:assert/strict';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { build } from 'esbuild';
import { pathKey } from '../worker/superPromptUsage.ts';

// Chạy qua cổng thật (gateway) với D1 trong bộ nhớ và Polar giả. Mọi IP là dải dành cho tài liệu.
const ORIGIN = 'https://shday.app';
const PLAN = '11111111-1111-4111-8111-111111111111';
const BODY = 'NOI-DUNG-TRA-PHI';
const SECRET = `whsec_${randomBytes(24).toString('base64')}`;
const IP = '203.0.113.7';
const PROJECT = JSON.parse(readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8')).projectId;
const google = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', google.publicKey)), kid: 'k1' };
const sha = (text) => createHash('sha256').update(text).digest('hex');
const bundle = (await build({ entryPoints: [new URL('../worker/gateway.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', target: 'es2022', logLevel: 'silent' })).outputFiles[0].text;

async function setup(t) {
  let clock = 1_800_000_000;
  let number = 0;
  const checkouts = new Map();
  const book = new Map();
  const refunds = [];
  /** Các lệnh hoàn Polar thật sự đã ghi. */
  const ledger = [];
  const mode = { refund: 201, payments: 200 };
  t.mock.method(Date, 'now', () => clock * 1000);
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    const { pathname, hostname } = new URL(input);
    if (!hostname.endsWith('polar.sh') && hostname !== 'open.er-api.com') return Response.json({ keys: [jwk] }, { headers: { 'cache-control': 'max-age=3600' } });
    if (pathname === '/v1/payments/') {
      if (mode.payments !== 200) return Response.json({}, { status: mode.payments });
      const order = new URL(input).searchParams.get('order_id');
      return Response.json({ items: [{ id: `pay-${order}`, order_id: order }] });
    }
    if (hostname === 'open.er-api.com') return new Response('{}', { status: 500 });
    if (pathname === '/v1/products/') return Response.json({ items: [{ id: PLAN, name: '1 hour', is_archived: false, is_recurring: false, metadata: { app: 'super-prompt', rental_hours: '1' }, prices: [{ amount_type: 'fixed', price_amount: 50000, price_currency: 'vnd' }] }] });
    if (pathname === '/v1/refunds/') {
      if (init.method !== 'POST') return Response.json({ items: ledger.filter((row) => row.order_id === new URL(input).searchParams.get('order_id')) });
      const body = JSON.parse(init.body);
      if (mode.refund === 403) return Response.json({ error: 'insufficient_scope' }, { status: 403 });
      // Polar thật kiểm quyền trước, rồi mới báo thiếu trường.
      if (!body.order_id) return Response.json({ detail: [{ loc: ['body', 'order_id'], msg: 'Field required' }] }, { status: 422 });
      refunds.push(body);
      if (mode.refund === 'timeout') throw Object.assign(new Error('x'), { name: 'TimeoutError' });
      const made = { id: `refund-${refunds.length}`, status: mode.refundStatus ?? 'succeeded', order_id: body.order_id, amount: body.amount, currency: 'vnd', metadata: body.metadata };
      if (mode.refund === 201 || mode.refund === 'lost') ledger.push(made);
      if (mode.refund === 'lost') throw Object.assign(new Error('x'), { name: 'TimeoutError' });
      return Response.json(made, { status: mode.refund });
    }
    if (pathname === '/v1/orders/') {
      const query = new URL(input).searchParams;
      return Response.json({ items: [...book.values()].filter((row) => [...query].every(([name, value]) => name === 'limit' || row[name] === value)) });
    }
    if (pathname.startsWith('/v1/orders/') && mode.orders) return Response.json({}, { status: mode.orders });
    if (pathname.startsWith('/v1/orders/')) { const row = book.get(pathname.split('/').pop()); return Response.json(row ?? {}, { status: row ? 200 : 404 }); }
    if (init.method === 'POST') { const id = `co-${number += 1}`; checkouts.set(id, { id, status: 'open', product_id: PLAN, sent: JSON.parse(init.body), url: `https://polar.sh/${id}` }); return Response.json(checkouts.get(id)); }
    return Response.json(checkouts.get(pathname.split('/').pop()) ?? {});
  });
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON; CREATE TABLE processed_webhook_events (event_id TEXT PRIMARY KEY, event_type TEXT, received_at TEXT); CREATE TABLE polar_payments (google_sub TEXT, user_email TEXT, plan_id TEXT, expires_at TEXT, checkout_id TEXT, created_at TEXT); CREATE TABLE account_vaults (google_sub TEXT, email TEXT)');
  for (const name of readdirSync(new URL('../migrations/', import.meta.url)).filter((file) => /^00(?:19|2\d|3\d)_super_prompt/.test(file)).sort()) sqlite.exec(readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8'));
  sqlite.prepare(`INSERT INTO prompts (id, source_id, topic_id, title, sanitized_body, preview_text, source_hash, risk_level, publish_status, created_at, updated_at) VALUES ('p-${'a'.repeat(16)}', 'general', 'ui', 'Bài A', ?, 'Xem trước', ?, 'low', 'approved', 1, 1)`).run(BODY, 'a'.repeat(64));
  const admin = randomBytes(32).toString('hex');
  sqlite.prepare('INSERT INTO super_prompt_admins VALUES (?, 1)').run(sha('admin@example.com'));
  sqlite.prepare('INSERT INTO super_prompt_admin_sessions VALUES (?, ?, 1, ?)').run(sha(admin), sha('admin@example.com'), clock + 86_400 * 60);
  const statement = (sql, values = []) => ({ bind: (...next) => statement(sql, next), first: async () => sqlite.prepare(sql).get(...values) ?? null, all: async () => ({ results: sqlite.prepare(sql).all(...values) }), run: async () => sqlite.prepare(sql).run(...values) });
  const env = { PINNOTE_DB: { prepare: (sql) => statement(sql) }, POLAR_ACCESS_TOKEN: 'x', POLAR_ENV: 'production', POLAR_WEBHOOK_SECRET: SECRET, ASSETS: { fetch: async () => new Response('', { status: 404 }) } };
  const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(`${bundle}\n//${Math.random()}`).toString('base64')}`);
  const call = async (path, { body, cookie = '', ip = IP, origin = ORIGIN, headers = {}, raw } = {}) => {
    const res = await worker.fetch(new Request(ORIGIN + path, { method: body === undefined && raw === undefined ? 'GET' : 'POST', headers: { cookie, 'cf-connecting-ip': ip, ...(body === undefined ? {} : { origin }), ...headers }, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) }), env, {});
    const text = await res.text();
    return { status: res.status, text, data: text ? JSON.parse(text) : null, cookie: res.headers.get('set-cookie')?.split(';')[0], raw: res.headers.get('set-cookie') };
  };
  const hook = (type, data, { id = `evt-${Math.random()}`, key = SECRET } = {}) => {
    const raw = JSON.stringify({ type, data });
    return call('/api/v1/payments/polar/webhook', { raw, headers: { 'webhook-id': id, 'webhook-timestamp': String(clock), 'webhook-signature': `v1,${createHmac('sha256', key).update(`${id}.${clock}.${raw}`).digest('base64')}` } });
  };
  let orders = 0;
  /** Mua một lượt thật: mở thanh toán, Polar gửi order.paid. */
  const buy = async (options = {}) => {
    const res = await call('/api/super-prompt/checkout', { body: { planId: PLAN, prompt: `p-${'a'.repeat(16)}` }, ...options });
    assert.equal(res.status, 200, res.text);
    const order = { id: `order-${orders += 1}`, checkout_id: `co-${number}`, product_id: PLAN, product: { metadata: { app: 'super-prompt', rental_hours: '1' } }, currency: 'vnd' };
    checkouts.get(order.checkout_id).status = 'succeeded';
    const paid = await hook('order.paid', order);
    assert.equal(paid.data.data.granted, true);
    return { order, cookie: res.cookie ?? options.cookie };
  };
  const read = (cookie, options = {}) => call(`/api/super-prompt/prompts/p-${'a'.repeat(16)}`, { cookie, ...options });
  const manage = (path, body, cookie = `sp_admin_session=${admin}`) => call(`/super-prompt-admin/api${path}`, { cookie, body });
  const violate = (cookie, kinds, options = {}) => call('/api/super-prompt/drm', { cookie, body: { events: kinds.map((kind) => ({ kind })) }, ...options });
  /** Đơn trên sổ của Polar; không liên quan tới việc webhook đã tới hay chưa. */
  const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const record = (n, over = {}) => {
    const row = { id: uuid(n), status: 'paid', checkout_id: uuid(n + 500), product_id: PLAN, customer_id: 'khach-1', created_at: new Date(clock * 1000).toISOString(), currency: 'vnd', net_amount: 50000, refunded_amount: 0, refundable_amount: 50000,
      customer: { email: 'Khach@Example.com' }, product: { metadata: { app: 'super-prompt', rental_hours: '1' } }, ...over };
    book.set(row.id, row);
    return row;
  };
  const ask = (order, over = {}, options = {}) => call('/api/super-prompt/refund-request', { body: { order: order.id, email: 'khach@example.com', reason: 'provider_fault', accepted: true, ...over }, ...options });
  /** Đăng nhập như khách thật: Google ký token, server cấp cookie. */
  const login = async (email, claims = {}) => {
    const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const data = `${part({ alg: 'RS256', kid: 'k1' })}.${part({ aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`, sub: 'u1', iat: clock, auth_time: clock, exp: clock + 3600, email, email_verified: true, firebase: { sign_in_provider: 'google.com' }, ...claims })}`;
    return call('/api/super-prompt/account/session', { body: { idToken: `${data}.${Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', google.privateKey, new TextEncoder().encode(data))).toString('base64url')}` } });
  };
  const account = (cookie) => call('/api/super-prompt/account', { cookie });
  return { login, account, checkouts, record, ask, refunds, ledger, mode, book, sqlite, call, hook, buy, read, manage, violate, pass: (sec) => { clock += sec; }, now: () => clock };
}

test('hoàn tiền: (a) trả tiền mở 1 giờ, (b) đọc được, (c) order.refunded thu hồi ngay, gửi lại bị bỏ qua', async (t) => {
  const { hook, buy, read, call, manage, sqlite, now } = await setup(t);
  const { order, cookie } = await buy();
  const rental = await call('/api/super-prompt/rental', { cookie });
  assert.equal(rental.data.expiresAt, now() + 3600);
  const open = await read(cookie);
  assert.deepEqual([open.status, open.data.prompt.body, open.data.mark.length], [200, BODY, 8]);

  const refund = { ...order, status: 'refunded', refunded_amount: 50000 };
  const forged = await hook('order.refunded', refund, { key: 'whsec_gia' });
  assert.deepEqual([forged.status, forged.data.error.code], [403, 'INVALID_SIGNATURE']);
  assert.equal((await read(cookie)).status, 200, 'chữ ký giả không thu hồi được');

  const first = await hook('order.refunded', refund, { id: 'evt-1' });
  assert.deepEqual([first.status, first.data.data.revoked], [200, true]);
  const after = await read(cookie);
  assert.deepEqual([after.status, after.data.error], [403, 'RENT_REVOKED']);
  assert.ok(!after.text.includes(BODY));
  const again = await hook('order.refunded', refund, { id: 'evt-1' });
  assert.equal(again.data.data.duplicate, true);
  assert.equal((await hook('order.refunded', refund, { id: 'evt-2' })).data.data.revoked, false);
  assert.equal((await hook('order.paid', order, { id: 'evt-3' })).data.data.granted, false, 'order.paid gửi lại không mở lại được');
  assert.equal((await call('/api/super-prompt/rental/refresh', { cookie, body: {} })).data.active, false);
  assert.equal((await read(cookie)).status, 403);
  const { data } = await manage('/access');
  assert.deepEqual(data.audit.map((row) => [row.action, row.target, row.actor]), [['refund_revoked', order.id, 'polar']]);
  assert.equal(data.stats.refunded, 1);
  assert.equal(sqlite.prepare('SELECT status AS s FROM rental_sessions').get().s, 'closed');

  const next = await buy({ cookie });
  assert.equal((await read(next.cookie ?? cookie)).data.prompt.body, BODY, 'mua lượt mới thì đọc lại được');
});

test('hoàn một phần cũng thu hồi; refund.created chỉ tính khi tiền đã trả; hoàn trước khi order.paid tới', async (t) => {
  const { hook, buy, read, manage, call } = await setup(t);
  const one = await buy();
  assert.equal((await hook('refund.created', { id: 'r1', order_id: one.order.id, status: 'pending', amount: 15000 })).data.data.revoked, false);
  assert.equal((await read(one.cookie)).status, 200);
  assert.equal((await hook('refund.updated', { id: 'r1', order_id: one.order.id, status: 'succeeded', amount: 15000, currency: 'vnd' })).data.data.revoked, true);
  assert.equal((await read(one.cookie)).status, 403);
  const two = await buy({ ip: '198.51.100.9' });
  assert.equal((await hook('order.refunded', { ...two.order, status: 'partially_refunded', refunded_amount: 15000 })).data.data.revoked, true);
  assert.equal((await hook('order.refunded', { id: 'don-cua-san-pham-khac', checkout_id: 'khac', status: 'refunded' })).data.data.revoked, false);
  assert.deepEqual((await manage('/access')).data.audit.map((row) => row.action), ['refund_revoked', 'refund_revoked', 'refund_waiting']);

  const early = await call('/api/super-prompt/checkout', { body: { planId: PLAN, prompt: `p-${'a'.repeat(16)}` }, ip: '198.51.100.10' });
  const order = { id: 'order-som', checkout_id: early.data.url.split('/').pop(), product_id: PLAN, product: { metadata: { app: 'super-prompt', rental_hours: '1' } } };
  assert.equal((await hook('order.refunded', { ...order, status: 'refunded' })).data.data.revoked, true);
  assert.equal((await hook('order.paid', order)).data.data.granted, false);
  assert.equal((await read(early.cookie, { ip: '198.51.100.10' })).status, 403);
});

test('(d) vi phạm quá ngưỡng thì chặn IP và phiên; admin gỡ cấm thì vào lại được', async (t) => {
  const { buy, read, violate, manage, call, pass, sqlite, now } = await setup(t);
  const { cookie } = await buy();
  for (let i = 0; i < 12; i += 1) { assert.equal((await violate(cookie, ['blur', 'hidden'])).status, 200); pass(20); }
  assert.equal((await violate(cookie, ['copy', 'print', 'screenshot'])).data.points, 7, 'chuyển cửa sổ không tính điểm');
  pass(60);
  assert.equal((await violate(cookie, ['copy', 'copy'])).data.points, 9);
  const hit = await violate(cookie, ['copy']);
  assert.deepEqual([hit.status, hit.data.error, hit.data.until], [403, 'DRM_BLOCKED', now() + 24 * 3600]);

  for (const path of ['/catalog', '/rental', `/prompts/p-${'a'.repeat(16)}`]) assert.equal((await call(`/api/super-prompt${path}`, { cookie })).data.error, 'DRM_BLOCKED', path);
  assert.equal((await call('/api/super-prompt/catalog')).status, 403, 'bỏ cookie vẫn bị chặn theo IP');
  assert.equal((await read(cookie, { ip: '198.51.100.20' })).status, 403, 'đổi mạng vẫn bị chặn theo phiên');
  assert.equal((await call('/api/super-prompt/catalog', { ip: '198.51.100.20' })).status, 200, 'người khác không bị ảnh hưởng');

  const { data, text } = await manage('/access');
  assert.equal(data.blocks.length, 1);
  assert.deepEqual([data.blocks[0].hint, data.blocks[0].points, data.blocks[0].reason], ['203.0.*.*', 10, 'copy_limit']);
  assert.ok(!text.includes(IP) && !/salt|session_hash|ip_hash/.test(text), 'không trả IP thô hay muối');
  assert.ok(!JSON.stringify(sqlite.prepare('SELECT * FROM blocked_ips').all()).includes(IP));
  assert.equal((await manage('/access/lookup', { ip: IP })).data.code, data.blocks[0].code);
  assert.equal(hit.data.code, data.blocks[0].code.toUpperCase());

  assert.equal((await manage('/access/unblock', { id: data.blocks[0].id })).status, 200);
  assert.equal((await manage('/access/unblock', { id: data.blocks[0].id })).status, 404);
  assert.equal((await read(cookie)).data.prompt.body, BODY);
  pass(1);
  assert.equal((await violate(cookie, ['copy'])).data.points, 1, 'sau khi gỡ thì tính lại từ đầu');
  assert.deepEqual((await manage('/access')).data.audit.map((row) => [row.action, row.actor.split(':')[0]]), [['ip_unblocked', 'admin'], ['ip_blocked', 'system']]);
});

test('không phải người đang thuê thì không gây chặn được cho IP chung; sự kiện lạ bị từ chối; hết hạn tự mở', async (t) => {
  const { buy, violate, manage, call, pass, sqlite } = await setup(t);
  for (let i = 0; i < 20; i += 1) assert.equal((await violate(`sp_rental=${'b'.repeat(64)}`, ['screenshot'])).status, 200);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM drm_violations').get().n, 0);
  const { cookie } = await buy();
  for (const bad of [['la'], ['constructor'], [], Array(11).fill('copy')]) assert.equal((await violate(cookie, bad)).status, 400);
  assert.equal((await violate(cookie, ['copy'], { origin: 'https://evil.com' })).status, 403);
  assert.equal((await manage('/access/settings', { limit: 3, minutes: 5, hours: 1 })).status, 200);
  for (const bad of [{ limit: 0, minutes: 5, hours: 1 }, { limit: 3, minutes: 5 }, { limit: '3', minutes: 5, hours: 1 }]) assert.equal((await manage('/access/settings', bad)).status, 400);
  assert.equal((await violate(cookie, ['print'])).status, 403);
  pass(3600);
  assert.equal((await call('/api/super-prompt/catalog', { cookie })).status, 200);
});

test('xóa tài khoản: phải gõ đúng mã, thu hồi mọi lượt thuê; khách không gọi được API quản trị', async (t) => {
  const { buy, read, manage, violate, call, hook, sqlite } = await setup(t);
  const { cookie, order } = await buy();
  await violate(cookie, ['copy']);
  const [account] = (await manage('/access')).data.accounts;
  assert.deepEqual([account.rentals, account.points], [1, 1]);
  for (const [path, body] of [['/access/delete-account', { id: account.id, confirm: account.id.slice(0, 8) }], ['/access/unblock', { id: 1 }], ['/access/settings', {}]]) {
    assert.equal((await manage(path, body, cookie)).status, 401, path);
    assert.equal((await call(`/super-prompt-admin/api${path}`, { body })).status, 401);
  }
  for (const path of ['/access', '/usage']) assert.equal((await manage(path, undefined, cookie)).status, 401);
  assert.equal((await manage('/access/delete-account', { id: account.id, confirm: 'SAI' })).data.error, 'CONFIRM_MISMATCH');
  assert.equal((await manage('/access/delete-account', { id: account.id })).status, 400);
  assert.equal((await read(cookie)).status, 200);
  assert.equal((await manage('/access/delete-account', { id: account.id, confirm: account.id.slice(0, 8).toUpperCase() })).data.rentals, 1);
  const gone = await read(cookie);
  assert.ok(gone.data.open === false && !gone.text.includes(BODY));
  assert.equal((await hook('order.paid', order)).data.data.granted, false);
  assert.equal((await manage('/access')).data.accounts.length, 0);
  assert.equal(sqlite.prepare('SELECT order_id AS o FROM rental_sessions').get().o, order.id, 'giữ mã đơn để đối chiếu');
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM drm_violations').get().n, 0);
  assert.equal((await manage('/access/delete-account', { id: account.id, confirm: account.id.slice(0, 8) })).status, 404);
});

test('đường dẫn thống kê bỏ query, mã và email; khu quản trị không được đếm', () => {
  assert.equal(pathKey('/terms/?token=abc#x'), '/terms');
  assert.equal(pathKey('/'), '/');
  assert.equal(pathKey('/u/ai%40example.com/x'), '/u/:id/x');
  assert.equal(pathKey('/s/3f2b8c1d9e7a4f60b1c2d3e4'), '/s/:id');
  assert.equal(pathKey('/don/12345678'), '/don/:id');
  assert.equal(pathKey(`/prompts/p-${'a'.repeat(16)}`), `/prompts/p-${'a'.repeat(16)}`);
  for (const bad of ['', 'x', '/<script>', '/a b', '/admin-only/x', '/super-prompt-admin', '/api/x', `/${'a'.repeat(300)}`, 5, null]) assert.equal(pathKey(bad), null, String(bad));
});

test('Smart Report: đếm theo tài khoản và link, không nhận tài khoản giả, có giới hạn, không lưu dữ liệu nhạy cảm', async (t) => {
  const { call, buy, manage, sqlite, pass } = await setup(t);
  const track = (body, options = {}) => call('/api/telemetry/track', { body, headers: { 'user-agent': 'Mozilla/5.0 Safari' }, ...options });
  const first = await track({ path: '/?email=a@example.com', ref: 'news.example.com' });
  assert.equal(first.status, 204);
  assert.match(first.raw, /^sp_vid=[0-9a-f]{32}; Path=\/api\/telemetry; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/);
  assert.equal((await track({ path: '/' }, { cookie: first.cookie })).raw, null);
  await track({ path: '/', ms: 90_000 }, { cookie: first.cookie });
  const { cookie } = await buy();
  const { track: token } = (await call('/api/super-prompt/rental', { cookie })).data;
  await track({ path: `/prompts/p-${'a'.repeat(16)}`, account: token }, { cookie: first.cookie });
  await track({ path: '/', account: `${'f'.repeat(16)}.${'0'.repeat(32)}` }, { cookie: first.cookie });
  await track({ path: '/' }, { headers: { 'user-agent': 'Googlebot/2.1' } });

  const { data, text } = await manage('/usage');
  const renter = token.split('.')[0];
  assert.deepEqual(data.rows.map((row) => [row.account.slice(0, 2), row.path, row.title, row.hits, row.ms]), [['v-', '/', null, 3, 90_000], ['r-', `/prompts/p-${'a'.repeat(16)}`, 'Bài A', 1, 0]]);
  assert.equal(data.rows[1].account, `r-${renter}`);
  assert.deepEqual({ ...data.stats }, { hits: 4, active: 2, today: 4, rows: 2 });
  assert.deepEqual([data.top.path, data.referrers[0].host], ['/', 'news.example.com']);
  const stored = JSON.stringify([sqlite.prepare('SELECT * FROM usage_events').all(), sqlite.prepare('SELECT * FROM usage_user_route_stats').all()]);
  for (const secret of [IP, 'example.com?', 'a@example', first.cookie.split('=')[1], cookie.split('=')[1], 'Safari']) assert.ok(!stored.includes(secret) && !text.includes(secret), secret);

  for (const bad of [{ path: 'x' }, { path: '/admin-only' }, {}, { path: '/', ms: 'x' }]) assert.equal((await track(bad)).status, 400);
  assert.equal((await track({ path: '/' }, { origin: 'https://evil.com' })).status, 403);
  assert.equal((await call('/api/telemetry/track')).status, 405);
  assert.equal((await track({ path: '/', x: 'a'.repeat(3000) })).status, 413);
  let limited = 0;
  for (let i = 0; i < 70; i += 1) if ((await track({ path: '/' }, { cookie: first.cookie })).status === 429) limited += 1;
  assert.equal(limited, 14);
  for (let i = 0; i < 260; i += 1) { if (i % 50 === 0) pass(61); await track({ path: `/trang-${i}` }, { cookie: first.cookie }); }
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM usage_user_route_stats WHERE account_key LIKE 'v-%'").get().n, 200);
});

const verdict = (res) => [res.data.request.decision, res.data.request.rule, res.data.request.status];

test('hoàn tiền: đơn đã trả mà chưa từng mở thì tự hoàn đúng một lần, order.refunded đồng bộ trạng thái', async (t) => {
  const { record, ask, refunds, pass, hook, call, manage, sqlite } = await setup(t);
  const order = record(1);
  assert.deepEqual(verdict(await ask(order)), ['ineligible', 'still_opening', 'closed']);
  assert.equal(refunds.length, 0);
  pass(601);
  const done = await ask(order, { note: 'Không mở được' });
  assert.deepEqual(verdict(done), ['eligible', 'never_unlocked', 'refunded']);
  assert.deepEqual([refunds.length, refunds[0].order_id, refunds[0].reason, refunds[0].amount, refunds[0].metadata.rule, refunds[0].metadata.request_id], [1, order.id, 'service_disruption', 50000, 'never_unlocked', done.data.request.id]);
  assert.equal(done.data.request.syncedAt, null);
  assert.deepEqual(verdict(await ask(order, { reason: 'duplicate_payment' })), ['eligible', 'never_unlocked', 'refunded'], 'gửi lại chỉ nhận trạng thái cũ');
  assert.equal(refunds.length, 1);
  await hook('order.refunded', { id: order.id, checkout_id: order.checkout_id, status: 'refunded', refunded_amount: 50000 });
  assert.ok((await call(`/api/super-prompt/refund-request?id=${done.data.request.id}`)).data.request.syncedAt > 0);
  const { data } = await manage('/access');
  const listed = await manage('/refunds');
  const text = listed.text;
  assert.deepEqual([listed.data.requests[0].order, listed.data.requests[0].note, listed.data.requests[0].bucket, listed.data.polarError], [order.id, 'Không mở được', 'approved', null]);
  assert.ok(!/khach@example/i.test(text + JSON.stringify(sqlite.prepare('SELECT * FROM refund_requests').all())), 'không lưu email');
  assert.deepEqual(data.audit.map((row) => row.action), ['refund_sent', 'refund_eligible', 'refund_ineligible']);
});

test('hoàn tiền: trả trùng thì chỉ hoàn một đơn của cặp, thu hồi đúng lượt; ngoài 1 giờ hay khác khách thì không', async (t) => {
  const { record, ask, refunds, buy, read, pass, sqlite } = await setup(t);
  const paid = await buy();
  const first = record(1, { checkout_id: paid.order.checkout_id });
  sqlite.prepare('UPDATE rental_sessions SET order_id = ?').run(first.id);
  assert.deepEqual(verdict(await ask(first, { reason: 'duplicate_payment' })), ['ineligible', 'no_duplicate_found', 'closed']);
  record(9, { customer_id: 'khach-2', customer: { email: 'khac@example.com' } });
  assert.deepEqual(verdict(await ask(first, { reason: 'duplicate_payment' })), ['ineligible', 'no_duplicate_found', 'closed']);
  pass(1200);
  const rent = (order, prompt) => sqlite.prepare("INSERT INTO rental_sessions (checkout_id, order_id, session_hash, product_id, hours, status, created_at, prompt_id) VALUES (?, ?, 'khac', 'x', 1, 'paid', 1, ?)").run(order.checkout_id, order.id, prompt);
  const elsewhere = record(3);
  rent(elsewhere, `p-${'b'.repeat(16)}`);
  assert.deepEqual(verdict(await ask(first, { reason: 'duplicate_payment' })), ['ineligible', 'no_duplicate_found', 'closed'], 'mua hai prompt khác nhau không phải trả trùng');
  const second = record(2);
  rent(second, `p-${'a'.repeat(16)}`);
  const both = await Promise.all([ask(first, { reason: 'duplicate_payment' }), ask(second, { reason: 'duplicate_payment' })]);
  assert.equal(refunds.length, 1, 'gửi cùng lúc cũng chỉ hoàn một');
  assert.equal(refunds[0].reason, 'duplicate');
  assert.deepEqual(both.map((res) => res.data.request.decision).sort(), ['eligible', 'ineligible']);
  const kept = refunds[0].order_id === first.id ? second : first;
  assert.equal((await ask(kept, { reason: 'duplicate_payment' })).data.request.decision, 'ineligible');
  assert.equal(refunds.length, 1);
  if (refunds[0].order_id === first.id) assert.equal((await read(paid.cookie)).data.error, 'RENT_REVOKED');
});

test('hoàn tiền: đã mở thì chờ người xem; đã xem thì từ chối; sai email, sai sản phẩm, thiếu dữ liệu đều không hoàn', async (t) => {
  const { record, ask, refunds, buy, read, pass, call, sqlite, violate } = await setup(t);
  const { cookie, order: bought } = await buy();
  const order = record(1, { checkout_id: bought.checkout_id });
  pass(700);
  assert.deepEqual(verdict(await ask(order)), ['manual_review', 'rental_was_opened', 'waiting']);
  assert.equal((await read(cookie)).status, 200, 'chờ xét thì chưa thu hồi');
  assert.deepEqual(verdict(await ask(order, { reason: 'viewed' })), ['ineligible', 'time_viewed', 'closed']);
  const ip = { ip: '198.51.100.40' };
  assert.deepEqual(verdict(await ask(order, { email: 'khac@example.com' }, ip)), ['ineligible', 'not_matched', 'closed']);
  assert.deepEqual(verdict(await ask({ id: '00000000-0000-4000-8000-000000009999' }, {}, ip)), ['ineligible', 'not_matched', 'closed']);
  assert.deepEqual(verdict(await ask(record(3, { product: { metadata: { app: 'word-break' } } }), {}, ip)), ['ineligible', 'not_matched', 'closed']);
  assert.deepEqual(verdict(await ask(record(4, { status: 'partially_refunded', refunded_amount: 10000 }), {}, ip)), ['manual_review', 'order_not_plain_paid', 'waiting']);
  const old = record(5);
  old.created_at = new Date(Date.now() - 31 * 86_400_000).toISOString();
  assert.deepEqual(verdict(await ask(old, {}, ip)), ['manual_review', 'order_too_old', 'waiting']);
  for (const bad of [{ order: '' }, { order: '1 OR 1=1' }, { email: 'x' }, { reason: 'la' }, { reason: undefined }]) assert.equal((await ask(order, bad)).data.error, 'BAD_FORM');
  assert.equal((await ask(order, { accepted: false })).data.error, 'TERMS_NOT_ACCEPTED');
  assert.notEqual((await ask(order, {}, { origin: 'https://evil.com' })).status, 200);
  assert.equal(refunds.length, 0);
  const mine = (await call('/api/super-prompt/refund-request', { cookie })).data.orders;
  assert.equal(mine.length, 1);
  assert.equal((await call('/api/super-prompt/refund-request')).data.orders.length, 0);
  assert.equal((await call('/api/super-prompt/refund-request?id=x')).status, 404);
  assert.equal((await violate(cookie, ['print', 'print', 'print', 'print'])).status, 403);
  assert.equal((await call('/api/super-prompt/refund-request', { cookie })).status, 200, 'bị chặn vẫn gửi được yêu cầu');
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM refund_requests WHERE status IN ('refunding', 'refunded')").get().n, 0);
});

test('hoàn tiền: Polar từ chối hoặc không trả lời thì chờ người xem, không tự gửi lại; có giới hạn số lần', async (t) => {
  const { record, ask, refunds, mode, pass } = await setup(t);
  const [a, b] = [record(1), record(2, { customer_id: 'k2' })];
  const more = Array.from({ length: 8 }, (_, i) => record(20 + i, { customer_id: `k${i}` }));
  pass(700);
  for (const [status, code] of [[403, 'POLAR_NO_PERMISSION'], [500, 'POLAR_UNAVAILABLE']]) {
    mode.orders = status;
    const res = await ask(a, {}, { ip: '198.51.100.90' });
    assert.deepEqual([res.status, res.data.error], [424, code]);
  }
  mode.orders = 0;
  mode.refund = 403;
  assert.deepEqual(verdict(await ask(a)), ['manual_review', 'polar_rejected', 'waiting']);
  mode.refund = 'timeout';
  assert.deepEqual(verdict(await ask(b)), ['manual_review', 'polar_unknown', 'refunding']);
  mode.refund = 201;
  assert.deepEqual(verdict(await ask(b)), ['manual_review', 'polar_unknown', 'refunding'], 'không biết chắc thì không gửi lại');
  assert.equal(refunds.length, 1, 'lệnh bị từ chối vì thiếu quyền không tính');
  assert.deepEqual(verdict(await ask(a)), ['eligible', 'never_unlocked', 'refunded'], 'bị từ chối rõ ràng thì được thử lại');
  const out = [];
  for (const [i, order] of more.entries()) out.push((await ask(order, {}, { ip: `198.51.100.${100 + i}` })).data.request.rule);
  assert.deepEqual(out, [...Array(4).fill('never_unlocked'), ...Array(4).fill('daily_limit')]);
  assert.equal(refunds.length, 6);
  for (let i = 0; i < 2; i += 1) await ask(a);
  assert.equal((await ask(a)).status, 429);
});

test('tài khoản: đăng nhập Google cấp phiên riêng, không có quyền quản trị; token sai hoặc chưa xác minh bị từ chối', async (t) => {
  const { login, account, call, pass, sqlite } = await setup(t);
  assert.deepEqual((await account('')).data, { ok: true, signedIn: false });
  const res = await login('Khach@Example.com');
  assert.equal(res.status, 200, res.text);
  assert.match(res.raw, /^sp_user=[0-9a-f]{64}; Path=\/api\/super-prompt; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax$/);
  assert.deepEqual([(await account(res.cookie)).data.email, (await account(res.cookie)).data.orders], ['khach@example.com', []]);
  for (const path of ['/overview', '/access', '/prompts']) assert.equal((await call(`/super-prompt-admin/api${path}`, { cookie: res.cookie })).status, 401);
  const token = res.cookie.split('=')[1];
  assert.equal((await call('/super-prompt-admin/api/access', { cookie: `sp_admin_session=${token}` })).status, 401, 'không đổi tên cookie để vào quản trị được');
  assert.ok(!JSON.stringify(sqlite.prepare('SELECT * FROM super_prompt_user_sessions').all()).includes(token));
  for (const claims of [{ email_verified: false }, { aud: 'khac' }, { exp: 1 }, { firebase: { sign_in_provider: 'password' } }]) assert.equal((await login('khach@example.com', claims)).status, 401, JSON.stringify(claims));
  assert.equal((await call('/api/super-prompt/account/session', { body: { idToken: 'x.y.z' } })).status, 401);
  assert.equal((await call('/api/super-prompt/account/logout', { cookie: res.cookie, body: {}, origin: 'https://evil.com' })).status, 403);
  assert.equal((await call('/api/super-prompt/account/logout', { cookie: res.cookie, body: {} })).status, 200);
  assert.equal((await account(res.cookie)).data.signedIn, false);
  const again = await login('khach@example.com');
  pass(31 * 86_400);
  assert.equal((await account(again.cookie)).data.signedIn, false, 'hết hạn');
});

test('tài khoản: nối email, checkout, order, payment; order.refunded cập nhật; sự kiện tới trễ không kéo lùi', async (t) => {
  const { login, account, buy, hook, checkouts, mode, sqlite, call } = await setup(t);
  const user = (await login('khach@example.com')).cookie;
  mode.payments = 403;
  const { cookie, order } = await buy({ cookie: user });
  assert.equal(checkouts.get(order.checkout_id).sent.customer_email, 'khach@example.com', 'điền sẵn email cho Polar');
  const both = `${user}; ${cookie}`;
  const full = { ...order, status: 'paid', customer: { email: 'Khach@example.com' }, total_amount: 50000, invoice_number: 'SP-0001', created_at: '2027-01-15T08:00:00Z' };
  await hook('order.paid', full);
  let [row] = (await account(both)).data.orders;
  assert.deepEqual([row.match, row.email, row.checkoutId, row.orderId, row.paymentId, row.invoice, row.status, row.amount, row.currency, row.rental.active], ['ok', 'khach@example.com', order.checkout_id, order.id, null, 'SP-0001', 'paid', 50000, 'VND', true]);
  mode.payments = 200;
  [row] = (await account(user)).data.orders;
  assert.equal(row.paymentId, `pay-${order.id}`, 'có quyền thì tự bổ sung, và xem được từ trình duyệt khác');
  await hook('order.refunded', { ...full, status: 'refunded', refunded_amount: 50000 });
  await hook('order.paid', full);
  await hook('order.created', { ...full, status: 'pending' });
  [row] = (await account(both)).data.orders;
  assert.deepEqual([row.status, row.rental.active, row.refundedAt > 0], ['refunded', false, true]);
  assert.equal((await account(both)).data.orders.length, 1);
  const stored = JSON.stringify(sqlite.prepare('SELECT * FROM super_prompt_orders').all());
  assert.ok(!/khach@example/i.test(stored) && stored.includes('k***@example.com'));
  assert.equal((await hook('order.paid', { ...full, id: 'don-gia' }, { key: 'whsec_gia' })).status, 403);
  assert.equal((await hook('order.paid', { ...full, id: 'don-khac', checkout_id: 'co-khac', product: { metadata: { app: 'vkey' } } })).status, 200);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM super_prompt_orders').get().n, 1, 'đơn của sản phẩm khác không vào sổ');
  assert.equal((await call('/api/super-prompt/account', { cookie })).data.signedIn, false, 'cookie thuê không phải đăng nhập');
});

test('tài khoản: lệch email thì cảnh báo, che mã và không mở khóa; tìm đơn chỉ được khi đúng email', async (t) => {
  const { login, account, buy, hook, read, record, call, book } = await setup(t);
  const { cookie, order } = await buy();
  await hook('order.paid', { ...order, status: 'paid', customer: { email: 'mua@example.com' }, created_at: '2027-01-15T08:00:00Z' });
  const other = (await login('khac@example.com')).cookie;
  const [row] = (await account(`${other}; ${cookie}`)).data.orders;
  assert.deepEqual([row.match, row.email, row.paymentId], ['email_mismatch', 'm***@example.com', null]);
  assert.ok(row.checkoutId.endsWith('…') && row.orderId.endsWith('…'));
  assert.ok(!(await account(`${other}; ${cookie}`)).text.includes('mua@example.com'));
  assert.equal((await account(other)).data.orders.length, 0);
  assert.equal((await read(other)).data.open, false, 'đăng nhập không mở khóa');
  const buyer = (await login('mua@example.com')).cookie;
  assert.equal((await account(buyer)).data.orders[0].orderId, order.id);
  assert.equal((await read(buyer)).data.open, false, 'đúng email ở trình duyệt khác cũng không tự mở khóa');

  const lost = record(7, { customer: { email: 'mua@example.com' } });
  const find = (user, code) => call('/api/super-prompt/account/find', { cookie: user, body: { code } });
  assert.deepEqual([(await find('', lost.id)).status, (await find(other, lost.id)).data.error, (await find(buyer, 'x')).data.error], [401, 'EMAIL_MISMATCH', 'BAD_CODE']);
  assert.equal((await account(other)).data.orders.length, 0);
  assert.equal((await find(buyer, '00000000-0000-4000-8000-000000009999')).status, 404);
  assert.equal((await find(buyer, lost.id)).status, 200);
  assert.equal((await account(buyer)).data.orders.length, 2);
  record(8, { product: { metadata: { app: 'word-break' } } });
  assert.equal((await find(buyer, [...book.keys()].at(-1))).status, 404);
  for (let i = 0; i < 4; i += 1) await find(buyer, lost.id);
  assert.equal((await find(buyer, lost.id)).status, 429);
});

/** Khách đã mở được bài nhưng báo lỗi: luật không tự quyết, phải chờ admin. */
async function waiting(t) {
  const kit = await setup(t);
  const bought = await kit.buy();
  const order = kit.record(1, { checkout_id: bought.order.checkout_id });
  kit.sqlite.prepare('UPDATE rental_sessions SET order_id = ? WHERE checkout_id = ?').run(order.id, order.checkout_id);
  const { request } = (await kit.ask(order, { note: 'Bài bị trắng' })).data;
  assert.deepEqual([request.status, request.rule], ['waiting', 'rental_was_opened']);
  const list = async () => (await kit.manage('/refunds')).data;
  const act = (action, body = {}, cookie) => kit.manage(`/refunds/${request.id}/${action}`, body, cookie);
  const actions = () => kit.sqlite.prepare("SELECT action, actor FROM audit_logs WHERE action LIKE 'refund_%' ORDER BY id").all().map((row) => `${row.actor.split(':')[0]} ${row.action}`);
  return { ...kit, order, id: request.id, cookie: bought.cookie, list, act, actions };
}

test('Refunds: duyệt thì hoàn thật đúng một lần, khóa bài ngay, webhook xác nhận; cần phiên admin', async (t) => {
  const { act, list, refunds, order, id, read, cookie, hook, ask, actions, call } = await waiting(t);
  assert.equal((await act('approve', {}, 'sp_admin_session=sai')).status, 401);
  assert.equal((await act('approve', {}, cookie)).status, 401);
  assert.equal((await call(`/super-prompt-admin/api/refunds/${id}/approve`, { body: {}, origin: 'https://evil.example' })).status, 401);
  assert.equal(refunds.length, 0);
  assert.equal((await read(cookie)).status, 200);
  assert.deepEqual((await list()).requests.map((row) => [row.bucket, row.order]), [['pending', order.id]]);
  const both = await Promise.all([act('approve'), act('approve')]);
  assert.deepEqual(both.map((res) => res.status).sort(), [200, 409], 'bấm hai lần chỉ gửi một lệnh');
  assert.deepEqual([refunds.length, refunds[0].order_id, refunds[0].amount, refunds[0].metadata.idempotency_key], [1, order.id, 50000, id]);
  assert.equal((await read(cookie)).data.error, 'RENT_REVOKED');
  let [row] = (await list()).requests;
  assert.deepEqual([row.bucket, row.status, row.refundId, row.decidedRule, row.syncedAt], ['approved', 'refunded', 'refund-1', 'rental_was_opened', null]);
  await hook('order.refunded', { id: order.id, checkout_id: order.checkout_id, status: 'refunded', refunded_amount: 50000 });
  [row] = (await list()).requests;
  assert.ok(row.syncedAt > 0);
  assert.equal((await act('approve')).data.error, 'already_refunded');
  assert.equal((await act('reject', { note: 'muộn rồi' })).data.error, 'already_refunded');
  assert.equal((await ask(order)).data.request.status, 'refunded');
  assert.equal(refunds.length, 1);
  assert.deepEqual(actions(), ['customer refund_manual_review', 'admin refund_approved', 'admin refund_sent', 'polar refund_revoked']);
});

test('Refunds: từ chối cần lý do, không gọi Polar, khách không gửi lại để vượt qua; admin đổi ý thì duyệt được', async (t) => {
  const { act, list, refunds, order, ask, call, id, read, cookie, actions } = await waiting(t);
  assert.deepEqual([(await act('reject')).data.error, (await act('reject', { note: ' a ' })).status], ['bad_reason', 400]);
  assert.equal((await act('reject', { note: 'Đã đọc 40 phút' })).status, 200);
  assert.equal((await act('reject', { note: 'lần hai' })).data.error, 'not_pending');
  const [row] = (await list()).requests;
  assert.deepEqual([row.bucket, row.decidedNote, row.decidedRule], ['rejected', 'Đã đọc 40 phút', 'rental_was_opened']);
  const seen = await call(`/api/super-prompt/refund-request?id=${id}`);
  assert.equal(seen.data.request.rule, 'admin_rejected');
  assert.ok(!seen.text.includes('40 phút'), 'lý do chỉ admin thấy');
  assert.deepEqual((({ status, rule }) => [status, rule])((await ask(order)).data.request), ['closed', 'admin_rejected']);
  assert.equal((await read(cookie)).status, 200);
  assert.equal(refunds.length, 0);
  assert.equal((await act('approve')).data.status, 'refunded');
  assert.equal((await list()).requests[0].decidedRule, 'rental_was_opened');
  assert.ok(actions().includes('admin refund_rejected'));
});

test('Refunds: thiếu refunds:write thì báo rõ và không đổi thành đã hoàn', async (t) => {
  const { act, list, refunds, mode, read, cookie } = await waiting(t);
  mode.refund = 403;
  assert.equal((await list()).polarError, 'missing_polar_refund_scope');
  const res = await act('approve');
  assert.deepEqual([res.status, res.data.error], [424, 'missing_polar_refund_scope']);
  assert.equal((await list()).requests[0].status, 'waiting');
  assert.equal((await read(cookie)).status, 200);
  mode.refund = 201;
  assert.equal((await act('approve')).data.status, 'refunded');
  assert.equal(refunds.length, 1);
});

test('Refunds: mất phản hồi thì không gửi lại; đối chiếu tìm lệnh cũ, hoặc trả về chờ duyệt', async (t) => {
  const { act, list, refunds, ledger, mode, pass, read, cookie } = await waiting(t);
  mode.refund = 'timeout';
  assert.equal((await act('approve')).data.error, 'polar_unknown');
  assert.equal((await act('approve')).data.error, 'refund_in_progress');
  assert.equal((await list()).requests[0].bucket, 'pending');
  assert.equal((await act('check')).data.error, 'polar_unknown', 'chưa đủ 2 phút thì chưa kết luận');
  pass(121);
  assert.equal((await act('check')).data.status, 'waiting');
  mode.refund = 'lost';
  assert.equal((await act('approve')).data.error, 'polar_unknown');
  assert.equal((await act('check')).data.status, 'refunded');
  assert.deepEqual([refunds.length, ledger.length], [2, 1]);
  assert.equal((await read(cookie)).data.error, 'RENT_REVOKED');
});

test('Refunds: Polar đang xử lý thì chờ order.refunded; đơn đã hoàn trên Polar hoặc không có thì không gửi lệnh', async (t) => {
  const { act, list, refunds, mode, order, book, hook, read, cookie } = await waiting(t);
  book.delete(order.id);
  assert.equal((await act('approve')).data.error, 'order_not_found');
  book.set(order.id, order);
  mode.orders = 500;
  assert.equal((await act('approve')).data.error, 'polar_unavailable');
  mode.orders = null;
  mode.refundStatus = 'pending';
  assert.equal((await act('approve')).data.status, 'refunding');
  assert.equal((await read(cookie)).status, 200);
  assert.equal((await act('check')).data.status, 'refunding');
  await hook('order.refunded', { id: order.id, checkout_id: order.checkout_id, status: 'refunded', refunded_amount: 50000 });
  assert.equal((await list()).requests[0].status, 'refunded');
  assert.equal((await read(cookie)).data.error, 'RENT_REVOKED');
  assert.equal(refunds.length, 1);
});

test('Refunds: đơn đã hoàn ngay trên Polar thì ghi theo Polar; hai đơn trả trùng chỉ hoàn một', async (t) => {
  const { act, list, refunds, order, sqlite, record, manage } = await waiting(t);
  const twin = record(2);
  sqlite.prepare("INSERT INTO refund_requests (id, order_id, reason, decision, rule, status, pair_key, created_at, updated_at) VALUES (?, ?, 'duplicate_payment', 'eligible', 'duplicate_verified', 'refunded', ?, 1, 1)")
    .run(`${'0'.repeat(8)}-0000-4000-8000-${'9'.repeat(12)}`, twin.id, [order.id, twin.id].sort().join('|'));
  assert.equal((await act('approve')).data.error, 'pair_already_refunded');
  Object.assign(order, { status: 'refunded', refunded_amount: 50000 });
  assert.equal((await act('approve')).data.error, 'already_refunded');
  assert.equal((await list()).requests.find((row) => row.order === order.id).status, 'refunded');
  assert.equal(refunds.length, 0);
  assert.equal((await manage(`/refunds/${'1'.repeat(8)}-0000-4000-8000-${'1'.repeat(12)}/approve`, {})).status, 404);
});
