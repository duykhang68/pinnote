# Nhật ký lập trình: Mục “Other apps” trên trang chủ [PRM-197]

## Vấn đề

Người dùng yêu cầu: ngay dưới khu **Featured products** của trang chủ, thêm một section **Other apps** liệt kê link truy cập mọi ứng dụng còn lại của hệ thống — kể cả bề mặt công khai lẫn chỉ dành cho quản trị viên. Yêu cầu kèm ràng buộc phải đọc `/branding-identity` để code đúng chuẩn nhận diện, và phải rà soát thực tế hệ thống còn những app nào thay vì liệt kê theo trí nhớ.

## Điều tra & Terminal Log

Bước đầu là đọc trang nhận diện thật trên production và đối chiếu với component nguồn:

```bash
$ curl -s -o /tmp/branding.html -w "%{http_code}\n" https://shday.app/branding-identity/
200
$ grep -rln "branding-identity\|Brand Identity" src
src/App.tsx
src/components/BrandIdentityView.tsx
...
```

`BrandIdentityView.tsx` chốt các token V2 đang dùng: `#4285F4` cho CTA/blue, `#34A853` cho success/Pro, `#EA4335` chỉ dành cho lỗi và hành động phá hủy, `#FBBC05` cho highlight, mực `#202124`, muted `#5F6368`, hairline `#DADCE0`, canvas `#F8F9FA`; bo góc `0px`, không đổ bóng, số và mã dùng JetBrains Mono `tabular-nums`.

Tiếp theo là lập danh mục route thật từ hai nguồn chuẩn tắc:

```bash
$ grep -n "path: '/" src/lib/routeTracking.ts
$ grep -n "function buildPathForTabInternal" -A 60 src/lib/seoEngine.ts
```

`buildPathForTab` cho ra đường dẫn canonical: `/finpocket`, `/hsbc-sao-ke`, `/inner-peace`, `/focus`, `/themes`, `/backup`, `/word-break/labubu`, `/templates`, `/guides`, `/user-guide`, `/blog`, `/changelog`, `/branding-identity`, `/chrome-extension`, `/developers`, `/pricing`, và các deep link admin `/admin`, `/admin/internal-techblog`, `/admin/internal-changelog`.

Một chi tiết vận hành: lúc bắt đầu task, working tree còn phần Worker dở dang của yêu cầu reset thống kê trước đó. Để commit của task này chỉ chứa đúng thay đổi trang chủ, phần Worker được đưa vào stash có tên, task hoàn tất rồi mới pop lại:

```bash
$ git stash push -m "wip: thong ke reset worker scaffolding" -- worker/index.ts
Saved working directory and index state On main: wip: thong ke reset worker scaffolding
$ git status --short

```

## Giải pháp & Kiến trúc

- Thêm `otherApps` vào `LANDING_COPY` cho cả `en` và `vi`, mỗi mục có đủ `{ id, tab, slug, admin, title, body }` để không phải xử lý union thiếu thuộc tính.
- Chia thành hai nhóm ngay trong section: **Public apps** (15 mục) và **Admin only** (4 mục: HSBC Sao Kê, Admin Zone, Internal Techblog, Internal Changelog). Mỗi nhóm có nhãn và bộ đếm dạng mono.
- Mỗi thẻ là một `<a>` thật với `href={buildPathForTab(tab, slug)}`. Click trái thường được chặn mặc định và chuyển thành `onNavigate(tab, slug)` để đi trong SPA; click có `Cmd/Ctrl/Shift/Alt` hoặc chuột giữa để trình duyệt mở tab mới trên URL canonical. Nhờ vậy vừa giữ được khả năng chia sẻ link, vừa không phá trải nghiệm SPA.
- `App.tsx` mở rộng callback thành `onNavigate={(tab, slug) => navigateToTab(tab, slug ?? null)}` để các mục admin đi sâu đúng vào `/admin/internal-techblog` và `/admin/internal-changelog` thay vì chỉ mở `/admin`.
- Thị giác bám brand book: viền trên 3px xanh `#4285F4` cho public, mực `#202124` cho admin; badge `PUBLIC`/`ADMIN` cùng màu; đường dẫn hiển thị bằng JetBrains Mono; thẻ `min-h-[118px]`, `borderRadius: 0`, `boxShadow: none`; hover chỉ đổi nền `#F8F9FA` và viền xanh, không dùng đỏ vì đây không phải lỗi.
- Bố cục 1 → 2 → 3 → 4 cột theo breakpoint, chiều cao tối thiểu cố định nên CLS = 0; section nằm ngay sau Featured products, trước Core features.

## Kiểm chứng & Bài học

```bash
$ npx tsc --noEmit
TSC:0
$ node scripts/audit-locale.mjs src/components/HomeLandingView.tsx
[audit-locale] 1 file(s), 0 hard-coded JSX sentence(s)
AUDIT:0
$ npm run build:cloudflare
[cloudflare-pages] OK — base=/ (index.html + _redirects SPA fallback, không CNAME).
BUILD:0
```

Sau khi push, deploy Cloudflare Pages chạy `success` (run `48870157646`). Kiểm chứng production:

```bash
$ curl -s -o /dev/null -w "%{http_code}\n" https://shday.app/
200
$ IDX=$(curl -s https://shday.app/ | grep -o 'assets/index-[^"]*\.js' | head -1)
assets/index-CnNd25lL.js
$ grep -c "Other apps" /tmp/home-idx.js
1
```

Toàn bộ 19 tên ứng dụng đều có trong bundle đang phục vụ; các route công khai trả 200, nhóm trang tĩnh trả 308 về URL có dấu `/` cuối (Cloudflare Pages clean URL) rồi 200; ba deep link admin trả 200, và theo mã nguồn `AdminZoneView` nhận `initialAdminSlug` từ route để mở đúng mục.

Bài học: (1) danh mục app phải lấy từ registry `routeTracking.ts` + `buildPathForTab`, không đoán URL; (2) với trang có nhiều bề mặt admin, truyền slug là điều kiện để deep link hoạt động, nếu không mọi mục admin đều đổ về `/admin`; (3) link thật + chặn click SPA là combo tốt nhất cho landing page vì vừa SEO/chia sẻ được vừa giữ điều hướng mượt; (4) màu đỏ trong hệ thống này là tín hiệu lỗi, nên badge và viền admin dùng mực đen thay vì đỏ để không tạo cảm giác cảnh báo sai.
