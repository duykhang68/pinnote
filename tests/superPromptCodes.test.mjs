import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { build } from 'esbuild';

// Chạy qua cổng thật (gateway) với D1 trong bộ nhớ và Polar giả. Lỗi của Polar giả chép theo phản hồi thật.
const ORIGIN = 'https://shday.app';
const PLAN = '11111111-1111-4111-8111-111111111111';
const API = '/super-prompt-admin/api/prompt-codes';
const sha = (text) => createHash('sha256').update(text).digest('hex');
const bundle = (await build({ entryPoints: [new URL('../worker/gateway.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', target: 'es2022', logLevel: 'silent' })).outputFiles[0].text;

async function setup(t) {
  let clock = 1_800_000_000;
  const remote = new Map();
  const sent = [];
  /** mode: mã lỗi Polar trả về, 'timeout' (chưa tạo) hoặc 'lost' (đã tạo nhưng mất phản hồi). */
  const mode = { discounts: null };
  t.mock.method(Date, 'now', () => clock * 1000);
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    const { pathname, searchParams } = new URL(input);
    if (pathname === '/v1/products/') return Response.json({ items: [{ id: PLAN, name: 'Super Prompt - 1 hour', metadata: { app: 'super-prompt', rental_hours: '1' }, prices: [{ amount_type: 'fixed', price_amount: 192, price_currency: 'usd' }, { amount_type: 'fixed', price_amount: 50000, price_currency: 'vnd' }] }] });
    if (!pathname.startsWith('/v1/discounts/')) return Response.json({}, { status: 404 });
    const method = init.method ?? 'GET';
    sent.push({ method, pathname, version: init.headers['polar-version'], body: init.body ? JSON.parse(init.body) : null });
    if (mode.discounts === 'timeout') throw Object.assign(new Error('x'), { name: 'TimeoutError' });
    if (typeof mode.discounts === 'number') return Response.json({ error: 'insufficient_scope' }, { status: mode.discounts });
    if (method === 'GET') {
      const page = Number(searchParams.get('page'));
      const all = [...remote.values()];
      return Response.json({ items: all.slice((page - 1) * 2, page * 2), pagination: { total_count: all.length, max_page: Math.max(1, Math.ceil(all.length / 2)) } });
    }
    if (method === 'DELETE') return remote.delete(pathname.split('/').pop()) ? new Response(null, { status: 204 }) : Response.json({ error: 'ResourceNotFound' }, { status: 404 });
    const body = JSON.parse(init.body);
    const invalid = (msg) => Response.json({ detail: [{ loc: ['body', 'code'], msg }] }, { status: 422 });
    if (!/^[a-z0-9]+$/i.test(body.code)) return invalid('Value error, Code must contain only alphanumeric characters.');
    if ([...remote.values()].some((row) => row.code === body.code)) return invalid('Discount with this code already exists.');
    const row = { ...body, id: randomUUID(), redemptions_count: 0 };
    remote.set(row.id, row);
    if (mode.discounts === 'lost') throw Object.assign(new Error('x'), { name: 'TimeoutError' });
    return Response.json(row, { status: 201 });
  });
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const name of readdirSync(new URL('../migrations/', import.meta.url)).filter((file) => /^00(?:19|2\d|3\d)_super_prompt/.test(file)).sort()) sqlite.exec(readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8'));
  const admin = randomBytes(32).toString('hex');
  sqlite.prepare('INSERT INTO super_prompt_admins VALUES (?, 1)').run(sha('admin@example.com'));
  sqlite.prepare('INSERT INTO super_prompt_admin_sessions VALUES (?, ?, 1, ?)').run(sha(admin), sha('admin@example.com'), clock + 86_400 * 60);
  const statement = (sql, values = []) => ({ bind: (...next) => statement(sql, next), first: async () => sqlite.prepare(sql).get(...values) ?? null, all: async () => ({ results: sqlite.prepare(sql).all(...values) }), run: async () => sqlite.prepare(sql).run(...values) });
  const env = { PINNOTE_DB: { prepare: (sql) => statement(sql) }, POLAR_ACCESS_TOKEN: 'x', POLAR_ENV: 'production', ASSETS: { fetch: async () => new Response('', { status: 404 }) } };
  const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(`${bundle}\n//${Math.random()}`).toString('base64')}`);
  const call = async (method, path, body, { cookie = `sp_admin_session=${admin}`, origin = ORIGIN } = {}) => {
    const res = await worker.fetch(new Request(ORIGIN + path, { method, headers: { cookie, origin, 'cf-connecting-ip': '203.0.113.7' }, body: body && JSON.stringify(body) }), env, {});
    const text = await res.text();
    return { status: res.status, data: text ? JSON.parse(text) : null };
  };
  const make = (over = {}) => call('POST', API, { code: 'SALE10', type: 'percentage', value: 10, ...over });
  const list = async () => (await call('GET', API)).data;
  const rows = () => sqlite.prepare('SELECT * FROM super_prompt_codes ORDER BY created_at').all();
  return { call, make, list, rows, remote, sent, mode, env, sqlite, pass: (sec) => { clock += sec; }, now: () => clock };
}
const posted = (sent) => sent.filter((item) => item.method === 'POST');

test('tạo mã %: 10% gửi 1000 basis points, chỉ cho sản phẩm 1 giờ, Synced kèm mã Polar', async (t) => {
  const { make, list, sent, remote, now } = await setup(t);
  const res = await make({ code: ' sale10 ', maxRedemptions: 5, endsAt: now() + 86_400 });
  assert.deepEqual([res.status, res.data.status, res.data.code], [201, 'synced', 'SALE10']);
  const [{ body, version }] = posted(sent);
  assert.equal(version, '2027-01');
  assert.deepEqual([body.type, body.basis_points, body.duration, body.products, body.max_redemptions, body.ends_at], ['percentage', 1000, 'once', [PLAN], 5, new Date((now() + 86_400) * 1000).toISOString()]);
  assert.ok(!('amounts' in body));
  remote.get(res.data.polarId).redemptions_count = 3;
  const { codes: [row], plan, polarError } = await list();
  assert.deepEqual([row.status, row.polarId, row.redemptions, row.maxRedemptions, polarError, plan.amount, plan.currency], ['synced', res.data.polarId, 3, 5, null, 50000, 'VND']);
});

test('để trống mã thì server tự sinh mã dễ đọc; có nhập thì dùng đúng mã đã nhập', async (t) => {
  const { make, sent } = await setup(t);
  const made = [];
  for (const code of ['', '   ', undefined]) {
    const res = await make({ code });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.match(res.data.code, /^[A-HJ-NP-Z2-9]{8}$/);
    made.push(res.data.code);
  }
  assert.equal(new Set(made).size, 3);
  assert.equal((await make({ code: 'xmas200' })).data.code, 'XMAS200');
  assert.deepEqual(posted(sent).map(({ body }) => body.code), [...made, 'XMAS200']);
  for (const code of [null, 5, 'AB']) assert.equal((await make({ code })).data.error, 'bad_code');
});

test('tạo mã số tiền: gửi đúng số đồng VND, không nhân 100; bằng hoặc hơn giá thì chặn trước khi gọi Polar', async (t) => {
  const { make, sent } = await setup(t);
  assert.equal((await make({ code: 'GIAM10K', type: 'fixed', value: 10000, scope: 'organization' })).status, 201);
  const [{ body }] = posted(sent);
  assert.deepEqual([body.type, body.amounts, body.products], ['fixed', { vnd: 10000 }, null]);
  assert.ok(!('basis_points' in body));
  for (const value of [50000, 60000]) assert.deepEqual((await make({ code: 'QUA', type: 'fixed', value })).data.error, 'amount_too_high');
  assert.equal(posted(sent).length, 1);
});

test('dữ liệu sai bị từ chối, không gọi Polar, không lưu', async (t) => {
  const { make, rows, sent, now } = await setup(t);
  for (const [over, error] of [[{ code: 'AB' }, 'bad_code'], [{ code: 'SALE-10' }, 'bad_code'], [{ code: 'SALE_10' }, 'bad_code'], [{ value: 0 }, 'bad_value'], [{ value: 101 }, 'bad_value'], [{ value: 1.5 }, 'bad_value'], [{ value: '10' }, 'bad_value'],
    [{ type: 'free' }, 'bad_type'], [{ maxRedemptions: 0 }, 'bad_limit'], [{ endsAt: now() - 1 }, 'bad_dates'], [{ startsAt: now() + 900, endsAt: now() + 600 }, 'bad_dates'], [{ scope: 'x' }, 'bad_scope']]) {
    const res = await make(over);
    assert.deepEqual([res.status, res.data.error], [400, error]);
  }
  assert.deepEqual([rows().length, sent.length], [0, 0]);
});

test('thiếu quyền discounts: báo missing_polar_discount_scope, không lưu gì; danh sách không nói là Synced', async (t) => {
  const { make, list, rows, mode } = await setup(t);
  await make({ code: 'TRUOC' });
  mode.discounts = 403;
  const res = await make();
  assert.deepEqual([res.status, res.data.error], [424, 'missing_polar_discount_scope']);
  assert.equal(rows().length, 1);
  const { codes, polarError } = await list();
  assert.deepEqual([polarError, codes[0].status], ['missing_polar_discount_scope', 'error']);
  mode.discounts = null;
  assert.equal((await list()).codes[0].status, 'synced');
});

test('trùng mã: chặn ở D1, và khi mã chỉ có trên Polar thì báo trùng rồi bỏ chỗ đã giữ', async (t) => {
  const { make, rows, remote, sent } = await setup(t);
  const both = await Promise.all([make(), make()]);
  assert.deepEqual(both.map((res) => res.status).sort(), [201, 409]);
  assert.equal(posted(sent).length, 1);
  remote.set('x', { id: 'x', code: 'CUPOLAR' });
  const res = await make({ code: 'CUPOLAR' });
  assert.deepEqual([res.status, res.data.error, rows().length], [409, 'duplicate_code', 1]);
});

test('Polar mất phản hồi: không báo thành công; lần xem sau tự tìm lại đúng mã đã tạo', async (t) => {
  const { make, list, mode, rows } = await setup(t);
  mode.discounts = 'lost';
  const res = await make();
  assert.deepEqual([res.status, res.data.error, rows()[0].status, rows()[0].polar_discount_id], [424, 'polar_unavailable', 'error', null]);
  mode.discounts = null;
  const [row] = (await list()).codes;
  assert.equal(row.status, 'synced');
  assert.ok(row.polarId);
});

test('Polar không nhận được lệnh: hiện Error, tắt rồi tạo lại được', async (t) => {
  const { make, list, mode, call, rows } = await setup(t);
  mode.discounts = 'timeout';
  await make();
  mode.discounts = null;
  const [row] = (await list()).codes;
  assert.deepEqual([row.status, row.error], ['error', 'not_created']);
  assert.equal((await call('DELETE', `${API}/${row.id}`)).status, 200);
  assert.equal((await make()).status, 201);
  assert.deepEqual(rows().map((item) => item.status).sort(), ['disabled', 'synced']);
});

test('tắt mã: xóa trên Polar trước; Polar lỗi thì D1 giữ nguyên', async (t) => {
  const { make, call, mode, remote, rows, list, sqlite } = await setup(t);
  const { data: { id } } = await make();
  mode.discounts = 500;
  assert.equal((await call('DELETE', `${API}/${id}`)).data.error, 'polar_unavailable');
  assert.deepEqual([rows()[0].status, remote.size], ['synced', 1]);
  mode.discounts = null;
  assert.equal((await call('DELETE', `${API}/${id}`)).data.status, 'disabled');
  assert.deepEqual([rows()[0].status, remote.size], ['disabled', 0]);
  assert.equal((await call('DELETE', `${API}/${id}`)).status, 404);
  assert.equal((await list()).codes[0].status, 'disabled');
  assert.deepEqual(sqlite.prepare("SELECT action FROM audit_logs WHERE action LIKE 'code_%' ORDER BY id").all().map((row) => row.action), ['code_created', 'code_disabled']);
});

test('bị xóa hoặc đổi thẳng trên Polar thì hiện Error; đọc đủ mọi trang', async (t) => {
  const { make, list, remote } = await setup(t);
  const made = [];
  for (const code of ['MOT', 'HAI', 'BA0', 'BON', 'NAM']) made.push((await make({ code })).data.polarId);
  assert.ok((await list()).codes.every((row) => row.status === 'synced'));
  remote.delete(made[0]);
  remote.get(made[4]).code = null;
  const byCode = Object.fromEntries((await list()).codes.map((row) => [row.code, row.error]));
  assert.deepEqual(byCode, { MOT: 'missing_on_polar', HAI: null, BA0: null, BON: null, NAM: 'changed_on_polar' });
});

test('chưa đăng nhập hoặc gọi từ trang khác thì không đọc, không tạo, không tắt được', async (t) => {
  const { call, make, rows, sent } = await setup(t);
  const { data: { id } } = await make();
  const before = sent.length;
  const body = { code: 'HACK', type: 'percentage', value: 100 };
  for (const [method, path, input] of [['GET', API], ['POST', API, body], ['DELETE', `${API}/${id}`]]) assert.equal((await call(method, path, input, { cookie: '' })).status, 401);
  for (const [method, path, input] of [['POST', API, body], ['DELETE', `${API}/${id}`]]) assert.equal((await call(method, path, input, { origin: 'https://evil.example' })).status, 403);
  assert.deepEqual([rows().length, rows()[0].status, sent.length], [1, 'synced', before]);
});
