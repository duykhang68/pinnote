import React, { useMemo, useState } from 'react';
import { BadgePercent, RefreshCw, Ticket, Timer } from 'lucide-react';
import type { PromoCodeEntry, PromoRedemptionEntry } from '../../types/admin';
import {
  DAILY_LIMIT_WINDOW_END_ISO,
  DAILY_LIMIT_WINDOW_START_ISO,
  PROMO_TARGET_OPTIONS,
  USD_TO_VND_RATE,
  formatGmt7,
  formatVndFromUsd,
  generatePromoCodeString,
  normalizePromoCode,
  promoDisplayStatus,
} from '../../lib/promoCodes';

interface AdminPromoCodesTabProps {
  codes: PromoCodeEntry[];
  redemptions: PromoRedemptionEntry[];
  onCreatePromo: (code: Omit<PromoCodeEntry, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onExtendPromo: (id: string, extraDays: number) => void;
  onRevokePromo: (id: string) => void;
  onToast: (msg: string) => void;
  locale?: 'vi' | 'en';
}

type DiscountType = PromoCodeEntry['discountType'];

const DURATION_PRESETS = [
  { key: '24h', vi: '24 giờ', en: '24 hours', hours: 24 },
  { key: '3d', vi: '3 ngày', en: '3 days', hours: 72 },
  { key: '7d', vi: '7 ngày', en: '7 days', hours: 168 },
  { key: '14d', vi: '14 ngày', en: '14 days', hours: 336 },
  { key: '31d', vi: '31 ngày', en: '31 days', hours: 744 },
] as const;

function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function discountLabel(code: PromoCodeEntry): string {
  return code.discountType === 'percent'
    ? `${code.discountValue}%`
    : `$${code.discountValue}`;
}

/**
 * Promo Code Generator (Admin) — issues `daily limit` promo codes with
 * duration, %-vs-fixed discount (live VND conversion at 27,000/USD), target
 * user type, per-user + global limits and a GMT+7 activation window, plus
 * the live statistics/management list with extend + revoke actions.
 */
export const AdminPromoCodesTab: React.FC<AdminPromoCodesTabProps> = ({
  codes,
  redemptions,
  onCreatePromo,
  onExtendPromo,
  onRevokePromo,
  onToast,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => (locale === 'vi' ? text.vi : text.en);
  const [codeText, setCodeText] = useState('');
  const [prefix, setPrefix] = useState('DAILY');
  const [discountType, setDiscountType] = useState<DiscountType>('percent');
  const [discountValue, setDiscountValue] = useState(100);
  const [targetUserType, setTargetUserType] = useState('all');
  const [perUserLimit, setPerUserLimit] = useState(1);
  const [globalCapEnabled, setGlobalCapEnabled] = useState(false);
  const [globalCap, setGlobalCap] = useState(100);
  const [note, setNote] = useState('');
  const [durationKey, setDurationKey] = useState<string>('31d');
  const [customDays, setCustomDays] = useState(7);
  const [startsAtLocal, setStartsAtLocal] = useState(() =>
    toLocalInputValue(new Date().toISOString())
  );
  const [revokeConfirmId, setRevokeConfirmId] = useState<string | null>(null);

  const startsAtIso = (() => {
    const d = new Date(startsAtLocal);
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  })();
  const durationHours =
    durationKey === 'custom'
      ? Math.max(1, Math.round(customDays)) * 24
      : (DURATION_PRESETS.find((p) => p.key === durationKey)?.hours ?? 744);
  const expiresAtIso = new Date(Date.parse(startsAtIso) + durationHours * 3_600_000).toISOString();
  const clampedExpiresAtIso =
    Date.parse(expiresAtIso) > Date.parse(DAILY_LIMIT_WINDOW_END_ISO)
      ? DAILY_LIMIT_WINDOW_END_ISO
      : expiresAtIso;

  const redemptionCountByPromo = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of redemptions) map.set(r.promoId, (map.get(r.promoId) ?? 0) + 1);
    return map;
  }, [redemptions]);

  const activeCount = codes.filter((c) => promoDisplayStatus(c) === 'active').length;

  const handleGenerate = () => {
    const finalCode = codeText.trim()
      ? normalizePromoCode(codeText)
      : generatePromoCodeString(prefix);
    if (!finalCode) {
      onToast(pick({ vi: 'Hãy nhập mã hoặc bấm ngẫu nhiên trước.', en: 'Enter a code or click Randomize first.' }));
      return;
    }
    if (codes.some((c) => normalizePromoCode(c.code) === finalCode)) {
      onToast(pick({ vi: `Mã “${finalCode}” đã tồn tại.`, en: `Code “${finalCode}” already exists.` }));
      return;
    }
    if (!(discountValue > 0)) {
      onToast(pick({ vi: 'Giá trị giảm phải lớn hơn 0.', en: 'Discount value must be greater than 0.' }));
      return;
    }
    onCreatePromo({
      code: finalCode,
      planId: 'daily-limit',
      discountType,
      discountValue,
      targetUserType,
      perUserLimit: Math.max(1, Math.floor(perUserLimit) || 1),
      globalCap: globalCapEnabled ? Math.max(1, Math.floor(globalCap) || 1) : null,
      startsAt: startsAtIso,
      expiresAt: clampedExpiresAtIso,
      note: note.trim() || undefined,
      status: 'active',
    });
    onToast(
      pick({ vi: `Đã tạo mã ${finalCode} — ${discountLabel({ discountType, discountValue } as PromoCodeEntry)} (áp dụng cho gói Flash $1).`, en: `Created code ${finalCode} for Daily Limit.` })
    );
  };

  const fieldLabel = (vi: string, en: string) => (
    <span className="block text-[10px] font-bold uppercase text-[#5F6368]">
      {pick({ vi, en })}
    </span>
  );

  return (
    <div className="space-y-3">
      {/* Generator form */}
      <section className="bg-white border border-[#202124] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
            <BadgePercent className="w-4 h-4 text-[#137333]" />
            <span>
              {pick({ vi: 'Bộ sinh mã Promo', en: 'Promo Code Generator' })}
              <span className="block text-[9px] font-medium text-[#5F6368]">{pick({ vi: 'Chỉ cho gói Flash $1', en: 'Daily Limit only' })}</span>
            </span>
          </div>
          <span className="px-2 py-1 bg-[#FEF7E0] border border-[#FBBC05] font-mono-num text-[9px] font-bold text-[#B06000]">
            {pick({ vi: 'GÓI KHOÁ: Flash $1', en: 'LOCKED: Daily Limit' })}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="space-y-1 block">
            {fieldLabel('Mã promo (để trống = tự sinh)', 'Promo code (blank = auto-generate)')}
            <div className="flex gap-1.5">
              <input
                type="text"
                value={codeText}
                onChange={(e) => setCodeText(e.target.value.toUpperCase())}
                placeholder="DAILY100-XXXXXXXX"
                className="flex-1 min-w-0 min-h-[44px] px-2.5 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]"
              />
              <button
                type="button"
                onClick={() => setCodeText(generatePromoCodeString(prefix))}
                className="min-h-[44px] px-2.5 bg-white border border-[#137333] text-[#137333] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {pick({ vi: 'Ngẫu nhiên', en: 'Randomize' })}
              </button>
            </div>
          </label>
          <label className="space-y-1 block">
            {fieldLabel('Tiền tố khi tự sinh', 'Auto-generate prefix')}
            <input
              type="text"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value.toUpperCase().slice(0, 12))}
              placeholder="DAILY"
              className="w-full min-h-[44px] px-2.5 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="space-y-1">
            {fieldLabel('Kiểu giảm giá', 'Discount mode')}
            <div className="flex border border-[#DADCE0] divide-x divide-[#DADCE0]" role="group" aria-label={pick({ vi: 'Kiểu giảm giá', en: 'Discount mode' })}>
              <button
                type="button"
                aria-pressed={discountType === 'percent'}
                onClick={() => setDiscountType('percent')}
                className={`flex-1 min-h-[44px] text-xs font-bold cursor-pointer ${discountType === 'percent' ? 'bg-[#137333] text-white' : 'bg-white text-[#5F6368]'}`}
              >
                {pick({ vi: 'Phần trăm %', en: 'Percent %' })}
              </button>
              <button
                type="button"
                aria-pressed={discountType === 'fixed'}
                onClick={() => setDiscountType('fixed')}
                className={`flex-1 min-h-[44px] text-xs font-bold cursor-pointer ${discountType === 'fixed' ? 'bg-[#137333] text-white' : 'bg-white text-[#5F6368]'}`}
              >
                {pick({ vi: 'Tiền cố định $', en: 'Fixed amount $' })}
              </button>
            </div>
          </div>
          <label className="space-y-1 block">
            {fieldLabel('Giá trị giảm', 'Discount value')}
            <input
              type="number"
              min={0}
              step={discountType === 'percent' ? 5 : 0.5}
              value={discountValue}
              onChange={(e) => setDiscountValue(Math.max(0, Number(e.target.value) || 0))}
              className="w-full min-h-[44px] px-2.5 font-mono-num tabular-nums text-xs bg-[#F8F9FA] border border-[#DADCE0]"
            />
          </label>
          <div className="space-y-1">
            {fieldLabel('Quy đổi tham khảo', 'Reference conversion')}
            <div className="min-h-[44px] flex items-center px-2.5 border border-dashed border-[#BDC1C6] bg-[#F8F9FA] font-mono-num tabular-nums text-[11px] text-[#3C4043]">
              {discountType === 'percent'
                ? `${discountValue}% của $1 = $${(discountValue / 100).toFixed(2)} · ${formatVndFromUsd(discountValue / 100)}`
                : `$${discountValue} = ${formatVndFromUsd(discountValue)}`}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(discountType === 'percent' ? [100, 50, 25] : [1, 2]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setDiscountValue(v)}
              aria-pressed={discountValue === v}
              className={`min-h-[36px] px-2.5 border font-mono-num text-[11px] font-bold cursor-pointer ${discountValue === v ? 'border-[#137333] bg-[#E6F4EA] text-[#137333]' : 'border-[#DADCE0] bg-white text-[#5F6368]'}`}
            >
              {discountType === 'percent' ? `${v}%` : `$${v} · ${formatVndFromUsd(v)}`}
            </button>
          ))}
          <span className="self-center text-[9px] text-[#8A9199] font-mono-num">1 USD = {USD_TO_VND_RATE.toLocaleString('en-US')} VND</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label className="space-y-1 block">
            {fieldLabel('Thời lượng hiệu lực', 'Validity duration')}
            <select value={durationKey} onChange={(e) => setDurationKey(e.target.value)} className="w-full min-h-[44px] px-2 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]">
              {DURATION_PRESETS.map((p) => (
                <option key={p.key} value={p.key}>{locale === 'vi' ? p.vi : p.en}</option>
              ))}
              <option value="custom">{pick({ vi: 'Tuỳ chỉnh ngày', en: 'Custom days' })}</option>
            </select>
          </label>
          {durationKey === 'custom' && (
            <label className="space-y-1 block">
              {fieldLabel('Số ngày tùy chỉnh', 'Custom days')}
              <input type="number" min={1} value={customDays} onChange={(e) => setCustomDays(Math.max(1, Number(e.target.value) || 1))} className="w-full min-h-[44px] px-2.5 font-mono-num tabular-nums text-xs bg-[#F8F9FA] border border-[#DADCE0]" />
            </label>
          )}
          <label className="space-y-1 block">
            {fieldLabel('Loại người dùng áp dụng', 'Target user type')}
            <select value={targetUserType} onChange={(e) => setTargetUserType(e.target.value)} className="w-full min-h-[44px] px-2 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]">
              {PROMO_TARGET_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{locale === 'vi' ? o.vi : o.en}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 block">
            {fieldLabel('Giới hạn mỗi người dùng', 'Per-user limit')}
            <input type="number" min={1} value={perUserLimit} onChange={(e) => setPerUserLimit(Math.max(1, Number(e.target.value) || 1))} className="w-full min-h-[44px] px-2.5 font-mono-num tabular-nums text-xs bg-[#F8F9FA] border border-[#DADCE0]" />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="space-y-1 block">
            {fieldLabel('Bắt đầu hiệu lực', 'Starts at')}
            <input type="datetime-local" step={1} value={startsAtLocal} onChange={(e) => setStartsAtLocal(e.target.value)} className="w-full min-h-[44px] px-2 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]" />
            <span className="block font-mono-num text-[9px] tabular-nums text-[#8A9199]">{formatGmt7(startsAtIso)}</span>
          </label>
          <div className="space-y-1">
            {fieldLabel('Hết hạn (tự tính)', 'Expires at (computed)')}
            <div className="min-h-[44px] flex items-center px-2.5 border border-dashed border-[#BDC1C6] bg-white font-mono-num tabular-nums text-[11px] text-[#3C4043]">
              {formatGmt7(clampedExpiresAtIso)}
              {clampedExpiresAtIso !== expiresAtIso && (
                <span className="ml-2 text-[9px] font-bold text-[#B06000]">{pick({ vi: 'KẸP THEO CỬA SỔ', en: 'CLAMPED TO WINDOW' })}</span>
              )}
            </div>
            <span className="block text-[9px] text-[#8A9199]">
              {pick({ vi: 'Cửa sổ Flash $1:', en: 'Daily Limit window:' })} {formatGmt7(DAILY_LIMIT_WINDOW_START_ISO)} → {formatGmt7(DAILY_LIMIT_WINDOW_END_ISO)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="flex items-end gap-2 min-h-[44px] text-xs font-semibold text-[#202124] cursor-pointer">
            <input type="checkbox" checked={globalCapEnabled} onChange={(e) => setGlobalCapEnabled(e.target.checked)} className="w-4 h-4 accent-[#137333]" />
            <span>
              {pick({ vi: 'Giới hạn tổng lượt toàn cục', en: 'Global redemption cap' })}
            </span>
          </label>
          {globalCapEnabled && (
            <label className="space-y-1 block">
              {fieldLabel('Tổng lượt tối đa', 'Maximum total redemptions')}
              <input type="number" min={1} value={globalCap} onChange={(e) => setGlobalCap(Math.max(1, Number(e.target.value) || 1))} className="w-full min-h-[44px] px-2.5 font-mono-num tabular-nums text-xs bg-[#F8F9FA] border border-[#DADCE0]" />
            </label>
          )}
        </div>

        <label className="space-y-1 block">
          {fieldLabel('Ghi chú / chiến dịch (tùy chọn)', 'Admin note / campaign tag (optional)')}
          <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder={pick({ vi: 'Ví dụ: đợt ra mắt Flash $1 tháng 12', en: 'e.g. December Daily Limit launch' })} className="w-full min-h-[44px] px-2.5 text-xs bg-[#F8F9FA] border border-[#DADCE0]" />
        </label>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={handleGenerate}
            className="min-h-[48px] px-5 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Ticket className="w-4 h-4" />
            <span>
              {pick({ vi: 'Tạo mã Promo', en: 'Generate Promo Code' })}
              <span className="block text-[9px] font-medium opacity-90">{pick({ vi: 'Flash $1 ·', en: 'Daily Limit ·' })} {discountType === 'percent' ? `${discountValue}%` : `$${discountValue} = ${formatVndFromUsd(discountValue)}`}</span>
            </span>
          </button>
        </div>
      </section>

      {/* Statistics & management list */}
      <section className="bg-white border border-[#DADCE0] p-3.5 space-y-2.5" aria-label={pick({ vi: 'Danh sách thống kê mã promo', en: 'Promo statistics list' })}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-[#202124]">
            {pick({ vi: 'Danh sách thống kê mã promo', en: 'Promo statistics & management' })}
            <span className="block text-[9px] font-medium text-[#5F6368]">{codes.length} {pick({ vi: 'mã', en: 'codes' })} · {activeCount} {pick({ vi: 'đang hoạt động', en: 'active' })} · {redemptions.length} {pick({ vi: 'lượt đổi', en: 'redemptions' })}</span>
          </div>
          <span className="font-mono-num text-[9px] tabular-nums text-[#8A9199]">1 USD = {USD_TO_VND_RATE.toLocaleString('en-US')} VND</span>
        </div>

        {codes.length === 0 ? (
          <p className="m-0 text-xs text-[#5F6368] border border-dashed border-[#BDC1C6] p-3 bg-[#F8F9FA]">
            {pick({ vi: 'Chưa có mã promo nào — hãy tạo mã Flash $1 đầu tiên bằng form phía trên.', en: 'No promo codes yet — generate the first Daily Limit code with the form above.' })}
          </p>
        ) : (
          <div className="space-y-2">
            {codes.map((code) => {
              const display = promoDisplayStatus(code);
              const used = redemptionCountByPromo.get(code.id) ?? 0;
              const targetLabel = PROMO_TARGET_OPTIONS.find((o) => o.value === code.targetUserType);
              const badge =
                display === 'active'
                  ? { text: pick({ vi: 'ĐANG MỞ', en: 'ACTIVE' }), cls: 'border-[#137333] bg-[#E6F4EA] text-[#137333]' }
                  : display === 'revoked'
                    ? { text: pick({ vi: 'ĐÃ THU HỒI', en: 'REVOKED' }), cls: 'border-[#EA4335] bg-[#FCE8E6] text-[#C5221F]' }
                    : display === 'expired'
                      ? { text: pick({ vi: 'HẾT HẠN', en: 'EXPIRED' }), cls: 'border-[#B06000] bg-[#FEF7E0] text-[#B06000]' }
                      : { text: pick({ vi: 'CHƯA BẮT ĐẦU', en: 'UPCOMING' }), cls: 'border-[#4285F4] bg-[#E8F0FE] text-[#4285F4]' };
              return (
                <article key={code.id} className="border border-[#DADCE0] p-3 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-xs font-bold text-[#202124] break-all">{code.code}</span>
                    <span className={`px-1.5 py-0.5 border text-[8px] font-bold ${badge.cls}`}>{badge.text}</span>
                    <span className="font-mono-num text-[10px] tabular-nums text-[#137333] font-bold">
                      {discountLabel(code)}
                      {code.discountType === 'fixed' ? ` = ${formatVndFromUsd(code.discountValue)}` : ` · ${formatVndFromUsd(code.discountType === 'percent' ? code.discountValue / 100 : code.discountValue)} giá trị`}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-[#444746]">
                    <span>
                      {pick({ vi: 'Đối tượng:', en: 'Target:' })} <strong className="text-[#202124]">{targetLabel ? (locale === 'vi' ? targetLabel.vi : targetLabel.en) : code.targetUserType}</strong>
                    </span>
                    <span className="font-mono-num tabular-nums">
                      {pick({ vi: 'Hết hạn', en: 'Expires' })} {formatGmt7(code.expiresAt)}
                    </span>
                    <span className="font-mono-num tabular-nums">
                      {pick({ vi: 'Đã đổi', en: 'Redeemed' })} {used}
                      {code.globalCap !== null ? `/${code.globalCap}` : pick({ vi: ' (không giới hạn)', en: ' (uncapped)' })} · {pick({ vi: 'mỗi người tối đa', en: 'per-user max' })} {code.perUserLimit}
                    </span>
                    {code.note && <span>{pick({ vi: 'Ghi chú:', en: 'Note:' })} {code.note}</span>}
                  </div>
                  <div className="h-[8px] w-full border border-[#DADCE0] bg-[#F8F9FA]">
                    <div
                      className="h-full bg-[#34A853]"
                      style={{ width: `${code.globalCap ? Math.min(100, Math.round((used / code.globalCap) * 100)) : used > 0 ? 100 : 0}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#5F6368]">
                      <Timer className="w-3 h-3" /> {pick({ vi: 'Gia hạn:', en: 'Extend:' })}
                    </span>
                    {[1, 7, 30].map((days) => (
                      <button
                        key={days}
                        type="button"
                        disabled={display === 'revoked'}
                        onClick={() => onExtendPromo(code.id, days)}
                        className="min-h-[36px] px-2 bg-white border border-[#137333] text-[#137333] text-[10px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        +{days}d
                      </button>
                    ))}
                    {display !== 'revoked' &&
                      (revokeConfirmId === code.id ? (
                        <span className="ml-auto inline-flex items-center gap-1.5">
                          <span className="font-mono-num text-[10px] font-bold text-[#EA4335]">{pick({ vi: 'THU HỒI MÃ NÀY?', en: 'REVOKE THIS CODE?' })}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setRevokeConfirmId(null);
                              onRevokePromo(code.id);
                            }}
                            className="min-h-[36px] px-2 bg-[#EA4335] text-white border border-[#EA4335] text-[11px] font-bold cursor-pointer"
                          >
                            {pick({ vi: 'Xác nhận thu hồi', en: 'Confirm revoke' })}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRevokeConfirmId(null)}
                            className="min-h-[36px] px-2 bg-white border border-[#DADCE0] text-[11px] font-semibold cursor-pointer"
                          >
                            {pick({ vi: 'Hủy', en: 'Cancel' })}
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRevokeConfirmId(code.id)}
                          className="min-h-[36px] px-2 bg-white hover:border-[#EA4335] text-[#EA4335] border border-[#EA4335] text-[11px] font-bold cursor-pointer ml-auto"
                        >
                          {pick({ vi: 'Thu hồi', en: 'Revoke' })}
                        </button>
                      ))}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
