/* Trang công khai: danh sách prompt, thuê theo giờ, đồng hồ đếm ngược. */
(() => {
  const { t, el, plain, hours, money, clock } = window.SP;
  /** Bị chặn thì mọi API đều trả DRM_BLOCKED: xóa nội dung và chỉ hiện thông báo. */
  const api = (...args) => window.SP.api(...args).catch((error) => {
    if (error.message === 'DRM_BLOCKED') {
      Object.assign(state, { blocked: error.data, detail: null, prompts: [], notice: null, rental: { active: false, open: {}, history: [] } });
      openIds = new Set();
      render();
    }
    throw error;
  });
  const $ = (id) => document.getElementById(id);
  const WARN = 600;
  /** Số thẻ hiện trước, để khối giá bên dưới không bị đẩy xuống quá xa. Chia hết cho 1, 2, 3 và 4 cột. */
  const ROWS = 12;
  const state = { prompts: [], plans: null, rate: null, loaded: false, failed: false, topic: null, id: null, detail: null, rental: null, notice: null, busy: false, blocked: null, query: '', shown: ROWS, total: null };

  // --- Giờ còn lại: lấy mốc từ server, chỉ đếm khoảng đã trôi ở máy khách. ---
  let mark = null;
  function setRental(data) {
    state.rental = data;
    // Dấu do server ký, để thống kê lượt xem nhận ra người đã thuê.
    try { if (data.track) localStorage.setItem('sp_track', data.track); else localStorage.removeItem('sp_track'); } catch { /* bị chặn thì tính là khách ẩn danh */ }
    mark = { now: data.now, perf: performance.now(), wall: Date.now() };
  }
  /** Giây còn lại của một prompt; không truyền id thì lấy lượt còn lâu nhất. Mỗi lượt thuê chỉ mở đúng một prompt. */
  function remaining(id = null) {
    const open = state.rental?.open || {};
    const until = id ? open[id] || 0 : Math.max(0, ...Object.values(open));
    if (!until || !mark) return 0;
    // Lấy khoảng lớn hơn: máy ngủ hoặc chỉnh lùi giờ cũng không kéo dài được lượt thuê.
    const passed = Math.max(performance.now() - mark.perf, Date.now() - mark.wall) / 1000;
    return Math.max(0, Math.ceil(until - mark.now - passed));
  }
  const isOpen = (id) => remaining(id) > 0;
  /** Prompt đang thuê, để dẫn người xem về đúng chỗ. */
  const rented = () => Object.keys(state.rental?.open || {}).find((id) => isOpen(id)) ?? null;
  const hms = (sec) => [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map((n) => String(n).padStart(2, '0')).join(':');
  const canRent = () => Boolean(state.plans?.length && state.prompts.length) && !state.busy;

  // Đồng hồ có 3 trạng thái: locked (chưa thuê), active (đang đếm), expired (đã hết giờ). Quyền xem do server giữ.
  let openIds = new Set();
  let warned = false;
  function tick() {
    const now = new Set(Object.keys(state.rental?.open || {}).filter((id) => isOpen(id)));
    const ended = [...openIds].filter((id) => !now.has(id));
    openIds = now;
    if (ended.length) { lock(ended); return; }
    // Đang xem một prompt thì đồng hồ là của prompt đó; ở trang chủ là lượt đang chạy.
    const left = remaining(state.id);
    const open = left > 0;
    const warn = open && left < WARN;
    if (warn && !warned) $('live').textContent = t('soon');
    warned = warn;
    const phase = open ? 'active' : !state.id && state.rental?.history?.length ? 'expired' : 'locked';
    $('timer').className = `timer ${phase}${warn ? ' warn' : ''}`;
    $('clock').textContent = hms(left);
    $('clockText').textContent = t({ active: 'left', expired: 'ended', locked: 'locked' }[phase]);
  }

  /** Hết giờ: xóa nội dung khỏi bộ nhớ và màn hình trước, rồi mới hỏi lại server. */
  function lock(ids) {
    if (state.detail && ids.includes(state.id)) { delete state.detail.prompt.body; state.detail.open = false; }
    if (!state.id || ids.includes(state.id)) state.notice = state.rental?.revoked ? 'revoked' : 'expired';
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
      if (data.open && !isOpen(state.id)) { delete data.prompt.body; data.open = false; }
      state.detail = data;
    } catch (error) {
      if (mine !== request) return;
      state.detail = null;
      state.notice = error.message === 'RENT_REVOKED' ? 'revoked' : 'loadFail';
    }
    renderPage();
  }

  async function sync() {
    try {
      const before = isOpen(state.id);
      setRental(await api('/rental'));
      if (state.blocked) { location.reload(); return; }
      if (before !== isOpen(state.id) || Boolean(state.detail?.open) !== isOpen(state.id)) await loadDetail();
    } catch { /* giữ mốc cũ: đồng hồ vẫn chạy về 0 và khóa */ }
    render();
  }

  /** Mở một prompt hoặc quay về lưới. push = false khi đang đi theo nút Back/Forward của trình duyệt. */
  let place = 0;
  async function select(id, push = true) {
    if (id && !state.id) place = scrollY;
    state.id = id;
    state.detail = null;
    window.spTrack?.(id ? `/prompts/${id}` : location.pathname);
    if (state.notice !== 'confirming') state.notice = null;
    if (push) {
      const url = new URL(location.href);
      if (id) url.searchParams.set('p', id); else url.searchParams.delete('p');
      history.pushState(null, '', url);
    }
    render();
    // Quay về thì trở lại đúng chỗ đang xem trên lưới.
    scrollTo(0, id ? 0 : place);
    if (id) await loadDetail();
  }

  async function rent() {
    if (!canRent()) return;
    state.busy = true;
    state.notice = null;
    tick();
    renderPage();
    try {
      const { url } = await api('/checkout', { planId: state.plans[0].id, prompt: state.id });
      location.assign(url);
    } catch (error) {
      state.busy = false;
      if (error.message === 'PAYMENT_PENDING') { await confirmPayment(); return; }
      if (error.message === 'RENTAL_ACTIVE') { await sync(); return; }
      state.notice = 'checkoutFail';
      renderPage();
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
  /** Kết quả theo chủ đề và ô tìm kiếm. */
  function matches() {
    const words = plain(state.query).split(/\s+/).filter(Boolean);
    return state.prompts.filter((prompt) => (!state.topic || prompt.topic === state.topic) && words.every((word) => plain(`${prompt.title} ${prompt.summary} ${prompt.topicEn} ${prompt.topicVi}`).includes(word)));
  }
  function filter(change) {
    Object.assign(state, change, { shown: ROWS });
    renderFilters();
    renderOffer();
    // Hướng dẫn nằm phía trên, nên đưa kết quả vào tầm nhìn khi người xem vừa lọc.
    if ($('offer').getBoundingClientRect().top > innerHeight * 0.6 || $('offer').getBoundingClientRect().top < 0) $('offer').scrollIntoView();
  }
  function renderFilters() {
    const topics = new Map();
    // Mới có phần dựng sẵn trong HTML thì chưa biết số prompt của từng chủ đề.
    if (state.total === null) for (const prompt of state.prompts) topics.set(prompt.topic, { name: topicName(prompt), count: (topics.get(prompt.topic)?.count || 0) + 1 });
    const pill = (name, count, topic) => el('button', { type: 'button', 'aria-pressed': String(state.topic === topic), onclick: () => filter({ topic }) }, name, el('span', { class: 'count' }, String(count)));
    const left = $('topics').scrollLeft;
    $('topics').replaceChildren(pill(t('all'), state.total ?? state.prompts.length, null), ...[...topics].map(([id, { name, count }]) => pill(name, count, id)));
    $('topics').scrollLeft = left;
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

  const priceRow = () => el('div', { class: 'plans' }, el('div', { class: 'plan' }, el('b', {}, hours(state.plans[0].hours)), price(state.plans[0])));

  /** Khối thuê trong trang của từng prompt. Đây là nơi duy nhất có nút thuê. */
  function planPanel() {
    const other = rented();
    const title = el('h2', {}, t(other ? 'renting' : 'oneHour'));
    if (other) return [title, el('p', { class: 'notice' }, `${t('oneAtATime', { t: clock(state.rental.open[other]) })} `, el('button', { type: 'button', class: 'link', onclick: () => select(other) }, state.prompts.find((prompt) => prompt.id === other)?.title ?? t('view')))];
    if (!state.loaded) return [title, el('p', { class: 'notice' }, t('loading'))];
    if (!state.plans) return [title, el('p', { class: 'notice' }, t('plansDown'))];
    if (!state.plans.length || !state.prompts.length) return [title, el('p', { class: 'notice' }, t('noPlans'))];
    return [title, priceRow(), rateNote(),
      el('div', { class: 'act' }, el('button', { type: 'button', class: 'btn', disabled: !canRent(), onclick: rent }, t('rent')), el('p', {}, `${t('passNote')} ${t('planRule')}`)),
      el('p', { class: 'fine' }, `${t('refundShort')} `, el('a', { href: '/rental-policy' }, t('policy')))].filter(Boolean);
  }

  /** Mục "Rental terms" của trang chủ: chỉ có nội dung, không có nút thuê. */
  function termsPart() {
    const priced = state.plans?.length > 0;
    return [el('h2', {}, t('policy')), priced ? priceRow() : null, priced ? rateNote() : null, el('p', {}, t('termsHow')), el('p', {}, t('planRule')), el('p', {}, t('refundShort')),
      el('p', { class: 'pair' }, el('a', { href: '/rental-policy' }, t('fullTerms')), el('a', { href: '/refund-request' }, t('refundRequest')))];
  }

  /** Phần 1: hướng dẫn, chỉ để đọc. */
  function guidePart() {
    return [el('h1', {}, t('homeTitle')), el('h2', {}, t('guide')), ...window.SP.flow([1, 2, 3, 4].map((n) => [t(`guide${n}`), t(`guide${n}b`)]))];
  }

  /** Phần 2: lưới thẻ mọi prompt theo bộ lọc đang chọn. */
  function offerPart() {
    const found = matches();
    const rows = found.slice(0, state.shown);
    const head = el('div', { class: 'offer-head' }, el('h2', {}, t('forRent')), state.plans?.length ? el('span', { class: 'badge' }, t('perPrompt', { a: money(state.plans[0].amount, state.plans[0].currency) })) : null, found.length ? el('p', {}, t('showing', { n: rows.length, m: state.total ?? found.length })) : null);
    const say = (key) => [head, el('p', { class: 'notice none' }, t(key))];
    if (state.failed) return say('loadFail');
    // Đang tải: giữ sẵn chỗ cho lưới để khối giá bên dưới không nhảy xuống khi dữ liệu về.
    if (!state.loaded) return [head, el('p', { class: 'sr', role: 'status' }, t('loading')), el('div', { class: 'grid', 'aria-hidden': 'true' }, ...Array.from({ length: ROWS }, () => el('div', { class: 'tile wait' })))];
    if (!found.length) return say(state.prompts.length ? 'noMatch' : 'noPrompts');
    return [head, el('div', { class: 'grid' }, ...rows.map((prompt) => [prompt, isOpen(prompt.id)]).map(([prompt, open]) => el('button', { type: 'button', class: 'tile', title: prompt.title, onclick: () => select(prompt.id) },
      el('span', { class: 'kind' }, topicName(prompt)), el('b', {}, prompt.title), el('span', { class: 'sum' }, prompt.summary),
      el('span', { class: 'tag' }, el('i', { class: open ? 'dot on' : 'lock' }), t(open ? 'open' : 'locked'), el('span', { class: 'go' }, t(open ? 'view' : 'viewRent')))))),
      found.length > rows.length ? el('button', { type: 'button', class: 'more', onclick: () => { state.shown += ROWS * 2; renderOffer(); } }, t('loadMore')) : null].filter(Boolean);
  }
  const renderOffer = () => $('offer').replaceChildren(...offerPart());

  function pastPart() {
    const rows = state.rental?.history || [];
    return rows.length ? el('details', { class: 'past' }, el('summary', {}, `${t('history')} (${rows.length})`), el('ul', {}, ...rows.map((row) => el('li', {}, `${row.title ? `${row.title}: ` : ''}${clock(row.startedAt)} – ${clock(row.expiresAt)}`)))) : null;
  }

  const reading = () => Boolean(state.detail?.prompt.body) && isOpen(state.id);
  const guard = window.SP.guard({
    area: $('reader'), shade: $('shade'), mark: $('mark'), reading,
    async send(kinds) {
      try {
        const { points } = await api('/drm', { events: kinds.map((kind) => ({ kind, prompt: state.id })) });
        if (points > 0 && kinds.some((kind) => kind !== 'blur' && kind !== 'hidden')) { state.notice = 'readOnly'; renderPage(); }
      } catch { /* mất mạng thì thôi; bị chặn đã xử lý trong api() */ }
    },
  });

  const notice = () => state.notice && el('p', { class: `notice${['expired', 'revoked', 'readOnly', 'slow', 'checkoutFail', 'loadFail'].includes(state.notice) ? ' warn' : ''}`, role: 'status' }, t(state.notice));

  function blockedPart() {
    return [el('h1', {}, t('blockedTitle')), el('p', { class: 'lead' }, t('blockedText', { t: clock(state.blocked.until) })), el('p', { class: 'notice' }, t('blockedCode', { c: state.blocked.code })),
      el('p', { class: 'fine' }, el('a', { href: '/rental-policy' }, t('policy')))];
  }
  function readerPart(item) {
    const back = el('button', { type: 'button', class: 'backlink', onclick: () => select(null) }, `← ${t('back')}`);
    const head = [back, el('h1', {}, item.title), el('p', { class: 'lead' }, item.summary), notice()];
    if (item.body && isOpen(item.id)) return [...head, el('pre', { class: 'body' }, item.body)];
    return [...head, el('h2', {}, t('preview')), el('pre', { class: 'body' }, state.detail ? item.preview || t('lockedNote') : t('loading')),
      state.detail && item.preview ? el('p', { class: 'notice' }, t('lockedNote')) : null, isOpen(item.id) ? null : el('section', { class: 'buy' }, ...planPanel())];
  }
  /** Hoặc trang đọc một prompt, hoặc trang chủ. Nút thuê chỉ có trong trang của từng prompt. */
  function renderPage() {
    const item = state.detail?.prompt || state.prompts.find((prompt) => prompt.id === state.id);
    const alone = Boolean(item || state.blocked);
    $('strip').hidden = alone;
    $('home').hidden = alone;
    $('reader').hidden = !alone;
    $('reader').classList.toggle('secure', reading());
    $('reader').replaceChildren(...(state.blocked ? blockedPart() : item ? readerPart(item) : []).filter(Boolean));
    guard.stamp(state.detail?.mark);
    guard.settle();
    if (alone) return;
    $('guide').replaceChildren(...[notice(), ...guidePart()].filter(Boolean));
    renderFilters();
    renderOffer();
    $('rental-terms').replaceChildren(...[...termsPart(), pastPart()].filter(Boolean));
  }

  function render() { tick(); renderPage(); }

  $('find').addEventListener('input', () => filter({ query: $('find').value }));
  addEventListener('popstate', () => { void select(new URLSearchParams(location.search).get('p'), false); });
  const toTerms = () => $('rental-terms').scrollIntoView();
  $('toTerms').onclick = async (event) => {
    event.preventDefault();
    if (state.blocked) return;
    if (state.id) await select(null);
    toTerms();
  };
  const label = () => { $('find').placeholder = t('search'); };
  $('lang').onclick = () => { window.SP.toggle(); label(); render(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void sync(); });
  // Trang lấy lại từ bộ nhớ đệm của trình duyệt (nút Back) phải kiểm tra lại quyền.
  addEventListener('pageshow', (event) => { if (event.persisted) { state.busy = false; tick(); void sync(); } });

  async function start() {
    // Danh sách đầu có sẵn trong HTML (worker/seo.ts). API không trả lời thì trang vẫn giữ phần này.
    const boot = JSON.parse($('boot')?.textContent || 'null');
    if (boot) Object.assign(state, { ...boot, loaded: true });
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
      state.total = null;
      state.prompts = catalog.prompts;
      state.plans = catalog.plans;
      state.rate = catalog.rate;
      setRental(rental);
      state.loaded = true;
    } catch { state.failed = !boot; state.loaded = true; }
    const wanted = params.get('p');
    if (state.prompts.some((prompt) => prompt.id === wanted)) await select(wanted, false);
    else { render(); if (location.hash === '#rental-terms') toTerms(); }
    if (paid || state.rental?.pending) await (paid ? confirmPayment() : api('/rental/refresh', {}).then((data) => { setRental(data); return loadDetail(); }).then(render, () => {}));
  }
  void start();
})();
