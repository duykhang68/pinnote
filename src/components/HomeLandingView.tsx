import React from 'react';
import {
  ArrowRight,
  CloudOff,
  Crown,
  Globe,
  Layers,
  PawPrint,
  Puzzle,
  ShieldCheck,
  StickyNote,
  Zap,
} from 'lucide-react';
import type { NavTab } from '../types/notes';
import type { SupportedLocale } from '../data/seoContent';
import { SiteShell } from './layout/SiteLayout';

/**
 * PRM-150 — Dedicated public landing page for `/` (https://shday.app/).
 * EN-first: English is the default on load (an explicit ?lang=vi may opt
 * into Vietnamese); the VI/EN segmented toggle flips the whole surface
 * and syncs the app-wide locale preference. Exactly one language is ever
 * rendered — strings come from paired copy selected by `locale`.
 * Sharp 0px corners, zero shadows (enforced globally), fixed header and
 * reserved section heights keep CLS = 0. The workspace lives at /pinnote.
 */
const LANDING_COPY = {
  en: {
    navPro: 'Pro',
    openNotes: 'Open PinNote Notes',
    heroBadge: 'PWA + Chrome Extension',
    heroTitle: 'Notes at the speed of thought.',
    heroSub:
      'PinNote is a dual-screen quick-note workspace with Markdown slash commands, instant offline capture, and encrypted sync across phone, tablet, desktop, and Chrome.',
    heroCtaNotes: 'Open your notes',
    heroCtaPro: 'See Pro plans',
    heroMicro: 'Free forever · No sign-up to start · Works fully offline',
    proEyebrow: 'PinNote Pro',
    proTitle: 'Free is fine. Pro removes the friction.',
    proBody:
      'Encrypted multi-device backup, an ad-free workspace, six flat themes, and clean A4 PDF export — everything a daily writing habit eventually needs.',
    proCta: 'Upgrade to Pro',
    proPrice: 'From $4/month, billed yearly',
    proActiveTitle: 'You are already on Pro.',
    proActiveBody:
      'Your encrypted backup, ad-free workspace, and themes are active. Open your notes or manage your plan anytime.',
    proActiveCta: 'Manage your plan',
    productsEyebrow: 'Featured products',
    productsTitle: 'Three ways to use PinNote today.',
    products: [
      { title: 'PinNote Notes', body: 'Dual-screen quick notes with Markdown slash commands and offline-first capture.', cta: 'Open your notes', target: 'notes' as const },
      { title: 'Word-Break', body: 'Mini-games and quick brain breaks built right into your workspace.', cta: 'Play Word-Break', target: 'game' as const },
      { title: 'Pet Club', body: 'Virtual pets, blind boxes, and VIP passes woven into your writing routine.', cta: 'Explore Pet Club', target: 'pet-club' as const },
    ],
    featuresEyebrow: 'Core features',
    featuresTitle: 'Everything in one keyboard-first surface.',
    features: [
      { title: 'Markdown slash commands', body: 'Type / to insert checklists, tables, and structure without leaving the keyboard or breaking flow.' },
      { title: 'Duo split layout', body: 'Two notes side by side at the 780px Duo breakpoint — draft on one pane, reference on the other.' },
      { title: 'Offline-first capture', body: 'Every keystroke saves locally in milliseconds with zero data loss, even on cafe Wi-Fi or flights.' },
      { title: 'Chrome quick capture', body: 'Pin the extension to your toolbar and clip links, snippets, and checklists over any tab.' },
      { title: 'Encrypted backup', body: 'AES-256 encrypted snapshots keep a safe copy of every folder on every device you own.' },
      { title: 'Templates and guides', body: 'Start from ready-made daily, sprint, and travel templates instead of a blank page.' },
    ],
    layoutsEyebrow: 'Layouts and workflows',
    layoutsTitle: 'One workspace that fits every screen.',
    layouts: [
      { tag: '390PX', title: 'Single phone', body: 'A focused one-column stack for capture on the move, with sheets that never shift layout.' },
      { tag: '780PX', title: 'Duo split view', body: 'Pane 1 writing beside Pane 2 folders, previews, or a break — two panes, zero tab juggling.' },
      { tag: 'DESKTOP', title: 'Wide desktop', body: 'The fullest workspace on large screens, with sync status and tools always one glance away.' },
    ],
    stepsEyebrow: 'How it flows',
    stepsTitle: 'Capture, organize, and carry it everywhere.',
    steps: [
      { title: 'Capture', body: 'Open a folder, pick one of three note slots, and type — saving happens as you write.' },
      { title: 'Organize', body: 'Folders, pins, and slash-formatted structure keep scratchpads, checklists, and drafts tidy.' },
      { title: 'Sync and export', body: 'Sign in with Google to sync across PWA and extension, or export clean TXT, JSON, and A4 PDF.' },
    ],
    ecosystemEyebrow: 'The ecosystem',
    ecosystemTitle: 'More than a scratchpad.',
    ecosystem: [
      { title: 'Chrome Extension', body: 'Manifest V3 quick capture, synced with your PWA workspace.', tab: 'extension' as NavTab },
      { title: 'Templates', body: 'Daily priorities, standups, and expat checklists ready to load.', tab: 'templates' as NavTab },
      { title: 'User Guide', body: 'Step-by-step guidance for guests, free, paid, and admins.', tab: 'user-guide' as NavTab },
      { title: 'Developer API', body: 'Scoped keys and signed webhooks for your own sites and devices.', tab: 'api' as NavTab },
    ],
    finalTitle: 'Start writing in seconds.',
    finalBody: 'Your first folder is ready before the page finishes loading — free, offline, and private by default.',
    finalCtaNotes: 'Open PinNote Notes',
    finalCtaPro: 'Compare Pro plans',
    footerLine: 'Dual-screen quick notes for iPhone Duo, iPad, desktop, and Chrome.',
    footerPricing: 'Pricing',
    footerBlog: 'Tech Blog',
    footerChangelog: 'Changelog',
  },
  vi: {
    navPro: 'Pro',
    openNotes: 'Mở ghi chú PinNote',
    heroBadge: 'PWA + tiện ích Chrome',
    heroTitle: 'Ghi chú nhanh như tốc độ suy nghĩ.',
    heroSub:
      'PinNote là không gian ghi chú nhanh hai màn hình với lệnh gạch chéo Markdown, lưu tức thì khi ngoại tuyến, và đồng bộ mã hoá trên điện thoại, máy tính bảng, máy tính để bàn và Chrome.',
    heroCtaNotes: 'Mở ghi chú của bạn',
    heroCtaPro: 'Xem các gói Pro',
    heroMicro: 'Miễn phí mãi mãi · Bắt đầu không cần đăng ký · Dùng hoàn toàn ngoại tuyến',
    proEyebrow: 'PinNote Pro',
    proTitle: 'Dùng miễn phí cũng được. Pro giúp mọi việc nhẹ nhàng hơn.',
    proBody:
      'Sao lưu mã hoá đa thiết bị, không gian làm việc không quảng cáo, sáu giao diện phẳng, và xuất PDF A4 sạch đẹp — đủ đầy cho thói quen viết hằng ngày.',
    proCta: 'Nâng cấp lên Pro',
    proPrice: 'Chỉ từ $4/tháng, thanh toán theo năm',
    proActiveTitle: 'Bạn đã dùng Pro rồi.',
    proActiveBody:
      'Sao lưu mã hoá, không gian không quảng cáo và giao diện của bạn đã sẵn sàng. Hãy mở ghi chú hoặc quản lý gói bất cứ lúc nào.',
    proActiveCta: 'Quản lý gói của bạn',
    productsEyebrow: 'Sản phẩm nổi bật',
    productsTitle: 'Ba cách dùng PinNote ngay hôm nay.',
    products: [
      { title: 'PinNote Notes', body: 'Ghi chú nhanh hai màn hình với lệnh gạch chéo Markdown và lưu ngoại tuyến trước tiên.', cta: 'Mở ghi chú của bạn', target: 'notes' as const },
      { title: 'Word-Break', body: 'Mini-game và khoảng nghỉ nhanh ngay trong không gian làm việc của bạn.', cta: 'Chơi Word-Break', target: 'game' as const },
      { title: 'Pet Club', body: 'Thú cưng ảo, hộp mù và gói VIP gắn liền với thói quen viết của bạn.', cta: 'Khám phá Pet Club', target: 'pet-club' as const },
    ],
    featuresEyebrow: 'Tính năng cốt lõi',
    featuresTitle: 'Mọi thứ nằm trên một bề mặt ưu tiên bàn phím.',
    features: [
      { title: 'Lệnh gạch chéo Markdown', body: 'Gõ dấu gạch chéo để chèn danh sách việc cần làm, bảng và cấu trúc mà không rời bàn phím.' },
      { title: 'Bố cục chia đôi Duo', body: 'Hai ghi chú cạnh nhau tại điểm ngắt Duo 780px — soạn thảo ở một ngăn, tra cứu ở ngăn còn lại.' },
      { title: 'Ghi nhanh ngoại tuyến', body: 'Mọi phím gõ được lưu cục bộ trong vài mili giây, không mất dữ liệu kể cả khi mất mạng.' },
      { title: 'Thu thập nhanh trên Chrome', body: 'Ghim tiện ích vào thanh công cụ để lưu liên kết, đoạn văn và danh sách trên mọi tab.' },
      { title: 'Sao lưu mã hoá', body: 'Ảnh chụp sao lưu mã hoá AES-256 giữ bản sao an toàn cho mọi thư mục trên mọi thiết bị.' },
      { title: 'Mẫu và hướng dẫn sẵn dùng', body: 'Bắt đầu từ các mẫu hằng ngày, mẫu sprint và mẫu du lịch thay vì trang giấy trắng.' },
    ],
    layoutsEyebrow: 'Bố cục và quy trình',
    layoutsTitle: 'Một không gian vừa với mọi màn hình.',
    layouts: [
      { tag: '390PX', title: 'Điện thoại đơn', body: 'Một cột gọn gàng để ghi nhanh khi di chuyển, với các tấm phủ không bao giờ xô lệch bố cục.' },
      { tag: '780PX', title: 'Chia đôi Duo', body: 'Ngăn một để viết cạnh ngăn hai chứa thư mục, xem trước hoặc giờ nghỉ — hai ngăn, không cần đổi tab.' },
      { tag: 'DESKTOP', title: 'Máy tính rộng', body: 'Không gian làm việc đầy đủ nhất trên màn hình lớn, trạng thái đồng bộ luôn trong tầm mắt.' },
    ],
    stepsEyebrow: 'Quy trình sử dụng',
    stepsTitle: 'Ghi nhanh, sắp xếp gọn, mang theo khắp nơi.',
    steps: [
      { title: 'Ghi lại', body: 'Mở một thư mục, chọn một trong ba ô ghi chú và bắt đầu viết — lưu diễn ra ngay khi bạn gõ.' },
      { title: 'Sắp xếp', body: 'Thư mục, ghim và cấu trúc gạch chéo giữ cho nháp, danh sách và ghi chú luôn ngăn nắp.' },
      { title: 'Đồng bộ và xuất', body: 'Đăng nhập Google để đồng bộ giữa PWA và tiện ích, hoặc xuất TXT, JSON và PDF A4 sạch đẹp.' },
    ],
    ecosystemEyebrow: 'Hệ sinh thái',
    ecosystemTitle: 'Không chỉ là một cuốn sổ nháp.',
    ecosystem: [
      { title: 'Tiện ích Chrome', body: 'Thu thập nhanh Manifest V3, đồng bộ với không gian PWA của bạn.', tab: 'extension' as NavTab },
      { title: 'Thư viện mẫu', body: 'Ưu tiên hằng ngày, họp ngắn và danh sách cho người nước ngoài sẵn dùng.', tab: 'templates' as NavTab },
      { title: 'Hướng dẫn sử dụng', body: 'Chỉ dẫn từng bước cho khách, người dùng miễn phí, trả phí và quản trị viên.', tab: 'user-guide' as NavTab },
      { title: 'API cho lập trình viên', body: 'Khoá theo phạm vi và webhook ký số cho trang web và thiết bị của bạn.', tab: 'api' as NavTab },
    ],
    finalTitle: 'Bắt đầu viết chỉ trong vài giây.',
    finalBody: 'Thư mục đầu tiên đã sẵn sàng trước khi trang tải xong — miễn phí, ngoại tuyến và riêng tư ngay từ đầu.',
    finalCtaNotes: 'Mở ghi chú PinNote',
    finalCtaPro: 'So sánh các gói Pro',
    footerLine: 'Ghi chú nhanh hai màn hình cho iPhone Duo, iPad, máy tính để bàn và Chrome.',
    footerPricing: 'Bảng giá',
    footerBlog: 'Nhật ký kỹ thuật',
    footerChangelog: 'Nhật ký thay đổi',
  },
} as const;

const FEATURE_ICONS = [StickyNote, Layers, CloudOff, Puzzle, ShieldCheck, Zap];

// PRM-155: one icon per featured-product banner, aligned with LANDING_COPY.products order.
const PRODUCT_ICONS = [StickyNote, Puzzle, PawPrint];
const PRODUCT_ACCENTS = ['#4285F4', '#137333', '#B06000'];
const PRODUCT_ICON_COLORS = ['text-[#4285F4]', 'text-[#137333]', 'text-[#B06000]'];

export interface HomeLandingViewProps {
  /** Controlled by App: EN on load (PRM-150), VI only via toggle or ?lang=vi. */
  locale: SupportedLocale;
  isPro: boolean;
  /** Opens the Notes workspace, which lives at `/pinnote`. */
  onOpenNotes: () => void;
  onOpenPro: () => void;
  onNavigate: (tab: NavTab) => void;
  /** Syncs the app-wide locale preference when the visitor toggles. */
  onLocaleChange: (locale: SupportedLocale) => void;
}

export const HomeLandingView: React.FC<HomeLandingViewProps> = ({
  locale,
  isPro,
  onOpenNotes,
  onOpenPro,
  onNavigate,
  onLocaleChange,
}) => {
  const switchLocale = (next: SupportedLocale) => {
    onLocaleChange(next);
  };

  const c = LANDING_COPY[locale];
  // PRM-155: banner targets map onto the existing SPA routes (/pinnote via
  // onOpenNotes, /word-break via the 'game' tab, /pet-club via its tab).
  const openProduct = (target: (typeof c.products)[number]['target']) => {
    if (target === 'notes') onOpenNotes();
    else onNavigate(target);
  };
  const proTitle = isPro ? c.proActiveTitle : c.proTitle;
  const proBody = isPro ? c.proActiveBody : c.proBody;
  const proCta = isPro ? c.proActiveCta : c.proCta;

  return (
    <div className="w-full bg-white text-[#202124]" data-home-landing="true">
      {/* Header — fixed 56px slot, CLS = 0 */}
      <header data-sticky-header="true" className="sticky top-0 z-40 flex h-[56px] min-h-[56px] items-center justify-between gap-2 border-b border-[#202124] bg-white px-3 sm:px-5 print:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            aria-label="PinNote"
            className="flex h-[44px] w-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center bg-[#4285F4] font-mono-num text-xs font-bold text-white"
            style={{ borderRadius: 0, boxShadow: 'none' }}
          >
            PN
          </button>
          <span className="truncate text-sm font-bold tracking-tight">PinNote</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenPro}
            className="hidden h-[44px] min-h-[44px] items-center gap-1.5 border border-[#FBBC05] bg-[#FEF7E0] px-3 text-xs font-bold text-[#202124] transition-colors hover:bg-[#FBBC05] sm:inline-flex cursor-pointer"
            style={{ borderRadius: 0, boxShadow: 'none' }}
          >
            <Crown className="h-4 w-4 text-[#B06000]" />
            {c.navPro}
          </button>

          <div
            role="group"
            aria-label={locale === 'vi' ? 'Ngôn ngữ' : 'Language'}
            className="flex h-[44px] min-h-[44px] items-stretch border-2 border-[#202124] bg-white"
            style={{ borderRadius: 0, boxShadow: 'none' }}
          >
            <span className="hidden items-center pl-2 pr-0.5 text-[#202124] min-[480px]:flex" aria-hidden="true">
              <Globe className="h-4 w-4" />
            </span>
            <button
              type="button"
              onClick={() => switchLocale('vi')}
              aria-pressed={locale === 'vi'}
              title="Tiếng Việt"
              className={`flex w-[44px] min-w-[44px] items-center justify-center text-[12px] font-bold tabular-nums cursor-pointer transition-colors ${locale === 'vi' ? 'bg-[#202124] text-white' : 'bg-white text-[#202124] hover:bg-[#F8F9FA]'}`}
              style={{ borderRadius: 0, boxShadow: 'none' }}
            >
              VI
            </button>
            <button
              type="button"
              onClick={() => switchLocale('en')}
              aria-pressed={locale === 'en'}
              title="English"
              className={`flex w-[44px] min-w-[44px] items-center justify-center border-l-2 border-[#202124] text-[12px] font-bold tabular-nums cursor-pointer transition-colors ${locale === 'en' ? 'bg-[#202124] text-white' : 'bg-white text-[#202124] hover:bg-[#F8F9FA]'}`}
              style={{ borderRadius: 0, boxShadow: 'none' }}
            >
              EN
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenNotes}
            className="inline-flex h-[44px] min-h-[44px] items-center gap-1.5 bg-[#4285F4] px-3 text-xs font-bold text-white transition-colors hover:bg-[#3367D6] sm:px-4 cursor-pointer"
            style={{ borderRadius: 0, boxShadow: 'none' }}
          >
            <StickyNote className="h-4 w-4 shrink-0" />
            <span className="hidden min-[420px]:inline">{c.openNotes}</span>
          </button>
        </div>
      </header>

      <main>
        {/* Hero — reserved min-height keeps the first paint shift-free */}
        <section className="border-b border-[#DADCE0] bg-white px-4 py-12 sm:px-6 sm:py-16">
          <SiteShell>
            <p className="mb-4 inline-flex items-center gap-2 border border-[#202124] bg-[#E6F4EA] px-2 py-1 font-mono-num text-[10px] font-bold uppercase text-[#137333]">
              {c.heroBadge}
            </p>
            <h1 className="m-0 max-w-[720px] text-4xl font-bold leading-[1.08] tracking-tight text-[#202124] sm:text-5xl">
              {c.heroTitle}
            </h1>
            <p className="mt-4 max-w-[640px] text-base leading-relaxed text-[#3C4043] sm:text-lg">
              {c.heroSub}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenNotes}
                className="inline-flex min-h-[48px] items-center gap-2 bg-[#4285F4] px-5 text-sm font-bold text-white transition-colors hover:bg-[#3367D6] cursor-pointer"
                style={{ borderRadius: 0, boxShadow: 'none' }}
              >
                {c.heroCtaNotes}
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={onOpenPro}
                className="inline-flex min-h-[48px] items-center gap-2 border-2 border-[#202124] bg-white px-5 text-sm font-bold text-[#202124] transition-colors hover:bg-[#FEF7E0] cursor-pointer"
                style={{ borderRadius: 0, boxShadow: 'none' }}
              >
                <Crown className="h-4 w-4 text-[#B06000]" />
                {c.heroCtaPro}
              </button>
            </div>
            <p className="mt-3 font-mono-num text-[11px] text-[#5F6368]">{c.heroMicro}</p>
          </SiteShell>
        </section>

        {/* Pro CTA banner — the loudest block on the page */}
        <section aria-label={c.proEyebrow} className="border-b-2 border-[#202124] bg-[#FBBC05] px-4 py-6 sm:px-6">
          <SiteShell className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 max-w-[720px]">
              <p className="m-0 flex items-center gap-1.5 font-mono-num text-[11px] font-bold uppercase tracking-wide text-[#202124]">
                <Crown className="h-4 w-4 shrink-0" />
                {c.proEyebrow}
              </p>
              <h2 className="m-0 mt-1 text-xl font-bold leading-snug text-[#202124] sm:text-2xl">{proTitle}</h2>
              <p className="m-0 mt-1 text-sm leading-relaxed text-[#3C4043]">{proBody}</p>
              {!isPro && (
                <p className="m-0 mt-1 font-mono-num text-[11px] font-bold text-[#202124]">{c.proPrice}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenPro}
              className="inline-flex min-h-[48px] shrink-0 items-center gap-2 bg-[#202124] px-5 text-sm font-bold text-white transition-colors hover:bg-[#137333] cursor-pointer"
              style={{ borderRadius: 0, boxShadow: 'none' }}
            >
              {proCta}
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          </SiteShell>
        </section>

        {/* PRM-155: 3 featured product CTA banners — fixed card heights keep CLS = 0 */}
        <section aria-label={c.productsEyebrow} className="border-b border-[#DADCE0] bg-white px-4 py-10 sm:px-6 sm:py-12">
          <SiteShell>
            <p className="m-0 font-mono-num text-[11px] font-bold uppercase tracking-wide text-[#137333]">{c.productsEyebrow}</p>
            <h2 className="m-0 mt-1 text-2xl font-bold tracking-tight text-[#202124]">{c.productsTitle}</h2>
            <div className="mt-6 grid grid-cols-1 gap-2 md:grid-cols-3">
              {c.products.map((product, idx) => {
                const Icon = PRODUCT_ICONS[idx] ?? StickyNote;
                return (
                  <button
                    key={product.title}
                    type="button"
                    onClick={() => openProduct(product.target)}
                    className="flex min-h-[168px] flex-col border border-[#DADCE0] bg-white p-4 text-left transition-colors hover:bg-[#F8F9FA] cursor-pointer"
                    style={{ borderRadius: 0, boxShadow: 'none', borderTop: `4px solid ${PRODUCT_ACCENTS[idx] ?? '#202124'}` }}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-[#202124]">{product.title}</span>
                      <Icon className={`h-5 w-5 shrink-0 ${PRODUCT_ICON_COLORS[idx] ?? 'text-[#202124]'}`} aria-hidden="true" />
                    </span>
                    <span className="mt-1 block text-[13px] leading-relaxed text-[#3C4043]">{product.body}</span>
                    <span className="mt-auto flex items-center gap-1.5 pt-3 text-sm font-bold text-[#202124]">
                      {product.cta}
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#137333]" aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>
          </SiteShell>
        </section>

        {/* Core features */}
        <section className="border-b border-[#DADCE0] bg-[#F8F9FA] px-4 py-10 sm:px-6 sm:py-12">
          <SiteShell>
            <p className="m-0 font-mono-num text-[11px] font-bold uppercase tracking-wide text-[#137333]">{c.featuresEyebrow}</p>
            <h2 className="m-0 mt-1 text-2xl font-bold tracking-tight text-[#202124]">{c.featuresTitle}</h2>
            <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {c.features.map((feature, idx) => {
                const Icon = FEATURE_ICONS[idx] ?? StickyNote;
                return (
                  <article
                    key={feature.title}
                    className="border border-[#DADCE0] bg-white p-4"
                    style={{ borderRadius: 0, boxShadow: 'none' }}
                  >
                    <Icon className="h-5 w-5 text-[#4285F4]" aria-hidden="true" />
                    <h3 className="m-0 mt-2 text-sm font-bold text-[#202124]">{feature.title}</h3>
                    <p className="m-0 mt-1 text-[13px] leading-relaxed text-[#3C4043]">{feature.body}</p>
                  </article>
                );
              })}
            </div>
          </SiteShell>
        </section>

        {/* Layouts / workflows */}
        <section className="border-b border-[#DADCE0] bg-white px-4 py-10 sm:px-6 sm:py-12">
          <SiteShell>
            <p className="m-0 font-mono-num text-[11px] font-bold uppercase tracking-wide text-[#137333]">{c.layoutsEyebrow}</p>
            <h2 className="m-0 mt-1 text-2xl font-bold tracking-tight text-[#202124]">{c.layoutsTitle}</h2>
            <div className="mt-6 grid grid-cols-1 gap-2 md:grid-cols-3">
              {c.layouts.map((layout) => (
                <article
                  key={layout.title}
                  className="flex min-h-[132px] flex-col border-2 border-[#202124] bg-white p-4"
                  style={{ borderRadius: 0, boxShadow: 'none' }}
                >
                  <span className="inline-flex w-fit bg-[#202124] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-white">
                    {layout.tag}
                  </span>
                  <h3 className="m-0 mt-2 text-sm font-bold text-[#202124]">{layout.title}</h3>
                  <p className="m-0 mt-1 text-[13px] leading-relaxed text-[#3C4043]">{layout.body}</p>
                </article>
              ))}
            </div>

            <p className="m-0 mt-8 font-mono-num text-[11px] font-bold uppercase tracking-wide text-[#137333]">{c.stepsEyebrow}</p>
            <h2 className="m-0 mt-1 text-2xl font-bold tracking-tight text-[#202124]">{c.stepsTitle}</h2>
            <div className="mt-6 grid grid-cols-1 gap-2 md:grid-cols-3">
              {c.steps.map((step, idx) => (
                <article key={step.title} className="border-t-2 border-[#4285F4] bg-[#F8F9FA] p-4">
                  <p className="m-0 font-mono-num text-[11px] font-bold text-[#4285F4]">{`0${idx + 1}`}</p>
                  <h3 className="m-0 mt-1 text-sm font-bold text-[#202124]">{step.title}</h3>
                  <p className="m-0 mt-1 text-[13px] leading-relaxed text-[#3C4043]">{step.body}</p>
                </article>
              ))}
            </div>
          </SiteShell>
        </section>

        {/* Ecosystem */}
        <section className="border-b border-[#DADCE0] bg-[#F8F9FA] px-4 py-10 sm:px-6 sm:py-12">
          <SiteShell>
            <p className="m-0 font-mono-num text-[11px] font-bold uppercase tracking-wide text-[#137333]">{c.ecosystemEyebrow}</p>
            <h2 className="m-0 mt-1 text-2xl font-bold tracking-tight text-[#202124]">{c.ecosystemTitle}</h2>
            <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {c.ecosystem.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => onNavigate(item.tab)}
                  className="min-h-[44px] border border-[#202124] bg-white p-4 text-left transition-colors hover:bg-[#E6F4EA] cursor-pointer"
                  style={{ borderRadius: 0, boxShadow: 'none' }}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#202124]">{item.title}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[#137333]" aria-hidden="true" />
                  </span>
                  <span className="mt-1 block text-[13px] leading-relaxed text-[#3C4043]">{item.body}</span>
                </button>
              ))}
            </div>
          </SiteShell>
        </section>

        {/* Final CTA */}
        <section className="bg-[#202124] px-4 py-12 text-white sm:px-6">
          <SiteShell>
            <h2 className="m-0 text-2xl font-bold tracking-tight sm:text-3xl">{c.finalTitle}</h2>
            <p className="m-0 mt-2 max-w-[560px] text-sm leading-relaxed text-[#E8EAED]">{c.finalBody}</p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenNotes}
                className="inline-flex min-h-[48px] items-center gap-2 bg-[#4285F4] px-5 text-sm font-bold text-white transition-colors hover:bg-[#3367D6] cursor-pointer"
                style={{ borderRadius: 0, boxShadow: 'none' }}
              >
                {c.finalCtaNotes}
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={onOpenPro}
                className="inline-flex min-h-[48px] items-center gap-2 border-2 border-[#FBBC05] bg-[#202124] px-5 text-sm font-bold text-[#FBBC05] transition-colors hover:bg-[#FBBC05] hover:text-[#202124] cursor-pointer"
                style={{ borderRadius: 0, boxShadow: 'none' }}
              >
                <Crown className="h-4 w-4 shrink-0" />
                {c.finalCtaPro}
              </button>
            </div>
          </SiteShell>
        </section>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DADCE0] bg-white px-4 py-3 sm:px-6 print:hidden">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5 text-[11px] text-[#5F6368]">
          <span className="font-mono-num font-bold text-[#202124]">PinNote</span>
          <span>{c.footerLine}</span>
        </div>
        <div className="flex items-center gap-2.5 text-[11px]">
          <button type="button" onClick={onOpenPro} className="font-semibold text-[#4285F4] hover:underline cursor-pointer">
            {c.footerPricing}
          </button>
          <button type="button" onClick={() => onNavigate('blog')} className="font-semibold text-[#137333] hover:underline cursor-pointer">
            {c.footerBlog}
          </button>
          <button type="button" onClick={() => onNavigate('changelog')} className="font-semibold text-[#4285F4] hover:underline cursor-pointer">
            {c.footerChangelog}
          </button>
        </div>
      </footer>
    </div>
  );
};
