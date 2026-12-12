import type {
  BilingualRoleGuide,
  GuideDownloadFormat,
  UserGuideRoleId,
} from '../types/userGuide';

export const USER_GUIDE_ROLE_ORDER: UserGuideRoleId[] = ['admin', 'paid', 'free', 'guest'];

export const BILINGUAL_USER_GUIDES: Record<UserGuideRoleId, BilingualRoleGuide> = {
  admin: {
    roleId: 'admin',
    badgeCode: 'ADMIN · RBAC',
    accentColor: '#EA4335',
    accentTextColor: '#FFFFFF',
    audienceTitle: {
      vi: 'Hướng dẫn dành cho Quản trị viên (Admin)',
      en: 'Administrator Operations Guide',
    },
    shortLabel: {
      vi: 'Quản trị viên',
      en: 'Admin',
    },
    subtitle: {
      vi: 'Toàn bộ quy trình vận hành Admin Zone (/admin): xuất bản thông báo, thông cáo báo chí, chỉnh sửa bộ nhận diện thương hiệu, duyệt gói trả phí, quản trị quảng cáo trực tiếp và theo dõi mã tải tài liệu API.',
      en: 'End-to-end handbook for operating Admin Zone (/admin): publishing notices and press releases, editing the Branding Kit, approving paid plans, managing direct brand ads, and auditing API download telemetry.',
    },
    readTime: {
      vi: 'Thời lượng đọc: 6 phút · Cấp quyền Google SSO Admin Allowlist',
      en: 'Reading time: 6 min · Requires Google SSO Admin Allowlist',
    },
    keyCapabilities: [
      {
        vi: 'Xuất bản Thông báo hệ thống & Thông cáo báo chí Markdown ghim lên thanh Header',
        en: 'Publish system notices & Markdown press releases pinned to the top Header Ticker',
      },
      {
        vi: 'Chỉnh sửa trực tiếp nội dung và bài viết Bộ nhận diện thương hiệu (/branding-identity)',
        en: 'Edit Branding Kit identity copy, guidelines, and brand story posts live in place',
      },
      {
        vi: 'Duyệt đơn nâng cấp gói, cấp quyền API trả phí và quản lý tài trợ trực tiếp',
        en: 'Approve plan activations, manage Paid API quotas/keys, and govern direct brand ads',
      },
      {
        vi: 'Theo dõi mã tải tài liệu 8 ký tự ([A-Z0-9]{8}) theo từng nhóm người dùng tại API Dashboard',
        en: 'Audit 8-character alphanumeric download tracking codes per user segment in the API Dashboard',
      },
    ],
    sections: [
      {
        id: 'admin-studio',
        code: '01',
        heading: {
          vi: 'Khởi chạy Admin Zone & Studio Nội dung, Báo chí, Thương hiệu',
          en: 'Entering Admin Zone & the Content, Press & Branding Studio',
        },
        summary: {
          vi: 'Truy cập /admin bằng tài khoản Google SSO trong danh sách cho phép để mở ngay 4 khu vực điều hành chính.',
          en: 'Sign in with an allowlisted Google SSO account at /admin to access the four top-level operational pillars.',
        },
        steps: [
          {
            id: 'adm-s1',
            stepNumber: '01',
            title: {
              vi: 'Đăng nhập Google SSO và mở mục Content & Branding',
              en: 'Sign in via Google SSO and open the Content & Branding tab',
            },
            body: {
              vi: 'Mở đường dẫn /admin hoặc nhấn nút Admin trên thanh điều hướng. Thanh truy cập nhanh ngay dưới tiêu đề cho phép tạo mới Thông báo, Thông cáo báo chí hoặc mở trình chỉnh sửa Thương hiệu chỉ với 1 lần nhấn.',
              en: 'Navigate to /admin or click the Admin button in the top bar. The Quick Publish bar directly beneath the masthead launches Notices, Press Releases, or the Branding Kit editor in a single click.',
            },
            routeHint: '/admin → Content & Branding',
          },
          {
            id: 'adm-s2',
            stepNumber: '02',
            title: {
              vi: 'Quản lý Thông báo hệ thống & Ghim lên Header Ticker',
              en: 'Create, schedule, and pin System Notices to the Header Broadcast Bar',
            },
            body: {
              vi: 'Trong phân mục System Notices, nhấn + New Notice để nhập tiêu đề, chọn mức độ (Notice xanh dương hoặc Urgent đỏ), thiết lập ngày phát hành hoặc lịch hẹn và bật Pin to Header Ticker để hiển thị tức thì cho toàn bộ người dùng.',
              en: 'Inside System Notices, click + New Notice to set the headline, choose severity (Blue Notice or Red Urgent), schedule the publish date, and toggle Pin to Header Ticker for immediate top-bar broadcast.',
            },
          },
          {
            id: 'adm-s3',
            stepNumber: '03',
            title: {
              vi: 'Soạn thảo Thông cáo báo chí (Press Releases) bằng Markdown',
              en: 'Draft, preview, and publish Markdown Press Releases',
            },
            body: {
              vi: 'Chuyển sang phân mục Press Releases để viết nội dung báo chí bằng cú pháp Markdown (tiêu đề #, danh sách, trích dẫn, liên kết), xem trước trực tiếp song song trước khi xuất bản ra /branding-identity#notices.',
              en: 'Switch to Press Releases to compose official announcements in Markdown with live side-by-side preview before publishing directly to /branding-identity#notices.',
            },
          },
          {
            id: 'adm-s4',
            stepNumber: '04',
            title: {
              vi: 'Chỉnh sửa Bộ nhận diện & Bài viết Thương hiệu (/branding-identity)',
              en: 'Edit Brand Identity copy, guidelines, and Branding Kit posts in place',
            },
            body: {
              vi: 'Mở phân mục Brand Identity & Kit để cập nhật khẩu hiệu, câu chuyện an toàn gõ Telex, mô tả V1→V2 và thêm/sửa/ẩn các bài viết hướng dẫn thương hiệu. Mọi thay đổi đồng bộ lập tức sang trang công khai /branding-identity.',
              en: 'Open Brand Identity & Kit to update the hero tagline, Telex-safety rationale, V1→V2 evolution notes, and create or edit Branding Kit posts. Changes reflect immediately on /branding-identity.',
            },
            routeHint: '/branding-identity',
          },
        ],
        callout: {
          tone: 'red',
          label: {
            vi: 'Lưu ý phân quyền RBAC phía máy chủ',
            en: 'Server-Enforced Admin RBAC Boundary',
          },
          body: {
            vi: 'Quyền Admin được xác thực bằng mã định danh Google SSO (sub/email) trên cả giao diện và API máy chủ. Tài khoản ngoài danh sách cho phép sẽ nhận mã 403.',
            en: 'Admin privileges are verified by Google SSO identity (sub/email) across both the UI and backend APIs. Unauthorized accounts receive HTTP 403.',
          },
        },
      },
      {
        id: 'admin-ops-api',
        code: '02',
        heading: {
          vi: 'Duyệt gói, Quản trị Quảng cáo Trực tiếp & API Dashboard',
          en: 'Plan Approvals, Direct Brand Ads & the Admin API Dashboard',
        },
        summary: {
          vi: 'Kiểm soát toàn bộ doanh thu gói trả phí, tài trợ thương hiệu trực tiếp và nhật ký tải tài liệu hướng dẫn có mã theo dõi 8 ký tự.',
          en: 'Oversee paid plan activations, direct brand sponsorships, and 8-character alphanumeric User Guide download analytics.',
        },
        steps: [
          {
            id: 'adm-s5',
            stepNumber: '01',
            title: {
              vi: 'Duyệt yêu cầu nâng cấp tại Users & Plans',
              en: 'Review and approve plan activations in Users & Plans',
            },
            body: {
              vi: 'Kiểm tra mã giao dịch tại tab Activation Approvals, nhấn Approve để tự động nâng hạng người dùng sang Pro/Lifetime, xuất hóa đơn A4 và đồng bộ tức thì sang PWA & Chrome Extension.',
              en: 'Inspect payment proofs under Activation Approvals and click Approve to unlock Pro/Lifetime entitlements, generate an A4 receipt, and push live status to PWA and Chrome Extension.',
            },
          },
          {
            id: 'adm-s6',
            stepNumber: '02',
            title: {
              vi: 'Quản lý Quảng cáo Trực tiếp & Báo cáo Đối tác tại Ads & Ops',
              en: 'Govern Direct Brand Ad placements & partner reports in Ads & Ops',
            },
            body: {
              vi: 'Tạo nhà tài trợ, thiết lập ngân sách hiển thị, giới hạn tối đa 1 vị trí không làm xô lệch bố cục (CLS = 0) và chia sẻ đường dẫn báo cáo chỉ đọc cho thương hiệu đối tác.',
              en: 'Configure direct brand sponsors, cap impressions, enforce zero-CLS placement limits outside the editor, and share read-only campaign reports with partners.',
            },
          },
          {
            id: 'adm-s7',
            stepNumber: '03',
            title: {
              vi: 'Theo dõi mã tải hướng dẫn 8 ký tự tại API Dashboard',
              en: 'Audit 8-char alphanumeric guide download codes in the API Dashboard',
            },
            body: {
              vi: 'Trong mục API Dashboard, xem tổng lượt tải, phân bổ theo 4 nhóm tài liệu (Admin, Paid, Free, Guest), lọc theo mã 8 ký tự (ví dụ: A7K92M4X) hoặc email người tải cùng dấu thời gian chính xác.',
              en: 'Inside API Dashboard, inspect total downloads, per-role breakdown (Admin, Paid, Free, Guest), and search/filter individual 8-char alphanumeric tracking codes (e.g. A7K92M4X), user email/sub, and timestamps.',
            },
            routeHint: '/admin → API Dashboard',
          },
        ],
      },
    ],
  },

  paid: {
    roleId: 'paid',
    badgeCode: 'PAID · PRO & LIFETIME',
    accentColor: '#34A853',
    accentTextColor: '#FFFFFF',
    audienceTitle: {
      vi: 'Hướng dẫn dành cho Người dùng Trả phí theo Gói',
      en: 'Paid Plan Users Guide (Pro Monthly, Pro Yearly & Lifetime)',
    },
    shortLabel: {
      vi: 'Gói Trả phí',
      en: 'Paid Plans',
    },
    subtitle: {
      vi: 'Khai thác tối đa quyền lợi gói Pro & Lifetime: không gian viết Focus toàn màn hình, đồng bộ đa thiết bị PWA + Chrome Extension, Paid API riêng cho website cá nhân và trải nghiệm hoàn toàn không quảng cáo.',
      en: 'Unlock the full value of Pro & Lifetime tiers: distraction-free Focus Mode, cross-device PWA + Chrome Extension sync, Paid Sync API keys for personal sites, and a 100% ad-free workspace.',
    },
    readTime: {
      vi: 'Thời lượng đọc: 5 phút · Áp dụng cho Pro Monthly, Pro Yearly & Lifetime',
      en: 'Reading time: 5 min · Applies to Pro Monthly, Pro Yearly & Lifetime',
    },
    keyCapabilities: [
      {
        vi: 'Trải nghiệm 100% không quảng cáo trên cả PWA và Chrome Extension',
        en: '100% ad-free workspace across both the web PWA and Chrome Extension',
      },
      {
        vi: 'Tạo API Key riêng (pn_live_...), cấu hình Webhook và xuất JSON/Markdown/RSS',
        en: 'Issue private Paid API keys (pn_live_...), configure webhooks, and export JSON/Markdown/RSS',
      },
      {
        vi: 'Mở khóa toàn bộ giao diện chủ đề, Focus Mode và sao lưu mã hóa AES-256',
        en: 'Unlock all workspace themes, distraction-free Focus Mode, and AES-256 encrypted backups',
      },
      {
        vi: 'Đồng bộ tự động không giới hạn khi đăng nhập và ngay sau mỗi chỉnh sửa ghi chú',
        en: 'Unlimited automatic sync on Google login and immediately after every note edit',
      },
    ],
    sections: [
      {
        id: 'paid-entitlements',
        code: '01',
        heading: {
          vi: 'Kích hoạt Quyền lợi Gói & Trải nghiệm Không Quảng cáo',
          en: 'Activating Paid Entitlements & Ad-Free Workspace',
        },
        summary: {
          vi: 'Quyền lợi gói trả phí gắn liền với định danh Google SSO (sub & email) và tự động có hiệu lực trên mọi thiết bị.',
          en: 'Paid entitlements bind directly to your verified Google SSO identity (sub & email) and propagate automatically across all devices.',
        },
        steps: [
          {
            id: 'paid-s1',
            stepNumber: '01',
            title: {
              vi: 'Kiểm tra trạng thái gói Pro/Lifetime trong trình đơn Tài khoản',
              en: 'Verify your active Pro/Lifetime tier badge in the Account dropdown',
            },
            body: {
              vi: 'Sau khi đơn thanh toán được phê duyệt hoặc nhập mã bản quyền tại /pricing, huy hiệu gói màu xanh lá sẽ xuất hiện ở góc trên bên phải. Toàn bộ vị trí quảng cáo tài trợ lập tức bị ẩn hoàn toàn.',
              en: 'Once your payment is approved or license key is redeemed on /pricing, your green tier badge appears in the top-right account menu and all sponsor placements are immediately suppressed.',
            },
            routeHint: '/pricing',
          },
          {
            id: 'paid-s2',
            stepNumber: '02',
            title: {
              vi: 'Làm việc song song 2 khung trên iPhone Duo (780px) & Tablet',
              en: 'Use Dual-Pane Split View on iPhone Duo (780px), Tablets & Desktop',
            },
            body: {
              vi: 'Mở /pinnote là viết ngay: bấm Lưu (hoặc Ctrl/⌘ + S) để thấy thông báo Đã lưu. Trên màn 780px, dùng chế độ Chia đôi trong từng ghi chú để soạn và xem trước cùng lúc. Gõ phím / ở đầu dòng để mở menu lệnh Markdown tức thì.',
              en: 'Open /pinnote and start writing: tap Save (or Ctrl/⌘ + S) to see the Saved confirmation. On a 780px screen, use each note’s Split mode to write and preview at the same time. Type / at the start of any line for the Markdown Slash Command menu.',
            },
          },
        ],
      },
      {
        id: 'paid-api-sync',
        code: '02',
        heading: {
          vi: 'Thiết lập Paid API, Đồng bộ Đa thiết bị & Xuất Bản Website Cá nhân',
          en: 'Setting Up Paid API Keys, Cross-Device Sync & Personal Site Feeds',
        },
        summary: {
          vi: 'Kết nối ghi chú PinNote với blog cá nhân, kịch bản tự động hóa hoặc ứng dụng riêng thông qua API có giới hạn rõ ràng theo từng gói.',
          en: 'Connect your PinNote vault to personal websites, static blogs, or automation workflows using tier-scoped Paid API keys.',
        },
        steps: [
          {
            id: 'paid-s3',
            stepNumber: '01',
            title: {
              vi: 'Tạo và quản lý API Key tại Cổng Nhà phát triển (/developers)',
              en: 'Generate and manage API Keys in the Developer Portal (/developers)',
            },
            body: {
              vi: 'Mở mục Developer API, đặt nhãn khóa, chọn phạm vi quyền (notes:read, notes:write, notes:sync, export:read) và sao chép khóa pn_live_ hiển thị duy nhất một lần. Máy chủ chỉ lưu mã băm SHA-256 để bảo mật.',
              en: 'Open Developer API, name your key, select least-privilege scopes (notes:read, notes:write, notes:sync, export:read), and copy the one-time pn_live_ secret. The server stores only a SHA-256 hash.',
            },
            routeHint: '/developers',
          },
          {
            id: 'paid-s4',
            stepNumber: '02',
            title: {
              vi: 'Đồng bộ tự động + Nút Manual Sync 3 lần/ngày',
              en: 'Automatic Cloud Sync + On-Demand Manual Sync (3x/day)',
            },
            body: {
              vi: 'Mỗi lần đăng nhập Google hoặc chỉnh sửa ghi chú đều tự động đồng bộ không giới hạn lên kho lưu trữ gắn với tài khoản Google của bạn (không bao giờ lưu ghi chú vào hộp thư Gmail). Nút Manual Sync cho phép chủ động đối soát tối đa 3 lần mỗi ngày.',
              en: 'Signing in with Google and editing notes automatically sync to your Google-account-linked vault (never into Gmail messages). Use the Manual Sync button up to 3 times per day for on-demand reconciliation.',
            },
          },
          {
            id: 'paid-s5',
            stepNumber: '03',
            title: {
              vi: 'Ghim nội dung từ trình duyệt bằng Chrome Extension (Manifest V3)',
              en: 'Clip web highlights seamlessly via the Chrome Extension (MV3)',
            },
            body: {
              vi: 'Cài tiện ích PinNote trên Chrome, bôi đen văn bản bất kỳ trên web và chọn chuột phải "Clip selection to PinNote". Ghi chú sẽ lập tức xuất hiện trong PWA và được đồng bộ hóa.',
              en: 'Install the PinNote Chrome Extension, highlight text on any webpage, and right-click "Clip selection to PinNote". Clips appear immediately in your PWA and sync automatically.',
            },
            routeHint: '/chrome-extension',
          },
        ],
        callout: {
          tone: 'green',
          label: {
            vi: 'Mẹo tối ưu bảo mật sao lưu',
            en: 'Encrypted Backup Best Practice',
          },
          body: {
            vi: 'Sử dụng tab Backup (/settings) để xuất bản chụp mã hóa AES-256 bằng mật khẩu riêng trước khi thực hiện đồng bộ quy mô lớn qua API.',
            en: 'Use the Backup tab (/settings) to export an AES-256 passphrase-encrypted snapshot before running bulk API write workflows.',
          },
        },
      },
    ],
  },

  free: {
    roleId: 'free',
    badgeCode: 'FREE · GOOGLE SSO',
    accentColor: '#4285F4',
    accentTextColor: '#FFFFFF',
    audienceTitle: {
      vi: 'Hướng dẫn dành cho Người dùng Miễn phí đã Đăng nhập Google SSO',
      en: 'Free Logged-In Users Guide (Google SSO Account)',
    },
    shortLabel: {
      vi: 'Miễn phí (Đã đăng nhập)',
      en: 'Free Logged-In',
    },
    subtitle: {
      vi: 'Tận dụng trọn vẹn gói Miễn phí có tài khoản Google SSO: đồng bộ kho ghi chú theo tài khoản, sử dụng mẫu Markdown, 3 lượt đồng bộ thủ công mỗi ngày và lộ trình nâng cấp minh bạch.',
      en: 'Get the most out of your Free Google SSO account: account-linked cloud sync, Markdown slash commands and templates, 3 daily manual syncs, and transparent upgrade paths.',
    },
    readTime: {
      vi: 'Thời lượng đọc: 4 phút · Dành cho tài khoản Google SSO miễn phí',
      en: 'Reading time: 4 min · For signed-in Free Google SSO accounts',
    },
    keyCapabilities: [
      {
        vi: 'Tự động đồng bộ ghi chú ngay khi đăng nhập Google và sau mỗi thao tác chỉnh sửa',
        en: 'Automatic note sync right on Google sign-in and immediately after every edit',
      },
      {
        vi: '3 lượt nhấn nút Manual Sync theo yêu cầu mỗi ngày (tự động làm mới sang ngày mới)',
        en: '3 on-demand Manual Sync triggers per day (resets automatically at the next calendar day)',
      },
      {
        vi: 'Đầy đủ công cụ soạn thảo Markdown (/h1, /todo, /quote, /code) và thư viện Mẫu',
        en: 'Full Markdown Slash Command editor (/h1, /todo, /quote, /code) and ready-to-use templates',
      },
      {
        vi: 'Tải xuống tài liệu hướng dẫn song ngữ PDF/HTML hoặc Markdown kèm mã theo dõi riêng',
        en: 'Download bilingual offline User Guides (PDF/HTML or Markdown) with a verified tracking code',
      },
    ],
    sections: [
      {
        id: 'free-sync',
        code: '01',
        heading: {
          vi: 'Cách hoạt động của Đồng bộ Tài khoản Google & Hạn mức Thủ công 3 lần/ngày',
          en: 'How Google Account Sync & the 3x/Day Manual Sync Cap Work',
        },
        summary: {
          vi: 'Hiểu rõ sự khác biệt giữa đồng bộ tự động (không giới hạn) và nút Đồng bộ thủ công (tối đa 3 lần/ngày).',
          en: 'Understand how unlimited automatic sync complements your 3x/day on-demand Manual Sync allowance.',
        },
        steps: [
          {
            id: 'free-s1',
            stepNumber: '01',
            title: {
              vi: 'Đồng bộ tự động khi đăng nhập và ngay sau khi sửa ghi chú',
              en: 'Automatic sync on login and immediately after editing notes',
            },
            body: {
              vi: 'Khi bạn đăng nhập Google SSO, PinNote tự động tải và gộp các ghi chú gắn với mã tài khoản Google của bạn. Trong lúc viết, thay đổi được lưu cục bộ tức thì và tự động gửi lên đám mây sau 0,75 giây ngừng gõ mà không trừ vào hạn mức thủ công.',
              en: 'Upon Google sign-in, PinNote pulls and merges your account vault automatically. While typing, changes save locally right away and auto-sync after a 750ms pause without using your daily manual quota.',
            },
          },
          {
            id: 'free-s2',
            stepNumber: '02',
            title: {
              vi: 'Sử dụng nút Manual Sync (3/3 lượt mỗi ngày) khi cần đối soát tức thì',
              en: 'Use the Manual Sync button (3/3 per day) for immediate reconciliation',
            },
            body: {
              vi: 'Thanh trạng thái ngay phía trên trình soạn thảo hiển thị số lượt còn lại (ví dụ: Manual Sync · 3/3 left). Khi đạt 0/3, nút sẽ tạm khóa đến ngày hôm sau nhưng đồng bộ tự động khi chỉnh sửa vẫn hoạt động bình thường.',
              en: 'The workspace sync bar above your notes displays your remaining daily count (e.g., Manual Sync · 3/3 left). At 0/3 the button disables until tomorrow while automatic post-edit sync keeps running.',
            },
          },
          {
            id: 'free-s3',
            stepNumber: '03',
            title: {
              vi: 'Kiểm tra lưu trữ minh bạch tại Sync Center',
              en: 'Inspect transparent storage architecture in the Sync Center',
            },
            body: {
              vi: 'Nhấn vào nhãn trạng thái Synced ở thanh trên để mở Sync Center → Storage Audit. Bạn có thể xác nhận dữ liệu được lưu cục bộ và trên kho ứng dụng theo mã Google sub, tuyệt đối không lưu vào Gmail.',
              en: 'Click the Synced status indicator to open Sync Center → Storage Audit, verifying local-first and app-vault storage keyed by your Google sub with zero Gmail inbox writes.',
            },
          },
        ],
      },
      {
        id: 'free-templates-upgrade',
        code: '02',
        heading: {
          vi: 'Sử dụng Mẫu Ghi chú, Phím tắt Markdown & Nâng cấp Gói',
          en: 'Using Templates, Markdown Slash Commands & Upgrading Plans',
        },
        summary: {
          vi: 'Tăng tốc ghi chép hàng ngày với bộ lệnh / và nâng cấp khi cần API riêng hoặc không gian không quảng cáo.',
          en: 'Accelerate daily note-taking with / slash commands and upgrade whenever you need Paid API access or an ad-free workspace.',
        },
        steps: [
          {
            id: 'free-s4',
            stepNumber: '01',
            title: {
              vi: 'Gõ / trong bất kỳ thẻ ghi chú nào để chèn cấu trúc Markdown',
              en: 'Type / inside any note card to insert Markdown blocks',
            },
            body: {
              vi: 'Gõ /h1, /h2, /todo, /quote hoặc /code rồi dùng phím mũi tên Lên/Xuống và Enter để định dạng nhanh. Dòng đang gõ sẽ hiển thị bản xem trước bóng mờ trực tiếp.',
              en: 'Type /h1, /h2, /todo, /quote, or /code, navigate with ArrowUp/ArrowDown, and press Enter to format instantly with a live ghost-text preview on the active line.',
            },
          },
          {
            id: 'free-s5',
            stepNumber: '02',
            title: {
              vi: 'Mở Thư viện Mẫu (/templates) và gửi yêu cầu nâng cấp (/pricing)',
              en: 'Apply ready-made templates (/templates) or upgrade anytime (/pricing)',
            },
            body: {
              vi: 'Chọn mẫu ghi chú họp nhanh, danh sách công việc hằng ngày hoặc sổ tay du lịch để chèn ngay vào thư mục. Khi cần gỡ quảng cáo tài trợ hoặc mở khóa Paid API, mở /pricing để đăng ký gói Pro hoặc Lifetime.',
              en: 'Insert meeting notes, daily checklists, or travel scratchpads in one click from /templates. Visit /pricing whenever you want to remove sponsor placements or unlock Paid API keys.',
            },
            routeHint: '/templates · /pricing',
          },
        ],
        callout: {
          tone: 'blue',
          label: {
            vi: 'Mẹo làm việc ngoại tuyến (Offline)',
            en: 'Offline-First Resilience Tip',
          },
          body: {
            vi: 'Khi mất mạng, trạng thái sẽ chuyển sang Offline · Queued. Bạn vẫn viết ghi chú bình thường và hệ thống sẽ tự động đẩy lên máy chủ ngay khi có kết nối trở lại.',
            en: 'When disconnected, the status switches to Offline · Queued. Keep writing normally—queued edits automatically sync the moment your connection returns.',
          },
        },
      },
    ],
  },

  guest: {
    roleId: 'guest',
    badgeCode: 'GUEST · NO LOGIN',
    accentColor: '#FBBC05',
    accentTextColor: '#202124',
    audienceTitle: {
      vi: 'Hướng dẫn dành cho Khách chưa Đăng nhập',
      en: 'Unauthenticated Guest Quick-Start Guide',
    },
    shortLabel: {
      vi: 'Khách (Chưa đăng nhập)',
      en: 'Guest',
    },
    subtitle: {
      vi: 'Bắt đầu ghi chú siêu tốc ngay lập tức mà không cần tạo tài khoản: dùng thử chế độ 2 khung màn hình, cài đặt ứng dụng PWA/Chrome Extension và đăng nhập Google SSO bất cứ lúc nào để đồng bộ và tải hướng dẫn.',
      en: 'Start taking zero-latency notes immediately with zero signup friction: test the Dual-Pane workspace locally, install the PWA or Chrome Extension, and sign in with Google SSO anytime to sync and download guides.',
    },
    readTime: {
      vi: 'Thời lượng đọc: 3 phút · Dành cho người dùng trải nghiệm nhanh',
      en: 'Reading time: 3 min · For first-time visitors & local-only users',
    },
    keyCapabilities: [
      {
        vi: 'Viết ghi chú ngay lập tức không cần đăng nhập — dữ liệu lưu an toàn trên trình duyệt của bạn',
        en: 'Write immediately with zero login required — notes save safely in your browser storage',
      },
      {
        vi: 'Chuyển đổi linh hoạt giữa chế độ Điện thoại đơn (390px) và iPhone Duo 2 khung (780px)',
        en: 'Switch effortlessly between Single Phone (390px) and Dual-Pane iPhone Duo (780px) views',
      },
      {
        vi: 'Cài đặt ứng dụng PWA ngoại tuyến lên màn hình chính iPhone, iPad hoặc máy tính',
        en: 'Install as an offline-capable PWA on iPhone, iPad, or desktop home screens',
      },
      {
        vi: 'Đăng nhập Google SSO một chạm để giữ dữ liệu giữa các thiết bị và tải tài liệu ngoại tuyến',
        en: 'One-click Google SSO sign-in to keep notes across devices and unlock guide downloads',
      },
    ],
    sections: [
      {
        id: 'guest-quickstart',
        code: '01',
        heading: {
          vi: 'Ghi chú Tức thì & Dùng thử Thư viện Mẫu không cần Tài khoản',
          en: 'Instant Local Note-Taking & Trying Templates Without an Account',
        },
        summary: {
          vi: 'Mọi ghi chú ở chế độ Khách đều lưu tức thì trên thiết bị hiện tại với độ trễ bằng 0.',
          en: 'All Guest notes persist instantly on your current device with zero latency.',
        },
        steps: [
          {
            id: 'gst-s1',
            stepNumber: '01',
            title: {
              vi: 'Mở trang chủ (/) và gõ ngay vào 3 thẻ ghi chú có sẵn',
              en: 'Open the home workspace (/) and start typing in any of the 3 note cards',
            },
            body: {
              vi: 'Mỗi thư mục chứa 3 thẻ ghi chú cố định giúp bạn không bị rối khi chuyển ngữ cảnh. Gõ phím / để thử menu định dạng Markdown (Tiêu đề, Danh sách việc cần làm, Khối mã lệnh).',
              en: 'Each folder holds 3 pinned note slots to keep context clear. Type / to try the Markdown Slash Command menu (Headings, Checklists, Callouts, and Code blocks).',
            },
            routeHint: '/',
          },
          {
            id: 'gst-s2',
            stepNumber: '02',
            title: {
              vi: 'Khám phá mẫu ghi chú sẵn có tại /templates',
              en: 'Explore ready-made templates at /templates',
            },
            body: {
              vi: 'Truy cập trang Templates để chèn nhanh các mẫu ghi chú công việc, họp nhóm hoặc lịch trình cá nhân vào không gian cục bộ chỉ bằng 1 nút nhấn.',
              en: 'Visit /templates to load work, meeting, or daily planning templates into your local workspace with one click.',
            },
            routeHint: '/templates',
          },
        ],
      },
      {
        id: 'guest-install-signin',
        code: '02',
        heading: {
          vi: 'Cài đặt PWA / Chrome Extension & Đăng nhập Google SSO',
          en: 'Installing the PWA / Chrome Extension & Signing In with Google SSO',
        },
        summary: {
          vi: 'Nâng cấp từ chế độ cục bộ lên đồng bộ đa thiết bị và mở khóa tính năng tải xuống bộ hướng dẫn này.',
          en: 'Move from local-only storage to multi-device sync and unlock offline downloads of this User Guide.',
        },
        steps: [
          {
            id: 'gst-s3',
            stepNumber: '01',
            title: {
              vi: 'Cài đặt PinNote trên điện thoại (PWA) hoặc Chrome Web Store',
              en: 'Install PinNote on mobile (PWA) or via Chrome Extension',
            },
            body: {
              vi: 'Trên iOS Safari, nhấn Chia sẻ → Thêm vào Màn hình chính. Trên Chrome máy tính, mở /chrome-extension để cài tiện ích Manifest V3 hỗ trợ phím tắt Alt+Shift+P.',
              en: 'On iOS Safari tap Share → Add to Home Screen. On desktop Chrome visit /chrome-extension to install the Manifest V3 companion with Alt+Shift+P quick capture.',
            },
            routeHint: '/chrome-extension',
          },
          {
            id: 'gst-s4',
            stepNumber: '02',
            title: {
              vi: 'Đăng nhập Google SSO một chạm để đồng bộ và tải tài liệu',
              en: 'Sign in with Google SSO in one click to sync & download guides',
            },
            body: {
              vi: 'Nhấn nút Sign in with Google ở thanh trên cùng hoặc tại khung Tải hướng dẫn bên dưới. Toàn bộ ghi chú cục bộ bạn vừa viết sẽ tự động được giữ nguyên và đồng bộ vào tài khoản Google của bạn.',
              en: 'Click Sign in with Google in the header or inside the Download bar below. Every local note you already wrote is preserved and synced automatically to your Google account.',
            },
            routeHint: '/auth',
          },
        ],
        callout: {
          tone: 'yellow',
          label: {
            vi: 'Yêu cầu đăng nhập khi tải tài liệu hướng dẫn',
            en: 'Google Sign-In Required for Offline Downloads',
          },
          body: {
            vi: 'Khách chưa đăng nhập có thể đọc toàn bộ hướng dẫn trực tuyến miễn phí. Để tải bản in PDF/HTML hoặc Markdown về máy, vui lòng đăng nhập Google SSO để hệ thống cấp mã theo dõi 8 ký tự riêng.',
            en: 'Guests can read every guide online freely. To download offline PDF/HTML or Markdown bundles, please sign in with Google SSO so the API can issue your unique 8-character tracking code.',
          },
        },
      },
    ],
  },
};

const ALPHANUMERIC_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const ALPHANUMERIC_DIGITS = '23456789';
const ALPHANUMERIC_ALL = `${ALPHANUMERIC_LETTERS}${ALPHANUMERIC_DIGITS}`;

/**
 * Generates an 8-character uppercase alphanumeric tracking code matching ^[A-Z0-9]{8}$
 * with a guaranteed combination of both letters and digits.
 */
export function generateAlphanumericTrackingCode(): string {
  const bytes = new Uint8Array(12);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  const chars: string[] = [];
  // Guarantee at least 2 letters and 2 digits so every code is unmistakably alphanumeric
  chars.push(ALPHANUMERIC_LETTERS[bytes[0] % ALPHANUMERIC_LETTERS.length]);
  chars.push(ALPHANUMERIC_DIGITS[bytes[1] % ALPHANUMERIC_DIGITS.length]);
  chars.push(ALPHANUMERIC_LETTERS[bytes[2] % ALPHANUMERIC_LETTERS.length]);
  chars.push(ALPHANUMERIC_DIGITS[bytes[3] % ALPHANUMERIC_DIGITS.length]);
  for (let i = 4; i < 8; i += 1) {
    chars.push(ALPHANUMERIC_ALL[bytes[i] % ALPHANUMERIC_ALL.length]);
  }
  // Fisher-Yates shuffle using remaining random bytes
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = bytes[8 + (i % 4)] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export function isValidTrackingCode(code: unknown): code is string {
  // Strict [A-Z0-9]{8} PLUS a genuine letter+digit combination (never all-letters/all-digits).
  return (
    typeof code === 'string' &&
    /^[A-Z0-9]{8}$/.test(code) &&
    /[A-Z]/.test(code) &&
    /[0-9]/.test(code)
  );
}

function escapeHtmlText(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildBilingualGuideMarkdown(
  guide: BilingualRoleGuide,
  meta: {
    trackingCode: string;
    userEmail: string;
    downloadedAt: string;
    downloadUrl: string;
  }
): string {
  const lines: string[] = [
    `# ${guide.audienceTitle.vi}`,
    `_${guide.audienceTitle.en}_`,
    '',
    `> **PinNote Bilingual User Guide (${guide.badgeCode})**`,
    `> **Tracking Code:** \`${meta.trackingCode}\` · **Account:** \`${meta.userEmail}\` · **Downloaded:** \`${meta.downloadedAt}\``,
    `> **API Reference:** \`${meta.downloadUrl}\``,
    '',
    `${guide.subtitle.vi}`,
    `_${guide.subtitle.en}_`,
    '',
    '## Tính năng cốt lõi / Key Capabilities',
    ...guide.keyCapabilities.map((c) => `- **${c.vi}**  \n  _${c.en}_`),
    '',
  ];

  for (const section of guide.sections) {
    lines.push(`## ${section.code}. ${section.heading.vi}`);
    lines.push(`_${section.heading.en}_`);
    lines.push('');
    lines.push(`${section.summary.vi}`);
    lines.push(`_${section.summary.en}_`);
    lines.push('');

    for (const step of section.steps) {
      lines.push(`### ${step.stepNumber}. ${step.title.vi}`);
      lines.push(`_${step.title.en}_`);
      lines.push('');
      lines.push(step.body.vi);
      lines.push(`_${step.body.en}_`);
      if (step.tip) {
        lines.push(`> **${step.tip.vi}**  `);
        lines.push(`> _${step.tip.en}_`);
      }
      if (step.routeHint) {
        lines.push(`- Route: \`${step.routeHint}\``);
      }
      lines.push('');
    }

    if (section.callout) {
      lines.push(`> **${section.callout.label.vi}** (_${section.callout.label.en}_)`);
      lines.push(`> ${section.callout.body.vi}`);
      lines.push(`> _${section.callout.body.en}_`);
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function buildBilingualGuidePrintableHtml(
  guide: BilingualRoleGuide,
  meta: {
    trackingCode: string;
    userEmail: string;
    downloadedAt: string;
    downloadUrl: string;
  }
): string {
  const e = escapeHtmlText;
  const sectionsHtml = guide.sections
    .map((sec) => {
      const stepsHtml = sec.steps
        .map(
          (st) => `
          <div class="step">
            <div class="step-num">${e(st.stepNumber)}</div>
            <div class="step-body">
              <div class="vi-title">${e(st.title.vi)}</div>
              <div class="en-sub">${e(st.title.en)}</div>
              <p class="vi-p">${e(st.body.vi)}</p>
              <p class="en-p">${e(st.body.en)}</p>
              ${st.tip ? `<div class="step-tip"><div class="vi-cap">${e(st.tip.vi)}</div><div class="en-cap">${e(st.tip.en)}</div></div>` : ''}
              ${st.routeHint ? `<div class="route-hint">${e(st.routeHint)}</div>` : ''}
            </div>
          </div>`
        )
        .join('\n');

      const calloutHtml = sec.callout
        ? `<div class="callout">
            <div class="vi-callout-title">${e(sec.callout.label.vi)}</div>
            <div class="en-sub">${e(sec.callout.label.en)}</div>
            <p class="vi-p">${e(sec.callout.body.vi)}</p>
            <p class="en-p">${e(sec.callout.body.en)}</p>
          </div>`
        : '';

      return `
        <section class="guide-section">
          <div class="sec-header">
            <span class="sec-code">${e(sec.code)}</span>
            <div>
              <h2 class="vi-h2">${e(sec.heading.vi)}</h2>
              <div class="en-h2">${e(sec.heading.en)}</div>
            </div>
          </div>
          <p class="vi-p">${e(sec.summary.vi)}</p>
          <p class="en-p">${e(sec.summary.en)}</p>
          ${stepsHtml}
          ${calloutHtml}
        </section>`;
    })
    .join('\n');

  const capsHtml = guide.keyCapabilities
    .map(
      (c) => `<li>
        <div class="vi-cap">${e(c.vi)}</div>
        <div class="en-cap">${e(c.en)}</div>
      </li>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>PinNote — ${e(guide.audienceTitle.vi)} (${e(meta.trackingCode)})</title>
  <style>
    * { box-sizing: border-box; border-radius: 0 !important; }
    body { margin: 0; background: #F8F9FA; color: #202124; font-family: "Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; line-height: 1.5; }
    .sheet { max-width: 820px; margin: 24px auto; background: #FFFFFF; border: 1px solid #202124; }
    .stripe { display: grid; grid-template-columns: repeat(4, 1fr); height: 4px; }
    .s1 { background: #4285F4; } .s2 { background: #34A853; } .s3 { background: #FBBC05; } .s4 { background: #EA4335; }
    .masthead { padding: 20px 24px; border-bottom: 1px solid #DADCE0; }
    .brand-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
    .monogram { display: inline-flex; align-items: center; gap: 8px; font-weight: 700; font-size: 14px; }
    .pn-box { width: 26px; height: 26px; background: #4285F4; color: #fff; font-family: "JetBrains Mono", monospace; font-size: 12px; display: inline-flex; align-items: center; justify-content: center; }
    .meta-strip { background: #F8F9FA; border: 1px solid #DADCE0; padding: 8px 12px; font-family: "JetBrains Mono", monospace; font-size: 11px; color: #5F6368; display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; }
    .vi-h1 { margin: 0; font-size: 21px; font-weight: 700; color: #202124; }
    .en-h1 { margin-top: 2px; font-size: 13px; font-weight: 500; color: #5F6368; }
    .vi-h2 { margin: 0; font-size: 16px; font-weight: 700; color: #202124; }
    .en-h2 { font-size: 12px; color: #5F6368; }
    .vi-p { margin: 8px 0 2px; font-size: 14px; color: #202124; }
    .en-p { margin: 0 0 8px; font-size: 11.5px; color: #5F6368; }
    .content { padding: 20px 24px; }
    .caps { margin: 0 0 20px; padding: 14px 16px; background: #F8F9FA; border: 1px solid #DADCE0; list-style: none; }
    .caps li { padding: 6px 0; border-bottom: 1px solid #DADCE0; }
    .caps li:last-child { border-bottom: none; }
    .vi-cap { font-size: 13.5px; font-weight: 600; color: #202124; }
    .en-cap { font-size: 11px; color: #5F6368; }
    .guide-section { margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px solid #DADCE0; }
    .sec-header { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 8px; }
    .sec-code { background: #202124; color: #fff; font-family: "JetBrains Mono", monospace; font-size: 11px; font-weight: 700; padding: 4px 8px; }
    .step { display: flex; gap: 12px; padding: 12px; margin-top: 10px; border: 1px solid #DADCE0; background: #FFFFFF; }
    .step-num { font-family: "JetBrains Mono", monospace; font-size: 11px; font-weight: 700; color: #4285F4; min-width: 24px; }
    .vi-title { font-size: 14px; font-weight: 700; color: #202124; }
    .en-sub { font-size: 11.5px; color: #5F6368; }
    .route-hint { display: inline-block; margin-top: 4px; font-family: "JetBrains Mono", monospace; font-size: 10.5px; color: #4285F4; background: #F8F9FA; border: 1px solid #DADCE0; padding: 2px 6px; }
    .step-tip { margin-top: 6px; padding: 8px 10px; background: #F8F9FA; border: 1px solid #DADCE0; border-left: 3px solid #FBBC05; }
    .callout { margin-top: 12px; padding: 12px 14px; background: #F8F9FA; border: 1px solid #202124; }
    .vi-callout-title { font-size: 13px; font-weight: 700; color: #202124; }
    @media print { body { background: #fff; } .sheet { border: none; margin: 0; max-width: 100%; } }
  </style>
</head>
<body>
  <article class="sheet">
    <div class="stripe"><span class="s1"></span><span class="s2"></span><span class="s3"></span><span class="s4"></span></div>
    <header class="masthead">
      <div class="brand-row">
        <div class="monogram"><span class="pn-box">PN</span><span>PinNote · Bilingual User Guide</span></div>
        <span style="font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:700;background:${e(guide.accentColor)};color:${e(guide.accentTextColor)};padding:3px 8px;">${e(guide.badgeCode)}</span>
      </div>
      <h1 class="vi-h1">${e(guide.audienceTitle.vi)}</h1>
      <div class="en-h1">${e(guide.audienceTitle.en)}</div>
      <p class="vi-p">${e(guide.subtitle.vi)}</p>
      <p class="en-p">${e(guide.subtitle.en)}</p>
      <div class="meta-strip">
        <span>TRACKING CODE: <strong>${e(meta.trackingCode)}</strong></span>
        <span>ACCOUNT: ${e(meta.userEmail)}</span>
        <span>ISSUED: ${e(meta.downloadedAt.slice(0, 19).replace('T', ' '))} UTC</span>
      </div>
    </header>
    <main class="content">
      <ul class="caps">${capsHtml}</ul>
      ${sectionsHtml}
    </main>
  </article>
</body>
</html>`;
}

export function buildGuideDownloadFilename(
  roleId: UserGuideRoleId,
  trackingCode: string,
  format: GuideDownloadFormat
): string {
  return `pinnote-user-guide-${roleId}-${trackingCode}.${format === 'html' ? 'html' : 'md'}`;
}
