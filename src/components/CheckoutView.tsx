import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  BadgePercent,
  Check,
  Copy,
  CreditCard,
  GraduationCap,
  QrCode,
  Rocket,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { createPolarCheckout, fetchPolarStatus, type PolarStatusResponse } from '../lib/polarClient';
import type { PolarPlanId } from '../lib/polarConfig';
import {
  formatVndFromUsd,
  getDailyLimitWindowState,
  USD_TO_VND_RATE,
  validatePromoRedemption,
  type PromoUserSegment,
} from '../lib/promoCodes';
import { formatPlanTierLabel, getPricingTier, isPricingPlanId, PRICING_TIERS, type BilingualText } from '../lib/pricingCatalog';
import { QR_PAYMENT_ENABLED, buildTransferMemo, buildVietQrPayload } from '../lib/vietQR';
import { ACADEMIC_REJECT_COPY, classifyAcademicEmail, type AcademicRejectCode } from '../lib/academicEligibility';
import { verifyAcademicAccount, type AcademicVerifyResult } from '../lib/academicClient';
import type { PricingPlanId, ProLicense } from '../types/notes';
import type { PlanTier, PromoCodeEntry, PromoRedemptionEntry } from '../types/admin';
import type { GoogleUserProfile } from '../lib/googleAuth';
import type { AccountEntitlementSnapshot } from '../lib/syncEngine';
import type { SupportedLocale } from '../data/seoContent';
import { GoogleSignInButton } from './GoogleSignInButton';
import { trackMonetizationEvent } from '../lib/monetizationTracking';

interface CheckoutViewProps {
  license: ProLicense;
  googleProfile: GoogleUserProfile | null;
  entitlement: AccountEntitlementSnapshot;
  authLoading?: boolean;
  authError?: string | null;
  onSignInGoogle: () => void;
  onSubmitActivationRequest: (payload: {
    pricingPlanId: PricingPlanId;
    planTier: Exclude<PlanTier, 'Free'>;
    amountUsd: number;
    proofNote: string;
  }) => void;
  onRedeemDailyLimitPromo?: (code: string) => {
    ok: boolean;
    messageVi: string;
    messageEn: string;
    accessUntil?: string;
  };
  promoCodes: readonly PromoCodeEntry[];
  promoRedemptions: readonly PromoRedemptionEntry[];
  onGoPricing: () => void;
  onOpenWorkspace: () => void;
  onToast: (message: string) => void;
  /** PRM-153: revalidate the server D1 entitlement; resolves true when Pro. */
  onRefreshRole?: () => Promise<boolean>;
  locale?: SupportedLocale;
}

interface AppliedPromo {
  code: string;
  discountUsd: number;
  coversFully: boolean;
}

/** Default checkout plan: Daily Limit while its flash window is open, else Yearly. */
function getDefaultCheckoutPlan(): PricingPlanId {
  return getDailyLimitWindowState().status === 'open' ? 'daily-limit' : 'yearly';
}

function readPlanFromUrl(): PricingPlanId {
  try {
    const plan = new URLSearchParams(window.location.search).get('plan');
    return isPricingPlanId(plan) ? plan : getDefaultCheckoutPlan();
  } catch {
    return getDefaultCheckoutPlan();
  }
}

/** PRM-248: `?academic_test=1` asks for the one-shot admin test window (server enforces admin + once). */
function readAcademicTestFlag(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('academic_test') === '1';
  } catch {
    return false;
  }
}

function readSuccessFromUrl(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('status') === 'success';
  } catch {
    return false;
  }
}

export const CheckoutView: React.FC<CheckoutViewProps> = ({
  license,
  googleProfile,
  entitlement,
  authLoading = false,
  onSignInGoogle,
  onSubmitActivationRequest,
  onRedeemDailyLimitPromo,
  promoCodes,
  promoRedemptions,
  onGoPricing,
  onOpenWorkspace,
  onToast,
  onRefreshRole,
  locale = 'vi',
}) => {
  const pick = (text: BilingualText) => (text.en);
  const [planId, setPlanId] = useState<PricingPlanId>(() => readPlanFromUrl());
  const [successMode] = useState(() => readSuccessFromUrl());
  const [paymentMethod, setPaymentMethod] = useState<'qr' | 'polar'>(QR_PAYMENT_ENABLED ? 'qr' : 'polar');
  const paymentTouchedRef = useRef(false);
  const [activationConfirmed, setActivationConfirmed] = useState(false);
  const [activationPolling, setActivationPolling] = useState(false);
  const [activationTimedOut, setActivationTimedOut] = useState(false);
  const [activationNonce, setActivationNonce] = useState(0);
  const [polarStatus, setPolarStatus] = useState<PolarStatusResponse | null>(null);
  const [polarBusy, setPolarBusy] = useState(false);
  const [polarError, setPolarError] = useState('');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<AppliedPromo | null>(null);
  const [promoMessage, setPromoMessage] = useState<{ ok: boolean; vi: string; en: string } | null>(null);
  const [activationProof, setActivationProof] = useState('');
  const [activationError, setActivationError] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const tier = getPricingTier(planId);
  const dailyClosed = planId === 'daily-limit' && getDailyLimitWindowState().status === 'closed';
  // PRM-247: Student gate = Worker verdict (Google provider + verified email
  // + strict academic domain + one-account D1 binding). The local classifier
  // only short-circuits obvious non-academic accounts before the round trip.
  const [academic, setAcademic] = useState<AcademicVerifyResult | 'checking' | null>(null);
  const [academicNonce, setAcademicNonce] = useState(0);
  const localAcademic = classifyAcademicEmail(googleProfile?.email);
  // Admin test mode skips the local pre-check so the Worker can decide.
  const [academicTestMode] = useState(() => readAcademicTestFlag());
  const adminTest = academicTestMode && Boolean(googleProfile?.isAdmin);
  const studentRejectCode: AcademicRejectCode | null = planId !== 'student' || !googleProfile
    ? null
    : !localAcademic.ok && !adminTest
      ? localAcademic.code
      : academic && academic !== 'checking' && academic.status === 'rejected'
        ? academic.code
        : null;
  const studentBlocked = studentRejectCode !== null;
  const studentPending = planId === 'student' && Boolean(googleProfile) && !studentBlocked
    && !(academic && academic !== 'checking' && academic.status === 'verified');
  const discountUsd = appliedPromo ? Math.min(appliedPromo.discountUsd, tier.amountUsd) : 0;
  const totalUsd = Math.max(0, Math.round((tier.amountUsd - discountUsd) * 100) / 100);
  const totalVnd = Math.round(totalUsd * USD_TO_VND_RATE);
  const transferMemo = buildTransferMemo(planId, googleProfile?.sub);
  const vietqrConfig = polarStatus?.vietqr;

  const promoSegment: PromoUserSegment | null = useMemo(() => {
    if (!googleProfile) return null;
    const label = license.plan || '';
    if (label.toLowerCase().includes('student') || label.toLowerCase().includes('học sinh')) return 'student';
    if (entitlement.planTier === 'Lifetime') return 'lifetime';
    if (entitlement.planTier === 'Pro Yearly') return 'pro_yearly';
    if (entitlement.planTier === 'Pro Monthly') return 'pro_monthly';
    return 'free';
  }, [googleProfile, license.plan, entitlement.planTier]);

  useEffect(() => {
    let alive = true;
    void fetchPolarStatus().then((status) => {
      if (alive) setPolarStatus(status);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (planId !== 'student' || !googleProfile?.sub || (!localAcademic.ok && !adminTest)) {
      setAcademic(null);
      return;
    }
    let alive = true;
    setAcademic('checking');
    void verifyAcademicAccount(locale === 'vi' ? 'vi' : 'en', { adminTest }).then((result) => {
      if (alive) setAcademic(result);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId, googleProfile?.sub, googleProfile?.email, academicNonce, adminTest]);

  // PRM-153: default to the Polar tab when Polar is live and VietQR has no
  // configured receiver — only until the user picks a tab themselves.
  useEffect(() => {
    if (!QR_PAYMENT_ENABLED || !polarStatus || paymentTouchedRef.current) return;
    if (polarStatus.enabled && !polarStatus.vietqr?.configured) setPaymentMethod('polar');
  }, [polarStatus]);

  // PRM-153: after returning from Polar (?status=success), poll the server
  // entitlement every 2s (max 15 tries / 30s) until Pro activates.
  useEffect(() => {
    if (!successMode) return;
    let cancelled = false;
    let attempts = 0;
    setActivationPolling(true);
    setActivationTimedOut(false);
    const tick = async () => {
      attempts += 1;
      const ok = onRefreshRole ? await onRefreshRole() : false;
      if (cancelled) return;
      if (ok) {
        setActivationConfirmed(true);
        setActivationPolling(false);
        window.clearInterval(timer);
        return;
      }
      if (attempts >= 15) {
        setActivationPolling(false);
        setActivationTimedOut(true);
        window.clearInterval(timer);
      }
    };
    const timer = window.setInterval(() => { void tick(); }, 2000);
    void tick();
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [successMode, activationNonce, onRefreshRole]);

  useEffect(() => {
    setQrDataUrl(null);
    if (!vietqrConfig?.configured || totalVnd <= 0) return;
    const payload = buildVietQrPayload({
      bankBin: vietqrConfig.bankBin,
      accountNumber: vietqrConfig.accountNumber,
      accountName: vietqrConfig.accountName,
      amountVnd: totalVnd,
      memo: transferMemo,
    });
    if (!payload) return;
    let alive = true;
    void QRCode.toDataURL(payload, { width: 232, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (alive) setQrDataUrl(url);
      })
      .catch(() => {
        if (alive) setQrDataUrl(null);
      });
    return () => {
      alive = false;
    };
  }, [vietqrConfig?.configured, vietqrConfig?.bankBin, vietqrConfig?.accountNumber, vietqrConfig?.accountName, totalVnd, transferMemo]);

  const selectPlan = (next: PricingPlanId) => {
    setPlanId(next);
    setPolarError('');
    setActivationError('');
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('plan', next);
      url.searchParams.delete('status');
      window.history.replaceState({}, '', `${url.pathname}?${url.searchParams.toString()}`);
    } catch {
      // Ignore malformed URL state
    }
    // Keep the applied promo: re-validate it against the new plan price.
    if (appliedPromo) {
      const result = validatePromoRedemption({
        codeInput: appliedPromo.code,
        codes: promoCodes,
        redemptions: promoRedemptions,
        sub: googleProfile?.sub ?? null,
        segment: promoSegment,
        planPriceUsd: getPricingTier(next).amountUsd,
        requireDailyWindow: next !== 'daily-limit',
      });
      if (result.ok) {
        setAppliedPromo({ code: appliedPromo.code, discountUsd: result.discountUsd, coversFully: result.coversFully });
      } else {
        setAppliedPromo(null);
        setPromoMessage({ ok: false, vi: result.reasonVi, en: result.reasonEn });
      }
    }
  };

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    setPromoMessage(null);
    if (!googleProfile?.sub) {
      setPromoMessage({
        ok: false,
        vi: 'Đăng nhập Google SSO trước rồi mới áp được mã promo — mã luôn gắn với tài khoản đã xác thực.',
        en: 'Sign in with Google SSO first — promo codes always bind to your verified account.',
      });
      return;
    }
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    const result = validatePromoRedemption({
      codeInput: code,
      codes: promoCodes,
      redemptions: promoRedemptions,
      sub: googleProfile.sub,
      segment: promoSegment,
      planPriceUsd: tier.amountUsd,
      requireDailyWindow: planId !== 'daily-limit',
    });
    if (!result.ok) {
      setAppliedPromo(null);
      setPromoMessage({ ok: false, vi: result.reasonVi, en: result.reasonEn });
      return;
    }
    setAppliedPromo({ code, discountUsd: result.discountUsd, coversFully: result.coversFully });
    setPromoMessage({
      ok: true,
      vi: `Đã áp mã ${code}: giảm $${result.discountUsd.toFixed(2)}${result.coversFully ? ' — bao phủ toàn bộ, không cần thanh toán thêm' : ''}.`,
      en: `Code ${code} applied: -$${result.discountUsd.toFixed(2)}${result.coversFully ? ' — covers the full price, nothing more to pay' : ''}.`,
    });
  };

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onToast(pick({ vi: `Đã sao chép ${label}.`, en: `Copied ${label}.` }));
    } catch {
      onToast(`${label}: ${value}`);
    }
  };

  const handleSubmitQrActivation = (e: React.FormEvent) => {
    e.preventDefault();
    setActivationError('');
    if (!googleProfile) {
      setActivationError(pick({ vi: 'Hãy đăng nhập Google trước để kích hoạt gắn với Google ID của bạn.', en: 'Sign in with Google first so activation binds to your Google ID.' }));
      return;
    }
    if (studentRejectCode) {
      setActivationError(pick(ACADEMIC_REJECT_COPY[studentRejectCode].body));
      return;
    }
    if (studentPending) {
      setActivationError(pick({ vi: 'Đang xác minh email học thuật — chờ giây lát rồi thử lại.', en: 'Verifying your academic email — wait a moment and try again.' }));
      return;
    }
    if (totalUsd > 0) {
      const proof = activationProof.trim();
      if (proof.length < 4) {
        setActivationError(pick({ vi: 'Nhập mã tham chiếu thanh toán, ghi chú chuyển khoản hoặc số hoá đơn.', en: 'Enter your payment reference, transfer note, or invoice ID.' }));
        return;
      }
      trackMonetizationEvent('checkout_start', { planId, provider: 'vietqr', meta: { amount_usd: totalUsd } });
      onSubmitActivationRequest({
        pricingPlanId: planId,
        planTier: tier.mappedAdminTier,
        amountUsd: totalUsd,
        proofNote: `${pick(tier.name)} (${tier.price}${pick(tier.period)}) · VietQR memo ${transferMemo} · ${proof}${appliedPromo ? ` · PROMO ${appliedPromo.code}` : ''}`,
      });
      setActivationProof('');
      return;
    }
    // Fully covered by promo: Daily Limit redeems instantly; other plans go to the approval queue at $0.
    if (planId === 'daily-limit' && onRedeemDailyLimitPromo && appliedPromo) {
      const result = onRedeemDailyLimitPromo(appliedPromo.code);
      setPromoMessage({ ok: result.ok, vi: result.messageVi, en: result.messageEn });
      return;
    }
    trackMonetizationEvent('checkout_start', { planId, provider: 'vietqr', meta: { amount_usd: 0 } });
    onSubmitActivationRequest({
      pricingPlanId: planId,
      planTier: tier.mappedAdminTier,
      amountUsd: 0,
      proofNote: `${pick(tier.name)} · PROMO ${appliedPromo?.code ?? ''} (100% cover)`,
    });
  };

  const handlePolarPay = () => {
    if (studentBlocked || studentPending) return;
    trackMonetizationEvent('checkout_start', { planId, provider: 'polar', meta: { amount_usd: totalUsd } });
    setPolarBusy(true);
    setPolarError('');
    createPolarCheckout(planId as PolarPlanId)
      .then(({ url }) => {
        window.location.assign(url);
      })
      .catch((err: unknown) => {
        setPolarBusy(false);
        if (planId === 'student') setAcademicNonce((n) => n + 1);
        setPolarError(err instanceof Error ? err.message : pick({ vi: 'Không tạo được phiên thanh toán.', en: 'Could not create the checkout session.' }));
      });
  };

  const unlockItems: BilingualText[] = [
    { vi: 'Focus Mode + Split Preview', en: 'Focus Mode + Split Preview' },
    { vi: '6 giao diện không gian làm việc', en: 'All 6 workspace themes' },
    { vi: 'Snapshot mã hoá AES-256', en: 'AES-256 encrypted snapshots' },
    { vi: 'Gỡ toàn bộ quảng cáo tài trợ', en: 'All sponsorship ads removed' },
    planId === 'monthly' || planId === 'daily-limit'
      ? { vi: 'Paid Sync API 10K req/tháng', en: 'Paid Sync API 10K req/mo' }
      : planId === 'lifetime'
        ? { vi: 'Paid Sync API 150K req/tháng · đầy đủ', en: 'Paid Sync API 150K req/mo · full' }
        : { vi: 'Paid Sync API 50K req/tháng · đọc+ghi+webhook', en: 'Paid Sync API 50K req/mo · read+write+webhooks' },
    ...(planId === 'lifetime'
      ? [{ vi: 'Xuất PDF A4 sạch — không watermark', en: 'Clean A4 PDF — no watermark' } as BilingualText]
      : []),
  ];

  if (successMode) {
    const activated = activationConfirmed || (entitlement.planTier !== 'Free' && entitlement.status === 'active');
    return (
      <div className="space-y-4">
        <section className="bg-[var(--ws-surface)] border border-[#202124]">
          <div className="h-[3px] w-full" style={{ backgroundColor: activated ? '#34A853' : '#FBBC05' }} />
          <div className="p-5 space-y-3">
            <h1 className="m-0 flex items-center gap-2 text-base font-bold text-[var(--ws-ink)]">
              <ShieldCheck className="w-5 h-5" style={{ color: activated ? '#34A853' : '#B06000' }} />
              {activated
                ? pick({ vi: 'Thanh toán thành công — quyền lợi đã kích hoạt!', en: 'Payment successful — your entitlement is active!' })
                : pick({ vi: 'Đã tiếp nhận thanh toán — đang chờ kích hoạt…', en: 'Payment received — activation in progress…' })}
            </h1>
            <p className="m-0 text-xs leading-relaxed text-[var(--ws-muted)] min-h-[36px]">
              {activated
                ? pick({
                    vi: `Gói ${formatPlanTierLabel(entitlement.planTier, locale)} đã gắn với ${googleProfile?.email ?? 'tài khoản Google của bạn'} và đồng bộ trên PWA + Chrome Extension.`,
                    en: `The ${formatPlanTierLabel(entitlement.planTier, locale)} plan is bound to ${googleProfile?.email ?? 'your Google account'} and synced across the PWA + Chrome Extension.`,
                  })
                : activationTimedOut
                  ? pick({
                      vi: 'Webhook kích hoạt đang trễ hơn thường lệ. Bấm “Kiểm tra lại ngay” để thử lại, hoặc mở workspace sau ít phút — quyền Pro sẽ tự xuất hiện khi webhook về.',
                      en: 'The activation webhook is slower than usual. Tap “Check again now” to retry, or open your workspace in a few minutes — Pro will appear automatically once the webhook lands.',
                    })
                  : pick({
                      vi: 'Polar đã xác nhận giao dịch; webhook đang cấp quyền trong D1. Trang này tự cập nhật khi quyền lợi sẵn sàng — nếu chờ lâu, hãy tải lại trang hoặc mở lại workspace.',
                      en: 'Polar confirmed your payment and the webhook is granting entitlement in D1. This page updates automatically once ready — if it takes a while, reload or reopen your workspace.',
                    })}
            </p>
            <div className="border border-[#DADCE0] bg-[#F8F9FA] px-3 py-2.5 font-mono-num tabular-nums text-[11px] text-[var(--ws-ink)] flex flex-wrap gap-x-4 gap-y-1">
              <span>{pick({ vi: 'GÓI ĐÃ CHỌN:', en: 'SELECTED PLAN:' })} {pick(tier.name)} · ${tier.amountUsd}</span>
              <span>{pick({ vi: 'TRẠNG THÁI:', en: 'STATUS:' })} {entitlement.status.toUpperCase()}</span>
              {entitlement.latestOrder && <span>{pick({ vi: 'ĐƠN:', en: 'ORDER:' })} {entitlement.latestOrder.orderCode}</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onOpenWorkspace} className="min-h-[44px] px-4 inline-flex items-center gap-1.5 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold cursor-pointer">
                <Rocket className="w-4 h-4" />
                {pick({ vi: 'Mở workspace PinNote ngay →', en: 'Launch PinNote workspace →' })}
              </button>
              <button
                type="button"
                disabled={activationPolling}
                onClick={() => { setActivationConfirmed(false); setActivationNonce((n) => n + 1); }}
                className="min-h-[44px] px-4 bg-white hover:bg-[#F8F9FA] text-[var(--ws-ink)] border border-[#DADCE0] text-xs font-bold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {activationPolling
                  ? pick({ vi: 'Đang kiểm tra kích hoạt…', en: 'Checking activation…' })
                  : pick({ vi: 'Kiểm tra lại ngay', en: 'Check again now' })}
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onGoPricing}
          className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#4285F4] hover:text-[#3367D6] cursor-pointer bg-transparent border-0 p-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {pick({ vi: 'Quay lại bảng giá', en: 'Back to pricing' })}
        </button>
        <span className="font-mono-num text-[10px] font-bold text-[var(--ws-muted)]">/checkout?plan={planId}</span>
      </div>

      <div className="duo-split-grid items-start">
        {/* LEFT — order summary, plan switcher, SSO identity, promo, breakdown */}
        <section className="bg-[var(--ws-surface)] border border-[#202124] divide-y divide-[#DADCE0]">
          <div className="h-[3px] w-full bg-[#4285F4]" />
          <div className="p-3.5 space-y-2">
            <h1 className="m-0 text-sm font-bold text-[var(--ws-ink)]">
              {pick({ vi: 'Thanh toán PinNote', en: 'PinNote checkout' })}
            </h1>
            <p className="m-0 text-[11px] leading-relaxed text-[var(--ws-muted)]">
              {pick({
                vi: 'Quyền lợi gắn trực tiếp với tài khoản Google của bạn — thanh toán xong là mở khoá trên PWA + Chrome Extension.',
                en: 'Entitlement binds directly to your Google account — once paid it unlocks across the PWA + Chrome Extension.',
              })}
            </p>
          </div>

          {/* Google SSO identity card */}
          <div className="p-3.5 space-y-2">
            {googleProfile ? (
              <>
              <div className="flex items-center gap-2.5 min-w-0">
                {googleProfile.picture ? (
                  <img src={googleProfile.picture} alt="" width={36} height={36} className="w-9 h-9 border border-[#DADCE0] shrink-0" referrerPolicy="no-referrer" />
                ) : (
                  <span className="w-9 h-9 flex items-center justify-center bg-[#4285F4] text-white text-xs font-bold shrink-0">PN</span>
                )}
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ws-ink)] truncate">
                    <UserCheck className="w-3.5 h-3.5 text-[#4285F4] shrink-0" />
                    <span className="truncate">{googleProfile.name} · {googleProfile.email}</span>
                  </div>
                  <div className="font-mono-num tabular-nums text-[10px] text-[var(--ws-muted)] truncate">
                    SUB: {googleProfile.sub} · {pick({ vi: 'BẢN QUYỀN GẮN VĨNH VIỄN VỚI TÀI KHOẢN NÀY', en: 'LICENSE BINDS PERMANENTLY TO THIS ACCOUNT' })}
                  </div>
                </div>
                <span
                  className="px-1.5 py-0.5 font-mono-num text-[9px] font-bold shrink-0"
                  style={{
                    backgroundColor: entitlement.planTier !== 'Free' ? '#34A853' : '#E6F4EA',
                    color: entitlement.planTier !== 'Free' ? '#FFFFFF' : '#137333',
                  }}
                >
                  {formatPlanTierLabel(entitlement.planTier, locale).toUpperCase()}
                </span>
              </div>
              {googleProfile.isAdmin && (
                <p
                  className="m-0 flex min-h-[28px] items-center gap-1.5 border border-[#137333] bg-[#E6F4EA] px-2 py-1 text-[11px] font-bold text-[#137333]"
                  style={{ borderRadius: 0, boxShadow: 'none' }}
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {pick({ vi: 'Tài khoản admin — quyền lợi Lifetime/admin đã kích hoạt, không cần thanh toán.', en: 'Admin account — Lifetime/admin entitlement is active; no payment needed.' })}
                </p>
              )}
              </>
            ) : (
              <div className="space-y-2">
                <p className="m-0 text-xs leading-relaxed text-[var(--ws-ink)]">
                  {pick({
                    vi: 'Đăng nhập Google SSO để bản quyền gắn với tài khoản của bạn — sau khi đăng nhập bạn vẫn ở lại trang thanh toán này với gói đã chọn.',
                    en: 'Sign in with Google SSO so your license binds to your account — you stay on this checkout page with your selected plan.',
                  })}
                </p>
                <GoogleSignInButton
                  onClick={onSignInGoogle}
                  loading={authLoading}
                  label={pick({ vi: 'Đăng nhập với Google', en: 'Sign in with Google' })}
                />
              </div>
            )}
          </div>

          {/* Live plan switcher */}
          <div className="p-3.5 space-y-2">
            <h2 className="m-0 text-xs font-bold text-[var(--ws-ink)]">
              {pick({ vi: 'Đổi gói', en: 'Switch plan' })}
            </h2>
            <div role="group" aria-label={pick({ vi: 'Chọn gói thanh toán', en: 'Choose plan to pay for' })} className="grid grid-cols-2 border border-[#DADCE0] divide-x divide-y divide-[#DADCE0]">
              {PRICING_TIERS.map((t) => {
                const closed = t.id === 'daily-limit' && getDailyLimitWindowState().status === 'closed';
                const active = t.id === planId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={closed}
                    aria-pressed={active}
                    onClick={() => selectPlan(t.id)}
                    className={`min-h-[44px] px-2 text-left cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${active ? 'bg-[#4285F4] text-white' : 'bg-white text-[#202124] hover:bg-[#F8F9FA]'}`}
                  >
                    <span className="block text-[11px] font-bold leading-tight">{pick(t.name)}</span>
                    <span className={`block font-mono-num tabular-nums text-[10px] ${active ? 'text-white/85' : 'text-[#5F6368]'}`}>
                      {t.price}{pick(t.period)}
                    </span>
                  </button>
                );
              })}
            </div>
            {dailyClosed && (
              <p role="status" className="m-0 text-[11px] text-[#B06000]">
                {pick({ vi: 'Cửa sổ flash $1 đã đóng — hãy chọn gói khác.', en: 'The $1 Daily Limit flash window has closed — pick another plan.' })}
              </p>
            )}
            {planId === 'student' && (
              <AcademicStatusCard
                signedIn={Boolean(googleProfile)}
                email={googleProfile?.email ?? ''}
                academic={academic}
                rejectCode={studentRejectCode}
                pick={pick}
                onRetry={() => setAcademicNonce((n) => n + 1)}
              />
            )}
          </div>

          {/* Promo code box */}
          <form onSubmit={handleApplyPromo} className="p-3.5 space-y-2">
            <h2 className="m-0 flex items-center gap-1.5 text-xs font-bold text-[var(--ws-ink)]">
              <BadgePercent className="w-4 h-4 text-[#B06000]" />
              {pick({ vi: 'Mã promo / ưu đãi', en: 'Promo / discount code' })}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={promoInput}
                onChange={(e) => {
                  setPromoInput(e.target.value.toUpperCase());
                  setPromoMessage(null);
                }}
                placeholder={pick({ vi: 'Nhập mã (ví dụ DAILY100-XXXXXXXX)', en: 'Enter code (e.g. DAILY100-XXXXXXXX)' })}
                aria-label={pick({ vi: 'Mã promo', en: 'Promo code' })}
                className="sm:col-span-8 min-h-[44px] px-3 font-mono-num tabular-nums text-xs uppercase bg-[var(--ws-canvas)] text-[var(--ws-ink)] border border-[var(--ws-border)]"
              />
              <button type="submit" disabled={!promoInput.trim()} className="sm:col-span-4 min-h-[44px] px-3 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed">
                {pick({ vi: 'Áp dụng', en: 'Apply' })}
              </button>
            </div>
            {appliedPromo && (
              <p role="status" className="m-0 text-[11px] font-mono-num tabular-nums text-[#137333]">
                {appliedPromo.code} · -${appliedPromo.discountUsd.toFixed(2)}
                <button type="button" onClick={() => { setAppliedPromo(null); setPromoInput(''); setPromoMessage(null); }} className="ml-2 underline cursor-pointer bg-transparent border-0 p-0 text-[11px] text-[#C5221F]">
                  {pick({ vi: 'Gỡ mã', en: 'Remove' })}
                </button>
              </p>
            )}
            {promoMessage && (
              <p role={promoMessage.ok ? 'status' : 'alert'} className={`m-0 text-[11px] px-2.5 py-2 border ${promoMessage.ok ? 'text-[#137333] bg-[#E6F4EA] border-[#137333]' : 'text-[#C5221F] bg-[#FCE8E6] border-[#EA4335]'}`}>
                {promoMessage.en}
              </p>
            )}
          </form>

          {/* Transparent breakdown */}
          <div className="p-3.5 space-y-2">
            <h2 className="m-0 text-xs font-bold text-[var(--ws-ink)]">
              {pick({ vi: 'Chi tiết giá', en: 'Price breakdown' })}
            </h2>
            <dl className="m-0 font-mono-num tabular-nums text-[11px] text-[var(--ws-ink)] space-y-1">
              <div className="flex justify-between gap-2"><dt>{pick({ vi: 'Tạm tính', en: 'Subtotal' })}</dt><dd className="m-0">${tier.amountUsd.toFixed(2)}</dd></div>
              {discountUsd > 0 && (
                <div className="flex justify-between gap-2 text-[#137333]"><dt>{pick({ vi: 'Giảm giá', en: 'Discount' })}</dt><dd className="m-0">-${discountUsd.toFixed(2)}</dd></div>
              )}
              <div className="flex justify-between gap-2 text-[var(--ws-muted)]"><dt>{pick({ vi: 'Thuế / Phí nền tảng', en: 'Tax / Platform fee' })}</dt><dd className="m-0">{pick({ vi: 'Đã bao gồm', en: 'Included' })}</dd></div>
              <div className="flex justify-between gap-2 border-t border-[#DADCE0] pt-1.5 text-xs font-bold"><dt>{pick({ vi: 'Tổng cộng', en: 'Total' })}</dt><dd className="m-0">${totalUsd.toFixed(2)} USD</dd></div>
              {QR_PAYMENT_ENABLED && (
                <div className="flex justify-between gap-2 text-[var(--ws-muted)]"><dt>{pick({ vi: 'Quy đổi VietQR', en: 'VietQR equivalent' })}</dt><dd className="m-0">{formatVndFromUsd(totalUsd)}</dd></div>
              )}
            </dl>
            <div className="border border-[#DADCE0] bg-[#F8F9FA] px-3 py-2.5 space-y-1">
              <div className="text-[11px] font-bold text-[var(--ws-ink)]">{pick({ vi: 'Mở khoá ngay sau thanh toán:', en: 'Unlocks immediately after payment:' })}</div>
              {/* PRM-179: same per-plan hook as the Pricing cards (single source in pricingCatalog). */}
              <p className="m-0 text-[11px] font-semibold leading-snug text-[var(--ws-ink)]">{pick(tier.hook)}</p>
              <ul className="m-0 space-y-1 pl-0 list-none text-[11px] leading-snug text-[var(--ws-ink)]">
                {unlockItems.map((item) => (
                  <li key={item.en} className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 mt-px shrink-0 text-[#34A853]" />
                    <span>{pick(item)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* RIGHT — hybrid payment terminal */}
        <section className="bg-[var(--ws-surface)] border border-[var(--ws-border)] border-l-[3px] border-l-[#4285F4] divide-y divide-[var(--ws-border)]">
          <div className="p-3.5">
            <h2 className="m-0 text-xs font-bold text-[var(--ws-ink)]">
              {pick({ vi: 'Phương thức thanh toán', en: 'Payment method' })}
            </h2>
          </div>
          {/* PRM-238: QR hidden → one fixed 48px Polar channel row (same height as the old tab strip, CLS = 0). */}
          {!QR_PAYMENT_ENABLED && (
            <div className="h-[48px] px-3 flex items-center justify-center gap-1.5 bg-[#137333] text-white text-xs font-bold">
              <CreditCard className="w-4 h-4 shrink-0" />
              <span className="truncate">{pick({ vi: 'Thẻ quốc tế / Apple Pay / Google Pay · Polar', en: 'Card / Apple Pay / Google Pay · Polar' })}</span>
            </div>
          )}
          {QR_PAYMENT_ENABLED && (
          <div role="group" aria-label={pick({ vi: 'Chọn kênh thanh toán', en: 'Choose payment channel' })} className="flex border-b border-[#DADCE0] divide-x divide-[#DADCE0]">
            <button
              type="button"
              aria-pressed={paymentMethod === 'qr'}
              onClick={() => { paymentTouchedRef.current = true; setPaymentMethod('qr'); }}
              className={`flex-1 min-h-[48px] px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${paymentMethod === 'qr' ? 'bg-[#202124] text-white' : 'bg-white text-[#5F6368]'}`}
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span>{pick({ vi: 'QR / VietQR', en: 'QR / VietQR' })}</span>
            </button>
            <button
              type="button"
              aria-pressed={paymentMethod === 'polar'}
              onClick={() => { paymentTouchedRef.current = true; setPaymentMethod('polar'); }}
              className={`flex-1 min-h-[48px] px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${paymentMethod === 'polar' ? 'bg-[#137333] text-white' : 'bg-white text-[#137333]'}`}
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              <span>{pick({ vi: 'Thẻ quốc tế · Polar', en: 'Card / Apple Pay / Google Pay' })}</span>
            </button>
          </div>
          )}

          {QR_PAYMENT_ENABLED && paymentMethod === 'qr' && (
            <div className="p-3.5 space-y-3 min-h-[320px]">
              {totalUsd <= 0 ? (
                <form onSubmit={handleSubmitQrActivation} className="space-y-2.5">
                  <p className="m-0 text-xs leading-relaxed text-[#137333] border border-[#137333] bg-[#E6F4EA] px-3 py-2.5" role="status">
                    {pick({
                      vi: 'Mã promo bao phủ toàn bộ gói — không cần chuyển khoản. Bấm nút dưới để mở khoá ngay.',
                      en: 'Your promo covers the whole plan — no transfer needed. Use the button below to unlock now.',
                    })}
                  </p>
                  <button type="submit" className="w-full min-h-[48px] px-4 bg-[#34A853] hover:bg-[#2B8A44] text-white text-xs font-bold cursor-pointer">
                    {googleProfile
                      ? pick({ vi: 'Mở khoá bằng mã promo →', en: 'Unlock with promo code →' })
                      : pick({ vi: 'Đăng nhập Google để mở khoá', en: 'Sign in with Google to unlock' })}
                  </button>
                  {!googleProfile && (
                    <button type="button" onClick={onSignInGoogle} disabled={authLoading} className="w-full min-h-[44px] px-4 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer">
                      {pick({ vi: 'Đăng nhập với Google', en: 'Sign in with Google' })}
                    </button>
                  )}
                </form>
              ) : vietqrConfig?.configured ? (
                <>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="border border-[#DADCE0] bg-white p-2 shrink-0 mx-auto sm:mx-0 w-[248px] h-[248px] flex items-center justify-center">
                      {qrDataUrl ? (
                        <img src={qrDataUrl} alt={pick({ vi: 'Mã VietQR thanh toán', en: 'VietQR payment code' })} width={232} height={232} className="w-[232px] h-[232px]" />
                      ) : (
                        <span className="font-mono-num text-[10px] text-[#5F6368] px-3 text-center">
                          {pick({ vi: 'Đang tạo mã QR…', en: 'Generating QR code…' })}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5 min-w-0 flex-1 text-[11px]">
                      <CopyRow label={pick({ vi: 'Ngân hàng (BIN)', en: 'Bank (BIN)' })} value={vietqrConfig.bankBin} onCopy={copyText} locale={locale} />
                      <CopyRow label={pick({ vi: 'Số tài khoản', en: 'Account number' })} value={vietqrConfig.accountNumber} onCopy={copyText} locale={locale} />
                      {vietqrConfig.accountName && <CopyRow label={pick({ vi: 'Chủ tài khoản', en: 'Account holder' })} value={vietqrConfig.accountName} onCopy={copyText} locale={locale} />}
                      <CopyRow label={pick({ vi: 'Số tiền', en: 'Amount' })} value={String(totalVnd)} onCopy={copyText} locale={locale} />
                      <CopyRow label={pick({ vi: 'Nội dung chuyển khoản', en: 'Transfer memo' })} value={transferMemo} onCopy={copyText} locale={locale} mono />
                      <p className="m-0 pt-1 leading-relaxed text-[var(--ws-muted)]">
                        {pick({
                          vi: 'Quét mã hoặc chuyển đúng số tiền + nội dung ghi chú ở trên. Sai memo có thể làm chậm duyệt — hãy giữ nguyên mẫu SHDAY.',
                          en: 'Scan the code or transfer the exact amount with the memo above. A wrong memo can slow approval — keep the SHDAY pattern intact.',
                        })}
                      </p>
                    </div>
                  </div>
                  <form onSubmit={handleSubmitQrActivation} className="space-y-2 border-t border-[#DADCE0] pt-3">
                    <label htmlFor="checkout-qr-proof" className="block text-[11px] font-bold text-[var(--ws-ink)]">
                      {pick({ vi: 'Đã chuyển khoản? Gửi mã tham chiếu để kích hoạt nhanh:', en: 'Already transferred? Submit your reference for fast activation:' })}
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        id="checkout-qr-proof"
                        type="text"
                        value={activationProof}
                        onChange={(e) => { setActivationProof(e.target.value); setActivationError(''); }}
                        placeholder={pick({ vi: 'Mã chuyển khoản / Số hoá đơn…', en: 'Transfer ref / Invoice ID…' })}
                        aria-label={pick({ vi: 'Mã tham chiếu thanh toán VietQR', en: 'VietQR payment reference' })}
                        className="sm:col-span-8 min-h-[44px] px-3 text-xs bg-[var(--ws-canvas)] text-[var(--ws-ink)] border border-[var(--ws-border)]"
                      />
                      <button type="submit" className="sm:col-span-4 min-h-[44px] px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold cursor-pointer whitespace-nowrap">
                        {googleProfile
                          ? pick({ vi: 'Xác nhận đã chuyển khoản', en: 'Submit Payment Reference' })
                          : pick({ vi: 'Đăng nhập để gửi yêu cầu', en: 'Sign in to submit' })}
                      </button>
                    </div>
                    {!googleProfile && <p className="m-0 text-[11px] text-[var(--ws-muted)]">{pick({ vi: 'Đăng nhập Google để gửi yêu cầu kích hoạt gắn với Google ID.', en: 'Sign in with Google to bind the activation request to your Google ID.' })}</p>}
                  </form>
                </>
              ) : (
                <form onSubmit={handleSubmitQrActivation} className="space-y-2.5">
                  <div className="border border-[#DADCE0] bg-[#F8F9FA] px-3 py-2.5 space-y-1.5" role="status">
                    <div className="text-xs font-bold text-[var(--ws-ink)]">
                      {pick({ vi: 'Chuyển khoản thủ công theo nội dung ghi chú', en: 'Manual transfer with the memo below' })}
                    </div>
                    <p className="m-0 text-[11px] leading-relaxed text-[var(--ws-muted)]">
                      {pick({
                        vi: 'Chưa cấu hình tài khoản nhận VietQR tự động trên máy chủ — bạn vẫn chuyển khoản theo số tiền và ghi chú bên dưới, rồi gửi mã tham chiếu để admin duyệt như luồng cũ.',
                        en: 'No automatic VietQR receiver is configured on the server yet — you can still transfer the amount and memo below, then submit your reference for admin approval as before.',
                      })}
                    </p>
                    <CopyRow label={pick({ vi: 'Số tiền (VND)', en: 'Amount (VND)' })} value={String(totalVnd)} onCopy={copyText} locale={locale} />
                    <CopyRow label={pick({ vi: 'Nội dung chuyển khoản', en: 'Transfer memo' })} value={transferMemo} onCopy={copyText} locale={locale} mono />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={activationProof}
                      onChange={(e) => { setActivationProof(e.target.value); setActivationError(''); }}
                      placeholder={pick({ vi: 'Mã chuyển khoản / Số hoá đơn…', en: 'Transfer ref / Invoice ID…' })}
                      aria-label={pick({ vi: 'Mã tham chiếu thanh toán', en: 'Payment reference' })}
                      className="sm:col-span-8 min-h-[44px] px-3 text-xs bg-[var(--ws-canvas)] text-[var(--ws-ink)] border border-[var(--ws-border)]"
                    />
                    <button type="submit" className="sm:col-span-4 min-h-[44px] px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold cursor-pointer whitespace-nowrap">
                      {pick({ vi: 'Xác nhận đã chuyển khoản', en: 'Submit Payment Reference' })}
                    </button>
                  </div>
                </form>
              )}
              {activationError && (
                <p role="alert" className="m-0 text-xs text-[#EA4335] bg-[#EA4335]/[0.06] border border-[#EA4335] px-2.5 py-2 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{activationError}</span>
                </p>
              )}
            </div>
          )}

          {paymentMethod === 'polar' && (
            <div className="p-3.5 space-y-3 min-h-[320px]">
              {!QR_PAYMENT_ENABLED && totalUsd <= 0 && !dailyClosed && !studentBlocked ? (
                <form onSubmit={handleSubmitQrActivation} className="space-y-2.5">
                  <p className="m-0 text-xs leading-relaxed text-[#137333] border border-[#137333] bg-[#E6F4EA] px-3 py-2.5" role="status">
                    {pick({
                      vi: 'Mã promo bao phủ toàn bộ gói — không cần thanh toán. Bấm nút dưới để mở khoá ngay.',
                      en: 'Your promo covers the whole plan — no payment needed. Use the button below to unlock now.',
                    })}
                  </p>
                  {googleProfile ? (
                    <button type="submit" className="w-full min-h-[48px] px-4 bg-[#34A853] hover:bg-[#2B8A44] text-white text-xs font-bold cursor-pointer">
                      {pick({ vi: 'Mở khoá bằng mã promo →', en: 'Unlock with promo code →' })}
                    </button>
                  ) : (
                    <GoogleSignInButton onClick={onSignInGoogle} loading={authLoading} label={pick({ vi: 'Đăng nhập Google để mở khoá', en: 'Sign in with Google to unlock' })} />
                  )}
                  {activationError && (
                    <p role="alert" className="m-0 text-xs text-[#EA4335] bg-[#EA4335]/[0.06] border border-[#EA4335] px-2.5 py-2 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{activationError}</span>
                    </p>
                  )}
                </form>
              ) : !polarStatus ? (
                <p className="m-0 text-xs text-[#5F6368]">{pick({ vi: 'Đang kiểm tra cấu hình thanh toán thẻ…', en: 'Checking card-payment configuration…' })}</p>
              ) : dailyClosed ? (
                <div className="border border-[#FBBC05] bg-[#FEF7E0] p-3 space-y-1.5" role="status">
                  <div className="text-xs font-bold text-[#202124]">{pick({ vi: 'Flash sale $1 đã đóng', en: 'The $1 Daily Limit flash sale has ended' })}</div>
                  <p className="m-0 text-[11px] leading-relaxed text-[#3C4043]">
                    {pick({ vi: 'Cửa sổ flash đã hết 23:59 11-12-2026 GMT+7 — gói $1 ngừng bán. Hãy chọn gói khác bên trên.', en: 'The flash window ended 23:59 11-12-2026 GMT+7 — the $1 plan is no longer sold. Pick another plan above.' })}
                  </p>
                </div>
              ) : studentRejectCode ? (
                <div className="border border-[#EA4335] bg-[#FCE8E6] p-3 space-y-2" role="alert" data-academic-reject={studentRejectCode}>
                  <div className="text-xs font-bold text-[#202124]">{pick(ACADEMIC_REJECT_COPY[studentRejectCode].title)}</div>
                  <p className="m-0 text-[11px] leading-relaxed text-[#3C4043]">
                    {pick(ACADEMIC_REJECT_COPY[studentRejectCode].body)}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button type="button" onClick={onSignInGoogle} disabled={authLoading} className="min-h-[42px] px-3 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                      {pick({ vi: 'Dùng tài khoản Google trường', en: 'Use school Google account' })}
                    </button>
                    <button type="button" onClick={() => selectPlan('yearly')} className="min-h-[42px] px-3 bg-white border border-[#DADCE0] hover:border-[#4285F4] text-[#202124] text-xs font-bold cursor-pointer">
                      {pick({ vi: 'Chọn Pro Hàng năm', en: 'Switch to Pro Yearly' })}
                    </button>
                  </div>
                </div>
              ) : !polarStatus.enabled || !(polarStatus.products[planId as PolarPlanId] ?? false) ? (
                <div className="border border-[#B06000] bg-[#FEF7E0] p-3 space-y-2" role="status">
                  <div className="text-xs font-bold text-[#202124]">
                    {pick({ vi: 'Thanh toán thẻ quốc tế đang hoàn tất xác thực', en: 'International card checkout is finalizing verification' })}
                  </div>
                  <p className="m-0 text-[11px] leading-relaxed text-[#3C4043]">
                    {QR_PAYMENT_ENABLED
                      ? pick({
                          vi: 'Cổng Polar chưa mở thanh toán live cho gói này. Bạn không cần chờ — hãy hoàn tất ngay bằng tab QR / Chuyển khoản ngân hàng bên cạnh để kích hoạt nhanh.',
                          en: 'Polar has not opened live payments for this plan yet. No need to wait — complete your purchase right away with the QR / Bank Transfer tab next to this one.',
                        })
                      : pick({
                          vi: 'Cổng Polar chưa mở thanh toán live cho gói này. Hãy chọn gói khác bên trên hoặc quay lại sau ít phút.',
                          en: 'Polar has not opened live payments for this plan yet. Pick another plan above or check back in a few minutes.',
                        })}
                  </p>
                  {QR_PAYMENT_ENABLED && (
                    <button type="button" onClick={() => { paymentTouchedRef.current = true; setPaymentMethod('qr'); }} className="min-h-[42px] px-4 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer">
                      {pick({ vi: 'Chuyển sang VietQR ngay →', en: 'Switch to VietQR now →' })}
                    </button>
                  )}
                </div>
              ) : googleProfile ? (
                <div className="space-y-2.5">
                  <p className="m-0 text-xs leading-relaxed text-[#3C4043]">
                    {pick({
                      vi: `Thanh toán ${pick(tier.name)} (${tier.price}${pick(tier.period)}) bằng thẻ quốc tế, Apple Pay hoặc Google Pay qua cổng Polar bảo mật. Quyền lợi tự kích hoạt qua webhook trong D1 khi thanh toán xong.`,
                      en: `Pay for ${pick(tier.name)} (${tier.price}${pick(tier.period)}) by international card, Apple Pay, or Google Pay via Polar's secure checkout. Entitlement activates automatically via D1 webhook on success.`,
                    })}
                  </p>
                  <button type="button" disabled={polarBusy || totalUsd <= 0 || studentPending} onClick={handlePolarPay} className="w-full min-h-[48px] px-4 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                    <CreditCard className="w-4 h-4" />
                    <span>
                      {polarBusy ? pick({ vi: 'Đang tạo phiên thanh toán…', en: 'Creating checkout…' }) : pick({ vi: 'Thanh toán bằng thẻ', en: 'Pay with Card' })}
                      <span className="block text-[9px] font-medium opacity-85">
                        {polarBusy ? '' : `${pick({ vi: 'Qua Polar', en: 'via Polar' })} · $${tier.amountUsd.toFixed(2)}`}
                      </span>
                    </span>
                  </button>
                  {appliedPromo && (
                    <p className="m-0 text-[11px] text-[#B06000]">
                      {QR_PAYMENT_ENABLED
                        ? pick({
                            vi: 'Lưu ý: mã promo chỉ áp dụng cho luồng VietQR/bàn giao duyệt; cổng thẻ Polar thu đúng giá sản phẩm đã cấu hình.',
                            en: 'Note: promo codes apply to the VietQR/manual-approval flow; the Polar card gateway charges the configured product price.',
                          })
                        : pick({
                            vi: 'Lưu ý: cổng Polar thu đúng giá gói đã niêm yết; mã promo mở khoá trực tiếp khi bao phủ toàn bộ gói.',
                            en: 'Note: Polar charges the listed plan price; promo codes unlock directly when they cover the whole plan.',
                          })}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="m-0 text-xs leading-relaxed text-[#3C4043]">
                    {pick({ vi: 'Đăng nhập Google trước để gắn thanh toán thẻ với tài khoản của bạn.', en: 'Sign in with Google first so card payment binds to your account.' })}
                  </p>
                  <GoogleSignInButton onClick={onSignInGoogle} loading={authLoading} label={pick({ vi: 'Đăng nhập để thanh toán thẻ', en: 'Sign in to pay by card' })} />
                </div>
              )}
              {polarError && (
                <p role="alert" className="m-0 text-xs text-[#EA4335] bg-[#EA4335]/[0.06] border border-[#EA4335] px-2.5 py-2 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{polarError}</span>
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

function formatAcademicExpiry(iso: string | null): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return '—';
  return new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }) + ' GMT+7';
}

/** PRM-247: fixed-height academic verification card (CLS = 0). */
const AcademicStatusCard: React.FC<{
  signedIn: boolean;
  email: string;
  academic: AcademicVerifyResult | 'checking' | null;
  rejectCode: AcademicRejectCode | null;
  pick: (text: BilingualText) => string;
  onRetry: () => void;
}> = ({ signedIn, email, academic, rejectCode, pick, onRetry }) => {
  const base = 'm-0 min-h-[64px] px-2.5 py-2 border text-[11px] leading-relaxed flex items-start gap-2';
  if (!signedIn) {
    return (
      <div className={`${base} border-[#DADCE0] bg-[#F8F9FA] text-[#3C4043]`} role="status" data-academic-state="signed-out">
        <GraduationCap className="w-4 h-4 shrink-0 text-[#B06000]" aria-hidden="true" />
        <span>
          {pick({
            vi: 'Đăng nhập bằng tài khoản Google trường cấp (*.edu / *.edu.vn). Hệ thống xác minh ngay khi thanh toán và gắn ưu đãi vào đúng tài khoản Google đó.',
            en: 'Sign in with your school-issued Google account (*.edu / *.edu.vn). It is verified right at checkout and the discount binds to that Google account.',
          })}
        </span>
      </div>
    );
  }
  if (rejectCode) {
    return (
      <div className={`${base} border-[#EA4335] bg-[#FCE8E6] text-[#3C4043]`} role="alert" data-academic-state="rejected">
        <AlertCircle className="w-4 h-4 shrink-0 text-[#EA4335]" aria-hidden="true" />
        <span>
          <strong className="block text-[#202124]">{pick(ACADEMIC_REJECT_COPY[rejectCode].title)}</strong>
          <span className="font-mono-num break-all">{email || '—'}</span>
        </span>
      </div>
    );
  }
  if (academic && academic !== 'checking' && academic.status === 'verified') {
    return (
      <div className={`${base} border-[#137333] bg-[#E6F4EA] text-[#137333]`} role="status" data-academic-state="verified">
        <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>
          <strong className="block">{pick({ vi: 'Đã xác minh email học thuật', en: 'Academic email verified' })}</strong>
          <span className="text-[#3C4043]">
            {academic.method === 'admin_test'
              ? pick({
                  vi: `${academic.email} · chế độ test admin dùng một lần, hết hạn lúc ${formatAcademicExpiry(academic.expiresAt)}`,
                  en: `${academic.email} · one-time admin test, expires at ${formatAcademicExpiry(academic.expiresAt)}`,
                })
              : pick({ vi: `${academic.email} · gắn với tài khoản Google này`, en: `${academic.email} · bound to this Google account` })}
          </span>
        </span>
      </div>
    );
  }
  if (academic && academic !== 'checking' && academic.status === 'error') {
    return (
      <div className={`${base} border-[#B06000] bg-[#FEF7E0] text-[#3C4043]`} role="status" data-academic-state="error">
        <AlertCircle className="w-4 h-4 shrink-0 text-[#B06000]" aria-hidden="true" />
        <span className="flex-1">{academic.message}</span>
        <button type="button" onClick={onRetry} className="shrink-0 min-h-[28px] px-2 bg-white border border-[#DADCE0] text-[10px] font-bold cursor-pointer">
          {pick({ vi: 'Thử lại', en: 'Retry' })}
        </button>
      </div>
    );
  }
  return (
    <div className={`${base} border-[#DADCE0] bg-[#F8F9FA] text-[#3C4043]`} role="status" data-academic-state="checking">
      <GraduationCap className="w-4 h-4 shrink-0 text-[#5F6368]" aria-hidden="true" />
      <span>{pick({ vi: `Đang xác minh ${email} với máy chủ…`, en: `Verifying ${email} with the server…` })}</span>
    </div>
  );
};

const CopyRow: React.FC<{ label: string; value: string; mono?: boolean; locale?: SupportedLocale; onCopy: (value: string, label: string) => void }> = ({ label, value, mono, locale = 'vi', onCopy }) => (
  <div className="flex items-center justify-between gap-2 min-w-0">
    <div className="min-w-0">
      <span className="block text-[9px] font-bold uppercase tracking-wide text-[#5F6368]">{label}</span>
      <span className={`block truncate text-[11px] font-bold text-[#202124] ${mono ? 'font-mono-num tabular-nums' : ''}`}>{value}</span>
    </div>
    <button
      type="button"
      onClick={() => onCopy(value, label)}
      aria-label={locale === 'vi' ? `Sao chép ${label}` : `Copy ${label}`}
      className="min-h-[32px] min-w-[72px] px-2 inline-flex items-center justify-center gap-1 bg-white border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-[10px] font-bold text-[#202124] cursor-pointer shrink-0"
    >
      <Copy className="w-3 h-3" />
      <span>{locale === 'vi' ? 'SAO CHÉP' : 'COPY'}</span>
    </button>
  </div>
);
