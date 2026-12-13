import type {
  AdminStoreState,
  AdminUserRecord,
  AuditLogEntry,
  NoticeEntry,
  PlanTier,
  TechBlogPostEntry,
  UserRole,
} from '../types/admin';
import { BLOG_OVERRIDES_STORAGE_KEY, saveBlogOverrides } from './blogOverrides';

export const ADMIN_STORAGE_KEY = 'pinnote_admin_state_v1';

/** Raw stored blog posts captured at boot (with bodies) for one-time
 * migration into the separate blog-overrides key on first Blog/Admin entry. */
let legacyBlogPosts: TechBlogPostEntry[] = [];
export function getLegacyBlogPosts(): TechBlogPostEntry[] {
  return legacyBlogPosts;
}
export const SANDBOX_ROLE_KEY = 'pinnote_sandbox_role_v1';

/**
 * Legacy AI-Studio-era seed records. They are filtered out of any persisted
 * state so existing browsers stop showing fake users, orders, releases,
 * notices, deploy notes, audit rows, search metrics and traffic counters.
 * Real records created after open beta use random ids / real Google subs and
 * are never matched by these constants.
 */
const LEGACY_SEED_USER_SUBS = new Set<string>([
  '108472910482910482910',
  '109283746519283746510',
  '114829301948273645129',
  '112938475610293847561',
  '103948576102938475602',
  '118475629301847562930',
  '105647382910564738291',
  '107382910475638291047',
]);
const LEGACY_SEED_USER_IDS = new Set<string>([
  'usr-admin-01',
  'usr-02',
  'usr-03',
  'usr-04',
  'usr-05',
  'usr-06',
  'usr-07',
  'usr-08',
]);
const LEGACY_SEED_USER_ENGAGEMENT: Record<string, { retentionHours: number; labubuCount: number }> = {
  'usr-admin-01': { retentionHours: 48.5, labubuCount: 12 },
  'usr-02': { retentionHours: 14.2, labubuCount: 6 },
  'usr-03': { retentionHours: 9.8, labubuCount: 4 },
  'usr-04': { retentionHours: 5.4, labubuCount: 3 },
  'usr-05': { retentionHours: 3.1, labubuCount: 1 },
  'usr-06': { retentionHours: 11.6, labubuCount: 5 },
  'usr-07': { retentionHours: 1.4, labubuCount: 0 },
  'usr-08': { retentionHours: 0.7, labubuCount: 0 },
};
const LEGACY_SEED_ORDER_IDS = new Set<string>([
  'ord-1000',
  'ord-1001',
  'ord-1002',
  'ord-1003',
  'ord-1004',
  'ord-1005',
  'ord-1006',
]);
const LEGACY_SEED_CHANGELOG_IDS = new Set<string>(['chg-210', 'chg-220', 'chg-230', 'chg-240']);
const LEGACY_SEED_NOTICE_IDS = new Set<string>([
  'ntc-press-v2',
  'ntc-duo-arch',
  'ntc-golden-schedule',
]);
const LEGACY_SEED_TECH_NOTE_IDS = new Set<string>(['tn-01', 'tn-02', 'tn-03', 'tn-04', 'tn-05']);
const LEGACY_SEED_AUDIT_IDS = new Set<string>(['aud-01', 'aud-02', 'aud-03']);
const LEGACY_SEED_SEARCH_QUERIES = new Set<string>([
  'pinnote',
  'pinnote chrome extension',
  'pinnote duo notes',
  'quick sticky notes offline pwa',
  'dual screen quick note app',
]);
const LEGACY_SEED_METRICS = { pwaInstallCount: 418, pageviews24h: 2940, activeUsersNow: 37 } as const;

function isLegacySeedUser(user: AdminUserRecord): boolean {
  const sub = String(user.googleSub ?? '').trim();
  if (LEGACY_SEED_USER_SUBS.has(sub)) return true;
  return LEGACY_SEED_USER_IDS.has(user.id) && !sub;
}

function stripLegacySeedEngagement(user: AdminUserRecord): AdminUserRecord {
  const seed = LEGACY_SEED_USER_ENGAGEMENT[user.id];
  if (!seed) return user;
  return {
    ...user,
    retentionHours:
      user.retentionHours === seed.retentionHours ? 0 : user.retentionHours,
    labubuCount: user.labubuCount === seed.labubuCount ? 0 : user.labubuCount,
  };
}

function purgeLegacyMetric(value: unknown, seedValue: number): number {
  return typeof value === 'number' && value !== seedValue ? value : 0;
}

export const PLAN_PRICES_USD: Record<Exclude<PlanTier, 'Free'>, number> = {
  // PRM-153: khớp 100% với pricingCatalog.ts / POLAR_PLAN_AMOUNT phía server
  // (pack-3 $60, student $18, daily-limit $1 không thuộc PlanTier nên nằm ở catalog).
  'Pro Monthly': 5,
  'Pro Yearly': 48,
  Lifetime: 99,
};

/**
 * Public visibility gate for notices & press releases (Header Ticker + /branding-identity#notices).
 * Drafts are never public; scheduled items stay hidden until their scheduled time
 * (or publish date when no explicit schedule time is set) has passed.
 */
export function isNoticePubliclyVisible(notice: NoticeEntry, now: Date = new Date()): boolean {
  const status = notice.status ?? 'published';
  if (status === 'draft') return false;
  if (notice.scheduledFor) {
    const scheduledAt = Date.parse(notice.scheduledFor);
    if (!Number.isNaN(scheduledAt) && scheduledAt > now.getTime()) return false;
  }
  if (status === 'scheduled' && notice.publishDate) {
    const publishAt = Date.parse(notice.publishDate);
    if (!Number.isNaN(publishAt) && publishAt > now.getTime()) return false;
  }
  return true;
}

/** Public visibility gate for tech blog posts — same scheduling semantics as notices. */
export function isTechBlogPubliclyVisible(
  post: { status: string; publishDate?: string; scheduledFor?: string },
  now: Date = new Date()
): boolean {
  if (post.status === 'draft') return false;
  if (post.scheduledFor) {
    const scheduledAt = Date.parse(post.scheduledFor);
    if (!Number.isNaN(scheduledAt) && scheduledAt > now.getTime()) return false;
  }
  if (post.status === 'scheduled' && post.publishDate) {
    const publishAt = Date.parse(post.publishDate);
    if (!Number.isNaN(publishAt) && publishAt > now.getTime()) return false;
  }
  return true;
}

export const OFFICIAL_PRESS_RELEASE_ID = 'ntc-press-english-first-2026';

/**
 * Official US English-first press release (PRM-170), published on the public
 * Notices & Press Releases surface at /branding-identity#notices. Merged by
 * fixed id at load time so it is always visible regardless of stored state.
 */
export const OFFICIAL_PRESS_RELEASE: NoticeEntry = {
  id: OFFICIAL_PRESS_RELEASE_ID,
  category: 'press',
  headline: 'PinNote Goes English-First: One Quiet, Dual-Screen Workspace for Notes, Words, and Stillness',
  subtitle:
    'shday.app launches its US English-first experience across the full product suite — dual-screen notes, word games, Pet Club, and Inner Peace with a new lights-out focus mode.',
  body: [
    '## PinNote today: English-first, everywhere',
    '',
    'PinNote (shday.app) is an offline-first quick-notes platform built around a simple discipline: **flat 0px design, zero shadows, and zero layout shift (CLS = 0)** — on every screen, from iPhone Duo to desktop.',
    '',
    'Today, the entire product speaks one clear language: **US English**. Every screen, label, and message now ships in crisp, 1-second-scannable English, so nothing stands between you and your thought.',
    '',
    '## The product suite',
    '',
    '- **[PinNote Notes](/pinnote)** — dual-screen (780px) scratchpad notes with instant capture, Markdown slash commands, offline-first storage, and encrypted cross-device backup.',
    '- **[Word Break](/word-break)** — a standalone daily word puzzle for a one-minute reset between deep-work blocks; your play time adds up to trade for hints or to unlock rescued animals for free.',
    '- **[Pet Club](/pet-club)** — pixel companions that unlock for free at fixed Word Break play-time milestones — no purchases, no random draws.',
    '- **[Inner Peace](/inner-peace)** — guided quiet sessions with a growing peace-tree, gentle 25/5 rhythm or one still stretch, and a new **lights-out mode** that dims everything except the clock, the tree, and the time remaining.',
    '',
    '## Why English-first',
    '',
    'PinNote was born bilingual. Every surface carried two languages at once — and something was always lost in the stack. Going English-first means one voice, instantly understood by the largest audience, with the same calm engineering underneath: no rounded corners, no drop shadows, no layout shift, and screens that keep your place through a reload or a sleeping tab.',
    '',
    '## Availability',
    '',
    'The English-first experience is live now for everyone at [shday.app](https://shday.app) — as a PWA and a Chrome extension (Manifest V3), with no account required for local notes. Paid plans and Polar checkout keep working as before; only the language changed — and everything got clearer.',
    '',
    '> "One language. Zero clutter. Your notes, at the speed of thought." — PinNote',
  ].join('\n'),
  publishDate: '2026-12-11',
  status: 'published',
  pinnedToHeader: false,
  author: 'PinNote Corporate Communications',
  markdownEnabled: true,
};

export const DUO_PRESS_RELEASE_ID = 'ntc-press-pinnote-iphone-duo-2026';

/**
 * Official bilingual press release for SHDAY Pinnote on iPhone Duo, shown at
 * /branding-identity#notices. Body lines alternate Vietnamese then English
 * (line-by-line parallel). Media-contact and quote lines stay as explicit
 * placeholders until SHDAY communications confirms them.
 */
export const DUO_PRESS_RELEASE: NoticeEntry = {
  id: DUO_PRESS_RELEASE_ID,
  category: 'press',
  headline:
    'SHDAY Pinnote: Ứng dụng ghi chú theo trang cho người dùng iPhone Duo' +
    ' — SHDAY Pinnote: A Page-Based Note App for iPhone Duo Users',
  subtitle:
    'Sổ tay số theo trang cho phác thảo nhanh trong cuộc họp và bảng tính điểm Magic The Gathering — không cần thiết bị thứ hai.' +
    ' A page-based digital notebook for quick meeting sketches and a Magic The Gathering score pad — no second device needed.',
  body: [
    'VIỆT NAM — Ngày 11 tháng 12 năm 2026 — SHDAY hôm nay giới thiệu SHDAY Pinnote như một lựa chọn sổ tay số theo trang hướng tới người dùng iPhone Duo, những người cần phác thảo nhanh trong cuộc họp tại bàn làm việc và một bảng tính điểm Magic The Gathering gọn nhẹ trong cùng một không gian ghi chú.',
    'VIETNAM — December 11, 2026 — SHDAY today presents SHDAY Pinnote as a page-based digital notebook option for iPhone Duo users who need quick meeting sketches at their desk and a lightweight Magic The Gathering score pad in the same note space.',
    '',
    '## Bối cảnh nhu cầu từ cộng đồng người dùng',
    '## User-Community Context',
    '',
    'Trong [thảo luận trên Reddit r/NoteTaking về ứng dụng ghi chú tốt nhất cho iPhone Duo](https://www.reddit.com/r/NoteTaking/comments/1xeiz6b/best_note_taking_app_for_iphone_duo/?tl=vi), người dùng cho biết đang chờ nhận máy vào đầu tháng 11, mong muốn trải nghiệm bút stylus Apple Pencil ở kích thước điện thoại, từng quen GoodNotes trên iPad từ khoảng năm 2018 và nay cần phác thảo nhanh trong cuộc họp nhiều hơn là dùng bảng trắng cố định tại bàn.',
    'In a [Reddit r/NoteTaking discussion about the best note-taking app for iPhone Duo](https://www.reddit.com/r/NoteTaking/comments/1xeiz6b/best_note_taking_app_for_iphone_duo/?tl=vi), a user said they were waiting to receive the device in early November, wanted a phone-sized Apple Pencil stylus experience, had used GoodNotes on iPad since around 2018, and now needed quick meeting sketches more than a fixed desk whiteboard.',
    '',
    'Cùng thảo luận đó nêu ưu tiên ứng dụng ghi chú theo trang thay vì canvas cuộn vô tận, đồng thời muốn biến sổ ghi chú thành bảng tính điểm Magic The Gathering để theo dõi điểm số và diễn biến ván đấu mà không cần thêm điện thoại hay thiết bị khác.',
    'The same discussion prioritized a page-based note-taking app over an infinite scrolling canvas, and wanted to turn a notebook into a Magic The Gathering score pad for tracking scores and game flow without an extra phone or device.',
    '',
    '## Sản phẩm và điểm nổi bật',
    '## Product and Highlights',
    '',
    'SHDAY Pinnote tổ chức ghi chú thành các trang Markdown độc lập: mỗi cuộc họp một trang, mỗi ván Magic The Gathering một trang, với điểm sinh lực và quyết định then chốt ghi theo từng lượt ngay trên trang đó.',
    'SHDAY Pinnote organizes notes into independent Markdown pages: one page per meeting, one page per Magic The Gathering game, with life total and pivotal decisions recorded turn by turn on that page.',
    '',
    'Trên thiết bị hai màn hình, người dùng soạn ghi chú ở một phía và xem trước hoặc đối chiếu tài liệu ở phía còn lại; dữ liệu được lưu ngoại tuyến ngay trên máy và đồng bộ khi đăng nhập, hỗ trợ nhịp phác thảo nhanh trong cuộc họp mà không phải chuyển ngữ cảnh qua lại.',
    'On a dual-screen device, users write on one side and preview or cross-reference material on the other; data is stored offline on-device and synced on sign-in, supporting a fast meeting-sketch rhythm without repeated context switching.',
    '',
    'Để minh bạch về phạm vi sản phẩm, SHDAY Pinnote là sổ tay Markdown theo trang chứ không phải ứng dụng vẽ nét mực stylus chuyên dụng; người dùng cần nét viết tay tự do nên kết hợp một ứng dụng vẽ mực riêng, còn Pinnote đảm nhiệm biên bản, cấu trúc quyết định và sổ điểm văn bản.',
    'For product clarity, SHDAY Pinnote is a page-based Markdown notebook, not a dedicated stylus ink-drawing app; users who need freehand handwriting should pair it with a separate ink app, while Pinnote covers minutes, decision structure, and text score records.',
    '',
    '## Giá bán và lựa chọn mua',
    '## Pricing and Purchase Options',
    '',
    'Người dùng có thể xem thông tin sản phẩm tại [trang sản phẩm SHDAY Pinnote](/pinnote?utm_source=shday_notices&utm_medium=press_release&utm_campaign=iphone_duo_seo&utm_content=notice_cta). Gói Pack-3 có giá $60 thanh toán theo năm cho 3 hồ sơ trên một tài khoản Google, gồm toàn bộ quyền lợi Pro cả năm — chi tiết tại [trang thanh toán gói Pack-3](/checkout?plan=pack-3&utm_source=shday_notices&utm_medium=press_release&utm_campaign=iphone_duo_seo&utm_content=pack3_cta).',
    'Users can review product details on the [SHDAY Pinnote product page](/pinnote?utm_source=shday_notices&utm_medium=press_release&utm_campaign=iphone_duo_seo&utm_content=notice_cta). The Pack-3 plan costs $60 billed yearly for 3 profiles on one Google account, including every Pro Yearly benefit — details on the [Pack-3 checkout page](/checkout?plan=pack-3&utm_source=shday_notices&utm_medium=press_release&utm_campaign=iphone_duo_seo&utm_content=pack3_cta).',
    '',
    '## Phát biểu đại diện',
    '## Statement from a Representative',
    '',
    '[Quote Placeholder — Nội dung phát biểu chính thức chờ xác nhận từ đại diện SHDAY]',
    '[Quote Placeholder — Official statement pending confirmation from an SHDAY representative]',
    '',
    '— [Media Contact Name], [Title], SHDAY',
    '',
    '## Về SHDAY và Pinnote',
    '## About SHDAY and Pinnote',
    '',
    'SHDAY Pinnote là một nền tảng ghi chú nhanh ngoại tuyến tại shday.app, gồm sổ tay hai màn hình, lệnh Markdown bằng dấu `/`, lưu ngay trên máy và đồng bộ mã hóa giữa các thiết bị khi người dùng đăng nhập.',
    'SHDAY Pinnote is an offline-first quick-notes platform at shday.app, combining a dual-screen notebook, Markdown slash commands, instant on-device saving, and encrypted cross-device sync when users sign in.',
    '',
    '## Liên hệ báo chí',
    '## Media Contact',
    '',
    '[Media Contact Name], [Title], SHDAY — [Email] — [https://shday.app/pinnote](/pinnote?utm_source=shday_notices&utm_medium=press_release&utm_campaign=iphone_duo_seo&utm_content=notice_cta)',
    '',
    'Để tìm hiểu sâu hơn, mời xem bài hướng dẫn đầy đủ tại [bài viết ứng dụng ghi chú cho iPhone Duo trên blog SHDAY](/blog/pinnote-iphone-duo-note-taking-app), hoặc bắt đầu ngay với [SHDAY Pinnote](/pinnote?utm_source=shday_notices&utm_medium=press_release&utm_campaign=iphone_duo_seo&utm_content=notice_cta) và [gói Pack-3](/checkout?plan=pack-3&utm_source=shday_notices&utm_medium=press_release&utm_campaign=iphone_duo_seo&utm_content=pack3_cta).',
    'For more detail, read the full guide in the [SHDAY blog post on note apps for iPhone Duo](/blog/pinnote-iphone-duo-note-taking-app), or start now with [SHDAY Pinnote](/pinnote?utm_source=shday_notices&utm_medium=press_release&utm_campaign=iphone_duo_seo&utm_content=notice_cta) and the [Pack-3 plan](/checkout?plan=pack-3&utm_source=shday_notices&utm_medium=press_release&utm_campaign=iphone_duo_seo&utm_content=pack3_cta).',
    '',
    'PinNote là sản phẩm của SHDAY và không phải sản phẩm chính thức của Apple, iPhone Duo, GoodNotes hay Magic The Gathering; mọi tên thương hiệu khác thuộc về chủ sở hữu tương ứng.',
    'PinNote is an SHDAY product and is not an official product of Apple, iPhone Duo, GoodNotes, or Magic The Gathering; all other brand names belong to their respective owners.',
  ].join('\n'),
  publishDate: '2026-12-11',
  status: 'published',
  pinnedToHeader: false,
  author: 'SHDAY Corporate Communications',
  markdownEnabled: true,
};

export function createInitialAdminState(): AdminStoreState {
  return {
    version: 1,
    users: [],
    orders: [],
    changelogs: [],
    notices: [DUO_PRESS_RELEASE, OFFICIAL_PRESS_RELEASE],
    brandingKit: {
      brandName: 'PinNote',
      monogram: 'PN',
      versionBadge: 'V2 SYSTEM',
      heroTitle: 'PinNote — Brand Identity & Design Evolution',
      heroDescription:
        'Public brand book documenting the Telex-safe naming rationale, V1 → V2 palette shift, flat 0px component kit, and official press & stakeholder guidelines.',
      tagline: 'Dual-Screen Quick Notes — Zero-Latency Offline Scratchpad',
      telexHeading: 'Why "PinNote" Is 100% Telex-Safe',
      telexRationale:
        'Vietnamese users searching Chrome Web Store or Google with active Telex IMEs frequently hit accidental accents. PinNote contains zero tone modifiers (s, f, r, x, j, w), zero dd → đ pairs, and three distinct vowels (i, o, e).',
      v1Summary:
        'Calm, organic stationery palette built around Forest Green & Soft Pink for single-pane personal scratchpads.',
      v2Summary:
        'Semantic 4-color Google flat palette delivering instant multi-folder coding, high dual-screen contrast, and cross-app ecosystem cohesion.',
      exportHeadline: 'Stakeholder & Press Material Export',
      exportDescription:
        'Download the complete PinNote V1→V2 brand summary or machine-readable design token bundle.',
      updatedAt: '2026-05-10',
      posts: [
        {
          id: 'bk-post-story',
          slug: 'flat-0px-architectural-rationale',
          category: 'Brand Story',
          title: 'Flat 0px Architectural System & Dual-Pane Discipline',
          summary:
            'Why PinNote eliminates rounded corners and drop shadows in favor of 1px hairline grids and 3px semantic indicators across 390px and 780px frames.',
          bodyMarkdown:
            '## Zero-Radius Structural Clarity\n\nPinNote treats every note card as a crisp paper index card inside a flat engineering grid:\n\n- **0px corners globally** so 3-note stacks align cleanly on 390px Single Phone and 780px iPhone Duo viewports.\n- **1px `#DADCE0` hairline dividers** replace drop shadows for zero visual noise and instant CLS = 0 rendering.\n- **Semantic 4-color accents** (`#4285F4` Blue, `#34A853` Green, `#FBBC05` Yellow, `#EA4335` Red) guide attention strictly to interactive state.',
          updatedAt: '2026-05-10',
          status: 'published',
          featured: true,
        },
        {
          id: 'bk-post-typography',
          slug: 'bilingual-vietnamese-english-type-pairing',
          category: 'Typography & Color',
          title: 'Bilingual Vietnamese–English Typography Guidelines',
          summary:
            'Standardizing Be Vietnam Pro for Vietnamese primary copy paired with compact English sub-lines and JetBrains Mono for tabular metrics.',
          bodyMarkdown:
            '## Paired Bilingual Hierarchy\n\nAll official PinNote User Guides and stakeholder docs pair **Vietnamese on top** (`14px–15px`, `#202124`) with **English directly underneath** (`11px–12px`, `#5F6368`).\n\n- Use **Be Vietnam Pro** (400/500/600/700) for full Vietnamese diacritic legibility.\n- Use **JetBrains Mono (`tabular-nums`)** for pricing, API quotas, timestamps, and 8-character tracking codes.',
          updatedAt: '2026-05-09',
          status: 'published',
          featured: false,
        },
      ],
    },
    techBlogPosts: [
      {
        id: 'blog-techblog1',
        slug: 'google-sign-in-unauthorized-domain-production',
        titleVi: 'Khi Google Sign-In Từ Chối Ngay Domain Production Của Chính Mình',
        titleEn: 'When Google Sign-In Rejects Its Own Production Domain',
        excerptVi:
          'Giải phẫu lỗi auth/unauthorized-domain cho pinnote.shday.app: vì sao nút đăng nhập hỏng không hẳn vì code, cách chẩn đoán bằng API thay vì phỏng đoán, và quy trình sửa tận gốc để không lặp lại.',
        excerptEn:
          'Anatomy of an auth/unauthorized-domain error on pinnote.shday.app: why a broken sign-in button is not necessarily a code bug, how to diagnose with the API instead of guessing, and the root-cause fix so it never repeats.',
        bodyVi: '', bodyFileVi: 'techblog1.md',
        bodyEn: '', bodyFileEn: 'techblog1.en.md',
        tags: ['Firebase Auth', 'Google OAuth 2.0', 'PWA', 'Chrome Extension MV3', 'TypeScript'],
        status: 'published',
        featured: true,
        publishDate: '2026-12-09',
        author: 'PinNote Team',
        createdAt: '2026-12-09T16:39:00.000Z',
        updatedAt: '2026-12-09T16:39:00.000Z',
      },
      {
        id: 'blog-duo-fit',
        slug: 'app-thich-hop-voi-iphone-duo',
        titleVi: 'App Thích Hợp Với iPhone Duo: 7 Tiêu Chí Chọn Đúng Trong 10 Giây',
        titleEn: 'The Right App for iPhone Duo: 7 Criteria to Choose Well in 10 Seconds',
        excerptVi:
          'App thích hợp với iPhone Duo không chỉ mở được trên máy hai màn hình — nó phải biến 780px thành lợi thế soạn–xem đồng thời. Đây là 7 tiêu chí chọn đúng trong 10 giây.',
        excerptEn:
          'An app suited to iPhone Duo does more than open on a dual-screen device — it turns 780px into a write-and-review advantage. Seven criteria to choose well in 10 seconds.',
        bodyVi: '', bodyFileVi: 'blog-app-thich-hop-voi-iphone-duo.md',
        bodyEn: '', bodyFileEn: 'blog-app-thich-hop-voi-iphone-duo.en.md',
        tags: ['iPhone Duo', 'App Ghi Chú', 'Split Screen 780px', 'PinNote'],
        status: 'published',
        featured: false,
        publishDate: '2026-12-10',
        author: 'PinNote Team',
        createdAt: '2026-12-10T02:00:00.000Z',
        updatedAt: '2026-12-10T02:00:00.000Z',
      },
      {
        id: 'blog-note-duo',
        slug: 'app-ghi-chu-cho-iphone-duo',
        titleVi: 'App Ghi Chú Cho iPhone Duo: Ghi Nhanh Hai Bên, Xem Lại Một Mạch',
        titleEn: 'A Note App for iPhone Duo: Capture on Both Sides, Review in One Flow',
        excerptVi:
          'App ghi chú cho iPhone Duo tốt nhất biến ghi–xem–sửa thành một luồng liền mạch trên 780px: viết, xem trước bằng chế độ Chia đôi, bấm Lưu là xong.',
        excerptEn:
          'The best note app for iPhone Duo turns capture–review–revise into one seamless flow across 780px: write, preview with Split mode, tap Save and you are done.',
        bodyVi: '', bodyFileVi: 'blog-app-ghi-chu-cho-iphone-duo.md',
        bodyEn: '', bodyFileEn: 'blog-app-ghi-chu-cho-iphone-duo.en.md',
        tags: ['iPhone Duo', 'Ghi Chú Nhanh', 'Markdown', 'PinNote'],
        status: 'published',
        featured: false,
        publishDate: '2026-12-10',
        author: 'PinNote Team',
        createdAt: '2026-12-10T02:05:00.000Z',
        updatedAt: '2026-12-10T02:05:00.000Z',
      },
      {
        id: 'blog-duo-note',
        slug: 'ung-dung-note-cho-duo-iphone',
        titleVi: 'Ứng Dụng Note Cho DUO iPhone: Split Screen 780px Có Thật Sự Nhanh Hơn?',
        titleEn: 'A Notes App for DUO iPhone: Is a 780px Split Screen Really Faster?',
        excerptVi:
          'Ứng dụng note cho DUO iPhone chỉ nhanh hơn thật khi được thiết kế cho hai màn hình: không chuyển ngữ cảnh, xem trước trực tiếp, kiểm chứng trong 2 phút.',
        excerptEn:
          'A notes app for DUO iPhone is only truly faster when designed for two screens: no context switching, live preview, and a 2-minute verification test.',
        bodyVi: '', bodyFileVi: 'blog-ung-dung-note-cho-duo-iphone.md',
        bodyEn: '', bodyFileEn: 'blog-ung-dung-note-cho-duo-iphone.en.md',
        tags: ['DUO iPhone', 'Split Screen', 'Năng Suất', 'PinNote'],
        status: 'published',
        featured: false,
        publishDate: '2026-12-10',
        author: 'PinNote Team',
        createdAt: '2026-12-10T02:10:00.000Z',
        updatedAt: '2026-12-10T02:10:00.000Z',
      },
      {
        id: 'blog-polar-vietnam',
        slug: 'dang-ky-polar-sh-o-viet-nam',
        titleVi: 'Đăng Ký Polar.sh Từ Việt Nam: Quy Trình Từng Bước Để Bán Cho Khách Quốc Tế',
        titleEn: 'Registering for Polar.sh from Vietnam: A Step-by-Step Guide to Selling Internationally',
        excerptVi:
          'Hướng dẫn từng bước đăng ký Polar.sh tại Việt Nam: tạo tài khoản, nối payout account ngân hàng VND qua Stripe Connect Express, tạo sản phẩm, khóa API/webhook và kiểm thử trước khi go-live.',
        excerptEn:
          'A step-by-step guide to registering for Polar.sh in Vietnam: account setup, connecting a VND payout account via Stripe Connect Express, products, API keys and webhooks, and testing before go-live.',
        bodyVi: '', bodyFileVi: 'blog-dang-ky-polar-sh-o-viet-nam.md',
        bodyEn: '', bodyFileEn: 'blog-dang-ky-polar-sh-o-viet-nam.en.md',
        tags: ['Polar.sh', 'Thanh Toán Quốc Tế', 'Stripe Connect', 'Việt Nam'],
        status: 'published',
        featured: true,
        publishDate: '2026-12-10',
        author: 'PinNote Team',
        createdAt: '2026-12-10T02:20:00.000Z',
        updatedAt: '2026-12-10T02:20:00.000Z',
      },
      {
        id: 'blog-og-image-v2',
        slug: 'nang-cap-og-image-1200x630-cho-pinnote',
        titleVi: 'Nâng Cấp OG Image 1200×630 Cho PinNote: Ảnh Riêng Cho Từng Đường Link',
        titleEn: 'New 1200×630 OG Images for PinNote: A Dedicated Cover for Every Link',
        excerptVi:
          'Vì sao mọi link shday.app từng hiện icon vuông 512px, cách hệ thống OG mới giữ khung ba tầng nhưng thay màu trầm sâu đạt WCAG AAA, font Việt cục bộ và HTML tĩnh theo từng route để crawler đọc đúng ảnh riêng.',
        excerptEn:
          'Why every shday.app link used to show a 512px square icon, and how the new OG system keeps the three-tier frame while adding deep-tone AAA-safe colors, bundled Vietnamese fonts, and per-route static HTML for crawlers.',
        bodyVi: '', bodyFileVi: 'blog-nang-cap-og-image-1200x630-cho-pinnote.md',
        bodyEn: '', bodyFileEn: 'blog-nang-cap-og-image-1200x630-cho-pinnote.en.md',
        tags: ['Open Graph', 'SEO', '1200x630', 'Cloudflare Pages', 'PinNote'],
        status: 'published',
        featured: true,
        publishDate: '2026-12-11',
        author: 'PinNote Team',
        createdAt: '2026-12-11T00:00:00.000Z',
        updatedAt: '2026-12-11T00:00:00.000Z',
      },
      {
        id: 'blog-pinnote-iphone-duo-note',
        slug: 'pinnote-iphone-duo-note-taking-app',
        titleVi: 'App Ghi Chú Cho iPhone Duo Theo Trang',
        titleEn: 'Best Note App for iPhone Duo: Pages, Meetings & MTG',
        excerptVi:
          'App ghi chú cho iPhone Duo theo trang: chọn đúng tiêu chí, phác thảo nhanh trong họp và dùng làm bảng điểm Magic The Gathering với PinNote.',
        excerptEn:
          'Page-based note app for iPhone Duo: pick the right criteria, sketch fast in meetings, and track Magic The Gathering scores with PinNote.',
        bodyVi: '', bodyFileVi: 'blog-pinnote-iphone-duo-note-taking-app.md',
        bodyEn: '', bodyFileEn: 'blog-pinnote-iphone-duo-note-taking-app.en.md',
        tags: ['iPhone Duo', 'Page-Based Notes', 'GoodNotes Alternative', 'MTG Score Pad', 'PinNote'],
        status: 'published',
        featured: false,
        publishDate: '2026-12-11',
        author: 'PinNote Team',
        createdAt: '2026-12-11T07:00:00.000Z',
        updatedAt: '2026-12-11T07:00:00.000Z',
      },
      {
        id: 'blog-vibecode-plan-build',
        slug: 'vibecode-khong-bug-voi-plan-mode-build-mode-opencode',
        titleVi: 'Vibe Code Không Bug: Bí Quyết Dùng Plan Mode & Build Mode Trên OpenCode',
        titleEn: 'Bug-Free Vibe Coding: Master Plan Mode & Build Mode in OpenCode',
        excerptVi:
          'Làm sao vibe code bằng AI Coding Agent trên terminal không bị sửa nhầm hay sinh bug? Khám phá quy trình Plan Mode kiểm chứng trước, Build Mode thực thi sau với OpenCode.',
        excerptEn:
          "Stop AI coding agents from breaking your repo. Learn how to vibe code bug-free in the terminal using OpenCode's read-only Plan Mode before switching to Build Mode.",
        bodyVi: '', bodyFileVi: 'blog-vibecode-khong-bug-voi-plan-mode-build-mode-opencode.md',
        bodyEn: '', bodyFileEn: 'blog-vibecode-khong-bug-voi-plan-mode-build-mode-opencode.en.md',
        tags: ['Vibe Coding', 'OpenCode', 'AI Coding Agent', 'Terminal', 'Productivity'],
        status: 'published',
        featured: false,
        publishDate: '2026-12-12',
        author: 'PinNote Team',
        createdAt: '2026-12-12T00:00:00.000Z',
        updatedAt: '2026-12-12T00:00:00.000Z',
      },
      {
        id: 'blog-cve-cwe-test-id',
        slug: 'cve-vs-cwe-va-format-ma-dinh-danh-test',
        titleVi: 'CVE vs CWE: Phân biệt và format mã định danh thống nhất cho mọi loại test',
        titleEn: 'CVE vs CWE: Telling Them Apart + One Unified Test ID Format',
        excerptVi:
          'CVE và CWE là hai khái niệm khác nhau, và test bảo mật không nhất thiết phải có CVE.',
        excerptEn:
          'CVE and CWE are two different things, and security tests do not necessarily need a CVE.',
        bodyVi: '', bodyFileVi: 'blog-cve-vs-cwe-va-format-ma-dinh-danh-test.md',
        bodyEn: '', bodyFileEn: 'blog-cve-vs-cwe-va-format-ma-dinh-danh-test.en.md',
        tags: ['security', 'testing', 'cve', 'cwe', 'qa'],
        status: 'published',
        featured: false,
        publishDate: '2026-12-12',
        author: 'PinNote Team',
        createdAt: '2026-12-11T23:59:54.000Z',
        updatedAt: '2026-12-11T23:59:54.000Z',
      },
      {
        id: 'blog-appstore-guidelines-reject',
        slug: 'app-store-review-guidelines-bi-reject-khi-dua-app-len-app-store',
        titleVi:
          'Hiểu Thêm Về App Store Review Guidelines: Những Điểm Nhạy Cảm Dễ Bị Từ Chối Khi Đưa App Lên App Store',
        titleEn:
          'App Store Review Guidelines Explained: Sensitive Points That Get Apps Rejected on the App Store',
        excerptVi:
          'App bị reject vì Guideline 4.2, 4.8 hay 3.1.1? Checklist thực tế cho dev chuyển PWA/web sang iOS về Sign in with Apple, Apple IAP và bẫy wrapper.',
        excerptEn:
          'Rejected for Guideline 4.2, 4.8, or 3.1.1? A practical checklist for moving a PWA or web app to iOS — Sign in with Apple, Apple IAP, and wrapper traps.',
        bodyVi: '', bodyFileVi: 'blog-app-store-review-guidelines-bi-reject-khi-dua-app-len-app-store.md',
        bodyEn: '', bodyFileEn: 'blog-app-store-review-guidelines-bi-reject-khi-dua-app-len-app-store.en.md',
        tags: ['App Store Review Guidelines', 'Guideline 4.2', 'Guideline 4.8', 'Guideline 3.1.1', 'Sign in with Apple', 'Apple In-App Purchase', 'PWA sang iOS'],
        status: 'published',
        featured: false,
        publishDate: '2026-12-12',
        author: 'PinNote Team',
        createdAt: '2026-12-12T00:00:00.000Z',
        updatedAt: '2026-12-12T00:00:00.000Z',
      },
      {
        id: 'blog-go-little-snitch-mat-mang',
        slug: 'go-little-snitch-sai-cach-mat-mat-wi-fi',
        titleVi:
          'Bài Học Xương Máu Trên macOS: Gỡ Little Snitch Bằng Cách Kéo Vào Thùng Rác Và Cái Kết Mất Sạch Wi-Fi',
        titleEn:
          'A Painful macOS Lesson: Deleting Little Snitch by Dragging It to the Trash and Losing All Wi-Fi',
        excerptVi:
          'Kéo Little Snitch.app vào Thùng rác chỉ xóa giao diện — Network Extension và daemon at.obdev.littlesnitch.* vẫn chặn toàn bộ lưu lượng. Triệu chứng Wi-Fi đầy vạch nhưng mất Internet, cách truy vết bằng systemextensionsctl và sfltool, quy trình dọn sạch 4 bước.',
        excerptEn:
          'Dragging Little Snitch.app to the Trash removes only the UI — the Network Extension and at.obdev.littlesnitch.* daemons keep blocking all traffic. Full Wi-Fi bars with no internet, how to trace it with systemextensionsctl and sfltool, and a 4-step full cleanup.',
        bodyVi: '', bodyFileVi: 'blog-go-little-snitch-sai-cach-mat-mat-wi-fi.md',
        bodyEn: '', bodyFileEn: 'blog-go-little-snitch-sai-cach-mat-mat-wi-fi.en.md',
        tags: ['macOS', 'Little Snitch', 'Network Extension', 'LaunchDaemons', 'firewall', 'mạng', 'uninstall'],
        status: 'published',
        featured: false,
        publishDate: '2026-12-13',
        author: 'PinNote Team',
        createdAt: '2026-12-13T00:00:00.000Z',
        updatedAt: '2026-12-13T00:00:00.000Z',
      },
    ],
    promoCodes: [],
    promoRedemptions: [],
    techNotes: [],
    featureFlags: {
      wordscapesMiniGame: true,
      labubuPetCuddle: true,
      publicRegistration: true,
      maintenanceMode: false,
    },
    gameEconomy: {
      minutesPerLabubu: 30,
    },
    analyticsConfig: {
      ga4MeasurementId: '',
      gscVerificationToken: '',
      gscServiceAccountEmail: '',
      gscPropertyUrl: 'https://shday.app',
      lastSavedAt: null,
    },
    searchQueries: [],
    pwaInstallCount: 0,
    pageviews24h: 0,
    activeUsersNow: 0,
    auditLog: [],
  };
}

export function loadAdminStateSync(): AdminStoreState {
  try {
    const raw = window.localStorage.getItem(ADMIN_STORAGE_KEY);
    if (!raw) return createInitialAdminState();
    const parsed = JSON.parse(raw) as Partial<AdminStoreState>;
    const fallback = createInitialAdminState();
    const normalizedUsers: AdminUserRecord[] =
      (Array.isArray(parsed.users) ? parsed.users : fallback.users)
        .map((u, i) => {
          const fallbackUser = fallback.users.find(
            (fu) => fu.email.toLowerCase() === String(u.email ?? '').toLowerCase()
          );
          return {
            ...u,
            googleSub:
              typeof u.googleSub === 'string' && u.googleSub.trim()
                ? u.googleSub.trim()
                : fallbackUser?.googleSub ?? `10900000000000000${100 + i}`,
            entitlementStatus: u.entitlementStatus ?? fallbackUser?.entitlementStatus ?? 'active',
            lastActiveAt: u.lastActiveAt ?? fallbackUser?.lastActiveAt ?? u.joinedAt,
            syncedSurfaces:
              Array.isArray(u.syncedSurfaces) && u.syncedSurfaces.length > 0
                ? u.syncedSurfaces
                : fallbackUser?.syncedSurfaces ?? ['PWA'],
          };
        })
        .filter((u) => !isLegacySeedUser(u))
        .map(stripLegacySeedEngagement);

    const normalizedOrders = (Array.isArray(parsed.orders) ? parsed.orders : fallback.orders)
      .filter((o) => !LEGACY_SEED_ORDER_IDS.has(o.id))
      .map((o) => {
        const fallbackOrder = fallback.orders.find((fo) => fo.id === o.id);
        const matchedUser = normalizedUsers.find(
          (u) => u.email.toLowerCase() === String(o.userEmail ?? '').toLowerCase()
        );
        return {
          ...o,
          googleSub: o.googleSub || fallbackOrder?.googleSub || matchedUser?.googleSub,
          originSurface: o.originSurface || fallbackOrder?.originSurface || 'PWA',
        };
      });

    return {
      version: 1,
      users: normalizedUsers,
      orders: normalizedOrders,
      changelogs: (Array.isArray(parsed.changelogs) ? parsed.changelogs : fallback.changelogs).filter(
        (entry) => !LEGACY_SEED_CHANGELOG_IDS.has(entry.id)
      ),
      notices: [DUO_PRESS_RELEASE, OFFICIAL_PRESS_RELEASE, ...(Array.isArray(parsed.notices) ? parsed.notices : fallback.notices)]
        .filter(
          (notice, idx, arr) =>
            !LEGACY_SEED_NOTICE_IDS.has(notice.id) && arr.findIndex((n) => n.id === notice.id) === idx
        ),
      brandingKit: parsed.brandingKit
        ? {
            ...fallback.brandingKit,
            ...parsed.brandingKit,
            posts: Array.isArray(parsed.brandingKit.posts)
              ? parsed.brandingKit.posts
              : fallback.brandingKit.posts,
          }
        : fallback.brandingKit,
      techNotes: (Array.isArray(parsed.techNotes) ? parsed.techNotes : fallback.techNotes).filter(
        (entry) => !LEGACY_SEED_TECH_NOTE_IDS.has(entry.id)
      ),
      techBlogPosts: (() => {
        const stored = (Array.isArray(parsed.techBlogPosts) ? parsed.techBlogPosts : []) as TechBlogPostEntry[];
        legacyBlogPosts = stored;
        // Persist the migration immediately: the main key is rewritten
        // without bodies on the next save, so bodies must already be safe
        // under the blog key (written once, only while it is absent).
        try {
          if (stored.length > 0 && !window.localStorage.getItem(BLOG_OVERRIDES_STORAGE_KEY)) {
            window.localStorage.setItem(BLOG_OVERRIDES_STORAGE_KEY, JSON.stringify(stored));
          }
        } catch {
          // quota — blogOverrides.loadBlogOverrides retries migration later
        }
        const seedBySlug = new Map(fallback.techBlogPosts.map((p) => [p.slug, p]));
        const storedSlugs = new Set(stored.map((p) => p?.slug));
        const missingSeedPosts = fallback.techBlogPosts.filter((p) => !storedSlugs.has(p.slug));
        // Boot state stays metadata-only: full bodies live in the separate
        // blog-overrides key and load lazily on first Blog/Admin entry, so
        // startup on other routes never carries article text.
        const strippedStored = stored.map((p) => ({
          ...p,
          bodyVi: '',
          bodyEn: '',
          bodyFileVi: p.bodyFileVi ?? seedBySlug.get(p.slug)?.bodyFileVi,
          bodyFileEn: p.bodyFileEn ?? seedBySlug.get(p.slug)?.bodyFileEn,
        }));
        return [...missingSeedPosts, ...strippedStored];
      })(),
      promoCodes: Array.isArray(parsed.promoCodes) ? parsed.promoCodes : fallback.promoCodes,
      promoRedemptions: Array.isArray(parsed.promoRedemptions)
        ? parsed.promoRedemptions
        : fallback.promoRedemptions,
      featureFlags: {
        ...fallback.featureFlags,
        ...(parsed.featureFlags ?? {}),
      },
      gameEconomy: {
        minutesPerLabubu:
          typeof parsed.gameEconomy?.minutesPerLabubu === 'number'
            ? parsed.gameEconomy.minutesPerLabubu
            : fallback.gameEconomy.minutesPerLabubu,
      },
      analyticsConfig: {
        ...fallback.analyticsConfig,
        ...(parsed.analyticsConfig ?? {}),
      },
      searchQueries: (Array.isArray(parsed.searchQueries) ? parsed.searchQueries : []).filter(
        (query) => !LEGACY_SEED_SEARCH_QUERIES.has(query.query)
      ),
      pwaInstallCount: purgeLegacyMetric(
        parsed.pwaInstallCount,
        LEGACY_SEED_METRICS.pwaInstallCount
      ),
      pageviews24h: purgeLegacyMetric(parsed.pageviews24h, LEGACY_SEED_METRICS.pageviews24h),
      activeUsersNow: purgeLegacyMetric(
        parsed.activeUsersNow,
        LEGACY_SEED_METRICS.activeUsersNow
      ),
      auditLog: (Array.isArray(parsed.auditLog) ? parsed.auditLog : fallback.auditLog).filter(
        (entry) => !LEGACY_SEED_AUDIT_IDS.has(entry.id)
      ),
    };
  } catch {
    return createInitialAdminState();
  }
}

export function saveAdminState(state: AdminStoreState): void {
  // Blog posts (with bodies) persist under their own key, loaded lazily;
  // the main key keeps an empty array so boot never parses article text.
  const { techBlogPosts, ...rest } = state;
  saveBlogOverrides(techBlogPosts);
  const serialized = JSON.stringify({ ...rest, techBlogPosts: [] });
  try {
    window.localStorage.setItem(ADMIN_STORAGE_KEY, serialized);
  } catch {
    // Ignore localStorage quota failures
  }
  try {
    const g = globalThis as unknown as {
      chrome?: { storage?: { local?: { set: (items: Record<string, unknown>) => void } } };
    };
    g.chrome?.storage?.local?.set({ [ADMIN_STORAGE_KEY]: serialized });
  } catch {
    // Ignore extension storage failures
  }
}

export function loadSandboxRoleSync(fallbackRole: UserRole): UserRole {
  const safeFallback: UserRole = fallbackRole === 'admin' ? 'free' : fallbackRole;
  try {
    const raw = window.localStorage.getItem(SANDBOX_ROLE_KEY);
    if (raw === 'guest' || raw === 'free' || raw === 'pro' || raw === 'lifetime') {
      return raw;
    }
    return safeFallback;
  } catch {
    return safeFallback;
  }
}

export function saveSandboxRole(role: UserRole): void {
  if (role === 'admin') return;
  try {
    window.localStorage.setItem(SANDBOX_ROLE_KEY, role);
  } catch {
    // Ignore storage errors
  }
}

export function appendAuditEntry(
  prev: AuditLogEntry[],
  actorEmail: string,
  action: string,
  category: AuditLogEntry['category'],
  details: string
): AuditLogEntry[] {
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const entry: AuditLogEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: stamp,
    actorEmail,
    action,
    category,
    details,
  };
  return [entry, ...prev].slice(0, 100);
}

export interface SmartInsightsReport {
  grossRevenue: number;
  netCashflow: number;
  mrr: number;
  lifetimeRevenue: number;
  pendingRevenue: number;
  conversionRatePct: number;
  avgRetentionHours: number;
  momGrowthPct: number;
  highestConvertingTier: Exclude<PlanTier, 'Free'>;
  retentionMultiplier: number;
  projected30dRunway: number;
  monthlySeries: Array<{ month: string; revenue: number; mrr: number }>;
  hasSalesData: boolean;
  hasUserData: boolean;
}

/**
 * Pure mathematical insights engine derived live from current users & approved/pending orders.
 */
export function computeSmartInsights(state: AdminStoreState): SmartInsightsReport {
  const approved = state.orders.filter((o) => o.status === 'Approved');
  const pending = state.orders.filter((o) => o.status === 'Pending');

  const grossRevenue = approved.reduce((sum, o) => sum + o.amountUsd, 0);
  // Net cashflow accounts for ~3.4% payment gateway processing fee
  const netCashflow = Math.round(grossRevenue * 0.966 * 100) / 100;
  const pendingRevenue = pending.reduce((sum, o) => sum + o.amountUsd, 0);

  const lifetimeRevenue = approved
    .filter((o) => o.planTier === 'Lifetime')
    .reduce((sum, o) => sum + o.amountUsd, 0);

  // MRR computed from active non-admin subscribers (Pro Monthly = $4/mo, Pro Yearly = $32/12)
  const nonAdminUsers = state.users.filter((u) => u.role !== 'admin');
  const mrr =
    Math.round(
      nonAdminUsers.reduce((sum, u) => {
        if (u.status === 'Locked') return sum;
        if (u.planTier === 'Pro Monthly') return sum + 4;
        if (u.planTier === 'Pro Yearly') return sum + 32 / 12;
        return sum;
      }, 0) * 100
    ) / 100;

  const paidUsers = nonAdminUsers.filter((u) => u.planTier !== 'Free');
  const conversionRatePct =
    nonAdminUsers.length > 0
      ? Math.round((paidUsers.length / nonAdminUsers.length) * 1000) / 10
      : 0;

  const avgRetentionHours =
    state.users.length > 0
      ? Math.round(
          (state.users.reduce((sum, u) => sum + u.retentionHours, 0) / state.users.length) * 10
        ) / 10
      : 0;

  // Highest converting paid tier by approved orders
  const tierCounts: Record<Exclude<PlanTier, 'Free'>, number> = {
    'Pro Monthly': 0,
    'Pro Yearly': 0,
    Lifetime: 0,
  };
  for (const o of approved) {
    tierCounts[o.planTier] += 1;
  }
  const highestConvertingTier = (
    Object.entries(tierCounts) as Array<[Exclude<PlanTier, 'Free'>, number]>
  ).sort((a, b) => b[1] - a[1])[0][0];

  // Retention-to-upgrade correlation: conversion rate for the cohort at or above two hours compared with the cohort below two hours.
  const highRet = nonAdminUsers.filter((u) => u.retentionHours >= 2);
  const lowRet = nonAdminUsers.filter((u) => u.retentionHours < 2);
  const highRate =
    highRet.length > 0
      ? highRet.filter((u) => u.planTier !== 'Free').length / highRet.length
      : 0;
  const lowRate =
    lowRet.length > 0
      ? lowRet.filter((u) => u.planTier !== 'Free').length / lowRet.length
      : 0;
  // No synthetic lift: when either cohort is empty the ratio is neutral (1.0x).
  const retentionMultiplier =
    lowRate > 0 ? Math.round((highRate / lowRate) * 10) / 10 : 1.0;

  // Six real calendar months derived only from approved order timestamps.
  const now = new Date();
  const months: Array<{ key: string; month: string; revenue: number }> = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      month: d.toLocaleString('en-US', { month: 'short' }),
      revenue: 0,
    });
  }
  for (const order of approved) {
    const ts = Date.parse(order.processedAt ?? order.createdAt);
    if (!Number.isFinite(ts)) continue;
    const d = new Date(ts);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const bucket = months.find((m) => m.key === key);
    if (bucket) bucket.revenue += order.amountUsd;
  }

  const currentMonthRev = months[months.length - 1]?.revenue ?? 0;
  const prevMonthRev = months[months.length - 2]?.revenue ?? 0;
  const momGrowthPct =
    prevMonthRev > 0
      ? Math.round(((currentMonthRev - prevMonthRev) / prevMonthRev) * 1000) / 10
      : 0;

  const monthlySeries = months.map((m, idx) => ({
    month: m.month,
    revenue: Math.round(m.revenue * 100) / 100,
    mrr: idx === months.length - 1 ? mrr : 0,
  }));

  // Projected 30-day cashflow = real MRR + 65% of the real pending pipeline.
  const projected30dRunway = Math.round((mrr + pendingRevenue * 0.65) * 100) / 100;

  return {
    grossRevenue,
    netCashflow,
    mrr,
    lifetimeRevenue,
    pendingRevenue,
    conversionRatePct,
    avgRetentionHours,
    momGrowthPct,
    highestConvertingTier,
    retentionMultiplier,
    projected30dRunway,
    monthlySeries,
    hasSalesData: approved.length > 0 || pending.length > 0,
    hasUserData: nonAdminUsers.length > 0,
  };
}

export function exportFullAdminJson(state: AdminStoreState): void {
  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'PinNote Admin & Operations Backup',
      schemaVersion: state.version,
      data: state,
    },
    null,
    2
  );
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pinnote-admin-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function validateImportedAdminJson(rawText: string): AdminStoreState | null {
  try {
    const parsed = JSON.parse(rawText) as { data?: Partial<AdminStoreState> } & Partial<AdminStoreState>;
    const candidate = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
    if (!Array.isArray(candidate.users) || !Array.isArray(candidate.orders)) {
      return null;
    }
    const base = createInitialAdminState();
    return {
      ...base,
      ...candidate,
      version: 1,
      featureFlags: { ...base.featureFlags, ...(candidate.featureFlags ?? {}) },
      gameEconomy: {
        minutesPerLabubu:
          typeof candidate.gameEconomy?.minutesPerLabubu === 'number'
            ? candidate.gameEconomy.minutesPerLabubu
            : base.gameEconomy.minutesPerLabubu,
      },
      analyticsConfig: { ...base.analyticsConfig, ...(candidate.analyticsConfig ?? {}) },
    };
  } catch {
    return null;
  }
}

export function mapPlanTierToRole(planTier: PlanTier, currentRole: UserRole): UserRole {
  if (currentRole === 'admin') return 'admin';
  if (planTier === 'Lifetime') return 'lifetime';
  if (planTier === 'Pro Monthly' || planTier === 'Pro Yearly') return 'pro';
  return 'free';
}

export function isValidAdminUserEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function buildUserDisplayRecord(
  email: string,
  planTier: PlanTier,
  googleSub?: string,
  displayNameOverride?: string
): AdminUserRecord {
  const cleanEmail = email.trim().toLowerCase();
  const namePart = cleanEmail.split('@')[0].replace(/[._-]+/g, ' ');
  const displayName =
    displayNameOverride?.trim() ||
    namePart
      .split(' ')
      .filter(Boolean)
      .map((w) => w[0].toUpperCase() + w.slice(1))
      .join(' ');
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  return {
    id: `usr-${Date.now()}`,
    googleSub: googleSub?.trim() || `sub-${Date.now().toString(36)}`,
    name: displayName || 'PinNote User',
    email: cleanEmail,
    role: mapPlanTierToRole(planTier, 'free'),
    planTier,
    entitlementStatus: 'active',
    retentionHours: 0,
    labubuCount: planTier === 'Free' ? 0 : 1,
    status: 'Active',
    joinedAt: now.toISOString().slice(0, 10),
    lastActiveAt: stamp,
    syncedSurfaces: ['PWA'],
  };
}

export function upsertGoogleUserInDirectory(
  users: AdminUserRecord[],
  profile: {
    sub: string;
    email: string;
    name: string;
    picture?: string;
    isAdmin: boolean;
  },
  surface: 'PWA' | 'Extension'
): AdminUserRecord[] {
  const normalizedSub = profile.sub.trim().toLowerCase();
  const normalizedEmail = profile.email.trim().toLowerCase();
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;

  const existingIdx = users.findIndex(
    (u) =>
      (u.googleSub && u.googleSub.trim().toLowerCase() === normalizedSub) ||
      u.email.trim().toLowerCase() === normalizedEmail
  );

  if (existingIdx >= 0) {
    return users.map((u, idx) => {
      if (idx !== existingIdx) return u;
      const surfaces = Array.from(new Set([...(u.syncedSurfaces ?? []), surface]));
      return {
        ...u,
        googleSub: profile.sub,
        name: profile.name || u.name,
        picture: profile.picture || u.picture,
        role: profile.isAdmin ? 'admin' : u.role,
        lastActiveAt: stamp,
        syncedSurfaces: surfaces,
      };
    });
  }

  const newRecord: AdminUserRecord = {
    id: `usr-${Date.now()}`,
    googleSub: profile.sub,
    name: profile.name || normalizedEmail.split('@')[0] || 'Google User',
    email: normalizedEmail,
    picture: profile.picture,
    role: profile.isAdmin ? 'admin' : 'free',
    planTier: profile.isAdmin ? 'Lifetime' : 'Free',
    entitlementStatus: 'active',
    retentionHours: 0.1,
    labubuCount: 0,
    status: 'Active',
    joinedAt: now.toISOString().slice(0, 10),
    lastActiveAt: stamp,
    syncedSurfaces: [surface],
  };

  return [newRecord, ...users];
}
