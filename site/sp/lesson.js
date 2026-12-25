/*
 * Bộ vẽ bài học tiếng Hàn, dùng chung cho trang quản trị và trang khách đã thuê.
 * Bố cục theo thể thức văn bản của Nghị định 30/2020/NĐ-CP: I. rồi 1. rồi a) rồi gạch đầu dòng.
 * Bảng Markdown thành khung ASCII. Mọi chữ đi qua textContent nên không bao giờ thành mã HTML.
 */
(() => {
  const { t, el, money, hours } = window.SP;
  /** Thứ tự chữ cái tiếng Việt, có đ và không có f, j, w, z. */
  const LETTERS = [...'abcdđeghiklmnopqrstuvxy'];
  const roman = (n) => [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].reduce((text, [value, sign]) => { while (n >= value) { text += sign; n -= value; } return text; }, '');
  /** Ký hiệu của cấp 1, 2, 3 (dưới mục La Mã). */
  const labelOf = (level, n) => (level === 1 ? `${n}.` : level === 2 && LETTERS[n - 1] ? `${LETTERS[n - 1]})` : '-');
  /** Số thứ tự người soạn đã gõ ở đầu đề mục: bỏ đi vì bộ vẽ tự đánh số. */
  const bare = (text) => text.replace(/^(?:(?:\d+|[IVX]+)[.)]\s+|[a-zđ]\)\s+|[①-⑳]\s*)/, '').replace(/\s+#+$/, '').trim();

  // --- Đọc Markdown thành danh sách khối ---
  const cellsOf = (line) => line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').replace(/<br\s*\/?>/gi, ' ').trim());
  function outline(text) {
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    // Dòng "# Tên bài" ở đầu trùng với tiêu đề của trang.
    const first = lines.findIndex((line) => line.trim());
    if (/^#\s/.test(lines[first] ?? '') && lines.slice(first + 1).some((line) => line.trim())) lines.splice(0, first + 1);
    const blocks = [];
    const count = [0, 0, 0];
    let base = 1;
    let list = [];
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) continue;
      const fence = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
      if (fence) {
        const body = [];
        for (i += 1; i < lines.length && !lines[i].trim().startsWith(fence); i += 1) body.push(lines[i]);
        blocks.push({ kind: 'pre', text: body.join('\n') });
        list = [];
        continue;
      }
      if (trimmed.startsWith('|')) {
        const rows = [];
        for (; i < lines.length && lines[i].trim().startsWith('|'); i += 1) if (!/^[\s|:]*-[\s|:-]*$/.test(lines[i])) rows.push(cellsOf(lines[i]));
        i -= 1;
        if (rows.length) blocks.push({ kind: 'table', rows });
        list = [];
        continue;
      }
      if (/^([-*_])(?:\s*\1){2,}$/.test(trimmed)) { list = []; continue; }
      const head = /^(#{1,6})\s+(.*)$/.exec(trimmed);
      if (head) {
        const level = Math.min(2, Math.max(0, head[1].length - 2));
        count[level] += 1;
        count.fill(0, level + 1);
        blocks.push({ kind: 'head', level, label: level ? labelOf(level, count[level]) : `${roman(count[0])}.`, text: bare(head[2]) });
        base = level + 1;
        list = [];
        continue;
      }
      if (trimmed.startsWith('>')) {
        const said = trimmed.replace(/^>\s?/, '').trim();
        const last = blocks[blocks.length - 1];
        if (last?.kind === 'quote' && lines[i - 1].trim().startsWith('>')) last.lines.push(said); else blocks.push({ kind: 'quote', lines: [said] });
        list = [];
        continue;
      }
      const item = /^(\s*)(?:[-*+•]|(\d+)[.)])\s+(.*)$/.exec(line);
      if (item) {
        const indent = item[1].replace(/\t/g, '    ').length;
        while (list.length && list[list.length - 1].indent > indent) list.pop();
        let here = list[list.length - 1];
        if (!here || here.indent < indent) {
          // Ý nằm trong một ý có đánh số thì đánh số tiếp ở cấp dưới; ý rời thì là gạch đầu dòng.
          const level = here ? here.level + 1 : base;
          here = { indent, level, nested: Boolean(here?.numbered), numbered: Boolean(here?.numbered || item[2]), items: [] };
          list.push(here);
        }
        const n = here.nested ? here.items.length + 1 : Number(item[2]);
        const block = { kind: 'item', level: here.level, label: item[2] || here.nested ? labelOf(here.level, n) : '-', text: item[3].trim() };
        here.items.push(block);
        // Chỉ có một ý con thì không cần a).
        if (here.nested && here.level === 2) here.items[0].label = here.items.length > 1 ? labelOf(2, 1) : '-';
        blocks.push(block);
        continue;
      }
      const last = blocks[blocks.length - 1];
      if (list.length && /^\s{2,}/.test(line) && last?.kind === 'item') { last.text += ` ${trimmed}`; continue; }
      list = [];
      blocks.push({ kind: 'p', text: trimmed });
    }
    return blocks;
  }

  // --- Khung ASCII. Chữ Hàn và chữ Hán chiếm hai ô, phải tính trước khi canh cột. ---
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('vi') : null;
  const glyphs = (text) => (segmenter ? Array.from(segmenter.segment(text), ({ segment }) => segment) : [...text]);
  const LATIN = /^[\u0020-\u024f\u1e00-\u1eff]/;
  const WIDE = /^(?:[\u1100-\u115f\u2460-\u24ff\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Emoji_Presentation}|\p{Extended_Pictographic}\ufe0f)/u;
  const cellsWide = (glyph) => (WIDE.test(glyph) ? 2 : 1);
  const widthOf = (text) => glyphs(text).reduce((sum, glyph) => sum + cellsWide(glyph), 0);
  const plain = (text) => text.replace(/`([^`]+)`/g, '$1').replace(/\*\*(.+?)\*\*/g, '$1').replace(/(^|[^*])\*([^*\s](?:[^*]*[^*\s])?)\*/g, '$1$2').normalize('NFC');
  /** Ngắt dòng theo từ; từ dài hơn cả cột thì cắt. */
  function wrap(text, width) {
    const lines = [''];
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const last = lines[lines.length - 1];
      if (last && widthOf(last) + 1 + widthOf(word) <= width) { lines[lines.length - 1] = `${last} ${word}`; continue; }
      if (last) lines.push('');
      for (const glyph of glyphs(word)) {
        if (widthOf(lines[lines.length - 1]) + cellsWide(glyph) > width) lines.push('');
        lines[lines.length - 1] += glyph;
      }
    }
    return lines;
  }
  /** rows[0] là hàng tiêu đề. limit: số ô tối đa của cả khung; ô dài thì xuống dòng trong cột. */
  function wire(rows, limit = 92) {
    const columns = Math.max(...rows.map((row) => row.length));
    const cells = rows.map((row, line) => Array.from({ length: columns }, (_, i) => (line ? plain(row[i] ?? '') : plain(row[i] ?? '').toLocaleUpperCase('vi'))));
    const widths = Array.from({ length: columns }, (_, i) => Math.max(1, ...cells.map((row) => widthOf(row[i]))));
    const room = limit - 3 * columns - 1;
    while (widths.reduce((sum, width) => sum + width, 0) > room && Math.max(...widths) > 8) widths[widths.indexOf(Math.max(...widths))] -= 1;
    const wrapped = cells.map((row) => row.map((cell, i) => wrap(cell, widths[i])));
    const rule = `+${widths.map((width) => '-'.repeat(width + 2)).join('+')}+`;
    const draw = (row) => Array.from({ length: Math.max(...row.map((cell) => cell.length)) }, (_, line) => `|${row.map((cell, i) => ` ${cell[line] ?? ''}${' '.repeat(widths[i] - widthOf(cell[line] ?? ''))} `).join('|')}|`);
    const [head, ...body] = wrapped.map(draw);
    // Có ô nhiều dòng thì kẻ ngang giữa các hàng để không lẫn.
    const split = body.some((row) => row.length > 1);
    return [rule, ...head, ...(body.length ? [rule, ...body.flatMap((row, i) => (split && i ? [rule, ...row] : row))] : []), rule];
  }
  /** Mỗi ký tự ngoài bảng Latin nằm trong một ô rộng đúng 1ch hoặc 2ch, nên cột thẳng dù máy dùng phông nào. */
  function grid(lines) {
    const nodes = [];
    let run = '';
    for (const glyph of glyphs(lines.join('\n'))) {
      if (glyph === '\n' || LATIN.test(glyph)) { run += glyph; continue; }
      if (run) nodes.push(run);
      run = '';
      nodes.push(el('span', { class: cellsWide(glyph) === 2 ? 'w2' : 'w1' }, glyph));
    }
    return run ? [...nodes, run] : nodes;
  }
  /** Khung cuộn ngang được bằng tay và bằng phím. Trình đọc màn hình bỏ qua các ký tự kẻ khung của bảng. */
  const frame = (label, lines, hidden = false) => el('pre', { class: 'wire', role: 'region', tabindex: '0', 'aria-label': label }, el('code', hidden ? { 'aria-hidden': 'true' } : {}, ...grid(lines)));
  function tableOf(rows) {
    const [head, ...body] = rows.map((row) => row.map(plain));
    return el('div', { class: 'tableau' }, frame(t('krTable', { c: head.join(', ') }), wire(rows), true),
      el('ul', { class: 'sr' }, ...body.map((row) => el('li', {}, row.map((cell, i) => (head[i] ? `${head[i]}: ${cell}` : cell)).join('; ')))));
  }
  /** Khối mã có kẻ khung thì giữ nguyên từng cột; khối chữ (email, đoạn văn mẫu) thì tự xuống dòng. */
  const preOf = (text) => (/[|\u2500-\u257f]|\+-/.test(text) ? frame(t('krDiagram'), text.split('\n')) : el('pre', { class: 'sample' }, el('code', {}, text)));

  // --- Dựng DOM ---
  /** **đậm**, *nghiêng*, `mã`. Đậm quá 60 ký tự là cả câu dài nên để chữ thường. */
  function inline(text) {
    return text.split(/(`[^`]+`|\*\*.+?\*\*|\*[^*\s](?:[^*]*[^*\s])?\*)/).filter(Boolean).flatMap((part) => {
      if (/^`[^`]+`$/.test(part)) return [el('code', {}, part.slice(1, -1))];
      if (/^\*\*.+\*\*$/.test(part)) return [...part].length - 4 > 60 ? inline(part.slice(2, -2)) : [el('strong', {}, ...inline(part.slice(2, -2)))];
      if (/^\*[^*]+\*$/.test(part)) return [el('em', {}, ...inline(part.slice(1, -1)))];
      return [part];
    });
  }
  const numbered = (tag, name, block) => el(tag, { class: name }, el('span', { class: 'n' }, block.label), ' ', el('span', {}, ...inline(block.text)));
  const DRAW = {
    head: (block) => numbered(`h${block.level + 2}`, `s${block.level}`, block),
    item: (block) => numbered('p', `i${Math.min(block.level, 4)}`, block),
    p: (block) => el('p', /^\*\*[^*]+\*\*:?$/.test(block.text) ? { class: 'mini' } : {}, ...inline(block.text)),
    quote: (block) => el('blockquote', {}, ...block.lines.filter(Boolean).map((line) => el('p', {}, ...inline(line)))),
    table: (block) => tableOf(block.rows),
    pre: (block) => preOf(block.text),
  };
  const lessonBody = (text) => el('div', { class: 'body lesson', lang: 'vi' }, ...outline(text).map((block) => DRAW[block.kind](block)));

  /** Phần đầu bài học. more: các dòng riêng của từng trang, dạng [nhãn, giá trị]. */
  const lessonFacts = (lesson, more = []) => el('dl', { class: 'sheet' }, ...[['krCode', lesson.id], ['krLevel', lesson.level], ['fTopic', lesson.topic], ['krHours', hours(lesson.hours)], ['krPrice', money(lesson.price, 'VND')],
    ['krDrm', t(lesson.drm ? 'on' : 'off')], ...more].map(([label, value]) => el('div', {}, el('dt', {}, t(label)), el('dd', {}, value || '–'))));

  Object.assign(window.SP, { outline, wire, lessonBody, lessonFacts });
})();
