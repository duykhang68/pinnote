import React from 'react';
import { ArrowRight, Check, Crown, Minus, ShieldCheck } from 'lucide-react';
import { SectionPanel } from './layout/SiteLayout';
import { PRICING_TIERS, type PricingTier } from '../lib/pricingCatalog';
import { FALLBACK_RETENTION_TIERS } from '../lib/retention';

/**
 * Monetization Blueprint — the public, sanitized edition of the internal
 * `money.md` (repo root), rendered as a sub-section of /branding-identity
 * (#monetization-blueprint).
 *
 * Public-safety rule: business model only. No environment variable names,
 * D1 table names, admin routes, webhook internals, revenue figures or open
 * risks — those stay in money.md. Prices and retention tiers are read live
 * from `PRICING_TIERS` / `FALLBACK_RETENTION_TIERS`, so this page can never
 * drift from the real catalog. Flat UI: 0px corners, 1px hairlines, fixed
 * heights (CLS = 0), one locale at a time via `pick`.
 */

export const MONETIZATION_BLUEPRINT_ANCHOR = 'monetization-blueprint';

type Locale = 'vi' | 'en';

interface MonetizationBlueprintSectionProps {
  locale: Locale;
  onOpenPricing?: () => void;
}

type BillingCycle = 'month' | 'year' | 'once' | 'flash';

const CYCLE: Record<PricingTier['id'], BillingCycle> = {
  monthly: 'month',
  yearly: 'year',
  'pack-3': 'year',
  student: 'year',
  lifetime: 'once',
  'daily-limit': 'flash',
};

const COLOR = {
  ink: '#202124',
  muted: '#5F6368',
  border: '#DADCE0',
  canvas: '#F8F9FA',
  blue: '#4285F4',
  emerald: '#137333',
  green: '#34A853',
  amber: '#FBBC05',
} as const;

/** First-12-months cost: monthly × 12, yearly plans once, one-time once. */
function firstYearUsd(tier: PricingTier): number {
  return CYCLE[tier.id] === 'month' ? tier.amountUsd * 12 : tier.amountUsd;
}

function usd(value: number): string {
  return Number.isInteger(value) ? `$${value}` : `$${value.toFixed(2)}`;
}

const BlockHeading: React.FC<{ index: string; title: string; note?: string }> = ({ index, title, note }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
    <h3 className="m-0 flex items-baseline gap-2 text-sm font-bold text-[var(--ws-ink)]">
      <span className="font-mono-num text-[11px] font-bold text-[var(--ws-accent)]">{index}</span>
      <span>{title}</span>
    </h3>
    {note ? <span className="text-[10px] font-semibold text-[var(--ws-muted)]">{note}</span> : null}
  </div>
);

const AsciiFigure: React.FC<{ art: string; label: string }> = ({ art, label }) => (
  <figure className="m-0 border border-[var(--ws-border)] bg-[var(--ws-canvas)]">
    <pre
      role="img"
      aria-label={label}
      className="m-0 overflow-x-auto px-3 py-3 font-mono-num text-[10.5px] leading-[1.45] text-[var(--ws-ink)] whitespace-pre"
    >
      {art}
    </pre>
  </figure>
);

export const MonetizationBlueprintSection: React.FC<MonetizationBlueprintSectionProps> = ({
  locale,
  onOpenPricing,
}) => {
  const pick = (vi: string, en: string) => (locale === 'vi' ? vi : en);
  const name = (tier: PricingTier) => (locale === 'vi' ? tier.name.vi : tier.name.en);

  const byId = (id: PricingTier['id']) => PRICING_TIERS.find((tier) => tier.id === id);
  const monthly = byId('monthly');
  const yearly = byId('yearly');
  const lifetime = byId('lifetime');
  const student = byId('student');
  const paidCount = PRICING_TIERS.length;
  const breakEvenVsMonthly = monthly && lifetime ? Math.ceil(lifetime.amountUsd / monthly.amountUsd) : null;
  const breakEvenVsYearly = yearly && lifetime ? lifetime.amountUsd / yearly.amountUsd : null;
  const yearlySaving = monthly && yearly ? Math.round((1 - yearly.amountUsd / (monthly.amountUsd * 12)) * 100) : null;

  const ladder = [...PRICING_TIERS].sort((a, b) => firstYearUsd(a) - firstYearUsd(b));
  const ladderMax = Math.max(...ladder.map(firstYearUsd), 1);

  const cycleLabel = (cycle: BillingCycle) =>
    ({
      month: pick('theo tháng', 'monthly'),
      year: pick('theo năm', 'yearly'),
      once: pick('một lần', 'one-time'),
      flash: pick('đợt khuyến mãi', 'promo window'),
    })[cycle];

  const kpis = [
    {
      label: pick('Gói trả phí', 'Paid plans'),
      value: String(paidCount),
      note: pick('Đọc trực tiếp từ bảng giá đang chạy', 'Read live from the running catalog'),
    },
    {
      label: pick('Theo năm tiết kiệm', 'Yearly saves'),
      value: yearlySaving !== null ? `${yearlySaving}%` : '—',
      note: pick('So với trả theo tháng trong 12 tháng', 'Versus paying monthly for 12 months'),
    },
    {
      label: pick('Giá học thuật', 'Academic price'),
      value: student ? `${usd(student.amountUsd)}` : '—',
      note: pick('Mỗi năm · email .edu / .edu.vn', 'Per year · .edu / .edu.vn email'),
    },
    {
      label: pick('Trọn đời hoà vốn', 'Lifetime break-even'),
      value: breakEvenVsMonthly !== null ? pick(`${breakEvenVsMonthly} tháng`, `${breakEvenVsMonthly} mo`) : '—',
      note:
        breakEvenVsYearly !== null
          ? pick(
              `So với gói tháng · ${breakEvenVsYearly.toFixed(1)} năm so với gói năm`,
              `Versus Monthly · ${breakEvenVsYearly.toFixed(1)} yrs versus Yearly`,
            )
          : '',
    },
  ];

  type Cell = 'yes' | 'no' | string;
  const matrix: Array<{ feature: string; free: Cell; pro: Cell; lifetime: Cell }> = [
    { feature: pick('Ghi chú Markdown · lệnh “/” · Ghost Text', 'Markdown notes · “/” commands · Ghost Text'), free: 'yes', pro: 'yes', lifetime: 'yes' },
    { feature: pick('Bố cục 1 và 2 màn hình', 'Single and dual-screen layouts'), free: 'yes', pro: 'yes', lifetime: 'yes' },
    { feature: pick('Trò chơi Word-Break', 'Word-Break game'), free: 'yes', pro: 'yes', lifetime: 'yes' },
    { feature: pick('Focus Mode + Split Preview', 'Focus Mode + Split Preview'), free: 'no', pro: 'yes', lifetime: 'yes' },
    { feature: pick('6 giao diện không gian làm việc', '6 workspace themes'), free: pick('1 giao diện', '1 theme'), pro: 'yes', lifetime: 'yes' },
    { feature: pick('Snapshot mã hoá AES-256', 'AES-256 encrypted snapshots'), free: 'no', pro: 'yes', lifetime: 'yes' },
    { feature: pick('Không quảng cáo', 'Ad-free'), free: pick('Tối đa 1 vị trí', 'At most 1 slot'), pro: 'yes', lifetime: 'yes' },
    { feature: pick('Paid Sync API (req/tháng)', 'Paid Sync API (req/mo)'), free: 'no', pro: '10K–50K', lifetime: '150K' },
    { feature: pick('Xuất PDF A4 không watermark', 'Watermark-free A4 PDF'), free: 'no', pro: 'no', lifetime: 'yes' },
  ];

  const renderCell = (value: Cell) => {
    if (value === 'yes') {
      return (
        <span className="inline-flex items-center justify-center" aria-label={pick('Có', 'Included')}>
          <Check className="w-3.5 h-3.5" style={{ color: COLOR.emerald }} aria-hidden="true" />
        </span>
      );
    }
    if (value === 'no') {
      return (
        <span className="inline-flex items-center justify-center" aria-label={pick('Không', 'Not included')}>
          <Minus className="w-3.5 h-3.5" style={{ color: COLOR.border }} aria-hidden="true" />
        </span>
      );
    }
    return <span className="font-mono-num text-[10px] font-bold text-[var(--ws-ink)]">{value}</span>;
  };

  const paymentFlow = pick(
    [
      ' NGƯỜI DÙNG           PINNOTE (server)        POLAR',
      ' ----------           ----------------        -----',
      ' /pricing',
      '    |  chọn gói',
      '    v',
      ' /checkout --------> tạo phiên thanh toán --> Thẻ',
      '                                               Apple Pay',
      '                                               Google Pay',
      '                                                  |',
      '                   <---- webhook có chữ ký -------+',
      '                     |',
      '                     |  1. kiểm chữ ký',
      '                     |  2. mỗi sự kiện xử lý đúng 1 lần',
      '                     v',
      '              sổ thanh toán (server)',
      '                     |',
      '                     v',
      ' Pro mở khoá <---- quyền lợi cập nhật trên mọi thiết bị',
    ].join('\n'),
    [
      ' USER                 PINNOTE (server)        POLAR',
      ' ----                 ----------------        -----',
      ' /pricing',
      '    |  pick a plan',
      '    v',
      ' /checkout --------> create checkout -------> Card',
      '                                               Apple Pay',
      '                                               Google Pay',
      '                                                  |',
      '                   <---- signed webhook ----------+',
      '                     |',
      '                     |  1. verify signature',
      '                     |  2. each event handled exactly once',
      '                     v',
      '              payment ledger (server)',
      '                     |',
      '                     v',
      ' Pro unlocked <--- entitlement synced to every device',
    ].join('\n'),
  );

  const adWireframe = pick(
    [
      '+--------------------------------------+',
      '| PN  Quick  +   VI/EN   cloud   FREE  |',
      '+--------------------------------------+',
      '|                                      |',
      '|   Trình soạn ghi chú                 |',
      '|   (không bao giờ có quảng cáo)       |',
      '|                                      |',
      '+--------------------------------------+',
      '| [ Tài trợ · 320x50 ]                 | <- tối đa 1',
      '+--------------------------------------+',
      '| Ghi chú | Trò chơi | Tập trung | Pro |',
      '+--------------------------------------+',
    ].join('\n'),
    [
      '+--------------------------------------+',
      '| PN  Quick  +   VI/EN   cloud   FREE  |',
      '+--------------------------------------+',
      '|                                      |',
      '|   Note editor                        |',
      '|   (never carries an ad)              |',
      '|                                      |',
      '+--------------------------------------+',
      '| [ Sponsored · 320x50 ]               | <- max 1',
      '+--------------------------------------+',
      '| Notes | Game | Focus | Backup | Pro  |',
      '+--------------------------------------+',
    ].join('\n'),
  );

  const entitlementSteps = [
    {
      title: pick('Quản trị viên', 'Administrator'),
      body: pick('Tài khoản quản trị luôn có Pro để vận hành và kiểm thử.', 'Admin accounts always hold Pro to operate and test.'),
      tone: COLOR.emerald,
    },
    {
      title: pick('Đơn đã thanh toán, còn hạn', 'Paid order, still valid'),
      body: pick(
        'Đơn trả tiền chưa bị hoàn hay thu hồi và chưa hết hạn, khớp theo tài khoản Google.',
        'A paid order that is not refunded, revoked or expired, matched to the Google account.',
      ),
      tone: COLOR.blue,
    },
    {
      title: pick('Pro dùng thử từ thời gian chơi', 'Pro trial earned by playing'),
      body: pick('Thời gian chơi đổi thành Pro dùng thử, cộng dồn nếu còn hạn.', 'Play time redeemed as a Pro trial, stacking onto any remaining trial.'),
      tone: COLOR.amber,
    },
    {
      title: pick('Miễn phí', 'Free'),
      body: pick('Mọi tính năng cốt lõi để ghi chú vẫn dùng được mãi mãi.', 'Every core note-taking feature stays available forever.'),
      tone: COLOR.border,
    },
  ];

  const retentionMax = Math.max(...FALLBACK_RETENTION_TIERS.map((t) => t.costSeconds), 1);
  const playTime = (seconds: number) => {
    if (seconds < 3600) return pick(`${Math.round(seconds / 60)} phút chơi`, `${Math.round(seconds / 60)} min of play`);
    const hours = Math.round(seconds / 3600);
    return pick(`${hours} giờ chơi`, `${hours} h of play`);
  };

  const funnel = [
    { label: pick('Thấy cổng Pro', 'Sees a Pro gate'), width: 100, side: 'client' as const },
    { label: pick('Bấm nâng cấp', 'Clicks upgrade'), width: 72, side: 'client' as const },
    { label: pick('Mở trang thanh toán', 'Starts checkout'), width: 48, side: 'client' as const },
    { label: pick('Thanh toán xong', 'Checkout complete'), width: 30, side: 'server' as const },
  ];

  const principles = [
    pick('Đo lường không bao giờ được chặn hay làm vỡ luồng thanh toán.', 'Telemetry never blocks or breaks the payment flow.'),
    pick('Doanh thu và quyền Pro chỉ do server xác nhận, không tin số liệu từ trình duyệt.', 'Revenue and Pro access are confirmed by the server only, never by browser data.'),
    pick('Mỗi sự kiện thanh toán được xử lý đúng một lần; lỗi thì để cổng thanh toán gửi lại.', 'Each payment event is processed exactly once; on failure the provider retries.'),
    pick('Không lưu thông tin thẻ; không ghi email hay IP vào dữ liệu đo lường.', 'No card data is stored; no email or IP goes into telemetry.'),
    pick('Ghi chú cốt lõi miễn phí mãi mãi — Pro bán thêm tiện ích, không khoá dữ liệu của bạn.', 'Core notes stay free forever — Pro sells extras, never holds your data hostage.'),
  ];

  return (
    <SectionPanel
      id={MONETIZATION_BLUEPRINT_ANCHOR}
      eyebrow={pick('MÔ HÌNH KIẾM TIỀN · #monetization-blueprint', 'MONETIZATION MODEL · #monetization-blueprint')}
      eyebrowTone="accent"
      title={pick('Bản thiết kế Kiếm tiền PinNote', 'PinNote Monetization Blueprint')}
      titleId="branding-monetization-title"
      className="border-[#202124] scroll-mt-24"
      actions={
        onOpenPricing ? (
          <button
            type="button"
            onClick={onOpenPricing}
            className="min-h-[34px] px-3 inline-flex items-center gap-1.5 bg-[#202124] text-white border border-[#202124] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
          >
            <span>{pick('Xem bảng giá', 'See pricing')}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : null
      }
    >
      <div className="space-y-6">
        <p lang={locale} className="m-0 text-xs leading-relaxed text-[var(--ws-muted)] max-w-[72ch] text-justify hyphens-auto">
          {pick(
            'PinNote kiếm tiền theo mô hình freemium minh bạch: ghi chú cốt lõi miễn phí mãi mãi, Pro bán thêm tiện ích tập trung, giao diện, sao lưu mã hoá và API. Đây là bản công khai của tài liệu nội bộ money.md — chỉ gồm mô hình kinh doanh; giá và mức thưởng bên dưới được đọc trực tiếp từ bảng giá đang chạy nên luôn khớp thực tế.',
            'PinNote runs a transparent freemium model: core notes are free forever, and Pro sells focus tools, themes, encrypted backups and API access. This is the public edition of the internal money.md document — business model only; the prices and rewards below are read live from the running catalog, so they always match reality.',
          )}
        </p>

        {/* KPI strip — fixed min-height cells, numbers in mono */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-l border-[var(--ws-border)]">
          {kpis.map((kpi) => (
            <div key={kpi.label} className="min-h-[88px] border-r border-b border-[var(--ws-border)] bg-[var(--ws-canvas)] px-3 py-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[var(--ws-muted)]">{kpi.label}</span>
              <strong className="block mt-0.5 font-mono-num text-xl font-bold text-[var(--ws-ink)]">{kpi.value}</strong>
              <span className="block text-[10.5px] leading-snug text-[var(--ws-muted)]">{kpi.note}</span>
            </div>
          ))}
        </div>

        {/* 01 — Value ladder: first-year cost bars */}
        <div className="space-y-2.5">
          <BlockHeading
            index="01"
            title={pick('Thang giá trị — chi phí 12 tháng đầu', 'Value ladder — first 12 months cost')}
            note={pick('Thanh dài = tốn hơn trong năm đầu', 'Longer bar = more spent in year one')}
          />
          <ul className="m-0 p-0 list-none border border-[var(--ws-border)] divide-y divide-[var(--ws-border)]">
            <li className="grid grid-cols-[minmax(0,9.5rem)_1fr_3.5rem] sm:grid-cols-[minmax(0,12rem)_1fr_4rem] items-center gap-3 px-3 min-h-[44px] bg-[var(--ws-canvas)]">
              <span className="text-[11px] font-bold text-[var(--ws-ink)]">{pick('Miễn phí', 'Free')}</span>
              <span className="text-[10.5px] text-[var(--ws-muted)]">{pick('Ghi chú cốt lõi, mãi mãi', 'Core notes, forever')}</span>
              <span className="font-mono-num text-xs font-bold text-right text-[var(--ws-ink)]">$0</span>
            </li>
            {ladder.map((tier) => {
              const cost = firstYearUsd(tier);
              const cycle = CYCLE[tier.id];
              const tone = tier.category === 'subscription' ? (tier.id === 'student' ? COLOR.green : COLOR.blue) : COLOR.amber;
              return (
                <li
                  key={tier.id}
                  className="grid grid-cols-[minmax(0,9.5rem)_1fr_3.5rem] sm:grid-cols-[minmax(0,12rem)_1fr_4rem] items-center gap-3 px-3 min-h-[52px]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[11px] font-bold text-[var(--ws-ink)]">{name(tier)}</span>
                    <span className="block truncate text-[10px] text-[var(--ws-muted)]">
                      {usd(tier.amountUsd)} · {cycleLabel(cycle)}
                    </span>
                  </span>
                  <span className="block h-[14px] bg-[var(--ws-canvas)] border border-[var(--ws-border)]" aria-hidden="true">
                    <span
                      className="block h-full"
                      style={{ width: `${Math.max(2, (cost / ladderMax) * 100)}%`, backgroundColor: tone }}
                    />
                  </span>
                  <span className="font-mono-num text-xs font-bold text-right text-[var(--ws-ink)]">{usd(cost)}</span>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-semibold text-[var(--ws-muted)]">
            {[
              { color: COLOR.blue, label: pick('Gói định kỳ', 'Subscription') },
              { color: COLOR.green, label: pick('Học thuật', 'Academic') },
              { color: COLOR.amber, label: pick('Một lần / khuyến mãi', 'One-time / promo') },
            ].map((legend) => (
              <span key={legend.label} className="inline-flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2.5" style={{ backgroundColor: legend.color }} aria-hidden="true" />
                {legend.label}
              </span>
            ))}
          </div>
        </div>

        {/* 02 — Free vs Pro matrix */}
        <div className="space-y-2.5">
          <BlockHeading index="02" title={pick('Ranh giới Miễn phí và Pro', 'The Free / Pro boundary')} />
          <div className="overflow-x-auto border border-[var(--ws-border)]">
            <table className="w-full min-w-[440px] border-collapse text-[11px]">
              <thead>
                <tr className="bg-[var(--ws-canvas)] text-[10px] uppercase tracking-wide text-[var(--ws-muted)]">
                  <th scope="col" className="text-left font-bold px-3 h-[34px] border-b border-[var(--ws-border)]">{pick('Tính năng', 'Feature')}</th>
                  <th scope="col" className="w-[84px] text-center font-bold px-2 border-b border-[var(--ws-border)]">{pick('Miễn phí', 'Free')}</th>
                  <th scope="col" className="w-[84px] text-center font-bold px-2 border-b border-[var(--ws-border)]">Pro</th>
                  <th scope="col" className="w-[84px] text-center font-bold px-2 border-b border-[var(--ws-border)]">{pick('Trọn đời', 'Lifetime')}</th>
                </tr>
              </thead>
              <tbody>
                {matrix.map((row) => (
                  <tr key={row.feature} className="border-b border-[var(--ws-border)] last:border-b-0">
                    <th scope="row" className="text-left font-medium text-[var(--ws-ink)] px-3 h-[34px]">{row.feature}</th>
                    <td className="text-center px-2">{renderCell(row.free)}</td>
                    <td className="text-center px-2">{renderCell(row.pro)}</td>
                    <td className="text-center px-2">{renderCell(row.lifetime)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 03 — Payment flow (ASCII wireframe) + 04 entitlement ladder */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-2.5 min-w-0">
            <BlockHeading index="03" title={pick('Luồng thanh toán', 'Payment flow')} note={pick('Wireframe ASCII', 'ASCII wireframe')} />
            <AsciiFigure
              art={paymentFlow}
              label={pick(
                'Sơ đồ luồng thanh toán: người dùng chọn gói, thanh toán qua Polar, webhook có chữ ký cập nhật sổ thanh toán ở server rồi mở khoá Pro',
                'Payment flow diagram: the user picks a plan, pays through Polar, and a signed webhook updates the server ledger and unlocks Pro',
              )}
            />
          </div>
          <div className="space-y-2.5 min-w-0">
            <BlockHeading index="04" title={pick('Server xét quyền Pro theo thứ tự', 'How the server resolves Pro')} />
            <ol className="m-0 p-0 list-none border border-[var(--ws-border)] divide-y divide-[var(--ws-border)]">
              {entitlementSteps.map((step, index) => (
                <li key={step.title} className="flex gap-3 px-3 py-2.5 min-h-[64px]" style={{ borderLeft: `3px solid ${step.tone}` }}>
                  <span className="font-mono-num text-sm font-bold text-[var(--ws-muted)] w-5 shrink-0">{index + 1}</span>
                  <span className="min-w-0">
                    <span className="block text-[11.5px] font-bold text-[var(--ws-ink)]">{step.title}</span>
                    <span className="block text-[11px] leading-snug text-[var(--ws-muted)]">{step.body}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="m-0 flex items-start gap-1.5 text-[10.5px] text-[var(--ws-muted)]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-px" style={{ color: COLOR.emerald }} aria-hidden="true" />
              <span>{pick('Dừng ở bước đầu tiên khớp; giao diện không thể tự cấp Pro.', 'Stops at the first match; the UI can never grant Pro by itself.')}</span>
            </p>
          </div>
        </div>

        {/* 05 — Retention: play time → rewards */}
        <div className="space-y-2.5">
          <BlockHeading
            index="05"
            title={pick('Chơi để đổi quà — thời gian chơi thành Pro dùng thử', 'Play to earn — play time becomes a Pro trial')}
            note={pick('Chỉ tài khoản đăng nhập · server đếm giờ', 'Signed-in accounts · server-counted time')}
          />
          <ul className="m-0 p-0 list-none grid grid-cols-1 sm:grid-cols-2 gap-2">
            {FALLBACK_RETENTION_TIERS.map((tier) => {
              const isTrial = tier.rewardKey === 'pro_trial_days';
              return (
                <li key={tier.id} className="border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 py-2.5 min-h-[76px]">
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 min-w-0">
                      {isTrial ? <Crown className="w-3.5 h-3.5 shrink-0" style={{ color: COLOR.amber }} aria-hidden="true" /> : null}
                      <span className="truncate text-[11.5px] font-bold text-[var(--ws-ink)]">{locale === 'vi' ? tier.titleVi : tier.titleEn}</span>
                    </span>
                    <span className="shrink-0 font-mono-num text-[11px] font-bold text-[var(--ws-ink)]">{playTime(tier.costSeconds)}</span>
                  </span>
                  <span className="mt-2 block h-[8px] bg-[var(--ws-canvas)] border border-[var(--ws-border)]" aria-hidden="true">
                    <span
                      className="block h-full"
                      style={{ width: `${Math.max(2, (tier.costSeconds / retentionMax) * 100)}%`, backgroundColor: isTrial ? COLOR.amber : COLOR.blue }}
                    />
                  </span>
                  <span className="mt-1.5 block text-[10.5px] leading-snug text-[var(--ws-muted)]">
                    {locale === 'vi' ? tier.descriptionVi : tier.descriptionEn}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {/* 06 — Funnel + 07 ads policy */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-2.5 min-w-0">
            <BlockHeading
              index="06"
              title={pick('Phễu chuyển đổi được đo', 'The measured conversion funnel')}
              note={pick('Độ rộng chỉ minh hoạ thứ tự', 'Widths illustrate order only')}
            />
            <div className="border border-[var(--ws-border)] px-3 py-3 space-y-1.5">
              {funnel.map((stage) => (
                <div key={stage.label} className="flex justify-center">
                  <div
                    className="h-[34px] flex items-center justify-between gap-2 px-2.5 text-[11px] font-semibold"
                    style={{
                      width: `${stage.width}%`,
                      minWidth: '11.5rem',
                      backgroundColor: stage.side === 'server' ? COLOR.emerald : COLOR.canvas,
                      color: stage.side === 'server' ? '#FFFFFF' : COLOR.ink,
                      border: `1px solid ${stage.side === 'server' ? COLOR.emerald : COLOR.border}`,
                    }}
                  >
                    <span className="truncate">{stage.label}</span>
                    <span className="shrink-0 font-mono-num text-[9.5px] font-bold uppercase opacity-80">
                      {stage.side === 'server' ? pick('server', 'server') : pick('trình duyệt', 'browser')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <p lang={locale} className="m-0 text-[10.5px] leading-relaxed text-[var(--ws-muted)]">
              {pick(
                'Ba bước đầu gửi từ trình duyệt theo kiểu “bắn rồi quên”, không chờ phản hồi. Bước chốt tiền và đổi Pro dùng thử chỉ server mới được ghi.',
                'The first three steps are sent fire-and-forget from the browser, never waiting on a reply. The money step and trial redemptions are recorded by the server only.',
              )}
            </p>
          </div>
          <div className="space-y-2.5 min-w-0">
            <BlockHeading index="07" title={pick('Quảng cáo có kỷ luật', 'Disciplined advertising')} note={pick('Wireframe ASCII', 'ASCII wireframe')} />
            <AsciiFigure
              art={adWireframe}
              label={pick(
                'Wireframe màn hình điện thoại: thanh đầu, trình soạn ghi chú không có quảng cáo, một vị trí tài trợ 320x50 phía trên thanh điều hướng đáy',
                'Phone wireframe: header, an ad-free note editor, and a single 320x50 sponsored slot above the bottom navigation',
              )}
            />
            <ul className="m-0 p-0 list-none grid grid-cols-1 gap-1 text-[11px] text-[var(--ws-ink)]">
              {[
                pick('Tối đa 1 vị trí quảng cáo trên mỗi màn hình.', 'At most 1 ad slot per screen.'),
                pick('Không bao giờ chồng lên trình soạn hay nút chính; kích thước cố định, CLS = 0.', 'Never over the editor or primary buttons; fixed size, CLS = 0.'),
                pick('Tài khoản Pro và Trọn đời gỡ quảng cáo ngay lập tức.', 'Pro and Lifetime accounts drop ads instantly.'),
              ].map((rule) => (
                <li key={rule} className="flex items-start gap-1.5">
                  <Check className="w-3.5 h-3.5 shrink-0 mt-px" style={{ color: COLOR.emerald }} aria-hidden="true" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 08 — Invariants */}
        <div className="space-y-2.5">
          <BlockHeading index="08" title={pick('Năm nguyên tắc bất biến', 'Five invariants')} />
          <ol className="m-0 p-0 list-none grid grid-cols-1 md:grid-cols-2 border-t border-l border-[var(--ws-border)]">
            {principles.map((rule, index) => (
              <li key={rule} className="flex gap-3 px-3 py-2.5 min-h-[56px] border-r border-b border-[var(--ws-border)]">
                <span className="font-mono-num text-[11px] font-bold shrink-0" style={{ color: COLOR.emerald }}>
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="text-[11.5px] leading-snug text-[var(--ws-ink)]">{rule}</span>
              </li>
            ))}
          </ol>
          <p className="m-0 text-[10px] text-[var(--ws-muted)]">
            {pick(
              'Nguồn: tài liệu nội bộ money.md (bản công khai rút gọn) · giá và mức thưởng đọc trực tiếp từ bảng giá đang chạy.',
              'Source: internal money.md document (condensed public edition) · prices and rewards read live from the running catalog.',
            )}
          </p>
        </div>
      </div>
    </SectionPanel>
  );
};
