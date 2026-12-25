/* Trang công khai: danh sách prompt, thuê theo giờ, đồng hồ đếm ngược. */
(() => {
  const { t, el, plain, hours, money, clock, navButton } = window.SP;
  /** Bị chặn thì mọi API đều trả DRM_BLOCKED: xóa nội dung và chỉ hiện thông báo. */
  const api = (...args) => window.SP.api(...args).catch((error) => {
    if (error.message === 'DRM_BLOCKED') {
      Object.assign(state, { blocked: error.data, detail: null, prompts: [], notice: null, rental: { active: false, history: [] } });
      wasOpen = false;
      render();
    }
    throw error;
  });
  const $ = (id) => document.getElementById(id);
  const WARN = 600;
  /** Số dòng hiện trước ở khung phải, để khối giá bên dưới không bị đẩy xuống quá xa. */
  const ROWS = 12;
  const state = { prompts: [], plans: null, rate: null, loaded: false, failed: false, topic: null, view: 'prompts', id: null, detail: null, rental: null, notice: null, busy: false, blocked: null, query: '', shown: ROWS };

  // --- Giờ còn lại: lấy mốc từ server, chỉ đếm khoảng đã trôi ở máy khách. ---
  let mark = null;
  function setRental(data) {
    state.rental = data;
    // Dấu do server ký, để thống kê lượt xem nhận ra người đã thuê.
    try { if (data.track) localStorage.setItem('sp_track', data.track); else localStorage.removeItem('sp_track'); } catch { /* bị chặn thì tính là khách ẩn danh */ }
    mark = { now: data.now, perf: performance.now(), wall: Date.now() };
  }
  function remaining() {
    if (!state.rental?.active || !mark) return 0;
    // Lấy khoảng lớn hơn: máy ngủ hoặc chỉnh lùi giờ cũng không kéo dài được lượt thuê.
    const passed = Math.max(performance.now() - mark.perf, Date.now() - mark.wall) / 1000;
    return Math.max(0, Math.ceil(state.rental.expiresAt - mark.now - passed));
  }
  const isOpen = () => remaining() > 0;
  const hms = (sec) => [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map((n) => String(n).padStart(2, '0')).join(':');
  const canRent = () => Boolean(state.plans?.length && state.prompts.length) && !state.busy;

  /** locked: chưa thuê; active: đang đếm ngược; expired: đã thuê và hết giờ. Chỉ để hiển thị, quyền xem do server giữ. */
  const phaseOf = (open) => (open ? 'active' : state.rental?.history?.length ? 'expired' : 'locked');

  let wasOpen = false;
  let warned = false;
  function tick() {
    const left = remaining();
    const open = left > 0;
    if (wasOpen && !open) { lock(); return; }
    wasOpen = open;
    const warn = open && left < WARN;
    if (warn && !warned) $('live').textContent = t('soon');
    warned = warn;
    const phase = phaseOf(open);
    $('timer').className = `timer ${phase}${warn ? ' warn' : ''}`;
    $('clock').textContent = hms(left);
    $('clockText').textContent = t({ active: 'left', expired: 'ended', locked: 'locked' }[phase]);
  }

  /** Hết giờ: xóa nội dung khỏi bộ nhớ và màn hình trước, rồi mới hỏi lại server. */
  function lock() {
    wasOpen = false;
    if (state.detail) { delete state.detail.prompt.body; state.detail.open = false; }
    state.rental = { ...state.rental, active: false };
    state.notice = state.rental.revoked ? 'revoked' : 'expired';
    render();
    void sync();
  }

  let request = 0;
  async function loadDetail() {
    const mine = ++request;
    if (!state.id) { state.detail = null; return; }
    try {
      const data = await api(`/prompts/${encodeURIComponent(state.id)}`);
      if (mine !== request) return;
      if (data.open && !isOpen()) { delete data.prompt.body; data.open = false; }
      state.detail = data;
    } catch (error) {
      if (mine !== request) return;
      state.detail = null;
      state.notice = error.message === 'RENT_REVOKED' ? 'revoked' : 'loadFail';
    }
    renderNote();
  }

  async function sync() {
    try {
      const before = isOpen();
      setRental(await api('/rental'));
      if (state.blocked) { location.reload(); return; }
      if (before !== isOpen() || Boolean(state.detail?.open) !== isOpen()) await loadDetail();
    } catch { /* giữ mốc cũ: đồng hồ vẫn chạy về 0 và khóa */ }
    render();
  }

  async function select(id) {
    state.id = id;
    state.detail = null;
    window.spTrack?.(id ? `/prompts/${id}` : location.pathname);
    if (state.notice !== 'confirming') state.notice = null;
    $('app').dataset.view = id ? 'note' : 'list';
    const url = new URL(location.href);
    if (id) url.searchParams.set('p', id); else url.searchParams.delete('p');
    history.replaceState(null, '', url);
    render();
    $('noteScroll').scrollTop = 0;
    if (id) await loadDetail();
  }

  async function rent() {
    if (!canRent()) return;
    state.busy = true;
    state.notice = null;
    tick();
    renderNote();
    try {
      const { url } = await api('/checkout', { planId: state.plans[0].id });
      location.assign(url);
    } catch (error) {
      state.busy = false;
      if (error.message === 'PAYMENT_PENDING') { await confirmPayment(); return; }
      if (error.message === 'RENTAL_ACTIVE') { await sync(); return; }
      state.notice = 'checkoutFail';
      renderNote();
    }
  }

  /** Vừa quay về từ Polar: hỏi server tới khi thanh toán được xác nhận. */
  async function confirmPayment() {
    const before = state.rental?.expiresAt || 0;
    state.notice = 'confirming';
    render();
    for (let i = 0; i < 20; i += 1) {
      try {
        const data = await api('/rental/refresh', {});
        setRental(data);
        // Lượt bỏ dở cũ có thể vẫn "pending", nên xét theo giờ hết hạn mới.
        const added = (data.expiresAt || 0) > before;
        if (added || !data.pending) {
          state.notice = added && data.active ? 'confirmed' : null;
          await loadDetail();
          render();
          return;
        }
      } catch { /* Polar chưa trả lời, thử lại */ }
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    state.notice = 'slow';
    render();
  }

  // --- Vẽ màn hình ---
  const topicName = (prompt) => (document.documentElement.lang === 'vi' ? prompt.topicVi : prompt.topicEn);
  function renderSide() {
    const topics = new Map();
    for (const prompt of state.prompts) topics.set(prompt.topic, { name: topicName(prompt), count: (topics.get(prompt.topic)?.count || 0) + 1 });
    // Chọn chủ đề thì khung phải trở về danh sách cho thuê của chủ đề đó.
    const go = (view, topic) => () => {
      Object.assign(state, { view, topic, shown: ROWS });
      if (state.id) { void select(null); return; }
      $('app').dataset.view = 'list';
      render();
    };
    $('topics').replaceChildren(
      navButton(t('all'), state.prompts.length, state.view === 'prompts' && !state.topic, go('prompts', null)),
      ...[...topics].map(([id, { name, count }]) => navButton(name, count, state.view === 'prompts' && state.topic === id, go('prompts', id))));
    $('account').replaceChildren(navButton(t('history'), state.rental?.history.length || 0, state.view === 'history', go('history', null)));
    const open = isOpen();
    $('rentState').className = open ? 'on' : '';
    $('rentText').textContent = t(open ? 'active' : 'inactive');
    $('rentEnd').textContent = open ? t('until', { t: clock(state.rental.expiresAt) }) : t('browser');
  }

  /** Danh sách theo chủ đề và ô tìm kiếm, dùng chung cho cột giữa và khung phải. */
  function matches() {
    const words = plain(state.query).split(/\s+/).filter(Boolean);
    return state.prompts.filter((prompt) => (!state.topic || prompt.topic === state.topic) && words.every((word) => plain(`${prompt.title} ${prompt.summary} ${prompt.topicEn} ${prompt.topicVi}`).includes(word)));
  }
  const lockTag = (open) => el('span', { class: 'tag' }, el('i', { class: open ? 'dot on' : 'lock' }), t(open ? 'open' : 'locked'));

  function renderList() {
    const box = $('list');
    $('listTitle').textContent = state.view === 'history' ? t('history') : state.topic ? topicName(state.prompts.find((prompt) => prompt.topic === state.topic)) : t('all');
    if (state.failed || state.blocked) { box.replaceChildren(el('p', { class: 'empty' }, t(state.blocked ? 'blockedTitle' : 'loadFail'))); return; }
    if (!state.loaded) { box.replaceChildren(el('p', { class: 'empty' }, t('loading'))); return; }
    if (state.view === 'history') {
      const rows = state.rental?.history || [];
      box.replaceChildren(...(rows.length ? rows.map((row) => el('div', { class: 'item' }, el('b', {}, hours(row.hours)),
        el('span', { class: 'sum' }, `${clock(row.startedAt)} – ${clock(row.expiresAt)}`))) : [el('p', { class: 'empty' }, t('noHistory'))]));
      return;
    }
    const open = isOpen();
    const rows = matches();
    box.replaceChildren(...(rows.length ? rows.map((prompt) => el('button', { type: 'button', class: 'item', 'aria-current': String(prompt.id === state.id), onclick: () => select(prompt.id) },
      el('b', {}, prompt.title), el('span', { class: 'sum' }, prompt.summary),
      lockTag(open))) : [el('p', { class: 'empty' }, t(state.prompts.length ? 'noMatch' : 'noPrompts'))]));
  }

  /** "≈ 1,92 US$" theo tỷ giá trong ngày; không có tỷ giá thì chỉ hiện giá gốc. */
  function price(plan) {
    const about = plan.currency === 'VND' && state.rate ? el('small', {}, `≈ ${money(Math.round((plan.amount / state.rate.vndPerUsd) * 100), 'USD')}`) : null;
    return el('span', { class: 'price' }, money(plan.amount, plan.currency), about);
  }
  function rateNote() {
    if (!state.rate || state.plans[0].currency !== 'VND') return null;
    const day = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'short' }).format(state.rate.at * 1000);
    return el('p', { class: 'fine' }, `${t('rateNote', { r: money(Math.round(state.rate.vndPerUsd), 'VND'), d: day })} `, el('a', { href: 'https://www.exchangerate-api.com', rel: 'noopener', target: '_blank' }, 'Exchange Rate API'));
  }

  function planPanel() {
    const title = el('h2', {}, t(isOpen() ? 'renting' : 'oneHour'));
    if (isOpen()) return [title, el('p', { class: 'notice' }, t('oneAtATime', { t: clock(state.rental.expiresAt) }))];
    if (!state.loaded) return [title, el('p', { class: 'notice' }, t('loading'))];
    if (!state.plans) return [title, el('p', { class: 'notice' }, t('plansDown'))];
    if (!state.plans.length || !state.prompts.length) return [title, el('p', { class: 'notice' }, t('noPlans'))];
    const [plan] = state.plans;
    return [title,
      el('div', { class: 'plans' }, el('div', { class: 'plan' }, el('b', {}, hours(plan.hours)), price(plan))), rateNote(),
      el('div', { class: 'act' }, el('button', { type: 'button', class: 'btn', disabled: !canRent(), onclick: rent }, t('rent')), el('p', {}, t('planRule'))),
      el('p', { class: 'fine' }, `${t('refundShort')} `, el('a', { href: '/rental-policy' }, t('policy')))].filter(Boolean);
  }

  /** Phần 1: hướng dẫn, chỉ để đọc. Khung do code vẽ nên cạnh phải luôn thẳng ở cả hai ngôn ngữ. */
  function guidePart() {
    const steps = [1, 2, 3, 4].map((n) => [t(`guide${n}`), t(`guide${n}b`)]);
    const width = 42;
    const row = (text) => `│ ${text}${' '.repeat(Math.max(0, width - [...text.normalize('NFC')].length))} │`;
    const middle = Math.floor(width / 2) + 1;
    const edge = (left, right, joint) => `${left}${Array.from({ length: width + 2 }, (_, i) => (i === middle ? joint : '─')).join('')}${right}`;
    const art = steps.flatMap(([title, detail], i) => [...(i ? [`${' '.repeat(middle + 1)}▼`] : []), edge('┌', '┐', '─'), row(`${i + 1}. ${title}`), row(`   ${detail}`), edge('└', '┘', i < steps.length - 1 ? '┬' : '─')]);
    return [el('h1', {}, t('guide')), el('pre', { class: 'art', 'aria-hidden': 'true' }, el('code', {}, art.join('\n'))),
      el('ol', { class: 'sr' }, ...steps.map(([title, detail]) => el('li', {}, `${title}. ${detail}.`)))];
  }

  /** Phần 2: mọi prompt cho thuê theo bộ lọc đang chọn. Khối giá và nút thuê nằm ngay bên dưới. */
  function rentalPart() {
    const head = el('div', { class: 'rent-head' }, el('h2', {}, t('forRent')), isOpen() ? null : el('span', { class: 'badge' }, t('allAccess')));
    if (!state.loaded || state.failed) return [head, el('p', { class: 'notice' }, t(state.failed ? 'loadFail' : 'loading'))];
    const found = matches();
    if (!found.length) return [head, el('p', { class: 'notice' }, t(state.prompts.length ? 'noMatch' : 'noPrompts'))];
    const rows = found.slice(0, state.shown);
    return [head, el('p', { class: 'lead' }, t('showing', { n: rows.length, m: found.length })),
      el('ul', { class: 'offers' }, ...rows.map((prompt) => el('li', {}, el('button', { type: 'button', onclick: () => select(prompt.id) },
        el('span', { class: 'what' }, el('b', {}, prompt.title), el('span', {}, topicName(prompt))), lockTag(isOpen()))))),
      found.length > rows.length ? el('button', { type: 'button', class: 'more', onclick: () => { state.shown += 24; renderNote(); } }, t('loadMore')) : null];
  }

  const reading = () => Boolean(state.detail?.prompt.body) && isOpen();
  const guard = window.SP.guard({
    area: $('noteScroll'), shade: $('shade'), mark: $('mark'), reading,
    async send(kinds) {
      try {
        const { points } = await api('/drm', { events: kinds.map((kind) => ({ kind, prompt: state.id })) });
        if (points > 0 && kinds.some((kind) => kind !== 'blur' && kind !== 'hidden')) { state.notice = 'readOnly'; renderNote(); }
      } catch { /* mất mạng thì thôi; bị chặn đã xử lý trong api() */ }
    },
  });

  function renderNote() {
    const page = $('note');
    page.classList.toggle('secure', reading());
    guard.stamp(state.detail?.mark);
    guard.settle();
    if (state.blocked) {
      page.replaceChildren(el('h1', {}, t('blockedTitle')), el('p', { class: 'lead' }, t('blockedText', { t: clock(state.blocked.until) })), el('p', { class: 'notice' }, t('blockedCode', { c: state.blocked.code })),
        el('p', { class: 'fine' }, el('a', { href: '/rental-policy' }, t('policy'))));
      return;
    }
    const notice = state.notice && el('p', { class: `notice${['expired', 'revoked', 'readOnly', 'slow', 'checkoutFail', 'loadFail'].includes(state.notice) ? ' warn' : ''}`, role: 'status' }, t(state.notice));
    const item = state.detail?.prompt || state.prompts.find((prompt) => prompt.id === state.id);
    if (!item) {
      page.replaceChildren(...[notice, ...guidePart(), ...rentalPart(), ...planPanel()].filter(Boolean));
    } else {
      const head = [el('h1', {}, item.title), el('p', { class: 'lead' }, item.summary), notice];
      if (item.body && isOpen()) page.replaceChildren(...[...head, el('pre', { class: 'body' }, item.body)].filter(Boolean));
      else page.replaceChildren(...[...head, el('h2', {}, t('preview')), el('pre', { class: 'body' }, state.detail ? item.preview || t('lockedNote') : t('loading')),
        state.detail && item.preview ? el('p', { class: 'notice' }, t('lockedNote')) : null, ...(isOpen() ? [] : planPanel())].filter(Boolean));
    }
  }

  function render() { tick(); renderSide(); renderList(); renderNote(); }

  $('back').onclick = () => select(null);
  $('toGuide').onclick = () => { $('app').dataset.view = 'note'; $('noteScroll').scrollTop = 0; };
  $('find').addEventListener('input', () => { Object.assign(state, { query: $('find').value, shown: ROWS }); renderList(); if (!state.id) renderNote(); });
  const label = () => { $('find').placeholder = t('search'); };
  $('lang').onclick = () => { window.SP.toggle(); label(); render(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void sync(); });
  // Trang lấy lại từ bộ nhớ đệm của trình duyệt (nút Back) phải kiểm tra lại quyền.
  addEventListener('pageshow', (event) => { if (event.persisted) { state.busy = false; tick(); void sync(); } });

  async function start() {
    window.SP.apply();
    label();
    render();
    setInterval(tick, 250);
    setInterval(() => guard.stamp(state.detail?.mark), 15_000);
    // Hoàn tiền hoặc thu hồi ở server phải tới trang đang mở, không chờ hết giờ.
    setInterval(() => { if (isOpen()) void sync(); }, 30_000);
    const params = new URLSearchParams(location.search);
    const paid = params.has('checkout_id');
    if (paid) {
      const url = new URL(location.href);
      url.searchParams.delete('checkout_id');
      url.searchParams.delete('customer_session_token');
      history.replaceState(null, '', url);
    }
    try {
      const [catalog, rental] = await Promise.all([api('/catalog'), api('/rental')]);
      state.prompts = catalog.prompts;
      state.plans = catalog.plans;
      state.rate = catalog.rate;
      setRental(rental);
      state.loaded = true;
    } catch { state.failed = true; state.loaded = true; }
    const wanted = params.get('p');
    if (state.prompts.some((prompt) => prompt.id === wanted)) await select(wanted);
    else render();
    if (paid || state.rental?.pending) await (paid ? confirmPayment() : api('/rental/refresh', {}).then((data) => { setRental(data); return loadDetail(); }).then(render, () => {}));
  }
  void start();
})();
