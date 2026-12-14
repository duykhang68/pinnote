/**
 * Cổng của shday.app: PinNote giữ các trang, file và API của nó; mọi đường dẫn
 * khác thuộc hệ sinh thái ShDay và được chuyển sang Worker `stillhere` qua
 * service binding `SHDAY`. Trang PinNote không đi qua đây (xem `_routes.json`
 * trong scripts/build-cloudflare-pages.mjs).
 *
 * shday.app gateway: PinNote keeps its own pages, files and APIs; every other
 * path belongs to the ShDay ecosystem and is forwarded to the `stillhere`
 * Worker through the `SHDAY` service binding.
 */
import pinnote from './index';

interface Binding {
  fetch(request: Request): Promise<Response>;
}

export interface GatewayEnv {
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

/** `?source=` ở trang gốc mà PinNote (PWA, extension) vẫn dùng. */
const ROOT_SOURCES: Record<string, string> = {
  pwa: '/pinnote',
  extension_install: '/extension-welcome',
};

/**
 * `/orangev2/api/*` là của stillhere (Admin Zone Orange); PinNote chỉ giữ hai
 * alias kiến trúc. Trước đây cả nhánh bị gửi cho PinNote nên API Orange trả 404.
 * `/orangev2/api/*` belongs to stillhere (Orange Admin Zone); PinNote keeps only
 * the two architecture aliases (previously the whole branch hit PinNote → 404).
 */
const PINNOTE_ORANGE_ALIASES = new Set(['/orangev2/api/architecture', '/orangev2/api/architecture/sync']);

/** Cookie phiên SSO của stillhere (Orange / unified / account). */
const SHDAY_SESSION_COOKIES = ['orange_google_session', 'sh_unified_auth', 'sh_account'];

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
 * Một origin duy nhất `https://shday.app`: mọi `<nhãn>.shday.app` (www, pinnote…)
 * chuyển 301 về apex, giữ nguyên path + query. Không đụng host khác (pages.dev,
 * workers.dev, localhost) và không bao giờ tạo vòng lặp với apex.
 * Single origin `https://shday.app`: every `<label>.shday.app` 301s to the apex.
 */
const APEX_HOST = 'shday.app';
function apexRedirect(url: URL): Response | null {
  const host = url.hostname.toLowerCase();
  if (host === APEX_HOST || !host.endsWith(`.${APEX_HOST}`)) return null;
  return Response.redirect(`https://${APEX_HOST}${url.pathname}${url.search}`, 301);
}

export default {
  async fetch(request: Request, env: GatewayEnv, ctx: unknown): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    const toApex = apexRedirect(url);
    if (toApex) return toApex;

    if (PINNOTE_ORANGE_ALIASES.has(pathname)) return app.fetch(request, env, ctx);
    if (isShdayAuthRequest(request, pathname)) return ecosystem(request, env);

    if (pathname.startsWith('/api/')) {
      if (!PINNOTE_API.has(pathname.split('/')[2] ?? '')) return ecosystem(request, env);
      if (!env.SHDAY) return app.fetch(request, env, ctx);
      // Namespace dùng chung: PinNote trả lời trước, 404 thì hỏi ShDay.
      const own = await app.fetch(request.clone(), env, ctx);
      return own.status === 404 ? env.SHDAY.fetch(request) : own;
    }

    if (pathname === '/') {
      const target = ROOT_SOURCES[url.searchParams.get('source') ?? ''];
      if (target) return Response.redirect(`${url.origin}${target}${url.search}`, 302);
      return ecosystem(request, env);
    }

    // File tĩnh: bản của PinNote nếu có; SPA fallback trả HTML nghĩa là không có.
    if (pathname.startsWith('/assets/') || /\.[a-z0-9]+$/i.test(pathname)) {
      const local = await env.ASSETS.fetch(request.clone());
      const found = local.ok || local.status === 304;
      if (found && !local.headers.get('content-type')?.includes('text/html')) return local;
    }

    return ecosystem(request, env);
  },
};
