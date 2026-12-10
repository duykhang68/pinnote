import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BadgePercent,
  Check,
  ChevronDown,
  Clock,
  CreditCard,
  KeyRound,
  Lock,
  QrCode,
  Send,
  ShieldCheck,
  Star,
  Terminal,
  UserCheck,
} from 'lucide-react';
import { createPolarCheckout, fetchPolarStatus, type PolarStatusResponse } from '../lib/polarClient';
import type { PolarPlanId } from '../lib/polarConfig';
import {
  DAILY_LIMIT_PRICE_USD,
  formatGmt7,
  formatVndFromUsd,
  getDailyLimitWindowState,
} from '../lib/promoCodes';
import type { PricingPlanId, ProLicense } from '../types/notes';
import type { PlanTier } from '../types/admin';
import type { GoogleUserProfile } from '../lib/googleAuth';
import type { AccountEntitlementSnapshot } from '../lib/syncEngine';
import type { SupportedLocale } from '../data/seoContent';
import { GoogleSignInButton } from './GoogleSignInButton';
import { COMPARISON_COLUMNS, COMPARISON_ROWS, formatPlanTierLabel, PRICING_TIERS, type BilingualText } from '../lib/pricingCatalog';
import { PricingLivePreview } from './PricingLivePreview';
import { smartJumpToId, useSmartJumpExpand } from '../lib/smartJump';


interface ProUpgradeViewProps {
  license: ProLicense;
  googleProfile: GoogleUserProfile | null;
  entitlement: AccountEntitlementSnapshot;
  authLoading?: boolean;
  onSignInGoogle: () => void;
  onSubmitActivationRequest: (payload: {
    pricingPlanId: PricingPlanId;
    planTier: Exclude<PlanTier, 'Free'>;
    amountUsd: number;
    proofNote: string;
  }) => void;
  onActivateLicense: (license: ProLicense) => void;
  onDeactivateLicense: () => void;
  onOpenDeveloperApi?: () => void;
  /** Navigate to the dedicated /checkout page for a plan (SPA pushState via App). */
  onGoCheckout?: (planId: PricingPlanId) => void;
  onRedeemDailyLimitPromo?: (code: string) => {
    ok: boolean;
    messageVi: string;
    messageEn: string;
    accessUntil?: string;
  };
  onToast: (message: string) => void;
  /** Active UI locale (Vietnamese first — app default falls back to `vi`). */
  locale?: SupportedLocale;
}

export const ProUpgradeView: React.FC<ProUpgradeViewProps> = ({
  license,
  googleProfile,
  entitlement,
  authLoading = false,
  onSignInGoogle,
  onSubmitActivationRequest,
  onActivateLicense,
  onDeactivateLicense,
  onOpenDeveloperApi,
  onGoCheckout,
  onRedeemDailyLimitPromo,
  onToast,
  locale = 'vi',
}) => {
  const pick = (text: BilingualText) => (locale === 'vi' ? text.vi : text.en);
  const [selectedPlan, setSelectedPlan] = useState<PricingPlanId>('yearly');
  const [emailInput, setEmailInput] = useState(googleProfile?.email || license.email || '');
  const [keyInput, setKeyInput] = useState('');
  const [reviewProof, setReviewProof] = useState('');
  const [activationProof, setActivationProof] = useState('');
  const [activationError, setActivationError] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'qr' | 'polar'>('qr');
  const [polarStatus, setPolarStatus] = useState<PolarStatusResponse | null>(null);
  const [polarBusy, setPolarBusy] = useState(false);
  const [polarError, setPolarError] = useState('');
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoResult, setPromoResult] = useState<{ ok: boolean; vi: string; en: string } | null>(null);
  const [pricingView, setPricingView] = useState<'all' | 'subscription' | 'one-time-promo'>('all');
  const [comparisonExpanded, setComparisonExpanded] = useState(false);
  const [faqSectionExpanded, setFaqSectionExpanded] = useState(false);
  const [activationExpanded, setActivationExpanded] = useState(() => entitlement.status === 'pending');
  const [licenseExpanded, setLicenseExpanded] = useState(false);
  const [reviewExpanded, setReviewExpanded] = useState(false);
  const [overviewExpanded, setOverviewExpanded] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(() => new Date());

  const comparisonRef = useRef<HTMLElement | null>(null);
  const faqRef = useRef<HTMLElement | null>(null);
  const activationRef = useRef<HTMLElement | null>(null);
  const licenseRef = useRef<HTMLElement | null>(null);
  const reviewRef = useRef<HTMLElement | null>(null);
  const overviewRef = useRef<HTMLElement | null>(null);

  const expandComparison = useCallback(() => setComparisonExpanded(true), []);
  const expandFaq = useCallback(() => setFaqSectionExpanded(true), []);
  const expandActivation = useCallback(() => setActivationExpanded(true), []);
  const expandLicense = useCallback(() => setLicenseExpanded(true), []);
  const expandReview = useCallback(() => setReviewExpanded(true), []);
  const expandOverview = useCallback(() => setOverviewExpanded(true), []);

  useSmartJumpExpand('pricing-comparison', expandComparison, comparisonRef);
  useSmartJumpExpand('pricing-faq', expandFaq, faqRef);
  useSmartJumpExpand('pricing-activation', expandActivation, activationRef);
  useSmartJumpExpand('pricing-license', expandLicense, licenseRef);
  useSmartJumpExpand('pricing-review', expandReview, reviewRef);
  useSmartJumpExpand('pricing-overview', expandOverview, overviewRef);

  useEffect(() => {
    if (entitlement.status === 'pending') setActivationExpanded(true);
  }, [entitlement.status]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (googleProfile?.email) {
      setEmailInput(googleProfile.email);
    }
  }, [googleProfile?.email]);

  // Polar readiness probe (silent on static hosting — QR flow stays default).
  useEffect(() => {
    let alive = true;
    void fetchPolarStatus().then((status) => {
      if (alive) setPolarStatus(status);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Return from Polar hosted checkout (?polar=success&checkout_id=…).
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('polar') === 'success') {
        onToast(
          pick({
            vi: 'Polar đã tiếp nhận thanh toán — quyền lợi sẽ tự kích hoạt qua webhook.',
            en: 'Polar payment received — your entitlement activates via webhook shortly.',
          })
        );
        params.delete('polar');
        params.delete('checkout_id');
        const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
        window.history.replaceState({}, '', next);
      }
    } catch {
      // Ignore malformed return URLs
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeTier = PRICING_TIERS.find((t) => t.id === selectedPlan) ?? PRICING_TIERS[0];
  const dailyLimitWindow = getDailyLimitWindowState(nowTick);
  const dailyLimitClosed = dailyLimitWindow.status === 'closed';

  const visibleTiers = PRICING_TIERS.filter((t) => pricingView === 'all' || t.category === pricingView);
  const isCurrentPlan = (tierId: PricingPlanId) =>
    entitlement.planTier === 'Lifetime'
      ? tierId === 'lifetime'
      : entitlement.planTier === 'Pro Yearly'
        ? tierId === 'yearly'
        : entitlement.planTier === 'Pro Monthly'
          ? tierId === 'monthly'
          : false;
  const tierBullets = (tierId: PricingPlanId): BilingualText[] =>
    tierId === 'lifetime'
      ? [
          { vi: 'Toàn bộ quyền lợi Pro mãi mãi', en: 'Every Pro benefit forever' },
          { vi: 'Xuất PDF A4 sạch, không watermark', en: 'Clean A4 PDF, no watermark' },
          { vi: 'Paid Sync API 150K req/tháng', en: 'Paid Sync API 150K req/mo' },
        ]
      : tierId === 'daily-limit'
        ? [
            { vi: 'Flash $1 — thẻ Polar hoặc mã promo', en: '$1 flash — Polar card or promo code' },
            { vi: 'Mở khoá Pro trong cửa sổ flash', en: 'Unlocks Pro inside the flash window' },
            { vi: 'Không quảng cáo · Focus Mode · 6 themes', en: 'Ad-free · Focus Mode · 6 themes' },
          ]
        : tierId === 'pack-3'
          ? [
              { vi: 'Cấp phép 3 hồ sơ / thiết bị', en: 'Licenses 3 profiles / devices' },
              { vi: 'Toàn bộ quyền lợi Pro theo năm', en: 'Every Pro Yearly benefit' },
              { vi: 'Paid Sync API 50K req/tháng', en: 'Paid Sync API 50K req/mo' },
            ]
          : tierId === 'student'
            ? [
                { vi: 'Giá học thuật $18/năm', en: 'Academic price $18/yr' },
                { vi: 'Xác thực email *.edu / *.edu.vn', en: '*.edu / *.edu.vn email verification' },
                { vi: 'Toàn bộ quyền lợi Pro theo năm', en: 'Every Pro Yearly benefit' },
              ]
            : tierId === 'monthly'
              ? [
                  { vi: 'Huỷ bất cứ lúc nào', en: 'Cancel anytime' },
                  { vi: 'Focus Mode · 6 themes · AES-256', en: 'Focus Mode · 6 themes · AES-256' },
                  { vi: 'Paid Sync API 10K req/tháng', en: 'Paid Sync API 10K req/mo' },
                ]
              : [
                  { vi: 'Tiết kiệm 20% so với gói hằng tháng', en: 'Save 20% vs Monthly' },
                  { vi: 'Focus Mode · 6 themes · AES-256', en: 'Focus Mode · 6 themes · AES-256' },
                  { vi: 'Paid Sync API 50K req/tháng', en: 'Paid Sync API 50K req/mo' },
                ];
  const goCheckout = (planId: PricingPlanId) => {
    if (onGoCheckout) onGoCheckout(planId);
    else window.location.assign(`/checkout?plan=${planId}`);
  };

  const handleActivateKey = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    const normalizedKey = keyInput.trim().toUpperCase();

    if (!normalizedKey) {
      setErrorMessage(pick({ vi: 'Nhập khóa bản quyền từ biên lai thanh toán của bạn.', en: 'Enter the license key from your payment receipt.' }));
      return;
    }

    const isValidPattern = /^PRO-[A-Z0-9]{4}-[A-Z0-9]{4,}$/.test(normalizedKey);

    if (!isValidPattern) {
      setErrorMessage(pick({ vi: 'Khóa bản quyền này không hợp lệ với gói đã chọn.', en: 'That license key is not valid for this plan.' }));
      return;
    }

    onActivateLicense({
      active: true,
      key: normalizedKey,
      email: googleProfile?.email || emailInput.trim() || 'local-profile@device',
      googleSub: googleProfile?.sub,
      plan: pick(activeTier.name),
      activatedAt: Date.now(),
      updatedAt: Date.now(),
      source: 'key',
      status: 'active',
    });
    setKeyInput('');
    onToast(
      googleProfile
        ? pick({ vi: `PinNote Pro đã mở khoá & liên kết với ${googleProfile.email}!`, en: `PinNote Pro unlocked & linked to ${googleProfile.email}!` })
        : pick({ vi: 'PinNote Pro đã mở khoá! Không quảng cáo & đầy đủ công cụ Pro.', en: 'PinNote Pro unlocked! Ad-free mode & all Pro tools active.' })
    );
  };

  const handleClaimReviewPass = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    const proof = reviewProof.trim();
    if (proof.length < 4) {
      setErrorMessage(pick({ vi: 'Nhập URL đánh giá hoặc tên tài khoản cửa hàng để nhận Review Pass.', en: 'Enter your review URL or store username to claim the Review Pass.' }));
      return;
    }

    onActivateLicense({
      active: true,
      key: 'PRO-REVIEW-PASS',
      email: googleProfile?.email || proof,
      googleSub: googleProfile?.sub,
      plan: 'Free Pro via Review',
      activatedAt: Date.now(),
      updatedAt: Date.now(),
      source: 'review',
      status: 'active',
    });
    setReviewProof('');
    onToast(pick({ vi: 'Đã kích hoạt Review Pass! Mọi tính năng Pro đã mở khoá.', en: 'Review Pass activated! All Pro features are now unlocked.' }));
  };

  const handleRequestGoogleActivation = (e: React.FormEvent) => {
    e.preventDefault();
    setActivationError('');
    if (!googleProfile) {
      setActivationError(pick({ vi: 'Hãy đăng nhập Google trước để kích hoạt gắn với Google ID của bạn.', en: 'Sign in with Google first so your activation binds to your Google ID.' }));
      return;
    }
    const trimmed = activationProof.trim();
    if (trimmed.length < 4) {
      setActivationError(pick({ vi: 'Nhập mã tham chiếu thanh toán, ghi chú chuyển khoản hoặc số hoá đơn.', en: 'Enter your payment reference, transfer note, or invoice ID.' }));
      return;
    }
    onSubmitActivationRequest({
      pricingPlanId: activeTier.id,
      planTier: activeTier.mappedAdminTier,
      amountUsd: activeTier.amountUsd,
      proofNote: `${pick(activeTier.name)} (${activeTier.price}${pick(activeTier.period)}) · ${trimmed}`,
    });
    setActivationProof('');
  };

  const statusBadge =
    entitlement.isLocked
      ? { label: pick({ vi: 'TÀI KHOẢN BỊ KHOÁ', en: 'ACCOUNT LOCKED' }), bg: '#EA4335', color: '#FFFFFF' }
      : entitlement.status === 'pending'
        ? { label: pick({ vi: 'CHỜ DUYỆT', en: 'PENDING APPROVAL' }), bg: '#FBBC05', color: '#202124' }
        : entitlement.status === 'rejected'
          ? { label: pick({ vi: 'BỊ TỪ CHỐI', en: 'REJECTED' }), bg: '#EA4335', color: '#FFFFFF' }
          : entitlement.status === 'revoked'
            ? { label: pick({ vi: 'ĐÃ THU HỒI', en: 'REVOKED' }), bg: '#EA4335', color: '#FFFFFF' }
            : entitlement.status === 'expired'
              ? { label: pick({ vi: 'ĐÃ HẾT HẠN', en: 'EXPIRED' }), bg: '#5F6368', color: '#FFFFFF' }
              : entitlement.effectiveRole === 'admin'
                ? { label: pick({ vi: 'ADMIN · ĐANG HOẠT ĐỘNG', en: 'ADMIN · ACTIVE' }), bg: '#137333', color: '#FFFFFF' }
                : entitlement.planTier !== 'Free'
                  ? { label: pick({ vi: `${formatPlanTierLabel(entitlement.planTier, locale).toUpperCase()} · ĐANG HOẠT ĐỘNG`, en: `${formatPlanTierLabel(entitlement.planTier, locale).toUpperCase()} · ACTIVE` }), bg: '#34A853', color: '#FFFFFF' }
                  : { label: pick({ vi: 'GÓI MIỄN PHÍ', en: 'FREE TIER' }), bg: '#E6F4EA', color: '#137333' };

  return (
    <div className="space-y-4">
      {/* Active License Banner */}
      {license.active && (
        <section id="pricing-active-license" className="bg-[var(--ws-surface)] border border-[#202124] divide-y divide-[#DADCE0]">
          <div className="h-[3px] w-full" style={{ backgroundColor: license.source === 'review' ? '#FBBC05' : '#34A853' }} />
          <div className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#34A853]" />
                <span className="text-sm font-bold text-[var(--ws-ink)]">
                  {license.source === 'review' ? pick({ vi: 'Review Pass PinNote đang mở', en: 'PinNote Review Pass Active' }) : pick({ vi: 'PinNote Pro đang mở', en: 'PinNote Pro Active' })}
                </span>
                <span
                  className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num"
                  style={{
                    backgroundColor: license.source === 'review' ? '#FBBC05' : '#34A853',
                    color: license.source === 'review' ? '#202124' : '#FFFFFF',
                  }}
                >
                  {license.source === 'review' ? 'PASS' : 'PRO'}
                </span>
              </div>
              <p className="text-xs font-mono-num text-[var(--ws-muted)]">
                {license.key} · {license.plan === 'Free Pro via Review' ? pick({ vi: 'Pro miễn phí qua Review', en: 'Free Pro via Review' }) : license.plan}
                {license.activatedAt ? ` · ${new Date(license.activatedAt).toLocaleDateString()}` : ''}
                {license.googleSub ? ` · SUB ${license.googleSub.slice(-6)}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onDeactivateLicense();
                onToast(pick({ vi: 'Đã quay về gói Miễn phí.', en: 'Switched back to Free Tier.' }));
              }}
              className="min-h-[38px] px-3.5 bg-white hover:bg-[#FCE8E6] text-[#C5221F] border border-[#EA4335] text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              {pick({ vi: 'Huỷ kích hoạt', en: 'Deactivate License' })}
            </button>
          </div>
        </section>
      )}

      {/* 1. Plan Selection Section ("Chọn gói") — AT THE TOP of /pricing, default state preserved (expanded) */}
      <section id="pricing-plans" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="m-0 text-[18px] sm:text-[20px] font-bold leading-[1.3] text-[var(--ws-ink)]">
            {pick({ vi: 'Chọn gói', en: 'Choose a Plan' })}
          </h1>
          <span className="text-[11px] font-mono-num text-[var(--ws-muted)]">
            {pick({ vi: 'Đã chọn:', en: 'Selected:' })} {pick(activeTier.name)} ({activeTier.price}{pick(activeTier.period)})
          </span>
        </div>

        {/* Compact Smart-Jump Anchor Strip — auto-expands collapsed targets and lands on exact coordinates */}
        <nav
          aria-label={pick({ vi: 'Chuyển nhanh mục bảng giá', en: 'Pricing section quick jump' })}
          className="flex flex-wrap gap-1.5"
        >
          {(
            [
              { id: 'pricing-sandbox', label: { vi: 'Dùng thử', en: 'Sandbox' } },
              { id: 'pricing-comparison', label: { vi: 'So sánh gói', en: 'Compare' } },
              { id: 'pricing-faq', label: { vi: 'Câu hỏi', en: 'FAQ' } },
              { id: 'pricing-activation', label: { vi: 'Kích hoạt Google ID', en: 'Activation' } },
              { id: 'pricing-license', label: { vi: 'Khoá bản quyền', en: 'License Key' } },
              { id: 'pricing-overview', label: { vi: 'Bảng giá minh bạch', en: 'Pricing Overview' } },
            ] as Array<{ id: string; label: BilingualText }>
          ).map((jump) => (
            <button
              key={jump.id}
              type="button"
              onClick={() => smartJumpToId(jump.id, { updateHash: true })}
              className="min-h-[32px] px-2.5 bg-white border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-[11px] font-semibold text-[#3C4043] cursor-pointer whitespace-nowrap"
            >
              {pick(jump.label)}
            </button>
          ))}
        </nav>

        {/* Segmented billing-mode switch — 0px, fixed heights (CLS = 0) */}
        <div
          role="group"
          aria-label={pick({ vi: 'Lọc nhóm gói', en: 'Filter plan groups' })}
          className="flex flex-col sm:flex-row border border-[#DADCE0] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#DADCE0]"
        >
          {(
            [
              { id: 'all', label: { vi: 'Tất cả gói', en: 'All Plans' } },
              { id: 'subscription', label: { vi: 'Định kỳ', en: 'Subscription' } },
              { id: 'one-time-promo', label: { vi: 'Mua 1 lần & Ưu đãi', en: 'One-Time & Promo' } },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={pricingView === opt.id}
              onClick={() => setPricingView(opt.id)}
              className={`flex-1 min-h-[44px] px-3 text-xs font-bold cursor-pointer ${pricingView === opt.id ? 'bg-[#4285F4] text-white' : 'bg-white text-[#5F6368] hover:text-[#4285F4]'}`}
            >
              {pick(opt.label)}
            </button>
          ))}
        </div>

        <div className="duo-plans-grid">
          {visibleTiers.map((tier) => {
            const selected = selectedPlan === tier.id;
            const current = isCurrentPlan(tier.id);
            const closed = tier.id === 'daily-limit' && dailyLimitClosed;
            return (
              <div
                key={tier.id}
                role="button"
                tabIndex={closed ? -1 : 0}
                aria-pressed={selected}
                aria-disabled={closed}
                onClick={() => {
                  if (closed) return;
                  setSelectedPlan(tier.id);
                }}
                onKeyDown={(e) => {
                  if (closed) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedPlan(tier.id);
                  }
                }}
                className={`text-left bg-[var(--ws-surface)] border flex flex-col justify-between ${closed ? 'opacity-50' : 'cursor-pointer'}`}
                style={{
                  borderColor: selected ? '#4285F4' : 'var(--ws-border)',
                }}
              >
                <div
                  className="h-[3px] w-full"
                  style={{ backgroundColor: selected ? '#4285F4' : 'transparent' }}
                />
                <div className="p-3.5 space-y-2.5 flex-1 flex flex-col">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--ws-ink)]">{pick(tier.name)}</span>
                      <span className="flex items-center gap-1 shrink-0">
                        {current && (
                          <span className="px-1.5 py-0.5 text-[9px] font-bold font-mono-num bg-[#34A853] text-white">
                            {pick({ vi: 'GÓI HIỆN TẠI', en: 'CURRENT PLAN' })}
                          </span>
                        )}
                        {tier.tag && (
                          <span
                            className="px-1.5 py-0.5 text-[9px] font-bold font-mono-num shrink-0"
                            style={{ backgroundColor: tier.tag.bg, color: tier.tag.color }}
                          >
                            {pick(tier.tag.text)}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-1">
                      <span className="text-xl font-bold font-mono-num tabular-nums text-[var(--ws-ink)]">
                        {tier.price}
                      </span>
                      <span className="text-xs font-mono-num tabular-nums text-[var(--ws-muted)]">
                        {pick(tier.period)}
                      </span>
                    </div>
                  </div>
                  <p className="m-0 text-[11px] text-[var(--ws-muted)] leading-snug">
                    {pick(tier.billingNote)}
                  </p>
                  <ul className="m-0 space-y-1 pl-0 list-none text-[11px] leading-snug text-[var(--ws-ink)]">
                    {tierBullets(tier.id).map((b) => (
                      <li key={b.en} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 mt-px shrink-0 text-[#34A853]" />
                        <span>{pick(b)}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    disabled={closed}
                    onClick={(e) => {
                      e.stopPropagation();
                      goCheckout(tier.id);
                    }}
                    className="mt-auto w-full min-h-[42px] px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {closed
                      ? pick({ vi: 'Flash đã đóng', en: 'Flash ended' })
                      : pick({ vi: 'Chọn gói & Thanh toán →', en: 'Get Started →' })}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Student / Educator discount callout — full-width 1px editorial banner */}
        <div className="border border-[#4285F4] border-l-[3px] border-l-[#4285F4] bg-[#F8F9FA] px-3.5 py-3 flex flex-col sm:flex-row sm:items-center gap-2.5 justify-between">
          <div className="space-y-0.5 min-w-0">
            <div className="text-xs font-bold text-[var(--ws-ink)]">
              {pick({ vi: 'Ưu đãi Học sinh / Giáo viên — $18/năm', en: 'Student / Educator discount — $18/yr' })}
            </div>
            <p className="m-0 text-[11px] leading-relaxed text-[var(--ws-muted)]">
              {pick({
                vi: 'Giá Pro theo năm giảm sâu dành cho email học thuật (*.edu / *.edu.vn) — xác thực ngay ở bước thanh toán, gắn trực tiếp với tài khoản Google của bạn.',
                en: 'A deep Pro Yearly discount for academic emails (*.edu / *.edu.vn) — verified right at checkout and bound directly to your Google account.',
              })}
            </p>
          </div>
          <button
            type="button"
            onClick={() => goCheckout('student')}
            className="min-h-[42px] px-4 bg-white hover:bg-[#4285F4] hover:text-white text-[#4285F4] border border-[#4285F4] text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
          >
            {pick({ vi: 'Nhận ưu đãi $18/năm →', en: 'Claim $18/yr →' })}
          </button>
        </div>

        {/* Daily Limit — promo-code-only redemption (Google SSO required) */}
        {selectedPlan === 'daily-limit' && (
          <section id="pricing-daily-limit" className="bg-[var(--ws-surface)] border border-[#FBBC05] border-l-[3px] border-l-[#FBBC05] divide-y divide-[var(--ws-border)]" aria-label={pick({ vi: 'Đổi mã promo Flash $1', en: 'Redeem Daily Limit promo code' })}>
            <div className="p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--ws-ink)]">
                  <BadgePercent className="w-4 h-4 text-[#B06000]" />
                  <span>
                    {pick({ vi: 'Flash $1 — bán chớp bằng thẻ Polar hoặc mã promo', en: 'Daily Limit — flash sale by Polar card or promo code' })}
                    <span className="block text-[9px] font-medium text-[#5F6368]">$1 = {formatVndFromUsd(DAILY_LIMIT_PRICE_USD)}</span>
                  </span>
                </div>
                <span
                  className={`px-2 py-1 font-mono-num tabular-nums text-[10px] font-bold border ${
                    dailyLimitWindow.status === 'open'
                      ? 'border-[#137333] bg-[#E6F4EA] text-[#137333]'
                      : dailyLimitWindow.status === 'upcoming'
                        ? 'border-[#FBBC05] bg-[#FEF7E0] text-[#B06000]'
                        : 'border-[#BDC1C6] bg-[#F8F9FA] text-[#5F6368]'
                  }`}
                >
                  {dailyLimitWindow.status === 'open'
                    ? pick({ vi: `ĐANG MỞ — đóng sau ${Math.floor(dailyLimitWindow.secondsToClose / 86400)}d ${Math.floor((dailyLimitWindow.secondsToClose % 86400) / 3600)}h`, en: `OPEN — closes in ${Math.floor(dailyLimitWindow.secondsToClose / 86400)}d ${Math.floor((dailyLimitWindow.secondsToClose % 86400) / 3600)}h` })
                    : dailyLimitWindow.status === 'upcoming'
                      ? pick({ vi: `SẮP MỞ SAU ${Math.floor(dailyLimitWindow.secondsToOpen / 86400)}d ${Math.floor((dailyLimitWindow.secondsToOpen % 86400) / 3600)}h`, en: `OPENS IN ${Math.floor(dailyLimitWindow.secondsToOpen / 86400)}d ${Math.floor((dailyLimitWindow.secondsToOpen % 86400) / 3600)}h` })
                      : pick({ vi: 'ĐÃ ĐÓNG CỬA SỔ', en: 'WINDOW CLOSED' })}
                </span>
              </div>

              <p className="m-0 font-mono-num text-[10px] tabular-nums text-[#5F6368]">
                {pick({ vi: 'Cửa sổ flash:', en: 'Flash window:' })} {formatGmt7(dailyLimitWindow.opensAtIso)} → {formatGmt7(dailyLimitWindow.closesAtIso)}
              </p>

              {dailyLimitWindow.status === 'closed' ? (
                <p className="m-0 text-xs leading-relaxed text-[#5F6368]" role="status">
                  {pick({ vi: 'Cửa sổ Flash $1 đã đóng — mã promo không còn đổi được. Hãy chọn gói khác bên trên.', en: 'The Daily Limit window has closed — promo codes can no longer be redeemed. Choose another plan above.' })}
                </p>
              ) : googleProfile ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!onRedeemDailyLimitPromo) return;
                    const result = onRedeemDailyLimitPromo(promoCodeInput);
                    setPromoResult({ ok: result.ok, vi: result.messageVi, en: result.messageEn });
                    if (result.ok) setPromoCodeInput('');
                  }}
                  className="space-y-2"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={promoCodeInput}
                      onChange={(e) => {
                        setPromoCodeInput(e.target.value.toUpperCase());
                        setPromoResult(null);
                      }}
                      placeholder={pick({ vi: 'Nhập mã promo (ví dụ DAILY100-XXXXXXXX)', en: 'Enter promo code (e.g. DAILY100-XXXXXXXX)' })}
                      aria-label={pick({ vi: 'Mã promo Flash $1', en: 'Daily Limit promo code' })}
                      disabled={dailyLimitWindow.status !== 'open'}
                      className="sm:col-span-8 min-h-[44px] px-3 font-mono-num text-xs uppercase bg-[var(--ws-canvas)] text-[var(--ws-ink)] border border-[var(--ws-border)] disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={dailyLimitWindow.status !== 'open' || !promoCodeInput.trim()}
                      className="sm:col-span-4 min-h-[44px] px-3 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {pick({ vi: 'Đổi mã', en: 'Redeem' })}
                    </button>
                  </div>
                  <p className="m-0 text-[10px] leading-relaxed text-[#5F6368]">
                    {pick({ vi: `Yêu cầu đăng nhập Google SSO thành công. Mã bao phủ đủ ($1 = ${formatVndFromUsd(1)}) sẽ mở khoá miễn phí đến hết cửa sổ.`, en: `Successful Google SSO sign-in required. Fully-covering codes (100% / $1) unlock free until the window ends.` })}
                  </p>
                  {promoResult && (
                    <p
                      role={promoResult.ok ? 'status' : 'alert'}
                      className={`m-0 text-xs px-2.5 py-2 border flex items-start gap-1.5 ${
                        promoResult.ok
                          ? 'text-[#137333] bg-[#E6F4EA] border-[#137333]'
                          : 'text-[#C5221F] bg-[#FCE8E6] border-[#EA4335]'
                      }`}
                    >
                      <span>{locale === 'vi' ? promoResult.vi : promoResult.en}</span>
                    </p>
                  )}
                </form>
              ) : (
                <div className="space-y-2">
                  <p className="m-0 text-xs leading-relaxed text-[#3C4043]">
                    {pick({ vi: 'Đăng nhập Google SSO trước để đổi mã — mã luôn gắn với tài khoản đã xác thực của bạn.', en: 'Sign in with Google first — codes always bind to your verified account.' })}
                  </p>
                  <button
                    type="button"
                    onClick={onSignInGoogle}
                    disabled={authLoading}
                    className="min-h-[44px] px-4 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer"
                  >
                    {pick({ vi: 'Đăng nhập Google', en: 'Sign in with Google' })}
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
      </section>

      {/* Google-ID-Linked Entitlement Status Strip (Zero CLS, compact 1-row bar) */}
      <section id="pricing-account" className="bg-[var(--ws-surface)] border border-[#202124]">
        <div
          className="h-[3px] w-full"
          style={{
            backgroundColor:
              entitlement.status === 'pending'
                ? '#FBBC05'
                : entitlement.status === 'rejected' || entitlement.status === 'revoked'
                  ? '#EA4335'
                  : googleProfile
                    ? '#4285F4'
                    : '#5F6368',
          }}
        />
        <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
          {googleProfile ? (
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#4285F4] shrink-0" />
                <span className="text-xs font-bold text-[var(--ws-ink)] truncate">
                  {pick({ vi: 'Google ID đã liên kết:', en: 'Linked Google ID:' })} {googleProfile.email}
                </span>
                <span
                  className="px-1.5 py-0.5 font-mono-num text-[10px] font-bold"
                  style={{ backgroundColor: statusBadge.bg, color: statusBadge.color }}
                >
                  {statusBadge.label}
                </span>
              </div>
              <div className="font-mono-num text-[10px] text-[var(--ws-muted)] flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <span>SUB: {googleProfile.sub}</span>
                <span>{pick({ vi: 'ĐỒNG BỘ: PWA + EXTENSION CHROME', en: 'SYNC: PWA + CHROME EXTENSION' })}</span>
                {entitlement.latestOrder && (
                  <span>
                    {pick({ vi: 'ĐƠN GẦN NHẤT:', en: 'LATEST ORDER:' })} {entitlement.latestOrder.orderCode} ({entitlement.latestOrder.status.toUpperCase()})
                  </span>
                )}
              </div>
              {entitlement.latestOrder?.adminNote && (
                <p className="m-0 text-[11px] text-[var(--ws-muted)]">
                  {pick({ vi: 'Ghi chú quản trị:', en: 'Admin Note:' })} <span className="text-[var(--ws-ink)] font-medium">{entitlement.latestOrder.adminNote}</span>
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 w-full">
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-bold text-[var(--ws-ink)]">
                  {pick({ vi: 'Liên kết gói của bạn với tài khoản Google (PWA + Chrome Extension)', en: 'Link Your Tier to Your Google Account (PWA + Chrome Extension)' })}
                </div>
                <p className="m-0 text-[11px] text-[var(--ws-muted)]">
                  {pick({ vi: 'Đăng nhập Google để gắn quyền lợi gói, yêu cầu kích hoạt và ghi chú đã đồng bộ với Google ID của bạn mà không mất ghi chú trên thiết bị.', en: 'Sign in with Google to bind your plan entitlement, activation requests, and synced notes to your Google ID without losing local notes.' })}
                </p>
              </div>
              <GoogleSignInButton
                onClick={onSignInGoogle}
                loading={authLoading}
                compact
                label={pick({ vi: 'Đăng nhập Google', en: 'Sign in with Google' })}
              />
            </div>
          )}
        </div>
      </section>

      {/* Live Sandbox Preview — collapsed by default with arrow toggle */}
      <PricingLivePreview locale={locale} onToast={onToast} sectionId="pricing-sandbox" defaultOpen={false} />

      {/* Full Benefits & Entitlements Comparison Table — collapsed by default with arrow toggle */}
      <section id="pricing-comparison" ref={comparisonRef} className="space-y-2">
        <button
          type="button"
          aria-expanded={comparisonExpanded}
          aria-controls="pricing-comparison-panel"
          onClick={() => setComparisonExpanded((v) => !v)}
          className="w-full min-h-[46px] px-3.5 flex items-center justify-between gap-2 bg-white border border-[#DADCE0] hover:border-[#4285F4] text-left cursor-pointer"
        >
          <span className="text-xs font-bold text-[var(--ws-ink)]">
            {pick({
              vi: 'Bảng So Sánh Quyền Lợi Chi Tiết Từng Gói',
              en: 'Full Benefits & Entitlements Comparison Table',
            })}
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono-num text-[11px] font-bold text-[#4285F4] whitespace-nowrap">
            <span>
              {comparisonExpanded
                ? pick({ vi: 'Thu gọn', en: 'Collapse' })
                : pick({ vi: 'Xem bảng so sánh', en: 'View comparison' })}
            </span>
            <ChevronDown
              className={`w-4 h-4 shrink-0 transition-transform ${comparisonExpanded ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </span>
        </button>
        {comparisonExpanded && (
          <div id="pricing-comparison-panel" className="space-y-2">
            <p className="m-0 text-[11px] leading-relaxed text-[var(--ws-muted)]">
              {pick({
                vi: 'Đối chiếu từng tính năng thật trong ứng dụng với mọi gói trước khi chọn — kéo ngang để xem đầy đủ trên điện thoại.',
                en: 'Every real in-app feature compared across plans before you choose — scroll sideways on mobile to see all columns.',
              })}
            </p>
            <div
              className="overflow-x-auto border border-[var(--ws-border)] bg-[var(--ws-surface)]"
              style={{ borderRadius: 0, boxShadow: 'none' }}
            >
              <table
                className="w-full min-w-[880px] border-collapse text-left"
                style={{ borderRadius: 0, boxShadow: 'none', tableLayout: 'fixed' }}
              >
                <caption className="sr-only">
                  {pick({
                    vi: 'Bảng so sánh quyền lợi chi tiết từng gói PinNote: Miễn phí, Flash $1, Hằng tháng, Học sinh/Giáo viên, Theo năm, 3 thiết bị/hồ sơ và Trọn đời',
                    en: 'Detailed PinNote plan benefits comparison: Free, Daily Limit, Monthly, Student/Educator, Yearly, 3-Devices/Profiles and Lifetime License',
                  })}
                </caption>
                <colgroup>
                  <col style={{ width: '22%' }} />
                  {COMPARISON_COLUMNS.map((col) => (
                    <col key={col.id} style={{ width: '11.142%' }} />
                  ))}
                </colgroup>
                <thead>
                  <tr className="bg-[#F8F9FA]">
                    <th
                      scope="col"
                      className="sticky left-0 z-10 bg-[#F8F9FA] border-b border-r border-[var(--ws-border)] px-2.5 py-2 text-[11px] font-bold text-[var(--ws-ink)] align-top"
                      style={{ borderRadius: 0, boxShadow: 'none' }}
                    >
                      {pick({ vi: 'Tính năng / Quyền lợi', en: 'Feature / Entitlement' })}
                    </th>
                    {COMPARISON_COLUMNS.map((col) => (
                      <th
                        key={col.id}
                        scope="col"
                        className="border-b border-r last:border-r-0 border-[var(--ws-border)] px-2.5 py-2 align-top"
                        style={{ borderRadius: 0, boxShadow: 'none' }}
                      >
                        <span className="block text-[11px] font-bold leading-snug text-[var(--ws-ink)]">
                          {pick(col.name)}
                        </span>
                        <span className="block font-mono-num text-[10px] font-medium leading-snug text-[var(--ws-muted)]">
                          {pick(col.price)}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON_ROWS.map((row, rowIndex) => (
                    <tr key={row.feature.en} className="odd:bg-white even:bg-[#F8F9FA]">
                      <th
                        scope="row"
                        className="sticky left-0 z-[1] border-b border-r border-[var(--ws-border)] px-2.5 py-2 text-[11px] font-semibold leading-snug text-[var(--ws-ink)] align-top"
                        style={{
                          borderRadius: 0,
                          boxShadow: 'none',
                          backgroundColor: rowIndex % 2 === 0 ? '#FFFFFF' : '#F8F9FA',
                        }}
                      >
                        {pick(row.feature)}
                      </th>
                      {COMPARISON_COLUMNS.map((col) => (
                        <td
                          key={col.id}
                          className="border-b border-r last:border-r-0 border-[var(--ws-border)] px-2.5 py-2 text-[11px] leading-snug text-[var(--ws-muted)] align-top"
                          style={{ borderRadius: 0, boxShadow: 'none' }}
                        >
                          {pick(row.cells[col.id])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="m-0 space-y-1 pl-4 text-[10px] leading-relaxed text-[var(--ws-muted)]">
              <li>
                {pick({
                  vi: 'Xuất PDF A4 sạch không watermark chỉ áp dụng cho gói Trọn đời; các gói còn lại (kể cả Pro trả phí) vẫn in được PDF với footer xác thực.',
                  en: 'Clean watermark-free A4 PDF export is Lifetime License only; every other plan (including paid Pro) can still print/PDF with the verification footer.',
                })}
              </li>
              <li>
                {pick({
                  vi: 'Gói 3 thiết bị/hồ sơ cấp phép 3 hồ sơ — quyền lợi gắn với tài khoản Google đã đăng nhập (đồng bộ PWA + Chrome Extension); số thiết bị chưa bị chặn kỹ thuật trong bản hiện tại.',
                  en: 'The 3-Devices/Profiles plan licenses 3 profiles — entitlement binds to your signed-in Google account (PWA + Chrome Extension sync); device count is not technically enforced in the current build.',
                })}
              </li>
              <li>
                {pick({
                  vi: 'Học sinh / Giáo viên áp dụng xác thực email học thuật khi kích hoạt; đợt Flash $1 đến 23:59 ngày 11/12/2026 GMT+7 — mua bằng thẻ Polar hoặc đổi mã promo sau khi đăng nhập Google SSO, hết cửa sổ gói tự đóng như cũ.',
                  en: 'Student / Educator uses academic email verification at activation; Daily Limit flash sale ends 23:59 on 11 Dec 2026 GMT+7 — buy by Polar card or redeem a promo code after Google SSO sign-in; when the window closes the plan closes as before.',
                })}
              </li>
            </ul>
          </div>
        )}
      </section>

      {/* FAQ accordion & trust guarantees — collapsed by default with arrow toggle */}
      <section
        id="pricing-faq"
        ref={faqRef}
        className="bg-[var(--ws-surface)] border border-[var(--ws-border)]"
        aria-label={pick({ vi: 'Câu hỏi thường gặp', en: 'Frequently asked questions' })}
      >
        <div className="h-[3px] w-full bg-[#34A853]" />
        <button
          type="button"
          aria-expanded={faqSectionExpanded}
          aria-controls="pricing-faq-panel"
          onClick={() => setFaqSectionExpanded((v) => !v)}
          className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[var(--ws-surface)] hover:bg-[#F8F9FA] text-left cursor-pointer"
        >
          <span className="text-xs font-bold text-[var(--ws-ink)]">
            {pick({ vi: 'Câu hỏi trước khi mua', en: 'Questions before you buy' })}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#34A853] shrink-0 transition-transform ${faqSectionExpanded ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        {faqSectionExpanded && (
          <div id="pricing-faq-panel" className="p-3.5 pt-2.5 space-y-2.5 border-t border-[var(--ws-border)]">
            {(
              [
                {
                  q: { vi: 'Bản quyền gắn với tài khoản Google như thế nào?', en: 'How is my license bound to my Google account?' },
                  a: {
                    vi: 'Mọi gói trả phí đều gắn với Google sub/email đã đăng nhập và đồng bộ sang PWA + Chrome Extension — đăng nhập lại trên thiết bị khác là quyền lợi theo bạn, không cần nhập khoá thủ công.',
                    en: 'Every paid plan binds to your signed-in Google sub/email and syncs to the PWA + Chrome Extension — sign in on another device and your entitlement follows you, no manual key entry.',
                  },
                },
                {
                  q: { vi: 'VietQR kích hoạt nhanh thế nào so với thẻ Polar?', en: 'How fast is VietQR activation vs Polar card?' },
                  a: {
                    vi: 'Chuyển khoản VietQR: gửi mã tham chiếu ở /checkout, admin duyệt thủ công rồi quyền lợi mở trên mọi bề mặt. Thẻ quốc tế qua Polar: thanh toán xong webhook tự kích hoạt, không cần chờ duyệt.',
                    en: 'VietQR transfer: submit your reference at /checkout and an admin approves it manually, then entitlement unlocks everywhere. International card via Polar: the webhook activates automatically after payment — no waiting.',
                  },
                },
                {
                  q: { vi: 'Gói 3 thiết bị / hồ sơ dùng được mấy nơi?', en: 'How many devices/profiles does the 3-device plan cover?' },
                  a: {
                    vi: 'Gói này cấp phép 3 hồ sơ gắn với tài khoản Google của bạn (đồng bộ PWA + Extension). Bản hiện tại chưa chặn kỹ thuật số thiết bị — quyền lợi đi theo tài khoản đã đăng nhập.',
                    en: 'This plan licenses 3 profiles tied to your Google account (PWA + Extension sync). The current build does not technically block device count — entitlement follows your signed-in account.',
                  },
                },
                {
                  q: { vi: 'Ưu đãi Học sinh/Giáo viên $18/năm xác thực thế nào?', en: 'How is the $18/yr Student/Educator discount verified?' },
                  a: {
                    vi: 'Cần email Google thuộc miền học thuật (*.edu hoặc *.edu.vn). Địa chỉ không hợp lệ sẽ bị chặn ngay ở bước thanh toán thẻ Polar lẫn gửi yêu cầu VietQR.',
                    en: 'Your Google email must belong to an academic domain (*.edu or *.edu.vn). Non-academic addresses are blocked at both Polar card checkout and the VietQR request step.',
                  },
                },
                {
                  q: { vi: 'Gói Trọn đời $99 có được cập nhật mãi mãi không?', en: 'Does Lifetime $99 include updates forever?' },
                  a: {
                    vi: 'Có — trả một lần, Pro vĩnh viễn và nhận cùng đợt cập nhật như mọi gói khác, cộng thêm xuất PDF A4 sạch không watermark chỉ dành riêng cho gói Trọn đời.',
                    en: 'Yes — one payment, permanent Pro, and the same update stream as every other plan, plus clean watermark-free A4 PDF export exclusive to Lifetime.',
                  },
                },
                {
                  q: { vi: 'Có đánh giá mẫu hay số liệu quảng cáo bịa không?', en: 'Are there fake reviews or inflated marketing numbers?' },
                  a: {
                    vi: 'Không. Trang này không dùng testimonial giả hay con số thổi phồng — mọi quyền lợi nêu trên đều đối chiếu được với bảng so sánh và tính năng thật trong ứng dụng.',
                    en: 'No. This page uses no fake testimonials or inflated numbers — every benefit above maps to the comparison table and real in-app features.',
                  },
                },
              ] as Array<{ q: BilingualText; a: BilingualText }>
            ).map((item, idx) => {
              const open = openFaqIndex === idx;
              return (
                <div key={item.q.en} className="border border-[#DADCE0]">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenFaqIndex(open ? null : idx)}
                    className="w-full min-h-[44px] px-3 flex items-center justify-between gap-2 bg-white hover:bg-[#F8F9FA] text-left cursor-pointer"
                  >
                    <span className="text-xs font-bold text-[var(--ws-ink)]">{pick(item.q)}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#4285F4] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                  {open && (
                    <p className="m-0 px-3 py-2.5 text-[11px] leading-relaxed text-[var(--ws-muted)] border-t border-[#DADCE0] bg-[#F8F9FA]">
                      {pick(item.a)}
                    </p>
                  )}
                </div>
              );
            })}
            <p className="m-0 flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--ws-muted)]">
              <ShieldCheck className="w-3.5 h-3.5 mt-px shrink-0 text-[#137333]" />
              <span>
                {pick({
                  vi: 'Bảo mật & minh bạch: thanh toán thẻ chạy trên cổng Polar, webhook ký HMAC chống giả mạo và chống phát lại; chuyển khoản VietQR chỉ xử lý qua hàng đợi duyệt của admin. Không lưu số thẻ trên máy chủ PinNote.',
                  en: 'Security & transparency: card payments run on Polar, whose webhooks are HMAC-signed and replay-protected; VietQR transfers go through the admin approval queue. Card numbers are never stored on PinNote servers.',
                })}
              </span>
            </p>
          </div>
        )}
      </section>

      {/* Google-ID Account Activation Request — collapsed by default with arrow toggle */}
      <section
        id="pricing-activation"
        ref={activationRef}
        className="bg-[var(--ws-surface)] border border-[var(--ws-border)] border-l-[3px] border-l-[#4285F4]"
      >
        <button
          type="button"
          aria-expanded={activationExpanded}
          aria-controls="pricing-activation-panel"
          onClick={() => setActivationExpanded((v) => !v)}
          className="w-full min-h-[46px] p-3.5 flex items-center justify-between gap-2 bg-[var(--ws-surface)] hover:bg-[#F8F9FA] text-left cursor-pointer"
        >
          <span className="flex flex-wrap items-center gap-2 min-w-0">
            <Send className="w-4 h-4 text-[#4285F4] shrink-0" />
            <span className="text-xs font-bold text-[var(--ws-ink)]">
              {pick({ vi: `Gửi kích hoạt tài khoản theo Google ID (${pick(activeTier.name)} · $${activeTier.amountUsd})`, en: `Submit Google-ID Account Activation (${pick(activeTier.name)} · $${activeTier.amountUsd})` })}
            </span>
            {entitlement.status === 'pending' && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#FBBC05] text-[#202124] font-mono-num text-[10px] font-bold">
                <Clock className="w-3 h-3" />
                <span>{pick({ vi: 'CHỜ QUẢN TRỊ DUYỆT', en: 'PENDING ADMIN REVIEW' })}</span>
              </span>
            )}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#4285F4] shrink-0 transition-transform ${activationExpanded ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        {activationExpanded && (
          <div id="pricing-activation-panel" className="border-t border-[var(--ws-border)] divide-y divide-[var(--ws-border)]">
            {/* Payment method selector — QR (existing) vs International Card via Polar */}
            <div className="px-3.5 pt-3.5 pb-3.5">
              <div role="group" aria-label={pick({ vi: 'Phương thức thanh toán', en: 'Payment method' })} className="flex border border-[#DADCE0] divide-x divide-[#DADCE0]">
                <button
                  type="button"
                  aria-pressed={paymentMethod === 'qr'}
                  onClick={() => setPaymentMethod('qr')}
                  className={`flex-1 min-h-[48px] px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${paymentMethod === 'qr' ? 'bg-[#202124] text-white' : 'bg-white text-[#5F6368]'}`}
                >
                  <QrCode className="w-4 h-4 shrink-0" />
                  <span>{pick({ vi: 'QR / Chuyển khoản', en: 'QR / Bank Transfer' })}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={paymentMethod === 'polar'}
                  onClick={() => setPaymentMethod('polar')}
                  className={`flex-1 min-h-[48px] px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${paymentMethod === 'polar' ? 'bg-[#137333] text-white' : 'bg-white text-[#137333]'}`}
                >
                  <CreditCard className="w-4 h-4 shrink-0" />
                  <span>{pick({ vi: 'Thẻ quốc tế · Polar', en: 'International Card · Polar' })}</span>
                </button>
              </div>
            </div>

            {paymentMethod === 'polar' && (
              <div className="p-3.5 pt-3 min-h-[168px]">
                {!polarStatus ? (
                  <p className="m-0 text-xs text-[#5F6368]">
                    {pick({ vi: 'Đang kiểm tra cấu hình thanh toán thẻ…', en: 'Checking card-payment configuration…' })}
                  </p>
                ) : !polarStatus.enabled ? (
                  <div className="border border-[#B06000] bg-[#FEF7E0] p-3 space-y-1.5" role="status">
                    <div className="text-xs font-bold text-[#202124]">
                      {pick({ vi: 'Thanh toán thẻ quốc tế chưa được cấu hình', en: 'International card payments are not configured yet' })}
                    </div>
                    <p className="m-0 text-[11px] leading-relaxed text-[#3C4043]">
                      {pick({ vi: 'Máy chủ chưa có khoá Polar/Product ID — hãy dùng QR/chuyển khoản ở trên, không có gì bị gián đoạn.', en: 'The server has no Polar keys/product IDs yet — QR/bank transfer above keeps working meanwhile.' })}
                    </p>
                    {polarStatus.missing.length > 0 && (
                      <div className="font-mono-num text-[9px] text-[#8A5A00] break-all">
                        {pick({ vi: 'Thiếu:', en: 'Missing:' })} {polarStatus.missing.join(', ')}
                      </div>
                    )}
                  </div>
                ) : selectedPlan === 'daily-limit' && dailyLimitClosed ? (
                  <div className="border border-[#FBBC05] bg-[#FEF7E0] p-3 space-y-1.5" role="status">
                    <div className="text-xs font-bold text-[#202124]">
                      {pick({ vi: 'Flash sale $1 đã đóng', en: 'The $1 Daily Limit flash sale has ended' })}
                    </div>
                    <p className="m-0 text-[11px] leading-relaxed text-[#3C4043]">
                      {pick({ vi: 'Cửa sổ flash đã hết 23:59 11-12-2026 GMT+7 — gói $1 ngừng bán như cũ. Hãy chọn gói khác bên trên.', en: 'The flash window ended 23:59 11-12-2026 GMT+7 — the $1 plan is no longer sold, as before. Pick another plan above.' })}
                    </p>
                  </div>
                ) : !(polarStatus.products[selectedPlan as PolarPlanId] ?? false) ? (
                  <div className="border border-[#B06000] bg-[#FEF7E0] p-3 space-y-1.5" role="status">
                    <div className="text-xs font-bold text-[#202124]">
                      {pick({ vi: 'Sản phẩm Polar cho gói này chưa sẵn sàng', en: "This plan's Polar product is not configured yet" })}
                    </div>
                    <p className="m-0 text-[11px] leading-relaxed text-[#3C4043]">
                      {pick({ vi: 'Gói bạn đang chọn chưa có Product ID trên Polar. Hãy chọn gói khác hoặc dùng QR/chuyển khoản.', en: 'The selected plan has no Polar Product ID yet. Pick another plan or use QR/bank transfer.' })}
                    </p>
                  </div>
                ) : googleProfile ? (
                  <div className="space-y-2.5">
                    <p className="m-0 text-xs leading-relaxed text-[#3C4043]">
                      {pick({
                        vi: `Thanh toán ${pick(activeTier.name)} (${activeTier.price}${pick(activeTier.period)}) bằng thẻ quốc tế qua cổng Polar bảo mật. Quyền lợi được kích hoạt tự động khi Polar xác nhận qua webhook.`,
                        en: `Pay for ${pick(activeTier.name)} (${activeTier.price}${pick(activeTier.period)}) by international card via Polar's secure checkout. Entitlement activates automatically once Polar confirms via webhook.`,
                      })}
                    </p>
                    <button
                      type="button"
                      disabled={polarBusy}
                      onClick={() => {
                        setPolarBusy(true);
                        setPolarError('');
                        createPolarCheckout(selectedPlan as PolarPlanId)
                          .then(({ url }) => {
                            window.location.assign(url);
                          })
                          .catch((err: unknown) => {
                            setPolarBusy(false);
                            setPolarError(err instanceof Error ? err.message : pick({ vi: 'Không tạo được phiên thanh toán.', en: 'Could not create the checkout session.' }));
                          });
                      }}
                      className="w-full min-h-[48px] px-4 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>
                        {polarBusy
                          ? pick({ vi: 'Đang tạo phiên thanh toán…', en: 'Creating checkout…' })
                          : pick({ vi: 'Thanh toán bằng thẻ', en: 'Pay with Card' })}
                        <span className="block text-[9px] font-medium opacity-85">
                          {polarBusy ? '' : pick({ vi: `Qua Polar · ${activeTier.price}${pick(activeTier.period)}`, en: `via Polar · ${activeTier.price}${pick(activeTier.period)}` })}
                        </span>
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="m-0 text-xs leading-relaxed text-[#3C4043]">
                      {pick({ vi: 'Đăng nhập Google trước để gắn thanh toán thẻ với tài khoản của bạn.', en: 'Sign in with Google first so card payment binds to your account.' })}
                    </p>
                    <button
                      type="button"
                      onClick={onSignInGoogle}
                      disabled={authLoading}
                      className="min-h-[44px] px-4 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer"
                    >
                      {pick({ vi: 'Đăng nhập để thanh toán thẻ', en: 'Sign in to pay by card' })}
                    </button>
                  </div>
                )}
                {polarError && (
                  <p role="alert" className="mt-2.5 m-0 text-xs text-[#EA4335] bg-[#EA4335]/[0.06] border border-[#EA4335] px-2.5 py-2 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{polarError}</span>
                  </p>
                )}
              </div>
            )}

            {paymentMethod === 'qr' && (
              <form onSubmit={handleRequestGoogleActivation} className="p-3.5 space-y-2.5">
                <p className="m-0 text-xs text-[var(--ws-muted)] leading-relaxed">
                  {pick({ vi: 'Đã thanh toán qua VietQR, Momo, Polar hoặc chuyển khoản? Gửi mã tham chiếu thanh toán gắn trực tiếp với Google ID của bạn', en: 'Paid via VietQR, Momo, Polar, or bank transfer? Submit your payment reference linked directly to your Google ID' })} (<span className="font-mono-num text-[var(--ws-ink)]">{googleProfile ? googleProfile.email : pick({ vi: 'Cần đăng nhập', en: 'Sign in required' })}</span>). {pick({ vi: 'Sau khi quản trị duyệt, quyền lợi sẽ tự mở trên PWA & Chrome Extension.', en: 'Once approved by Admin, your entitlement unlocks automatically across PWA & Chrome Extension.' })}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={activationProof}
                    onChange={(e) => {
                      setActivationProof(e.target.value);
                      setActivationError('');
                    }}
                    placeholder={pick({ vi: 'Mã chuyển khoản / Số hoá đơn (ví dụ VietQR #VCB88421)…', en: 'Transfer ref / Invoice ID (e.g. VietQR #VCB88421)…' })}
                    aria-label={pick({ vi: 'Mã tham chiếu thanh toán hoặc bằng chứng chuyển khoản', en: 'Payment reference or transfer proof' })}
                    className="sm:col-span-8 min-h-[38px] px-3 text-xs bg-[var(--ws-canvas)] text-[var(--ws-ink)] border border-[var(--ws-border)]"
                  />
                  {googleProfile ? (
                    <button
                      type="submit"
                      className="sm:col-span-4 min-h-[38px] px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      {pick({ vi: 'Gửi yêu cầu kích hoạt', en: 'Request Activation' })}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onSignInGoogle}
                      disabled={authLoading}
                      className="sm:col-span-4 min-h-[38px] px-3 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      {pick({ vi: 'Đăng nhập để gửi yêu cầu', en: 'Sign in to Request' })}
                    </button>
                  )}
                </div>
                {activationError && (
                  <p role="alert" className="m-0 text-xs text-[#EA4335] bg-[#EA4335]/[0.06] border border-[#EA4335] px-2.5 py-2 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{activationError}</span>
                  </p>
                )}
              </form>
            )}
          </div>
        )}
      </section>

      {/* Bottom 2-Column Split: License Activation | Free Pro via Review — both collapsed by default with arrow toggles */}
      <div className="duo-split-grid">
        {/* License Key Activation */}
        <section id="pricing-license" ref={licenseRef} className="bg-[var(--ws-surface)] border border-[var(--ws-border)] self-start">
          <button
            type="button"
            aria-expanded={licenseExpanded}
            aria-controls="pricing-license-panel"
            onClick={() => setLicenseExpanded((v) => !v)}
            className="w-full min-h-[46px] p-3.5 flex items-center justify-between gap-2 bg-[var(--ws-surface)] hover:bg-[#F8F9FA] text-left cursor-pointer"
          >
            <span className="flex items-center gap-2 min-w-0">
              <KeyRound className="w-4 h-4 text-[#4285F4] shrink-0" />
              <span className="text-xs font-bold text-[var(--ws-ink)]">{pick({ vi: 'Kích hoạt bằng khoá bản quyền', en: 'License Key Activation' })}</span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[#4285F4] shrink-0 transition-transform ${licenseExpanded ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          {licenseExpanded && (
            <form id="pricing-license-panel" onSubmit={handleActivateKey} className="p-3.5 space-y-2.5 border-t border-[var(--ws-border)]">
              <div>
                <label htmlFor="pro-email" className="block text-[11px] font-semibold text-[var(--ws-muted)] mb-1">
                  {googleProfile ? pick({ vi: 'Email Google đã xác thực (gắn với Google ID)', en: 'Verified Google Email (bound to Google ID)' }) : pick({ vi: 'Email (tuỳ chọn)', en: 'Email (optional)' })}
                </label>
                <input
                  id="pro-email"
                  type="email"
                  value={emailInput}
                  readOnly={Boolean(googleProfile)}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder={pick({ vi: 'ban@tenmien.com', en: 'you@domain.com' })}
                  className="w-full min-h-[38px] px-3 text-xs bg-[var(--ws-canvas)] text-[var(--ws-ink)] border border-[var(--ws-border)]"
                />
              </div>

              <div>
                <label htmlFor="pro-key" className="block text-[11px] font-semibold text-[var(--ws-muted)] mb-1">
                  {pick({ vi: 'Khoá bản quyền', en: 'License Key' })}
                </label>
                <input
                  id="pro-key"
                  type="text"
                  value={keyInput}
                  onChange={(e) => {
                    setKeyInput(e.target.value);
                    setErrorMessage('');
                  }}
                  placeholder="PRO-2026-XXXX"
                  className="w-full min-h-[38px] px-3 text-xs font-mono-num uppercase bg-[var(--ws-canvas)] text-[var(--ws-ink)] border border-[var(--ws-border)]"
                />
              </div>

              {errorMessage && (
                <p role="alert" className="text-xs text-[#EA4335] bg-[#EA4335]/[0.06] border border-[#EA4335] px-2.5 py-2">
                  {errorMessage}
                </p>
              )}

              <button
                type="submit"
                className="w-full min-h-[40px] bg-[#34A853] hover:bg-[#2B8A44] text-white border border-[#34A853] text-xs font-semibold cursor-pointer"
              >
                {pick({ vi: 'Kích hoạt Pro', en: 'Activate Pro License' })}
              </button>
            </form>
          )}
        </section>

        {/* Get Free Pro via Review */}
        <section id="pricing-review" ref={reviewRef} className="bg-[var(--ws-surface)] border border-[var(--ws-border)] self-start">
          <button
            type="button"
            aria-expanded={reviewExpanded}
            aria-controls="pricing-review-panel"
            onClick={() => setReviewExpanded((v) => !v)}
            className="w-full min-h-[46px] p-3.5 flex items-center justify-between gap-2 bg-[var(--ws-surface)] hover:bg-[#F8F9FA] text-left cursor-pointer"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Star className="w-4 h-4 text-[#FBBC05] shrink-0" />
              <span className="text-xs font-bold text-[var(--ws-ink)]">{pick({ vi: 'Nhận Pro miễn phí qua đánh giá', en: 'Get Free Pro via Review' })}</span>
              <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#FBBC05] text-[#202124] shrink-0">
                PASS
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[#5F6368] shrink-0 transition-transform ${reviewExpanded ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          {reviewExpanded && (
            <form id="pricing-review-panel" onSubmit={handleClaimReviewPass} className="p-3.5 space-y-2.5 border-t border-[var(--ws-border)]">
              <p className="m-0 text-xs text-[var(--ws-muted)] leading-relaxed">
                {pick({ vi: 'Để lại đánh giá trung thực trên Chrome Web Store, Edge Add-ons hoặc Product Hunt, rồi dán link đánh giá hoặc tên hiển thị để mở khoá Review Pass Pro miễn phí trên thiết bị này.', en: 'Leave an honest review on the Chrome Web Store, Edge Add-ons, or Product Hunt, then paste your review link or store handle to unlock a Free Pro Review Pass on this device.' })}
              </p>
              <input
                type="text"
                value={reviewProof}
                onChange={(e) => {
                  setReviewProof(e.target.value);
                  setErrorMessage('');
                }}
                placeholder={pick({ vi: 'URL đánh giá hoặc tên hiển thị…', en: 'Review URL or display handle…' })}
                aria-label={pick({ vi: 'URL đánh giá hoặc tên hiển thị', en: 'Review URL or display handle' })}
                className="w-full min-h-[38px] px-3 text-xs bg-[var(--ws-canvas)] text-[var(--ws-ink)] border border-[var(--ws-border)]"
              />
              <button
                type="submit"
                className="w-full min-h-[40px] bg-[#202124] hover:bg-[#3C4043] text-white border border-[#202124] text-xs font-semibold cursor-pointer"
              >
                {pick({ vi: 'Nhận Review Pass miễn phí', en: 'Claim Free Review Pass' })}
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Transparent Value-Driven Paid Tier Overview — MOVED TO THE VERY BOTTOM & COLLAPSED BY DEFAULT */}
      <section
        id="pricing-overview"
        ref={overviewRef}
        className="bg-[var(--ws-surface)] border border-[var(--ws-border)]"
        aria-label={pick({ vi: 'Bảng giá minh bạch — Miễn phí mãi mãi, Pro & Trọn đời', en: 'Transparent Pricing — Free Forever, Pro & Lifetime' })}
      >
        <div className="h-[3px] w-full bg-[#4285F4]" />
        <button
          type="button"
          aria-expanded={overviewExpanded}
          aria-controls="pricing-overview-panel"
          onClick={() => setOverviewExpanded((v) => !v)}
          className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 bg-[var(--ws-surface)] hover:bg-[#F8F9FA] text-left cursor-pointer"
        >
          <span className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-[14px] sm:text-[15px] font-bold leading-[1.3] text-[var(--ws-ink)]">
              {pick({ vi: 'Bảng giá minh bạch — Miễn phí mãi mãi, Pro & Trọn đời', en: 'Transparent Pricing — Free Forever, Pro & Lifetime' })}
            </span>
            <span className="px-2 py-0.5 bg-[#F8F9FA] border border-[#DADCE0] font-mono-num text-[10px] font-bold text-[#5F6368] shrink-0">
              {pick({ vi: '1 BẢN QUYỀN = 1 THIẾT BỊ / HỒ SƠ', en: '1 LICENSE = 1 DEVICE / PROFILE' })}
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#4285F4] shrink-0 transition-transform ${overviewExpanded ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        {overviewExpanded && (
          <div id="pricing-overview-panel" className="p-4 pt-3 space-y-3 border-t border-[var(--ws-border)]">
            <p className="m-0 text-xs text-[var(--ws-muted)] leading-relaxed">
              {pick({ vi: 'Thư mục 3 ghi chú ngoại tuyến, lệnh Markdown “/” trực tiếp và màn hình đôi iPhone Duo luôn miễn phí mãi mãi. Chỉ nâng cấp khi bạn cần Xem trước tách đôi ở Focus Mode, gói sao lưu mã hoá đa thiết bị, giao diện tuỳ chỉnh hoặc xuất PDF A4 không watermark.', en: 'Core offline 3-note folders, live Markdown slash commands, and iPhone Duo split screens stay free forever. Upgrade only when you want Focus Mode Split Preview, encrypted multi-device backup packs, custom themes, or watermark-free A4 PDF exports.' })}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 border border-[var(--ws-border)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--ws-border)] bg-[var(--ws-canvas)] text-[11px]">
              <div className="p-2.5 space-y-1">
                <div className="font-bold text-[var(--ws-ink)]">{pick({ vi: 'Miễn phí mãi mãi ($0)', en: 'Free Forever ($0)' })}</div>
                <div className="text-[var(--ws-muted)]">
                  {pick({ vi: 'Thư mục cục bộ không giới hạn, trình soạn Markdown “/”, iPhone Duo + Chrome Ext', en: 'Unlimited local folders, `/` Markdown editor, iPhone Duo + Chrome Ext' })}
                </div>
              </div>
              <div className="p-2.5 space-y-1">
                <div className="font-bold text-[#34A853]">{pick({ vi: 'Pro ($4/tháng theo năm)', en: 'Pro ($4/mo yearly)' })}</div>
                <div className="text-[var(--ws-muted)]">
                  {pick({ vi: 'Không quảng cáo, Focus Mode + Xem trước tách đôi, 6 giao diện, gói snapshot AES-256', en: 'Ad-free, Focus Mode + Split Preview, 6 themes, AES-256 snapshot packs' })}
                </div>
              </div>
              <div className="p-2.5 space-y-1">
                <div className="font-bold text-[#202124]">{pick({ vi: 'Trọn đời ($99 một lần)', en: 'Lifetime ($99 once)' })}</div>
                <div className="text-[var(--ws-muted)]">
                  {pick({ vi: 'Mọi quyền lợi Pro mãi mãi + xuất PDF A4 Markdown sạch không watermark', en: 'Everything in Pro forever + clean watermark-free A4 Markdown PDF export' })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ws-ink)]">
                <Lock className="w-3.5 h-3.5 text-[#4285F4]" />
                <span>{pick({ vi: 'Ưu tiên cục bộ · Không bắt buộc tài khoản đám mây', en: 'Local-First Privacy · No mandatory cloud account' })}</span>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-[var(--ws-ink)]">
                <span className="inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5 text-[#34A853]" /> {pick({ vi: 'Không quảng cáo', en: 'Ad-Free' })}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5 text-[#34A853]" /> Focus Mode
                </span>
                <span className="inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5 text-[#34A853]" /> Paid Sync API
                </span>
              </div>
            </div>

            {onOpenDeveloperApi && (
              <div className="border border-[#DADCE0] bg-[#F8F9FA] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  <Terminal className="w-3.5 h-3.5 text-[#4285F4] shrink-0" />
                  <span className="text-[#202124]">
                    {pick({ vi: 'Đã gồm Paid Sync API: gói hằng tháng (10K req/tháng), gói theo năm (50K + ghi/webhook), Trọn đời (150K/tháng) · Gói mở rộng miễn phí từ $9/năm.', en: 'Paid Sync API included: Pro Monthly (10K req/mo), Pro Yearly (50K + write/webhooks), Lifetime (150K/mo) · Free add-on from $9/yr.' })}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenDeveloperApi}
                  className="h-[26px] px-2.5 bg-white border border-[#4285F4] text-[#4285F4] hover:bg-[#4285F4] hover:text-white font-semibold cursor-pointer shrink-0 transition-colors"
                >
                  {pick({ vi: 'Mở cổng API →', en: 'Open API Portal →' })}
                </button>
              </div>
            )}
            <div className="border border-[#DADCE0] bg-white px-3 py-2 text-[11px] text-[#5F6368] leading-relaxed">
              {pick({ vi: 'Cam kết không quảng cáo: Khách & tài khoản Miễn phí thấy tối đa 1 vị trí tài trợ cố định, không gây phiền (không bao giờ trong Focus Mode hay trình soạn ghi chú). Nâng cấp lên Pro / Đa thiết bị / Học sinh-Giáo viên / Trọn đời / Review Pass sẽ gỡ mọi quảng cáo ngay trên PWA & Chrome Extension.', en: 'Ad-Free Guarantee: Guests & Free accounts see at most 1 non-intrusive, fixed-height direct brand sponsorship (never inside Focus Mode or the note editor). Upgrading to Pro, Multi-Device, Student, Lifetime, or Review Pass removes all sponsorships immediately across PWA & Chrome Extension.' })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
