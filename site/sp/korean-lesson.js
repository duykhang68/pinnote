/* Trang riêng của một bài tiếng Hàn: xem như khách, soạn, lưu, mở bán, gỡ, đồng bộ Polar. Quyền do server giữ. */
(() => {
  const { t, el, admin, clock, hours, money, dot, lessonError, lessonBody, lessonFacts } = window.SP;
  const $ = (id) => document.getElementById(id);
  const id = location.pathname.split('/').pop();
  const MODES = [['open', 'pvOpen'], ['locked', 'pvLocked'], ['edit', 'krEdit']];
  const FIELDS = ['title', 'level', 'topic', 'summary', 'body'];
  const LIMIT = { title: 200, level: 40, topic: 60, summary: 600, body: 100_000 };
  const wanted = new URLSearchParams(location.search).get('mode');
  const state = { lesson: null, draft: null, failed: null, busy: false, note: null, mode: MODES.some(([mode]) => mode === wanted) ? wanted : 'open' };
  const dirty = () => Boolean(state.lesson) && FIELDS.some((key) => state.draft[key].trim() !== state.lesson[key]);

  function take(lesson) { Object.assign(state, { lesson, draft: Object.fromEntries(FIELDS.map((key) => [key, lesson[key]])) }); }
  async function load() {
    try { take((await admin(`/korean/lessons/${id}`)).lesson); state.failed = null; } catch (error) { state.failed = error.status === 404 ? 'krMissing' : 'loadFail'; }
  }
  /** Chạy một lệnh rồi hiện kết quả. Lỗi thì giữ nguyên phần đang soạn. */
  async function act(path, body, done) {
    if (state.busy || !state.lesson) return;
    Object.assign(state, { busy: true, note: null });
    render();
    try {
      const { lesson } = await admin(`/korean/lessons/${id}/${path}`, body);
      if (lesson) take(lesson); else await load();
      state.note = { ok: true, text: t(done, { c: id }) };
    } catch (error) {
      state.note = { ok: false, text: lessonError(error.message) };
      // Polar từ chối thì server đã đổi trạng thái đồng bộ của bài. Lưu hỏng thì không tải lại, để khỏi mất bản soạn.
      if (path !== 'save') await load();
    }
    state.busy = false;
    $('live').textContent = state.note.text;
    render();
  }

  function drawBar() {
    const { lesson, busy } = state;
    const changed = dirty();
    $('save').textContent = t(lesson?.status === 'draft' ? 'krSaveDraft' : 'krSave');
    $('save').disabled = busy || !changed;
    // Còn thay đổi chưa lưu thì chưa cho mở bán, để không bán nhầm bản cũ.
    $('publish').disabled = busy || !lesson || changed || lesson.status === 'published';
    $('archive').disabled = busy || !lesson || changed || lesson.status === 'archived';
    $('polar').disabled = busy || !lesson || changed;
    $('saveState').textContent = !lesson ? '' : changed ? t('krDirty') : t('krClean', { t: clock(lesson.updatedAt) });
    $('saveState').className = changed ? 'dirty' : '';
  }
  function field(key, label, tag = 'input') {
    const node = el(tag, { maxlength: LIMIT[key], autocomplete: 'off', spellcheck: 'false', ...(tag === 'textarea' ? { class: key === 'body' ? 'code' : '' } : { type: 'text' }), disabled: state.busy });
    node.value = state.draft[key];
    node.addEventListener('input', () => { state.draft[key] = node.value; drawBar(); });
    return el('label', { class: `field ${key}` }, el('span', {}, t(label)), node);
  }
  const PARTS = {
    open: (lesson) => [lessonBody(lesson.body)],
    locked: (lesson) => [el('h2', {}, t('preview')), el('p', { class: 'body' }, lesson.summary), el('h2', {}, t('krThis')), el('p', { class: 'lead' }, `${money(lesson.price, 'VND')} / ${hours(lesson.hours)}`)],
    edit: (lesson) => [el('p', { class: 'notice' }, t('krEditHelp'), lesson.status === 'published' ? ` ${t('krEditLive')}` : ''),
      el('div', { class: 'fields' }, field('title', 'fTitle'), field('level', 'krLevel'), field('topic', 'fTopic'), field('summary', 'fSummary', 'textarea'), field('body', 'krBody', 'textarea'))],
  };
  function show(mode) {
    state.mode = mode;
    history.replaceState(null, '', mode === 'open' ? location.pathname : `${location.pathname}?mode=${mode}`);
    render();
  }
  function render() {
    const { lesson, note, mode } = state;
    drawBar();
    $('crumb').textContent = id;
    document.title = `${id}${lesson ? ` · ${lesson.title}` : ''} · Super Prompt Admin`;
    if (!lesson) { $('main').replaceChildren(el('p', { class: 'blank' }, t(state.failed ?? 'loading'))); return; }
    const seen = { ...lesson, ...state.draft };
    const polar = el('span', { title: lesson.error ? lessonError(lesson.error) : lesson.product ?? '' }, dot({ synced: 'ok', error: 'error' }[lesson.sync] ?? 'never'), lesson.product ? ` ${lesson.product.slice(0, 8)}…` : '');
    $('main').replaceChildren(...[
      el('h1', {}, seen.title || id),
      lessonFacts(seen, [['colStatus', t(`kr_${lesson.status}`)], ['Polar', polar]]),
      el('div', { class: 'view' }, el('div', { class: 'segment', role: 'group', 'aria-label': t('pvMode') }, ...MODES.map(([key, label]) => el('button', { type: 'button', 'aria-pressed': String(key === mode), onclick: () => show(key) }, t(label)))),
        lesson.status === 'published' ? el('a', { class: 'link', href: `/korean-course/${lesson.slug}`, target: '_blank', rel: 'noopener' }, t('krSee')) : null),
      el('div', { class: 'told' }, note ? el('p', { class: `notice${note.ok ? '' : ' warn'}` }, note.text) : el('p', { class: 'lead' }, t(lesson.edited ? 'krEdited' : 'pvNote'))),
      ...PARTS[mode](seen)]);
  }

  $('save').onclick = () => act('save', { ...state.draft, updatedAt: state.lesson.updatedAt }, 'krSaved');
  $('publish').onclick = () => act('publish', {}, 'krPublished');
  $('archive').onclick = () => act('archive', {}, 'krArchived');
  $('polar').onclick = () => act('sync-polar', {}, 'krPolarDone');
  $('lang').onclick = () => { window.SP.toggle(); state.note = null; render(); };
  addEventListener('keydown', (event) => {
    // Đang gõ tiếng Hàn hoặc tiếng Việt thì Esc là của bộ gõ.
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape') location.assign($('back').href);
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') { event.preventDefault(); if (!$('save').disabled) $('save').click(); }
  });
  // Rời trang khi chưa lưu: trình duyệt tự hỏi lại.
  addEventListener('beforeunload', (event) => { if (dirty()) event.preventDefault(); });

  window.SP.apply();
  render();
  void load().then(render);
})();
