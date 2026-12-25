/* Mục Refunds: xem, duyệt, từ chối yêu cầu hoàn tiền. Server quyết định và gọi Polar; trang chỉ hiện điều server xác nhận. */
window.SP.refundsView = ({ render, live }) => {
  const { t, el, admin, clock, number, money } = window.SP;
  const BUCKETS = ['pending', 'approved', 'rejected'];
  const state = { data: null, failed: false, busy: false, note: null, tab: 'pending' };
  const blank = (key) => el('p', { class: 'blank' }, t(key));
  const why = (code) => { const key = `rferr_${code}`; const text = t(key); return text === key ? t('saveFail') : text; };

  async function load() {
    try { state.data = await admin('/refunds'); state.failed = false; } catch { state.failed = true; }
    render();
  }
  const DONE = { refunded: 'rfDone', refunding: 'rfSent', waiting: 'rfBack', closed: 'rfRejected' };
  async function act(row, action, body = {}) {
    if (state.busy) return;
    state.busy = true;
    state.note = null;
    render();
    try { state.note = { ok: true, text: t(DONE[(await admin(`/refunds/${row.id}/${action}`, body)).status] ?? 'saved') }; } catch (error) { state.note = { ok: false, text: why(error.message) }; }
    live(state.note.text);
    await load();
    state.busy = false;
    render();
  }

  const paid = (row) => (row.amount ? money(row.amount, row.currency.toUpperCase()) : t('rfUnknown'));
  const facts = (row) => {
    const list = [['rfPaid', paid(row)], ['rfPrompt', row.prompt || '–'], ['rfBuyer', row.email || '–'], ['rqReason', t(row.reason === 'duplicate_payment' ? 'rqDuplicate' : 'rqFault')],
      ['rfOpened', row.openedAt ? clock(row.openedAt) : row.amount ? t('rfNever') : '–'], ['rfTerms', t(`rule_${row.decidedRule || row.rule}`)], ['rqNoteCol', row.note || '–']];
    if (row.decidedAt) list.push(['rfDecided', [`${clock(row.decidedAt)} · ${row.decidedBy}`, row.decidedNote].filter(Boolean).join(' · ')]);
    if (row.refundId) list.push(['rfRefundId', row.refundId]);
    if (row.status === 'refunded') list.push(['rqSync', row.syncedAt ? t('rqSynced', { t: clock(row.syncedAt) }) : t('rqNotSynced')]);
    return el('dl', { class: 'facts small' }, ...list.flatMap(([label, value]) => [el('dt', {}, t(label)), el('dd', {}, value)]));
  };

  const dialog = el('dialog', { class: 'drawer ask', 'aria-labelledby': 'refundTitle' });
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.replaceChildren());
  function ask(row, action) {
    const refusing = action === 'reject';
    const title = t(refusing ? 'rfReject' : 'rfApprove');
    const close = () => dialog.close();
    const reason = el('textarea', { id: 'refundReason', maxlength: 300 });
    const go = el('button', { type: 'button', class: 'btn danger', disabled: refusing }, title);
    reason.addEventListener('input', () => { go.disabled = reason.value.trim().length < 3; });
    go.onclick = () => { const note = reason.value; close(); void act(row, action, refusing ? { note } : {}); };
    dialog.replaceChildren(el('header', {}, el('strong', { id: 'refundTitle' }, `${title}: ${paid(row)}`), el('button', { type: 'button', class: 'icon', 'aria-label': t('close'), onclick: close }, '×')),
      el('div', { class: 'scroll' }, el('p', {}, t(refusing ? 'rfRejectText' : 'rfApproveText')), el('dl', { class: 'facts' }, el('dt', {}, t('rqOrderCol')), el('dd', {}, row.order)), facts(row), refusing ? el('label', { class: 'field' }, el('span', {}, t('rfReasonField')), reason) : null),
      el('footer', {}, el('button', { type: 'button', class: 'btn plain', onclick: close }, t('cancel')), go));
    dialog.showModal();
    if (refusing) reason.focus();
  }

  function card(row) {
    const button = (label, run, off = false, kind = '') => el('button', { type: 'button', class: kind, disabled: state.busy || off, 'aria-label': `${t(label)}: ${row.order}`, onclick: run }, t(label));
    const broken = Boolean(state.data.polarError);
    const buttons = row.status === 'waiting' ? [button('rfReject', () => ask(row, 'reject')), button('rfApprove', () => ask(row, 'approve'), broken, 'go')]
      : row.status === 'closed' ? [button('rfApprove', () => ask(row, 'approve'), broken)]
        : row.status === 'refunding' ? [button('rfCheck', () => act(row, 'check'), broken)] : [];
    return el('article', { class: 'card refund' },
      el('div', { class: 'badges' }, el('span', { class: row.bucket === 'rejected' ? 'badge bad' : 'badge' }, t(`rq_state_${row.status}`)), el('span', { class: 'from' }, clock(row.at))),
      el('h3', { title: row.order }, row.order), facts(row), buttons.length ? el('div', { class: 'quick' }, ...buttons) : null);
  }

  function view() {
    const { data } = state;
    if (!data) return [blank(state.failed ? 'loadFail' : 'loading')];
    // Dòng báo luôn giữ chỗ, nên hiện hay ẩn cũng không đẩy danh sách đi.
    const note = state.note ?? (data.polarError ? { ok: false, text: why(data.polarError) } : null);
    const rows = data.requests.filter((row) => state.tab === 'all' || row.bucket === state.tab);
    const chip = (name, label, count) => el('button', { type: 'button', 'aria-pressed': String(state.tab === name), onclick: () => { state.tab = name; render(); } }, `${label} (${number(count)})`);
    return [
      el('h2', {}, t('rqTitle')), el('p', { class: 'lead' }, t('rqAdminLead')),
      el('div', { class: 'code-note' }, note ? el('p', { class: `notice${note.ok ? '' : ' warn'}`, role: 'status' }, note.text) : null),
      el('div', { class: 'chips' }, ...BUCKETS.map((name) => chip(name, t(`rf_${name}`), data.requests.filter((row) => row.bucket === name).length)), chip('all', t('rfAll'), data.requests.length)),
      rows.length ? el('div', { class: 'cards refunds' }, ...rows.map(card)) : blank(data.requests.length ? 'rfNoneHere' : 'rqNone'),
    ];
  }
  return { load, view };
};
