# PinNote — Dual-Screen Quick Notes (PWA & Chrome Extension MV3)

**PinNote** (`PN`) is a Telex-safe, local-first, zero-latency dual-screen quick notes Progressive Web App (PWA) and Chromium Extension (Manifest V3) for **Google Chrome**, **Microsoft Edge**, **Brave**, and **Cốc Cốc**.

Visit `/branding-identity` inside the app (or click the **Brand** tab / Account menu) to inspect the public Brand Identity book, Telex-safety breakdown, V1 → V2 color evolution, flat 0px component kit, and screen gallery.

## How to Package & Load Unpacked (Chrome, Edge, Brave, Cốc Cốc)

1. **Build the production bundle:**
   ```bash
   npm run build
   ```
2. **Swap the PWA manifest for the Chrome MV3 manifest inside `dist/`:**
   ```bash
   cp extension-manifest.json dist/manifest.json
   rm -f dist/extension-manifest.json dist/sw.js
   ```
   *(Optional: Zip `dist/` with `cd dist && zip -r ../pinnote-mv3.zip .` for Chrome Web Store or Edge Add-ons submission.)*
3. **Load unpacked in your browser:**
   - **Chrome:** `chrome://extensions` → Developer mode → **Load unpacked** → select `dist/`
   - **Edge:** `edge://extensions` → Developer mode → **Load unpacked** → select `dist/`
   - **Brave:** `brave://extensions` → Developer mode → **Load unpacked** → select `dist/`
   - **Cốc Cốc:** `coccoc://extensions` → Developer mode → **Load unpacked** → select `dist/`

## Deployment & User Guide Telemetry Persistence

User Guide download telemetry (`origin:'api' | 'local' | 'seed'`) behaves differently per deployment — the **seed/sample rows are always excluded from real metrics** in every mode:

| Deployment | Where telemetry persists | Cross-device Admin visibility |
| --- | --- | --- |
| **Static Cloudflare Pages frontend (`wrangler.jsonc` + `.github/workflows/cloudflare-pages.yml`)** | Nowhere server-side — there is no `server.ts` process and no writable disk. Downloads record `origin:'local'` in that browser's `localStorage` only. | No — each device only sees its own local rows (plus the flagged `SAMPLE`/`LOCAL` badges in Admin → API Dashboard). |
| **Node server, same origin (`npm run dev` / `npm start`)** | `server.ts` appends real events (`origin:'api'`) to `data/guide-downloads.json` (atomic tmp+rename, capped at 500 rows; `data/` is gitignored). Override the path with `GUIDE_DOWNLOADS_FILE` — point it at a **persistent volume** on ephemeral hosts (containers/serverless filesystems are wiped on redeploy). Rows are re-validated and reloaded on startup. | Yes — `GET /api/admin/guide-downloads` (Admin RBAC) serves the same store to every admin device. |
| **Split: Pages frontend + separate Node backend** | Same file store on the backend host. Build the frontend with `VITE_GUIDE_API_BASE_URL=https://<backend-host>` and set `GUIDE_API_ALLOWED_ORIGINS=https://pinnote.shday.app` on the backend (exact-origin CORS, guide/client-ip routes only; unset = same-origin only). | Yes, once both env vars are set. Without them the client silently keeps the static `local` fallback — nothing breaks. |

Never commit the runtime `data/` directory; back it up like any other production data file.

**Kích hoạt Cloudflare Pages (một lần):** tạo Pages project tên `pinnote` trong Cloudflare Dashboard; thêm hai secrets vào GitHub repo — `CLOUDFLARE_API_TOKEN` (token có quyền Pages: Edit) và `CLOUDFLARE_ACCOUNT_ID`; gắn custom domain `pinnote.shday.app` cho project và xóa bản ghi CNAME cũ trỏ tới `duykhang68.github.io`. Khi thiếu secrets, workflow vẫn build xanh nhưng bỏ qua bước deploy (site live giữ nguyên bản đã deploy trước đó).

**Activating Cloudflare Pages (one time):** create a Pages project named `pinnote` in the Cloudflare Dashboard; add two repository secrets — `CLOUDFLARE_API_TOKEN` (Pages: Edit token) and `CLOUDFLARE_ACCOUNT_ID`; attach the `pinnote.shday.app` custom domain to the project and delete the old CNAME record pointing at `duykhang68.github.io`. While the secrets are missing the workflow still builds green but skips the deploy step (the live site keeps serving the previous deployment).

### Direct Brand Ads (no AdSense in this phase)

First-party sponsorships only — max **1 slot per view** in 3 locked-height placements (`footer_strip_320x50` 62px, `discovery_inline_card` 84px, `extension_footer_compact` 54px; CLS = 0, never inside the note editor/Focus/Auth/Admin/checkout). Admin → Ads Ops manages Advertisers, Campaigns (flight window, pricing model, total/daily/session caps, priority, slot+surface targeting, share token) and Creatives (badge, CTA, destination + UTM), plus global Governance; the server re-validates every impression/click against active/flight/cap/slot/surface rules before counting it, and persists state to `data/direct-ads.json` (`DIRECT_ADS_FILE` override) on the Node deployment.

**Entitlement matrix** (existing pricing tiers unchanged): Guest → limited direct ads; Free account → limited direct ads; Pro (Monthly/Yearly) → 100% ad-free; Lifetime → 100% ad-free; active Review Pass → ad-free; Admin → exempt (protects metric integrity). No eligible campaign ⇒ slot unmounts cleanly with no empty box. Performance reporting lives at Admin → Ads Ops → partner report and the shareable `/partner-report/<token>` view (impressions, clicks, CTR, pacing, slot/surface/creative breakdowns, CSV/JSON/print export); public reports never expose advertiser contacts or internal booking notes. On the static GitHub Pages build there is no server — ads state/telemetry are device-local (`localStorage` + `chrome.storage` sync for the extension) until a Node backend is deployed.

### Thanh toán thẻ quốc tế qua Polar.sh / International card payments via Polar.sh

Cổng thanh toán thẻ chạy **song song** với quy trình QR/chuyển khoản hiện tại và bị khóa sau env: chưa có `POLAR_ACCESS_TOKEN` + Product ID thì trạng thái là “chưa cấu hình” và giao diện `/pricing` chỉ cho chọn QR — không lỗi, không gián đoạn. Khi đã đặt env (`POLAR_ENV`, token, webhook secret, `APP_BASE_URL` và các `POLAR_PRODUCT_*`), người dùng có thể tạo phiên checkout tại `POST /api/v1/payments/polar/checkout` (cần đăng nhập Google) và Polar gọi lại `POST /api/v1/payments/polar/webhook` với chữ ký chuẩn Standard Webhooks (dung sai 5 phút, so sánh timing-safe, chống phát lại theo `webhook-id`). Event `order.paid`/checkout thành công được ghi bền vào `data/polar-payments.json` (`POLAR_PAYMENTS_FILE`) và cấp quyền vào account mirror phía server, không cấp trùng khi webhook gửi lại.

Card payments run **alongside** the existing QR/bank-transfer flow, gated by env: without `POLAR_ACCESS_TOKEN` + Product IDs the status reads “not configured” and `/pricing` simply offers QR — nothing breaks. Once configured, signed-in users create sessions via `POST /api/v1/payments/polar/checkout` and Polar calls back `POST /api/v1/payments/polar/webhook` with Standard Webhooks signatures (5-minute tolerance, timing-safe compare, replay protection by `webhook-id`). Paid events persist to `data/polar-payments.json` (`POLAR_PAYMENTS_FILE`) and grant entitlement on the server account mirror, idempotently.

### Đồng bộ ghi chú theo môi trường triển khai / Note sync per deployment

Trên host tĩnh (GitHub Pages), ứng dụng **không** gửi `POST /api/v1/sync/*` lên máy chủ tĩnh (nơi đó trả 405): client thăm dò `GET /api/v1/health` một lần, phát hiện không có backend thì chuyển sang chế độ cục bộ trên thiết bị (ghi chú vẫn lưu ngay bằng localStorage + vault theo Google sub, xuất/nhập JSON thủ công) và không lặp lại các lần thử thất bại. Khi deploy Node backend thật (cùng origin hoặc qua `VITE_SYNC_API_BASE_URL` + `GUIDE_API_ALLOWED_ORIGINS`), các endpoint `/api/v1/sync/login|auto|manual` hoạt động như cũ với xác thực Firebase token.

On static hosting (GitHub Pages) the app does **not** POST to `/api/v1/sync/*` on a static host (which answers 405): the client probes `GET /api/v1/health` once, detects no backend, and switches to device-local mode (notes still save instantly via localStorage + per-sub vault, manual JSON export/import) without looping failed retries. With a real Node backend deployed (same-origin or via `VITE_SYNC_API_BASE_URL` + `GUIDE_API_ALLOWED_ORIGINS`), `/api/v1/sync/login|auto|manual` work as before behind Firebase token auth.

### Điểm Word Break tích lũy & tỉ lệ Túi Mù / Accumulated Word Break score & Blind Box odds

Điểm Word Break được **tích lũy và lưu bền vào hệ thống** theo tài khoản (khóa theo Google `sub` khi đã đăng nhập, khóa `guest` theo thiết bị khi chưa đăng nhập; đồng bộ sang `chrome.storage.local` trong extension, có migration từ điểm toàn cục cũ). Điểm tích lũy càng cao, tỉ lệ ra hàng hiếm trong Túi Mù Labubu càng cao theo bậc (+4% ở 500đ … tối đa +40% ở 50.000đ), cộng hưởng với tỉ lệ gốc theo hạng gói (Khách/Free 38% · Pro 60% · Lifetime 82% hàng hiếm).

Word Break points are **accumulated and persisted per account** (keyed by Google `sub` when signed in, device-local `guest` otherwise; mirrored to `chrome.storage.local` in the extension, with one-time migration from the legacy global score). The higher the lifetime points, the higher the Labubu Blind Box rare-drop chance in tiers (+4% at 500 pts … capped +40% at 50,000 pts), stacked on top of the membership base rates (Guest/Free 38% · Pro 60% · Lifetime 82% rare).

### Hai changelog tự động / Twin auto changelogs

**Nguồn sự thật duy nhất:** `changelog.md` ở root repo (deploy-log kỹ thuật nội bộ — không còn được copy ra `public/`; URL cũ `/changelog.md` redirect 301 về `/changelog`). Sau mỗi phiên deploy thành công, CI chạy `scripts/update-changelog.mjs` (ghi mục mới) rồi `scripts/generate-changelog-data.mjs` sinh `src/lib/changelogData.generated.ts` và commit ngược cả hai file (`[skip ci]`); chạy tay bằng `npm run changelog:data`.

**Single source of truth:** root `changelog.md` (internal technical deploy log — no longer copied to `public/`; the old `/changelog.md` URL 301-redirects to `/changelog`). After every successful deploy, CI runs `scripts/update-changelog.mjs` (appends the entry) then `scripts/generate-changelog-data.mjs` to regenerate `src/lib/changelogData.generated.ts`, committing both back (`[skip ci]`); run manually with `npm run changelog:data`.

- **Public — <https://shday.app/changelog>:** chỉ commit `feat`/`fix`/`perf`, version rút gọn không metadata (`v2026.12.10.33`), bullet song ngữ VI/EN theo tính năng người dùng thấy. Mục tay đã duyệt trong Admin Zone hợp nhất vào và thắng khi trùng version.
- **Public:** only `feat`/`fix`/`perf` commits, short version without build metadata, bilingual VI/EN user-facing bullets. Admin-approved manual entries merge in and win on version collisions.
- **Internal — <https://shday.app/admin/internal-changelog>** (Admin Zone, Admin SSO): toàn bộ phiên deploy — SHA đầy đủ, ordinal, phiên CI, commit + body, bảng file +/−, nút copy `git revert --no-commit <prev>..<sha>` theo phiên. Ghi chú rollback viết tay giữ nguyên cuối trang (route cũ `/admin/tech-notes` vẫn mở đúng mục này).
- **Internal — <https://shday.app/admin/internal-changelog>** (Admin Zone, Admin SSO): every deploy session — full SHA, ordinal, CI run, commits + bodies, file +/− table, one-click copy of the per-session `git revert --no-commit <prev>..<sha>`. Hand-written rollback notes remain at the bottom (the legacy `/admin/tech-notes` route opens the same view).

Lưu ý: dữ liệu tự sinh được bundle tĩnh vào JS và chỉ *hiển thị* sau cổng Admin SSO của app — tuyệt đối không ghi secret/token vào commit message hay changelog. · Note: generated data is statically bundled and only *rendered* behind the app's Admin SSO gate — never write secrets/tokens into commit messages or the changelog.

## Demo Pro Key
- Enter `PRO-2026-UNLOCK` inside the **Pro** tab to unlock Ad-Free mode, Focus Mode, all 6 themes, and AES-256-GCM encrypted backup snapshots immediately.
