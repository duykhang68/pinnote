/**
 * Cổng của shday.app.
 *
 * - Gốc `/` và `/*` dành cho nội dung mới trong thư mục `site/`.
 * - Toàn bộ dự án cũ (PinNote + hệ sinh thái ShDay ở Worker `stillhere`) nằm
 *   dưới `/admin-only/<đường dẫn cũ>`, chỉ mở cho phiên admin của stillhere.
 *   UI quản trị cũ gom tiếp vào `/admin-only/old-admin/<đường dẫn cũ>`.
 * - `/api/*`, trang pháp lý, link ngắn `/q` và file tĩnh giữ nguyên ở gốc vì
 *   webhook, SSO và các app khác đang gọi (xem isSharedPath).
 *
 * shday.app gateway: the root serves new content from `site/`; every legacy
 * project lives under `/admin-only/<old path>` behind the stillhere admin
 * session; APIs, legal pages, short links and static files stay at the root.
 */
import pinnote, { googleSheetsAccessToken } from './index';
import {
  ADMIN_BASE, ADMIN_SESSION_MAX_AGE, APEX_HOST, DEVELOPER_PORTAL, LOGOUT_PATH, OLD_ADMIN_BASE, SHDAY_SESSION_COOKIES, adminUrlFor, collapseAdminBase,
  isAdminPath, isFromAdminArea, isOldAdminPage, isPinnotePage, isSharedPath, mustSignInAgain, renamedPath, sessionLoginAt, signInErrorUrl,
  stripAdminBase, toAdminCookie, toAdminUrl,
} from './adminOnly';
import { isKoreanApi, koreanApi } from './koreanLessons';
import { type SuperPromptEnv, isSuperPromptApi, superPromptApi } from './superPrompt';
import { isSuperPromptAdminApi, superPromptAdminApi } from './superPromptAdmin';
import { announce, isSeoPath, seoPage } from './seo';
import { SYNC_PATH, type SyncEnv, superPromptSync } from './superPromptSync';
import { ADMIN_PAGE, adminActor, adminAuthApi, isAdminPagePath } from './superPromptAuth';
import { TRACK_PATH, trackUsage } from './superPromptUsage';
import firebaseConfig from '../firebase-applet-config.json';
import { deniedPage, hubPage, logoutFailedPage, oldAdminPage, signInPage } from './adminOnlyPages';

/** Kiểu tối thiểu của HTMLRewriter (runtime Cloudflare). */
interface RewriterElement {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  append(content: string, options: { html: boolean }): void;
}
interface Rewriter {
  on(selector: string, handler: { element(el: RewriterElement): void }): Rewriter;
  transform(response: Response): Response;
}
declare const HTMLRewriter: new () => Rewriter;

interface Binding {
  fetch(request: Request): Promise<Response>;
}

export interface GatewayEnv extends SuperPromptEnv, SyncEnv {
  ASSETS: Binding;
  SHDAY?: Binding;
}

interface App {
  fetch(request: Request, env: GatewayEnv, ctx: unknown): Response | Promise<Response>;
}

const app = pinnote as unknown as App;

/** Namespace `/api/<tên>` mà PinNote có route (xem architecture.md). */
const PINNOTE_API = new Set([
  '',
  'admin',
  'analytics',
  'auth',
  'demographics',
  'finpocket',
  'health',
  'i18n',
  'netlog',
  'retention',
  'track',
  'v1',
  'webhooks',
  'word-break',
]);

/**
 * `/orangev2/api/*` là của stillhere (Admin Zone Orange); PinNote chỉ giữ hai
 * alias kiến trúc. Trước đây cả nhánh bị gửi cho PinNote nên API Orange trả 404.
 * `/orangev2/api/*` belongs to stillhere (Orange Admin Zone); PinNote keeps only
 * the two architecture aliases (previously the whole branch hit PinNote → 404).
 */
const PINNOTE_ORANGE_ALIASES = new Set(['/orangev2/api/architecture', '/orangev2/api/architecture/sync']);

/**
 * Namespace `/api/auth` dùng chung hai hệ SSO: PinNote xác thực bằng Bearer
 * Firebase, stillhere bằng cookie phiên. Quy tắc: OAuth/password/logout luôn của
 * stillhere; `/api/auth/me` thuộc stillhere khi request mang cookie ShDay mà
 * không có Bearer (nếu không PinNote trả 401 và Orange tưởng chưa đăng nhập).
 */
function isShdayAuthRequest(request: Request, pathname: string): boolean {
  if (!pathname.startsWith('/api/auth/')) return false;
  if (/^\/api\/auth\/(?:google|password|firebase)\//.test(pathname) || pathname === '/api/auth/logout') return true;
  if (pathname !== '/api/auth/me' || request.headers.has('authorization')) return false;
  const cookie = request.headers.get('cookie') ?? '';
  return SHDAY_SESSION_COOKIES.some((name) => cookie.includes(`${name}=`));
}

function ecosystem(request: Request, env: GatewayEnv): Promise<Response> {
  return env.SHDAY ? env.SHDAY.fetch(request) : env.ASSETS.fetch(request);
}

/**
 * Mọi `<nhãn>.shday.app` (www, pinnote…) chuyển 301 về apex, giữ path + query.
 * Every `<label>.shday.app` 301s to the apex.
 */
function apexRedirect(url: URL): Response | null {
  const host = url.hostname.toLowerCase();
  if (host === APEX_HOST || !host.endsWith(`.${APEX_HOST}`)) return null;
  return Response.redirect(`https://${APEX_HOST}${url.pathname}${url.search}`, 301);
}

type AdminState = 'admin' | 'guest' | 'denied';

const nowSec = (): number => Math.floor(Date.now() / 1000);

/**
 * Hỏi stillhere xem cookie này có phải admin không: 200 + ok là admin, 401 là
 * chưa đăng nhập, mọi trường hợp khác (404, 403, 5xx, lỗi mạng) là từ chối.
 * Phiên SSO quá ADMIN_SESSION_MAX_AGE được coi như chưa đăng nhập.
 * Fail closed: only an explicit 200 `{ ok: true }` opens the private area.
 */
async function adminState(request: Request, env: GatewayEnv): Promise<AdminState> {
  const cookie = request.headers.get('cookie') ?? '';
  if (!SHDAY_SESSION_COOKIES.some((name) => cookie.includes(`${name}=`))) return 'guest';
  const loginAt = sessionLoginAt(cookie);
  if (loginAt === null || nowSec() - loginAt > ADMIN_SESSION_MAX_AGE) return 'guest';
  if (!env.SHDAY) return 'denied';
  try {
    const res = await env.SHDAY.fetch(
      new Request(`https://${APEX_HOST}/api/admin/source-backup/status`, {
        headers: { cookie, accept: 'application/json' },
        redirect: 'manual',
      })
    );
    if (res.status === 401) return 'guest';
    if (res.status !== 200) return 'denied';
    const body = (await res.json()) as { ok?: unknown };
    return body?.ok === true ? 'admin' : 'denied';
  } catch {
    return 'denied';
  }
}

/**
 * Nút đăng xuất: stillhere thu hồi phiên và trả lệnh xoá cookie, cổng chuyển tiếp
 * rồi đưa về trang đăng nhập. Chỉ nhận form gửi từ chính shday.app.
 */
async function logout(request: Request, env: GatewayEnv, url: URL): Promise<Response> {
  const site = request.headers.get('sec-fetch-site');
  const sameOrigin = site ? site === 'same-origin' : request.headers.get('origin') === url.origin;
  if (!sameOrigin) return new Response('Forbidden', { status: 403, headers: { 'cache-control': 'no-store' } });
  const headers = new Headers({ location: `${ADMIN_BASE}/?auth=logged_out`, 'cache-control': 'private, no-store' });
  const cookie = request.headers.get('cookie') ?? '';
  if (SHDAY_SESSION_COOKIES.some((name) => cookie.includes(`${name}=`))) {
    try {
      const res = await env.SHDAY!.fetch(
        new Request(`https://${APEX_HOST}/api/auth/logout`, { method: 'POST', headers: { cookie, accept: 'application/json' } })
      );
      if (!res.ok) return logoutFailedPage();
      for (const value of res.headers.getSetCookie()) headers.append('set-cookie', value);
    } catch {
      return logoutFailedPage();
    }
  }
  return new Response(null, { status: 303, headers });
}

/** Nội dung mới: `site/<path>` trong bản build. Trả null khi không có file. */
async function siteAsset(request: Request, env: GatewayEnv, url: URL): Promise<Response | null> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const target = new URL(url);
  target.pathname = `/site${url.pathname}`;
  const res = await env.ASSETS.fetch(new Request(target, request));
  if (res.status >= 300 && res.status < 400 && res.status !== 304) {
    const location = res.headers.get('location');
    if (!location) return null;
    const to = new URL(location, target);
    if (!to.pathname.startsWith('/site/')) return null;
    return new Response(null, { status: res.status, headers: { location: `${to.pathname.slice('/site'.length)}${to.search}` } });
  }
  return res.ok || res.status === 304 ? res : null;
}

/** Cửa sổ Google của Firebase cần thêm vài nguồn so với các trang còn lại. */
const LOGIN_CSP = [
  "default-src 'none'", "script-src 'self' https://apis.google.com", "style-src 'self'", "img-src 'self' data:",
  "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com",
  `frame-src https://${firebaseConfig.authDomain}`, "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

const ACCOUNT_PAGE = '/account';
/**
 * Trang tài khoản mở cửa sổ đăng nhập Google nên cần CSP riêng. Không chuyển tiếp If-None-Match: phản hồi 304 sẽ
 * mang CSP chung của file tĩnh và đè mất CSP này trong bộ nhớ đệm của trình duyệt.
 */
async function accountPage(request: Request, env: GatewayEnv, url: URL): Promise<Response> {
  const page = await env.ASSETS.fetch(new Request(new URL('/site/account', url.origin)));
  if (!page.ok) return new Response('Unavailable', { status: 503, headers: { 'cache-control': 'no-store' } });
  const headers = new Headers(page.headers);
  headers.delete('etag');
  headers.set('cache-control', 'private, no-store');
  headers.set('content-security-policy', LOGIN_CSP);
  return new Response(request.method === 'HEAD' ? null : page.body, { status: 200, headers });
}

/** Trang con báo cáo đồng bộ, cùng phiên đăng nhập với trang quản trị. */
const SYNC_REPORT_PAGE = `${ADMIN_PAGE}/sync-report`;
/** Trang riêng của một bài tiếng Hàn. Mọi bài dùng chung một file HTML không chứa dữ liệu; nội dung lấy qua API có phiên. */
const LESSONS_PAGE = `${ADMIN_PAGE}/korean`;
const lessonIdOf = (pathname: string): string | null => /^\/super-prompt-admin\/korean\/([a-z0-9][a-z0-9-]{1,30})\/?$/i.exec(pathname)?.[1] ?? null;

/**
 * `/super-prompt-admin`: có đăng nhập và phiên riêng, không dùng phiên của `/admin-only`.
 * Chưa đăng nhập thì hiện màn đăng nhập ngay tại đây.
 */
async function superPromptAdmin(request: Request, env: GatewayEnv, ctx: unknown, url: URL): Promise<Response> {
  const { pathname } = url;
  if (pathname.startsWith(`${ADMIN_PAGE}/auth/`)) return adminAuthApi(request, env.PINNOTE_DB, url, firebaseConfig.projectId);
  const actor = await adminActor(request, env.PINNOTE_DB);
  const signedIn = actor !== null;
  if (isSuperPromptAdminApi(pathname)) {
    const since = nowSec();
    const res = signedIn ? await superPromptAdminApi(request, { ...env, sheetsToken: () => googleSheetsAccessToken(env as unknown as Parameters<typeof googleSheetsAccessToken>[0]) }, url, actor) : null;
    // Mở bán, gỡ hoặc đồng bộ bài tiếng Hàn xong thì báo máy tìm kiếm, chạy ngầm sau khi đã trả lời.
    if (res?.ok && request.method === 'POST' && pathname.startsWith(`${ADMIN_PAGE}/api/korean/`)) (ctx as { waitUntil?(work: Promise<unknown>): void }).waitUntil?.(announce(env.PINNOTE_DB, since));
    if (res) return res;
    return Response.json({ ok: false, error: 'SIGN_IN_REQUIRED' }, { status: 401, headers: { 'cache-control': 'private, no-store' } });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  const lessonId = lessonIdOf(pathname);
  const lessonPage = lessonId && `${LESSONS_PAGE}/${lessonId.toUpperCase()}`;
  if (lessonPage && pathname !== lessonPage) return new Response(null, { status: 308, headers: { location: `${lessonPage}${url.search}` } });
  if (pathname === LESSONS_PAGE || pathname === `${LESSONS_PAGE}/`) return new Response(null, { status: 308, headers: { location: `${ADMIN_PAGE}?view=korean` } });
  if (!lessonPage && pathname !== ADMIN_PAGE && pathname !== SYNC_REPORT_PAGE) {
    const clean = pathname.replace(/(?:\.html|\/)$/, '');
    return clean === ADMIN_PAGE || clean === SYNC_REPORT_PAGE ? new Response(null, { status: 308, headers: { location: clean } }) : notFound(env, url);
  }
  const page = await env.ASSETS.fetch(new Request(new URL(signedIn ? `/site${lessonPage ? `${ADMIN_PAGE}/korean-lesson` : pathname}` : '/site/sp/login', url.origin)));
  if (!page.ok) return new Response('Unavailable', { status: 503, headers: { 'cache-control': 'no-store' } });
  const headers = new Headers(page.headers);
  headers.delete('etag');
  headers.set('cache-control', 'private, no-store');
  headers.set('x-robots-tag', 'noindex, nofollow');
  if (!signedIn) headers.set('content-security-policy', LOGIN_CSP);
  return new Response(request.method === 'HEAD' ? null : page.body, { status: signedIn ? 200 : 401, headers });
}

/** Trang chung ở gốc (điều khoản, trang ngắn): thêm beacon đếm lượt, không đổi nội dung hay URL. */
function withBeacon(request: Request, res: Response): Response {
  if (request.method !== 'GET' || res.status !== 200 || !res.headers.get('content-type')?.includes('text/html')) return res;
  const inject = { element(el: RewriterElement): void { el.append('<script src="/sp/beacon.js" defer></script>', { html: true }); } };
  return new HTMLRewriter().on('body', inject).transform(res);
}

async function notFound(env: GatewayEnv, url: URL): Promise<Response> {
  const page = await env.ASSETS.fetch(new Request(new URL('/404', url.origin)));
  return new Response(page.ok ? page.body : 'Not found', {
    status: 404,
    headers: { 'content-type': page.ok ? 'text/html; charset=utf-8' : 'text/plain', 'cache-control': 'no-store' },
  });
}

/** API dùng chung ở gốc, giữ nguyên cách chia giữa PinNote và stillhere. */
async function api(request: Request, env: GatewayEnv, ctx: unknown, pathname: string): Promise<Response> {
  if (isShdayAuthRequest(request, pathname)) {
    const res = await ecosystem(request, env);
    const retry = pathname.startsWith('/api/auth/google/') ? signInErrorUrl(res.headers.get('location') ?? '') : null;
    if (!retry) return res;
    const headers = new Headers(res.headers);
    headers.set('location', retry);
    return new Response(null, { status: res.status, headers });
  }
  if (!PINNOTE_API.has(pathname.split('/')[2] ?? '')) return ecosystem(request, env);
  if (!env.SHDAY) return app.fetch(request, env, ctx);
  // Namespace dùng chung: PinNote trả lời trước, 404 thì hỏi ShDay.
  const own = await app.fetch(request.clone(), env, ctx);
  return own.status === 404 ? env.SHDAY.fetch(request) : own;
}

const LINK_ATTRIBUTES: ReadonlyArray<readonly [string, string]> = [
  ['a[href]', 'href'], ['area[href]', 'href'], ['link[href]', 'href'], ['script[src]', 'src'], ['img[src]', 'src'],
  ['iframe[src]', 'src'], ['source[src]', 'src'], ['video[src]', 'src'], ['audio[src]', 'src'], ['video[poster]', 'poster'],
  ['form[action]', 'action'], ['button[formaction]', 'formaction'], ['input[formaction]', 'formaction'],
];

/** Đưa phản hồi của trang cũ về dưới `/admin-only`: link, chuyển hướng, cookie. */
function underAdminBase(res: Response, host: string): Response {
  if (res.status === 101) return res;
  const headers = new Headers(res.headers);
  const location = headers.get('location');
  if (location) headers.set('location', toAdminUrl(location, host));
  const cookies = res.headers.getSetCookie();
  if (cookies.length > 0) {
    headers.delete('set-cookie');
    for (const cookie of cookies) headers.append('set-cookie', toAdminCookie(cookie));
  }
  headers.set('cache-control', 'private, no-store');
  headers.set('x-robots-tag', 'noindex, nofollow');
  const out = new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  if (!headers.get('content-type')?.includes('text/html')) return out;
  let rewriter = new HTMLRewriter();
  for (const [selector, attribute] of LINK_ATTRIBUTES) {
    rewriter = rewriter.on(selector, {
      element(el) {
        const value = el.getAttribute(attribute);
        if (value === null) return;
        const next = toAdminUrl(value, host);
        if (next !== value) el.setAttribute(attribute, next);
      },
    });
  }
  return rewriter.transform(out);
}

/** Phục vụ một đường dẫn `/admin-only/...` cho admin đã xác thực. */
async function adminArea(request: Request, env: GatewayEnv, ctx: unknown, url: URL): Promise<Response> {
  if (url.pathname === ADMIN_BASE || url.pathname === `${ADMIN_BASE}/`) return hubPage();
  if (url.pathname === OLD_ADMIN_BASE || url.pathname === `${OLD_ADMIN_BASE}/`) return oldAdminPage();
  const pathname = stripAdminBase(url.pathname);
  // UI quản trị cũ chỉ có một địa chỉ, dưới old-admin (307 giữ method + body).
  if (url.pathname.startsWith(`${OLD_ADMIN_BASE}/`) !== isOldAdminPage(pathname)) {
    return new Response(null, {
      status: 307,
      headers: { location: `${adminUrlFor(pathname)}${url.search}`, 'cache-control': 'private, no-store' },
    });
  }
  const renamed = renamedPath(pathname);
  if (renamed) return Response.redirect(`${url.origin}${ADMIN_BASE}${renamed}${url.search}`, 302);

  const inner = new URL(url);
  if (pathname === DEVELOPER_PORTAL) {
    inner.pathname = '/developers';
    return underAdminBase(await ecosystem(new Request(inner, request), env), url.host);
  }
  inner.pathname = pathname;
  const forwarded = new Request(inner, request);
  if (pathname.startsWith('/api/')) return api(forwarded, env, ctx, pathname);
  if (PINNOTE_ORANGE_ALIASES.has(pathname)) return app.fetch(forwarded, env, ctx);

  if (request.method === 'GET' || request.method === 'HEAD') {
    if (isPinnotePage(pathname)) {
      // Bản build SPA có base `/admin-only/`, nên link trong SPA đã đúng sẵn.
      const shell = await env.ASSETS.fetch(new Request(new URL(`${ADMIN_BASE}/`, url.origin)));
      const headers = new Headers(shell.headers);
      headers.set('cache-control', 'private, no-store');
      headers.set('x-robots-tag', 'noindex, nofollow');
      return new Response(shell.body, { status: shell.status, headers });
    }
    if (/\.[a-z0-9]+$/i.test(pathname)) {
      const file = await env.ASSETS.fetch(request.clone());
      if (file.ok || file.status === 304) return file;
    }
  }
  const res = await ecosystem(forwarded, env);
  // Trang 404 của stillhere tự dựng breadcrumb từ URL sai; khi mở trang thì dùng 404 chung.
  if (res.status === 404 && request.headers.get('sec-fetch-mode') === 'navigate') return notFound(env, url);
  return underAdminBase(res, url.host);
}

export default {
  async fetch(request: Request, env: GatewayEnv, ctx: unknown): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    const toApex = apexRedirect(url);
    if (toApex) return toApex;

    if (isAdminPagePath(pathname)) return superPromptAdmin(request, env, ctx, url);
    if (pathname === TRACK_PATH) return trackUsage(request, env.PINNOTE_DB, url);
    if (pathname === SYNC_PATH) return superPromptSync(request, env);
    if (isSuperPromptApi(pathname)) return superPromptApi(request, { ...env, FIREBASE_PROJECT_ID: firebaseConfig.projectId }, url);
    if (isKoreanApi(pathname)) return koreanApi(request, env, url);
    if (pathname.startsWith('/api/')) return api(request, env, ctx, pathname);

    const canonical = collapseAdminBase(pathname);
    if (canonical) {
      return new Response(null, {
        status: 307,
        headers: { location: `${canonical}${url.search}`, 'cache-control': 'private, no-store' },
      });
    }

    if (isAdminPath(pathname)) {
      if (pathname === LOGOUT_PATH && request.method === 'POST') return logout(request, env, url);
      if (mustSignInAgain(url, request.headers, nowSec())) return signInPage(`${ADMIN_BASE}/`, url.searchParams.get('auth'));
      const state = await adminState(request, env);
      if (state === 'admin') return adminArea(request, env, ctx, url);
      const returnTo = `${pathname}${url.search}`;
      return state === 'guest' ? signInPage(returnTo) : deniedPage(returnTo);
    }

    // Thư mục nội bộ của bản build, không phải URL công khai.
    if (pathname === '/site' || pathname.startsWith('/site/')) return notFound(env, url);

    if (pathname === ACCOUNT_PAGE && (request.method === 'GET' || request.method === 'HEAD')) return accountPage(request, env, url);
    if (isSeoPath(pathname)) {
      const page = await seoPage(request, env, url);
      if (page) return page;
    }
    const fresh = await siteAsset(request, env, url);
    if (fresh) return fresh;
    if (isSharedPath(pathname)) return withBeacon(request, await ecosystem(request, env));

    // URL gõ sai là 404 với mọi người, kể cả admin. Chỉ request do trang cũ trong
    // /admin-only phát ra mới được chuyển tiếp (307 giữ method + body).
    if (isFromAdminArea(url, request.headers) && (await adminState(request, env)) === 'admin') {
      return new Response(null, {
        status: 307,
        headers: { location: `${adminUrlFor(pathname)}${url.search}`, 'cache-control': 'private, no-store' },
      });
    }
    return notFound(env, url);
  },
};
