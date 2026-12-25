# PinNote — Deploy Changelog

> **Mục đích.** File này ghi nhận **mỗi phiên deploy thành công** lên production
> (`https://pinnote.shday.app/`) kèm chi tiết mọi thay đổi trong phiên đó.
> Đây là nguồn dữ liệu (source of truth) để sau này dựng một trang changelog
> riêng: trang đó chỉ cần đọc các heading `## [v...]` và marker HTML bên dưới
> mỗi heading, không cần sửa file này bằng tay.
>
> **Hai mặt hiển thị sinh từ file này** (bằng `scripts/generate-changelog-data.mjs` →
> `src/lib/changelogData.generated.ts`, tự chạy sau mỗi deploy thành công):
>
> | Mặt | URL | Nội dung |
> |---|---|---|
> | Public | <https://shday.app/changelog> | Chỉ commit `feat`/`fix`/`perf`: version mấy, đổi tính năng gì — không SHA, không file, không kỹ thuật |
> | Internal (Admin Zone) | <https://shday.app/admin/internal-changelog> (đăng nhập Admin SSO) | Toàn bộ: SHA, ordinal, phiên CI, commit + body, bảng file +/−, lệnh rollback copy-1-chạm |
>
> File này là *deploy log kỹ thuật nội bộ* ở root repo — **không còn** được copy
> ra `public/`; URL cũ `https://shday.app/changelog.md` redirect 301 về `/changelog`.
> Mục soạn tay trong Admin Zone (`adminState.changelogs`) vẫn hợp nhất vào public
> và thắng khi trùng version — đó là đường ghi đè/bổ sung thủ công, không phải nguồn chính.
>
> **Chỉ ghi phiên THÀNH CÔNG.** Mục chỉ được tạo sau khi bước
> `Deploy to GitHub Pages` của workflow kết thúc thành công; phiên thất bại
> không được ghi (cố ý gọi script với `--status=FAILED` sẽ bị từ chối trừ khi
> thêm `--allow-failed`).

## ⏸ CHECKPOINT 2026-12-10 — Đổi domain `shday.app` → Pinnote / Domain swap

> **Checkpoint thủ công, không phải phiên deploy thành công.**
> **Manual checkpoint, not a successful deploy session.**
> Ghi lúc: 2026-12-10 20:00 GMT+7.

### Đã xong / Done

- `shday.app` → Pinnote (Cloudflare Pages `pinnote`): 200 OK, TLS hợp lệ, `lang="vi"`.
- `aiblog.shday.app` → Still Here Worker (`stillhere`, DB `stillhere`): 200 OK.
- `pinnote.shday.app` → `shday.app`: 301, giữ path/query.
- `www.shday.app` → `shday.app`: 308.
- Pinnote Google SSO tại apex: Firebase `createAuthUri` cho `https://shday.app` trả `authUri` (không còn `auth/unauthorized-domain`); app host policy + API key đã đúng. Còn lại: click Google Sign-In thật.
- Still Here SSO bridge: `shday.app/api/auth/google/*` → `aiblog.shday.app` (302), để callback OAuth đã đăng ký vẫn chạy trên aiblog/developer. Cần login thật để xác nhận.

### Tạm hoãn — không sửa đến khi có lệnh / Deferred — do not fix yet

1. **CI Pinnote đỏ**: 2 run gần nhất fail (Pages project create + D1 migration, lỗi quyền token). Live vẫn là `08896c6`; HEAD `9e25600` chưa lên. AdSpot/D1 mới chưa có trên live.
2. **Canonical/OG Still Here tại aiblog** vẫn trỏ `https://shday.app/` (Pinnote) vì `SITE_URL` stillhere = `shday.app`. Muốn sửa: đổi `SITE_URL` sang `https://aiblog.shday.app` + thêm callback aiblog vào Google OAuth client + deploy stillhere. Đổi ngay sẽ làm hỏng bridge SSO hiện tại.
3. **stillhere `wrangler.prod.jsonc`** vẫn khai báo route `shday.app` và `www.shday.app`. Không deploy stillhere trước khi bỏ 2 route này, nếu không Worker sẽ giành lại apex từ Pinnote Pages.
4. **Blog Still Here** (`/healing-blog`, `/blog-an-choi`) trả 503 bảo trì trên cả aiblog và developer — trạng thái sẵn có của Still Here, không phải do routing.
5. **Worker `aiblog` placeholder** vẫn còn (không còn custom domain), có thể xoá sau.

### English summary

- `shday.app` now serves Pinnote (Cloudflare Pages `pinnote`): 200, valid TLS, `lang="vi"`.
- `aiblog.shday.app` now serves the Still Here Worker (`stillhere`, DB `stillhere`): 200.
- `pinnote.shday.app` 301 → `shday.app`; `www.shday.app` 308 → `shday.app`.
- Pinnote Google SSO at apex is configured: Firebase `createAuthUri` for `https://shday.app` returns an `authUri` (no `auth/unauthorized-domain`). Only a real Google Sign-In click remains.
- Still Here SSO bridge `shday.app/api/auth/google/*` → `aiblog.shday.app` (302) keeps the registered OAuth callback working on aiblog/developer; a real login is still needed to confirm.
- Deferred: CI is red (2 failed runs; live `08896c6`, HEAD `9e25600`); Still Here canonical/OG at aiblog still points to `shday.app`; `stillhere/wrangler.prod.jsonc` still declares `shday.app`/`www.shday.app` routes (do not deploy stillhere before removing them); Still Here blog pages return 503 maintenance on all hosts; the unused `aiblog` placeholder Worker can be deleted later.
- Scope from now on: only item 1 (Pinnote SSO) and the Pinnote project. Items 2–5 stay untouched until explicit instruction.

## Quy tắc & công thức phiên bản

### Phiên bản tự sinh (khi không có phiên bản đặt tay)

```text
v<YYYY>.<MM>.<DD>.<N>+<ordinal>.<shortSha>
```

| Thành phần | Định nghĩa | Ví dụ ở phiên gần nhất |
|---|---|---|
| `YYYY.MM.DD` | Ngày bắt đầu phiên deploy theo giờ `Asia/Ho_Chi_Minh` (GMT+7) | `2026.12.10` |
| `N` | Số thứ tự phiên deploy thành công trong ngày đó: `1 + số mục đã có cùng ngày trong file này` | `.5` |
| `ordinal` | `git rev-list --count <commit được deploy>` — số thứ tự tuyệt đối của commit trong toàn bộ lịch sử | `7` |
| `shortSha` | 7 ký tự đầu của SHA commit được deploy (SHA đầy đủ nằm trong marker HTML của mục) | `e7b063e` |

**Vì sao công thức này (đơn điệu & truy vết được):**

- Cụm `<YYYY>.<MM>.<DD>.<N>` tăng **nghiêm ngặt** theo thời gian: qua ngày mới
  thì ngày tăng, trong cùng một ngày thì `N` luôn tăng đúng 1 mỗi phiên —
  không bao giờ trùng, không bao giờ đi ngược.
- Cụm `+<ordinal>.<shortSha>` là build metadata: pin chính xác mã nguồn đã
  deploy. Redeploy lại đúng một commit (ví dụ bấm `workflow_dispatch` lần nữa)
  sẽ nhận `N` mới nhưng giữ nguyên `+<ordinal>.<shortSha>` — nhìn vào là biết
  ngay "phiên mới, code cũ".
- Mọi thành phần đều suy ra bằng toán học từ dữ liệu sẵn có (đồng hồ + lịch sử
  git + nội dung file này), không cần con người nhớ hay tự đặt số.

### Phiên bản đặt tay (khi người quản lý muốn tự chọn)

- Truyền `--version=vX.Y.Z` (format `v<1>.<2>.<3>` hoặc
  `v<1>.<2>.<3>.<4>`, có thể kèm `+metadata`) hoặc đặt biến môi trường
  `CHANGELOG_VERSION` — hệ thống dùng nguyên văn, không tự sinh.
- Phiên bản đặt tay đã tồn tại trong file sẽ bị từ chối (exit 1) để tránh trùng.

### Hệ thống tự động ghi (cơ chế hoạt động)

1. Mỗi lần push lên `main` (hoặc chạy tay workflow), GitHub Actions build và
   deploy lên GitHub Pages bằng `.github/workflows/deploy.yml`.
2. **Sau khi deploy thành công**, workflow chạy `scripts/update-changelog.mjs`.
   Script đọc lịch sử git (`fetch-depth: 0`), lấy các commit kể từ phiên đã
   ghi gần nhất, nhóm theo loại (`feat`/`fix`/`docs`/…) và chèn mục mới ngay
   dưới marker `<!-- ENTRIES:START -->
## [v2026.12.25.5+604.663bfe3] — 62 commits lên production
<!-- deploy-entry sha=663bfe332c217ef5590fe66912f526e669114b3f version=v2026.12.25.5+604.663bfe3 run=51718749947 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-25 10:41:41 GMT+7 (2026-12-25T03:41:41.799Z)
- **Commit deploy:** `663bfe332c217ef5590fe66912f526e669114b3f` (ordinal 604)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/51718749947 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 62 commit · 94 file thay đổi · +26422 / −58 dòng · 2 binary
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `d1c7b52` (gateway) Super Prompt shell at root, old admin UIs under /admin-only/old-admin [PRM-614] [skip ci]
- `ba9506d` (super-prompt) three-column UI and hourly prompt rental with server-side countdown [PRM-617] [skip ci]
- `40a315d` (super-prompt) sanitized Sheet sync, D1 prompt library, and review queue [PRM-618] [skip ci]
- `7be3c4b` (super-prompt) own Google sign-in and session for /super-prompt-admin [PRM-620] [skip ci]
- `8395711` (super-prompt) Sheet topics, filters, and signed delta sync [PRM-621] [skip ci]
- `05970ec` (super-prompt) Smart Dashboard and per-source signed sync through two Apps Scripts [PRM-622] [skip ci]
- `347476e` (super-prompt) admin card grid, Sync report page, gold lock and timer button [PRM-625] [PRM-626] [skip ci]
- `4b8a923` (super-prompt) one-hour rental in VND, one at a time, with the day's USD equivalent [PRM-626] [skip ci]
- `99f538c` (super-prompt) activate rentals from the signed order.paid webhook, once per order [PRM-627] [skip ci]
- `2c29041` (super-prompt) drop the time picker, rent one hour straight from the lock bar [PRM-628] [skip ci]
- `32dc136` (super-prompt) refund revocation, copy protection with IP blocks, access admin, and Smart Report [PRM-630] [PRM-631] [skip ci]
- `d4816ab` (super-prompt) ASCII guide and rental list in the main pane [PRM-636] [skip ci]
- `fef6bf3` (super-prompt) single-flow public page with filter pills and a card grid [PRM-637] [skip ci]
- `1f982bc` (super-prompt) separate Rental terms section, rent from each prompt [PRM-638] [skip ci]
- `c9ca669` (super-prompt) refund request page with a server-side terms check [PRM-641] [skip ci]
- `6f62c49` (super-prompt) buyer Google sign-in and account page with Polar order IDs [PRM-643] [skip ci]
- `a331d5c` (super-prompt) prompt code section, discount codes created and synced on Polar [PRM-644] [skip ci]
- `f1e8839` (super-prompt) blank prompt code is generated, with a hint in the field [PRM-644] [skip ci]
- `9122610` (korean) rent one Korean lesson at a time, synced from the sheet to D1 and Polar [PRM-646] [skip ci]
- `9a1ba9b` (super-prompt) refunds section, admins approve through Polar or reject with a reason [PRM-647] [skip ci]
- `4a94f3e` (korean) publish and archive lessons from the admin page [PRM-648] [skip ci]
- `1366367` (super-prompt) Korean Course button next to the homepage timer [PRM-649] [skip ci]
- `ff509c9` (super-prompt) admin preview for Korean lessons and prompts [PRM-650] [skip ci]
- `04b103f` (seo) live sitemap, robots rules, edge-rendered meta and JSON-LD [PRM-651] [skip ci]
- `607fc10` (super-prompt) pick discount code products from the live Polar list [PRM-652] [skip ci]
- `e6439de` (seo) Vietnamese keywords for crawlers, IndexNow pings, accurate lastmod [PRM-653] [skip ci]
- `663bfe3` (super-prompt) own page per Korean lesson, decree 30 layout, ASCII tables

**fix**

- `70790f9` (super-prompt) hash /sp/ asset links so sign-in never runs with stale scripts [PRM-620] [skip ci]
- `e972f19` (super-prompt) ask Google for the email scope on admin sign-in [PRM-620] [skip ci]
- `dbbefa7` (super-prompt) Sync now reads Sheets directly, with per-source errors, retry and reset [PRM-623] [PRM-624] [skip ci]
- `ad6cccb` (super-prompt) keep a single rent button in the price panel [PRM-632] [skip ci]
- `18a8cbb` (super-prompt) say when Polar permissions stop the refund check [PRM-641] [skip ci]
- `d8b1299` (super-prompt) each payment opens exactly one prompt for one hour [PRM-644] [skip ci]

**docs**

- `09d2ad1` (changelog) record successful Cloudflare deploy 039ccdc [PRM-613] [skip ci]
- `0046337` (status) sign-out and forced SSO on /admin-only live [PRM-613] [skip ci]
- `ee810c7` (status) Super Prompt shell and old-admin grouping live [PRM-614] [skip ci]
- `f478132` (status) Super Prompt hourly rental UI live [PRM-617] [skip ci]
- `4d1100e` (status) Super Prompt sanitized sync and review queue live [PRM-618] [skip ci]
- `32fb972` (status) own sign-in for /super-prompt-admin live [PRM-620] [skip ci]
- `a3c9030` (status) Super Prompt Sheet topics and delta sync live [PRM-621] [skip ci]
- `dbfb284` (status) Super Prompt Smart Dashboard live, Apps Script step pending [PRM-622] [skip ci]
- `c762603` (status) Super Prompt direct Sheet sync live [PRM-623] [PRM-624] [skip ci]
- `96e01b8` (status) Super Prompt card grid and Sync report live [PRM-625] [PRM-626] [skip ci]
- `1525aa2` (status) Super Prompt hourly rental on sale [PRM-626] [PRM-627] [skip ci]
- `32545d5` (status) Super Prompt direct one-hour checkout live [PRM-628] [skip ci]
- `285b06c` (status) Super Prompt refunds, copy protection and Smart Report live [PRM-630] [PRM-631] [skip ci]
- `4436c96` (status) single rent button live [PRM-632] [skip ci]
- `515b2e5` (status) ASCII guide and rental list live [PRM-636] [skip ci]
- `78560e3` (status) single-flow public page live [PRM-637] [skip ci]
- `f8433a2` (status) Rental terms section live [PRM-638] [skip ci]
- `0da4697` (status) buyer accounts live [PRM-643] [PRM-641] [skip ci]
- `610e6a4` (status) prompt code section live [PRM-644] [skip ci]
- `6216540` (status) one payment opens one prompt, live [PRM-645] [skip ci]
- `dd3d696` (status) Korean course page live [PRM-646] [skip ci]
- `3d564af` (status) refunds section live [PRM-647] [skip ci]
- `14bd388` (status) Korean publish buttons live [PRM-648] [skip ci]
- `c648ed5` (status) Korean Course button live [PRM-649] [skip ci]
- `9477c9b` (status) admin preview live [PRM-650] [skip ci]
- `63be55f` (status) technical SEO pushed, not deployed yet [PRM-651] [skip ci]
- `0e7c46a` (status) technical SEO live [PRM-651] [skip ci]
- `0591f3e` (status) prompt code product list live [PRM-652] [skip ci]
- `fd567c3` (status) Vietnamese SEO keywords live [PRM-653] [skip ci]

Chi tiết từ body commit `0046337`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `d1c7b52`:

- The root and /super-prompt-admin are placeholders; SSO for the new admin page is not decided yet.
- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `ee810c7`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `ba9506d`:

- Plans come from Polar products with metadata app=super-prompt and rental_hours. Paid text is only
- read from D1 while the browser's rental is live. No plans or prompts are published yet.
- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `f478132`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `40a315d`:

- Source text never leaves the owner's machine: the sync script masks it in memory and writes only
- sanitized rows. Everything waits for review by default, and D1 rejects unreviewed risky rows.
- The admin API reuses the existing admin session; /super-prompt-admin still has no sign-in of its own.
- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `4d1100e`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `7be3c4b`:

- The server verifies a fresh Google ID token, checks the Super Prompt admin list in D1, then issues
- sp_admin_session (Path=/super-prompt-admin, 12 hours). /admin-only sessions no longer open this page.
- The admin API moved to /super-prompt-admin/api so the path-scoped cookie reaches it.
- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `32fb972`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `70790f9`:

- Cloudflare serves these files with max-age=14400, so browsers paired the new login.js with an old
- common.js that had no sign-in labels, and the script stopped with a TypeError.
- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `e972f19`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `8395711`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `a3c9030`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `05970ec`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `dbfb284`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `dbbefa7`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `c762603`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `347476e`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `96e01b8`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `4b8a923`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `99f538c`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `1525aa2`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `2c29041`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `32545d5`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `32dc136`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `285b06c`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `ad6cccb`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `4436c96`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `d4816ab`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `515b2e5`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `fef6bf3`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `78560e3`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `1f982bc`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `f8433a2`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `c9ca669`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `18a8cbb`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `6f62c49`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `0da4697`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `a331d5c`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `610e6a4`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `f1e8839`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `d8b1299`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `6216540`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `9122610`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `dd3d696`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `9a1ba9b`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `3d564af`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `4a94f3e`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `14bd388`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `1366367`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `c648ed5`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `ff509c9`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `9477c9b`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `04b103f`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `63be55f`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `607fc10`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `0e7c46a`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `0591f3e`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `e6439de`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `fd567c3`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

Chi tiết từ body commit `663bfe3`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

### File thay đổi

Phiên có 94 file thay đổi (> 60) — tổng hợp theo thư mục gốc; danh sách đầy đủ nằm trong từng commit.

| Thư mục | Số file | + | − | Binary |
|---|---:|---:|---:|---:|
| `site` | 37 | 3763 | 18 | 2 |
| `migrations` | 17 | 406 | 0 |  |
| `worker` | 17 | 3598 | 28 |  |
| `tests` | 9 | 2471 | 4 |  |
| `(gốc repo)` | 5 | 15636 | 4 |  |
| `src` | 4 | 213 | 3 |  |
| `gas` | 2 | 152 | 0 |  |
| `scripts` | 2 | 152 | 1 |  |
| `content` | 1 | 31 | 0 |  |

## [v2026.12.25.4+542.039ccdc] — 2 commits lên production
<!-- deploy-entry sha=039ccdcfcb4b0332bf2e5772e45bdc8bca91f22a version=v2026.12.25.4+542.039ccdc run=51640466951 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-25 01:06:54 GMT+7 (2026-12-24T18:06:54.389Z)
- **Commit deploy:** `039ccdcfcb4b0332bf2e5772e45bdc8bca91f22a` (ordinal 542)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/51640466951 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 7 file thay đổi · +824 / −17 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `039ccdc` (gateway) sign-out button, forced SSO on /admin-only, 404 for unknown URLs [PRM-613]

**docs**

- `0e828db` (changelog) record successful Cloudflare deploy 5d32eb6 [PRM-610] [skip ci]

Chi tiết từ body commit `039ccdc`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 35 | 0 |
| M | `coding.md` | 435 | 0 |
| M | `src/lib/changelogData.generated.ts` | 90 | 1 |
| M | `tests/adminOnly.test.mjs` | 114 | 1 |
| M | `worker/adminOnly.ts` | 81 | 0 |
| M | `worker/adminOnlyPages.ts` | 24 | 7 |
| M | `worker/gateway.ts` | 45 | 8 |

## [v2026.12.25.3+540.5d32eb6] — 2 commits lên production
<!-- deploy-entry sha=5d32eb6f7801f85544a99c667fe8f53f3d2a6dce version=v2026.12.25.3+540.5d32eb6 run=51637933373 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-25 00:50:33 GMT+7 (2026-12-24T17:50:33.662Z)
- **Commit deploy:** `5d32eb6f7801f85544a99c667fe8f53f3d2a6dce` (ordinal 540)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/51637933373 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +163 / −3 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**fix**

- `5d32eb6` (gateway) collapse repeated or punctuated /admin-only links [PRM-610]

**docs**

- `f24f978` (changelog) record successful Cloudflare deploy 0b27c11 [PRM-610] [skip ci]

Chi tiết từ body commit `5d32eb6`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 36 | 0 |
| M | `src/lib/changelogData.generated.ts` | 96 | 1 |
| M | `tests/adminOnly.test.mjs` | 9 | 1 |
| M | `worker/adminOnly.ts` | 13 | 0 |
| M | `worker/gateway.ts` | 9 | 1 |

## [v2026.12.25.2+538.0b27c11] — 2 commits lên production
<!-- deploy-entry sha=0b27c11b6b9f760e1ee5996d375479fc91d989ce version=v2026.12.25.2+538.0b27c11 run=51637070874 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-25 00:45:00 GMT+7 (2026-12-24T17:45:00.290Z)
- **Commit deploy:** `0b27c11b6b9f760e1ee5996d375479fc91d989ce` (ordinal 538)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/51637070874 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +253 / −2 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**fix**

- `0b27c11` (build) keep PinNote out of the site root when CI sets VITE_BASE=/ [PRM-610]

**docs**

- `de66a59` (changelog) record successful Cloudflare deploy e4ec74d [PRM-610] [skip ci]

Chi tiết từ body commit `0b27c11`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 47 | 0 |
| M | `scripts/build-cloudflare-pages.mjs` | 7 | 1 |
| M | `src/lib/changelogData.generated.ts` | 162 | 1 |
| A | `subdomain-gate/index.js` | 22 | 0 |
| A | `subdomain-gate/wrangler.jsonc` | 8 | 0 |
| M | `tests/adminOnly.test.mjs` | 7 | 0 |

## [v2026.12.25.1+536.e4ec74d] — 2 commits lên production
<!-- deploy-entry sha=e4ec74dfc89aa4d29cdb2ad4a057df8d99abdc8b version=v2026.12.25.1+536.e4ec74d run=51636784601 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-25 00:43:07 GMT+7 (2026-12-24T17:43:07.272Z)
- **Commit deploy:** `e4ec74dfc89aa4d29cdb2ad4a057df8d99abdc8b` (ordinal 536)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/51636784601 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 17 file thay đổi · +1410 / −70 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `e4ec74d` (gateway) move legacy projects under /admin-only, serve new site at root [PRM-610]

**docs**

- `44d4416` (changelog) record successful Cloudflare deploy 4b0a17d [PRM-366] [skip ci]

Chi tiết từ body commit `e4ec74d`:

- Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `architecture.md` | 4 | 3 |
| M | `changelog.md` | 31 | 0 |
| M | `coding.md` | 780 | 0 |
| M | `package.json` | 2 | 1 |
| M | `scripts/build-cloudflare-pages.mjs` | 34 | 23 |
| A | `site/404.html` | 17 | 0 |
| A | `site/_headers` | 14 | 0 |
| A | `site/index.html` | 18 | 0 |
| A | `site/robots.txt` | 4 | 0 |
| A | `site/sitemap.xml` | 4 | 0 |
| A | `site/sw.js` | 11 | 0 |
| M | `src/lib/changelogData.generated.ts` | 90 | 1 |
| A | `tests/adminOnly.test.mjs` | 48 | 0 |
| A | `worker/adminOnly.ts` | 86 | 0 |
| A | `worker/adminOnlyPages.ts` | 86 | 0 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/gateway.ts` | 177 | 38 |

## [v2026.12.17.5+534.4b0a17d] — 2 commits lên production
<!-- deploy-entry sha=4b0a17d7a3028c800c3665a797e5406191a69279 version=v2026.12.17.5+534.4b0a17d run=49996929261 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-17 14:01:57 GMT+7 (2026-12-17T07:01:57.295Z)
- **Commit deploy:** `4b0a17d7a3028c800c3665a797e5406191a69279` (ordinal 534)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/49996929261 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +238 / −7 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `4b0a17d` (license) 6-month VKey trial (17/12/2026 → 17/06/2027) with calendar-month math [PRM-366]

**docs**

- `e03003c` (changelog) record successful Cloudflare deploy 6857cfe [PRM-365] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 36 | 0 |
| A | `migrations/0018_vkey_trial_six_months.sql` | 10 | 0 |
| M | `src/lib/changelogData.generated.ts` | 121 | 1 |
| M | `tests/vkeyLicense.test.mjs` | 55 | 1 |
| M | `worker/vkeyLicense.ts` | 16 | 5 |

## [v2026.12.17.4+532.6857cfe] — 3 commits lên production
<!-- deploy-entry sha=6857cfe31153cfcd122a60bc5d9adc12fd485f06 version=v2026.12.17.4+532.6857cfe run=49990326498 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-17 13:15:36 GMT+7 (2026-12-17T06:15:36.380Z)
- **Commit deploy:** `6857cfe31153cfcd122a60bc5d9adc12fd485f06` (ordinal 532)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/49990326498 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 9 file thay đổi · +579 / −9 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**fix**

- `6857cfe` (worker) enforce 1 VKey license key = 1 device binding [PRM-365]

**docs**

- `efcc6bd` (changelog) record successful Cloudflare deploy 99fe8f5 [PRM-361] [skip ci]
- `e1e22a3` (status) VKey download analytics + admin /cta [PRM-361] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `architecture.md` | 5 | 3 |
| M | `changelog.md` | 36 | 0 |
| A | `migrations/0017_vkey_license_key_binding.sql` | 43 | 0 |
| M | `package.json` | 2 | 1 |
| M | `src/lib/changelogData.generated.ts` | 121 | 1 |
| M | `status.md` | 1 | 0 |
| A | `tests/vkeyLicense.test.mjs` | 313 | 0 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/vkeyLicense.ts` | 54 | 0 |

## [v2026.12.17.3+529.99fe8f5] — 3 commits lên production
<!-- deploy-entry sha=99fe8f57d1d756a0741a8281cbfe003b9636e145 version=v2026.12.17.3+529.99fe8f5 run=49970352498 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-17 10:46:57 GMT+7 (2026-12-17T03:46:57.556Z)
- **Commit deploy:** `99fe8f57d1d756a0741a8281cbfe003b9636e145` (ordinal 529)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/49970352498 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 9 file thay đổi · +426 / −9 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `99fe8f5` (worker) VKey download report endpoint + CORS for admin /cta [PRM-361]

**docs**

- `24d4ea0` (changelog) record successful Cloudflare deploy 9391f3d [PRM-359] [skip ci]
- `fc11a2e` (status) VKey licensing shipped [PRM-359] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `architecture.md` | 6 | 3 |
| M | `changelog.md` | 29 | 0 |
| M | `coding.md` | 121 | 0 |
| M | `src/lib/changelogData.generated.ts` | 78 | 1 |
| M | `status.md` | 1 | 0 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/index.ts` | 12 | 1 |
| A | `worker/vkeyReport.ts` | 171 | 0 |
| A | `worker/vkeyReportTypes.ts` | 4 | 0 |

## [v2026.12.17.2+526.9391f3d] — 2 commits lên production
<!-- deploy-entry sha=9391f3d3f4428344d71f46ff96e3b2db971eaae2 version=v2026.12.17.2+526.9391f3d run=49961078417 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-17 09:39:40 GMT+7 (2026-12-17T02:39:40.067Z)
- **Commit deploy:** `9391f3d3f4428344d71f46ff96e3b2db971eaae2` (ordinal 526)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/49961078417 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +159 / −6 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**fix**

- `9391f3d` (worker) validate VKey license via Polar customer-portal endpoint [PRM-359]

**docs**

- `853aebd` (changelog) record successful Cloudflare deploy 5ca0984 [PRM-359] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 35 | 0 |
| M | `src/lib/changelogData.generated.ts` | 114 | 1 |
| M | `worker/vkeyLicense.ts` | 10 | 5 |

## [v2026.12.17.1+524.5ca0984] — 2 commits lên production
<!-- deploy-entry sha=5ca098481d5323b233899a103fd6e97489840aa3 version=v2026.12.17.1+524.5ca0984 run=49959389608 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-17 09:27:48 GMT+7 (2026-12-17T02:27:48.310Z)
- **Commit deploy:** `5ca098481d5323b233899a103fd6e97489840aa3` (ordinal 524)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/49959389608 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 9 file thay đổi · +744 / −9 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `5ca0984` (worker) VKey Ed25519 licensing endpoint + 14-day trial (D1) [PRM-359]

**docs**

- `4844d69` (changelog) record successful Cloudflare deploy 3d14595 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `architecture.md` | 7 | 4 |
| M | `changelog.md` | 69 | 0 |
| M | `coding.md` | 146 | 0 |
| A | `migrations/0016_vkey_licensing.sql` | 26 | 0 |
| M | `src/lib/changelogData.generated.ts` | 167 | 1 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/index.ts` | 8 | 0 |
| A | `worker/vkeyLicense.ts` | 313 | 0 |
| M | `wrangler.jsonc` | 4 | 0 |

## [v2026.12.14.2+522.3d14595] — 6 commits lên production
<!-- deploy-entry sha=3d14595a4ab6db10dd0066b31d8116481a65d87e version=v2026.12.14.2+522.3d14595 run=49215739188 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-14 11:56:41 GMT+7 (2026-12-14T04:56:41.146Z)
- **Commit deploy:** `3d14595a4ab6db10dd0066b31d8116481a65d87e` (ordinal 522)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/49215739188 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 6 commit · 12 file thay đổi · +798 / −15 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab, Claude

### Commit trong phiên

**feat**

- `4607f16` (gateway) 301 mọi subdomain shday.app về apex, gỡ literal aiblog cũ
- `95f9ef5` (auth) thu gọn khối Demographics sau khi lưu đủ 3 trường, nút Edit
- `3d14595` (auth) đổi Firebase ID token lấy phiên stillhere sau đăng nhập PinNote

**fix**

- `f17f4cb` (gateway) trả /orangev2/api và /api/auth (cookie ShDay) cho stillhere, hot-fix SSO Orange

**docs**

- `096544a` (changelog) record successful Cloudflare deploy 912b75e [PRM-255] [skip ci]
- `6744e2e` (status) PRM-255 gateway live, chờ tắt rule Cloudflare [PRM-255] [skip ci]

Chi tiết từ body commit `6744e2e`:

- Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `f17f4cb`:

- Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
- Claude-Session: https://claude.ai/code/session_0182hL5KkJFsR9PJjTdAb38e

Chi tiết từ body commit `4607f16`:

- Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
- Claude-Session: https://claude.ai/code/session_0182hL5KkJFsR9PJjTdAb38e

Chi tiết từ body commit `95f9ef5`:

- Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
- Claude-Session: https://claude.ai/code/session_0182hL5KkJFsR9PJjTdAb38e

Chi tiết từ body commit `3d14595`:

- Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
- Claude-Session: https://claude.ai/code/session_0182hL5KkJFsR9PJjTdAb38e

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `aiblog/README.md` | 3 | 3 |
| M | `aiblog/lib/config.mjs` | 1 | 1 |
| M | `aiblog/worker.mjs` | 3 | 3 |
| M | `aiblog/wrangler.jsonc` | 3 | 3 |
| M | `changelog.md` | 45 | 0 |
| M | `coding.md` | 442 | 0 |
| A | `content/internal-techblog/0087-marketplace-gateway-prm255.md` | 33 | 0 |
| M | `src/components/AuthView.tsx` | 42 | 3 |
| M | `src/lib/changelogData.generated.ts` | 139 | 1 |
| M | `src/lib/googleAuth.ts` | 43 | 0 |
| M | `status.md` | 1 | 0 |
| M | `worker/gateway.ts` | 43 | 1 |

## [v2026.12.14.1+516.912b75e] — 3 commits lên production
<!-- deploy-entry sha=912b75ec400a00484ed9c2ebbf793822b320b970 version=v2026.12.14.1+516.912b75e run=49171919154 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-14 05:22:18 GMT+7 (2026-12-13T22:22:18.103Z)
- **Commit deploy:** `912b75ec400a00484ed9c2ebbf793822b320b970` (ordinal 516)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/49171919154 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 12 file thay đổi · +549 / −22 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `912b75e` (gateway) root shday.app là Marketplace, /inner-peace của ShDay [PRM-255]

**docs**

- `0ffe8d2` (changelog) record successful Cloudflare deploy b6b3027 [PRM-254] [skip ci]
- `f789d7a` (status) PRM-254 live + techblog 0086 [PRM-254] [skip ci]

Chi tiết từ body commit `912b75e`:

- PinNote giữ các trang và API của mình; đường dẫn khác chuyển sang Worker
- stillhere qua service binding SHDAY. Bỏ redirect / -> /pinnote.
- Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `architecture.md` | 3 | 6 |
| M | `changelog.md` | 43 | 0 |
| M | `coding.md` | 191 | 0 |
| A | `content/internal-techblog/0086-blog-little-snitch-mat-mang-prm254.md` | 50 | 0 |
| M | `public/_redirects` | 2 | 6 |
| M | `scripts/build-cloudflare-pages.mjs` | 23 | 5 |
| M | `src/App.tsx` | 5 | 0 |
| M | `src/lib/changelogData.generated.ts` | 139 | 1 |
| M | `status.md` | 1 | 0 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| A | `worker/gateway.ts` | 86 | 0 |
| M | `wrangler.jsonc` | 2 | 0 |

## [v2026.12.13.6+513.b6b3027] — 3 commits lên production
<!-- deploy-entry sha=b6b3027cbd4e1a0b0442f071215196018e179423 version=v2026.12.13.6+513.b6b3027 run=49097140508 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-13 17:15:30 GMT+7 (2026-12-13T10:15:30.081Z)
- **Commit deploy:** `b6b3027cbd4e1a0b0442f071215196018e179423` (ordinal 513)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/49097140508 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 12 file thay đổi · +659 / −1 dòng · 1 binary
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `b6b3027` (blog) publish Little Snitch network-loss lesson post (VI+EN) [PRM-254]

**docs**

- `91e1760` (changelog) record successful Cloudflare deploy 55f203c [PRM-253] [skip ci]
- `5db82c9` (status) PRM-253 live + techblog 0085 [PRM-253] [skip ci]

Chi tiết từ body commit `5db82c9`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 76 | 0 |
| M | `coding.md` | 110 | 0 |
| A | `content/internal-techblog/0085-branding-monetization-blueprint-prm253.md` | 77 | 0 |
| A | `public/og/go-little-snitch-sai-cach-mat-mat-wi-fi.png` | binary | binary |
| M | `public/sitemap.xml` | 6 | 0 |
| M | `scripts/og-routes.json` | 10 | 0 |
| M | `src/assets/og-manifest.ts` | 1 | 0 |
| A | `src/content/blog-go-little-snitch-sai-cach-mat-mat-wi-fi.en.md` | 99 | 0 |
| A | `src/content/blog-go-little-snitch-sai-cach-mat-mat-wi-fi.md` | 99 | 0 |
| M | `src/lib/adminStore.ts` | 21 | 0 |
| M | `src/lib/changelogData.generated.ts` | 159 | 1 |
| M | `status.md` | 1 | 0 |

## [v2026.12.13.5+510.55f203c] — 5 commits lên production
<!-- deploy-entry sha=55f203c348ca58c85e56626582fd5df83dd41063 version=v2026.12.13.5+510.55f203c run=49027779774 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-13 04:21:43 GMT+7 (2026-12-12T21:21:43.705Z)
- **Commit deploy:** `55f203c348ca58c85e56626582fd5df83dd41063` (ordinal 510)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/49027779774 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 5 commit · 13 file thay đổi · +1345 / −3 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `55f203c` (branding) Monetization Blueprint sub-section on /branding-identity (#monetization-blueprint) [PRM-253]

**docs**

- `fa4f7d6` (changelog) record successful Cloudflare deploy 46db7ac [PRM-251] [skip ci]
- `4d04960` (status) PRM-249/250/251 live + techblog 0082–0084, fix webhook curl for Apps Script redirect [PRM-249] [PRM-250] [PRM-251] [skip ci]
- `237cc64` (money) rebuild money.md — PinNote monetization architecture from live code [PRM-252] [skip ci]
- `5d51dbf` (status) PRM-252 money.md rebuilt [PRM-252] [skip ci]

Chi tiết từ body commit `4d04960`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `237cc64`:

- The original money.md was never committed and was lost on 2026-12-12
- (between 14:03 and 21:29 +07); no copy survived (Spotlight, Trash, git
- objects, Time Machine). This is a reconstruction grounded in origin/main:
- pricing catalog, Polar checkout/webhook/entitlement, VietQR flag, Student
- verification, Retention trial, ad slots, funnel telemetry, revenue
- reconciliation, D1 tables, open risks. Env var names only, no secrets.
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `5d51dbf`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `55f203c`:

- Public, condensed edition of money.md rendered inside /branding-identity:
- - KPI strip computed from PRICING_TIERS (paid plans, yearly saving,
- academic price, Lifetime break-even).
- - Value ladder: first-12-months cost bars read live from the catalog.
- - Free / Pro / Lifetime boundary matrix.
- - ASCII wireframes: Polar payment flow with signed webhook; phone screen
- with the single 320x50 sponsored slot.
- - Server-side Pro resolution order, play-to-earn retention tiers
- (FALLBACK_RETENTION_TIERS), measured conversion funnel, 5 invariants.
- - "See pricing" opens /pricing via navigateToTab('pro').
- No env vars, D1 tables, admin routes or internal risks are exposed.
- Flat 0px, 1px hairlines, fixed heights (CLS = 0), one locale at a time.
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.agents/skills/project-workflow-sync/SKILL.md` | 4 | 1 |
| M | `AGENTS.md` | 8 | 1 |
| M | `changelog.md` | 113 | 0 |
| M | `coding.md` | 77 | 0 |
| A | `content/internal-techblog/0082-pet-club-guest-limit-prm249.md` | 66 | 0 |
| A | `content/internal-techblog/0083-shell-header-footer-breadcrumb-prm250.md` | 75 | 0 |
| A | `content/internal-techblog/0084-pinnote-hub-flicker-hotfix-prm251.md` | 51 | 0 |
| A | `money.md` | 172 | 0 |
| M | `src/App.tsx` | 1 | 0 |
| M | `src/components/BrandIdentityView.tsx` | 7 | 0 |
| A | `src/components/MonetizationBlueprintSection.tsx` | 561 | 0 |
| M | `src/lib/changelogData.generated.ts` | 206 | 1 |
| M | `status.md` | 4 | 0 |

## [v2026.12.13.4+505.46db7ac] — 6 commits lên production
<!-- deploy-entry sha=46db7aca7cf5609e5ec6883f349e6d9fca5a1ae7 version=v2026.12.13.4+505.46db7ac run=49024497140 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-13 03:49:14 GMT+7 (2026-12-12T20:49:14.922Z)
- **Commit deploy:** `46db7aca7cf5609e5ec6883f349e6d9fca5a1ae7` (ordinal 505)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/49024497140 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 6 commit · 19 file thay đổi · +1964 / −98 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `95eda00` (pet-club) guest limits — 3 shared cuddles, sign-in offer, camp pet locked to default [PRM-249]

**fix**

- `8519c2d` (shell) header/footer/bottom nav on every route + breadcrumb always matches the current route [PRM-250]
- `46db7ac` (pinnote) /pinnote never falls back to the Hub landing — Notes renders without a reload [PRM-251]

**docs**

- `be995f8` (changelog) record successful Cloudflare deploy c23a806 [PRM-248] [skip ci]
- `e870c6a` (techblog) publish 0081 admin academic test window [PRM-248] [skip ci]
- `fcb2beb` (agents) /tmp worktree flow, PRM status sync + status.md, shared .agents/skills, ship-when-green rule

Chi tiết từ body commit `e870c6a`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `fcb2beb`:

- - AGENTS.md: one /tmp/pinnote-wt-<slug> worktree per task, removed right
- after push; end-of-task PRM webhook status (token via stdin, env only) +
- status.md log row; shared skills index; admin order 2026-12-13 — tests
- green = push live without asking (self-assign PRM ids).
- - status.md: execution status report 2026-12-08 → 12-13 generated from git /
- gh evidence, with the newest-first STATUS-LOG block.
- - .agents/skills: design-system-guard, smart-coding, auto-fix-debug,
- project-workflow-sync; .claude/skills symlinks for Claude Code discovery.
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `95eda00`:

- - Guests (no Google session) get 3 cuddles shared by the stage tap and the
- "pet" care button; the 4th attempt opens an in-stage sign-in offer.
- - Guests cannot use "Bring to camp": the card swaps to "Sign in to choose"
- and the stage always shows the default starter (labubu-macaron).
- - Counter persists in localStorage (pinnote_pet_club_guest_cuddles_v1) and
- falls back to the in-memory count when storage is unavailable.
- - Chip + offer are absolutely positioned inside the fixed 232px stage (CLS 0);
- all new strings VI-first with EN pairs via t().
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `8519c2d`:

- - "Home" (PN monogram, breadcrumb root) and unknown paths now resolve to the
- PinNote workspace (/pinnote). The retired 'home' landing tab had no URL of
- its own since `/` 301s to /pinnote: it rendered without the shell header and
- breadcrumb while the address bar already said /pinnote.
- - URL sync canonicalises `/` and unknown paths to /pinnote only when the view
- is the workspace, so URL, view and breadcrumb always agree.
- - Bottom nav keeps the same 5 cells (Notes · Game · Focus · Backup · Pro) on
- every route; /word-break no longer swaps to game-only cells.
- - Mini-game mode follows the URL on browser Back (/word-break/labubu →
- /word-break no longer leaves Animal Rescue on screen/breadcrumb).
- - Breadcrumb labels match the footer/bottom nav names (Tính năng, Tiện ích
- Chrome, Nhật ký kỹ thuật, API lập trình viên, Nhật ký cập nhật, Trò chơi,
- Giải cứu thú); Back (<) targets the nearest clickable ancestor; blog posts
- without a loaded title show a humanised slug.
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `46db7ac`:

- Root cause: the breadcrumb Back (<) button, the "Trang chủ" root and the PN
- monogram called navigateToTab('home'). That pushed `/`, rendered the Hub
- (HomeLandingView, "Ba cách dùng PinNote ngay hôm nay"), and the URL-sync
- effect then rewrote `/` to /pinnote while activeTab stayed 'home' — so the
- address bar said /pinnote but the Hub was on screen until a hard reload
- (reload parses /pinnote → notes). Service worker is not involved
- (network-first HTML, hashed assets).
- - 'home' is mapped to the workspace (previous commit); this commit removes the
- Hub render branch so the shell is the only top-level view (HomeLandingView
- file kept, no longer bundled).
- - Safety net effect snaps any stray activeTab 'home' back to /pinnote notes.
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| A | `.agents/skills/auto-fix-debug/SKILL.md` | 65 | 0 |
| A | `.agents/skills/design-system-guard/SKILL.md` | 81 | 0 |
| A | `.agents/skills/project-workflow-sync/SKILL.md` | 96 | 0 |
| A | `.agents/skills/smart-coding/SKILL.md` | 63 | 0 |
| A | `.claude/skills/auto-fix-debug` | 1 | 0 |
| A | `.claude/skills/design-system-guard` | 1 | 0 |
| A | `.claude/skills/project-workflow-sync` | 1 | 0 |
| A | `.claude/skills/smart-coding` | 1 | 0 |
| M | `AGENTS.md` | 186 | 0 |
| M | `changelog.md` | 49 | 0 |
| M | `coding.md` | 685 | 0 |
| A | `content/internal-techblog/0081-admin-academic-test-window-prm248.md` | 41 | 0 |
| M | `src/App.tsx` | 40 | 65 |
| M | `src/components/PetClubView.tsx` | 147 | 12 |
| M | `src/components/SmartBreadcrumb.tsx` | 28 | 17 |
| M | `src/lib/changelogData.generated.ts` | 109 | 1 |
| M | `src/lib/petClub/storage.ts` | 35 | 0 |
| M | `src/lib/seoEngine.ts` | 7 | 3 |
| A | `status.md` | 328 | 0 |

## [v2026.12.13.3+499.c23a806] — 3 commits lên production
<!-- deploy-entry sha=c23a8063f9057d7671416f1a8633286cb0a78934 version=v2026.12.13.3+499.c23a806 run=49012852931 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-13 01:55:14 GMT+7 (2026-12-12T18:55:14.357Z)
- **Commit deploy:** `c23a8063f9057d7671416f1a8633286cb0a78934` (ordinal 499)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/49012852931 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 7 file thay đổi · +612 / −19 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `c23a806` (checkout) one-shot 30-min admin test window for academic verification [PRM-248]

**docs**

- `af304ff` (changelog) record successful Cloudflare deploy 4bcbff7 [PRM-247] [skip ci]
- `9480278` (techblog) publish 0080 student academic verification [PRM-247] [skip ci]

Chi tiết từ body commit `9480278`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `c23a806`:

- - POST /api/v1/academic/verify {"test":true} from a verified Google admin
- opens a single method=admin_test window (30 min); the D1 row keeps the
- marker so it can never reopen, then normal domain rules apply
- - Webhook honors admin_test bindings only inside the window
- - /checkout?plan=student&academic_test=1 (admin only) skips the local
- pre-check and shows the expiry on the verified card
- - No email hard-coded; non-admins sending test:true are ignored
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 51 | 0 |
| M | `coding.md` | 268 | 0 |
| A | `content/internal-techblog/0080-student-academic-verification-prm247.md` | 66 | 0 |
| M | `src/components/CheckoutView.tsx` | 28 | 5 |
| M | `src/lib/academicClient.ts` | 13 | 5 |
| M | `src/lib/changelogData.generated.ts` | 126 | 1 |
| M | `worker/index.ts` | 60 | 8 |

## [v2026.12.13.2+496.4bcbff7] — 2 commits lên production
<!-- deploy-entry sha=4bcbff7eba580966c487010a0f422dc5567fcbb8 version=v2026.12.13.2+496.4bcbff7 run=49011634586 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-13 01:43:17 GMT+7 (2026-12-12T18:43:17.542Z)
- **Commit deploy:** `4bcbff7eba580966c487010a0f422dc5567fcbb8` (ordinal 496)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/49011634586 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 11 file thay đổi · +1534 / −47 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `4bcbff7` (checkout) academic email verification for Student plan, bound to Google account [PRM-247]

**docs**

- `42b8768` (changelog) record successful Cloudflare deploy 44248ac [PRM-244] [skip ci]

Chi tiết từ body commit `4bcbff7`:

- - POST /api/v1/academic/verify + D1 academic_verifications (migration 0015):
- Google SSO provider + Google-verified email + strict .edu/.edu.vn domain
- (lookalike, homoglyph, trailing-dot, double-@ rejected); one academic
- email binds to exactly one Google account (partial unique index, race-safe)
- - Student Polar checkout uses the same server gate (metadata academic_domain)
- - Polar webhook grants a Student order only with a verified binding, else
- ledger failed + :academic_hold (surfaces in /admin/revenue)
- - Hide the Student static Polar link from /api/v1/payments/polar/status
- - /checkout?plan=student: fixed-height verification card + per-reason
- rejection copy (VI/EN), pay button locked until verified
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `architecture.md` | 5 | 3 |
| M | `changelog.md` | 47 | 0 |
| M | `coding.md` | 792 | 0 |
| A | `migrations/0015_academic_verifications.sql` | 21 | 0 |
| M | `src/components/CheckoutView.tsx` | 132 | 22 |
| A | `src/lib/academicClient.ts` | 50 | 0 |
| A | `src/lib/academicEligibility.ts` | 139 | 0 |
| M | `src/lib/changelogData.generated.ts` | 186 | 1 |
| M | `src/lib/vietQR.ts` | 6 | 6 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/index.ts` | 152 | 11 |

## [v2026.12.13.1+494.44248ac] — 2 commits lên production
<!-- deploy-entry sha=44248ac7444718a5727bb806b87c5a983507cd30 version=v2026.12.13.1+494.44248ac run=49010965769 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-13 01:36:48 GMT+7 (2026-12-12T18:36:48.342Z)
- **Commit deploy:** `44248ac7444718a5727bb806b87c5a983507cd30` (ordinal 494)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/49010965769 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 21 file thay đổi · +269 / −186 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `44248ac` (ui) VI-first UI, root /pinnote canonicalization, no smart-jump, FinPocket 3-row ledger [PRM-244][PRM-245][PRM-246]

**docs**

- `999eb29` (changelog) record successful Cloudflare deploy 4333c83 [PRM-243] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 6 | 0 |
| M | `architecture.md` | 4 | 3 |
| M | `changelog.md` | 34 | 0 |
| A | `content/internal-techblog/0071-three-hotfixes-vi-root-jump-ledger.md` | 53 | 0 |
| M | `public/_redirects` | 2 | 0 |
| M | `src/App.tsx` | 25 | 39 |
| M | `src/components/BlogView.tsx` | 1 | 1 |
| M | `src/components/BrandIdentityView.tsx` | 2 | 10 |
| M | `src/components/BrandScreenPreviews.tsx` | 1 | 1 |
| M | `src/components/FinPocketView.tsx` | 17 | 1 |
| M | `src/components/LabubuPetCuddle.tsx` | 2 | 2 |
| M | `src/components/MarkdownSlashEditor.tsx` | 1 | 1 |
| M | `src/components/NetLogV2View.tsx` | 1 | 1 |
| M | `src/components/NotePrintModal.tsx` | 1 | 1 |
| M | `src/components/PricingLivePreview.tsx` | 1 | 1 |
| M | `src/components/ReceiptModal.tsx` | 1 | 1 |
| M | `src/lib/changelogData.generated.ts` | 94 | 1 |
| M | `src/lib/d1I18n.ts` | 1 | 1 |
| M | `src/lib/seoEngine.ts` | 5 | 3 |
| M | `src/lib/smartJump.ts` | 13 | 115 |
| M | `worker/architecture.generated.ts` | 4 | 4 |

## [v2026.12.12.72+492.4333c83] — 3 commits lên production
<!-- deploy-entry sha=4333c838ed77c27df862f92eed57cf9dbdf826f4 version=v2026.12.12.72+492.4333c83 run=48989782412 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 22:11:03 GMT+7 (2026-12-12T15:11:03.105Z)
- **Commit deploy:** `4333c838ed77c27df862f92eed57cf9dbdf826f4` (ordinal 492)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48989782412 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 7 file thay đổi · +437 / −66 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**refactor**

- `4333c83` (game) fit word-break board, rack and action row in one viewport [PRM-243]

**docs**

- `dfc7e14` (changelog) record successful Cloudflare deploy c79e7d4 [PRM-242] [skip ci]
- `b575014` (techblog) publish 0079 breadcrumb route labels + admin collapse [PRM-241][PRM-242] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 31 | 0 |
| M | `coding.md` | 208 | 0 |
| A | `content/internal-techblog/0079-breadcrumb-route-labels-admin-collapse-prm241-242.md` | 83 | 0 |
| M | `src/App.tsx` | 0 | 30 |
| M | `src/components/RetentionHud.tsx` | 2 | 2 |
| M | `src/components/WordBreakGame.tsx` | 23 | 33 |
| M | `src/lib/changelogData.generated.ts` | 90 | 1 |

## [v2026.12.12.71+489.c79e7d4] — 2 commits lên production
<!-- deploy-entry sha=c79e7d4883400e5323becd7e55eee582ac05a400 version=v2026.12.12.71+489.c79e7d4 run=48989103578 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 22:04:17 GMT+7 (2026-12-12T15:04:17.681Z)
- **Commit deploy:** `c79e7d4883400e5323becd7e55eee582ac05a400` (ordinal 489)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48989103578 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +509 / −37 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `c79e7d4` (admin) collapse architecture ASCII by default and per-post SEO details behind fixed toggles [PRM-242]

**docs**

- `8054e83` (changelog) record successful Cloudflare deploy eb2d6ba [PRM-241] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 264 | 0 |
| M | `src/components/ArchitectureSitemapView.tsx` | 38 | 8 |
| M | `src/components/admin/AdminSeoInsightsTab.tsx` | 78 | 28 |
| M | `src/lib/changelogData.generated.ts` | 97 | 1 |

## [v2026.12.12.70+487.eb2d6ba] — 3 commits lên production
<!-- deploy-entry sha=eb2d6ba46b30c5d29ac90f392aef4c1513766c05 version=v2026.12.12.70+487.eb2d6ba run=48988192500 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 21:55:30 GMT+7 (2026-12-12T14:55:30.695Z)
- **Commit deploy:** `eb2d6ba46b30c5d29ac90f392aef4c1513766c05` (ordinal 487)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48988192500 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 5 file thay đổi · +220 / −3 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**fix**

- `eb2d6ba` (ui) breadcrumb labels FinPocket/HSBC/Checkout and derives unknown routes from pathname [PRM-241]

**docs**

- `035e928` (changelog) record successful Cloudflare deploy ff37fdd [PRM-240] [skip ci]
- `a4855d5` (techblog) publish 0078 finpocket CLS + studio hotfix [PRM-240]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 37 | 0 |
| A | `content/internal-techblog/0078-finpocket-cls-studio-hotfix-prm240.md` | 38 | 0 |
| M | `src/App.tsx` | 1 | 0 |
| M | `src/components/SmartBreadcrumb.tsx` | 41 | 2 |
| M | `src/lib/changelogData.generated.ts` | 103 | 1 |

## [v2026.12.12.69+484.ff37fdd] — 3 commits lên production
<!-- deploy-entry sha=ff37fdd8ac91c205b1f46b13be719524da960371 version=v2026.12.12.69+484.ff37fdd run=48987973539 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 21:53:00 GMT+7 (2026-12-12T14:53:00.274Z)
- **Commit deploy:** `ff37fdd8ac91c205b1f46b13be719524da960371` (ordinal 484)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48987973539 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 6 file thay đổi · +1268 / −216 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**fix**

- `ff37fdd` (admin,finpocket) studio hook-order hotfix + horizontal CLS lock & collapsed secondary blocks [PRM-240]

**docs**

- `d67c768` (changelog) record successful Cloudflare deploy f6f3647 [PRM-239] [skip ci]
- `0c4cadb` (techblog) publish 0077 admin zone category nav [PRM-239] [skip ci]

Chi tiết từ body commit `0c4cadb`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 70 | 0 |
| M | `coding.md` | 717 | 0 |
| A | `content/internal-techblog/0077-admin-zone-category-nav-prm239.md` | 38 | 0 |
| M | `src/components/AdminZoneView.tsx` | 7 | 2 |
| M | `src/components/FinPocketView.tsx` | 275 | 213 |
| M | `src/lib/changelogData.generated.ts` | 161 | 1 |

## [v2026.12.12.68+481.f6f3647] — 5 commits lên production
<!-- deploy-entry sha=f6f36471228db64acda6e93fabb83e548da8b9d7 version=v2026.12.12.68+481.f6f3647 run=48985200762 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 21:24:41 GMT+7 (2026-12-12T14:24:41.253Z)
- **Commit deploy:** `f6f36471228db64acda6e93fabb83e548da8b9d7` (ordinal 481)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48985200762 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 5 commit · 13 file thay đổi · +2128 / −502 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `aa28a81` (payments) temporarily hide QR/VietQR checkout behind QR_PAYMENT_ENABLED flag — Polar only; sync FAQ/blog/press copy [PRM-238]
- `f6f3647` (admin) Admin Zone nav — search on top, Category grid, Category > Sub-category single page, public shortcuts at bottom [PRM-239]

**docs**

- `290bdf4` (changelog) record successful Cloudflare deploy dd2258e [PRM-237] [skip ci]
- `6c26c16` (techblog) publish 0075 pinnote quick capture [PRM-237] [skip ci]
- `0418483` (techblog) publish 0076 hide QR, Polar only [PRM-238] [skip ci]

Chi tiết từ body commit `6c26c16`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `aa28a81`:

- - src/lib/vietQR.ts: QR_PAYMENT_ENABLED = false; QR code paths kept intact.
- - /checkout: Polar default, single 48px Polar channel row (CLS 0), no
- VietQR equivalent line, 100%-promo unlock moved into the Polar panel.
- - /pricing: QR selector/form hidden; FAQ, student, security and
- activation copy now Polar-only.
- - Copy: Polar blog (VI+EN), English-first press release, promo toast.
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `0418483`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `f6f3647`:

- - Data-driven adminCategories (4 categories, 21 sub-views — none removed;
- /admin/* deep-link slugs unchanged).
- - Search in the masthead filters categories + subs + quick actions; results
- in an absolute dropdown (CLS 0), Enter opens first, Esc clears.
- - 64px category tiles, 44px breadcrumb with back button, 44px sub tiles.
- - Public app shortcuts grid moved below the admin work area.
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 125 | 0 |
| M | `coding.md` | 1245 | 0 |
| A | `content/internal-techblog/0075-pinnote-quick-capture-prm237.md` | 44 | 0 |
| A | `content/internal-techblog/0076-hide-qr-polar-only-prm238.md` | 41 | 0 |
| M | `src/App.tsx` | 2 | 2 |
| M | `src/components/AdminZoneView.tsx` | 298 | 459 |
| M | `src/components/CheckoutView.tsx` | 62 | 17 |
| M | `src/components/ProUpgradeView.tsx` | 33 | 17 |
| M | `src/content/blog-dang-ky-polar-sh-o-viet-nam.en.md` | 2 | 2 |
| M | `src/content/blog-dang-ky-polar-sh-o-viet-nam.md` | 2 | 2 |
| M | `src/lib/adminStore.ts` | 1 | 1 |
| M | `src/lib/changelogData.generated.ts` | 263 | 1 |
| M | `src/lib/vietQR.ts` | 10 | 1 |

## [v2026.12.12.67+476.dd2258e] — 9 commits lên production
<!-- deploy-entry sha=dd2258e7981a872fd7cdc12c39a38938ac816a6c version=v2026.12.12.67+476.dd2258e run=48984269488 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 21:15:21 GMT+7 (2026-12-12T14:15:21.264Z)
- **Commit deploy:** `dd2258e7981a872fd7cdc12c39a38938ac816a6c` (ordinal 476)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48984269488 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 9 commit · 25 file thay đổi · +3167 / −1047 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `5de4987` (ui) unified shell — locked header/breadcrumb/bottom bar + shared SiteFooter on every route, /admin grid refactor [PRM-234]
- `c94a55b` (word-break) game-only page — remove Notes workspace, folder controls and Back-to-Note from /word-break [PRM-235]
- `dd2258e` (pinnote) quick-capture workspace — drop PANE 2 + side widgets, single Save bar with Ctrl/Cmd+S and Saved status [PRM-237]

**docs**

- `4ef0c32` (changelog) record successful Cloudflare deploy 530486c [PRM-233] [skip ci]
- `c906475` (techblog) publish 0071 free retention unlocks [PRM-233] [skip ci]
- `83aaf3c` (techblog) publish 0072 unified shell [PRM-234] [skip ci]
- `bd424f0` (techblog) publish 0073 word-break standalone [PRM-235] [skip ci]
- `b062557` (techblog) publish 0074 content sync [PRM-236] [skip ci]

**content**

- `66151f7` sync blog + press release with game-only /word-break and free retention unlocks [PRM-236]

Chi tiết từ body commit `c906475`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `5de4987`:

- - Shared geometry tokens (--shell-max-w/header/subnav/bottom/banner) and
- shell-frame/shell-header/shell-bottom/shell-banner classes locked with height.
- - SiteFooter: one fixed 12-cell grid (2/4/6 cols) for all secondary links,
- rendered on the landing page and the workspace alike; landing header now
- uses the same 52px token and frame width.
- - Removed the /focus-only 44px desktop utility bar and the duplicate header
- Game button; main reserves 100dvh-92px so lazy views never drag the footer.
- - /admin: single-row 52px masthead with a fixed PENDING slot; Quick Edit and
- sub-view tabs are equal-cell grids instead of clipped scroll strips;
- role-pending skeleton mirrors the real frame.
- - Landing: font-swap text slots reserved (CLS 0.0087 -> 0.0003).
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `83aaf3c`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `c94a55b`:

- - /word-break is always the standalone game tab (no more Notes + game in
- Duo Pane 2 on >=600px); Notes Pane 2 drops its Game mode.
- - Game page header: fixed-width 'Word Break' label replaces folder select
- + new-folder button (same 108/182px, CLS = 0).
- - Game page bottom bar: Home / Word Break / Animal Rescue / Pet Club / Pro
- (same 5-col grid, 58px).
- - WordBreakGame: drop Back to Note button and notes-pane copy; retention
- HUD, hint exchange and free animal unlocks unchanged.
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `bd424f0`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `66151f7`:

- - blog app-ghi-chu-cho-iphone-duo (VI+EN): Pane 2 no longer lists a mini-game;
- Word Break lives on its own /word-break page.
- - English-first press release: Word Break = standalone puzzle (play time ->
- hints / free animal unlocks); Pet Club = free fixed play-time milestones,
- no purchases, no random draws.
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `b062557`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `dd2258e`:

- - /pinnote: one 56px bar (folder, fixed-width save status, Save button);
- Ctrl/Cmd+S saves; toast confirms device/cloud save. No layout shift.
- - Removed PANE 2 (folder/focus/tools modes, Workspace Summary, Quick JSON
- Snapshot, Export .txt/.json, Theme Switcher), the duplicate sync bar, the
- PANE 1 strip (Stack/3-Col, export) and the in-notes game suggestion.
- Export/snapshots stay in /backup, themes in /themes, sync in Sync Center.
- - Copy: Pane 1/Pane 2 wording replaced in blog posts (VI+EN), User Guide,
- Guides, landing, discovery, admin flag description and the sample note.
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 33 | 0 |
| M | `coding.md` | 2396 | 0 |
| A | `content/internal-techblog/0071-free-retention-unlocks-prm233.md` | 31 | 0 |
| A | `content/internal-techblog/0072-unified-shell-prm234.md` | 58 | 0 |
| A | `content/internal-techblog/0073-word-break-standalone-prm235.md` | 42 | 0 |
| A | `content/internal-techblog/0074-content-sync-prm236.md` | 35 | 0 |
| M | `src/App.tsx` | 290 | 946 |
| M | `src/components/AdminZoneView.tsx` | 33 | 29 |
| M | `src/components/HomeLandingView.tsx` | 13 | 32 |
| M | `src/components/PublicDiscoveryView.tsx` | 3 | 3 |
| M | `src/components/WordBreakGame.tsx` | 2 | 14 |
| M | `src/components/admin/AdminChangelogTechOps.tsx` | 1 | 1 |
| A | `src/components/layout/SiteFooter.tsx` | 102 | 0 |
| M | `src/content/blog-app-ghi-chu-cho-iphone-duo.en.md` | 2 | 2 |
| M | `src/content/blog-app-ghi-chu-cho-iphone-duo.md` | 2 | 2 |
| M | `src/content/blog-app-thich-hop-voi-iphone-duo.en.md` | 2 | 2 |
| M | `src/content/blog-app-thich-hop-voi-iphone-duo.md` | 2 | 2 |
| M | `src/content/blog-ung-dung-note-cho-duo-iphone.en.md` | 1 | 1 |
| M | `src/content/blog-ung-dung-note-cho-duo-iphone.md` | 1 | 1 |
| M | `src/data/bilingualUserGuides.ts` | 2 | 2 |
| M | `src/data/seoContent.ts` | 4 | 4 |
| M | `src/index.css` | 44 | 0 |
| M | `src/lib/adminStore.ts` | 4 | 4 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `src/lib/storageAdapter.ts` | 1 | 1 |

## [v2026.12.12.66+467.530486c] — 2 commits lên production
<!-- deploy-entry sha=530486cda6f782289529519e8835584dc6489809 version=v2026.12.12.66+467.530486c run=48980354025 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 20:34:01 GMT+7 (2026-12-12T13:34:01.068Z)
- **Commit deploy:** `530486cda6f782289529519e8835584dc6489809` (ordinal 467)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48980354025 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +383 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `e5b76be` (changelog) record successful Cloudflare deploy 2401d50 [PRM-233] [skip ci]

**ci**

- `530486c` (i18n) export GOOGLE_APPLICATION_CREDENTIALS in the same step so the sheet push finds the SA key [PRM-233]

Chi tiết từ body commit `530486c`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.github/workflows/i18n-extract.yml` | 3 | 0 |
| M | `changelog.md` | 85 | 0 |
| M | `src/lib/changelogData.generated.ts` | 295 | 1 |

## [v2026.12.12.65+465.2401d50] — 3 commits lên production
<!-- deploy-entry sha=2401d50a7f8edfb64b609d1d0ec11a45b35d330d version=v2026.12.12.65+465.2401d50 run=48980243596 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 20:32:50 GMT+7 (2026-12-12T13:32:50.819Z)
- **Commit deploy:** `2401d50a7f8edfb64b609d1d0ec11a45b35d330d` (ordinal 465)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48980243596 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 38 file thay đổi · +5603 / −2504 dòng · 1 binary
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `2401d50` (pet-club) remove blind boxes & VIP Care Pass; free retention-milestone unlocks for /word-break/labubu and /pet-club [PRM-233]

**docs**

- `14c011f` (changelog) record successful Cloudflare deploy a2ac66f [PRM-232] [skip ci]
- `667f61b` (techblog) publish 0070 CLS header hotfix [PRM-232] [skip ci]

Chi tiết từ body commit `667f61b`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

Chi tiết từ body commit `2401d50`:

- - /word-break/labubu + /pet-club: every character unlocks for free at a fixed,
- published Word-Break retention milestone (D1 retention_balances.total_seconds,
- read via GET /api/retention/status). No random draws, no paid tiers/odds,
- milestones never deduct time (hint exchange untouched).
- - Remove blind bags, golden windows, mystery shards, pity/streak tickets,
- Pro gift box and tier-based drop rates; deterministic starter pet.
- - Remove Pet Club VIP Care Pass Polar plans (petclub-half-year/full-year) from
- worker, dev server, client config, monetization allowlist, /api/auth/me and
- wrangler vars; webhook ignores retired/unknown products (never revokes Pro).
- - Admin: drop Blind Box tickets/grants, golden-window flag & editor; VietQR
- approvals no longer grant game items.
- - Home/SEO/OG/README/LOCALE copy updated; arch:sync.
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.env.example` | 0 | 2 |
| M | `LOCALE.tsv` | 0 | 8 |
| M | `README.md` | 3 | 3 |
| M | `architecture.md` | 4 | 4 |
| M | `changelog.md` | 36 | 0 |
| M | `coding.md` | 4822 | 0 |
| A | `content/internal-techblog/0070-cls-header-hotfix-prm232.md` | 47 | 0 |
| M | `public/og/pet-club.png` | binary | binary |
| M | `scripts/audit-locale.mjs` | 1 | 1 |
| M | `scripts/generate_og_images.py` | 5 | 5 |
| M | `scripts/og-routes.json` | 3 | 3 |
| M | `server.ts` | 1 | 6 |
| M | `src/App.tsx` | 10 | 64 |
| M | `src/components/AdminZoneView.tsx` | 0 | 3 |
| M | `src/components/HomeLandingView.tsx` | 4 | 4 |
| M | `src/components/LabubuPetCuddle.tsx` | 114 | 387 |
| M | `src/components/PetClubView.tsx` | 154 | 661 |
| M | `src/components/WordBreakGame.tsx` | 2 | 3 |
| M | `src/components/admin/AdminChangelogTechOps.tsx` | 3 | 57 |
| M | `src/components/admin/AdminUsersPayments.tsx` | 1 | 19 |
| A | `src/hooks/useWordBreakRetentionTotal.ts` | 49 | 0 |
| M | `src/lib/adminStore.ts` | 9 | 27 |
| M | `src/lib/authRole.ts` | 0 | 8 |
| M | `src/lib/changelogData.generated.ts` | 96 | 1 |
| M | `src/lib/labubuGame.ts` | 59 | 313 |
| M | `src/lib/monetizationTracking.ts` | 1 | 7 |
| M | `src/lib/petClub/catalog.ts` | 46 | 64 |
| M | `src/lib/petClub/copy.ts` | 0 | 19 |
| M | `src/lib/petClub/engine.ts` | 10 | 235 |
| M | `src/lib/petClub/storage.ts` | 94 | 473 |
| M | `src/lib/polarClient.ts` | 1 | 1 |
| M | `src/lib/polarConfig.ts` | 1 | 7 |
| M | `src/lib/seoEngine.ts` | 4 | 4 |
| M | `src/lib/wordBreakScore.ts` | 2 | 43 |
| M | `src/types/admin.ts` | 0 | 10 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/index.ts` | 17 | 55 |
| M | `wrangler.jsonc` | 0 | 3 |

## [v2026.12.12.64+462.a2ac66f] — 2 commits lên production
<!-- deploy-entry sha=a2ac66fff6ed7cc846b864ecf789a06659d68592 version=v2026.12.12.64+462.a2ac66f run=48977505336 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 20:03:53 GMT+7 (2026-12-12T13:03:53.530Z)
- **Commit deploy:** `a2ac66fff6ed7cc846b864ecf789a06659d68592` (ordinal 462)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48977505336 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +369 / −18 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**fix**

- `a2ac66f` (ui) CLS hotfix — header paints verified account on first frame, drop empty 40px trial slot [PRM-232]

**docs**

- `4dc2290` (changelog) record successful Cloudflare deploy 338ee0d [skip ci]

Chi tiết từ body commit `a2ac66f`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 35 | 0 |
| M | `coding.md` | 179 | 0 |
| M | `src/App.tsx` | 22 | 16 |
| M | `src/components/HomeLandingView.tsx` | 1 | 1 |
| M | `src/lib/changelogData.generated.ts` | 91 | 1 |
| M | `src/lib/googleAuth.ts` | 41 | 0 |

## [v2026.12.12.63+460.338ee0d] — 3 commits lên production
<!-- deploy-entry sha=338ee0d65f32bafb500cdefdfa9227527d0cd166 version=v2026.12.12.63+460.338ee0d run=48971526977 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 18:59:34 GMT+7 (2026-12-12T11:59:34.544Z)
- **Commit deploy:** `338ee0d65f32bafb500cdefdfa9227527d0cd166` (ordinal 460)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48971526977 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 4 file thay đổi · +209 / −6 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `338ee0d` (worker) add Word Break Lifetime polar plan

**docs**

- `adf30ec` (changelog) record successful Cloudflare deploy f6dc363 [PRM-231] [skip ci]
- `1058c86` (techblog) publish 0069 Polar revenue & D1 reconciliation [PRM-231] [skip ci]

Chi tiết từ body commit `338ee0d`:

- Co-authored-by: Claude Opus 4.6 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 34 | 0 |
| A | `content/internal-techblog/0069-polar-revenue-reconciliation-prm231.md` | 56 | 0 |
| M | `src/lib/changelogData.generated.ts` | 108 | 1 |
| M | `worker/index.ts` | 11 | 5 |

## [v2026.12.12.62+457.f6dc363] — 2 commits lên production
<!-- deploy-entry sha=f6dc3630c33994de1bb33d078e14d4ce11f4960c version=v2026.12.12.62+457.f6dc363 run=48969131445 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 18:32:46 GMT+7 (2026-12-12T11:32:46.488Z)
- **Commit deploy:** `f6dc3630c33994de1bb33d078e14d4ce11f4960c` (ordinal 457)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48969131445 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 8 file thay đổi · +2399 / −9 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `f6dc363` (admin) Polar revenue & D1 reconciliation page using live Polar API [PRM-231]

**docs**

- `e6012a0` (changelog) record successful Cloudflare deploy 6a115f1 [PRM-230] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `architecture.md` | 5 | 3 |
| M | `changelog.md` | 30 | 0 |
| M | `coding.md` | 855 | 0 |
| M | `src/components/AdminZoneView.tsx` | 27 | 1 |
| A | `src/components/admin/AdminRevenuePolarTab.tsx` | 869 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/index.ts` | 546 | 0 |

## [v2026.12.12.61+455.6a115f1] — 2 commits lên production
<!-- deploy-entry sha=6a115f133c893ec1e44180907f91d42894299f57 version=v2026.12.12.61+455.6a115f1 run=48965786371 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 17:56:22 GMT+7 (2026-12-12T10:56:22.618Z)
- **Commit deploy:** `6a115f133c893ec1e44180907f91d42894299f57` (ordinal 455)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48965786371 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +242 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `9988701` (changelog) record successful Cloudflare deploy f870814 [PRM-230] [skip ci]
- `6a115f1` (techblog) publish 0068 GSC Service Account verification [PRM-230]

Chi tiết từ body commit `6a115f1`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 51 | 0 |
| A | `content/internal-techblog/0068-gsc-service-account-verify-prm230.md` | 77 | 0 |
| M | `src/lib/changelogData.generated.ts` | 114 | 1 |

## [v2026.12.12.60+453.f870814] — 2 commits lên production
<!-- deploy-entry sha=f87081454d3a59c13593fb01895385a49b48ee1f version=v2026.12.12.60+453.f870814 run=48965718825 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 17:55:38 GMT+7 (2026-12-12T10:55:38.209Z)
- **Commit deploy:** `f87081454d3a59c13593fb01895385a49b48ee1f` (ordinal 453)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48965718825 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 9 file thay đổi · +1339 / −46 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `f870814` (admin-gsc) connect GSC via Service Account email + real Search Console API check [PRM-230]

**docs**

- `695ac28` (changelog) record successful Cloudflare deploy 6c2863a [PRM-229] [skip ci]

Chi tiết từ body commit `f870814`:

- - Admin → Analytics: the GSC meta-tag/token field becomes a Service Account
- email field (+ property URL, default https://shday.app) with a
- "Check & Connect" button. The badge shows CONNECTED only from the server.
- - Worker: POST /api/admin/gsc/verify + GET /api/admin/gsc/status (Admin
- SSO). Matches the email against the server-secret SA (GSC_SA_JSON, falling
- back to GOOGLE_SHEETS_SA_JSON / GOOGLE_SA_*), mints a webmasters.readonly
- token and calls sites.get (URL-prefix + sc-domain). Persists to D1
- ui_settings.gsc_connection only on success; status re-verifies live.
- - Specific VI/EN errors: bad email, mismatch, missing key, API disabled,
- no access, unverified property, timeout.
- - Shared RS256 SA token helper (Sheets sync behaviour unchanged).
- - arch:sync for the two new API routes.
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `architecture.md` | 5 | 3 |
| M | `changelog.md` | 30 | 0 |
| M | `coding.md` | 748 | 0 |
| M | `src/components/admin/AdminAnalyticsPanel.tsx` | 203 | 26 |
| M | `src/lib/adminStore.ts` | 2 | 1 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `src/types/admin.ts` | 3 | 0 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/index.ts` | 281 | 11 |

## [v2026.12.12.59+451.6c2863a] — 2 commits lên production
<!-- deploy-entry sha=6c2863a27824336293bd08dc3da50dc07dd22ac9 version=v2026.12.12.59+451.6c2863a run=48964911018 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 17:46:33 GMT+7 (2026-12-12T10:46:33.352Z)
- **Commit deploy:** `6c2863a27824336293bd08dc3da50dc07dd22ac9` (ordinal 451)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48964911018 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +271 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `7f3c44a` (changelog) record successful Cloudflare deploy b39f27c [PRM-229] [skip ci]
- `6c2863a` (techblog) publish 0067 SEO iPhone Duo keyword coverage [PRM-229]

Chi tiết từ body commit `6c2863a`:

- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 55 | 0 |
| A | `content/internal-techblog/0067-seo-iphone-duo-keyword-coverage-prm229.md` | 60 | 0 |
| M | `src/lib/changelogData.generated.ts` | 156 | 1 |

## [v2026.12.12.58+449.b39f27c] — 2 commits lên production
<!-- deploy-entry sha=b39f27c2515a551d23c93adecf53359eed7c1457 version=v2026.12.12.58+449.b39f27c run=48964823110 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 17:45:40 GMT+7 (2026-12-12T10:45:40.081Z)
- **Commit deploy:** `b39f27c2515a551d23c93adecf53359eed7c1457` (ordinal 449)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48964823110 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 16 file thay đổi · +657 / −22 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `b39f27c` (seo) iPhone Duo keyword coverage — fix checker, homepage meta, 4 Duo posts [PRM-229]

**docs**

- `5b7f534` (changelog) record successful Cloudflare deploy f49629f [skip ci]

Chi tiết từ body commit `b39f27c`:

- - AdminSeoInsightsTab: resolve '/' via parseLocationRoute (was hardcoded
- private 'notes' tab) and score posts against resolved bodies
- (resolvePostBody) instead of empty seed bodies.
- - Homepage description: add a natural Vietnamese sentence carrying all
- three target phrases (seoEngine, index.html, OG script, og-routes.json).
- - 4 iPhone Duo posts: cross-linked Đọc thêm / Related reading (VI+EN).
- - OG script: crawler-stub descriptions strip Markdown and cut at a word
- boundary (≤160 chars).
- Coverage KPI 0% -> 100%; each phrase in 4/10 posts.
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 35 | 0 |
| M | `coding.md` | 424 | 0 |
| M | `index.html` | 1 | 1 |
| M | `scripts/generate_og_images.py` | 16 | 2 |
| M | `scripts/og-routes.json` | 11 | 11 |
| M | `src/components/admin/AdminSeoInsightsTab.tsx` | 32 | 6 |
| M | `src/content/blog-app-ghi-chu-cho-iphone-duo.en.md` | 8 | 0 |
| M | `src/content/blog-app-ghi-chu-cho-iphone-duo.md` | 8 | 0 |
| M | `src/content/blog-app-thich-hop-voi-iphone-duo.en.md` | 8 | 0 |
| M | `src/content/blog-app-thich-hop-voi-iphone-duo.md` | 8 | 0 |
| M | `src/content/blog-pinnote-iphone-duo-note-taking-app.en.md` | 13 | 0 |
| M | `src/content/blog-pinnote-iphone-duo-note-taking-app.md` | 13 | 0 |
| M | `src/content/blog-ung-dung-note-cho-duo-iphone.en.md` | 8 | 0 |
| M | `src/content/blog-ung-dung-note-cho-duo-iphone.md` | 8 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `src/lib/seoEngine.ts` | 1 | 1 |

## [v2026.12.12.57+447.f49629f] — 2 commits lên production
<!-- deploy-entry sha=f49629f8264cab4c6dc04a6f8f23a71dfd0234d9 version=v2026.12.12.57+447.f49629f run=48951041459 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 15:13:33 GMT+7 (2026-12-12T08:13:33.855Z)
- **Commit deploy:** `f49629f8264cab4c6dc04a6f8f23a71dfd0234d9` (ordinal 447)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48951041459 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +281 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `5af8075` (changelog) record successful Cloudflare deploy 569c2b9 [skip ci]
- `f49629f` (techblog) publish 0066 audit report HSBC V2 visual-first + Blog CWV/label 75

Chi tiết từ body commit `f49629f`:

- Consolidated audit & optimization report (12 items: 8 PASS, 1 FAIL
- [PERF-BLOG-004], 3 SKIP) re-verified read-only on 2026-12-12:
- verify-hsbc-math 42 PASS, ii RUN-20261212-150600-37d5 10/0/2,
- prod main bundle 879,021B / 278,223B gzip. Published to D1
- pinnotedb.internal_techblog_posts (id 79).
- Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| A | `content/internal-techblog/0066-hsbc-v2-blog-cwv-audit-report.md` | 192 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |

## [v2026.12.12.56+445.569c2b9] — 2 commits lên production
<!-- deploy-entry sha=569c2b9db485001784366b2f736ed29db7a7c024 version=v2026.12.12.56+445.569c2b9 run=48946645147 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 14:23:41 GMT+7 (2026-12-12T07:23:41.043Z)
- **Commit deploy:** `569c2b9db485001784366b2f736ed29db7a7c024` (ordinal 445)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48946645147 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +171 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `7276edb` (changelog) record successful Cloudflare deploy 2ff18f1 [skip ci]
- `569c2b9` (techblog) publish 0065 blog LCP preload + IME picker hardening

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 37 | 0 |
| A | `content/internal-techblog/0065-blog-lcp-preload-ime-picker.md` | 23 | 0 |
| M | `src/lib/changelogData.generated.ts` | 111 | 1 |

## [v2026.12.12.55+443.2ff18f1] — 3 commits lên production
<!-- deploy-entry sha=2ff18f14023550ffc514bcb21521c48434666665 version=v2026.12.12.55+443.2ff18f1 run=48946324024 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 14:20:06 GMT+7 (2026-12-12T07:20:06.635Z)
- **Commit deploy:** `2ff18f14023550ffc514bcb21521c48434666665` (ordinal 443)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48946324024 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 7 file thay đổi · +684 / −6 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**fix**

- `2ff18f1` (hsbc) IME-safe label input (maxLength released while composing, Escape yields, poll keeps ready UI)

**perf**

- `2a71e8f` (blog) preload LCP hero from stub HTML, defer boot i18n fetch to idle

**docs**

- `bfaedee` (changelog) record successful Cloudflare deploy 3d90cbc [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 27 | 0 |
| M | `coding.md` | 528 | 0 |
| M | `scripts/build-cloudflare-pages.mjs` | 7 | 0 |
| M | `scripts/verify-blog-perf.mjs` | 18 | 1 |
| M | `src/App.tsx` | 26 | 1 |
| M | `src/components/NetLogV2View.tsx` | 9 | 3 |
| M | `src/lib/changelogData.generated.ts` | 69 | 1 |

## [v2026.12.12.54+440.3d90cbc] — 2 commits lên production
<!-- deploy-entry sha=3d90cbc595ee42cf029f8f652bbffa88c59efc61 version=v2026.12.12.54+440.3d90cbc run=48943720401 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 13:51:00 GMT+7 (2026-12-12T06:51:00.778Z)
- **Commit deploy:** `3d90cbc595ee42cf029f8f652bbffa88c59efc61` (ordinal 440)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48943720401 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +180 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `2f6ebef` (changelog) record successful Cloudflare deploy 4406ceb [skip ci]
- `3d90cbc` (techblog) publish 0063 blog CWV hot-fix + 0064 custom label 75/orange/IME

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 32 | 0 |
| A | `content/internal-techblog/0063-blog-perf-cwv-split.md` | 26 | 0 |
| A | `content/internal-techblog/0064-custom-label-75-orange-ime.md` | 26 | 0 |
| M | `src/lib/changelogData.generated.ts` | 96 | 1 |

## [v2026.12.12.53+438.4406ceb] — 2 commits lên production
<!-- deploy-entry sha=4406ceb083aa5b3aee74bd4d39ff4761b1516bd9 version=v2026.12.12.53+438.4406ceb run=48943435461 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 13:47:54 GMT+7 (2026-12-12T06:47:54.135Z)
- **Commit deploy:** `4406ceb083aa5b3aee74bd4d39ff4761b1516bd9` (ordinal 438)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48943435461 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +518 / −61 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `4406ceb` (hsbc) custom label 75 chars, hot-orange Other button, IME-safe anti-jitter picker

**docs**

- `cc3731d` (changelog) record successful Cloudflare deploy 3905c79 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 29 | 0 |
| M | `coding.md` | 297 | 0 |
| M | `scripts/verify-hsbc-math.mjs` | 12 | 0 |
| M | `src/components/NetLogV2View.tsx` | 98 | 56 |
| M | `src/lib/changelogData.generated.ts` | 78 | 1 |
| M | `worker/index.ts` | 4 | 4 |

## [v2026.12.12.52+436.3905c79] — 2 commits lên production
<!-- deploy-entry sha=3905c793cdc7738f7bceabdc51d100bb4086a00d version=v2026.12.12.52+436.3905c79 run=48942913529 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 13:42:08 GMT+7 (2026-12-12T06:42:08.931Z)
- **Commit deploy:** `3905c793cdc7738f7bceabdc51d100bb4086a00d` (ordinal 436)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48942913529 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +108 / −2 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**perf**

- `3905c79` (shell) tall Suspense fallback keeps footer below fold during lazy mount (CLS)

**docs**

- `f0ab8c6` (changelog) record successful Cloudflare deploy 8b75c0b [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 29 | 0 |
| M | `src/App.tsx` | 1 | 1 |
| M | `src/lib/changelogData.generated.ts` | 78 | 1 |

## [v2026.12.12.51+434.8b75c0b] — 2 commits lên production
<!-- deploy-entry sha=8b75c0b8b7d110fd4c29f39e2b13065f715e553d version=v2026.12.12.51+434.8b75c0b run=48942695811 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 13:39:41 GMT+7 (2026-12-12T06:39:41.353Z)
- **Commit deploy:** `8b75c0b8b7d110fd4c29f39e2b13065f715e553d` (ordinal 434)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48942695811 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +179 / −3 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**perf**

- `8b75c0b` (blog) reserve article min-height to kill deep-link CLS footer shift

**docs**

- `71f907f` (changelog) record successful Cloudflare deploy 5fd0553 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 39 | 0 |
| M | `src/components/BlogView.tsx` | 2 | 2 |
| M | `src/lib/changelogData.generated.ts` | 138 | 1 |

## [v2026.12.12.50+432.5fd0553] — 2 commits lên production
<!-- deploy-entry sha=5fd0553adcf40dfcdbac9f8f61bf0fba16a03471 version=v2026.12.12.50+432.5fd0553 run=48942453943 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 13:37:00 GMT+7 (2026-12-12T06:37:00.527Z)
- **Commit deploy:** `5fd0553adcf40dfcdbac9f8f61bf0fba16a03471` (ordinal 432)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48942453943 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 13 file thay đổi · +1201 / −66 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**perf**

- `5fd0553` (blog) split bodies+changelog out of main chunk (1458KB→879KB), CWV harness

**docs**

- `08148fa` (changelog) record successful Cloudflare deploy 48c7cc3 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 601 | 0 |
| M | `scripts/generate-changelog-data.mjs` | 18 | 0 |
| A | `scripts/verify-blog-perf.mjs` | 160 | 0 |
| M | `src/App.tsx` | 98 | 10 |
| M | `src/components/BlogView.tsx` | 47 | 10 |
| M | `src/index.css` | 6 | 0 |
| M | `src/lib/adminStore.ts` | 58 | 43 |
| A | `src/lib/blogBodies.ts` | 37 | 0 |
| A | `src/lib/blogOverrides.ts` | 69 | 0 |
| A | `src/lib/changelogCounts.generated.ts` | 11 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `src/types/admin.ts` | 7 | 2 |

## [v2026.12.12.49+430.48c7cc3] — 2 commits lên production
<!-- deploy-entry sha=48c7cc3f2715478ab4942a27c1740f56fc5d0d7d version=v2026.12.12.49+430.48c7cc3 run=48940265839 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 13:12:31 GMT+7 (2026-12-12T06:12:31.363Z)
- **Commit deploy:** `48c7cc3f2715478ab4942a27c1740f56fc5d0d7d` (ordinal 430)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48940265839 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +139 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `ed18259` (changelog) record successful Cloudflare deploy 67f21a9 [skip ci]
- `48c7cc3` (techblog) publish 0062 HSBC browser verify + tracking 404 fix

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| A | `content/internal-techblog/0062-hsbc-browser-verify-tracking-404.md` | 25 | 0 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |

## [v2026.12.12.48+428.67f21a9] — 2 commits lên production
<!-- deploy-entry sha=67f21a9b1c9b30493dd758c65aabe018f7a1d62a version=v2026.12.12.48+428.67f21a9 run=48940132627 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 13:11:04 GMT+7 (2026-12-12T06:11:04.023Z)
- **Commit deploy:** `67f21a9b1c9b30493dd758c65aabe018f7a1d62a` (ordinal 428)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48940132627 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +162 / −16 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**fix**

- `67f21a9` (tracking) remove dead POST /api/v1/tracking/route sync (404 per pageview)

**docs**

- `1498ea4` (changelog) record successful Cloudflare deploy 3146d8a [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 69 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `src/lib/routeTracking.ts` | 4 | 15 |

## [v2026.12.12.47+426.3146d8a] — 2 commits lên production
<!-- deploy-entry sha=3146d8ac4f9639b6f43afd4cc333c6baddd6099f version=v2026.12.12.47+426.3146d8a run=48935894319 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 12:23:28 GMT+7 (2026-12-12T05:23:28.121Z)
- **Commit deploy:** `3146d8ac4f9639b6f43afd4cc333c6baddd6099f` (ordinal 426)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48935894319 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +180 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `a5d8c24` (changelog) record successful Cloudflare deploy ecaaf2d [skip ci]
- `3146d8a` (techblog) publish 0061 HSBC dedup + race harness

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 38 | 0 |
| A | `content/internal-techblog/0061-hsbc-close-skips-dedup-race.md` | 27 | 0 |
| M | `src/lib/changelogData.generated.ts` | 115 | 1 |

## [v2026.12.12.46+424.ecaaf2d] — 3 commits lên production
<!-- deploy-entry sha=ecaaf2d2d63c3649f278d0b749efc14202ae7c2c version=v2026.12.12.46+424.ecaaf2d run=48935793449 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 12:22:15 GMT+7 (2026-12-12T05:22:15.729Z)
- **Commit deploy:** `ecaaf2d2d63c3649f278d0b749efc14202ae7c2c` (ordinal 424)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48935793449 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 8 file thay đổi · +294 / −8 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**fix**

- `f1a6e2d` (hsbc) dedup tx_id at Worker, GAS duplicate scanner, race harness cases

**docs**

- `72d395d` (changelog) record successful Cloudflare deploy 1e7a997 [skip ci]

**chore**

- `ecaaf2d` (arch) sync architecture sitemap after GAS duplicate scanner

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `architecture.md` | 4 | 3 |
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 103 | 0 |
| A | `gas/check-duplicate-txids.gs` | 39 | 0 |
| M | `scripts/verify-hsbc-math.mjs` | 43 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/index.ts` | 12 | 0 |

## [v2026.12.12.45+421.1e7a997] — 2 commits lên production
<!-- deploy-entry sha=1e7a99762632ee7d7016a19a4c42db1ab2d31b61 version=v2026.12.12.45+421.1e7a997 run=48933514631 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 11:57:33 GMT+7 (2026-12-12T04:57:33.266Z)
- **Commit deploy:** `1e7a99762632ee7d7016a19a4c42db1ab2d31b61` (ordinal 421)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48933514631 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +150 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `93ac6e0` (changelog) record successful Cloudflare deploy 655d266 [skip ci]
- `1e7a997` (techblog) publish 0060 HSBC audit + V2 visual

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 31 | 0 |
| A | `content/internal-techblog/0060-hsbc-audit-math-fix-v2-visual.md` | 29 | 0 |
| M | `src/lib/changelogData.generated.ts` | 90 | 1 |

## [v2026.12.12.44+419.655d266] — 2 commits lên production
<!-- deploy-entry sha=655d2661a4051fa43daf698c9d76da0cec4df220 version=v2026.12.12.44+419.655d266 run=48933357404 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 11:55:43 GMT+7 (2026-12-12T04:55:43.398Z)
- **Commit deploy:** `655d2661a4051fa43daf698c9d76da0cec4df220` (ordinal 419)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48933357404 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +1027 / −29 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**fix**

- `655d266` (hsbc) audit math/state discrepancies + visual-first Smart Advice V2

**docs**

- `1e0c636` (changelog) record successful Cloudflare deploy 9b106f1 [PRM-222] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 466 | 0 |
| A | `scripts/verify-hsbc-math.mjs` | 189 | 0 |
| M | `src/components/NetLogV2View.tsx` | 283 | 28 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |

## [v2026.12.12.43+417.9b106f1] — 2 commits lên production
<!-- deploy-entry sha=9b106f14348c3d702cd7ab6a1f2682407c4679d3 version=v2026.12.12.43+417.9b106f1 run=48933143461 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 11:53:14 GMT+7 (2026-12-12T04:53:14.087Z)
- **Commit deploy:** `9b106f14348c3d702cd7ab6a1f2682407c4679d3` (ordinal 417)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48933143461 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +184 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `8b64455` (changelog) record successful Cloudflare deploy a9fd676 [PRM-222] [skip ci]
- `9b106f1` (techblog) publish 0060 App Store Review Guidelines blog [PRM-222]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 38 | 0 |
| A | `content/internal-techblog/0060-app-store-review-guidelines-blog-prm222.md` | 29 | 0 |
| M | `src/lib/changelogData.generated.ts` | 117 | 1 |

## [v2026.12.12.42+415.a9fd676] — 2 commits lên production
<!-- deploy-entry sha=a9fd6761080c7366bda03cea0a14570ddec3810f version=v2026.12.12.42+415.a9fd676 run=48933090853 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 11:52:32 GMT+7 (2026-12-12T04:52:32.509Z)
- **Commit deploy:** `a9fd6761080c7366bda03cea0a14570ddec3810f` (ordinal 415)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48933090853 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 12 file thay đổi · +656 / −6 dòng · 1 binary
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `2978568` (changelog) record successful Cloudflare deploy f38b587 [skip ci]

**blog**

- `a9fd676` App Store Review Guidelines rejection risks VI+EN [PRM-222]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `architecture.md` | 2 | 2 |
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 154 | 0 |
| A | `public/og/app-store-review-guidelines-bi-reject-khi-dua-app-len-app-store.png` | binary | binary |
| M | `public/sitemap.xml` | 6 | 0 |
| M | `scripts/og-routes.json` | 10 | 0 |
| M | `src/assets/og-manifest.ts` | 1 | 0 |
| A | `src/content/blog-app-store-review-guidelines-bi-reject-khi-dua-app-len-app-store.en.md` | 184 | 0 |
| A | `src/content/blog-app-store-review-guidelines-bi-reject-khi-dua-app-len-app-store.md` | 184 | 0 |
| M | `src/lib/adminStore.ts` | 23 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `worker/architecture.generated.ts` | 3 | 3 |

## [v2026.12.12.41+413.f38b587] — 2 commits lên production
<!-- deploy-entry sha=f38b5871421996d94fa93e05757de8f1ec756331 version=v2026.12.12.41+413.f38b587 run=48929986203 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 11:18:58 GMT+7 (2026-12-12T04:18:58.557Z)
- **Commit deploy:** `f38b5871421996d94fa93e05757de8f1ec756331` (ordinal 413)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48929986203 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +146 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `3e5d32b` (changelog) record successful Cloudflare deploy 0903e63 [skip ci]
- `f38b587` (techblog) publish 0059 Financial report V2 Smart Advice HSBC

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| A | `content/internal-techblog/0059-financial-report-v2-smart-advice-hsbc.md` | 32 | 0 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |

## [v2026.12.12.40+411.0903e63] — 2 commits lên production
<!-- deploy-entry sha=0903e634022e25d5b622a2e39054f02ff11cc335 version=v2026.12.12.40+411.0903e63 run=48929869512 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 11:17:48 GMT+7 (2026-12-12T04:17:48.250Z)
- **Commit deploy:** `0903e634022e25d5b622a2e39054f02ff11cc335` (ordinal 411)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48929869512 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +844 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `0903e63` (hsbc) Financial report V2 Smart Advice layer (additive, existing blocks untouched)

**docs**

- `0af26b0` (changelog) record successful Cloudflare deploy 80c0306 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 406 | 0 |
| M | `src/components/NetLogV2View.tsx` | 349 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |

## [v2026.12.12.39+409.80c0306] — 2 commits lên production
<!-- deploy-entry sha=80c030662d489fe3446d01f6f8080f23050f263c version=v2026.12.12.39+409.80c0306 run=48929604350 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 11:14:58 GMT+7 (2026-12-12T04:14:58.529Z)
- **Commit deploy:** `80c030662d489fe3446d01f6f8080f23050f263c` (ordinal 409)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48929604350 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +146 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `1734dcc` (changelog) record successful Cloudflare deploy dbd1b08 [skip ci]
- `80c0306` (techblog) publish 0058 custom label Other HSBC

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 31 | 0 |
| A | `content/internal-techblog/0058-custom-label-other-hsbc.md` | 25 | 0 |
| M | `src/lib/changelogData.generated.ts` | 90 | 1 |

## [v2026.12.12.38+407.dbd1b08] — 2 commits lên production
<!-- deploy-entry sha=dbd1b08a33ce470241603d553c175d1885833034 version=v2026.12.12.38+407.dbd1b08 run=48929492572 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 11:13:46 GMT+7 (2026-12-12T04:13:46.579Z)
- **Commit deploy:** `dbd1b08a33ce470241603d553c175d1885833034` (ordinal 407)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48929492572 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +183 / −5 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `dbd1b08` (hsbc) cap custom labels at 25 chars (matches longest preset)

**docs**

- `171fed5` (changelog) record successful Cloudflare deploy 7a17bb8 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 31 | 0 |
| M | `coding.md` | 57 | 0 |
| M | `src/components/NetLogV2View.tsx` | 1 | 1 |
| M | `src/lib/changelogData.generated.ts` | 90 | 1 |
| M | `worker/index.ts` | 4 | 3 |

## [v2026.12.12.37+405.7a17bb8] — 2 commits lên production
<!-- deploy-entry sha=7a17bb8103471475e9cb6b2f809a82caffddf102 version=v2026.12.12.37+405.7a17bb8 run=48929358301 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 11:12:23 GMT+7 (2026-12-12T04:12:23.717Z)
- **Commit deploy:** `7a17bb8103471475e9cb6b2f809a82caffddf102` (ordinal 405)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48929358301 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +327 / −5 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `7a17bb8` (hsbc) Other category opens free-text label input (max 30 chars) with Save

**docs**

- `9443030` (changelog) record successful Cloudflare deploy 6e076a0 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 165 | 0 |
| M | `src/components/NetLogV2View.tsx` | 69 | 2 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `worker/index.ts` | 4 | 2 |

## [v2026.12.12.36+403.6e076a0] — 2 commits lên production
<!-- deploy-entry sha=6e076a0702d6884780d552ef0d75af14707a66a0 version=v2026.12.12.36+403.6e076a0 run=48924063809 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 10:16:19 GMT+7 (2026-12-12T03:16:19.526Z)
- **Commit deploy:** `6e076a0702d6884780d552ef0d75af14707a66a0` (ordinal 403)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48924063809 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +140 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `8036059` (changelog) record successful Cloudflare deploy 1ad2a9e [skip ci]
- `6e076a0` (techblog) publish 0057 Latest update top section HSBC

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| A | `content/internal-techblog/0057-latest-update-top-section-hsbc.md` | 26 | 0 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |

## [v2026.12.12.35+401.1ad2a9e] — 2 commits lên production
<!-- deploy-entry sha=1ad2a9ec18ca9b915098f2cf56035f85945def65 version=v2026.12.12.35+401.1ad2a9e run=48923935411 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 10:15:00 GMT+7 (2026-12-12T03:15:00.301Z)
- **Commit deploy:** `1ad2a9ec18ca9b915098f2cf56035f85945def65` (ordinal 401)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48923935411 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +506 / −89 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `1ad2a9e` (hsbc) Latest update as top section with 10 newest txns, save feedback + smart badges

**docs**

- `1c2aa33` (changelog) record successful Cloudflare deploy 0fab242 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 295 | 0 |
| M | `src/components/NetLogV2View.tsx` | 122 | 88 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |

## [v2026.12.12.34+399.0fab242] — 2 commits lên production
<!-- deploy-entry sha=0fab242486e89e2acbc912a1e9df902fda3d0352 version=v2026.12.12.34+399.0fab242 run=48923575490 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 10:11:20 GMT+7 (2026-12-12T03:11:20.946Z)
- **Commit deploy:** `0fab242486e89e2acbc912a1e9df902fda3d0352` (ordinal 399)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48923575490 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +140 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `86e0471` (changelog) record successful Cloudflare deploy a67f1a2 [skip ci]
- `0fab242` (techblog) publish 0056 Latest update HSBC ledger

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| A | `content/internal-techblog/0056-latest-update-hsbc-ledger.md` | 26 | 0 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |

## [v2026.12.12.33+397.a67f1a2] — 2 commits lên production
<!-- deploy-entry sha=a67f1a2dc39ecb2a7bc2f978c93eb9ac900ba5df version=v2026.12.12.33+397.a67f1a2 run=48923449452 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 10:10:03 GMT+7 (2026-12-12T03:10:03.835Z)
- **Commit deploy:** `a67f1a2dc39ecb2a7bc2f978c93eb9ac900ba5df` (ordinal 397)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48923449452 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +345 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `a67f1a2` (hsbc) add Latest update strip on top of Transaction ledger

**docs**

- `38802c9` (changelog) record successful Cloudflare deploy cd28583 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 153 | 0 |
| M | `src/components/NetLogV2View.tsx` | 103 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |

## [v2026.12.12.32+395.cd28583] — 2 commits lên production
<!-- deploy-entry sha=cd28583cb642b9ed5cb01672ac630c30ee375ac7 version=v2026.12.12.32+395.cd28583 run=48923028288 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 10:05:40 GMT+7 (2026-12-12T03:05:40.646Z)
- **Commit deploy:** `cd28583cb642b9ed5cb01672ac630c30ee375ac7` (ordinal 395)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48923028288 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +141 / −1 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**docs**

- `2de6505` (changelog) record successful Cloudflare deploy 8ccd83e [skip ci]
- `cd28583` (techblog) publish 0055 Daily KPI HSBC financial report

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| A | `content/internal-techblog/0055-daily-kpi-hsbc-financial-report.md` | 27 | 0 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |

## [v2026.12.12.31+393.8ccd83e] — 2 commits lên production
<!-- deploy-entry sha=8ccd83e5bc1c961bf1c991789f8ceb43222b94cf version=v2026.12.12.31+393.8ccd83e run=48922880042 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 10:04:10 GMT+7 (2026-12-12T03:04:10.827Z)
- **Commit deploy:** `8ccd83e5bc1c961bf1c991789f8ceb43222b94cf` (ordinal 393)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48922880042 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +275 / −6 dòng
- **Tác giả commit:** github-actions[bot], smartbc-lab

### Commit trong phiên

**feat**

- `8ccd83e` (hsbc) add Daily KPI column to Financial report, rebalance 5-col KPI grid

**docs**

- `5e7f73e` (changelog) record successful Cloudflare deploy 1ac2607 [PRM-216] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 40 | 0 |
| M | `coding.md` | 75 | 0 |
| M | `src/components/NetLogV2View.tsx` | 15 | 5 |
| M | `src/lib/changelogData.generated.ts` | 145 | 1 |

## [v2026.12.12.30+391.1ac2607] — 3 commits lên production
<!-- deploy-entry sha=1ac26076a0602ce7c1c7ebd8a96a3ec244ecccbc version=v2026.12.12.30+391.1ac2607 run=48915934596 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 08:56:21 GMT+7 (2026-12-12T01:56:21.622Z)
- **Commit deploy:** `1ac26076a0602ce7c1c7ebd8a96a3ec244ecccbc` (ordinal 391)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48915934596 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 13 file thay đổi · +1773 / −108 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `ba8d09c` (persistence) P0 hotfix — demographics GET từ D1 + hydration guard chống placeholder đè vault + Synced trung thực [PRM-216]

**docs**

- `4575b93` (changelog) record successful Cloudflare deploy 41d3e40 [PRM-215] [skip ci]
- `1ac2607` (techblog) publish 0054 P0 persistence hotfix [PRM-216]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `architecture.md` | 4 | 3 |
| M | `changelog.md` | 33 | 0 |
| M | `coding.md` | 1098 | 0 |
| A | `content/internal-techblog/0054-p0-persistence-hotfix-prm216.md` | 89 | 0 |
| M | `src/App.tsx` | 149 | 32 |
| M | `src/components/AuthView.tsx` | 133 | 22 |
| M | `src/lib/changelogData.generated.ts` | 103 | 1 |
| M | `src/lib/demographics.ts` | 63 | 12 |
| M | `src/lib/googleSyncClient.ts` | 23 | 20 |
| M | `src/lib/storageAdapter.ts` | 18 | 0 |
| M | `src/lib/syncEngine.ts` | 15 | 11 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/index.ts` | 41 | 3 |

## [v2026.12.12.29+388.41d3e40] — 3 commits lên production
<!-- deploy-entry sha=41d3e400fdc1f42dce0b34a9a269a2492b99ab06 version=v2026.12.12.29+388.41d3e40 run=48911916706 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 08:19:24 GMT+7 (2026-12-12T01:19:24.292Z)
- **Commit deploy:** `41d3e400fdc1f42dce0b34a9a269a2492b99ab06` (ordinal 388)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48911916706 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 6 file thay đổi · +793 / −80 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `448c1ce` (i18n) Sync Now Sheet->D1 batch lô 100 + lỗi chi tiết theo stage + banner #EA4335 [PRM-215]

**docs**

- `be2c235` (changelog) record successful Cloudflare deploy 6403df9 [PRM-214] [skip ci]
- `41d3e40` (techblog) publish 0053 i18n sync fix [PRM-215]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 34 | 0 |
| M | `coding.md` | 396 | 0 |
| A | `content/internal-techblog/0053-i18n-sync-fix-prm215.md` | 77 | 0 |
| M | `src/components/admin/AdminI18nSyncTab.tsx` | 42 | 12 |
| M | `src/lib/changelogData.generated.ts` | 109 | 1 |
| M | `worker/index.ts` | 135 | 67 |

## [v2026.12.12.28+385.6403df9] — 3 commits lên production
<!-- deploy-entry sha=6403df928435e2ddce5accf9e49903d9d862a7c0 version=v2026.12.12.28+385.6403df9 run=48911085557 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 08:11:52 GMT+7 (2026-12-12T01:11:52.549Z)
- **Commit deploy:** `6403df928435e2ddce5accf9e49903d9d862a7c0` (ordinal 385)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48911085557 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 7 file thay đổi · +759 / −4 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `037505b` (tools) nâng cấp lệnh ii thường trực — prompt tương tác + checklist 6 điểm + devcontainer [PRM-214]

**docs**

- `c74c819` (changelog) record successful Cloudflare deploy 20fe85b [PRM-213] [skip ci]
- `6403df9` (techblog) publish 0052 ii 6-point checklist [PRM-214]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| A | `.devcontainer/devcontainer.json` | 13 | 0 |
| M | `AGENTS.md` | 12 | 0 |
| M | `changelog.md` | 45 | 0 |
| M | `coding.md` | 267 | 0 |
| A | `content/internal-techblog/0052-ii-6point-checklist-prm214.md` | 90 | 0 |
| M | `scripts/ii-test.mjs` | 157 | 3 |
| M | `src/lib/changelogData.generated.ts` | 175 | 1 |

## [v2026.12.12.27+382.20fe85b] — 3 commits lên production
<!-- deploy-entry sha=20fe85b7346bf6cba59867e29d44d783b3a776e2 version=v2026.12.12.27+382.20fe85b run=48909022925 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 07:54:02 GMT+7 (2026-12-12T00:54:02.652Z)
- **Commit deploy:** `20fe85b7346bf6cba59867e29d44d783b3a776e2` (ordinal 382)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48909022925 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 18 file thay đổi · +2109 / −218 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `5c405b5` (i18n) pipeline Sheet <-> D1 <-> /admin/i18n trọn bộ (status, settings, override, toggle VI|EN) [PRM-213]

**docs**

- `d62ac7a` (changelog) record successful Cloudflare deploy 417ed00 [PRM-212] [skip ci]
- `20fe85b` (techblog) publish 0051 Sheet-D1-admin i18n pipeline [PRM-213]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| A | `.github/workflows/i18n-extract.yml` | 34 | 0 |
| M | `.github/workflows/i18n-sheet-sync.yml` | 6 | 6 |
| M | `architecture.md` | 9 | 3 |
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 1144 | 0 |
| A | `content/internal-techblog/0051-sheet-d1-admin-i18n-prm213.md` | 100 | 0 |
| A | `migrations/0014_ui_translations_status_settings.sql` | 18 | 0 |
| M | `scripts/extract-locale.mjs` | 1 | 1 |
| A | `scripts/push-locale-to-sheet.mjs` | 41 | 0 |
| M | `scripts/sync-ui-translations.mjs` | 1 | 1 |
| M | `src/App.tsx` | 34 | 31 |
| M | `src/components/AdminZoneView.tsx` | 3 | 3 |
| M | `src/components/admin/AdminI18nSyncTab.tsx` | 305 | 79 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| A | `src/lib/d1I18n.ts` | 103 | 0 |
| M | `src/lib/uiTranslations.ts` | 4 | 62 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/index.ts` | 213 | 27 |

## [v2026.12.12.26+379.417ed00] — 2 commits lên production
<!-- deploy-entry sha=417ed0053f530bd13172f8ba885383ded271d144 version=v2026.12.12.26+379.417ed00 run=48907451354 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 07:40:48 GMT+7 (2026-12-12T00:40:48.421Z)
- **Commit deploy:** `417ed0053f530bd13172f8ba885383ded271d144` (ordinal 379)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48907451354 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +273 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `da7a14b` (changelog) record successful Cloudflare deploy adfe379 [PRM-212] [skip ci]
- `417ed00` (techblog) publish 0050 locale-map pipeline [PRM-212]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 40 | 0 |
| A | `content/internal-techblog/0050-locale-map-pipeline-prm212.md` | 89 | 0 |
| M | `src/lib/changelogData.generated.ts` | 144 | 1 |

## [v2026.12.12.25+377.adfe379] — 2 commits lên production
<!-- deploy-entry sha=adfe37970b36e25c3375c8de7c70bd5005a510f5 version=v2026.12.12.25+377.adfe379 run=48907343850 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 07:39:48 GMT+7 (2026-12-12T00:39:48.931Z)
- **Commit deploy:** `adfe37970b36e25c3375c8de7c70bd5005a510f5` (ordinal 377)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48907343850 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 14 file thay đổi · +1105 / −10 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `adfe379` (i18n) pipeline locale-map — extract EN ra TSV/Sheet, Sheet -> D1 qua Worker+cron, /admin/i18n [PRM-212]

**docs**

- `cc31767` (changelog) record successful Cloudflare deploy 077189e [PRM-211] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| A | `.github/workflows/i18n-sheet-sync.yml` | 47 | 0 |
| M | `architecture.md` | 7 | 3 |
| M | `changelog.md` | 30 | 0 |
| M | `coding.md` | 343 | 0 |
| A | `locale-map.md` | 49 | 0 |
| M | `package.json` | 2 | 0 |
| A | `scripts/extract-locale.mjs` | 113 | 0 |
| A | `scripts/lib-google-sheet.mjs` | 80 | 0 |
| A | `scripts/sync-sheet-to-d1.mjs` | 68 | 0 |
| M | `src/components/AdminZoneView.tsx` | 27 | 2 |
| A | `src/components/admin/AdminI18nSyncTab.tsx` | 130 | 0 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/index.ts` | 121 | 0 |

## [v2026.12.12.24+375.077189e] — 2 commits lên production
<!-- deploy-entry sha=077189e446a5f28377a9b1f4f76e483232c9aaf2 version=v2026.12.12.24+375.077189e run=48906828527 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 07:35:45 GMT+7 (2026-12-12T00:35:45.475Z)
- **Commit deploy:** `077189e446a5f28377a9b1f4f76e483232c9aaf2` (ordinal 375)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48906828527 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +493 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `077189e` (branding) collapsed Color Palette sub-page illustrating every brand-kit color [PRM-211]

**docs**

- `f933b6c` (changelog) record successful Cloudflare deploy ceb8aea [PRM-210] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 52 | 0 |
| M | `coding.md` | 140 | 0 |
| M | `src/components/BrandIdentityView.tsx` | 84 | 0 |
| M | `src/lib/changelogData.generated.ts` | 217 | 1 |

## [v2026.12.12.23+373.ceb8aea] — 3 commits lên production
<!-- deploy-entry sha=ceb8aeaaae3499426122497ccd41504b85f05268 version=v2026.12.12.23+373.ceb8aea run=48906358457 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 07:31:56 GMT+7 (2026-12-12T00:31:56.628Z)
- **Commit deploy:** `ceb8aeaaae3499426122497ccd41504b85f05268` (ordinal 373)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48906358457 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 25 file thay đổi · +1033 / −35 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `1a1382a` (i18n) đồng bộ LOCALE.tsv vào D1 ui_translations + API Worker/Frontend VI|EN [PRM-210]

**docs**

- `1956dab` (changelog) record successful Cloudflare deploy e949b2e [PRM-209] [skip ci]
- `ceb8aea` (techblog) publish 0049 ui_translations D1 integration [PRM-210]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `LOCALE.tsv` | 12 | 12 |
| M | `architecture.md` | 6 | 3 |
| M | `changelog.md` | 36 | 0 |
| M | `coding.md` | 509 | 0 |
| A | `content/internal-techblog/0049-ui-translations-d1-prm210.md` | 94 | 0 |
| A | `migrations/0013_ui_translations.sql` | 17 | 0 |
| M | `package.json` | 1 | 0 |
| A | `scripts/sync-ui-translations.mjs` | 108 | 0 |
| M | `src/App.tsx` | 7 | 0 |
| M | `src/components/AdminZoneView.tsx` | 2 | 1 |
| M | `src/components/admin/AdminAnalyticsPanel.tsx` | 2 | 1 |
| M | `src/components/admin/AdminApiOpsTab.tsx` | 2 | 1 |
| M | `src/components/admin/AdminChangelogTechOps.tsx` | 4 | 3 |
| M | `src/components/admin/AdminContentStudioTab.tsx` | 2 | 1 |
| M | `src/components/admin/AdminDirectAdsTab.tsx` | 2 | 1 |
| M | `src/components/admin/AdminPromoCodesTab.tsx` | 2 | 1 |
| M | `src/components/admin/AdminRouteTrackingTab.tsx` | 2 | 1 |
| M | `src/components/admin/AdminSeoInsightsTab.tsx` | 2 | 1 |
| M | `src/components/admin/AdminSitemapTab.tsx` | 2 | 1 |
| M | `src/components/admin/AdminTechBlogTab.tsx` | 2 | 1 |
| M | `src/components/admin/AdminUsersPayments.tsx` | 3 | 2 |
| M | `src/lib/changelogData.generated.ts` | 120 | 1 |
| A | `src/lib/uiTranslations.ts` | 62 | 0 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/index.ts` | 30 | 0 |

## [v2026.12.12.22+370.e949b2e] — 2 commits lên production
<!-- deploy-entry sha=e949b2e90ad0bf2ac876fcd1be66dd2cf1b4ae9b version=v2026.12.12.22+370.e949b2e run=48905804138 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 07:27:21 GMT+7 (2026-12-12T00:27:21.866Z)
- **Commit deploy:** `e949b2e90ad0bf2ac876fcd1be66dd2cf1b4ae9b` (ordinal 370)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48905804138 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 10 file thay đổi · +1834 / −17 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `e949b2e` (blog) complete EN for Google Sign-In + CVE posts (9/9 bilingual) + blog spacing standard & brand kit [PRM-209]

**docs**

- `4641a06` (changelog) record successful Cloudflare deploy 9e7e9a2 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 35 | 0 |
| M | `coding.md` | 1032 | 0 |
| A | `docs/brand-kit.md` | 84 | 0 |
| M | `src/components/BlogView.tsx` | 4 | 4 |
| M | `src/components/BrandIdentityView.tsx` | 10 | 0 |
| M | `src/components/MarkdownRenderer.tsx` | 16 | 8 |
| A | `src/content/blog-cve-vs-cwe-va-format-ma-dinh-danh-test.en.md` | 16 | 0 |
| A | `src/content/techblog1.en.md` | 516 | 0 |
| M | `src/lib/adminStore.ts` | 7 | 4 |
| M | `src/lib/changelogData.generated.ts` | 114 | 1 |

## [v2026.12.12.21+368.9e7e9a2] — 2 commits lên production
<!-- deploy-entry sha=9e7e9a207b43dd749adf882157a5a9e21bac31c2 version=v2026.12.12.21+368.9e7e9a2 run=48905657890 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 07:26:13 GMT+7 (2026-12-12T00:26:13.019Z)
- **Commit deploy:** `9e7e9a207b43dd749adf882157a5a9e21bac31c2` (ordinal 368)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48905657890 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 9 file thay đổi · +211 / −1 dòng · 1 binary
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `9e7e9a2` (blog) publish CVE vs CWE post cve-vs-cwe-va-format-ma-dinh-danh-test

**docs**

- `d46725b` (changelog) record successful Cloudflare deploy 2db0fed [PRM-208] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 31 | 0 |
| A | `content/blog/cve-vs-cwe-va-format-ma-dinh-danh-test.vi-en.md` | 38 | 0 |
| A | `public/og/cve-vs-cwe-va-format-ma-dinh-danh-test.png` | binary | binary |
| M | `public/sitemap.xml` | 6 | 0 |
| M | `scripts/og-routes.json` | 10 | 0 |
| M | `src/assets/og-manifest.ts` | 1 | 0 |
| A | `src/content/blog-cve-vs-cwe-va-format-ma-dinh-danh-test.md` | 16 | 0 |
| M | `src/lib/adminStore.ts` | 19 | 0 |
| M | `src/lib/changelogData.generated.ts` | 90 | 1 |

## [v2026.12.12.20+366.2db0fed] — 2 commits lên production
<!-- deploy-entry sha=2db0fed13a2bef8bd5e39a17f64d66957b9c6b53 version=v2026.12.12.20+366.2db0fed run=48905092659 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 07:21:37 GMT+7 (2026-12-12T00:21:37.221Z)
- **Commit deploy:** `2db0fed13a2bef8bd5e39a17f64d66957b9c6b53` (ordinal 366)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48905092659 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +377 / −7 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `2db0fed` (blog) Vietnamese blocks in Forest ink #1B4332 for readability [PRM-208]

**docs**

- `158546b` (changelog) record successful Cloudflare deploy ef9ba09 [PRM-207] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 44 | 0 |
| M | `coding.md` | 133 | 0 |
| M | `src/components/BlogView.tsx` | 27 | 5 |
| M | `src/components/MarkdownRenderer.tsx` | 4 | 1 |
| M | `src/lib/changelogData.generated.ts` | 169 | 1 |

## [v2026.12.12.19+364.ef9ba09] — 3 commits lên production
<!-- deploy-entry sha=ef9ba09a3a63577ba95d2b9074fb8f528e4f71fc version=v2026.12.12.19+364.ef9ba09 run=48904584554 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 07:17:48 GMT+7 (2026-12-12T00:17:48.496Z)
- **Commit deploy:** `ef9ba09a3a63577ba95d2b9074fb8f528e4f71fc` (ordinal 364)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48904584554 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 17 file thay đổi · +1588 / −57 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `f80c09b` (admin) Việt hoá toàn bộ Admin Zone qua LOCALE.tsv + đồng bộ Google Sheet Locale_Admin Zone [PRM-207]

**docs**

- `2bb903e` (changelog) record successful Cloudflare deploy 923db6f [PRM-206] [skip ci]
- `ef9ba09` (techblog) publish 0048 Việt hoá Admin Zone qua LOCALE.tsv [PRM-207]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| A | `LOCALE.tsv` | 795 | 0 |
| M | `changelog.md` | 30 | 0 |
| M | `coding.md` | 526 | 0 |
| A | `content/internal-techblog/0048-viet-hoa-admin-zone-locale-tsv-prm207.md` | 95 | 0 |
| M | `src/components/AdminZoneView.tsx` | 18 | 16 |
| M | `src/components/admin/AdminAnalyticsPanel.tsx` | 1 | 1 |
| M | `src/components/admin/AdminApiOpsTab.tsx` | 1 | 1 |
| M | `src/components/admin/AdminChangelogTechOps.tsx` | 3 | 3 |
| M | `src/components/admin/AdminContentStudioTab.tsx` | 1 | 1 |
| M | `src/components/admin/AdminDirectAdsTab.tsx` | 26 | 26 |
| M | `src/components/admin/AdminPromoCodesTab.tsx` | 1 | 1 |
| M | `src/components/admin/AdminRouteTrackingTab.tsx` | 1 | 1 |
| M | `src/components/admin/AdminSeoInsightsTab.tsx` | 1 | 1 |
| M | `src/components/admin/AdminSitemapTab.tsx` | 1 | 1 |
| M | `src/components/admin/AdminTechBlogTab.tsx` | 2 | 2 |
| M | `src/components/admin/AdminUsersPayments.tsx` | 2 | 2 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |

## [v2026.12.12.18+361.923db6f] — 2 commits lên production
<!-- deploy-entry sha=923db6fc7537d5543909fd225959f60c6dcad2d6 version=v2026.12.12.18+361.923db6f run=48903684996 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 07:10:35 GMT+7 (2026-12-12T00:10:35.590Z)
- **Commit deploy:** `923db6fc7537d5543909fd225959f60c6dcad2d6` (ordinal 361)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48903684996 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +501 / −25 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `923db6f` (blog) paired VI→EN bilingual rendering for every post [PRM-206]

**docs**

- `0135018` (changelog) record successful Cloudflare deploy 8707335 [PRM-205] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 39 | 0 |
| M | `coding.md` | 220 | 0 |
| M | `src/components/BlogView.tsx` | 104 | 24 |
| M | `src/lib/changelogData.generated.ts` | 138 | 1 |

## [v2026.12.12.17+359.8707335] — 2 commits lên production
<!-- deploy-entry sha=87073352d44abf8213e7111d51945e4a33241882 version=v2026.12.12.17+359.8707335 run=48901644826 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 06:54:42 GMT+7 (2026-12-11T23:54:42.820Z)
- **Commit deploy:** `87073352d44abf8213e7111d51945e4a33241882` (ordinal 359)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48901644826 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 13 file thay đổi · +568 / −6 dòng · 1 binary
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `8707335` (blog) publish 'Vibe Code Không Bug' Plan/Build Mode post (VI+EN) + internal 0047 [PRM-205]

**docs**

- `6262d17` (changelog) record successful Cloudflare deploy 2a40c9f [PRM-204] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `architecture.md` | 2 | 2 |
| M | `changelog.md` | 27 | 0 |
| M | `coding.md` | 151 | 0 |
| A | `content/internal-techblog/0047-vibecode-khong-bug-plan-build-mode.md` | 116 | 0 |
| A | `public/og/vibecode-khong-bug-voi-plan-mode-build-mode-opencode.png` | binary | binary |
| M | `public/sitemap.xml` | 6 | 0 |
| M | `scripts/og-routes.json` | 10 | 0 |
| M | `src/assets/og-manifest.ts` | 1 | 0 |
| A | `src/content/blog-vibecode-khong-bug-voi-plan-mode-build-mode-opencode.en.md` | 81 | 0 |
| A | `src/content/blog-vibecode-khong-bug-voi-plan-mode-build-mode-opencode.md` | 81 | 0 |
| M | `src/lib/adminStore.ts` | 21 | 0 |
| M | `src/lib/changelogData.generated.ts` | 69 | 1 |
| M | `worker/architecture.generated.ts` | 3 | 3 |

## [v2026.12.12.16+357.2a40c9f] — 2 commits lên production
<!-- deploy-entry sha=2a40c9fb32eee986484b7b40a5efb4d0a302fedc version=v2026.12.12.16+357.2a40c9f run=48900953538 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 06:49:26 GMT+7 (2026-12-11T23:49:26.755Z)
- **Commit deploy:** `2a40c9fb32eee986484b7b40a5efb4d0a302fedc` (ordinal 357)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48900953538 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +357 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `b94cd68` (changelog) record successful Cloudflare deploy 5268297 [PRM-181] [skip ci]
- `2a40c9f` (techblog) publish 0046 PinNote architecture & hybrid monetization audit (corrected) [PRM-204]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 46 | 0 |
| M | `coding.md` | 62 | 0 |
| A | `content/internal-techblog/0046-kien-truc-pinnote-va-chien-luoc-monetization.md` | 68 | 0 |
| M | `src/lib/changelogData.generated.ts` | 181 | 1 |

## [v2026.12.12.15+355.5268297] — 3 commits lên production
<!-- deploy-entry sha=526829740df10f63c6c1f5ab6b4024bd4f68545b version=v2026.12.12.15+355.5268297 run=48900229607 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 06:44:06 GMT+7 (2026-12-11T23:44:06.285Z)
- **Commit deploy:** `526829740df10f63c6c1f5ab6b4024bd4f68545b` (ordinal 355)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48900229607 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 19 file thay đổi · +1631 / −20 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `5268297` (monetization) 7-day funnel tracking + /admin/funnel dashboard [PRM-181]

**docs**

- `3aaf1e4` (changelog) record successful Cloudflare deploy 76294b7 [PRM-201] [skip ci]
- `7d5b609` (agents) resolve priority conflict with RULE-CORE

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 9 | 1 |
| M | `architecture.md` | 7 | 3 |
| M | `changelog.md` | 33 | 0 |
| M | `coding.md` | 736 | 0 |
| A | `migrations/0012_monetization_funnel.sql` | 16 | 0 |
| M | `src/App.tsx` | 6 | 0 |
| M | `src/components/AdminZoneView.tsx` | 36 | 1 |
| M | `src/components/BackupView.tsx` | 9 | 2 |
| M | `src/components/CheckoutView.tsx` | 4 | 0 |
| M | `src/components/DeveloperApiView.tsx` | 8 | 1 |
| M | `src/components/FocusCanvas.tsx` | 10 | 2 |
| M | `src/components/NotePrintModal.tsx` | 9 | 1 |
| M | `src/components/ProUpgradeView.tsx` | 2 | 0 |
| M | `src/components/ThemesView.tsx` | 15 | 3 |
| A | `src/components/admin/AdminMonetizationFunnelTab.tsx` | 234 | 0 |
| M | `src/lib/changelogData.generated.ts` | 102 | 1 |
| A | `src/lib/monetizationTracking.ts` | 184 | 0 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/index.ts` | 207 | 1 |

## [v2026.12.12.14+352.76294b7] — 2 commits lên production
<!-- deploy-entry sha=76294b75b9a2937d10b4113a50c0847c95834961 version=v2026.12.12.14+352.76294b7 run=48880992896 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 04:37:24 GMT+7 (2026-12-11T21:37:24.080Z)
- **Commit deploy:** `76294b75b9a2937d10b4113a50c0847c95834961` (ordinal 352)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48880992896 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 7 file thay đổi · +301 / −328 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `76294b7` (security) đếm lượt auth fail toàn cục qua D1 để chặn flood [D6][PRM-201]

**docs**

- `e6cf30f` (changelog) record successful Cloudflare deploy fc4b136 [PRM-203] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `architecture.md` | 4 | 3 |
| M | `changelog.md` | 27 | 0 |
| M | `coding.md` | 146 | 293 |
| A | `migrations/0011_auth_fail_counts.sql` | 10 | 0 |
| M | `src/lib/changelogData.generated.ts` | 69 | 1 |
| M | `worker/architecture.generated.ts` | 4 | 4 |
| M | `worker/index.ts` | 41 | 27 |

## [v2026.12.12.13+350.fc4b136] — 2 commits lên production
<!-- deploy-entry sha=fc4b1361665399db15b8c3418212fb4a8475cf4e version=v2026.12.12.13+350.fc4b136 run=48880884151 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 04:36:48 GMT+7 (2026-12-11T21:36:48.768Z)
- **Commit deploy:** `fc4b1361665399db15b8c3418212fb4a8475cf4e` (ordinal 350)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48880884151 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +213 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `9799db8` (changelog) record successful Cloudflare deploy 8a5f3a2 [PRM-202] [skip ci]
- `fc4b136` (rules) [RULE-TEST-ID] mã test case thống nhất [PREFIX-MODULE-NNN] [PRM-203]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 25 | 0 |
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 59 | 0 |
| M | `src/lib/changelogData.generated.ts` | 97 | 1 |

## [v2026.12.12.12+348.8a5f3a2] — 3 commits lên production
<!-- deploy-entry sha=8a5f3a24f91c29970ed172fc65e3f724f14afa78 version=v2026.12.12.12+348.8a5f3a2 run=48880419966 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 04:34:09 GMT+7 (2026-12-11T21:34:09.591Z)
- **Commit deploy:** `8a5f3a24f91c29970ed172fc65e3f724f14afa78` (ordinal 348)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48880419966 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 5 file thay đổi · +540 / −6 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `9357f2a` (security) rate-limit failed auth theo IP + negative-cache token sai [D6][PRM-201]

**docs**

- `46203a4` (changelog) record successful Cloudflare deploy 134733d [PRM-200] [skip ci]
- `8a5f3a2` (rules) [RULE-TASK-SEQUENTIAL] nhiều task bắt buộc xử lý tuần tự [PRM-202]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 29 | 0 |
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 258 | 0 |
| M | `src/lib/changelogData.generated.ts` | 96 | 1 |
| M | `worker/index.ts` | 125 | 5 |

## [v2026.12.12.11+345.134733d] — 2 commits lên production
<!-- deploy-entry sha=134733da3b850ebe3017831ac438445c5710d64d version=v2026.12.12.11+345.134733d run=48880053899 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 04:31:56 GMT+7 (2026-12-11T21:31:56.447Z)
- **Commit deploy:** `134733da3b850ebe3017831ac438445c5710d64d` (ordinal 345)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48880053899 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +342 / −170 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `134733d` (tools) [RULE-TEST-REPORT] bảng ASCII 7 cột bắt buộc cho báo cáo integration test [PRM-200]

**docs**

- `c177799` (changelog) record successful Cloudflare deploy 850f519 [PRM-200] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.opencode/commands/ii.md` | 1 | 1 |
| M | `AGENTS.md` | 29 | 6 |
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 135 | 157 |
| M | `scripts/ii-test.mjs` | 49 | 5 |
| M | `src/lib/changelogData.generated.ts` | 96 | 1 |

## [v2026.12.12.10+343.850f519] — 2 commits lên production
<!-- deploy-entry sha=850f5190b4bd22fa2e1240f5c4ac6cfbe70bf704 version=v2026.12.12.10+343.850f519 run=48879740555 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 04:30:08 GMT+7 (2026-12-11T21:30:08.857Z)
- **Commit deploy:** `850f5190b4bd22fa2e1240f5c4ac6cfbe70bf704` (ordinal 343)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48879740555 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +406 / −596 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `850f519` (tools) template integration test 9 chiều [A1]–[I2] bắt buộc + gắn mã mục vào log ii [PRM-200]

**docs**

- `ff8b830` (changelog) record successful Cloudflare deploy 98c83af [PRM-200] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.opencode/commands/ii.md` | 2 | 1 |
| M | `AGENTS.md` | 95 | 0 |
| M | `changelog.md` | 33 | 0 |
| M | `coding.md` | 161 | 591 |
| M | `scripts/ii-test.mjs` | 13 | 3 |
| M | `src/lib/changelogData.generated.ts` | 102 | 1 |

## [v2026.12.12.9+341.98c83af] — 2 commits lên production
<!-- deploy-entry sha=98c83af63c2386a8af9a7e3f60ab3a27d62712aa version=v2026.12.12.9+341.98c83af run=48879351328 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 04:27:48 GMT+7 (2026-12-11T21:27:48.545Z)
- **Commit deploy:** `98c83af63c2386a8af9a7e3f60ab3a27d62712aa` (ordinal 341)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48879351328 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 7 file thay đổi · +870 / −290 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `98c83af` (tools) báo cáo ii thêm Cloudflare DB criterion + luật CI đỏ tự sửa tới xanh, kèm đánh giá bảo mật SSO [PRM-200]

**docs**

- `fb4c490` (changelog) record successful Cloudflare deploy ca1c5fb [PRM-200] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.opencode/commands/ii.md` | 1 | 1 |
| M | `AGENTS.md` | 60 | 0 |
| M | `changelog.md` | 36 | 0 |
| M | `coding.md` | 593 | 287 |
| A | `docs/security-sso-assessment-2026-12-12.md` | 33 | 0 |
| M | `scripts/ii-test.mjs` | 27 | 1 |
| M | `src/lib/changelogData.generated.ts` | 120 | 1 |

## [v2026.12.12.8+339.ca1c5fb] — 2 commits lên production
<!-- deploy-entry sha=ca1c5fbdd30d5c6f95ce600a5230a7c8c778b7ac version=v2026.12.12.8+339.ca1c5fb run=48878667653 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 04:23:46 GMT+7 (2026-12-11T21:23:46.163Z)
- **Commit deploy:** `ca1c5fbdd30d5c6f95ce600a5230a7c8c778b7ac` (ordinal 339)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48878667653 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 10 file thay đổi · +1744 / −8 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `ca1c5fb` (tools) phím tắt ii integration test vĩnh viễn + run-ID log [PRM-200]

**docs**

- `4c95549` (changelog) record successful Cloudflare deploy 194fc9d [PRM-199] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| A | `.opencode/commands/ii.md` | 25 | 0 |
| M | `AGENTS.md` | 51 | 0 |
| M | `architecture.md` | 4 | 3 |
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 318 | 0 |
| A | `content/internal-techblog/0045-ii-integration-test-shortcut-prm200.md` | 68 | 0 |
| M | `package.json` | 4 | 0 |
| A | `scripts/ii-test.mjs` | 1181 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `worker/architecture.generated.ts` | 4 | 4 |

## [v2026.12.12.7+337.194fc9d] — 2 commits lên production
<!-- deploy-entry sha=194fc9d2001fa593566569d2249e2e6ef7f4408f version=v2026.12.12.7+337.194fc9d run=48875510171 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 04:05:39 GMT+7 (2026-12-11T21:05:39.319Z)
- **Commit deploy:** `194fc9d2001fa593566569d2249e2e6ef7f4408f` (ordinal 337)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48875510171 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +370 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `3e1f165` (changelog) record successful Cloudflare deploy bc116e5 [PRM-199] [skip ci]
- `194fc9d` (techblog) diary source for living architecture sitemap and stats reset [PRM-199]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 60 | 0 |
| A | `content/internal-techblog/0044-living-architecture-sitemap-stats-reset-prm199.md` | 106 | 0 |
| M | `src/lib/changelogData.generated.ts` | 204 | 1 |

## [v2026.12.12.6+335.bc116e5] — 2 commits lên production
<!-- deploy-entry sha=bc116e56f19c003b7951105c869cd0d3a7416139 version=v2026.12.12.6+335.bc116e5 run=48875177283 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 04:03:40 GMT+7 (2026-12-11T21:03:40.893Z)
- **Commit deploy:** `bc116e56f19c003b7951105c869cd0d3a7416139` (ordinal 335)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48875177283 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 24 file thay đổi · +2717 / −19 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `bc116e5` (platform) living architecture sitemap, stats reset baseline, backup autofill guard [PRM-199]

**docs**

- `56069bc` (changelog) record successful Cloudflare deploy e45788a [PRM-198] [skip ci]

Chi tiết từ body commit `bc116e5`:

- - scripts/sync-architecture.mjs derives architecture.md + worker/architecture.generated.ts from real sources; --check is the CI gate
- - Worker: system_architecture_sync (one-time arch_init_scanned), Admin-only GET/POST /api/admin/architecture(+ /sync), /orangev2/api/* aliases, optional GitHub write-back
- - Worker: stat_resets per scope; POST /api/netlog/stats-reset and /api/finpocket/stats-reset; cache keys embed the baseline
- - Admin Zone: Architecture Sitemap module (Manual Sync, Copy Markdown, init/commit status)
- - NetLog/FinPocket: datetime-local baseline, KPI/report/budget count from the baseline, ledger keeps full history
- - Backup: autoComplete off/new-password with dedicated field names
- - AGENTS.md: mandatory architecture.md read + arch:sync rule; CI arch check

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.github/workflows/cloudflare-pages.yml` | 4 | 0 |
| M | `AGENTS.md` | 27 | 0 |
| A | `architecture.md` | 177 | 0 |
| M | `changelog.md` | 28 | 0 |
| M | `coding.md` | 1136 | 0 |
| A | `migrations/0009_system_architecture_sync.sql` | 15 | 0 |
| A | `migrations/0010_stat_resets.sql` | 8 | 0 |
| M | `opencode.json` | 1 | 0 |
| M | `package.json` | 1 | 0 |
| M | `public/_redirects` | 4 | 0 |
| M | `scripts/build-cloudflare-pages.mjs` | 1 | 1 |
| A | `scripts/sync-architecture.mjs` | 339 | 0 |
| M | `src/components/AdminZoneView.tsx` | 25 | 1 |
| A | `src/components/ArchitectureSitemapView.tsx` | 277 | 0 |
| M | `src/components/BackupView.tsx` | 9 | 1 |
| M | `src/components/FinPocketView.tsx` | 127 | 5 |
| M | `src/components/NetLogV2View.tsx` | 127 | 8 |
| M | `src/lib/changelogData.generated.ts` | 75 | 1 |
| M | `src/lib/finpocketClient.ts` | 17 | 0 |
| M | `src/lib/netlogClient.ts` | 45 | 0 |
| M | `src/types/finpocket.ts` | 2 | 0 |
| M | `src/types/netlog.ts` | 2 | 0 |
| A | `worker/architecture.generated.ts` | 8 | 0 |
| M | `worker/index.ts` | 262 | 2 |

## [v2026.12.12.5+333.e45788a] — 2 commits lên production
<!-- deploy-entry sha=e45788a5dce1592bbf5c9d9953916339e3adf2d4 version=v2026.12.12.5+333.e45788a run=48873585679 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 03:54:27 GMT+7 (2026-12-11T20:54:27.442Z)
- **Commit deploy:** `e45788a5dce1592bbf5c9d9953916339e3adf2d4` (ordinal 333)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48873585679 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +374 / −75 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `6dbf8b7` (changelog) record successful Cloudflare deploy 441a67d [PRM-197] [skip ci]
- `e45788a` (rules) retire protected-surface rules and scope tasks to admin prompts [PRM-198]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 60 | 71 |
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 222 | 0 |
| M | `src/App.tsx` | 3 | 3 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |

## [v2026.12.12.4+331.441a67d] — 2 commits lên production
<!-- deploy-entry sha=441a67d985f418227d01ceacf80528bafa3b1a9c version=v2026.12.12.4+331.441a67d run=48870574851 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 03:36:58 GMT+7 (2026-12-11T20:36:58.312Z)
- **Commit deploy:** `441a67d985f418227d01ceacf80528bafa3b1a9c` (ordinal 331)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48870574851 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +196 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `0ae12f4` (changelog) record successful Cloudflare deploy ca44fee [PRM-197] [skip ci]
- `441a67d` (techblog) diary source for homepage Other apps section [PRM-197]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 31 | 0 |
| A | `content/internal-techblog/0043-home-other-apps-prm197.md` | 75 | 0 |
| M | `src/lib/changelogData.generated.ts` | 90 | 1 |

## [v2026.12.12.3+329.ca44fee] — 2 commits lên production
<!-- deploy-entry sha=ca44fee4991e052f68feae1567542bbd2ae700a0 version=v2026.12.12.3+329.ca44fee run=48870157646 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 03:34:35 GMT+7 (2026-12-11T20:34:35.982Z)
- **Commit deploy:** `ca44fee4991e052f68feae1567542bbd2ae700a0` (ordinal 329)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48870157646 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +585 / −3 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `ca44fee` (home) add Other apps directory for every public and admin surface [PRM-197]

**docs**

- `323ea38` (changelog) record successful Cloudflare deploy e52abbc [PRM-196] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 299 | 0 |
| M | `src/App.tsx` | 1 | 1 |
| M | `src/components/HomeLandingView.tsx` | 196 | 1 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |

## [v2026.12.12.2+327.e52abbc] — 2 commits lên production
<!-- deploy-entry sha=e52abbcaeb3301ecf70d9859b409d362433e852b version=v2026.12.12.2+327.e52abbc run=48831721921 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 00:02:49 GMT+7 (2026-12-11T17:02:49.810Z)
- **Commit deploy:** `e52abbcaeb3301ecf70d9859b409d362433e852b` (ordinal 327)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48831721921 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +182 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `f35c99e` (changelog) record successful Cloudflare deploy 0fa1d84 [PRM-196] [skip ci]
- `e52abbc` (techblog) diary source for finpocket refresh budget [PRM-196]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 31 | 0 |
| A | `content/internal-techblog/0042-finpocket-refresh-budget-prm196.md` | 61 | 0 |
| M | `src/lib/changelogData.generated.ts` | 90 | 1 |

## [v2026.12.12.1+325.0fa1d84] — 2 commits lên production
<!-- deploy-entry sha=0fa1d8442b4a6a8a6078ab07eff237ab033187e1 version=v2026.12.12.1+325.0fa1d84 run=48831425020 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-12 00:01:18 GMT+7 (2026-12-11T17:01:18.403Z)
- **Commit deploy:** `0fa1d8442b4a6a8a6078ab07eff237ab033187e1` (ordinal 325)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48831425020 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +312 / −17 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**perf**

- `0fa1d84` (finpocket) throttle background refresh and extend edge cache [PRM-196]

**docs**

- `1cff5c7` (changelog) record successful Cloudflare deploy d24da57 [PRM-195] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 178 | 0 |
| M | `src/components/FinPocketView.tsx` | 31 | 8 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `worker/index.ts` | 14 | 8 |

## [v2026.12.11.89+323.d24da57] — 2 commits lên production
<!-- deploy-entry sha=d24da57ab5632bbda8a386eb3986b8a06c00ab45 version=v2026.12.11.89+323.d24da57 run=48823708071 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 23:20:29 GMT+7 (2026-12-11T16:20:29.596Z)
- **Commit deploy:** `d24da57ab5632bbda8a386eb3986b8a06c00ab45` (ordinal 323)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48823708071 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +162 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `08adbdc` (changelog) record successful Cloudflare deploy c95fca0 [PRM-195] [skip ci]
- `d24da57` (techblog) diary source for financial report [PRM-195]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| A | `content/internal-techblog/0041-financial-report-prm195.md` | 48 | 0 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |

## [v2026.12.11.88+321.c95fca0] — 2 commits lên production
<!-- deploy-entry sha=c95fca05d65239305e9899e783e3c047c612a525 version=v2026.12.11.88+321.c95fca0 run=48823435104 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 23:18:52 GMT+7 (2026-12-11T16:18:52.760Z)
- **Commit deploy:** `c95fca05d65239305e9899e783e3c047c612a525` (ordinal 321)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48823435104 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +1081 / −58 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `c95fca0` (hsbc-sao-ke) add period financial report with KPI bars and insights [PRM-195]

**docs**

- `83e859a` (changelog) record successful Cloudflare deploy a29bedb [PRM-194] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 576 | 0 |
| M | `src/components/NetLogV2View.tsx` | 416 | 57 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |

## [v2026.12.11.87+319.a29bedb] — 2 commits lên production
<!-- deploy-entry sha=a29bedbb5782449b843a6410d300dab690cb205f version=v2026.12.11.87+319.a29bedb run=48822175326 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 23:12:18 GMT+7 (2026-12-11T16:12:18.863Z)
- **Commit deploy:** `a29bedbb5782449b843a6410d300dab690cb205f` (ordinal 319)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48822175326 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +171 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `484a986` (changelog) record successful Cloudflare deploy 2bf0d25 [PRM-194] [skip ci]
- `a29bedb` (techblog) diary source for FinPocket app [PRM-194]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 36 | 0 |
| A | `content/internal-techblog/0040-finpocket-app-prm194.md` | 15 | 0 |
| M | `src/lib/changelogData.generated.ts` | 120 | 1 |

## [v2026.12.11.86+317.2bf0d25] — 2 commits lên production
<!-- deploy-entry sha=2bf0d25011fb68721580281983c59893b0bdf439 version=v2026.12.11.86+317.2bf0d25 run=48821539261 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 23:09:03 GMT+7 (2026-12-11T16:09:03.183Z)
- **Commit deploy:** `2bf0d25011fb68721580281983c59893b0bdf439` (ordinal 317)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48821539261 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 10 file thay đổi · +1876 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `2bf0d25` (finpocket) new finance app merging HSBC feed with manual ledger and budgets [PRM-194]

**docs**

- `f820f77` (changelog) record successful Cloudflare deploy 7fd72c8 [PRM-193] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 401 | 0 |
| M | `src/App.tsx` | 13 | 0 |
| A | `src/components/FinPocketView.tsx` | 874 | 0 |
| M | `src/lib/changelogData.generated.ts` | 97 | 1 |
| A | `src/lib/finpocketClient.ts` | 93 | 0 |
| M | `src/lib/seoEngine.ts` | 37 | 0 |
| A | `src/types/finpocket.ts` | 87 | 0 |
| M | `src/types/notes.ts` | 1 | 0 |
| M | `worker/index.ts` | 241 | 0 |

## [v2026.12.11.85+315.7fd72c8] — 3 commits lên production
<!-- deploy-entry sha=7fd72c80f8f95f41133fb259e133a7064938695f version=v2026.12.11.85+315.7fd72c8 run=48818340852 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 22:52:15 GMT+7 (2026-12-11T15:52:15.797Z)
- **Commit deploy:** `7fd72c80f8f95f41133fb259e133a7064938695f` (ordinal 315)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48818340852 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 5 file thay đổi · +154 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `f1a0cb3` (hsbc-sao-ke) add HSBC and Sacombank credit-debt repayment labels [PRM-193]

**docs**

- `7dda3af` (changelog) record successful Cloudflare deploy 9b58c4c [PRM-192] [skip ci]
- `7fd72c8` (techblog) diary source for credit-debt labels [PRM-193]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 46 | 0 |
| A | `content/internal-techblog/0039-hsbc-credit-debt-labels-prm193.md` | 15 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `src/types/netlog.ts` | 4 | 0 |

## [v2026.12.11.84+312.9b58c4c] — 2 commits lên production
<!-- deploy-entry sha=9b58c4c43bdbdd934ca183dd2e5c86e2e932210f version=v2026.12.11.84+312.9b58c4c run=48817819189 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 22:49:21 GMT+7 (2026-12-11T15:49:21.171Z)
- **Commit deploy:** `9b58c4c43bdbdd934ca183dd2e5c86e2e932210f` (ordinal 312)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48817819189 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +140 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `94cf674` (changelog) record successful Cloudflare deploy f9d3410 [PRM-192] [skip ci]
- `9b58c4c` (techblog) diary source for HSBC perf cache and polling [PRM-192]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 31 | 0 |
| A | `content/internal-techblog/0038-hsbc-perf-cache-polling-prm192.md` | 19 | 0 |
| M | `src/lib/changelogData.generated.ts` | 90 | 1 |

## [v2026.12.11.83+310.f9d3410] — 2 commits lên production
<!-- deploy-entry sha=f9d3410679473bfa68890bc3e6d47cb6129b601e version=v2026.12.11.83+310.f9d3410 run=48817678516 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 22:48:32 GMT+7 (2026-12-11T15:48:32.874Z)
- **Commit deploy:** `f9d3410679473bfa68890bc3e6d47cb6129b601e` (ordinal 310)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48817678516 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +276 / −3 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**perf**

- `f9d3410` (hsbc-sao-ke) 30s owner-scoped edge cache and 60s auto-refresh [PRM-192]

**docs**

- `99662f5` (changelog) record successful Cloudflare deploy 00a4680 [PRM-191] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 33 | 0 |
| M | `coding.md` | 100 | 0 |
| M | `src/components/NetLogV2View.tsx` | 15 | 0 |
| M | `src/lib/changelogData.generated.ts` | 103 | 1 |
| M | `worker/index.ts` | 25 | 2 |

## [v2026.12.11.82+308.00a4680] — 3 commits lên production
<!-- deploy-entry sha=00a4680187358e9a5048231b2ed7f07fd59e1d1e version=v2026.12.11.82+308.00a4680 run=48815158035 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 22:35:41 GMT+7 (2026-12-11T15:35:41.803Z)
- **Commit deploy:** `00a4680187358e9a5048231b2ed7f07fd59e1d1e` (ordinal 308)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48815158035 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 6 file thay đổi · +288 / −4 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `1a533fb` (hsbc-sao-ke) per-category colors and selected-row highlighting [PRM-191]

**docs**

- `59e99ab` (changelog) record successful Cloudflare deploy c21b9d7 [PRM-189] [skip ci]
- `00a4680` (techblog) diary source for category colors and row highlight [PRM-191]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 111 | 0 |
| A | `content/internal-techblog/0037-category-colors-row-highlight-prm191.md` | 15 | 0 |
| M | `src/components/NetLogV2View.tsx` | 14 | 3 |
| M | `src/lib/changelogData.generated.ts` | 97 | 1 |
| M | `src/types/netlog.ts` | 19 | 0 |

## [v2026.12.11.81+305.c21b9d7] — 3 commits lên production
<!-- deploy-entry sha=c21b9d7b3353f1da66d445056ac2bea84f5a02dc version=v2026.12.11.81+305.c21b9d7 run=48814417642 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 22:31:47 GMT+7 (2026-12-11T15:31:47.371Z)
- **Commit deploy:** `c21b9d7b3353f1da66d445056ac2bea84f5a02dc` (ordinal 305)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48814417642 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 5 file thay đổi · +222 / −6 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `e103c9e` (hsbc-sao-ke) visible per-row label button for transactions [PRM-190]

**docs**

- `b47c1fa` (changelog) record successful Cloudflare deploy 7c78a98 [PRM-189] [skip ci]
- `c21b9d7` (techblog) diary source for ledger layout and label button [PRM-189/PRM-190]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| M | `coding.md` | 68 | 0 |
| A | `content/internal-techblog/0036-hsbc-ledger-layout-and-label-button-prm189-prm190.md` | 19 | 0 |
| M | `src/components/NetLogV2View.tsx` | 21 | 5 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |

## [v2026.12.11.80+302.7c78a98] — 2 commits lên production
<!-- deploy-entry sha=7c78a9853b0ba7b5a841172b4bba608e344f2beb version=v2026.12.11.80+302.7c78a98 run=48814159583 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 22:30:20 GMT+7 (2026-12-11T15:30:20.378Z)
- **Commit deploy:** `7c78a9853b0ba7b5a841172b4bba608e344f2beb` (ordinal 302)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48814159583 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +201 / −5 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `7c78a98` (hsbc-sao-ke) move transaction ledger to full-width row below summary [PRM-189]

**docs**

- `b0791de` (changelog) record successful Cloudflare deploy f6d8ae9 [PRM-188] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 33 | 0 |
| M | `coding.md` | 61 | 0 |
| M | `src/components/NetLogV2View.tsx` | 4 | 4 |
| M | `src/lib/changelogData.generated.ts` | 103 | 1 |

## [v2026.12.11.79+300.f6d8ae9] — 3 commits lên production
<!-- deploy-entry sha=f6d8ae99f27bc73e78a3e6f9e6f7776be600ce19 version=v2026.12.11.79+300.f6d8ae9 run=48812905857 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 22:23:49 GMT+7 (2026-12-11T15:23:49.098Z)
- **Commit deploy:** `f6d8ae99f27bc73e78a3e6f9e6f7776be600ce19` (ordinal 300)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48812905857 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 6 file thay đổi · +303 / −16 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `0e5ddce` (gas) auto-detect HSBC sheet by tx_id schema, skip legacy bound sheets [PRM-188]

**docs**

- `2c4e4fc` (changelog) record successful Cloudflare deploy 3486ad3 [PRM-187] [skip ci]
- `f6d8ae9` (techblog) diary source for GAS schema autodetect [PRM-188]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 122 | 0 |
| A | `content/internal-techblog/0035-gas-schema-autodetect-prm188.md` | 13 | 0 |
| M | `gas/Code.gs` | 36 | 13 |
| M | `gas/README.md` | 3 | 2 |
| M | `src/lib/changelogData.generated.ts` | 97 | 1 |

## [v2026.12.11.78+297.3486ad3] — 3 commits lên production
<!-- deploy-entry sha=3486ad3a8f9909de13537fdd6949e70f897eeb76 version=v2026.12.11.78+297.3486ad3 run=48808723805 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 22:02:03 GMT+7 (2026-12-11T15:02:03.034Z)
- **Commit deploy:** `3486ad3a8f9909de13537fdd6949e70f897eeb76` (ordinal 297)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48808723805 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 5 file thay đổi · +363 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `d5ec579` (gas) auto-format all HSBC sheet tabs in changelog monitor [PRM-187]

**docs**

- `24c0ab0` (changelog) record successful Cloudflare deploy 3fdb65d [PRM-186] [skip ci]
- `3486ad3` (techblog) diary source for HSBC sheet auto-format [PRM-187]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 136 | 0 |
| A | `content/internal-techblog/0034-changelog-beautify-all-tabs-prm187.md` | 15 | 0 |
| M | `gas/changelog.gs` | 83 | 0 |
| M | `src/lib/changelogData.generated.ts` | 97 | 1 |

## [v2026.12.11.77+294.3fdb65d] — 3 commits lên production
<!-- deploy-entry sha=3fdb65dd7d82c0b6e882eceaf03e5ffaf1cc03b9 version=v2026.12.11.77+294.3fdb65d run=48806988695 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 21:52:37 GMT+7 (2026-12-11T14:52:37.484Z)
- **Commit deploy:** `3fdb65dd7d82c0b6e882eceaf03e5ffaf1cc03b9` (ordinal 294)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48806988695 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 5 file thay đổi · +420 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `fefeb9e` (gas) standalone changelog monitor for HSBC sheet sync/edit history [PRM-186]

**docs**

- `e9ca98c` (changelog) record successful Cloudflare deploy 0a6569e [PRM-185] [skip ci]
- `3fdb65d` (techblog) diary source for HSBC changelog monitor [PRM-186]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 40 | 0 |
| M | `coding.md` | 25 | 0 |
| A | `content/internal-techblog/0033-hsbc-changelog-monitor-prm186.md` | 19 | 0 |
| A | `gas/changelog.gs` | 191 | 0 |
| M | `src/lib/changelogData.generated.ts` | 145 | 1 |

## [v2026.12.11.76+291.0a6569e] — 3 commits lên production
<!-- deploy-entry sha=0a6569e7d6c2cee2611395569ad4bc116c16d718 version=v2026.12.11.76+291.0a6569e run=48806591718 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 21:50:24 GMT+7 (2026-12-11T14:50:24.234Z)
- **Commit deploy:** `0a6569e7d6c2cee2611395569ad4bc116c16d718` (ordinal 291)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48806591718 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 13 file thay đổi · +1821 / −383 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `b638f0b` (hsbc-sao-ke) direct read-only HSBC sheet access, manual labels, canonical route [PRM-185]

**docs**

- `b1d368d` (changelog) record successful Cloudflare deploy 44a6857 [PRM-184] [skip ci]
- `0a6569e` (techblog) diary source for HSBC Sao Ke direct-read refactor [PRM-185]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 34 | 0 |
| M | `coding.md` | 1205 | 0 |
| A | `content/internal-techblog/0032-hsbc-sao-ke-direct-read-refactor-prm185.md` | 19 | 0 |
| M | `gas/Code.gs` | 108 | 187 |
| M | `gas/README.md` | 53 | 58 |
| M | `public/_redirects` | 3 | 0 |
| D | `scripts/build-netlog-forward-shortcut.py` | 0 | 108 |
| M | `src/components/NetLogV2View.tsx` | 127 | 6 |
| M | `src/lib/changelogData.generated.ts` | 109 | 1 |
| M | `src/lib/netlogClient.ts` | 53 | 5 |
| M | `src/lib/seoEngine.ts` | 11 | 9 |
| M | `src/types/netlog.ts` | 15 | 0 |
| M | `worker/index.ts` | 84 | 9 |

## [v2026.12.11.75+288.44a6857] — 3 commits lên production
<!-- deploy-entry sha=44a68574b808c50aa424e7e8e2a0d77827a72bc6 version=v2026.12.11.75+288.44a6857 run=48801824247 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 21:24:14 GMT+7 (2026-12-11T14:24:14.445Z)
- **Commit deploy:** `44a68574b808c50aa424e7e8e2a0d77827a72bc6` (ordinal 288)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48801824247 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 7 file thay đổi · +513 / −16 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `a950edc` (netlog) GAS spreadsheet lookup, raw VCB notification parser, shortcut generator [PRM-184]

**docs**

- `8e3ad5e` (changelog) record successful Cloudflare deploy e4a5733 [PRM-165] [skip ci]
- `44a6857` (techblog) diary source for GAS lookup and raw VCB parser [PRM-184]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 186 | 0 |
| A | `content/internal-techblog/0031-gas-sheet-lookup-raw-vcb-parser-prm184.md` | 19 | 0 |
| M | `gas/Code.gs` | 62 | 7 |
| M | `gas/README.md` | 25 | 8 |
| A | `scripts/build-netlog-forward-shortcut.py` | 108 | 0 |
| M | `src/lib/changelogData.generated.ts` | 81 | 1 |

## [v2026.12.11.74+285.e4a5733] — 2 commits lên production
<!-- deploy-entry sha=e4a57331c9a658bfcd79a8588ae23a9800f47047 version=v2026.12.11.74+285.e4a5733 run=48800487154 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 21:16:27 GMT+7 (2026-12-11T14:16:27.804Z)
- **Commit deploy:** `e4a57331c9a658bfcd79a8588ae23a9800f47047` (ordinal 285)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48800487154 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +415 / −141 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**refactor**

- `e4a5733` (ui) remove PinNote hero and dark footer CTA blocks while preserving CLS=0 [PRM-165]

**docs**

- `7491299` (changelog) record successful Cloudflare deploy 0d97228 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 28 | 0 |
| M | `coding.md` | 251 | 0 |
| A | `content/internal-techblog/0031-remove-home-hero-cta-prm165.md` | 77 | 0 |
| M | `src/App.tsx` | 0 | 1 |
| M | `src/components/HomeLandingView.tsx` | 2 | 139 |
| M | `src/lib/changelogData.generated.ts` | 57 | 1 |

## [v2026.12.11.73+283.0d97228] — 2 commits lên production
<!-- deploy-entry sha=0d9722849c6251c550a1f98590c5551f7f2847a1 version=v2026.12.11.73+283.0d97228 run=48791226988 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 20:22:02 GMT+7 (2026-12-11T13:22:02.558Z)
- **Commit deploy:** `0d9722849c6251c550a1f98590c5551f7f2847a1` (ordinal 283)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48791226988 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 2 file thay đổi · +85 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `f74971b` (changelog) record successful Cloudflare deploy 6cc26fc [skip ci]

**chore**

- `0d97228` redeploy to apply NetLog GAS deployment

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 28 | 0 |
| M | `src/lib/changelogData.generated.ts` | 57 | 1 |

## [v2026.12.11.72+281.6cc26fc] — 2 commits lên production
<!-- deploy-entry sha=6cc26fcae1dbdb50621892da118f9d35434ebad2 version=v2026.12.11.72+281.6cc26fc run=48790604396 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 20:18:14 GMT+7 (2026-12-11T13:18:14.003Z)
- **Commit deploy:** `6cc26fcae1dbdb50621892da118f9d35434ebad2` (ordinal 281)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48790604396 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 2 file thay đổi · +85 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `5adb709` (changelog) record successful Cloudflare deploy 73cf1af [skip ci]

**chore**

- `6cc26fc` redeploy to apply NetLog GAS token

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 28 | 0 |
| M | `src/lib/changelogData.generated.ts` | 57 | 1 |

## [v2026.12.11.71+279.73cf1af] — 2 commits lên production
<!-- deploy-entry sha=73cf1af1a338a2f02355bd0fec7b933770b3df51 version=v2026.12.11.71+279.73cf1af run=48788097694 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 20:03:17 GMT+7 (2026-12-11T13:03:17.101Z)
- **Commit deploy:** `73cf1af1a338a2f02355bd0fec7b933770b3df51` (ordinal 279)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48788097694 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 2 file thay đổi · +144 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `a096216` (changelog) record successful Cloudflare deploy df8bcae [skip ci]

**chore**

- `73cf1af` redeploy to apply NetLog GAS secrets

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 34 | 0 |
| M | `src/lib/changelogData.generated.ts` | 110 | 1 |

## [v2026.12.11.70+277.df8bcae] — 4 commits lên production
<!-- deploy-entry sha=df8bcae1b3c3052913f3fadbd0ccdfda78f21def version=v2026.12.11.70+277.df8bcae run=48785400577 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 19:46:09 GMT+7 (2026-12-11T12:46:09.977Z)
- **Commit deploy:** `df8bcae1b3c3052913f3fadbd0ccdfda78f21def` (ordinal 277)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48785400577 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 4 commit · 6 file thay đổi · +340 / −2 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `e7c86e8` (ci) retry changelog push with rebase so ancillary step cannot fail successful deploy [PRM-183]

**docs**

- `3b8097e` (changelog) record successful Cloudflare deploy 57f087d [PRM-182] [skip ci]
- `8fd3c65` (techblog) diary source for workflow changelog push race fix [PRM-183]
- `df8bcae` (rules) self-fix failures proactively, never wait for user reminder

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.github/workflows/cloudflare-pages.yml` | 27 | 1 |
| M | `AGENTS.md` | 30 | 0 |
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 135 | 0 |
| A | `content/internal-techblog/0030-fix-workflow-changelog-push-race-prm183.md` | 19 | 0 |
| M | `src/lib/changelogData.generated.ts` | 97 | 1 |

## [v2026.12.11.69+273.57f087d] — 3 commits lên production
<!-- deploy-entry sha=57f087d18fd15548b53226b35c2b5eabce77f7c7 version=v2026.12.11.69+273.57f087d run=48784732374 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 19:42:04 GMT+7 (2026-12-11T12:42:04.306Z)
- **Commit deploy:** `57f087d18fd15548b53226b35c2b5eabce77f7c7` (ordinal 273)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48784732374 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 5 file thay đổi · +334 / −4 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `d7e62a0` (netlog) stage 5 filters search responsive polish and final audit [PRM-182]

**docs**

- `89c1cdc` (changelog) record successful Cloudflare deploy ccf6c10 [PRM-182] [skip ci]
- `57f087d` (techblog) diary source for NetLog V2 five-stage release [PRM-182]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| M | `coding.md` | 132 | 0 |
| A | `content/internal-techblog/0029-netlog-v2-five-stage-release-prm182.md` | 23 | 0 |
| M | `src/components/NetLogV2View.tsx` | 65 | 3 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |

## [v2026.12.11.68+270.ccf6c10] — 2 commits lên production
<!-- deploy-entry sha=ccf6c10e41a3ee6b82405dde2e2b7495cc8e36a0 version=v2026.12.11.68+270.ccf6c10 run=48784454684 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 19:40:14 GMT+7 (2026-12-11T12:40:14.091Z)
- **Commit deploy:** `ccf6c10e41a3ee6b82405dde2e2b7495cc8e36a0` (ordinal 270)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48784454684 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +333 / −28 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `ccf6c10` (netlog) stage 4 API client sync panel loading error empty states [PRM-182]

**docs**

- `e56fa10` (changelog) record successful Cloudflare deploy aec6c84 [PRM-182] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 31 | 0 |
| M | `src/components/NetLogV2View.tsx` | 142 | 27 |
| M | `src/lib/changelogData.generated.ts` | 90 | 1 |
| A | `src/lib/netlogClient.ts` | 70 | 0 |

## [v2026.12.11.67+268.aec6c84] — 2 commits lên production
<!-- deploy-entry sha=aec6c849c1746050e6444771e2c651826aae3dab version=v2026.12.11.67+268.aec6c84 run=48784090683 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 19:37:55 GMT+7 (2026-12-11T12:37:55.245Z)
- **Commit deploy:** `aec6c849c1746050e6444771e2c651826aae3dab` (ordinal 268)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48784090683 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +461 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `aec6c84` (netlog) stage 3 GAS backend and worker proxy for /net-log-v2 [PRM-182]

**docs**

- `4ab3152` (changelog) record successful Cloudflare deploy e014e65 [PRM-182] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| A | `gas/Code.gs` | 217 | 0 |
| A | `gas/README.md` | 53 | 0 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |
| M | `worker/index.ts` | 77 | 0 |

## [v2026.12.11.66+266.e014e65] — 2 commits lên production
<!-- deploy-entry sha=e014e65fd0fe17a3135b6c001c00ee0bc9f942be version=v2026.12.11.66+266.e014e65 run=48783854243 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 19:36:20 GMT+7 (2026-12-11T12:36:20.114Z)
- **Commit deploy:** `e014e65fd0fe17a3135b6c001c00ee0bc9f942be` (ordinal 266)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48783854243 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +220 / −5 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `e014e65` (netlog) stage 2 shared SSO session and Polar plan wiring [PRM-182]

**docs**

- `df5cfe5` (changelog) record successful Cloudflare deploy cd7efef [PRM-182] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 33 | 0 |
| M | `src/App.tsx` | 8 | 0 |
| M | `src/components/NetLogV2View.tsx` | 77 | 4 |
| M | `src/lib/changelogData.generated.ts` | 102 | 1 |

## [v2026.12.11.65+264.cd7efef] — 2 commits lên production
<!-- deploy-entry sha=cd7efefaa5ddfd7f46827670cdba86bea038ba1c version=v2026.12.11.65+264.cd7efef run=48783630555 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 19:34:54 GMT+7 (2026-12-11T12:34:54.625Z)
- **Commit deploy:** `cd7efefaa5ddfd7f46827670cdba86bea038ba1c` (ordinal 264)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48783630555 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 7 file thay đổi · +368 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `cd7efef` (netlog) stage 1 route shell types and empty state for /net-log-v2 [PRM-182]

**docs**

- `472a36e` (changelog) record successful Cloudflare deploy 3d09e28 [PRM-181] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 32 | 0 |
| M | `src/App.tsx` | 8 | 0 |
| A | `src/components/NetLogV2View.tsx` | 156 | 0 |
| M | `src/lib/changelogData.generated.ts` | 97 | 1 |
| M | `src/lib/seoEngine.ts` | 37 | 0 |
| A | `src/types/netlog.ts` | 37 | 0 |
| M | `src/types/notes.ts` | 1 | 0 |

## [v2026.12.11.64+262.3d09e28] — 3 commits lên production
<!-- deploy-entry sha=3d09e281e246a4b810f5bcfa59cac9e2194a746f version=v2026.12.11.64+262.3d09e28 run=48782888021 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 19:30:25 GMT+7 (2026-12-11T12:30:25.855Z)
- **Commit deploy:** `3d09e281e246a4b810f5bcfa59cac9e2194a746f` (ordinal 262)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48782888021 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 5 file thay đổi · +240 / −76 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `1abf898` (blog) remove alt-language section entirely, render once like notices [PRM-181]

**docs**

- `b0ab3b0` (changelog) record successful Cloudflare deploy 31f74de [PRM-181] [skip ci]
- `3d09e28` (techblog) diary source for alt-lang double removal [PRM-181]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| M | `coding.md` | 98 | 22 |
| A | `content/internal-techblog/0028-remove-blog-alt-lang-double-prm181.md` | 23 | 0 |
| M | `src/components/BlogView.tsx` | 5 | 53 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |

## [v2026.12.11.63+259.31f74de] — 2 commits lên production
<!-- deploy-entry sha=31f74deec0e54f19aae9689d983eeb898c3b9d77 version=v2026.12.11.63+259.31f74de run=48782728180 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 19:29:21 GMT+7 (2026-12-11T12:29:21.921Z)
- **Commit deploy:** `31f74deec0e54f19aae9689d983eeb898c3b9d77` (ordinal 259)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48782728180 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +147 / −2 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `31f74de` (blog) hide alt-language section when VI/EN bodies are identical [PRM-181]

**docs**

- `7c1eb27` (changelog) record successful Cloudflare deploy dcf7e4e [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 47 | 0 |
| M | `src/components/BlogView.tsx` | 11 | 1 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |

## [v2026.12.11.62+257.dcf7e4e] — 2 commits lên production
<!-- deploy-entry sha=dcf7e4ecbe67284a3506a96cad8a1c5e2912dd20 version=v2026.12.11.62+257.dcf7e4e run=48782117897 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 19:25:21 GMT+7 (2026-12-11T12:25:21.277Z)
- **Commit deploy:** `dcf7e4ecbe67284a3506a96cad8a1c5e2912dd20` (ordinal 257)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48782117897 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +237 / −3 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `eaf616d` (changelog) record successful Cloudflare deploy 45eb260 [PRM-180] [skip ci]
- `dcf7e4e` (rules) require production links block in every pp/bb/final report

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 38 | 2 |
| M | `changelog.md` | 42 | 0 |
| M | `src/lib/changelogData.generated.ts` | 157 | 1 |

## [v2026.12.11.61+255.45eb260] — 3 commits lên production
<!-- deploy-entry sha=45eb260c9266f15540551935bfa7f30d7e155660 version=v2026.12.11.61+255.45eb260 run=48779925556 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 19:11:34 GMT+7 (2026-12-11T12:11:34.522Z)
- **Commit deploy:** `45eb260c9266f15540551935bfa7f30d7e155660` (ordinal 255)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48779925556 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 15 file thay đổi · +1369 / −10 dòng · 1 binary
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `d4025bc` (content) add bilingual iPhone Duo blog and press release for PinNote [PRM-180]

**docs**

- `b3a5967` (changelog) record successful Cloudflare deploy 4f36439 [PRM-179] [skip ci]
- `45eb260` (techblog) diary source for iPhone Duo bilingual content [PRM-180]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 415 | 0 |
| A | `content/blog/pinnote-iphone-duo-note-taking-app.vi-en.md` | 189 | 0 |
| A | `content/internal-techblog/0027-pinnote-iphone-duo-bilingual-content-prm180.md` | 29 | 0 |
| A | `content/notices/pinnote-iphone-duo-press-release.vi-en.md` | 97 | 0 |
| A | `public/og/pinnote-iphone-duo-note-taking-app.png` | binary | binary |
| M | `public/sitemap.xml` | 6 | 0 |
| M | `scripts/og-routes.json` | 10 | 0 |
| M | `src/assets/og-manifest.ts` | 1 | 0 |
| A | `src/content/blog-pinnote-iphone-duo-note-taking-app.en.md` | 152 | 0 |
| A | `src/content/blog-pinnote-iphone-duo-note-taking-app.md` | 152 | 0 |
| M | `src/lib/adminStore.ts` | 110 | 7 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `src/lib/seoEngine.ts` | 118 | 2 |
| M | `src/lib/sitemapTree.ts` | 1 | 0 |

## [v2026.12.11.60+252.4f36439] — 2 commits lên production
<!-- deploy-entry sha=4f36439f74a1d489b263e7df42d2e3dbbc995782 version=v2026.12.11.60+252.4f36439 run=48681688502 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 07:27:44 GMT+7 (2026-12-11T00:27:44.066Z)
- **Commit deploy:** `4f36439f74a1d489b263e7df42d2e3dbbc995782` (ordinal 252)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48681688502 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +146 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `36d6ec8` (changelog) record successful Cloudflare deploy e243b26 [PRM-179] [skip ci]
- `4f36439` (techblog) diary source for checkout default daily-limit [PRM-179]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| A | `content/internal-techblog/0026-checkout-default-daily-limit-prm179.md` | 32 | 0 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |

## [v2026.12.11.59+250.e243b26] — 2 commits lên production
<!-- deploy-entry sha=e243b261a32d231dc6479da8341f6f77df8aef7c version=v2026.12.11.59+250.e243b26 run=48681587384 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 07:27:00 GMT+7 (2026-12-11T00:27:00.421Z)
- **Commit deploy:** `e243b261a32d231dc6479da8341f6f77df8aef7c` (ordinal 250)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48681587384 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +234 / −3 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `e243b26` (checkout) default to daily-limit while flash window is open and surface admin entitlement [PRM-179]

**docs**

- `e78ea15` (changelog) record successful Cloudflare deploy 8655bb6 [PRM-179] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 34 | 0 |
| M | `coding.md` | 73 | 0 |
| M | `src/components/CheckoutView.tsx` | 18 | 2 |
| M | `src/lib/changelogData.generated.ts` | 109 | 1 |

## [v2026.12.11.58+248.8655bb6] — 3 commits lên production
<!-- deploy-entry sha=8655bb685ab2ed7fa61f46ebae09b8cfd47240ca version=v2026.12.11.58+248.8655bb6 run=48681326384 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 07:25:24 GMT+7 (2026-12-11T00:25:24.971Z)
- **Commit deploy:** `8655bb685ab2ed7fa61f46ebae09b8cfd47240ca` (ordinal 248)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48681326384 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 7 file thay đổi · +581 / −80 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `bf66408` (pricing) polish scannable US English descriptions across all PinNote Pro plans [PRM-179]

**docs**

- `9e10389` (changelog) record successful Cloudflare deploy c752c1f [PRM-172] [skip ci]
- `8655bb6` (techblog) diary source for PinNote Pro plan copy polish [PRM-179]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 29 | 0 |
| M | `coding.md` | 337 | 0 |
| A | `content/internal-techblog/0025-plan-copy-polish-prm179.md` | 33 | 0 |
| M | `src/components/CheckoutView.tsx` | 2 | 0 |
| M | `src/components/ProUpgradeView.tsx` | 43 | 68 |
| M | `src/lib/changelogData.generated.ts` | 78 | 1 |
| M | `src/lib/pricingCatalog.ts` | 59 | 11 |

## [v2026.12.11.57+245.c752c1f] — 2 commits lên production
<!-- deploy-entry sha=c752c1f2dd7faccc1a74c91b692027b58443788f version=v2026.12.11.57+245.c752c1f run=48680129309 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 07:17:14 GMT+7 (2026-12-11T00:17:14.548Z)
- **Commit deploy:** `c752c1f2dd7faccc1a74c91b692027b58443788f` (ordinal 245)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48680129309 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +180 / −9 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `c752c1f` (cache) enforce no-cache header for sw.js shell [PRM-172]

**docs**

- `7bfec29` (changelog) record successful Cloudflare deploy 2baaef2 [PRM-172] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 38 | 0 |
| M | `public/_headers` | 9 | 8 |
| M | `src/lib/changelogData.generated.ts` | 133 | 1 |

## [v2026.12.11.56+243.2baaef2] — 3 commits lên production
<!-- deploy-entry sha=2baaef2157a941b1dba4f09ee56fee38df8b5c9e version=v2026.12.11.56+243.2baaef2 run=48679824608 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 07:15:25 GMT+7 (2026-12-11T00:15:25.363Z)
- **Commit deploy:** `2baaef2157a941b1dba4f09ee56fee38df8b5c9e` (ordinal 243)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48679824608 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 11 file thay đổi · +1332 / −60 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `ef716f4` (cache) prevent and recover stale dynamic module chunk errors like WordBreakGame [PRM-172]

**docs**

- `5a309bd` (changelog) record successful Cloudflare deploy 2dcbf4d [PRM-155] [skip ci]
- `2baaef2` (techblog) diary source for stale chunk recovery [PRM-172]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 802 | 0 |
| A | `content/internal-techblog/0021-stale-chunk-recovery-prm172.md` | 67 | 0 |
| M | `public/_headers` | 14 | 0 |
| M | `public/sw.js` | 19 | 15 |
| M | `src/App.tsx` | 30 | 18 |
| A | `src/components/ChunkErrorBoundary.tsx` | 81 | 0 |
| M | `src/lib/changelogData.generated.ts` | 97 | 1 |
| A | `src/lib/lazyChunk.ts` | 109 | 0 |
| M | `src/main.tsx` | 61 | 26 |
| M | `vite.config.ts` | 20 | 0 |

## [v2026.12.11.55+240.2dcbf4d] — 3 commits lên production
<!-- deploy-entry sha=2dcbf4d1b6590b7eedb7fabf508e27beede6c71a version=v2026.12.11.55+240.2dcbf4d run=48679055646 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 07:10:22 GMT+7 (2026-12-11T00:10:22.435Z)
- **Commit deploy:** `2dcbf4d1b6590b7eedb7fabf508e27beede6c71a` (ordinal 240)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48679055646 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 5 file thay đổi · +322 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `0741c06` (home) add 3 featured product CTA banners on landing page [PRM-155][PRM-171]

**docs**

- `cd2bb04` (changelog) record successful Cloudflare deploy dff1877 [PRM-169] [skip ci]
- `2dcbf4d` (techblog) diary source for 3 product CTA banners [PRM-155][PRM-171]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 27 | 0 |
| M | `coding.md` | 128 | 0 |
| A | `content/internal-techblog/0023-three-product-cta-banners-prm155.md` | 40 | 0 |
| M | `src/components/HomeLandingView.tsx` | 58 | 0 |
| M | `src/lib/changelogData.generated.ts` | 69 | 1 |

## [v2026.12.11.54+237.dff1877] — 2 commits lên production
<!-- deploy-entry sha=dff18777644fdc1a311273445c5818a7bd54de97 version=v2026.12.11.54+237.dff1877 run=48678532111 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 07:06:40 GMT+7 (2026-12-11T00:06:40.981Z)
- **Commit deploy:** `dff18777644fdc1a311273445c5818a7bd54de97` (ordinal 237)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48678532111 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +518 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `42ac934` (changelog) record successful Cloudflare deploy fea5ae2 [PRM-170] [skip ci]
- `dff1877` (techblog) diary sources for Lights restore and English-first press release [PRM-169][PRM-170]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 76 | 0 |
| A | `content/internal-techblog/0023-lights-on-off-restore-prm169.md` | 40 | 0 |
| A | `content/internal-techblog/0024-english-first-press-release-prm170.md` | 42 | 0 |
| M | `src/lib/changelogData.generated.ts` | 360 | 1 |

## [v2026.12.11.53+235.fea5ae2] — 2 commits lên production
<!-- deploy-entry sha=fea5ae22e41e4c8f8cab911a79cfcf1c70b6e941 version=v2026.12.11.53+235.fea5ae2 run=48678386928 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 07:05:49 GMT+7 (2026-12-11T00:05:49.503Z)
- **Commit deploy:** `fea5ae22e41e4c8f8cab911a79cfcf1c70b6e941` (ordinal 235)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48678386928 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 50 file thay đổi · +1452 / −140 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `fea5ae2` (copy) US English-first product scope and official press release [PRM-170]

**docs**

- `dd4b988` (changelog) record successful Cloudflare deploy 2f43b9c [PRM-169] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 1161 | 0 |
| M | `index.html` | 12 | 12 |
| M | `src/App.tsx` | 33 | 55 |
| M | `src/components/AdminZoneView.tsx` | 2 | 2 |
| M | `src/components/AuthView.tsx` | 2 | 2 |
| M | `src/components/BackupView.tsx` | 1 | 1 |
| M | `src/components/BlogView.tsx` | 1 | 1 |
| M | `src/components/BrandAdReportView.tsx` | 2 | 2 |
| M | `src/components/BrandIdentityView.tsx` | 3 | 3 |
| M | `src/components/BrandScreenPreviews.tsx` | 1 | 1 |
| M | `src/components/CheckoutView.tsx` | 2 | 2 |
| M | `src/components/DeveloperApiView.tsx` | 1 | 1 |
| M | `src/components/ExtensionWelcomeView.tsx` | 1 | 1 |
| M | `src/components/FocusCanvas.tsx` | 1 | 1 |
| M | `src/components/GoogleSignInButton.tsx` | 3 | 3 |
| M | `src/components/InnerPeaceView.tsx` | 1 | 1 |
| M | `src/components/LabubuPetCuddle.tsx` | 1 | 1 |
| M | `src/components/MarkdownSlashEditor.tsx` | 1 | 1 |
| M | `src/components/NotePrintModal.tsx` | 1 | 1 |
| M | `src/components/PetClubView.tsx` | 1 | 1 |
| M | `src/components/PricingLivePreview.tsx` | 1 | 1 |
| M | `src/components/ProUpgradeView.tsx` | 2 | 2 |
| M | `src/components/PublicDiscoveryView.tsx` | 1 | 1 |
| M | `src/components/ReceiptModal.tsx` | 1 | 1 |
| M | `src/components/RetentionExchangeSection.tsx` | 1 | 1 |
| M | `src/components/RetentionHud.tsx` | 1 | 1 |
| M | `src/components/SandboxRoleSwitcher.tsx` | 1 | 1 |
| M | `src/components/SmartBreadcrumb.tsx` | 4 | 4 |
| M | `src/components/SponsorBanner.tsx` | 1 | 1 |
| M | `src/components/SyncStatusModal.tsx` | 1 | 1 |
| M | `src/components/ThemesView.tsx` | 1 | 1 |
| M | `src/components/UserGuideView.tsx` | 2 | 2 |
| M | `src/components/WordBreakGame.tsx` | 1 | 1 |
| M | `src/components/admin/AdminAnalyticsPanel.tsx` | 3 | 3 |
| M | `src/components/admin/AdminApiOpsTab.tsx` | 1 | 1 |
| M | `src/components/admin/AdminChangelogTechOps.tsx` | 3 | 3 |
| M | `src/components/admin/AdminContentStudioTab.tsx` | 1 | 1 |
| M | `src/components/admin/AdminDirectAdsTab.tsx` | 2 | 2 |
| M | `src/components/admin/AdminPromoCodesTab.tsx` | 4 | 4 |
| M | `src/components/admin/AdminRouteTrackingTab.tsx` | 1 | 1 |
| M | `src/components/admin/AdminSeoInsightsTab.tsx` | 2 | 2 |
| M | `src/components/admin/AdminSitemapTab.tsx` | 1 | 1 |
| M | `src/components/admin/AdminTechBlogTab.tsx` | 1 | 1 |
| M | `src/components/admin/AdminUsersPayments.tsx` | 2 | 2 |
| M | `src/lib/adminStore.ts` | 50 | 4 |
| M | `src/lib/changelogData.generated.ts` | 96 | 1 |
| M | `src/lib/demographics.ts` | 1 | 1 |
| M | `src/lib/googleAuth.ts` | 1 | 1 |
| M | `src/main.tsx` | 2 | 2 |

## [v2026.12.11.52+233.2f43b9c] — 2 commits lên production
<!-- deploy-entry sha=2f43b9c75a32d5388f7d53f2c82eee2ee3f424f1 version=v2026.12.11.52+233.2f43b9c run=48677697952 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 07:01:21 GMT+7 (2026-12-11T00:01:21.256Z)
- **Commit deploy:** `2f43b9c75a32d5388f7d53f2c82eee2ee3f424f1` (ordinal 233)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48677697952 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +829 / −4 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `2f43b9c` (inner-peace) restore legacy Lights On/Off feature from Desktop/stillhere [PRM-169]

**docs**

- `694ef38` (changelog) record successful Cloudflare deploy 3512808 [PRM-168] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 27 | 0 |
| M | `coding.md` | 421 | 0 |
| M | `src/components/InnerPeaceView.tsx` | 286 | 3 |
| M | `src/index.css` | 18 | 0 |
| M | `src/lib/changelogData.generated.ts` | 69 | 1 |
| M | `src/lib/innerPeace/copy.ts` | 8 | 0 |

## [v2026.12.11.51+231.3512808] — 2 commits lên production
<!-- deploy-entry sha=3512808eb58ad4e415b496b042850ec0244db9b3 version=v2026.12.11.51+231.3512808 run=48677418662 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 06:59:28 GMT+7 (2026-12-10T23:59:28.657Z)
- **Commit deploy:** `3512808eb58ad4e415b496b042850ec0244db9b3` (ordinal 231)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48677418662 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +206 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `4860891` (changelog) record successful Cloudflare deploy 51cff47 [PRM-167] [skip ci]
- `3512808` (agents) retire legacy /focus protection rule, English-first product scope [PRM-168]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 29 | 0 |
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 63 | 0 |
| M | `src/lib/changelogData.generated.ts` | 82 | 1 |

## [v2026.12.11.50+229.51cff47] — 3 commits lên production
<!-- deploy-entry sha=51cff47c35bedd9bc0127f5c6af7c44b8b5cfcc1 version=v2026.12.11.50+229.51cff47 run=48675580193 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 06:47:12 GMT+7 (2026-12-10T23:47:12.549Z)
- **Commit deploy:** `51cff47c35bedd9bc0127f5c6af7c44b8b5cfcc1` (ordinal 229)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48675580193 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 5 file thay đổi · +225 / −3 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `40a193c` (changelog) record successful Cloudflare deploy 5167650 [PRM-166] [skip ci]
- `51cff47` (techblog) diary source for Google SSO popupRedirectResolver hotfix [PRM-167]

**hotfix**

- `584dacd` (auth) restore working Firebase popup SSO — add missing popupRedirectResolver [PRM-167]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 77 | 0 |
| A | `content/internal-techblog/0022-google-sso-popupresolver-hotfix-prm167.md` | 43 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `src/lib/googleAuth.ts` | 16 | 2 |

## [v2026.12.11.49+226.5167650] — 2 commits lên production
<!-- deploy-entry sha=5167650e936503117bcf83853205213814317d28 version=v2026.12.11.49+226.5167650 run=48674943895 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 06:42:55 GMT+7 (2026-12-10T23:42:55.057Z)
- **Commit deploy:** `5167650e936503117bcf83853205213814317d28` (ordinal 226)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48674943895 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +140 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `d9d9efa` (changelog) record successful Cloudflare deploy fab9fbf [PRM-166] [skip ci]
- `5167650` (techblog) diary source for shell utility bar removal [PRM-166]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| A | `content/internal-techblog/0021-shell-utility-bar-removal-prm166.md` | 41 | 0 |
| M | `src/lib/changelogData.generated.ts` | 69 | 1 |

## [v2026.12.11.48+224.fab9fbf] — 2 commits lên production
<!-- deploy-entry sha=fab9fbf926688638a6534e5999c954d13f0e20e9 version=v2026.12.11.48+224.fab9fbf run=48674689325 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 06:41:24 GMT+7 (2026-12-10T23:41:24.215Z)
- **Commit deploy:** `fab9fbf926688638a6534e5999c954d13f0e20e9` (ordinal 224)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48674689325 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +324 / −6 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**refactor**

- `fab9fbf` (shell) remove second desktop utility bar outside /focus, sync icon in main header [PRM-166]

**docs**

- `74f10e6` (changelog) record successful Cloudflare deploy 3ff9a38 [PRM-164] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 40 | 0 |
| M | `coding.md` | 96 | 0 |
| M | `src/App.tsx` | 40 | 5 |
| M | `src/lib/changelogData.generated.ts` | 148 | 1 |

## [v2026.12.11.47+222.3ff9a38] — 4 commits lên production
<!-- deploy-entry sha=3ff9a38434503dcb8f4dee3f68cd0672ca12002f version=v2026.12.11.47+222.3ff9a38 run=48673780531 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 06:35:58 GMT+7 (2026-12-10T23:35:58.913Z)
- **Commit deploy:** `3ff9a38434503dcb8f4dee3f68cd0672ca12002f` (ordinal 222)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48673780531 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 4 commit · 12 file thay đổi · +473 / −28 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**perf**

- `c786a57` (ui) mobile-first lazy loading, passive listeners, and typography wrapping [PRM-164]
- `a6a8f2a` (ui) optimize PC, MacBook, tablet, and dual-pane layout, speed, and typography [PRM-165]

**docs**

- `66e2754` (changelog) record successful Cloudflare deploy 6409cf8 [PRM-163] [skip ci]
- `3ff9a38` (techblog) diary sources for mobile lazy loading and non-mobile measure [PRM-164][PRM-165]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 285 | 0 |
| A | `content/internal-techblog/0019-mobile-lazy-loading-prm164.md` | 17 | 0 |
| A | `content/internal-techblog/0020-nonmobile-layout-measure-prm165.md` | 17 | 0 |
| M | `src/App.tsx` | 33 | 21 |
| M | `src/components/AuthView.tsx` | 3 | 0 |
| M | `src/components/BlogView.tsx` | 8 | 2 |
| M | `src/components/MarkdownRenderer.tsx` | 1 | 1 |
| M | `src/components/MarkdownSlashEditor.tsx` | 4 | 2 |
| M | `src/components/UserGuideView.tsx` | 3 | 1 |
| M | `src/index.css` | 13 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |

## [v2026.12.11.46+218.6409cf8] — 2 commits lên production
<!-- deploy-entry sha=6409cf8b1e56266bcbe31b02eff7c03b14362db6 version=v2026.12.11.46+218.6409cf8 run=48673426087 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 06:33:25 GMT+7 (2026-12-10T23:33:25.953Z)
- **Commit deploy:** `6409cf8b1e56266bcbe31b02eff7c03b14362db6` (ordinal 218)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48673426087 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +139 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `ed2cfbc` (changelog) record successful Cloudflare deploy 97962f3 [PRM-163] [skip ci]
- `6409cf8` (techblog) diary source for security/SSO/perf audit [PRM-163]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 33 | 0 |
| A | `content/internal-techblog/0018-audit-security-sso-perf-prm163.md` | 19 | 0 |
| M | `src/lib/changelogData.generated.ts` | 87 | 1 |

## [v2026.12.11.45+216.97962f3] — 2 commits lên production
<!-- deploy-entry sha=97962f30abc48459c6a6743413ff785f0a05b7e2 version=v2026.12.11.45+216.97962f3 run=48673289885 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 06:32:32 GMT+7 (2026-12-10T23:32:32.670Z)
- **Commit deploy:** `97962f30abc48459c6a6743413ff785f0a05b7e2` (ordinal 216)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48673289885 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 7 file thay đổi · +372 / −10 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `5f7cb8c` (changelog) record successful Cloudflare deploy 552dc57 [PRM-162] [skip ci]

**audit**

- `97962f3` (security-sso-perf) full-stack security, Google SSO, and performance audit with permanent guardrails [PRM-163]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 83 | 0 |
| A | `docs/audit-security-sso-perf-prm163.md` | 166 | 0 |
| A | `migrations/0008_expression_indexes.sql` | 10 | 0 |
| A | `public/_headers` | 13 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `worker/index.ts` | 11 | 9 |

## [v2026.12.11.44+214.552dc57] — 2 commits lên production
<!-- deploy-entry sha=552dc57096205d2e19a2aa8ed57fdfc9e3d4017b version=v2026.12.11.44+214.552dc57 run=48671872107 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 06:23:51 GMT+7 (2026-12-10T23:23:51.366Z)
- **Commit deploy:** `552dc57096205d2e19a2aa8ed57fdfc9e3d4017b` (ordinal 214)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48671872107 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +166 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `10bf0a0` (changelog) record successful Cloudflare deploy d78a2fc [PRM-157] [skip ci]
- `552dc57` (agents) add bb shortcut - verify undeployed files and sync local when all live [PRM-162]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 56 | 0 |
| M | `changelog.md` | 29 | 0 |
| M | `src/lib/changelogData.generated.ts` | 81 | 1 |

## [v2026.12.11.43+212.d78a2fc] — 2 commits lên production
<!-- deploy-entry sha=d78a2fc78b9714f3cb3627d4d025ecbf8ecb305c version=v2026.12.11.43+212.d78a2fc run=48671225241 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 06:19:53 GMT+7 (2026-12-10T23:19:53.435Z)
- **Commit deploy:** `d78a2fc78b9714f3cb3627d4d025ecbf8ecb305c` (ordinal 212)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48671225241 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +245 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `7571769` (changelog) record successful Cloudflare deploy 0f12cbf [PRM-161] [skip ci]
- `d78a2fc` (techblog) posts #14-17 mobile SSO, pet-club seam, changelog counter, layout architecture [PRM-157][PRM-158][PRM-159][PRM-160]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| A | `content/internal-techblog/0014-mobile-google-sso-p0-popup-first-prm159.md` | 37 | 0 |
| A | `content/internal-techblog/0015-pet-club-entitlement-seam-states-prm160.md` | 36 | 0 |
| A | `content/internal-techblog/0016-changelog-counter-single-source-prm157.md` | 35 | 0 |
| A | `content/internal-techblog/0017-layout-architecture-pet-club-primitives-prm158.md` | 38 | 0 |
| M | `src/lib/changelogData.generated.ts` | 69 | 1 |

## [v2026.12.11.42+210.0f12cbf] — 2 commits lên production
<!-- deploy-entry sha=0f12cbfc51cf6f5cbb03f13f0acc1c47bfd5d579 version=v2026.12.11.42+210.0f12cbf run=48670940829 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 06:18:05 GMT+7 (2026-12-10T23:18:05.442Z)
- **Commit deploy:** `0f12cbfc51cf6f5cbb03f13f0acc1c47bfd5d579` (ordinal 210)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48670940829 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +168 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `014bf8c` (changelog) record successful Cloudflare deploy 15b8cf2 [PRM-158] [skip ci]

**chore**

- `0f12cbf` (pet-club) configure live Polar VIP pass products (/) [PRM-161]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 34 | 0 |
| M | `coding.md` | 38 | 0 |
| M | `src/lib/changelogData.generated.ts` | 93 | 1 |
| M | `wrangler.jsonc` | 3 | 0 |

## [v2026.12.11.41+208.15b8cf2] — 2 commits lên production
<!-- deploy-entry sha=15b8cf284341f55d1f58c7e82098eb9560b8c1ac version=v2026.12.11.41+208.15b8cf2 run=48670392522 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 06:14:50 GMT+7 (2026-12-10T23:14:50.154Z)
- **Commit deploy:** `15b8cf284341f55d1f58c7e82098eb9560b8c1ac` (ordinal 208)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48670392522 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 8 file thay đổi · +787 / −15 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**refactor**

- `15b8cf2` (layout) extract pet-club layout architecture into shared primitives, document on branding [PRM-158]

**docs**

- `715f124` (changelog) record successful Cloudflare deploy 3252e03 [PRM-157] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 290 | 0 |
| M | `src/components/BrandIdentityView.tsx` | 120 | 0 |
| M | `src/components/HomeLandingView.tsx` | 13 | 12 |
| A | `src/components/layout/SiteLayout.tsx` | 164 | 0 |
| M | `src/lib/changelogData.generated.ts` | 96 | 1 |
| A | `src/lib/layoutArchitecture.ts` | 69 | 0 |
| M | `src/lib/seoEngine.ts` | 3 | 2 |

## [v2026.12.11.40+206.3252e03] — 2 commits lên production
<!-- deploy-entry sha=3252e036cb6d9122318ea52a684103ce2075c6ed version=v2026.12.11.40+206.3252e03 run=48669910965 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 06:11:52 GMT+7 (2026-12-10T23:11:52.660Z)
- **Commit deploy:** `3252e036cb6d9122318ea52a684103ce2075c6ed` (ordinal 206)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48669910965 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +331 / −33 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `3252e03` (changelog) footer counter uses shared public builder, shows true total [PRM-157]

**docs**

- `a000868` (changelog) record successful Cloudflare deploy 10c3950 [PRM-160] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 122 | 0 |
| M | `src/App.tsx` | 9 | 4 |
| M | `src/components/ChangelogView.tsx` | 11 | 28 |
| M | `src/lib/changelogData.generated.ts` | 96 | 1 |
| A | `src/lib/publicChangelog.ts` | 61 | 0 |

## [v2026.12.11.39+204.10c3950] — 2 commits lên production
<!-- deploy-entry sha=10c3950f41cadcbccdb02ebf87abb0aa107e799c version=v2026.12.11.39+204.10c3950 run=48669763774 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 06:11:00 GMT+7 (2026-12-10T23:11:00.765Z)
- **Commit deploy:** `10c3950f41cadcbccdb02ebf87abb0aa107e799c` (ordinal 204)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48669763774 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +422 / −3 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `10c3950` (pet-club) harden Polar entitlement seam states, keep Free daily [PRM-160]

**docs**

- `bb04862` (changelog) record successful Cloudflare deploy 944aab3 [PRM-159] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 33 | 0 |
| M | `coding.md` | 195 | 0 |
| M | `src/App.tsx` | 1 | 0 |
| M | `src/components/PetClubView.tsx` | 46 | 2 |
| M | `src/lib/changelogData.generated.ts` | 102 | 1 |
| M | `src/lib/petClub/storage.ts` | 45 | 0 |

## [v2026.12.11.38+202.944aab3] — 2 commits lên production
<!-- deploy-entry sha=944aab3a41ce9c304cd9632bf7ca8e1f28976bd8 version=v2026.12.11.38+202.944aab3 run=48669574193 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 06:09:48 GMT+7 (2026-12-10T23:09:48.448Z)
- **Commit deploy:** `944aab3a41ce9c304cd9632bf7ca8e1f28976bd8` (ordinal 202)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48669574193 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 7 file thay đổi · +1100 / −67 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `944aab3` (auth) popup-first mobile Google SSO + redirect settlement race [PRM-159]

**docs**

- `0943df3` (changelog) record successful Cloudflare deploy fba95ca [PRM-156] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 81 | 0 |
| M | `coding.md` | 427 | 0 |
| M | `src/App.tsx` | 17 | 7 |
| M | `src/lib/authRole.ts` | 1 | 0 |
| M | `src/lib/changelogData.generated.ts` | 390 | 1 |
| M | `src/lib/googleAuth.ts` | 180 | 58 |
| M | `worker/index.ts` | 4 | 1 |

## [v2026.12.11.37+200.fba95ca] — 2 commits lên production
<!-- deploy-entry sha=fba95ca8420df84271d505bd1e4ff9d396f51fac version=v2026.12.11.37+200.fba95ca run=48667448104 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 05:56:56 GMT+7 (2026-12-10T22:56:56.960Z)
- **Commit deploy:** `fba95ca8420df84271d505bd1e4ff9d396f51fac` (ordinal 200)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48667448104 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 55 file thay đổi · +2908 / −263 dòng · 38 binary
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `fba95ca` (og) upgrade OG image system v2 (34 covers, WCAG AAA, static per-route stubs), public blog post, smart-jump fix [PRM-156]

**docs**

- `301e291` (changelog) record successful Cloudflare deploy e381893 [PRM-155] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 46 | 0 |
| M | `coding.md` | 1417 | 0 |
| A | `content/internal-techblog/0014-og-image-v2-smart-jump-prm156.md` | 30 | 0 |
| M | `index.html` | 10 | 4 |
| M | `public/og/app-ghi-chu-cho-iphone-duo.png` | binary | binary |
| M | `public/og/app-thich-hop-voi-iphone-duo.png` | binary | binary |
| M | `public/og/blog.png` | binary | binary |
| A | `public/og/branding-identity.png` | binary | binary |
| A | `public/og/changelog.png` | binary | binary |
| A | `public/og/checkout.png` | binary | binary |
| A | `public/og/chrome-extension.png` | binary | binary |
| M | `public/og/dang-ky-polar-sh-o-viet-nam.png` | binary | binary |
| A | `public/og/developers.png` | binary | binary |
| A | `public/og/features.png` | binary | binary |
| M | `public/og/google-sign-in-unauthorized-domain-production.png` | binary | binary |
| A | `public/og/guides-chrome-extension-quick-capture-workflow.png` | binary | binary |
| A | `public/og/guides-install-pinnote-pwa-iphone-ipad.png` | binary | binary |
| A | `public/og/guides-lightweight-alternative-to-heavy-note-apps.png` | binary | binary |
| A | `public/og/guides-remote-expat-productivity-ho-chi-minh-city.png` | binary | binary |
| A | `public/og/guides.png` | binary | binary |
| A | `public/og/home.png` | binary | binary |
| A | `public/og/nang-cap-og-image-1200x630-cho-pinnote.png` | binary | binary |
| A | `public/og/pet-club.png` | binary | binary |
| A | `public/og/pricing.png` | binary | binary |
| A | `public/og/templates-chrome-research-web-clipper.png` | binary | binary |
| A | `public/og/templates-daily-pinned-priorities.png` | binary | binary |
| A | `public/og/templates-hcmc-expat-arrival-checklist.png` | binary | binary |
| A | `public/og/templates-ipad-iphone-duo-comparison.png` | binary | binary |
| A | `public/og/templates-lightweight-notion-alternative-inbox.png` | binary | binary |
| A | `public/og/templates-sprint-meeting-scratchpad.png` | binary | binary |
| A | `public/og/templates.png` | binary | binary |
| M | `public/og/ung-dung-note-cho-duo-iphone.png` | binary | binary |
| A | `public/og/user-guide-admin.png` | binary | binary |
| A | `public/og/user-guide-free.png` | binary | binary |
| A | `public/og/user-guide-guest.png` | binary | binary |
| A | `public/og/user-guide-paid.png` | binary | binary |
| A | `public/og/user-guide.png` | binary | binary |
| A | `public/og/word-break.png` | binary | binary |
| M | `public/sitemap.xml` | 6 | 0 |
| M | `scripts/build-cloudflare-pages.mjs` | 67 | 1 |
| A | `scripts/fonts/BeVietnamPro-Bold.ttf` | binary | binary |
| A | `scripts/fonts/BeVietnamPro-Medium.ttf` | binary | binary |
| A | `scripts/fonts/BeVietnamPro-SemiBold.ttf` | binary | binary |
| A | `scripts/fonts/JetBrainsMono-Medium.ttf` | binary | binary |
| M | `scripts/generate_og_images.py` | 538 | 218 |
| A | `scripts/og-routes.json` | 342 | 0 |
| M | `src/assets/og-manifest.ts` | 28 | 0 |
| M | `src/components/HomeLandingView.tsx` | 1 | 1 |
| A | `src/content/blog-nang-cap-og-image-1200x630-cho-pinnote.en.md` | 50 | 0 |
| A | `src/content/blog-nang-cap-og-image-1200x630-cho-pinnote.md` | 50 | 0 |
| M | `src/lib/adminStore.ts` | 21 | 0 |
| M | `src/lib/changelogData.generated.ts` | 181 | 1 |
| M | `src/lib/ogImages.ts` | 37 | 1 |
| M | `src/lib/seoEngine.ts` | 28 | 8 |
| M | `src/lib/smartJump.ts` | 56 | 29 |

## [v2026.12.11.36+198.e381893] — 3 commits lên production
<!-- deploy-entry sha=e381893df52cd733ec32d7d03abab593ede988aa version=v2026.12.11.36+198.e381893 run=48665946769 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 05:47:57 GMT+7 (2026-12-10T22:47:57.267Z)
- **Commit deploy:** `e381893df52cd733ec32d7d03abab593ede988aa` (ordinal 198)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48665946769 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 19 file thay đổi · +3302 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `4f40b66` (inner-peace) port Focus Garden to public /inner-peace with quiet-session rebrand [PRM-155]

**docs**

- `ccfa067` (changelog) record successful Cloudflare deploy 975b3de [PRM-154] [skip ci]
- `e381893` (techblog) post #13 inner-peace port [PRM-155]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 27 | 0 |
| M | `coding.md` | 1788 | 0 |
| A | `content/internal-techblog/0013-inner-peace-port-prm155.md` | 28 | 0 |
| A | `content/internal-techblog/0013-terminal-excerpt.txt` | 25 | 0 |
| M | `public/robots.txt` | 1 | 0 |
| M | `public/sitemap.xml` | 6 | 0 |
| M | `src/App.tsx` | 9 | 0 |
| A | `src/components/InnerPeaceView.tsx` | 640 | 0 |
| M | `src/components/SmartBreadcrumb.tsx` | 2 | 0 |
| M | `src/lib/changelogData.generated.ts` | 69 | 1 |
| A | `src/lib/innerPeace/copy.ts` | 103 | 0 |
| A | `src/lib/innerPeace/engine.ts` | 254 | 0 |
| A | `src/lib/innerPeace/storage.ts` | 250 | 0 |
| A | `src/lib/innerPeace/treeArt.ts` | 48 | 0 |
| M | `src/lib/routeTracking.ts` | 1 | 0 |
| M | `src/lib/seoEngine.ts` | 48 | 0 |
| M | `src/lib/sitemapTree.ts` | 1 | 0 |
| M | `src/lib/storageAdapter.ts` | 1 | 0 |
| M | `src/types/notes.ts` | 1 | 0 |

## [v2026.12.11.35+195.975b3de] — 2 commits lên production
<!-- deploy-entry sha=975b3de6c5aa9a99167d71e1f98b1e20a8a98d6d version=v2026.12.11.35+195.975b3de run=48665216634 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 05:43:51 GMT+7 (2026-12-10T22:43:51.845Z)
- **Commit deploy:** `975b3de6c5aa9a99167d71e1f98b1e20a8a98d6d` (ordinal 195)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48665216634 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +226 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `2b9f240` (changelog) record successful Cloudflare deploy 6bacfe0 [PRM-154] [skip ci]
- `975b3de` (techblog) post #12 pet-club Polar payment seam [PRM-154]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 39 | 0 |
| A | `content/internal-techblog/0012-pet-club-polar-payment-prm154.md` | 26 | 0 |
| A | `content/internal-techblog/0012-terminal-excerpt.txt` | 23 | 0 |
| M | `src/lib/changelogData.generated.ts` | 138 | 1 |

## [v2026.12.11.34+193.6bacfe0] — 2 commits lên production
<!-- deploy-entry sha=6bacfe0b4efc3e32d116749caca6b702eec226c9 version=v2026.12.11.34+193.6bacfe0 run=48665123055 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 05:43:15 GMT+7 (2026-12-10T22:43:15.048Z)
- **Commit deploy:** `6bacfe0b4efc3e32d116749caca6b702eec226c9` (ordinal 193)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48665123055 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 13 file thay đổi · +1044 / −28 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `6bacfe0` (pet-club) wire real Polar payments via storage.ts seam — Free daily play + VIP passes $14/$24 [PRM-154]

**docs**

- `541cbfe` (changelog) record successful Cloudflare deploy 0cf5391 [PRM-153] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.env.example` | 2 | 0 |
| M | `changelog.md` | 29 | 0 |
| M | `coding.md` | 682 | 0 |
| M | `server.ts` | 9 | 4 |
| M | `src/App.tsx` | 4 | 0 |
| M | `src/components/PetClubView.tsx` | 147 | 6 |
| M | `src/lib/authRole.ts` | 8 | 0 |
| M | `src/lib/changelogData.generated.ts` | 62 | 1 |
| M | `src/lib/petClub/catalog.ts` | 7 | 2 |
| M | `src/lib/petClub/storage.ts` | 40 | 7 |
| M | `src/lib/polarClient.ts` | 1 | 1 |
| M | `src/lib/polarConfig.ts` | 7 | 1 |
| M | `worker/index.ts` | 46 | 6 |

## [v2026.12.11.33+191.0cf5391] — 2 commits lên production
<!-- deploy-entry sha=0cf5391b5bd9706543bec078f9f656814a1ff19f version=v2026.12.11.33+191.0cf5391 run=48663746441 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 05:34:54 GMT+7 (2026-12-10T22:34:54.637Z)
- **Commit deploy:** `0cf5391b5bd9706543bec078f9f656814a1ff19f` (ordinal 191)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48663746441 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +375 / −2 dòng
- **Tác giả commit:** duykhang68

### Commit trong phiên

**docs**

- `163978e` (changelog) record successful Cloudflare deploy ff6fac1 [PRM-153] [skip ci]

**ci**

- `0cf5391` carry PRM tag into changelog bot commit for remote ruleset [PRM-153]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.github/workflows/cloudflare-pages.yml` | 8 | 1 |
| M | `changelog.md` | 66 | 0 |
| M | `src/lib/changelogData.generated.ts` | 301 | 1 |

## [v2026.12.11.32+189.ff6fac1] — 3 commits lên production
<!-- deploy-entry sha=ff6fac15d398dcc24f012093850dd6e749316d51 version=v2026.12.11.32+189.ff6fac1 run= -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 05:34:07 GMT+7 (2026-12-10T22:34:07.471Z)
- **Commit deploy:** `ff6fac15d398dcc24f012093850dd6e749316d51` (ordinal 189)
- **Phiên GitHub Actions:** local (chạy tay sau phiên deploy thành công, không có run URL) · trigger: `local (npm run changelog)`
- **Production:** https://shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 39 file thay đổi · +7878 / −1031 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `8d1e2df` (commerce) Polar D1 entitlement lifecycle, real Cloud Sync, CLS=0 and single-language UI [PRM-153]

**docs**

- `f9a6dae` (changelog) record successful Cloudflare deploy c4cb523 [skip ci]
- `ff6fac1` (techblog) post #11 Polar entitlement + Cloud Sync retrospective [PRM-153] [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.github/workflows/cloudflare-pages.yml` | 3 | 3 |
| M | `changelog.md` | 27 | 0 |
| M | `coding.md` | 6243 | 0 |
| A | `content/internal-techblog/0011-polar-entitlement-sync-prm153.md` | 82 | 0 |
| A | `migrations/0007_polar_entitlement_lifecycle.sql` | 50 | 0 |
| M | `src/App.tsx` | 140 | 38 |
| M | `src/components/AdminZoneView.tsx` | 17 | 16 |
| M | `src/components/BackupView.tsx` | 1 | 1 |
| M | `src/components/BrandD1Dashboard.tsx` | 15 | 5 |
| M | `src/components/BrandIdentityView.tsx` | 17 | 12 |
| M | `src/components/BrandScreenPreviews.tsx` | 19 | 16 |
| M | `src/components/ChangelogView.tsx` | 0 | 6 |
| M | `src/components/CheckoutView.tsx` | 73 | 14 |
| M | `src/components/ExtensionWelcomeView.tsx` | 67 | 29 |
| M | `src/components/LabubuPetCuddle.tsx` | 73 | 87 |
| M | `src/components/MarkdownSlashEditor.tsx` | 5 | 2 |
| M | `src/components/NotePrintModal.tsx` | 5 | 2 |
| M | `src/components/ProUpgradeView.tsx` | 121 | 315 |
| M | `src/components/PublicDiscoveryView.tsx` | 48 | 23 |
| M | `src/components/ReceiptModal.tsx` | 7 | 5 |
| M | `src/components/RetentionHud.tsx` | 11 | 1 |
| M | `src/components/SandboxRoleSwitcher.tsx` | 15 | 11 |
| M | `src/components/SponsorBanner.tsx` | 13 | 9 |
| M | `src/components/ThemesView.tsx` | 26 | 2 |
| M | `src/components/UserGuideView.tsx` | 46 | 63 |
| M | `src/components/admin/AdminChangelogTechOps.tsx` | 84 | 75 |
| M | `src/components/admin/AdminContentStudioTab.tsx` | 169 | 118 |
| M | `src/components/admin/AdminDirectAdsTab.tsx` | 32 | 31 |
| M | `src/components/admin/AdminInternalChangelogTab.tsx` | 3 | 2 |
| M | `src/components/admin/AdminPromoCodesTab.tsx` | 7 | 7 |
| M | `src/components/admin/AdminTechBlogTab.tsx` | 47 | 53 |
| M | `src/index.css` | 23 | 2 |
| M | `src/lib/adminStore.ts` | 5 | 3 |
| M | `src/lib/authRole.ts` | 16 | 1 |
| M | `src/lib/changelogData.generated.ts` | 69 | 1 |
| M | `src/lib/googleSyncClient.ts` | 6 | 6 |
| M | `src/lib/promoCodes.ts` | 8 | 8 |
| M | `src/lib/smartJump.ts` | 15 | 4 |
| M | `worker/index.ts` | 270 | 60 |

## [v2026.12.11.31+186.c4cb523] — 2 commits lên production
<!-- deploy-entry sha=c4cb523bfeeebcf650019df8b31980865a0404d5 version=v2026.12.11.31+186.c4cb523 run=48661257237 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 05:20:42 GMT+7 (2026-12-10T22:20:42.721Z)
- **Commit deploy:** `c4cb523bfeeebcf650019df8b31980865a0404d5` (ordinal 186)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48661257237 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +145 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `9983bd5` (changelog) record successful Cloudflare deploy 1eba905 [skip ci]
- `c4cb523` (techblog) post #10 pet-club source-trace retrospective [PRM-152]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 29 | 0 |
| A | `content/internal-techblog/0010-pet-club-source-trace-retrospective.md` | 29 | 0 |
| A | `content/internal-techblog/0010-terminal-excerpt.txt` | 24 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |

## [v2026.12.11.30+184.1eba905] — 2 commits lên production
<!-- deploy-entry sha=1eba905021263e0a3319b21434d4a6ad2e84dd97 version=v2026.12.11.30+184.1eba905 run=48661038276 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 05:20:03 GMT+7 (2026-12-10T22:20:03.144Z)
- **Commit deploy:** `1eba905021263e0a3319b21434d4a6ad2e84dd97` (ordinal 184)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48661038276 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +248 / −5 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `a9ef004` (changelog) record successful Cloudflare deploy 7f27bb3 [skip ci]

**chore**

- `1eba905` (opencode) remove polar-sandbox MCP server

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 49 | 0 |
| M | `opencode.json` | 0 | 4 |
| M | `src/lib/changelogData.generated.ts` | 199 | 1 |

## [v2026.12.11.29+182.7f27bb3] — 3 commits lên production
<!-- deploy-entry sha=7f27bb3ce79aab61e6907201f1ad0d90720a379f version=v2026.12.11.29+182.7f27bb3 run=48658943191 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 05:08:00 GMT+7 (2026-12-10T22:08:00.969Z)
- **Commit deploy:** `7f27bb3ce79aab61e6907201f1ad0d90720a379f` (ordinal 182)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48658943191 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 22 file thay đổi · +9332 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `508be3b` (pet-club) pilot port pet-club content and logic to /pet-club with shday branding [PRM-152]

**docs**

- `dbd1144` (changelog) record successful Cloudflare deploy 7dd255d [skip ci]
- `7f27bb3` (techblog) post #9 pet-club pilot PRM-152 [PRM-152]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 4701 | 0 |
| A | `content/internal-techblog/0009-pet-club-pilot-prm152.md` | 32 | 0 |
| A | `content/internal-techblog/0009-terminal-excerpt.txt` | 38 | 0 |
| M | `public/robots.txt` | 1 | 0 |
| M | `public/sitemap.xml` | 6 | 0 |
| M | `src/App.tsx` | 9 | 0 |
| A | `src/components/PetClubView.tsx` | 963 | 0 |
| M | `src/components/SmartBreadcrumb.tsx` | 2 | 0 |
| M | `src/index.css` | 12 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| A | `src/lib/petClub/catalog.ts` | 284 | 0 |
| A | `src/lib/petClub/copy.ts` | 88 | 0 |
| A | `src/lib/petClub/engine.ts` | 417 | 0 |
| A | `src/lib/petClub/labubuArt.ts` | 248 | 0 |
| A | `src/lib/petClub/rareCharacters.ts` | 1686 | 0 |
| A | `src/lib/petClub/storage.ts` | 705 | 0 |
| M | `src/lib/routeTracking.ts` | 1 | 0 |
| M | `src/lib/seoEngine.ts` | 47 | 0 |
| M | `src/lib/sitemapTree.ts` | 1 | 0 |
| M | `src/lib/storageAdapter.ts` | 1 | 0 |
| M | `src/types/notes.ts` | 1 | 0 |

## [v2026.12.11.28+179.7dd255d] — 2 commits lên production
<!-- deploy-entry sha=7dd255d5c4037e6222b85da13d5e1dcdebac8f7f version=v2026.12.11.28+179.7dd255d run=48656665887 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 04:55:31 GMT+7 (2026-12-10T21:55:31.121Z)
- **Commit deploy:** `7dd255d5c4037e6222b85da13d5e1dcdebac8f7f` (ordinal 179)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48656665887 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +159 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `c90c165` (changelog) record successful Cloudflare deploy a5e572e [skip ci]
- `7dd255d` (techblog) post #8 home landing PRM-150 + AI Studio SW integration [PRM-150]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 32 | 0 |
| A | `content/internal-techblog/0008-home-landing-prm150.md` | 31 | 0 |
| M | `src/lib/changelogData.generated.ts` | 96 | 1 |

## [v2026.12.11.27+177.a5e572e] — 2 commits lên production
<!-- deploy-entry sha=a5e572ee0beaad885e1af6d043db4781df95ef0f version=v2026.12.11.27+177.a5e572e run=48656354999 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 04:53:43 GMT+7 (2026-12-10T21:53:43.953Z)
- **Commit deploy:** `a5e572ee0beaad885e1af6d043db4781df95ef0f` (ordinal 177)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48656354999 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +708 / −45 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `a5e572e` (home) wire EN-first landing locale; integrate AI Studio SW v2 + error boundary [PRM-150]

**docs**

- `09bfb1f` (changelog) record successful Cloudflare deploy 15eb27f [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 35 | 0 |
| M | `coding.md` | 358 | 0 |
| M | `public/sw.js` | 53 | 27 |
| M | `src/App.tsx` | 29 | 5 |
| M | `src/lib/changelogData.generated.ts` | 114 | 1 |
| M | `src/main.tsx` | 119 | 12 |

## [v2026.12.11.26+175.15eb27f] — 2 commits lên production
<!-- deploy-entry sha=15eb27f1b73569ad2e9f3aeac0041f8d15ff820b version=v2026.12.11.26+175.15eb27f run=48655740730 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 04:50:31 GMT+7 (2026-12-10T21:50:31.368Z)
- **Commit deploy:** `15eb27f1b73569ad2e9f3aeac0041f8d15ff820b` (ordinal 175)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48655740730 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 9 file thay đổi · +1134 / −37 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `15eb27f` (home) complete shday.app landing page, EN-first toggle, pro CTA, and /pinnote route [PRM-150]

**docs**

- `34c2d56` (changelog) record successful Cloudflare deploy c870580 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 38 | 0 |
| M | `coding.md` | 409 | 0 |
| M | `src/App.tsx` | 49 | 20 |
| A | `src/components/HomeLandingView.tsx` | 447 | 0 |
| M | `src/components/SmartBreadcrumb.tsx` | 3 | 1 |
| M | `src/lib/changelogData.generated.ts` | 132 | 1 |
| M | `src/lib/routeTracking.ts` | 2 | 1 |
| M | `src/lib/seoEngine.ts` | 53 | 14 |
| M | `src/types/notes.ts` | 1 | 0 |

## [v2026.12.11.25+173.c870580] — 2 commits lên production
<!-- deploy-entry sha=c8705803c8b45c446933829eea7bd86d05278927 version=v2026.12.11.25+173.c870580 run=48654128478 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 04:41:40 GMT+7 (2026-12-10T21:41:40.405Z)
- **Commit deploy:** `c8705803c8b45c446933829eea7bd86d05278927` (ordinal 173)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48654128478 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 12 file thay đổi · +1722 / −947 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `c870580` (pricing) smart jump alignment and collapsible sections [PRM-149]

**docs**

- `db8826e` (changelog) record successful Cloudflare deploy 51e1785 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 26 | 0 |
| M | `src/App.tsx` | 45 | 3 |
| M | `src/components/BlogView.tsx` | 345 | 172 |
| M | `src/components/BrandIdentityView.tsx` | 2 | 1 |
| M | `src/components/LabubuPetCuddle.tsx` | 2 | 1 |
| M | `src/components/MarkdownRenderer.tsx` | 24 | 3 |
| M | `src/components/PricingLivePreview.tsx` | 74 | 44 |
| M | `src/components/ProUpgradeView.tsx` | 820 | 669 |
| M | `src/components/PublicDiscoveryView.tsx` | 137 | 53 |
| M | `src/index.css` | 13 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| A | `src/lib/smartJump.ts` | 171 | 0 |

## [v2026.12.11.24+171.51e1785] — 2 commits lên production
<!-- deploy-entry sha=51e17857aa8a2f7f456027397812711f9dc026d9 version=v2026.12.11.24+171.51e1785 run=48651101151 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 04:25:38 GMT+7 (2026-12-10T21:25:38.354Z)
- **Commit deploy:** `51e17857aa8a2f7f456027397812711f9dc026d9` (ordinal 171)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48651101151 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +170 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `f605a89` (changelog) record successful Cloudflare deploy 47a99df [skip ci]
- `51e1785` (techblog) post #7 aiblog restore hotfix [PRM-148]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 34 | 0 |
| A | `content/internal-techblog/0007-aiblog-restore-prm148.md` | 28 | 0 |
| M | `src/lib/changelogData.generated.ts` | 108 | 1 |

## [v2026.12.11.23+169.47a99df] — 2 commits lên production
<!-- deploy-entry sha=47a99df7164d1155e8552ed81f43eda6316ce6da version=v2026.12.11.23+169.47a99df run=48649325541 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 04:16:09 GMT+7 (2026-12-10T21:16:09.614Z)
- **Commit deploy:** `47a99df7164d1155e8552ed81f43eda6316ce6da` (ordinal 169)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48649325541 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 8 file thay đổi · +326 / −45 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `47a99df` (aiblog) restore aiblog.shday.app to Still Here, isolate techblog to workers.dev preview [PRM-148]

**docs**

- `0dc1421` (changelog) record successful Cloudflare deploy 58d4451 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `aiblog/README.md` | 12 | 27 |
| M | `aiblog/lib/config.mjs` | 4 | 3 |
| M | `aiblog/lib/templates.mjs` | 2 | 2 |
| M | `aiblog/worker.mjs` | 8 | 3 |
| M | `aiblog/wrangler.jsonc` | 9 | 9 |
| M | `changelog.md` | 27 | 0 |
| M | `coding.md` | 195 | 0 |
| M | `src/lib/changelogData.generated.ts` | 69 | 1 |

## [v2026.12.11.22+167.58d4451] — 2 commits lên production
<!-- deploy-entry sha=58d4451502f7fafe75693602764e5c600dba7ebf version=v2026.12.11.22+167.58d4451 run=48647682041 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 04:07:33 GMT+7 (2026-12-10T21:07:33.120Z)
- **Commit deploy:** `58d4451502f7fafe75693602764e5c600dba7ebf` (ordinal 167)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48647682041 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +149 / −2 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `465af5d` (changelog) record successful Cloudflare deploy 4abe3b0 [skip ci]
- `58d4451` (techblog) post #6 addendum 2 — unmissable retention HUD [PRM-147]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| M | `coding.md` | 34 | 0 |
| M | `content/internal-techblog/0006-retention-hud-exchange.md` | 1 | 1 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |

## [v2026.12.11.21+165.4abe3b0] — 2 commits lên production
<!-- deploy-entry sha=4abe3b0c5e958945493680dfc15cccbebeea9a4c version=v2026.12.11.21+165.4abe3b0 run=48647381094 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 04:06:01 GMT+7 (2026-12-10T21:06:01.390Z)
- **Commit deploy:** `4abe3b0c5e958945493680dfc15cccbebeea9a4c` (ordinal 165)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48647381094 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +173 / −6 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `4abe3b0` (word-break) make retention HUD unmissable for signed-in users [PRM-147]

**docs**

- `e76a955` (changelog) record successful Cloudflare deploy 69e01e6 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 28 | 0 |
| M | `coding.md` | 60 | 0 |
| M | `src/components/RetentionHud.tsx` | 10 | 5 |
| M | `src/lib/changelogData.generated.ts` | 75 | 1 |

## [v2026.12.11.20+163.69e01e6] — 2 commits lên production
<!-- deploy-entry sha=69e01e6ba9cfbdd13aef1d10e929f051da2c0093 version=v2026.12.11.20+163.69e01e6 run=48647227427 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 04:05:15 GMT+7 (2026-12-10T21:05:15.972Z)
- **Commit deploy:** `69e01e6ba9cfbdd13aef1d10e929f051da2c0093` (ordinal 163)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48647227427 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +167 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `bd0d084` (changelog) record successful Cloudflare deploy 5e574cf [skip ci]
- `69e01e6` (techblog) post #6 addendum — HUD Duo Pane visibility fix [PRM-147]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| M | `coding.md` | 47 | 0 |
| M | `content/internal-techblog/0006-retention-hud-exchange.md` | 2 | 0 |
| M | `content/internal-techblog/0006-terminal-excerpt.txt` | 4 | 0 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |

## [v2026.12.11.19+161.5e574cf] — 2 commits lên production
<!-- deploy-entry sha=5e574cf4f2956dd46083db8a0ad3e6acd74f2009 version=v2026.12.11.19+161.5e574cf run=48646943020 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 04:03:43 GMT+7 (2026-12-10T21:03:43.495Z)
- **Commit deploy:** `5e574cf4f2956dd46083db8a0ad3e6acd74f2009` (ordinal 161)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48646943020 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +140 / −2 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `5e574cf` (word-break) show retention HUD in Duo Pane entry point too [PRM-147]

**docs**

- `3a0ecec` (changelog) record successful Cloudflare deploy 339dd27 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 28 | 0 |
| M | `coding.md` | 36 | 0 |
| M | `src/App.tsx` | 1 | 1 |
| M | `src/lib/changelogData.generated.ts` | 75 | 1 |

## [v2026.12.11.18+159.339dd27] — 2 commits lên production
<!-- deploy-entry sha=339dd27d85ee4a7d8e160be5b5956239a4328d32 version=v2026.12.11.18+159.339dd27 run=48644596488 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 03:51:19 GMT+7 (2026-12-10T20:51:19.827Z)
- **Commit deploy:** `339dd27d85ee4a7d8e160be5b5956239a4328d32` (ordinal 159)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48644596488 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +257 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `0417100` (changelog) record successful Cloudflare deploy 841b1de [skip ci]
- `339dd27` (techblog) publish journal post #6 — retention HUD + exchange [PRM-147]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 37 | 0 |
| M | `coding.md` | 26 | 0 |
| A | `content/internal-techblog/0006-retention-hud-exchange.md` | 42 | 0 |
| A | `content/internal-techblog/0006-terminal-excerpt.txt` | 26 | 0 |
| M | `src/lib/changelogData.generated.ts` | 126 | 1 |

## [v2026.12.11.17+157.841b1de] — 2 commits lên production
<!-- deploy-entry sha=841b1de14e44fe73032a8069847d08535a95d09b version=v2026.12.11.17+157.841b1de run=48644239615 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 03:49:24 GMT+7 (2026-12-10T20:49:24.836Z)
- **Commit deploy:** `841b1de14e44fe73032a8069847d08535a95d09b` (ordinal 157)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48644239615 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 11 file thay đổi · +1336 / −6 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `841b1de` (word-break) add live retention time HUD and account retention exchange [PRM-147]

**docs**

- `6dfa3b6` (changelog) record successful Cloudflare deploy 6dc9279 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 37 | 0 |
| M | `coding.md` | 364 | 0 |
| A | `migrations/0006_retention_time_exchange.sql` | 61 | 0 |
| M | `src/App.tsx` | 1 | 0 |
| M | `src/components/AuthView.tsx` | 4 | 0 |
| A | `src/components/RetentionExchangeSection.tsx` | 196 | 0 |
| A | `src/components/RetentionHud.tsx` | 174 | 0 |
| M | `src/components/WordBreakGame.tsx` | 9 | 0 |
| M | `src/lib/changelogData.generated.ts` | 128 | 1 |
| A | `src/lib/retention.ts` | 178 | 0 |
| M | `worker/index.ts` | 184 | 5 |

## [v2026.12.11.16+155.6dc9279] — 4 commits lên production
<!-- deploy-entry sha=6dc927995e5bea0eb3f06d1ac9a12a862f714713 version=v2026.12.11.16+155.6dc9279 run=48642432072 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 03:40:03 GMT+7 (2026-12-10T20:40:03.027Z)
- **Commit deploy:** `6dc927995e5bea0eb3f06d1ac9a12a862f714713` (ordinal 155)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48642432072 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 4 commit · 9 file thay đổi · +785 / −29 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `facce09` (security) prevent private note leak on /focus after logout and isolate user storage [PRM-146]

**docs**

- `fad291f` (changelog) record successful Cloudflare deploy b56de12 [skip ci]
- `8220256` (agents) ready checks passed = auto-deploy, no CI watching
- `6dc9279` (techblog) publish journal post #5 — /focus security hotfix [PRM-146]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 27 | 0 |
| M | `changelog.md` | 31 | 0 |
| M | `coding.md` | 417 | 0 |
| A | `content/internal-techblog/0005-focus-security-hotfix.md` | 46 | 0 |
| A | `content/internal-techblog/0005-terminal-excerpt.txt` | 25 | 0 |
| M | `src/App.tsx` | 28 | 6 |
| M | `src/components/FocusCanvas.tsx` | 41 | 11 |
| M | `src/lib/changelogData.generated.ts` | 90 | 1 |
| M | `src/lib/storageAdapter.ts` | 80 | 11 |

## [v2026.12.11.15+151.b56de12] — 2 commits lên production
<!-- deploy-entry sha=b56de12ffab1a52dfaadf8098d4d79de3a358525 version=v2026.12.11.15+151.b56de12 run=48641717453 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 03:35:59 GMT+7 (2026-12-10T20:35:59.822Z)
- **Commit deploy:** `b56de12ffab1a52dfaadf8098d4d79de3a358525` (ordinal 151)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48641717453 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +239 / −9 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `b56de12` (ui) eliminate VI/EN toggle and tab-switch layout shift (CLS=0) [PRM-142]

**docs**

- `44f69de` (changelog) record successful Cloudflare deploy ab1f85e [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 28 | 0 |
| M | `coding.md` | 120 | 0 |
| M | `src/App.tsx` | 8 | 8 |
| M | `src/index.css` | 8 | 0 |
| M | `src/lib/changelogData.generated.ts` | 75 | 1 |

## [v2026.12.11.14+149.ab1f85e] — 2 commits lên production
<!-- deploy-entry sha=ab1f85e7157a54005793e032bb8a6da1bd04061c version=v2026.12.11.14+149.ab1f85e run=48640900979 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 03:31:49 GMT+7 (2026-12-10T20:31:49.242Z)
- **Commit deploy:** `ab1f85e7157a54005793e032bb8a6da1bd04061c` (ordinal 149)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48640900979 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +279 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `875094f` (changelog) record successful Cloudflare deploy 74962cf [skip ci]
- `ab1f85e` (techblog) publish journal post #4 — silent role pre-check [PRM-145]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 33 | 0 |
| M | `coding.md` | 26 | 0 |
| A | `content/internal-techblog/0004-silent-role-precheck.md` | 89 | 0 |
| A | `content/internal-techblog/0004-terminal-excerpt.txt` | 29 | 0 |
| M | `src/lib/changelogData.generated.ts` | 102 | 1 |

## [v2026.12.11.13+147.74962cf] — 2 commits lên production
<!-- deploy-entry sha=74962cf195384af039a9dca40ef4b79d105c8898 version=v2026.12.11.13+147.74962cf run=48640550521 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 03:30:16 GMT+7 (2026-12-10T20:30:16.404Z)
- **Commit deploy:** `74962cf195384af039a9dca40ef4b79d105c8898` (ordinal 147)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48640550521 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 7 file thay đổi · +782 / −19 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `74962cf` (auth) silent global role pre-check to eliminate route permission flash [PRM-145]

**docs**

- `bdb3297` (changelog) record successful Cloudflare deploy 3dd8447 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 28 | 0 |
| M | `coding.md` | 364 | 0 |
| M | `src/App.tsx` | 85 | 1 |
| M | `src/components/AdminZoneView.tsx` | 42 | 14 |
| A | `src/lib/authRole.ts` | 145 | 0 |
| M | `src/lib/changelogData.generated.ts` | 75 | 1 |
| M | `worker/index.ts` | 43 | 3 |

## [v2026.12.11.12+145.3dd8447] — 2 commits lên production
<!-- deploy-entry sha=3dd84472e610c74c3c686c3e7dba374d0ce1d481 version=v2026.12.11.12+145.3dd8447 run=48639099080 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 03:22:39 GMT+7 (2026-12-10T20:22:39.280Z)
- **Commit deploy:** `3dd84472e610c74c3c686c3e7dba374d0ce1d481` (ordinal 145)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48639099080 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +306 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `ce95243` (changelog) record successful Cloudflare deploy c14286c [skip ci]
- `3dd8447` (techblog) publish journal post #3 — Batch 1 single-language Pricing

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 37 | 0 |
| M | `coding.md` | 26 | 0 |
| A | `content/internal-techblog/0003-batch1-pricing-mot-ngon-ngu.md` | 85 | 0 |
| A | `content/internal-techblog/0003-terminal-excerpt.txt` | 32 | 0 |
| M | `src/lib/changelogData.generated.ts` | 126 | 1 |

## [v2026.12.11.11+143.c14286c] — 2 commits lên production
<!-- deploy-entry sha=c14286cd5b71f0549b8e8e681417c963adfac38a version=v2026.12.11.11+143.c14286c run=48638755802 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 03:20:50 GMT+7 (2026-12-10T20:20:50.338Z)
- **Commit deploy:** `c14286cd5b71f0549b8e8e681417c963adfac38a` (ordinal 143)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48638755802 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 11 file thay đổi · +908 / −65 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `c14286c` (i18n) Batch 1 — single-language Pricing/Checkout localization + CI guard

**docs**

- `1dd2b15` (changelog) record successful Cloudflare deploy 32b0d87 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.github/workflows/cloudflare-pages.yml` | 5 | 0 |
| M | `AGENTS.md` | 36 | 0 |
| M | `changelog.md` | 30 | 0 |
| M | `coding.md` | 633 | 0 |
| M | `scripts/audit-locale.mjs` | 40 | 0 |
| M | `src/components/CheckoutView.tsx` | 23 | 23 |
| M | `src/components/PricingLivePreview.tsx` | 5 | 0 |
| M | `src/components/ProUpgradeView.tsx` | 23 | 23 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |
| M | `src/lib/pricingCatalog.ts` | 24 | 13 |
| M | `src/lib/promoCodes.ts` | 5 | 5 |

## [v2026.12.11.10+141.32b0d87] — 2 commits lên production
<!-- deploy-entry sha=32b0d875074df346db212b960f2aeb3fec3c61b3 version=v2026.12.11.10+141.32b0d87 run=48637084864 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 03:12:23 GMT+7 (2026-12-10T20:12:23.083Z)
- **Commit deploy:** `32b0d875074df346db212b960f2aeb3fec3c61b3` (ordinal 141)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48637084864 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +141 / −2 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `32b0d87` (techblog) publish script writes footer-appended content to D1

**docs**

- `7edbf8e` (changelog) record successful Cloudflare deploy ce76894 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 28 | 0 |
| M | `coding.md` | 37 | 0 |
| M | `scripts/publish-internal-techblog.mjs` | 1 | 1 |
| M | `src/lib/changelogData.generated.ts` | 75 | 1 |

## [v2026.12.11.9+139.ce76894] — 2 commits lên production
<!-- deploy-entry sha=ce76894932996d749af5b442adef7db313c88265 version=v2026.12.11.9+139.ce76894 run=48636894576 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 03:11:22 GMT+7 (2026-12-10T20:11:22.212Z)
- **Commit deploy:** `ce76894932996d749af5b442adef7db313c88265` (ordinal 139)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48636894576 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +308 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `e2fc763` (changelog) record successful Cloudflare deploy c8c8a41 [skip ci]
- `ce76894` (techblog) publish journal post #2 — Google service account terminal setup

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 29 | 0 |
| M | `coding.md` | 26 | 0 |
| A | `content/internal-techblog/0002-google-service-account-terminal-setup.md` | 135 | 0 |
| A | `content/internal-techblog/0002-terminal-excerpt.txt` | 37 | 0 |
| M | `src/lib/changelogData.generated.ts` | 81 | 1 |

## [v2026.12.11.8+137.c8c8a41] — 2 commits lên production
<!-- deploy-entry sha=c8c8a41d0414744f7e71a4dc3c8244a9194396e3 version=v2026.12.11.8+137.c8c8a41 run=48636505700 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 03:09:32 GMT+7 (2026-12-10T20:09:32.817Z)
- **Commit deploy:** `c8c8a41d0414744f7e71a4dc3c8244a9194396e3` (ordinal 137)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48636505700 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +280 / −5 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `78ff178` (changelog) record successful Cloudflare deploy d6d4f16 [skip ci]
- `c8c8a41` (techblog) append production/internal links footer to every journal post [PRM-144]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 12 | 2 |
| M | `changelog.md` | 30 | 0 |
| M | `coding.md` | 125 | 0 |
| M | `content/internal-techblog/0001-prm143-prompt-tracker-va-internal-techblog.md` | 13 | 0 |
| M | `scripts/publish-internal-techblog.mjs` | 31 | 2 |
| M | `src/lib/changelogData.generated.ts` | 69 | 1 |

## [v2026.12.11.7+135.d6d4f16] — 2 commits lên production
<!-- deploy-entry sha=d6d4f165d126c2541daa3068051a181b30a29275 version=v2026.12.11.7+135.d6d4f16 run=48636271660 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 03:08:16 GMT+7 (2026-12-10T20:08:16.440Z)
- **Commit deploy:** `d6d4f165d126c2541daa3068051a181b30a29275` (ordinal 135)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48636271660 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +151 / −5 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `8177e95` (changelog) record successful Cloudflare deploy 3dd738d [skip ci]

**chore**

- `d6d4f16` (deps) add googleapis and gsheets-cli for Google Sheets access

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `bun.lock` | 60 | 4 |
| M | `changelog.md` | 26 | 0 |
| M | `package.json` | 2 | 0 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |

## [v2026.12.11.6+133.3dd738d] — 2 commits lên production
<!-- deploy-entry sha=3dd738dba4d62d9c35ad9ada742e26d04b33c7ab version=v2026.12.11.6+133.3dd738d run=48636007508 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 03:06:53 GMT+7 (2026-12-10T20:06:53.772Z)
- **Commit deploy:** `3dd738dba4d62d9c35ad9ada742e26d04b33c7ab` (ordinal 133)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48636007508 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +218 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `5e34f72` (changelog) record successful Cloudflare deploy f1d7569 [skip ci]
- `3dd738d` (agents) require production/internal links at end of every task

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 41 | 0 |
| M | `changelog.md` | 39 | 0 |
| M | `src/lib/changelogData.generated.ts` | 138 | 1 |

## [v2026.12.11.5+131.f1d7569] — 2 commits lên production
<!-- deploy-entry sha=f1d7569dfdc0174aeb99fb1be9471c2fee74aa37 version=v2026.12.11.5+131.f1d7569 run=48635342558 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 03:03:58 GMT+7 (2026-12-10T20:03:58.534Z)
- **Commit deploy:** `f1d7569dfdc0174aeb99fb1be9471c2fee74aa37` (ordinal 131)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48635342558 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 13 file thay đổi · +1815 / −2 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `f1d7569` (admin) add internal techblog journal and publish first post [PRM-144]

**docs**

- `ea6fd6b` (changelog) record successful Cloudflare deploy 4a2a87f [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 44 | 0 |
| M | `changelog.md` | 34 | 0 |
| M | `coding.md` | 569 | 0 |
| A | `content/internal-techblog/0001-prm143-prompt-tracker-va-internal-techblog.md` | 170 | 0 |
| A | `content/internal-techblog/0001-terminal-excerpt.txt` | 66 | 0 |
| A | `migrations/0005_internal_techblog_posts.sql` | 20 | 0 |
| A | `scripts/publish-internal-techblog.mjs` | 129 | 0 |
| M | `src/components/AdminZoneView.tsx` | 38 | 1 |
| A | `src/components/admin/AdminInternalTechblogTab.tsx` | 502 | 0 |
| M | `src/lib/changelogData.generated.ts` | 108 | 1 |
| M | `src/lib/routeTracking.ts` | 1 | 0 |
| M | `src/lib/sitemapTree.ts` | 1 | 0 |
| M | `worker/index.ts` | 133 | 0 |

## [v2026.12.11.4+129.4a2a87f] — 2 commits lên production
<!-- deploy-entry sha=4a2a87f6c8bef2be13e8327d5159c4061d6c8242 version=v2026.12.11.4+129.4a2a87f run=48633661509 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 02:54:53 GMT+7 (2026-12-10T19:54:53.829Z)
- **Commit deploy:** `4a2a87f6c8bef2be13e8327d5159c4061d6c8242` (ordinal 129)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48633661509 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 8 file thay đổi · +459 / −11 dòng · 1 binary
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `4a2a87f` (aiblog) polish bilingual OG defaults, favicon and article metadata

**docs**

- `6ce7291` (changelog) record successful Cloudflare deploy 5df1c71 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `aiblog/build.mjs` | 5 | 2 |
| M | `aiblog/lib/config.mjs` | 1 | 0 |
| M | `aiblog/lib/templates.mjs` | 18 | 8 |
| A | `aiblog/static/favicon.ico` | binary | binary |
| M | `aiblog/worker.mjs` | 1 | 0 |
| M | `changelog.md` | 51 | 0 |
| M | `coding.md` | 173 | 0 |
| M | `src/lib/changelogData.generated.ts` | 210 | 1 |

## [v2026.12.11.3+127.5df1c71] — 2 commits lên production
<!-- deploy-entry sha=5df1c71fd55434ab29ef307f699f03c2537d6fa0 version=v2026.12.11.3+127.5df1c71 run=48631980525 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 02:46:17 GMT+7 (2026-12-10T19:46:17.740Z)
- **Commit deploy:** `5df1c71fd55434ab29ef307f699f03c2537d6fa0` (ordinal 127)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48631980525 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 25 file thay đổi · +5721 / −2 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `5df1c71` (aiblog) add bilingual static AI engineering blog on Cloudflare Workers

**docs**

- `7cda3b5` (changelog) record successful Cloudflare deploy 3a7f56e [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.gitignore` | 3 | 0 |
| A | `aiblog/README.md` | 104 | 0 |
| A | `aiblog/build.mjs` | 184 | 0 |
| A | `aiblog/content/posts/edge-llm-workers.en.md` | 187 | 0 |
| A | `aiblog/content/posts/edge-llm-workers.vi.md` | 187 | 0 |
| A | `aiblog/content/posts/prompt-contracts.en.md` | 162 | 0 |
| A | `aiblog/content/posts/prompt-contracts.vi.md` | 162 | 0 |
| A | `aiblog/content/posts/queues-ai-pipeline.en.md` | 184 | 0 |
| A | `aiblog/content/posts/queues-ai-pipeline.vi.md` | 184 | 0 |
| A | `aiblog/content/posts/rag-vectorize-d1.en.md` | 184 | 0 |
| A | `aiblog/content/posts/rag-vectorize-d1.vi.md` | 184 | 0 |
| A | `aiblog/lib/config.mjs` | 309 | 0 |
| A | `aiblog/lib/content.mjs` | 153 | 0 |
| A | `aiblog/lib/highlight.mjs` | 178 | 0 |
| A | `aiblog/lib/markdown.mjs` | 228 | 0 |
| A | `aiblog/lib/templates.mjs` | 621 | 0 |
| A | `aiblog/static/app.js` | 252 | 0 |
| A | `aiblog/static/favicon.svg` | 5 | 0 |
| A | `aiblog/static/styles.css` | 1791 | 0 |
| A | `aiblog/worker.mjs` | 225 | 0 |
| A | `aiblog/wrangler.jsonc` | 28 | 0 |
| M | `changelog.md` | 24 | 0 |
| M | `coding.md` | 130 | 0 |
| M | `package.json` | 3 | 1 |
| M | `src/lib/changelogData.generated.ts` | 49 | 1 |

## [v2026.12.11.2+125.3a7f56e] — docs(changelog): record successful Cloudflare deploy 89fd9d2 [skip ci]
<!-- deploy-entry sha=3a7f56e2c1e29422d60e83d7026e0b0259c7faa3 version=v2026.12.11.2+125.3a7f56e run=48630649068 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 02:39:34 GMT+7 (2026-12-10T19:39:34.377Z)
- **Commit deploy:** `3a7f56e2c1e29422d60e83d7026e0b0259c7faa3` (ordinal 125)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48630649068 — attempt 1 · trigger: `workflow_dispatch` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 1 commit · 2 file thay đổi · +99 / −1 dòng
- **Tác giả commit:** github-actions[bot]

### Commit trong phiên

**docs**

- `3a7f56e` (changelog) record successful Cloudflare deploy 89fd9d2 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 30 | 0 |
| M | `src/lib/changelogData.generated.ts` | 69 | 1 |

## [v2026.12.11.1+124.89fd9d2] — 2 commits lên production
<!-- deploy-entry sha=89fd9d2d9614c93009bffaa1751ba0f1de3ec2b8 version=v2026.12.11.1+124.89fd9d2 run=48629760373 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-11 02:35:04 GMT+7 (2026-12-10T19:35:04.848Z)
- **Commit deploy:** `89fd9d2d9614c93009bffaa1751ba0f1de3ec2b8` (ordinal 124)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48629760373 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +429 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `bd12286` (changelog) record successful Cloudflare deploy 103b2a0 [skip ci]

**ci**

- `89fd9d2` add automated prompt deploy status tracker [PRM-143]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.github/workflows/cloudflare-pages.yml` | 21 | 0 |
| M | `AGENTS.md` | 17 | 0 |
| M | `changelog.md` | 94 | 0 |
| M | `src/lib/changelogData.generated.ts` | 297 | 1 |

## [v2026.12.10.51+122.103b2a0] — 9 commits lên production
<!-- deploy-entry sha=103b2a0e2d0ad14554d603a3718e055f9988e255 version=v2026.12.10.51+122.103b2a0 run=48591921465 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 23:23:29 GMT+7 (2026-12-10T16:23:29.840Z)
- **Commit deploy:** `103b2a0e2d0ad14554d603a3718e055f9988e255` (ordinal 122)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48591921465 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 9 commit · 29 file thay đổi · +6358 / −649 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `6567e7e` (i18n) Batch 4c — Admin Analytics single-language by locale
- `fbad59a` (commerce) full /pricing page + dedicated /checkout (VietQR + Polar)
- `4a89043` (i18n) Batch 4d — Admin Promo/SEO/Sitemap single-language
- `950aa37` (i18n) Batch 4e — Admin Users/Payments single-language
- `3cf2cf0` (i18n) Batch 4f — Admin API Ops single-language
- `62a110f` (i18n) Batch 4g — Internal Changelog labels single-language

**fix**

- `a0e021a` (ci) regenerate bun.lock for qrcode deps
- `103b2a0` (ci) drop package-lock.json (bun.lock is canonical)

**docs**

- `8a97fd4` (changelog) record successful Cloudflare deploy f4ae9c0 [skip ci]

Chi tiết từ body commit `fbad59a`:

- - /pricing: segmented All/Subscription/One-Time&Promo switch, real
- entitlement bullets, CTAs to /checkout?plan=<slug>, Student callout,
- live MarkdownSlashEditor preview, default-collapsed comparison
- matrix, FAQ accordion; data extracted to pricingCatalog.ts
- - /checkout: two-column layout, ?plan= switcher preserving promo,
- Google SSO binding card, plan-aware promo validation, USD+VND
- breakdown, VietQR tab with real EMVCo QR (memo SHDAY <PLAN> <ID>,
- receiver via VIETQR_* env through status endpoint), Polar tab with
- guide-to-VietQR banner while not live, ?status=success receipt
- - worker: Polar success_url to /checkout, *.edu gate for Student,
- vietqr public config in status response
- - routing/SEO: /products alias, /checkout tab + noindex meta,
- route tracking; fix pre-existing tsc error in AdminRouteTrackingTab
- - deps: qrcode (+types) for client-side VietQR rendering
- Bilingual VI-first/EN strings throughout; tsc + vite build green.

Chi tiết từ body commit `a0e021a`:

- CI runs bun install --frozen-lockfile; lockfile update for
- qrcode + @types/qrcode (lockfile-only fix, no code change).

Chi tiết từ body commit `103b2a0`:

- The committed npm lockfile broke the workflow's wrangler install
- step with strict peer resolution; bun.lock already carries the
- qrcode deps.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `bun.lock` | 47 | 5 |
| M | `changelog.md` | 34 | 0 |
| M | `coding.md` | 4214 | 0 |
| M | `package.json` | 4 | 2 |
| M | `scripts/audit-locale.mjs` | 1 | 1 |
| M | `src/App.tsx` | 37 | 0 |
| M | `src/components/AdminZoneView.tsx` | 8 | 2 |
| A | `src/components/CheckoutView.tsx` | 774 | 0 |
| A | `src/components/PricingLivePreview.tsx` | 75 | 0 |
| M | `src/components/ProUpgradeView.tsx` | 273 | 293 |
| M | `src/components/admin/AdminAnalyticsPanel.tsx` | 70 | 78 |
| M | `src/components/admin/AdminApiOpsTab.tsx` | 62 | 60 |
| M | `src/components/admin/AdminInternalChangelogTab.tsx` | 10 | 8 |
| M | `src/components/admin/AdminPromoCodesTab.tsx` | 42 | 41 |
| M | `src/components/admin/AdminRouteTrackingTab.tsx` | 1 | 1 |
| M | `src/components/admin/AdminSeoInsightsTab.tsx` | 39 | 55 |
| M | `src/components/admin/AdminSitemapTab.tsx` | 28 | 32 |
| M | `src/components/admin/AdminUsersPayments.tsx` | 65 | 59 |
| M | `src/lib/changelogData.generated.ts` | 111 | 1 |
| M | `src/lib/polarClient.ts` | 10 | 0 |
| A | `src/lib/pricingCatalog.ts` | 298 | 0 |
| M | `src/lib/promoCodes.ts` | 14 | 3 |
| M | `src/lib/routeTracking.ts` | 1 | 0 |
| M | `src/lib/seoEngine.ts` | 14 | 1 |
| M | `src/lib/sitemapTree.ts` | 5 | 4 |
| A | `src/lib/vietQR.ts` | 95 | 0 |
| M | `src/types/notes.ts` | 1 | 0 |
| M | `worker/index.ts` | 20 | 2 |
| M | `wrangler.jsonc` | 5 | 1 |

## [v2026.12.10.50+113.f4ae9c0] — 3 commits lên production
<!-- deploy-entry sha=f4ae9c0e42efd45a7a7979f2ee567785e3302df5 version=v2026.12.10.50+113.f4ae9c0 run=48584959218 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 22:50:41 GMT+7 (2026-12-10T15:50:41.057Z)
- **Commit deploy:** `f4ae9c0e42efd45a7a7979f2ee567785e3302df5` (ordinal 113)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48584959218 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 7 file thay đổi · +3188 / −160 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `5b58ee4` (i18n) Batch 4a — Developer API single-language by locale
- `f4ae9c0` (i18n) Batch 4b — Route Tracking tab single-language by locale

**docs**

- `a64cb73` (changelog) record successful Cloudflare deploy f604133 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 36 | 0 |
| M | `coding.md` | 2839 | 0 |
| M | `scripts/audit-locale.mjs` | 2 | 1 |
| M | `src/components/AdminZoneView.tsx` | 1 | 1 |
| M | `src/components/DeveloperApiView.tsx` | 150 | 112 |
| M | `src/components/admin/AdminRouteTrackingTab.tsx` | 39 | 45 |
| M | `src/lib/changelogData.generated.ts` | 121 | 1 |

## [v2026.12.10.49+110.f604133] — 3 commits lên production
<!-- deploy-entry sha=f604133626b8c6ee547ca8ef6a58f1776d3fe20d version=v2026.12.10.49+110.f604133 run=48584536684 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 22:46:50 GMT+7 (2026-12-10T15:46:50.211Z)
- **Commit deploy:** `f604133626b8c6ee547ca8ef6a58f1776d3fe20d` (ordinal 110)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48584536684 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 9 file thay đổi · +1331 / −160 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `fc0cc99` (i18n) Batch 3b — Word-Break & Sync modal single-language

**docs**

- `a7d65b0` (changelog) record successful Cloudflare deploy 9146ee1 [skip ci]
- `f604133` (agents) commerce scope rule + audit-locale allowlist update

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 19 | 0 |
| M | `changelog.md` | 34 | 0 |
| M | `coding.md` | 1002 | 0 |
| M | `scripts/audit-locale.mjs` | 1 | 1 |
| M | `src/App.tsx` | 2 | 0 |
| M | `src/components/SyncStatusModal.tsx` | 77 | 77 |
| M | `src/components/WordBreakGame.tsx` | 49 | 50 |
| M | `src/lib/changelogData.generated.ts` | 108 | 1 |
| M | `src/lib/googleSyncClient.ts` | 39 | 31 |

## [v2026.12.10.48+107.9146ee1] — 2 commits lên production
<!-- deploy-entry sha=9146ee141f2882e733c1872d91ca91322805b1cf version=v2026.12.10.48+107.9146ee1 run=48584030284 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 22:44:29 GMT+7 (2026-12-10T15:44:29.429Z)
- **Commit deploy:** `9146ee141f2882e733c1872d91ca91322805b1cf` (ordinal 107)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48584030284 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 8 file thay đổi · +931 / −77 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `9146ee1` (i18n) Batch 3a — Focus/Backup/Themes single-language by locale

**docs**

- `12514c9` (changelog) record successful Cloudflare deploy bc9d000 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 39 | 0 |
| M | `coding.md` | 703 | 0 |
| M | `scripts/audit-locale.mjs` | 2 | 0 |
| M | `src/App.tsx` | 5 | 1 |
| M | `src/components/BackupView.tsx` | 46 | 42 |
| M | `src/components/FocusCanvas.tsx` | 27 | 24 |
| M | `src/components/ThemesView.tsx` | 13 | 9 |
| M | `src/lib/changelogData.generated.ts` | 96 | 1 |

## [v2026.12.10.47+105.bc9d000] — 2 commits lên production
<!-- deploy-entry sha=bc9d000b1834192e9c53bb6a10f4d420577ab1f6 version=v2026.12.10.47+105.bc9d000 run=48583481904 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 22:41:54 GMT+7 (2026-12-10T15:41:54.599Z)
- **Commit deploy:** `bc9d000b1834192e9c53bb6a10f4d420577ab1f6` (ordinal 105)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48583481904 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +681 / −61 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `bc9d000` (i18n) Batch 2 — Account/Auth single-language by locale

**docs**

- `e306d4b` (changelog) record successful Cloudflare deploy e2841e4 [skip ci]

Chi tiết từ body commit `bc9d000`:

- - AuthView fully pick()-driven (hero, profile, demographics form,
- completeness status, toasts, RBAC/PWA sections); locale prop wired
- - GoogleSignInButton resolves VI default from prop/?lang=/saved pref
- - Account menu + sync labels in App are locale-driven

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 41 | 0 |
| M | `coding.md` | 466 | 0 |
| M | `src/App.tsx` | 13 | 12 |
| M | `src/components/AuthView.tsx` | 45 | 46 |
| M | `src/components/GoogleSignInButton.tsx` | 20 | 2 |
| M | `src/lib/changelogData.generated.ts` | 96 | 1 |

## [v2026.12.10.46+103.e2841e4] — 2 commits lên production
<!-- deploy-entry sha=e2841e40a6e41fbe316ce2ae24fc3dff817c1fe7 version=v2026.12.10.46+103.e2841e4 run=48582744638 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 22:38:23 GMT+7 (2026-12-10T15:38:23.772Z)
- **Commit deploy:** `e2841e40a6e41fbe316ce2ae24fc3dff817c1fe7` (ordinal 103)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48582744638 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +1239 / −158 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `e2841e4` (i18n) Batch 1 — Pricing single-language by locale (vi default)

**docs**

- `42c3409` (changelog) record successful Cloudflare deploy 4dbeba5 [skip ci]

Chi tiết từ body commit `e2841e4`:

- - ProUpgradeView fully locale-driven via pick(): plan cards, status
- strip/badges, overview, Daily Limit promo, activation, payment
- tabs, all Polar states, QR/license/review forms, toasts/validation
- - scripts/audit-locale.mjs guard: 0 hard-coded JSX sentences remain
- - Header VI|EN segmented control (44px) on every viewport replaces
- the 28px desktop-only toggle

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 38 | 0 |
| M | `coding.md` | 904 | 0 |
| A | `scripts/audit-locale.mjs` | 37 | 0 |
| M | `src/App.tsx` | 44 | 9 |
| M | `src/components/ProUpgradeView.tsx` | 126 | 148 |
| M | `src/lib/changelogData.generated.ts` | 90 | 1 |

## [v2026.12.10.45+101.4dbeba5] — 2 commits lên production
<!-- deploy-entry sha=4dbeba59b2357dace0d8c704b98af171d6a7a8e1 version=v2026.12.10.45+101.4dbeba5 run=48580368306 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 22:27:05 GMT+7 (2026-12-10T15:27:05.860Z)
- **Commit deploy:** `4dbeba59b2357dace0d8c704b98af171d6a7a8e1` (ordinal 101)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48580368306 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +519 / −12 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `4dbeba5` (admin) find-anything search + pinned demographics/traffic shortcuts

**docs**

- `552ed10` (changelog) record successful Cloudflare deploy 872db4b [skip ci]

Chi tiết từ body commit `4dbeba5`:

- - Search box indexes every admin destination (diacritic-insensitive)
- - Pinned shortcuts: demographics/brand report, traffic analytics,
- per-URL tracking codes — one tap from the Admin Zone top
- - Clearer VI-first pillar labels; demographics button in Users group

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 40 | 0 |
| M | `coding.md` | 257 | 0 |
| M | `src/App.tsx` | 1 | 0 |
| M | `src/components/AdminZoneView.tsx` | 125 | 11 |
| M | `src/lib/changelogData.generated.ts` | 96 | 1 |

## [v2026.12.10.44+99.872db4b] — 2 commits lên production
<!-- deploy-entry sha=872db4ba71dad7c6d69e9117a905b9b4d71d48db version=v2026.12.10.44+99.872db4b run=48579009948 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 22:20:46 GMT+7 (2026-12-10T15:20:46.324Z)
- **Commit deploy:** `872db4ba71dad7c6d69e9117a905b9b4d71d48db` (ordinal 99)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48579009948 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +350 / −20 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `872db4b` (i18n) single-locale UI chrome (Vietnamese default) + AGENTS rule

**docs**

- `6a44eb9` (changelog) record successful Cloudflare deploy 181d842 [skip ci]

Chi tiết từ body commit `872db4b`:

- - Nav tabs, account-menu upgrade button, Duo selector and sync status
- label now render from the active locale (vi default) instead of
- hard-coded English
- - AGENTS.md: ban stacked VI+EN on end-user surfaces; new strings must
- be locale-selected VI/EN pairs audited before commit

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 31 | 0 |
| M | `changelog.md` | 26 | 0 |
| M | `coding.md` | 192 | 0 |
| M | `src/App.tsx` | 14 | 12 |
| M | `src/lib/changelogData.generated.ts` | 63 | 1 |
| M | `src/lib/syncEngine.ts` | 24 | 7 |

## [v2026.12.10.43+97.181d842] — 2 commits lên production
<!-- deploy-entry sha=181d84211b6f2cc1b529ac6d9efd206ab371a989 version=v2026.12.10.43+97.181d842 run=48577471891 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 22:13:33 GMT+7 (2026-12-10T15:13:33.097Z)
- **Commit deploy:** `181d84211b6f2cc1b529ac6d9efd206ab371a989` (ordinal 97)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48577471891 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +251 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `3f350ca` (changelog) record successful Cloudflare deploy fa01c1e [skip ci]
- `181d842` (agents) rule — clean up verification test data after every deploy

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 27 | 0 |
| M | `changelog.md` | 53 | 0 |
| M | `src/lib/changelogData.generated.ts` | 171 | 1 |

## [v2026.12.10.42+95.fa01c1e] — 2 commits lên production
<!-- deploy-entry sha=fa01c1ec31e05bde066a395f6b17d8dbb07ea2e7 version=v2026.12.10.42+95.fa01c1e run=48574133044 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 21:57:47 GMT+7 (2026-12-10T14:57:47.084Z)
- **Commit deploy:** `fa01c1ec31e05bde066a395f6b17d8dbb07ea2e7` (ordinal 95)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48574133044 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 21 file thay đổi · +3642 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `2b9cdf3` (changelog) record successful Cloudflare deploy 7ddf4f5 [skip ci]

**chore**

- `fa01c1e` sync local Polar MCP config and agent skills to remote

Chi tiết từ body commit `fa01c1e`:

- One-time local<->remote sync: opencode.json (polar + polar-sandbox
- MCP servers) and .agents/skills Polar guides were local-only.
- No app code changes; production bundle unaffected.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| A | `.agents/skills/polar-config-ci/SKILL.md` | 83 | 0 |
| A | `.agents/skills/polar-config/SKILL.md` | 172 | 0 |
| A | `.agents/skills/polar-config/references/application-code.md` | 60 | 0 |
| A | `.agents/skills/polar-config/references/auth-production.md` | 225 | 0 |
| A | `.agents/skills/polar-config/references/auth-sandbox.md` | 225 | 0 |
| A | `.agents/skills/polar-config/references/json.md` | 75 | 0 |
| A | `.agents/skills/polar-config/references/typescript.md` | 42 | 0 |
| A | `.agents/skills/polar-integration/SKILL.md` | 360 | 0 |
| A | `.agents/skills/polar-integration/references/auth-production.md` | 225 | 0 |
| A | `.agents/skills/polar-integration/references/auth-sandbox.md` | 225 | 0 |
| A | `.agents/skills/polar-migration/SKILL.md` | 149 | 0 |
| A | `.agents/skills/polar-migration/references/migration-plan.md` | 158 | 0 |
| A | `.agents/skills/polar-testing/SKILL.md` | 419 | 0 |
| A | `.agents/skills/polar-testing/references/auth-production.md` | 225 | 0 |
| A | `.agents/skills/polar-testing/references/auth-sandbox.md` | 225 | 0 |
| A | `.agents/skills/setup-polar/SKILL.md` | 158 | 0 |
| A | `.agents/skills/setup-polar/references/auth-production.md` | 225 | 0 |
| A | `.agents/skills/setup-polar/references/auth-sandbox.md` | 225 | 0 |
| M | `changelog.md` | 44 | 0 |
| A | `opencode.json` | 14 | 0 |
| M | `src/lib/changelogData.generated.ts` | 108 | 1 |

## [v2026.12.10.41+93.7ddf4f5] — 2 commits lên production
<!-- deploy-entry sha=7ddf4f593d1b777cf6db73b9ed0136b013d7513e version=v2026.12.10.41+93.7ddf4f5 run=48572982829 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 21:52:11 GMT+7 (2026-12-10T14:52:11.159Z)
- **Commit deploy:** `7ddf4f593d1b777cf6db73b9ed0136b013d7513e` (ordinal 93)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48572982829 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 8 file thay đổi · +867 / −9 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `7ddf4f5` (word-break) 50 hints/day cap, +10/day for complete demographics

**docs**

- `41dbebc` (changelog) record successful Cloudflare deploy d430482 [skip ci]

Chi tiết từ body commit `7ddf4f5`:

- - Migration 0004: word_break_hint_usage (per user, GMT+7 day)
- - Worker: POST /api/demographics (auth, upserts user_demographics and
- reports completeness), GET /api/word-break/hint/status,
- POST /api/word-break/hint (50/day, 60/day when demographics complete)
- - AuthView: save syncs to D1 + live completeness/bonus status (VI/EN)
- - WordBreakGame: server-gated hints with local fallback, remaining/total
- on the Hint button

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 41 | 0 |
| M | `coding.md` | 428 | 0 |
| A | `migrations/0004_wordbreak_hint_usage.sql` | 13 | 0 |
| M | `src/components/AuthView.tsx` | 30 | 4 |
| M | `src/components/WordBreakGame.tsx` | 109 | 4 |
| M | `src/lib/changelogData.generated.ts` | 102 | 1 |
| M | `src/lib/demographics.ts` | 36 | 0 |
| M | `worker/index.ts` | 108 | 0 |

## [v2026.12.10.40+91.d430482] — 2 commits lên production
<!-- deploy-entry sha=d4304827c6cc9db61ab66af5af382a7f69250c48 version=v2026.12.10.40+91.d430482 run=48571909670 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 21:47:03 GMT+7 (2026-12-10T14:47:03.392Z)
- **Commit deploy:** `d4304827c6cc9db61ab66af5af382a7f69250c48` (ordinal 91)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48571909670 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 7 file thay đổi · +431 / −9 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `d430482` (analytics) device-model + iPhone Duo layout stats for brand reports

**docs**

- `1b3123c` (changelog) record successful Cloudflare deploy ae6231e [skip ci]

Chi tiết từ body commit `d430482`:

- - Migration 0003: device_model, layout_mode, viewport, ip_hash (SHA-256,
- never raw IPs) on route_pageviews
- - Worker parses UA brand (iPhone/Samsung/Pixel/…) and viewport bucket
- (single/duo/desktop); brand API returns deviceModels, layouts, uniqueIps
- - Brand dashboard: Specific Devices + iPhone Duo layout blocks

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 36 | 0 |
| M | `coding.md` | 212 | 0 |
| A | `migrations/0003_device_and_layout_stats.sql` | 11 | 0 |
| M | `src/components/BrandD1Dashboard.tsx` | 16 | 0 |
| M | `src/lib/analyticsClient.ts` | 3 | 0 |
| M | `src/lib/changelogData.generated.ts` | 84 | 1 |
| M | `worker/index.ts` | 69 | 8 |

## [v2026.12.10.39+89.ae6231e] — 2 commits lên production
<!-- deploy-entry sha=ae6231eddd4a87140d45f4d8d83cdadeb0348b9b version=v2026.12.10.39+89.ae6231e run=48570866241 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 21:41:56 GMT+7 (2026-12-10T14:41:56.780Z)
- **Commit deploy:** `ae6231eddd4a87140d45f4d8d83cdadeb0348b9b` (ordinal 89)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48570866241 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +310 / −15 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `ae6231e` (partner-report) admins see D1 dashboard even without campaigns

**docs**

- `0935777` (changelog) record successful Cloudflare deploy b546888 [skip ci]

Chi tiết từ body commit `ae6231e`:

- The unavailable early-return hid BrandD1Dashboard, so a signed-in
- admin on a device with no campaigns was locked out of D1 analytics.
- Render the admin-specific message + BrandD1Dashboard in that branch.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 49 | 0 |
| M | `coding.md` | 95 | 0 |
| M | `src/components/BrandAdReportView.tsx` | 28 | 14 |
| M | `src/lib/changelogData.generated.ts` | 138 | 1 |

## [v2026.12.10.38+87.b546888] — 2 commits lên production
<!-- deploy-entry sha=b546888b1656dea28827cae76337dae1324dfd7f version=v2026.12.10.38+87.b546888 run=48570086634 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 21:38:07 GMT+7 (2026-12-10T14:38:07.562Z)
- **Commit deploy:** `b546888b1656dea28827cae76337dae1324dfd7f` (ordinal 87)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48570086634 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 13 file thay đổi · +1613 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `b546888` (analytics) first-party route tracking + demographics dashboards on D1

**docs**

- `7e5f3a0` (changelog) record successful Cloudflare deploy eefb82f [skip ci]

Chi tiết từ body commit `b546888`:

- - Migration 0002: route_pageviews, user_demographics, ad_spot_events + indexes
- - Worker: POST /api/track (UA + webdriver bot classification, daily
- visitor hash, cf geo, demographics upsert), admin-only
- GET /api/analytics/routes + /api/analytics/brand (bot-filtered)
- - Frontend: sendBeacon route+dwell tracking, ad-event beacons
- - /developers gains Smart Traffic dashboard; brand report gains D1
- demographics dashboard with CSV/print export (VI/EN, 0px, CLS=0)

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 47 | 0 |
| M | `coding.md` | 514 | 0 |
| A | `migrations/0002_analytics_and_demographics.sql` | 58 | 0 |
| M | `src/App.tsx` | 1 | 0 |
| M | `src/components/BrandAdReportView.tsx` | 3 | 0 |
| A | `src/components/BrandD1Dashboard.tsx` | 225 | 0 |
| M | `src/components/DeveloperApiView.tsx` | 7 | 0 |
| A | `src/components/SmartTrafficDashboard.tsx` | 196 | 0 |
| A | `src/lib/analyticsClient.ts` | 77 | 0 |
| M | `src/lib/changelogData.generated.ts` | 126 | 1 |
| M | `src/lib/directAdsClient.ts` | 15 | 0 |
| M | `src/lib/routeTracking.ts` | 85 | 0 |
| M | `worker/index.ts` | 259 | 0 |

## [v2026.12.10.37+85.eefb82f] — 2 commits lên production
<!-- deploy-entry sha=eefb82f1564d15bc2786df23bb00a23333fead67 version=v2026.12.10.37+85.eefb82f run=48568286313 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 21:29:24 GMT+7 (2026-12-10T14:29:24.676Z)
- **Commit deploy:** `eefb82f1564d15bc2786df23bb00a23333fead67` (ordinal 85)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48568286313 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 11 file thay đổi · +478 / −32 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `eefb82f` (daily-limit) $1 flash sale via Polar card until 23:59 11-12-2026 GMT+7

**docs**

- `0c3db91` (changelog) record successful Cloudflare deploy 9b59ba6 [skip ci]

Chi tiết từ body commit `eefb82f`:

- - Window now ends 2026-12-11T23:59:59+07:00 (was 31 days to 2027-01-10);
- after it, promo + card close automatically as before.
- - daily-limit joins PolarPlanId across polarConfig/server.ts/Worker:
- card tab can create a $1 Polar checkout inside the window; server
- gates daily-limit checkout with 503 outside the window.
- - Pricing UI copy updated from promo-only/31-day to flash sale;
- Daily Polar description refreshed + fallback checkout link wired.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 24 | 0 |
| M | `coding.md` | 350 | 0 |
| M | `server.ts` | 10 | 1 |
| M | `src/App.tsx` | 1 | 1 |
| M | `src/components/ProUpgradeView.tsx` | 14 | 14 |
| M | `src/lib/changelogData.generated.ts` | 49 | 1 |
| M | `src/lib/polarClient.ts` | 1 | 1 |
| M | `src/lib/polarConfig.ts` | 4 | 1 |
| M | `src/lib/promoCodes.ts` | 7 | 6 |
| M | `worker/index.ts` | 15 | 5 |
| M | `wrangler.jsonc` | 3 | 2 |

## [v2026.12.10.36+83.9b59ba6] — docs(changelog): record successful Cloudflare deploy 766c05c [skip ci]
<!-- deploy-entry sha=9b59ba6c74db77505776118c74501c5aeee82f11 version=v2026.12.10.36+83.9b59ba6 run=48567396122 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 21:25:05 GMT+7 (2026-12-10T14:25:05.254Z)
- **Commit deploy:** `9b59ba6c74db77505776118c74501c5aeee82f11` (ordinal 83)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48567396122 — attempt 1 · trigger: `workflow_dispatch` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 1 commit · 2 file thay đổi · +141 / −1 dòng
- **Tác giả commit:** github-actions[bot]

### Commit trong phiên

**docs**

- `9b59ba6` (changelog) record successful Cloudflare deploy 766c05c [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 45 | 0 |
| M | `src/lib/changelogData.generated.ts` | 96 | 1 |

## [v2026.12.10.35+82.766c05c] — 2 commits lên production
<!-- deploy-entry sha=766c05c009509b3b9e611758315d5f858cac109d version=v2026.12.10.35+82.766c05c run=48566081616 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 21:18:31 GMT+7 (2026-12-10T14:18:31.245Z)
- **Commit deploy:** `766c05c009509b3b9e611758315d5f858cac109d` (ordinal 82)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48566081616 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +1033 / −1 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `766c05c` (polar) wire Polar status/checkout/webhook into Pages Worker + D1 grant

**docs**

- `1f9924b` (changelog) record successful Cloudflare deploy da3f0af [skip ci]

Chi tiết từ body commit `766c05c`:

- - Port Polar status/checkout/webhook from server.ts to worker/index.ts
- (the production Pages backend): checkout binds Google sub via
- external_customer_id + metadata sub/google_id/user_id + customer_email;
- webhook verifies Standard Webhooks HMAC-SHA256, idempotent via
- processed_webhook_events, writes polar_payments and unlocks
- account_vaults plan_tier in D1, downgrades on subscription.revoked.
- Alias /api/webhooks/polar also routes to the same handler.
- - wrangler.jsonc vars: POLAR_ENV=production, APP_BASE_URL and all 6 live
- Product IDs + 5 Polar Checkout Link URLs (Daily stays promo-only).
- - polarClient: optional checkoutLinks in status response.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 93 | 0 |
| M | `coding.md` | 366 | 0 |
| M | `src/lib/changelogData.generated.ts` | 294 | 1 |
| M | `src/lib/polarClient.ts` | 2 | 0 |
| M | `worker/index.ts` | 260 | 0 |
| M | `wrangler.jsonc` | 18 | 0 |

## [v2026.12.10.34+80.da3f0af] — 7 commits lên production
<!-- deploy-entry sha=da3f0af3a068cb7f90b8c164a0ab137c790bd32c version=v2026.12.10.34+80.da3f0af run=48565305921 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 21:14:34 GMT+7 (2026-12-10T14:14:34.726Z)
- **Commit deploy:** `da3f0af3a068cb7f90b8c164a0ab137c790bd32c` (ordinal 80)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48565305921 — attempt 1 · trigger: `workflow_dispatch` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 7 commit · 32 file thay đổi · +12996 / −2736 dòng
- **Tác giả commit:** github-actions[bot], Harry, duykhang68

### Commit trong phiên

**feat**

- `6f2e93a` Cloudflare backend on D1 pinnotedb + R2 pinnote-media (Pages _worker.js, CI migrations)
- `5f94bff` (changelog) twin auto changelogs — public /changelog + internal /admin/internal-changelog
- `d926dc4` (beta) remove all demo/fallback data, source /changelog from real deploy log
- `da3f0af` (pricing) audit Pro entitlements + bilingual benefits comparison table

**docs**

- `a4c18b1` (changelog) record successful Cloudflare deploy 08896c6 [skip ci]
- `62fb78c` (changelog) checkpoint domain swap shday.app -> Pinnote [skip ci]

**ci**

- `9e25600` use wrangler 4 (reads wrangler.jsonc D1/R2 bindings)

Chi tiết từ body commit `5f94bff`:

- Public /changelog is now auto-generated from changelog.md (feat/fix/perf only, short CalVer without build metadata, bilingual VI/EN, merged with admin-approved entries). Internal technical log lives in Admin Zone at /admin/internal-changelog: every deploy session with full SHA, ordinal, CI run, commits+bodies, file +/− table, search/type filters, and one-click per-session git revert copy; legacy manual tech notes kept at the bottom (/admin/tech-notes alias retained). New scripts/generate-changelog-data.mjs runs automatically via update-changelog.mjs after each successful deploy; CI commits changelog.md + generated data back [skip ci]. Removed public/changelog.md (old URL 301s to /changelog) so the technical log is no longer exposed publicly. Verified in isolated worktree: tsc --noEmit green, Cloudflare build green, dist has no changelog.md, bundle contains new routes.

Chi tiết từ body commit `d926dc4`:

- - Empty seeded users/orders/changelogs/notices/tech notes/audit/search metrics
- - Purge legacy AI-Studio seeds on load (admin, guide downloads, paid API, ads)
- - computeSmartInsights derives from real orders/users (no fake baselines/floors)
- - /changelog fetches and parses changelog.md deploy entries, bilingual + CLS=0
- - Remove demo license key PRO-2026-UNLOCK and ?demo=1 trigger

Chi tiết từ body commit `da3f0af`:

- - Add Full Benefits & Entitlements Comparison Table (Free/Daily Limit/
- Monthly/Student/Yearly/3-Devices/Lifetime) inside Choose a Plan:
- VI-first + EN pairs driven by the active UI locale, flat 0px corners,
- zero shadows, CLS=0 static table, mobile horizontal scroll with
- sticky first column.
- - Audit-verified rows: slash/Ghost Text, unlimited 3-note folders,
- dual/single layouts, Word-Break and TXT/JSON export are free for all;
- Focus Mode+Split, 6 themes, AES-256 snapshots, ad-free and Paid API
- quotas are the real Pro gates; clean watermark-free A4 PDF is
- Lifetime-only; no Pomodoro timer exists in the current build.
- - Capitalize Daily Limit card title; payment note Stripe -> Polar.
- - Align all 6 Polar product descriptions with coded reality via MCP.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.github/workflows/cloudflare-pages.yml` | 16 | 3 |
| M | `README.md` | 13 | 0 |
| M | `changelog.md` | 85 | 8 |
| M | `coding.md` | 7122 | 0 |
| M | `worker/schema.sql => migrations/0001_init.sql` | 26 | 9 |
| M | `package.json` | 1 | 0 |
| M | `public/_redirects` | 4 | 0 |
| D | `public/changelog.md` | 0 | 1408 |
| M | `scripts/build-cloudflare-pages.mjs` | 29 | 0 |
| A | `scripts/generate-changelog-data.mjs` | 242 | 0 |
| M | `scripts/update-changelog.mjs` | 30 | 21 |
| M | `server.ts` | 6 | 79 |
| M | `src/App.tsx` | 5 | 2 |
| M | `src/components/AdminZoneView.tsx` | 23 | 12 |
| M | `src/components/ChangelogView.tsx` | 80 | 14 |
| M | `src/components/ProUpgradeView.tsx` | 318 | 21 |
| M | `src/components/admin/AdminAnalyticsPanel.tsx` | 45 | 27 |
| M | `src/components/admin/AdminApiOpsTab.tsx` | 1 | 17 |
| M | `src/components/admin/AdminChangelogTechOps.tsx` | 16 | 0 |
| A | `src/components/admin/AdminInternalChangelogTab.tsx` | 290 | 0 |
| M | `src/lib/adEngine.ts` | 42 | 298 |
| M | `src/lib/adminStore.ts` | 187 | 513 |
| A | `src/lib/changelogData.generated.ts` | 3967 | 0 |
| A | `src/lib/deployChangelog.ts` | 75 | 0 |
| M | `src/lib/guideDownloadClient.ts` | 7 | 74 |
| M | `src/lib/paidApiClient.ts` | 51 | 152 |
| M | `src/lib/routeTracking.ts` | 1 | 0 |
| M | `src/lib/sitemapTree.ts` | 1 | 0 |
| M | `src/types/admin.ts` | 9 | 0 |
| A | `src/types/changelog.ts` | 69 | 0 |
| M | `worker/index.ts` | 220 | 62 |
| M | `wrangler.jsonc` | 15 | 16 |

## [v2026.12.10.33+73.08896c6] — 2 commits lên production
<!-- deploy-entry sha=08896c69b88c229f62f04a74defa108af244fed5 version=v2026.12.10.33+73.08896c6 run=48480812128 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 12:36:40 GMT+7 (2026-12-10T05:36:40.864Z)
- **Commit deploy:** `08896c69b88c229f62f04a74defa108af244fed5` (ordinal 73)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48480812128 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 17 file thay đổi · +744 / −71 dòng
- **Tác giả commit:** github-actions[bot], Harry

### Commit trong phiên

**feat**

- `08896c6` shday.app as primary domain, pinnote.shday.app kept as alias (origin policy, SEO, extension, sitemap)

**docs**

- `f17e0f1` (changelog) record successful Cloudflare deploy 04fe4f5 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.env.example` | 2 | 2 |
| M | `.github/workflows/cloudflare-pages.yml` | 1 | 1 |
| M | `changelog.md` | 32 | 0 |
| M | `coding.md` | 582 | 0 |
| M | `extension-manifest.json` | 2 | 1 |
| M | `public/changelog.md` | 32 | 0 |
| M | `public/extension-background.js` | 1 | 1 |
| M | `public/extension-manifest.json` | 2 | 1 |
| M | `public/robots.txt` | 2 | 2 |
| M | `public/sitemap.xml` | 30 | 30 |
| M | `scripts/build-cloudflare-pages.mjs` | 4 | 4 |
| M | `scripts/update-changelog.mjs` | 1 | 1 |
| M | `server.ts` | 1 | 1 |
| M | `src/App.tsx` | 2 | 1 |
| M | `src/lib/appOriginPolicy.ts` | 30 | 6 |
| M | `src/lib/googleAuth.ts` | 3 | 3 |
| M | `src/lib/sitemapTree.ts` | 17 | 17 |

## [v2026.12.10.32+71.04fe4f5] — 2 commits lên production
<!-- deploy-entry sha=04fe4f5ff0b5e972d4e0322813378958edd803d1 version=v2026.12.10.32+71.04fe4f5 run=48480331678 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 12:32:52 GMT+7 (2026-12-10T05:32:52.574Z)
- **Commit deploy:** `04fe4f5ff0b5e972d4e0322813378958edd803d1` (ordinal 71)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48480331678 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://pinnote.shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +265 / −16 dòng
- **Tác giả commit:** github-actions[bot], Harry

### Commit trong phiên

**fix**

- `04fe4f5` single canonical URL per view site-wide; Game only at /word-break (aliases redirect)

**docs**

- `81b7b3f` (changelog) record successful Cloudflare deploy cf5899b [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 2 | 0 |
| M | `changelog.md` | 29 | 0 |
| M | `coding.md` | 155 | 0 |
| M | `public/_redirects` | 5 | 0 |
| M | `public/changelog.md` | 29 | 0 |
| M | `src/App.tsx` | 45 | 16 |

## [v2026.12.10.31+69.cf5899b] — 2 commits lên production
<!-- deploy-entry sha=cf5899bdceed5e6c3653437456f3c56c7ef514a7 version=v2026.12.10.31+69.cf5899b run=48479356615 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 12:25:17 GMT+7 (2026-12-10T05:25:17.935Z)
- **Commit deploy:** `cf5899bdceed5e6c3653437456f3c56c7ef514a7` (ordinal 69)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48479356615 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://pinnote.shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +55 / −0 dòng
- **Tác giả commit:** github-actions[bot], Harry

### Commit trong phiên

**docs**

- `d7dad68` (changelog) record successful Cloudflare deploy 7a9d080 [skip ci]

**chore**

- `cf5899b` add .agents/environment.json; AGENTS.md: push straight to main, no PRs

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| A | `.agents/environment.json` | 3 | 0 |
| M | `changelog.md` | 26 | 0 |
| M | `public/changelog.md` | 26 | 0 |

## [v2026.12.10.30+67.7a9d080] — 2 commits lên production
<!-- deploy-entry sha=7a9d0807b82c7294ec919a2150df24fdf968fcf4 version=v2026.12.10.30+67.7a9d080 run=48476215492 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 12:00:58 GMT+7 (2026-12-10T05:00:58.289Z)
- **Commit deploy:** `7a9d0807b82c7294ec919a2150df24fdf968fcf4` (ordinal 67)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48476215492 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://pinnote.shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +110 / −0 dòng
- **Tác giả commit:** github-actions[bot], Harry

### Commit trong phiên

**docs**

- `11262dd` (changelog) record successful Cloudflare deploy 2ae9fec [skip ci]
- `7a9d080` AGENTS.md rule to auto-log prompts to Google Sheet after each coding task

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 46 | 0 |
| M | `changelog.md` | 32 | 0 |
| M | `public/changelog.md` | 32 | 0 |

## [v2026.12.10.29+65.2ae9fec] — 2 commits lên production
<!-- deploy-entry sha=2ae9fec935316051548fa0a38498a5463b486c9d version=v2026.12.10.29+65.2ae9fec run=48475573278 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 11:55:33 GMT+7 (2026-12-10T04:55:33.781Z)
- **Commit deploy:** `2ae9fec935316051548fa0a38498a5463b486c9d` (ordinal 65)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48475573278 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://pinnote.shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +361 / −28 dòng
- **Tác giả commit:** github-actions[bot], Harry

### Commit trong phiên

**feat**

- `2ae9fec` dedicated /word-break route for the Game section

**docs**

- `46915cb` (changelog) record successful Cloudflare deploy 0e26f57 [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 37 | 0 |
| M | `coding.md` | 215 | 0 |
| M | `public/changelog.md` | 37 | 0 |
| M | `src/App.tsx` | 50 | 4 |
| M | `src/lib/routeTracking.ts` | 3 | 3 |
| M | `src/lib/seoEngine.ts` | 19 | 21 |

## [v2026.12.10.28+63.0e26f57] — 2 commits lên production
<!-- deploy-entry sha=0e26f5766b924afcc875ad0c06f0988dea312110 version=v2026.12.10.28+63.0e26f57 run=48443142865 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 07:49:56 GMT+7 (2026-12-10T00:49:56.710Z)
- **Commit deploy:** `0e26f5766b924afcc875ad0c06f0988dea312110` (ordinal 63)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48443142865 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://pinnote.shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 7 file thay đổi · +1545 / −27 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `0e26f57` (admin) AD Spot Manage — managed ad spot registry with CRUD/toggle/reorder

**docs**

- `c7d9f54` (changelog) record successful Cloudflare deploy bf5cef8 [skip ci]

Chi tiết từ body commit `0e26f57`:

- Audit found Direct Ads managed campaigns/brands/creatives but slots were hardcoded constants with only a read-only Slots & Rules block. AdSpot[] now lives in DirectAdsState.spots (normalizeAdSpots re-seeds the 3 system placements, clamps locked height 40-240px, dedupes valid ids). Serving (selectAdForSlot, SponsorBanner locked heights, server /ads/serve + /ads/events) requires an active spot with a mounted surface; new spots are manageable immediately and appear in campaign/creative pickers. New AD Spot Manage tab + /admin/ad-spots sub-view: create/edit/enable/pause/reorder, delete non-system spots unused by campaigns, show campaign/creative/impression/click bindings. Vietnamese-first bilingual copy, flat 0px, zero shadows, CLS=0.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 41 | 0 |
| M | `coding.md` | 886 | 0 |
| M | `public/changelog.md` | 41 | 0 |
| M | `server.ts` | 10 | 12 |
| M | `src/App.tsx` | 1 | 0 |
| M | `src/components/AdminZoneView.tsx` | 29 | 2 |
| M | `src/components/admin/AdminDirectAdsTab.tsx` | 537 | 13 |

## [v2026.12.10.27+61.bf5cef8] — 2 commits lên production
<!-- deploy-entry sha=bf5cef83f7499eb612c27432444a2774c01c89eb version=v2026.12.10.27+61.bf5cef8 run=48440081177 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 07:29:20 GMT+7 (2026-12-10T00:29:20.859Z)
- **Commit deploy:** `bf5cef83f7499eb612c27432444a2774c01c89eb` (ordinal 61)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48440081177 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://pinnote.shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 15 file thay đổi · +1083 / −32 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `bf5cef8` (ads) complete dynamic AdSpot registry and fix TypeScript types

**docs**

- `6092fb4` (changelog) record successful Cloudflare deploy bf04a3e [skip ci]

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.gitignore` | 2 | 0 |
| M | `changelog.md` | 34 | 0 |
| M | `coding.md` | 683 | 0 |
| M | `public/changelog.md` | 34 | 0 |
| M | `server.ts` | 5 | 0 |
| M | `src/App.tsx` | 1 | 1 |
| M | `src/components/SponsorBanner.tsx` | 11 | 5 |
| M | `src/components/admin/AdminDirectAdsTab.tsx` | 2 | 2 |
| M | `src/lib/adEngine.ts` | 10 | 7 |
| M | `src/lib/adEntitlement.ts` | 84 | 2 |
| M | `src/lib/directAdsClient.ts` | 1 | 1 |
| M | `src/types/ads.ts` | 32 | 8 |
| A | `worker/index.ts` | 93 | 0 |
| A | `worker/schema.sql` | 69 | 0 |
| M | `wrangler.jsonc` | 22 | 6 |

## [v2026.12.10.26+59.bf04a3e] — 2 commits lên production
<!-- deploy-entry sha=bf04a3e5b7adcecb5aba61d2cd9e0014edf42a4c version=v2026.12.10.26+59.bf04a3e run=48438568933 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 07:19:03 GMT+7 (2026-12-10T00:19:03.869Z)
- **Commit deploy:** `bf04a3e5b7adcecb5aba61d2cd9e0014edf42a4c` (ordinal 59)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48438568933 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://pinnote.shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +98 / −9 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `bf04a3e` (auth) allow pinnote-5qb.pages.dev in app-level sign-in guard

**docs**

- `b1f5f8a` (changelog) record successful Cloudflare deploy 5a70baf [skip ci]

Chi tiết từ body commit `bf04a3e`:

- The 'preview domain not authorized' toast on the Cloudflare Pages hostname came from our own app-level guard (isGoogleSignInDomainAuthorized) firing before Firebase — pinnote-5qb.pages.dev was in Firebase authorizedDomains (added via Admin API) but not in CONFIGURED_APP_HOSTS. Add that exact host (no *.pages.dev wildcard); foreign pages.dev hosts stay blocked. Unauthorized-domain message is now bilingual VI·EN.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 41 | 0 |
| M | `public/changelog.md` | 41 | 0 |
| M | `src/lib/appOriginPolicy.ts` | 7 | 2 |
| M | `src/lib/googleAuth.ts` | 9 | 7 |

## [v2026.12.10.25+57.5a70baf] — 2 commits lên production
<!-- deploy-entry sha=5a70bafc5a9972759cb09c45141ec349e6135818 version=v2026.12.10.25+57.5a70baf run=48437223840 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 07:10:18 GMT+7 (2026-12-10T00:10:18.432Z)
- **Commit deploy:** `5a70bafc5a9972759cb09c45141ec349e6135818` (ordinal 57)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48437223840 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://pinnote.shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 11 file thay đổi · +6916 / −173 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `5a70baf` (ads) brand campaign report filters + demographics by Google sub; auto-update coding.md rule

**docs**

- `7473339` (changelog) record successful Cloudflare deploy f5bc6a5 [skip ci]

Chi tiết từ body commit `5a70baf`:

- BrandAdReportView: Brand/Campaign + dd-mm-yyyy range + Placement/Surface/CTA filters, period-over-period comparison, Copy summary (+demographics) / CSV / JSON / Print export, fixed-height KPI and bucket bars (flat 0px, CLS=0). Demographics deduped by Google Sub ID with Unspecified fallback and <5-user privacy suppression; retention + destination route engagement. adEngine: filterDailyMetrics, parse/format dd-mm-yyyy, comparison builder, localized CSV. demographics: buildBrandDemographicReport + unique-sub counting. Server: /ads/report/:token accepts from/to (dd-mm-yyyy)/slot/surface/cta and returns comparison (notes stripped; demographics never sent to public share-token holders). App wires real locale + admin user directory. Workflow: standing AGENTS.md rule + scripts/update-coding.mjs (npm run coding:update) to auto-record every task diff into coding.md before commit; markers inserted and first entry recorded for this task.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 55 | 0 |
| M | `changelog.md` | 69 | 0 |
| M | `coding.md` | 5408 | 0 |
| M | `package.json` | 1 | 0 |
| M | `public/changelog.md` | 69 | 0 |
| A | `scripts/update-coding.mjs` | 188 | 0 |
| M | `server.ts` | 39 | 3 |
| M | `src/App.tsx` | 2 | 0 |
| M | `src/components/BrandAdReportView.tsx` | 854 | 151 |
| M | `src/lib/adEngine.ts` | 112 | 19 |
| M | `src/lib/demographics.ts` | 119 | 0 |

## [v2026.12.10.24+55.f5bc6a5] — 6 commits lên production
<!-- deploy-entry sha=f5bc6a5c7d6a54992216e7a48240384c6296d6cd version=v2026.12.10.24+55.f5bc6a5 run=48436558553 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 07:06:05 GMT+7 (2026-12-10T00:06:05.454Z)
- **Commit deploy:** `f5bc6a5c7d6a54992216e7a48240384c6296d6cd` (ordinal 55)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48436558553 — attempt 1 · trigger: `workflow_dispatch` · kích hoạt bởi: duykhang68
- **Production:** https://pinnote.shday.app (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 6 commit · 20 file thay đổi · +38748 / −245 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `8d906b9` (deploy) migrate frontend hosting GitHub Pages -> Cloudflare Pages
- `26ce1c9` (routes) dedicated sub-routes for every tab + copy-current-link
- `31fa37c` (tracking) trk_api route codes, visit recording, Admin API Hub analytics

**docs**

- `ffd0ab7` (changelog) record successful deploy 449cc3d [skip ci]
- `6350356` dump verbatim session code into coding.md

**ci**

- `f5bc6a5` (cloudflare) auto-create pinnote Pages project before deploy

Chi tiết từ body commit `8d906b9`:

- Add wrangler.jsonc (pinnote Pages project, dist output) and public/_redirects SPA fallback; replace the GitHub Pages workflow with cloudflare-pages.yml (Wrangler deploy, gracefully skipped with a warning until CLOUDFLARE_API_TOKEN/ACCOUNT_ID secrets exist so CI stays green); replace build-github-pages.mjs with build-cloudflare-pages.mjs (no CNAME/.nojekyll/404.html, keeps sitemap/robots validation); vite default base now '/'; README documents one-time activation (create Pages project, add secrets, attach custom domain, remove old github.io CNAME). GitHub is now source + CI trigger only.

Chi tiết từ body commit `26ce1c9`:

- Clean canonical paths: /game (+/mini-game alias, /game/labubu deep link selects Labubu mode), /focus, /themes, /backup (settings alias kept). Every Admin pillar/sub-view pushes its own /admin/<slug> URL and deep links resolve to the exact sub-view. Pane-1 Focus entry now goes through the router. Smart Breadcrumb gains a fixed-size copy-link button copying the exact current sub-route URL with bilingual confirmation (Đã sao chép link · Copied). Roundtrip-tested 12/12 parse/build pairs.

Chi tiết từ body commit `31fa37c`:

- Deterministic trk_api_<slug>_<hash> codes bound to every canonical route/menu (registry incl. guide roles and published blog posts). Visits recorded on each distinct navigation with session dedupe guard (2s), stored locally and best-effort POSTed to the Node backend when present; server persists deduped events to data/route-tracking.json with admin-only read/clear. Admin gains API Hub parent (/admin/api) and Route Tracking child (/admin/api/route-tracking) with per-code visits/sessions/users, last-visited GMT+7, copy code/link, search, reset. Nested admin slugs now round-trip (/admin/api/seo-insights etc.).

Chi tiết từ body commit `6350356`:

- Full unedited contents of every file created or changed in this terminal session (124 files since e685286), binary image assets listed by name. Generated after the route-tracking task per user request.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| A | `.github/workflows/cloudflare-pages.yml` | 103 | 0 |
| D | `.github/workflows/deploy.yml` | 0 | 82 |
| M | `.gitignore` | 1 | 0 |
| M | `README.md` | 5 | 1 |
| M | `changelog.md` | 47 | 0 |
| A | `coding.md` | 37414 | 0 |
| M | `package.json` | 2 | 2 |
| A | `public/_redirects` | 3 | 0 |
| M | `public/changelog.md` | 47 | 0 |
| A | `scripts/build-cloudflare-pages.mjs` | 117 | 0 |
| D | `scripts/build-github-pages.mjs` | 0 | 117 |
| M | `server.ts` | 100 | 0 |
| M | `src/App.tsx` | 71 | 10 |
| M | `src/components/AdminZoneView.tsx` | 132 | 22 |
| M | `src/components/SmartBreadcrumb.tsx` | 21 | 1 |
| A | `src/components/admin/AdminRouteTrackingTab.tsx` | 297 | 0 |
| A | `src/lib/routeTracking.ts` | 326 | 0 |
| M | `src/lib/seoEngine.ts` | 47 | 6 |
| M | `vite.config.ts` | 4 | 4 |
| A | `wrangler.jsonc` | 11 | 0 |

## [v2026.12.10.23+49.449cc3d] — 2 commits lên production
<!-- deploy-entry sha=449cc3d21163e65366b69a6a135b8729535a5caa version=v2026.12.10.23+49.449cc3d run=48433857520 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 06:48:23 GMT+7 (2026-12-09T23:48:23.602Z)
- **Commit deploy:** `449cc3d21163e65366b69a6a135b8729535a5caa` (ordinal 49)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48433857520 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 17 file thay đổi · +537 / −2 dòng · 6 binary
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `449cc3d` (blog) automated OG image pipeline (1200x630) for every post

**docs**

- `4bd2326` (changelog) record successful deploy 6ff97a0 [skip ci]

Chi tiết từ body commit `449cc3d`:

- Python/PIL generator scans src/content posts, detects missing covers, renders deterministic 1200x630 images (workspace scene, coral->violet gradient band with PN brand block + tagline, white editorial footer with auto-fit VI headline) into public/og/<slug>.png + blog index image, and writes src/assets/og-manifest.ts. npm run og:generate / og:check. Wires og:image/width/height/alt + twitter:image per post (BlogPosting JSON-LD unchanged), cover images with reserved 1200/630 aspect in list and article (CLS=0), optional cover URL field in the Admin blog composer, and static og:image defaults in index.html.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 40 | 0 |
| M | `package.json` | 3 | 1 |
| M | `public/changelog.md` | 40 | 0 |
| A | `public/og/app-ghi-chu-cho-iphone-duo.png` | binary | binary |
| A | `public/og/app-thich-hop-voi-iphone-duo.png` | binary | binary |
| A | `public/og/blog.png` | binary | binary |
| A | `public/og/dang-ky-polar-sh-o-viet-nam.png` | binary | binary |
| A | `public/og/google-sign-in-unauthorized-domain-production.png` | binary | binary |
| A | `public/og/ung-dung-note-cho-duo-iphone.png` | binary | binary |
| A | `scripts/generate_og_images.py` | 318 | 0 |
| M | `src/App.tsx` | 1 | 0 |
| A | `src/assets/og-manifest.ts` | 9 | 0 |
| M | `src/components/BlogView.tsx` | 30 | 0 |
| M | `src/components/admin/AdminTechBlogTab.tsx` | 24 | 1 |
| A | `src/lib/ogImages.ts` | 22 | 0 |
| M | `src/lib/seoEngine.ts` | 48 | 0 |
| M | `src/types/admin.ts` | 2 | 0 |

## [v2026.12.10.22+47.6ff97a0] — 2 commits lên production
<!-- deploy-entry sha=6ff97a02054fee3bfad6aee51f71458c3f1339ff version=v2026.12.10.22+47.6ff97a0 run=48433313773 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 06:44:51 GMT+7 (2026-12-09T23:44:51.838Z)
- **Commit deploy:** `6ff97a02054fee3bfad6aee51f71458c3f1339ff` (ordinal 47)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48433313773 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 10 file thay đổi · +1204 / −2 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `6ff97a0` (promo) daily limit plan (31-day window) + Admin promo code generator

**docs**

- `507e477` (changelog) record successful deploy fc68593 [skip ci]

Chi tiết từ body commit `6ff97a0`:

- New daily limit tier ( = 27,000 VND fixed) available only inside 2026-12-10 06:32 -> 2027-01-10 06:32 GMT+7 with live window countdown and closed-card disabling. Promo-code-only redemption gated on verified Google SSO: fully-covering codes activate instantly (Approved order + promo license source + audit), partial codes file a pending order for the remainder via QR. Admin Promo codes sub-menu: duration presets/custom, percent-vs-fixed discount with live VND conversion, code prefix + randomize, locked daily-limit target, target user type, per-user/global limits, GMT+7 window fields, note; stats list below with extend (+1d/+7d/+30d) and two-step revoke.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 36 | 0 |
| M | `public/changelog.md` | 36 | 0 |
| M | `src/App.tsx` | 204 | 0 |
| M | `src/components/AdminZoneView.tsx` | 35 | 1 |
| M | `src/components/ProUpgradeView.tsx` | 156 | 0 |
| A | `src/components/admin/AdminPromoCodesTab.tsx` | 447 | 0 |
| M | `src/lib/adminStore.ts` | 6 | 0 |
| A | `src/lib/promoCodes.ts` | 248 | 0 |
| M | `src/types/admin.ts` | 34 | 0 |
| M | `src/types/notes.ts` | 2 | 1 |

## [v2026.12.10.21+45.fc68593] — 2 commits lên production
<!-- deploy-entry sha=fc6859310d73009660d3e6be3ab4eb9bf948e41f version=v2026.12.10.21+45.fc68593 run=48432802363 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 06:41:41 GMT+7 (2026-12-09T23:41:41.569Z)
- **Commit deploy:** `fc6859310d73009660d3e6be3ab4eb9bf948e41f` (ordinal 45)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48432802363 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +371 / −0 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `fc68593` (blog) Polar.sh registration from Vietnam — step-by-step illustrated guide

**docs**

- `21ee1c4` (changelog) record successful deploy 377d548 [skip ci]

Chi tiết từ body commit `fc68593`:

- New published post 'Đăng Ký Polar.sh Từ Việt Nam' (VI-first body + full EN translation): account/organization setup, Stripe Connect Express payout account with a Vietnamese VND bank (Vietnam is a supported payout country), review checklist, product creation, money-flow fees/settlement, API key + webhook wiring for this app's env vars, sandbox-to-production go-live checklist — with ASCII screen illustrations at each step. Added to sitemap.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 38 | 0 |
| M | `public/changelog.md` | 38 | 0 |
| M | `public/sitemap.xml` | 6 | 0 |
| A | `src/content/blog-dang-ky-polar-sh-o-viet-nam.en.md` | 134 | 0 |
| A | `src/content/blog-dang-ky-polar-sh-o-viet-nam.md` | 134 | 0 |
| M | `src/lib/adminStore.ts` | 21 | 0 |

## [v2026.12.10.20+43.377d548] — 2 commits lên production
<!-- deploy-entry sha=377d5489e723d864e016d5c3a5cfe49b7f119977 version=v2026.12.10.20+43.377d548 run=48432542166 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 06:39:57 GMT+7 (2026-12-09T23:39:57.352Z)
- **Commit deploy:** `377d5489e723d864e016d5c3a5cfe49b7f119977` (ordinal 43)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48432542166 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 8 file thay đổi · +896 / −2 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `377d548` (payments) Polar.sh card checkout + verified idempotent webhook (env-gated)

**docs**

- `b113a2c` (changelog) record successful deploy 2d6c657 [skip ci]

Chi tiết từ body commit `377d548`:

- Central polarConfig readiness (enabled/missing/products, sandbox vs production, no throws when unconfigured). Server checkout creation with sub/email/metadata/success_url, Standard-Webhooks HMAC verification with 5-min tolerance + timing-safe compare, durable idempotent payment records (data/polar-payments.json) granting entitlements on the account mirror preserved across sync writes. /pricing gains a QR/Card method selector: unconfigured Polar shows a clear pending state and QR keeps working untouched. VI-first copy with full EN pass.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.env.example` | 14 | 0 |
| M | `README.md` | 6 | 0 |
| M | `changelog.md` | 51 | 0 |
| M | `public/changelog.md` | 51 | 0 |
| M | `server.ts` | 429 | 2 |
| M | `src/components/ProUpgradeView.tsx` | 165 | 0 |
| A | `src/lib/polarClient.ts` | 71 | 0 |
| A | `src/lib/polarConfig.ts` | 109 | 0 |

## [v2026.12.10.19+41.2d6c657] — 2 commits lên production
<!-- deploy-entry sha=2d6c657ecfe590c6626fe622a9a7ba612337db55 version=v2026.12.10.19+41.2d6c657 run=48430669880 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 06:28:06 GMT+7 (2026-12-09T23:28:06.811Z)
- **Commit deploy:** `2d6c657ecfe590c6626fe622a9a7ba612337db55` (ordinal 41)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48430669880 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 21 file thay đổi · +1572 / −20 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `2d6c657` (seo) iPhone Duo keyword optimization, 3 blog posts, SEO insights + demographics

**docs**

- `4c67ec2` (changelog) record successful deploy 303cb9c [skip ci]

Chi tiết từ body commit `2d6c657`:

- SEO: home/blog meta, OG/Twitter, SoftwareApplication keywords and per-post BlogPosting JSON-LD targeting 'App Thích Hợp Với iPhone Duo', 'app ghi chú cho iphone DUO', 'ứng dụng note cho DUO iphone'; three new VI-first blog articles with full EN translations, keyword intro block and Workspace/Duo CTAs on /blog; sitemap updated. Admin SEO insights sub-page: live keyword coverage, per-route meta/schema/index health with internal-link indegree, per-post optimization scores with visits, and menu visit-frequency ranking with dwell from real in-app navigation tracking on this device. Demographics: optional self-declared age/gender/location (Google profile carries none) stored per Google sub with consent, merged/deduped by sub in Admin Analytics with Chưa cập nhật · Unspecified buckets and coverage rates.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 42 | 0 |
| M | `index.html` | 10 | 9 |
| M | `public/changelog.md` | 42 | 0 |
| M | `public/sitemap.xml` | 18 | 0 |
| M | `src/App.tsx` | 52 | 2 |
| M | `src/components/AdminZoneView.tsx` | 31 | 1 |
| M | `src/components/AuthView.tsx` | 84 | 1 |
| M | `src/components/BlogView.tsx` | 41 | 1 |
| M | `src/components/admin/AdminAnalyticsPanel.tsx` | 86 | 0 |
| A | `src/components/admin/AdminSeoInsightsTab.tsx` | 311 | 0 |
| A | `src/content/blog-app-ghi-chu-cho-iphone-duo.en.md` | 31 | 0 |
| A | `src/content/blog-app-ghi-chu-cho-iphone-duo.md` | 31 | 0 |
| A | `src/content/blog-app-thich-hop-voi-iphone-duo.en.md` | 33 | 0 |
| A | `src/content/blog-app-thich-hop-voi-iphone-duo.md` | 33 | 0 |
| A | `src/content/blog-ung-dung-note-cho-duo-iphone.en.md` | 32 | 0 |
| A | `src/content/blog-ung-dung-note-cho-duo-iphone.md` | 32 | 0 |
| M | `src/lib/adminStore.ts` | 75 | 0 |
| A | `src/lib/demographics.ts` | 226 | 0 |
| M | `src/lib/seoEngine.ts` | 51 | 6 |
| A | `src/lib/seoInsights.ts` | 307 | 0 |
| M | `src/types/admin.ts` | 4 | 0 |

## [v2026.12.10.18+39.303cb9c] — 3 commits lên production
<!-- deploy-entry sha=303cb9c7163ae36d3296de3590144e1726e404ad version=v2026.12.10.18+39.303cb9c run=48429813884 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 06:22:44 GMT+7 (2026-12-09T23:22:44.728Z)
- **Commit deploy:** `303cb9c7163ae36d3296de3590144e1726e404ad` (ordinal 39)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48429813884 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 3 commit · 7 file thay đổi · +122 / −12 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `303cb9c` (theme) Admin crown icons -> glowing lightbulb

**docs**

- `bfb7ef0` (changelog) record successful deploy 9b4d755 [skip ci]
- `6cf541b` (agents) add 'pp' shortcut for live-status report

Chi tiết từ body commit `6cf541b`:

- Define the pp trigger in both project and global AGENTS.md: typing pp alone runs the live check (git status, unpushed commits, deploy runs, production verification) and reports in the standard ASCII Vietnamese table. Report-only — never commits/pushes changes by itself.

Chi tiết từ body commit `303cb9c`:

- Replace every Admin-related Crown with lucide Lightbulb (built-in emission rays, amber translucent fill) keeping forest-green stroke and amber count badge: bottom-nav Admin tab, header Admin button, account-menu Admin Zone entry, /auth Open Admin Zone button (now bilingual label), Admin Zone masthead, sandbox /admin button. Crown remains only where it means Pro/premium (Pro nav, upgrade prompts, watermark removal). Icon-only swap at identical sizes — CLS unchanged.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `AGENTS.md` | 30 | 0 |
| M | `changelog.md` | 38 | 0 |
| M | `public/changelog.md` | 38 | 0 |
| M | `src/App.tsx` | 6 | 5 |
| M | `src/components/AdminZoneView.tsx` | 2 | 2 |
| M | `src/components/AuthView.tsx` | 6 | 3 |
| M | `src/components/SandboxRoleSwitcher.tsx` | 2 | 2 |

## [v2026.12.10.17+36.9b4d755] — 2 commits lên production
<!-- deploy-entry sha=9b4d755c47b07e2d6a61d0be9835f67eacdfabea version=v2026.12.10.17+36.9b4d755 run=48428600459 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 06:15:25 GMT+7 (2026-12-09T23:15:25.525Z)
- **Commit deploy:** `9b4d755c47b07e2d6a61d0be9835f67eacdfabea` (ordinal 36)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48428600459 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 8 file thay đổi · +1091 / −3 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `9b4d755` (nav) global smart breadcrumb + Admin ASCII sitemap sub-page

**docs**

- `25a7e7c` (changelog) record successful deploy 04a9773 [skip ci]

Chi tiết từ body commit `9b4d755`:

- SmartBreadcrumb renders a fixed 40px CLS-safe trail on every route/role: context-aware segments (workspace folders with sibling jump menu, note title, templates, guide roles, mini-game modes, blog posts, admin pillar/sub-view reported from AdminZoneView), back-to-parent button, ellipsis collapse of middle segments under 640px with interactive popover, VI primary over smaller EN on every label. Admin adds Sitemap sub-view at /admin/sitemap: fetches live sitemap.xml (static fallback manifest offline), groups routes Public/Workspace/Guides/Admin+Internal, elastic ASCII tree via ResizeObserver (badges drop and paths middle-truncate on narrow widths, branches collapse, search/filter, click-to-open routes, Copy ASCII Sitemap). VI-first copy with complete EN pass.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 44 | 0 |
| M | `public/changelog.md` | 44 | 0 |
| M | `src/App.tsx` | 30 | 0 |
| M | `src/components/AdminZoneView.tsx` | 79 | 1 |
| A | `src/components/SmartBreadcrumb.tsx` | 416 | 0 |
| A | `src/components/admin/AdminSitemapTab.tsx` | 295 | 0 |
| M | `src/lib/seoEngine.ts` | 5 | 2 |
| A | `src/lib/sitemapTree.ts` | 178 | 0 |

## [v2026.12.10.16+34.04a9773] — 2 commits lên production
<!-- deploy-entry sha=04a9773cc09712470184678a1a57583aac2d79fd version=v2026.12.10.16+34.04a9773 run=48427822908 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 06:10:50 GMT+7 (2026-12-09T23:10:50.452Z)
- **Commit deploy:** `04a9773cc09712470184678a1a57583aac2d79fd` (ordinal 34)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48427822908 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 14 file thay đổi · +1837 / −4 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `04a9773` (blog) Admin tech-blog composer + public /blog with seeded techblog1

**docs**

- `795e896` (changelog) record successful deploy 63efedc [skip ci]

Chi tiết từ body commit `04a9773`:

- Admin composer inherits Content Studio/Note editor traits: Write/Split/Preview with MarkdownSlashEditor (slash menu + ghost text), metrics footer with COMMANDS, autosaved drafts, draft/published/scheduled + featured pin + visibility badges, publish toggles, two-step delete, bottom save bar, list search. Public /blog index + article pages (VI primary, EN paired below, EN body section when translated), /blog routing + SEO + sitemap/robots, desktop-bar and footer entry points. Seed post imports techblog1 as canonical src/content copy (public .md URL kept). MarkdownRenderer gains pipe-table rendering.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 38 | 0 |
| M | `public/changelog.md` | 38 | 0 |
| M | `public/robots.txt` | 2 | 0 |
| M | `public/sitemap.xml` | 12 | 0 |
| M | `src/App.tsx` | 103 | 0 |
| M | `src/components/AdminZoneView.tsx` | 42 | 1 |
| A | `src/components/BlogView.tsx` | 248 | 0 |
| M | `src/components/MarkdownRenderer.tsx` | 63 | 1 |
| A | `src/components/admin/AdminTechBlogTab.tsx` | 672 | 0 |
| A | `src/content/techblog1.md` | 516 | 0 |
| M | `src/lib/adminStore.ts` | 43 | 0 |
| M | `src/lib/seoEngine.ts` | 33 | 0 |
| M | `src/types/admin.ts` | 25 | 1 |
| M | `src/types/notes.ts` | 2 | 1 |

## [v2026.12.10.15+32.63efedc] — 2 commits lên production
<!-- deploy-entry sha=63efedc8c359377a861ece814a9d25416373c6ef version=v2026.12.10.15+32.63efedc run=48425581361 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 05:57:35 GMT+7 (2026-12-09T22:57:35.497Z)
- **Commit deploy:** `63efedc8c359377a861ece814a9d25416373c6ef` (ordinal 32)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48425581361 — attempt 1 · trigger: `workflow_dispatch` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 8 file thay đổi · +406 / −7 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `63efedc` (game) persisted Word Break lifetime points boost Blind Box rare rates

**docs**

- `7b74c01` (changelog) record successful deploy b56ed46 [skip ci]

Chi tiết từ body commit `63efedc`:

- New per-account Word Break score system (localStorage keyed by Google sub / guest device, chrome.storage mirror, one-time migration from legacy global score): every earned word/bonus point accumulates and persists. Lifetime points grant Blind Box rare-drop boost tiers (+4% at 500pts up to +40% at 50k, shifted from COMMON into RARE/SECRET/MYTHIC) stacked on membership base rates (Guest/Free 38% > Pro 60% > Lifetime 82% rare+). Word Break score strip shows lifetime points + current boost; Labubu blind section shows your effective rare chance. VI-first copy with EN pass throughout.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `README.md` | 6 | 0 |
| M | `changelog.md` | 57 | 0 |
| M | `public/changelog.md` | 57 | 0 |
| M | `src/App.tsx` | 16 | 1 |
| M | `src/components/LabubuPetCuddle.tsx` | 19 | 3 |
| M | `src/components/WordBreakGame.tsx` | 43 | 1 |
| M | `src/lib/labubuGame.ts` | 35 | 2 |
| A | `src/lib/wordBreakScore.ts` | 173 | 0 |

## [v2026.12.10.14+30.b56ed46] — 2 commits lên production
<!-- deploy-entry sha=b56ed46a792e873d24d1478b51ced8e86ae485cb version=v2026.12.10.14+30.b56ed46 run=48424848548 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 05:53:15 GMT+7 (2026-12-09T22:53:15.905Z)
- **Commit deploy:** `b56ed46a792e873d24d1478b51ced8e86ae485cb` (ordinal 30)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48424848548 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 27 file thay đổi · +412 / −26 dòng · 22 binary
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `b56ed46` (game) Rare-Night roster + blind box for all tiers with tiered drop rates

**docs**

- `2e49f1c` (changelog) record successful deploy 81e1b83 [skip ci]

Chi tiết từ body commit `b56ed46`:

- Convert 20 Rare-Night Labubu SVGs to lossless WebP in src/assets/labubu; official art replaces generated Cyber/Diamond/Obsidian. Roster grows to 32 (10 retention + 22 blind-only: 4 Rare, 6 Secret, 12 Mythic incl. Sakura Mochi & Taro Cloud). Blind Box now open to every tier during golden windows with weighted drop rates — Guest/Free 38% rare+, Pro 60%, Lifetime 82% (Mythic 4/9/18%) — duplicates convert to rarity-scaled bonus minutes. Guest/Free rips stay ephemeral; paid accounts persist.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 54 | 0 |
| M | `public/changelog.md` | 54 | 0 |
| M | `src/App.tsx` | 7 | 1 |
| A | `src/assets/labubu/labubu-amber-fossil.webp` | binary | binary |
| A | `src/assets/labubu/labubu-celestial-angel.webp` | binary | binary |
| A | `src/assets/labubu/labubu-coral-mermaid.webp` | binary | binary |
| A | `src/assets/labubu/labubu-crystal-aurora.webp` | binary | binary |
| D | `src/assets/labubu/labubu-cyber-glitch.webp` | binary | binary |
| A | `src/assets/labubu/labubu-cyber-neon.webp` | binary | binary |
| D | `src/assets/labubu/labubu-diamond-prism.webp` | binary | binary |
| A | `src/assets/labubu/labubu-emerald-dragon.webp` | binary | binary |
| A | `src/assets/labubu/labubu-espresso-barista.webp` | binary | binary |
| A | `src/assets/labubu/labubu-jade-lotus.webp` | binary | binary |
| A | `src/assets/labubu/labubu-lunar-eclipse.webp` | binary | binary |
| A | `src/assets/labubu/labubu-moss-guardian.webp` | binary | binary |
| M | `src/assets/labubu/labubu-obsidian-king.webp` | binary | binary |
| A | `src/assets/labubu/labubu-phantom-opera.webp` | binary | binary |
| A | `src/assets/labubu/labubu-phoenix-ember.webp` | binary | binary |
| A | `src/assets/labubu/labubu-porcelain-ming.webp` | binary | binary |
| A | `src/assets/labubu/labubu-prism-diamond.webp` | binary | binary |
| A | `src/assets/labubu/labubu-samurai-shogun.webp` | binary | binary |
| A | `src/assets/labubu/labubu-starlight-alchemist.webp` | binary | binary |
| A | `src/assets/labubu/labubu-steampunk-clock.webp` | binary | binary |
| A | `src/assets/labubu/labubu-thunder-kirin.webp` | binary | binary |
| A | `src/assets/labubu/labubu-velvet-vampire.webp` | binary | binary |
| M | `src/components/LabubuPetCuddle.tsx` | 20 | 11 |
| M | `src/lib/labubuGame.ts` | 277 | 14 |

## [v2026.12.10.13+28.81e1b83] — 2 commits lên production
<!-- deploy-entry sha=81e1b835649f841c0d665ee8e7eb68b0842f9e6e version=v2026.12.10.13+28.81e1b83 run=48423104417 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 05:43:03 GMT+7 (2026-12-09T22:43:03.094Z)
- **Commit deploy:** `81e1b835649f841c0d665ee8e7eb68b0842f9e6e` (ordinal 28)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48423104417 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 24 file thay đổi · +1544 / −9 dòng · 15 binary
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `81e1b83` (game) Labubu Pet Cuddle — animated WebP companions, retention exchange, gift & blind boxes

**docs**

- `424a749` (changelog) record successful deploy f194799 [skip ci]

Chi tiết từ body commit `81e1b83`:

- Convert uploaded /labubu pixel-art SVGs to lossless WebP (720px) in src/assets/labubu, plus generated Cyber/Diamond/Obsidian art through the same pipeline. Labubu render as images with transform-only idle bounce + cuddle jump + floating pixel hearts (CLS=0, reduced-motion respected). Retention earned only from visible active time (hidden/suspended ticks excluded); characters unlock by spending retention minutes in the Exchange Hub — never bought. Guest/Free play is ephemeral in-memory only with a clear not-saved banner; logged-in paid accounts persist sanctuary, Pro activation grants one guaranteed Rare/Secret Gift Box, Lifetime-only Blind Box rips during admin golden windows for Mythics. Entry via Word Break/Labubu selector on phone tab and Duo pane, behind labubuPetCuddle flag.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.gitignore` | 2 | 0 |
| M | `changelog.md` | 37 | 0 |
| M | `public/changelog.md` | 37 | 0 |
| M | `src/App.tsx` | 73 | 9 |
| A | `src/assets/labubu/labubu-arctic-snow.webp` | binary | binary |
| A | `src/assets/labubu/labubu-berry-secret.webp` | binary | binary |
| A | `src/assets/labubu/labubu-cyber-glitch.webp` | binary | binary |
| A | `src/assets/labubu/labubu-diamond-prism.webp` | binary | binary |
| A | `src/assets/labubu/labubu-galaxy-astro.webp` | binary | binary |
| A | `src/assets/labubu/labubu-gold-imperial.webp` | binary | binary |
| A | `src/assets/labubu/labubu-happy.webp` | binary | binary |
| A | `src/assets/labubu/labubu-honey-bee.webp` | binary | binary |
| A | `src/assets/labubu/labubu-macaron.webp` | binary | binary |
| A | `src/assets/labubu/labubu-matcha-zen.webp` | binary | binary |
| A | `src/assets/labubu/labubu-obsidian-king.webp` | binary | binary |
| A | `src/assets/labubu/labubu-panda-bamboo.webp` | binary | binary |
| A | `src/assets/labubu/labubu-pumpkin-boo.webp` | binary | binary |
| A | `src/assets/labubu/labubu-sakura-mochi.webp` | binary | binary |
| A | `src/assets/labubu/labubu-taro-cloud.webp` | binary | binary |
| A | `src/components/LabubuPetCuddle.tsx` | 715 | 0 |
| A | `src/components/LabubuSprite.tsx` | 70 | 0 |
| A | `src/hooks/useActiveRetention.ts` | 47 | 0 |
| M | `src/index.css` | 44 | 0 |
| A | `src/lib/labubuGame.ts` | 519 | 0 |

## [v2026.12.10.12+26.f194799] — 2 commits lên production
<!-- deploy-entry sha=f194799c6166e32a64c0e816f4c1ddcdd61f6d0f version=v2026.12.10.12+26.f194799 run=48421273887 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 05:32:39 GMT+7 (2026-12-09T22:32:39.145Z)
- **Commit deploy:** `f194799c6166e32a64c0e816f4c1ddcdd61f6d0f` (ordinal 26)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48421273887 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 7 file thay đổi · +311 / −33 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**fix**

- `f194799` (sync) detect static hosting, stop 405 retry loop, local-first fallback

**docs**

- `1fa1343` (changelog) record successful deploy 53005c9 [skip ci]

Chi tiết từ body commit `f194799`:

- Probe /api/v1/health once (cached): non-JSON/404/405 (GitHub Pages) marks backend unavailable and sync becomes device-local (localStorage + per-sub vault + JSON export) with no POST spam. 405/404/501 or non-JSON responses also flip to local mode. Exponential auto-sync backoff (30s-5min) with suppressed state shown as Queued, never Retry-loop. Retry button settles into local mode when backend is absent. Manual sync falls back locally (quota consumed locally). Split deployment: VITE_SYNC_API_BASE_URL + server CORS for /api/v1/sync/* and /health under GUIDE_API_ALLOWED_ORIGINS.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.env.example` | 6 | 0 |
| M | `README.md` | 6 | 0 |
| M | `changelog.md` | 26 | 0 |
| M | `public/changelog.md` | 26 | 0 |
| M | `server.ts` | 5 | 1 |
| M | `src/App.tsx` | 43 | 12 |
| M | `src/lib/googleSyncClient.ts` | 199 | 20 |

## [v2026.12.10.11+24.53005c9] — 2 commits lên production
<!-- deploy-entry sha=53005c9af92ace425629cc7b862c33756c444765 version=v2026.12.10.11+24.53005c9 run=48420897525 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 05:30:42 GMT+7 (2026-12-09T22:30:42.571Z)
- **Commit deploy:** `53005c9af92ace425629cc7b862c33756c444765` (ordinal 24)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48420897525 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 3 file thay đổi · +155 / −0 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**docs**

- `bd9a735` (changelog) record successful deploy c07cf6b [skip ci]
- `53005c9` (workflow) Vietnamese-first bilingual gate + standing auto-push on green CI

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| A | `AGENTS.md` | 83 | 0 |
| M | `changelog.md` | 36 | 0 |
| M | `public/changelog.md` | 36 | 0 |

## [v2026.12.10.10+22.c07cf6b] — 2 commits lên production
<!-- deploy-entry sha=c07cf6bdbe26a1faab518f80bcdb8acd5d3596e1 version=v2026.12.10.10+22.c07cf6b run=48420438582 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 05:28:02 GMT+7 (2026-12-09T22:28:02.614Z)
- **Commit deploy:** `c07cf6bdbe26a1faab518f80bcdb8acd5d3596e1` (ordinal 22)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48420438582 — attempt 1 · trigger: `workflow_dispatch` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 6 file thay đổi · +157 / −21 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `c07cf6b` (i18n) Vietnamese default locale, stronger EN guide lines

**docs**

- `4a91fe8` (changelog) record successful deploy e0742c6 [skip ci]

Chi tiết từ body commit `c07cf6b`:

- loadInitialLocale now falls back to vi (explicit ?lang= or saved preference still wins); toggle persists to localStorage + chrome.storage.local with cross-surface adoption in the extension; <html lang> syncs on toggle and static index/manifest declare vi. /user-guide: EN lines darkened #5F6368 -> #444746, last truncate removed, download-button EN sub-lines no longer faded.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 43 | 0 |
| M | `index.html` | 1 | 1 |
| M | `public/changelog.md` | 43 | 0 |
| M | `public/manifest.json` | 1 | 1 |
| M | `src/App.tsx` | 58 | 8 |
| M | `src/components/UserGuideView.tsx` | 11 | 11 |

## [v2026.12.10.9+20.e0742c6] — 2 commits lên production
<!-- deploy-entry sha=e0742c63caceb6832da13cc71c4f8a93a2f9f170 version=v2026.12.10.9+20.e0742c6 run=48419631893 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 05:23:46 GMT+7 (2026-12-09T22:23:46.607Z)
- **Commit deploy:** `e0742c63caceb6832da13cc71c4f8a93a2f9f170` (ordinal 20)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48419631893 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 13 file thay đổi · +117 / −50 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `e0742c6` (theme) calm color semantics — emerald admin, positive free states

**docs**

- `74c639e` (changelog) record successful deploy ee6282b [skip ci]

Chi tiết từ body commit `e0742c6`:

- Replace alarmist red Admin badge/icon (ShieldAlert) with forest emerald #137333 + Crown across header, bottom-nav, account menu, auth, admin masthead/gate and sandbox. FREE/GUEST indicators move from punitive grey to soft emerald tint; Pro nav badge '!' becomes amber spark; guide lock gate and upsell notes move red -> warm amber; sign-out/deactivate lose solid red. Quota-at-limit bars red -> amber. Red reserved for genuine errors/destructive actions. Color-only changes, identical dimensions (CLS unchanged).

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 34 | 0 |
| M | `public/changelog.md` | 34 | 0 |
| M | `src/App.tsx` | 14 | 15 |
| M | `src/components/AdminZoneView.tsx` | 9 | 9 |
| M | `src/components/AuthView.tsx` | 6 | 6 |
| M | `src/components/BrandIdentityView.tsx` | 2 | 2 |
| M | `src/components/DeveloperApiView.tsx` | 4 | 4 |
| M | `src/components/ProUpgradeView.tsx` | 3 | 3 |
| M | `src/components/SandboxRoleSwitcher.tsx` | 3 | 3 |
| M | `src/components/SyncStatusModal.tsx` | 1 | 1 |
| M | `src/components/UserGuideView.tsx` | 2 | 2 |
| M | `src/components/admin/AdminApiOpsTab.tsx` | 3 | 3 |
| M | `src/components/admin/AdminChangelogTechOps.tsx` | 2 | 2 |

## [v2026.12.10.8+18.ee6282b] — 2 commits lên production
<!-- deploy-entry sha=ee6282b44ef85335911e8a59579f939e9b4a3be8 version=v2026.12.10.8+18.ee6282b run=48418485892 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 05:17:17 GMT+7 (2026-12-09T22:17:17.840Z)
- **Commit deploy:** `ee6282b44ef85335911e8a59579f939e9b4a3be8` (ordinal 18)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48418485892 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 4 file thay đổi · +199 / −12 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `ee6282b` (print) clean A4 modal bar, PinNote+version / black IP footer

**docs**

- `5e49903` (changelog) record successful deploy fbf1b91 [skip ci]

Chi tiết từ body commit `ee6282b`:

- Remove 'A4 Markdown Export · <title>' label from top bar (badge + controls remain). Footer left: bold black PinNote beside running APP_VERSION (new src/lib/appVersion.ts, v2.4.0) in both Clean and Verified branches. Footer right: black semibold IP, '|' separator, date/time; stacks under 560px on narrow screens, single row on A4 print.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `changelog.md` | 86 | 0 |
| M | `public/changelog.md` | 86 | 0 |
| M | `src/components/NotePrintModal.tsx` | 18 | 12 |
| A | `src/lib/appVersion.ts` | 9 | 0 |

## [v2026.12.10.7+16.fbf1b91] — 7 commits lên production
<!-- deploy-entry sha=fbf1b91978451b3cfa85e841bb14140208a31061 version=v2026.12.10.7+16.fbf1b91 run=48416042654 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 05:04:00 GMT+7 (2026-12-09T22:04:00.434Z)
- **Commit deploy:** `fbf1b91978451b3cfa85e841bb14140208a31061` (ordinal 16)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48416042654 — attempt 1 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 7 commit · 31 file thay đổi · +1162 / −627 dòng
- **Tác giả commit:** github-actions[bot], duykhang68

### Commit trong phiên

**feat**

- `c0b4b7c` (admin) prominent studio lanes, visibility badges, safe deletes
- `51d3ab8` (guide) bilingual user guide (VI primary, EN below) + SEO routes
- `156978a` (telemetry) durable guide-download persistence, sample exclusion
- `b2c1373` (print) device IP left of date in A4 export footer
- `4f3089c` (responsive) mobile-first header, editor, print and bilingual guide
- `fbf1b91` (ads) durable direct-ads store, event eligibility, report sanitization

**docs**

- `e685286` (changelog) record successful deploy 96a678e [skip ci]

Chi tiết từ body commit `c0b4b7c`:

- Compact 3-lane Notices/Press/Brand segmented bar, nowrap quick-edit strip, no nested scroll trap, LIVE/SCHEDULED/DRAFT badges via isNoticePubliclyVisible(), two-step deletes, bottom Brand Save bar. Consume-once initialSection deep link (removes stale remount key). Delete orphaned AdminNoticesTab (dead code, never imported).

Chi tiết từ body commit `51d3ab8`:

- Strict stacked VI/EN pairing on all headings, steps, callouts and download buttons for Admin/Paid/Free/Guest guides. Desktop /user-guide utility button. Allow /user-guide* in robots.txt and add guide URLs to sitemap.xml.

Chi tiết từ body commit `156978a`:

- Persist real download events to data/guide-downloads.json (atomic rename, cap 500, GUIDE_DOWNLOADS_FILE override; root-anchored /data/ in gitignore). Seed rows flagged origin=seed/isSample and excluded from all metrics server+client; Admin dashboard badges SAMPLE/LOCAL. Unique [A-Z0-9]{8} letter+digit codes enforced server-side. Optional split deployment: VITE_GUIDE_API_BASE_URL (client) + GUIDE_API_ALLOWED_ORIGINS (server CORS, guide routes only); defaults unchanged so static GitHub Pages local fallback (origin=local) still works. Deployment matrix documented in README.

Chi tiết từ body commit `b2c1373`:

- Footer renders IP: <device-ip> · <date/time> (single-line, nowrap tabular-nums) in both Clean A4 and Verified Export branches. Resolution: optional VITE_GUIDE_API_BASE_URL backend /api/client-ip -> same-origin /api/client-ip -> api.ipify.org -> stale cache -> IP: N/A; 30-min cache (memory+localStorage), per-request timeouts, never blocks print. Server echo uses first X-Forwarded-For hop or socket IP, Cache-Control: no-store.

Chi tiết từ body commit `4f3089c`:

- Global overflow-x clip guard, iOS focus-zoom prevention, safe-area x padding. Header reclaimed for ticker on narrow phones (badge/game hidden <sm/420px, 44px targets). NoteCard 44px toolbar, 3-column only on desktop bucket, slash menu clamped to viewport. A4 print action bar wraps, document meta no longer squeezes title. /user-guide role tabs wrap labels with gap-px hairlines, EN lines smaller/calmer, 44px copy action. Admin studio/API/auth controls raised to 44px touch targets.

Chi tiết từ body commit `fbf1b91`:

- Persist DirectAdsState to data/direct-ads.json (DIRECT_ADS_FILE override, atomic rename) so admin edits and recorded events survive restarts. Server re-validates every impression/click (active creative/campaign/advertiser, flight window, booked slot+surface, total/daily impression caps) before counting. Public partner reports strip internal booking notes. Fair rotation among equal-priority campaigns by session impressions; 44px ad CTAs and report actions. Documented deployment/entitlement matrix in README.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.env.example` | 15 | 0 |
| M | `.gitignore` | 3 | 0 |
| M | `README.md` | 18 | 0 |
| M | `changelog.md` | 38 | 1 |
| M | `public/changelog.md` | 38 | 1 |
| M | `public/robots.txt` | 2 | 0 |
| M | `public/sitemap.xml` | 30 | 0 |
| M | `server.ts` | 268 | 11 |
| M | `src/App.tsx` | 51 | 37 |
| M | `src/components/AdminZoneView.tsx` | 48 | 22 |
| M | `src/components/AuthView.tsx` | 5 | 5 |
| M | `src/components/BrandAdReportView.tsx` | 7 | 7 |
| M | `src/components/BrandIdentityView.tsx` | 2 | 1 |
| M | `src/components/BrandScreenPreviews.tsx` | 1 | 1 |
| M | `src/components/GoogleSignInButton.tsx` | 1 | 1 |
| M | `src/components/HeaderNoticeTicker.tsx` | 5 | 4 |
| M | `src/components/MarkdownSlashEditor.tsx` | 6 | 3 |
| M | `src/components/NoteCard.tsx` | 16 | 12 |
| M | `src/components/NotePrintModal.tsx` | 21 | 11 |
| M | `src/components/SponsorBanner.tsx` | 13 | 7 |
| M | `src/components/UserGuideView.tsx` | 53 | 33 |
| M | `src/components/admin/AdminApiOpsTab.tsx` | 38 | 11 |
| M | `src/components/admin/AdminContentStudioTab.tsx` | 174 | 84 |
| D | `src/components/admin/AdminNoticesTab.tsx` | 0 | 371 |
| M | `src/data/bilingualUserGuides.ts` | 13 | 1 |
| A | `src/hooks/useDeviceIp.ts` | 24 | 0 |
| M | `src/index.css` | 43 | 0 |
| M | `src/lib/adminStore.ts` | 20 | 0 |
| A | `src/lib/deviceIp.ts` | 159 | 0 |
| M | `src/lib/guideDownloadClient.ts` | 41 | 3 |
| M | `src/types/userGuide.ts` | 9 | 0 |

## [v2026.12.10.6+9.96a678e] — 2 commits lên production
<!-- deploy-entry sha=96a678e4c209e754e4806b0313b864131334ccf4 version=v2026.12.10.6+9.96a678e run=48375862272 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm ghi nhận:** 2026-12-10 01:37:20 GMT+7 (2026-12-09T18:37:20.568Z)
- **Commit deploy:** `96a678e4c209e754e4806b0313b864131334ccf4` (ordinal 9)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48375862272 — attempt 2 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** http://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit · 5 file thay đổi · +879 / −1 dòng
- **Tác giả commit:** duykhang68

### Commit trong phiên

**docs**

- `f69dfb9` (changelog) add deploy changelog with auto-versioning system

**chore**

- `96a678e` (ci) trigger GitHub Pages deploy for changelog system

Chi tiết từ body commit `f69dfb9`:

- - changelog.md + public/changelog.md: deploy log backfilled from 5 verified successful GitHub Pages sessions (v2026.12.10.1..5) plus pre-CI appendix; served at https://pinnote.shday.app/changelog.md
- - scripts/update-changelog.mjs: appends one entry per successful deploy; auto version v<YYYY>.<MM>.<DD>.<N>+<ordinal>.<shortSha> (GMT+7 CalVer, N = deploy ordinal within day, ordinal = git rev-list --count) unless --version/CHANGELOG_VERSION is given; idempotent via deploy-entry markers
- - deploy.yml: fetch-depth 0, contents: write, and a post-success step records the deploy and commits changelog back with [skip ci]; package.json gains npm run changelog

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.github/workflows/deploy.yml` | 25 | 1 |
| A | `changelog.md` | 283 | 0 |
| M | `package.json` | 1 | 0 |
| A | `public/changelog.md` | 283 | 0 |
| A | `scripts/update-changelog.mjs` | 287 | 0 |
` (mục mới nhất lên trên cùng).
3. Workflow commit ngược `changelog.md` + `public/changelog.md` về `main`
   với thông điệp `docs(changelog): record successful deploy <sha> [skip ci]`
   — `[skip ci]` (kèm cơ chế mặc định của GitHub: push bằng `GITHUB_TOKEN`
   không kích hoạt workflow) ngăn vòng lặp deploy vô tận. Hệ quả cần biết:
   mục của phiên hiện tại có mặt trong repo ngay sau deploy, nhưng file
   `changelog.md` trên production phản ánh nó từ phiên deploy **kế tiếp**.
4. Chống trùng: mỗi mục có marker
   `<!-- deploy-entry sha=<40 ký tự> version=<...> run=<run-id> -->`.
   Chạy lại cùng một (commit + run id) không tạo mục trùng; chạy tay local
   (không có run id) thì chống trùng theo commit.

**Chạy tay khi cần** (sau một phiên deploy thành công):

```bash
npm run changelog                                   # ghi mục cho HEAD hiện tại
node scripts/update-changelog.mjs --dry-run         # xem trước mục sẽ sinh, không ghi file
node scripts/update-changelog.mjs --version=v3.0.0  # đặt phiên bản thủ công
```

### Schema của mỗi mục (đủ dữ liệu để dựng trang changelog sau này)

Heading `## [<version>] — <tiêu đề>` + marker HTML (chứa SHA đầy đủ và run id),
rồi: trạng thái ✅ SUCCESS, thời điểm ghi nhận (GMT+7 + ISO UTC), commit deploy
kèm ordinal, URL phiên GitHub Actions + trigger + người kích hoạt, URL
production, quy mô phiên (số commit/file/dòng thêm-xoá/binary), tác giả, danh
sách commit nhóm theo loại, chi tiết từ body commit, và bảng file thay đổi
(kèm +/− từng file; phiên quá lớn thì tổng hợp theo thư mục).

<!-- ENTRIES:START -->
## [v2026.12.10.5+7.e7b063e] — docs(copy): changelog notice reflects automatic viewport adaptation (no manual toggle)
<!-- deploy-entry sha=e7b063e282b5f7a10a8c530ee8ff6fe731cad562 version=v2026.12.10.5+7.e7b063e run=48373468692 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm bắt đầu phiên (GitHub Actions `createdAt`):** 2026-12-10 01:24:42 GMT+7 (2026-12-09T18:24:42Z)
- **Commit deploy:** `e7b063e282b5f7a10a8c530ee8ff6fe731cad562` (ordinal 7)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48373468692 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 1 commit · 1 file thay đổi · +1 / −1 dòng
- **Tác giả commit:** duykhang68

### Commit trong phiên

**docs**

- `e7b063e` (copy) changelog notice reflects automatic viewport adaptation (no manual toggle)

### Thay đổi chi tiết

- `src/lib/adminStore.ts`: sửa nội dung thông báo `ntc-duo-arch` ("Dual-Screen iPhone Duo & 60s Word Break Now Live in Pane 2") cho khớp tính năng viewport tự động đã lên ở phiên `.4` — bỏ câu nói người dùng "toggle seamlessly between Single Phone (390px) and iPhone Duo (780px) modes", thay bằng mô tả layout tự thích ứng theo chiều rộng màn hình thật, không còn thao tác chọn thủ công.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `src/lib/adminStore.ts` | 1 | 1 |

## [v2026.12.10.4+6.cc12bec] — 2 commits lên production (gồm cả commit chưa từng có phiên riêng)
<!-- deploy-entry sha=cc12beccef1d6f4da83542b1bd6a056e5a46e134 version=v2026.12.10.4+6.cc12bec run=48373188630 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm bắt đầu phiên (GitHub Actions `createdAt`):** 2026-12-10 01:23:19 GMT+7 (2026-12-09T18:23:19Z)
- **Commit deploy:** `cc12beccef1d6f4da83542b1bd6a056e5a46e134` (ordinal 6)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48373188630 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 2 commit (`6a14190`, `cc12bec`) · 15 file thay đổi (net diff từ `b11ff4b`) · +1404 / −126 dòng
- **Tác giả commit:** duykhang68
- **Ghi chú trung thực về lịch sử:** commit `6a14190` (fix auth) được push lúc 01:23:08 GMT+7, chỉ 4 giây trước `cc12bec` (01:23:12) — GitHub Actions không tạo run riêng cho `6a14190`, toàn bộ thay đổi của nó lên production trong phiên này (headSha = `cc12bec`). Vì vậy mục này bao gồm cả 2 commit và không tồn tại một phiên deploy riêng cho `6a14190`.

### Commit trong phiên

**fix**

- `6a14190` (auth) allow *.shday.app origins, robust Google SSO flows, fix ID-token helper

**feat**

- `cc12bec` (ui) automatic viewport adaptation, remove simulator switcher; publish techblog1

Chi tiết từ body commit `6a14190`:

- Thêm `src/lib/appOriginPolicy.ts`: giữ host đã cấu hình, cho phép mọi subdomain `https://*.shday.app` với khớp biên dấu chấm an toàn; áp dụng làm tiền kiểm Google Sign-In và mỏ neo CORS theo API key.
- Extension manifest: thêm match `https://*.shday.app/*` cho content script.
- `googleAuth`: popup-blocked → tự fallback sang redirect flow, mobile Safari dùng redirect + tiêu thụ `getRedirectResult`, hướng dẫn riêng cho in-app browser, ánh xạ mã lỗi auth chi tiết hơn. CLS không đổi (dùng lại vùng toast/lỗi sẵn có).
- `guideDownloadClient`: gọi đúng `getFirebaseIdToken` (trước đó gọi hàm không tồn tại `getGoogleAuthIdToken`); `tsc` về 0 lỗi.

Chi tiết từ body commit `cc12bec`:

- Gỡ toggle mô phỏng thủ công Single Phone (390px) / iPhone Duo (780px) và nhãn debug khỏi thanh trên cùng của desktop và thư viện brand.
- Layout theo thiết bị thật: CSS media queries + `useViewportBucket` (`matchMedia`, chỉ bắn khi qua breakpoint); `simMode` bị gỡ khỏi state lưu trữ; vỏ `lg` dạng fluid `max-w-1100px`.
- `App.tsx` xử lý thêm kết quả Google Sign-In khởi phát từ redirect.
- Xuất bản `techblog1.md` (root + `public/`) mô tả chẩn đoán và xử lý `auth/unauthorized-domain` đầu-cuối — bài này đọc trực tiếp tại <https://pinnote.shday.app/techblog1.md>.

### File thay đổi (net diff `b11ff4b..cc12bec`)

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `.env.example` | 8 | 0 |
| M | `extension-manifest.json` | 1 | 0 |
| M | `public/extension-manifest.json` | 1 | 0 |
| A | `public/techblog1.md` | 516 | 0 |
| M | `server.ts` | 3 | 2 |
| M | `src/App.tsx` | 33 | 65 |
| M | `src/components/BrandIdentityView.tsx` | 5 | 30 |
| A | `src/hooks/useViewportBucket.ts` | 46 | 0 |
| M | `src/index.css` | 4 | 13 |
| A | `src/lib/appOriginPolicy.ts` | 140 | 0 |
| M | `src/lib/googleAuth.ts` | 129 | 6 |
| M | `src/lib/guideDownloadClient.ts` | 2 | 2 |
| M | `src/lib/storageAdapter.ts` | 0 | 5 |
| M | `src/types/notes.ts` | 0 | 3 |
| A | `techblog1.md` | 516 | 0 |

## [v2026.12.10.3+4.b11ff4b] — fix(seo): sitemap dung origin pinnote.shday.app + robots toi uu + validate trong build Pages
<!-- deploy-entry sha=b11ff4bad5d9437cc1073765b83659f8eee2c61d version=v2026.12.10.3+4.b11ff4b run=48367139855 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm bắt đầu phiên (GitHub Actions `createdAt`):** 2026-12-10 00:53:29 GMT+7 (2026-12-09T17:53:29Z)
- **Commit deploy:** `b11ff4bad5d9437cc1073765b83659f8eee2c61d` (ordinal 4)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48367139855 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 1 commit · 6 file thay đổi · +82 / −53 dòng
- **Tác giả commit:** duykhang68

### Commit trong phiên

**fix**

- `b11ff4b` (seo) sitemap dung origin pinnote.shday.app + robots toi uu + validate trong build Pages

### Thay đổi chi tiết

- Đổi toàn bộ origin cũ `https://pinnote.app` sang origin production `https://pinnote.shday.app`: `homepage_url` và host match trong cả hai bản extension manifest, URL mở tab chào mừng trong `public/extension-background.js`, dòng `Sitemap:` trong `robots.txt`, và mọi `<loc>` trong `sitemap.xml` (kèm `lastmod` 2026-12-10, bỏ namespace/xhtml alternate cũ).
- `robots.txt` viết lại theo hướng tối ưu: phân tách rõ trang public được index và vùng private (workspace/ghi chú, cài đặt, auth, admin) bị chặn (`Disallow: /orangev3`...), khai báo `Sitemap: https://pinnote.shday.app/sitemap.xml`.
- `scripts/build-github-pages.mjs` (+31 dòng): bổ sung bước validate trong lúc build Pages — kiểm tra `dist/sitemap.xml` là file thật ở gốc `dist/` với XML declaration chuẩn, urlset sitemap 0.9 đóng mở đúng, không còn origin cũ, không `<loc>` lệch origin/chứa query; `robots.txt` phải chứa dòng `Sitemap:` đúng origin. Sai lệch → build fail thay vì deploy hỏng âm thầm.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| M | `extension-manifest.json` | 2 | 2 |
| M | `public/extension-background.js` | 1 | 1 |
| M | `public/extension-manifest.json` | 2 | 2 |
| M | `public/robots.txt` | 7 | 5 |
| M | `public/sitemap.xml` | 39 | 43 |
| M | `scripts/build-github-pages.mjs` | 31 | 0 |

## [v2026.12.10.2+3.8ab680f] — Redeploy thủ công cùng commit của phiên .1 (không đổi code)
<!-- deploy-entry sha=8ab680fac7179871f3d0934f032c3e478e8725bd version=v2026.12.10.2+3.8ab680f run=48365682798 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công
- **Thời điểm bắt đầu phiên (GitHub Actions `createdAt`):** 2026-12-10 00:46:15 GMT+7 (2026-12-09T17:46:15Z)
- **Commit deploy:** `8ab680fac7179871f3d0934f032c3e478e8725bd` (ordinal 3) — trùng commit với phiên `.1`
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48365682798 · trigger: `workflow_dispatch` (chạy tay) · kích hoạt bởi: duykhang68
- **Production:** https://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`)
- **Quy mô phiên:** 0 commit mới kể từ phiên `.1` (chạy lại cùng headSha `8ab680f`) · 0 file thay đổi so với phiên trước
- **Tác giả commit:** duykhang68

### Thay đổi chi tiết

- Không có thay đổi code: đây là phiên redeploy thủ công (`workflow_dispatch`) của đúng commit `8ab680f` đã deploy ở phiên `.1`, cách phiên trước 9 phút 33 giây. Phiên bản vẫn tăng `N` (`.1` → `.2`) theo quy tắc "mỗi phiên deploy thành công một mục", trong khi cụm `+3.8ab680f` giữ nguyên để chứng minh mã nguồn không đổi. Nội dung đã lên production ở phiên này chính là nội dung mô tả tại phiên `.1`.

## [v2026.12.10.1+3.8ab680f] — feat(pages): GitHub Pages base + 404 fallback, custom domain pinnote.shday.app
<!-- deploy-entry sha=8ab680fac7179871f3d0934f032c3e478e8725bd version=v2026.12.10.1+3.8ab680f run=48363745573 -->

- **Trạng thái:** ✅ SUCCESS — deploy thành công (phiên GitHub Pages đầu tiên trong lịch sử repo)
- **Thời điểm bắt đầu phiên (GitHub Actions `createdAt`):** 2026-12-10 00:36:42 GMT+7 (2026-12-09T17:36:42Z)
- **Commit deploy:** `8ab680fac7179871f3d0934f032c3e478e8725bd` (ordinal 3)
- **Phiên GitHub Actions:** https://github.com/duykhang68/pinnote/actions/runs/48363745573 · trigger: `push` · kích hoạt bởi: duykhang68
- **Production:** https://pinnote.shday.app/ (GitHub Pages, custom domain `pinnote.shday.app`; build type của Pages là `workflow`)
- **Quy mô phiên:** 1 commit · 9 file thay đổi · +195 / −17 dòng
- **Tác giả commit:** duykhang68

### Commit trong phiên

**feat**

- `8ab680f` (pages) GitHub Pages base + 404 fallback, custom domain pinnote.shday.app

### Thay đổi chi tiết

- Thêm `.github/workflows/deploy.yml`: workflow `Deploy to GitHub Pages` chạy trên push nhánh `main` và `workflow_dispatch`; quyền tối thiểu cho Pages (`contents: read`, `pages: write`, `id-token: write`), chống chạy chồng bằng concurrency group `github-pages`; các bước checkout → cài Bun → cài Node 24 → `bun install --frozen-lockfile` → build bằng `scripts/build-github-pages.mjs` với `VITE_BASE=/` và `CUSTOM_DOMAIN=pinnote.shday.app` → cấu hình Pages → upload artifact `dist/` → `actions/deploy-pages@v4`.
- Thêm `scripts/build-github-pages.mjs`: chạy `vite build`, chép `dist/index.html` thành `dist/404.html` (SPA fallback cho deep link), ghi `.nojekyll`, ghi `CNAME` khi có custom domain, tự suy base từ env (mặc định `/pinnote/` cho bản github.io, workflow production dùng `/` + `CUSTOM_DOMAIN`).
- `vite.config.ts`, `src/main.tsx`, `src/App.tsx`, `index.html`, `public/sw.js`: căn chỉnh base/scope theo `VITE_BASE` để một codebase phục vụ cả custom domain gốc lẫn sub-path `duykhang68.github.io/pinnote/`.
- `src/lib/seoEngine.ts`: chuẩn hoá canonical/origin theo domain production.
- `package.json`: thêm script `build:github-pages`.

### File thay đổi

| Trạng thái | File | + | − |
|---|---|---:|---:|
| A | `.github/workflows/deploy.yml` | 58 | 0 |
| M | `index.html` | 2 | 2 |
| M | `package.json` | 1 | 0 |
| M | `public/sw.js` | 7 | 11 |
| A | `scripts/build-github-pages.mjs` | 86 | 0 |
| M | `src/App.tsx` | 5 | 1 |
| M | `src/lib/seoEngine.ts` | 25 | 1 |
| M | `src/main.tsx` | 4 | 2 |
| A | `vite.config.ts` | 7 | 0 |

<!-- ENTRIES:END -->

---

## Phụ lục: lịch sử tiền CI (chưa có phiên deploy GitHub Pages nào được ghi nhận)

Hai commit đầu của repo tồn tại trước khi workflow GitHub Pages ra đời (phiên
`.1` ở trên), và GitHub Actions không có run nào cho chúng — nên chúng không
phải là "phiên deploy thành công" theo định nghĩa của file này. Chúng được liệt
kê ở đây để lịch sử liền mạch khi tra cứu, và cố ý **không** cấp số phiên bản
deploy.

| Ordinal | Commit | Thời điểm (GMT+7) | Tác giả | Nội dung |
|---:|---|---|---|---|
| 1 | `87ec3db` | 2026-12-10 00:16:46 | Harry | Initial commit — thêm `README.md` (11 dòng). 1 file, +11 |
| 2 | `c6ce073` | 2026-12-10 00:17:10 | Harry | `feat: add Chrome Extension MV3 manifest and core PWA configuration` — khởi tạo toàn bộ ứng dụng: 87 file, +37180 / −6 (gồm `bun.lock` 814 dòng). Phân theo thư mục: `src/components/` 25 file (+7 file trong `src/components/admin/`), `src/lib/` 16 file, `public/` 15 file (manifest, service worker, icons, robots, sitemap), `src/types/` 5 file, `src/data/` 3 file, còn lại là `server.ts`, `index.html`, cấu hình Vite/TypeScript, `package.json` và manifest MV3 cho Chrome/Edge/Brave/Cốc Cốc. |
