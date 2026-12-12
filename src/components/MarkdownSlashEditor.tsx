import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, CornerDownLeft, Slash, X } from 'lucide-react';
import {
  filterSlashCommands,
  parseInlineMarkdown,
  parseLinesWithContext,
  toggleTodoLine,
  type ParsedMarkdownLine,
  type SlashCommandItem,
} from '../lib/markdownEngine';

export interface MarkdownEditorHandle {
  focus: (globalOffset?: number) => void;
  openSlashMenu: () => void;
}

interface MarkdownSlashEditorProps {
  locale?: 'vi' | 'en';
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  compact?: boolean;
  largeText?: boolean;
  ariaLabel?: string;
  onActivate?: () => void;
  onCursorChange?: (start: number, end: number) => void;
  editorRef?: (handle: MarkdownEditorHandle | null) => void;
}

interface SlashMenuState {
  lineIndex: number;
  triggerStart: number;
  caretPos: number;
  query: string;
  selectedIndex: number;
  top: number;
  left: number;
  placement: 'below' | 'above';
}

interface PendingFocus {
  lineIndex: number;
  caret: number;
}

const HAS_INLINE_MD = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\([^)\s]+\))/;

const InlineRichPreview: React.FC<{ text: string }> = ({ text }) => {
  const tokens = parseInlineMarkdown(text);
  return (
    <>
      {tokens.map((t, i) => {
        if (t.type === 'bold') {
          return (
            <strong key={i} className="font-bold">
              {t.value}
            </strong>
          );
        }
        if (t.type === 'italic') {
          return (
            <em key={i} className="italic">
              {t.value}
            </em>
          );
        }
        if (t.type === 'code') {
          return (
            <code
              key={i}
              className="font-mono-num text-[0.88em] bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] px-1"
            >
              {t.value}
            </code>
          );
        }
        if (t.type === 'link') {
          return (
            <a
              key={i}
              href={t.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-[#4285F4] underline decoration-[#4285F4]/60 hover:decoration-[#4285F4]"
            >
              {t.label}
            </a>
          );
        }
        return <React.Fragment key={i}>{t.value}</React.Fragment>;
      })}
    </>
  );
};

function computeGlobalOffset(rawLines: string[], lineIndex: number, colInLine: number): number {
  let offset = 0;
  for (let i = 0; i < lineIndex && i < rawLines.length; i += 1) {
    offset += rawLines[i].length + 1;
  }
  return offset + colInLine;
}

function getLineTypographyClass(type: ParsedMarkdownLine['type'], largeText: boolean): string {
  switch (type) {
    case 'h1':
      return 'text-[22px] font-bold leading-[1.3] tracking-tight text-[var(--ws-ink)]';
    case 'h2':
      return 'text-[18px] font-bold leading-[1.35] tracking-tight text-[var(--ws-ink)]';
    case 'h3':
      return 'text-[15px] font-semibold leading-[1.4] text-[var(--ws-ink)]';
    case 'code-line':
      return 'font-mono-num text-[12px] leading-[1.55] text-[#202124]';
    case 'quote':
      return `${largeText ? 'text-[14px]' : 'text-[13px]'} leading-[1.55] text-[#202124]`;
    default:
      return `${largeText ? 'text-[14px] leading-[1.7]' : 'text-[13px] leading-[1.5]'} text-[var(--ws-ink)]`;
  }
}

function measureCaretOffsetPx(el: HTMLTextAreaElement, textBeforeCaret: string): number {
  if (!textBeforeCaret) return 0;
  try {
    const style = window.getComputedStyle(el);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const measured = ctx.measureText(textBeforeCaret).width;
    return Math.min(measured, Math.max(0, el.clientWidth - 24));
  } catch {
    return 0;
  }
}

export const MarkdownSlashEditor: React.FC<MarkdownSlashEditorProps> = ({
  locale = 'vi',
  value,
  onChange,
  placeholder = 'Type / for commands, or start writing…',
  compact = false,
  largeText = false,
  ariaLabel = 'Markdown note editor',
  onActivate,
  onCursorChange,
  editorRef,
}) => {
  const pick = (vi: string, en: string) => (locale === 'vi' ? vi : en);
  const parsedLines = useMemo(() => parseLinesWithContext(value), [value]);
  const rawLines = useMemo(() => value.split('\n'), [value]);

  const [focusedLine, setFocusedLine] = useState<number | null>(null);
  const [composingLine, setComposingLine] = useState<number | null>(null);
  const [suppressedGhostLine, setSuppressedGhostLine] = useState<number | null>(null);
  const [slashMenu, setSlashMenu] = useState<SlashMenuState | null>(null);
  const pendingFocusRef = useRef<PendingFocus | null>(null);
  const textareaMapRef = useRef<Record<number, HTMLTextAreaElement | null>>({});
  const menuRef = useRef<HTMLDivElement | null>(null);

  const filteredCommands = useMemo(
    () => (slashMenu ? filterSlashCommands(slashMenu.query) : []),
    [slashMenu]
  );

  // Focus queued line + caret position after React renders updated lines
  useLayoutEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending) return;
    const el = textareaMapRef.current[pending.lineIndex];
    if (el) {
      pendingFocusRef.current = null;
      el.focus();
      const clamped = Math.max(0, Math.min(pending.caret, el.value.length));
      try {
        el.setSelectionRange(clamped, clamped);
      } catch {
        // Ignore selection errors
      }
    }
  });

  const computeMenuCoords = useCallback(
    (el: HTMLTextAreaElement, textBeforeTrigger = '') => {
      const rect = el.getBoundingClientRect();
      const menuHeight = 296;
      // Never wider than a narrow phone viewport (menu CSS also caps via max-w).
      const menuWidth = Math.min(248, Math.max(0, window.innerWidth - 16));
      const spaceBelow = window.innerHeight - rect.bottom;
      const placement: 'below' | 'above' =
        spaceBelow < menuHeight && rect.top > menuHeight ? 'above' : 'below';
      const top =
        placement === 'below'
          ? // Keep the whole menu on-screen even when the caret sits near the
            // bottom of a short (landscape/small) viewport.
            Math.min(rect.bottom + 4, Math.max(8, window.innerHeight - menuHeight - 8))
          : Math.max(8, rect.top - menuHeight - 4);
      const caretOffsetX = measureCaretOffsetPx(el, textBeforeTrigger);
      const desiredLeft = rect.left + caretOffsetX;
      const left = Math.max(8, Math.min(desiredLeft, window.innerWidth - menuWidth - 8));
      return { top, left, placement };
    },
    []
  );

  // Expose imperative handle so "Back to Note" & mobile "/" trigger work cleanly
  useEffect(() => {
    if (!editorRef) return;
    const handle: MarkdownEditorHandle = {
      focus: (globalOffset?: number) => {
        const lines = value.split('\n');
        let targetLine = 0;
        let targetCol = 0;

        if (typeof globalOffset === 'number' && globalOffset >= 0) {
          let acc = 0;
          for (let i = 0; i < lines.length; i += 1) {
            const len = lines[i].length;
            if (globalOffset <= acc + len || i === lines.length - 1) {
              targetLine = i;
              targetCol = Math.max(0, Math.min(len, globalOffset - acc));
              break;
            }
            acc += len + 1;
          }
        } else {
          targetLine = Math.max(0, lines.length - 1);
          targetCol = lines[targetLine]?.length ?? 0;
        }

        const parsedTarget = parsedLines[targetLine];
        const bodyCol = parsedTarget
          ? Math.max(0, targetCol - parsedTarget.prefix.length)
          : targetCol;

        setFocusedLine(targetLine);
        pendingFocusRef.current = { lineIndex: targetLine, caret: bodyCol };
        const immediate = textareaMapRef.current[targetLine];
        if (immediate) {
          immediate.focus();
          const clamped = Math.min(bodyCol, immediate.value.length);
          try {
            immediate.setSelectionRange(clamped, clamped);
          } catch {
            // Ignore
          }
          pendingFocusRef.current = null;
        }
      },
      openSlashMenu: () => {
        // Pick active line or last editable line and open the "/" menu right below it
        let targetIndex =
          focusedLine !== null && focusedLine < parsedLines.length
            ? focusedLine
            : parsedLines.length - 1;
        while (
          targetIndex > 0 &&
          (parsedLines[targetIndex]?.type === 'divider' ||
            parsedLines[targetIndex]?.type === 'code-fence' ||
            parsedLines[targetIndex]?.type === 'code-line')
        ) {
          targetIndex -= 1;
        }
        const target = parsedLines[targetIndex];
        if (!target) return;

        const nextLines = [...rawLines];
        const sep = target.body.length > 0 && !target.body.endsWith(' ') ? ' ' : '';
        const newBody = `${target.body}${sep}/`;
        nextLines[targetIndex] = `${target.prefix}${newBody}`;
        const triggerStart = newBody.length - 1;
        setFocusedLine(targetIndex);
        pendingFocusRef.current = { lineIndex: targetIndex, caret: newBody.length };
        onChange(nextLines.join('\n'));

        window.requestAnimationFrame(() => {
          const el = textareaMapRef.current[targetIndex];
          if (!el) return;
          const { top, left, placement } = computeMenuCoords(el, newBody.slice(0, triggerStart));
          setSlashMenu({
            lineIndex: targetIndex,
            triggerStart,
            caretPos: newBody.length,
            query: '',
            selectedIndex: 0,
            top,
            left,
            placement,
          });
        });
      },
    };
    editorRef(handle);
    return () => editorRef(null);
  }, [computeMenuCoords, editorRef, focusedLine, onChange, parsedLines, rawLines, value]);

  // Close slash menu on outside click or update anchor on scroll/resize
  useEffect(() => {
    if (!slashMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      const activeTa = textareaMapRef.current[slashMenu.lineIndex];
      if (activeTa && activeTa.contains(e.target as Node)) return;
      setSlashMenu(null);
    };
    const handleScrollOrResize = () => {
      const activeTa = textareaMapRef.current[slashMenu.lineIndex];
      if (!activeTa) {
        setSlashMenu(null);
        return;
      }
      const lineBody = parsedLines[slashMenu.lineIndex]?.body ?? '';
      const { top, left, placement } = computeMenuCoords(
        activeTa,
        lineBody.slice(0, slashMenu.triggerStart)
      );
      setSlashMenu((prev) => (prev ? { ...prev, top, left, placement } : null));
    };
    window.addEventListener('mousedown', handlePointerDown);
    // PRM-164: passive listeners never block scrolling; handler only reads
    // geometry and repositions the slash menu, it never preventDefaults.
    window.addEventListener('scroll', handleScrollOrResize, { capture: true, passive: true });
    window.addEventListener('resize', handleScrollOrResize, { passive: true });
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [computeMenuCoords, parsedLines, slashMenu]);

  const syncSlashMenuForLine = useCallback(
    (line: ParsedMarkdownLine, nextBody: string, caretPos: number, el: HTMLTextAreaElement) => {
      if (line.type === 'code-line' || line.type === 'code-fence' || line.type === 'divider') {
        setSlashMenu(null);
        return;
      }
      const beforeCaret = nextBody.slice(0, caretPos);
      const match = beforeCaret.match(/(^|\s)\/([a-zA-Z0-9]*)$/);
      if (!match || match.index === undefined) {
        setSlashMenu(null);
        return;
      }
      const triggerStart = match.index + match[1].length;
      const query = match[2] ?? '';
      const { top, left, placement } = computeMenuCoords(el, nextBody.slice(0, triggerStart));
      setSlashMenu((prev) => ({
        lineIndex: line.lineIndex,
        triggerStart,
        caretPos,
        query,
        selectedIndex:
          prev && prev.lineIndex === line.lineIndex && prev.query === query
            ? prev.selectedIndex
            : 0,
        top,
        left,
        placement,
      }));
    },
    [computeMenuCoords]
  );

  const applySlashCommand = useCallback(
    (cmd: SlashCommandItem) => {
      if (!slashMenu) return;
      const { lineIndex, triggerStart, caretPos } = slashMenu;
      const parsed = parsedLines[lineIndex];
      if (!parsed) {
        setSlashMenu(null);
        return;
      }

      const nextLines = [...rawLines];
      const cleanedBody = parsed.body.slice(0, triggerStart) + parsed.body.slice(caretPos);
      const trimmedRemaining = cleanedBody.trimStart();

      setSuppressedGhostLine(null);

      if (cmd.id === 'divider') {
        if (cleanedBody.trim().length > 0) {
          nextLines.splice(lineIndex, 1, `${parsed.prefix}${cleanedBody.trimEnd()}`, '---', '');
          pendingFocusRef.current = { lineIndex: lineIndex + 2, caret: 0 };
          setFocusedLine(lineIndex + 2);
        } else {
          nextLines.splice(lineIndex, 1, '---', '');
          pendingFocusRef.current = { lineIndex: lineIndex + 1, caret: 0 };
          setFocusedLine(lineIndex + 1);
        }
      } else if (cmd.id === 'code') {
        nextLines.splice(lineIndex, 1, '```', trimmedRemaining, '```');
        pendingFocusRef.current = { lineIndex: lineIndex + 1, caret: trimmedRemaining.length };
        setFocusedLine(lineIndex + 1);
      } else {
        // Apply block prefix immediately so true visual typography + Ghost Text Overlay appear
        nextLines[lineIndex] = `${cmd.prefix}${trimmedRemaining}`;
        pendingFocusRef.current = { lineIndex, caret: trimmedRemaining.length };
        setFocusedLine(lineIndex);
      }

      setSlashMenu(null);
      onChange(nextLines.join('\n'));
    },
    [onChange, parsedLines, rawLines, slashMenu]
  );

  const handleLineBodyChange = (
    line: ParsedMarkdownLine,
    nextBody: string,
    el: HTMLTextAreaElement
  ) => {
    const caret = el.selectionStart ?? nextBody.length;
    const nextLines = [...rawLines];

    // If user backspaced line back to empty, restore Ghost Text Overlay immediately
    if (nextBody.length === 0) {
      setSuppressedGhostLine((curr) => (curr === line.lineIndex ? null : curr));
    }

    // Progressive heading promotion: typing "# " inside empty H1 -> H2, inside empty H2 -> H3
    if (line.type === 'h1' && nextBody === '# ') {
      nextLines[line.lineIndex] = '## ';
      setSuppressedGhostLine(null);
      pendingFocusRef.current = { lineIndex: line.lineIndex, caret: 0 };
      onChange(nextLines.join('\n'));
      return;
    }
    if (line.type === 'h2' && nextBody === '# ') {
      nextLines[line.lineIndex] = '### ';
      setSuppressedGhostLine(null);
      pendingFocusRef.current = { lineIndex: line.lineIndex, caret: 0 };
      onChange(nextLines.join('\n'));
      return;
    }

    // Multi-line paste support
    if (nextBody.includes('\n')) {
      const pastedParts = nextBody.split('\n');
      pastedParts[0] = `${line.prefix}${pastedParts[0]}`;
      nextLines.splice(line.lineIndex, 1, ...pastedParts);
      const targetIdx = line.lineIndex + pastedParts.length - 1;
      setFocusedLine(targetIdx);
      pendingFocusRef.current = {
        lineIndex: targetIdx,
        caret: pastedParts[pastedParts.length - 1].length,
      };
      setSlashMenu(null);
      onChange(nextLines.join('\n'));
      return;
    }

    const updatedRaw = `${line.prefix}${nextBody}`;
    nextLines[line.lineIndex] = updatedRaw;
    const nextValue = nextLines.join('\n');

    // If a plain paragraph just turned into a formatted block via manual prefix (# , - [ ] , > , etc.),
    // snap caret cleanly into the formatted body so Ghost Text Overlay shows with zero jump.
    if (line.type === 'paragraph') {
      const nextParsed = parseLinesWithContext(nextValue)[line.lineIndex];
      if (nextParsed && nextParsed.type !== 'paragraph') {
        setSuppressedGhostLine(null);
        if (nextParsed.type === 'divider') {
          nextLines.splice(line.lineIndex, 1, '---', '');
          setFocusedLine(line.lineIndex + 1);
          pendingFocusRef.current = { lineIndex: line.lineIndex + 1, caret: 0 };
          setSlashMenu(null);
          onChange(nextLines.join('\n'));
          return;
        }
        if (nextParsed.type === 'code-fence') {
          nextLines.splice(line.lineIndex, 1, '```', '', '```');
          setFocusedLine(line.lineIndex + 1);
          pendingFocusRef.current = { lineIndex: line.lineIndex + 1, caret: 0 };
          setSlashMenu(null);
          onChange(nextLines.join('\n'));
          return;
        }
        const shiftedCaret = Math.max(0, caret - nextParsed.prefix.length);
        setFocusedLine(line.lineIndex);
        pendingFocusRef.current = { lineIndex: line.lineIndex, caret: shiftedCaret };
        setSlashMenu(null);
        onChange(nextValue);
        return;
      }
    }

    onChange(nextValue);
    syncSlashMenuForLine(line, nextBody, caret, el);
    const gPos = computeGlobalOffset(nextLines, line.lineIndex, line.prefix.length + caret);
    onCursorChange?.(gPos, gPos);
  };

  const handleLineKeyDown = (
    line: ParsedMarkdownLine,
    e: React.KeyboardEvent<HTMLTextAreaElement>
  ) => {
    // 1. Slash menu keyboard navigation takes priority
    if (slashMenu && slashMenu.lineIndex === line.lineIndex) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (filteredCommands.length > 0) {
          setSlashMenu((prev) =>
            prev
              ? { ...prev, selectedIndex: (prev.selectedIndex + 1) % filteredCommands.length }
              : null
          );
        }
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (filteredCommands.length > 0) {
          setSlashMenu((prev) =>
            prev
              ? {
                  ...prev,
                  selectedIndex:
                    (prev.selectedIndex - 1 + filteredCommands.length) % filteredCommands.length,
                }
              : null
          );
        }
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        if (filteredCommands.length > 0) {
          e.preventDefault();
          const chosen =
            filteredCommands[Math.min(slashMenu.selectedIndex, filteredCommands.length - 1)];
          if (chosen) applySlashCommand(chosen);
          return;
        }
        setSlashMenu(null);
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashMenu(null);
        return;
      }
    }

    // Instant Ghost Text vanish on first printable keydown (zero-frame delay, IME-safe)
    if (
      line.body.length === 0 &&
      line.type !== 'paragraph' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      e.key.length === 1
    ) {
      setSuppressedGhostLine(line.lineIndex);
    }

    const ta = e.currentTarget;
    const selStart = ta.selectionStart ?? 0;
    const selEnd = ta.selectionEnd ?? 0;
    const isCollapsed = selStart === selEnd;

    // 2. Enter key — split line, continue lists/todos, or exit empty block
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      setSuppressedGhostLine(null);
      const before = line.body.slice(0, selStart);
      const after = line.body.slice(selEnd);
      const nextLines = [...rawLines];

      // Exit empty list/todo/quote gracefully back to a normal paragraph
      if (
        (line.type === 'list' || line.type === 'todo' || line.type === 'quote') &&
        line.body.trim() === ''
      ) {
        nextLines[line.lineIndex] = '';
        setFocusedLine(line.lineIndex);
        pendingFocusRef.current = { lineIndex: line.lineIndex, caret: 0 };
        onChange(nextLines.join('\n'));
        return;
      }

      // Inside code block: Ctrl/Cmd+Enter exits below closing fence; plain Enter adds new code line
      if (line.type === 'code-line' && (e.ctrlKey || e.metaKey)) {
        let closeIdx = line.lineIndex;
        while (closeIdx < parsedLines.length && parsedLines[closeIdx].type !== 'code-fence') {
          closeIdx += 1;
        }
        nextLines.splice(closeIdx + 1, 0, '');
        setFocusedLine(closeIdx + 1);
        pendingFocusRef.current = { lineIndex: closeIdx + 1, caret: 0 };
        onChange(nextLines.join('\n'));
        return;
      }

      let nextPrefix = '';
      if (line.type === 'list') nextPrefix = '- ';
      if (line.type === 'todo') nextPrefix = '- [ ] ';

      nextLines.splice(line.lineIndex, 1, `${line.prefix}${before}`, `${nextPrefix}${after}`);
      setFocusedLine(line.lineIndex + 1);
      pendingFocusRef.current = { lineIndex: line.lineIndex + 1, caret: 0 };
      onChange(nextLines.join('\n'));
      return;
    }

    // 3. Backspace at column 0 — unwrap block format first, or merge with previous line
    if (e.key === 'Backspace' && isCollapsed && selStart === 0) {
      setSuppressedGhostLine(null);
      // Unwrap block prefix (H1/H2/H3/List/Todo/Quote)
      if (line.prefix.length > 0) {
        e.preventDefault();
        const nextLines = [...rawLines];
        nextLines[line.lineIndex] = line.body;
        setFocusedLine(line.lineIndex);
        pendingFocusRef.current = { lineIndex: line.lineIndex, caret: 0 };
        onChange(nextLines.join('\n'));
        return;
      }

      // Remove empty single-line code block cleanly
      if (line.type === 'code-line' && line.body === '') {
        const prev = parsedLines[line.lineIndex - 1];
        const next = parsedLines[line.lineIndex + 1];
        if (prev?.type === 'code-fence' && next?.type === 'code-fence') {
          e.preventDefault();
          const nextLines = [...rawLines];
          nextLines.splice(line.lineIndex - 1, 3, '');
          const targetIdx = Math.max(0, line.lineIndex - 1);
          setFocusedLine(targetIdx);
          pendingFocusRef.current = { lineIndex: targetIdx, caret: 0 };
          onChange(nextLines.join('\n'));
          return;
        }
      }

      // Merge with previous line
      if (line.lineIndex > 0) {
        e.preventDefault();
        const prevParsed = parsedLines[line.lineIndex - 1];
        const nextLines = [...rawLines];

        if (prevParsed.type === 'divider') {
          nextLines.splice(line.lineIndex - 1, 1);
          setFocusedLine(line.lineIndex - 1);
          pendingFocusRef.current = { lineIndex: line.lineIndex - 1, caret: 0 };
          onChange(nextLines.join('\n'));
          return;
        }

        if (prevParsed.type === 'code-fence') {
          const target = Math.max(0, line.lineIndex - 2);
          setFocusedLine(target);
          pendingFocusRef.current = {
            lineIndex: target,
            caret: parsedLines[target]?.body.length ?? 0,
          };
          return;
        }

        const joinCol = prevParsed.body.length;
        nextLines.splice(line.lineIndex - 1, 2, `${prevParsed.raw}${line.body}`);
        setFocusedLine(line.lineIndex - 1);
        pendingFocusRef.current = { lineIndex: line.lineIndex - 1, caret: joinCol };
        onChange(nextLines.join('\n'));
      }
      return;
    }

    // 4. ArrowUp / ArrowDown across lines
    if (e.key === 'ArrowUp' && isCollapsed && selStart === 0 && line.lineIndex > 0) {
      e.preventDefault();
      let target = line.lineIndex - 1;
      while (
        target > 0 &&
        (parsedLines[target].type === 'divider' || parsedLines[target].type === 'code-fence')
      ) {
        target -= 1;
      }
      const targetParsed = parsedLines[target];
      if (targetParsed && targetParsed.type !== 'divider' && targetParsed.type !== 'code-fence') {
        setFocusedLine(target);
        pendingFocusRef.current = { lineIndex: target, caret: targetParsed.body.length };
      }
      return;
    }

    if (
      e.key === 'ArrowDown' &&
      isCollapsed &&
      selStart === line.body.length &&
      line.lineIndex < parsedLines.length - 1
    ) {
      e.preventDefault();
      let target = line.lineIndex + 1;
      while (
        target < parsedLines.length - 1 &&
        (parsedLines[target].type === 'divider' || parsedLines[target].type === 'code-fence')
      ) {
        target += 1;
      }
      const targetParsed = parsedLines[target];
      if (targetParsed && targetParsed.type !== 'divider' && targetParsed.type !== 'code-fence') {
        setFocusedLine(target);
        pendingFocusRef.current = { lineIndex: target, caret: 0 };
      }
    }
  };

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    onActivate?.();
    if (e.target === e.currentTarget) {
      let lastEditable = parsedLines.length - 1;
      while (
        lastEditable > 0 &&
        (parsedLines[lastEditable].type === 'divider' ||
          parsedLines[lastEditable].type === 'code-fence')
      ) {
        lastEditable -= 1;
      }
      const line = parsedLines[lastEditable];
      if (line && (line.type === 'divider' || line.type === 'code-fence')) {
        const nextLines = [...rawLines, ''];
        const nextIdx = nextLines.length - 1;
        setFocusedLine(nextIdx);
        pendingFocusRef.current = { lineIndex: nextIdx, caret: 0 };
        onChange(nextLines.join('\n'));
      } else {
        setFocusedLine(lastEditable);
        pendingFocusRef.current = {
          lineIndex: lastEditable,
          caret: line?.body.length ?? 0,
        };
      }
    }
  };

  const handleDeleteLine = (lineIndex: number) => {
    const nextLines = [...rawLines];
    nextLines.splice(lineIndex, 1);
    if (nextLines.length === 0) nextLines.push('');
    const nextIdx = Math.max(0, lineIndex - 1);
    setFocusedLine(nextIdx);
    pendingFocusRef.current = { lineIndex: nextIdx, caret: 0 };
    onChange(nextLines.join('\n'));
  };

  return (
    <div
      onClick={handleContainerClick}
      aria-label={ariaLabel}
      className={`flex-1 w-full min-h-0 overflow-y-auto flat-scroll cursor-text ${
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5'
      }`}
    >
      <div className="space-y-1">
        {parsedLines.map((line) => {
          const isFocused = focusedLine === line.lineIndex;

          // Horizontal Divider Block
          if (line.type === 'divider') {
            return (
              <div
                key={`ln-${line.lineIndex}`}
                className="group py-2 flex items-center gap-2"
                onClick={(e) => {
                  e.stopPropagation();
                  onActivate?.();
                }}
              >
                <div className="flex-1 h-[1px] bg-[#DADCE0]" />
                <button
                  type="button"
                  onClick={() => handleDeleteLine(line.lineIndex)}
                  title="Remove divider"
                  aria-label="Remove divider"
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-4 h-4 flex items-center justify-center text-[#5F6368] hover:text-[#EA4335] bg-[#F8F9FA] border border-[#DADCE0] cursor-pointer transition-opacity"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            );
          }

          // Code Block Opening / Closing Fence Bar
          if (line.type === 'code-fence') {
            if (line.fenceRole === 'open') {
              return (
                <div
                  key={`ln-${line.lineIndex}`}
                  className="flex items-center justify-between px-2.5 py-1 bg-[#F8F9FA] border border-b-0 border-[#DADCE0] text-[10px] font-mono-num text-[#5F6368] select-none"
                >
                  <span className="font-bold uppercase tracking-wider">
                    {line.language ? `CODE · ${line.language}` : 'CODE BLOCK'}
                  </span>
                  <span className="text-[9px]">{pick('Ctrl+Enter để thoát', 'Ctrl+Enter to exit')}</span>
                </div>
              );
            }
            return (
              <div
                key={`ln-${line.lineIndex}`}
                className="h-[6px] bg-[#F8F9FA] border border-t-0 border-[#DADCE0] mb-1"
                aria-hidden="true"
              />
            );
          }

          const typographyClass = getLineTypographyClass(line.type, largeText);
          const showGhostOverlay =
            line.type !== 'paragraph' &&
            line.body.length === 0 &&
            composingLine !== line.lineIndex &&
            suppressedGhostLine !== line.lineIndex &&
            Boolean(line.ghostSample);
          const showEmptyDocPlaceholder =
            parsedLines.length === 1 &&
            line.lineIndex === 0 &&
            line.type === 'paragraph' &&
            line.body.length === 0 &&
            composingLine !== line.lineIndex;
          const showInlinePreview =
            !isFocused &&
            line.type !== 'code-line' &&
            line.body.length > 0 &&
            HAS_INLINE_MD.test(line.body);

          const renderTextInputCell = () => (
            <div className="relative grid flex-1 min-w-0">
              {/* Layer 1: Invisible height mirror (guarantees 0px CLS & smooth line wrapping) */}
              <div
                aria-hidden="true"
                className={`col-start-1 row-start-1 whitespace-pre-wrap break-words invisible pointer-events-none select-none ${typographyClass}`}
              >
                {(line.body || (showGhostOverlay ? line.ghostSample : ' ')) + '\u200b'}
              </div>

              {/* Layer 2: Translucent Visual Ghost Text Overlay Preview */}
              {showGhostOverlay && (
                <div
                  aria-hidden="true"
                  className={`col-start-1 row-start-1 whitespace-pre-wrap break-words ${typographyClass}`}
                  style={{
                    color: '#5F6368',
                    opacity: 0.35,
                    pointerEvents: 'none',
                    userSelect: 'none',
                  }}
                >
                  {line.ghostSample}
                </div>
              )}

              {/* Layer 2b: Initial empty-document placeholder */}
              {showEmptyDocPlaceholder && (
                <div
                  aria-hidden="true"
                  className={`col-start-1 row-start-1 truncate pointer-events-none select-none ${typographyClass}`}
                  style={{ color: '#5F6368', opacity: 0.55 }}
                >
                  {placeholder}
                </div>
              )}

              {/* Layer 3: Interactive inline preview on blurred rich lines, or live textarea */}
              {showInlinePreview ? (
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onActivate?.();
                    setFocusedLine(line.lineIndex);
                    pendingFocusRef.current = {
                      lineIndex: line.lineIndex,
                      caret: line.body.length,
                    };
                  }}
                  className={`col-start-1 row-start-1 whitespace-pre-wrap break-words cursor-text ${typographyClass} ${
                    line.type === 'todo' && line.checked
                      ? 'line-through text-[var(--ws-muted)]'
                      : ''
                  }`}
                >
                  <InlineRichPreview text={line.body} />
                </div>
              ) : (
                <textarea
                  ref={(el) => {
                    textareaMapRef.current[line.lineIndex] = el;
                  }}
                  rows={1}
                  value={line.body}
                  spellCheck={line.type !== 'code-line'}
                  aria-label={`Line ${line.lineIndex + 1} (${line.type})`}
                  onFocus={(e) => {
                    onActivate?.();
                    setFocusedLine(line.lineIndex);
                    const c = e.currentTarget.selectionStart ?? 0;
                    const g = computeGlobalOffset(rawLines, line.lineIndex, line.prefix.length + c);
                    onCursorChange?.(g, g);
                  }}
                  onBlur={() => {
                    setComposingLine((curr) => (curr === line.lineIndex ? null : curr));
                    setSuppressedGhostLine((curr) => (curr === line.lineIndex ? null : curr));
                    window.setTimeout(() => {
                      setFocusedLine((curr) => (curr === line.lineIndex ? null : curr));
                    }, 80);
                  }}
                  onCompositionStart={() => setComposingLine(line.lineIndex)}
                  onCompositionEnd={() => {
                    setComposingLine((curr) => (curr === line.lineIndex ? null : curr));
                    if (line.body.length === 0) {
                      setSuppressedGhostLine((curr) => (curr === line.lineIndex ? null : curr));
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    const c = e.currentTarget.selectionStart ?? 0;
                    const g = computeGlobalOffset(rawLines, line.lineIndex, line.prefix.length + c);
                    onCursorChange?.(g, g);
                    syncSlashMenuForLine(line, line.body, c, e.currentTarget);
                  }}
                  onKeyUp={(e) => {
                    const c = e.currentTarget.selectionStart ?? 0;
                    const g = computeGlobalOffset(rawLines, line.lineIndex, line.prefix.length + c);
                    onCursorChange?.(g, g);
                  }}
                  onChange={(e) => handleLineBodyChange(line, e.target.value, e.currentTarget)}
                  onKeyDown={(e) => handleLineKeyDown(line, e)}
                  className={`col-start-1 row-start-1 w-full m-0 p-0 bg-transparent border-none resize-none overflow-hidden focus:outline-none ${typographyClass} ${
                    line.type === 'todo' && line.checked
                      ? 'line-through text-[var(--ws-muted)]'
                      : ''
                  }`}
                />
              )}
            </div>
          );

          // Code block body line
          if (line.type === 'code-line') {
            return (
              <div
                key={`ln-${line.lineIndex}`}
                className="bg-[#F8F9FA] border-x border-[#DADCE0] px-2.5 py-0.5 -mt-1"
              >
                {renderTextInputCell()}
              </div>
            );
          }

          // Blockquote line
          if (line.type === 'quote') {
            return (
              <div
                key={`ln-${line.lineIndex}`}
                className="border-l-[3px] border-l-[#4285F4] bg-[#F8F9FA] pl-2.5 pr-2 py-1"
              >
                {renderTextInputCell()}
              </div>
            );
          }

          // Interactive Todo Checkbox line
          if (line.type === 'todo') {
            const checked = Boolean(line.checked);
            return (
              <div key={`ln-${line.lineIndex}`} className="flex items-start gap-2 pl-0.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onActivate?.();
                    onChange(toggleTodoLine(value, line.lineIndex));
                  }}
                  aria-label={checked ? 'Mark todo incomplete' : 'Mark todo complete'}
                  aria-pressed={checked}
                  className="w-[15px] h-[15px] mt-[3px] shrink-0 flex items-center justify-center border transition-colors cursor-pointer"
                  style={{
                    backgroundColor: checked ? '#34A853' : '#FFFFFF',
                    borderColor: checked ? '#34A853' : '#202124',
                    color: '#FFFFFF',
                  }}
                >
                  {checked && <Check className="w-3 h-3 stroke-[3]" />}
                </button>
                {renderTextInputCell()}
              </div>
            );
          }

          // Bullet List line
          if (line.type === 'list') {
            return (
              <div key={`ln-${line.lineIndex}`} className="flex items-start gap-2 pl-1.5">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 mt-[7px] bg-[#4285F4] shrink-0"
                />
                {renderTextInputCell()}
              </div>
            );
          }

          // Headings (H1/H2/H3) & Paragraph
          return (
            <div
              key={`ln-${line.lineIndex}`}
              className={
                line.type === 'h1'
                  ? 'pt-0.5 pb-0.5'
                  : line.type === 'h2' || line.type === 'h3'
                    ? 'pt-0.5'
                    : ''
              }
            >
              {renderTextInputCell()}
            </div>
          );
        })}
      </div>

      {/* Floating Flat 0px Slash Command Context Menu (z-40, zero drop shadows, caret-anchored) */}
      {slashMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label="Slash command blocks"
            className="fixed z-40 w-[248px] max-w-[calc(100vw-16px)] bg-white border border-[#202124] divide-y divide-[#DADCE0] print:hidden"
            style={{
              top: `${slashMenu.top}px`,
              left: `${slashMenu.left}px`,
            }}
          >
            <div className="px-2.5 py-1.5 bg-[#F8F9FA] flex items-center justify-between text-[10px] font-mono-num font-bold text-[#5F6368]">
              <span className="inline-flex items-center gap-1">
                <Slash className="w-3 h-3 text-[#4285F4]" />
                <span>
                  {slashMenu.query ? `FILTER: /${slashMenu.query}` : 'MARKDOWN BLOCKS'}
                </span>
              </span>
              <span className="text-[9px]">{pick('↑↓ · ENTER', '↑↓ · ENTER')}</span>
            </div>

            <div className="max-h-[252px] overflow-y-auto flat-scroll divide-y divide-[#DADCE0]">
              {filteredCommands.length === 0 ? (
                <div className="px-3 py-3 text-xs text-[#5F6368]">
                  No block matches{' '}
                  <span className="font-mono-num font-bold">/{slashMenu.query}</span>
                </div>
              ) : (
                filteredCommands.map((cmd, idx) => {
                  const selected =
                    idx === Math.min(slashMenu.selectedIndex, filteredCommands.length - 1);
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() =>
                        setSlashMenu((prev) => (prev ? { ...prev, selectedIndex: idx } : null))
                      }
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applySlashCommand(cmd);
                      }}
                      className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                      style={{
                        backgroundColor: selected ? 'rgba(66, 133, 244, 0.08)' : '#FFFFFF',
                        borderLeft: selected ? '3px solid #4285F4' : '3px solid transparent',
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-6 h-6 shrink-0 flex items-center justify-center font-mono-num text-[10px] font-bold border"
                          style={{
                            backgroundColor: selected ? '#4285F4' : '#F8F9FA',
                            color: selected ? '#FFFFFF' : cmd.accentColor,
                            borderColor: selected ? '#4285F4' : '#DADCE0',
                          }}
                        >
                          {cmd.badge}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#202124] truncate">
                            {cmd.label}
                          </div>
                          <div className="text-[10px] text-[#5F6368] truncate">
                            {cmd.description}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-num text-[10px] text-[#5F6368] shrink-0 flex items-center gap-0.5">
                        {selected ? (
                          <CornerDownLeft className="w-3 h-3 text-[#4285F4]" />
                        ) : (
                          <span>/{cmd.id}</span>
                        )}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
