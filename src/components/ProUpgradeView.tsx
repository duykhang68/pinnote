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
import type { SupportedLocale } from '../data/seoContent';
import { GoogleSignInButton } from './GoogleSignInButton';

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
    name: 'Daily Limit',
    price: '$1',
    period: '/flash',
    billingNote: 'Flash sale thẻ Polar + mã promo · Card & promo · Đến 23:59 11-12-2026 GMT+7',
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

/** Bilingual cell text — Vietnamese first, English paired (dual-language gate). */
interface BilingualText {
  vi: string;
  en: string;
}

const COMPARISON_COLUMNS: Array<{ id: string; name: BilingualText; price: BilingualText }> = [
  { id: 'free', name: { vi: 'Miễn phí', en: 'Free' }, price: { vi: '$0 · mãi mãi', en: '$0 · forever' } },
  { id: 'daily-limit', name: { vi: 'Daily Limit', en: 'Daily Limit' }, price: { vi: '$1 · flash 2 ngày', en: '$1 · 2-day flash' } },
  { id: 'monthly', name: { vi: 'Monthly', en: 'Monthly' }, price: { vi: '$5 / tháng', en: '$5 / month' } },
  { id: 'student', name: { vi: 'Student / Educator', en: 'Student / Educator' }, price: { vi: '$18 / năm', en: '$18 / year' } },
  { id: 'yearly', name: { vi: 'Yearly', en: 'Yearly' }, price: { vi: '$48 / năm', en: '$48 / year' } },
  { id: 'pack-3', name: { vi: '3-Devices / Profiles', en: '3-Devices / Profiles' }, price: { vi: '$60 / năm', en: '$60 / year' } },
  { id: 'lifetime', name: { vi: 'Lifetime License', en: 'Lifetime License' }, price: { vi: '$99 · một lần', en: '$99 · one-time' } },
];

/**
 * Entitlements comparison matrix — audited against the real codebase:
 * slash commands + Ghost Text, unlimited local 3-note folders, dual/single
 * workspaces, Word-Break and direct TXT/JSON export are free for everyone;
 * Focus Mode + Split Preview, 6 themes, AES-256 snapshots, ad-free and the
 * Paid Sync API are the real Pro gates; clean (watermark-free) A4 PDF is
 * Lifetime-only; there is no Pomodoro timer in the current build.
 */
const COMPARISON_ROWS: Array<{ feature: BilingualText; cells: Record<string, BilingualText> }> = [
  {
    feature: { vi: 'Thời hạn & chu kỳ thanh toán', en: 'Access duration & billing cycle' },
    cells: {
      free: { vi: 'Miễn phí mãi mãi', en: 'Free forever' },
      'daily-limit': { vi: 'Flash đến 23:59 11/12/2026', en: 'Flash until 23:59 11 Dec 2026' },
      monthly: { vi: 'Hàng tháng · huỷ bất cứ lúc nào', en: 'Monthly · cancel anytime' },
      student: { vi: 'Hàng năm', en: 'Yearly' },
      yearly: { vi: 'Hàng năm', en: 'Yearly' },
      'pack-3': { vi: 'Hàng năm', en: 'Yearly' },
      lifetime: { vi: 'Một lần · vĩnh viễn', en: 'One-time · permanent' },
    },
  },
  {
    feature: { vi: 'Ghi chú & không gian làm việc', en: 'Notes & workspace' },
    cells: {
      free: { vi: 'Thư mục không giới hạn · 3 ghi chú/thư mục', en: 'Unlimited folders · 3 notes/folder' },
      'daily-limit': { vi: 'Thư mục không giới hạn · 3 ghi chú/thư mục', en: 'Unlimited folders · 3 notes/folder' },
      monthly: { vi: 'Thư mục không giới hạn · 3 ghi chú/thư mục', en: 'Unlimited folders · 3 notes/folder' },
      student: { vi: 'Thư mục không giới hạn · 3 ghi chú/thư mục', en: 'Unlimited folders · 3 notes/folder' },
      yearly: { vi: 'Thư mục không giới hạn · 3 ghi chú/thư mục', en: 'Unlimited folders · 3 notes/folder' },
      'pack-3': { vi: 'Thư mục không giới hạn · 3 ghi chú/thư mục', en: 'Unlimited folders · 3 notes/folder' },
      lifetime: { vi: 'Thư mục không giới hạn · 3 ghi chú/thư mục', en: 'Unlimited folders · 3 notes/folder' },
    },
  },
  {
    feature: { vi: 'Markdown & lệnh “/” + Ghost Text', en: 'Markdown & “/” slash commands + Ghost Text' },
    cells: {
      free: { vi: '✓ Đầy đủ', en: '✓ Included' },
      'daily-limit': { vi: '✓ Đầy đủ', en: '✓ Included' },
      monthly: { vi: '✓ Đầy đủ', en: '✓ Included' },
      student: { vi: '✓ Đầy đủ', en: '✓ Included' },
      yearly: { vi: '✓ Đầy đủ', en: '✓ Included' },
      'pack-3': { vi: '✓ Đầy đủ', en: '✓ Included' },
      lifetime: { vi: '✓ Đầy đủ', en: '✓ Included' },
    },
  },
  {
    feature: { vi: 'Bố cục 2 màn hình & 1 màn hình', en: 'Dual-screen & single-screen layouts' },
    cells: {
      free: { vi: '✓ Theo chiều rộng thiết bị', en: '✓ By device width' },
      'daily-limit': { vi: '✓ Theo chiều rộng thiết bị', en: '✓ By device width' },
      monthly: { vi: '✓ Theo chiều rộng thiết bị', en: '✓ By device width' },
      student: { vi: '✓ Theo chiều rộng thiết bị', en: '✓ By device width' },
      yearly: { vi: '✓ Theo chiều rộng thiết bị', en: '✓ By device width' },
      'pack-3': { vi: '✓ Theo chiều rộng thiết bị', en: '✓ By device width' },
      lifetime: { vi: '✓ Theo chiều rộng thiết bị', en: '✓ By device width' },
    },
  },
  {
    feature: { vi: 'Focus Mode + Split Preview', en: 'Focus Mode + Split Preview' },
    cells: {
      free: { vi: '— Khoá Pro', en: '— Pro locked' },
      'daily-limit': { vi: '✓', en: '✓' },
      monthly: { vi: '✓', en: '✓' },
      student: { vi: '✓', en: '✓' },
      yearly: { vi: '✓', en: '✓' },
      'pack-3': { vi: '✓', en: '✓' },
      lifetime: { vi: '✓', en: '✓' },
    },
  },
  {
    feature: { vi: 'Pomodoro Focus Timer', en: 'Pomodoro Focus Timer' },
    cells: {
      free: { vi: 'Chưa có trong bản hiện tại', en: 'Not in current build' },
      'daily-limit': { vi: 'Chưa có trong bản hiện tại', en: 'Not in current build' },
      monthly: { vi: 'Chưa có trong bản hiện tại', en: 'Not in current build' },
      student: { vi: 'Chưa có trong bản hiện tại', en: 'Not in current build' },
      yearly: { vi: 'Chưa có trong bản hiện tại', en: 'Not in current build' },
      'pack-3': { vi: 'Chưa có trong bản hiện tại', en: 'Not in current build' },
      lifetime: { vi: 'Chưa có trong bản hiện tại', en: 'Not in current build' },
    },
  },
  {
    feature: { vi: 'Word-Break (trò chơi nghỉ giữa giờ)', en: 'Word-Break (break game)' },
    cells: {
      free: { vi: '✓', en: '✓' },
      'daily-limit': { vi: '✓', en: '✓' },
      monthly: { vi: '✓', en: '✓' },
      student: { vi: '✓', en: '✓' },
      yearly: { vi: '✓', en: '✓' },
      'pack-3': { vi: '✓', en: '✓' },
      lifetime: { vi: '✓', en: '✓' },
    },
  },
  {
    feature: { vi: 'Themes không gian làm việc', en: 'Workspace themes' },
    cells: {
      free: { vi: '1 (Google Flat)', en: '1 (Google Flat)' },
      'daily-limit': { vi: '6/6', en: '6/6' },
      monthly: { vi: '6/6', en: '6/6' },
      student: { vi: '6/6', en: '6/6' },
      yearly: { vi: '6/6', en: '6/6' },
      'pack-3': { vi: '6/6', en: '6/6' },
      lifetime: { vi: '6/6', en: '6/6' },
    },
  },
  {
    feature: { vi: 'Snapshot mã hoá AES-256', en: 'AES-256 encrypted snapshots' },
    cells: {
      free: { vi: '— (xuất .txt/.json trực tiếp vẫn miễn phí)', en: '— (direct .txt/.json export stays free)' },
      'daily-limit': { vi: '✓', en: '✓' },
      monthly: { vi: '✓', en: '✓' },
      student: { vi: '✓', en: '✓' },
      yearly: { vi: '✓', en: '✓' },
      'pack-3': { vi: '✓', en: '✓' },
      lifetime: { vi: '✓', en: '✓' },
    },
  },
  {
    feature: { vi: 'Xuất PDF A4', en: 'A4 PDF export' },
    cells: {
      free: { vi: 'Có footer xác thực (watermark)', en: 'Verification footer (watermarked)' },
      'daily-limit': { vi: 'Có footer xác thực (watermark)', en: 'Verification footer (watermarked)' },
      monthly: { vi: 'Có footer xác thực (watermark)', en: 'Verification footer (watermarked)' },
      student: { vi: 'Có footer xác thực (watermark)', en: 'Verification footer (watermarked)' },
      yearly: { vi: 'Có footer xác thực (watermark)', en: 'Verification footer (watermarked)' },
      'pack-3': { vi: 'Có footer xác thực (watermark)', en: 'Verification footer (watermarked)' },
      lifetime: { vi: '✓ Sạch — không watermark', en: '✓ Clean — no watermark' },
    },
  },
  {
    feature: { vi: 'Quảng cáo tài trợ', en: 'Sponsorship ads' },
    cells: {
      free: { vi: 'Tối đa 1 vị trí cố định', en: 'At most 1 fixed slot' },
      'daily-limit': { vi: '✓ Không quảng cáo', en: '✓ Ad-free' },
      monthly: { vi: '✓ Không quảng cáo', en: '✓ Ad-free' },
      student: { vi: '✓ Không quảng cáo', en: '✓ Ad-free' },
      yearly: { vi: '✓ Không quảng cáo', en: '✓ Ad-free' },
      'pack-3': { vi: '✓ Không quảng cáo', en: '✓ Ad-free' },
      lifetime: { vi: '✓ Không quảng cáo', en: '✓ Ad-free' },
    },
  },
  {
    feature: { vi: 'Paid Sync API', en: 'Paid Sync API' },
    cells: {
      free: { vi: '— (add-on Feed Pass $9/năm)', en: '— (Feed Pass add-on $9/yr)' },
      'daily-limit': { vi: '10K req/tháng · đọc/sync', en: '10K req/mo · read/sync' },
      monthly: { vi: '10K req/tháng · đọc/sync', en: '10K req/mo · read/sync' },
      student: { vi: '50K req/tháng · đọc+ghi+webhook', en: '50K req/mo · read+write+webhooks' },
      yearly: { vi: '50K req/tháng · đọc+ghi+webhook', en: '50K req/mo · read+write+webhooks' },
      'pack-3': { vi: '50K req/tháng · đọc+ghi+webhook', en: '50K req/mo · read+write+webhooks' },
      lifetime: { vi: '150K req/tháng · đầy đủ', en: '150K req/mo · full' },
    },
  },
  {
    feature: { vi: 'Thiết bị / hồ sơ được cấp phép', en: 'Licensed devices / profiles' },
    cells: {
      free: { vi: '1 hồ sơ', en: '1 profile' },
      'daily-limit': { vi: '1 hồ sơ', en: '1 profile' },
      monthly: { vi: '1 hồ sơ', en: '1 profile' },
      student: { vi: '1 hồ sơ', en: '1 profile' },
      yearly: { vi: '1 hồ sơ', en: '1 profile' },
      'pack-3': { vi: '3 hồ sơ', en: '3 profiles' },
      lifetime: { vi: '1 hồ sơ', en: '1 profile' },
    },
  },
  {
    feature: { vi: 'Cập nhật & hỗ trợ', en: 'Updates & support' },
    cells: {
      free: { vi: 'Cập nhật đồng đều mọi gói', en: 'Same updates on every plan' },
      'daily-limit': { vi: 'Cập nhật đồng đều mọi gói', en: 'Same updates on every plan' },
      monthly: { vi: 'Cập nhật đồng đều mọi gói', en: 'Same updates on every plan' },
      student: { vi: 'Cập nhật đồng đều mọi gói', en: 'Same updates on every plan' },
      yearly: { vi: 'Cập nhật đồng đều mọi gói', en: 'Same updates on every plan' },
      'pack-3': { vi: 'Cập nhật đồng đều mọi gói', en: 'Same updates on every plan' },
      lifetime: { vi: 'Cập nhật đồng đều mọi gói', en: 'Same updates on every plan' },
    },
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
      setErrorMessage('Enter the license key from your payment receipt.');
      return;
    }

    const isValidPattern = /^PRO-[A-Z0-9]{4}-[A-Z0-9]{4,}$/.test(normalizedKey);

    if (!isValidPattern) {
      setErrorMessage('That license key is not valid for this plan.');
      return;
    }

    onActivateLicense({
      active: true,
      key: normalizedKey,
      email: googleProfile?.email || emailInput.trim() || 'local-profile@device',
      googleSub: googleProfile?.sub,
      plan: activeTier.name,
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

        {/* Full Benefits & Entitlements Comparison Table — flat 0px, zero shadows, CLS = 0 (static render) */}
        <div className="mt-4 space-y-2">
          <h4 className="m-0 text-xs font-bold text-[var(--ws-ink)]">
            {pick({
              vi: 'Bảng So Sánh Quyền Lợi Chi Tiết Từng Gói',
              en: 'Full Benefits & Entitlements Comparison Table',
            })}
          </h4>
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
                  vi: 'Bảng so sánh quyền lợi chi tiết từng gói PinNote: Miễn phí, Daily Limit, Monthly, Student/Educator, Yearly, 3-Devices/Profiles và Lifetime License',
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
                vi: 'Xuất PDF A4 sạch không watermark chỉ áp dụng cho Lifetime License; các gói còn lại (kể cả Pro trả phí) vẫn in được PDF với footer xác thực.',
                en: 'Clean watermark-free A4 PDF export is Lifetime License only; every other plan (including paid Pro) can still print/PDF with the verification footer.',
              })}
            </li>
            <li>
              {pick({
                vi: 'Gói 3-Devices/Profiles cấp phép 3 hồ sơ — quyền lợi gắn với tài khoản Google đã đăng nhập (đồng bộ PWA + Chrome Extension); số thiết bị chưa bị chặn kỹ thuật trong bản hiện tại.',
                en: 'The 3-Devices/Profiles plan licenses 3 profiles — entitlement binds to your signed-in Google account (PWA + Chrome Extension sync); device count is not technically enforced in the current build.',
              })}
            </li>
            <li>
              {pick({
                vi: 'Student / Educator áp dụng xác thực email học thuật khi kích hoạt; Daily Limit flash sale đến 23:59 ngày 11/12/2026 GMT+7 — mua bằng thẻ Polar hoặc đổi mã promo sau khi đăng nhập Google SSO, hết cửa sổ gói tự đóng như cũ.',
                en: 'Student / Educator uses academic email verification at activation; Daily Limit flash sale ends 23:59 on 11 Dec 2026 GMT+7 — buy by Polar card or redeem a promo code after Google SSO sign-in; when the window closes the plan closes as before.',
              })}
            </li>
          </ul>
        </div>
      </section>

      {/* Daily Limit — promo-code-only redemption (Google SSO required) */}
      {selectedPlan === 'daily-limit' && (
        <section className="bg-[var(--ws-surface)] border border-[#FBBC05] border-l-[3px] border-l-[#FBBC05] divide-y divide-[var(--ws-border)]" aria-label="Đổi mã promo daily limit · Redeem daily limit promo code">
          <div className="p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--ws-ink)]">
                <BadgePercent className="w-4 h-4 text-[#B06000]" />
                <span>
                  Daily Limit — flash sale thẻ Polar hoặc mã promo
                  <span className="block text-[9px] font-medium text-[#5F6368]">Flash sale by Polar card or promo code · $1 = {formatVndFromUsd(DAILY_LIMIT_PRICE_USD)}</span>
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
              Cửa sổ flash · Flash window: {formatGmt7(dailyLimitWindow.opensAtIso)} → {formatGmt7(dailyLimitWindow.closesAtIso)}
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
            ) : selectedPlan === 'daily-limit' && dailyLimitClosed ? (
              <div className="border border-[#FBBC05] bg-[#FEF7E0] p-3 space-y-1.5" role="status">
                <div className="text-xs font-bold text-[#202124]">
                  Flash sale Daily Limit $1 đã đóng
                  <span className="block text-[10px] font-medium text-[#444746]">The $1 Daily Limit flash sale has ended</span>
                </div>
                <p className="m-0 text-[11px] leading-relaxed text-[#3C4043]">
                  Cửa sổ flash đã hết 23:59 11-12-2026 GMT+7 — gói $1 ngừng bán như cũ. Hãy chọn gói khác bên trên.
                  <span className="block text-[10px] text-[#444746]">The flash window ended 23:59 11-12-2026 GMT+7 — the $1 plan is no longer sold, as before. Pick another plan above.</span>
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
            Paid via VietQR, Momo, Polar, or bank transfer? Submit your payment reference linked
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
