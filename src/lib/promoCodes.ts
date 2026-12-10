import type { PromoCodeEntry, PromoRedemptionEntry } from '../types/admin';

/**
 * `daily limit` plan window + promo-code rules.
 *
 * - Flash-sale window: 2026-12-10 06:32:00 → 2026-12-11 23:59:59 (GMT+7).
 *   Before/after the window the plan is unavailable (promo + card both close).
 * - During the window the $1 plan is purchasable via Polar card checkout
 *   AND redeemable by promo code; redemption requires a verified Google
 *   SSO session (`sub`). QR stays available only for partial-code remainders.
 * - Fixed FX for display: 1 USD = 27,000 VND.
 * - A fully-covering code (>=100% or >= $1 against the $1 plan) redeems for
 *   free; partial codes create a normal pending activation order so the
 *   remainder can be settled via the QR flow.
 */

export const USD_TO_VND_RATE = 27_000;
export const DAILY_LIMIT_PRICE_USD = 1;

/** 2026-12-10 06:32:00 GMT+7 */
export const DAILY_LIMIT_WINDOW_START_ISO = '2026-12-10T06:32:00+07:00';
/** Flash sale ends end-of-day 11/12/2026 GMT+7; after this the plan reverts to unavailable. */
export const DAILY_LIMIT_WINDOW_END_ISO = '2026-12-11T23:59:59+07:00';

/** Formats an ISO instant as `dd-mm-yyyy hh:mm:ss GMT+7` (Asia/Ho_Chi_Minh). */
export function formatGmt7(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('day')}-${get('month')}-${get('year')} ${get('hour')}:${get('minute')}:${get('second')} GMT+7`;
}

export function formatVndFromUsd(usd: number): string {
  return `${Math.round(usd * USD_TO_VND_RATE).toLocaleString('en-US')} VND`;
}

export type DailyLimitWindowStatus = 'upcoming' | 'open' | 'closed';

export function getDailyLimitWindowState(now: Date = new Date()): {
  status: DailyLimitWindowStatus;
  opensAtIso: string;
  closesAtIso: string;
  secondsToOpen: number;
  secondsToClose: number;
} {
  const opensAt = Date.parse(DAILY_LIMIT_WINDOW_START_ISO);
  const closesAt = Date.parse(DAILY_LIMIT_WINDOW_END_ISO);
  const t = now.getTime();
  if (t < opensAt) {
    return {
      status: 'upcoming',
      opensAtIso: DAILY_LIMIT_WINDOW_START_ISO,
      closesAtIso: DAILY_LIMIT_WINDOW_END_ISO,
      secondsToOpen: Math.floor((opensAt - t) / 1000),
      secondsToClose: 0,
    };
  }
  if (t > closesAt) {
    return {
      status: 'closed',
      opensAtIso: DAILY_LIMIT_WINDOW_START_ISO,
      closesAtIso: DAILY_LIMIT_WINDOW_END_ISO,
      secondsToOpen: 0,
      secondsToClose: 0,
    };
  }
  return {
    status: 'open',
    opensAtIso: DAILY_LIMIT_WINDOW_START_ISO,
    closesAtIso: DAILY_LIMIT_WINDOW_END_ISO,
    secondsToOpen: 0,
    secondsToClose: Math.floor((closesAt - t) / 1000),
  };
}

export const PROMO_TARGET_OPTIONS: readonly { value: string; vi: string; en: string }[] = [
  { value: 'all', vi: 'Tất cả người dùng đã đăng nhập', en: 'All signed-in users' },
  { value: 'guest_sso_eligible', vi: 'Khách đã đăng nhập Google SSO (chưa có gói trả phí)', en: 'Google SSO guests without a paid plan' },
  { value: 'free', vi: 'Gói miễn phí', en: 'Free tier' },
  { value: 'pro_monthly', vi: 'Pro hằng tháng', en: 'Pro Monthly' },
  { value: 'pro_yearly', vi: 'Pro theo năm', en: 'Pro Yearly' },
  { value: 'student', vi: 'Học sinh / Giáo dục', en: 'Student / Educator' },
  { value: 'lifetime', vi: 'Trọn đời', en: 'Lifetime' },
] as const;

export type PromoUserSegment =
  | 'guest_sso_eligible'
  | 'free'
  | 'pro_monthly'
  | 'pro_yearly'
  | 'student'
  | 'lifetime';

export function promoTargetMatches(
  targetUserType: string,
  segment: PromoUserSegment | null,
  signedIn: boolean
): boolean {
  if (!signedIn || !segment) return false;
  if (targetUserType === 'all') return true;
  if (targetUserType === 'guest_sso_eligible') return segment === 'free' || segment === 'guest_sso_eligible';
  return targetUserType === segment;
}

export function promoDiscountUsdValue(promo: PromoCodeEntry, planPriceUsd = DAILY_LIMIT_PRICE_USD): number {
  if (promo.discountType === 'percent') return (planPriceUsd * promo.discountValue) / 100;
  return promo.discountValue;
}

export function promoCoversFully(promo: PromoCodeEntry, planPriceUsd = DAILY_LIMIT_PRICE_USD): boolean {
  if (promo.discountType === 'percent') return promo.discountValue >= 100;
  return promo.discountValue >= planPriceUsd;
}

export function normalizePromoCode(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, '-');
}

/** Generates an 8-char random suffix with at least one letter and one digit. */
export function generatePromoCodeString(prefix = 'DAILY'): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = () => alphabet[Math.floor(Math.random() * alphabet.length)];
  for (;;) {
    const chars = Array.from({ length: 8 }, pick);
    const hasLetter = chars.some((c) => /[A-Z]/.test(c));
    const hasDigit = chars.some((c) => /[0-9]/.test(c));
    if (hasLetter && hasDigit) {
      const cleanPrefix = (prefix || 'DAILY').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'DAILY';
      return `${cleanPrefix}-${chars.join('')}`;
    }
  }
}

export type PromoValidationResult =
  | { ok: true; promo: PromoCodeEntry; discountUsd: number; coversFully: boolean }
  | { ok: false; reasonVi: string; reasonEn: string };

export function validatePromoRedemption(params: {
  codeInput: string;
  codes: readonly PromoCodeEntry[];
  redemptions: readonly PromoRedemptionEntry[];
  sub: string | null;
  segment: PromoUserSegment | null;
  now?: Date;
  /** Plan price the discount is measured against (defaults to the $1 Daily Limit price). */
  planPriceUsd?: number;
  /**
   * When false, the Daily Limit flash window is NOT enforced — used by the
   * dedicated /checkout page to preview/apply campaign codes on any plan.
   * Daily Limit redemption on /pricing keeps the window gate (default true).
   */
  requireDailyWindow?: boolean;
}): PromoValidationResult {
  const now = params.now ?? new Date();
  const fail = (vi: string, en: string): PromoValidationResult => ({ ok: false, reasonVi: vi, reasonEn: en });

  if (!params.sub) {
    return fail(
      'Bạn cần đăng nhập Google SSO thành công trước khi đổi mã.',
      'You must complete Google SSO sign-in before redeeming a code.'
    );
  }
  const windowState = params.requireDailyWindow === false
    ? { status: 'open' as const, opensAtIso: DAILY_LIMIT_WINDOW_START_ISO, closesAtIso: DAILY_LIMIT_WINDOW_END_ISO, secondsToOpen: 0, secondsToClose: 0 }
    : getDailyLimitWindowState(now);
  if (windowState.status === 'upcoming') {
    return fail(
      `Gói daily limit chưa mở — mở lúc ${formatGmt7(windowState.opensAtIso)}.`,
      `The daily limit plan is not open yet — opens ${formatGmt7(windowState.opensAtIso)}.`
    );
  }
  if (windowState.status === 'closed') {
    return fail(
      `Cửa sổ daily limit đã đóng lúc ${formatGmt7(windowState.closesAtIso)}.`,
      `The daily limit window closed on ${formatGmt7(windowState.closesAtIso)}.`
    );
  }

  const normalized = normalizePromoCode(params.codeInput);
  if (!normalized) {
    return fail('Vui lòng nhập mã promo. · Please enter a promo code.', 'Please enter a promo code.');
  }
  const promo = params.codes.find((c) => normalizePromoCode(c.code) === normalized);
  if (!promo) {
    return fail('Mã promo không tồn tại. · This promo code does not exist.', 'This promo code does not exist.');
  }
  if (promo.status !== 'active') {
    return fail(
      'Mã promo đã bị thu hồi nên không dùng được nữa. · This promo code was revoked and can no longer be used.',
      'This promo code was revoked and can no longer be used.'
    );
  }
  const startsAt = Date.parse(promo.startsAt);
  const expiresAt = Date.parse(promo.expiresAt);
  if (!Number.isNaN(startsAt) && now.getTime() < startsAt) {
    return fail(
      `Mã này chưa bắt đầu hiệu lực (từ ${formatGmt7(promo.startsAt)}). · This code is not active yet (from ${formatGmt7(promo.startsAt)}).`,
      `This code is not active yet (from ${formatGmt7(promo.startsAt)}).`
    );
  }
  if (!Number.isNaN(expiresAt) && now.getTime() > expiresAt) {
    return fail(
      `Mã đã hết hạn lúc ${formatGmt7(promo.expiresAt)}. · This code expired on ${formatGmt7(promo.expiresAt)}.`,
      `This code expired on ${formatGmt7(promo.expiresAt)}.`
    );
  }
  if (!promoTargetMatches(promo.targetUserType, params.segment, Boolean(params.sub))) {
    return fail(
      'Mã này không áp dụng cho loại tài khoản của bạn. · This code does not apply to your account type.',
      'This code does not apply to your account type.'
    );
  }
  const perUserCount = params.redemptions.filter((r) => r.promoId === promo.id && r.sub === params.sub).length;
  if (perUserCount >= promo.perUserLimit) {
    return fail(
      'Bạn đã dùng mã này đủ số lần tối đa. · You have already used this code up to its per-user limit.',
      'You have already used this code up to its per-user limit.'
    );
  }
  const globalCount = params.redemptions.filter((r) => r.promoId === promo.id).length;
  if (promo.globalCap !== null && promo.globalCap !== undefined && globalCount >= promo.globalCap) {
    return fail(
      'Mã này đã hết lượt dùng toàn cục. · This code has reached its global redemption cap.',
      'This code has reached its global redemption cap.'
    );
  }

  const planPriceUsd = params.planPriceUsd ?? DAILY_LIMIT_PRICE_USD;
  return {
    ok: true,
    promo,
    discountUsd: promoDiscountUsdValue(promo, planPriceUsd),
    coversFully: promoCoversFully(promo, planPriceUsd),
  };
}

export type PromoDisplayStatus = 'active' | 'revoked' | 'expired' | 'upcoming';

export function promoDisplayStatus(
  promo: PromoCodeEntry,
  now: Date = new Date()
): PromoDisplayStatus {
  if (promo.status === 'revoked') return 'revoked';
  const t = now.getTime();
  const startsAt = Date.parse(promo.startsAt);
  const expiresAt = Date.parse(promo.expiresAt);
  if (!Number.isNaN(expiresAt) && t > expiresAt) return 'expired';
  if (!Number.isNaN(startsAt) && t < startsAt) return 'upcoming';
  return 'active';
}
