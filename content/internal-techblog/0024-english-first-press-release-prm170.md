# Nhật kí lập trình: English-first toàn sản phẩm + thông cáo báo chí [PRM-170]

## Vấn đề

Người dùng yêu cầu chuyển toàn bộ shday.app sang **US English-first**: mặc định `en`, bề mặt người dùng chỉ tiếng Anh, và xuất bản một thông cáo báo chí chính thức. Hai điểm được chốt giữa chừng: (1) trang thông cáo công khai là `/branding-identity#notices` (không tạo route `/press` mới), thêm nút **Press** cạnh nút **Brand** ở footer để người dùng truy cập; (2) rule cũ "*giữ nguyên `/focus` tuyệt đối*" của dự án Inner Peace bị **bãi bỏ** — `/focus` thuộc phạm vi English-first như mọi route, và từ nay không bề mặt nào được miễn trừ mặc định, ranh giới duy nhất là scope của prompt.

## Điều tra & Terminal Log

- `AGENTS.md` chưa hề mang lệnh cấm `/focus` (grep 0 kết quả): rule chỉ sống trong phạm vi MVP đã duyệt ghi ở `coding.md:3094` và được các prompt sau lặp lại nguyên văn. Việc đầu tiên là commit ghi đè [PRM-168] ở đầu `AGENTS.md`.
- Khóa locale thật nằm ở `loadInitialLocale()` (`App.tsx:253`, fallback `vi`), `landingLocale` theo `?lang=vi`, toggle `VI|EN` header 44px, `persistLocalePreference`, error-boundary ở `main.tsx`, `GoogleSignInButton`.
- Đo quy mô trước khi chọn cách làm: 78/117 file trong `src/` còn ký tự tiếng Việt (~2.743 dòng), 42 file định nghĩa `pick`, 1.265 lời gọi `pick({vi,en})`, ~2.000 trường `vi:`.
- Đã thử codemod AST sâu (một lượt 72 file, 2.630 replacements) nhưng sinh 1.114 lỗi type gồm cả lỗi cú pháp do nuốt dấu phân cách trong template literal — **hủy bỏ hướng này** (`git checkout -- src`) để không đánh cược payment/auth vào một transform hàng loạt khó kiểm soát.

Terminal log quyết định:

```text
$ npx tsc --noEmit (sau codemod)  → 1114 errors  → git checkout -- src (hủy codemod)
$ npx tsc --noEmit (sau khóa EN)  → 0
$ npm run build                   → ✓ built
$ node scripts/audit-locale.mjs <CI scope: components/*.tsx pricingCatalog promoCodes> → 0 vi phạm
$ preview / /pinnote /pricing /checkout /word-break /pet-club /inner-peace /focus /branding-identity → 200 tất cả
$ curl / | grep lang             → <html lang="en">
```

## Giải pháp & Kiến trúc

Thay vì xóa literal hàng loạt, **khóa cứng locale ở tầng runtime** — mọi đường chọn ngôn ngữ đều bị ép về nhánh EN:

- `loadInitialLocale()` luôn trả `'en'` (preference `vi` cũ tự migrate); `landingLocale = 'en'`; `handleSetLocale`/`handleToggleLocale`/`persistLocalePreference` ép `'en'`; extension bỏ qua saved `vi`; error boundary và nút Google Sign-In luôn EN.
- Cả 42 định nghĩa `pick` (dạng object và 2-arg) trả nhánh `en` — toàn bộ bề mặt đi qua `pick` hiển thị tiếng Anh bất kể dữ liệu vẫn còn trường `vi`.
- Toggle `VI|EN` ở header thay bằng chỉ báo **EN** cố định, giữ nguyên hộp 44px để CLS = 0; nhãn `EN → VI` còn sót thay bằng `EN` tĩnh.
- `index.html`: `lang="en"`, title/meta/og/twitter/JSON-LD sang EN toàn bộ, `og:locale en_US`.
- Dịch thẳng các chuỗi VI hiển thị vô điều kiện không qua `pick` (aria breadcrumb, toast copy-link, subtitle mục Notices, tiêu đề mẫu brand...).
- **Nút Press**: thêm cạnh nút Brand trong footer, gọi `handleOpenNotice(OFFICIAL_PRESS_RELEASE_ID)` sẵn có — chuyển tab branding, URL `/branding-identity#notices`, cuộn + highlight thông cáo.
- **Thông cáo**: hằng số `OFFICIAL_PRESS_RELEASE` (id cố định `ntc-press-english-first-2026`, category `press`, Markdown US English, tiêu đề "PinNote Goes English-First...") merge theo id khi load ở `adminStore` nên luôn hiển thị trên `/branding-identity#notices` bất kể dữ liệu D1 — cùng cơ chế dedupe với `LEGACY_SEED_NOTICE_IDS` hiện có.

## Kiểm chứng & Bài học

- `tsc` 0, build xanh, audit CI-scope 0 vi phạm (audit cũ vẫn pass vì không thêm JSX text cứng mới ngoài nút Press một từ).
- Preview đủ 9 route 200, `lang="en"`, headline thông cáo có trong bundle.
- **Trung thực về phần còn nợ**: các literal tiếng Việt trong nhánh locale/data **không còn được chọn để hiển thị** (locale đã khóa EN) vẫn nằm trong source — đợt dọn literal triệt để là việc riêng sau này, không đánh cược ở đợt này.
- Bài học lớn nhất phiên: với codebase song ngữ sống, *khóa tầng chọn ngôn ngữ* cho hiệu quả người dùng 100% với rủi ro gần như bằng 0, trong khi transform xóa-literal hàng loạt làm vỡ cú pháp ở những chỗ tưởng như an toàn (template literal nhiều dòng). Thứ tự đúng là khóa runtime trước, dọn source sau khi đã có lưới kiểm chứng riêng.
