/**
 * Markdown renderer tối giản, an toàn (escape mọi HTML đầu vào) và đủ dùng
 * cho các bài kỹ thuật: heading, đoạn văn, list, quote, bảng, code fence,
 * inline code, link, bold/italic.
 */

import { escapeHtml, tagSlug, ui } from './config.mjs';
import { highlightLines } from './highlight.mjs';

function sanitizeHref(raw) {
  const url = String(raw || '').trim();
  if (!url) return '';
  if (/^(https?:\/\/|mailto:)/i.test(url)) return url;
  if (url.startsWith('/') || url.startsWith('#')) return url;
  return '';
}

function inline(text, locale) {
  const codeSpans = [];
  let value = String(text).replace(/`([^`]+)`/g, (_m, code) => {
    const token = `\u0000CODE${codeSpans.length}\u0000`;
    codeSpans.push(`<code>${escapeHtml(code)}</code>`);
    return token;
  });

  value = escapeHtml(value);

  value = value.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_m, label, href, title) => {
    const safe = sanitizeHref(href);
    if (!safe) return label;
    const external = /^https?:\/\//i.test(safe);
    const attrs = external ? ' rel="noopener noreferrer"' : '';
    const titleAttr = title ? ` title="${title}"` : '';
    return `<a href="${safe}"${titleAttr}${attrs}>${label}</a>`;
  });

  value = value.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  value = value.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  value = value.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');

  return value.replace(/\u0000CODE(\d+)\u0000/g, (_m, index) => codeSpans[Number(index)] ?? '');
}

function uniqueHeadingId(text, state) {
  const base =
    String(text)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 72) || 'section';
  const count = state.headingIds.get(base) ?? 0;
  state.headingIds.set(base, count + 1);
  return count === 0 ? base : `${base}-${count + 1}`;
}

function renderCodeBlock(code, language, locale) {
  const lang = (language || 'text').trim().toLowerCase() || 'text';
  const lines = highlightLines(code, lang);
  const copy = ui(locale).copy;
  const copied = ui(locale).copied;
  const copyAria = ui(locale).copyAria;
  return [
    `<div class="code-block">`,
    `<div class="code-head"><span class="code-lang">${escapeHtml(lang)}</span>`,
    `<button class="copy-button" type="button" data-copy data-copied="${escapeHtml(copied)}" aria-label="${escapeHtml(copyAria)}">${escapeHtml(copy)}</button></div>`,
    `<pre><code>${lines.map((line) => `<span class="code-line">${line}</span>`).join('')}</code></pre>`,
    `</div>`,
  ].join('');
}

function isTableSeparator(line) {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

function splitTableRow(line) {
  let value = line.trim();
  if (value.startsWith('|')) value = value.slice(1);
  if (value.endsWith('|')) value = value.slice(0, -1);
  return value.split('|').map((cell) => cell.trim());
}

function renderTable(header, rows, locale) {
  const head = splitTableRow(header)
    .map((cell) => `<th>${inline(cell, locale)}</th>`)
    .join('');
  const body = rows
    .map((row) => `<tr>${splitTableRow(row).map((cell) => `<td>${inline(cell, locale)}</td>`).join('')}</tr>`)
    .join('');
  return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function renderBlocks(lines, locale, state) {
  const out = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = /^```(\S*)\s*$/.exec(line);
    if (fence) {
      const language = fence[1] || 'text';
      index += 1;
      const code = [];
      while (index < lines.length && !/^```\s*$/.test(lines[index])) {
        code.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      out.push(renderCodeBlock(code.join('\n'), language, locale));
      continue;
    }

    const heading = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2];
      const id = uniqueHeadingId(text, state);
      const anchor = level >= 2 && level <= 3
        ? `<a class="heading-anchor" href="#${id}" aria-label="${escapeHtml(locale === 'vi' ? 'Liên kết tới mục này' : 'Link to this section')}">#</a>`
        : '';
      out.push(`<h${level} id="${id}">${inline(text, locale)}${anchor}</h${level}>`);
      index += 1;
      continue;
    }

    if (/^\s*(?:---|\*\*\*|___)\s*$/.test(line)) {
      out.push('<hr>');
      index += 1;
      continue;
    }

    if (line.includes('|') && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
      const header = line;
      index += 2;
      const rows = [];
      while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
        rows.push(lines[index]);
        index += 1;
      }
      out.push(renderTable(header, rows, locale));
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const quote = [];
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        quote.push(lines[index].replace(/^\s*>\s?/, ''));
        index += 1;
      }
      out.push(`<blockquote>${renderBlocks(quote, locale, state)}</blockquote>`);
      continue;
    }

    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const items = [];
      while (index < lines.length) {
        const match = ordered ? /^\s*\d+\.\s+(.*)$/.exec(lines[index]) : /^\s*[-*]\s+(.*)$/.exec(lines[index]);
        if (!match) break;
        let item = match[1];
        index += 1;
        while (index < lines.length && /^\s{2,}\S/.test(lines[index]) && !/^\s*[-*]\s+/.test(lines[index]) && !/^\s*\d+\.\s+/.test(lines[index])) {
          item += ` ${lines[index].trim()}`;
          index += 1;
        }
        items.push(`<li>${inline(item, locale)}</li>`);
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}>${items.join('')}</${tag}>`);
      continue;
    }

    const paragraph = [];
    while (index < lines.length && lines[index].trim()) {
      const current = lines[index];
      if (/^```/.test(current) || /^(#{1,6})\s+/.test(current) || /^\s*>\s?/.test(current) || /^\s*[-*]\s+/.test(current) || /^\s*\d+\.\s+/.test(current)) {
        break;
      }
      if (current.includes('|') && index + 1 < lines.length && isTableSeparator(lines[index + 1])) break;
      paragraph.push(current);
      index += 1;
    }
    if (paragraph.length) out.push(`<p>${inline(paragraph.join(' '), locale)}</p>`);
    else index += 1;
  }

  return out.join('\n');
}

/** Render Markdown thành HTML. `state` giữ id heading duy nhất trong một bài. */
export function renderMarkdown(markdown, options = {}) {
  const locale = options.locale === 'en' ? 'en' : 'vi';
  const state = { headingIds: new Map() };
  const normalized = String(markdown || '').replace(/\r\n?/g, '\n').trim();
  return renderBlocks(normalized.split('\n'), locale, state);
}

/** Bỏ Markdown để đếm từ và tạo search index. */
export function markdownToPlainText(markdown) {
  return String(markdown || '')
    .replace(/^---[\s\S]*?---\s*/, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countWords(text) {
  const cleaned = String(text || '').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

/** Slug thẻ dùng chung với URL /tags/<slug>/. */
export function tagToSlug(tag) {
  return tagSlug(tag);
}
