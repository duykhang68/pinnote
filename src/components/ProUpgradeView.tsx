import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BadgePercent,
  Check,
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
import { GoogleSignInButton } from './GoogleSignInButton';

export const DEMO_LICENSE_KEY = 'PRO-2026-UNLOCK';

interface PricingTier {
  id: PricingPlanId;
  name: string;
  price: string;
  period: string;
  billingNote: string;
  amountUsd: number;
  mappedAdminTier: Exclude<PlanTier, 'Free'>;
  tag?: { text: string; bg: string; color: string };
}

const PRICING_TIERS: PricingTier[] = [
  {
    id: 'yearly',
    name: 'Yearly',
    price: '$4',
    period: '/mo',
    billingNote: '$48 billed yearly · Save 20%',
    amountUsd: 48,
    mappedAdminTier: 'Pro Yearly',
    tag: { text: 'BEST VALUE', bg: '#34A853', color: '#FFFFFF' },
  },
  {
    id: 'monthly',
    name: 'Monthly',
    price: '$5',
    period: '/mo',
    billingNote: 'Billed monthly · Cancel anytime',
    amountUsd: 5,
    mappedAdminTier: 'Pro Monthly',
  },
  {
    id: 'pack-3',
    name: '3-Devices / Profiles',
    price: '$5',
    period: '/mo',
    billingNote: '$60 billed yearly · 3 profiles',
    amountUsd: 60,
    mappedAdminTier: 'Pro Yearly',
    tag: { text: 'MULTI', bg: '#4285F4', color: '#FFFFFF' },
  },
  {
    id: 'student',
    name: 'Student / Educator',
    price: '$18',
    period: '/yr',
    billingNote: 'Academic email verification',
    amountUsd: 18,
    mappedAdminTier: 'Pro Yearly',
  },
  {
    id: 'daily-limit',
    name: 'daily limit',
    price: '$1',
    period: '/31 ngày',
    billingNote: 'Chỉ qua mã promo · Promo-code only · Hết hạn 10-01-2027 06:32 GMT+7',
    amountUsd: 1,
    mappedAdminTier: 'Pro Monthly',
    tag: { text: 'PROMO', bg: '#FBBC05', color: '#202124' },
  },
  {
    id: 'lifetime',
    name: 'Lifetime License',
    price: '$99',
    period: 'once',
    billingNote: 'One-time · Permanent Pro',
    amountUsd: 99,
    mappedAdminTier: 'Lifetime',
    tag: { text: 'FOREVER', bg: '#FBBC05', color: '#202124' },
  },
];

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
  onRedeemDailyLimitPromo?: (code: string) => {
    ok: boolean;
    messageVi: string;
    messageEn: string;
    accessUntil?: string;
  };
  onToast: (message: string) => void;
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
  onRedeemDailyLimitPromo,
  onToast,
}) => {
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
  const [nowTick, setNowTick] = useState(() => new Date());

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
          'Polar đã tiếp nhận thanh toán — quyền lợi sẽ tự kích hoạt qua webhook. · Polar payment received — your entitlement activates via webhook shortly.'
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

  const handleActivateKey = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    const normalizedKey = keyInput.trim().toUpperCase();

    if (!normalizedKey) {
      setErrorMessage(`Enter a license key (demo key: ${DEMO_LICENSE_KEY}).`);
      return;
    }

    const isValidDemo = normalizedKey === DEMO_LICENSE_KEY;
    const isValidPattern = /^PRO-[A-Z0-9]{4}-[A-Z0-9]{4,}$/.test(normalizedKey);

    if (!isValidDemo && !isValidPattern) {
      setErrorMessage(`Invalid license key. Use ${DEMO_LICENSE_KEY} to unlock Pro immediately.`);
      return;
    }

    onActivateLicense({
      active: true,
      key: normalizedKey,
      email: googleProfile?.email || emailInput.trim() || 'local-profile@device',
      googleSub: googleProfile?.sub,
      plan: isValidDemo ? `${activeTier.name} (Demo)` : activeTier.name,
      activatedAt: Date.now(),
      updatedAt: Date.now(),
      source: 'key',
      status: 'active',
    });
    setKeyInput('');
    onToast(
      googleProfile
        ? `PinNote Pro unlocked & linked to ${googleProfile.email}!`
        : 'PinNote Pro unlocked! Ad-free mode & all Pro tools active.'
    );
  };

  const handleClaimReviewPass = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    const proof = reviewProof.trim();
    if (proof.length < 4) {
      setErrorMessage('Enter your review URL or store username to claim the Review Pass.');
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
    onToast('Review Pass activated! All Pro features are now unlocked.');
  };

  const handleRequestGoogleActivation = (e: React.FormEvent) => {
    e.preventDefault();
    setActivationError('');
    if (!googleProfile) {
      setActivationError('Sign in with Google first so your activation binds to your Google ID.');
      return;
    }
    const trimmed = activationProof.trim();
    if (trimmed.length < 4) {
      setActivationError('Enter your payment reference, transfer note, or invoice ID.');
      return;
    }
    onSubmitActivationRequest({
      pricingPlanId: activeTier.id,
      planTier: activeTier.mappedAdminTier,
      amountUsd: activeTier.amountUsd,
      proofNote: `${activeTier.name} (${activeTier.price}${activeTier.period}) · ${trimmed}`,
    });
    setActivationProof('');
  };

  const statusBadge =
    entitlement.isLocked
      ? { label: 'ACCOUNT LOCKED', bg: '#EA4335', color: '#FFFFFF' }
      : entitlement.status === 'pending'
        ? { label: 'PENDING APPROVAL', bg: '#FBBC05', color: '#202124' }
        : entitlement.status === 'rejected'
          ? { label: 'REJECTED', bg: '#EA4335', color: '#FFFFFF' }
          : entitlement.status === 'revoked'
            ? { label: 'REVOKED', bg: '#EA4335', color: '#FFFFFF' }
            : entitlement.status === 'expired'
              ? { label: 'EXPIRED', bg: '#5F6368', color: '#FFFFFF' }
              : entitlement.effectiveRole === 'admin'
                ? { label: 'ADMIN · ACTIVE', bg: '#137333', color: '#FFFFFF' }
                : entitlement.planTier !== 'Free'
                  ? { label: `${entitlement.planTier.toUpperCase()} · ACTIVE`, bg: '#34A853', color: '#FFFFFF' }
                  : { label: 'FREE TIER', bg: '#E6F4EA', color: '#137333' };

  return (
    <div className="space-y-4">
      {/* Google-ID-Linked Entitlement Status Strip (Zero CLS, binds existing tiers to Google sub & email) */}
      <section className="bg-[var(--ws-surface)] border border-[#202124]">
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
                  Linked Google ID: {googleProfile.email}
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
                <span>SYNC: PWA + CHROME EXTENSION</span>
                {entitlement.latestOrder && (
                  <span>
                    LATEST ORDER: {entitlement.latestOrder.orderCode} ({entitlement.latestOrder.status.toUpperCase()})
                  </span>
                )}
              </div>
              {entitlement.latestOrder?.adminNote && (
                <p className="m-0 text-[11px] text-[var(--ws-muted)]">
                  Admin Note: <span className="text-[var(--ws-ink)] font-medium">{entitlement.latestOrder.adminNote}</span>
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 w-full">
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-bold text-[var(--ws-ink)]">
                  Link Your Tier to Your Google Account (PWA + Chrome Extension)
                </div>
                <p className="m-0 text-[11px] text-[var(--ws-muted)]">
                  Sign in with Google to bind your plan entitlement, activation requests, and synced notes to your Google ID without losing local notes.
                </p>
              </div>
              <GoogleSignInButton
                onClick={onSignInGoogle}
                loading={authLoading}
                compact
                label="Sign in with Google"
              />
            </div>
          )}
        </div>
      </section>

      {/* Active License Banner */}
      {license.active && (
        <section className="bg-[var(--ws-surface)] border border-[#202124] divide-y divide-[#DADCE0]">
          <div className="h-[3px] w-full" style={{ backgroundColor: license.source === 'review' ? '#FBBC05' : '#34A853' }} />
          <div className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#34A853]" />
                <span className="text-sm font-bold text-[var(--ws-ink)]">
                  {license.source === 'review' ? 'PinNote Review Pass Active' : 'PinNote Pro Active'}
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
                {license.key} · {license.plan}
                {license.activatedAt ? ` · ${new Date(license.activatedAt).toLocaleDateString()}` : ''}
                {license.googleSub ? ` · SUB ${license.googleSub.slice(-6)}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onDeactivateLicense();
                onToast('Switched back to Free Tier.');
              }}
              className="min-h-[38px] px-3.5 bg-white hover:bg-[#FCE8E6] text-[#C5221F] border border-[#EA4335] text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              Deactivate License
            </button>
          </div>
        </section>
      )}

      {/* Transparent Value-Driven Paid Tier Overview (/pricing) — Preserved Unchanged */}
      <section className="bg-[var(--ws-surface)] border border-[var(--ws-border)]">
        <div className="h-[3px] w-full bg-[#4285F4]" />
        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="m-0 text-[20px] font-bold leading-[1.3] text-[var(--ws-ink)]">
              Transparent Pricing — Free Forever, Pro &amp; Lifetime
            </h1>
            <span className="px-2 py-0.5 bg-[#F8F9FA] border border-[#DADCE0] font-mono-num text-[10px] font-bold text-[#5F6368]">
              1 LICENSE = 1 DEVICE / PROFILE
            </span>
          </div>
          <p className="m-0 text-xs text-[var(--ws-muted)] leading-relaxed">
            Core offline 3-note folders, live Markdown slash commands, and iPhone Duo split screens
            stay free forever. Upgrade only when you want Focus Mode Split Preview, encrypted
            multi-device backup packs, custom themes, or watermark-free A4 PDF exports.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 border border-[var(--ws-border)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--ws-border)] bg-[var(--ws-canvas)] text-[11px]">
            <div className="p-2.5 space-y-1">
              <div className="font-bold text-[var(--ws-ink)]">Free Forever ($0)</div>
              <div className="text-[var(--ws-muted)]">
                Unlimited local folders, `/` Markdown editor, iPhone Duo + Chrome Ext
              </div>
            </div>
            <div className="p-2.5 space-y-1">
              <div className="font-bold text-[#34A853]">Pro ($4/mo yearly)</div>
              <div className="text-[var(--ws-muted)]">
                Ad-free, Focus Mode + Split Preview, 6 themes, AES-256 snapshot packs
              </div>
            </div>
            <div className="p-2.5 space-y-1">
              <div className="font-bold text-[#202124]">Lifetime ($99 once)</div>
              <div className="text-[var(--ws-muted)]">
                Everything in Pro forever + clean watermark-free A4 Markdown PDF export
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ws-ink)]">
              <Lock className="w-3.5 h-3.5 text-[#4285F4]" />
              <span>Local-First Privacy · No mandatory cloud account</span>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-[var(--ws-ink)]">
              <span className="inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5 text-[#34A853]" /> Ad-Free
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
                  <strong>Paid Sync API included:</strong> Pro Monthly (10K req/mo), Pro Yearly (50K + write/webhooks), Lifetime (150K/mo) · Free add-on from $9/yr.
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenDeveloperApi}
                className="h-[26px] px-2.5 bg-white border border-[#4285F4] text-[#4285F4] hover:bg-[#4285F4] hover:text-white font-semibold cursor-pointer shrink-0 transition-colors"
              >
                Open API Portal →
              </button>
            </div>
          )}
          <div className="border border-[#DADCE0] bg-white px-3 py-2 text-[11px] text-[#5F6368] leading-relaxed">
            <strong className="text-[#202124]">Ad-Free Guarantee:</strong> Guests &amp; Free accounts see at most 1 non-intrusive, fixed-height direct brand sponsorship (never inside Focus Mode or the note editor). Upgrading to <strong className="text-[#137333]">Pro, Multi-Device, Student, Lifetime, or Review Pass</strong> removes all sponsorships immediately across PWA &amp; Chrome Extension.
          </div>
        </div>
      </section>

      {/* Pricing Plans — 3-Column Grid in iPhone Duo (780px), 1-Column in Single Phone (390px) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-[var(--ws-ink)]">Choose a Plan</h3>
          <span className="text-[11px] font-mono-num text-[var(--ws-muted)]">
            Selected: {activeTier.name} ({activeTier.price}{activeTier.period})
          </span>
        </div>

        <div className="duo-plans-grid">
          {PRICING_TIERS.map((tier) => {
            const selected = selectedPlan === tier.id;
            return (
              <button
                key={tier.id}
                type="button"
                disabled={tier.id === 'daily-limit' && dailyLimitClosed}
                onClick={() => {
                  setSelectedPlan(tier.id);
                  onToast(`Selected ${tier.name} (${tier.price}${tier.period}).`);
                }}
                aria-pressed={selected}
                className="text-left bg-[var(--ws-surface)] border flex flex-col justify-between transition-colors cursor-pointer"
                style={{
                  borderColor: selected ? '#4285F4' : 'var(--ws-border)',
                }}
              >
                <div
                  className="h-[3px] w-full"
                  style={{ backgroundColor: selected ? '#4285F4' : 'transparent' }}
                />
                <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--ws-ink)]">{tier.name}</span>
                      {tier.tag && (
                        <span
                          className="px-1.5 py-0.5 text-[9px] font-bold font-mono-num shrink-0"
                          style={{ backgroundColor: tier.tag.bg, color: tier.tag.color }}
                        >
                          {tier.tag.text}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-baseline gap-1">
                      <span className="text-xl font-bold font-mono-num text-[var(--ws-ink)]">
                        {tier.price}
                      </span>
                      <span className="text-xs font-mono-num text-[var(--ws-muted)]">
                        {tier.period}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[var(--ws-muted)] leading-snug">
                    {tier.billingNote}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* daily limit — promo-code-only redemption (Google SSO required) */}
      {selectedPlan === 'daily-limit' && (
        <section className="bg-[var(--ws-surface)] border border-[#FBBC05] border-l-[3px] border-l-[#FBBC05] divide-y divide-[var(--ws-border)]" aria-label="Đổi mã promo daily limit · Redeem daily limit promo code">
          <div className="p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--ws-ink)]">
                <BadgePercent className="w-4 h-4 text-[#B06000]" />
                <span>
                  daily limit — chỉ qua mã promo
                  <span className="block text-[9px] font-medium text-[#5F6368]">Promo-code only · $1 = {formatVndFromUsd(DAILY_LIMIT_PRICE_USD)}</span>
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
                  ? `ĐANG MỞ · OPEN — đóng sau ${Math.floor(dailyLimitWindow.secondsToClose / 86400)}d ${Math.floor((dailyLimitWindow.secondsToClose % 86400) / 3600)}h · closes in ${Math.floor(dailyLimitWindow.secondsToClose / 86400)}d ${Math.floor((dailyLimitWindow.secondsToClose % 86400) / 3600)}h`
                  : dailyLimitWindow.status === 'upcoming'
                    ? `SẮP MỞ · OPENS IN ${Math.floor(dailyLimitWindow.secondsToOpen / 86400)}d ${Math.floor((dailyLimitWindow.secondsToOpen % 86400) / 3600)}h`
                    : 'ĐÃ ĐÓNG CỬA SỔ · WINDOW CLOSED'}
              </span>
            </div>

            <p className="m-0 font-mono-num text-[10px] tabular-nums text-[#5F6368]">
              Cửa sổ 31 ngày · 31-day window: {formatGmt7(dailyLimitWindow.opensAtIso)} → {formatGmt7(dailyLimitWindow.closesAtIso)}
            </p>

            {dailyLimitWindow.status === 'closed' ? (
              <p className="m-0 text-xs leading-relaxed text-[#5F6368]" role="status">
                Cửa sổ daily limit đã đóng — mã promo không còn đổi được. Hãy chọn gói khác bên trên.
                <span className="block text-[10px] text-[#444746]">The daily limit window has closed — promo codes can no longer be redeemed. Choose another plan above.</span>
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
                    placeholder="Nhập mã promo · Enter promo code (e.g. DAILY100-XXXXXXXX)"
                    aria-label="Mã promo daily limit · Daily limit promo code"
                    disabled={dailyLimitWindow.status !== 'open'}
                    className="sm:col-span-8 min-h-[44px] px-3 font-mono-num text-xs uppercase bg-[var(--ws-canvas)] text-[var(--ws-ink)] border border-[var(--ws-border)] disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={dailyLimitWindow.status !== 'open' || !promoCodeInput.trim()}
                    className="sm:col-span-4 min-h-[44px] px-3 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Đổi mã · Redeem
                  </button>
                </div>
                <p className="m-0 text-[10px] leading-relaxed text-[#5F6368]">
                  Yêu cầu đăng nhập Google SSO thành công. Mã đủ bao phủ ($1 = {formatVndFromUsd(1)}) sẽ mở khóa miễn phí đến hết cửa sổ.
                  <span className="block text-[#444746]">Successful Google SSO sign-in required. Fully-covering codes (100% / $1) unlock free until the window ends.</span>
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
                    <span>
                      {promoResult.vi}
                      <span className="block text-[10px] opacity-90">{promoResult.en}</span>
                    </span>
                  </p>
                )}
              </form>
            ) : (
              <div className="space-y-2">
                <p className="m-0 text-xs leading-relaxed text-[#3C4043]">
                  Đăng nhập Google SSO trước để đổi mã — mã luôn gắn với tài khoản đã xác thực của bạn.
                  <span className="block text-[10px] text-[#444746]">Sign in with Google first — codes always bind to your verified account.</span>
                </p>
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  disabled={authLoading}
                  className="min-h-[44px] px-4 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer"
                >
                  Đăng nhập Google · Sign in with Google
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Google-ID Account Activation Request (Links selected existing tier to Admin Approval Queue) */}
      <section className="bg-[var(--ws-surface)] border border-[var(--ws-border)] border-l-[3px] border-l-[#4285F4] divide-y divide-[var(--ws-border)]">
        <div className="p-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-[#4285F4]" />
            <h3 className="text-xs font-bold text-[var(--ws-ink)]">
              Submit Google-ID Account Activation ({activeTier.name} · ${activeTier.amountUsd})
            </h3>
          </div>
          {entitlement.status === 'pending' && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#FBBC05] text-[#202124] font-mono-num text-[10px] font-bold">
              <Clock className="w-3 h-3" />
              <span>PENDING ADMIN REVIEW</span>
            </span>
          )}
        </div>
        {/* Payment method selector — QR (existing) vs International Card via Polar */}
        <div className="px-3.5 pt-3.5">
          <div role="group" aria-label="Phương thức thanh toán · Payment method" className="flex border border-[#DADCE0] divide-x divide-[#DADCE0]">
            <button
              type="button"
              aria-pressed={paymentMethod === 'qr'}
              onClick={() => setPaymentMethod('qr')}
              className={`flex-1 min-h-[48px] px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${paymentMethod === 'qr' ? 'bg-[#202124] text-white' : 'bg-white text-[#5F6368]'}`}
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span>
                QR / Chuyển khoản
                <span className="block text-[9px] font-medium opacity-80">VietQR · Bank transfer</span>
              </span>
            </button>
            <button
              type="button"
              aria-pressed={paymentMethod === 'polar'}
              onClick={() => setPaymentMethod('polar')}
              className={`flex-1 min-h-[48px] px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${paymentMethod === 'polar' ? 'bg-[#137333] text-white' : 'bg-white text-[#137333]'}`}
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              <span>
                Thẻ quốc tế · Polar
                <span className="block text-[9px] font-medium opacity-80">International Card</span>
              </span>
            </button>
          </div>
        </div>

        {paymentMethod === 'polar' && (
          <div className="p-3.5 pt-3 min-h-[168px]">
            {!polarStatus ? (
              <p className="m-0 text-xs text-[#5F6368]">
                Đang kiểm tra cấu hình thanh toán thẻ…{' '}
                <span className="text-[10px] text-[#444746]">Checking card-payment configuration…</span>
              </p>
            ) : !polarStatus.enabled ? (
              <div className="border border-[#B06000] bg-[#FEF7E0] p-3 space-y-1.5" role="status">
                <div className="text-xs font-bold text-[#202124]">
                  Thanh toán thẻ quốc tế chưa được cấu hình
                  <span className="block text-[10px] font-medium text-[#444746]">International card payments are not configured yet</span>
                </div>
                <p className="m-0 text-[11px] leading-relaxed text-[#3C4043]">
                  Máy chủ chưa có khóa Polar/Product ID — hãy dùng QR/chuyển khoản ở trên, không có gì bị gián đoạn.
                  <span className="block text-[10px] text-[#444746]">The server has no Polar keys/product IDs yet — QR/bank transfer above keeps working meanwhile.</span>
                </p>
                {polarStatus.missing.length > 0 && (
                  <div className="font-mono-num text-[9px] text-[#8A5A00] break-all">
                    Thiếu · Missing: {polarStatus.missing.join(', ')}
                  </div>
                )}
              </div>
            ) : selectedPlan === 'daily-limit' ? (
              <div className="border border-[#FBBC05] bg-[#FEF7E0] p-3 space-y-1.5" role="status">
                <div className="text-xs font-bold text-[#202124]">
                  daily limit chỉ mở khóa bằng mã promo
                  <span className="block text-[10px] font-medium text-[#444746]">daily limit unlocks with a promo code only</span>
                </div>
                <p className="m-0 text-[11px] leading-relaxed text-[#3C4043]">
                  Gói này không bán qua thẻ Polar — hãy nhập mã promo ở mục daily limit phía trên.
                  <span className="block text-[10px] text-[#444746]">This plan is not sold via Polar checkout — enter its promo code in the daily limit panel above.</span>
                </p>
              </div>
            ) : !(polarStatus.products[selectedPlan as PolarPlanId] ?? false) ? (
              <div className="border border-[#B06000] bg-[#FEF7E0] p-3 space-y-1.5" role="status">
                <div className="text-xs font-bold text-[#202124]">
                  Sản phẩm Polar cho gói này chưa sẵn sàng
                  <span className="block text-[10px] font-medium text-[#444746]">This plan's Polar product is not configured yet</span>
                </div>
                <p className="m-0 text-[11px] leading-relaxed text-[#3C4043]">
                  Gói bạn đang chọn chưa có Product ID trên Polar. Hãy chọn gói khác hoặc dùng QR/chuyển khoản.
                  <span className="block text-[10px] text-[#444746]">The selected plan has no Polar Product ID yet. Pick another plan or use QR/bank transfer.</span>
                </p>
              </div>
            ) : googleProfile ? (
              <div className="space-y-2.5">
                <p className="m-0 text-xs leading-relaxed text-[#3C4043]">
                  Thanh toán <strong className="text-[#202124]">{activeTier.name}</strong> ({activeTier.price}
                  {activeTier.period}) bằng thẻ quốc tế qua cổng Polar bảo mật. Quyền lợi được kích hoạt tự động khi Polar xác nhận qua webhook.
                  <span className="block text-[10px] text-[#444746]">
                    Pay for {activeTier.name} ({activeTier.price}
                    {activeTier.period}) by international card via Polar's secure checkout. Entitlement activates automatically once Polar confirms via webhook.
                  </span>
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
                        setPolarError(err instanceof Error ? err.message : 'Không tạo được phiên thanh toán. · Could not create the checkout session.');
                      });
                  }}
                  className="w-full min-h-[48px] px-4 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>
                    {polarBusy ? 'Đang tạo phiên thanh toán…' : 'Thanh toán bằng thẻ · Pay with Card'}
                    <span className="block text-[9px] font-medium opacity-85">
                      {polarBusy ? 'Creating checkout…' : `Qua Polar · via Polar · ${activeTier.price}${activeTier.period}`}
                    </span>
                  </span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="m-0 text-xs leading-relaxed text-[#3C4043]">
                  Đăng nhập Google trước để gắn thanh toán thẻ với tài khoản của bạn.
                  <span className="block text-[10px] text-[#444746]">Sign in with Google first so card payment binds to your account.</span>
                </p>
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  disabled={authLoading}
                  className="min-h-[44px] px-4 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer"
                >
                  Đăng nhập để thanh toán thẻ · Sign in to pay by card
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
            Paid via VietQR, Momo, Stripe, or bank transfer? Submit your payment reference linked
            directly to your Google ID (<span className="font-mono-num text-[var(--ws-ink)]">{googleProfile ? googleProfile.email : 'Sign in required'}</span>). Once approved by Admin, your entitlement unlocks automatically across PWA &amp; Chrome Extension.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={activationProof}
              onChange={(e) => {
                setActivationProof(e.target.value);
                setActivationError('');
              }}
              placeholder="Transfer ref / Invoice ID (e.g. VietQR #VCB88421)…"
              aria-label="Payment reference or transfer proof"
              className="sm:col-span-8 min-h-[38px] px-3 text-xs bg-[var(--ws-canvas)] text-[var(--ws-ink)] border border-[var(--ws-border)]"
            />
            {googleProfile ? (
              <button
                type="submit"
                className="sm:col-span-4 min-h-[38px] px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Request Activation
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                disabled={authLoading}
                className="sm:col-span-4 min-h-[38px] px-3 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Sign in to Request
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
      </section>

      {/* Bottom 2-Column Split: License Activation | Free Pro via Review */}
      <div className="duo-split-grid">
        {/* License Key Activation */}
        <section className="bg-[var(--ws-surface)] border border-[var(--ws-border)] divide-y divide-[var(--ws-border)]">
          <div className="p-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#4285F4]" />
              <h3 className="text-xs font-bold text-[var(--ws-ink)]">License Key Activation</h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setKeyInput(DEMO_LICENSE_KEY);
                setErrorMessage('');
              }}
              className="text-[11px] font-bold font-mono-num text-[#4285F4] hover:underline cursor-pointer whitespace-nowrap"
            >
              Fill {DEMO_LICENSE_KEY}
            </button>
          </div>

          <form onSubmit={handleActivateKey} className="p-3.5 space-y-2.5">
            <div>
              <label htmlFor="pro-email" className="block text-[11px] font-semibold text-[var(--ws-muted)] mb-1">
                {googleProfile ? 'Verified Google Email (bound to Google ID)' : 'Email (optional)'}
              </label>
              <input
                id="pro-email"
                type="email"
                value={emailInput}
                readOnly={Boolean(googleProfile)}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="you@domain.com"
                className="w-full min-h-[38px] px-3 text-xs bg-[var(--ws-canvas)] text-[var(--ws-ink)] border border-[var(--ws-border)]"
              />
            </div>

            <div>
              <label htmlFor="pro-key" className="block text-[11px] font-semibold text-[var(--ws-muted)] mb-1">
                License Key
              </label>
              <input
                id="pro-key"
                type="text"
                value={keyInput}
                onChange={(e) => {
                  setKeyInput(e.target.value);
                  setErrorMessage('');
                }}
                placeholder="PRO-2026-UNLOCK"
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
              Activate Pro License
            </button>
          </form>
        </section>

        {/* Get Free Pro via Review */}
        <section className="bg-[var(--ws-surface)] border border-[var(--ws-border)] divide-y divide-[var(--ws-border)] flex flex-col">
          <div className="p-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Star className="w-4 h-4 text-[#FBBC05]" />
              <h3 className="text-xs font-bold text-[var(--ws-ink)]">Get Free Pro via Review</h3>
            </div>
            <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#FBBC05] text-[#202124]">
              PASS
            </span>
          </div>

          <form onSubmit={handleClaimReviewPass} className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
            <div className="space-y-2.5">
              <p className="text-xs text-[var(--ws-muted)] leading-relaxed">
                Leave an honest review on the Chrome Web Store, Edge Add-ons, or Product Hunt, then
                paste your review link or store handle to unlock a Free Pro Review Pass on this
                device.
              </p>
              <input
                type="text"
                value={reviewProof}
                onChange={(e) => {
                  setReviewProof(e.target.value);
                  setErrorMessage('');
                }}
                placeholder="Review URL or display handle…"
                aria-label="Review URL or display handle"
                className="w-full min-h-[38px] px-3 text-xs bg-[var(--ws-canvas)] text-[var(--ws-ink)] border border-[var(--ws-border)]"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[40px] bg-[#202124] hover:bg-[#3C4043] text-white border border-[#202124] text-xs font-semibold cursor-pointer"
            >
              Claim Free Review Pass
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
