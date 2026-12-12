# Thêm cột Daily vào Financial report HSBC và cân bằng lưới KPI 5 cột

## Vấn đề

Section Financial report trên `/hsbc-sao-ke` chỉ có 4 KPI (Income, Expenses, Net, Savings rate). Admin yêu cầu thêm cột **Daily** (chi trung bình/ngày của kỳ đang chọn) và cân bằng lại toàn bộ layout nội bộ của section: lưới KPI 5 cột đều nhau ở desktop, wrapping sạch ở tablet/mobile, hairline `1px solid #DADCE0` thẳng hàng, giữ flat `0px` corners, không shadow, CLS = 0 — và chỉ đụng trong section này.

## Điều tra & Terminal Log

- Đọc `architecture.md` trước khi code: route `/hsbc-sao-ke` (tab `netlog-v2`), dữ liệu qua `GET /api/netlog/transactions`.
- Toàn bộ Financial report nằm trong một file: `src/components/NetLogV2View.tsx` (section `#netlog-report`, `reportKpis` 4 mục, strip `grid-cols-2 lg:grid-cols-4`).
- Chỉ số Daily đã có sẵn trong report memo: `avgDailyExpense = round(expense / daySpan)` với `daySpan` = 7 (7d), 30 (30d), ngày trong tháng (month), earliest→anchor (all). Smart insights đã dùng chỉ số này kèm dự phóng 30 ngày → cột Daily chỉ hiển thị lại, không thêm math mới.
- Working tree lúc vào việc bị phân kỳ: ahead 2 commit local, behind 33 so với `origin/main`, `BlogView.tsx` modified. `git cherry origin/main HEAD` cho thấy commit blog CVE (`39e7e2f`) đã có patch tương đương trên origin; commit Admin VN hoá (`8da8da9`) đã bị pipeline i18n PRM-211→213 trên origin thay thế (origin đã có `LOCALE.tsv`).

## Giải pháp & Kiến trúc

1. **Đồng bộ local an toàn trước khi code:** tạo branch backup `backup/pre-daily-sync-20261212` giữ nguyên HEAD cũ, stash WIP `BlogView.tsx` riêng (`pre-daily-sync BlogView WIP`), rồi fast-forward cây làm việc về `origin/main` (`5e7f73e`). File untracked `money.md` không đụng tới. Không commit nào bị xoá — backup branch + stash khôi phục được toàn bộ.
2. **Thêm KPI Daily:** chèn vào `reportKpis` ngay sau Expenses: `{ id:'daily', label: t('Mỗi ngày','Daily'), value: formatVnd(avgDailyExpense) + t('/ngày','/day'), color:'#EA4335' }` — JetBrains Mono tabular-nums qua `MONO_STYLE` sẵn có, màu đỏ đồng nhất Expenses vì cùng là chỉ số chi.
3. **Lưới KPI 5 cột:** `grid-cols-2 lg:grid-cols-5` (= `repeat(5, minmax(0,1fr))` ở desktop), ô cuối `col-span-2 lg:col-span-1` để mobile thành 3 hàng đều không orphan, mọi ô `h-[76px]` + `min-w-0`, giá trị hạ bậc font 13/14/15px theo breakpoint và có `title` đầy đủ — số VND dài không bao giờ wrap/tràn.
4. **Selector kỳ báo cáo:** nút thêm `min-w-0 whitespace-nowrap` để 4 tab (7 days/30 days/This month/All) không vỡ chữ ở mobile. Bottom split giữ cấu trúc sẵn có đã đồng đều (`p-3.5`, `space-y-4`, border trái/phải hairline).

## Kiểm chứng & Bài học

- `npx tsc --noEmit` xanh; `node scripts/audit-locale.mjs src/components/NetLogV2View.tsx` → 0 vi phạm (label + suffix đều có cặp VI/EN qua `t()`).
- `npm run build:cloudflare` xanh; chunk `NetLogV2View` chứa chuỗi `Mỗi ngày`/`Daily`.
- Commit `8ccd83e` push thẳng `main`, Actions run `48922880042` success. Kiểm chứng production: `/hsbc-sao-ke` trả 200, `lang="en"`, bundle phục vụ `index-DJy8rKSB.js` đúng bản build local, chunk NetLog chứa cột Daily mới.

Bài học: khi local phân kỳ, `git cherry` + backup branch + stash là cách đồng bộ an toàn và truy vết được, thay vì merge bừa — merge sẽ kéo commit trùng/cũ đè lên pipeline mới trên origin. Chỉ số dẫn xuất nên tái dùng biến đã tính trong memo thay vì tính lần hai ở tầng render.
