# Cửa sổ test xác minh học thuật dùng một lần cho admin (30 phút)

## Vấn đề

Sau PRM-247, cổng Student chỉ cho qua tài khoản Google có email `.edu` / `.edu.vn` đã được Google xác minh. Admin không có tài khoản trường nào, nên không tự chạy thử được luồng "verified → thanh toán". Đề xuất ban đầu là hard-code Gmail của admin thành tài khoản edu "một lần duy nhất".

## Điều tra & Terminal Log

Hard-code email vào `worker/index.ts` sẽ để lại một ngoại lệ vĩnh viễn trong cổng thanh toán (repo nằm trên GitHub), không có cơ chế tự tắt. Worker vốn đã có cách nhận diện admin an toàn: `Identity.isAdmin` = email đã verified và nằm trong danh sách admin phía server. Vì vậy chỉ cần thêm một cờ do admin chủ động bật, có hạn dùng và được ghi lại trong D1.

Harness (bundle Worker thật + D1 `node:sqlite` + mock Google lookup), dùng persona admin giả `qa-admin@example.com` qua `ADMIN_EMAILS`:

```text
FUNC-ACADTEST-001  PASS  403 NOT_ACADEMIC_DOMAIN   (admin gửi request không có cờ test)
SEC-ACADTEST-001   PASS  403                       (non-admin gửi test:true)
SEC-ACADTEST-002   PASS  403                       (test:"true" dạng chuỗi)
FUNC-ACADTEST-002  PASS  200 method=admin_test expiresIn≈30m
FUNC-ACADTEST-003  PASS  re-verify trong cửa sổ giữ nguyên giờ hết hạn
FUNC-ACADTEST-004  PASS  201 checkout Student trong cửa sổ
INT-ACADTEST-001   PASS  webhook grant trong cửa sổ
SEC-ACADTEST-003   PASS  webhook sau hạn → granted=false
SEC-ACADTEST-004   PASS  mở lại 2 lần sau hạn → 403, dòng D1 rejected/admin_test/email=NULL
Tổng: 39 PASS · 0 FAIL / 39
```

## Giải pháp & Kiến trúc

- `verifyAcademicBinding(env, who, { startAdminTest })`: với admin (provider `google.com` + email verified), `readAdminTestState()` đọc dòng `academic_verifications` và trả một trong ba trạng thái `none` / `active` / `used`.
  - `active` (method `admin_test`, status verified, chưa quá 30 phút): coi như đã xác minh.
  - `none` + body `{"test":true}`: upsert dòng mới method `admin_test`.
  - Mọi trường hợp còn lại đi theo luật miền thông thường. `recordAcademicRejection` không đổi cột `method`, nên dòng giữ dấu `admin_test` mãi mãi và cửa sổ không bao giờ mở lại được.
- `academicBindingVerified()` của webhook chỉ tính binding `admin_test` khi còn trong cửa sổ 30 phút.
- Client: `/checkout?plan=student&academic_test=1` chỉ có tác dụng khi `googleProfile.isAdmin`. Khi đó client bỏ bước pre-check local, gửi `{test:true}`, và thẻ verified hiện giờ hết hạn theo GMT+7.

## Kiểm chứng & Bài học

`tsc`, `build`, `audit-locale` (0 vi phạm) và `arch:check` đều xanh; harness 39/39 PASS. Không có schema mới: tận dụng sẵn cột `method` của bảng `academic_verifications`.

Bài học: một ngoại lệ để test trong cổng thanh toán phải gắn với danh tính đã được server xác thực, có hạn dùng, chỉ dùng được một lần, và để lại dấu trong DB — tuyệt đối không phải một chuỗi email cố định trong code.

Lưu ý vận hành: bấm "Pay with Card" trong cửa sổ test là Polar production tính tiền thật ($18); hoàn tiền qua dashboard Polar nếu cần.
