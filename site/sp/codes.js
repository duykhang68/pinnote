/* Mục Prompt code: tạo, đối chiếu và tắt mã giảm giá trên Polar. "Đã đồng bộ" chỉ hiện khi server vừa thấy mã trên Polar. */
window.SP.codesView = ({ render, live }) => {
  const { t, el, admin, clock, number, money, table } = window.SP;
  const ALL = 'organization';
  const GROUPS = { 'super-prompt': 'Super Prompt', korean: 'Korean Course', other: null };
  const EMPTY = { code: '', type: 'percentage', value: '', limit: '', ends: '', scope: ALL };
  const state = { data: null, failed: false, feed: null, feedError: null, feedBusy: false, busy: false, note: null, form: { ...EMPTY } };
  /** Các phần tử vẽ lại tại chỗ khi danh sách sản phẩm đổi, để không mất chữ đang gõ. */
  let parts = null;
  const known = new Set(['missing_polar_discount_scope', 'missing_polar_product_scope', 'unknown_product', 'no_price', 'bad_scope', 'polar_unauthorized', 'polar_not_configured', 'polar_unavailable', 'polar_rejected', 'duplicate_code', 'not_created', 'missing_on_polar',
    'changed_on_polar', 'still_on_polar', 'code_busy', 'bad_code', 'bad_value', 'amount_too_high', 'bad_limit', 'bad_dates']);
  const why = (code, detail = '') => (known.has(code) ? t(`cerr_${code}`, { d: detail }) : t('saveFail'));
  const blank = (key) => el('p', { class: 'blank' }, t(key));

  /** Lỗi thì bỏ danh sách cũ: không cho chọn theo dữ liệu mà Polar không xác nhận. */
  async function loadFeed(force = false) {
    if (state.feedBusy) return;
    state.feedBusy = true;
    drawFeed();
    try { state.feed = await admin(`/polar/products${force ? '?refresh=1' : ''}`); state.feedError = null; } catch (error) { state.feed = null; state.feedError = error.message; }
    state.feedBusy = false;
    drawFeed();
  }
  async function load() {
    const codes = admin('/prompt-codes').then((data) => { state.data = data; state.failed = false; }, () => { state.failed = true; });
    await Promise.all([codes, loadFeed()]);
    render();
  }
  // Sản phẩm mới trên Polar tự hiện ra khi mục này đang mở.
  const poll = () => { if (!document.hidden && parts?.select.isConnected) void loadFeed(); };
  setInterval(poll, 60_000);
  document.addEventListener('visibilitychange', poll);
  async function act(run, done) {
    if (state.busy) return;
    state.busy = true;
    state.note = null;
    render();
    try { const result = await run(); state.note = { ok: true, text: typeof done === 'function' ? done(result) : done }; } catch (error) { state.note = { ok: false, text: why(error.message, error.data?.detail) }; }
    live(state.note.text);
    await load();
    state.busy = false;
    render();
  }

  const whole = (text) => (/^\d+$/.test(text) ? Number(text) : NaN);
  const chosen = () => state.feed?.products.find((item) => item.id === state.form.scope);
  /** Loại tiền của mã số tiền: theo sản phẩm đã chọn; mã cho mọi sản phẩm tính bằng VND. */
  const currency = () => (state.form.scope === ALL ? 'VND' : chosen()?.currency ?? 'VND');
  const decimals = () => new Intl.NumberFormat('en', { style: 'currency', currency: currency() }).resolvedOptions().maximumFractionDigits;
  /** Số gửi lên server: phần trăm nguyên, hoặc số tiền theo đơn vị nhỏ nhất (đồng, cent). */
  function units() {
    const text = state.form.value;
    if (state.form.type === 'percentage' || !decimals()) return whole(text);
    return /^\d+(\.\d{1,2})?$/.test(text) ? Math.round(Number(text) * 100) : NaN;
  }
  /** Số tiền khách còn phải trả, để người tạo thấy ngay trước khi bấm. Polar mới là nơi tính thật. */
  function pays() {
    const product = chosen();
    const value = units();
    if (state.form.scope === ALL) return state.form.type === 'fixed' ? t('codeOnlyVnd') : '';
    if (!product?.amount || !(value >= 1)) return '';
    const left = state.form.type === 'percentage' ? product.amount - Math.round((product.amount * value) / 100) : product.amount - value;
    return left < 0 || (left === 0 && state.form.type === 'fixed') ? '' : t('codePays', { a: money(left, product.currency), b: money(product.amount, product.currency) });
  }
  function submit(event) {
    event.preventDefault();
    const { code, type, limit, ends, scope } = state.form;
    void act(async () => {
      const made = await admin('/prompt-codes', { code: code.trim().toUpperCase(), type, value: units(), ...(scope === ALL ? { scope } : { product_ids: [scope] }), maxRedemptions: limit === '' ? null : whole(limit) || 0,
        // Hết ngày đã chọn theo giờ của máy đang dùng.
        endsAt: ends ? Math.floor(new Date(`${ends}T23:59:59`).getTime() / 1000) : null });
      state.form = { ...EMPTY, type, scope };
      return made;
    }, (made) => t('codeMade', { c: made.code }));
  }
  const label = (item) => `${item.group === 'korean' ? '[Korean Course] ' : ''}${item.name}${item.onSale ? '' : ` (${t('codeNotOnSale')})`}`;
  function scopeOptions() {
    const { feed, form: { scope } } = state;
    const option = (value, text, props = {}) => el('option', { value, selected: value === scope, ...props }, text);
    const groups = Object.entries(GROUPS).map(([key, name]) => [name ?? t('codeOther'), (feed?.products ?? []).filter((item) => item.group === key)]).filter(([, items]) => items.length);
    // Sản phẩm đang chọn vừa biến mất: giữ nguyên lựa chọn đó, không tự chuyển thành mọi sản phẩm.
    const gone = scope !== ALL && !chosen();
    return [option(ALL, t('codeAll')), gone ? option(scope, t(feed ? 'codeGoneProduct' : 'codeFeedWait'), { disabled: true }) : null,
      ...groups.map(([name, items]) => el('optgroup', { label: name }, ...items.map((item) => option(item.id, label(item)))))].filter(Boolean);
  }
  const time = (sec) => new Intl.DateTimeFormat(document.documentElement.lang, { timeStyle: 'medium' }).format(sec * 1000);
  function drawFeed() {
    if (!parts) return;
    const { feed, feedError, feedBusy } = state;
    // Chỉ vẽ lại khi danh sách đổi, để ô chọn đang mở không bị đóng.
    const drawn = JSON.stringify([feed?.products, state.form.scope]);
    if (parts.drawn !== drawn) { parts.drawn = drawn; parts.select.replaceChildren(...scopeOptions()); }
    parts.select.disabled = !feed;
    parts.refresh.disabled = feedBusy;
    parts.create.disabled = state.busy || !feed || (state.form.scope !== ALL && !chosen());
    parts.status.classList.toggle('bad', Boolean(feedError));
    parts.status.textContent = feedError ? why(feedError) : feed ? t('codeFeed', { n: number(feed.products.length), t: time(feed.fetchedAt) }) : t('loading');
    parts.preview.textContent = pays();
  }
  function form() {
    const { form: values } = state;
    const preview = el('p', { class: 'lead', id: 'codePays' }, pays());
    const field = (label, control) => el('label', { class: 'field' }, el('span', {}, label), control);
    const input = (name, props) => el('input', { id: `code-${name}`, autocomplete: 'off', value: values[name], ...props, oninput: (event) => { values[name] = event.target.value; preview.textContent = pays(); } });
    const select = (name, options) => el('select', { id: `code-${name}`, onchange: (event) => { values[name] = event.target.value; render(); } }, ...options.map(([value, label]) => el('option', { value, selected: values[name] === value }, label)));
    const scope = select('scope', []);
    const refresh = el('button', { type: 'button', class: 'btn plain', onclick: () => void loadFeed(true) }, t('codeRefresh'));
    const status = el('p', { class: 'lead', id: 'codeFeed', role: 'status' });
    const create = el('button', { class: 'btn' }, t('codeCreate'));
    parts = { select: scope, refresh, status, create, preview };
    const nodes = [el('form', { class: 'settings codes', onsubmit: submit },
      field(t('codeCol'), input('code', { class: 'upper', placeholder: t('codeHint'), maxlength: 32, pattern: '[A-Za-z0-9]{3,32}', title: t('cerr_bad_code'), spellcheck: 'false' })),
      field(t('codeType'), select('type', [['percentage', t('codePercent')], ['fixed', t('codeAmount', { c: currency() })]])),
      field(t('codeValue'), input('value', { type: 'number', required: true, ...(values.type === 'percentage' ? { min: 1, step: 1, max: 100 } : decimals() ? { min: 0.01, step: 0.01 } : { min: 1, step: 1 }) })),
      field(t('codeLimit'), input('limit', { type: 'number', min: 1, step: 1 })),
      field(t('codeEnds'), input('ends', { type: 'date' })),
      el('div', { class: 'scope' }, field(t('codeScope'), scope), refresh, status),
      create), preview];
    drawFeed();
    return nodes;
  }

  const STATUS = { synced: [' on', 'codeSynced'], disabled: ['', 'codeDisabled'], error: [' bad', 'codeError'], pending: [' warn', 'codePending'] };
  /** Tên lấy theo danh sách hiện tại nếu còn bán, không thì theo tên đã lưu lúc tạo. */
  function applies(row) {
    if (!row.products.length) return t('codeAllShort');
    const text = row.products.map(({ id, name }) => { const item = state.feed?.products.find((one) => one.id === id); return item ? label(item) : name || `${id.slice(0, 8)}…`; }).join(', ');
    return el('span', { class: 'path', title: text }, text);
  }
  function line(row) {
    const [dot, label] = STATUS[row.status];
    const copy = () => navigator.clipboard.writeText(row.code).then(() => t('codeCopied', { c: row.code }), () => t('saveFail')).then((text) => live(text));
    const off = () => { if (window.confirm(t('codeOffSure', { c: row.code }))) void act(() => admin(`/prompt-codes/${row.id}`, {}, 'DELETE'), t('codeGone', { c: row.code })); };
    return [el('b', {}, row.code), t(row.kind === 'percentage' ? 'codePercent' : 'codeAmountShort'), row.kind === 'percentage' ? `${number(row.value / 100)}%` : money(row.value, row.currency), applies(row),
      `${number(row.redemptions)} / ${row.maxRedemptions === null ? '∞' : number(row.maxRedemptions)}`, row.endsAt === null ? t('codeNever') : clock(row.endsAt),
      el('span', { title: row.polarId ?? '' }, row.polarId ? `${row.polarId.slice(0, 8)}…` : '–'),
      el('span', { class: 'tag', title: row.error ? why(row.error) : '' }, el('i', { class: `dot${dot}` }), t(label)),
      el('span', { class: 'acts' }, el('button', { type: 'button', class: 'link', 'aria-label': `${t('codeCopy')}: ${row.code}`, onclick: copy }, t('codeCopy')),
        el('button', { type: 'button', class: 'link', disabled: state.busy || row.status === 'disabled' || row.status === 'pending', 'aria-label': `${t('codeOff')}: ${row.code}`, onclick: off }, t('codeOff')))];
  }

  function view() {
    const { data } = state;
    if (!data) return [blank(state.failed ? 'loadFail' : 'loading')];
    // Dòng báo luôn giữ chỗ, nên hiện hay ẩn cũng không đẩy bảng đi.
    const note = state.note ?? (data.polarError ? { ok: false, text: why(data.polarError) } : null);
    const broken = data.codes.filter((row) => row.status === 'error' && row.error !== data.polarError);
    return [
      el('h2', {}, t('codeNew')), el('p', { class: 'lead' }, t('codesLead')), ...form(),
      el('div', { class: 'code-note' }, note ? el('p', { class: `notice${note.ok ? '' : ' warn'}`, role: 'status' }, note.text) : null),
      el('h2', {}, t('codeList')),
      data.codes.length ? table([t('codeCol'), t('codeType'), t('codeValue'), t('codeScope'), t('codeUsed'), t('codeExpiry'), 'Polar ID', t('colStatus'), t('colAction')], data.codes.map(line)) : blank('noCodes'),
      ...broken.map((row) => el('p', { class: 'lead' }, `${row.code}: ${why(row.error)}`)),
    ];
  }
  return { load, view };
};
