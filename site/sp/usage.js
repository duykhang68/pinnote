/* Smart Report: ai xem trang nào, bao nhiêu lượt, lần cuối khi nào; lọc, sắp xếp và xuất file. */
window.SP.usageView = ({ render }) => {
  const { t, el, admin, clock, number, figure, table } = window.SP;
  const state = { data: null, failed: false, query: '', kind: 'all', sort: 'hits', shown: 100 };
  const blank = (key) => el('p', { class: 'blank' }, t(key));
  const SORTS = { hits: (a, b) => b.hits - a.hits || b.lastAt - a.lastAt, last: (a, b) => b.lastAt - a.lastAt, path: (a, b) => a.path.localeCompare(b.path) || b.hits - a.hits };

  async function load() {
    try { state.data = await admin('/usage'); state.failed = false; } catch { state.failed = true; }
    render();
  }
  const renter = (row) => row.account.startsWith('r-');
  const code = (row) => row.account.slice(2, 10).toUpperCase();
  const name = (row) => `${t(renter(row) ? 'whoRenter' : 'whoVisitor')} ${code(row)}`;
  const label = (row) => (row.title ? `${row.path} (${row.title})` : row.path);
  function found() {
    const words = state.query.toLowerCase().split(/\s+/).filter(Boolean);
    return state.data.rows.filter((row) => (state.kind === 'all' || renter(row) === (state.kind === 'renter')) && words.every((word) => `${name(row)} ${label(row)}`.toLowerCase().includes(word))).sort(SORTS[state.sort]);
  }

  /** Xuất đúng những dòng đang lọc. Ô bắt đầu bằng = + - @ được thêm dấu ' để bảng tính không chạy thành công thức. */
  function save(type) {
    const rows = found().map((row) => ({ account: code(row), type: renter(row) ? 'renter' : 'visitor', link: row.path, title: row.title || '', views: row.hits, minutes: Math.round(row.ms / 6000) / 10,
      first_seen: new Date(row.firstAt * 1000).toISOString(), last_seen: new Date(row.lastAt * 1000).toISOString() }));
    const cell = (value) => { const text = String(value); return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`; };
    const head = ['account', 'type', 'link', 'title', 'views', 'minutes', 'first_seen', 'last_seen'];
    const text = type === 'json' ? JSON.stringify(rows, null, 2) : `\ufeff${[head.join(','), ...rows.map((row) => head.map((key) => cell(row[key])).join(','))].join('\r\n')}`;
    const link = el('a', { href: URL.createObjectURL(new Blob([text], { type: type === 'json' ? 'application/json' : 'text/csv;charset=utf-8' })), download: `super-prompt-usage-${new Date().toISOString().slice(0, 10)}.${type}` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }

  function body() {
    const rows = found();
    const chip = (text, on, change) => el('button', { type: 'button', 'aria-pressed': String(on), onclick: () => { Object.assign(state, change, { shown: 100 }); render(); } }, text);
    return el('div', { id: 'usageBody' },
      el('div', { class: 'chips runs-filter' }, chip(t('everything'), state.kind === 'all', { kind: 'all' }), chip(t('whoRenters'), state.kind === 'renter', { kind: 'renter' }), chip(t('whoVisitors'), state.kind === 'visitor', { kind: 'visitor' }), el('i', { 'aria-hidden': 'true' }),
        chip(t('sortHits'), state.sort === 'hits', { sort: 'hits' }), chip(t('sortLast'), state.sort === 'last', { sort: 'last' }), chip(t('sortPath'), state.sort === 'path', { sort: 'path' })),
      rows.length ? table([t('account2'), t('colLink'), t('colViews'), t('colStay'), t('colLast')], rows.slice(0, state.shown).map((row) => [name(row), el('span', { class: 'path', title: label(row) }, label(row)), row.hits,
        row.ms ? t('minutes', { n: number(Math.round(row.ms / 6000) / 10) }) : '–', clock(row.lastAt)])) : blank(state.data.rows.length ? 'noFind' : 'noUsage'),
      rows.length > state.shown ? el('button', { type: 'button', class: 'more', onclick: () => { state.shown += 100; render(); } }, t('loadMore')) : null);
  }
  function view() {
    const { data } = state;
    if (!data) return [blank(state.failed ? 'loadFail' : 'loading')];
    const { stats, top, referrers } = data;
    const input = el('input', { type: 'search', id: 'usageFind', maxlength: 80, placeholder: t('usageFind'), 'aria-label': t('usageFind'), value: state.query });
    // Chỉ vẽ lại phần bảng, để ô tìm kiếm không mất con trỏ.
    input.addEventListener('input', () => { state.query = input.value; state.shown = 100; document.getElementById('usageBody').replaceWith(body()); });
    return [
      el('div', { class: 'kpis' }, figure(t('kpiViews'), stats.hits, ''), figure(t('kpiActive'), stats.active, t('last7')), figure(t('kpiTop'), top?.path ?? '–', top ? t('views', { n: number(top.hits) }) : ''), figure(t('kpiToday'), stats.today, t('last24'))),
      el('div', { class: 'result find' }, input, el('button', { type: 'button', class: 'btn plain', onclick: () => save('csv') }, 'CSV'), el('button', { type: 'button', class: 'btn plain', onclick: () => save('json') }, 'JSON')),
      body(),
      ...(referrers.length ? [el('h2', {}, t('referrers')), table([t('source'), t('colViews')], referrers.map((row) => [row.host, row.hits]))] : []),
    ];
  }
  return { load, view };
};
