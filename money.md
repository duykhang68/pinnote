# money.md — Kiến trúc kiếm tiền của PinNote (shday.app)

> **Dựng lại ngày 13/12/2026 từ code đang chạy trên `origin/main` (`4d04960`).**
> Bản `money.md` cũ chưa từng được commit. Nó còn trong repo lúc 14:03 ngày
> 12/12/2026 và đã mất trước 21:29 cùng ngày; không còn bản nào để khôi phục.
> File này **không phải bản gốc**, mà là bản viết lại bám sát code. Khi code
> đổi thì sửa file này theo. Nguồn sự thật vẫn là code và `architecture.md`.
>
> Nội bộ: tuyệt đối không ghi secret, token, product ID, link checkout thật
> hay dữ liệu khách hàng vào đây; chỉ ghi **tên** biến môi trường.

## 1. Bảng giá (nguồn: `src/lib/pricingCatalog.ts`)

| `id` | Tên VI / EN | Giá hiển thị | Thu thực (`amountUsd`) | Hạn quyền (`polarExpiresAt`) | Tier admin | Loại |
|---|---|---|---:|---|---|---|
| `yearly` | Theo năm / Yearly | $4/tháng | $48 | +370 ngày | Pro Yearly | subscription |
| `monthly` | Hằng tháng / Monthly | $5/tháng | $5 | +32 ngày (gia hạn cộng dồn) | Pro Monthly | subscription |
| `pack-3` | 3 thiết bị / hồ sơ | $5/tháng | $60 | +370 ngày | Pro Yearly | subscription |
| `student` | Học sinh / Giáo viên | $18/năm | $18 | +370 ngày | Pro Yearly | subscription |
| `daily-limit` | Flash $1 / Daily Limit | $1 | $1 | tới hết cửa sổ flash | Pro Monthly | one-time-promo |
| `lifetime` | Trọn đời / Lifetime License | $99 | $99 | vĩnh viễn (`NULL`) | Lifetime | one-time-promo |
| `wordbreak-lifetime` | (chỉ ở Worker) | — | $29.99 | vĩnh viễn | Lifetime | không có link checkout |

- **Free:** thư mục không giới hạn, 3 ghi chú/thư mục, Markdown + lệnh `/` + Ghost Text, bố cục 1/2 màn hình, Word-Break, xuất TXT/JSON. Có tối đa 1 vị trí quảng cáo tài trợ.
- **Cổng Pro thật** (khớp `MONETIZATION_GATES`): Focus Mode + Split Preview, 6 giao diện, snapshot mã hoá AES-256, không quảng cáo, Paid Sync API.
- **Paid Sync API:**

  | Gói | Hạn mức | Quyền |
  |---|---|---|
  | Monthly, Flash | 10K req/tháng | đọc/sync |
  | Yearly, Pack-3, Student | 50K req/tháng | đọc + ghi + webhook |
  | Lifetime | 150K req/tháng | đầy đủ |
  | Free | add-on Feed Pass $9/năm | — |

- **PDF A4 sạch, không watermark:** chỉ gói Lifetime. Mọi gói khác có footer xác thực.
- **Pack-3:** 3 hồ sơ trên một tài khoản Google; các gói khác 1 hồ sơ.
- **Flash $1** (`src/lib/promoCodes.ts`):
  - Chỉ bán trong cửa sổ `2026-12-10 06:32` → `2026-12-11 23:59:59` GMT+7, nay **đã hết hạn**.
  - Mua bằng thẻ Polar hoặc đổi mã promo; cần đăng nhập Google SSO.
  - Tỷ giá hiển thị cố định 1 USD = 27.000 VND (`USD_TO_VND_RATE`).
- **Không có hẹn giờ Pomodoro** ở gói nào; không được quảng cáo tính năng này.

## 2. Kênh thanh toán

### 2.1 Polar (kênh đang chạy duy nhất)

- Cấu hình chỉ ở server (`src/lib/polarConfig.ts`); trình duyệt hỏi trạng thái qua `GET /api/v1/payments/polar/status`. Thiếu biến môi trường thì `enabled: false`, không ném lỗi.
- Biến môi trường (chỉ ghi tên):
  - `POLAR_ENV`, `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `APP_BASE_URL`
  - `POLAR_PRODUCT_PRO_MONTHLY | _PRO_YEARLY | _STUDENT | _LIFETIME | _PACK_3 | _DAILY_LIMIT | _WORDBREAK_LIFETIME`
  - `POLAR_CHECKOUT_LINK_MONTHLY | _YEARLY | _PACK_3 | _STUDENT | _LIFETIME | _DAILY_LIMIT`
  - Pack-3 không có product riêng thì dùng product Pro Yearly.
- Luồng mua:
  1. `/pricing` → `/checkout`.
  2. `POST /api/v1/payments/polar/checkout` tạo một dòng `polar_payments` ở trạng thái `pending` (gắn `google_sub`, `plan_id`).
  3. Khách thanh toán trên Polar.
  4. Polar gọi webhook.
- Webhook: `POST /api/v1/payments/polar/webhook` (và alias `POST /api/webhooks/polar`).
  - Sai chữ ký thì trả 400.
  - **Chống xử lý trùng:** `webhook-id` đã có trong `processed_webhook_events` thì trả `duplicate: true`. Event chỉ được đánh dấu đã xử lý **sau khi** mọi lệnh ghi D1 thành công.
  - Lỗi D1 thì trả **500** để Polar gửi lại; không bao giờ trả 200 cho event chưa ghi được.
  - **Event được tính là đã trả tiền:** `order.paid`, `checkout.succeeded`, `subscription.active`, `order.created` (status `paid`), `checkout.updated` (status `succeeded`).
    - Lật dòng `pending` thành `paid`, đặt `granted = 1`, tính `expires_at` theo bảng ở mục 1.
    - Set `account_vaults.plan_tier = 'pro'`.
    - Ghi `checkout_complete` vào `monetization_events` từ phía server.
  - **Hoàn tiền:** `order.refunded` (hoặc `order.updated` với status `refunded`) chuyển dòng sang `refunded`.
  - **Thu hồi:** `subscription.revoked`, `.canceled`, `.past_due`, `.unpaid` chuyển dòng sang `revoked`.
  - Sau khi hoàn hoặc thu hồi: nếu tài khoản không còn dòng `paid` hợp lệ nào thì vault về `free`.
  - Product lạ hoặc đã lưu trữ: xác nhận đã nhận nhưng **không** cấp quyền, và cũng không thu hồi quyền của gói khác.
  - **Giữ đơn Student (PRM-247):** đơn `student` đã trả tiền nhưng tài khoản chưa có liên kết học thuật hợp lệ thì ghi `failed` với `granted = 0` và đuôi `:academic_hold` trong `event_type`. `/admin/revenue` sẽ báo `STATUS_MISMATCH` để admin hoàn tiền hoặc duyệt tay.

### 2.2 VietQR / chuyển khoản (đang tắt)

- `QR_PAYMENT_ENABLED = false` trong `src/lib/vietQR.ts` (PRM-238).
- Toàn bộ đường QR vẫn giữ trong code sau cờ này: payload NAPAS EMVCo, nội dung chuyển khoản `SHDAY <PLAN> <SHORT_USER_ID>` (`PLAN_MEMO_CODE`), form chứng từ, admin duyệt ở `/admin/payments`.
- Thông tin ngân hàng lấy từ biến môi trường `VIETQR_BANK_BIN`, `VIETQR_ACCOUNT_NO`, `VIETQR_ACCOUNT_NAME`; không hardcode.
- Bật lại: đổi cờ thành `true`. Khi đó `checkout_complete` của VietQR chỉ được ghi khi admin duyệt.

## 3. Quyền lợi (entitlement) — D1 là nguồn sự thật

`resolveEntitlement` trong Worker (PRM-153) được dùng chung cho `/api/auth/me`, vault và sync. Thứ tự xét:

1. Admin → Pro (`source: 'admin'`).
2. Dòng `polar_payments` có `status = 'paid'`, `granted = 1`, `revoked_at IS NULL` và chưa hết hạn, khớp `google_sub`. Nếu không có, khớp email **chỉ khi** email đã được Google xác minh.
3. Pro trial từ Retention còn hạn (`retention_balances.pro_trial_until`) → `Pro Trial`.
4. Còn lại → Free.

Khi server đã trả lời, client không tự cấp Pro dựa trên license hoặc cache cũ nữa.

### Student / Educator (PRM-247, PRM-248)

- `POST /api/v1/academic/verify`. Bảng `academic_verifications` có ràng buộc unique trên email: một email học thuật chỉ liên kết với một tài khoản Google.
- Điều kiện xác thực:
  - đăng nhập Google SSO;
  - email đã được Google xác minh;
  - tên miền đuôi `.edu` hoặc `.edu.vn` có tên trường đứng trước; chặn các tên miền giả dạng.
- Webhook kiểm tra lại liên kết này khi đơn được trả tiền.
- PRM-248 có cửa sổ test 30 phút dành cho admin (`method = 'admin_test'`).

## 4. Retention: chơi game đổi Pro trial (PRM-147)

- API: `POST /api/retention/sync`, `GET /api/retention/status`, `POST /api/retention/exchange`.
- Bảng D1: `retention_balances`, `retention_redemptions`.
- Thời gian chơi (giây) do server đếm; mỗi lần sync bị server giới hạn mức cộng tối đa, nên client bị sửa cũng không tạo được thời gian. Khách chưa đăng nhập không gọi các endpoint này.

| Tier | Giá (giây chơi) | Phần thưởng |
|---|---:|---|
| `hint_pack_20` | 1.800 (30 phút) | +20 gợi ý |
| `hint_pack_100` | 7.200 (2 giờ) | +100 gợi ý |
| `pro_trial_1d` | 43.200 (12 giờ) | Pro trial 1 ngày |
| `pro_trial_7d` | 259.200 (72 giờ) | Pro trial 7 ngày |

- Đổi quà idempotent theo `idempotency_key`. Trial cộng dồn từ hạn hiện tại nếu còn hạn.
- `trial_redeem` được ghi từ phía server.

## 5. Quảng cáo

- **Vị trí quảng cáo** (`src/lib/adEntitlement.ts`): `footer_strip_320x50`, `discovery_inline_card`, `extension_footer_compact`.
  - Tối đa **1 vị trí hiển thị mỗi viewport**.
  - Không chồng lên editor hay nút CTA chính; CLS = 0.
  - Gỡ ngay với tài khoản Pro/Lifetime.
- **Quảng cáo thương hiệu trực tiếp:** `src/lib/directAdsClient.ts` gửi impression/click theo kiểu không chặn luồng; trạng thái lưu ở bảng `direct_ads_state`.
- Quản trị: `/admin/ads`, `/admin/ad-spots`. Chi tiết xem `README.md`, mục “Direct Brand Ads”.

## 6. Đo lường phễu (AGENTS.md: Monetization & Funnel Telemetry)

- Client (`src/lib/monetizationTracking.ts`) gọi `POST /api/track/monetization`:
  - dùng `sendBeacon`, dự phòng bằng `fetch({ keepalive: true })`, nuốt lỗi im lặng;
  - Worker xử lý bằng `ctx.waitUntil` và trả 204 ngay.
- Event client được gửi: `paywall_impression`, `paywall_click`, `checkout_start`, `trial_expire`.
- **Event chỉ server được ghi:** `checkout_complete` (Polar webhook / admin duyệt VietQR), `trial_redeem` (Retention exchange). Server từ chối bản do client gửi.
- Gate: `focus | themes | snapshot | api | pdf | note_limit | ads`. Provider: `polar | vietqr | retention`.
- Không ghi PII (email, IP thô, thẻ) vào `meta_json`. Dọn dòng test sau mỗi lần kiểm chứng production.
- Xem phễu 7 ngày: `/admin/funnel` ← `GET /api/admin/monetization-funnel`.

## 7. Đối soát doanh thu

- `/admin/revenue` ← `GET /api/admin/polar/revenue`: so đơn trên Polar với sổ `polar_payments`.
- Các mã lỗi:

  | Mã | Mức | Ý nghĩa |
  |---|---|---|
  | `MISSING_IN_LEDGER` | high | Polar có đơn, sổ D1 không có |
  | `MISSING_IN_POLAR` | high | sổ D1 có dòng, Polar không có |
  | `STATUS_MISMATCH` | high | trạng thái lệch, ví dụ đơn Student bị giữ |
  | `AMOUNT_MISMATCH` | medium | số tiền lệch |

- Đơn hoàn tiền một phần hoặc toàn phần được đếm riêng (`refundedOrders`).
- Quản lý mã promo ở `/admin/promo-codes`.

## 8. Bảng D1 liên quan (`pinnotedb`)

`polar_payments`, `polar_payments_new`, `processed_webhook_events`, `account_vaults` (cột `plan_tier`), `academic_verifications`, `retention_balances`, `retention_redemptions`, `monetization_events`, `direct_ads_state`.

## 9. Nguyên tắc bất biến

1. Tracking không bao giờ được chặn hay làm vỡ luồng thanh toán.
2. Doanh thu và quyền lợi chỉ được xác định từ phía server (webhook đã kiểm chữ ký, D1). Không tin số tiền client gửi.
3. Webhook chỉ xử lý mỗi event một lần, lỗi thì trả 500 để gửi lại; không bao giờ trả 200 khi chưa ghi xong.
4. Không hardcode secret, link checkout hay thông tin ngân hàng; tất cả qua biến môi trường của Worker.
5. Thêm hoặc đổi route, endpoint, bảng tiền tệ thì chạy `npm run arch:sync` cùng commit, và cập nhật file này.

## 10. Việc còn mở / rủi ro

- Flash `daily-limit` đã hết hạn (11/12/2026) nhưng vẫn còn trong `PRICING_TIERS` và bảng so sánh. Cần quyết định gỡ khỏi `/pricing` hay mở đợt mới.
- `wordbreak-lifetime` ($29.99) có trong Worker nhưng không có link checkout và không có trong `PRICING_TIERS`. Cần làm rõ: bán thật hay chỉ là dữ liệu cũ.
- VietQR đang tắt, nên khách Việt Nam không có thẻ quốc tế không có kênh trả tiền.
- Tab `Prompt_Archive` thiếu dòng PRM-245 → 252, nên webhook trạng thái báo “Prompt ID not found” (không liên quan tiền nhưng ảnh hưởng theo dõi task).
- Ý tưởng KPI để theo dõi trên `/admin/funnel`:
  - impression → click → `checkout_start` → `checkout_complete` theo từng gate;
  - tỷ lệ `trial_redeem` → trả phí;
  - doanh thu thuần sau hoàn tiền (từ `/admin/revenue`).
