import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clock3, Gift, History } from 'lucide-react';
import type { SupportedLocale } from '../data/seoContent';
import {
  exchangeRetention,
  FALLBACK_RETENTION_TIERS,
  fetchRetentionStatus,
  formatRetentionCost,
  formatRetentionCumulative,
  type RetentionStatus,
} from '../lib/retention';

/**
 * `Đổi thời gian tích luỹ` section in Account Management (PRM-147).
 * Rendered only for signed-in users (AuthView gates on googleProfile).
 * All strings go through pick() — exactly one language at a time, flat 0px,
 * fixed-height bars/buttons so the section never shifts layout (CLS=0).
 */

interface RetentionExchangeSectionProps {
  locale: SupportedLocale;
  onToast?: (msg: string) => void;
}

export const RetentionExchangeSection: React.FC<RetentionExchangeSectionProps> = ({ locale, onToast }) => {
  const pick = (text: { vi: string; en: string }) => (locale === 'vi' ? text.vi : text.en);
  const [status, setStatus] = useState<RetentionStatus | null>(null);
  const [busyTierId, setBusyTierId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const pendingKeyRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetchRetentionStatus();
    if (res) setStatus(res);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const tiers = status?.tiers?.length ? status.tiers : FALLBACK_RETENTION_TIERS;
  const available = status?.availableSeconds ?? 0;
  const total = status?.totalSeconds ?? 0;

  const handleRedeem = async (tierId: string, tierTitleVi: string, tierTitleEn: string) => {
    if (busyTierId) return;
    setBusyTierId(tierId);
    setNotice('');
    if (!pendingKeyRef.current) pendingKeyRef.current = crypto.randomUUID();
    const res = await exchangeRetention(tierId, pendingKeyRef.current);
    setBusyTierId(null);
    if (!res) {
      setNotice(pick({ vi: 'Đổi điểm thất bại — kiểm tra mạng rồi thử lại.', en: 'Redemption failed — check your connection and retry.' }));
      onToast?.(pick({ vi: 'Không đổi được thời gian tích luỹ lúc này', en: 'Could not redeem retention time right now' }));
      return;
    }
    pendingKeyRef.current = null;
    setStatus(res);
    setNotice(pick({
      vi: `Đã đổi thành công: ${locale === 'vi' ? tierTitleVi : tierTitleEn}${res.duplicate ? ' (đã xử lý trước đó)' : ''}.`,
      en: `Redeemed: ${tierTitleEn}${res.duplicate ? ' (already processed)' : ''}.`,
    }));
    onToast?.(pick({ vi: 'Đã đổi thời gian tích luỹ thành công', en: 'Retention time redeemed successfully' }));
  };

  return (
    <div className="mx-4 mb-4 sm:mx-5 sm:mb-5 border border-[#202124] bg-white" style={{ borderRadius: 0, boxShadow: 'none' }}>
      <div className="h-[3px] w-full bg-[#137333]" />
      <div className="p-3 space-y-3">
        <div className="flex items-center gap-2">
          <Clock3 className="w-4 h-4 text-[#137333]" />
          <h2 className="m-0 text-xs font-bold uppercase tracking-wider text-[#202124]">
            {pick({ vi: 'Đổi thời gian tích luỹ', en: 'Retention Time Exchange' })}
          </h2>
        </div>

        <div className="grid grid-cols-3 border border-[#DADCE0] divide-x divide-[#DADCE0] text-center" style={{ borderRadius: 0 }}>
          <div className="py-2 px-1 min-h-[56px]">
            <div className="font-mono-num tabular-nums text-xs font-bold text-[#202124]">
              {formatRetentionCumulative(total, locale)}
            </div>
            <div className="text-[9px] font-semibold text-[#5F6368]">
              {pick({ vi: 'TỔNG TÍCH LUỸ', en: 'TOTAL ACCUMULATED' })}
            </div>
          </div>
          <div className="py-2 px-1 min-h-[56px]">
            <div className="font-mono-num tabular-nums text-xs font-bold text-[#137333]">
              {formatRetentionCumulative(available, locale)}
            </div>
            <div className="text-[9px] font-semibold text-[#5F6368]">
              {pick({ vi: 'ĐỔI ĐƯỢC NGAY', en: 'AVAILABLE TO REDEEM' })}
            </div>
          </div>
          <div className="py-2 px-1 min-h-[56px]">
            <div className="font-mono-num tabular-nums text-xs font-bold text-[#202124]">
              {formatRetentionCumulative(status?.redeemedSeconds ?? 0, locale)}
            </div>
            <div className="text-[9px] font-semibold text-[#5F6368]">
              {pick({ vi: 'ĐÃ ĐỔI', en: 'REDEEMED' })}
            </div>
          </div>
        </div>

        <p className="m-0 min-h-[28px] text-[10px] leading-relaxed text-[#5F6368]" role="status">
          {pick({
            vi: 'Thời gian được cộng khi bạn chơi Word-Break với tab đang mở và đang thao tác; tab ẩn hoặc để treo sẽ tự dừng. Điểm Hint thưởng cộng vào ngân hàng hint, ngày Pro dùng thử có hiệu lực ngay.',
            en: 'Time accrues while you play Word-Break with the tab visible and active; hidden or idle tabs pause automatically. Bonus hints join your hint bank and Pro trial days take effect immediately.',
          })}
          {status && status.hintBonusPool > 0 ? (
            <span className="font-semibold text-[#137333]">
              {' '}{pick({ vi: `Ngân hàng hint hiện có: ${status.hintBonusPool} lượt.`, en: `Hint bank balance: ${status.hintBonusPool}.` })}
            </span>
          ) : null}
          {status?.proTrialUntil ? (
            <span className="font-semibold text-[#137333]">
              {' '}{pick({ vi: `Pro dùng thử đến: ${status.proTrialUntil.slice(0, 10)}.`, en: `Pro trial until: ${status.proTrialUntil.slice(0, 10)}.` })}
            </span>
          ) : null}
        </p>

        <div className="space-y-2">
          {tiers.map((tier) => {
            const enough = available >= tier.costSeconds;
            const progress = Math.min(100, Math.floor((available / Math.max(1, tier.costSeconds)) * 100));
            const title = locale === 'vi' ? tier.titleVi : tier.titleEn;
            const desc = locale === 'vi' ? tier.descriptionVi : tier.descriptionEn;
            return (
              <div key={tier.id} className="border border-[#DADCE0] p-2.5 space-y-2" style={{ borderRadius: 0 }}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#202124] truncate">{title}</div>
                    <div className="text-[10px] text-[#5F6368] leading-relaxed">{desc}</div>
                  </div>
                  <span className="font-mono-num tabular-nums text-[11px] font-bold text-[#137333] shrink-0">
                    {formatRetentionCost(tier.costSeconds, locale)}
                  </span>
                </div>
                <div className="h-[8px] w-full bg-[#E8EAED]" style={{ borderRadius: 0 }} aria-hidden="true">
                  <div className="h-full bg-[#137333]" style={{ width: `${progress}%`, borderRadius: 0 }} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num tabular-nums text-[10px] text-[#5F6368]">
                    {progress}%
                  </span>
                  <button
                    type="button"
                    disabled={!enough || busyTierId !== null}
                    onClick={() => void handleRedeem(tier.id, tier.titleVi, tier.titleEn)}
                    className="min-h-[44px] min-w-[118px] px-3 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{ borderRadius: 0, boxShadow: 'none' }}
                  >
                    <Gift className="w-3.5 h-3.5" />
                    <span>{busyTierId === tier.id
                      ? pick({ vi: 'Đang đổi…', en: 'Redeeming…' })
                      : pick({ vi: 'Đổi ngay', en: 'Redeem' })}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <p className="m-0 min-h-[18px] text-[11px] font-semibold text-[#137333]" role="status">
          {notice}
        </p>

        <div className="border-t border-[#DADCE0] pt-2 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#202124]">
            <History className="w-3.5 h-3.5 text-[#5F6368]" />
            <span>{pick({ vi: 'Lịch sử đã đổi', en: 'Redeemed history' })}</span>
          </div>
          <div className="min-h-[34px]">
            {status?.history?.length ? (
              <ul className="m-0 p-0 list-none space-y-1">
                {status.history.slice(0, 5).map((h) => {
                  const tier = tiers.find((t) => t.id === h.tierId);
                  const label = tier ? (locale === 'vi' ? tier.titleVi : tier.titleEn) : h.tierId;
                  return (
                    <li key={h.id} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-[#202124] truncate">{label}</span>
                      <span className="font-mono-num tabular-nums text-[#5F6368] shrink-0">
                        −{formatRetentionCost(h.costSeconds, locale)} · {h.createdAt.slice(0, 10)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <span className="text-[11px] text-[#5F6368]">
                {pick({ vi: 'Chưa có lượt đổi nào.', en: 'No redemptions yet.' })}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
