import type { PricingPlanId } from '../types/notes';
import type { PlanTier } from '../types/admin';

/** Bilingual cell text — Vietnamese first, English paired (dual-language gate). */
export interface BilingualText {
  vi: string;
  en: string;
}

export type PricingCategory = 'subscription' | 'one-time-promo';

export interface PricingTier {
  id: PricingPlanId;
  name: BilingualText;
  price: string;
  period: BilingualText;
  billingNote: BilingualText;
  /** One-line value hook, readable in ~1 second (PRM-179). */
  hook: BilingualText;
  /** Concise benefit bullets, shared by Pricing cards and Checkout summary. */
  bullets: BilingualText[];
  /** Separated Free / A4 PDF note so core Pro benefits stay scannable. */
  pdfNote: BilingualText;
  amountUsd: number;
  mappedAdminTier: Exclude<PlanTier, 'Free'>;
  tag?: { text: BilingualText; bg: string; color: string };
  category: PricingCategory;
}


export const PRICING_TIERS: PricingTier[] = [
  {
    id: 'yearly',
    name: { vi: 'Theo năm', en: 'Yearly' },
    price: '$4',
    period: { vi: '/tháng', en: '/mo' },
    billingNote: { vi: '$48 thanh toán theo năm · Tiết kiệm 20%', en: '$48 billed yearly · Save 20%' },
    hook: { vi: 'Trọn bộ Pro cả năm với giá tốt nhất.', en: 'Full Pro for the year, at our best price.' },
    bullets: [
      { vi: 'Focus Mode + Split Preview', en: 'Focus Mode + Split Preview' },
      { vi: '6 giao diện · snapshot mã hoá AES-256', en: '6 themes · AES-256 encrypted snapshots' },
      { vi: 'Không quảng cáo · Paid Sync API 50K req/tháng', en: 'Ad-free · Paid Sync API 50K req/mo' },
    ],
    pdfNote: { vi: 'PDF A4 có footer xác thực — bản sạch không watermark chỉ ở Lifetime.', en: 'A4 PDF comes with a verification footer — watermark-free export is Lifetime only.' },
    amountUsd: 48,
     mappedAdminTier: 'Pro Yearly',
    category: 'subscription',
    tag: { text: { vi: 'ƯU ĐÃI NHẤT', en: 'BEST VALUE' }, bg: '#34A853', color: '#FFFFFF' },
  },
  {
    id: 'monthly',
    name: { vi: 'Hằng tháng', en: 'Monthly' },
    price: '$5',
    period: { vi: '/tháng', en: '/mo' },
    billingNote: { vi: 'Thanh toán hằng tháng', en: 'Billed monthly' },
    hook: { vi: 'Trọn bộ Pro theo tháng, huỷ bất cứ lúc nào.', en: 'Full Pro by the month. Cancel anytime.' },
    bullets: [
      { vi: 'Focus Mode + Split Preview', en: 'Focus Mode + Split Preview' },
      { vi: '6 giao diện · snapshot mã hoá AES-256', en: '6 themes · AES-256 encrypted snapshots' },
      { vi: 'Không quảng cáo · Paid Sync API 10K req/tháng', en: 'Ad-free · Paid Sync API 10K req/mo' },
    ],
    pdfNote: { vi: 'PDF A4 có footer xác thực — bản sạch không watermark chỉ ở Lifetime.', en: 'A4 PDF comes with a verification footer — watermark-free export is Lifetime only.' },
    amountUsd: 5,
     mappedAdminTier: 'Pro Monthly',
    category: 'subscription',
  },
  {
    id: 'pack-3',
    name: { vi: '3 thiết bị / hồ sơ', en: '3-Devices / Profiles' },
    price: '$5',
    period: { vi: '/tháng', en: '/mo' },
    billingNote: { vi: '$60 thanh toán theo năm · 3 hồ sơ', en: '$60 billed yearly · 3 profiles' },
    hook: { vi: 'Pro cả năm cho 3 hồ sơ trên một tài khoản Google.', en: 'Pro Yearly for 3 profiles on one Google account.' },
    bullets: [
      { vi: 'Cấp phép 3 hồ sơ theo tài khoản của bạn', en: 'Licenses 3 profiles tied to your account' },
      { vi: 'Toàn bộ quyền lợi Pro cả năm', en: 'Every Pro Yearly benefit' },
      { vi: 'Paid Sync API 50K req/tháng', en: 'Paid Sync API 50K req/mo' },
    ],
    pdfNote: { vi: 'PDF A4 có footer xác thực — bản sạch không watermark chỉ ở Lifetime.', en: 'A4 PDF comes with a verification footer — watermark-free export is Lifetime only.' },
    amountUsd: 60,
     mappedAdminTier: 'Pro Yearly',
    category: 'subscription',
    tag: { text: { vi: 'NHIỀU HỒ SƠ', en: 'MULTI' }, bg: '#4285F4', color: '#FFFFFF' },
  },
  {
    id: 'student',
    name: { vi: 'Học sinh / Giáo viên', en: 'Student / Educator' },
    price: '$18',
    period: { vi: '/năm', en: '/yr' },
    billingNote: { vi: 'Thanh toán theo năm', en: 'Billed yearly' },
    hook: { vi: 'Trọn bộ Pro cả năm với giá học thuật $18/năm.', en: 'Every Pro Yearly benefit at the $18/yr academic price.' },
    bullets: [
      { vi: 'Toàn bộ quyền lợi Pro cả năm', en: 'Every Pro Yearly benefit' },
      { vi: 'Xác thực bằng email *.edu / *.edu.vn', en: 'Verified with a *.edu / *.edu.vn email' },
      { vi: 'Paid Sync API 50K req/tháng', en: 'Paid Sync API 50K req/mo' },
    ],
    pdfNote: { vi: 'PDF A4 có footer xác thực — bản sạch không watermark chỉ ở Lifetime.', en: 'A4 PDF comes with a verification footer — watermark-free export is Lifetime only.' },
    amountUsd: 18,
     mappedAdminTier: 'Pro Yearly',
    category: 'subscription',
  },
  {
    id: 'daily-limit',
    name: { vi: 'Flash $1', en: 'Daily Limit' },
    price: '$1',
    period: { vi: '/flash', en: '/flash' },
    billingNote: { vi: 'Thanh toán một lần · Đến 23:59 11-12-2026 GMT+7', en: 'One-time payment · Until 23:59 11-12-2026 GMT+7' },
    hook: { vi: 'Flash $1 — mở khoá trọn bộ Pro trong cửa sổ khuyến mãi.', en: '$1 flash — unlock full Pro while the window is open.' },
    bullets: [
      { vi: 'Trọn bộ quyền lợi Pro trong đợt flash', en: 'Full Pro benefits during the flash window' },
      { vi: 'Không quảng cáo · Focus Mode · 6 giao diện', en: 'Ad-free · Focus Mode · 6 themes' },
      { vi: 'Thanh toán thẻ Polar hoặc đổi mã promo', en: 'Pay by Polar card or redeem a promo code' },
    ],
    pdfNote: { vi: 'PDF A4 có footer xác thực — bản sạch không watermark chỉ ở Lifetime.', en: 'A4 PDF comes with a verification footer — watermark-free export is Lifetime only.' },
    amountUsd: 1,
     mappedAdminTier: 'Pro Monthly',
    category: 'one-time-promo',
    tag: { text: { vi: 'KHUYẾN MÃI', en: 'PROMO' }, bg: '#FBBC05', color: '#202124' },
  },
  {
    id: 'lifetime',
    name: { vi: 'Trọn đời', en: 'Lifetime License' },
    price: '$99',
    period: { vi: 'một lần', en: 'once' },
    billingNote: { vi: 'Thanh toán một lần · Pro vĩnh viễn', en: 'One-time · Permanent Pro' },
    hook: { vi: 'Mọi quyền lợi Pro — trả một lần, dùng mãi mãi.', en: 'Every Pro benefit — pay once, yours forever.' },
    bullets: [
      { vi: 'Trọn bộ quyền lợi Pro vĩnh viễn', en: 'Every Pro benefit, forever' },
      { vi: 'Xuất PDF A4 sạch, không watermark', en: 'Clean A4 PDF with no watermark' },
      { vi: 'Paid Sync API 150K req/tháng — đầy đủ', en: 'Paid Sync API 150K req/mo — full access' },
    ],
    pdfNote: { vi: 'PDF A4 sạch không watermark đã bao gồm trong gói Lifetime.', en: 'Watermark-free A4 PDF is included with Lifetime.' },
    amountUsd: 99,
     mappedAdminTier: 'Lifetime',
    category: 'one-time-promo',
    tag: { text: { vi: 'VĨNH VIỄN', en: 'FOREVER' }, bg: '#FBBC05', color: '#202124' },
  },
];


export const COMPARISON_COLUMNS: Array<{ id: string; name: BilingualText; price: BilingualText }> = [
  { id: 'free', name: { vi: 'Miễn phí', en: 'Free' }, price: { vi: '$0 · mãi mãi', en: '$0 · forever' } },
  { id: 'daily-limit', name: { vi: 'Flash $1', en: 'Daily Limit' }, price: { vi: '$1 · flash 2 ngày', en: '$1 · 2-day flash' } },
  { id: 'monthly', name: { vi: 'Hằng tháng', en: 'Monthly' }, price: { vi: '$5 / tháng', en: '$5 / month' } },
  { id: 'student', name: { vi: 'Học sinh / Giáo viên', en: 'Student / Educator' }, price: { vi: '$18 / năm', en: '$18 / year' } },
  { id: 'yearly', name: { vi: 'Theo năm', en: 'Yearly' }, price: { vi: '$48 / năm', en: '$48 / year' } },
  { id: 'pack-3', name: { vi: '3 thiết bị / hồ sơ', en: '3-Devices / Profiles' }, price: { vi: '$60 / năm', en: '$60 / year' } },
  { id: 'lifetime', name: { vi: 'Trọn đời', en: 'Lifetime License' }, price: { vi: '$99 · một lần', en: '$99 · one-time' } },
];

/**
 * Entitlements comparison matrix — audited against the real codebase:
 * slash commands + Ghost Text, unlimited local 3-note folders, dual/single
 * workspaces, Word-Break and direct TXT/JSON export are free for everyone;
 * Focus Mode + Split Preview, 6 themes, AES-256 snapshots, ad-free and the
 * Paid Sync API are the real Pro gates; clean (watermark-free) A4 PDF is
 * Lifetime-only; no Pomodoro timer is included.
 */
export const COMPARISON_ROWS: Array<{ feature: BilingualText; cells: Record<string, BilingualText> }> = [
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
    feature: { vi: 'Hẹn giờ Pomodoro', en: 'Pomodoro Focus Timer' },
    cells: {
      free: { vi: '— Chưa bao gồm', en: '— Not included' },
      'daily-limit': { vi: '— Chưa bao gồm', en: '— Not included' },
      monthly: { vi: '— Chưa bao gồm', en: '— Not included' },
      student: { vi: '— Chưa bao gồm', en: '— Not included' },
      yearly: { vi: '— Chưa bao gồm', en: '— Not included' },
      'pack-3': { vi: '— Chưa bao gồm', en: '— Not included' },
      lifetime: { vi: '— Chưa bao gồm', en: '— Not included' },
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

/** Localized display label for a stored planTier enum value (badges/sentences). */
export function formatPlanTierLabel(planTier: string | null | undefined, locale: 'vi' | 'en'): string {
  switch (planTier) {
    case 'Pro Yearly': return locale === 'vi' ? 'Pro theo năm' : 'Pro Yearly';
    case 'Pro Monthly': return locale === 'vi' ? 'Pro hằng tháng' : 'Pro Monthly';
    case 'Lifetime': return locale === 'vi' ? 'Trọn đời' : 'Lifetime';
    case 'Free': return locale === 'vi' ? 'Miễn phí' : 'Free';
    default: return String(planTier || (locale === 'vi' ? 'Miễn phí' : 'Free'));
  }
}

export function getPricingTier(id: string | null | undefined): PricingTier {
  return PRICING_TIERS.find((t) => t.id === id) ?? PRICING_TIERS[0];
}

export function isPricingPlanId(value: string | null | undefined): value is PricingPlanId {
  return PRICING_TIERS.some((t) => t.id === value);
}

/** Short plan code used in the VietQR transfer memo (`SHDAY <PLAN> <SHORT_USER_ID>`). */
export const PLAN_MEMO_CODE: Record<PricingPlanId, string> = {
  monthly: 'MONTHLY',
  yearly: 'YEARLY',
  'pack-3': 'PACK3',
  student: 'STUDENT',
  lifetime: 'LIFETIME',
  'daily-limit': 'DAILY',
};
