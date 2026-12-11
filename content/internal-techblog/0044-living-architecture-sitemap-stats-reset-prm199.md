# Sitemap kiến trúc sống, mốc đặt lại thống kê và chặn autofill /backup

**Prompt-ID:** PRM-199 · **Commit:** `bc116e56f19c003b7951105c869cd0d3a7416139` · **Ngày:** 12/12/2026

## Vấn đề

Ba việc nằm trong hàng đợi đã được duyệt:

1. PinNote chưa có một nguồn sự thật duy nhất về kiến trúc đang chạy. Route công khai, tab Admin, Worker API, redirect legacy, bindings, bảng D1 và pipeline GAS nằm rải trong nhiều file — agent và người đọc phải tự suy ra, dễ lệch giữa Local (repo) và Global (production).
2. Hai bề mặt tài chính `/hsbc-sao-ke` (NetLog V2) và `/finpocket` chỉ có thống kê toàn thời gian. Người dùng muốn "đặt lại" số liệu từ một mốc thời gian nhưng **không được xoá sổ giao dịch** — ledger phải giữ nguyên lịch sử.
3. `/backup` có các ô mật khẩu bị trình duyệt tự động điền (autofill), gây khó chịu và rủi ro điền nhầm.

## Điều tra & Terminal Log

### Hệ thống sitemap kiến trúc

Quét thực tế trước khi viết scanner: route frontend nằm trong `src/lib/routeTracking.ts` + `src/App.tsx`, tab Admin trong `src/components/AdminZoneView.tsx`, API trong `worker/index.ts`, redirect trong `public/_redirects`, bindings/bảng trong `wrangler.toml` và các câu `CREATE TABLE IF NOT EXISTS` rải trong Worker.

Lần chạy đầu sinh sitemap 171 dòng nhưng còn lỗi: tab Admin bị lẫn vào danh sách công khai, route có dấu `/` thừa, method API nhận sai khi khai báo cùng dòng. Sửa scanner rồi chạy lại:

```text
$ npm run arch:sync
[arch:sync] wrote architecture.md (178 lines, hash 9ff71405fad60f32)
[arch:sync] wrote worker/architecture.generated.ts (production snapshot)

$ node scripts/sync-architecture.mjs --check
[arch:check] OK — sitemap body matches sources (hash 9ff71405fad60f32).
```

### Đặt lại thống kê

Worker đã có phần khung `stat_resets`; phần thiếu là client + UI + lọc theo mốc. Kiểm tra định dạng thời gian thực tế:

```text
$ grep -n "function parseNetLogDate" -A 5 src/components/NetLogV2View.tsx
45:function parseNetLogDate(time: string): Date | null {
46-  const match = /^(\d{2})-(\d{2})-(\d{4})/.exec(time);
```

NetLog chỉ có độ chính xác **ngày** (`dd-MM-yyyy`) trong khi FinPocket có cả giờ (`dd-MM-yyyy HH:mm:ss`). Vì vậy NetLog so sánh theo **ngày địa phương** (reset giữa ngày tính trọn ngày đó), FinPocket so sánh theo **mốc thời gian chính xác**.

### Autofill /backup

```text
$ grep -rn "autoComplete" src/components/BackupView.tsx
(không có kết quả)
```

Ba ô mật khẩu nằm ở `BackupView.tsx:234`, `BackupView.tsx:443` và `DeveloperApiView.tsx:1103`; không có thuộc tính `autoComplete` nào. Trình duyệt đoán trường dựa trên `type="password"` + vị trí form.

## Giải pháp & Kiến trúc

### Scanner → `architecture.md` + snapshot Worker

- `scripts/sync-architecture.mjs` đọc mã nguồn thật, sinh **body ASCII** (public routes, Admin-only routes, Worker API, legacy redirects, bindings, D1 tables, external pipelines, repository scripts) và băm SHA-256 16 ký tự.
- Ghi hai đầu ra: `architecture.md` (Local, người đọc) và `worker/architecture.generated.ts` (snapshot build-time để Worker phục vụ, vì Worker không đọc được filesystem lúc chạy).
- `--check` chỉ so **hash body**, nên timestamp/commit SHA thay đổi giữa các lần chạy không làm đỏ CI. Workflow `.github/workflows/cloudflare-pages.yml` thêm bước `Check architecture.md is in sync`.
- AGENTS.md thêm rule ưu tiên cao nhất: đọc `architecture.md` trước khi code, chạy `npm run arch:sync` và commit kèm khi đổi route/bảng/binding/tích hợp.

### D1 `system_architecture_sync` + API Admin-only

- Bảng một dòng (`id = 1`) lưu `arch_init_scanned`, `init_scanned_at`, `last_synced_at`, `sync_source`, `commit_sha`, `markdown_content`.
- `GET /api/admin/architecture` (Admin SSO Bearer): nếu chưa có cờ `arch_init_scanned = 1` thì persist snapshot với `sync_source = INIT_AUTO` **đúng một lần**, sau đó chỉ `SELECT` — không cron, không quét lại theo request.
- `POST /api/admin/architecture/sync`: Manual Sync ghi đè snapshot với `sync_source = MANUAL`; nếu có `ARCH_SYNC_GITHUB_TOKEN` thì write-back `architecture.md` qua GitHub Contents API với `[skip ci]` để tránh vòng lặp deploy.
- Alias `/orangev2/api/architecture` + `/orangev2/api/architecture/sync`; `_routes.json` mở rộng include `['/api/*', '/orangev2/api/*']`; `/orangev2` redirect 301 về `/admin/api/architecture`.

### Admin Zone: module Sitemap kiến trúc

`src/components/ArchitectureSitemapView.tsx` theo Design System V2: góc 0px, không đổ bóng, hairline `#DADCE0`, action `#4285F4`, trạng thái xanh `#34A853`, chờ `#FBBC05`, lỗi `#EA4335`, JetBrains Mono cho khối ASCII + timestamp. Có badge trạng thái init, 4 ô metadata (last sync, source, commit, init time), nút **Manual Sync**, **Copy Markdown**, khối `<pre>` cao cố định 440px (CLS = 0). Deep link `api/architecture` + lệnh tìm kiếm trong Admin Zone.

### Mốc đặt lại thống kê

- Bảng `stat_resets(scope PRIMARY KEY, reset_at, updated_at)` — `scope` là `netlog` hoặc `finpocket`; **không có dòng = toàn thời gian**.
- `POST /api/netlog/stats-reset` và `POST /api/finpocket/stats-reset` (Admin SSO): nhận `{ since: ISO | null }`, validate năm 2000–2100, upsert hoặc xoá dòng. Không xoá bất kỳ giao dịch nào.
- Cache edge 60 giây của NetLog/FinPocket nhúng `_stat=<baseline>` vào cache key, nên reset xong không thể nhận bản cache cũ.
- UI: ô `datetime-local` + nút "Đặt lại từ mốc này" / "Đặt lại từ bây giờ" + "Xoá mốc (toàn bộ)"; KPI, báo cáo tài chính, ngân sách danh mục chỉ đếm từ mốc; danh sách giao dịch vẫn hiển thị đủ.

### Chặn autofill /backup

Form tạo snapshot và form giải mã thêm `autoComplete="off"`, ô mật khẩu dùng `autoComplete="new-password"`, input có `name` riêng (`pn-snapshot-label`, `pn-snapshot-passphrase`, `pn-snapshot-decrypt-passphrase`), label dùng `htmlFor` khớp `id`.

## Kiểm chứng & Bài học

```text
$ npx tsc --noEmit
TSC:0

$ node scripts/audit-locale.mjs src/components/*.tsx src/components/admin/*.tsx
[audit-locale] 55 file(s), 0 hard-coded JSX sentence(s)

$ npm run build:cloudflare
[cloudflare-pages] OG stubs: 34 route HTML tĩnh (crawler đọc og:image đúng từng link).
[cloudflare-pages] OK — base=/ (index.html + _redirects SPA fallback, không CNAME).

$ cat dist/_routes.json
{ "version": 1, "include": ["/api/*", "/orangev2/api/*"], "exclude": [] }

$ grep -c "Init Auto-Scan" dist/assets/AdminZoneView-*.js
1
```

- Push `main` gặp changelog commit tự động của workflow (`56069bc`), rebase lên `origin/main` rồi push `bc116e5`; deploy run `48875177283`.
- Bài học 1: hash phải băm **body**, không băm metadata (timestamp/commit), nếu không CI sẽ đỏ mỗi lần chạy lại.
- Bài học 2: Worker không có filesystem — snapshot build-time import vào Worker là cách duy nhất để Manual Sync hoạt động mà không cần đọc repo lúc chạy.
- Bài học 3: NetLog chỉ có độ chính xác ngày, nên baseline so theo ngày địa phương; ép giờ sẽ loại nhầm giao dịch cùng ngày.
- Bài học 4: one-time init phải dựa trên cờ bền trong D1 (`arch_init_scanned`), không dựa vào việc "bảng có tồn tại hay không".
