/* Khung quản trị: xem dữ liệu công khai và soạn thử. Chưa có SSO nên không ghi gì lên server. */
(() => {
  const { t, el, api, hours, money, navButton } = window.SP;
  const $ = (id) => document.getElementById(id);
  const state = { view: 'prompts', prompts: null, plans: null, failed: false };
  const VIEWS = ['topics', 'prompts', 'plans', 'sessions'];

  function rows() {
    if (state.view === 'sessions') return [el('p', { class: 'empty' }, t('needSignIn'))];
    if (state.failed) return [el('p', { class: 'empty' }, t('loadFail'))];
    if (!state.prompts) return [el('p', { class: 'empty' }, t('loading'))];
    const item = (title, sub) => el('div', { class: 'item' }, el('b', {}, title), el('span', { class: 'sum' }, sub));
    if (state.view === 'plans') {
      if (!state.plans) return [el('p', { class: 'empty' }, t('plansDown'))];
      return [...state.plans.map((plan) => item(plan.name, `${hours(plan.hours)} · ${money(plan.amount, plan.currency)}`)), el('p', { class: 'empty' }, t('planHelp'))];
    }
    if (state.view === 'topics') {
      const topics = Map.groupBy ? [...Map.groupBy(state.prompts, (p) => p.topic)].map(([name, list]) => [name, list.length])
        : Object.entries(state.prompts.reduce((all, p) => ({ ...all, [p.topic]: (all[p.topic] || 0) + 1 }), {}));
      return topics.length ? topics.map(([name, count]) => item(name, `${count} prompt`)) : [el('p', { class: 'empty' }, t('noTopics'))];
    }
    return state.prompts.length ? state.prompts.map((prompt) => item(prompt.title, prompt.summary)) : [el('p', { class: 'empty' }, t('noPrompts'))];
  }

  function preview() {
    $('pvTitle').textContent = $('fTitle').value.trim() || t('untitled');
    $('pvSummary').textContent = $('fSummary').value.trim();
    $('pvBody').textContent = $('fPreview').value.trim() || t('lockedNote');
  }
  function render() {
    $('nav').replaceChildren(...VIEWS.map((view) => navButton(t(view), null, view === state.view, () => { state.view = view; $('app').dataset.view = 'list'; render(); })));
    $('listTitle').textContent = t(state.view);
    $('list').replaceChildren(...rows());
    preview();
  }

  $('editor').addEventListener('input', preview);
  $('editor').addEventListener('submit', (event) => event.preventDefault());
  $('compose').onclick = () => { $('app').dataset.view = 'note'; $('fTitle').focus(); };
  $('back').onclick = () => { $('app').dataset.view = 'list'; };
  $('lang').onclick = () => { window.SP.toggle(); render(); };
  window.SP.apply();
  render();
  api('/catalog').then((data) => { state.prompts = data.prompts; state.plans = data.plans; }, () => { state.failed = true; }).then(render);
})();
