import React, { useEffect, useMemo, useRef } from 'react';
import { trackMonetizationEvent } from '../lib/monetizationTracking';
import { Crown, Printer, ShieldCheck, X } from 'lucide-react';
import type { NoteSlot } from '../types/notes';
import type { UserRole } from '../types/admin';
import { countWordsAndChars } from '../lib/backupEngine';
import {
  generateBarcodePattern,
  getDeterministicGoogleSubId,
} from '../lib/markdownEngine';
import { MarkdownRenderer } from './MarkdownRenderer';
import { useDeviceIp } from '../hooks/useDeviceIp';
import { APP_VERSION } from '../lib/appVersion';

interface NotePrintModalProps {
  locale?: 'vi' | 'en';
  note: NoteSlot;
  folderName: string;
  userRole: UserRole;
  accountSeed: string;
  verifiedGoogleSub?: string | null;
  onUpgradeLifetime?: () => void;
  onClose: () => void;
}

export const NotePrintModal: React.FC<NotePrintModalProps> = ({
  locale = 'vi',
  note,
  folderName,
  userRole,
  accountSeed,
  verifiedGoogleSub,
  onUpgradeLifetime,
  onClose,
}) => {
  const pick = (vi: string, en: string) => (locale === 'vi' ? vi : en);
  const isLifetime = userRole === 'lifetime' || userRole === 'admin';
  const pdfImpressionTrackedRef = useRef(false);
  useEffect(() => {
    if (isLifetime || pdfImpressionTrackedRef.current) return;
    pdfImpressionTrackedRef.current = true;
    trackMonetizationEvent('paywall_impression', { gate: 'pdf' });
  }, [isLifetime]);
  const { words, chars } = countWordsAndChars(note.content);
  // Device/caller IP for the print footer (cached lookup, "N/A" fallback —
  // resolution never blocks printing/exporting).
  const deviceIp = useDeviceIp();

  const googleSubId = useMemo(
    () =>
      verifiedGoogleSub && verifiedGoogleSub.trim()
        ? verifiedGoogleSub.trim()
        : getDeterministicGoogleSubId(`${accountSeed}:${userRole}`),
    [accountSeed, userRole, verifiedGoogleSub]
  );

  const barcode = useMemo(
    () => generateBarcodePattern(`GSUB-${googleSubId}`),
    [googleSubId]
  );

  const formattedDate = new Date(note.updatedAt || Date.now()).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`A4 Print Preview: ${note.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 print:bg-white print:p-0 print:static"
    >
      <div className="receipt-print-sheet w-full max-w-[700px] max-h-[92dvh] overflow-y-auto flat-scroll bg-white border border-[#202124] flex flex-col print:max-w-none print:max-h-none print:border-0 print:overflow-visible">
        {/* Non-printable Action Bar */}
        <div className="px-4 py-2.5 bg-[#202124] text-white flex flex-wrap items-center justify-between gap-2 print:hidden shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="px-1.5 py-0.5 text-[10px] font-mono-num font-bold shrink-0"
              style={{
                backgroundColor: isLifetime ? '#34A853' : '#FBBC05',
                color: isLifetime ? '#FFFFFF' : '#202124',
              }}
            >
              {isLifetime ? 'CLEAN A4' : 'WATERMARKED'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0">
            {!isLifetime && onUpgradeLifetime && (
              <button
                type="button"
                onClick={() => {
                  trackMonetizationEvent('paywall_click', { gate: 'pdf' });
                  onClose();
                  onUpgradeLifetime();
                }}
                className="min-h-[44px] px-2.5 bg-[#FBBC05] text-[#202124] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>{pick('Gỡ hình chìm', 'Remove Watermark')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{pick('In / PDF', 'Print / PDF')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="w-[44px] h-[44px] min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center bg-[#3C4043] hover:bg-[#EA4335] text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div className="flex-1 min-h-[540px] p-4 sm:p-8 bg-white text-[#202124] flex flex-col justify-between gap-6 print:p-0 print:min-h-[260mm]">
          <div className="space-y-5">
            {/* Editorial Document Header */}
            <div className="flex items-start justify-between gap-3 sm:gap-4 pb-4 border-b-2 border-[#202124]">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 bg-[#4285F4] text-white font-mono-num font-bold text-xs flex items-center justify-center shrink-0">
                  PN
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-mono-num font-bold uppercase tracking-wider text-[#5F6368]">
                    PinNote · {folderName} · Slot 0{note.slotIndex + 1}
                  </div>
                  <h1 className="m-0 mt-0.5 text-[18px] sm:text-[22px] font-bold leading-[1.25] tracking-tight text-[#202124] break-words">
                    {note.title || `Note ${note.slotIndex + 1}`}
                  </h1>
                </div>
              </div>
              <div className="text-right min-w-0 font-mono-num text-[10px] text-[#5F6368] space-y-0.5 break-words">
                <div className="font-bold text-[#202124]">
                  {words} words · {chars} chars
                </div>
                <div>{formattedDate}</div>
                <div className="uppercase">{userRole} tier</div>
              </div>
            </div>

            {/* Rendered Markdown Body */}
            <div className="min-h-[260px]">
              <MarkdownRenderer content={note.content} printMode />
            </div>
          </div>

          {/* Footer: Non-removable Google Sub ID + Barcode Watermark for non-Lifetime users */}
          {!isLifetime ? (
            <div
              aria-label="Document verification watermark"
              className="mt-auto pt-4 border-t-2 border-[#202124] bg-[#F8F9FA] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 select-none"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-mono-num uppercase tracking-wider text-[#202124]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#4285F4] shrink-0" />
                  <span>
                    <span className="font-bold text-[#202124]">PinNote</span>{' '}
                    <span className="font-semibold text-[#202124]">{APP_VERSION}</span> · Verified
                    Export
                  </span>
                </div>
                <div className="font-mono-num text-xs font-bold text-[#202124] break-all">
                  GOOGLE SUB ID: {googleSubId}
                </div>
                <div className="text-[10px] text-[#5F6368]">
                  Generated on {userRole.toUpperCase()} tier · Upgrade to PinNote Lifetime for
                  watermark-free A4 PDF exports.
                </div>
                <div className="font-mono-num text-[9px] sm:text-[10px] text-[#5F6368] whitespace-nowrap tabular-nums">
                  <span className="font-semibold text-[#202124]">IP: {deviceIp}</span> |{' '}
                  {formattedDate}
                </div>
              </div>

              <div className="shrink-0 bg-white border border-[#DADCE0] px-2.5 py-2 flex flex-col items-center gap-1">
                <svg
                  className="max-w-full"
                  width={Math.min(220, barcode.totalWidth)}
                  height="32"
                  viewBox={`0 0 ${barcode.totalWidth} 32`}
                  preserveAspectRatio="none"
                  role="img"
                  aria-label={`Barcode for Google Sub ID ${googleSubId}`}
                >
                  {barcode.bars.map((bar, idx) => (
                    <rect
                      key={idx}
                      x={bar.x}
                      y={0}
                      width={bar.width}
                      height={32}
                      fill="#202124"
                    />
                  ))}
                </svg>
                <span className="font-mono-num text-[9px] font-bold tracking-[0.12em] text-[#202124]">
                  GSUB-{googleSubId.slice(0, 12)}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-auto pt-3 border-t border-[#DADCE0] flex flex-col items-start gap-1 min-[560px]:flex-row min-[560px]:items-center min-[560px]:justify-between min-[560px]:gap-3 text-[10px] font-mono-num text-[#5F6368]">
              <span className="min-w-0 truncate">
                <span className="font-bold text-[#202124]">PinNote</span>{' '}
                <span className="font-semibold text-[#202124]">{APP_VERSION}</span>
              </span>
              <span className="shrink-0 whitespace-nowrap tabular-nums">
                <span className="font-semibold text-[#202124]">IP: {deviceIp}</span> |{' '}
                {formattedDate}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
