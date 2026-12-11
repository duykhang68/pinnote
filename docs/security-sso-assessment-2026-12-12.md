# Đánh giá bảo mật đăng nhập SSO — PinNote (2026-12-12)

- **Ứng dụng:** https://shday.app
- **Luồng SSO:** Google SSO (OAuth 2.0 / OIDC qua Firebase Authentication). Frontend lấy Google ID token, gửi `Authorization: Bearer <idToken>`; Worker `verifyIdentity` (worker/index.ts) xác thực phía server bằng `identitytoolkit.googleapis.com/v1/accounts:lookup`. Không có username/password tự quản, không có bước MFA trong app (MFA thuộc tài khoản Google phía provider).
- **Test account:** không được cung cấp → các kịch bản cần token hợp lệ thật ghi SKIP kèm phân tích thiết kế, không giả PASS.
- **Endpoint liên quan:** `/auth`, `GET /api/auth/me`, `POST /api/v1/sync/login|auto|manual`, `/api/v1/vault`, `/api/admin/*`.
- **Phương pháp:** probe HTTP read-only (GET + 2 POST rỗng bị chặn 401 trước khi xử lý, không ghi dữ liệu) + chạy runner `ii` (`RUN-20261212-042635-f0f1`, log trong `logs/test_intergration.log`).

## Kết quả theo kịch bản

| # | Kịch bản | Kết quả | Bằng chứng / Mô tả | CWE |
|---|----------|---------|--------------------|-----|
| 1 | Luồng SSO cơ bản — trang đăng nhập tải được | PASS | `GET /auth` → HTTP 200, shell `lang="en"` | — |
| 2 | Đăng nhập thành công bằng tài khoản hợp lệ, tạo session/token | SKIP | Không có test account; không thể tạo ID token thật để kiểm chứng luồng thành công. Đường bị từ chối (không token/token giả) hoạt động đúng ở mọi probe bên dưới. | — |
| 3 | Token giả mạo `alg: none` (không chữ ký, claim admin) | PASS | `GET /api/auth/me` với JWT `alg=none` tự chế → HTTP 401 | CWE-347 |
| 4 | Token giả mạo HS256 ký bằng `secret` (thuật toán thay thế) | PASS | JWT HS256 tự ký → HTTP 401 (server ủy quyền Google `accounts:lookup`, không tự verify bằng key yếu) | CWE-347 |
| 5 | Token RS256 chữ ký giả + claim email admin | PASS | JWT RS256 chữ ký ngẫu nhiên, claim `tamsudev.com@gmail.com` → HTTP 401 (claim tự khai không được tin) | CWE-287, CWE-347 |
| 6 | Token rác / không token | PASS | Cả hai → HTTP 401, body dùng chung `AUTH_REQUIRED` | CWE-287 |
| 7 | Token truyền qua query string thay vì header | PASS | `GET /api/auth/me?token=<jwt giả>` → HTTP 401 (chỉ chấp nhận Bearer header) | CWE-287 |
| 8 | Token sau logout còn dùng được không | SKIP | Không có token thật để test thực nghiệm. Phân tích thiết kế: ID token stateless, logout = client `signOut` + xóa cache in-memory (token không lưu localStorage/sessionStorage — đã kiểm chứng trong `src/lib/googleAuth.ts`); token đã phơi bày vẫn hợp lệ tới khi hết hạn (≤1h) vì không có server-side revocation theo từng token. Rủi ro thấp (token nằm trong memory, khó đánh cắp), ghi nhận để cân nhắc nếu sau này cần revocation. | CWE-613 (thông tin) |
| 9 | Open redirect qua `redirect_uri` / `next` bị thay đổi | PASS | `GET /auth?redirect_uri=https://evil.example/phish` và `?next=...` → HTTP 200, không có header `Location` nào trỏ ra ngoài; client không đọc các tham số này | CWE-601 |
| 10 | CSRF trên luồng OAuth `state` | PASS | App không có endpoint server-side nhận `state`/`redirect_uri` tùy ý; luồng redirect do Firebase SDK quản lý phía client, mọi API đều yêu cầu Bearer token hợp lệ trên từng request (không dựa vào cookie session để xác thực các endpoint đã test) | CWE-352 |
| 11 | Bỏ qua MFA bằng cách gọi trực tiếp endpoint sau xác thực | PASS | Không có bước MFA trong app; gọi thẳng `GET /api/admin/architecture` không token → HTTP 401. Worker kiểm tra identity trên từng request, không có “cổng sau” nào bỏ qua kiểm tra | CWE-862 |
| 12 | Username enumeration qua thông báo lỗi | PASS | Không có bề mặt username/password (federated Google). Body lỗi không token và token rác giống hệt nhau (`AUTH_REQUIRED`), không lộ thông tin tài khoản | CWE-203 |
| 13 | Chống dò token/mật khẩu (rate limiting) | **FAIL** | 15 request liên tiếp với token rác tới `/api/auth/me` → cả 15 đều HTTP 401, không có HTTP 429/throttle. Mức độ thấp: không gian token Google không thể dò thực tế, nhưng endpoint không có rate limit riêng và mỗi attempt tốn một lần gọi Google API (rủi ro lạm dụng/quota). Khuyến nghị: giới hạn theo IP ở Worker cho các endpoint auth (vd 20 req/phút/IP) + cache kết quả reject ngắn hạn. | CWE-307 |
| 14 | Policy drift giữa web và kênh khác (extension/mobile) | PASS | Extension dùng cùng cơ chế Bearer + cùng Worker endpoints; `GET /api/v1/vault` không token → HTTP 401, `POST /api/v1/sync/login` rỗng không token → HTTP 401. Không phát hiện đường xác thực lỏng hơn phía extension | CWE-287 |

## Tổng kết

- **PASS: 11** · **FAIL: 1** · **SKIP: 2** (đều do thiếu test account, kèm phân tích thiết kế)
- Không phát hiện lỗ hổng xác thực nghiêm trọng: token giả mọi dạng (`alg=none`, HS256 tự ký, RS256 chữ ký giả, claim admin tự khai) đều bị từ chối vì server ủy quyền Google xác thực; không open redirect; không enumeration; API admin/sync/vault đều chặn khi chưa đăng nhập.
- Điểm cần xử lý duy nhất: **thiếu rate limiting ở endpoint auth** (CWE-307, mức thấp) — khuyến nghị thêm giới hạn theo IP ở Worker.
- Quan sát thiết kế (không phải lỗi khai thác được từ ngoài): token stateless không thu hồi được phía server trước khi hết hạn sau logout (CWE-613, thông tin) — chấp nhận được với mô hình hiện tại vì token chỉ ở in-memory và không persist xuống storage.
