/*
 * Cản sao chép, in và chụp màn hình khi đang đọc prompt trả phí. Chỉ là lớp cản ở trình duyệt:
 * máy ảnh, công cụ nhà phát triển và một số cách chụp của hệ điều hành không chặn được từ trang web.
 * Việc đếm vi phạm và chặn truy cập nằm ở server (worker/superPromptDrm.ts).
 */
window.SP.guard = ({ area, shade, mark, reading, send }) => {
  const last = {};
  let queue = [];
  let timer = 0;
  let hold = 0;

  /** Gộp các tín hiệu gần nhau rồi mới gửi. Chuyển cửa sổ chỉ ghi nhận thưa, và server cho 0 điểm. */
  function note(kind) {
    const now = Date.now();
    if (!reading() || now - (last[kind] || 0) < (kind === 'blur' || kind === 'hidden' ? 60_000 : 1000)) return;
    last[kind] = now;
    if (queue.length < 10) queue.push(kind);
    clearTimeout(timer);
    timer = setTimeout(flush, 1200);
  }
  function flush() {
    clearTimeout(timer);
    if (!queue.length) return;
    const kinds = queue;
    queue = [];
    send(kinds);
  }
  /** Che nội dung mà không đổi bố cục. */
  function cover(on) {
    shade.hidden = !(on && reading());
    area.classList.toggle('covered', !shade.hidden);
  }
  const settle = () => cover(document.hidden || !document.hasFocus());
  function flash(ms) {
    cover(true);
    clearTimeout(hold);
    hold = setTimeout(settle, ms);
  }
  const stop = (kind) => (event) => {
    if (!reading() || !area.contains(event.target instanceof Node ? event.target : null)) return;
    event.preventDefault();
    event.clipboardData?.setData('text/plain', '');
    if (kind) note(kind);
  };
  for (const [name, kind] of [['copy', 'copy'], ['cut', 'cut'], ['contextmenu', 'contextmenu'], ['dragstart', 'drag'], ['selectstart', null]]) document.addEventListener(name, stop(kind));

  document.addEventListener('keydown', (event) => {
    if (!reading()) return;
    const key = event.key.toLowerCase();
    const command = event.ctrlKey || event.metaKey;
    if (key === 'printscreen' || (event.metaKey && event.shiftKey && /^[345s#$%]$/.test(key))) { flash(2500); note('screenshot'); return; }
    // Giữ Cmd/Win + Shift thường là sắp chụp: che trước, chưa tính là vi phạm.
    if (event.metaKey && event.shiftKey) { flash(1500); return; }
    if (!command) return;
    const kind = { c: 'copy', x: 'cut', p: 'print', s: 'save' }[key];
    if (kind || key === 'a') event.preventDefault();
    if (kind) note(kind);
  }, true);
  document.addEventListener('keyup', (event) => { if (event.key === 'PrintScreen' && reading()) { flash(2500); note('screenshot'); } });
  addEventListener('beforeprint', () => { cover(true); note('print'); });
  addEventListener('afterprint', settle);
  addEventListener('blur', () => { cover(true); note('blur'); });
  addEventListener('focus', settle);
  document.addEventListener('visibilitychange', () => { settle(); if (document.hidden) note('hidden'); });

  /** Chữ chìm: mã tài khoản và giờ hiện tại, đổi chỗ đều đặn. */
  let turn = 0;
  function stamp(code) {
    mark.hidden = !reading() || !code;
    if (mark.hidden) { mark.replaceChildren(); return; }
    turn = (turn + 1) % 4;
    mark.className = `mark m${turn}`;
    const text = `${code} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;
    mark.replaceChildren(...Array.from({ length: 40 }, () => window.SP.el('span', {}, text)));
  }
  return { stamp, settle, flush };
};
