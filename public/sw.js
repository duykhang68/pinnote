/* PinNote — Service Worker (Network-First Navigation + Safe Production Asset Cache) */
// PRM-172: CACHE_VERSION được đóng dấu lại mỗi build trong vite.config.ts
// (closeBundle thay placeholder này bằng hash của index.html), nên mỗi lần
// deploy là một bản SW mới: activate sẽ purge toàn bộ cache của bản cũ —
// gồm cả các chunk đã đổi hash — thay vì giữ cache v2.0.0 vô hạn như trước.
// The build stamps a fresh CACHE_VERSION per deploy (see vite.config.ts),
// so activate purges every cache from the previous build.
const CACHE_VERSION = 'v2.1.0';
const STATIC_CACHE = `sticky-notes-pro-static-${CACHE_VERSION}`;
const RUNTIME_CACHE = `sticky-notes-pro-runtime-${CACHE_VERSION}`;

// URL shell suy từ scope của chính SW này (`/` ở custom domain shday.app,
// `/pinnote/` trên github.io) nên một file sw.js dùng được cho cả hai bản build.
const SCOPE_URL = new URL('./', self.location.href);
const APP_SHELL_URLS = [
  'index.html',
  'manifest.json',
  'icon.svg',
  'pwa-192x192.png',
  'pwa-512x512.png',
  'pwa-maskable-512x512.png',
  'apple-touch-icon.png',
].map((p) => new URL(p, SCOPE_URL).href);

function shouldBypassCache(url) {
  const p = url.pathname;
  // Never intercept API calls, Vite dev/HMR endpoints, source modules, or query-versioned dev deps
  if (
    p.startsWith('/api/') ||
    p.startsWith('/src/') ||
    p.startsWith('/@') ||
    p.startsWith('/node_modules/') ||
    p.endsWith('/sw.js') ||
    p === '/sw.js'
  ) {
    return true;
  }
  if (url.searchParams.has('v') || url.searchParams.has('t') || url.searchParams.has('import')) {
    return true;
  }
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(APP_SHELL_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const validCaches = new Set([STATIC_CACHE, RUNTIME_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !validCaches.has(key))
            .map((staleKey) => caches.delete(staleKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;
  if (shouldBypassCache(url)) return;

  // Network-First strategy for HTML navigation requests.
  // PRM-172: navigation responses are NO LONGER written to the runtime
  // cache — a cached HTML shell keeps referencing the previous deploy's
  // hashed chunks, which is exactly the stale-chunk failure. Online always
  // gets the fresh shell; offline falls back to the precached shell that
  // was captured when this SW version installed.
  if (request.mode === 'navigate' || request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        return caches.match(new URL('index.html', SCOPE_URL).href);
      })
    );
    return;
  }

  // Only cache immutable hashed production bundles (/assets/*) and static public icons/images
  const isCacheableStatic =
    url.pathname.includes('/assets/') ||
    /\.(?:png|svg|webp|ico|woff2?|json)$/i.test(url.pathname);
  if (!isCacheableStatic) return;

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const networkFetch = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);
      return cachedResponse || networkFetch;
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
