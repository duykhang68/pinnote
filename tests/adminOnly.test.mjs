import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import {
  collapseAdminBase, isAdminPath, isOldAdminPage, isPinnotePage, isSharedPath, loginUrl, renamedPath, sessionLoginAt, signInErrorUrl, stripAdminBase,
  toAdminCookie, toAdminUrl,
} from '../worker/adminOnly.ts';

test('đường dẫn dùng chung không bị nhầm với tên gần giống', () => {
  for (const p of ['/api/health', '/legal/privacy', '/q/abc', '/assets/x.js', '/terms', '/.well-known/a']) assert.equal(isSharedPath(p), true, p);
  for (const p of ['/', '/apix', '/quote', '/qua-ngon', '/shvoice', '/assetsx', '/admin', '/orange']) assert.equal(isSharedPath(p), false, p);
});

test('khu riêng chỉ khớp đúng tiền tố', () => {
  assert.equal(isAdminPath('/admin-only'), true);
  assert.equal(isAdminPath('/admin-only/blog'), true);
  assert.equal(isAdminPath('/admin-onlyx'), false);
  assert.equal(isAdminPath('/admin'), false);
  assert.equal(stripAdminBase('/admin-only/orange/a'), '/orange/a');
  assert.equal(stripAdminBase('/admin-only/home'), '/');
});

test('trang PinNote', () => {
  for (const p of ['/blog/x', '/pricing', '/pricing/', '/admin/ads']) assert.equal(isPinnotePage(p), true, p);
  for (const p of ['/orange', '/developers/app.js', '/healing-blog', '/']) assert.equal(isPinnotePage(p), false, p);
  assert.equal(renamedPath('/game/labubu'), '/word-break/labubu');
  assert.equal(renamedPath('/net-log-v2/x'), '/hsbc-sao-ke');
  assert.equal(renamedPath('/gamer'), null);
});

test('link nội bộ được gắn tiền tố, link khác giữ nguyên', () => {
  assert.equal(toAdminUrl('/chill?x=1#a'), '/admin-only/chill?x=1#a');
  assert.equal(toAdminUrl('/orange?x=1#a'), '/admin-only/old-admin/orange?x=1#a');
  assert.equal(toAdminUrl('/'), '/admin-only');
  assert.equal(toAdminUrl('https://shday.app/blog/'), '/admin-only/blog/');
  assert.equal(toAdminUrl('https://shday.app'), '/admin-only');
  for (const v of ['#top', 'app.js', '//evil.com/x', '/\\evil.com', 'https://example.com/a', 'https://shday.app.evil.com/a',
    'mailto:a@b.c', '/api/me', '/assets/a.js', '/admin-only/blog', 'data:image/png;base64,x']) assert.equal(toAdminUrl(v), v, v);
});

test('cookie có Path riêng đi theo đường dẫn mới', () => {
  assert.equal(toAdminCookie('a=1; Path=/orange; HttpOnly'), 'a=1; Path=/admin-only/old-admin/orange; HttpOnly');
  assert.equal(toAdminCookie('a=1; Path=/; HttpOnly'), 'a=1; Path=/; HttpOnly');
  assert.equal(toAdminCookie('a=1; Path=/api/x'), 'a=1; Path=/api/x');
});

test('đăng nhập chỉ quay về trong /admin-only', () => {
  assert.match(loginUrl('/admin-only/orange?a=1'), /returnTo=%2Fadmin-only%2Forange%3Fa%3D1$/);
  assert.match(loginUrl('//evil.com'), /returnTo=%2Fadmin-only$/);
  assert.match(loginUrl(`/admin-only/${'a'.repeat(300)}`), /returnTo=%2Fadmin-only$/);
});

test('developer.shday.app chỉ mở API và lượt kiểm tra deploy', async () => {
  const { isAllowed } = await import('../subdomain-gate/index.js');
  const ok = (path) => isAllowed(new URL(path, 'https://developer.shday.app'));
  for (const p of ['/api/health', '/api/v1/me', '/wallet?cb=1766600000']) assert.equal(ok(p), true, p);
  for (const p of ['/', '/wallet', '/wallet?cb=x', '/orangev2', '/scifi-log/about', '/apix']) assert.equal(ok(p), false, p);
});

test('tiền tố bị lặp được gộp lại', () => {
  assert.equal(collapseAdminBase('/admin-only/admin-only'), '/admin-only');
  assert.equal(collapseAdminBase('/admin-only/admin-only/'), '/admin-only/');
  assert.equal(collapseAdminBase('/admin-only/admin-only/admin-only/orange/x'), '/admin-only/orange/x');
  for (const p of ['/admin-only.', '/admin-only**.', '/admin-only/admin-only.']) assert.equal(collapseAdminBase(p), '/admin-only', p);
  for (const p of ['/admin-only', '/admin-only/orange', '/admin-only/file.js', '/blog.', '/admin-only/admin-onlyx', '/admin-only/a/admin-only']) assert.equal(collapseAdminBase(p), null, p);
});

const ORIGIN = 'https://shday.app';
const now = () => Math.floor(Date.now() / 1000);
const token = (payload) => `${Buffer.from(JSON.stringify(payload)).toString('base64url')}.sig`;
/** Cookie phiên SSO đăng nhập cách đây `age` giây. */
const session = (age) => `sh_unified_auth=${token({ iat: now() - age, name: 'Nguyễn' })}`;

/** Chạy gateway thật với stillhere và ASSETS giả lập. */
async function gateway({ isAdmin = true, logoutStatus = 200, callbackTo = '/admin-only/' } = {}) {
  const out = await build({
    entryPoints: [new URL('../worker/gateway.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', target: 'es2022', logLevel: 'silent',
  });
  const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
  const calls = [];
  const SHDAY = {
    async fetch(request) {
      const { pathname } = new URL(request.url);
      calls.push(`${request.method} ${pathname}`);
      if (pathname === '/api/admin/source-backup/status') return Response.json({ ok: isAdmin }, { status: isAdmin ? 200 : 401 });
      if (pathname === '/api/auth/google/callback') return new Response(null, { status: 303, headers: { location: callbackTo } });
      if (pathname === '/khong-co') return new Response('breadcrumb', { status: 404 });
      if (pathname !== '/api/auth/logout') return new Response('stillhere');
      const headers = new Headers();
      headers.append('set-cookie', 'sh_unified_auth=; Path=/; Max-Age=0');
      headers.append('set-cookie', 'orange_google_session=; Path=/; Max-Age=0');
      return new Response('{}', { status: logoutStatus, headers });
    },
  };
  const env = { SHDAY, ASSETS: { fetch: async () => new Response('none', { status: 404 }) } };
  const send = (path, headers = {}, method = 'GET') => worker.fetch(new Request(ORIGIN + path, { method, headers }), env, {});
  return { send, calls };
}
const typed = { 'sec-fetch-site': 'none', 'sec-fetch-mode': 'navigate' };
const inside = { 'sec-fetch-site': 'same-origin', 'sec-fetch-mode': 'navigate' };
const fromGoogle = { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate' };

test('đọc thời điểm đăng nhập từ cookie phiên', () => {
  assert.equal(sessionLoginAt(`a=1; sh_unified_auth=${token({ iat: 500, name: 'Đỗ' })}`), 500);
  assert.equal(sessionLoginAt(`orange_google_session=${token({ exp: 30 * 86400 + 700 })}`), 700);
  for (const c of ['', 'sh_unified_auth=', 'sh_unified_auth=%%.x', 'sh_account=abc', `sh_unified_auth=${token({ iat: '5' })}`]) assert.equal(sessionLoginAt(c), null, c);
});

test('mở thẳng /admin-only/ luôn hiện trang đăng nhập dù phiên cũ còn hạn', async () => {
  const { send } = await gateway();
  for (const path of ['/admin-only', '/admin-only/']) {
    assert.equal((await send(path, { ...typed, cookie: session(600) })).status, 401, path);
    assert.equal((await send(path, { cookie: session(600) })).status, 401, `${path} không có Sec-Fetch`);
    assert.equal((await send(path, { ...inside, cookie: session(600) })).status, 200, `${path} đi từ trong trang`);
  }
  const back = await send('/admin-only/', { ...fromGoogle, cookie: session(2) });
  assert.equal(back.status, 200);
  assert.match(await back.text(), /action="\/admin-only\/logout"/);
  assert.equal((await send('/admin-only/', { cookie: session(2) })).status, 200);
});

test('phiên quá 12 giờ, phiên không rõ tuổi và tài khoản thường không vào được', async () => {
  const { send } = await gateway();
  for (const path of ['/admin-only/', '/admin-only/orange']) {
    assert.equal((await send(path, { ...inside, cookie: session(13 * 3600) })).status, 401, path);
    assert.equal((await send(path, { ...inside, cookie: 'sh_account=abc' })).status, 401, path);
  }
  const user = await gateway({ isAdmin: false });
  assert.equal((await user.send('/admin-only/', { ...inside, cookie: session(5) })).status, 401);
});

test('URL sai là 404 với cả admin, không chuyển sang /admin-only', async () => {
  const { send } = await gateway();
  for (const path of ['/khong-co', '/orange', '/abc/xyz.html']) {
    const res = await send(path, { ...typed, cookie: session(5) });
    assert.equal(res.status, 404, path);
    assert.equal(res.headers.get('location'), null, path);
    assert.equal((await send(path, { ...inside, referer: `${ORIGIN}/`, cookie: session(5) })).status, 404, path);
  }
});

test('trang cũ trong /admin-only vẫn gọi được đường dẫn gốc', async () => {
  const { send } = await gateway();
  const call = { 'sec-fetch-site': 'same-origin', 'sec-fetch-mode': 'cors' };
  const res = await send('/orangev2/api/x?a=1', { ...call, cookie: session(5) }, 'POST');
  assert.equal(res.status, 307);
  assert.equal(res.headers.get('location'), '/admin-only/old-admin/orangev2/api/x?a=1');
  assert.equal((await send('/orange', { ...inside, referer: `${ORIGIN}/admin-only/chill`, cookie: session(5) })).status, 307);
  assert.equal((await send('/orange', { ...fromGoogle, referer: 'https://evil.com/admin-only/', cookie: session(5) })).status, 404);
  assert.equal((await send('/orangev2/api/x', call)).status, 404);
});

test('đăng xuất xoá cookie phiên và về trang đăng nhập', async () => {
  const { send, calls } = await gateway();
  const res = await send('/admin-only/logout', { ...inside, cookie: session(600) }, 'POST');
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/admin-only/?auth=logged_out');
  assert.equal(res.headers.getSetCookie().length, 2);
  assert.deepEqual(calls, ['POST /api/auth/logout']);
  const page = await send('/admin-only/?auth=logged_out', { ...inside, cookie: session(5) });
  assert.equal(page.status, 401);
  assert.match(await page.text(), /Đã đăng xuất/);
  assert.equal((await send('/admin-only/logout', { ...fromGoogle, cookie: session(5) }, 'POST')).status, 403);
  assert.equal((await send('/admin-only/logout', { cookie: session(5) }, 'POST')).status, 403);
  const broken = await gateway({ logoutStatus: 500 });
  assert.equal((await broken.send('/admin-only/logout', { ...inside, cookie: session(5) }, 'POST')).status, 502);
});

test('hủy hoặc lỗi đăng nhập Google quay về trang đăng nhập, không rơi vào 404', async () => {
  assert.equal(signInErrorUrl('/orangev2?auth=cancelled'), '/admin-only/?auth=cancelled');
  for (const v of ['', '/admin-only/', '/orangev2', '/orangev2x?auth=a', 'https://evil.com/orangev2?auth=a']) assert.equal(signInErrorUrl(v), null, v);
  const { send } = await gateway({ callbackTo: '/orangev2?auth=cancelled' });
  assert.equal((await send('/api/auth/google/callback?error=access_denied')).headers.get('location'), '/admin-only/?auth=cancelled');
  const strange = await send('/admin-only/?auth=<b>constructor', { ...inside, cookie: session(5) });
  assert.doesNotMatch(await strange.text(), /<b>/);
  const ok = await gateway();
  assert.equal((await ok.send('/api/auth/google/callback?code=x')).headers.get('location'), '/admin-only/');
});

test('UI quản trị cũ chỉ có một địa chỉ dưới /admin-only/old-admin', async () => {
  assert.equal(stripAdminBase('/admin-only/old-admin/orange/m13'), '/orange/m13');
  assert.equal(stripAdminBase('/admin-only/old-adminx'), '/old-adminx');
  for (const p of ['/admin', '/admin/ads', '/orange/m13', '/orangev2']) assert.equal(isOldAdminPage(p), true, p);
  for (const p of ['/', '/chill', '/admin-x', '/orangex', '/adminx']) assert.equal(isOldAdminPage(p), false, p);

  const { send, calls } = await gateway();
  const auth = { ...inside, cookie: session(5) };
  const moved = {
    '/admin-only/orange/m13?a=1': '/admin-only/old-admin/orange/m13?a=1',
    '/admin-only/admin': '/admin-only/old-admin/admin',
    '/admin-only/old-admin/chill': '/admin-only/chill',
  };
  for (const [from, to] of Object.entries(moved)) {
    const res = await send(from, auth);
    assert.equal(res.status, 307, from);
    assert.equal(res.headers.get('location'), to, from);
  }
  assert.equal((await send('/admin-only/old-admin/orange/m13', auth)).status, 200);
  assert.ok(calls.includes('GET /orange/m13'));
  const hub = await send('/admin-only/old-admin', auth);
  assert.equal(hub.status, 200);
  assert.match(await hub.text(), /href="\/admin-only\/old-admin\/orange\/m13"/);
  assert.match(await (await send('/admin-only/', auth)).text(), /href="\/admin-only\/old-admin"/);
});

test('old-admin đóng với khách và tài khoản thường', async () => {
  const { send } = await gateway();
  const user = await gateway({ isAdmin: false });
  for (const path of ['/admin-only/old-admin', '/admin-only/old-admin/orange', '/admin-only/old-admin/admin']) {
    assert.equal((await send(path, typed)).status, 401, path);
    assert.equal((await send(path, { ...inside, cookie: session(13 * 3600) })).status, 401, path);
    assert.equal((await user.send(path, { ...inside, cookie: session(5) })).status, 401, path);
  }
});

test('trang cũ không tồn tại dùng 404 chung, không có breadcrumb của stillhere', async () => {
  const { send } = await gateway();
  const res = await send('/admin-only/khong-co', { ...inside, cookie: session(5) });
  assert.equal(res.status, 404);
  assert.doesNotMatch(await res.text(), /breadcrumb/);
});

test('phiên /admin-only không mở được /super-prompt-admin, kể cả tài khoản admin', async () => {
  const { send, calls } = await gateway();
  for (const path of ['/super-prompt-admin/api/overview', '/super-prompt-admin/api/prompts', '/super-prompt-admin/api/rules']) {
    assert.equal((await send(path)).status, 401, path);
    assert.equal((await send(path, { ...inside, cookie: session(5) })).status, 401, path);
  }
  assert.deepEqual(calls, [], 'không hỏi stillhere về quyền của trang này');
  assert.equal((await send('/api/super-prompt/admin/overview', { cookie: session(5) })).status, 503, 'đường dẫn cũ không còn là API quản trị');
  assert.equal((await send('/super-prompt-admin/', typed)).headers.get('location'), '/super-prompt-admin');
});
