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

function ecosystem(request: Request, env: GatewayEnv): Promise<Response> {
  return env.SHDAY ? env.SHDAY.fetch(request) : env.ASSETS.fetch(request);
}

export default {
  async fetch(request: Request, env: GatewayEnv, ctx: unknown): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith('/orangev2/api/')) return app.fetch(request, env, ctx);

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
