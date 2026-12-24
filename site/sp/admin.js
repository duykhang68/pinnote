/* Trang quản trị: duyệt prompt đã khử dữ liệu và sửa luật che. API chỉ mở cho phiên sp_admin_session. */
(() => {
  const { t, el, api, hours, money, clock, navButton } = window.SP;
  /** Hết phiên giữa chừng thì tải lại: server sẽ hiện màn đăng nhập. */
  const admin = (path, body) => api(path, body, '/super-prompt-admin/api').catch((error) => {
    if (error.status === 401) location.reload();
    throw error;
  });
  const $ = (id) => document.getElementById(id);
  const VIEWS = { review: 'review_required', approved: 'approved', blocked: 'blocked', rules: null, plans: null, stats: null };
  const state = { view: 'review', rows: null, next: null, error: null, counts: {}, open: null, message: null, busy: false };
  let turn = 0;

  const empty = (text) => el('p', { class: 'empty' }, text);
  const riskTag = (risk) => el('span', { class: 'tag' }, el('i', { class: `dot${{ low: ' on', medium: ' warn', high: ' bad' }[risk] || ''}` }), t(`risk_${risk}`));
  const reasons = (flags) => flags.map((flag) => t(`flag_${flag}`)).join('; ');

  function item(title, sub, tag, current, onclick) {
    return el(onclick ? 'button' : 'div', { class: 'item', type: onclick && 'button', 'aria-current': onclick && String(current), onclick: onclick || undefined },
      el('b', {}, title), el('span', { class: 'sum' }, sub), tag);
  }

  async function load(more = false) {
    const mine = ++turn;
    const { view } = state;
    if (!more) { state.rows = null; state.next = null; }
    state.error = null;
    renderList();
    try {
      let rows;
      let next = null;
      if (view === 'plans') rows = (await api('/catalog')).plans;
      else if (view === 'rules') rows = (await admin('/rules')).rules;
      else if (view === 'stats') rows = [await admin('/overview')];
      else {
        const data = await admin(`/prompts?status=${VIEWS[view]}&offset=${more ? state.next : 0}`);
        rows = more ? [...state.rows, ...data.prompts] : data.prompts;
        next = data.next;
      }
      if (mine !== turn) return;
      state.rows = rows;
      state.next = next;
    } catch {
      if (mine !== turn) return;
      state.error = 'loadFail';
    }
    renderList();
  }

  async function loadCounts() {
    try {
      const { counts } = await admin('/overview');
      state.counts = {};
      for (const row of counts) state.counts[row.status] = (state.counts[row.status] || 0) + row.n;
    } catch { state.counts = {}; }
    renderNav();
  }

  function listRows() {
    if (state.error) return [empty(t(state.error))];
    if (!state.rows) return [empty(t(state.view === 'plans' ? 'plansDown' : 'loading'))];
    const { view, rows } = state;
    if (view === 'plans') return [...rows.map((plan) => item(plan.name, `${hours(plan.hours)} · ${money(plan.amount, plan.currency)}`)), empty(t('planHelp'))];
    if (view === 'stats') {
      const [data] = rows;
      return [item(t('rentals'), String(data.activeRentals)),
        ...data.sources.map((source) => item(source.label, t('lastSync', { n: source.total, t: clock(source.syncedAt) }))),
        ...data.metrics.filter((metric) => metric.grp === 'summary').map((metric) => item(metric.key, String(metric.value)))];
    }
    if (view === 'rules') {
      return [el('button', { type: 'button', class: 'more', onclick: () => openRule(null) }, t('newRule')),
        ...rows.map((rule) => (rule.kind === 'builtin' ? item(rule.note, rule.placeholder, el('span', { class: 'tag' }, t('builtin')))
          : item(rule.pattern, rule.placeholder, rule.enabled ? null : el('span', { class: 'tag' }, t('off')), state.open?.rule?.id === rule.id, () => openRule(rule))))];
    }
    if (!rows.length) return [empty(t('noPrompts'))];
    return [view === 'review' ? el('button', { type: 'button', class: 'more', disabled: state.busy, onclick: approveLow }, t('approveLow')) : null,
      ...rows.map((prompt) => item(prompt.title, prompt.flags.length ? reasons(prompt.flags) : prompt.summary, riskTag(prompt.risk), state.open?.prompt?.id === prompt.id, () => openPrompt(prompt.id))),
      state.next === null ? null : el('button', { type: 'button', class: 'more', onclick: () => load(true) }, t('loadMore'))].filter(Boolean);
  }
  function renderList() {
    $('listTitle').textContent = t(state.view);
    $('list').replaceChildren(...listRows());
  }
  function renderNav() {
    $('nav').replaceChildren(...Object.entries(VIEWS).map(([view, status]) => navButton(t(view), status ? state.counts[status] ?? null : null, view === state.view, () => go(view))));
  }
  function go(view) {
    state.view = view;
    state.open = null;
    state.message = null;
    $('app').dataset.view = 'list';
    renderNav();
    renderNote();
    void load();
  }

  async function openPrompt(id) {
    state.message = null;
    try { state.open = { prompt: (await admin(`/prompts/${encodeURIComponent(id)}`)).prompt }; } catch { state.open = null; state.message = 'loadFail'; }
    showNote();
  }
  function openRule(rule) {
    state.message = null;
    state.open = { rule: rule || { id: undefined, pattern: '', mode: 'loose', placeholder: '<YOUR_PROJECT>', enabled: 1 } };
    showNote();
  }
  function showNote() {
    $('app').dataset.view = 'note';
    $('noteScroll').scrollTop = 0;
    renderNote();
    renderList();
  }

  function button(node, label, onclick) {
    node.hidden = !label;
    if (label) { node.textContent = t(label); node.onclick = onclick; node.disabled = state.busy; }
  }
  function renderNote() {
    const { prompt, rule } = state.open || {};
    $('draft').hidden = Boolean(state.open);
    $('detail').hidden = !state.open;
    $('barTitle').textContent = prompt ? t(`risk_${prompt.risk}`) : t(rule ? 'rules' : 'newPrompt');
    const note = state.message && el('p', { class: `notice${state.message.ok ? '' : ' warn'}`, role: 'status' }, state.message.text || t(state.message));
    if (prompt) {
      button($('first'), prompt.status === 'approved' ? 'hold' : 'approve', () => review(prompt.status === 'approved' ? 'hold' : 'approve'));
      button($('second'), prompt.status === 'blocked' ? null : 'block', () => review('block'));
      $('detail').replaceChildren(...[note, el('h1', {}, prompt.title), el('p', { class: 'lead' }, prompt.summary),
        prompt.flags.length ? el('p', { class: 'notice warn' }, reasons(prompt.flags)) : null,
        el('h2', {}, t('masked')), el('p', { class: 'lead' }, prompt.placeholders.map(({ name, count }) => `${name} × ${count}`).join(', ') || '0'),
        el('h2', {}, t('preview')), el('pre', { class: 'body' }, prompt.preview),
        el('h2', {}, t('fullText')), el('pre', { class: 'body' }, prompt.body)].filter(Boolean));
      return;
    }
    button($('second'), null);
    button($('first'), rule ? 'save' : null, saveRule);
    if (!rule) { preview(); return; }
    const option = (value, label) => el('option', { value, selected: rule.mode === value }, t(label));
    $('detail').replaceChildren(...[note,
      el('label', { class: 'field' }, el('span', {}, t('rPattern')), el('input', { id: 'rPattern', maxlength: 80, value: rule.pattern })),
      el('label', { class: 'field' }, el('span', {}, t('rMode')), el('select', { id: 'rMode' }, option('loose', 'rLoose'), option('word', 'rWord'))),
      el('label', { class: 'field' }, el('span', {}, t('rPlaceholder')), el('input', { id: 'rPlaceholder', maxlength: 40, value: rule.placeholder })),
      el('label', { class: 'check' }, el('input', { id: 'rEnabled', type: 'checkbox', checked: Boolean(rule.enabled) }), t('rEnabled'))].filter(Boolean));
  }

  async function act(run) {
    if (state.busy) return;
    state.busy = true;
    renderNote();
    try { await run(); } catch (error) {
      state.message = error.message === 'LEAK_FOUND' ? 'leakFound' : error.message === 'BAD_RULE' ? 'ruleBad' : 'saveFail';
    }
    state.busy = false;
    renderNote();
    renderList();
  }
  const review = (action) => act(async () => {
    await admin(`/prompts/${encodeURIComponent(state.open.prompt.id)}/review`, { action });
    state.open = null;
    state.message = null;
    $('app').dataset.view = 'list';
    await Promise.all([load(), loadCounts()]);
  });
  const approveLow = () => act(async () => {
    const { approved } = await admin('/prompts/approve-low', {});
    $('live').textContent = t('approvedLow', { n: approved });
    await Promise.all([load(), loadCounts()]);
  });
  const saveRule = () => {
    const rule = { ...state.open.rule, pattern: $('rPattern').value, mode: $('rMode').value, placeholder: $('rPlaceholder').value.trim(), enabled: $('rEnabled').checked };
    state.open = { rule };
    return act(async () => {
      const { id, held } = await admin('/rules', { id: rule.id, pattern: rule.pattern, mode: rule.mode, placeholder: rule.placeholder, enabled: rule.enabled });
      rule.id = id;
      state.message = { ok: true, text: t('ruleSaved', { n: held }) };
      await Promise.all([load(), loadCounts()]);
    });
  };

  function preview() {
    $('pvTitle').textContent = $('fTitle').value.trim() || t('untitled');
    $('pvSummary').textContent = $('fSummary').value.trim();
    $('pvBody').textContent = $('fPreview').value.trim() || t('lockedNote');
  }
  function render() { renderNav(); renderList(); renderNote(); }

  $('editor').addEventListener('input', preview);
  $('editor').addEventListener('submit', (event) => event.preventDefault());
  $('compose').onclick = () => { state.open = null; showNote(); $('fTitle').focus(); };
  $('back').onclick = () => { $('app').dataset.view = 'list'; };
  $('signOut').onclick = async () => {
    try { await api('/logout', {}, '/super-prompt-admin/auth'); location.reload(); } catch { $('live').textContent = t('saveFail'); }
  };
  $('lang').onclick = () => { window.SP.toggle(); render(); };
  window.SP.apply();
  render();
  void load();
  void loadCounts();
})();
