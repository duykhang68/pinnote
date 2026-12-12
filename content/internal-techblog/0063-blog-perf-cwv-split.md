# Hot-fix hiệu năng Blog theo Core Web Vitals: tách 579KB khỏi main chunk, CLS deep-link về 0.008

## Vấn đề

Vào bất cứ vị trí nào trong app cũng chậm vì main bundle 1.458MB phải tải/parse ở mọi route, và điều hướng sang Blog bị giật layout. Admin yêu cầu hot-fix theo chuẩn Google Core Web Vitals trước mọi việc khác: đo baseline thật, tách dữ liệu, rồi nghiệm thu bằng số.

## Điều tra & Terminal Log

- Audit sourcemap main chunk: `changelogData.generated` ~480KB sourcesContent (App chỉ import để đếm badge qua `countPublicChangelogEntries`), thân bài blog `?raw` 222.469B trong `adminStore`, `App.tsx` 226KB, react-dom ~610KB tiền-minify. Tổng main: **1.457.931B raw / 411.277B gzip**.
- Harness CWV (`scripts/verify-blog-perf.mjs`, Playwright + CDP, median 3 lần, 2 kịch bản × 2 bề rộng × unthrottled/Fast3G+4×CPU) trước khi sửa: deep-link LCP 2.46–2.63s (unthrottled) và 4.14–4.32s (throttled); CLS mobile deep-link **0.116**; JS/route ~404–413KB; long tasks tới 413ms ở throttled.
- Truy vết CLS bằng layout-shift sources: footer còn trong viewport lúc Suspense fallback 420px nhường chỗ cho article thật (shift 0.05) và khung prose co lại khi body thật thay skeleton.

## Giải pháp & Kiến trúc

1. **Changelog counts ra module riêng:** generator phát hành thêm `changelogCounts.generated.ts` (count + keys ~8,5KB, mỗi key nối version/sourceSha bằng U+0001); App đếm từ keys với nguyên ngữ nghĩa dedup của builder cũ. Bài học kèm theo: import KEYS từ cùng module với mảng lớn khiến Rollup giữ cả module trong main — phải tách module thật sự mới tách được chunk (lần build đầu vẫn 1.251MB, sau khi tách module riêng còn 878.769B).
2. **Blog 2 tầng:** seed metadata-only (body rỗng + `bodyFileVi/En`), thân bài nạp lười theo (slug, lang) qua `import.meta.glob('?raw')` có cache promise; overrides tách key `pinnote_blog_posts_v1`, nạp lần đầu khi vào Blog/Admin và migrate từ key cũ ngay lúc boot (ghi key mới trước khi main key bị ghi đè rỗng); merge theo slug giữ nguyên nên bài admin sửa vẫn thắng.
3. **Deep-link song song + chống pop-in:** chunk BlogView và body của slug khởi chạy đồng thời; chuyển tab Blog trong `startTransition`; prefetch idle sau `load` (bỏ qua `saveData`) và hover/focus; hero `fetchPriority="high"` (đã có eager + aspect cố định); `scrollbar-gutter: stable`.
4. **Khử CLS:** Suspense fallback và article dùng `min-h-[calc(100dvh+200px)]` để footer bắt đầu dưới fold ở mọi bề rộng — các lần mount kế tiếp chỉ thay đổi phần dưới fold; skeleton thân bài nâng lên 640px.

## Kiểm chứng & Bài học

- Main chunk: **1.457.931 → 878.769B raw (−39,7%)**, gzip **411.277 → 278.159B (−32,4%)**; `changesVi` chỉ còn trong chunk lazy riêng.
- CWV sau sửa (median): deep-link LCP 1.024s/1.040s (unthrottled 390/1280), 2.740s/3.580s (Fast3G+4×CPU — còn quá ngưỡng 2.5s ở kịch bản throttle sâu, ghi nhận trung thực); **CLS tối đa 0.014** mọi cấu hình (trước: 0.116); JS/route 279–308KB; 0 tràn ngang; deep-link render đủ thân bài thật (3.961 ký tự) với hero `fetchPriority=high`; merge overrides thắng theo slug chạy kiểm bằng tsx trực tiếp.
- `tsc` xanh, `audit-locale` 0 vi phạm, Action runs xanh; một lần rebase xung đột file generated được xử lý bằng cách lấy bản origin rồi chạy lại generator.

Bài học: phần lớn chi phí shell đến từ dữ liệu (nội dung) chứ không phải code — và “tách module” chỉ có hiệu lực khi module đích thực sự không chứa dữ liệu nặng; import một hằng số nhỏ từ module lớn vẫn kéo cả module vào entry chunk.
