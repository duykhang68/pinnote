# Sửa Smart Breadcrumb theo route + gập mặc định hai trang Admin nặng

## Vấn đề

Ba bề mặt cùng lúc lộ lỗi trải nghiệm:

1. **Smart Breadcrumb sai ngữ cảnh.** Mọi route không có nhánh `switch` riêng (`/finpocket`, `/hsbc-sao-ke`, `/checkout`) đều rơi vào `default` của `SmartBreadcrumb.tsx` — nhánh này dùng `folderName`/`noteTitle` của Notes, nên thanh điều hướng hiển thị “HCMC Life > HCMC Checklist” trong khi người dùng đang ở `/finpocket`.
2. **`/admin/api/architecture` luôn mở khối ASCII 440px**, đẩy toàn bộ phần tóm tắt lên trên và làm trang dài, phải cuộn nhiều.
3. **`/admin/api/seo-insights`** render đầy đủ chi tiết từng bài blog ngay từ đầu, danh sách rất dài dù phần lớn chỉ cần xem điểm.

Riêng `/finpocket`, yêu cầu “ledger mặc định dùng được, khối phụ gập” đã được xử lý trước đó ở PRM-240 (ledger khung `380/420px`, baseline thống kê + ngân sách + tiện ích mặc định gập), nên phiên này chỉ kiểm chứng lại thay vì sửa trùng.

## Điều tra & Terminal Log

Kiểm tra nguồn gốc breadcrumb:

```text
$ grep -n "case '" src/components/SmartBreadcrumb.tsx
case 'templates' ... case 'blog', case 'home', case 'pro' ...
case 'notes':
default: { ... dùng folderName / noteTitle ... }
```

Không có `case 'finpocket'`, `case 'netlog-v2'`, `case 'checkout'` → tất cả rơi vào nhánh Notes. `parseLocationRoute` xác nhận pathname chuẩn: `/finpocket`, `/hsbc-sao-ke`, `/checkout`.

Đối chiếu remote trước khi sửa (local đang trễ 26 commit):

```text
$ git log --oneline origin/main -3
035e928 docs(changelog): record successful Cloudflare deploy ff37fdd [PRM-240]
ff37fdd fix(admin,finpocket): studio hook-order hotfix + horizontal CLS lock & collapsed secondary blocks [PRM-240]
$ grep -n "finpocket" <origin/main>:src/components/SmartBreadcrumb.tsx
(không có)
$ grep -n "h-\[380px\]\|statsBaselineOpen\|utilityOpen" src/components/FinPocketView.tsx
172:  const [statsBaselineOpen, setStatsBaselineOpen] = useState(false);
173:  const [budgetsOpen, setBudgetsOpen] = useState(false);
174:  const [utilityOpen, setUtilityOpen] = useState(false);
753:  <div className="h-[380px] sm:h-[420px] ... overflow-y-scroll ...">
```

Kết luận: Task 1 và Task 2 còn thiếu; Task 3 đã đúng trên remote.

## Giải pháp & Kiến trúc

**Breadcrumb (PRM-241).** Thêm prop `pathname` (App truyền `currentPathname`), thêm ba nhánh tường minh:

- `finpocket` → Trang chủ › FinPocket
- `netlog-v2` → Trang chủ › HSBC Sao Kê / HSBC Statement
- `checkout` → Trang chủ › Bảng giá › Thanh toán (nút quay lại trỏ `/pricing`)

Tách `case 'notes'` khỏi `default`; `default` gọi `humanizeRouteLabel(slug || pathname)` — lấy segment cuối, bỏ dấu gạch, viết hoa chữ đầu — nên route lạ không bao giờ mượn trạng thái thư mục/ghi chú. Giữ nguyên khung `h-[40px]`, segment `min-h-[40px]` (CLS = 0).

**Architecture (PRM-242).** Thêm state `sitemapOpen = false`; khối `architecture.md` còn header dòng + nút toggle cao cố định `44px` với `aria-expanded`/`aria-controls`; chỉ khi mở mới render `<pre>` cao `440px` như cũ.

**SEO insights (PRM-242).** State `expandedPosts: Set<string>`; card mỗi bài mặc định chỉ gồm tiêu đề, điểm %, thanh tiến độ và nút `Mở chi tiết` cao `32px`; chi tiết (slug, số từ, heading, CTA, lượt đọc, checklist) render trong `div` có `aria-controls`. Thêm nút cấp mục `Mở tất cả / Gập tất cả`.

Không đổi route, API hay bảng D1 → không cần `arch:sync`; không chạm file WIP đang dở của phiên khác.

## Kiểm chứng & Bài học

```text
$ npx tsc --noEmit            → không lỗi
$ node scripts/audit-locale.mjs src/components/SmartBreadcrumb.tsx src/App.tsx
[audit-locale] 2 file(s), 0 hard-coded JSX sentence(s)
$ node scripts/audit-locale.mjs src/components/ArchitectureSitemapView.tsx src/components/admin/AdminSeoInsightsTab.tsx
[audit-locale] 2 file(s), 0 hard-coded JSX sentence(s)
$ npm run build               → ✓ built
```

Sau deploy:

```text
$ curl -s https://shday.app/assets/index-*.js | grep -c "HSBC Statement"   → 1
$ curl -s https://shday.app/assets/AdminZoneView-*.js | grep -c "Expand architecture sitemap" → 1
$ curl -s -o /dev/null -w "%{http_code}" https://shday.app/finpocket      → 200
$ curl -s -o /dev/null -w "%{http_code}" https://shday.app/api/admin/architecture → 401
```

CI: run `48988192500` (PRM-241) và `48989103578` (PRM-242) đều `success`.

Bài học: breadcrumb dùng chung một `switch` thì mỗi tab mới **bắt buộc** có nhánh riêng hoặc fallback suy từ pathname — không bao giờ để `default` tái sử dụng state của Notes. Với trang Admin nhiều dữ liệu, gập mặc định + toggle chiều cao cố định giữ CLS = 0 mà vẫn mở được toàn bộ khi cần.

<!-- production-links-footer -->
