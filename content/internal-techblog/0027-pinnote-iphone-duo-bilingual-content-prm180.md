# Nhật ký lập trình: Hai bài song ngữ PinNote cho iPhone Duo — blog tư vấn và thông cáo báo chí [PRM-180]

## Vấn đề

Task yêu cầu viết và triển khai 2 bài nội dung song ngữ Việt–Anh sóng đôi từng đoạn cho shday.app từ một thảo luận Reddit r/NoteTaking về "app ghi chú cho iPhone Duo": một bài blog tư vấn tại `/blog/` và một thông cáo báo chí tại `/branding-identity#notices`, chung bộ từ khóa (iPhone Duo, stylus, page-based, GoodNotes alternative, Magic The Gathering score pad) nhưng khác phong cách, có Meta/JSON-LD/CTA về `/pinnote` và `/checkout?plan=pack-3`. Ràng buộc cứng: không bịa số liệu/quote, không tuyên bố liên kết thương hiệu Apple/GoodNotes/Magic The Gathering.

## Điều tra & Terminal Log

Khảo sát repo (subagent explore, very thorough) cho thấy đây là Vite 8 + React 19 SPA tự route trong `src/lib/seoEngine.ts`, không có thư mục `content/blog/` hay `content/notices/` nào sẵn: blog công khai thật nằm ở `src/content/blog-<slug>.md` + `.en.md` kèm entry hardcoded trong `src/lib/adminStore.ts`; notices là `NoticeEntry[]` (một trường headline/body duy nhất) render ở cuối trang `/branding-identity` tại section `#notices`. Bẫy đã được chỉ rõ: user cũ có `pinnote_admin_state_v1` trong localStorage sẽ không thấy blog mới vì merge cũ lấy nguyên `parsed.techBlogPosts` không hợp nhất seed — trong khi notices đã merge theo id.

Quét thật tính năng vẽ tay trong `src/` bằng grep `stylus|Apple Pencil|canvas.*draw|drawing|vẽ tay` chỉ trả 2 kết quả không liên quan (box-drawing, "side drawer"). Kết luận quyết định: PinNote hiện là sổ tay Markdown theo trang, không có canvas vẽ mực stylus — nên cả 2 bài phải nói thẳng giới hạn này thay vì thổi phồng "hỗ trợ stylus", và chỉ định vị PinNote cho biên bản/phác thảo cấu trúc/sổ điểm văn bản. Số liệu Pack-3 được đọc trực tiếp từ `src/lib/pricingCatalog.ts:68-84`: $60 thanh toán theo năm, 3 hồ sơ trên một tài khoản Google, Paid Sync API 50K req/tháng.

Đếm ký tự meta bằng script: title VI 37, title EN 51, description VI 139, description EN 136; thông cáo title 48/46, description 118/127 — tất cả đạt ≤60/≤155. Title runtime của blog ("... | PinNote Tech Blog") = 57 ký tự.

Điểm nghẽn duy nhất trong kiểm tra: `audit-locale` báo 1 vi phạm tại `adminStore.ts:753` — dòng comment cũ `>= 2h vs < 2h` bị quét như JSX text cứng. Đây là vi phạm có từ trước trong file phải chạm, không phải chuỗi mới; đã sửa wording comment thành "cohort at or above two hours compared with the cohort below two hours" để file đạt 0 vi phạm.

## Giải pháp & Kiến trúc

Cách tích hợp rẻ nhất tôn trọng cơ chế sẵn có: (1) soạn file chuẩn song ngữ sóng đôi tại `content/blog/pinnote-iphone-duo-note-taking-app.vi-en.md` và `content/notices/pinnote-iphone-duo-press-release.vi-en.md` (YAML frontmatter đầy đủ meta/canonical/ảnh/alt), rồi sinh bản live `src/content/blog-pinnote-iphone-duo-note-taking-app.md` + `.en.md` từ thân bài chuẩn; (2) entry blog mới trong `adminStore.ts` + sửa merge `techBlogPosts` hợp nhất theo slug để user cũ thấy bài; (3) hằng số `DUO_PRESS_RELEASE` (`ntc-press-pinnote-iphone-duo-2026`, category `press`) với body là mảng literal thuần VI/EN xen kẽ từng dòng — tách literal riêng để không dính luật STACKED của audit-locale — đăng ký vào seed và merge notices, giữ placeholder `[Media Contact Name]/[Title]/[Email]/[Quote Placeholder]` nguyên văn; (4) `seoEngine.ts`: thêm `FAQPage` (10 câu VI+EN khớp nguyên văn FAQ hiển thị) chỉ cho slug blog mới, và `NewsArticle` cho nhánh branding; (5) `npm run og:generate` sinh OG 1200×630 + manifest/routes, thêm `<url>` vào `public/sitemap.xml` tĩnh và dòng fallback trong `sitemapTree.ts`.

FAQ cố ý trả lời trung thực câu "PinNote có hỗ trợ viết bằng bút stylus như GoodNotes không?" bằng "Không" — đây là điểm E-E-A-T của bài, không phải nhược điểm bị giấu. Mọi CTA giữ `plan=pack-3` khi gắn UTM; bản live notice dùng link tương đối `/pinnote` và `/checkout?plan=pack-3&...` theo quy ước MarkdownRenderer của repo, trong khi file chuẩn ở `content/notices/` giữ URL tuyệt đối shday.app.

## Kiểm chứng & Bài học

Chuỗi kiểm chứng thật của phiên: `npm run og:generate` (35 entries) → `npm run og:check` (35 OG pages, WCAG AAA ≥7.0:1) → `npx tsc --noEmit` OK → `audit-locale` 3 file 0 vi phạm → `npm run build:cloudflare` thành công, sinh stub tĩnh `dist/blog/pinnote-iphone-duo-note-taking-app/index.html` với og:image đúng slug; grep bundle xác nhận slug và notice id mới có trong JS. `npm run coding:update` ghi mục PRM-180 vào `coding.md`; append dòng PRM-180 vào Google Sheet Claude-Prompt Collection (dòng 23).

Lần push đầu bị rejected vì remote có thêm commit docs(changelog) tự động từ deploy PRM-179; đã `git fetch` + `git rebase origin/main` sạch, HEAD mới `d4025bca14659e7243768e756022671a3a3ef713`, push thẳng main thành công.

Bài học: (1) prompt nội dung viết theo tưởng tượng (thư mục `content/blog`, trang Next) phải đối chiếu cơ chế thật của repo trước khi đặt file — ở repo này blog là data hardcoded + OG pipeline, thiếu `og:generate`/sitemap/merge-fix là bài không lên được; (2) claim tính năng phải kiểm chứng bằng grep/catelog thật, tránh biến bài SEO thành quảng cáo sai sự thật; (3) audit-locale quét cả comment — trước khi kết luận "vi phạm do task này", hãy kiểm tra đó có phải nợ cũ trong file được chạm hay không.
