/* Mục Korean course: đồng bộ tab KOREAN COURSE sang D1 và Polar, xem bài và lượt thuê. */
window.SP.koreanView = ({ render, live }) => {
  const { t, el, admin, clock, money, hours, table, dot, markdown } = window.SP;
  const state = { data: null, failed: false, busy: false, note: null };
  const blank = (key) => el('p', { class: 'blank' }, t(key));
  const SHEET = new Set(['missing_secret', 'google_login_failed', 'auth_401_403', 'tab_missing', 'sheet_http_error', 'timeout', 'invalid_json_or_html', 'sheet_empty']);
  const POLAR = new Set(['polar_unauthorized', 'polar_not_configured', 'polar_unavailable', 'polar_rejected']);
  const OWN = new Set(['missing_polar_product_scope', 'rate_unavailable', 'columns_missing', 'no_valid_rows', 'bad_id', 'bad_slug', 'empty_content', 'bad_price', 'bad_hours', 'duplicate', 'd1_error', 'changed']);
  const why = (code) => (SHEET.has(code) ? t(`err_${code}`) : POLAR.has(code) ? t(`cerr_${code}`, { d: '' }) : OWN.has(code) ? t(`kerr_${code}`) : t('syncFail'));

  let first = true;
  async function load() {
    try { state.data = await admin('/korean'); state.failed = false; } catch { state.failed = true; }
    render();
    // Lần đầu mở mà chưa có bài nào thì tự lấy từ Sheet.
    if (first && state.data && !state.data.lessons.length) { first = false; void run(); }
    first = false;
  }
  /** Mở bán hoặc gỡ. done(kết quả) trả về { ok, text }. */
  async function act(path, done) {
    if (state.busy) return;
    Object.assign(state, { busy: true, note: null });
    render();
    try { state.note = done(await admin(path, {})); } catch (error) { state.note = { ok: false, text: why(error.message) }; }
    live(state.note.text);
    await load();
    state.busy = false;
    render();
  }
  const publish = (id) => act(`/korean/lessons/${id}/publish`, () => ({ ok: true, text: t('krPublished', { c: id }) }));
  const archive = (id) => act(`/korean/lessons/${id}/archive`, () => ({ ok: true, text: t('krArchived', { c: id }) }));
  const publishAll = () => act('/korean/publish-all', ({ results }) => {
    const failed = results.filter((row) => row.status === 'error');
    return { ok: !failed.length, text: [t('krPublishedAll', { n: results.length - failed.length, m: results.length }), ...failed.map((row) => `${row.id}: ${why(row.error)}`)].join(' ') };
  });
  async function preview(id) {
    let lesson;
    try { ({ lesson } = await admin(`/korean/lessons/${id}`)); } catch { state.note = { ok: false, text: t('loadFail') }; live(state.note.text); render(); return; }
    window.SP.preview({
      title: lesson.title, lead: [lesson.topic, lesson.level].filter(Boolean).join(' · '),
      open: () => [el('div', { class: 'body lesson' }, ...markdown(lesson.body))],
      locked: () => [el('h2', {}, t('preview')), el('p', { class: 'body' }, lesson.summary), el('h2', {}, t('krThis')), el('p', { class: 'lead' }, `${money(lesson.price, 'VND')} / ${hours(lesson.hours)}`)],
      action: lesson.status === 'published' ? null : { label: 'krPublish', run: () => publish(id) },
    });
  }
  function actions(row) {
    const button = (key, onclick) => el('button', { type: 'button', class: 'link', disabled: state.busy, 'aria-label': `${t(key)}: ${row.id}`, onclick }, t(key));
    return el('span', { class: 'acts' }, button('pvButton', () => preview(row.id)), row.status === 'published' ? el('a', { class: 'link', href: `/korean-course?l=${row.slug}`, target: '_blank', rel: 'noopener' }, t('krSee')) : null,
      row.status === 'published' ? button('krArchive', () => archive(row.id)) : button('krPublish', () => publish(row.id)));
  }
  async function run() {
    if (state.busy) return;
    Object.assign(state, { busy: true, note: null });
    render();
    try {
      const { results } = await admin('/korean/sync', {});
      const failed = results.filter((row) => row.status === 'error');
      state.note = { ok: !failed.length, text: [t('krSynced', { n: results.length - failed.length, m: results.length }), ...failed.map((row) => `${row.id}: ${why(row.error)}`)].join(' ') };
    } catch (error) { state.note = { ok: false, text: [why(error.message), ...(error.data?.bad ?? []).map((row) => `${row.id}: ${why(row.error)}`)].join(' ') }; }
    live(state.note.text);
    state.busy = false;
    await load();
  }
  const STATUS = { active: ' on', refunded: ' bad', expired: '', pending: ' warn' };
  function view() {
    const { data, note } = state;
    const drafts = data?.lessons.filter((row) => row.status === 'draft').length ?? 0;
    const head = [el('h2', {}, t('krTitle')), el('p', { class: 'lead' }, t('krAdminLead')),
      el('div', { class: 'result' }, el('button', { type: 'button', class: 'btn', disabled: state.busy, onclick: run }, t('krSync')), el('button', { type: 'button', class: 'btn plain', disabled: state.busy || !drafts, onclick: publishAll }, t('krPublishAll', { n: drafts })), el('a', { class: 'link', href: '/korean-course', target: '_blank', rel: 'noopener' }, t('krOpenPage'))),
      el('div', { class: 'code-note' }, note ? el('p', { class: `notice${note.ok ? '' : ' warn'}`, role: 'status' }, note.text) : null)];
    if (!data) return [...head, blank(state.failed ? 'loadFail' : 'loading')];
    return [...head,
      data.lessons.length ? table([t('krLesson'), t('fTopic'), t('codeValueCol'), t('colStatus'), 'Polar', 'Polar ID', 'DRM', t('krSold'), t('colAction')], data.lessons.map((row) => [el('span', { class: 'path', title: row.title }, `${row.id} · ${row.title}`), row.topic || '–', `${money(row.price, 'VND')} / ${hours(row.hours)}`,
        t(`kr_${row.status}`), row.sync === 'pending' ? t('state_never') : el('span', { title: row.error ? why(row.error) : '' }, dot(row.sync === 'synced' ? 'ok' : 'error')), el('span', { title: row.product ?? '' }, row.product ? `${row.product.slice(0, 8)}…` : '–'), t(row.drm ? 'on' : 'off'), row.sold, actions(row)])) : blank('krNoLessons'),
      el('h2', {}, t('krRentals')),
      data.rentals.length ? table([t('krLesson'), t('account2'), 'Email', t('rqOrderCol'), t('colStatus'), t('krStarted'), t('codeExpiry')], data.rentals.map((row) => [row.lesson, row.account.toUpperCase(), row.email || '–', row.order ?? '–',
        el('span', { class: 'tag' }, el('i', { class: `dot${STATUS[row.status]}` }), t(`kr_${row.status}`)), row.startedAt ? clock(row.startedAt) : '–', row.expiresAt ? clock(row.expiresAt) : '–'])) : blank('krNoRentals')];
  }
  return { load, view };
};
