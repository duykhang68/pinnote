# Nhật ký lập trình: Khôi phục aiblog.shday.app cho Still Here, cô lập techblog tĩnh [PRM-148]

## Vấn đề

`https://aiblog.shday.app/` hiển thị trang tech blog tĩnh tự sinh (title "AIBLOG — Kỹ thuật AI & Cloudflare", header `x-aiblog-host: canonical`) thay vì nội dung gốc Still Here từ D1. Người dùng yêu cầu kiểm tra prompt nên chạy ở repo local `stillhere` hay `pinnote`, rồi switch sang repo đúng và chạy hotfix `[PRM-148]`.

## Điều tra & Terminal Log

- `grep aiblog|stillheredb` trong stillhere: 0 kết quả; trong pinnote: toàn bộ `aiblog/` (Worker, build, templates) và changelog checkpoint domain swap 2026-12-10 20:00 GMT+7 ghi `aiblog.shday.app` → Still Here Worker, còn ghi chú "Worker aiblog placeholder vẫn còn (không còn custom domain)".
- Live trước fix: `curl -sI https://aiblog.shday.app/` → 200, `x-aiblog-host: canonical`, title AIBLOG. `wrangler deployments list --name aiblog` (pinnote/aiblog) cho thấy bản deploy cuối 2026-12-10T19:52:21Z — sau checkpoint — chính là bản chiếm lại custom domain.
- `npx wrangler d1 list`: không tồn tại DB tên `stillheredb`; DB gốc thật là `stillhere-db` (`f55e91bd-...`, khớp `wrangler.prod.jsonc` của stillhere). Verify read-only: `SELECT COUNT(*) FROM healing_cms_articles` = 81, tổng 285 bảng — dữ liệu nguyên vẹn, lỗi nằm ở routing chứ không mất dữ liệu.
- Apex `https://shday.app/` lúc đó là PinNote (Pages 200), `developer.shday.app` là Developer Portal của Worker stillhere. Kết luận repo đúng để chạy prompt là **pinnote** (nơi Worker aiblog + chuỗi `[PRM-XXX]` nằm, HEAD lúc đó là `[PRM-147]`); phần gắn lại domain cho Worker Still Here phải sửa ở repo stillhere bằng worktree sạch vì cây chính đang bẩn bởi WIP của agent khác.

## Giải pháp & Kiến trúc

- Pinnote `47a99df`: gỡ `routes` custom domain khỏi `aiblog/wrangler.jsonc`, bật `workers_dev: true`, `SITE_URL` về `https://aiblog.tamsudev-com.workers.dev`; `worker.mjs` đặt canonical host là preview và bỏ `aiblog.shday.app` khỏi `ALLOWED_HOSTS`; `lib/config.mjs` + templates robots/OG sinh theo `SITE_URL` mới; README ghi rõ cấm gắn lại domain. Techblog vẫn sống ở preview `*.workers.dev` (noindex), không động dữ liệu D1 nào.
- Stillhere `f717fc5a` (worktree sạch từ `origin/master`, chỉ 2 file): `wrangler.prod.jsonc` thêm route `aiblog.shday.app`, gỡ route apex `shday.app`/`www.shday.app` để lần deploy không giành lại apex từ Pinnote Pages, kèm mục log trong `AGENTS.md`.
- Stillhere `2528778e`: bước "Verify production" trong `deploy.yml` chuyển host kiểm tra từ apex sang `aiblog.shday.app` (giữ nguyên độ mạnh cổng: 200 + `X-App-Version` khớp HTML + không `|| true`).
- Deploy Worker aiblog bản cô lập bằng `wrangler deploy` trong `aiblog/`: version `ad19cd9d-48f1-4589-9541-317e8141b12e`, trigger duy nhất là `https://aiblog.tamsudev-com.workers.dev`.

## Kiểm chứng & Bài học

- Pinnote: `node aiblog/build.mjs` xanh (canonical trong `dist/index.html` là preview, 0 lần xuất hiện `aiblog.shday.app`), `npx tsc --noEmit` xanh, `npm run build` xanh. `audit-locale` trên file đã chạm báo 8 chuỗi cứng có sẵn từ trước trong `templates.mjs`, diff này không thêm chuỗi nào.
- Stillhere: `npm run check` trong worktree sạch `RC=0`. CI run `48649659027` deploy Worker xanh nhưng verify đỏ vì còn trỏ apex — root cause đúng như dự đoán, đã sửa ở `2528778e`; CI run `48650471876` xanh toàn bộ gồm verify trên aiblog.
- Live sau fix (curl thật): `aiblog.shday.app` 200 title "Still Here Day (shday) – Life App Marketplace", `x-app-version: b19e27d8-...`, không còn `x-aiblog-host`; `shday.app` vẫn PinNote 200; `developer.shday.app` vẫn Developer Portal 200; preview `aiblog.tamsudev-com.workers.dev` 200 đúng techblog.
- Còn lại ngoài phạm vi: `/healing-blog` trên host aiblog trả 503 do khóa bảo trì D1 có sẵn của Still Here (cần mở khóa ở M35 nếu muốn verify guest), không phải lỗi routing của đợt này.
- Bài học: custom domain chỉ thuộc một Worker — Worker tĩnh phụ deploy lại sẽ chiếm domain nếu còn `routes` custom domain trong config; trước khi deploy Worker chính phải đối chiếu route apex với trạng thái domain swap, và bước verify trong CI phải trỏ đúng host mà Worker thật sở hữu.
- Chưa làm được trong phiên này: ghi dòng PRM-148 vào Google Sheet vì CLI `gsheets` không có mặt trong môi trường (cần kết nối plugin Google Sheets rồi append bổ sung).
