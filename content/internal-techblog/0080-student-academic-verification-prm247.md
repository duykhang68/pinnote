# Xác minh email học thuật cho gói Student — không bên thứ 3, gắn chặt tài khoản Google

## Vấn đề

`/checkout?plan=student` (Pro Yearly $18 thay vì $48) mới chỉ có một phép so đuôi email: `isAcademicEmail()` ở client và một bản sao `endsWith('.edu')` trong `handlePolarCheckout`. Không có bước "xác minh" thật, không gắn gì vào D1, và webhook Polar cấp quyền mà không kiểm lại. Yêu cầu: hiện thực hoá xác minh ngay tại checkout, gắn vào tài khoản Google, không dùng dịch vụ bên thứ 3 kiểu SheerID — rồi đóng vai sinh viên và thử gian lận.

## Điều tra & Terminal Log

Đọc code cho thấy ba lỗ:

1. **Link Polar tĩnh của gói Student bị lộ công khai.** Endpoint không cần đăng nhập trả cả `checkoutLinks`:

```text
$ curl -s https://shday.app/api/v1/payments/polar/status | python3 -c ...
True production {... 'student': True ...}
{'monthly': 'https://buy.polar.sh/polar_cl_Sipws…', ..., 'student': 'https://buy.polar.sh/polar_cl_iHrMF…', ...}
```

Mở thẳng link đó để mua $18 là qua mặt hoàn toàn cổng kiểm tra; webhook sau đó tìm `sub` qua `account_vaults.email` rồi cấp Pro Yearly.

2. **Không kiểm tra provider / email verified.** `verifyIdentity()` lấy `g?.email || user.email`, nên tài khoản Firebase email/mật khẩu với email `.edu` tự gõ sẽ lọt qua cổng. Thử thật trên Identity Toolkit bằng API key công khai:

```text
$ curl -X POST "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=…" -d '{"email":"qa-cheat-…@example.edu",...}'
ERROR: OPERATION_NOT_ALLOWED
```

Provider email/mật khẩu đang tắt trong Firebase nên lỗ này hiện chưa khai thác được, nhưng chỉ có cấu hình console giữ nó lại. Không tạo ra tài khoản test nào.

3. **So đuôi lỏng lẻo** (`split('@').pop()`): không kiểm cú pháp, không chặn homoglyph hay dấu chấm cuối.

## Giải pháp & Kiến trúc

Chuỗi tin cậy, không bên thứ 3 (Google SSO vốn đã là nhà cung cấp danh tính của app):

- `src/lib/academicEligibility.ts` (dùng chung client + Worker): `classifyAcademicEmail()` nghiêm ngặt (ASCII, đúng 1 dấu `@`, nhãn hostname hợp lệ, hậu tố `.edu` / `.edu.vn` phải có nhãn trường phía trước) + `evaluateAcademicIdentity()` yêu cầu provider `google.com` và `emailVerified`. Copy từ chối VI/EN theo 6 mã lý do.
- Worker: `Identity.provider`; `POST /api/v1/academic/verify` ghi bảng D1 `academic_verifications` (migration `0015`). Unique index một phần `email WHERE status='verified'` đảm bảo **1 email học thuật = 1 tài khoản Google**; lỗi UNIQUE khi race được chuyển thành `EMAIL_ALREADY_BOUND`. Dòng bị từ chối chỉ lưu domain + mã lý do, không lưu email.
- `handlePolarCheckout` với plan `student` gọi cùng `verifyAcademicBinding()` và gắn `academic_domain` vào metadata Polar.
- Webhook: đơn student chỉ được grant khi `sub` có binding verified. Ngược lại ghi `status='failed'`, `granted=0`, `event_type='…:academic_hold'`. Ràng buộc CHECK của `polar_payments` (0007) không cho thêm status mới, nên Polar `paid` so với ledger `failed` sẽ hiện thành `STATUS_MISMATCH` trên `/admin/revenue` để admin hoàn tiền.
- `/api/v1/payments/polar/status` bỏ `checkoutLinks.student`.
- `CheckoutView`: `AcademicStatusCard` cao cố định `min-h-[64px]` (CLS = 0) với các trạng thái checking / verified / rejected / error; panel từ chối theo mã, kèm nút "Use school Google account" và "Switch to Pro Yearly". Nút thanh toán bị khoá cho tới khi verified.

Repo local lệch với `origin/main` (origin có PRM-240→246, local có 3 commit riêng và 43 file bẩn), nên patch được áp lên một worktree tách từ `origin/main`, và PRM-239 (đã có người dùng) được đổi thành PRM-247.

## Kiểm chứng & Bài học

Harness Node: bundle Worker thật bằng esbuild, D1 dùng shim `node:sqlite` đã áp toàn bộ migrations, mock Google `accounts:lookup` theo từng persona:

```text
FUNC-ACADEMIC-001..006  PASS  (hcmus.edu.vn, stanford.edu, MIT.EDU viết hoa, checkout 201, idempotent, copy theo Accept-Language)
SEC-ACADEMIC-001..021   PASS  (gmail, lookalike, edu.vn trần, student-edu.com, edu.vn.com, homoglyph, dấu chấm cuối, 2 dấu @,
                               tài khoản email/mật khẩu, email chưa verified, ẩn danh, tái dùng email, giả body, không token,
                               JWT alg:none, race 2 tài khoản, dòng rejected không lưu email, ẩn link tĩnh, webhook giữ đơn, chữ ký giả)
INT-ACADEMIC-001..002   PASS  (webhook grant đúng + replay → duplicate)
REG-ACADEMIC-001        PASS  (gmail vẫn mua Pro Yearly bình thường)
Tổng: 30 PASS · 0 FAIL / 30
```

`tsc --noEmit` xanh, `npm run build` xanh, `audit-locale` 0 vi phạm, `arch:check` OK.

Bài học:
1. Một cổng giá chỉ có ý nghĩa khi **mọi** đường thanh toán đều đi qua nó; link tĩnh lộ công khai là đường vòng dễ thấy nhất.
2. Danh tính phải khoá theo provider, không chỉ theo chuỗi email.
3. Webhook là nơi chốt sự thật cuối cùng.

Giới hạn còn lại: chưa phát hiện được cựu sinh viên còn giữ tài khoản Google gắn email trường, và một số trường cấp email `.edu` khá dễ dàng. Muốn chặn chặt hơn phải xác minh lại định kỳ hoặc kiểm claim `hd` của Google Workspace.
