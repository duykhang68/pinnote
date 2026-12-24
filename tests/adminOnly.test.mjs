import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collapseAdminBase, isAdminPath, isPinnotePage, isSharedPath, loginUrl, renamedPath, stripAdminBase, toAdminCookie, toAdminUrl,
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
  assert.equal(toAdminUrl('/orange?x=1#a'), '/admin-only/orange?x=1#a');
  assert.equal(toAdminUrl('/'), '/admin-only');
  assert.equal(toAdminUrl('https://shday.app/blog/'), '/admin-only/blog/');
  assert.equal(toAdminUrl('https://shday.app'), '/admin-only');
  for (const v of ['#top', 'app.js', '//evil.com/x', '/\\evil.com', 'https://example.com/a', 'https://shday.app.evil.com/a',
    'mailto:a@b.c', '/api/me', '/assets/a.js', '/admin-only/blog', 'data:image/png;base64,x']) assert.equal(toAdminUrl(v), v, v);
});

test('cookie có Path riêng đi theo đường dẫn mới', () => {
  assert.equal(toAdminCookie('a=1; Path=/orange; HttpOnly'), 'a=1; Path=/admin-only/orange; HttpOnly');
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
