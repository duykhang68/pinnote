/* Mục Prompt code: tạo, đối chiếu và tắt mã giảm giá trên Polar. "Đã đồng bộ" chỉ hiện khi server vừa thấy mã trên Polar. */
window.SP.codesView = ({ render, live }) => {
  const { t, el, admin, clock, number, money, table } = window.SP;
  const EMPTY = { code: '', type: 'percentage', value: '', limit: '', ends: '', scope: 'product' };
  const state = { data: null, failed: false, busy: false, note: null, form: { ...EMPTY } };
  const known = new Set(['missing_polar_discount_scope', 'polar_unauthorized', 'polar_not_configured', 'polar_unavailable', 'polar_rejected', 'duplicate_code', 'not_created', 'missing_on_polar',
    'changed_on_polar', 'still_on_polar', 'no_plan', 'code_busy', 'bad_code', 'bad_value', 'amount_too_high', 'bad_limit', 'bad_dates']);
  const why = (code, detail = '') => (known.has(code) ? t(`cerr_${code}`, { d: detail }) : t('saveFail'));
  const blank = (key) => el('p', { class: 'blank' }, t(key));

  async function load() {
    try { state.data = await admin('/prompt-codes'); state.failed = false; } catch { state.failed = true; }
    render();
  }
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
  /** Số tiền khách còn phải trả, để người tạo thấy ngay trước khi bấm. Polar mới là nơi tính thật. */
  function pays() {
    const { plan } = state.data;
    const value = whole(state.form.value);
    if (!plan || !(value >= 1)) return '';
    const left = state.form.type === 'percentage' ? plan.amount - Math.round((plan.amount * value) / 100) : plan.amount - value;
    return left < 0 || (left === 0 && state.form.type === 'fixed') ? '' : t('codePays', { a: money(left, plan.currency), b: money(plan.amount, plan.currency) });
  }
  function submit(event) {
    event.preventDefault();
    const { code, type, value, limit, ends, scope } = state.form;
    void act(async () => {
      const made = await admin('/prompt-codes', { code: code.trim().toUpperCase(), type, value: whole(value), scope, maxRedemptions: limit === '' ? null : whole(limit) || 0,
        // Hết ngày đã chọn theo giờ của máy đang dùng.
        endsAt: ends ? Math.floor(new Date(`${ends}T23:59:59`).getTime() / 1000) : null });
      state.form = { ...EMPTY, type, scope };
      return made;
    }, (made) => t('codeMade', { c: made.code }));
  }
  function form() {
    const { form: values, data: { plan } } = state;
    const preview = el('p', { class: 'lead', id: 'codePays' }, pays());
    const field = (label, control) => el('label', { class: 'field' }, el('span', {}, label), control);
    const input = (name, props) => el('input', { id: `code-${name}`, autocomplete: 'off', value: values[name], ...props, oninput: (event) => { values[name] = event.target.value; preview.textContent = pays(); } });
    const select = (name, options) => el('select', { id: `code-${name}`, onchange: (event) => { values[name] = event.target.value; render(); } }, ...options.map(([value, label]) => el('option', { value, selected: values[name] === value }, label)));
    return [el('form', { class: 'settings codes', onsubmit: submit },
      field(t('codeCol'), input('code', { class: 'upper', placeholder: t('codeHint'), maxlength: 32, pattern: '[A-Za-z0-9]{3,32}', title: t('cerr_bad_code'), spellcheck: 'false' })),
      field(t('codeType'), select('type', [['percentage', t('codePercent')], ['fixed', t('codeAmount', { c: plan?.currency ?? '' })]])),
      field(t('codeValue'), input('value', { type: 'number', required: true, min: 1, step: 1, max: values.type === 'percentage' ? 100 : (plan?.amount ?? 2) - 1 })),
      field(t('codeLimit'), input('limit', { type: 'number', min: 1, step: 1 })),
      field(t('codeEnds'), input('ends', { type: 'date' })),
      field(t('codeScope'), select('scope', [['product', plan?.name ?? ''], ['organization', t('codeAll')]])),
      el('button', { class: 'btn', disabled: state.busy || !plan }, t('codeCreate'))), preview];
  }

  const STATUS = { synced: [' on', 'codeSynced'], disabled: ['', 'codeDisabled'], error: [' bad', 'codeError'], pending: [' warn', 'codePending'] };
  function line(row) {
    const [dot, label] = STATUS[row.status];
    const copy = () => navigator.clipboard.writeText(row.code).then(() => t('codeCopied', { c: row.code }), () => t('saveFail')).then((text) => live(text));
    const off = () => { if (window.confirm(t('codeOffSure', { c: row.code }))) void act(() => admin(`/prompt-codes/${row.id}`, {}, 'DELETE'), t('codeGone', { c: row.code })); };
    return [el('b', {}, row.code), t(row.kind === 'percentage' ? 'codePercent' : 'codeAmountShort'), row.kind === 'percentage' ? `${number(row.value / 100)}%` : money(row.value, row.currency),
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
      data.codes.length ? table([t('codeCol'), t('codeType'), t('codeValue'), t('codeUsed'), t('codeExpiry'), 'Polar ID', t('colStatus'), t('colAction')], data.codes.map(line)) : blank('noCodes'),
      ...broken.map((row) => el('p', { class: 'lead' }, `${row.code}: ${why(row.error)}`)),
    ];
  }
  return { load, view };
};
