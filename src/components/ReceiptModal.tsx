import React from 'react';
import { CheckCircle2, Printer, X } from 'lucide-react';
import type { PaymentOrder } from '../types/admin';

interface ReceiptModalProps {
  locale?: 'vi' | 'en';
  order: PaymentOrder;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ order, onClose, locale = 'vi' }) => {
  const pick = (vi: string, en: string) => (locale === 'vi' ? vi : en);
  const receiptNo = order.receiptNumber || `RCP-${order.orderCode.replace(/^PN-/, '')}`;
  const issuedDate = order.processedAt
    ? new Date(order.processedAt).toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : new Date().toLocaleString('en-US');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Electronic Receipt ${receiptNo}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 print:bg-white print:p-0 print:static"
    >
      <div className="receipt-print-sheet w-full max-w-[640px] max-h-[90dvh] overflow-y-auto bg-white border border-[#202124] flex flex-col print:max-w-none print:max-h-none print:border-0">
        {/* Non-printable Modal Action Bar */}
        <div className="px-4 py-2.5 bg-[#202124] text-white flex items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2 text-xs font-bold">
            <CheckCircle2 className="w-4 h-4 text-[#34A853]" />
            <span>A4 Electronic Receipt · {receiptNo}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="h-[32px] px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{pick('In A4', 'Print A4')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt"
              className="w-[32px] h-[32px] flex items-center justify-center bg-[#3C4043] hover:bg-[#EA4335] text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet Content */}
        <div className="p-6 space-y-5 bg-white text-[#202124]">
          {/* Brand Header */}
          <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-[#202124]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-[#4285F4] text-white font-mono-num font-bold text-sm flex items-center justify-center shrink-0">
                PN
              </div>
              <div>
                <h2 className="text-base font-bold tracking-tight text-[#202124]">
                  PinNote Software
                </h2>
                <p className="text-[11px] text-[#5F6368]">
                  Dual-Screen Quick Notes PWA &amp; Chrome Extension
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="inline-block px-2 py-0.5 bg-[#34A853] text-white font-mono-num text-[10px] font-bold">
                PAID &amp; VERIFIED
              </span>
              <p className="mt-1 font-mono-num text-xs font-bold text-[#202124]">{receiptNo}</p>
              <p className="font-mono-num text-[10px] text-[#5F6368]">{issuedDate}</p>
            </div>
          </div>

          {/* Customer & Order Meta */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-[#F8F9FA] border border-[#DADCE0] space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5F6368]">
                Billed To
              </div>
              <div className="font-bold text-[#202124]">{order.userName}</div>
              <div className="font-mono-num text-[11px] text-[#5F6368] break-all">
                {order.userEmail}
              </div>
            </div>
            <div className="p-3 bg-[#F8F9FA] border border-[#DADCE0] space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5F6368]">
                Order Reference
              </div>
              <div className="font-mono-num font-bold text-[#202124]">{order.orderCode}</div>
              <div className="text-[11px] text-[#5F6368]">{order.proofNote}</div>
            </div>
          </div>

          {/* Line Items */}
          <div className="border border-[#DADCE0]">
            <div className="grid grid-cols-12 bg-[#F8F9FA] border-b border-[#DADCE0] px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-[#5F6368]">
              <span className="col-span-7">Description</span>
              <span className="col-span-2 text-center">Qty</span>
              <span className="col-span-3 text-right">Amount</span>
            </div>
            <div className="grid grid-cols-12 px-3 py-3 text-xs border-b border-[#DADCE0] items-center">
              <div className="col-span-7">
                <div className="font-bold text-[#202124]">PinNote {order.planTier} License</div>
                <div className="text-[11px] text-[#5F6368]">
                  Full offline PWA + Chrome MV3 unlock, AES-256 backups, custom themes
                </div>
              </div>
              <span className="col-span-2 text-center font-mono-num">1</span>
              <span className="col-span-3 text-right font-mono-num font-bold">
                ${order.amountUsd.toFixed(2)}
              </span>
            </div>
            {order.perkGranted && (
              <div className="grid grid-cols-12 px-3 py-2.5 text-xs border-b border-[#DADCE0] bg-[#34A853]/[0.06] items-center">
                <div className="col-span-7">
                  <div className="font-bold text-[#34A853]">{pick('Đã gồm đặc quyền thành viên tặng kèm', 'Bonus Member Perk Included')}</div>
                  <div className="text-[11px] text-[#202124]">{order.perkGranted}</div>
                </div>
                <span className="col-span-2 text-center font-mono-num">1</span>
                <span className="col-span-3 text-right font-mono-num font-bold text-[#34A853]">
                  $0.00
                </span>
              </div>
            )}
            <div className="grid grid-cols-12 px-3 py-3 bg-[#F8F9FA] items-center">
              <span className="col-span-9 text-right text-xs font-bold uppercase tracking-wider text-[#5F6368] pr-3">
                Total Paid (USD)
              </span>
              <span className="col-span-3 text-right font-mono-num text-base font-bold text-[#202124]">
                ${order.amountUsd.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Footer Note */}
          <div className="pt-3 border-t border-[#DADCE0] flex items-center justify-between gap-2 text-[11px] text-[#5F6368]">
            <span>{pick('Biên lai điện tử đã được Khu vực quản trị PinNote xác minh.', 'Electronic receipt verified by PinNote Admin Zone.')}</span>
            <span className="font-mono-num">{pick('A4 · GIẤY PHÉP SỐ KHÔNG THUẾ', 'A4 · ZERO-TAX DIGITAL LICENSE')}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
