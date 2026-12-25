/* Trang tài khoản của khách: đăng nhập Google, danh sách đơn và mã Polar. Không mở khóa prompt ở đây. */
(() => {
  const { t, el, api, clock, money } = window.SP;
  const $ = (id) => document.getElementById(id);
  const state = { data: null, failed: false, note: null, busy: false };

  async function load() {
    try { state.data = await api('/account'); state.failed = false; } catch { state.failed = true; }
    draw();
  }
  async function signIn() {
    if (state.busy) return;
    // Gọi ngay trong cú bấm, trước mọi thứ khác, để trình duyệt cho mở cửa sổ Google.
    const token = window.SP.googleToken();
    Object.assign(state, { busy: true, note: 'loginBusy' });
    draw();
    try {
      await api('/account/session', { idToken: await token });
      state.note = null;
    } catch (error) { state.note = ['loginCancelled', 'loginBlocked'].includes(error.message) ? error.message : 'loginFail'; }
    state.busy = false;
    await load();
  }
  async function signOut() {
    try { await api('/account/logout', {}); state.note = null; } catch { state.note = 'saveFail'; }
    await load();
  }
  async function find(code) {
    if (state.busy) return;
    state.busy = true;
    state.note = null;
    try { await api('/account/find', { code: code.trim() }); state.note = 'acFound'; } catch (error) {
      state.note = { BAD_CODE: 'acBadCode', NOT_FOUND: 'acNoOrder', EMAIL_MISMATCH: 'acOtherEmail', TOO_MANY: 'rqMany' }[error.message] || 'rqDown';
    }
    state.busy = false;
    await load();
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); $('live').textContent = t('acCopied'); return true; } catch { return false; }
  }

  function codeRow(label, value, full) {
    if (!value) return [el('dt', {}, t(label)), el('dd', {}, t('acNoCode'))];
    const button = full ? el('button', { type: 'button', class: 'link', 'aria-label': `${t('acCopy')}: ${t(label)}`, onclick: async () => {
      button.textContent = t((await copy(value)) ? 'acCopied' : 'acCopyFail');
      setTimeout(() => { button.textContent = t('acCopy'); }, 1600);
    } }, t('acCopy')) : null;
    return [el('dt', {}, t(label)), el('dd', {}, el('code', {}, value), button)];
  }
  function card(order) {
    const full = order.match !== 'email_mismatch';
    const { rental } = order;
    const time = rental.startedAt ? t(rental.active ? 'until' : 'acEnded', { t: clock(rental.expiresAt) }) : t('acNotOpened');
    const code = order.orderId || order.checkoutId;
    const paid = ['paid', 'partially_refunded'].includes(order.status);
    return el('article', { class: 'order' },
      el('div', { class: 'order-head' }, el('b', {}, money(order.amount, order.currency || 'VND')), el('span', { class: `badge ${order.status}` }, t(`order_${order.status}`)), el('span', { class: 'when' }, clock(order.paidAt || order.createdAt))),
      full ? null : el('p', { class: 'notice warn' }, t('acMismatch', { e: order.email })),
      el('dl', { class: 'facts' }, el('dt', {}, t('acPrompt')), el('dd', {}, order.prompt || t('acNoCode')), el('dt', {}, t('acBuyEmail')), el('dd', {}, order.email || t('acNoCode')), ...codeRow('acOrderId', order.orderId, full), ...codeRow('acCheckoutId', order.checkoutId, full), ...codeRow('acPaymentId', order.paymentId, full),
        ...(order.invoice ? [el('dt', {}, t('acInvoice')), el('dd', {}, order.invoice)] : []), el('dt', {}, t('acRental')), el('dd', {}, time),
        ...(order.refundedAt ? [el('dt', {}, t('acRefundedAt')), el('dd', {}, clock(order.refundedAt))] : [])),
      full && paid ? el('a', { class: 'backlink', href: `/refund-request?order=${encodeURIComponent(code)}` }, t('refundRequest')) : null);
  }

  function draw() {
    const { data, failed, note, busy } = state;
    $('note').hidden = !note;
    $('note').className = `notice${['acFound', 'loginBusy'].includes(note) ? ' good' : ' warn'}`;
    $('note').textContent = note ? t(note) : '';
    if (!data) { $('who').replaceChildren(el('p', { class: 'lead' }, t(failed ? 'loadFail' : 'loading'))); $('orders').replaceChildren(); return; }
    if (!data.signedIn) {
      $('who').replaceChildren(el('p', { class: 'lead' }, t('acLead')), el('p', { class: 'lead' }, t('acKeep')), el('button', { type: 'button', class: 'btn wide', onclick: signIn }, t('loginButton')));
      $('orders').replaceChildren();
      return;
    }
    $('who').replaceChildren(el('p', {}, t('acSignedIn'), ' ', el('b', {}, data.email)), el('button', { type: 'button', class: 'link', onclick: signOut }, t('signOut')));
    // Giữ chữ đang gõ khi trang tự cập nhật.
    const typed = $('code')?.value || '';
    const input = el('input', { id: 'code', maxlength: 36, spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', value: typed });
    const focused = document.activeElement?.id === 'code';
    $('orders').replaceChildren(el('h2', {}, t('acOrders')), data.orders.length ? el('div', { class: 'orders' }, ...data.orders.map(card)) : el('p', { class: 'notice' }, t('acNone')),
      el('form', { class: 'find-order', onsubmit: (event) => { event.preventDefault(); void find(input.value); } }, el('label', { class: 'field' }, el('span', {}, t('acFind')), input, el('small', {}, t('acFindHelp'))), el('button', { class: 'btn plain', disabled: busy }, t('findButton'))));
    if (focused) input.focus();
  }

  // Trạng thái đổi khi Polar báo về (ví dụ order.refunded), nên tự tải lại khi trang đang mở.
  setInterval(() => { if (!document.hidden && !state.busy && state.data?.signedIn) void load(); }, 20_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.data?.signedIn) void load(); });
  $('lang').onclick = () => { window.SP.toggle(); draw(); };
  window.SP.apply();
  draw();
  void load();
})();
