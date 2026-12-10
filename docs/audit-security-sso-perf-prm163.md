# Audit Security + Google SSO + Performance — PRM-163

Phạm vi: `src/`, `worker/index.ts` (production edge qua Cloudflare Pages;
xem `wrangler.jsonc` — Pages tĩnh + `dist/_worker.js` chỉ route `/api/*`),
`server.ts` (legacy/local split, không phải đường production),
`migrations/`, `.github/workflows/cloudflare-pages.yml`, `public/`.
Loại trừ tuyệt đối: `/focus` (`src/components/FocusCanvas.tsx` không bị chạm).

Mọi finding dưới đây được đọc trực tiếp từ code tại thời điểm audit.
Không khẳng định finding nào là P0 khi chưa chứng minh được khai thác được.

## 1. Findings (theo mức độ)

### P1-S1 — Webhook Polar ghi nhiều bước, không nguyên tử, có cửa sổ race
- **Vị trí:** `worker/index.ts:526-531` (kiểm tra trùng bằng SELECT trước),
  `:562-618` (UPDATE/INSERT polar_payments + UPDATE account_vaults tuần tự,
  cuối cùng mới INSERT `processed_webhook_events` tại `:615-619`).
- **Nguyên nhân:** check-then-act không có khóa; hai delivery song song có thể
  cùng qua SELECT trước khi bản ghi processed được insert. Crash giữa chừng
  (sau grant, trước insert processed) khiến Polar replay; các upsert hiện tại
  idempotent nên thiệt hại thấp, nhưng thứ tự paid/revoked replay có thể ghi
  đè trạng thái sai.
- **Hậu quả:** entitlement có thể bị grant/revoke lặp hoặc sai thứ tự trong
  cửa sổ race hẹp; khó truy vết vì processed chỉ ghi ở cuối.
- **Đã đúng:** lỗi D1 trả 500 để Polar retry (`:525,530,592,611,619`), không
  bao giờ ack 200 khi chưa ghi được; chữ ký HMAC encode UTF-8 cả hai phần
  (`:490-497`), so sánh hằng số thời gian (`bytesEqual :462-467`), chống
  replay bằng cửa sổ timestamp 300s (`:475`).
- **Fix vĩnh viễn:** claim-first — `INSERT ... ON CONFLICT DO NOTHING` vào
  `processed_webhook_events` ngay sau verify; nếu 0 dòng thì là duplicate.
  Gói các lệnh ghi nghiệp vụ trong một `db.batch([...])`. Viết test replay
  (paid → revoked → paid) trong CI bằng D1 local.

### P1-S2 — Event paid nhưng không map được plan vẫn bị đánh dấu processed
- **Vị trí:** `worker/index.ts:551-552` (`planId` rỗng khi product chưa map),
  `:562` bỏ qua grant, nhưng `:615-621` vẫn ghi processed và trả `ok:true`.
- **Hậu quả:** nếu Polar tạo product mới chưa cấu hình trong
  `POLAR_PLAN_IDS`/env, sự kiện bị nuốt vĩnh viễn, Polar không retry, khách
  trả tiền không được cấp quyền và không có tín hiệu lỗi.
- **Fix vĩnh viễn:** paid event mà không resolve được plan/sub phải trả 500
  (hoặc lưu vào bảng `webhook_dead_letter`) thay vì processed; thêm cảnh báo
  khi `granted=false` trên event `isPaid`.

### P1-S3 — Chưa có security headers cho HTML tại Cloudflare Pages
- **Vị trí:** không có `public/_headers` trước PRM-163; thư mục `public/`
  chỉ có `_redirects` (`/* /index.html 200`).
- **Đã sửa trong PRM-163:** thêm `public/_headers` với
  `X-Content-Type-Options: nosniff`, `Referrer-Policy`,
  `Permissions-Policy` (camera/mic/geo tắt), `X-Permitted-Cross-Domain-Policies: none`,
  và `Cache-Control: public, max-age=31536000, immutable` cho `/assets/*`.
- **Còn thiếu (theo chủ đích):** CSP chưa bật vì cần rollout report-only trước
  (Firebase auth iframe, Google Fonts, identitytoolkit). Xem Action Items.

### P1-P1 — Bundle khởi tạo một chunk 1.9MB, chưa code-split
- **Vị trí:** `src/App.tsx:77-108` eager-import toàn bộ view; build trước
  audit cho một chunk JS duy nhất ~1.9MB; không có `React.lazy` trong `src/`.
- **Fix:** nằm trong PRM-164/165 (lazy-load view nặng, giữ eager cho
  initial paint, `FocusCanvas` giữ nguyên eager theo guardrail).

### P2 findings
- **P2-S1 Analytics poisoning (thấp):** `worker/index.ts:828,850` lưu
  `body.sub` do client tự khai vào `route_pageviews.user_id` không cần auth.
  Không ảnh hưởng phân quyền (demographics chỉ ghi khi verify được token,
  `:860-885`), nhưng làm nhiễu thống kê theo user. Fix: chỉ lưu sub khi có
  Bearer hợp lệ, còn lại để null.
- **P2-S2 Không rate-limit cho `/api/track`** (`:815`): có cap độ dài trường
  (`:822-853`) nhưng không giới hạn tần suất; endpoint ghi D1 công khai dễ bị
  spam ghi. Fix: Cloudflare Rate Limiting rule cho `POST /api/track` ở tầng
  WAF, không cần code.
- **P2-S3 Fallback email dùng `lower(...)` không index được:** truy vấn tại
  `worker/index.ts:280-283,307-310,546`. **Đã sửa trong PRM-163** bằng
  migration `0008_expression_indexes.sql` (expression index cho
  `polar_payments(lower(user_email))` và `account_vaults(lower(email))`).
- **P2-S4 Hàng đợi revoked chưa được lọc:** entitlement chỉ lọc
  `status='paid' AND granted=1` + hết hạn. Đường revoke hiện tại set cả hai
  cờ nên an toàn, nhưng **PRM-163 đã bổ sung `revoked_at IS NULL`** như lớp
  phòng thủ thứ ba (`ENTITLEMENT_SQL`, `PET_PASS_SQL`, count sau revoke).
- **P2-S5 Email admin mặc định hard-code trong source:** `worker/index.ts:87`
  (`DEFAULT_ADMIN_EMAILS`). Chỉ có tác dụng khi `emailVerified=true`
  (`:136`) nên rủi ro thấp; vẫn nên chuyển hẳn sang env `ADMIN_EMAILS` và
  bỏ giá trị mặc định.
- **P2-P1 Analytics admin nạp tối đa 50.000 dòng vào bộ nhớ:**
  `worker/index.ts:1084-1088` SELECT … LIMIT 50000 rồi aggregate trong JS.
  Chỉ chạy cho admin, nhưng là đường chậm nhất của Worker. Fix: aggregate
  bằng SQL `GROUP BY` hoặc giảm cửa sổ/`LIMIT` theo từng trang.
- **P2-P2 CI chưa phủ hết cổng:** workflow chỉ chạy `audit-locale` trên
  `src/components/*.tsx` + 2 file lib (`cloudflare-pages.yml:54`) — chưa có
  `src/App.tsx`; không chạy `tsc --noEmit` trước build; thiếu secrets thì
  workflow vẫn xanh và bỏ qua deploy (`:12-14,56-68`). Fix: bổ sung bước
  typecheck, mở rộng danh sách file audit-locale, và đổi bước thiếu-secret
  thành `::error::` khi chạy trên `main`.

## 2. Google SSO — kết luận theo chuỗi lifecycle

1. **Popup-first mọi trình duyệt** (`src/lib/googleAuth.ts:489-510`),
   gồm mobile Safari/iOS Chrome; redirect chỉ là fallback khi popup bị chặn.
   Đây là fix PRM-159 cho vòng lặp logged-out do storage partitioning của
   authDomain `*.firebaseapp.com`.
2. **Settlement chạy đúng một lần mỗi lần tải trang:** `authStateReady()`
   rồi `getRedirectResult()` (`:326-349`), lỗi redirect chỉ surface khi có
   marker `pinnote_sso_redirect_pending` còn hạn 2 phút (`:284-316,:341-345`).
3. **Chống flash logged-out:** `onAuthStateChanged` hoãn phát `null` tới khi
   settlement xong rồi kiểm tra lại `auth.currentUser` (`:366-378`).
4. **Domain guard tập trung:** `src/lib/appOriginPolicy.ts:59-125` — khớp
   biên dấu chấm cho `*.shday.app`, từ chối port/username/password, là
   tiền kiểm trước popup ở `googleAuth.ts:481-483`.
5. **Token/đăng xuất:** API dùng ID token lấy mới qua `getIdToken` mỗi lần
   gọi (`googleAuth.ts:540-548`); `signOutGoogleSSO` xóa `cachedAccessToken`
   trước khi `signOut` (`:525-530`) — không còn token cũ sau đổi tài khoản.
6. **Server:** `verifyIdentity` (`worker/index.ts:112-140`) xác thực token
   qua Firebase `accounts:lookup`, admin/sub/email đều suy từ user đã verify;
   email fallback entitlement bắt buộc `emailVerified` (`:280,307`).
   `/api/auth/me` trả `cache-control: no-store` + `Vary: Authorization,
   Accept-Language` qua helper `json()` (`:91-99`), và PRM-163 đã song song
   hoá hai lần đọc D1 entitlement/pet-pass trong handler này.
7. **SPA fallback không nuốt callback:** `_redirects:12` chỉ áp cho Pages
   tĩnh; `/api/*` được route riêng tới Worker (`wrangler.jsonc`), nên callback
   Firebase (trên authDomain) và API không xung đột.

**Điểm còn lại cần theo dõi (không phải lỗi đã khẳng định):**
- `settleRedirectResult` nuốt lỗi redirect khi không có pending marker
  (`googleAuth.ts:341-343`) — chủ đích để lần tải thường im lặng, nhưng nếu
  sessionStorage bị xoá giữa chừng thì lỗi thật sẽ không hiện. Giữ nguyên,
  chỉ ghi nhận.
- Media SVG được phép upload (`worker/index.ts:86`) nhưng khi serve đã có
  `CSP: default-src 'none'; sandbox` + `nosniff` (`:226-228`) nên script
  trong SVG không thực thi trong origin ứng dụng.

## 3. Action Items To Do (ưu tiên thực thi)

| # | Việc | File/lớp |
|---|---|---|
| 1 | Webhook: claim-first idempotency + `db.batch()` nguyên tử + dead-letter khi paid không map được plan/sub | `worker/index.ts` (500-622) |
| 2 | Bật CSP theo hai bước: `Content-Security-Policy-Report-Only` 1 tuần cho phép `fonts.googleapis.com`, `fonts.gstatic.com`, `*.firebaseapp.com`, `identitytoolkit.googleapis.com`, `*.googleapis.com`; không vi phạm mới chuyển sang enforce | `public/_headers` |
| 3 | Chỉ lưu `user_id` vào pageviews khi Bearer verify được | `worker/index.ts:828,850` |
| 4 | Rate-limit WAF cho `POST /api/track` | Cloudflare dashboard/WAF |
| 5 | Bỏ `DEFAULT_ADMIN_EMAILS` hard-code, dùng env `ADMIN_EMAILS` | `worker/index.ts:87` |
| 6 | Aggregate analytics bằng SQL thay vì nạp 50k dòng | `worker/index.ts:1079-1119` |
| 7 | CI: thêm `tsc --noEmit`, mở rộng `audit-locale` cho `src/App.tsx`, thiếu secret trên `main` thì fail | `.github/workflows/cloudflare-pages.yml` |
| 8 | Code-split + CLS/perf (đang thực hiện ở PRM-164/165) | `src/App.tsx`, `src/index.css` |

## 4. How to Fix Forever (bất biến kiến trúc)

1. **Server là nguồn chân lý duy nhất** cho auth/entitlement: mọi route bảo vệ
   gọi `verifyIdentity`/`requireAdmin` ở Worker; `plan_tier` chỉ suy từ D1
   (`worker/index.ts:166-175` — client gửi `planTier` bị bỏ qua).
2. **Mọi response JSON đi qua helper `json()`** để luôn có `no-store` +
   `Vary`; response không qua helper phải được review như ngoại lệ.
3. **Webhook ghi nguyên tử:** claim event → batch ghi nghiệp vụ → mới ack;
   không ack khi chưa durable.
4. **Validate redirect/origin tập trung** tại `appOriginPolicy.ts`; không
   tự chế bộ lọc `startsWith('/')` ở nơi khác.
5. **Cổng CI tự động:** `tsc` + build + `audit-locale` (toàn bộ surface) +
   kiểm tra `_headers` tồn tại + ngân sách kích thước chunk chính; thiếu
   secret deploy trên `main` là lỗi đỏ, không phải cảnh báo xanh.
6. **Quy ước migration:** mọi truy vấn nóng mới phải có index tương ứng
   (kể cả expression index cho `lower()`), thêm migration số tiếp theo
   thay vì sửa migration cũ.

## 5. Đã áp dụng trong PRM-163

- Thêm `public/_headers` (security headers + immutable cache cho `/assets/*`).
- `migrations/0008_expression_indexes.sql`.
- Worker: lọc thêm `revoked_at IS NULL` ở 3 truy vấn entitlement;
  song song hoá entitlement + pet-pass trong `/api/auth/me`.
- Báo cáo này (`docs/audit-security-sso-perf-prm163.md`).
