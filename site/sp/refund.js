/* Trang yêu cầu hoàn tiền. Server quyết định mọi thứ; trang chỉ gửi form và hiện kết quả. */
(() => {
  const { t, el, api, clock } = window.SP;
  const $ = (id) => document.getElementById(id);
  const state = { orders: [], request: null, error: null, busy: false };
  let polls = 0;
  let timer = 0;

  function draw() {
    $('steps').replaceChildren(...window.SP.flow([1, 2, 3, 4].map((n) => [t(`rqStep${n}`), t(`rqStep${n}b`)])));
    $('mineField').hidden = !state.orders.length;
    const chosen = $('mine').value;
    $('mine').replaceChildren(el('option', { value: '' }, '–'), ...state.orders.map((order) => el('option', { value: order.id, selected: order.id === chosen }, `${clock(order.at)} · ${order.id.slice(0, 8)}…`)));
    $('send').textContent = t(state.busy ? 'rqSending' : 'rqSend');
    $('send').disabled = state.busy;
    const { request, error } = state;
    if (error) { $('result').replaceChildren(el('p', { class: 'notice warn' }, t(error))); return; }
    if (!request) { $('result').replaceChildren(); return; }
    const facts = [['rqState', t(`rq_state_${request.status}`)], ...(request.status === 'refunding' || request.status === 'refunded' ? [['rqSync', request.syncedAt ? t('rqSynced', { t: clock(request.syncedAt) }) : t('rqNotSynced')]] : []), ...(request.id ? [['rqId', request.id]] : [])];
    $('result').replaceChildren(el('h2', {}, t('rqResult')),
      el('div', { class: `notice${request.decision === 'eligible' ? ' good' : ' warn'}` }, el('b', {}, t(`rq_${request.decision}`)), el('p', {}, t(`rule_${request.rule}`))),
      el('dl', { class: 'facts' }, ...facts.flatMap(([label, value]) => [el('dt', {}, t(label)), el('dd', {}, value)])));
  }

  /** Chờ Polar báo order.refunded về, tối đa khoảng 2 phút. */
  function follow() {
    clearTimeout(timer);
    const { request } = state;
    if (!request?.id || request.syncedAt || !['refunding', 'refunded'].includes(request.status) || polls >= 24) return;
    timer = setTimeout(async () => {
      polls += 1;
      try { state.request = (await api(`/refund-request?id=${encodeURIComponent(request.id)}`)).request; draw(); } catch { /* thử lại ở lượt sau */ }
      follow();
    }, 5000);
  }

  $('mine').onchange = () => { if ($('mine').value) $('order').value = $('mine').value; };
  $('form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (state.busy) return;
    const reason = document.querySelector('input[name="reason"]:checked')?.value;
    Object.assign(state, { request: null, error: null });
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test($('order').value.trim()) || !$('email').validity.valid || !$('email').value || !reason || !$('accept').checked) state.error = 'rqBad';
    else {
      state.busy = true;
      draw();
      try {
        state.request = (await api('/refund-request', { order: $('order').value.trim(), email: $('email').value.trim(), reason, note: $('note').value, accepted: true })).request;
      } catch (error) { state.error = { TOO_MANY: 'rqMany', BAD_FORM: 'rqBad', TERMS_NOT_ACCEPTED: 'rqBad', POLAR_NO_PERMISSION: 'rqPaused' }[error.message] || 'rqDown'; }
      state.busy = false;
      polls = 0;
    }
    draw();
    $('result').scrollIntoView({ block: 'nearest' });
    follow();
  });
  $('lang').onclick = () => { window.SP.toggle(); draw(); };
  window.SP.apply();
  draw();
  // Mở từ trang tài khoản: điền sẵn mã đơn, và email nếu đang đăng nhập.
  const given = new URLSearchParams(location.search).get('order') || '';
  if (/^[0-9a-f-]{36}$/i.test(given)) $('order').value = given;
  api('/refund-request').then(({ orders }) => { state.orders = orders; draw(); }, () => {});
  api('/account').then(({ email }) => { if (email && !$('email').value) $('email').value = email; }, () => {});
})();
