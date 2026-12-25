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
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

// PinNote nằm trong khu riêng /admin-only; gốc shday.app là nội dung mới ở site/.
// PinNote lives in the private /admin-only area; the root serves site/.
const ADMIN_BASE = '/admin-only/';
// CI đặt VITE_BASE='/' từ trước; gốc không còn là chỗ của PinNote nên coi như mặc định.
// CI still sets VITE_BASE='/', which now means the default private base.
const rawBase = !process.env.VITE_BASE || process.env.VITE_BASE === '/' ? ADMIN_BASE : process.env.VITE_BASE;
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

// Backend: bundle worker/gateway.ts (gọi worker/index.ts) into dist/_worker.js
// (Pages advanced mode). PinNote pages are excluded and stay static; every other
// path reaches the gateway, which forwards the ShDay ecosystem to `stillhere`.
// Trang PinNote được loại trừ nên vẫn là file tĩnh; đường dẫn còn lại qua gateway.
const esbuildBin = path.join(root, 'node_modules', '.bin', 'esbuild');
if (!existsSync(esbuildBin)) {
  console.error('[cloudflare-pages] thiếu esbuild — chạy cài dependencies trước');
  process.exit(1);
}
execFileSync(
  esbuildBin,
  [
    path.join(root, 'worker', 'gateway.ts'),
    '--bundle',
    '--format=esm',
    '--target=es2022',
    '--minify',
    `--outfile=${path.join(dist, '_worker.js')}`,
  ],
  { cwd: root, stdio: 'inherit' }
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

// --- Per-route static HTML stubs for social crawlers (OG Image v2) -------
// Facebook/Zalo/Telegram crawlers do not run JavaScript, so the SPA shell's
// runtime-injected meta tags are invisible to them. For every public route
// listed in scripts/og-routes.json (emitted by scripts/generate_og_images.py
// as the single source for artwork + meta), clone dist/index.html into
// dist/<route>/index.html with route-exact <title>, og:* and twitter:*
// tags. Cloudflare Pages serves these static files ahead of the
// `/* /index.html 200` SPA fallback, only /api/* touches the Worker, and
// the SPA still boots normally from each stub (absolute /assets paths).
if (BASE === '/') {
  const routesPath = path.join(root, 'scripts', 'og-routes.json');
  if (!existsSync(routesPath)) {
    console.error('[cloudflare-pages] thiếu scripts/og-routes.json — chạy python3 scripts/generate_og_images.py trước');
    process.exit(1);
  }
  const ogRoutes = JSON.parse(readFileSync(routesPath, 'utf8'));
  const ORIGIN = 'https://shday.app';
  const esc = (s) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function setMeta(doc, attr, key, value) {
    const tag = `<meta ${attr}="${key}" content="${esc(value)}" />`;
    const re = new RegExp(`<meta\\s+${attr}="${escRe(key)}"[^>]*>`);
    return re.test(doc) ? doc.replace(re, tag) : doc.replace('</head>', `  ${tag}\n  </head>`);
  }
  function setCanonical(doc, url) {
    const tag = `<link rel="canonical" href="${esc(url)}" />`;
    const re = /<link\s+rel="canonical"[^>]*>/;
    return re.test(doc) ? doc.replace(re, tag) : doc.replace('</head>', `  ${tag}\n  </head>`);
  }
  let stubCount = 0;
  for (const route of ogRoutes) {
    if (route.path === '/') continue;
    let doc = html;
    doc = doc.replace(/<title>[^<]*<\/title>/, `<title>${esc(route.title)}</title>`);
    doc = setMeta(doc, 'name', 'robots', route.indexable ? 'index, follow' : 'noindex, nofollow');
    doc = setMeta(doc, 'name', 'description', route.description);
    doc = setMeta(doc, 'property', 'og:type', route.ogType);
    doc = setMeta(doc, 'property', 'og:title', route.title);
    doc = setMeta(doc, 'property', 'og:description', route.description);
    doc = setMeta(doc, 'property', 'og:url', `${ORIGIN}${route.path}`);
    doc = setMeta(doc, 'property', 'og:image', route.image);
    doc = setMeta(doc, 'property', 'og:image:secure_url', route.image);
    doc = setMeta(doc, 'property', 'og:image:type', 'image/png');
    doc = setMeta(doc, 'property', 'og:image:width', '1200');
    doc = setMeta(doc, 'property', 'og:image:height', '630');
    doc = setMeta(doc, 'property', 'og:image:alt', route.alt);
    doc = setMeta(doc, 'name', 'twitter:card', 'summary_large_image');
    doc = setMeta(doc, 'name', 'twitter:title', route.title);
    doc = setMeta(doc, 'name', 'twitter:description', route.description);
    doc = setMeta(doc, 'name', 'twitter:image', route.image);
    doc = setCanonical(doc, `${ORIGIN}${route.path}`);
    // Blog hero is the LCP element: preload it from HTML parse time so the
    // fetch starts before the SPA bundle renders the <img> (fetchPriority
    // high mirrors the in-app hero img). Article routes only.
    if (route.path.startsWith('/blog/')) {
      const preload = `<link rel="preload" as="image" fetchpriority="high" href="${esc(route.image)}" />`;
      doc = doc.includes('rel="preload" as="image"') ? doc : doc.replace('</head>', `  ${preload}\n  </head>`);
    }
    if (!doc.includes(route.image) || /og:image"\s+content="[^"]*pwa-512x512/.test(doc)) {
      console.error(`[cloudflare-pages] stub ${route.path} thiếu og:image đúng route hoặc còn icon vuông cũ`);
      process.exit(1);
    }
    const stubDir = path.join(dist, route.path);
    mkdirSync(stubDir, { recursive: true });
    writeFileSync(path.join(stubDir, 'index.html'), doc);
    stubCount += 1;
  }
  console.log(`[cloudflare-pages] OG stubs: ${stubCount} route HTML tĩnh (crawler đọc og:image đúng từng link).`);
} else {
  console.log('[cloudflare-pages] bỏ qua OG stubs trên sub-path build (chỉ chạy khi BASE=/).');
}

console.log(`[cloudflare-pages] OK — base=${BASE} (index.html + _redirects SPA fallback, không CNAME).`);

// --- Bố cục cuối: dist/ (site mới) + dist/admin-only/ (PinNote) -----------
// Final layout: dist/site = new public content, dist/admin-only = PinNote SPA.
if (BASE === ADMIN_BASE) {
  const site = path.join(root, 'site');
  for (const name of ['index.html', 'super-prompt-admin.html', 'super-prompt-admin/sync-report.html', 'super-prompt-admin/korean-lesson.html', '404.html', 'robots.txt', 'sw.js', 'sp/og-home.png', 'sp/og-korean.png', 'sp/app.css', 'sp/home.css', 'sp/common.js', 'sp/app.js', 'sp/guard.js', 'sp/beacon.js', 'sp/policy.js', 'rental-policy.html', 'refund-request.html', 'sp/refund.js', 'account.html', 'sp/account.js', 'sp/access.js', 'sp/usage.js', 'sp/codes.js', 'sp/refunds.js', 'korean-course.html', 'sp/korean.js', 'sp/korean.css', 'sp/korean-admin.js', 'sp/korean-lesson.js', 'sp/lesson.js', 'sp/admin.js', 'sp/admin.css', 'sp/admin-common.js', 'sp/report.js', 'sp/login.html']) {
    if (!existsSync(path.join(site, name))) {
      console.error(`[cloudflare-pages] thiếu site/${name}`);
      process.exit(1);
    }
  }
  const staged = path.join(root, '.dist-admin');
  rmSync(staged, { recursive: true, force: true });
  renameSync(dist, staged);
  mkdirSync(dist);
  renameSync(path.join(staged, '_worker.js'), path.join(dist, '_worker.js'));
  for (const name of ['_redirects', '_headers', 'robots.txt', 'sitemap.xml']) rmSync(path.join(staged, name), { force: true });
  renameSync(staged, path.join(dist, 'admin-only'));
  cpSync(site, path.join(dist, 'site'), { recursive: true });
  cpSync(path.join(site, '404.html'), path.join(dist, '404.html'));
  cpSync(path.join(site, '_headers'), path.join(dist, '_headers'));
  rmSync(path.join(dist, 'site', '_headers'), { force: true });
  // Trang đăng nhập của /super-prompt-admin cần Firebase Auth nên phải bundle.
  execFileSync(esbuildBin, [path.join(root, 'src', 'superPromptLogin.ts'), '--bundle', '--format=iife', '--target=es2020', '--minify',
    `--outfile=${path.join(dist, 'site', 'sp', 'login.js')}`], { cwd: root, stdio: 'inherit' });
  execFileSync(esbuildBin, [path.join(root, 'src', 'superPromptAccount.ts'), '--bundle', '--format=iife', '--target=es2020', '--minify',
    `--outfile=${path.join(dist, 'site', 'sp', 'account-login.js')}`], { cwd: root, stdio: 'inherit' });
  // Cloudflare bắt trình duyệt giữ file tĩnh 4 giờ. Gắn mã băm nội dung vào link để HTML mới
  // không bao giờ chạy với JS hoặc CSS cũ.
  for (const name of ['site/index.html', 'site/rental-policy.html', 'site/refund-request.html', 'site/account.html', 'site/korean-course.html', 'site/404.html', 'site/super-prompt-admin.html', 'site/super-prompt-admin/sync-report.html', 'site/super-prompt-admin/korean-lesson.html', 'site/sp/login.html', '404.html']) {
    const file = path.join(dist, name);
    const page = readFileSync(file, 'utf8').replace(/"\/sp\/([\w.-]+\.(?:js|css))"/g, (_whole, asset) => {
      const hash = createHash('sha256').update(readFileSync(path.join(dist, 'site', 'sp', asset))).digest('hex').slice(0, 12);
      return `"/sp/${asset}?v=${hash}"`;
    });
    if (/\/sp\/[\w.-]+\.(?:js|css)["']/.test(page)) {
      console.error(`[cloudflare-pages] ${name} còn link /sp/ chưa gắn mã băm`);
      process.exit(1);
    }
    writeFileSync(file, page);
  }
  // Chỉ bundle có hash của PinNote là file tĩnh thuần; mọi URL khác qua gateway.
  writeFileSync(
    path.join(dist, '_routes.json'),
    JSON.stringify({ version: 1, include: ['/*'], exclude: [`${ADMIN_BASE}assets/*`] }, null, 2) + '\n'
  );
  if (readFileSync(path.join(dist, 'site', 'index.html'), 'utf8').includes('/assets/index-') || existsSync(path.join(dist, 'index.html'))) {
    console.error('[cloudflare-pages] trang PinNote lọt ra gốc — dừng để không lộ dự án cũ');
    process.exit(1);
  }
  console.log('[cloudflare-pages] bố cục: site/ ở gốc, PinNote ở /admin-only/.');
}
