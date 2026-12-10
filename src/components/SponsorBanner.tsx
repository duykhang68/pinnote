import React, { useEffect, useMemo, useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type {
  AdSlotId,
  AdSurface,
  AdViewportBucket,
  AdVisibilityDecision,
  DirectAdsState,
  ServedAdUnit,
} from '../types/ads';
import {
  getSessionFrequencyMap,
  incrementSessionFrequency,
  selectAdForSlot,
} from '../lib/adEngine';
import { getAdSpotById } from '../lib/adEntitlement';
import type { SupportedLocale } from '../data/seoContent';

interface DirectBrandAdSlotProps {
  slotId: string;
  surface: AdSurface;
  viewportBucket: AdViewportBucket;
  adsState: DirectAdsState;
  visibility: AdVisibilityDecision;
  rotationSeed?: number;
  previewUnit?: ServedAdUnit | null;
  onRecordEvent: (payload: {
    type: 'impression' | 'click';
    campaignId: string;
    creativeId: string;
    slotId: string;
    surface: AdSurface;
    viewportBucket: AdViewportBucket;
    userTier: 'guest' | 'free';
  }) => void;
  onOpenUpgrade: () => void;
  locale?: SupportedLocale;
}

/**
 * AdSense-Guided Direct Brand Sponsorship Slot (CLS = 0, Non-Intrusive, First-Party Tracked).
 * - Strictly unmounts when the user has Ad-Free entitlement (Pro, Lifetime, Review Pass, Admin)
 *   or when on a protected surface (Focus Mode, Auth, Checkout, Admin, Partner Reports).
 * - Unmounts cleanly with zero empty box when no active campaign is booked (unless house fallback enabled).
 * - Counts impressions only after MRC viewability dwell (>= minViewableMs in viewport).
 */
export const SponsorBanner: React.FC<DirectBrandAdSlotProps> = ({
  slotId,
  surface,
  viewportBucket,
  adsState,
  visibility,
  rotationSeed = 0,
  previewUnit = null,
  onRecordEvent,
  onOpenUpgrade,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => (locale === 'en' ? text.en : text.vi);
  const containerRef = useRef<HTMLElement | null>(null);
  const impressionLoggedRef = useRef<string | null>(null);
  const spotLockedHeightPx = getAdSpotById(adsState, slotId)?.lockedHeightPx;

  const selectedUnit = useMemo<ServedAdUnit | null>(() => {
    if (previewUnit) return previewUnit;
    if (!visibility.showAds) return null;
    const freqMap = getSessionFrequencyMap();
    // Fair rotation within the top-priority pool: advance the seed by this
    // session's impressions on THIS slot so equal-priority campaigns take
    // turns instead of the first orderCode winning every impression.
    const sessionSlotImpressions = Object.entries(freqMap)
      .filter(([key]) => key.endsWith(`:${slotId}`))
      .reduce((sum, [, n]) => sum + n, 0);
    return selectAdForSlot({
      state: adsState,
      slotId,
      surface,
      sessionFreqMap: freqMap,
      rotationSeed: rotationSeed + sessionSlotImpressions,
    });
  }, [previewUnit, visibility.showAds, adsState, slotId, surface, rotationSeed]);

  // MRC viewability-gated impression tracking (never fires in Admin preview mode)
  useEffect(() => {
    if (previewUnit || !visibility.showAds || !selectedUnit) return;
    const dedupeKey = `${selectedUnit.campaignId}:${selectedUnit.creativeId}:${slotId}`;
    if (impressionLoggedRef.current === dedupeKey) return;

    const el = containerRef.current;
    if (!el) return;

    const dwellMs = Math.max(400, adsState.governance.minViewableMs || 1000);
    let timerId: number | null = null;

    const commitImpression = () => {
      if (impressionLoggedRef.current === dedupeKey) return;
      impressionLoggedRef.current = dedupeKey;
      incrementSessionFrequency(selectedUnit.campaignId, slotId);
      onRecordEvent({
        type: 'impression',
        campaignId: selectedUnit.campaignId,
        creativeId: selectedUnit.creativeId,
        slotId,
        surface,
        viewportBucket,
        userTier: visibility.evaluatedRole === 'guest' ? 'guest' : 'free',
      });
    };

    if (typeof IntersectionObserver === 'undefined') {
      timerId = window.setTimeout(commitImpression, dwellMs);
      return () => {
        if (timerId !== null) window.clearTimeout(timerId);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting && entry.intersectionRatio >= 0.5) {
          if (timerId === null) {
            timerId = window.setTimeout(commitImpression, dwellMs);
          }
        } else if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
      },
      { threshold: [0.5] }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [
    previewUnit,
    visibility.showAds,
    visibility.evaluatedRole,
    selectedUnit,
    slotId,
    surface,
    viewportBucket,
    adsState.governance.minViewableMs,
    onRecordEvent,
  ]);

  // Strict Ad-Free Enforcement: immediately unmount when ineligible
  if (!previewUnit && !visibility.showAds) {
    return null;
  }

  // Optional House Upgrade Fallback only when explicitly enabled by Admin Governance
  if (!selectedUnit) {
    if (!adsState.governance.allowHouseUpgradeFallback || adsState.governance.collapseWhenEmpty) {
      return null;
    }

    if (slotId === 'discovery_inline_card') {
      return (
        <aside
          aria-label={pick({ vi: 'Thông điệp giới thiệu PinNote Pro', en: 'PinNote Pro house message' })}
          style={spotLockedHeightPx ? { minHeight: `${spotLockedHeightPx}px` } : undefined}
          className="min-h-[84px] w-full bg-[#F8F9FA] border border-[#DADCE0] px-3.5 py-3 flex flex-wrap items-center justify-between gap-3 print:hidden"
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-[10px] font-mono-num font-semibold text-[#5F6368]">
              {pick({ vi: 'PINNOTE PRO · KHÔNG GIAN LÀM VIỆC KHÔNG QUẢNG CÁO', en: 'PINNOTE PRO · AD-FREE WORKSPACE' })}
            </div>
            <p className="m-0 text-xs font-bold text-[#202124]">
              {pick({ vi: 'Bỏ quảng cáo hoàn toàn trên iPhone Duo, iPad & Tiện ích Chrome — kèm Chế độ Tập trung & API Đồng bộ trả phí.', en: 'Go 100% ad-free across iPhone Duo, iPad & Chrome Extension — plus Focus Mode & Paid Sync API.' })}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenUpgrade}
            className="min-h-[44px] px-3 bg-[#34A853] hover:bg-[#2B8A44] text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{pick({ vi: 'Xem các gói', en: 'See Plans' })}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </aside>
      );
    }

    return (
      <aside
        aria-label={pick({ vi: 'Dải nâng cấp PinNote Pro', en: 'PinNote Pro upgrade strip' })}
        style={spotLockedHeightPx ? { height: `${spotLockedHeightPx}px` } : undefined}
      className="h-[62px] shrink-0 w-full flex items-center justify-center border-t border-[var(--ws-border)] bg-[var(--ws-canvas)] px-2 print:hidden"
      >
        <div className="w-full max-w-[728px] h-[50px] shrink-0 flex items-center justify-between gap-2 px-3 border border-[#DADCE0] bg-white">
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-mono-num text-[#5F6368] leading-none">
              {pick({ vi: 'BẢN MIỄN PHÍ · VỊ TRÍ TÀI TRỢ TRỰC TIẾP', en: 'FREE EDITION · DIRECT SPONSOR SLOT' })}
            </div>
            <p className="mt-1 mb-0 text-[11px] font-semibold text-[#202124] truncate leading-tight">
              {pick({ vi: 'Nâng cấp Pro ($4/tháng) hoặc Lifetime để ghi chú không quảng cáo 100% & Sao lưu AES-256', en: 'Upgrade to Pro ($4/mo) or Lifetime for 100% Ad-Free Notes & AES-256 Backups' })}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenUpgrade}
            className="min-h-[44px] px-2.5 flex items-center gap-1 bg-[#34A853] hover:bg-[#2B8A44] text-white text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Pro</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>
    );
  }

  const handlePartnerClick = () => {
    if (previewUnit) return;
    onRecordEvent({
      type: 'click',
      campaignId: selectedUnit.campaignId,
      creativeId: selectedUnit.creativeId,
      slotId,
      surface,
      viewportBucket,
      userTier: visibility.evaluatedRole === 'guest' ? 'guest' : 'free',
    });
  };

  // Placement 2: Discovery Native Partner Unit (Templates, Guides, Feature & Extension Landing)
  if (slotId === 'discovery_inline_card') {
    return (
      <aside
        ref={containerRef}
        aria-label={`Sponsored partner message from ${selectedUnit.advertiserName}`}
        style={spotLockedHeightPx ? { minHeight: `${spotLockedHeightPx}px` } : undefined}
        className="min-h-[84px] w-full bg-white border border-[#DADCE0] px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden"
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div
            aria-hidden="true"
            className="w-9 h-9 shrink-0 flex items-center justify-center font-mono-num text-xs font-bold text-white"
            style={{ backgroundColor: selectedUnit.brandColor }}
          >
            {selectedUnit.advertiserMonogram}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono-num text-[#5F6368]">
              <span className="font-bold text-[#202124]">{selectedUnit.badgeText}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedUnit.advertiserName}</span>
              {!previewUnit && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={onOpenUpgrade}
                    className="text-[#4285F4] hover:underline font-semibold cursor-pointer"
                  >
                    {pick({ vi: 'Bỏ quảng cáo', en: 'Remove ads' })}
                  </button>
                </>
              )}
            </div>
            <div className="text-xs font-bold text-[#202124] leading-snug">
              {selectedUnit.headline}
            </div>
            <p className="m-0 text-[11px] text-[#5F6368] leading-snug line-clamp-2">
              {selectedUnit.subcopy}
            </p>
          </div>
        </div>

        <a
          href={selectedUnit.trackedDestinationUrl}
          target="_blank"
          rel="noopener noreferrer sponsored"
          onClick={handlePartnerClick}
          className="min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
          style={{ backgroundColor: selectedUnit.accentColor }}
        >
          <span>{selectedUnit.ctaLabel}</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      </aside>
    );
  }

  // Placement 3: Chrome Extension Compact Footer Strip (Locked 54px height)
  if (slotId === 'extension_footer_compact') {
    return (
      <aside
        ref={containerRef}
        aria-label={`Sponsored partner strip from ${selectedUnit.advertiserName}`}
        style={spotLockedHeightPx ? { height: `${spotLockedHeightPx}px` } : undefined}
        className="h-[54px] shrink-0 w-full flex items-center justify-center border-t border-[var(--ws-border)] bg-[#F8F9FA] px-2 print:hidden"
      >
        <div style={spotLockedHeightPx ? { height: `${Math.max(36, spotLockedHeightPx - 10)}px` } : undefined} className="w-full max-w-[728px] h-[44px] flex items-center justify-between gap-2 px-2.5 bg-white border border-[#DADCE0]">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span
              className="w-6 h-6 shrink-0 flex items-center justify-center font-mono-num text-[10px] font-bold text-white"
              style={{ backgroundColor: selectedUnit.brandColor }}
            >
              {selectedUnit.advertiserMonogram}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[9px] font-mono-num text-[#5F6368] leading-none">
                <span className="font-bold text-[#202124]">{selectedUnit.badgeText}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{selectedUnit.advertiserName}</span>
              </div>
              <p className="mt-0.5 mb-0 text-[11px] font-semibold text-[#202124] truncate leading-tight">
                {selectedUnit.headline}
              </p>
            </div>
          </div>

          <a
            href={selectedUnit.trackedDestinationUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            onClick={handlePartnerClick}
            className="min-h-[44px] px-2.5 inline-flex items-center gap-1 text-white text-[10px] font-bold whitespace-nowrap shrink-0"
            style={{ backgroundColor: selectedUnit.accentColor }}
          >
            <span>{selectedUnit.ctaLabel}</span>
            <ArrowUpRight className="w-3 h-3" />
          </a>
        </div>
      </aside>
    );
  }

  // Placement 1: Workspace Footer Sponsor Strip (Locked 62px height, CLS = 0, responsive 320px → 728px)
  return (
    <aside
      ref={containerRef}
      aria-label={`Direct brand sponsor from ${selectedUnit.advertiserName}`}
      className="h-[62px] shrink-0 w-full flex items-center justify-center border-t border-[var(--ws-border)] bg-[var(--ws-canvas)] px-2 print:hidden"
    >
      <div style={spotLockedHeightPx ? { height: `${Math.max(36, spotLockedHeightPx - 12)}px` } : undefined} className="w-full max-w-[728px] h-[50px] shrink-0 flex items-center justify-between gap-2.5 px-2.5 border border-[#DADCE0] bg-white">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div
            aria-hidden="true"
            className="w-8 h-8 shrink-0 flex items-center justify-center font-mono-num text-[11px] font-bold text-white"
            style={{ backgroundColor: selectedUnit.brandColor }}
          >
            {selectedUnit.advertiserMonogram}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[10px] font-mono-num text-[#5F6368] leading-none">
              <span className="font-bold text-[#202124]">{selectedUnit.badgeText}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{selectedUnit.advertiserName}</span>
              {!previewUnit && (
                <>
                  <span aria-hidden="true" className="hidden sm:inline">·</span>
                  <button
                    type="button"
                    onClick={onOpenUpgrade}
                    className="hidden sm:inline text-[#4285F4] hover:underline font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {pick({ vi: 'Bỏ quảng cáo', en: 'Go Ad-Free' })}
                  </button>
                </>
              )}
            </div>
            <p className="mt-1 mb-0 text-[11px] font-semibold text-[#202124] truncate leading-tight">
              {selectedUnit.headline}
            </p>
          </div>
        </div>

        <a
          href={selectedUnit.trackedDestinationUrl}
          target="_blank"
          rel="noopener noreferrer sponsored"
          onClick={handlePartnerClick}
          className="min-h-[44px] px-2.5 sm:px-3 inline-flex items-center gap-1 text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
          style={{ backgroundColor: selectedUnit.accentColor }}
        >
          <span>{selectedUnit.ctaLabel}</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      </div>
    </aside>
  );
};
