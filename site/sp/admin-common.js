/* Phần chung của trang quản trị và Sync report: gọi API, bảng số liệu, thanh đồng bộ, đăng xuất. */
(() => {
  const { t, el, api, clock } = window.SP;
  const $ = (id) => document.getElementById(id);
  /** Hết phiên giữa chừng thì tải lại: server sẽ hiện màn đăng nhập. */
  const admin = (path, body, method) => api(path, body, '/super-prompt-admin/api', method).catch((error) => {
    if (error.status === 401) location.reload();
    throw error;
  });
  const number = (n) => new Intl.NumberFormat(document.documentElement.lang).format(n);
  const figure = (label, value, note) => el('div', { class: 'figure' }, el('span', {}, label), el('b', {}, typeof value === 'number' ? number(value) : value), el('small', { title: note }, note));
  const table = (head, rows) => el('div', { class: 'table' }, el('table', {}, el('thead', {}, el('tr', {}, ...head.map((name) => el('th', {}, name)))),
    el('tbody', {}, ...rows.map((row) => el('tr', {}, ...row.map((value) => el('td', {}, typeof value === 'number' ? number(value) : value)))))));
  const dot = (status) => el('span', { class: 'tag' }, el('i', { class: `dot${{ ok: ' on', error: ' bad', partial: ' warn' }[status] || ''}` }), t(`state_${status}`));
  const reason = ({ error, pending }) => (error ? t(`err_${error}`) : t('syncPartial', { n: pending }));

  /**
   * Thanh đồng bộ ở đầu trang. refresh: tải lại dữ liệu của trang; idle: có được tự đồng bộ lúc này không;
   * onChange: vẽ lại phần thân có nút đồng bộ.
   */
  function syncBar({ refresh, idle, onChange }) {
    let info = null;
    let syncing = false;
    let note = null;
    const broken = () => (info?.sources || []).filter((source) => source.status === 'error' || source.status === 'partial');

    /** Các nguồn cùng một lý do thì gộp lại: "Prompt iOS, Code chung: ...". */
    function grouped() {
      const byReason = new Map();
      for (const source of broken()) byReason.set(reason(source), [...(byReason.get(reason(source)) || []), t(`source_${source.key}`)]);
      return [...byReason].map(([why, names]) => `${names.join(', ')}: ${why}`).join(' · ');
    }

    function draw() {
      const synced = (info?.sources || []).filter((source) => source.syncedAt);
      const add = (name) => info.sources.filter((source) => source.kind === 'prompts').reduce((total, source) => total + source[name], 0);
      $('syncText').textContent = !info ? '' : !synced.length ? t('syncNever')
        : t('syncLine', { t: clock(Math.max(...synced.map((source) => source.syncedAt))), i: number(add('inserted')), u: number(add('updated')), s: number(add('skipped')) });
      const alert = syncing ? '' : note ? t(note) : grouped()
        || (info && !info.syncReady ? t('err_missing_secret') : '');
      $('syncAlert').textContent = alert;
      $('syncAlert').title = alert;
      $('syncAlert').hidden = !alert;
      $('syncNow').textContent = t(syncing ? 'syncing' : 'syncNow');
      $('syncNow').disabled = syncing || !info?.syncReady;
      $('syncRetry').hidden = syncing || !broken().length;
    }
    /** sources bỏ trống là cả ba nguồn. Lỗi của từng nguồn lấy từ trạng thái server vừa ghi. */
    async function run(sources, auto = false) {
      if (syncing) return;
      syncing = true;
      note = null;
      draw();
      onChange();
      try {
        const { results } = await admin('/sync', { ...(sources ? { sources } : {}), auto });
        if (results.every((result) => result.status === 'busy')) note = 'syncBusy';
      } catch { note = 'syncFail'; }
      syncing = false;
      draw();
      await refresh();
    }
    async function reset(source) {
      note = null;
      try { await admin('/sync/reset', { sources: [source] }); } catch { note = 'saveFail'; }
      await refresh();
    }
    /** Tự đồng bộ khi trang đang mở và lần trước đã quá 5 phút. */
    function auto() {
      const newest = Math.max(0, ...(info?.sources || []).map((source) => source.syncedAt || 0));
      if (info?.syncReady && !document.hidden && idle() && !broken().length && Date.now() / 1000 - newest > 300) void run(undefined, true);
    }
    const line = (source, last) => [t(`source_${source.key}`), el('span', { title: broken().includes(source) && reason(source) }, dot(source.status)), source.syncedAt ? clock(source.syncedAt) : t('syncNever'),
      source.inserted, source.updated, source.skipped, ...(last ? [last(source)] : []),
      el('span', { class: 'acts' }, el('button', { type: 'button', class: 'link', disabled: syncing || !info?.syncReady, onclick: () => run([source.key]) }, t('syncOne')),
        broken().includes(source) ? el('button', { type: 'button', class: 'link', onclick: () => reset(source.key) }, t('syncReset')) : null)];

    $('syncNow').onclick = () => run();
    $('syncRetry').onclick = () => run(broken().map((source) => source.key));
    setInterval(auto, 60_000);
    return {
      show(next) { info = next; draw(); },
      draw,
      auto,
      /** Bảng trạng thái từng nguồn; waiting: cột "Chờ duyệt" nếu trang có số đó. */
      table: (sources, waiting) => table([t('source'), t('colStatus'), t('colTime'), t('colNew'), t('colUpdated'), t('colSkipped'), ...(waiting ? [t('colWaiting')] : []), t('colAction')], sources.map((source) => line(source, waiting))),
    };
  }

  $('signOut').onclick = async () => {
    try { await api('/logout', {}, '/super-prompt-admin/auth'); location.reload(); } catch { $('live').textContent = t('saveFail'); }
  };
  /**
   * Cửa sổ xem trước: đúng những gì khách thấy khi đã thuê và khi còn khóa. Chỉ vẽ dữ liệu đã lấy bằng phiên quản trị.
   * open, locked: hàm trả về danh sách phần tử; action: { label, run } là nút ở chân cửa sổ, có thể bỏ trống.
   */
  let box = null;
  function preview({ title, lead, open, locked, action }) {
    if (!box) {
      box = el('dialog', { class: 'drawer', 'aria-labelledby': 'pvTitle' });
      document.body.append(box);
      box.addEventListener('close', () => box.replaceChildren());
      box.addEventListener('click', (event) => { if (event.target === box && event.clientX < box.getBoundingClientRect().left) box.close(); });
    }
    const close = () => box.close();
    const content = el('div', {});
    const modes = [['pvOpen', open], ['pvLocked', locked]].map(([key, draw]) => el('button', { type: 'button', onclick: () => show(key, draw) }, t(key)));
    function show(key, draw) {
      for (const button of modes) button.setAttribute('aria-pressed', String(button.textContent === t(key)));
      content.replaceChildren(...draw().filter(Boolean));
    }
    box.replaceChildren(el('header', {}, el('strong', { id: 'pvTitle' }, t('pvButton')), el('div', { class: 'segment', role: 'group', 'aria-label': t('pvMode') }, ...modes), el('button', { type: 'button', class: 'icon', 'aria-label': t('close'), onclick: close }, '×')),
      el('div', { class: 'scroll' }, el('p', { class: 'notice' }, t('pvNote')), el('h1', {}, title), el('p', { class: 'lead' }, lead), content),
      el('footer', {}, el('button', { type: 'button', class: 'btn plain', onclick: close }, t('close')), action ? el('button', { type: 'button', class: 'btn', onclick: () => { close(); action.run(); } }, t(action.label)) : null));
    show('pvOpen', open);
    if (!box.open) box.showModal();
    box.querySelector('.scroll').scrollTop = 0;
  }

  const SHEET = new Set(['missing_secret', 'google_login_failed', 'auth_401_403', 'tab_missing', 'sheet_http_error', 'timeout', 'invalid_json_or_html', 'sheet_empty']);
  const POLAR = new Set(['polar_unauthorized', 'polar_not_configured', 'polar_unavailable', 'polar_rejected']);
  const OWN = new Set(['missing_polar_product_scope', 'rate_unavailable', 'columns_missing', 'no_valid_rows', 'bad_id', 'bad_slug', 'empty_content', 'bad_price', 'bad_hours', 'duplicate', 'd1_error', 'changed', 'stale', 'too_long']);
  /** Mã lỗi của khóa tiếng Hàn thành câu cho người quản trị. */
  const lessonError = (code) => (SHEET.has(code) ? t(`err_${code}`) : POLAR.has(code) ? t(`cerr_${code}`, { d: '' }) : OWN.has(code) ? t(`kerr_${code}`) : t('syncFail'));

  Object.assign(window.SP, { admin, number, figure, table, dot, reason, syncBar, preview, lessonError });
})();
