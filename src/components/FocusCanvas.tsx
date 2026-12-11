import React, { useEffect, useRef, useState } from 'react';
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
import type { SupportedLocale } from '../data/seoContent';
import { createNoteSlots } from '../lib/storageAdapter';
import { trackMonetizationEvent } from '../lib/monetizationTracking';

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
  locale?: SupportedLocale;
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
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => (text.en);
  // Monetization telemetry only — no visual/behaviour change to /focus.
  const focusImpressionTrackedRef = useRef(false);
  useEffect(() => {
    if (isPro || focusImpressionTrackedRef.current) return;
    focusImpressionTrackedRef.current = true;
    trackMonetizationEvent('paywall_impression', { gate: 'focus' });
  }, [isPro]);
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<FocusViewMode>('edit');
  // SECURITY (PRM-146): without Pro the canvas must NEVER mount real user
  // notes behind the paywall — render only a generic demo folder so zero
  // real titles, folder names, content, or counts enter the DOM.
  const demoFolder: Folder = {
    id: 'focus-demo',
    name: pick({ vi: 'Thư mục mẫu', en: 'Demo folder' }),
    isDefault: true,
    createdAt: 0,
    updatedAt: 0,
    notes: createNoteSlots(
      'focus-demo',
      [
        pick({ vi: 'Ghi chú mẫu — bị khoá bởi Pro', en: 'Sample note — locked by Pro' }),
        pick({ vi: 'Mẫu thứ hai', en: 'Second sample' }),
        pick({ vi: 'Mẫu thứ ba', en: 'Third sample' }),
      ],
      [
        pick({
          vi: '# Bản xem trước mẫu\n\nNội dung thật của bạn **không** hiển thị ở đây khi chưa mở khoá Pro.\n\n- [ ] Đăng nhập bằng tài khoản Pro để mở khoá',
          en: '# Sample preview\n\nYour real content is **not** shown here until Pro is unlocked.\n\n- [ ] Sign in with a Pro account to unlock',
        }),
        '',
        '',
      ],
    ),
  };
  const visibleFolders = isPro ? folders : [demoFolder];
  const folder = visibleFolders.find((f) => f.id === activeFolderId) ?? visibleFolders[0];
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
            onChange={(e) => { if (isPro) onSelectFolder(e.target.value); }}
            aria-label={pick({ vi: 'Thư mục ở chế độ tập trung', en: 'Focus mode folder' })}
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
            aria-label={pick({ vi: 'Chọn ghi chú tập trung', en: 'Focus note selector' })}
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
            aria-label={pick({ vi: 'Chế độ xem Markdown', en: 'Markdown view mode' })}
            className="flex items-center border border-[#DADCE0] divide-x divide-[#DADCE0]"
          >
            <button
              type="button"
              onClick={() => setViewMode('edit')}
              aria-pressed={effectiveMode === 'edit'}
              title={pick({ vi: 'Sửa Markdown trực tiếp', en: 'Live Markdown Edit' })}
              className="h-[32px] px-2 flex items-center gap-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: effectiveMode === 'edit' ? '#4285F4' : '#FFFFFF',
                color: effectiveMode === 'edit' ? '#FFFFFF' : '#5F6368',
              }}
            >
              <Pencil className="w-3 h-3" />
              <span>{pick({ vi: 'Sửa', en: 'Edit' })}</span>
            </button>

            {!compact && (
              <button
                type="button"
                onClick={() => setViewMode('split')}
                aria-pressed={effectiveMode === 'split'}
                title={pick({ vi: 'Sửa & Xem trước tách đôi', en: 'Split Edit & Preview' })}
                className="h-[32px] px-2 flex items-center gap-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: effectiveMode === 'split' ? '#4285F4' : '#FFFFFF',
                  color: effectiveMode === 'split' ? '#FFFFFF' : '#5F6368',
                }}
              >
                <Columns2 className="w-3 h-3" />
                <span>{pick({ vi: 'Chia đôi', en: 'Split' })}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setViewMode('preview')}
              aria-pressed={effectiveMode === 'preview'}
              title={pick({ vi: 'Xem trước Markdown đã hiển thị', en: 'Rendered Markdown Preview' })}
              className="h-[32px] px-2 flex items-center gap-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: effectiveMode === 'preview' ? '#4285F4' : '#FFFFFF',
                color: effectiveMode === 'preview' ? '#FFFFFF' : '#5F6368',
              }}
            >
              <Eye className="w-3 h-3" />
              <span>{pick({ vi: 'Xem trước', en: 'Preview' })}</span>
            </button>
          </div>

          {onRequestPrint && (
            <button
              type="button"
              onClick={() => onRequestPrint(note, folder.name)}
              title={pick({ vi: 'In / Xuất PDF A4', en: 'Print / Export A4 PDF' })}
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
            <span>{copied ? pick({ vi: 'Đã chép', en: 'Copied' }) : pick({ vi: 'Chép', en: 'Copy' })}</span>
          </button>

          {onExitFocus && (
            <button
              type="button"
              onClick={onExitFocus}
              className="min-h-[32px] px-2.5 flex items-center gap-1 text-xs font-semibold bg-[#202124] text-white border border-[#202124] whitespace-nowrap cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>{pick({ vi: 'Ghi chú', en: 'Notes' })}</span>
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
            onChange={(e) => { if (isPro) onChangeTitle(folder.id, activeNoteIndex, e.target.value); }}
            placeholder={pick({ vi: 'Ghi chú chưa đặt tên', en: 'Untitled note' })}
            aria-label={pick({ vi: 'Tiêu đề ghi chú tập trung', en: 'Focus note title' })}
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
                onChange={(next) => { if (isPro) onChangeContent(folder.id, activeNoteIndex, next); }}
                largeText
                placeholder={pick({ vi: 'Gõ / để chèn khối Markdown (H1, H2, Todo, Trích dẫn, Code) hoặc viết tự do…', en: 'Type / for Markdown blocks (H1, H2, Todo, Quote, Code) or write freely…' })}
                ariaLabel={pick({ vi: 'Khung soạn Markdown tập trung', en: 'Focus mode Markdown canvas' })}
              />
            </div>
          )}

          {(effectiveMode === 'preview' || effectiveMode === 'split') && (
            <div className="flex-1 min-h-[320px] overflow-y-auto flat-scroll px-5 py-4 bg-[#FFFFFF]">
              <MarkdownRenderer
                content={note.content}
                onToggleTodo={(lineIdx) => {
                  if (isPro) {
                    onChangeContent(
                      folder.id,
                      activeNoteIndex,
                      toggleTodoLine(note.content, lineIdx)
                    );
                  }
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Minimal Metrics Footer */}
      <div className="h-[34px] shrink-0 flex items-center justify-between px-4 border-t border-[#DADCE0] bg-[#F8F9FA] text-[11px] text-[#5F6368]">
        <span className="font-mono-num">
          {words} {pick({ vi: 'từ', en: 'words' })} · {chars} {pick({ vi: 'ký tự', en: 'chars' })}
        </span>
        <span className="font-mono-num uppercase">
          {effectiveMode === 'split'
            ? pick({ vi: 'Markdown chia đôi', en: 'Split Markdown' })
            : effectiveMode === 'preview'
              ? pick({ vi: 'Xem trước Markdown', en: 'Markdown Preview' })
              : pick({ vi: 'Gõ / để chèn khối · Tập trung', en: 'Type / for blocks · Focus' })}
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
                  <span>{pick({ vi: 'Chế độ Tập trung', en: 'Focus Mode' })}</span>
                </span>
                <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#34A853] text-white">
                  PRO
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#5F6368]">
                {pick({ vi: 'Loại bỏ mọi thành phần gây xao nhãng vào một bề mặt Markdown đơn sắc sắc nét với Xem trước tách đôi và xuất PDF A4. Mở khoá bằng', en: 'Strip away all UI distractions into a crisp monochrome Markdown surface with Split Preview and A4 PDF export. Unlock with' })}{' '}
                <span className="font-mono-num font-bold text-[#202124]">PRO-2026-UNLOCK</span>.
              </p>
            </div>
            <div className="p-3 bg-[#F8F9FA]">
              <button
                type="button"
                onClick={() => { trackMonetizationEvent('paywall_click', { gate: 'focus' }); onOpenUpgrade(); }}
                className="w-full min-h-[40px] px-4 flex items-center justify-center gap-2 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>{pick({ vi: 'Mở khoá không gian Pro', en: 'Unlock Pro Workspace' })}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
