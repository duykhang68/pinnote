/* Trang quản trị: lưới thẻ prompt, ngăn kéo duyệt, Smart Dashboard, luật che. API chỉ mở cho phiên sp_admin_session. */
(() => {
  const { t, el, plain, hours, money, clock, admin, number, table, figure, syncBar } = window.SP;
  const $ = (id) => document.getElementById(id);
  const STATUS = { draft: 'draft', review: 'review_required', approved: 'approved', blocked: 'blocked' };
  const VIEWS = ['prompts', 'stats', 'rules', 'plans', 'access', 'usage', 'codes', 'refunds', 'korean'];
  const SOURCES = ['ios', 'all_code'];
  /** Chưa chọn chủ đề thì mỗi nhóm chỉ hiện vài thẻ, để thấy được mọi chủ đề trên một trang. */
  const PER_GROUP = 6;
  const PAGE = 60;
  const params = new URLSearchParams(location.search);
  const pickOne = (name, allowed, fallback) => (allowed.includes(params.get(name)) ? params.get(name) : fallback);
  const state = {
    view: pickOne('view', VIEWS, 'prompts'), status: pickOne('status', Object.keys(STATUS), 'review'), source: pickOne('source', SOURCES, null),
    topic: params.get('topic'), query: params.get('q') || '', shown: PAGE, prompts: null, info: null, failed: false, rows: null, rowsFailed: false, busy: false,
    // Ngăn kéo: { kind: 'prompt' | 'rule' | 'draft', ... }
    open: null, message: null,
  };
  let turn = 0;

  // --- Dữ liệu và lọc ---
  const topics = () => state.info?.topics || [];
  const topicName = (id) => topics().find((topic) => topic.id === id)?.[document.documentElement.lang === 'vi' ? 'vi' : 'en'] ?? id;
  const inStatus = () => (state.prompts || []).filter((prompt) => prompt.status === STATUS[state.status]);
  function matches() {
    const words = plain(state.query).split(/\s+/).filter(Boolean);
    return inStatus().filter((prompt) => (!state.source || prompt.source === state.source) && (!state.topic || prompt.topic === state.topic)
      && words.every((word) => plain(`${prompt.title} ${prompt.tag} ${topicName(prompt.topic)} ${t(`source_${prompt.source}`)}`).includes(word)));
  }
  const waiting = (prompt) => prompt.status === 'draft' || prompt.status === 'review_required';
  const percent = (n, total) => (total ? new Intl.NumberFormat(document.documentElement.lang, { style: 'percent', maximumFractionDigits: 1 }).format(n / total) : '0%');
  const reasons = (flags) => flags.map((flag) => t(`flag_${flag}`)).join('; ');

  /** Giữ bộ lọc trên địa chỉ trang, để tải lại hoặc quay về vẫn đúng chỗ. */
  function remember() {
    const next = new URLSearchParams();
    if (state.view !== 'prompts') next.set('view', state.view);
    else for (const [name, value, plainValue] of [['status', state.status, 'review'], ['source', state.source], ['topic', state.topic], ['q', state.query]]) if (value && value !== plainValue) next.set(name, value);
    history.replaceState(null, '', `${location.pathname}${next.size ? `?${next}` : ''}`);
  }

  async function refresh() {
    try {
      const [{ prompts }, info] = await Promise.all([admin('/prompts'), admin('/overview')]);
      Object.assign(state, { prompts, info, failed: false });
      bar.show(info);
    } catch { state.failed = true; }
    render();
  }
  async function loadRows() {
    const mine = ++turn;
    const { view } = state;
    if (panels[view]) { await panels[view].load(); return; }
    if (view !== 'rules' && view !== 'plans') return;
    Object.assign(state, { rows: null, rowsFailed: false });
    let next = null;
    try { next = view === 'rules' ? (await admin('/rules')).rules : (await window.SP.api('/catalog')).plans; } catch { /* báo lỗi bên dưới */ }
    if (mine !== turn) return;
    Object.assign(state, { rows: next, rowsFailed: next === null });
    renderMain();
  }

  // --- Thanh lọc ---
  const pressed = (on) => ({ type: 'button', 'aria-pressed': String(on) });
  const count = (n) => el('span', { class: 'count' }, state.prompts ? number(n) : '');
  function filter(change) {
    Object.assign(state, change, { shown: PAGE });
    remember();
    render();
    // Đang cuộn sâu thì đưa kết quả mới về ngay dưới thanh lọc.
    const top = $('main').offsetTop - $('strip').offsetHeight;
    if (scrollY > top) scrollTo(0, top);
  }
  function renderStrip() {
    $('strip').hidden = state.view !== 'prompts';
    if (state.view !== 'prompts') return;
    $('search').placeholder = t('search');
    if ($('search').value !== state.query) $('search').value = state.query;
    $('status').replaceChildren(...Object.entries(STATUS).map(([name, status]) => el('button', { ...pressed(name === state.status), onclick: () => filter({ status: name }) },
      t(name), count((state.prompts || []).filter((prompt) => prompt.status === status).length))));
    const list = inStatus();
    const scoped = list.filter((prompt) => !state.source || prompt.source === state.source);
    const chip = (label, n, on, change) => el('button', { ...pressed(on), onclick: () => filter(change) }, label, count(n));
    const left = $('chips').scrollLeft;
    $('chips').replaceChildren(chip(t('everything'), list.length, !state.source && !state.topic, { source: null, topic: null }),
      ...SOURCES.map((source) => chip(t(`source_${source}`), list.filter((prompt) => prompt.source === source).length, state.source === source && !state.topic, { source, topic: null })),
      el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => go('stats') }, t('source_smart_dashboard')), el('i', { 'aria-hidden': 'true' }),
      ...topics().map((topic) => [topic, scoped.filter((prompt) => prompt.topic === topic.id).length]).filter(([topic, n]) => n || topic.id === state.topic)
        .map(([topic, n]) => chip(topicName(topic.id), n, state.topic === topic.id, { topic: state.topic === topic.id ? null : topic.id })));
    $('chips').scrollLeft = left;
  }

  // --- Lưới ---
  const blank = (key) => el('p', { class: 'blank' }, t(key));
  const riskTag = (risk) => el('span', { class: 'tag' }, el('i', { class: `dot${{ low: ' on', medium: ' warn', high: ' bad' }[risk] || ''}` }), t(`risk_${risk}`));

  function kpis() {
    const { prompts, info } = state;
    if (!prompts || !info) return el('div', { class: 'kpis' }, ...['total', 'kpiTopics', 'kpiWaiting', 'dashPassed'].map((key) => figure(t(key), '–', '')));
    const sheets = info.sources.filter((source) => source.kind === 'prompts');
    const [read, failed] = ['total', 'failed'].map((name) => sheets.reduce((total, source) => total + source[name], 0));
    const sizes = new Map();
    for (const { topic } of prompts) sizes.set(topic, (sizes.get(topic) || 0) + 1);
    const [biggest] = [...sizes].sort((a, b) => b[1] - a[1]);
    const wait = prompts.filter(waiting);
    return el('div', { class: 'kpis' },
      figure(t('total'), prompts.length, SOURCES.map((source) => `${t(`source_${source}`)} ${number(prompts.filter((prompt) => prompt.source === source).length)}`).join(' · ')),
      figure(t('kpiTopics'), sizes.size, biggest ? t('kpiBiggest', { t: topicName(biggest[0]), n: number(biggest[1]) }) : ''),
      figure(t('kpiWaiting'), wait.length, t('kpiLeaks', { n: number(wait.filter((prompt) => prompt.risk === 'high').length) })),
      figure(t('dashPassed'), percent(read - failed, read), t('kpiMasked', { n: number(info.masked) })));
  }

  function card(prompt) {
    const quick = (label, onclick, primary) => el('button', { type: 'button', class: primary && 'go', disabled: state.busy, 'aria-label': `${t(label)}: ${prompt.title}`, onclick }, t(label));
    // Chỉ bản rủi ro thấp mới duyệt thẳng từ thẻ; bản khác phải mở ra đọc.
    const direct = prompt.risk === 'low' && prompt.status !== 'approved';
    return el('article', { class: 'card' },
      el('div', { class: 'badges' }, el('span', { class: 'badge' }, topicName(prompt.topic)), el('span', { class: 'from' }, [t(`source_${prompt.source}`), prompt.tag].filter(Boolean).join(' · '))),
      el('h3', {}, el('button', { type: 'button', class: 'open', title: prompt.title, onclick: () => openPrompt(prompt.id) }, prompt.title)),
      el('p', { class: 'sum' }, prompt.flags.length ? reasons(prompt.flags) : prompt.summary),
      el('div', { class: 'badges state' }, riskTag(prompt.risk), el('span', {}, t(statusName(prompt.status))), el('span', { class: 'push' }, t('maskedCount', { n: number(prompt.masked) }))),
      el('div', { class: 'quick' }, quick('viewReview', () => openPrompt(prompt.id), !direct), quick('pvButton', () => previewPrompt(prompt.id)),
        direct ? quick('approve', () => quickReview(prompt, 'approve'), true) : null,
        prompt.status === 'approved' ? quick('hold', () => quickReview(prompt, 'hold')) : prompt.status === 'blocked' ? null : quick('block', () => quickReview(prompt, 'block'))));
  }
  const statusName = (status) => Object.keys(STATUS).find((name) => STATUS[name] === status);

  function promptGrid() {
    if (state.failed) return [kpis(), blank('loadFail')];
    if (!state.prompts || !state.info) return [kpis(), blank('loading')];
    const found = matches();
    const filtered = Boolean(state.source || state.topic || state.query);
    const head = el('div', { class: 'result' }, el('p', {}, t('found', { n: number(found.length) })),
      filtered ? el('button', { type: 'button', class: 'link', onclick: () => filter({ source: null, topic: null, query: '' }) }, t('clearFilter')) : null,
      state.status === 'draft' && found.length ? el('button', { type: 'button', class: 'btn push', disabled: state.busy, onclick: () => approveLow(found.map((prompt) => prompt.id)) }, t('approveLow', { n: number(found.length) })) : null);
    if (!found.length) return [kpis(), head, blank(inStatus().length ? 'noMatch' : 'noPrompts')];
    if (state.topic) {
      return [kpis(), head, el('div', { class: 'cards' }, ...found.slice(0, state.shown).map(card)),
        found.length > state.shown ? el('button', { type: 'button', class: 'more', onclick: () => { state.shown += PAGE; renderMain(); } }, t('loadMore')) : null].filter(Boolean);
    }
    return [kpis(), head, ...topics().map((topic) => [topic, found.filter((prompt) => prompt.topic === topic.id)]).filter(([, list]) => list.length).map(([topic, list]) => el('section', {},
      el('div', { class: 'group-head' }, el('h2', {}, topicName(topic.id)), el('span', { class: 'count' }, number(list.length)),
        list.length > PER_GROUP ? el('button', { type: 'button', class: 'link push', onclick: () => filter({ topic: topic.id }) }, t('seeAll', { n: number(list.length) })) : null),
      el('div', { class: 'cards' }, ...list.slice(0, PER_GROUP).map(card))))];
  }

  function ruleGrid() {
    const add = el('div', { class: 'result' }, el('p', {}, t('rulesLead')), el('button', { type: 'button', class: 'btn push', onclick: () => openRule(null) }, t('newRule')));
    if (!state.rows) return [add, blank(state.rowsFailed ? 'loadFail' : 'loading')];
    return [add, el('div', { class: 'cards small' }, ...state.rows.map((rule) => el('article', { class: 'card short' },
      el('h3', {}, rule.kind === 'builtin' ? rule.note : el('button', { type: 'button', class: 'open', onclick: () => openRule(rule) }, rule.pattern)), el('p', { class: 'sum' }, rule.placeholder),
      el('div', { class: 'badges' }, rule.kind === 'builtin' ? t('builtin') : t(rule.enabled ? 'on' : 'off')))))];
  }
  function planGrid() {
    const help = el('div', { class: 'result tall' }, el('p', {}, t('planHelp')));
    if (!state.rows) return [help, blank(state.rowsFailed ? 'plansDown' : 'loading')];
    if (!state.rows.length) return [help, blank('noPlans')];
    return [help, el('div', { class: 'cards small' }, ...state.rows.map((plan) => el('article', { class: 'card short' }, el('h3', {}, plan.name), el('p', { class: 'sum' }, `${hours(plan.hours)} · ${money(plan.amount, plan.currency)}`))))];
  }

  /** Smart Dashboard: số tổng hợp từ D1 và tab thống kê. Không có tên dự án, địa chỉ hay mã Sheet. */
  function dashboard() {
    const { info, prompts } = state;
    if (state.failed) return [blank('loadFail')];
    if (!info || !prompts) return [blank('loading')];
    const all = prompts.length;
    const by = (test) => prompts.filter(test).length;
    const share = (n, total) => el('span', { class: 'share' }, el('meter', { min: 0, max: total || 1, value: n, 'aria-hidden': 'true' }), percent(n, total));
    const metric = (group, key) => info.metrics.find((row) => row.grp === group && row.key === key)?.value;
    const sheets = info.sources.filter((source) => source.kind === 'prompts');
    const [read, failed] = ['total', 'failed'].map((name) => sheets.reduce((total, source) => total + source[name], 0));
    const groups = info.metrics.filter((row) => row.grp === 'count' && row.key !== 'total');
    return [
      el('h2', {}, t('dashSources')),
      el('div', { class: 'figures' }, figure(t('total'), all, '100%'), ...SOURCES.map((source) => { const n = by((prompt) => prompt.source === source); return figure(t(`source_${source}`), n, percent(n, all)); }), figure(t('rentals'), info.activeRentals, '')),
      el('h2', {}, t('dashStatus')),
      el('div', { class: 'figures' }, ...Object.entries(STATUS).map(([name, status]) => { const n = by((prompt) => prompt.status === status); return figure(t(name), n, percent(n, all)); })),
      el('h2', {}, t('dashMasking')),
      el('div', { class: 'figures' }, figure(t('dashPassed'), percent(read - failed, read), `${read - failed} / ${read}`), figure(t('dashMasked'), percent(info.masked, all), `${info.masked} / ${all}`)),
      el('h2', {}, t('dashTopics')),
      table([t('fTopic'), t('total'), t('colShare'), t('approved'), t('colWaiting'), t('blocked')], topics().map((topic) => [topic, prompts.filter((prompt) => prompt.topic === topic.id)])
        .filter(([, rows]) => rows.length).sort((a, b) => b[1].length - a[1].length)
        .map(([topic, rows]) => [topicName(topic.id), rows.length, share(rows.length, all), rows.filter((prompt) => prompt.status === 'approved').length, rows.filter(waiting).length, rows.filter((prompt) => prompt.status === 'blocked').length])),
      el('h2', {}, t('dashSheet')),
      el('div', { class: 'figures' }, figure(t('sheetTotal'), metric('summary', 'total') ?? '–', t('source_all_code')), figure(t('sheetApplied'), metric('summary', 'applied_percent') ?? '–', t('source_all_code'))),
      table([t('fTopic'), t('total'), t('colShare'), t('colApplied'), t('colReady')], groups.map(({ key, value }) => [topicName(key), value, `${metric('share_percent', key) ?? 0}%`, metric('applied', key) ?? 0, metric('ready', key) ?? 0])),
      el('h2', {}, t('dashSync')),
      bar.table(info.sources, (source) => (source.kind === 'prompts' ? by((prompt) => prompt.source === source.key && waiting(prompt)) : '–')),
      el('h2', {}, t('dashTrend')),
      table([t('colTime'), t('total'), t('colChange')], info.trend.map((row, index) => { const change = index + 1 < info.trend.length ? row.total - info.trend[index + 1].total : 0; return [clock(row.at), row.total, change > 0 ? `+${change}` : String(change)]; })),
    ];
  }

  function renderMain() {
    $('main').classList.toggle('board', state.view === 'stats' || Boolean(panels[state.view]));
    $('main').replaceChildren(...(panels[state.view]?.view ?? { prompts: promptGrid, stats: dashboard, rules: ruleGrid, plans: planGrid }[state.view])());
  }
  function go(view) {
    Object.assign(state, { view, rows: null, rowsFailed: false });
    remember();
    scrollTo(0, 0);
    render();
    void loadRows();
  }
  function render() {
    for (const link of document.querySelectorAll('.tabs a')) {
      if (link.dataset.view === state.view) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    }
    renderStrip();
    renderMain();
    if ($('drawer').open) renderDrawer();
  }

  // --- Ngăn kéo ---
  let queue = [];
  function showDrawer(open) {
    state.open = open;
    renderDrawer();
    if (!$('drawer').open) $('drawer').showModal();
    $('drawerBody').scrollTop = 0;
  }
  async function openPrompt(id) {
    if (!$('drawer').open) queue = shownIds();
    state.message = null;
    try { showDrawer({ kind: 'prompt', prompt: (await admin(`/prompts/${encodeURIComponent(id)}`)).prompt }); } catch { say('loadFail'); }
  }
  /** Xem như khách: prompt đã thuê là toàn bộ nội dung, chưa thuê là đoạn xem trước. */
  async function previewPrompt(id) {
    let prompt;
    try { ({ prompt } = await admin(`/prompts/${encodeURIComponent(id)}`)); } catch { say('loadFail'); return; }
    window.SP.preview({
      title: prompt.title, lead: prompt.summary, open: () => [el('pre', { class: 'body' }, prompt.body)],
      locked: () => [el('h2', {}, t('preview')), el('pre', { class: 'body' }, prompt.preview || t('lockedNote')), prompt.preview ? el('p', { class: 'notice' }, t('lockedNote')) : null],
      action: { label: 'viewReview', run: () => openPrompt(id) },
    });
  }
  /** Thứ tự các thẻ đang hiện, để nút trước và sau đi đúng như trên lưới. */
  const shownIds = () => (state.topic ? matches() : topics().flatMap((topic) => matches().filter((prompt) => prompt.topic === topic.id))).map((prompt) => prompt.id);
  function openRule(rule) {
    state.message = null;
    showDrawer({ kind: 'rule', rule: rule || { id: undefined, pattern: '', mode: 'loose', placeholder: '<YOUR_PROJECT>', enabled: 1 } });
  }
  const facts = (prompt) => [['publicTopic', topicName(prompt.publicTopic)], ['topics', topicName(prompt.topic)], ['source', t(`source_${prompt.source}`)],
    ['sheetTag', prompt.tag || t('none')], ['colStatus', t(statusName(prompt.status))], ['riskLevel', t(`risk_${prompt.risk}`)]].flatMap(([label, value]) => [el('dt', {}, t(label)), el('dd', {}, value)]);
  function action(node, label, onclick) {
    node.hidden = !label;
    if (label) { node.textContent = t(label); node.onclick = onclick; node.disabled = state.busy; }
  }
  function renderDrawer() {
    const { kind, prompt, rule } = state.open || {};
    if (!kind) return;
    const at = kind === 'prompt' ? queue.indexOf(prompt.id) : -1;
    const step = (node, to) => { node.hidden = kind !== 'prompt'; node.disabled = state.busy || at < 0 || !queue[to]; node.onclick = () => openPrompt(queue[to]); };
    step($('previous'), at - 1);
    step($('next'), at + 1);
    $('drawerCount').textContent = at < 0 ? '' : `${at + 1} / ${queue.length}`;
    $('drawerTitle').textContent = kind === 'prompt' ? t('reviewPrompt') : t(kind === 'rule' ? 'editRule' : 'newPrompt');
    $('drawerFoot').hidden = kind === 'draft';
    const note = state.message && el('p', { class: `notice${state.message.ok ? '' : ' warn'}`, role: 'status' }, state.message.text || t(state.message));
    if (kind === 'prompt') {
      const approved = prompt.status === 'approved';
      action($('first'), approved ? 'hold' : 'approve', () => review(approved ? 'hold' : 'approve'));
      action($('second'), prompt.status === 'blocked' ? null : 'block', () => review('block'));
      $('drawerBody').replaceChildren(...[note, el('h1', {}, prompt.title), el('p', { class: 'lead' }, prompt.summary),
        prompt.flags.length ? el('p', { class: 'notice warn' }, reasons(prompt.flags)) : null, el('dl', { class: 'facts' }, ...facts(prompt)),
        el('h2', {}, t('masked')), el('p', { class: 'lead' }, prompt.placeholders.map(({ name, count: n }) => `${name} × ${n}`).join(', ') || t('none')),
        el('h2', {}, t('preview')), el('pre', { class: 'body' }, prompt.preview), el('h2', {}, t('fullText')), el('pre', { class: 'body' }, prompt.body)].filter(Boolean));
    } else if (kind === 'rule') {
      action($('second'), null);
      action($('first'), 'save', saveRule);
      const option = (value, label) => el('option', { value, selected: rule.mode === value }, t(label));
      $('drawerBody').replaceChildren(...[note,
        el('label', { class: 'field' }, el('span', {}, t('rPattern')), el('input', { id: 'rPattern', maxlength: 80, value: rule.pattern })),
        el('label', { class: 'field' }, el('span', {}, t('rMode')), el('select', { id: 'rMode' }, option('loose', 'rLoose'), option('word', 'rWord'))),
        el('label', { class: 'field' }, el('span', {}, t('rPlaceholder')), el('input', { id: 'rPlaceholder', maxlength: 40, value: rule.placeholder })),
        el('label', { class: 'check' }, el('input', { id: 'rEnabled', type: 'checkbox', checked: Boolean(rule.enabled) }), t('rEnabled'))].filter(Boolean));
    } else if (!$('fTitle')) draftForm();
  }
  /** Khung soạn thử: chỉ xem cách hiển thị, không lưu. */
  function draftForm() {
    const input = (id, label, props = {}, tag = 'input') => el('label', { class: 'field' }, el('span', {}, t(label)), el(tag, { id, ...props }));
    const title = el('b', {});
    const summary = el('p', { class: 'lead' });
    const text = el('pre', { class: 'body' });
    const preview = () => {
      title.textContent = $('fTitle')?.value.trim() || t('untitled');
      summary.textContent = $('fSummary')?.value.trim() || '';
      text.textContent = $('fPreview')?.value.trim() || t('lockedNote');
    };
    const form = el('form', { autocomplete: 'off', oninput: preview, onsubmit: (event) => event.preventDefault() }, input('fTitle', 'fTitle', { maxlength: 120 }), input('fSummary', 'fSummary', { maxlength: 200 }), input('fPreview', 'fPreview', { maxlength: 400 }, 'textarea'));
    $('drawerBody').replaceChildren(el('p', { class: 'notice' }, t('signIn')), form, el('h2', {}, t('buyerView')), el('div', { class: 'notice' }, title, summary, text));
    preview();
  }

  // --- Thao tác ---
  const say = (key, vars) => { $('live').textContent = t(key, vars); };
  const post = (id, name) => admin(`/prompts/${encodeURIComponent(id)}/review`, { action: name });
  async function act(run) {
    if (state.busy) return;
    state.busy = true;
    render();
    try { await run(); } catch (error) { state.message = error.message === 'LEAK_FOUND' ? 'leakFound' : error.message === 'BAD_RULE' ? 'ruleBad' : 'saveFail'; }
    state.busy = false;
    render();
  }
  /** Duyệt trong ngăn kéo xong thì sang prompt kế tiếp; hết thì đóng. */
  const review = (name) => act(async () => {
    const { id } = state.open.prompt;
    await post(id, name);
    say('saved');
    const at = queue.indexOf(id);
    queue = queue.filter((other) => other !== id);
    const next = queue[at] ?? queue[at - 1];
    await refresh();
    if (next) await openPrompt(next); else $('drawer').close();
  });
  const quickReview = (prompt, name) => act(async () => {
    try { await post(prompt.id, name); } catch (error) {
      // Còn dấu hiệu lộ dữ liệu hoặc lưu lỗi: mở ngăn kéo để thấy lý do.
      await openPrompt(prompt.id);
      throw error;
    }
    say('saved');
    await refresh();
  });
  const approveLow = (ids) => act(async () => {
    const { approved } = await admin('/prompts/approve-low', { ids });
    say('approvedLow', { n: approved });
    await refresh();
  });
  const saveRule = () => {
    const rule = { ...state.open.rule, pattern: $('rPattern').value, mode: $('rMode').value, placeholder: $('rPlaceholder').value.trim(), enabled: $('rEnabled').checked };
    state.open = { kind: 'rule', rule };
    return act(async () => {
      const { id, held } = await admin('/rules', { id: rule.id, pattern: rule.pattern, mode: rule.mode, placeholder: rule.placeholder, enabled: rule.enabled });
      rule.id = id;
      state.message = { ok: true, text: t('ruleSaved', { n: held }) };
      await Promise.all([refresh(), loadRows()]);
    });
  };

  // --- Khởi động ---
  /** Mục có tệp riêng, tự giữ dữ liệu; chỉ vẽ khi đang mở. */
  const panel = (name, view) => view({ render: () => { if (state.view === name) renderMain(); }, live: (text) => { $('live').textContent = text; } });
  const panels = { access: panel('access', window.SP.accessView), usage: panel('usage', window.SP.usageView), codes: panel('codes', window.SP.codesView), refunds: panel('refunds', window.SP.refundsView), korean: panel('korean', window.SP.koreanView) };
  const bar = syncBar({ refresh, idle: () => !state.busy && !$('drawer').open, onChange: () => { if (state.view === 'stats') renderMain(); } });
  for (const link of document.querySelectorAll('.tabs a')) {
    if (VIEWS.includes(link.dataset.view)) link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      go(link.dataset.view);
    });
  }
  $('search').addEventListener('input', () => filter({ query: $('search').value }));
  $('close').onclick = () => $('drawer').close();
  $('drawer').addEventListener('close', () => { state.open = null; state.message = null; $('drawerBody').replaceChildren(); });
  // Bấm ra ngoài ngăn kéo thì đóng.
  $('drawer').addEventListener('click', (event) => { if (event.target === $('drawer') && event.clientX < $('drawer').getBoundingClientRect().left) $('drawer').close(); });
  $('compose').onclick = () => { state.message = null; showDrawer({ kind: 'draft' }); };
  $('lang').onclick = () => { window.SP.toggle(); bar.draw(); render(); };
  window.SP.apply();
  render();
  void loadRows();
  void refresh().then(() => { bar.auto(); if (params.get('prompt')) void openPrompt(params.get('prompt')); });
})();
