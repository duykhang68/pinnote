/**
 * Build bản tĩnh cho Cloudflare Pages (thay thế quy trình GitHub Pages cũ).
 *
 * Build the static bundle for Cloudflare Pages (replaces the old GitHub
 * Pages flow). GitHub is only the source + CI trigger; Wrangler deploys
 * `dist/` to the `pinnote` Pages project (see wrangler.jsonc and
 * .github/workflows/cloudflare-pages.yml).
 *
 * Khác biệt so với bản GitHub Pages / Differences from the GitHub Pages build:
 * - Không sinh CNAME/.nojekyll (Cloudflare quản lý custom domain qua DNS).
 *   No CNAME/.nojekyll (Cloudflare owns the custom domain via DNS).
 * - SPA fallback bằng `public/_redirects` (`/* /index.html 200`) thay vì
 *   copy index.html thành 404.html.
 *   SPA fallback via `public/_redirects` instead of copying index.html to 404.html.
 * - VITE_BASE mặc định '/'; build sub-path (khi chạy local) vẫn prefix lại
 *   manifest.json như trước. / VITE_BASE defaults to '/'; sub-path builds
 *   still re-prefix manifest.json.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

const rawBase = process.env.VITE_BASE ?? '/';
const BASE = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

const viteBin = path.join(root, 'node_modules', '.bin', 'vite');
if (!existsSync(viteBin)) {
  console.error('[cloudflare-pages] thiếu vite — chạy cài dependencies trước (bun install / npm install)');
  process.exit(1);
}

execFileSync(viteBin, ['build'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, VITE_BASE: BASE },
});

const indexHtml = path.join(dist, 'index.html');
if (!existsSync(indexHtml)) {
  console.error('[cloudflare-pages] build không sinh dist/index.html');
  process.exit(1);
}
if (!existsSync(path.join(dist, '_redirects'))) {
  console.error('[cloudflare-pages] thiếu dist/_redirects — SPA fallback sẽ vỡ trên Cloudflare Pages');
  process.exit(1);
}
if (existsSync(path.join(dist, 'CNAME'))) {
  console.error('[cloudflare-pages] dist/CNAME không được dùng với Cloudflare Pages — hãy xóa khỏi nguồn build');
  process.exit(1);
}

// Backend: bundle worker/index.ts into dist/_worker.js (Pages advanced mode) and
// route ONLY /api/* through it, so static pages never invoke the Worker.
// Backend: đóng gói worker/index.ts thành dist/_worker.js, chỉ /api/* chạy qua Worker.
const esbuildBin = path.join(root, 'node_modules', '.bin', 'esbuild');
if (!existsSync(esbuildBin)) {
  console.error('[cloudflare-pages] thiếu esbuild — chạy cài dependencies trước');
  process.exit(1);
}
execFileSync(
  esbuildBin,
  [
    path.join(root, 'worker', 'index.ts'),
    '--bundle',
    '--format=esm',
    '--target=es2022',
    '--minify',
    `--outfile=${path.join(dist, '_worker.js')}`,
  ],
  { cwd: root, stdio: 'inherit' }
);
writeFileSync(
  path.join(dist, '_routes.json'),
  JSON.stringify({ version: 1, include: ['/api/*'], exclude: [] }, null, 2) + '\n'
);
if (!existsSync(path.join(dist, '_worker.js'))) {
  console.error('[cloudflare-pages] build không sinh dist/_worker.js');
  process.exit(1);
}

const html = readFileSync(indexHtml, 'utf8');
if (!html.includes(`${BASE}assets/`)) {
  console.error(`[cloudflare-pages] dist/index.html không tham chiếu asset dưới ${BASE}assets/`);
  process.exit(1);
}
if (BASE !== '/' && /["']\/assets\//.test(html)) {
  console.error('[cloudflare-pages] dist/index.html còn tham chiếu asset gốc /assets/ sẽ vỡ trên sub-path');
  process.exit(1);
}

// manifest.json gốc khai báo cho custom domain gốc (scope '/'); khi build
// sub-path thì prefix mọi URL tuyệt đối theo base.
const manifestPath = path.join(dist, 'manifest.json');
if (!existsSync(manifestPath)) {
  console.error('[cloudflare-pages] thiếu dist/manifest.json');
  process.exit(1);
}
if (BASE !== '/') {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const prefix = (u) => (typeof u === 'string' && u.startsWith('/') && !u.startsWith(BASE) ? `${BASE}${u.slice(1)}` : u);
  manifest.id = prefix(manifest.id);
  manifest.start_url = prefix(manifest.start_url);
  manifest.scope = prefix(manifest.scope);
  if (Array.isArray(manifest.shortcuts)) manifest.shortcuts = manifest.shortcuts.map((s) => ({ ...s, url: prefix(s.url) }));
  if (BASE !== '/') writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  if (manifest.scope !== BASE) {
    console.error('[cloudflare-pages] manifest scope phải là ${BASE} sau khi prefix, đang là ${manifest.scope}');
    process.exit(1);
  }
}

// Sitemap/robots phải là file thật ở gốc dist.
const sitemapPath = path.join(dist, 'sitemap.xml');
if (!existsSync(sitemapPath)) {
  console.error('[cloudflare-pages] thiếu dist/sitemap.xml');
  process.exit(1);
}
const sitemap = readFileSync(sitemapPath, 'utf8');
if (!sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) {
  console.error('[cloudflare-pages] sitemap.xml thiếu XML declaration chuẩn');
  process.exit(1);
}
if (!sitemap.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">') || !sitemap.includes('</urlset>')) {
  console.error('[cloudflare-pages] sitemap.xml thiếu <urlset> sitemap 0.9 đóng mở đúng chuẩn');
  process.exit(1);
}
if (sitemap.includes('https://pinnote.app/')) {
  console.error('[cloudflare-pages] sitemap.xml còn origin cũ pinnote.app — phải là shday.app');
  process.exit(1);
}
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (locs.length === 0 || locs.some((u) => !u.startsWith('https://shday.app/') || u.includes('?'))) {
  console.error('[cloudflare-pages] sitemap.xml có <loc> lệch origin hoặc chứa query string');
  process.exit(1);
}
const robots = readFileSync(path.join(dist, 'robots.txt'), 'utf8');
if (!robots.includes('Sitemap: https://shday.app/sitemap.xml')) {
  console.error('[cloudflare-pages] robots.txt thiếu dòng Sitemap đúng origin shday.app');
  process.exit(1);
}

console.log(`[cloudflare-pages] OK — base=${BASE} (index.html + _redirects SPA fallback, không CNAME).`);
