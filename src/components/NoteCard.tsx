import React, { useRef, useState } from 'react';
import {
  Check,
  Columns2,
  Copy,
  Eye,
  Maximize2,
  Pencil,
  Pin,
  Printer,
  Slash,
  Trash2,
} from 'lucide-react';
import type { NoteSlot, ViewArrangement } from '../types/notes';
import { countWordsAndChars } from '../lib/backupEngine';
import { toggleTodoLine } from '../lib/markdownEngine';
import {
  MarkdownSlashEditor,
  type MarkdownEditorHandle,
} from './MarkdownSlashEditor';
import { MarkdownRenderer } from './MarkdownRenderer';
import { useViewportBucket } from '../hooks/useViewportBucket';

type NoteViewMode = 'edit' | 'split' | 'preview';

interface NoteCardProps {
  note: NoteSlot;
  isActive: boolean;
  arrangement: ViewArrangement;
  accentColor?: string;
  onActivate: () => void;
  onChangeTitle: (title: string) => void;
  onChangeContent: (content: string) => void;
  onClearNote: (previousContent: string) => void;
  onCopied: (title: string) => void;
  onRequestFocusMode: () => void;
  onRequestPrint?: () => void;
  onTogglePin?: () => void;
  editorRef?: (handle: MarkdownEditorHandle | null) => void;
  onCursorChange?: (start: number, end: number) => void;
}

export const NoteCard: React.FC<NoteCardProps> = ({
  note,
  isActive,
  arrangement,
  accentColor = '#4285F4',
  onActivate,
  onChangeTitle,
  onChangeContent,
  onClearNote,
  onCopied,
  onRequestFocusMode,
  onRequestPrint,
  onTogglePin,
  editorRef,
  onCursorChange,
}) => {
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<NoteViewMode>('edit');
  const localEditorRef = useRef<MarkdownEditorHandle | null>(null);
  const { words, chars } = countWordsAndChars(note.content);
  // 3-column cards are only usable at true desktop width; on phones/duo the
  // same arrangement falls back to stacked full-width cards (toolbar intact).
  const viewportBucket = useViewportBucket();
  const isColumns = arrangement === 'columns' && viewportBucket === 'desktop';
  const effectiveMode: NoteViewMode = isColumns && viewMode === 'split' ? 'edit' : viewMode;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(note.content);
      } else {
        const ta = document.createElement('textarea');
        ta.value = note.content;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      onCopied(note.title || `Note ${note.slotIndex + 1}`);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard blocked
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!note.content) return;
    const prev = note.content;
    onChangeContent('');
    onClearNote(prev);
  };

  const handleTriggerSlash = (e: React.MouseEvent) => {
    e.stopPropagation();
    onActivate();
    if (effectiveMode === 'preview') {
      setViewMode('edit');
      window.requestAnimationFrame(() => localEditorRef.current?.openSlashMenu());
    } else {
      localEditorRef.current?.openSlashMenu();
    }
  };

  return (
    <article
      onClick={onActivate}
      aria-label={`Note ${note.slotIndex + 1}: ${note.title}`}
      className="flex flex-col bg-[var(--ws-surface)] border transition-colors"
      style={{
        borderColor: isActive ? accentColor : 'var(--ws-border)',
        height: isColumns ? '264px' : '192px',
      }}
    >
      {/* Top 3px solid accent indicator bar */}
      <div
        className="h-[3px] shrink-0 w-full"
        style={{ backgroundColor: isActive ? accentColor : 'transparent' }}
      />

      {/* Fixed 36px Note Card Header */}
      <div className="min-h-[44px] shrink-0 flex items-center justify-between gap-1.5 px-2.5 border-b border-[var(--ws-border)] bg-[var(--ws-surface)]">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <span
            className="w-5 h-5 flex items-center justify-center text-[10px] font-bold font-mono-num shrink-0 select-none"
            style={{
              backgroundColor: isActive ? accentColor : '#F8F9FA',
              color: isActive ? '#FFFFFF' : '#5F6368',
              border: isActive ? `1px solid ${accentColor}` : '1px solid #DADCE0',
            }}
          >
            0{note.slotIndex + 1}
          </span>
          <input
            type="text"
            value={note.title}
            onFocus={onActivate}
            onChange={(e) => onChangeTitle(e.target.value)}
            maxLength={32}
            aria-label={`Note ${note.slotIndex + 1} title`}
            placeholder={`Note ${note.slotIndex + 1}`}
            className="w-full min-w-0 bg-transparent text-xs font-semibold text-[var(--ws-ink)] placeholder:text-[var(--ws-muted)] border-none p-0 focus:outline-none truncate"
          />
        </div>

        <div className="flex items-center shrink-0 border border-[var(--ws-border)] divide-x divide-[var(--ws-border)]">
          {onTogglePin && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onActivate();
                onTogglePin();
              }}
              aria-pressed={Boolean(note.pinned)}
              title={note.pinned ? 'Unpin note' : 'Pin note (syncs across PWA & Extension)'}
              aria-label={note.pinned ? `Unpin ${note.title}` : `Pin ${note.title}`}
              className="min-h-[44px] w-[32px] min-w-[32px] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              style={{
                backgroundColor: note.pinned ? '#FBBC05' : 'var(--ws-surface)',
                color: note.pinned ? '#202124' : 'var(--ws-muted)',
              }}
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
          )}
          {/* Edit / Split / Preview Mode Controls */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onActivate();
              setViewMode(effectiveMode === 'edit' ? 'preview' : 'edit');
            }}
            aria-pressed={effectiveMode === 'preview'}
            title={effectiveMode === 'preview' ? 'Switch to Live Edit' : 'Markdown Preview'}
            aria-label={effectiveMode === 'preview' ? 'Edit note' : 'Preview rendered Markdown'}
            className="min-h-[44px] w-[32px] min-w-[32px] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            style={{
              backgroundColor: effectiveMode === 'preview' ? '#4285F4' : 'var(--ws-surface)',
              color: effectiveMode === 'preview' ? '#FFFFFF' : 'var(--ws-muted)',
            }}
          >
            {effectiveMode === 'preview' ? (
              <Pencil className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
          </button>

          {!isColumns && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onActivate();
                setViewMode((prev) => (prev === 'split' ? 'edit' : 'split'));
              }}
              aria-pressed={effectiveMode === 'split'}
              title="Split Edit & Live Preview"
              aria-label="Toggle split edit and preview"
              className="min-h-[44px] w-[32px] min-w-[32px] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              style={{
                backgroundColor: effectiveMode === 'split' ? '#4285F4' : 'var(--ws-surface)',
                color: effectiveMode === 'split' ? '#FFFFFF' : 'var(--ws-muted)',
              }}
            >
              <Columns2 className="w-3.5 h-3.5" />
            </button>
          )}

          {!isColumns && onRequestPrint && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onActivate();
                onRequestPrint();
              }}
              title="Print / Export A4 PDF"
              aria-label={`Print ${note.title} as A4 PDF`}
              className="min-h-[44px] w-[32px] min-w-[32px] flex items-center justify-center bg-[var(--ws-surface)] text-[var(--ws-muted)] hover:text-[#4285F4] transition-colors shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            title={copied ? 'Copied' : 'Copy note'}
            aria-label={`Copy ${note.title}`}
            className="min-h-[44px] w-[32px] min-w-[32px] flex items-center justify-center bg-[var(--ws-surface)] text-[var(--ws-muted)] hover:text-[#4285F4] transition-colors shrink-0 cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#34A853]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleClear}
            disabled={!note.content}
            title="Clear note"
            aria-label={`Clear ${note.title}`}
            className="min-h-[44px] w-[32px] min-w-[32px] flex items-center justify-center bg-[var(--ws-surface)] text-[var(--ws-muted)] hover:text-[#EA4335] hover:bg-[#EA4335]/[0.06] disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onActivate();
              onRequestFocusMode();
            }}
            title="Focus Mode"
            aria-label={`Focus ${note.title}`}
            className="min-h-[44px] w-[32px] min-w-[32px] flex items-center justify-center bg-[var(--ws-surface)] text-[var(--ws-muted)] hover:text-[#4285F4] transition-colors shrink-0 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Markdown Slash Editor / Split Preview / Rendered Preview */}
      {effectiveMode === 'preview' ? (
        <div className="flex-1 min-h-0 overflow-y-auto flat-scroll px-3 py-2.5 bg-[var(--ws-surface)]">
          <MarkdownRenderer
            content={note.content}
            compact
            onToggleTodo={(lineIdx) => onChangeContent(toggleTodoLine(note.content, lineIdx))}
          />
        </div>
      ) : effectiveMode === 'split' ? (
        <div className="flex-1 min-h-0 grid grid-cols-2 divide-x divide-[var(--ws-border)]">
          <div className="min-h-0 flex flex-col">
            <MarkdownSlashEditor
              value={note.content}
              onChange={onChangeContent}
              compact
              placeholder="Type / for blocks…"
              ariaLabel={`${note.title} split Markdown editor`}
              onActivate={onActivate}
              onCursorChange={onCursorChange}
              editorRef={(handle) => {
                localEditorRef.current = handle;
                editorRef?.(handle);
              }}
            />
          </div>
          <div className="min-h-0 overflow-y-auto flat-scroll px-2.5 py-2 bg-[var(--ws-canvas)]/40">
            <MarkdownRenderer
              content={note.content}
              compact
              onToggleTodo={(lineIdx) => onChangeContent(toggleTodoLine(note.content, lineIdx))}
            />
          </div>
        </div>
      ) : (
        <MarkdownSlashEditor
          value={note.content}
          onChange={onChangeContent}
          compact={isColumns}
          placeholder={isColumns ? 'Type / or write…' : 'Type / for commands, or start writing…'}
          ariaLabel={`${note.title} Markdown editor`}
          onActivate={onActivate}
          onCursorChange={onCursorChange}
          editorRef={(handle) => {
            localEditorRef.current = handle;
            editorRef?.(handle);
          }}
        />
      )}

      {/* Fixed 26px Monospace Metrics Footer with Synced Tags & 1-tap / Slash Menu Trigger */}
      <div className="min-h-[36px] shrink-0 flex items-center justify-between gap-2 px-3 border-t border-[var(--ws-border)] bg-[var(--ws-canvas)] text-[11px] text-[var(--ws-muted)] select-none">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono-num truncate">
            {isColumns ? `${words}w / ${chars}c` : `${words} words · ${chars} chars`}
          </span>
          {!isColumns && note.tags && note.tags.length > 0 && (
            <div className="hidden sm:flex items-center gap-1 shrink-0">
              {note.tags.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="px-1 bg-white border border-[#DADCE0] font-mono-num text-[9px] font-bold text-[#4285F4]"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
        {!isColumns && (
          <button
            type="button"
            onClick={handleTriggerSlash}
            title="Open / Slash Command Menu"
            className="inline-flex items-center gap-1 min-h-[36px] px-1 font-mono-num text-[10px] font-bold text-[#5F6368] hover:text-[#4285F4] transition-colors cursor-pointer shrink-0"
          >
            <Slash className="w-2.5 h-2.5 text-[#4285F4]" />
            <span>
              {effectiveMode === 'split'
                ? 'SPLIT'
                : effectiveMode === 'preview'
                  ? 'PREVIEW'
                  : 'COMMANDS'}
            </span>
          </button>
        )}
      </div>
    </article>
  );
};
