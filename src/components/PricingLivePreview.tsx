import React, { useCallback, useRef, useState } from 'react';
import { ChevronDown, Sparkles } from 'lucide-react';
import { MarkdownSlashEditor } from './MarkdownSlashEditor';
import type { SupportedLocale } from '../data/seoContent';
import { useSmartJumpExpand } from '../lib/smartJump';

interface PricingLivePreviewProps {
  locale: SupportedLocale;
  onToast: (message: string) => void;
  sectionId?: string;
  defaultOpen?: boolean;
}

const SAMPLE_VI = 'Thử ngay: gõ dấu "/" để mở lệnh Markdown\n- [ ] Việc đầu tiên cần làm hôm nay';
const SAMPLE_EN = 'Try it now: type "/" to open Markdown commands\n- [ ] First task to do today';

/**
 * "Try before you buy" sandbox embedded in /pricing — reuses the real
 * MarkdownSlashEditor (slash commands + Ghost Text) with local-only state.
 * Defaults to collapsed with a crisp 0px arrow toggle; auto-expands on smart-jump.
 */
export const PricingLivePreview: React.FC<PricingLivePreviewProps> = ({
  locale,
  onToast,
  sectionId = 'pricing-sandbox',
  defaultOpen = false,
}) => {
  const pick = (vi: string, en: string) => (locale === 'vi' ? vi : en);
  const [expanded, setExpanded] = useState(defaultOpen);
  const [value, setValue] = useState(() => (locale === 'vi' ? SAMPLE_VI : SAMPLE_EN));
  const toastedRef = useRef(false);
  const sectionRef = useRef<HTMLElement | null>(null);

  const handleSmartExpand = useCallback(() => setExpanded(true), []);
  useSmartJumpExpand(sectionId, handleSmartExpand, sectionRef);

  // Keep the untouched sample in the active language when toggling VI/EN.
  React.useEffect(() => {
    setValue((prev) => (prev === SAMPLE_VI || prev === SAMPLE_EN ? (locale === 'vi' ? SAMPLE_VI : SAMPLE_EN) : prev));
  }, [locale]);

  return (
    <section
      id={sectionId}
      ref={sectionRef}
      className="bg-[var(--ws-surface)] border border-[var(--ws-border)] border-l-[3px] border-l-[#4285F4]"
      aria-label={pick('Dùng thử PinNote trực tiếp trên trang', 'Try PinNote live on this page')}
    >
      <div className="h-[3px] w-full bg-[#4285F4]" />
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={`${sectionId}-panel`}
        onClick={() => setExpanded((v) => !v)}
        className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[var(--ws-surface)] hover:bg-[#F8F9FA] text-left cursor-pointer"
      >
        <span className="flex flex-wrap items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#4285F4] shrink-0" />
          <span className="text-xs font-bold text-[var(--ws-ink)]">
            {pick('Dùng thử trước khi mua — sandbox trực tiếp', 'Try before you buy — live sandbox')}
          </span>
          <span className="px-1.5 py-0.5 font-mono-num text-[9px] font-bold bg-[#E6F4EA] text-[#137333] border border-[#137333] shrink-0">
            {pick('KHÔNG CẦN ĐĂNG KÝ', 'NO SIGN-UP NEEDED')}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#4285F4] shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {expanded && (
        <div id={`${sectionId}-panel`} className="px-3.5 pb-3.5 pt-2.5 space-y-2.5 border-t border-[var(--ws-border)]">
          <p className="m-0 text-[11px] leading-relaxed text-[var(--ws-muted)]">
            {pick(
              'Đây là trình soạn thật của PinNote: gõ "/" để mở menu lệnh Markdown và xem Ghost Text gợi ý inline. Nội dung chỉ nằm trong phiên này, không lưu lên máy chủ.',
              'This is the real PinNote editor: type "/" to open the Markdown command menu and watch Ghost Text suggestions inline. Content stays in this session only — nothing is uploaded.',
            )}
          </p>
          <div className="border border-[var(--ws-border)] bg-[var(--ws-canvas)]">
            <MarkdownSlashEditor
              value={value}
              onChange={(next) => {
                setValue(next);
                if (!toastedRef.current && (next.includes('/') || next.length > 40)) {
                  toastedRef.current = true;
                  onToast(
                    pick(
                      'Sandbox chạy thật ngay trong trình duyệt — Pro không chặn slash command hay Ghost Text.',
                      'The sandbox runs fully in-browser — Pro never blocks slash commands or Ghost Text.',
                    ),
                  );
                }
              }}
              compact
              placeholder={pick('Bắt đầu gõ thử… (gõ "/" để mở lệnh)', 'Start typing… (type "/" for commands)')}
              ariaLabel={pick('Sandbox dùng thử PinNote', 'PinNote try-it sandbox')}
            />
          </div>
          <p className="m-0 font-mono-num text-[10px] text-[var(--ws-muted)]">
            {pick(
              'Miễn phí mãi mãi: slash command + Ghost Text · Khóa Pro: Focus Mode, themes, snapshot AES-256, Paid Sync API.',
              'Free forever: slash commands + Ghost Text · Pro-gated: Focus Mode, themes, AES-256 snapshots, Paid Sync API.',
            )}
          </p>
        </div>
      )}
    </section>
  );
};
