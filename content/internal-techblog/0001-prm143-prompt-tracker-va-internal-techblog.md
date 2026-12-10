# Nhật kí lập trình #1: Tự động báo cáo deploy về Prompt_Archive [PRM-143] và kiến trúc Internal Techblog [PRM-144]

Từ Google Sheet cập nhật thủ công tới một đường ống tự động: mỗi deploy xanh/đỏ tự báo về `Prompt_Archive`, secret được đặt bằng `gh secret set` và kiểm chứng bằng log Actions, rồi hệ thống nhật kí lập trình nội bộ được xây ngay trên nền đó.

## 1. Vấn đề — Problem

Hai việc cùng lúc trong một phiên:

1. **Trạng thái deploy không tự về Google Sheet.** Mỗi task gắn với một `PRM-XXX` trong `Prompt_Archive`, nhưng muốn biết lần chạy GitHub Actions là `SUCCESS` hay `FAILED` thì phải tự nhìn CI rồi tự sửa Sheet — chậm và dễ quên.
2. **Thiếu nhật kí kỹ thuật sâu cho Admin.** `/admin/internal-changelog` chỉ có bullet ngắn theo phiên deploy (đủ để rollback), còn toàn bộ **terminal log, truy vết debug và nguyên nhân gốc** của một phiên code thì trôi mất sau khi đóng terminal. `/blog` công khai không phải nơi chứa những thứ này.

Yêu cầu: (a) mọi GitHub Actions deploy tự báo `SUCCESS`/`FAILED` về webhook của `Prompt_Archive`; (b) một **Internal Techblog** Admin-only tại `/admin/internal-techblog` mirror đúng hệ UI của Internal Changelog, lưu bài nhật kí dài từ terminal log thật, tách biệt hoàn toàn với `/blog` công khai.

## 2. Điều tra & Terminal Log — Investigation

### 2.1 Workflow deploy thật và cái bẫy của commit changelog

Workflow đang dùng là `.github/workflows/cloudflare-pages.yml` (Cloudflare Pages, job `deploy`). Đọc kỹ job này thấy một bước cuối ghi `changelog.md` bằng chính workflow: nó tạo một commit local `docs(changelog): record successful Cloudflare deploy … [skip ci]` rồi `git push origin HEAD:main`.

Cái bẫy: snippet tracker gốc trích Prompt-ID bằng `git log -1 --pretty=%B`. Nếu đặt bước tracker làm bước cuối cùng **sau** bước changelog, `git log -1` sẽ đọc commit của bot (không có `[PRM-…]`) và bỏ qua báo cáo đúng lúc deploy thành công. Cách sửa tối thiểu: neo vào SHA của lượt push:

```bash
PRM_ID=$(git log -1 --pretty=%B "$GITHUB_SHA" | grep -oE 'PRM-[0-9]+' | head -n 1 || true)
```

Ngoài ra lần push đầu tiên bị từ chối — không phải lỗi code: bot changelog đã kịp push commit `bd12286` lên `main` giữa lúc làm việc, nên phải `git fetch` + `git rebase origin/main` rồi mới push được. Bài học: repo có bot tự push vào `main` thì gần như mọi phiên làm dài đều cần rebase trước khi push.

### 2.2 Secret “đã cấu hình” nhưng thực tế chưa có trong repo

Sau khi push commit `89fd9d2` (`ci: add automated prompt deploy status tracker [PRM-143]`), run 48629760373 kết thúc `completed success` và bước tracker hiện diện với dấu ✓ — nhưng đọc log kỹ thì env trống và bước tự bỏ qua:

```text
PRM_TRACKER_URL:
PRM_TRACKER_SECRET:
No PRM-XXX tag in commit message or PRM_TRACKER_URL not set; skipping tracker.
```

`gh secret list` xác nhận repo khi đó chỉ có hai secret Cloudflare. Tức là “đã cấu hình thủ công” nằm ở nơi khác (hoặc chưa từng lưu vào repo này). Bước tracker được thiết kế non-blocking nên pipeline vẫn xanh — che giấu việc báo cáo không xảy ra nếu không đọc log. Sau khi được cung cấp giá trị, đặt secret bằng một lệnh duy nhất mỗi secret (không in giá trị ra log):

```bash
gh secret set PRM_TRACKER_URL --repo duykhang68/pinnote --body "<webhook-url>"
gh secret set PRM_TRACKER_SECRET --repo duykhang68/pinnote --body "<secret>"
gh secret list --repo duykhang68/pinnote   # chỉ xác minh tên + mốc cập nhật
```

Kiểm chứng lại bằng một lượt `workflow_dispatch`: log nay hiện `PRM_TRACKER_URL: ***` / `PRM_TRACKER_SECRET: ***` (đã có mặt trong runner, bị GitHub che), run 48630649068 `completed success`. Lượt dispatch này tracker vẫn bỏ qua vì commit đầu `main` lúc đó là commit changelog không gắn PRM — đúng thiết kế, không phải lỗi secret.

### 2.3 Chuẩn bị truy cập Google Sheets từ máy local

Working tree có sẵn thay đổi chưa commit thêm `googleapis` (^191) và `gsheets-cli` (^0.1.0) vào `package.json`. File khóa service account tồn tại ở gốc repo với quyền chặt và đã nằm trong `.gitignore`:

```bash
$ stat -f "permissions=%Lp owner=%Su" google-sa.json
permissions=600 owner=duynguyen
$ grep -n "google-sa.json" .gitignore
19:google-sa.json
```

Nhưng kiểm tra CLI thì phát hiện hai điểm chưa sẵn sàng:

```bash
$ which gsheets        # trống — node_modules/.bin không nằm trên PATH
$ node_modules/.bin/gsheets accounts list
No accounts configured
```

Tức là package đã cài nhưng CLI chưa gắn account nào trong môi trường này, nên **chưa thể** đọc/ghi Sheet bằng CLI trong phiên này. Mọi kiểm chứng về phía Sheet lúc đó đi qua đường khác: `gh` (Actions log) và `curl` trực tiếp tới webhook. Bài học xương máu: luôn chạy `accounts list` (hoặc lệnh kiểm tra auth tương đương) **trước** khi hứa “sẽ ghi Sheet”, và quy định cứng cho khóa service account là `chmod 600` + `.gitignore` trước mọi bước khác.

### 2.4 Webhook Apps Script qua curl: 302 là dấu hiệu doPost đã chạy

Gửi thử payload đúng định dạng tracker tới webhook `/exec`:

```bash
$ curl -s -i -X POST "<apps-script-exec-url>" -H "Content-Type: application/json" \
    -d '{"secret":"<secret>","prompt_id":"PRM-143","result":"SUCCESS","source":"GitHub Actions","commit":"89fd9d2"}'
HTTP/2 302
location: https://script.googleusercontent.com/macros/echo?user_content_key=…

$ curl -sSL -X POST "<apps-script-exec-url>" …   # -L đuổi theo redirect
HTTP 405   # trang lỗi ở cuối chuỗi redirect
```

Hiểu đúng chuỗi này quan trọng: Apps Script thực thi `doPost` rồi trả `302` trỏ tới `script.googleusercontent.com/macros/echo` để giao output. `curl -L` đổi POST thành GET khi đuổi redirect và có thể kết thúc bằng trang 405 ở chặng cuối — nhưng `doPost` đã chạy ở chặng đầu. Vì bước tracker trong Actions dùng đúng `curl -sSL … || echo "::warning::…"`, nó thoát 0 và không bao giờ làm đỏ pipeline, kể cả khi webhook chết hẳn.

### 2.5 Khớp đặc tả với kiến trúc thật của repo

Đặc tả ban đầu nhắc `shdaydb` và `/functions/api/…`, nhưng repo thật khác:

- `wrangler.jsonc` chỉ khai báo D1 **`pinnotedb`** (binding `PINNOTE_DB`, `migrations_dir: migrations`), và CI chạy `wrangler d1 migrations apply pinnotedb --remote` trước mỗi deploy. Không có database `shdaydb` nào trong config — tạo thêm một DB khác sẽ không có binding nào trỏ tới.
- Backend là **`worker/index.ts`** build thành `dist/_worker.js`, không tồn tại thư mục `functions/`. Mọi route `/api/*` đều đăng ký trong `fetch` handler của worker, trước cụm `proxyToOrigin` bắt mọi `/api/` còn lại.
- Admin guard có sẵn: `verifyIdentity` kiểm tra Firebase ID token (Google SSO) + allowlist `ADMIN_EMAILS` (mặc định `tamsudev.com@gmail.com`), helper `requireAdmin` trả 401 khi chưa đăng nhập và 403 khi không phải admin — dùng cho `/api/analytics/*`.
- Route SEO: tab `admin` thuộc nhóm private trong `resolveRouteSeoMeta` (`indexable: false`) nên `applyRouteSeoHead` đã tự ghi `<meta name="robots" content="noindex, nofollow">` cho mọi `/admin/*`. Sơ đồ trang công khai lấy từ `public/sitemap.xml` + factual live fetch; các route nội bộ khai báo `internal: true` trong `sitemapTree.ts` (“never in public sitemap.xml”).

Kết luận điều tra: xây Internal Techblog đúng trên `pinnotedb` + worker route + AdminZoneView tab cơ chế slug có sẵn, thay vì dựng hạ tầng song song không ai trỏ tới.

## 3. Giải pháp & Kiến trúc — Solution & Architecture

### 3.1 Prompt Deploy Status Tracker [PRM-143]

Thêm bước cuối vào job `deploy` của `cloudflare-pages.yml`:

```yaml
- name: Report Prompt Deploy Status to Google Sheet
  if: always()
  env:
    PRM_TRACKER_URL: ${{ secrets.PRM_TRACKER_URL }}
    PRM_TRACKER_SECRET: ${{ secrets.PRM_TRACKER_SECRET }}
  run: |
    PRM_ID=$(git log -1 --pretty=%B "$GITHUB_SHA" | grep -oE 'PRM-[0-9]+' | head -n 1 || true)
    if [ -n "$PRM_ID" ] && [ -n "$PRM_TRACKER_URL" ]; then
      RESULT="FAILED"
      if [ "${{ job.status }}" = "success" ]; then RESULT="SUCCESS"; fi
      curl -sSL --max-time 15 -X POST "$PRM_TRACKER_URL" \
        -H "Content-Type: application/json" \
        -d "{\"secret\":\"$PRM_TRACKER_SECRET\",\"prompt_id\":\"$PRM_ID\",\"result\":\"$RESULT\",\"source\":\"GitHub Actions\",\"commit\":\"${GITHUB_SHA::7}\"}" \
        || echo "::warning::Prompt tracker webhook call failed (non-blocking)"
    else
      echo "No PRM-XXX tag in commit message or PRM_TRACKER_URL not set; skipping tracker."
    fi
```

Kèm rule thường trực trong `AGENTS.md`: task nào gắn `PRM-XXX` thì commit message **bắt buộc** chứa `[PRM-XXX]`. Mô phỏng bash với `curl` giả lập xác nhận đúng 3 trường hợp: `SUCCESS`, `FAILED`, và bỏ qua lặng lẽ (exit 0) khi không có tag.

### 3.2 Internal Techblog: D1 + API admin-only + UI mirror

**Migration `0005_internal_techblog_posts.sql`** tạo bảng `internal_techblog_posts` (`id`, `slug` UNIQUE, `title`, `summary`, `content_md`, `terminal_log_excerpt`, `tags_json`, `prompt_id`, `commit_sha`, `author`, `created_at`, `updated_at`) trong `pinnotedb`, kèm index theo `created_at DESC` và `prompt_id`. Áp dụng trực tiếp lên remote và được CI áp lại mỗi deploy (idempotent nhờ `CREATE TABLE IF NOT EXISTS`).

**API `GET/POST /api/admin/internal-techblog`** trong `worker/index.ts`, đăng ký trước cụm proxy `/api/`:

- Auth hai đường: Bearer Firebase ID token của Admin allowlist (giữ nguyên ngữ nghĩa 401/403 của `requireAdmin`), hoặc header `x-internal-token` khớp env `INTERNAL_TECHBLOG_TOKEN` cho script tự động (so sánh hằng-số-thời-gian, tránh timing attack). Chưa đăng nhập → 401 `AUTH_REQUIRED`; đã đăng nhập nhưng không phải admin → 403 `FORBIDDEN`.
- `GET` list: tìm kiếm theo title/summary/slug/prompt_id + lọc theo tag trong `tags_json`, sắp xếp mới nhất trước, không trả `content_md`. `GET ?slug=` trả trọn bài kèm nội dung.
- `POST` upsert theo `slug` (`ON CONFLICT(slug) DO UPDATE`), validate slug/title/content, chặn nội dung quá 500KB, chuẩn hoá `prompt_id`/`commit_sha`. Author được suy từ identity hoặc ghi `internal-publish-script`.

**UI `AdminInternalTechblogTab`** là một tab mới trong Admin Zone (pillar Content Studio, ngay cạnh Internal Changelog), mirror kiến trúc của `AdminInternalChangelogTab`: header cố định một hàng (không xô lệch layout — CLS=0), badge bóng đèn phát sáng emerald với `Lightbulb` tô `#FBBC05`, ô tìm kiếm, chips lọc category (`Hạ tầng`, `UI/UX`, `API & DB`, `Automation`, `Debug`), thẻ bài có ngày/PRM/SHA/tóm tắt/tags, và reader Markdown:

- Nội dung được tách theo fenced block: phần prose render bằng `MarkdownRenderer` sẵn có của repo (tokenizer React thuần, không `dangerouslySetInnerHTML`); mỗi code block là một khối phẳng `0px` nền tối `#202124` với nhãn ngôn ngữ và **nút Copy từng block**.
- Fence terminal (`bash`, `log`, …) và block dài tự động thành `<details>` “Terminal log thô” thu gọn được.
- Deep link `/admin/internal-techblog/:slug` hoạt động nhờ parser slug của AdminZoneView (slug giữ cả dấu `/` theo từng segment) và nút quay lại danh sách.

Toàn bộ chuỗi hiển thị đúng **một ngôn ngữ tại mỗi thời điểm** theo locale đang chọn (tiếng Việt mặc định; `pick`/`isVi` — không chồng VI+EN như vài bề mặt cũ). Isolation: route `admin` đã `noindex, nofollow` từ `resolveRouteSeoMeta`; thêm entry `internal: true` trong `sitemapTree.ts`; bài viết chỉ đọc qua API admin nên không thể lọt vào `/blog`, RSS hay `sitemap.xml` công khai. `/focus` không bị đụng tới.

### 3.3 Script publish + rule vận hành

`scripts/publish-internal-techblog.mjs` nhận file Markdown nguồn trong `content/internal-techblog/`, suy slug/title/tóm tắt mặc định từ file khi không truyền tham số, rồi upsert vào D1 bằng `wrangler d1 execute pinnotedb --remote` với SQL escape dấu nháy đơn đúng chuẩn — chạy lại cùng slug không bao giờ nhân bản bài. Chế độ `--api` POST qua `x-internal-token` cho máy/CI không có wrangler login. Rule mới trong `AGENTS.md` buộc mọi task code sau này phải tổng hợp terminal log thành bài nhật kí đúng cấu trúc bốn phần này và publish bằng đúng script đó.

## 4. Kiểm chứng & Bài học — Verification & Takeaways

**Kiểm chứng đã chạy thật trong phiên:**

```bash
$ npx tsc --noEmit            # exit 0 (sau 1 lỗi sửa 2-arg copyText → 3-arg)
$ npm run build               # ✓ built
$ npm run build:cloudflare    # ✓ dist/_worker.js 38.8kb, OK base=/
$ npx wrangler d1 migrations apply pinnotedb --remote
│ 0005_internal_techblog_posts.sql │ ✅ │
```

- GitHub Actions run 48629760373 cho PRM-143: `completed success`, bước tracker có mặt; sau khi đặt secret, lượt dispatch 48630649068 hiển thị env `***` trong log — bằng chứng secret tới được runner mà không lộ giá trị.
- YAML workflow được parse kiểm chứng cấu trúc (11 steps, bước cuối đúng `name`/`if: always()`/env) trước khi push; logic shell được mô phỏng đủ 3 nhánh.
- Production `https://shday.app` trả HTTP 200 sau deploy; API techblog không có token phải trả 401 (kiểm tra sau khi deploy).

**Bài học rút ra:**

1. **Đọc log của bước “luôn xanh”**: một bước non-blocking (kiểu tracker) xanh là mặc định, kể cả khi nó bỏ qua toàn bộ công việc. Chỉ log mới phân biệt được “đã báo cáo” với “đã bỏ qua lặng lẽ”.
2. **Repo có bot tự push vào `main`** thì `git log -1` và cả đường push đều phải suy nghĩ theo mốc SHA cố định, và rebase trước push là chuyện thường ngày chứ không phải ngoại lệ.
3. **Spec phải được khớp với config thật**: `shdaydb`/`functions/` nghe hợp lý trên giấy nhưng không tồn tại trong repo — năm phút đọc `wrangler.jsonc` và `worker/index.ts` tiết kiệm hàng giờ dựng hạ tầng chết.
4. **Kiểm tra tool sẵn sàng trước khi hứa**: `gsheets` chưa cấu hình account thì không có phép màu nào ghi được Sheet; khóa service account phải `chmod 600` và vào `.gitignore` ngay từ đầu.
5. **302 của Apps Script không phải lỗi**: đó là cách nền tảng giao kết quả `doPost`; đánh giá webhook phải nhìn tác động phía Sheet, không nhìn trang cuối của chuỗi redirect.

Từ nay mỗi task code khép lại bằng ba nhịp quen thuộc: cập nhật `coding.md`, nhật kí có trong `/admin/internal-changelog` sau deploy, và một bài nhật kí lập trình đầy đủ tại `/admin/internal-techblog` — để lần sau tra lại “lúc đó đã debug thế nào” chỉ tốn một lần mở trang, thay vì một buổi tối mò trong lịch sử terminal.

<!-- production-links-footer -->
---

## Liên kết Production / Nội bộ — Production / Internal links

- 🌐 **Production (công khai):** https://shday.app
- 🔒 **Nội bộ (Admin-only):** https://shday.app/admin/internal-techblog
- 🔒 **Bài này (deep-link):** https://shday.app/admin/internal-techblog/0001-prm143-prompt-tracker-internal-techblog
- 🔒 **Internal Changelog:** https://shday.app/admin/internal-changelog
- ⚙️ **Backend / API:** `GET https://shday.app/api/admin/internal-techblog` (Admin SSO Bearer — 401 khi chưa đăng nhập, 403 khi không phải admin) · `POST https://shday.app/api/admin/internal-techblog` (upsert bài, Admin SSO hoặc `x-internal-token`)
- **GitHub commit:** https://github.com/duykhang68/pinnote/commit/f1d7569dfdc0174aeb99fb1be9471c2fee74aa37
- **GitHub Actions run:** https://github.com/duykhang68/pinnote/actions/runs/48635342558
