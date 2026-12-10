/**
 * PinNote edge entrypoint (Cloudflare Worker) — static assets + API proxy.
 *
 * Static pages/asset files are served by the Worker Static Assets binding
 * declared in wrangler.jsonc (`assets.binding = STATIC_ASSETS`): a request
 * that matches a file in `dist/` never runs this code. Everything that does
 * reach this Worker is proxied to the Node origin (the full Express backend
 * in server.ts), preserving method, headers and body — so every existing
 * /api/v1/* route (sync vault, Polar checkout/webhook, guide downloads,
 * route tracking, ads) keeps working unchanged behind the custom domain.
 *
 * Hashed assets and SPA HTML are always served instantly by Pages; only
 * dynamic API traffic pays the extra hop, keeping CLS = 0 untouched.
 *
 * Secret: ORIGIN_URL (set in the Cloudflare dashboard for this Worker).
 * Optional durable layer: D1 binding `PINNOTE_DB` (see worker/schema.sql) —
 * the Node backend can read/write it when deployed with D1 access; locally
 * and on static hosting everything is already persisted via the file stores.
 */

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  run(): Promise<unknown>;
  all(): Promise<unknown>;
  first<T = unknown>(): Promise<T | null>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface Env {
  ORIGIN_URL?: string;
  PINNOTE_DB?: D1Database;
}

const API_PREFIXES = ['/api/'];

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // The D1 directory stores worker-sent requests; static pages never reach
    // here (assets_first). Everything else is API traffic for the origin.
    const isApi = API_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
    if (!isApi) {
      return new Response('Not Found', { status: 404 });
    }

    const originBase = (env.ORIGIN_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
    const originUrl = `${originBase}${url.pathname}${url.search}`;

    const headers = new Headers(request.headers);
    headers.set('x-forwarded-host', url.host);
    headers.set('x-forwarded-proto', url.protocol.replace(':', ''));

    const init: RequestInit = {
      method: request.method,
      headers,
      redirect: 'manual',
    };
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      init.body = request.body;
      (init as { duplex?: string }).duplex = 'half';
    }

    try {
      const upstream = await fetch(originUrl, init);
      const respHeaders = new Headers(upstream.headers);
      respHeaders.set('x-pinnote-edge', 'cloudflare-worker');
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: respHeaders,
      });
    } catch {
      // Origin unreachable — answer with the app's bilingual JSON error shape
      // instead of leaking a platform error page (static fallback already
      // covers the client side, so this is only a safety net).
      return new Response(
        JSON.stringify({
          ok: false,
          error: {
            code: 'ORIGIN_UNREACHABLE',
            message:
              'Máy chủ API tạm thời không kết nối được — ghi chú vẫn lưu an toàn trên thiết bị này. · API server is temporarily unreachable — your notes remain safely stored on this device.',
          },
        }),
        { status: 502, headers: { 'content-type': 'application/json' } }
      );
    }
  },
};
