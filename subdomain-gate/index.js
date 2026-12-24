/**
 * Chặn trang cũ ở developer.shday.app (custom domain của Worker `stillhere`).
 *
 * Route chạy trước custom domain, nên `fetch(request)` ở đây đi tiếp vào
 * stillhere. Chỉ cho qua API và lượt kiểm tra sau deploy của stillhere
 * (`/wallet?cb=<timestamp>` trong .github/workflows/deploy.yml của repo shday).
 * Admin mở portal cũ tại https://shday.app/admin-only/developer-portal.
 *
 * Hides legacy pages on developer.shday.app; API calls and the stillhere
 * post-deploy check still pass through. Undo: `wrangler delete` this Worker.
 */
export function isAllowed(url) {
  if (url.pathname.startsWith('/api/')) return true;
  return url.pathname === '/wallet' && /^\d{9,}$/.test(url.searchParams.get('cb') ?? '');
}

export default {
  fetch(request) {
    if (isAllowed(new URL(request.url))) return fetch(request);
    return new Response(null, { status: 302, headers: { location: 'https://shday.app/', 'cache-control': 'no-store' } });
  },
};
