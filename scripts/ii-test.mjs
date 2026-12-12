#!/usr/bin/env node
/**
 * ii-test.mjs — Integration test runner cho phím tắt `ii`.
 *
 * Ý tưởng: gõ `ii` (hoặc `/ii`) trong phiên agent → hỏi tên chức năng hoặc
 * routing URL muốn test → chạy integration test HTTP/API trên local và/hoặc
 * production, in bảng PASS/FAIL/SKIP kèm bằng chứng.
 *
 * Chạy trực tiếp trong terminal (có prompt tương tác):
 *   ./scripts/ii-test.mjs
 *   ./scripts/ii-test.mjs --target=/focus --env=local
 *   ./scripts/ii-test.mjs --target=sso --env=both
 *   ./scripts/ii-test.mjs --target=/api/v1/health --env=prod
 *   ./scripts/ii-test.mjs --list
 *   ./scripts/ii-test.mjs --json --target=/focus --env=prod
 *
 * Nguyên tắc an toàn:
 *   - Chỉ gửi GET/HEAD; không POST/PUT/DELETE, không tạo dữ liệu D1/R2.
 *   - Không commit/push/deploy. Test-only.
 *   - Local server do script tự bật sẽ được tắt khi test xong.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stdin as input, stdout as output } from 'node:process';
import readline from 'node:readline/promises';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARCH_PATH = path.join(ROOT, 'architecture.md');
const PROD_BASE = 'https://shday.app';
const LOCAL_CANDIDATES = ['http://127.0.0.1:3000', 'http://127.0.0.1:8787'];
const UA = 'PinNote-IntegrationTest/1.0 (+https://shday.app)';
const DEFAULT_LOG_PATH = path.join(ROOT, 'logs', 'test_intergration.log');
const DEFAULT_TIMEOUT_MS = 15_000;

const STATUS = Object.freeze({ PASS: 'PASS', FAIL: 'FAIL', SKIP: 'SKIP' });

function fail(message, code = 1) {
  console.error(`\n❌ [ii] ${message}\n`);
  process.exit(code);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fmtMs(ms) {
  return `${Math.max(0, Math.round(ms))}ms`;
}

function truncate(value, max) {
  const raw = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (raw.length <= max) return raw;
  return `${raw.slice(0, Math.max(0, max - 1))}…`;
}

// ---------------------------------------------------------------------------
// CLI options
// ---------------------------------------------------------------------------
function usage() {
  console.log(`
ii — integration test cho một chức năng hoặc route.

Cách dùng:
  npm run ii                                   # prompt tương tác
  npm run ii -- --target=/focus --env=local
  npm run ii -- --target=sso --env=both
  npm run ii -- --target=/api/v1/health --env=prod
  ./scripts/ii-test.mjs --list

Tùy chọn:
  --target, -t <name|path|url>   Tên chức năng, route, hoặc URL đầy đủ.
  --env, -e <local|prod|both>    Môi trường test (mặc định: local).
  --base <url>                   Ghi đè local base (vd: http://127.0.0.1:8787).
  --no-serve                     Không tự bật dev server nếu local chưa chạy.
  --log <path>                   Ghi log run vào <path> (mặc định logs/test_intergration.log).
  --no-log                       Tắt ghi log cho lần chạy này.
  --list                         Liệt kê route/feature map được từ architecture.md.
  --json                         Xuất JSON cho máy đọc.
  --timeout <ms>                 Timeout mỗi request (mặc định 15000).
  --max-assets <n>               Số asset tối đa kiểm tra mỗi trang (mặc định 12).
  --verbose                      In log dev server.
  -h, --help                     Hiện trợ giúp.

Ví dụ tên chức năng:
  focus, sso, pricing, checkout, techblog, net-log-v2, finpocket, pet-club,
  user-guide, word-break, extension, hsbc-sao-ke…
`);
}

function parseArgs(argv) {
  const opts = {
    target: '',
    env: '',
    base: '',
    list: false,
    json: false,
    help: false,
    serve: true,
    logPath: '',
    noLog: false,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    maxAssets: 12,
    verbose: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const eq = arg.indexOf('=');
    const key = eq >= 0 ? arg.slice(0, eq) : arg;
    const inline = eq >= 0 ? arg.slice(eq + 1) : null;
    const take = (name) => {
      if (inline !== null) return inline;
      if (i + 1 < argv.length) return argv[++i];
      fail(`Thiếu giá trị cho ${name}.`, 2);
    };

    switch (key) {
      case '--target':
      case '-t':
        opts.target = take(key);
        break;
      case '--env':
      case '-e':
        opts.env = take(key);
        break;
      case '--base':
        opts.base = take(key);
        break;
      case '--timeout':
        opts.timeoutMs = Math.max(1000, Number(take(key)) || DEFAULT_TIMEOUT_MS);
        break;
      case '--max-assets':
        opts.maxAssets = Math.max(1, Number(take(key)) || 12);
        break;
      case '--list':
        opts.list = true;
        break;
      case '--json':
        opts.json = true;
        break;
      case '--help':
      case '-h':
        opts.help = true;
        break;
      case '--no-serve':
        opts.serve = false;
        break;
      case '--log':
        opts.logPath = take(key);
        opts.noLog = false;
        break;
      case '--no-log':
        opts.noLog = true;
        break;
      case '--verbose':
        opts.verbose = true;
        break;
      default:
        if (arg.startsWith('-')) fail(`Tùy chọn không hợp lệ: ${arg}`, 2);
        if (!opts.target) opts.target = arg;
        else fail(`Tham số thừa: ${arg}`, 2);
        break;
    }
  }

  if (opts.env && !['local', 'prod', 'both'].includes(opts.env)) {
    fail(`--env chỉ nhận local | prod | both (nhận: ${opts.env}).`, 2);
  }
  return opts;
}

// ---------------------------------------------------------------------------
// Architecture sitemap
// ---------------------------------------------------------------------------
function parseArchitecture() {
  if (!fs.existsSync(ARCH_PATH)) {
    fail(`Không tìm thấy ${path.relative(ROOT, ARCH_PATH)}. Chạy "npm run arch:sync" trước.`, 2);
  }
  const md = fs.readFileSync(ARCH_PATH, 'utf8');
  const block = md.match(/```text\n([\s\S]*?)```/);
  if (!block) fail('architecture.md không có khối ASCII sitemap.', 2);

  const arch = { public: [], admin: [], api: [], legacy: [] };
  let section = '';
  for (const line of block[1].split('\n')) {
    const header = line.trim();
    if (header === 'Public frontend routes') {
      section = 'public';
      continue;
    }
    if (header === 'Admin-only routes') {
      section = 'admin';
      continue;
    }
    if (header === 'Worker API routes') {
      section = 'api';
      continue;
    }
    if (header.startsWith('Legacy redirects')) {
      section = 'legacy';
      continue;
    }
    if (header === 'Cloudflare bindings') {
      section = '';
      continue;
    }
    if (!line.startsWith('  ')) continue;
    const content = line.trim();
    if (!content) continue;

    if (section === 'public') {
      const match = content.match(/^(\/\S+)\s+tab=(\S+)$/);
      if (match) arch.public.push({ path: match[1], tab: match[2] });
    } else if (section === 'admin') {
      const match = content.match(/^(\/\S*)/);
      if (match) arch.admin.push({ path: match[1] });
    } else if (section === 'api') {
      const match = content.match(/^([A-Z]+)\s+(\S+)$/);
      if (match) arch.api.push({ method: match[1], path: match[2] });
    } else if (section === 'legacy') {
      const match = content.match(/^(\S+)\s+->\s+(\S+)\s+\((\d{3})\)$/);
      if (match) arch.legacy.push({ from: match[1], to: match[2], status: Number(match[3]) });
    }
  }
  return arch;
}

function normalizeName(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const ALIASES = new Map();
function addAlias(routePath, names) {
  for (const name of names) {
    const key = normalizeName(name);
    if (key && !ALIASES.has(key)) ALIASES.set(key, routePath);
  }
}
addAlias('/', ['home', 'trang chu', 'trang chủ', 'homepage', 'root', 'landing']);
addAlias('/auth', ['auth', 'login', 'sign in', 'signin', 'dang nhap', 'đăng nhập', 'sso', 'google sso', 'tai khoan', 'tài khoản', 'account']);
addAlias('/pinnote', ['pinnote', 'notes', 'ghi chu', 'ghi chú', 'editor', 'note editor']);
addAlias('/focus', ['focus', 'tap trung', 'tập trung', 'focus mode', 'focus session']);
addAlias('/backup', ['backup', 'sao luu', 'sao lưu', 'export', 'import', 'restore']);
addAlias('/pricing', ['pricing', 'gia', 'giá', 'bang gia', 'bảng giá', 'plans', 'plan', 'pro', 'nang cap', 'nâng cấp', 'upgrade']);
addAlias('/checkout', ['checkout', 'thanh toan', 'thanh toán', 'payment', 'mua', 'polar']);
addAlias('/pet-club', ['pet club', 'petclub', 'thu cung', 'thú cưng']);
addAlias('/finpocket', ['finpocket', 'tai chinh', 'tài chính', 'finance', 'chi tieu', 'chi tiêu', 'budget', 'ngan sach', 'ngân sách']);
addAlias('/hsbc-sao-ke', ['hsbc', 'sao ke', 'sao kê', 'netlog', 'net log', 'netlog v2', 'giao dich ngan hang', 'giao dịch ngân hàng', 'bank statement']);
addAlias('/net-log-v2', ['net-log-v2', 'netlog-v2']);
addAlias('/inner-peace', ['inner peace', 'innerpeace', 'binh yen', 'bình yên', 'thien', 'thiền', 'meditation']);
addAlias('/word-break/labubu', ['game', 'word break', 'wordbreak', 'labubu', 'mini game', 'minigame', 'choi game', 'chơi game']);
addAlias('/blog', ['blog', 'bai viet', 'bài viết', 'tin tuc', 'tin tức', 'aiblog']);
addAlias('/changelog', ['changelog', 'thay doi', 'thay đổi', 'release notes', 'nhat ky thay doi', 'nhật ký thay đổi']);
addAlias('/user-guide', ['user guide', 'userguide', 'guide', 'huong dan', 'hướng dẫn', 'tai lieu', 'tài liệu', 'manual']);
addAlias('/guides', ['guides', 'thu vien huong dan', 'thư viện hướng dẫn']);
addAlias('/templates', ['templates', 'template', 'mau', 'mẫu']);
addAlias('/themes', ['themes', 'theme', 'giao dien', 'giao diện']);
addAlias('/branding-identity', ['branding', 'branding identity', 'thuong hieu', 'thương hiệu']);
addAlias('/developers', ['developers', 'developer', 'api docs', 'tai lieu api', 'tài liệu api', 'api']);
addAlias('/chrome-extension', ['extension', 'chrome extension', 'tien ich', 'tiện ích']);
addAlias('/extension-welcome', ['extension welcome', 'welcome extension', 'cai extension', 'cài extension']);
addAlias('/features/iphone-duo-tablet', ['iphone duo', 'iphone duo tablet', 'duo', 'tablet', 'iphone']);
addAlias('/admin', ['admin', 'quan tri', 'quản trị', 'admin zone']);
addAlias('/admin/internal-techblog', ['internal techblog', 'internal-techblog', 'techblog', 'tech blog', 'nhat ky noi bo', 'nhật ký nội bộ']);
addAlias('/admin/internal-changelog', ['internal changelog', 'internal-changelog', 'nhat ky thay doi noi bo']);
addAlias('/admin/api/architecture', ['architecture', 'kien truc', 'kiến trúc', 'sitemap kien truc', 'admin architecture']);
addAlias('/admin/users', ['admin users', 'nguoi dung admin', 'người dùng admin', 'users']);
addAlias('/admin/ops', ['admin ops', 'ops']);
addAlias('/admin/payments', ['admin payments', 'thanh toan admin', 'payments']);
addAlias('/admin/promo-codes', ['promo codes', 'promo', 'ma giam gia', 'mã giảm giá']);
addAlias('/admin/api/analytics', ['analytics', 'thong ke', 'thống kê']);
addAlias('/admin/api/route-tracking', ['route tracking', 'tracking', 'theo doi route', 'theo dõi route']);
addAlias('/admin/api/seo-insights', ['seo insights', 'seo']);
addAlias('/admin/ads', ['admin ads', 'ads', 'quang cao', 'quảng cáo']);
addAlias('/admin/ad-spots', ['ad spots', 'vi tri quang cao', 'vị trí quảng cáo']);
addAlias('/admin/api', ['admin api']);
addAlias('/admin/studio', ['admin studio', 'studio']);
addAlias('/admin/sitemap', ['admin sitemap']);
addAlias('/admin/tech-blog', ['admin tech blog', 'tech-blog']);
addAlias('/admin/changelog', ['admin changelog']);
addAlias('/partner-report', ['partner report', 'bao cao doi tac', 'báo cáo đối tác']);
addAlias('/api/health', ['api health', 'health check', 'worker health', 'health']);
addAlias('/api/v1/health', ['v1 health', 'sync api health', 'api v1 health']);
addAlias('/api/auth/me', ['auth me', 'session check', 'kiem tra phien', 'kiểm tra phiên']);
addAlias('/api/admin/internal-techblog', ['internal techblog api', 'techblog api']);
addAlias('/api/track', ['track api', 'tracking api']);
addAlias('/api/v1/payments/polar/checkout', ['polar checkout api', 'checkout api']);
addAlias('/api/v1/payments/polar/status', ['polar status api', 'payment status api']);

function scoreCandidate(query, candidate) {
  if (!query || !candidate) return 0;
  if (query === candidate) return 100;
  if (candidate.startsWith(query) || query.startsWith(candidate)) return 80;
  if (candidate.includes(query)) return 65;
  const queryTokens = new Set(query.split(' ').filter(Boolean));
  const candidateTokens = new Set(candidate.split(' ').filter(Boolean));
  if (!queryTokens.size || !candidateTokens.size) return 0;
  let overlap = 0;
  for (const token of queryTokens) {
    if (candidateTokens.has(token)) overlap += 1;
    else if ([...candidateTokens].some((c) => c.startsWith(token) || token.startsWith(c))) overlap += 0.5;
  }
  return (overlap / queryTokens.size) * 55;
}

function findPathEntry(arch, routePath) {
  const clean = routePath.split(/[?#]/)[0];
  const apiExact = arch.api.find((entry) => entry.path === clean);
  if (apiExact) return { type: 'api', ...apiExact };
  const apiPrefix = arch.api
    .filter((entry) => entry.path.endsWith('/') && clean.startsWith(entry.path))
    .sort((a, b) => b.path.length - a.path.length)[0];
  if (apiPrefix) return { type: 'api', ...apiPrefix };

  const legacy = arch.legacy.find((entry) => entry.from === clean);
  if (legacy) return { type: 'legacy', path: legacy.from, to: legacy.to, expectedStatus: legacy.status };

  const adminExact = arch.admin.find((entry) => entry.path === clean);
  if (adminExact) return { type: 'admin', path: clean };
  const adminPrefix = arch.admin
    .filter((entry) => entry.path !== '/admin' && clean.startsWith(`${entry.path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0];
  if (adminPrefix) return { type: 'admin', path: clean };

  const pubExact = arch.public.find((entry) => entry.path === clean);
  if (pubExact) return { type: 'public', path: clean, tab: pubExact.tab };
  const pubPrefix = arch.public
    .filter((entry) => entry.path !== '/' && clean.startsWith(`${entry.path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0];
  if (pubPrefix) return { type: 'public', path: clean, tab: pubPrefix.tab };

  return null;
}

function resolveTarget(rawTarget, arch) {
  const raw = String(rawTarget ?? '').trim();
  if (!raw) fail('Chưa có target để test.', 3);

  if (/^https?:\/\//i.test(raw)) {
    const url = new URL(raw);
    const entry = findPathEntry(arch, url.pathname);
    const isProd = url.hostname === 'shday.app' || url.hostname.endsWith('.shday.app');
    const isLocal = ['127.0.0.1', 'localhost', '::1'].includes(url.hostname);
    return {
      ...(entry ?? { type: 'url', path: url.pathname }),
      input: raw,
      path: url.pathname || '/',
      url: url.href,
      origin: url.origin,
      envLabel: isProd ? 'prod' : isLocal ? 'local' : 'custom',
    };
  }

  if (raw.startsWith('/')) {
    const entry = findPathEntry(arch, raw);
    if (entry) return { ...entry, input: raw };
    return { type: 'url', path: raw.split(/[?#]/)[0], input: raw };
  }

  const key = normalizeName(raw);
  const aliasPath = ALIASES.get(key);
  if (aliasPath) {
    const entry = findPathEntry(arch, aliasPath) ?? { type: 'url', path: aliasPath };
    return { ...entry, input: raw };
  }

  const candidates = [];
  for (const entry of arch.public) {
    const names = [entry.path, entry.tab, ...entry.path.split('/').filter(Boolean)];
    for (const name of names) {
      const score = scoreCandidate(key, normalizeName(name));
      if (score > 0) candidates.push({ score, type: 'public', path: entry.path, label: `${entry.path} (tab=${entry.tab})` });
    }
  }
  for (const entry of arch.admin) {
    const names = [entry.path, ...entry.path.split('/').filter(Boolean)];
    for (const name of names) {
      const score = scoreCandidate(key, normalizeName(name));
      if (score > 0) candidates.push({ score, type: 'admin', path: entry.path, label: entry.path });
    }
  }
  for (const entry of arch.legacy) {
    const score = scoreCandidate(key, normalizeName(entry.from));
    if (score > 0) candidates.push({ score, type: 'legacy', path: entry.from, to: entry.to, expectedStatus: entry.status, label: `${entry.from} → ${entry.to}` });
  }
  for (const entry of arch.api) {
    const names = [entry.path, ...entry.path.split('/').filter(Boolean)];
    for (const name of names) {
      const score = scoreCandidate(key, normalizeName(name));
      if (score > 0) candidates.push({ score, type: 'api', path: entry.path, method: entry.method, label: `${entry.method} ${entry.path}` });
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
  const unique = [];
  for (const candidate of candidates) {
    if (!unique.some((entry) => entry.type === candidate.type && entry.path === candidate.path)) unique.push(candidate);
  }
  const top = unique[0];
  if (!top) {
    const hint = [
      'Không map được target vào architecture.md.',
      `Target: "${raw}"`,
      'Gợi ý: dùng route trực tiếp (vd /focus), URL đầy đủ, hoặc `--list` để xem danh sách.',
    ].join('\n');
    fail(hint, 2);
  }
  const second = unique[1];
  if (top.score < 60 && !(top.score >= second?.score + 15)) {
    const lines = unique.slice(0, 6).map((entry) => `  - ${entry.label} (score ${Math.round(entry.score)})`);
    fail([`Target "${raw}" mơ hồ. Chọn một trong:`, ...lines].join('\n'), 2);
  }
  return { ...top, input: raw };
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------
async function fetchManual(url, timeoutMs, accept = 'text/html,application/json;q=0.9,*/*;q=0.8') {
  const started = Date.now();
  const res = await fetch(url, {
    redirect: 'manual',
    headers: { 'user-agent': UA, accept },
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { res, ms: Date.now() - started, url: String(url) };
}

async function followGet(url, timeoutMs) {
  let current = new URL(url);
  const chain = [];
  const started = Date.now();
  for (let i = 0; i < 10; i += 1) {
    const res = await fetch(current, {
      redirect: 'manual',
      headers: { 'user-agent': UA, accept: 'text/html,application/json;q=0.9,*/*;q=0.8' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const location = res.headers.get('location');
      chain.push({ status: res.status, url: current.href, location });
      try {
        await res.body?.cancel();
      } catch {
        /* ignore */
      }
      if (!location) {
        return { res, chain, finalUrl: current, ms: Date.now() - started };
      }
      current = new URL(location, current);
      continue;
    }
    return { res, chain, finalUrl: current, ms: Date.now() - started };
  }
  throw new Error(`Quá nhiều redirect (>10) cho ${url}`);
}

async function headOrGet(url, timeoutMs) {
  let res = await fetch(url, {
    method: 'HEAD',
    redirect: 'follow',
    headers: { 'user-agent': UA },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (res.status === 405 || res.status === 501) {
    res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'user-agent': UA, range: 'bytes=0-1023' },
      signal: AbortSignal.timeout(timeoutMs),
    });
  }
  return res;
}

function extractAssets(html, pageUrl) {
  const origin = new URL(pageUrl).origin;
  const assets = new Set();
  const tagRe = /<(script|link)\b([^>]*)>/gi;
  let match;
  while ((match = tagRe.exec(html))) {
    const [, tag, attrs] = match;
    const urlMatch = attrs.match(/\b(?:src|href)=["']([^"']+)["']/i);
    if (!urlMatch) continue;
    if (tag.toLowerCase() === 'link' && !/\brel=["'](?:stylesheet|modulepreload|preload)["']/i.test(attrs)) continue;
    const raw = urlMatch[1].trim();
    if (!raw || raw.startsWith('data:') || raw.startsWith('mailto:')) continue;
    let absolute;
    try {
      absolute = new URL(raw, pageUrl);
    } catch {
      continue;
    }
    if (absolute.origin !== origin) continue;
    if (!/\.(?:js|mjs|css|tsx|ts)(?:$|\?)/i.test(absolute.pathname) && !absolute.pathname.startsWith('/@vite/')) continue;
    assets.add(absolute.href);
  }
  return [...assets];
}

function htmlSignals(html) {
  const lang = html.match(/<html\b[^>]*\blang=["']([^"']+)["']/i)?.[1]?.trim() ?? '';
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim() ?? '';
  const hasRoot = /<div\b[^>]*\bid=["']root["']/i.test(html);
  return { lang, title, hasRoot };
}

// ---------------------------------------------------------------------------
// Local dev server lifecycle
// ---------------------------------------------------------------------------
async function probePinNote(base) {
  try {
    const res = await fetch(base, {
      redirect: 'follow',
      headers: { 'user-agent': UA },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return false;
    const html = await res.text();
    return /<title[^>]*>[^<]*PinNote/i.test(html) || /PinNote/i.test(html);
  } catch {
    return false;
  }
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen(port, '127.0.0.1');
  });
}

async function findFreePort(start) {
  for (let port = start; port < start + 50; port += 1) {
    if (await isPortFree(port)) return port;
  }
  throw new Error(`Không tìm được port trống từ ${start}.`);
}

function stopProcessGroup(child) {
  if (!child || child.exitCode !== null) return;
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    try {
      child.kill('SIGTERM');
    } catch {
      /* ignore */
    }
  }
}

async function startDevServer(opts) {
  const port = await findFreePort(3100);
  const base = `http://127.0.0.1:${port}`;
  console.log(`\n🚀 [ii] Local chưa có PinNote server — đang bật "npm run dev" ở ${base} …`);
  const child = spawn('npm', ['run', 'dev'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), NODE_ENV: 'development', FORCE_COLOR: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  let logs = '';
  child.stdout.on('data', (chunk) => {
    logs += String(chunk);
    if (opts.verbose) process.stderr.write(chunk);
  });
  child.stderr.on('data', (chunk) => {
    logs += String(chunk);
    if (opts.verbose) process.stderr.write(chunk);
  });

  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      stopProcessGroup(child);
      fail(`Dev server thoát sớm (code ${child.exitCode}).\n${logs.slice(-1500)}`, 4);
    }
    if (await probePinNote(base)) {
      console.log(`✅ [ii] Dev server sẵn sàng sau ${fmtMs(60_000 - (deadline - Date.now()))}.`);
      return { base, spawned: true, child };
    }
    await sleep(500);
  }
  stopProcessGroup(child);
  fail(`Dev server không sẵn sàng sau 60s.\n${logs.slice(-1500)}`, 4);
}

async function resolveLocalRuntime(opts) {
  if (opts.base) {
    const base = opts.base.replace(/\/+$/, '');
    if (!(await probePinNote(base))) {
      console.warn(`⚠️  [ii] --base ${base} không phản hồi như PinNote; vẫn tiếp tục kiểm tra HTTP.`);
    }
    return { base, spawned: false, child: null };
  }

  for (const candidate of LOCAL_CANDIDATES) {
    if (await probePinNote(candidate)) {
      console.log(`✅ [ii] Dùng local server đang chạy: ${candidate}`);
      return { base: candidate, spawned: false, child: null };
    }
  }

  if (!opts.serve) {
    fail(`Không có local server PinNote ở ${LOCAL_CANDIDATES.join(' hoặc ')} và đã bật --no-serve.`, 4);
  }
  return startDevServer(opts);
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------
function codeForName(name) {
  if (name.startsWith('HTTP route') || name.startsWith('Title + mount') || name.startsWith('UI interaction') || name.startsWith('Đọc HTML')) return 'A1';
  if (name.startsWith('Content-Type') || name.startsWith('Assets') || name.startsWith('Redirect legacy') || name.startsWith('API body') || name.startsWith('API semantics')) return 'B1';
  if (name.startsWith('HTML lang')) return 'I2';
  if (name.startsWith('DB health')) return 'G1';
  if (name.startsWith('Third-party')) return 'B2';
  if (name.startsWith('Edge probe')) return 'A2';
  if (name.startsWith('Regression')) return 'C1';
  if (name.startsWith('Admin API') || name.startsWith('API auth')) return 'D1';
  if (name.startsWith('API ')) return 'B1';
  return '';
}

function failureMetaFor(name) {
  if (name.startsWith('Admin API')) {
    return {
      severity: 'High',
      cwe: 'CWE-862',
      fix: 'Kiểm tra verifyIdentity/needAuth ở worker/index.ts (và requireAdminSession ở server.ts); endpoint admin phải 401 khi chưa có Bearer hợp lệ.',
    };
  }
  if (name.startsWith('HTTP route')) {
    return {
      severity: 'High',
      cwe: 'CWE-400',
      fix: 'Đọc log gốc của lượt chạy (gh run view --log-failed nếu là CI) + coding.md/techblog tìm nguyên nhân cũ; sửa đúng cơ chế đã dùng, không chế cách mới.',
    };
  }
  if (name.startsWith('DB health')) {
    return {
      severity: 'High',
      cwe: '',
      fix: 'Kiểm tra GET /api/health trong worker/index.ts + binding PINNOTE_DB (wrangler.jsonc); D1 lỗi phải trả trạng thái sức khoẻ rõ ràng thay vì 5xx khó hiểu.',
    };
  }
  if (name.startsWith('Regression')) {
    return {
      severity: 'High',
      cwe: '',
      fix: 'Không sửa /focus hay legacy /orange/* trong lúc test (quy tắc an toàn ii); đối chiếu redirect trong public/_redirects và route tab focus trong src/App.tsx.',
    };
  }
  if (name.startsWith('API ')) {
    return {
      severity: 'Medium',
      cwe: 'CWE-400',
      fix: 'Đối chiếu bảng dispatch ở worker/index.ts (và apiRouter ở server.ts) với method/path đang test; xem dòng log [run_id] tương ứng để truy vết.',
    };
  }
  return {
    severity: 'Medium',
    cwe: '',
    fix: 'Cần research thêm: đọc code liên quan tới hạng mục này trong repo trước khi đề xuất (RULE-TEST-REPORT mục 3) — không bịa fix.',
  };
}

function row(name, env, status, detail) {
  const meta =
    status === STATUS.FAIL ? failureMetaFor(name) : { severity: '-', cwe: name.startsWith('Admin API') || name.startsWith('API auth') ? 'CWE-862' : '-', fix: '-' };
  return { code: codeForName(name), name, env, status, detail, ...meta };
}

// ---------------------------------------------------------------------------
// Checklist 6 điểm: DB read-only, bên thứ 3, edge probe và regression các
// route được bảo vệ — tất cả chỉ GET, không ghi dữ liệu (an toàn production).
// ---------------------------------------------------------------------------
async function probeGet(url, timeoutMs) {
  const started = Date.now();
  const res = await fetch(url, {
    headers: { 'user-agent': UA, accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: 'follow',
  });
  const text = await res.text().catch(() => '');
  return { res, text, ms: Date.now() - started };
}

async function checkSixPointExtras(base, target, opts) {
  const rows = [];
  // (2) Database & Storage — chỉ đọc: /api/health báo trạng thái D1, không ghi.
  try {
    const { res, text } = await probeGet(`${base}/api/health`, opts.timeoutMs);
    let healthy = false;
    try { healthy = JSON.parse(text)?.ok === true; } catch { healthy = false; }
    rows.push(row('DB health (read-only)', target.envLabel,
      res.status === 200 && healthy ? STATUS.PASS : STATUS.FAIL,
      `HTTP ${res.status} · ok=${healthy}`));
  } catch (error) {
    rows.push(row('DB health (read-only)', target.envLabel, STATUS.FAIL, error.message));
  }
  // (4) 3rd-Party: Polar status phải trả lời có kiểm soát (không 5xx) khi chưa có phiên.
  try {
    const { res } = await probeGet(`${base}/api/v1/payments/polar/status`, opts.timeoutMs);
    rows.push(row('Third-party Polar status', target.envLabel,
      res.status < 500 ? STATUS.PASS : STATUS.FAIL,
      `HTTP ${res.status} · không 5xx khi chưa đăng nhập`));
  } catch (error) {
    rows.push(row('Third-party Polar status', target.envLabel, STATUS.FAIL, error.message));
  }
  // (6) Edge: tham số lạ không được biến thành 5xx trên chính target.
  try {
    const edgeUrl = `${base}${target.path}${target.path.includes('?') ? '&' : '?'}__ii_edge=1`;
    const { res } = await probeGet(edgeUrl, opts.timeoutMs);
    rows.push(row('Edge probe (tham số lạ)', target.envLabel,
      res.status < 500 ? STATUS.PASS : STATUS.FAIL,
      `HTTP ${res.status} với ?__ii_edge=1`));
  } catch (error) {
    rows.push(row('Edge probe (tham số lạ)', target.envLabel, STATUS.FAIL, error.message));
  }
  // (5) Regression: /focus và legacy /orangev2/ phải còn nguyên (chỉ đọc, không sửa).
  try {
    const { res } = await probeGet(`${base}/focus`, opts.timeoutMs);
    rows.push(row('Regression /focus intact', target.envLabel,
      res.status === 200 ? STATUS.PASS : STATUS.FAIL, `HTTP ${res.status}`));
  } catch (error) {
    rows.push(row('Regression /focus intact', target.envLabel, STATUS.FAIL, error.message));
  }
  try {
    const followed = await followGet(`${base}/orangev2/`, opts.timeoutMs);
    const ok = followed.res.status === 200 || (followed.res.status >= 300 && followed.res.status < 400);
    rows.push(row('Regression /orangev2/ intact', target.envLabel,
      ok ? STATUS.PASS : STATUS.FAIL,
      `HTTP ${followed.res.status}${followed.chain.length ? ` · redirect ${followed.chain.map((h) => h.status).join('→')}` : ''} · ${followed.finalUrl.href}`));
  } catch (error) {
    rows.push(row('Regression /orangev2/ intact', target.envLabel, STATUS.FAIL, error.message));
  }
  return rows;
}

function dimension6ForName(name) {
  if (name.startsWith('DB health') || name.startsWith('Test suites')) return '2. Database & Storage';
  if (name.startsWith('Admin API') || name.startsWith('API auth')) return '3. Auth & Authorization (SSO)';
  if (name.startsWith('Third-party')) return '4. 3rd-Party & Webhooks';
  if (name.startsWith('Regression')) return '5. Routing & Regression';
  if (name.startsWith('Edge probe') || name.startsWith('UI interaction')) return '6. Edge Cases & Empty State';
  return '1. API & Contract';
}

function findMatchingTestFiles(keyword) {
  const needle = String(keyword).toLowerCase();
  const hits = [];
  const walkLocal = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === 'node_modules' || ent.name === 'dist' || ent.name.startsWith('.')) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walkLocal(full);
      else if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(ent.name)) hits.push(full);
    }
  };
  try { walkLocal(ROOT); } catch { return []; }
  return hits.filter((f) => {
    if (path.basename(f).toLowerCase().includes(needle)) return true;
    try { return fs.readFileSync(f, 'utf8').slice(0, 200_000).toLowerCase().includes(needle); } catch { return false; }
  }).slice(0, 20);
}

function runMatchingTestSuites(target) {
  const keyword = target.input ?? target.path ?? '';
  const files = findMatchingTestFiles(keyword);
  if (!files.length) {
    return [row('Test suites (theo keyword)', 'local', STATUS.SKIP, 'Không có file *.test.*/*.spec.* khớp keyword trong repo.')];
  }
  const rel = files.map((f) => path.relative(ROOT, f));
  const vitestBin = path.join(ROOT, 'node_modules', '.bin', 'vitest');
  const run = (file, runArgs) => {
    const out = spawnSync(file, runArgs, { cwd: ROOT, encoding: 'utf8', timeout: 120_000 });
    if (out.error) throw out.error;
    if (out.status !== 0) throw new Error(truncate(`${out.stdout ?? ''}\n${out.stderr ?? ''}`, 200));
  };
  try {
    if (fs.existsSync(vitestBin)) {
      run(vitestBin, ['run', ...rel]);
      return [row('Test suites (theo keyword)', 'local', STATUS.PASS, `vitest: ${rel.length} file khớp`)];
    }
    const nodeTestFiles = rel.filter((f) => /\.mjs$/.test(f));
    if (nodeTestFiles.length) {
      run(process.execPath, ['--test', ...nodeTestFiles]);
      return [row('Test suites (theo keyword)', 'local', STATUS.PASS, `node --test: ${nodeTestFiles.join(', ')}`)];
    }
  } catch (error) {
    return [row('Test suites (theo keyword)', 'local', STATUS.FAIL, truncate(error.message, 200))];
  }
  return [row('Test suites (theo keyword)', 'local', STATUS.SKIP, `Thấy ${rel.length} file test nhưng không có runner (vitest/node --test .mjs).`)];
}

async function checkPage(base, target, opts) {
  const url = target.url ?? `${base}${target.path}`;
  const rows = [];

  let response;
  let chain = [];
  let finalUrl = url;
  let ms = 0;
  try {
    const followed = await followGet(url, opts.timeoutMs);
    response = followed.res;
    chain = followed.chain;
    finalUrl = followed.finalUrl.href;
    ms = followed.ms;
  } catch (error) {
    rows.push(row('HTTP route', target.envLabel, STATUS.FAIL, `Không gọi được ${url}: ${error.message}`));
    return rows;
  }

  const statusOk = response.status === 200;
  const redirectNote = chain.length
    ? ` · redirect ${chain.map((hop) => hop.status).join('→')}`
    : '';
  rows.push(
    row(
      'HTTP route',
      target.envLabel,
      statusOk ? STATUS.PASS : STATUS.FAIL,
      `HTTP ${response.status} · ${fmtMs(ms)}${redirectNote} · ${finalUrl}`,
    ),
  );

  if (!statusOk) {
    rows.push(row('UI interaction', target.envLabel, STATUS.SKIP, 'Bỏ qua vì trang không trả 200.'));
    return rows;
  }

  const contentType = response.headers.get('content-type') ?? '';
  rows.push(
    row(
      'Content-Type HTML',
      target.envLabel,
      contentType.includes('text/html') ? STATUS.PASS : STATUS.FAIL,
      contentType || '(không có header)',
    ),
  );

  let html = '';
  try {
    html = await response.text();
  } catch (error) {
    rows.push(row('Đọc HTML', target.envLabel, STATUS.FAIL, error.message));
    return rows;
  }

  const signals = htmlSignals(html);
  rows.push(
    row(
      'HTML lang',
      target.envLabel,
      /^en\b/i.test(signals.lang) ? STATUS.PASS : STATUS.FAIL,
      signals.lang ? `lang="${signals.lang}"` : 'Thiếu thuộc tính lang',
    ),
  );
  rows.push(
    row(
      'Title + mount node',
      target.envLabel,
      signals.title && signals.hasRoot ? STATUS.PASS : STATUS.FAIL,
      `${signals.title ? `title="${truncate(signals.title, 40)}"` : 'thiếu title'} · root=${signals.hasRoot ? 'có' : 'thiếu'}`,
    ),
  );

  const assets = extractAssets(html, finalUrl).slice(0, opts.maxAssets);
  if (assets.length === 0) {
    rows.push(row('Assets', target.envLabel, STATUS.SKIP, 'Không tìm thấy JS/CSS same-origin trong HTML.'));
  } else {
    const failures = [];
    let checked = 0;
    for (const asset of assets) {
      try {
        const res = await headOrGet(asset, Math.min(opts.timeoutMs, 10_000));
        checked += 1;
        if (res.status !== 200) failures.push(`${new URL(asset).pathname} → ${res.status}`);
        try {
          await res.body?.cancel();
        } catch {
          /* ignore */
        }
      } catch (error) {
        failures.push(`${new URL(asset).pathname} → ${error.message}`);
      }
    }
    rows.push(
      row(
        'Assets',
        target.envLabel,
        failures.length ? STATUS.FAIL : STATUS.PASS,
        failures.length ? `${failures.length} lỗi: ${truncate(failures.join(', '), 55)}` : `${checked}/${assets.length} asset trả 200`,
      ),
    );
  }

  if (target.type === 'admin') {
    const baseForApi = target.url ? target.origin : base;
    try {
      const res = await fetch(`${baseForApi}/api/auth/me`, {
        headers: { 'user-agent': UA, accept: 'application/json' },
        signal: AbortSignal.timeout(opts.timeoutMs),
      });
      if (res.status === 401 || res.status === 403) {
        rows.push(row('Admin API chưa đăng nhập', target.envLabel, STATUS.PASS, `HTTP ${res.status} · đúng cổng xác thực`));
      } else if (res.status === 404 && target.envLabel === 'local') {
        rows.push(row('Admin API chưa đăng nhập', target.envLabel, STATUS.SKIP, 'Express dev không có /api/auth/me (chỉ Worker/prod).'));
      } else {
        rows.push(row('Admin API chưa đăng nhập', target.envLabel, STATUS.FAIL, `HTTP ${res.status} · kỳ vọng 401/403`));
      }
    } catch (error) {
      rows.push(row('Admin API chưa đăng nhập', target.envLabel, STATUS.FAIL, `Không gọi được /api/auth/me: ${error.message}`));
    }
  }

  rows.push(
    row(
      'UI interaction',
      target.envLabel,
      STATUS.SKIP,
      'HTTP-level only; luồng click/đăng nhập cần browser session.',
    ),
  );
  return rows;
}

async function checkLegacy(base, target, opts) {
  const url = target.url ?? `${base}${target.path}`;
  const rows = [];
  if (target.envLabel === 'local') {
    rows.push(row('Redirect legacy', target.envLabel, STATUS.SKIP, 'Cloudflare _redirects chỉ chạy trên prod; local bỏ qua assert redirect.'));
    return rows.concat(await checkPage(base, { ...target, type: 'public' }, opts));
  }

  try {
    const { res, ms } = await fetchManual(url, opts.timeoutMs);
    const location = res.headers.get('location') ?? '';
    const expected = target.expectedStatus ?? 301;
    const finalPath = location ? new URL(location, url).pathname : '';
    const ok = res.status === expected && finalPath === target.to;
    rows.push(
      row(
        'Redirect legacy',
        target.envLabel,
        ok ? STATUS.PASS : STATUS.FAIL,
        `HTTP ${res.status} · ${fmtMs(ms)} · Location=${location || '(thiếu)'} · kỳ vọng ${expected} → ${target.to}`,
      ),
    );
    try {
      await res.body?.cancel();
    } catch {
      /* ignore */
    }
  } catch (error) {
    rows.push(row('Redirect legacy', target.envLabel, STATUS.FAIL, `Không gọi được ${url}: ${error.message}`));
    return rows;
  }

  return rows.concat(await checkPage(base, { ...target, path: target.to, type: 'public' }, opts));
}

async function checkApi(base, target, opts) {
  const url = `${target.origin ?? base}${target.path}`;
  const rows = [];
  const isAdminPath = /^\/(?:api\/admin|orangev2\/api\/architecture)/.test(target.path);
  const isHealth = target.path === '/api/health' || target.path === '/api/v1/health';
  const isAuthMe = target.path === '/api/auth/me';

  let res;
  let ms = 0;
  try {
    const started = Date.now();
    res = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      headers: { 'user-agent': UA, accept: 'application/json,text/plain;q=0.9,*/*;q=0.8' },
      signal: AbortSignal.timeout(opts.timeoutMs),
    });
    ms = Date.now() - started;
  } catch (error) {
    rows.push(row(`API ${target.method ?? 'GET'}`, target.envLabel, STATUS.FAIL, `Không gọi được ${url}: ${error.message}`));
    return rows;
  }

  const contentType = res.headers.get('content-type') ?? '';
  let body = '';
  try {
    body = await res.text();
  } catch {
    body = '';
  }

  if (target.method && target.method !== 'GET' && target.method !== 'ANY') {
    const mismatchOk = res.status === 404 || res.status === 405;
    rows.push(
      row(
        `API ${target.method}`,
        target.envLabel,
        mismatchOk ? STATUS.PASS : res.status >= 500 ? STATUS.FAIL : STATUS.SKIP,
        `GET → HTTP ${res.status} · ${fmtMs(ms)} · không gửi ${target.method} để tránh ghi dữ liệu`,
      ),
    );
    rows.push(row('API semantics', target.envLabel, STATUS.SKIP, `Cần ${target.method} có payload hợp lệ; runner chỉ test an toàn.`));
    return rows;
  }

  let expectedLabel = '2xx/4xx (không 5xx)';
  let ok = res.status < 500;
  if (isHealth) {
    expectedLabel = '200 JSON {ok:true}';
    ok = res.status === 200 && contentType.includes('application/json');
    if (ok) {
      try {
        const parsed = JSON.parse(body);
        ok = parsed?.ok === true;
      } catch {
        ok = false;
      }
    }
  } else if (isAuthMe || isAdminPath) {
    expectedLabel = '401/403 khi chưa đăng nhập';
    ok = res.status === 401 || res.status === 403;
  } else if (res.status === 404 && target.envLabel === 'local') {
    rows.push(row(`API ${target.method ?? 'GET'}`, target.envLabel, STATUS.SKIP, `HTTP 404 · route Worker-only, Express local không có.`));
    return rows;
  }

  rows.push(
    row(
      `API ${target.method ?? 'GET'}`,
      target.envLabel,
      ok ? STATUS.PASS : STATUS.FAIL,
      `HTTP ${res.status} · ${fmtMs(ms)} · kỳ vọng ${expectedLabel}${contentType ? ` · ${truncate(contentType, 32)}` : ''}`,
    ),
  );
  if (res.status === 200 && body) {
    rows.push(row('API body', target.envLabel, STATUS.PASS, truncate(body, 70)));
  }
  rows.push(
    row(
      'API auth',
      target.envLabel,
      STATUS.SKIP,
      isAdminPath || isAuthMe ? 'Admin SSO Bearer; runner không dùng token.' : 'Không gửi credential trong integration test.',
    ),
  );
  return rows;
}

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------
function renderTable(rows) {
  const headers = ['Mã mục', 'Hạng mục', 'Trạng thái', 'Bằng chứng', 'Mức độ', 'CWE', 'Đề xuất fix'];
  const values = rows.map((entry) => [
    entry.code || '-',
    truncate(entry.name, 22),
    entry.status,
    truncate(entry.detail, 36),
    entry.severity ?? '-',
    entry.cwe || '-',
    truncate(entry.fix ?? '-', 36),
  ]);
  const widths = headers.map((header, index) =>
    Math.max(header.length, ...values.map((line) => String(line[index]).length)),
  );
  const border = `+${widths.map((width) => '-'.repeat(width + 2)).join('+')}+`;
  const line = (cells) => `| ${cells.map((cell, index) => String(cell).padEnd(widths[index])).join(' | ')} |`;
  return [border, line(headers), border, ...values.map(line), border].join('\n');
}

function buildLinks(target, envBases) {
  const links = [];
  const pathPart = target.path || '/';
  for (const env of envBases) {
    if (env.label === 'prod') {
      const suffix = pathPart === '/' ? '/' : pathPart;
      links.push(`- 🌐 **Production:** ${PROD_BASE}${suffix}`);
      if (target.type === 'admin') {
        links.push(`- 🔒 **Nội bộ (Admin-only):** ${PROD_BASE}${suffix}`);
      }
      if (target.type === 'api') {
        links.push(`- ⚙️ **Backend / API:** ${target.method ?? 'GET'} ${PROD_BASE}${suffix}`);
      }
    } else if (env.label === 'local') {
      links.push(`- 💻 **Local:** ${env.base}${pathPart === '/' ? '/' : pathPart}`);
    } else {
      links.push(`- 🔗 **Custom:** ${env.base}${pathPart === '/' ? '/' : pathPart}`);
    }
  }
  if (target.type === 'api') {
    const auth = /^\/(?:api\/admin|orangev2\/api\/architecture)/.test(target.path) || target.path === '/api/auth/me'
      ? 'Admin/Google SSO Bearer — 401 khi chưa đăng nhập'
      : 'Public hoặc token tùy endpoint';
    links.push(`- 🔑 **Auth:** ${auth}`);
  }
  return links.join('\n');
}

function cloudflareDbForTarget(target) {
  const targetPath = target.path ?? '';
  const rules = [
    [/internal-techblog/, 'D1 pinnotedb (bảng internal_techblog_posts)'],
    [/architecture/, 'D1 pinnotedb (bảng system_architecture_sync)'],
    [/finpocket/, 'D1 pinnotedb (finpocket_transactions, finpocket_budgets, finpocket_checklist, finpocket_hidden)'],
    [/netlog|hsbc-sao-ke|\/net-log-v2/, 'D1 pinnotedb (netlog_labels, stat_resets)'],
    [/word-break/, 'D1 pinnotedb (word_break_hint_usage)'],
    [/retention/, 'D1 pinnotedb (retention_balances, retention_redemptions, retention_exchange_tiers)'],
    [/polar|payment|checkout/, 'D1 pinnotedb (polar_payments, polar_payments_new, processed_webhook_events)'],
    [/track|analytics|demographics/, 'D1 pinnotedb (route_pageviews, route_tracking_events, user_demographics)'],
    [/guide-downloads|\/guides/, 'D1 pinnotedb (guide_download_logs)'],
    [/vault|sync/, 'D1 pinnotedb (account_vaults, manual_sync_usage)'],
    [/media/, 'R2 pinnote-media + D1 pinnotedb (media_assets)'],
    [/api\/admin|\/admin/, 'D1 pinnotedb (Admin Zone)'],
  ];
  for (const [pattern, label] of rules) {
    if (pattern.test(targetPath)) return label;
  }
  if (target.type === 'api') return 'D1 pinnotedb (binding PINNOTE_DB)';
  if (target.type === 'legacy') return 'Không có (redirect tĩnh Cloudflare Pages)';
  return 'Không có DB trực tiếp (frontend tĩnh; dữ liệu qua API khi dùng tính năng)';
}

function printReport({ target, rows, notes, envBases, logInfo }) {
  const pass = rows.filter((entry) => entry.status === STATUS.PASS).length;
  const failed = rows.filter((entry) => entry.status === STATUS.FAIL).length;
  const skipped = rows.filter((entry) => entry.status === STATUS.SKIP).length;

  console.log(`\n🧪 [ii] Integration test: ${target.input ?? target.path} (${target.type}${target.method ? ` ${target.method}` : ''})\n`);
  if (logInfo) {
    console.log(`🪪 Run ID: ${logInfo.runId} · Log: ${logInfo.relPath}${logInfo.error ? ' (GHI LOG LỖI — xem GHI CHÚ)' : ''}`);
  }
  console.log(`🗄️ Cloudflare DB liên quan: ${cloudflareDbForTarget(target)}\n`);
  console.log(renderTable(rows));
  console.log(`\nTổng: ${pass} PASS · ${failed} FAIL · ${skipped} SKIP`);
  const dims6 = ['1. API & Contract', '2. Database & Storage', '3. Auth & Authorization (SSO)', '4. 3rd-Party & Webhooks', '5. Routing & Regression', '6. Edge Cases & Empty State'];
  console.log('\nChecklist 6 điểm:');
  for (const dim of dims6) {
    const dimRows = rows.filter((entry) => dimension6ForName(entry.name) === dim);
    const dimStatus = dimRows.some((e) => e.status === STATUS.FAIL) ? STATUS.FAIL
      : dimRows.some((e) => e.status === STATUS.PASS) ? STATUS.PASS : STATUS.SKIP;
    const counts = ['PASS', 'FAIL', 'SKIP'].map((s) => `${s} ${dimRows.filter((e) => e.status === s).length}`).join(' · ');
    console.log(`  [${dimStatus}] ${dim} (${counts})`);
  }
  if (failed > 0) {
    const rank = { Critical: 0, High: 1, Medium: 2, Low: 3 };
    const fails = rows
      .filter((entry) => entry.status === STATUS.FAIL)
      .sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9));
    console.log('\nLỗ hổng/FAIL theo mức độ giảm dần:');
    for (const entry of fails) {
      console.log(`- [${entry.code || '-'}] ${entry.name} → FAIL (${entry.severity}${entry.cwe ? ` · ${entry.cwe}` : ''}) [${entry.env}]`);
    }
  }

  if (notes.length || failed) {
    console.log('\n+-------------------------------- GHI CHÚ --------------------------------');
    for (const note of notes) console.log(`| • ${truncate(note, 70)}`);
    if (failed) console.log('| • Có FAIL — đọc bằng chứng ở bảng trên và log gốc trước khi sửa.');
    console.log('+-------------------------------------------------------------------------');
  }

  console.log('\nLIÊN KẾT');
  console.log(buildLinks(target, envBases));
  console.log('\nGhi chú an toàn: runner chỉ gửi GET/HEAD, không POST/PUT/DELETE và không tạo dữ liệu test.');
  console.log('ii toàn cục trên máy này (chạy 1 lần): npm link');
  console.log('Hoặc thêm vào ~/.zshrc: alias ii="node $PWD/scripts/ii-test.mjs"\n');
  return failed === 0 ? 0 : 1;
}

function printList(arch) {
  console.log('\n📚 [ii] Route/feature map từ architecture.md\n');
  console.log(`PUBLIC (${arch.public.length})`);
  for (const entry of arch.public) console.log(`  ${entry.path.padEnd(36)} tab=${entry.tab}`);
  console.log(`\nADMIN (${arch.admin.length})`);
  for (const entry of arch.admin) console.log(`  ${entry.path}`);
  console.log(`\nLEGACY (${arch.legacy.length})`);
  for (const entry of arch.legacy) console.log(`  ${entry.from} → ${entry.to} (${entry.status})`);
  console.log(`\nAPI (${arch.api.length})`);
  for (const entry of arch.api) console.log(`  ${entry.method.padEnd(6)} ${entry.path}`);
  console.log(`\nAlias tên chức năng: ${ALIASES.size}`);
  console.log('Ví dụ: npm run ii -- --target=sso --env=both\n');
}

// ---------------------------------------------------------------------------
// Interactive prompts
// ---------------------------------------------------------------------------
async function promptForTarget(opts) {
  if (opts.json) return;
  const canPrompt = input.isTTY && output.isTTY;
  const needsTarget = !opts.target;
  const needsEnv = !opts.env;

  if (!canPrompt) {
    if (needsTarget) {
      fail(
        [
          'Không có --target và phiên này không phải terminal tương tác.',
          'Agent phải hỏi người dùng tên chức năng/route rồi chạy lại:',
          '  npm run ii -- --target=/focus --env=local',
          'Xem danh sách: npm run ii -- --list',
        ].join('\n'),
        3,
      );
    }
    if (needsEnv) opts.env = 'local';
    return;
  }

  if (!needsTarget && !needsEnv) return;

  const rl = readline.createInterface({ input, output });
  try {
    if (needsTarget) {
      const answer = (await rl.question('🔎 [ii] Nhập tên chức năng hoặc routing URL muốn test (vd: /focus, sso, net-log-v2): ')).trim();
      if (!answer) fail('Chưa nhập mục tiêu test. Đã hủy.', 1);
      opts.target = answer;
    }
    if (!opts.env) {
      const answer = (await rl.question('🌐 Môi trường [1: Local (http://127.0.0.1:8787) | 2: Production (https://shday.app) | 3: Cả hai]: ')).trim();
      opts.env = answer === '2' ? 'prod' : answer === '3' ? 'both' : 'local';
    }
  } finally {
    rl.close();
  }
}

// ---------------------------------------------------------------------------
// Run-ID log (mỗi lần chạy ii = một block trong logs/test_intergration.log)
// ---------------------------------------------------------------------------
function createRunId(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value ?? '00';
  const stamp = `${get('year')}${get('month')}${get('day')}-${get('hour')}${get('minute')}${get('second')}`;
  return `RUN-${stamp}-${crypto.randomBytes(2).toString('hex')}`;
}

function createRunLogger({ opts, target, envLabels }) {
  if (opts.noLog) return null;
  const startedAt = new Date();
  const runId = createRunId(startedAt);
  const logPath = opts.logPath ? path.resolve(ROOT, opts.logPath) : DEFAULT_LOG_PATH;
  const targetName = target.input ?? target.path;
  let written = false;

  return {
    runId,
    logPath,
    relPath: path.relative(ROOT, logPath),
    write(rows, notes = [], error = null) {
      if (written) return { runId, logPath, relPath: path.relative(ROOT, logPath) };
      written = true;
      const endedAt = new Date();
      const pass = rows.filter((entry) => entry.status === STATUS.PASS).length;
      const lines = [
        `[${runId}] === BẮT ĐẦU INTEGRATION TEST: ${targetName}${envLabels.length ? ` (${envLabels.join(', ')})` : ''} ===`,
        `[${runId}] Thời gian bắt đầu: ${startedAt.toISOString()}`,
        `[${runId}] Các task đã thực hiện:`,
        ...rows.map(
          (entry) =>
            `  - [${entry.env}]${entry.code ? ` [${entry.code}]` : ''} ${entry.name} → ${entry.status}${entry.detail ? ` (${truncate(entry.detail, 140)})` : ''}`,
        ),
        ...notes.map((note) => `  - GHI CHÚ: ${truncate(note, 140)}`),
        ...(error ? [`  - LỖI: ${truncate(error?.message ?? String(error), 200)}`] : []),
        `[${runId}] === KẾT THÚC INTEGRATION TEST: ${pass}/${rows.length} === · Thời gian kết thúc: ${endedAt.toISOString()}`,
        '',
      ];
      const block = `${lines.join('\n')}\n`;
      try {
        fs.mkdirSync(path.dirname(logPath), { recursive: true });
        fs.appendFileSync(logPath, block, 'utf8');
        return { runId, logPath, relPath: path.relative(ROOT, logPath) };
      } catch (writeError) {
        console.warn(`⚠️  [ii] Không ghi được log ${path.relative(ROOT, logPath)}: ${writeError.message}`);
        return { runId, logPath, relPath: path.relative(ROOT, logPath), error: writeError.message };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    usage();
    return 0;
  }

  const arch = parseArchitecture();
  if (opts.list) {
    printList(arch);
    return 0;
  }

  await promptForTarget(opts);

  const target = resolveTarget(opts.target, arch);
  const envBases = [];
  let localRuntime = null;
  let runLogger = null;
  const rows = [];
  const notes = [];

  try {
    if (target.type === 'url' && target.url && target.origin) {
      envBases.push({ label: target.envLabel, base: target.origin });
      if (opts.env && opts.env !== target.envLabel && opts.env !== 'both') {
        console.warn(`⚠️  [ii] URL đầy đủ đã chỉ định ${target.envLabel}; bỏ qua --env=${opts.env}.`);
      }
    } else if (opts.env === 'prod') {
      envBases.push({ label: 'prod', base: PROD_BASE });
    } else if (opts.env === 'both') {
      localRuntime = await resolveLocalRuntime(opts);
      envBases.push({ label: 'local', base: localRuntime.base });
      envBases.push({ label: 'prod', base: PROD_BASE });
    } else {
      localRuntime = await resolveLocalRuntime(opts);
      envBases.push({ label: 'local', base: localRuntime.base });
    }

    runLogger = createRunLogger({ opts, target, envLabels: envBases.map((entry) => entry.label) });

    if (localRuntime?.spawned) {
      notes.push(`Đã tự bật dev server ở ${localRuntime.base} và sẽ tắt sau khi test.`);
    }
    for (const env of envBases) {
      const envTarget = { ...target, envLabel: env.label };
      if (target.type === 'api') {
        rows.push(...(await checkApi(env.base, envTarget, opts)));
      } else if (target.type === 'legacy') {
        rows.push(...(await checkLegacy(env.base, envTarget, opts)));
      } else {
        rows.push(...(await checkPage(env.base, envTarget, opts)));
      }
      rows.push(...(await checkSixPointExtras(env.base, envTarget, opts)));
    }
    rows.push(...runMatchingTestSuites(target));

    const failed = rows.filter((entry) => entry.status === STATUS.FAIL);
    if (failed.length) notes.push(`${failed.length} test FAIL — xem bằng chứng và cân nhắc sửa theo quy tắc failure-fix.`);
    notes.push('Template [A1]–[I2]: runner HTTP bao phủ trực tiếp A1/B1/D1 [+ G1 dạng SKIP an toàn]; các chiều còn lại do agent bổ sung thủ công kèm SKIP có lý do khi áp dụng được.');

    const logInfo = runLogger ? runLogger.write(rows, notes) : null;

    if (opts.json) {
      const payload = {
        ok: failed.length === 0,
        run: logInfo ? { id: logInfo.runId, logFile: logInfo.relPath } : null,
        cloudflareDb: cloudflareDbForTarget(target),
        target: { input: target.input ?? target.path, type: target.type, path: target.path, method: target.method ?? null },
        envs: envBases,
        results: rows,
        notes,
        links: buildLinks(target, envBases),
      };
      console.log(JSON.stringify(payload, null, 2));
      return failed.length === 0 ? 0 : 1;
    }

    return printReport({ target, rows, notes, envBases, logInfo });
  } catch (error) {
    if (runLogger) runLogger.write(rows, notes, error);
    throw error;
  } finally {
    if (localRuntime?.spawned && localRuntime.child) {
      console.log('🧹 [ii] Tắt dev server do runner tự bật…');
      stopProcessGroup(localRuntime.child);
      await sleep(700);
      if (localRuntime.child.exitCode === null) {
        try {
          process.kill(-localRuntime.child.pid, 'SIGKILL');
        } catch {
          /* ignore */
        }
      }
    }
  }
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(`\n❌ [ii] Lỗi không mong đợi: ${error?.stack ?? error}\n`);
    process.exit(1);
  });
