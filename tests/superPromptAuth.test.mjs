import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { build } from 'esbuild';

const ORIGIN = 'https://shday.app';
const PROJECT = JSON.parse(readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8')).projectId;
const ADMIN = 'admin@example.com';
const b64 = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
const sha = async (value) => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))).toString('hex');
const keys = async () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const google = await keys();
const attacker = await keys();
const bundle = (await build({ entryPoints: [new URL('../worker/gateway.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', target: 'es2022', logLevel: 'silent' })).outputFiles[0].text;

/** Gateway thật, D1 trong bộ nhớ, Google giả ở tầng fetch. stillhere luôn nói "là admin". */
async function setup(t, { admins = [ADMIN], jwksDown = false } = {}) {
  let clock = 1_800_000_000;
  t.mock.method(Date, 'now', () => clock * 1000);
  t.mock.method(console, 'error', () => {});
  const jwk = { ...(await crypto.subtle.exportKey('jwk', google.publicKey)), kid: 'k1' };
  t.mock.method(globalThis, 'fetch', async () => (jwksDown ? new Response('', { status: 500 }) : Response.json({ keys: [jwk] }, { headers: { 'cache-control': 'max-age=3600' } })));
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const name of ['0019_super_prompt_rentals', '0020_super_prompt_library', '0021_super_prompt_admin_sso', '0022_super_prompt_topics_sync', '0023_super_prompt_sync_runs']) sqlite.exec(readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), 'utf8'));
  for (const email of admins) sqlite.prepare('INSERT INTO super_prompt_admins VALUES (?, 1)').run(await sha(email));
  const statement = (sql, values = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
    run: async () => sqlite.prepare(sql).run(...values),
  });
  const asked = [];
  const env = {
    PINNOTE_DB: { prepare: (sql) => statement(sql) },
    SHDAY: { fetch: async (request) => { asked.push(new URL(request.url).pathname); return Response.json({ ok: true }); } },
    ASSETS: { fetch: async (request) => {
      const name = { '/site/super-prompt-admin': 'KHU-QUAN-TRI', '/site/super-prompt-admin/sync-report': 'BAO-CAO', '/site/sp/login': 'MAN-DANG-NHAP', '/site/account': 'TAI-KHOAN' }[new URL(request.url).pathname];
      return new Response(name ?? 'none', { status: name ? 200 : 404, headers: { 'content-type': 'text/html' } });
    } },
  };
  const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(`${bundle}\n//${Math.random()}`).toString('base64')}`);
  const send = async (path, { cookie = '', body, origin = ORIGIN } = {}) => {
    const headers = { cookie, ...(body === undefined ? {} : { origin, 'content-type': 'application/json' }) };
    const res = await worker.fetch(new Request(ORIGIN + path, body === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(body) }), env, {});
    return { status: res.status, text: await res.text(), headers: res.headers };
  };
  const token = async (claims = {}, { key = google.privateKey, header = {} } = {}) => {
    const data = `${b64({ alg: 'RS256', kid: 'k1', ...header })}.${b64({
      aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`, sub: 'u1', iat: clock, auth_time: clock, exp: clock + 3600,
      email: ADMIN, email_verified: true, firebase: { sign_in_provider: 'google.com' }, ...claims,
    })}`;
    return `${data}.${Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(data))).toString('base64url')}`;
  };
  const signIn = async (idToken, options = {}) => send('/super-prompt-admin/auth/session', { body: { idToken }, ...options });
  return { send, token, signIn, sqlite, asked, pass: (sec) => { clock += sec; } };
}
const cookieOf = (res) => res.headers.get('set-cookie').split(';')[0];

test('trình duyệt sạch: hiện màn đăng nhập tại chỗ, đăng nhập xong vào được ngay', async (t) => {
  const { send, token, signIn, asked } = await setup(t);
  const guest = await send('/super-prompt-admin');
  assert.equal(guest.status, 401);
  assert.equal(guest.text, 'MAN-DANG-NHAP');
  assert.equal(guest.headers.get('location'), null);
  assert.match(guest.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  const res = await signIn(await token());
  assert.equal(res.status, 200, res.text);
  assert.match(res.headers.get('set-cookie'), /^sp_admin_session=[0-9a-f]{64}; Path=\/super-prompt-admin; Max-Age=43200; HttpOnly; Secure; SameSite=Lax$/);
  const inside = await send('/super-prompt-admin', { cookie: cookieOf(res) });
  assert.equal(inside.status, 200);
  assert.equal(inside.text, 'KHU-QUAN-TRI');
  assert.equal((await send('/super-prompt-admin/api/overview', { cookie: cookieOf(res) })).status, 200);
  assert.deepEqual(asked, [], 'không phụ thuộc /admin-only');
});

test('trang /account: CSP cho Google và không bao giờ trả 304 với CSP cũ', async (t) => {
  const { send } = await setup(t);
  const page = await send('/account');
  assert.deepEqual([page.status, page.text], [200, 'TAI-KHOAN']);
  assert.match(page.headers.get('content-security-policy'), /script-src 'self' https:\/\/apis\.google\.com/);
  assert.match(page.headers.get('cache-control'), /no-store/);
  assert.equal(page.headers.get('etag'), null);
});

test('trang con Sync report dùng chung phiên, khách chỉ thấy màn đăng nhập', async (t) => {
  const { send, token, signIn } = await setup(t);
  for (const cookie of ['', `sp_admin_session=${'0'.repeat(64)}`]) {
    const guest = await send('/super-prompt-admin/sync-report', { cookie });
    assert.deepEqual([guest.status, guest.text], [401, 'MAN-DANG-NHAP']);
    assert.equal((await send('/super-prompt-admin/api/sync-report', { cookie })).status, 401);
  }
  const cookie = cookieOf(await signIn(await token()));
  const inside = await send('/super-prompt-admin/sync-report', { cookie });
  assert.deepEqual([inside.status, inside.text], [200, 'BAO-CAO']);
  assert.match(inside.headers.get('cache-control'), /no-store/);
  assert.equal((await send('/super-prompt-admin/api/sync-report', { cookie })).status, 200);
  assert.equal((await send('/super-prompt-admin/sync-report/', { cookie })).headers.get('location'), '/super-prompt-admin/sync-report');
  assert.equal((await send('/super-prompt-admin/khac', { cookie })).status, 404);
});

test('token sai ở bất kỳ điểm nào đều bị từ chối', async (t) => {
  const { token, signIn, sqlite } = await setup(t);
  const now = 1_800_000_000;
  const bad = {
    'chữ ký của người khác': await token({}, { key: attacker.privateKey }),
    'khóa lạ': await token({}, { header: { kid: 'k2' } }),
    'alg none': `${b64({ alg: 'none', kid: 'k1' })}.${b64({ email: ADMIN })}.`,
    'sai dự án': await token({ aud: 'du-an-khac' }),
    'sai nơi cấp': await token({ iss: 'https://evil.com' }),
    'hết hạn': await token({ exp: now - 1 }),
    'phiên Google cũ': await token({ auth_time: now - 301 }),
    'email chưa xác minh': await token({ email_verified: false }),
    'không phải Google': await token({ firebase: { sign_in_provider: 'password' } }),
    'rác': 'a.b.c',
  };
  for (const [name, value] of Object.entries(bad)) {
    const res = await signIn(value);
    assert.equal(res.status, 401, name);
    assert.equal(res.headers.get('set-cookie'), null, name);
  }
  const good = await token();
  const [head, , tail] = good.split('.');
  assert.equal((await signIn(`${head}.${b64({ aud: PROJECT, email: ADMIN })}.${tail}`)).status, 401, 'sửa nội dung sau khi ký');
  assert.equal((await signIn(good, { origin: 'https://evil.com' })).status, 403);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM super_prompt_admin_sessions').get().n, 0);
});

test('ngoài danh sách, danh sách trống hoặc Google lỗi thì không mở', async (t) => {
  const listed = await setup(t);
  assert.equal((await listed.signIn(await listed.token({ email: 'nguoi-khac@example.com' }))).status, 403);
  t.mock.restoreAll();
  const none = await setup(t, { admins: [] });
  assert.equal((await none.signIn(await none.token())).status, 403);
  t.mock.restoreAll();
  const down = await setup(t, { jwksDown: true });
  assert.equal((await down.signIn(await down.token())).status, 503);
});

test('hết 12 giờ, đăng xuất, hoặc bị gỡ khỏi danh sách thì mất quyền ngay', async (t) => {
  const { send, token, signIn, sqlite, pass } = await setup(t);
  const status = async (cookie) => (await send('/super-prompt-admin/api/overview', { cookie })).status;
  const first = cookieOf(await signIn(await token()));
  pass(12 * 3600 - 1);
  assert.equal(await status(first), 200);
  pass(1);
  assert.equal(await status(first), 401);
  const second = cookieOf(await signIn(await token()));
  const third = cookieOf(await signIn(await token()));
  const out = await send('/super-prompt-admin/auth/logout', { cookie: second, body: {} });
  assert.match(out.headers.get('set-cookie'), /^sp_admin_session=; Path=\/super-prompt-admin; Max-Age=0;/);
  assert.equal(await status(second), 401);
  assert.equal(await status(third), 200, 'đăng xuất máy này không đứt máy khác');
  assert.ok(!JSON.stringify(sqlite.prepare('SELECT * FROM super_prompt_admin_sessions').all()).includes(third.split('=')[1]), 'D1 chỉ giữ mã băm');
  sqlite.exec('DELETE FROM super_prompt_admins');
  assert.equal(await status(third), 401);
});

test('hai khu tách hẳn: đăng xuất bên này không ảnh hưởng bên kia, cookie không dùng chéo', async (t) => {
  const { send, token, signIn } = await setup(t);
  const mine = cookieOf(await signIn(await token()));
  const out = await send('/admin-only/logout', { cookie: mine, body: {} });
  assert.ok(!(out.headers.get('set-cookie') ?? '').includes('sp_admin_session'));
  assert.equal((await send('/super-prompt-admin', { cookie: mine })).status, 200);
  assert.equal((await send('/admin-only/old-admin', { cookie: mine })).status, 401);
  for (const other of ['orange_google_session=a.b', 'sh_unified_auth=a.b', 'sh_account=x', `sp_admin_session=${'0'.repeat(64)}`]) {
    assert.equal((await send('/super-prompt-admin', { cookie: other })).status, 401, other.split('=')[0]);
  }
});

test('mọi nhãn trên các trang đều có chữ; nhãn lạ không làm hỏng trang', () => {
  const read = (name) => readFileSync(new URL(`../site/${name}`, import.meta.url), 'utf8');
  const nodes = [{ dataset: { t: 'khong-co' }, textContent: 'giữ nguyên' }];
  const document = { documentElement: {}, querySelectorAll: (query) => (query === '[data-t]' ? nodes : []), getElementById: () => ({ dataset: {} }) };
  const window = {};
  new Function('window', 'document', 'navigator', 'localStorage', read('sp/common.js'))(window, document, { language: 'en' }, { getItem: () => null, setItem() {} });
  window.SP.apply();
  assert.equal(nodes[0].textContent, 'giữ nguyên');
  assert.equal(window.SP.t('khong-co'), 'khong-co');
  const login = readFileSync(new URL('../src/superPromptLogin.ts', import.meta.url), 'utf8');
  assert.match(login, /provider\.addScope\('email'\)/, 'thiếu quyền email thì server không nhận ra admin');
  const keys = [read('index.html'), read('super-prompt-admin.html'), read('super-prompt-admin/sync-report.html'), read('rental-policy.html'), read('refund-request.html'), read('account.html'), read('sp/login.html')].flatMap((page) => [...page.matchAll(/data-(?:t|label)="(\w+)"/g)].map((match) => match[1]));
  for (const key of [...keys, ...[...login.matchAll(/'(login[A-Z]\w+)'/g)].map((match) => match[1]).filter((key) => key !== 'loginNote')]) assert.notEqual(window.SP.t(key), key, `thiếu chữ: ${key}`);
});
