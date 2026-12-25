/* Khóa tiếng Hàn: lưới bài học, thuê từng bài, đồng hồ đếm ngược. Quyền xem do server giữ (worker/koreanLessons.ts). */
(() => {
  const { t, el, hours, money, clock, lessonBody, lessonFacts } = window.SP;
  const $ = (id) => document.getElementById(id);
  const WARN = 600;
  const PAGE = '/korean-course';
  /** Địa chỉ của bài là /korean-course/<slug>. Link cũ và link quay về từ Polar dùng ?l=<slug>. */
  const urlOf = (slug) => (slug ? `${PAGE}/${encodeURIComponent(slug)}` : PAGE);
  const slugHere = () => /^\/korean-course\/([a-z0-9-]+)$/.exec(location.pathname)?.[1] ?? new URLSearchParams(location.search).get('l');
  const state = { lessons: [], loaded: false, failed: false, slug: null, detail: null, notice: null, busy: false, blocked: null };
  const api = (path, body) => window.SP.api(path, body, '/api/korean').catch((error) => {
    if (error.message === 'DRM_BLOCKED') { Object.assign(state, { blocked: error.data, detail: null, lessons: [], notice: null }); render(); }
    throw error;
  });

  // --- Giờ còn lại: lấy mốc từ server, chỉ đếm khoảng đã trôi ở máy khách. ---
  let base = null;
  const setBase = (now) => { base = { now, perf: performance.now(), wall: Date.now() }; };
  const lessonOf = (slug) => state.lessons.find((lesson) => lesson.slug === slug);
  function remaining(slug) {
    const until = lessonOf(slug)?.expiresAt;
    if (!until || !base) return 0;
    // Lấy khoảng lớn hơn: máy ngủ hoặc chỉnh lùi giờ cũng không kéo dài được lượt thuê.
    return Math.max(0, Math.ceil(until - base.now - Math.max(performance.now() - base.perf, Date.now() - base.wall) / 1000));
  }
  const isOpen = (slug) => remaining(slug) > 0;
  const reading = () => Boolean(state.detail?.body) && isOpen(state.slug);
  const hms = (sec) => [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map((n) => String(n).padStart(2, '0')).join(':');

  let openNow = new Set();
  let warned = false;
  function tick() {
    const now = new Set(state.lessons.filter(({ slug }) => isOpen(slug)).map(({ slug }) => slug));
    const ended = [...openNow].filter((slug) => !now.has(slug));
    openNow = now;
    if (ended.length) {
      // Hết giờ: xóa nội dung khỏi bộ nhớ và màn hình trước, rồi mới hỏi lại server.
      if (ended.includes(state.slug)) { if (state.detail) delete state.detail.body; state.notice = lessonOf(state.slug)?.refunded ? 'krRefunded' : 'krExpired'; }
      render();
      void sync();
      return;
    }
    // Trong một bài thì là giờ của bài đó; ở danh sách là bài còn lâu nhất.
    const left = state.slug ? remaining(state.slug) : Math.max(0, ...[...now].map(remaining));
    const warn = left > 0 && left < WARN;
    if (warn && !warned) $('live').textContent = t('soon');
    warned = warn;
    $('timer').className = `timer ${left ? 'active' : 'locked'}${warn ? ' warn' : ''}`;
    $('clock').textContent = hms(left);
    $('clockText').textContent = t(left ? 'left' : 'locked');
  }

  // --- Dữ liệu ---
  function take(data) { state.lessons = data.lessons; setBase(data.now); }
  let request = 0;
  async function loadDetail() {
    const mine = ++request;
    const { slug } = state;
    if (!slug) { state.detail = null; return; }
    try {
      const data = await api(`/lessons/${slug}`);
      if (mine !== request) return;
      setBase(data.now);
      const { body, ...lesson } = data.lesson;
      state.lessons = lessonOf(slug) ? state.lessons.map((item) => (item.slug === slug ? lesson : item)) : [...state.lessons, lesson];
      state.detail = { slug, mark: data.mark, ...(body ? { body } : {}) };
    } catch {
      if (mine !== request || state.blocked) return;
      state.detail = null;
      state.notice = 'loadFail';
    }
    render();
  }
  async function sync() {
    try {
      const was = Boolean(state.detail?.body);
      const data = await api('/lessons');
      if (state.blocked) { location.reload(); return; }
      take(data);
      // Hoàn tiền hoặc thu hồi: xóa nội dung ngay, không chờ hết giờ.
      if (was && !isOpen(state.slug)) { delete state.detail.body; state.notice = lessonOf(state.slug)?.refunded ? 'krRefunded' : 'krExpired'; }
      else if (state.slug && was !== isOpen(state.slug)) await loadDetail();
    } catch { /* giữ mốc cũ: đồng hồ vẫn chạy về 0 và khóa */ }
    render();
  }

  /** Tiêu đề tab giống tiêu đề server ghi trong HTML. */
  const name = () => { const lesson = lessonOf(state.slug); document.title = lesson ? `${lesson.title} | Khóa tiếng Hàn` : 'Khóa học tiếng Hàn online theo từng bài | ShDay'; };
  let place = 0;
  async function select(slug, push = true) {
    if (slug && !state.slug) place = scrollY;
    Object.assign(state, { slug, detail: null, notice: null });
    if (push) history.pushState(null, '', urlOf(slug));
    name();
    render();
    scrollTo(0, slug ? 0 : place);
    if (slug) await loadDetail();
  }
  async function rent() {
    if (state.busy) return;
    Object.assign(state, { busy: true, notice: null });
    render();
    try { location.assign((await api('/checkout', { lesson: state.slug })).url); } catch (error) {
      state.busy = false;
      if (error.message === 'PAYMENT_PENDING') { await confirmPayment(); return; }
      if (error.message === 'RENTAL_ACTIVE') { await sync(); return; }
      state.notice = 'checkoutFail';
      render();
    }
  }
  /** Vừa quay về từ Polar: hỏi server tới khi đúng bài này được mở. */
  async function confirmPayment() {
    state.notice = 'confirming';
    render();
    for (let i = 0; i < 20 && !state.blocked; i += 1) {
      try {
        take(await api('/refresh', {}));
        if (isOpen(state.slug) || !lessonOf(state.slug)?.pending) {
          const opened = isOpen(state.slug);
          await loadDetail();
          state.notice = opened ? 'confirmed' : null;
          render();
          return;
        }
      } catch { /* chưa trả lời, thử lại */ }
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    if (state.blocked) return;
    state.notice = 'slow';
    render();
  }

  // --- Vẽ màn hình ---
  const guard = window.SP.guard({
    area: $('reader'), shade: $('shade'), mark: $('mark'), reading: () => reading() && Boolean(lessonOf(state.slug)?.drm),
    async send(kinds) {
      try {
        const { points } = await api('/drm', { events: kinds.map((kind) => ({ kind, prompt: state.slug })) });
        if (points > 0 && kinds.some((kind) => kind !== 'blur' && kind !== 'hidden')) { state.notice = 'krReadOnly'; render(); }
      } catch { /* mất mạng thì thôi; bị chặn đã xử lý trong api() */ }
    },
  });
  const GOOD = ['confirming', 'confirmed'];
  const notice = () => state.notice && el('p', { class: `notice${GOOD.includes(state.notice) ? '' : ' warn'}`, role: 'status' }, t(state.notice));
  const price = (lesson) => `${money(lesson.price, 'VND')} / ${hours(lesson.hours)}`;
  const label = (lesson) => [lesson.topic, lesson.level].filter(Boolean).join(' · ');

  function tile(lesson) {
    const open = isOpen(lesson.slug);
    const go = (event) => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); void select(lesson.slug); };
    return el('a', { class: 'tile', href: urlOf(lesson.slug), title: lesson.title, onclick: go },
      el('span', { class: 'kind' }, label(lesson)), el('b', {}, lesson.title), el('span', { class: 'sum' }, lesson.summary),
      el('span', { class: 'tag' }, el('i', { class: open ? 'dot on' : 'lock' }), t(open ? 'open' : 'locked'), el('span', { class: 'cost' }, price(lesson)), el('span', { class: 'go' }, t(open ? 'krRead' : 'krView'))));
  }
  function listPart() {
    const head = [el('h1', {}, t('krTitle')), el('p', { class: 'lead' }, t('krLead')), notice()];
    if (!state.loaded) return [...head, el('p', { class: 'sr', role: 'status' }, t('loading')), el('div', { class: 'grid lessons', 'aria-hidden': 'true' }, el('div', { class: 'tile wait' }), el('div', { class: 'tile wait' }))];
    if (state.failed) return [...head, el('p', { class: 'notice warn' }, t('loadFail'))];
    if (!state.lessons.length) return [...head, el('p', { class: 'notice' }, t('krNone'))];
    return [...head, el('div', { class: 'grid lessons' }, ...state.lessons.map(tile))];
  }
  function readerPart(lesson) {
    const head = [el('button', { type: 'button', class: 'backlink', onclick: () => select(null) }, `← ${t('back')}`), el('h1', {}, lesson.title)];
    if (reading()) return [...head, lessonFacts(lesson, [['krAccess', t('until', { t: clock(lesson.expiresAt) })]]), notice(), lessonBody(state.detail.body)];
    head.push(el('p', { class: 'lead' }, label(lesson)), notice());
    return [...head, el('h2', {}, t('preview')), el('p', { class: 'body' }, lesson.summary), isOpen(lesson.slug) ? el('p', { class: 'notice' }, t('loading')) : el('section', { class: 'buy' }, el('h2', {}, t('krThis')),
      el('div', { class: 'plans' }, el('div', { class: 'plan' }, el('b', {}, hours(lesson.hours)), el('span', { class: 'price' }, money(lesson.price, 'VND')))),
      lesson.onSale ? el('div', { class: 'act' }, el('button', { type: 'button', class: 'btn', disabled: state.busy, onclick: rent }, t('krRent')), el('p', {}, t('krRule'))) : el('p', { class: 'notice' }, t('krNotOnSale')))];
  }
  const blockedPart = () => [el('h1', {}, t('blockedTitle')), el('p', { class: 'lead' }, t('krBlocked', { t: clock(state.blocked.until) })), el('p', { class: 'notice' }, t('blockedCode', { c: state.blocked.code }))];

  function render() {
    const before = openNow.size;
    tick();
    if (before > openNow.size) return;
    const lesson = lessonOf(state.slug);
    const alone = Boolean(lesson || state.blocked);
    $('home').hidden = alone;
    $('reader').hidden = !alone;
    $('reader').classList.toggle('secure', reading() && lesson.drm);
    $('reader').replaceChildren(...(state.blocked ? blockedPart() : lesson ? readerPart(lesson) : []).filter(Boolean));
    $('home').replaceChildren(...(alone ? [] : listPart()).filter(Boolean));
    guard.stamp(state.detail?.mark);
    guard.settle();
  }

  $('lang').onclick = () => { window.SP.toggle(); render(); };
  addEventListener('popstate', () => { void select(slugHere(), false); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void sync(); });
  // Trang lấy lại từ bộ nhớ đệm của trình duyệt (nút Back) phải kiểm tra lại quyền.
  addEventListener('pageshow', (event) => { if (event.persisted) { state.busy = false; void sync(); } });

  async function start() {
    // Phần xem trước có sẵn trong HTML (worker/seo.ts). API không trả lời thì trang vẫn giữ phần này.
    const boot = JSON.parse($('boot')?.textContent || 'null');
    const wanted = slugHere();
    if (boot) Object.assign(state, { lessons: boot, loaded: true });
    if (lessonOf(wanted)) state.slug = wanted;
    window.SP.apply();
    render();
    setInterval(tick, 250);
    setInterval(() => guard.stamp(state.detail?.mark), 15_000);
    setInterval(() => { if (openNow.size) void sync(); }, 30_000);
    const params = new URLSearchParams(location.search);
    if (params.has('checkout_id')) history.replaceState(null, '', urlOf(wanted));
    try { take(await api('/lessons')); } catch {
      Object.assign(state, { failed: !boot, loaded: true });
      // Vừa trả tiền xong thì vẫn phải hỏi tiếp tới khi bài được mở.
      if (!state.slug || !params.has('checkout_id')) { render(); return; }
    }
    state.loaded = true;
    if (!lessonOf(wanted)) { state.slug = null; render(); }
    else if (state.slug) { render(); await loadDetail(); } else await select(wanted, false);
    if (state.slug && location.search) { history.replaceState(null, '', urlOf(state.slug)); name(); }
    if (state.slug && (params.has('checkout_id') || lessonOf(state.slug)?.pending) && !isOpen(state.slug)) await (params.has('checkout_id') ? confirmPayment() : api('/refresh', {}).then(async (data) => { take(data); if (isOpen(state.slug)) await loadDetail(); render(); }, () => {}));
  }
  void start();
})();
