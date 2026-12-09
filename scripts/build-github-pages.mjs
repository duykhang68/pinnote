/**
 * Build bản tĩnh cho GitHub Pages.
 *
 * Hai hương vị từ cùng một codebase, chọn bằng env:
 * - github.io (mặc định): VITE_BASE=/pinnote/  -> https://duykhang68.github.io/pinnote/
 * - custom domain gốc:    VITE_BASE=/ CUSTOM_DOMAIN=pinnote.shday.app
 *                          -> https://pinnote.shday.app/ (workflow production dùng hương này)
 *
 * Script chạy `vite build`, chép dist/index.html -> dist/404.html (GitHub Pages
 * trả 404.html cho deep link SPA như /templates, /guides thay vì trang 404 thô),
 * ghi .nojekyll, ghi CNAME khi có CUSTOM_DOMAIN, và prefix lại manifest.json
 * theo base khi base != '/'. Service Worker tự suy URL từ scope nên không cần sửa.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

const rawBase = process.env.VITE_BASE ?? '/pinnote/';
const BASE = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
const CUSTOM_DOMAIN = process.env.CUSTOM_DOMAIN ?? '';

const viteBin = path.join(root, 'node_modules', '.bin', 'vite');
if (!existsSync(viteBin)) {
  console.error('[github-pages] thiếu vite — chạy cài dependencies trước (bun install / npm install)');
  process.exit(1);
}

execFileSync(viteBin, ['build'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, VITE_BASE: BASE },
});

const indexHtml = path.join(dist, 'index.html');
if (!existsSync(indexHtml)) {
  console.error('[github-pages] build không sinh dist/index.html');
  process.exit(1);
}
copyFileSync(indexHtml, path.join(dist, '404.html'));
writeFileSync(path.join(dist, '.nojekyll'), '');
if (CUSTOM_DOMAIN) {
  writeFileSync(path.join(dist, 'CNAME'), `${CUSTOM_DOMAIN}\n`);
}

const html = readFileSync(indexHtml, 'utf8');
if (!html.includes(`${BASE}assets/`)) {
  console.error(`[github-pages] dist/index.html không tham chiếu asset dưới ${BASE}assets/`);
  process.exit(1);
}
if (BASE !== '/' && /["']\/assets\//.test(html)) {
  console.error('[github-pages] dist/index.html còn tham chiếu asset gốc /assets/ sẽ vỡ trên sub-path');
  process.exit(1);
}

// manifest.json gốc khai báo cho custom domain gốc (scope '/'); khi build
// sub-path /pinnote/ thì prefix mọi URL tuyệt đối theo base.
const manifestPath = path.join(dist, 'manifest.json');
if (!existsSync(manifestPath)) {
  console.error('[github-pages] thiếu dist/manifest.json');
  process.exit(1);
}
if (BASE !== '/') {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const prefix = (u) => (typeof u === 'string' && u.startsWith('/') && !u.startsWith(BASE) ? `${BASE}${u.slice(1)}` : u);
  manifest.id = prefix(manifest.id);
  manifest.start_url = prefix(manifest.start_url);
  manifest.scope = prefix(manifest.scope);
  if (Array.isArray(manifest.shortcuts)) manifest.shortcuts = manifest.shortcuts.map((s) => ({ ...s, url: prefix(s.url) }));
  if (Array.isArray(manifest.icons)) manifest.icons = manifest.icons.map((i) => ({ ...i, src: prefix(i.src) }));
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  if (manifest.scope !== BASE) {
    console.error(`[github-pages] manifest scope phải là ${BASE} sau khi prefix, đang là ${manifest.scope}`);
    process.exit(1);
  }
}

if (!existsSync(path.join(dist, 'sw.js'))) {
  console.error('[github-pages] thiếu dist/sw.js');
  process.exit(1);
}

// Sitemap/robots phải là file thật ở gốc dist (không rơi vào SPA fallback 404.html):
// XML hợp lệ theo Search Console, mọi <loc> thuộc origin production pinnote.shday.app.
const sitemapPath = path.join(dist, 'sitemap.xml');
if (!existsSync(sitemapPath)) {
  console.error('[github-pages] thiếu dist/sitemap.xml — SPA fallback sẽ nuốt /sitemap.xml');
  process.exit(1);
}
const sitemap = readFileSync(sitemapPath, 'utf8');
if (!sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) {
  console.error('[github-pages] sitemap.xml thiếu XML declaration chuẩn');
  process.exit(1);
}
if (!sitemap.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">') || !sitemap.includes('</urlset>')) {
  console.error('[github-pages] sitemap.xml thiếu <urlset> sitemap 0.9 đóng mở đúng chuẩn');
  process.exit(1);
}
if (sitemap.includes('https://pinnote.app/')) {
  console.error('[github-pages] sitemap.xml còn origin cũ pinnote.app — phải là pinnote.shday.app');
  process.exit(1);
}
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (locs.length === 0 || locs.some((u) => !u.startsWith('https://pinnote.shday.app/') || u.includes('?'))) {
  console.error('[github-pages] sitemap.xml có <loc> lệch origin hoặc chứa query string');
  process.exit(1);
}
const robots = readFileSync(path.join(dist, 'robots.txt'), 'utf8');
if (!robots.includes('Sitemap: https://pinnote.shday.app/sitemap.xml')) {
  console.error('[github-pages] robots.txt thiếu dòng Sitemap đúng origin pinnote.shday.app');
  process.exit(1);
}

console.log(`[github-pages] OK — base=${BASE}${CUSTOM_DOMAIN ? ` custom-domain=${CUSTOM_DOMAIN}` : ''} (index.html, 404.html, .nojekyll${CUSTOM_DOMAIN ? ', CNAME' : ''}).`);
