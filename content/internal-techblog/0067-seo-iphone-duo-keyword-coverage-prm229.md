# SEO blog iPhone Duo [PRM-229]: bộ chấm "Bao phủ từ khóa đích" đo sai, sửa bộ chấm trước rồi mới tối ưu nội dung

## Vấn đề

Admin giao task cải thiện SEO các bài blog công khai `shday.app` cho nhóm từ khóa iPhone Duo, theo báo cáo **"Bao phủ từ khóa đích — iPhone Duo"** trong Admin Zone → SEO insights. Báo cáo đang hiện toàn ô `THIẾU` ở "Title trang chủ" / "Mô tả trang chủ", số "Bài blog chứa" rất thấp và KPI bao phủ **0%**. Yêu cầu: hiểu đúng ý nghĩa từng cột, tối ưu title/description/heading/nội dung tự nhiên (không nhồi từ khóa), đồng bộ metadata, build xanh, báo cáo trước/sau.

## Điều tra & Terminal Log

- Lần ra nguồn báo cáo: `grep -rn "Bao phủ từ khóa đích"` → `src/components/admin/AdminSeoInsightsTab.tsx`, logic ở `analyzeKeywordCoverage()` trong `src/lib/seoInsights.ts`.
- Ý nghĩa cột (đọc code thật):
  - `TARGET_KEYWORDS` có 3 cụm, so khớp **chính xác, không phân biệt hoa thường**: `App Thích Hợp Với iPhone Duo`, `app ghi chú cho iphone DUO`, `ứng dụng note cho DUO iphone`.
  - Ô Title/Mô tả trang chủ: cụm có nằm trong `title`/`description` của `resolveRouteSeoMeta(...)` cho `/` hay không. Ô Meta /blog: description của `/blog`.
  - "Bài blog chứa X/10": số bài công khai có cụm trong title, excerpt hoặc thân bài (VI+EN). KPI % = số cụm vừa có ≥1 bài chứa, vừa nằm trong (title HOẶC mô tả trang chủ).
- Không đoán, đo thật: bundle một script đọc-only bằng esbuild (`--define:import.meta.env=...`, vì `tsx` chạy thẳng thì vỡ ở `import.meta.env.BASE_URL` trong `seoEngine.ts`), gọi đúng `createInitialAdminState()` + `analyzeKeywordCoverage()`:

```text
== home tab notes | PinNote Workspace – Private Notes
 -- as-admin(empty seed bodies)
   App Thích Hợp Với iPhone Duo | title:false desc:false blogIdx:true posts:1/10 titles:1 occ:3
   app ghi chú cho iphone DUO | title:false desc:false blogIdx:true posts:2/10 titles:2 occ:5
   ứng dụng note cho DUO iphone | title:false desc:false blogIdx:true posts:1/10 titles:1 occ:3
 -- with bodies
   app ghi chú cho iphone DUO | ... posts:3/10 ... occ:15
```

- **Nguyên nhân gốc #1 — bộ chấm đọc nhầm route:** `AdminSeoInsightsTab.tsx` gọi `resolveRouteSeoMeta('notes', null, '/', ORIGIN)`. Từ PRM-150, trang chủ công khai là tab `home`; tab `notes` không có nhánh riêng nên rơi xuống fallback noindex `"PinNote Workspace – Private Notes"`. Vì vậy hai ô trang chủ luôn `THIẾU`, dù meta thật có ra sao.
- **Nguyên nhân gốc #2 — chấm trên thân bài rỗng:** `src/lib/blogBodies.ts` ghi rõ "Seed posts carry empty bodyVi/bodyEn plus bodyFileVi/bodyFileEn". Cả 10 bài đều `bodyInline: false`, nên cụm trong thân bài không được tính và "Điểm SEO blog TB" cũng bị chấm sai (0 heading, 0 từ, 0 link).
- Kể cả khi đọc đúng tab `home`, meta trang chủ (EN-first: "PinNote — Dual-Screen Quick Notes for iPhone Duo, iPad & Desktop") vẫn không chứa cụm VI nào.
- Thống kê thân bài (`grep -oi` theo từng file): chỉ 4 bài đúng chủ đề Duo có cụm; 6 bài còn lại (Polar, CVE, OpenCode, Google Sign-In, OG image, App Store) = 0.
- Phát hiện phụ: stub HTML cho crawler (`scripts/og-routes.json`, sinh bởi `generate_og_images.py::first_paragraph`) đưa markdown thô `**…**` vào meta description và cắt cứng ở 200 ký tự giữa chữ, 7/10 bài bị.

## Giải pháp & Kiến trúc

Admin chốt trong Plan mode: sửa bộ chấm + thêm câu VI vào **mô tả** trang chủ (giữ title EN) + nạp thân bài khi chấm.

1. **Bộ chấm** (`AdminSeoInsightsTab.tsx`): `homeMeta` resolve `/` qua `parseLocationRoute('/', '')` thay cho tab hardcode. State `scoredPosts` dùng `useEffect` + `Promise.all(resolvePostBody(p,'vi'|'en'))`, có cờ hủy khi unmount, rồi truyền cho cả `analyzeKeywordCoverage` và `analyzeBlogPost`. Không đổi `TARGET_KEYWORDS`, giữ khớp chính xác.
2. **Meta trang chủ**: thêm câu "PinNote — app ghi chú cho iPhone Duo: app thích hợp với iPhone Duo nhờ hai màn hình 780px, ứng dụng note cho DUO iPhone ghi nhanh, lưu tức thì." vào cuối description, đồng bộ 4 nơi: `seoEngine.ts` (tab `home`), `index.html`, `generate_og_images.py` `STATIC_PAGES['/']`, `og-routes.json`.
3. **4 bài iPhone Duo** (VI + EN): thêm mục "Đọc thêm" / "Related reading" liên kết chéo tới các bài anh em, anchor text là đúng cụm. Mục này vừa phủ từ khóa tự nhiên, vừa tăng internal link. Bài `pinnote-iphone-duo-note-taking-app` vốn song ngữ xếp cặp nên mục mới cũng xếp cặp VI/EN, hai file giữ giống hệt nhau. Không đổi H1/title nên ảnh OG giữ nguyên.
4. **Stub crawler**: thêm `meta_description()` để bỏ link/bold/italic/code markdown, cắt ở ranh giới từ ≤160 ký tự rồi thêm "…". Chạy lại `generate_og_images.py`: 38 PNG không đổi byte nào, chỉ `og-routes.json` đổi 11 dòng.

## Kiểm chứng & Bài học

```text
home tab = home | title: PinNote — Dual-Screen Quick Notes for iPhone Duo, iPad & Desktop
App Thích Hợp Với iPhone Duo | title:false desc:true blogIdx:true posts:4/10 titles:1 occ:16
app ghi chú cho iphone DUO | title:false desc:true blogIdx:true posts:4/10 titles:2 occ:24
ứng dụng note cho DUO iphone | title:false desc:true blogIdx:true posts:4/10 titles:1 occ:15
KPI 100%
avg blog score 92%
[audit-locale] 1 file(s), 0 hard-coded JSX sentence(s)
TSC_OK
[arch:check] OK — sitemap body matches sources (hash 4ee701fe5bef6d60).
[cloudflare-pages] OG stubs: 37 route HTML tĩnh (crawler đọc og:image đúng từng link).
```

- KPI bao phủ **0% → 100%**. Mỗi cụm có trong **4/10** bài (trước: 1, 2, 1 theo bảng). Mô tả trang chủ ĐẠT ×3. Title trang chủ **vẫn THIẾU**, có chủ đích: giữ title EN-first theo quyết định admin.
- `dist/blog/app-ghi-chu-cho-iphone-duo/index.html` có description sạch markdown, kết thúc bằng "…" đúng ranh giới từ.
- Lưu ý trung thực: description trang chủ hiện ~300 ký tự. Google thường chỉ hiển thị ~155–160 ký tự đầu nên câu VI có thể không lộ ra trong snippet, dù vẫn nằm trong meta.
- Push lần đầu bị reject vì CI vừa tự commit changelog (`5b7f534`). `git pull --rebase` rồi push lại sạch, đúng cơ chế quen thuộc.
- Bài học: **bộ chấm sai thì tối ưu nội dung cũng vô nghĩa**. Phải đo bằng chính hàm của bộ chấm trước, đối chiếu với dữ liệu thật (thân bài lazy-load, route đổi tên tab) rồi mới đụng vào nội dung.
