# Kiến trúc hệ sinh thái PinNote & Chiến lược Monetization Hybrid (Audit 12/2026)

> **Ngày ghi nhận:** 2026-12-12 | **Phạm vi khảo sát:** 8 bề mặt sản phẩm (7 mini-app + Developer API), 175 file `src/` + `worker/`
> **Ghi chú hiệu chỉnh (12/12/2026):** Bản này đã đối chiếu lại với code đang chạy tại thời điểm publish (HEAD `5268297` — feat(monetization): 7-day funnel tracking + /admin/funnel dashboard). Ba điểm được sửa so với bản nháp audit: trạng thái funnel tracking, gói Flash $1 và Demo Key `PRO-2026-UNLOCK` — chi tiết ở mục 2 và 4.

## 1. Vấn đề

Hệ sinh thái PinNote đang mở rộng nhanh trên cùng một domain và tài khoản người dùng với 8 bề mặt sản phẩm khác nhau, nhưng doanh thu mới chỉ tập trung ở 2 điểm (Notes Pro và Pet Club). Trong khi đó, các app vệ tinh như FinPocket và NetLog tốn công vận hành (D1, Google Apps Script) nhưng chưa có paywall, danh mục giá trên `/pricing` còn treo gói Flash $1 đã hết hạn, và dù funnel tracking đã được gắn hạ tầng thì vẫn chưa có số liệu baseline 7 ngày để đo tỷ lệ chuyển đổi free → paid theo từng tính năng.

Bài viết này ghi lại toàn bộ bức tranh kiến trúc hiện tại và chiến lược monetization để làm chuẩn đối chiếu trước khi triển khai đo baseline 7 ngày.

## 2. Điều tra & Hiện trạng kỹ thuật

Qua rà soát 175 file trong `src/` và `worker/` cùng 14 file cốt lõi (`wrangler.jsonc`, `architecture.md`, `worker/index.ts`, `src/lib/pricingCatalog.ts`, `src/lib/retention.ts`), hiện trạng hạ tầng và kiếm tiền được ghi nhận như sau:

* **Hạ tầng cốt lõi:**
  * **Frontend:** React 19 + Vite + TypeScript triển khai dưới dạng PWA + Chrome Extension (MV3), kiến trúc local-first (`localStorage` / `chrome.storage` vault tách theo Google `sub`), deploy trên Cloudflare Pages (`pinnote`).
  * **Backend & Storage:** Cloudflare Worker (`worker/index.ts` xử lý `/api/*`), Cloudflare D1 (`pinnotedb`), Cloudflare R2 (`pinnote-media`), xác thực qua Google SSO, và pipeline Google Apps Script (`gas/`) phục vụ đọc sao kê HSBC.
* **Cổng thanh toán & Quyền lợi (Entitlement):**
  * **Polar.sh (MoR):** Đã khai báo đủ 8 `POLAR_PRODUCT_*` production trong `wrangler.jsonc`, webhook HMAC idempotent theo `checkout_id` ghi vào bảng D1 `polar_payments`. Cần kiểm chứng live qua `GET /api/v1/payments/polar/status`.
  * **VietQR:** Các biến `VIETQR_BANK_BIN`, `ACCOUNT_NO`, `ACCOUNT_NAME` đang trống trong `wrangler.jsonc`, nên UI đang chạy luồng chuyển khoản thủ công kèm mã tham chiếu chờ Admin duyệt tay.
  * **Quảng cáo First-party:** Tối đa 1 slot cố định/view (quản trị qua Admin Ads Ops), ẩn hoàn toàn với Pro/Lifetime.
  * **Trial không dùng thẻ:** Đổi thời gian chơi chủ động từ Word-Break (`retention.ts`, D1 `retention_exchange_tiers`): 12 giờ (43.200 giây) = 1 ngày Pro; 72 giờ (259.200 giây) = 7 ngày Pro.
* **Funnel tracking — đã có hạ tầng, chưa có baseline (đã hiệu chỉnh):**
  * Bảng D1 `monetization_events` đã tồn tại (`migrations/0012_monetization_funnel.sql`) với các cột `event_name`, `gate`, `plan_id`, `provider`, `route`, `meta_json` (không lưu PII).
  * Endpoint ghi sự kiện đã chạy: `POST /api/track/monetization` ở Worker với allowlist chặt — client chỉ được ghi `paywall_impression`, `paywall_click`, `checkout_start`, `trial_expire`; `checkout_complete` và `trial_redeem` là sự kiện server-side truth (ghi từ Polar webhook và Retention exchange, client tự gửi bị chặn).
  * Client đã gắn tracking tại các gate thật: Focus (`FocusCanvas`), Themes (`ThemesView`), Snapshot (`BackupView`), PDF (`NotePrintModal`), API (`DeveloperApiView`), và các nút checkout (`CheckoutView`, `ProUpgradeView`) qua `src/lib/monetizationTracking.ts` (sendBeacon, fallback fetch keepalive, silent-fail).
  * Dashboard đã có tại `/admin/funnel` (route Admin Zone, dữ liệu qua `GET /api/admin/monetization-funnel`): đếm theo event/gate/plan/provider/ngày và tính số user chuyển đổi từ `trial_redeem` sang `checkout_complete`.
  * **Phần còn thiếu thực sự:** chưa có số liệu baseline 7 ngày chạy đủ để đọc chuyển đổi free → paid, và cần kiểm chứng độ phủ của các event server-side (`checkout_complete`, `trial_redeem`) trên production trước khi dùng dashboard để ra quyết định giá.
* **Các điểm nghẽn phát hiện được:**
  * Gói Flash $1 (`daily-limit`) đã hết cửa sổ ưu đãi (23:59 11-12-2026 GMT+7): Worker đã chặn tạo checkout ngoài cửa sổ (trả lỗi khi `daily-limit` đóng), nhưng plan vẫn còn hiển thị trong catalogue `/pricing` (`src/lib/pricingCatalog.ts`) và Polar product vẫn còn cấu hình — cần gỡ khỏi hiển thị hoặc gia hạn có chủ đích, không để treo.
  * 4 gói Developer API add-on ($9/yr Feed Pass, credits $5/$19, Webhook Relay $4/mo) mới có ở policy/UI, chưa có Polar product ID tương ứng.
  * Demo Key `PRO-2026-UNLOCK` (đã hiệu chỉnh): cơ chế kích hoạt bằng key và trigger `?demo=1` đã bị gỡ khỏi code (changelog ghi nhận "Remove demo license key PRO-2026-UNLOCK and ?demo=1 trigger") nên nhập key không còn mở khóa Pro. Tuy nhiên chuỗi này vẫn còn sót trong copy hiển thị (thẻ preview ở `FocusCanvas.tsx`, `BrandIdentityView.tsx`, `BrandScreenPreviews.tsx`) và trong hướng dẫn ở `README.md` — cần dọn copy/hướng dẫn để không gây hiểu lầm cho người dùng và nhà phát triển đọc repo.

## 3. Giải pháp & Kiến trúc

### Bản đồ 8 bề mặt sản phẩm & Điểm ưu tiên

| Bề mặt / App | Route | Vai trò & Trạng thái tiền | Điểm ưu tiên |
|---|---|---|---|
| **PinNote Notes** | `/pinnote`, `/app` | App lõi (Telex-safe, 2 màn hình, local-first). Đã có Unified Pro ($5/mo, $48/yr, $18 Student, $60 Pack-3, $99 Lifetime) | **7.5/10** |
| **FinPocket** | `/finpocket` | Sổ chi tiêu VND, nhận dữ liệu từ NetLog. Chưa có gate/pricing | **7.2/10** |
| **NetLog** | `/hsbc-sao-ke` | Đọc & phân loại sao kê HSBC qua GAS. Chưa gate, phụ thuộc GAS đơn lẻ | **7.0/10** |
| **Focus** | `/focus` | Focus Mode + Split Preview — là gate Pro bên trong Notes | **6.8** |
| **Developer Paid API** | `/developers` | API key đọc/ghi/sync notes ra blog tĩnh (10K–150K req/mo). Add-on lẻ chưa nối Polar | **6.6/10** |
| **Pet Club** | `/pet-club` | Nuôi Labubu, 3 cửa sổ túi mù/ngày. Đã có Per-app Pass ($14/180d, $24/365d) | **6.4/10** |
| **Inner Peace** | `/inner-peace` | Phiên tập trung/thiền, cây lớn theo ngày. Chưa gate | **5.4/10** |
| **Word-Break** | `/word-break/labubu` | Game chữ giải trí, đóng vai trò phễu retention đổi phút lấy Pro trial | **5.2/10** |

### Quyết định kiến trúc Monetization: Hybrid có chủ đích

1. **Dồn lực 100% vào PinNote Notes (`/pinnote` + `/app`):** Là app duy nhất đã chạy đủ 3 lớp tiền (Subscription/Lifetime, Ad-free, Paid API), tần suất dùng hằng ngày và độ bám dính (lock-in) cao nhất.
2. **Giữ mô hình Hybrid:**
   * **Unified Pro** cho Notes (neo doanh thu chính, mở khóa Focus, 6 Themes, AES-256 Snapshot, Ad-free, API quota; riêng PDF A4 sạch không watermark chỉ mở ở Lifetime $99).
   * **Per-app Pass riêng** cho Pet Club ($14/$24) vì tệp khách hàng giải trí/sưu tầm khác hoàn toàn tệp người ghi chú.
   * **Đóng băng tính năng tiền** cho FinPocket và NetLog trong 90 ngày tới cho đến khi đo được lưu lượng ≥ 100 user hoạt động/tuần.
3. **Nguyên tắc Feature Gate:** Tuyệt đối không khóa các giá trị cốt lõi (ghi chú local, markdown, slash `/`, Ghost Text, Telex-safe, xuất `.txt`/`.json` và vòng retention Word-Break).

## 4. Kiểm chứng & Bài học

* **Đo trước, sửa giá sau:** Tuyệt đối không thay đổi bảng giá hiện tại ($5/$48/$99) khi chưa có số liệu baseline 7 ngày từ `/admin/funnel`.
* **Bài học đối chiếu audit với code:** Audit được viết trước khi commit funnel tracking land lên `main`, dẫn tới hai nhận định đã lỗi thời (chưa có tracking, Flash còn bán được). Quy trình chuẩn cho các audit sau: đối chiếu từng khẳng định với code/HEAD hiện tại trước khi publish, và ghi rõ phần nào là "chưa làm" vs "đã làm nhưng chưa đo".
* **5 hành động ưu tiên ngay sau audit (đã hiệu chỉnh):**
  1. Chạy baseline 7 ngày trên funnel đã có sẵn (`monetization_events` + `/admin/funnel`): kiểm chứng độ phủ event server-side `checkout_complete`/`trial_redeem`, dọn dữ liệu test probe sau khi verify, rồi mới đọc tỷ lệ chuyển đổi theo gate.
  2. Gọi `GET /api/v1/payments/polar/status` xác nhận Polar live và gỡ plan Flash $1 (`daily-limit`) khỏi hiển thị catalogue (checkout đã bị Worker chặn ngoài cửa sổ; giữ Polar product ở trạng thái archiv).
  3. Cấu hình VietQR BIN/STK thật vào Pages vars (giá trị thật không ghi vào repo), công khai chính sách Refund bằng văn bản (7 ngày cho gói tháng/năm, 14 ngày cho Lifetime) và dọn chuỗi Demo Key `PRO-2026-UNLOCK` còn sót trong copy hiển thị + `README.md`.
  4. Chạy content đợt 1 cho Notes (blog song ngữ + video ngắn demo Telex-safe, iPhone Duo, PDF A4 sạch).
  5. Kiểm tra `route_pageviews` 30 ngày của FinPocket và NetLog trước khi quyết định đầu tư tiếp.
