export type MarkdownBlockType =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'list'
  | 'todo'
  | 'quote'
  | 'code-fence'
  | 'code-line'
  | 'divider'
  | 'paragraph';

export type SlashCommandId =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'list'
  | 'todo'
  | 'quote'
  | 'code'
  | 'divider';

export interface SlashCommandItem {
  id: SlashCommandId;
  badge: string;
  label: string;
  description: string;
  shortcut: string;
  prefix: string;
  keywords: string[];
  ghostSample: string;
  accentColor: string;
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: 'h1',
    badge: 'H1',
    label: 'Heading 1',
    description: 'Large bold title (22px)',
    shortcut: '# ',
    prefix: '# ',
    keywords: ['h1', 'heading', 'heading1', 'title', 'header', 'big'],
    ghostSample: 'PinNote',
    accentColor: '#4285F4',
  },
  {
    id: 'h2',
    badge: 'H2',
    label: 'Heading 2',
    description: 'Section heading (18px)',
    shortcut: '## ',
    prefix: '## ',
    keywords: ['h2', 'heading', 'heading2', 'section', 'subtitle'],
    ghostSample: 'Today is a good day',
    accentColor: '#4285F4',
  },
  {
    id: 'h3',
    badge: 'H3',
    label: 'Heading 3',
    description: 'Sub-heading (15px)',
    shortcut: '### ',
    prefix: '### ',
    keywords: ['h3', 'heading', 'heading3', 'sub', 'subheading'],
    ghostSample: 'Today is a good day',
    accentColor: '#4285F4',
  },
  {
    id: 'list',
    badge: '•',
    label: 'Bullet List',
    description: 'Clean indented bullet item',
    shortcut: '- ',
    prefix: '- ',
    keywords: ['list', 'bullet', 'ul', 'item', 'points'],
    ghostSample: 'Today is a good day',
    accentColor: '#202124',
  },
  {
    id: 'todo',
    badge: '☐',
    label: 'Todo Checklist',
    description: 'Interactive 0px checkbox',
    shortcut: '- [ ] ',
    prefix: '- [ ] ',
    keywords: ['todo', 'task', 'check', 'checkbox', 'checklist', 'done'],
    ghostSample: 'Today is a good day',
    accentColor: '#34A853',
  },
  {
    id: 'quote',
    badge: '❝',
    label: 'Blockquote',
    description: '3px blue accent callout',
    shortcut: '> ',
    prefix: '> ',
    keywords: ['quote', 'blockquote', 'callout', 'cite', 'note'],
    ghostSample: 'Today is a good day',
    accentColor: '#4285F4',
  },
  {
    id: 'code',
    badge: '</>',
    label: 'Code Block',
    description: 'JetBrains Mono fenced block',
    shortcut: '```',
    prefix: '```',
    keywords: ['code', 'codeblock', 'snippet', 'mono', 'pre', 'fence', 'js', 'ts'],
    ghostSample: 'const day = "good";',
    accentColor: '#202124',
  },
  {
    id: 'divider',
    badge: '—',
    label: 'Divider',
    description: 'Crisp 1px horizontal rule',
    shortcut: '---',
    prefix: '---',
    keywords: ['divider', 'hr', 'rule', 'line', 'separator', 'break'],
    ghostSample: '',
    accentColor: '#5F6368',
  },
];

export interface ParsedMarkdownLine {
  lineIndex: number;
  raw: string;
  type: MarkdownBlockType;
  prefix: string;
  body: string;
  checked?: boolean;
  language?: string;
  fenceRole?: 'open' | 'close';
  ghostSample: string;
}

export function filterSlashCommands(query: string): SlashCommandItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return SLASH_COMMANDS;
  return SLASH_COMMANDS.filter(
    (cmd) =>
      cmd.id.includes(q) ||
      cmd.label.toLowerCase().includes(q) ||
      cmd.keywords.some((k) => k.includes(q))
  );
}

export function parseLinesWithContext(content: string): ParsedMarkdownLine[] {
  const rawLines = content.split('\n');
  const result: ParsedMarkdownLine[] = [];
  let inCodeBlock = false;

  for (let i = 0; i < rawLines.length; i += 1) {
    const raw = rawLines[i];
    const fenceMatch = raw.match(/^```(.*)$/);

    if (fenceMatch) {
      const opening: boolean = !inCodeBlock;
      inCodeBlock = opening;
      result.push({
        lineIndex: i,
        raw,
        type: 'code-fence',
        prefix: '```',
        body: fenceMatch[1] ?? '',
        language: opening ? (fenceMatch[1] ?? '').trim() : undefined,
        fenceRole: opening ? 'open' : 'close',
        ghostSample: '',
      });
      continue;
    }

    if (inCodeBlock) {
      result.push({
        lineIndex: i,
        raw,
        type: 'code-line',
        prefix: '',
        body: raw,
        ghostSample: 'const day = "good";',
      });
      continue;
    }

    // Horizontal Rule: --- or ***
    if (/^\s*(?:---+|___+|\*\*\*+)\s*$/.test(raw)) {
      result.push({
        lineIndex: i,
        raw,
        type: 'divider',
        prefix: raw,
        body: '',
        ghostSample: '',
      });
      continue;
    }

    // Heading 1..3
    const h1 = raw.match(/^(# )(.*)$/);
    if (h1) {
      result.push({
        lineIndex: i,
        raw,
        type: 'h1',
        prefix: h1[1],
        body: h1[2],
        ghostSample: 'PinNote',
      });
      continue;
    }

    const h2 = raw.match(/^(## )(.*)$/);
    if (h2) {
      result.push({
        lineIndex: i,
        raw,
        type: 'h2',
        prefix: h2[1],
        body: h2[2],
        ghostSample: 'Today is a good day',
      });
      continue;
    }

    const h3 = raw.match(/^(### )(.*)$/);
    if (h3) {
      result.push({
        lineIndex: i,
        raw,
        type: 'h3',
        prefix: h3[1],
        body: h3[2],
        ghostSample: 'Today is a good day',
      });
      continue;
    }

    // Interactive Todo: - [ ] or - [x]
    const todo = raw.match(/^(- \[([ xX])\] )(.*)$/);
    if (todo) {
      result.push({
        lineIndex: i,
        raw,
        type: 'todo',
        prefix: todo[1],
        body: todo[3],
        checked: todo[2].toLowerCase() === 'x',
        ghostSample: 'Today is a good day',
      });
      continue;
    }

    // Bullet List: - or *
    const list = raw.match(/^([-*] )(.*)$/);
    if (list) {
      result.push({
        lineIndex: i,
        raw,
        type: 'list',
        prefix: list[1],
        body: list[2],
        ghostSample: 'Today is a good day',
      });
      continue;
    }

    // Blockquote: >
    const quote = raw.match(/^(> )(.*)$/);
    if (quote) {
      result.push({
        lineIndex: i,
        raw,
        type: 'quote',
        prefix: quote[1],
        body: quote[2],
        ghostSample: 'Today is a good day',
      });
      continue;
    }

    // Default Paragraph
    result.push({
      lineIndex: i,
      raw,
      type: 'paragraph',
      prefix: '',
      body: raw,
      ghostSample: '',
    });
  }

  return result;
}

export function toggleTodoLine(content: string, lineIndex: number): string {
  const lines = content.split('\n');
  if (lineIndex < 0 || lineIndex >= lines.length) return content;
  const line = lines[lineIndex];
  if (/^- \[ \] /.test(line)) {
    lines[lineIndex] = line.replace(/^- \[ \] /, '- [x] ');
  } else if (/^- \[[xX]\] /.test(line)) {
    lines[lineIndex] = line.replace(/^- \[[xX]\] /, '- [ ] ');
  }
  return lines.join('\n');
}

export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'code'; value: string }
  | { type: 'link'; label: string; href: string };

/**
 * Strictly validates Markdown link URLs to allow only safe web/mail protocols.
 * Blocks javascript:, data:, vbscript:, file:, etc.
 */
export function sanitizeMarkdownHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (!/^(https?:\/\/|mailto:)/i.test(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:'
    ) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Pure, safe inline Markdown tokenizer (zero dangerouslySetInnerHTML).
 * Supports `code`, **bold**, *italic*, and [label](url).
 */
export function parseInlineMarkdown(input: string): InlineToken[] {
  if (!input) return [];
  const tokens: InlineToken[] = [];
  const pattern =
    /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(\[[^\]\n]+\]\(([^)\s]+)\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(input)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: input.slice(lastIndex, match.index) });
    }

    if (match[1]) {
      tokens.push({ type: 'code', value: match[1].slice(1, -1) });
    } else if (match[2]) {
      tokens.push({ type: 'bold', value: match[2].slice(2, -2) });
    } else if (match[3]) {
      tokens.push({ type: 'italic', value: match[3].slice(1, -1) });
    } else if (match[4]) {
      const innerMatch = match[4].match(/^\[([^\]\n]+)\]\(([^)\s]+)\)$/);
      if (innerMatch) {
        const safeHref = sanitizeMarkdownHref(innerMatch[2]);
        if (safeHref) {
          tokens.push({ type: 'link', label: innerMatch[1], href: safeHref });
        } else {
          tokens.push({ type: 'text', value: innerMatch[1] });
        }
      } else {
        tokens.push({ type: 'text', value: match[4] });
      }
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < input.length) {
    tokens.push({ type: 'text', value: input.slice(lastIndex) });
  }

  return tokens;
}

export interface BarcodeBar {
  x: number;
  width: number;
}

/**
 * Generates deterministic Code128-inspired crisp monochrome SVG barcode bars
 * for the non-removable Google Sub ID A4 footer watermark.
 */
export function generateBarcodePattern(seed: string): { bars: BarcodeBar[]; totalWidth: number } {
  const normalized = (seed || 'GSUB-PN-2026-0001').toUpperCase();
  const bars: BarcodeBar[] = [];
  let cursor = 0;

  // Start guard bars
  bars.push({ x: cursor, width: 2 });
  cursor += 3;
  bars.push({ x: cursor, width: 1 });
  cursor += 2;
  bars.push({ x: cursor, width: 2 });
  cursor += 4;

  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    const w1 = (code % 3) + 1;
    const g1 = ((code >> 2) % 2) + 1;
    const w2 = ((code >> 3) % 2) + 1;
    const g2 = ((code >> 4) % 2) + 1;

    bars.push({ x: cursor, width: w1 });
    cursor += w1 + g1;
    bars.push({ x: cursor, width: w2 });
    cursor += w2 + g2;
  }

  // Stop guard bars
  bars.push({ x: cursor, width: 2 });
  cursor += 3;
  bars.push({ x: cursor, width: 1 });
  cursor += 2;
  bars.push({ x: cursor, width: 3 });
  cursor += 3;

  return { bars, totalWidth: cursor };
}

/**
 * Returns a deterministic Google Sub ID string for the current user session/profile.
 */
export function getDeterministicGoogleSubId(seed: string): string {
  let h1 = 2166136261;
  let h2 = 3735928559;
  const input = seed || 'pinnote-local-profile';
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 16777619);
    h2 = Math.imul(h2 ^ (ch + i), 2246822507);
  }
  const partA = String(Math.abs(h1)).padStart(10, '0').slice(0, 10);
  const partB = String(Math.abs(h2)).padStart(10, '0').slice(0, 10);
  return `10${partA}${partB.slice(0, 9)}`;
}
