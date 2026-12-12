import React from 'react';
import { Check } from 'lucide-react';
import {
  parseInlineMarkdown,
  parseLinesWithContext,
  type ParsedMarkdownLine,
} from '../lib/markdownEngine';
import { slugifyHeading, smartJumpToId } from '../lib/smartJump';

interface MarkdownRendererProps {
  content: string;
  onToggleTodo?: (lineIndex: number) => void;
  printMode?: boolean;
  compact?: boolean;
  /** Overrides the default ink class for headings/body text (e.g. blog VI blocks in Forest ink). */
  inkClassName?: string;
  /**
   * Long-form blog typography scale (docs/brand-kit.md §4): larger measure,
   * airier leading and heading rhythm. Default keeps the workspace scale.
   */
  prose?: 'blog';
  /** Optional prefix for generated heading IDs so multiple Markdown blocks on one page never collide. */
  headingIdPrefix?: string;
}

const InlineSpans: React.FC<{ text: string }> = ({ text }) => {
  const tokens = parseInlineMarkdown(text);
  if (tokens.length === 0) return null;

  return (
    <>
      {tokens.map((token, idx) => {
        if (token.type === 'bold') {
          return (
            <strong key={idx} className="font-bold text-inherit">
              {token.value}
            </strong>
          );
        }
        if (token.type === 'italic') {
          return (
            <em key={idx} className="italic text-inherit">
              {token.value}
            </em>
          );
        }
        if (token.type === 'code') {
          return (
            <code
              key={idx}
              className="font-mono-num text-[0.88em] bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] px-1 py-[1px]"
            >
              {token.value}
            </code>
          );
        }
        if (token.type === 'link') {
          const isInternalAnchor = token.href.startsWith('#');
          return (
            <a
              key={idx}
              href={token.href}
              target={isInternalAnchor ? undefined : '_blank'}
              rel={isInternalAnchor ? undefined : 'noopener noreferrer'}
              onClick={(e) => {
                e.stopPropagation();
                if (isInternalAnchor) {
                  e.preventDefault();
                  smartJumpToId(token.href, { updateHash: true });
                }
              }}
              className="text-[#4285F4] underline decoration-[#4285F4]/60 hover:decoration-[#4285F4] [overflow-wrap:anywhere]"
            >
              {token.label}
            </a>
          );
        }
        return <React.Fragment key={idx}>{token.value}</React.Fragment>;
      })}
    </>
  );
};

interface GroupedCodeBlock {
  kind: 'code';
  startLine: number;
  language?: string;
  lines: string[];
}

interface GroupedSingleLine {
  kind: 'line';
  parsed: ParsedMarkdownLine;
}

interface GroupedTable {
  kind: 'table';
  startLine: number;
  rows: string[][];
}

type RenderNode = GroupedCodeBlock | GroupedSingleLine | GroupedTable;

function splitTableRow(raw: string): string[] {
  const trimmed = raw.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((c) => c.trim());
}

function isTableSeparator(raw: string): boolean {
  return /^\|?[\s:|-]+\|?$/.test(raw.trim()) && raw.includes('-');
}

function groupParsedLines(parsed: ParsedMarkdownLine[]): RenderNode[] {
  const nodes: RenderNode[] = [];
  let i = 0;

  while (i < parsed.length) {
    const item = parsed[i];
    if (item.type === 'code-fence' && item.fenceRole === 'open') {
      const codeLines: string[] = [];
      const startLine = item.lineIndex;
      const language = item.language;
      i += 1;
      while (i < parsed.length && parsed[i].type === 'code-line') {
        codeLines.push(parsed[i].body);
        i += 1;
      }
      if (i < parsed.length && parsed[i].type === 'code-fence') {
        i += 1;
      }
      nodes.push({ kind: 'code', startLine, language, lines: codeLines });
      continue;
    }

    // Pipe tables: consecutive `| ... |` lines (optional `|---|---|` separator).
    if (item.body.trim().startsWith('|')) {
      const startLine = item.lineIndex;
      const rows: string[][] = [];
      while (i < parsed.length && parsed[i].body.trim().startsWith('|')) {
        const rawLine = parsed[i].body;
        if (!isTableSeparator(rawLine)) rows.push(splitTableRow(rawLine));
        i += 1;
      }
      if (rows.length > 0) {
        nodes.push({ kind: 'table', startLine, rows });
        continue;
      }
    }

    nodes.push({ kind: 'line', parsed: item });
    i += 1;
  }

  return nodes;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  onToggleTodo,
  printMode = false,
  compact = false,
  headingIdPrefix = '',
  inkClassName,
  prose,
}) => {
  if (!content.trim()) {
    return (
      <p className="text-xs italic text-[#5F6368] select-none">
        Empty note — switch to Edit and type / for Markdown commands.
      </p>
    );
  }

  const parsed = parseLinesWithContext(content);
  const nodes = groupParsedLines(parsed);
  const inkClass = inkClassName ?? (printMode ? 'text-[#202124]' : 'text-[var(--ws-ink)]');
  const mutedClass = printMode ? 'text-[#5F6368]' : 'text-[var(--ws-muted)]';
  const usedHeadingIds = new Map<string, number>();
  const nextHeadingId = (rawHeading: string): string => {
    const base = `${headingIdPrefix}${slugifyHeading(rawHeading)}`;
    const count = usedHeadingIds.get(base) ?? 0;
    usedHeadingIds.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  };

  const isBlogProse = prose === 'blog';

  return (
    <div className={compact ? 'space-y-1.5' : isBlogProse ? 'space-y-3' : 'space-y-2'}>
      {nodes.map((node) => {
        if (node.kind === 'code') {
          return (
            <div
              key={`code-${node.startLine}`}
              className="bg-[#F8F9FA] border border-[#DADCE0] overflow-x-auto"
            >
              {node.language && (
                <div className="px-2.5 py-1 border-b border-[#DADCE0] bg-white text-[10px] font-mono-num font-bold uppercase text-[#5F6368]">
                  {node.language}
                </div>
              )}
              <pre className="m-0 px-3 py-2 font-mono-num text-[12px] leading-[1.55] text-[#202124] whitespace-pre-wrap break-words">
                <code>{node.lines.join('\n') || ' '}</code>
              </pre>
            </div>
          );
        }

        if (node.kind === 'table') {
          const [head, ...bodyRows] = node.rows;
          return (
            <div key={`table-${node.startLine}`} className="overflow-x-auto border border-[#DADCE0]">
              <table className="w-full border-collapse text-left text-[12px]">
                {head && (
                  <thead>
                    <tr className="bg-[#F8F9FA]">
                      {head.map((cell, ci) => (
                        <th key={ci} className="border-b border-r border-[#DADCE0] px-2.5 py-1.5 font-bold text-[#202124] last:border-r-0">
                          <InlineSpans text={cell} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody>
                  {bodyRows.map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td key={ci} className="border-b border-r border-[#DADCE0] px-2.5 py-1.5 leading-relaxed text-[#202124] last:border-r-0">
                          <InlineSpans text={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        const line = node.parsed;
        const key = `line-${line.lineIndex}`;

        if (line.type === 'h1') {
          return (
            <h1
              key={key}
              id={nextHeadingId(line.body)}
              className={`${isBlogProse ? 'mt-10 mb-4 first:mt-0 text-[28px] leading-[1.25] tracking-[-0.02em]' : 'm-0 text-[22px] leading-[1.3] tracking-tight'} font-bold ${inkClass}`}
            >
              <InlineSpans text={line.body} />
            </h1>
          );
        }

        if (line.type === 'h2') {
          return (
            <h2
              key={key}
              id={nextHeadingId(line.body)}
              className={`${isBlogProse ? 'mt-10 mb-3 first:mt-0 text-[21px] leading-[1.3] tracking-[-0.015em]' : 'm-0 text-[18px] leading-[1.35] tracking-tight'} font-bold ${inkClass}`}
            >
              <InlineSpans text={line.body} />
            </h2>
          );
        }

        if (line.type === 'h3') {
          return (
            <h3
              key={key}
              id={nextHeadingId(line.body)}
              className={`${isBlogProse ? 'mt-8 mb-2 first:mt-0 text-[17px] leading-[1.4] tracking-[-0.01em]' : 'm-0 text-[15px] leading-[1.4]'} font-semibold ${inkClass}`}
            >
              <InlineSpans text={line.body} />
            </h3>
          );
        }

        if (line.type === 'divider') {
          return <hr key={key} className="my-2 border-0 border-t border-[#DADCE0]" />;
        }

        if (line.type === 'quote') {
          return (
            <blockquote
              key={key}
              className={`m-0 border-l-[3px] border-l-[#4285F4] bg-[#F8F9FA] px-3 ${isBlogProse ? 'py-2.5 text-[14px] leading-[1.7]' : 'py-1.5 text-[13px] leading-[1.55]'} text-[#202124]`}
            >
              <InlineSpans text={line.body} />
            </blockquote>
          );
        }

        if (line.type === 'list') {
          return (
            <div
              key={key}
              className={`flex items-start gap-2 pl-1.5 ${isBlogProse ? 'text-[15px] leading-[1.7]' : 'text-[13px] leading-[1.55]'} ${inkClass}`}
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 ${isBlogProse ? 'mt-[9px]' : 'mt-[7px]'} bg-[#4285F4] shrink-0`}
              />
              <span className="flex-1 min-w-0 break-words">
                <InlineSpans text={line.body} />
              </span>
            </div>
          );
        }

        if (line.type === 'todo') {
          const checked = Boolean(line.checked);
          return (
            <div
              key={key}
              className="flex items-start gap-2 pl-0.5 text-[13px] leading-[1.55]"
            >
              <button
                type="button"
                disabled={!onToggleTodo || printMode}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleTodo?.(line.lineIndex);
                }}
                aria-label={checked ? 'Mark todo incomplete' : 'Mark todo complete'}
                aria-pressed={checked}
                className={`w-[15px] h-[15px] mt-[3px] shrink-0 flex items-center justify-center border transition-colors ${
                  onToggleTodo && !printMode ? 'cursor-pointer' : 'cursor-default'
                }`}
                style={{
                  backgroundColor: checked ? '#34A853' : '#FFFFFF',
                  borderColor: checked ? '#34A853' : '#202124',
                  color: '#FFFFFF',
                }}
              >
                {checked && <Check className="w-3 h-3 stroke-[3]" />}
              </button>
              <span
                className={`flex-1 min-w-0 break-words ${
                  checked ? `line-through ${mutedClass}` : inkClass
                }`}
              >
                <InlineSpans text={line.body} />
              </span>
            </div>
          );
        }

        // Empty paragraph spacer
        if (!line.body.trim()) {
          return <div key={key} className="h-2" aria-hidden="true" />;
        }

        return (
          <p
            key={key}
            className={`m-0 ${isBlogProse ? 'text-[15px] leading-[1.75] tracking-[0.005em]' : 'text-[13px] leading-[1.6]'} break-words ${inkClass}`}
          >
            <InlineSpans text={line.body} />
          </p>
        );
      })}
    </div>
  );
};
