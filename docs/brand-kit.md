# PinNote — Brand Kit

> Nguồn sự thật: sách Brand Identity tại route `/branding-identity` (`src/components/BrandIdentityView.tsx` — nút Export Brand Kit xuất bản `.md` cùng nội dung mục 1–3 dưới đây) và file này trong repo. Khi hai nơi lệch nhau, sửa cả hai trong cùng một commit.

## 1. Brand Identity
- **Brand Name:** PinNote
- **2-Letter Monogram:** PN (28x28px #4285F4 square badge, JetBrains Mono Bold White)
- **Tagline:** Dual-Screen Quick Notes — Zero-Latency Offline Scratchpad
- **Route:** /branding-identity

### Vietnamese Telex Typing Safety
- Letters: P - i - n - N - o - t - e
- Zero tone triggers (s, f, r, x, j, w)
- Zero consonant transform (dd → đ)
- Zero duplicate vowels (aa, ee, oo, aw, ow, uw)
- Result: 100% immune to accidental Telex conversion on UniKey, EVKey, macOS, and iOS.

## 2. Color Evolution

### Version 1 (V1 — Initial Concept Palette)
- Forest Primary: #1B4332
- Forest Hover: #2D6A4F
- Soft Pink Highlight: #FBF2F6
- Neutral Border: #D1D5DB
- Pure Surface: #FFFFFF

### Version 2 (V2 — TripSplit-Inspired 4-Color Flat Palette)
- Primary Brand Blue: #4285F4
- Pro / Success Green: #34A853
- Error / Danger Red (reserved: errors & destructive only): #EA4335
- Highlight / Pass Yellow: #FBBC05 (with #202124 ink)
- Outer Canvas: #F8F9FA
- Card / Header / Nav Surface: #FFFFFF
- Primary Ink: #202124
- Secondary Muted Text: #5F6368
- Hairline Divider: #DADCE0

## 3. Typography & Geometry
- Primary UI Font: "Be Vietnam Pro" (400, 500, 600, 700)
- Monospace / Numbers: "JetBrains Mono" (tabular-nums)
- Border Radius: 0px !important globally
- Drop Shadows: None (hierarchy via 1px #DADCE0 borders & 3px active bars)
- Layout Modes: iPhone Duo (780px 2-column split) & Single Phone (390px)

## 4. Long-form Typography & Spacing (chuẩn đọc dài — áp dụng cho Public Blog `/blog`)

Áp dụng qua biến thể `prose="blog"` của `MarkdownRenderer` + wrapper `max-w-[75ch]` trong `BlogView`. Mặc định của renderer (workspace/notes) giữ nguyên thang nhỏ gọn riêng — không áp chuẩn này ra ngoài blog.

| Thành phần | Cỡ chữ | Line-height | Letter-spacing | Giãn cách |
|---|---|---|---|---|
| Đoạn văn (p) | 15px | 1.75 | 0.005em | Khối cách khối 12px (space-y-3) |
| Danh sách (list) | 15px | 1.7 | 0.005em | Marker cách dòng đầu 9px |
| Trích dẫn (quote) | 14px | 1.7 | 0.005em | Padding dọc 10px, vạch trái 3px #4285F4 trên nền #F8F9FA |
| H1 trong thân bài | 28px bold | 1.25 | -0.02em | Trên 40px (đầu bài 0), dưới 16px |
| H2 | 21px bold | 1.3 | -0.015em | Trên 40px (đầu khối 0), dưới 12px |
| H3 | 17px semibold | 1.4 | -0.01em | Trên 32px (đầu khối 0), dưới 8px |

Quy tắc kèm theo:
- **Chiều rộng đọc:** tối đa `75ch` trên màn rộng; không kéo full-width.
- **Dấu tiếng Việt cần thoáng:** line-height đoạn văn tối thiểu 1.7 (mặc định blog 1.75) để dấu chồng không dính dòng trên/dưới; không dùng tracking âm cho thân văn bản.
- **Heading tracking âm nhẹ** (-0.01em → -0.02em theo cấp) chỉ áp cho H1–H3; thân văn luôn tracking dương rất nhẹ 0.005em.
- **Thứ bậc bằng cỡ + khoảng trắng**, không dùng đổ bóng (đúng §3). Phân cấp heading phải liên tục H1 → H2 → H3, không nhảy cấp.
- **CLS:** thay đổi giãn cách phải giữ nguyên kích thước các element chrome xung quanh; chỉ đổi nhịp bên trong vùng prose.

## 5. Màu mực theo ngôn ngữ trong bài song ngữ

- **Khối tiếng Việt: Forest Primary `#1B4332`** — mực mặc định cho mọi dòng VI trong bài blog (thân bài, tiêu đề, excerpt), kể cả card ở trang danh sách. Lý do: đúng vai trò heading của V1 palette, tương phản cao trên nền trắng cho thân văn dài.
- **Khối tiếng Anh: Primary Ink `#202124`** (mặc định), phụ đề/excerpt EN dùng Secondary Muted `#5F6368`.
- Brand Blue `#4285F4` và Success Green `#34A853` chỉ dùng cho tương tác/nhấn (link, marker, nút), **không** dùng làm màu chữ thân bài vì thiếu tương phản đọc dài.
- Alert Red `#EA4335` dành riêng cho lỗi/thao tác phá huỷ — tuyệt đối không dùng để phân biệt ngôn ngữ.

## 6. Quy chuẩn bài Public Blog song ngữ (bắt buộc từ PRM-206)

- Mỗi bài công khai phải có **cặp file** `src/content/blog-<slug>.md` (VI) + `blog-<slug>.en.md` (EN) và đăng ký đủ `bodyVi` + `bodyEn` trong `techBlogPosts` (`src/lib/adminStore.ts`); thiếu một bản coi như chưa sẵn sàng xuất bản (ngoại lệ phải ghi rõ lý do trong Internal Techblog).
- **Song đôi theo khối:** hai bản phải khớp số khối Markdown và loại khối (heading/đoạn/list/bảng/code/quote) theo từng chỉ số. `BlogView` tự ghép mỗi khối VI với khối EN tương ứng ngay bên dưới; chỉ khi lệch cấu trúc mới nối toàn văn EN sau VI — lệch cấu trúc là dấu hiệu phải sửa lại file, không chấp nhận kéo dài.
- **Không dùng toggle ngôn ngữ toàn site để đọc blog:** locale toàn app có thể khoá ở EN (PRM-170) nhưng bài blog vẫn phải hiện đủ VI+EN. Anchor trong mục lục EN phải resolve tới heading EN (cùng thuật toán `slugifyHeading`).
- **SEO on-page:** H1→H2→H3 liên tục, excerpt VI/EN làm meta description theo locale, entry trong `public/sitemap.xml`, OG image riêng cho slug (`scripts/generate_og_images.py` tự phát hiện từ tên file `blog-<slug>.md`).
- **Kiểm tra trước khi push:** `npx tsc --noEmit`, `npm run build`, `node scripts/audit-locale.mjs <file đã chạm>` = 0 vi phạm; rà soát đối chiếu production (URL bài 200, chunk `BlogView` đang phục vụ chứa nội dung mới).

## 7. Lịch sử chuẩn hoá

- 2026-12-12 (PRM-206): cơ chế song đôi VI→EN theo khối trong `BlogView`; toàn bộ 7 cặp bài đã đăng khớp khối 1:1.
- 2026-12-12 (PRM-208): khối VI chuyển mực Forest `#1B4332`.
- 2026-12-12 (PRM-209): dịch bổ sung bản EN cho bài `google-sign-in-unauthorized-domain-production` (trước đó chỉ có VI) và bài `cve-vs-cwe-va-format-ma-dinh-danh-test` (vừa publish ở PRM-207 vẫn thiếu EN) — hoàn tất 9/9 bài đã đăng đều song ngữ; ban hành chuẩn giãn cách §4 và đưa vào file này.
