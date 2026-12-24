/* Trang con Sync report: trạng thái từng nguồn, tổng 7 ngày và lịch sử từng lần chạy (gập sẵn). */
(() => {
  const { t, el, admin, clock, number, figure, dot, reason, syncBar } = window.SP;
  const $ = (id) => document.getElementById(id);
  const state = { data: null, failed: false, source: null, errors: false, shown: 30, open: new Set() };
  const blank = (key) => el('p', { class: 'blank' }, t(key));

  async function refresh() {
    try {
      state.data = await admin('/sync-report');
      state.failed = false;
      bar.show(state.data);
    } catch { state.failed = true; }
    render();
  }

  /** Lần chạy bị ngắt giữa chừng không có giờ kết thúc. */
  function details(run) {
    const seconds = Math.max(0, (run.finishedAt ?? run.startedAt) - run.startedAt);
    const facts = [['colTime', clock(run.startedAt)], ['duration', seconds < 1 ? t('underSecond') : t('seconds', { n: number(seconds) })], ['rowsRead', number(run.total)],
      ['colNew', number(run.inserted)], ['colUpdated', number(run.updated)], ['colSkipped', number(run.skipped)], ['rowsFailed', number(run.failed)], ['rowsPending', number(run.pending)]];
    return el('div', { class: 'inside' }, run.status === 'error' || run.status === 'partial' ? el('p', { class: 'notice warn' }, reason(run)) : null,
      el('dl', { class: 'facts' }, ...facts.flatMap(([label, value]) => [el('dt', {}, t(label)), el('dd', {}, value)])),
      run.changes.length ? el('ul', {}, ...run.changes.map((change) => el('li', {}, `${t(change.kind === 'new' ? 'colNew' : 'colUpdated')}: `,
        el('a', { href: `/super-prompt-admin?prompt=${encodeURIComponent(change.id)}` }, change.title)))) : null,
      run.inserted + run.updated > run.changes.length && run.changes.length ? el('p', { class: 'lead' }, t('moreChanges', { n: number(run.inserted + run.updated - run.changes.length) })) : null);
  }
  function row(run) {
    const node = el('details', { class: 'run', open: state.open.has(run.id) }, el('summary', {}, el('span', {}, clock(run.startedAt)), el('span', {}, t(`source_${run.source}`)), el('span', {}, t(`by_${run.trigger}`)),
      dot(run.status), el('span', {}, t('runLine', { i: number(run.inserted), u: number(run.updated), s: number(run.skipped) }))));
    // Nội dung chỉ dựng khi mở ra.
    const fill = () => { if (node.open && node.children.length === 1) node.append(details(run)); };
    node.addEventListener('toggle', () => { if (node.open) state.open.add(run.id); else state.open.delete(run.id); fill(); });
    fill();
    return node;
  }

  function render() {
    const { data } = state;
    const title = el('h1', {}, t('report'));
    if (!data) { $('main').replaceChildren(title, blank(state.failed ? 'loadFail' : 'loading')); return; }
    const { week, runs } = data;
    const found = runs.filter((run) => (!state.source || run.source === state.source) && (!state.errors || run.status !== 'ok'));
    const chip = (label, on, change) => el('button', { type: 'button', 'aria-pressed': String(on), onclick: () => { Object.assign(state, change, { shown: 30 }); render(); } }, label);
    $('main').replaceChildren(...[title,
      el('h2', {}, t('last7')),
      el('div', { class: 'kpis' }, figure(t('runsCount'), week.runs, ''), figure(t('runsOk'), week.runs ? `${number(Math.round((week.ok / week.runs) * 1000) / 10)}%` : '–', t('runsOkNote', { n: number(week.ok) })), figure(t('colNew'), week.inserted, ''), figure(t('colUpdated'), week.updated, '')),
      el('h2', {}, t('dashSync')), bar.table(data.sources),
      el('h2', {}, t('runsTitle')),
      el('div', { class: 'chips runs-filter' }, chip(t('everything'), !state.source, { source: null }), ...data.sources.map(({ key }) => chip(t(`source_${key}`), state.source === key, { source: state.source === key ? null : key })),
        el('i', { 'aria-hidden': 'true' }), chip(t('onlyProblems'), state.errors, { errors: !state.errors })),
      found.length ? el('div', { class: 'runs' }, ...found.slice(0, state.shown).map(row)) : blank(runs.length ? 'noRunsMatch' : 'noRuns'),
      found.length > state.shown ? el('button', { type: 'button', class: 'more', onclick: () => { state.shown += 30; render(); } }, t('loadMore')) : null,
      state.failed ? el('p', { class: 'notice warn' }, t('loadFail')) : null].filter(Boolean));
  }

  const bar = syncBar({ refresh, idle: () => true, onChange: render });
  $('lang').onclick = () => { window.SP.toggle(); bar.draw(); render(); };
  window.SP.apply();
  render();
  void refresh().then(bar.auto);
})();
