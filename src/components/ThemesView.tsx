import React, { useEffect, useRef, useState } from 'react';
import { trackMonetizationEvent } from '../lib/monetizationTracking';
import { Check, Lock, Palette } from 'lucide-react';
import type { ThemeId } from '../types/notes';
import { THEME_LIST } from '../lib/themes';
import type { SupportedLocale } from '../data/seoContent';

interface ThemesViewProps {
  isPro: boolean;
  activeTheme: ThemeId;
  onSelectTheme: (theme: ThemeId) => void;
  onOpenUpgrade: () => void;
  locale?: SupportedLocale;
}

export const ThemesView: React.FC<ThemesViewProps> = ({
  isPro,
  activeTheme,
  onSelectTheme,
  onOpenUpgrade,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => (text.en);
  // PRM-153: contextual upsell — tapping a locked theme shows an inline
  // notice in a permanently reserved slot (CLS = 0) instead of navigating away.
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);
  const themesImpressionTrackedRef = useRef(false);
  useEffect(() => {
    if (isPro || themesImpressionTrackedRef.current) return;
    themesImpressionTrackedRef.current = true;
    trackMonetizationEvent('paywall_impression', { gate: 'themes' });
  }, [isPro]);
  const openUpgradeTracked = () => {
    trackMonetizationEvent('paywall_click', { gate: 'themes' });
    onOpenUpgrade();
  };
  return (
    <div className="space-y-4">
      <div className="bg-[var(--ws-surface)] border border-[var(--ws-border)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#4285F4]" />
            <h2 className="text-sm font-bold text-[var(--ws-ink)]">{pick({ vi: 'Giao diện không gian làm việc', en: 'Workspace Themes' })}</h2>
          </div>
          <p className="mt-1 text-xs text-[var(--ws-muted)]">
            {pick({ vi: 'Bo góc 0px, không bóng đổ, bảng màu tương phản cao.', en: 'Zero border-radius, zero drop-shadows, high-contrast color palettes.' })}
          </p>
        </div>

        {!isPro && (
          <button
            type="button"
            onClick={openUpgradeTracked}
            className="min-h-[38px] px-3.5 bg-[#34A853] hover:bg-[#2B8A44] text-white border border-[#34A853] text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            {pick({ vi: 'Mở khoá cả 6 giao diện', en: 'Unlock All 6 Themes' })}
          </button>
        )}
      </div>

      {!isPro && (
        <div className="min-h-[46px]" aria-live="polite">
          {lockedNotice && (
            <div role="status" className="min-h-[46px] bg-[var(--ws-surface)] border border-[#FBBC05] border-l-[3px] border-l-[#FBBC05] px-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[var(--ws-ink)] inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#B06000] shrink-0" />
                {pick({ vi: `Giao diện “${lockedNotice}” thuộc gói Pro.`, en: `The “${lockedNotice}” theme is part of Pro.` })}
              </span>
              <button
                type="button"
                onClick={openUpgradeTracked}
                className="min-h-[34px] px-3 bg-[#34A853] hover:bg-[#2B8A44] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
              >
                {pick({ vi: 'Nâng cấp Pro năm $48 →', en: 'Upgrade to Pro Yearly $48 →' })}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="duo-split-grid">
        {THEME_LIST.map((item) => {
          const isSelected = activeTheme === item.id;
          const isLocked = !isPro && item.id !== 'google-flat';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (isLocked) {
                  trackMonetizationEvent('paywall_click', { gate: 'themes' });
                  setLockedNotice(item.name);
                } else {
                  setLockedNotice(null);
                  onSelectTheme(item.id);
                }
              }}
              aria-pressed={isSelected}
              className="text-left bg-[var(--ws-surface)] border transition-colors cursor-pointer flex flex-col"
              style={{
                borderColor: isSelected ? '#4285F4' : 'var(--ws-border)',
              }}
            >
              {/* Top 3px active bar */}
              <div
                className="h-[3px] w-full"
                style={{ backgroundColor: isSelected ? '#4285F4' : 'transparent' }}
              />

              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {/* 3-color flat swatch strip */}
                  <div className="w-10 h-10 border border-[#202124] flex flex-col shrink-0">
                    <span className="h-3 w-full" style={{ backgroundColor: item.swatchPrimary }} />
                    <span className="flex-1 w-full flex">
                      <span className="w-1/2 h-full" style={{ backgroundColor: item.swatchSurface }} />
                      <span className="w-1/2 h-full" style={{ backgroundColor: item.swatchCanvas }} />
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--ws-ink)] truncate">
                      {item.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--ws-muted)] truncate">
                      {item.subtitle}
                    </div>
                  </div>
                </div>

                {isLocked ? (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#FBBC05] text-[#202124] inline-flex items-center gap-1 shrink-0">
                    <Lock className="w-3 h-3" />
                    PRO
                  </span>
                ) : isSelected ? (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#4285F4] text-white inline-flex items-center gap-1 shrink-0">
                    <Check className="w-3 h-3" />
                    {pick({ vi: 'ĐANG DÙNG', en: 'ACTIVE' })}
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num border border-[var(--ws-border)] text-[var(--ws-muted)] shrink-0">
                    {pick({ vi: 'DÙNG', en: 'APPLY' })}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Palette Token Reference Strip */}
      <div className="bg-[var(--ws-surface)] border border-[var(--ws-border)] p-4 space-y-2.5">
        <div className="text-xs font-bold text-[var(--ws-ink)]">{pick({ vi: 'Mã màu hệ thống Google 4 màu', en: 'Google 4-Color System Tokens' })}</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { name: pick({ vi: 'Xanh chủ đạo', en: 'Primary Blue' }), hex: '#4285F4', text: '#FFFFFF' },
            { name: 'Pro Green', hex: '#34A853', text: '#FFFFFF' },
            { name: pick({ vi: 'Đỏ cảnh báo', en: 'Alert Red' }), hex: '#EA4335', text: '#FFFFFF' },
            { name: pick({ vi: 'Vàng lượt qua', en: 'Pass Yellow' }), hex: '#FBBC05', text: '#202124' },
          ].map((swatch) => (
            <div
              key={swatch.hex}
              className="p-2.5 border border-[#202124]"
              style={{ backgroundColor: swatch.hex, color: swatch.text }}
            >
              <div className="text-[11px] font-bold">{swatch.name}</div>
              <div className="text-[11px] font-mono-num opacity-90">{swatch.hex}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
