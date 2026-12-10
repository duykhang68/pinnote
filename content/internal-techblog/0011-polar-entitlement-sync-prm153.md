# Nhật kí lập trình: Vá Polar/D1 entitlement, khôi phục Cloud Sync, triệt CLS và đơn ngôn ngữ toàn site [PRM-153]

## Vấn đề

PinNote (`shday.app`) có 5 nhóm lỗi chồng nhau:

1. **Thanh toán Polar không đáng tin:** `verifyPolarSignature` cấp buffer theo độ dài UTF-16 của body nên webhook chứa tiếng Việt có dấu bị cắt và xác thực sai; `handlePolarWebhook` nuốt lỗi D1 (`catch {}`) rồi vẫn ghi `processed_webhook_events` và trả 200 — Polar không retry, đơn đã trả tiền biến mất; mỗi webhook `order.paid` lại INSERT dòng mới thay vì cập nhật dòng `pending` theo `checkout_id`; gói flash `daily-limit` $1 có nguy cơ được cấp như Pro dài hạn vì không có `expires_at`.
2. **Tin cậy client:** `PUT /api/v1/vault` nhận `planTier` từ body nên client tự phong `pro`; `POST /api/track` tin `body.sub` chưa xác thực để ghi `user_demographics`; `/api/auth/me` khớp đơn theo email kể cả email chưa verified và không kiểm tra hết hạn; payload còn chứa chuỗi thừa `'orangev2'`.
3. **Paywall bypass phía client:** `ProUpgradeView` mở Pro bằng regex `^PRO-[A-Z0-9]{4}-[A-Z0-9]{4,}$` và form Review Pass kích hoạt ngay trên trình duyệt.
4. **Cloud Sync không chạy thật:** `googleSyncClient.ts` gọi `/api/v1/health` và `/api/v1/sync/login|auto|manual` nhưng Worker không có các route này — client luôn rơi về local-fallback; quota manual 3/ngày chỉ đếm ở localStorage.
5. **CLS + song ngữ chồng:** Bottom Nav nhảy `grid-cols-5 → 6` khi admin hydrate, SponsorBanner nháy 62px, RetentionHud bật khung 52px đột ngột, audit-locale báo **199 vi phạm** hard-coded/chồng VI+EN.

## Điều tra & Terminal Log

Mọi claim trong brief đều được kiểm chứng bằng lệnh thật thay vì tin mô tả:

```text
$ node scripts/audit-locale.mjs src/components/*.tsx src/components/admin/*.tsx
[audit-locale] 50 file(s), 199 hard-coded JSX sentence(s)

$ grep -rnE "rounded-|shadow-" src/ | wc -l
0

$ grep "api/v1/(health|sync)" worker/index.ts   (chỉ có /api/v1/vault)
```

Đọc schema 0001 phát hiện ba điểm spec mô tả chưa khớp thực tế, phải quyết định lại trước khi code: `checkout_id` **đã tồn tại** ở 0001 nên migration chỉ thêm `expires_at`/`revoked_at`; CHECK cũ chỉ cho `('pending','paid','failed')` nên không thể ghi `revoked/refunded` bằng ALTER — SQLite buộc rebuild bảng; client sync thực tế kỳ vọng shape `data.manualQuota` + `429 MANUAL_SYNC_LIMIT_REACHED`, không phải `manualSyncRemaining` trần như spec viết. Bốn quyết định này được chốt với người dùng trước khi sửa: rebuild bảng, lỗi API theo `Accept-Language` + code, gỡ Review Pass chỉ trong `ProUpgradeView`, và `PLAN_PRICES_USD` sửa 3 key theo `PlanTier` hiện có (pack-3/student/daily-limit đã đúng ở catalog).

## Giải pháp & Kiến trúc

**Migration 0007** rebuild `polar_payments` (giữ nguyên dữ liệu, mở rộng CHECK gồm `revoked/refunded`, thêm `expires_at`/`revoked_at`, index `(checkout_id)` và `(google_sub, status, granted)`) và thêm bảng `manual_sync_usage` cho quota sync phía server.

**Worker (`worker/index.ts`):**

- `verifyPolarSignature`: encode `signedPrefix` và `bodyBytes` bằng `TextEncoder` rồi mới cấp `Uint8Array(prefix.byteLength + body.byteLength)`.
- `handlePolarWebhook`: mọi lỗi D1 (kể cả SELECT trùng lặp) trả **500** và chỉ ghi `processed_webhook_events` sau khi các write thành công; `order.paid` UPDATE dòng pending theo `checkout_id` (INSERT chỉ khi không có dòng), `expires_at` theo gói — `daily-limit` về cuối cửa sổ flash, `monthly` +32 ngày (renew cộng từ hạn cũ nếu còn hiệu lực), `yearly/student/pack-3` +370 ngày, `lifetime` NULL; các event `subscription.revoked/canceled/past_due/unpaid`, `order.refunded`, `order.updated` (refunded) hạ `granted=0` và chỉ hạ vault `plan_tier='free'` khi user không còn đơn hiệu lực.
- Helper dùng chung `resolveEntitlement(db, who)`: admin → đơn Polar `paid AND granted=1 AND (expires_at IS NULL OR > strftime(...))` (so sánh ISO-Z qua `strftime` để đúng thứ tự thời gian) → Retention trial; fallback email **chỉ khi** `emailVerified`. Dùng cho `/api/auth/me` (trả thêm `entitlement{isPro,planId,planTier,source,expiresAt}`), cho `PUT /api/v1/vault` (bỏ hẳn `body.planTier`) và cho sync.
- `POST /api/track`: demographics chỉ ghi khi `verifyIdentity` hợp lệ, key theo sub của token.
- `err()` mới: một thông điệp duy nhất theo `Accept-Language` (mặc định vi) kèm `code` ổn định — xoá chuỗi `${vi} · ${en}`.
- Cloud Sync thật trên `account_vaults`: `GET /api/v1/health`, `POST /api/v1/sync/login|auto|manual` — merge theo `updatedAt` từng folder (client mới hơn hoặc bằng thì thắng), manual quota **server tự sinh dateKey UTC** chống sửa đồng hồ máy, hết lượt trả 429 đúng shape client chờ.

**Frontend:** `authRole.ts` mở rộng payload với `entitlement`; `App.tsx` nối server entitlement vào `accountEntitlement`/`isPro` (server trả lời xong thì server thắng tuyệt đối, local license chỉ còn là trạng thái chờ/offline), expose `refreshRoleHydration()`; Checkout polling entitlement 2s×15 sau `?status=success`, mặc định tab Polar khi Polar live mà VietQR chưa cấu hình, nút Polar luôn hiện giá gốc của gói (promo không làm lệch giá hiển thị); `ProUpgradeView` xoá regex key + Review Pass, pricing tái cấu trúc thành 3 thẻ hero (Tháng $5 · Năm $48 · Trọn đời $99) + dải phụ (Student $18 · Pack-3 $60 · Flash $1), CTA thẳng `/checkout?plan=`; Theme khóa hiện notice nội tuyến trong slot giữ chỗ, Snapshot/Banner dẫn thẳng checkout yearly; thanh đếm ngược Pro Trial cao 40px cố định.

**CLS=0:** Header đặt `min-w` cố định cho cụm phải + `width/height` cho avatar, Bottom Nav khoá `grid-cols-5` (Admin ở header/menu tài khoản), SponsorBanner giữ slot 62px trước khi auth resolve, `RetentionHud` giữ khung 52px cho guest, `smartJump` lắng nghe `scrollend` (fallback 550ms) và thay hết `scrollIntoView` thô, font fallback `size-adjust`/override trong `index.css`. CI mở rộng audit-locale lên toàn bộ `src/components/`.

## Kiểm chứng & Bài học

Unit-test bằng Bun với mock D1 + HMAC tự ký trên chính Worker thật — tất cả PASS:

```text
PASS VN payload signature accepted (200) status=200
PASS pending row UPDATE-in-place (no INSERT into polar_payments)
PASS monthly expires_at ≈ +32 days expires=2027-01-11T22:27:29.824Z (32.0d)
PASS daily-limit expires_at = window end 2026-12-11T16:59:59Z
PASS D1 failure returns 500 status=500
PASS processed_webhook_events NOT written on failure
PASS bad signature rejected (400)

PASS GET /api/v1/health
PASS sync/login ok + folders + manualQuota
PASS sync/auto merge keeps newer server folder
PASS sync/auto does not consume quota
PASS sync/manual #1 ok remaining=2
PASS sync/manual #2 ok remaining=1
PASS sync/manual #3 ok remaining=0
PASS sync/manual 4th -> 429 MANUAL_SYNC_LIMIT_REACHED + quota
PASS sync without token -> 401

$ npx tsc --noEmit && npm run build        -> xanh
$ node scripts/audit-locale.mjs src/components/*.tsx src/components/admin/*.tsx ...
[audit-locale] 53 file(s), 0 hard-coded JSX sentence(s)
$ grep -rnE "rounded-|shadow-" src/ worker/ | wc -l   -> 0
$ git diff --name-only | grep -i focus     -> (không có; FocusCanvas không bị động)
```

Bài học rút ra:

- **Đừng tin mô tả trong ticket — hãy đọc schema và client contract trước.** Ba điểm lệch (cột đã tồn tại, CHECK không ALTER được, shape response client chờ) nếu code theo chữ sẽ vỡ âm thầm ở production.
- **Webhook phải fail-loud:** trả 200 sau lỗi ghi DB là cách an toàn nhất để mất tiền của khách; 500 + không ghi processed-event biến retry của Polar thành cơ chế tự lành.
- **So sánh thời gian dạng chuỗi phải trung thực:** `expires_at` ISO-Z so với `datetime('now')` dạng `YYYY-MM-DD HH:MM:SS` lệch thứ tự trong cùng một ngày — phải chuẩn hoá một phía bằng `strftime`.
- **Quota đếm ở client không phải quota:** dateKey do server sinh mới chống được việc sửa đồng hồ thiết bị.
- **CLS là bài toán sở hữu slot:** mọi bề mặt chỉ xuất hiện sau hydrate (banner, HUD, badge) cần khung giữ chỗ có sẵn; sửa từng điểm lẻ rẻ hơn nhiều so với đo lại toàn trang.
