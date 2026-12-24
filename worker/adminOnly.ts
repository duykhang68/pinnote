/**
 * Khu riêng `/admin-only`: phần logic thuần (không phụ thuộc runtime Cloudflare)
 * để quyết định đường dẫn nào dùng chung, đường dẫn nào phải mang tiền tố.
 *
 * Private area `/admin-only`: pure path logic, kept free of Cloudflare runtime
 * APIs so it can be unit-tested with node --test.
 */
export const ADMIN_BASE = '/admin-only';
export const APEX_HOST = 'shday.app';

/** Đường dẫn máy móc, pháp lý và file tĩnh: luôn ở gốc, không gắn tiền tố. */
const SHARED_TREES = ['/api', '/legal', '/q', '/s', '/.well-known', '/assets', '/static', '/icons', '/fonts', '/vendor', '/js', '/public'];
const SHARED_EXACT = new Set(['/terms', '/refund-policy', '/favicon.ico']);

export function isSharedPath(pathname: string): boolean {
  if (SHARED_EXACT.has(pathname)) return true;
  return SHARED_TREES.some((tree) => pathname === tree || pathname.startsWith(`${tree}/`));
}

export function isAdminPath(pathname: string): boolean {
  return pathname === ADMIN_BASE || pathname.startsWith(`${ADMIN_BASE}/`);
}

/**
 * Tiền tố bị lặp (`/admin-only/admin-only/x`) → `/admin-only/x`; null khi URL đã đúng.
 * Dấu câu dính ở cuối khi bấm/chép link (`/admin-only.`) cũng được bỏ.
 * Collapses a repeated prefix and punctuation glued to a copied link; null when
 * the path is already canonical.
 */
export function collapseAdminBase(pathname: string): string | null {
  const next = pathname
    .replace(/^((?:\/admin-only)+)[.,;:!?*)\]]+$/, '$1')
    .replace(/^(?:\/admin-only)+(?=\/admin-only(?:\/|$))/, '');
  return next === pathname ? null : next;
}

/** `/admin-only/blog/x` → `/blog/x`; `/admin-only/home` là trang chủ cũ. */
export function stripAdminBase(pathname: string): string {
  const rest = pathname.slice(ADMIN_BASE.length) || '/';
  return rest === '/home' || rest === '/home/' ? '/' : rest;
}

/** Portal của stillhere trùng tên `/developers` với PinNote nên có đường riêng. */
export const DEVELOPER_PORTAL = '/developer-portal';

/** Trang (client route) của PinNote. TREES = PinNote sở hữu cả đường dẫn con. */
const PINNOTE_TREES = new Set(['admin', 'blog', 'features', 'game', 'guides', 'mini-game', 'net-log-v2',
  'notes', 'partner-report', 'templates', 'user-guide', 'word-break']);
const PINNOTE_EXACT = new Set(['app', 'auth', 'backup', 'branding-identity', 'changelog', 'checkout',
  'chrome-extension', 'developers', 'extension-welcome', 'finpocket', 'focus', 'hsbc-sao-ke',
  'labubu-pikachu', 'pet-club', 'pinnote', 'pricing', 'products', 'settings', 'shday-branding', 'themes']);

export function isPinnotePage(pathname: string): boolean {
  const parts = pathname.split('/').filter(Boolean);
  const head = parts[0] ?? '';
  return PINNOTE_TREES.has(head) || (parts.length === 1 && PINNOTE_EXACT.has(head));
}

/** Đường dẫn cũ đã đổi tên (trước đây nằm trong public/_redirects). */
export function renamedPath(pathname: string): string | null {
  if (pathname === '/changelog.md') return '/changelog';
  if (/^\/net-log-v2(?:\/|$)/.test(pathname)) return '/hsbc-sao-ke';
  const game = /^\/(?:mini-)?game(\/.*)?$/.exec(pathname);
  return game ? `/word-break${game[1] ?? ''}` : null;
}

/**
 * Gắn `/admin-only` cho link nội bộ của trang cũ. Link ngoài, link tương đối,
 * đường dẫn dùng chung và link đã có tiền tố được giữ nguyên.
 */
export function toAdminUrl(value: string, host: string = APEX_HOST): string {
  const raw = value.trim();
  let path = raw;
  const absolute = /^https?:\/\/([^/?#]+)(.*)$/i.exec(raw);
  if (absolute) {
    const target = absolute[1].toLowerCase();
    if (target !== APEX_HOST && target !== host.toLowerCase()) return value;
    path = absolute[2] || '/';
    if (!path.startsWith('/')) path = `/${path}`;
  }
  if (!path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) return value;
  const cut = path.search(/[?#]/);
  const pathname = cut < 0 ? path : path.slice(0, cut);
  const suffix = cut < 0 ? '' : path.slice(cut);
  if (isSharedPath(pathname) || isAdminPath(pathname)) return value;
  return pathname === '/' ? `${ADMIN_BASE}${suffix}` : `${ADMIN_BASE}${pathname}${suffix}`;
}

/** Cookie có Path riêng (vd `Path=/orange`) phải theo trang sang đường dẫn mới. */
export function toAdminCookie(cookie: string): string {
  return cookie.replace(/(;\s*Path=)(\/[^;]*)/i, (whole, key: string, path: string) =>
    path === '/' || isSharedPath(path) || isAdminPath(path) ? whole : `${key}${ADMIN_BASE}${path}`);
}

/** Đích quay về sau đăng nhập; stillhere chỉ nhận tối đa 200 ký tự. */
export function loginUrl(returnTo: string): string {
  const safe = isAdminPath(returnTo.split(/[?#]/)[0]) && returnTo.length <= 200 ? returnTo : ADMIN_BASE;
  return `/api/auth/google/login?mode=user&returnTo=${encodeURIComponent(safe)}`;
}
