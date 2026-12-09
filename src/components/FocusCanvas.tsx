import React, { useState } from 'react';
import {
  Check,
  Columns2,
  Copy,
  Eye,
  Lock,
  Minimize2,
  Pencil,
  Printer,
  Sparkles,
} from 'lucide-react';
import type { Folder, NoteSlot } from '../types/notes';
import { countWordsAndChars } from '../lib/backupEngine';
import { toggleTodoLine } from '../lib/markdownEngine';
import { MarkdownSlashEditor } from './MarkdownSlashEditor';
import { MarkdownRenderer } from './MarkdownRenderer';

type FocusViewMode = 'edit' | 'split' | 'preview';

interface FocusCanvasProps {
  folders: Folder[];
  activeFolderId: string;
  activeNoteIndex: 0 | 1 | 2;
  isPro: boolean;
  compact?: boolean;
  onSelectFolder: (folderId: string) => void;
  onSelectNoteIndex: (index: 0 | 1 | 2) => void;
  onChangeTitle: (folderId: string, index: 0 | 1 | 2, title: string) => void;
  onChangeContent: (folderId: string, index: 0 | 1 | 2, content: string) => void;
  onOpenUpgrade: () => void;
  onRequestPrint?: (note: NoteSlot, folderName: string) => void;
  onExitFocus?: () => void;
}

export const FocusCanvas: React.FC<FocusCanvasProps> = ({
  folders,
  activeFolderId,
  activeNoteIndex,
  isPro,
  compact = false,
  onSelectFolder,
  onSelectNoteIndex,
  onChangeTitle,
  onChangeContent,
  onOpenUpgrade,
  onRequestPrint,
  onExitFocus,
}) => {
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<FocusViewMode>('edit');
  const folder = folders.find((f) => f.id === activeFolderId) ?? folders[0];
  const note = folder.notes[activeNoteIndex];
  const { words, chars } = countWordsAndChars(note.content);

  const effectiveMode: FocusViewMode = compact && viewMode === 'split' ? 'edit' : viewMode;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(note.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard error
    }
  };

  return (
    <div
      className="relative flex flex-col bg-white border border-[#DADCE0]"
      style={{ minHeight: compact ? '474px' : '540px' }}
    >
      {/* Top 3px Monochrome Ink Bar */}
      <div className="h-[3px] w-full bg-[#202124]" />

      {/* Minimal Header Strip */}
      <div className="min-h-[44px] flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-[#DADCE0] bg-[#FFFFFF]">
        <div className="flex items-center gap-2 min-w-0">
          <select
            value={folder.id}
            onChange={(e) => onSelectFolder(e.target.value)}
            aria-label="Focus mode folder"
            className="h-[32px] px-2 text-xs font-semibold bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] cursor-pointer"
          >
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <div
            className="flex items-center border border-[#DADCE0] divide-x divide-[#DADCE0]"
            role="tablist"
            aria-label="Focus note selector"
          >
            {([0, 1, 2] as const).map((idx) => {
              const selected = activeNoteIndex === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onSelectNoteIndex(idx)}
                  className="h-[32px] px-2.5 text-xs font-mono-num font-bold transition-colors cursor-pointer"
                  style={{
                    backgroundColor: selected ? '#202124' : '#FFFFFF',
                    color: selected ? '#FFFFFF' : '#5F6368',
                  }}
                >
                  0{idx + 1}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Edit / Split / Preview Mode Switcher */}
          <div
            role="group"
            aria-label="Markdown view mode"
            className="flex items-center border border-[#DADCE0] divide-x divide-[#DADCE0]"
          >
            <button
              type="button"
              onClick={() => setViewMode('edit')}
              aria-pressed={effectiveMode === 'edit'}
              title="Live Markdown Edit"
              className="h-[32px] px-2 flex items-center gap-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: effectiveMode === 'edit' ? '#4285F4' : '#FFFFFF',
                color: effectiveMode === 'edit' ? '#FFFFFF' : '#5F6368',
              }}
            >
              <Pencil className="w-3 h-3" />
              <span>Edit</span>
            </button>

            {!compact && (
              <button
                type="button"
                onClick={() => setViewMode('split')}
                aria-pressed={effectiveMode === 'split'}
                title="Split Edit & Preview"
                className="h-[32px] px-2 flex items-center gap-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: effectiveMode === 'split' ? '#4285F4' : '#FFFFFF',
                  color: effectiveMode === 'split' ? '#FFFFFF' : '#5F6368',
                }}
              >
                <Columns2 className="w-3 h-3" />
                <span>Split</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setViewMode('preview')}
              aria-pressed={effectiveMode === 'preview'}
              title="Rendered Markdown Preview"
              className="h-[32px] px-2 flex items-center gap-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: effectiveMode === 'preview' ? '#4285F4' : '#FFFFFF',
                color: effectiveMode === 'preview' ? '#FFFFFF' : '#5F6368',
              }}
            >
              <Eye className="w-3 h-3" />
              <span>Preview</span>
            </button>
          </div>

          {onRequestPrint && (
            <button
              type="button"
              onClick={() => onRequestPrint(note, folder.name)}
              title="Print / Export A4 PDF"
              className="min-h-[32px] px-2.5 flex items-center gap-1 text-xs font-semibold bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              {!compact && <span>A4 PDF</span>}
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[32px] px-2.5 flex items-center gap-1.5 text-xs font-semibold bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] whitespace-nowrap cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#34A853]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          {onExitFocus && (
            <button
              type="button"
              onClick={onExitFocus}
              className="min-h-[32px] px-2.5 flex items-center gap-1 text-xs font-semibold bg-[#202124] text-white border border-[#202124] whitespace-nowrap cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Notes</span>
            </button>
          )}
        </div>
      </div>

      {/* Distraction-free Pure Paper Canvas */}
      <div className="flex-1 flex flex-col bg-white text-[#202124] min-h-0">
        <div className="px-5 pt-4 pb-2 border-b border-[#F1F3F4]">
          <input
            type="text"
            value={note.title}
            onChange={(e) => onChangeTitle(folder.id, activeNoteIndex, e.target.value)}
            placeholder="Untitled note"
            aria-label="Focus note title"
            className="w-full text-lg font-bold tracking-tight text-[#202124] placeholder:text-[#5F6368]/60 bg-transparent border-none p-0 focus:outline-none"
          />
        </div>

        <div
          className={`flex-1 min-h-[340px] ${
            effectiveMode === 'split'
              ? 'grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#DADCE0]'
              : 'flex flex-col'
          }`}
        >
          {(effectiveMode === 'edit' || effectiveMode === 'split') && (
            <div className="flex-1 flex flex-col min-h-[320px] px-2 py-1.5">
              <MarkdownSlashEditor
                value={note.content}
                onChange={(next) => onChangeContent(folder.id, activeNoteIndex, next)}
                largeText
                placeholder="Type / for Markdown blocks (H1, H2, Todo, Quote, Code) or write freely…"
                ariaLabel="Focus mode Markdown canvas"
              />
            </div>
          )}

          {(effectiveMode === 'preview' || effectiveMode === 'split') && (
            <div className="flex-1 min-h-[320px] overflow-y-auto flat-scroll px-5 py-4 bg-[#FFFFFF]">
              <MarkdownRenderer
                content={note.content}
                onToggleTodo={(lineIdx) =>
                  onChangeContent(
                    folder.id,
                    activeNoteIndex,
                    toggleTodoLine(note.content, lineIdx)
                  )
                }
              />
            </div>
          )}
        </div>
      </div>

      {/* Minimal Metrics Footer */}
      <div className="h-[34px] shrink-0 flex items-center justify-between px-4 border-t border-[#DADCE0] bg-[#F8F9FA] text-[11px] text-[#5F6368]">
        <span className="font-mono-num">
          {words} words · {chars} chars
        </span>
        <span className="font-mono-num uppercase">
          {effectiveMode === 'split'
            ? 'Split Markdown'
            : effectiveMode === 'preview'
              ? 'Markdown Preview'
              : 'Type / for blocks · Focus'}
        </span>
      </div>

      {/* Frosted Paywall Overlay when Free Tier */}
      {!isPro && (
        <div className="absolute inset-0 z-10 frosted-paywall flex items-center justify-center p-5">
          <div className="w-full max-w-[320px] bg-white border border-[#202124] divide-y divide-[#DADCE0]">
            <div className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#202124]">
                  <Lock className="w-4 h-4 text-[#4285F4]" />
                  <span>Focus Mode</span>
                </span>
                <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#34A853] text-white">
                  PRO
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#5F6368]">
                Strip away all UI distractions into a crisp monochrome Markdown surface with Split
                Preview and A4 PDF export. Unlock with{' '}
                <span className="font-mono-num font-bold text-[#202124]">PRO-2026-UNLOCK</span>.
              </p>
            </div>
            <div className="p-3 bg-[#F8F9FA]">
              <button
                type="button"
                onClick={onOpenUpgrade}
                className="w-full min-h-[40px] px-4 flex items-center justify-center gap-2 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>Unlock Pro Workspace</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
