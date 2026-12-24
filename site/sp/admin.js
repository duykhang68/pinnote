/* Trang quản trị: duyệt prompt đã khử dữ liệu và sửa luật che. API chỉ mở cho phiên sp_admin_session. */
(() => {
  const { t, el, api, hours, money, clock, navButton } = window.SP;
  /** Hết phiên giữa chừng thì tải lại: server sẽ hiện màn đăng nhập. */
  const admin = (path, body) => api(path, body, '/super-prompt-admin/api').catch((error) => {
    if (error.status === 401) location.reload();
    throw error;
  });
  const $ = (id) => document.getElementById(id);
  const VIEWS = { draft: 'draft', review: 'review_required', approved: 'approved', blocked: 'blocked', rules: null, plans: null, stats: null };
  const SOURCES = ['ios', 'all_code'];
  const PAGE = 100;
  const state = {
    view: 'review', source: null, topic: null, query: '', shown: PAGE, prompts: null, topics: [], info: null,
    rows: null, error: null, open: null, message: null, busy: false, syncing: false, syncNote: null,
  };
  let turn = 0;

  const empty = (text) => el('p', { class: 'empty' }, text);
  const riskTag = (risk) => el('span', { class: 'tag' }, el('i', { class: `dot${{ low: ' on', medium: ' warn', high: ' bad' }[risk] || ''}` }), t(`risk_${risk}`));
  const reasons = (flags) => flags.map((flag) => t(`flag_${flag}`)).join('; ');

  function item(title, sub, tag, current, onclick) {
    return el(onclick ? 'button' : 'div', { class: 'item', type: onclick && 'button', 'aria-current': onclick && String(current), onclick: onclick || undefined },
      el('b', {}, title), el('span', { class: 'sum' }, sub), tag);
  }

  const topicName = (id) => state.topics.find((topic) => topic.id === id)?.[document.documentElement.lang === 'vi' ? 'vi' : 'en'] ?? id;
  /** Bỏ dấu và chữ hoa để gõ "dong bo" vẫn ra "Đồng bộ". */
  const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();
  /** Ở mục không phải prompt thì đếm danh sách cần xem, vì bấm chủ đề sẽ mở danh sách đó. */
  const inView = () => (state.prompts || []).filter((prompt) => prompt.status === (VIEWS[state.view] || VIEWS.review));
  function matches() {
    const words = plain(state.query).split(/\s+/).filter(Boolean);
    return inView().filter((prompt) => (!state.source || prompt.source === state.source) && (!state.topic || prompt.topic === state.topic)
      && words.every((word) => plain(`${prompt.title} ${prompt.tag} ${topicName(prompt.topic)} ${t(`source_${prompt.source}`)}`).includes(word)));
  }

  /** Nạp dữ liệu cho mục đang mở. Danh mục prompt nạp một lần, lọc và đếm ngay trên trang. */
  async function load() {
    const mine = ++turn;
    const { view } = state;
    state.rows = null;
    state.error = null;
    renderList();
    try {
      let rows = [];
      if (view === 'plans') rows = (await api('/catalog')).plans;
      else if (view === 'rules') rows = (await admin('/rules')).rules;
      else if (view === 'stats') { await loadInfo(); rows = [state.info]; if (mine === turn && !state.open) renderNote(); }
      if (mine !== turn) return;
      state.rows = rows;
    } catch {
      if (mine !== turn) return;
      state.error = 'loadFail';
    }
    renderList();
  }
  async function loadInfo() {
    state.info = await admin('/overview');
    state.topics = state.info.topics;
    renderSync();
  }
  async function refresh() {
    try {
      const [{ prompts }] = await Promise.all([admin('/prompts'), loadInfo()]);
      state.prompts = prompts;
      state.failed = false;
    } catch { state.failed = true; }
    render();
  }

  function listRows() {
    if (state.error) return [empty(t(state.error))];
    if (!state.rows) return [empty(t(state.view === 'plans' ? 'plansDown' : 'loading'))];
    const { view, rows } = state;
    if (view === 'plans') return [...rows.map((plan) => item(plan.name, `${hours(plan.hours)} · ${money(plan.amount, plan.currency)}`)), empty(t('planHelp'))];
    if (view === 'stats') {
      const [data] = rows;
      return [item(t('rentals'), String(data.activeRentals)),
        ...data.sources.map((source) => item(t(`source_${source.key}`), source.syncedAt ? t('syncLine', { t: clock(source.syncedAt), i: source.inserted, u: source.updated, s: source.skipped }) : t('syncNever')))];
    }
    if (view === 'rules') {
      return [el('button', { type: 'button', class: 'more', onclick: () => openRule(null) }, t('newRule')),
        ...rows.map((rule) => (rule.kind === 'builtin' ? item(rule.note, rule.placeholder, el('span', { class: 'tag' }, t('builtin')))
          : item(rule.pattern, rule.placeholder, rule.enabled ? null : el('span', { class: 'tag' }, t('off')), state.open?.rule?.id === rule.id, () => openRule(rule))))];
    }
    if (state.failed) return [empty(t('loadFail'))];
    if (!state.prompts) return [empty(t('loading'))];
    const found = matches();
    if (!found.length) return [empty(t(inView().length ? 'noMatch' : 'noPrompts'))];
    return [view === 'draft' ? el('button', { type: 'button', class: 'more', disabled: state.busy, onclick: () => approveLow(found.map((prompt) => prompt.id)) }, t('approveLow', { n: found.length })) : null,
      ...found.slice(0, state.shown).map((prompt) => item(prompt.title, prompt.flags.length ? reasons(prompt.flags) : prompt.summary, badges(prompt), state.open?.prompt?.id === prompt.id, () => openPrompt(prompt.id))),
      found.length <= state.shown ? null : el('button', { type: 'button', class: 'more', onclick: () => { state.shown += PAGE; renderList(); } }, t('loadMore'))].filter(Boolean);
  }
  const badges = (prompt) => el('span', { class: 'tags' }, riskTag(prompt.risk), el('span', { class: 'badge' }, topicName(prompt.topic)),
    prompt.tag ? el('span', { class: 'from' }, prompt.tag) : null);
  function renderList() {
    $('listTitle').textContent = t(state.view);
    $('filter').classList.toggle('off', !VIEWS[state.view]);
    $('list').replaceChildren(...listRows());
  }
  /** Đếm theo nguồn và chủ đề trong trạng thái đang mở: Map nguồn → Map chủ đề → số bản. */
  function tally() {
    const groups = new Map(SOURCES.map((source) => [source, new Map()]));
    for (const { source, topic } of inView()) groups.get(source)?.set(topic, (groups.get(source).get(topic) || 0) + 1);
    return groups;
  }
  const sum = (group) => [...group.values()].reduce((total, n) => total + n, 0);
  const topicsIn = (group) => state.topics.filter((topic) => group.has(topic.id) || topic.id === state.topic);

  function renderNav() {
    const counts = {};
    for (const { status } of state.prompts || []) counts[status] = (counts[status] || 0) + 1;
    $('nav').replaceChildren(...Object.entries(VIEWS).map(([view, status]) => navButton(t(view), status && state.prompts ? counts[status] || 0 : null, view === state.view, () => go(view))));
    renderTopics();
  }
  function renderTopics() {
    const closed = new Set([...$('topics').querySelectorAll('details:not([open])')].map((node) => node.dataset.source));
    const groups = tally();
    const fold = (source, count, rows) => el('details', { 'data-source': source, open: !closed.has(source) },
      el('summary', {}, el('span', {}, t(`source_${source}`)), el('span', { class: 'count' }, count)), el('ul', { class: 'nav' }, ...rows));
    const dashboard = (state.info?.metrics || []).filter((metric) => metric.grp === 'count' && metric.key !== 'total');
    $('topics').replaceChildren(...(state.prompts && state.topics.length ? [
      ...SOURCES.map((source) => {
        const group = groups.get(source);
        return fold(source, String(sum(group)), [navButton(t('everyTopic'), sum(group), state.source === source && !state.topic, () => pick(source, null)),
          ...topicsIn(group).filter((topic) => group.has(topic.id) || state.source === source)
            .map((topic) => navButton(topicName(topic.id), group.get(topic.id) || 0, state.source === source && state.topic === topic.id, () => pick(source, topic.id)))]);
      }),
      fold('smart_dashboard', String(dashboard.reduce((total, metric) => total + metric.value, 0)),
        dashboard.map((metric) => navButton(topicName(metric.key), metric.value, false, () => pick('all_code', metric.key)))),
    ] : []));
    const option = (value, label) => el('option', { value, selected: value === `${state.source || ''}|${state.topic || ''}` }, label);
    $('topicPick').replaceChildren(option('|', t('everyTopic')), ...SOURCES.map((source) => el('optgroup', { label: t(`source_${source}`) },
      option(`${source}|`, `${t(`source_${source}`)} (${sum(groups.get(source))})`),
      ...topicsIn(groups.get(source)).map((topic) => option(`${source}|${topic.id}`, `${topicName(topic.id)} (${groups.get(source).get(topic.id) || 0})`)))));
  }
  /** Bấm lại mục đang chọn thì bỏ lọc. Đang ở mục không phải prompt thì về danh sách cần xem. */
  function pick(source, topic) {
    const same = state.source === source && state.topic === topic;
    state.source = same ? null : source;
    state.topic = same ? null : topic;
    go(VIEWS[state.view] ? state.view : 'review');
  }
  function go(view) {
    state.view = view;
    state.open = null;
    state.message = null;
    state.shown = PAGE;
    $('app').dataset.view = view === 'stats' ? 'note' : 'list';
    $('list').scrollTop = 0;
    renderNav();
    renderNote();
    void load();
  }

  const reason = (source) => (source.error ? t(`err_${source.error}`) : t('syncPartial', { n: source.pending }));
  const broken = () => (state.info?.sources || []).filter((source) => source.status === 'error' || source.status === 'partial');
  function renderSync() {
    const { info } = state;
    const sheets = (info?.sources || []).filter((source) => source.syncedAt);
    const add = (name) => (info?.sources || []).filter((source) => source.kind === 'prompts').reduce((total, source) => total + source[name], 0);
    $('syncText').textContent = !info ? '' : !sheets.length ? t('syncNever')
      : t('syncLine', { t: clock(Math.max(...sheets.map((source) => source.syncedAt))), i: add('inserted'), u: add('updated'), s: add('skipped') });
    const alert = state.syncing ? '' : state.syncNote ? t(state.syncNote) : broken().map((source) => `${t(`source_${source.key}`)}: ${reason(source)}`).join(' · ')
      || (info && !info.syncReady ? t('err_missing_secret') : '');
    $('syncAlert').textContent = alert;
    $('syncAlert').title = alert;
    $('syncAlert').hidden = !alert;
    $('syncNow').textContent = t(state.syncing ? 'syncing' : 'syncNow');
    $('syncNow').disabled = state.syncing || !info?.syncReady;
    $('syncRetry').hidden = state.syncing || !broken().length;
  }
  /** Tự đồng bộ khi trang đang mở và lần trước đã quá 5 phút. */
  function autoSync() {
    const newest = Math.max(0, ...(state.info?.sources || []).map((source) => source.syncedAt || 0));
    if (state.info?.syncReady && !document.hidden && !state.busy && !state.open && !broken().length && Date.now() / 1000 - newest > 300) void syncNow();
  }
  /** sources bỏ trống là cả ba nguồn. Lỗi của từng nguồn lấy từ trạng thái server vừa ghi. */
  async function syncNow(sources) {
    if (state.syncing) return;
    state.syncing = true;
    state.syncNote = null;
    renderSync();
    try {
      const { results } = await admin('/sync', sources ? { sources } : {});
      if (results.every((result) => result.status === 'busy')) state.syncNote = 'syncBusy';
    } catch { state.syncNote = 'syncFail'; }
    state.syncing = false;
    await refresh();
  }
  async function resetSync(source) {
    state.syncNote = null;
    try { await admin('/sync/reset', { sources: [source] }); } catch { state.syncNote = 'saveFail'; }
    await refresh();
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

  /** Chủ đề, nguồn và rủi ro để người duyệt xem trước khi đăng. */
  const facts = (prompt) => [['publicTopic', topicName(prompt.publicTopic)], ['topics', topicName(prompt.topic)], ['source', t(`source_${prompt.source}`)],
    ['sheetTag', prompt.tag || t('none')], ['riskLevel', t(`risk_${prompt.risk}`)]].flatMap(([label, value]) => [el('dt', {}, t(label)), el('dd', {}, value)]);

  /** Smart Dashboard: số tổng hợp từ D1 và tab thống kê. Không có tên dự án, địa chỉ hay mã Sheet. */
  function dashboard() {
    const { info, prompts } = state;
    if (state.failed) return [el('p', { class: 'lead' }, t('loadFail'))];
    if (!info || !prompts) return [el('p', { class: 'lead' }, t('loading'))];
    const all = prompts.length;
    const by = (test) => prompts.filter(test).length;
    const percent = (n, total) => (total ? new Intl.NumberFormat(document.documentElement.lang, { style: 'percent', maximumFractionDigits: 1 }).format(n / total) : '0%');
    const waiting = (prompt) => prompt.status === 'draft' || prompt.status === 'review_required';
    const figure = (label, value, note) => el('div', { class: 'figure' }, el('span', {}, label), el('b', {}, String(value)), el('small', {}, note));
    const table = (head, rows) => el('div', { class: 'table' }, el('table', {}, el('thead', {}, el('tr', {}, ...head.map((name) => el('th', {}, name)))),
      el('tbody', {}, ...rows.map((row) => el('tr', {}, ...row.map((value) => el('td', {}, typeof value === 'number' ? new Intl.NumberFormat(document.documentElement.lang).format(value) : value)))))));
    const bar = (n, total) => el('span', { class: 'share' }, el('meter', { min: 0, max: total || 1, value: n, 'aria-hidden': 'true' }), percent(n, total));
    const metric = (group, key) => info.metrics.find((row) => row.grp === group && row.key === key)?.value;
    const sheets = info.sources.filter((source) => source.kind === 'prompts');
    const [read, failed] = ['total', 'failed'].map((name) => sheets.reduce((total, source) => total + source[name], 0));
    const groups = info.metrics.filter((row) => row.grp === 'count' && row.key !== 'total');
    return [
      el('h2', {}, t('dashSources')),
      el('div', { class: 'figures' }, figure(t('total'), all, '100%'), ...SOURCES.map((source) => { const n = by((prompt) => prompt.source === source); return figure(t(`source_${source}`), n, percent(n, all)); })),
      el('h2', {}, t('dashStatus')),
      el('div', { class: 'figures' }, ...['draft', 'review', 'approved', 'blocked'].map((view) => { const n = by((prompt) => prompt.status === VIEWS[view]); return figure(t(view), n, percent(n, all)); })),
      el('h2', {}, t('dashMasking')),
      el('div', { class: 'figures' }, figure(t('dashPassed'), percent(read - failed, read), `${read - failed} / ${read}`), figure(t('dashMasked'), percent(info.masked, all), `${info.masked} / ${all}`)),
      el('h2', {}, t('dashTopics')),
      table([t('fTopic'), t('total'), t('colShare'), t('approved'), t('colWaiting'), t('blocked')], state.topics.map((topic) => [topic, prompts.filter((prompt) => prompt.topic === topic.id)])
        .filter(([, rows]) => rows.length).sort((a, b) => b[1].length - a[1].length)
        .map(([topic, rows]) => [topicName(topic.id), rows.length, bar(rows.length, all), rows.filter((prompt) => prompt.status === 'approved').length, rows.filter(waiting).length, rows.filter((prompt) => prompt.status === 'blocked').length])),
      el('h2', {}, t('dashSheet')),
      el('div', { class: 'figures' }, figure(t('sheetTotal'), metric('summary', 'total') ?? '–', t('source_all_code')), figure(t('sheetApplied'), metric('summary', 'applied_percent') ?? '–', t('source_all_code'))),
      table([t('fTopic'), t('total'), t('colShare'), t('colApplied'), t('colReady')], groups.map(({ key, value }) => [topicName(key), value, `${metric('share_percent', key) ?? 0}%`, metric('applied', key) ?? 0, metric('ready', key) ?? 0])),
      el('h2', {}, t('dashSync')),
      table([t('source'), t('colStatus'), t('colTime'), t('colNew'), t('colUpdated'), t('colSkipped'), t('colWaiting'), t('colAction')], info.sources.map((source) => [t(`source_${source.key}`),
        el('span', { class: 'tag', title: broken().includes(source) && reason(source) }, el('i', { class: `dot${{ ok: ' on', error: ' bad', partial: ' warn' }[source.status] || ''}` }), t(`state_${source.status}`)),
        source.syncedAt ? clock(source.syncedAt) : t('syncNever'),
        source.inserted, source.updated, source.skipped, source.kind === 'prompts' ? by((prompt) => prompt.source === source.key && waiting(prompt)) : '–',
        el('span', { class: 'acts' }, el('button', { type: 'button', class: 'link', disabled: state.syncing || !info.syncReady, onclick: () => syncNow([source.key]) }, t('syncOne')),
          broken().includes(source) ? el('button', { type: 'button', class: 'link', onclick: () => resetSync(source.key) }, t('syncReset')) : null)])),
      el('h2', {}, t('dashTrend')),
      table([t('colTime'), t('total'), t('colChange')], info.trend.map((row, index) => { const change = index + 1 < info.trend.length ? row.total - info.trend[index + 1].total : 0; return [clock(row.at), row.total, change > 0 ? `+${change}` : String(change)]; })),
    ];
  }

  function button(node, label, onclick) {
    node.hidden = !label;
    if (label) { node.textContent = t(label); node.onclick = onclick; node.disabled = state.busy; }
  }
  function renderNote() {
    const { prompt, rule } = state.open || {};
    const board = !state.open && state.view === 'stats';
    $('draft').hidden = Boolean(state.open) || board;
    $('detail').hidden = !state.open && !board;
    $('detail').classList.toggle('board', board);
    if (board) {
      button($('first'), null);
      button($('second'), null);
      $('barTitle').textContent = t('stats');
      $('detail').replaceChildren(...dashboard());
      return;
    }
    $('barTitle').textContent = prompt ? t(`risk_${prompt.risk}`) : t(rule ? 'rules' : 'newPrompt');
    const note = state.message && el('p', { class: `notice${state.message.ok ? '' : ' warn'}`, role: 'status' }, state.message.text || t(state.message));
    if (prompt) {
      button($('first'), prompt.status === 'approved' ? 'hold' : 'approve', () => review(prompt.status === 'approved' ? 'hold' : 'approve'));
      button($('second'), prompt.status === 'blocked' ? null : 'block', () => review('block'));
      $('detail').replaceChildren(...[note, el('h1', {}, prompt.title), el('p', { class: 'lead' }, prompt.summary),
        prompt.flags.length ? el('p', { class: 'notice warn' }, reasons(prompt.flags)) : null,
        el('dl', { class: 'facts' }, ...facts(prompt)),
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
    await Promise.all([load(), refresh()]);
  });
  const approveLow = (ids) => act(async () => {
    const { approved } = await admin('/prompts/approve-low', { ids });
    $('live').textContent = t('approvedLow', { n: approved });
    await Promise.all([load(), refresh()]);
  });
  const saveRule = () => {
    const rule = { ...state.open.rule, pattern: $('rPattern').value, mode: $('rMode').value, placeholder: $('rPlaceholder').value.trim(), enabled: $('rEnabled').checked };
    state.open = { rule };
    return act(async () => {
      const { id, held } = await admin('/rules', { id: rule.id, pattern: rule.pattern, mode: rule.mode, placeholder: rule.placeholder, enabled: rule.enabled });
      rule.id = id;
      state.message = { ok: true, text: t('ruleSaved', { n: held }) };
      await Promise.all([load(), refresh()]);
    });
  };

  function preview() {
    $('pvTitle').textContent = $('fTitle').value.trim() || t('untitled');
    $('pvSummary').textContent = $('fSummary').value.trim();
    $('pvBody').textContent = $('fPreview').value.trim() || t('lockedNote');
  }
  function render() { renderSync(); renderNav(); renderList(); renderNote(); }

  $('editor').addEventListener('input', preview);
  $('editor').addEventListener('submit', (event) => event.preventDefault());
  $('search').addEventListener('input', () => { state.query = $('search').value; state.shown = PAGE; $('list').scrollTop = 0; renderList(); });
  $('topicPick').onchange = () => { [state.source, state.topic] = $('topicPick').value.split('|').map((value) => value || null); go(state.view); };
  $('syncNow').onclick = () => syncNow();
  $('syncRetry').onclick = () => syncNow(broken().map((source) => source.key));
  $('compose').onclick = () => { if (state.view === 'stats') go('review'); state.open = null; showNote(); $('fTitle').focus(); };
  $('back').onclick = () => { $('app').dataset.view = 'list'; };
  $('signOut').onclick = async () => {
    try { await api('/logout', {}, '/super-prompt-admin/auth'); location.reload(); } catch { $('live').textContent = t('saveFail'); }
  };
  $('lang').onclick = () => { window.SP.toggle(); $('search').placeholder = t('search'); render(); };
  window.SP.apply();
  $('search').placeholder = t('search');
  render();
  void load();
  void refresh().then(autoSync);
  setInterval(autoSync, 60_000);
})();
