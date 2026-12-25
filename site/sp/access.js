/* Mục DRM & Access: IP bị chặn, gỡ cấm, xóa tài khoản, ngưỡng chặn và nhật ký. */
window.SP.accessView = ({ render, live }) => {
  const { t, el, admin, clock, number, figure, table } = window.SP;
  const state = { data: null, failed: false, busy: false, find: '', note: null, asking: null };
  const blank = (key) => el('p', { class: 'blank' }, t(key));
  const active = (block) => block.liftedAt === null && block.until > state.data.now;

  async function load() {
    try { state.data = await admin('/access'); state.failed = false; } catch { state.failed = true; }
    render();
  }
  async function act(path, body, done) {
    if (state.busy) return false;
    state.busy = true;
    state.note = null;
    render();
    let ok = true;
    try { await admin(path, body); live(t(done)); state.note = { ok, text: t(done) }; } catch (error) {
      ok = false;
      state.note = { ok, text: t(error.message === 'CONFIRM_MISMATCH' ? 'delMismatch' : error.message === 'BAD_SETTINGS' ? 'setBad' : 'saveFail') };
    }
    state.busy = false;
    await load();
    return ok;
  }

  /** Gõ mã thì lọc ngay; dán IP thì server đổi sang mã rồi lọc. IP không được lưu. */
  async function search(value) {
    const text = value.trim();
    state.find = text.toLowerCase();
    state.note = null;
    if (/^(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f]*:[0-9a-f:]+)$/i.test(text)) {
      try { state.find = (await admin('/access/lookup', { ip: text })).code; } catch { state.note = { ok: false, text: t('saveFail') }; }
    }
    render();
  }

  function blockCard(block) {
    const on = active(block);
    return el('article', { class: 'card tall' },
      el('div', { class: 'badges' }, el('span', { class: on ? 'badge bad' : 'badge' }, t(on ? 'blockOn' : block.liftedAt === null ? 'blockEnded' : 'blockLifted')), el('span', { class: 'from' }, block.hint)),
      el('h3', {}, block.code.toUpperCase()),
      el('dl', { class: 'facts small' }, el('dt', {}, t('blockReason')), el('dd', {}, t(`reason_${block.reason}`)), el('dt', {}, t('blockPoints')), el('dd', {}, number(block.points)),
        el('dt', {}, t('blockAt')), el('dd', {}, clock(block.createdAt)), el('dt', {}, t(block.liftedAt === null ? 'blockUntil' : 'blockLiftedAt')), el('dd', {}, clock(block.liftedAt ?? block.until))),
      on ? el('div', { class: 'quick' }, el('button', { type: 'button', class: 'go', disabled: state.busy, 'aria-label': `${t('unblock')}: ${block.code}`, onclick: () => act('/access/unblock', { id: block.id }, 'unblocked') }, t('unblock'))) : null);
  }

  // Xóa tài khoản: bước 1 đọc hậu quả, bước 2 gõ lại mã. Server kiểm mã lần nữa.
  const dialog = el('dialog', { class: 'drawer ask', 'aria-labelledby': 'askTitle' });
  document.body.append(dialog);
  dialog.addEventListener('close', () => { state.asking = null; dialog.replaceChildren(); });
  function ask(account, step = 1) {
    state.asking = account;
    const code = account.id.slice(0, 8).toUpperCase();
    const close = () => dialog.close();
    const input = el('input', { id: 'askCode', autocomplete: 'off', maxlength: 8, spellcheck: 'false' });
    const go = el('button', { type: 'button', class: 'btn danger', disabled: step === 2 }, t(step === 1 ? 'delNext' : 'delNow'));
    input.addEventListener('input', () => { go.disabled = input.value.trim().toUpperCase() !== code; });
    go.onclick = async () => {
      if (step === 1) { ask(account, 2); return; }
      const confirm = input.value;
      go.disabled = true;
      await act('/access/delete-account', { id: account.id, confirm }, 'deleted');
      close();
    };
    dialog.replaceChildren(el('header', {}, el('strong', { id: 'askTitle' }, t('delTitle', { c: code })), el('button', { type: 'button', class: 'icon', 'aria-label': t('close'), onclick: close }, '×')),
      el('div', { class: 'scroll' }, el('p', {}, t('delText', { n: number(account.rentals) })), account.until > state.data.now ? el('p', { class: 'notice warn' }, t('delActive', { t: clock(account.until) })) : null, el('p', { class: 'lead' }, t('delKeep')),
        step === 2 ? el('label', { class: 'field' }, el('span', {}, t('delType', { c: code })), input) : null),
      el('footer', {}, el('button', { type: 'button', class: 'btn plain', onclick: close }, t('cancel')), go));
    if (!dialog.open) dialog.showModal();
    if (step === 2) input.focus();
  }

  function settingsForm({ limit, minutes, hours }) {
    const field = (id, label, value, min, max) => el('label', { class: 'field' }, el('span', {}, t(label)), el('input', { id, type: 'number', min, max, value, required: true }));
    return el('form', { class: 'settings', onsubmit: (event) => {
      event.preventDefault();
      const read = (id) => Number(document.getElementById(id).value);
      void act('/access/settings', { limit: read('setLimit'), minutes: read('setMinutes'), hours: read('setHours') }, 'setSaved');
    } }, field('setLimit', 'setLimit', limit, 3, 100), field('setMinutes', 'setMinutes', minutes, 1, 1440), field('setHours', 'setHours', hours, 1, 720), el('button', { class: 'btn', disabled: state.busy }, t('save')));
  }

  function view() {
    const { data } = state;
    if (!data) return [blank(state.failed ? 'loadFail' : 'loading')];
    const match = (...codes) => !state.find || codes.some((code) => code?.toLowerCase().startsWith(state.find));
    const blocks = data.blocks.filter((block) => match(block.code, block.account));
    const accounts = data.accounts.filter((account) => match(account.id));
    const input = el('input', { type: 'search', id: 'accessFind', maxlength: 45, placeholder: t('accessFind'), 'aria-label': t('accessFind'), value: state.find });
    return [
      el('div', { class: 'kpis' }, figure(t('kpiBlocked'), data.stats.blocked, ''), figure(t('kpiViolations'), data.stats.violations, t('last24')), figure(t('rentals'), data.stats.renting, ''), figure(t('kpiRefunded'), data.stats.refunded, '')),
      el('form', { class: 'result find', onsubmit: (event) => { event.preventDefault(); void search(input.value); } }, input, el('button', { class: 'btn plain' }, t('findButton'))),
      state.note ? el('p', { class: `notice${state.note.ok ? '' : ' warn'}`, role: 'status' }, state.note.text) : null,
      el('h2', {}, t('blocksTitle')), blocks.length ? el('div', { class: 'cards' }, ...blocks.map(blockCard)) : blank(data.blocks.length ? 'noFind' : 'noBlocks'),
      el('h2', {}, t('accountsTitle')), el('p', { class: 'lead' }, t('accountsLead')),
      accounts.length ? table([t('account2'), t('colRentals'), t('colRefunded'), t('blockPoints'), t('colLast'), t('colAccess'), t('colAction')], accounts.map((account) => [account.id.slice(0, 8).toUpperCase(), account.rentals, account.revoked, account.points,
        clock(account.lastAt), account.until > data.now ? t('until', { t: clock(account.until) }) : t('none'), el('button', { type: 'button', class: 'link', disabled: state.busy, onclick: () => ask(account) }, t('delAccount'))])) : blank(data.accounts.length ? 'noFind' : 'noAccounts'),
      el('h2', {}, t('rqTitle')), el('p', { class: 'lead' }, t('rqAdminLead')),
      data.refunds.length ? table([t('colTime'), t('rqOrderCol'), t('rqReason'), t('rqResult'), t('colStatus'), t('rqNoteCol')], data.refunds.map((row) => [clock(row.at), row.order, t(row.reason === 'duplicate_payment' ? 'rqDuplicate' : 'rqFault'),
        t(`rq_${row.decision}`), el('span', { title: t(`rule_${row.rule}`) }, t(`rq_state_${row.status}`)), el('span', { class: 'path', title: row.note }, row.note || '–')])) : blank('rqNone'),
      el('h2', {}, t('setTitle')), el('p', { class: 'lead' }, t('setLead')), settingsForm(data.settings),
      el('h2', {}, t('auditTitle')), data.audit.length ? table([t('colTime'), t('auditAction'), t('auditTarget'), t('auditActor')], data.audit.map((row) => [clock(row.at), t(`audit_${row.action}`), row.target || '–', row.actor])) : blank('noAudit'),
    ].filter(Boolean);
  }
  return { load, view };
};
