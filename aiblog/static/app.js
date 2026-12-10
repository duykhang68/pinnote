/*
 * AIBLOG client — chỉ hai việc: copy code và tìm kiếm tĩnh.
 * Không framework, không network ngoài same-origin, không thay đổi layout.
 */
(() => {
  'use strict';

  const normalize = (value) =>
    String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .toLowerCase();

  const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function appendHighlighted(parent, text, tokens) {
    if (!tokens.length) {
      parent.appendChild(document.createTextNode(text));
      return;
    }
    const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
    let last = 0;
    for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
      if (match.index > last) parent.appendChild(document.createTextNode(text.slice(last, match.index)));
      const mark = document.createElement('mark');
      mark.textContent = match[0];
      parent.appendChild(mark);
      last = match.index + match[0].length;
      if (pattern.lastIndex === match.index) pattern.lastIndex += 1;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }

  function setupCopyButtons() {
    const buttons = document.querySelectorAll('[data-copy]');
    if (!buttons.length) return;
    const fallbackCopy = (text) => {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      document.body.appendChild(area);
      area.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      area.remove();
      return ok;
    };

    buttons.forEach((button) => {
      button.addEventListener('click', async () => {
        const block = button.closest('.code-block');
        const code = block ? block.querySelector('pre code') : null;
        if (!code) return;
        const text = code.innerText.replace(/\n$/, '');
        let copied = false;
        if (navigator.clipboard && window.isSecureContext) {
          try {
            await navigator.clipboard.writeText(text);
            copied = true;
          } catch {
            copied = false;
          }
        }
        if (!copied) copied = fallbackCopy(text);
        if (!copied) return;
        const original = button.textContent;
        button.textContent = button.dataset.copied || 'COPIED';
        button.classList.add('is-copied');
        window.setTimeout(() => {
          button.textContent = original;
          button.classList.remove('is-copied');
        }, 1500);
      });
    });
  }

  function setupSearch() {
    const root = document.querySelector('[data-search-results]');
    if (!root) return;
    const form = root.closest('.layout')?.querySelector('.search-form') || document.querySelector('.search-form');
    const input = form ? form.querySelector('input[name="q"]') : null;
    const status = document.querySelector('[data-search-status]');
    if (!input || !status) return;

    const indexUrl = root.dataset.index || '/assets/search-vi.json';
    const loadingLabel = root.dataset.loading || 'Loading…';
    const emptyLabel = root.dataset.empty || 'No results.';
    const errorLabel = root.dataset.error || 'Could not load search index.';
    const countTemplate = root.dataset.results || '0 results';
    let entries = [];
    let loaded = false;
    let loading = false;
    let failed = false;
    let timer = 0;

    const setStatus = (text) => {
      status.textContent = text || '';
    };

    const countLabel = (count) => String(countTemplate).replace(/\d+/, String(count));

    const renderEmpty = (message) => {
      root.replaceChildren();
      const box = document.createElement('div');
      box.className = 'search-empty';
      box.textContent = message;
      root.appendChild(box);
    };

    const render = (query) => {
      const raw = String(query || '').trim();
      const tokens = normalize(raw).split(/\s+/).filter(Boolean);
      if (!loaded) {
        renderEmpty(loading ? loadingLabel : emptyLabel);
        return;
      }
      if (failed) {
        renderEmpty(errorLabel);
        return;
      }
      if (!tokens.length) {
        setStatus('');
        root.replaceChildren();
        return;
      }

      const scored = entries
        .map((entry) => {
          const title = normalize(entry.title);
          const description = normalize(entry.description);
          const tags = normalize((entry.tags || []).join(' '));
          const body = normalize(entry.body);
          const haystack = `${title} ${description} ${tags} ${body}`;
          if (!tokens.every((token) => haystack.includes(token))) return null;
          let score = 0;
          for (const token of tokens) {
            if (title.includes(token)) score += 8;
            if (description.includes(token)) score += 4;
            if (tags.includes(token)) score += 3;
            if (body.includes(token)) score += 1;
          }
          return { entry, score };
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score || b.entry.date.localeCompare(a.entry.date))
        .slice(0, 50);

      setStatus(countLabel(scored.length));
      root.replaceChildren();
      if (!scored.length) {
        renderEmpty(emptyLabel);
        return;
      }

      const fragment = document.createDocumentFragment();
      for (const { entry } of scored) {
        const link = document.createElement('a');
        link.className = 'search-hit';
        link.href = entry.url;

        const title = document.createElement('h2');
        title.className = 'search-hit-title';
        appendHighlighted(title, entry.title, tokens);

        const description = document.createElement('p');
        description.className = 'search-hit-desc';
        appendHighlighted(description, entry.description, tokens);

        const meta = document.createElement('div');
        meta.className = 'search-hit-meta';
        const date = document.createElement('span');
        date.textContent = entry.dateLabel;
        const reading = document.createElement('span');
        reading.textContent = entry.reading;
        const tags = document.createElement('span');
        tags.textContent = (entry.tags || []).join(' / ');
        meta.append(date, reading, tags);

        link.append(title, description, meta);
        fragment.appendChild(link);
      }
      root.appendChild(fragment);
    };

    const load = async () => {
      if (loading || loaded) return;
      loading = true;
      setStatus(loadingLabel);
      try {
        const response = await fetch(indexUrl, { credentials: 'same-origin' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        entries = Array.isArray(data) ? data : [];
        loaded = true;
        failed = false;
        render(input.value);
      } catch {
        failed = true;
        loaded = true;
        setStatus('');
        renderEmpty(errorLabel);
      } finally {
        loading = false;
      }
    };

    const updateUrl = (value) => {
      const url = new URL(window.location.href);
      if (value) url.searchParams.set('q', value);
      else url.searchParams.delete('q');
      window.history.replaceState(null, '', url);
    };

    input.addEventListener('input', () => {
      window.clearTimeout(timer);
      const value = input.value;
      updateUrl(value);
      timer = window.setTimeout(() => render(value), 90);
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      updateUrl(input.value);
      render(input.value);
    });

    const initial = new URLSearchParams(window.location.search).get('q') || '';
    input.value = initial;
    if (initial) {
      load().then(() => render(initial));
    } else {
      load();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      setupCopyButtons();
      setupSearch();
    });
  } else {
    setupCopyButtons();
    setupSearch();
  }
})();
