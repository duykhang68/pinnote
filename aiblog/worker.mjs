/**
 * AIBLOG edge Worker.
 *
 * - Chỉ phục vụ đúng host canonical (subdomain aiblog cũ (đã gỡ), hoặc .vn khi bật).
 * - Chuẩn hoá URL, chặn HTTP, thêm security/cache header.
 * - Mọi nội dung là asset tĩnh do Cloudflare phục vụ gần người dùng.
 */

// [PRM-148] Host canonical của Worker tĩnh này là preview `*.workers.dev`.
// `subdomain aiblog cũ (đã gỡ)` đã trả về Worker Still Here (D1 `stillhere-db`) — Worker
// này cố ý không nhận host đó nữa để không bao giờ chiếm lại domain gốc.
// This static Worker's canonical host is the `*.workers.dev` preview.
// `subdomain aiblog cũ (đã gỡ)` now belongs to the Still Here Worker (D1 `stillhere-db`).
const CANONICAL_HOST = 'aiblog.tamsudev-com.workers.dev';
const ALLOWED_HOSTS = new Set([CANONICAL_HOST]);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

const CSP = [
  "default-src 'self'",
  // JSON-LD là script inline duy nhất; mọi JS thực thi đều là file same-origin.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests',
].join('; ');

const BASE_SECURITY_HEADERS = {
  'content-security-policy': CSP,
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
};

const LOCAL_CSP = CSP.replace('upgrade-insecure-requests', '').replace(/; $/, '');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function isLocalHost(hostname) {
  return LOCAL_HOSTS.has(hostname);
}

function isPreviewHost(hostname) {
  return hostname.endsWith('.workers.dev');
}

function cacheControlFor(pathname, status) {
  if (status === 404) return 'no-store';
  if (pathname.endsWith('/rss.xml') || pathname.endsWith('/sitemap.xml') || pathname === '/robots.txt') {
    return 'public, max-age=1800, s-maxage=3600';
  }
  if (pathname.startsWith('/assets/')) {
    if (/^\/assets\/og\/[^/]+\.svg$/.test(pathname) || pathname === '/assets/og-default.svg') {
      return 'public, max-age=86400, s-maxage=604800';
    }
    if (pathname.endsWith('.json')) return 'public, max-age=300, s-maxage=3600';
    return 'public, max-age=3600, s-maxage=86400';
  }
  if (pathname.endsWith('.html') || pathname.endsWith('/')) {
    return 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400';
  }
  return 'public, max-age=600';
}

function contentTypeFor(pathname) {
  const lower = pathname.toLowerCase();
  for (const [extension, mime] of Object.entries(MIME_TYPES)) {
    if (lower.endsWith(extension)) return mime;
  }
  return null;
}

function addHeaders(response, requestUrl, canonicalHost, status, dev = false) {
  const headers = new Headers(response.headers);
  const local = dev || isLocalHost(requestUrl.hostname);
  for (const [key, value] of Object.entries(BASE_SECURITY_HEADERS)) {
    headers.set(key, value);
  }
  if (local) {
    headers.set('content-security-policy', LOCAL_CSP);
  } else {
    headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains; preload');
  }
  headers.set('cache-control', cacheControlFor(requestUrl.pathname, status));

  const contentType = headers.get('content-type');
  if (!contentType) {
    const inferred = contentTypeFor(requestUrl.pathname);
    if (inferred) headers.set('content-type', inferred);
  }

  if (status === 404) headers.set('x-robots-tag', 'noindex, nofollow');
  if (requestUrl.hostname !== canonicalHost) {
    headers.set('x-robots-tag', 'noindex, nofollow');
    headers.set('x-aiblog-host', 'preview');
  } else {
    headers.set('x-aiblog-host', 'canonical');
  }

  if ((headers.get('content-type') || '').includes('text/html')) {
    headers.set('content-type', 'text/html; charset=utf-8');
    headers.append('link', `<https://${canonicalHost}/sitemap.xml>; rel="sitemap"`);
    headers.set('content-language', requestUrl.pathname.startsWith('/en/') ? 'en' : 'vi');
  }

  return headers;
}

function redirect(location, status = 301) {
  return new Response(null, {
    status,
    headers: {
      location,
      'cache-control': 'public, max-age=3600',
      'x-robots-tag': 'noindex, nofollow',
    },
  });
}

function normalizePath(pathname, search) {
  if (pathname.endsWith('/index.html')) {
    const withoutIndex = pathname.slice(0, -'index.html'.length);
    return `${withoutIndex}${search}`;
  }
  if (pathname.endsWith('.html') && pathname !== '/404.html' && pathname !== '/en/404.html') {
    return `${pathname.slice(0, -'.html'.length)}/${search}`;
  }
  const lastSegment = pathname.split('/').pop() || '';
  const hasExtension = /\.[a-z0-9]+$/i.test(lastSegment);
  if (pathname !== '/' && !pathname.endsWith('/') && !hasExtension) {
    return `${pathname}/${search}`;
  }
  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const dev = env?.AIBLOG_DEV === '1';
    const envSite = env?.SITE_URL ? new URL(env.SITE_URL) : null;
    const canonicalHost = envSite?.host || CANONICAL_HOST;

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed\n', {
        status: 405,
        headers: { allow: 'GET, HEAD', 'content-type': 'text/plain; charset=utf-8' },
      });
    }

    // HTTP -> HTTPS, trừ môi trường local.
    if (!dev && !isLocalHost(url.hostname) && (url.protocol === 'http:' || request.headers.get('x-forwarded-proto') === 'http')) {
      const secure = new URL(request.url);
      secure.protocol = 'https:';
      return redirect(secure.toString());
    }

    // Host isolation: không để nội dung blog xuất hiện trên host khác.
    if (!dev && url.hostname === `www.${canonicalHost}`) {
      return redirect(`https://${canonicalHost}${url.pathname}${url.search}`);
    }
    if (!dev && !ALLOWED_HOSTS.has(url.hostname) && !isPreviewHost(url.hostname) && !isLocalHost(url.hostname) && url.hostname !== canonicalHost) {
      return new Response('Misdirected Request — host không được cấu hình cho AIBLOG.\n', {
        status: 421,
        headers: {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'no-store',
          'x-robots-tag': 'noindex, nofollow',
        },
      });
    }

    const normalized = normalizePath(url.pathname, url.search);
    if (normalized) {
      return redirect(normalized);
    }

    if (!env || !env.ASSETS) {
      return new Response('AIBLOG assets binding is missing.\n', {
        status: 500,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }

    const assetRequest = new Request(url.toString(), {
      method: request.method,
      headers: request.headers,
    });
    let response = await env.ASSETS.fetch(assetRequest);

    if (response.status === 404) {
      const fallbackPath = url.pathname.startsWith('/en/') ? '/en/404.html' : '/404.html';
      const fallbackUrl = new URL(fallbackPath, url.origin);
      const fallbackRequest = new Request(fallbackUrl.toString(), {
        method: 'GET',
        headers: request.headers,
      });
      const fallback = await env.ASSETS.fetch(fallbackRequest);
      const headers = addHeaders(fallback, url, canonicalHost, 404, dev);
      return new Response(request.method === 'HEAD' ? null : fallback.body, {
        status: 404,
        headers,
      });
    }

    const headers = addHeaders(response, url, canonicalHost, response.status, dev);
    return new Response(request.method === 'HEAD' ? null : response.body, {
      status: response.status,
      headers,
    });
  },
};
