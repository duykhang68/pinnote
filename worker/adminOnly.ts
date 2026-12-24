/**
 * Khu riêng `/admin-only`: phần logic thuần (không phụ thuộc runtime Cloudflare)
 * để quyết định đường dẫn nào dùng chung, đường dẫn nào phải mang tiền tố.
 *
 * Private area `/admin-only`: pure path logic, kept free of Cloudflare runtime
 * APIs so it can be unit-tested with node --test.
 */
export const ADMIN_BASE = '/admin-only';
export const OLD_ADMIN_BASE = `${ADMIN_BASE}/old-admin`;
export const LOGOUT_PATH = `${ADMIN_BASE}/logout`;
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

/** Giao diện quản trị cũ, gom dưới `/admin-only/old-admin/<đường dẫn cũ>`. */
const OLD_ADMIN_TREES = new Set(['orange', 'orangev2', 'orangev3', 'admin', 'seo-dashboard', 'analytics-pulse']);

export function isOldAdminPage(pathname: string): boolean {
  return OLD_ADMIN_TREES.has(pathname.split('/')[1] ?? '');
}

/** Đường dẫn cũ → URL đúng trong khu riêng. Old path → its canonical private URL. */
export function adminUrlFor(pathname: string): string {
  if (pathname === '/') return ADMIN_BASE;
  return `${isOldAdminPage(pathname) ? OLD_ADMIN_BASE : ADMIN_BASE}${pathname}`;
}

/** `/admin-only[/old-admin]/x` → `/x`; `/admin-only/home` là trang chủ cũ. */
export function stripAdminBase(pathname: string): string {
  const base = pathname === OLD_ADMIN_BASE || pathname.startsWith(`${OLD_ADMIN_BASE}/`) ? OLD_ADMIN_BASE : ADMIN_BASE;
  const rest = pathname.slice(base.length) || '/';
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
  return `${adminUrlFor(pathname)}${suffix}`;
}

/** Cookie có Path riêng (vd `Path=/orange`) phải theo trang sang đường dẫn mới. */
export function toAdminCookie(cookie: string): string {
  return cookie.replace(/(;\s*Path=)(\/[^;]*)/i, (whole, key: string, path: string) =>
    path === '/' || isSharedPath(path) || isAdminPath(path) ? whole : `${key}${adminUrlFor(path)}`);
}

/** Đích quay về sau đăng nhập; stillhere chỉ nhận tối đa 200 ký tự. */
export function loginUrl(returnTo: string): string {
  const safe = isAdminPath(returnTo.split(/[?#]/)[0]) && returnTo.length <= 200 ? returnTo : ADMIN_BASE;
  return `/api/auth/google/login?mode=user&returnTo=${encodeURIComponent(safe)}`;
}

/** Cookie phiên SSO của stillhere (Orange / unified / account). */
export const SHDAY_SESSION_COOKIES = ['orange_google_session', 'sh_unified_auth', 'sh_account'];

/** stillhere ký phiên Google 30 ngày; cookie Orange chỉ có `exp`, không có `iat`. */
const GOOGLE_SESSION_TTL = 30 * 24 * 60 * 60;
/** Phiên admin cũ hơn mức này không mở được khu riêng, phải đăng nhập lại. */
export const ADMIN_SESSION_MAX_AGE = 12 * 60 * 60;
/** Khoảng chờ cho lượt quay về từ Google ở trình duyệt không gửi Sec-Fetch-Site. */
export const FRESH_LOGIN_WINDOW = 60;

function tokenPayload(token: string): Record<string, unknown> | null {
  try {
    const body = token.slice(0, token.lastIndexOf('.')).replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(body), (char) => char.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Thời điểm đăng nhập SSO gần nhất (giây) đọc từ cookie phiên; null khi không có.
 * Chỉ dùng để tính tuổi phiên: chữ ký và quyền admin vẫn do stillhere kiểm tra.
 * Latest SSO sign-in time from the session cookies. Used for age only; stillhere
 * still verifies the signature and the admin role.
 */
export function sessionLoginAt(cookieHeader: string): number | null {
  let latest: number | null = null;
  for (const part of cookieHeader.split(';')) {
    const cut = part.indexOf('=');
    const name = part.slice(0, cut).trim();
    if (name !== 'orange_google_session' && name !== 'sh_unified_auth') continue;
    const payload = tokenPayload(part.slice(cut + 1).trim());
    const at = name === 'sh_unified_auth' ? payload?.iat : typeof payload?.exp === 'number' ? payload.exp - GOOGLE_SESSION_TTL : null;
    if (typeof at === 'number' && (latest === null || at > latest)) latest = at;
  }
  return latest;
}

/**
 * Mở thẳng `/admin-only/` (gõ URL, bookmark, link từ app khác) luôn phải đăng
 * nhập lại dù phiên cũ còn hạn. Đi từ trong trang ra, hoặc vừa quay về từ
 * Google, thì không hỏi lại.
 * Opening `/admin-only/` directly always asks for SSO, even with a live session.
 */
export function mustSignInAgain(url: URL, headers: Headers, nowSec: number): boolean {
  if (url.pathname !== ADMIN_BASE && url.pathname !== `${ADMIN_BASE}/`) return false;
  if (url.searchParams.has('auth')) return true;
  const site = headers.get('sec-fetch-site');
  if (site !== null && site !== 'none') return false;
  const loginAt = sessionLoginAt(headers.get('cookie') ?? '');
  return loginAt === null || nowSec - loginAt > FRESH_LOGIN_WINDOW;
}

/**
 * Request ở gốc có phát ra từ trang cũ trong `/admin-only` không (JS của trang cũ
 * còn gọi đường dẫn gốc). URL gõ tay không bao giờ khớp, nên gõ sai vẫn là 404.
 * True only for requests made by a legacy page; a typed URL never matches.
 */
export function isFromAdminArea(url: URL, headers: Headers): boolean {
  if (headers.get('sec-fetch-site') === 'same-origin' && (headers.get('sec-fetch-mode') ?? 'navigate') !== 'navigate') return true;
  try {
    const from = new URL(headers.get('referer') ?? '');
    return from.origin === url.origin && isAdminPath(from.pathname);
  } catch {
    return false;
  }
}

/**
 * stillhere báo lỗi đăng nhập bằng cách chuyển về `/orangev2?auth=<mã>`, nay là
 * 404. Trả về đích mới ở `/admin-only/`, hoặc null khi không phải lỗi đăng nhập.
 */
export function signInErrorUrl(location: string): string | null {
  const match = /^\/orangev2(?:\/orangev1)?\?(.*)$/.exec(location);
  const code = match && new URLSearchParams(match[1]).get('auth');
  return code ? `${ADMIN_BASE}/?auth=${encodeURIComponent(code)}` : null;
}
