/* Đếm lượt xem trang, gửi ngầm về chính shday.app. Không đổi URL, không gửi query hay fragment. */
(() => {
  if (navigator.webdriver) return;
  const URL_PATH = '/api/telemetry/track';
  const account = () => { try { return localStorage.getItem('sp_track') || undefined; } catch { return undefined; } };
  function send(data) {
    const body = JSON.stringify({ ...data, account: account() });
    try {
      if (navigator.sendBeacon?.(URL_PATH, body)) return;
      fetch(URL_PATH, { method: 'POST', body, keepalive: true }).catch(() => {});
    } catch { /* thống kê hỏng thì bỏ qua, không làm phiền người xem */ }
  }
  let referrer = '';
  try { referrer = document.referrer ? new URL(document.referrer).hostname : ''; } catch { /* không có trang trước */ }
  let path = null;
  let since = 0;
  function leave() {
    const ms = Math.round(performance.now() - since);
    if (path && ms > 1000) send({ path, ms });
    path = null;
  }
  function track(next) {
    leave();
    path = next;
    since = performance.now();
    send({ path, ref: referrer || undefined });
    referrer = '';
  }
  addEventListener('pagehide', leave);
  addEventListener('pageshow', (event) => { if (event.persisted) track(location.pathname); });
  window.spTrack = track;
  track(location.pathname);
})();
