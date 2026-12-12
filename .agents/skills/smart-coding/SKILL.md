---
name: smart-coding
description: |
  How to write code in the PinNote repo: read the right context first, keep the diff small, put backend code where Cloudflare Pages actually runs it (worker/index.ts → dist/_worker.js; functions/ is ignored), never hardcode secrets/URLs, keep cost low on Workers/D1/R2. Use at the start of any feature, refactor, new route, new D1 table/binding, or Worker/API change. Triggers: "thêm tính năng", "add route", "API", "Worker", "D1", "R2", "secret", "refactor".
---

# smart-coding — viết code đúng chỗ, diff gọn

## 1. Đọc trước khi sửa (bắt buộc, theo thứ tự)

1. `architecture.md`: sitemap thật gồm route công khai, Admin Zone, API Worker, D1 table, binding.
2. File sẽ sửa, cùng ít nhất một chỗ gọi hoặc tương tự đang chạy. Sao chép đúng pattern có sẵn, không tự chế pattern mới.
3. Muốn biết vì sao code như hiện tại: tìm theo PRM liên quan trong `git log --grep=PRM-XXX`, `coding.md`, hoặc `content/internal-techblog/`.

## 2. Đặt code đúng chỗ

| Cần làm | Đặt ở đâu | Ghi chú |
|---|---|---|
| API / backend | Router trong `export default { fetch }` của `worker/index.ts` | Pages **advanced mode**: `scripts/build-cloudflare-pages.mjs` đóng gói thành `dist/_worker.js`. Thư mục `functions/` **bị Cloudflare bỏ qua**, không tạo. |
| Response JSON | Helper `json()` / `err(status, code, vi, en, lang)` | Đã có sẵn `cache-control: no-store`; lỗi một ngôn ngữ theo `Accept-Language`. |
| Auth | `verifyIdentity()` / `requireAdmin()` | Chưa đăng nhập trả 401, không phải admin trả 403. Kiểm tra auth **trước** khi parse body hay đọc config. |
| Telemetry | `ctx.waitUntil(...)` + trả 204 ngay | Không chặn luồng chính (luật Monetization). |
| D1 schema | File mới `migrations/NNNN_*.sql` | CI tự áp migration khi deploy. Không sửa migration cũ. |
| Client gọi API | `fetch(path, { cache: 'no-store', headers: { Authorization: \`Bearer ${await getFirebaseIdToken()}\` } })` | Theo mẫu `src/lib/finpocketClient.ts`. |
| UI | `src/components/…` | Chạy thêm skill `design-system-guard`. |

Thêm, đổi tên hoặc xóa route, bảng D1, bucket R2, binding hay tích hợp ngoài thì phải chạy
`npm run arch:sync` và commit `architecture.md` + `worker/architecture.generated.ts` cùng task.
CI chạy `node scripts/sync-architecture.mjs --check`; nếu lệch thì build đỏ.

## 3. Secret & cấu hình

- Secret khai báo dạng field tùy chọn trong `interface Env` (`worker/index.ts`). Giá trị đặt bằng
  `wrangler pages secret put <NAME>` hoặc GitHub Secrets, **không bao giờ** nằm trong code,
  `wrangler.jsonc`, `.env*` được commit, log, báo cáo hay `status.md`.
- `wrangler.jsonc` `vars` chỉ chứa giá trị công khai (product ID, link checkout, URL gốc).
- Thiếu secret thì trả lỗi rõ ràng (503/500 kèm mã) hoặc empty state, không crash. Không fallback sang URL thật hardcode.
- Đã có trong `.gitignore`: `.env*`, `google-sa.json`, `worker/bindings.d.ts`. Không tạo bản sao các file này ở nơi khác.

## 4. Chi phí & hiệu năng (Workers / D1 / R2)

- Gom truy vấn D1 (`batch`, `JOIN`), không N+1. Có index cho cột trong `WHERE`.
- Dữ liệu đọc nhiều, ít đổi thì dùng `caches.default` với khóa gồm danh tính người dùng, như cache
  60s của NetLog trong `handleNetlogTransactions`.
- Gọi upstream (GAS, Polar) luôn có timeout (`AbortSignal.timeout(...)`) và map lỗi sang 502, không để treo request.
- Frontend: component nặng thì `import()` động. Đừng import tĩnh cùng module đó ở chỗ khác
  (Vite đang cảnh báo `INEFFECTIVE_DYNAMIC_IMPORT` cho `googleAuth.ts` và `blogOverrides.ts`).

## 5. Giữ diff gọn

- Chỉ sửa trong phạm vi prompt; không format lại code không liên quan, không đổi tên hàng loạt.
- File tạm, script thử và log đặt ngoài repo (`/tmp`), không commit.
- Working tree chính thường có thay đổi dở của phiên khác: **stage đúng đường dẫn**
  (`git add <file>`), **không** `git add -A` / `git add .`. Tốt nhất là làm trong worktree riêng (skill `project-workflow-sync`).
- Module mới có một trách nhiệm rõ ràng, export kiểu dữ liệu; không tạo file "utils" chung chung.

## Checklist

- [ ] Đã đọc `architecture.md` và một chỗ tương tự đang chạy.
- [ ] Backend nằm trong `worker/index.ts`, không tạo `functions/`.
- [ ] Không có secret hay URL nhạy cảm trong diff (`git diff | grep -iE "token|secret|script.google|Bearer [A-Za-z0-9]"`).
- [ ] Đổi route/bảng/binding thì đã chạy `npm run arch:sync`.
- [ ] `npx tsc --noEmit` và `npm run build:cloudflare` xanh.
