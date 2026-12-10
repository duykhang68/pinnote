/**
 * Syntax highlighter nhỏ, chạy lúc build, không phụ thuộc mạng hay thư viện
 * ngoài. Token nào không khớp sẽ được escape nguyên văn — an toàn với HTML.
 */

import { escapeHtml } from './config.mjs';

const JS_KEYWORDS = new Set([
  'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default',
  'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'from', 'function',
  'get', 'if', 'implements', 'import', 'in', 'instanceof', 'interface', 'let', 'new', 'null', 'of',
  'package', 'private', 'protected', 'public', 'readonly', 'return', 'satisfies', 'set', 'static',
  'super', 'switch', 'this', 'throw', 'true', 'try', 'type', 'typeof', 'undefined', 'var', 'void',
  'while', 'with', 'yield', 'string', 'number', 'boolean', 'unknown', 'never', 'object', 'any',
]);

const SQL_KEYWORDS = new Set([
  'select', 'from', 'where', 'insert', 'into', 'values', 'update', 'set', 'delete', 'create', 'table',
  'index', 'on', 'and', 'or', 'not', 'null', 'primary', 'key', 'foreign', 'references', 'join', 'left',
  'right', 'inner', 'outer', 'group', 'by', 'order', 'limit', 'offset', 'as', 'distinct', 'case',
  'when', 'then', 'else', 'end', 'sum', 'count', 'avg', 'min', 'max', 'with', 'returning', 'if',
  'exists', 'union', 'all', 'asc', 'desc', 'default', 'integer', 'text', 'real', 'blob',
]);

const PY_KEYWORDS = new Set([
  'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else',
  'except', 'False', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'None',
  'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'True', 'try', 'while', 'with', 'yield',
]);

const CSS_PROPS = new Set([
  'align-items', 'background', 'background-color', 'border', 'border-bottom', 'border-left', 'border-radius',
  'border-top', 'box-shadow', 'box-sizing', 'color', 'content', 'display', 'flex', 'font-family',
  'font-size', 'font-weight', 'gap', 'grid-template-columns', 'height', 'justify-content', 'letter-spacing',
  'line-height', 'margin', 'max-width', 'min-height', 'opacity', 'overflow', 'padding', 'position',
  'text-align', 'text-decoration', 'text-transform', 'top', 'transform', 'transition', 'width', 'z-index',
]);

const BASH_COMMANDS = new Set([
  'cd', 'curl', 'echo', 'export', 'git', 'grep', 'jq', 'node', 'npm', 'npx', 'pnpm', 'sed', 'set',
  'source', 'wrangler', 'yarn', 'bun', 'deno', 'python', 'python3', 'pip', 'uv', 'kubectl', 'docker',
  'make', 'openssl', 'dig', 'curl', 'cat', 'ls', 'mkdir', 'rm', 'cp', 'mv', 'chmod', 'test', 'time',
]);

function escapeToken(text) {
  return escapeHtml(text);
}

function highlightWithPattern(code, regex, classify) {
  let out = '';
  let last = 0;
  regex.lastIndex = 0;
  for (let match = regex.exec(code); match; match = regex.exec(code)) {
    const token = match[0];
    if (!token) {
      regex.lastIndex += 1;
      continue;
    }
    out += escapeToken(code.slice(last, match.index));
    const cls = classify(token, match);
    out += cls ? `<span class="${cls}">${escapeToken(token)}</span>` : escapeToken(token);
    last = match.index + token.length;
  }
  out += escapeToken(code.slice(last));
  return out;
}

function highlightJs(code) {
  const pattern = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|`(?:\\.|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b(?:const|let|var|function|return|if|else|for|while|class|new|import|from|export|async|await|try|catch|finally|throw|typeof|instanceof|interface|type|implements|extends|switch|case|break|continue|default|void|yield|as|satisfies|readonly|public|private|protected|static|get|set|in|of|this|super|true|false|null|undefined|string|number|boolean|unknown|never|object|any)\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*(?=\s*\()/g;
  return highlightWithPattern(code, pattern, (token) => {
    if (token.startsWith('//') || token.startsWith('/*')) return 'hl-com';
    if (token.startsWith('`') || token.startsWith("'") || token.startsWith('"')) return 'hl-str';
    if (/^\d/.test(token)) return 'hl-num';
    if (JS_KEYWORDS.has(token)) return 'hl-kw';
    if (/^[A-Za-z_$][\w$]*$/.test(token)) return 'hl-fn';
    return '';
  });
}

function highlightJsonWithKeys(code) {
  let out = '';
  let last = 0;
  const regex = /"(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"|\b(?:true|false|null)\b|-?\b\d+(?:\.\d+)?\b/g;
  for (let match = regex.exec(code); match; match = regex.exec(code)) {
    const token = match[0];
    out += escapeHtml(code.slice(last, match.index));
    const isKey = token.startsWith('"') && /^\s*:/.test(code.slice(match.index + token.length));
    if (isKey) out += `<span class="hl-prop">${escapeHtml(token)}</span>`;
    else if (token.startsWith('"')) out += `<span class="hl-str">${escapeHtml(token)}</span>`;
    else if (/^(true|false|null)$/.test(token)) out += `<span class="hl-kw">${escapeHtml(token)}</span>`;
    else out += `<span class="hl-num">${escapeHtml(token)}</span>`;
    last = match.index + token.length;
  }
  out += escapeHtml(code.slice(last));
  return out;
}

function highlightBash(code) {
  const pattern = /^#[^\n]*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b(?:cd|curl|echo|export|git|grep|jq|node|npm|npx|pnpm|sed|set|source|wrangler|yarn|bun|deno|python|python3|pip|uv|kubectl|docker|make|openssl|dig|cat|ls|mkdir|rm|cp|mv|chmod|test|time)\b|(?<=\s)--?[\w-]+/gm;
  return highlightWithPattern(code, pattern, (token) => {
    if (token.startsWith('#')) return 'hl-com';
    if (token.startsWith("'") || token.startsWith('"')) return 'hl-str';
    if (token.startsWith('-')) return 'hl-attr';
    if (BASH_COMMANDS.has(token)) return 'hl-fn';
    return '';
  });
}

function highlightHtml(code) {
  const pattern = /<!--[\s\S]*?-->|<\/?[A-Za-z][^>]*>/g;
  return highlightWithPattern(code, pattern, (token) => {
    if (token.startsWith('<!--')) return 'hl-com';
    return 'hl-tag';
  });
}

function highlightCss(code) {
  const pattern = /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[0-9a-fA-F]{3,8}\b|\b(?:align-items|background|background-color|border|border-bottom|border-left|border-radius|border-top|box-shadow|box-sizing|color|content|display|flex|font-family|font-size|font-weight|gap|grid-template-columns|height|justify-content|letter-spacing|line-height|margin|max-width|min-height|opacity|overflow|padding|position|text-align|text-decoration|text-transform|top|transform|transition|width|z-index)\b(?=\s*:)|-?\b\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%|s|ms)?\b/g;
  return highlightWithPattern(code, pattern, (token) => {
    if (token.startsWith('/*')) return 'hl-com';
    if (token.startsWith('"') || token.startsWith("'")) return 'hl-str';
    if (token.startsWith('#')) return 'hl-num';
    if (/^-?\d/.test(token)) return 'hl-num';
    if (CSS_PROPS.has(token)) return 'hl-prop';
    return '';
  });
}

function highlightSql(code) {
  const pattern = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\])*'|\b(?:select|from|where|insert|into|values|update|set|delete|create|table|index|on|and|or|not|null|primary|key|foreign|references|join|left|right|inner|outer|group|by|order|limit|offset|as|distinct|case|when|then|else|end|sum|count|avg|min|max|with|returning|if|exists|union|all|asc|desc|default|integer|text|real|blob)\b|-?\b\d+(?:\.\d+)?\b/g;
  return highlightWithPattern(code, pattern, (token) => {
    if (token.startsWith('--') || token.startsWith('/*')) return 'hl-com';
    if (token.startsWith("'")) return 'hl-str';
    if (/^\d/.test(token)) return 'hl-num';
    if (SQL_KEYWORDS.has(token.toLowerCase())) return 'hl-kw';
    return '';
  });
}

function highlightPython(code) {
  const pattern = /#[^\n]*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b(?:and|as|assert|async|await|break|class|continue|def|del|elif|else|except|False|finally|for|from|global|if|import|in|is|lambda|None|nonlocal|not|or|pass|raise|return|True|try|while|with|yield)\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][\w]*(?=\s*\()/g;
  return highlightWithPattern(code, pattern, (token) => {
    if (token.startsWith('#')) return 'hl-com';
    if (token.startsWith("'") || token.startsWith('"')) return 'hl-str';
    if (/^\d/.test(token)) return 'hl-num';
    if (PY_KEYWORDS.has(token)) return 'hl-kw';
    if (/^[A-Za-z_]/.test(token)) return 'hl-fn';
    return '';
  });
}

export const SUPPORTED_LANGUAGES = new Set([
  'js', 'javascript', 'ts', 'typescript', 'jsx', 'tsx', 'json', 'jsonc', 'bash', 'sh', 'shell', 'zsh',
  'html', 'xml', 'css', 'sql', 'python', 'py', 'text', 'txt', 'plaintext', 'toml', 'yaml', 'yml',
]);

export function highlight(code, language = 'text') {
  const lang = String(language || 'text').toLowerCase();
  if (lang === 'js' || lang === 'javascript' || lang === 'jsx' || lang === 'ts' || lang === 'typescript' || lang === 'tsx') {
    return highlightJs(code);
  }
  if (lang === 'json' || lang === 'jsonc') return highlightJsonWithKeys(code);
  if (lang === 'bash' || lang === 'sh' || lang === 'shell' || lang === 'zsh') return highlightBash(code);
  if (lang === 'html' || lang === 'xml') return highlightHtml(code);
  if (lang === 'css') return highlightCss(code);
  if (lang === 'sql') return highlightSql(code);
  if (lang === 'python' || lang === 'py') return highlightPython(code);
  return escapeHtml(code);
}

/** Tách code thành từng dòng đã highlight để CSS đánh số dòng ổn định. */
export function highlightLines(code, language) {
  const normalized = String(code).replace(/\r\n?/g, '\n').replace(/\n$/, '');
  const lines = normalized.split('\n');
  return lines.map((line) => highlight(line, language) || '&nbsp;');
}

export { highlightJs, highlightBash, highlightCss, highlightSql, highlightPython, highlightHtml };
