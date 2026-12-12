# Blog công khai song ngữ App Store Review Guidelines [PRM-222]: 4.2 wrapper, 4.8 Sign in with Apple, 3.1.1 Apple IAP vs Polar

## Vấn đề

Admin giao bài blog chuẩn SEO tại `https://shday.app/blog/` chủ đề "Hiểu thêm về App Store Review Guidelines: Những điểm nhạy cảm dễ bị từ chối khi đưa app lên App Store", chốt qua Plan mode: (1) song ngữ giống bài đang live, (2) soạn + tạo OG image + build/kiểm chứng + commit/push theo quy trình PinNote. Nội dung phải bao phủ các điểm nhạy cảm cho developer chuyển PWA/web sang iOS: Guideline 4.2 (wrapper, UI trống/thừa, tàn dư app mẹ), guest mode cục bộ + Guideline 4.8 (Google SSO bắt buộc kèm Sign in with Apple), Guideline 3.1.1 (Apple IAP/StoreKit cho quyền lợi số thay vì Polar/web trong app), và kiến trúc adapter `AuthService`/`PurchaseService`.

## Điều tra & Terminal Log

- Đọc `architecture.md` (198 dòng) và đối chiếu pattern bài live mới nhất (vibecode/cve): file thật nằm ở `src/content/blog-<slug>.md` + `.en.md`, đăng ký `techBlogPosts` trong `src/lib/adminStore.ts`, entry `public/sitemap.xml`, OG sinh tự động từ `src/content/*.md` bởi `scripts/generate_og_images.py` (đầu ra `public/og/<slug>.png` + `src/assets/og-manifest.ts` + `scripts/og-routes.json`).
- Kiểm chứng nguyên văn guideline hiện hành trực tiếp từ `developer.apple.com/app-store/review/guidelines/` bằng script trích đoạn theo mã mục:
  - 4.2: app phải có features/content/UI vượt mức repackaged website; 4.2.2 cấm app chủ yếu là marketing/web clippings/collection of links.
  - 4.8 Login Services: dùng third-party/social login (Google Sign-In, Facebook Login…) cho tài khoản chính thì phải kèm lựa chọn tương đương (Sign in with Apple đáp ứng: chỉ thu name/email, ẩn email được, không thu thập tương tác quảng cáo khi chưa đồng ý) — kèm danh sách ngoại lệ chính thức.
  - 5.1.1(v): app không có tính năng tài khoản quan trọng thì cho dùng không cần login; hỗ trợ tạo tài khoản thì phải có xóa tài khoản trong app.
  - 3.1.1: muốn mở khóa tính năng trong app (subscription, currency, premium content…) phải dùng in-app purchase, cấm license key/QR/crypto tự chế; 3.1.1(a) có entitlement link ngoài theo từng storefront, Hoa Kỳ xử lý khác phần còn lại — bài viết nêu rõ sắc thái này, không khẳng định tuyệt đối.
- Hash kiến trúc không đổi sau khi sync (`3682ae1dc90348f0`), chỉ commitSha/timestamp trong file sinh tự động thay đổi.

## Giải pháp & Kiến trúc

1. **Cặp file song ngữ** `src/content/blog-app-store-review-guidelines-bi-reject-khi-dua-app-len-app-store.md` (VI) + `.en.md` (EN), mỗi bản có H1 riêng, bảng so sánh Polar vs Apple IAP, bảng checklist trước submit, khối code adapter TypeScript (`AuthService`/`PurchaseService` → `Entitlement` chung) và FAQ 5 câu. Liên kết nội bộ tới bài Polar Việt Nam và bài Google Sign-In production; liên kết ngoài tới trang Guidelines chính thức của Apple.
2. **Đăng ký xuất bản:** import `?raw` + entry `techBlogPosts` id `blog-appstore-guidelines-reject`, `publishDate 2026-12-12`, tags xoay quanh từ khóa mục tiêu; thêm `<url>` vào `public/sitemap.xml`.
3. **OG image:** chạy `python3 scripts/generate_og_images.py` — sinh `public/og/app-store-review-guidelines-bi-reject-khi-dua-app-len-app-store.png` (55KB), cập nhật manifest/routes (38 entries). Kiểm tra trực quan bằng mắt: tiêu đề VI 2 dòng gọn trong khung, domain rút gọn `SHDAY.APP/BLOG/APP-STORE-REVIEW` theo đúng cơ chế generator khi slug dài.
4. **Kiến trúc chuẩn bị sớm trong bài:** guest adapter mặc định → iOS dùng StoreKit + Sign in with Apple khi có tài khoản/tiền trong app, Polar giữ cho bề mặt web; logic lõi chỉ đọc `Entitlement`, không biết nhà cung cấp.

## Kiểm chứng & Bài học

- `node scripts/audit-locale.mjs` trên 3 file đã chạm → **0 vi phạm**; `npx tsc --noEmit` xanh; `npm run build` xanh (chỉ warning chunk size/dynamic-import có sẵn từ HEAD); `python3 scripts/generate_og_images.py --check` → 38 ảnh 1200×630 <120KB, WCAG AAA ≥7.0:1; `node scripts/sync-architecture.mjs --check` OK.
- `coding:update` ghi mục **PRM-222** vào `coding.md`; Google Sheet Claude-Prompt Collection append dòng PRM-222 (8 cột, `A59:H59`) qua `gsheets mutate batch`.
- Push lần đầu bị rejected non-fast-forward vì CI tự commit changelog `2978568` trong lúc làm việc — xử lý bằng `git fetch` + `git rebase origin/main` sạch (0 conflict), push lại thành công. Commit cuối `a9fd6761080c7366bda03cea0a14570ddec3810f` (`blog: App Store Review Guidelines rejection risks VI+EN [PRM-222]`), 10 files.
- Bài học: (1) đọc log/pipeline thật trước khi viết giúp tránh đăng ký sai chỗ (content/blog cũ vs src/content là đường sống thật); (2) luôn kiểm chứng guideline gốc thay vì viết theo trí nhớ, đặc biệt 3.1.1(a) theo khu vực; (3) race với CI changelog commit là tình huống quen thuộc — rebase thay vì force-push.
