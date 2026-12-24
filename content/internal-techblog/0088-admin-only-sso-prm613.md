# /admin-only/: đăng xuất, bắt SSO và trả lại 404 thật

## Vấn đề

Phiên SSO của stillhere sống 30 ngày nên mở `/admin-only/` là vào thẳng bằng phiên cũ. Khu riêng không có nút đăng xuất, và admin gõ sai URL ở gốc bị chuyển sang `/admin-only/...` thay vì thấy 404.

## Điều tra & Terminal Log

```text
GET /admin-only/        401  (khách)
GET /khong-co-trang-nay 404  (khách; admin thì nhận 307)
GOOGLE_SESSION_TTL = 30 * 24 * 60 * 60
```

JS của trang cũ vẫn gọi đường dẫn gốc, ví dụ `/orangev2/api/...`, và dựa vào chuyển tiếp 307. Bỏ hẳn 307 sẽ làm hỏng các trang đó.

## Giải pháp & Kiến trúc

- `mustSignInAgain`: mở thẳng `/admin-only/` (`Sec-Fetch-Site: none`) luôn trả trang đăng nhập.
- `sessionLoginAt`: đọc giờ đăng nhập từ cookie phiên; quá 12 giờ thì coi như khách. Quyền admin vẫn do stillhere kiểm tra.
- `isFromAdminArea`: chỉ request do trang trong `/admin-only` phát ra mới được chuyển tiếp 307. URL gõ tay là 404.
- `POST /admin-only/logout`: gọi `/api/auth/logout` của stillhere và chuyển tiếp lệnh xoá cookie.
- Hủy đăng nhập ở Google trước đây rơi về `/orangev2?auth=...`, nay là 404, nên cổng đổi đích sang `/admin-only/?auth=...`.

## Kiểm chứng & Bài học

- 15/15 test, `tsc`, audit locale, kiểm tra kiến trúc và build đều đạt.
- Chạy Edge thật với stillhere và Google giả lập: đăng nhập, tải lại, Back, đăng xuất, hủy đăng nhập đều đúng.
- Live: `/sai-url` 404, `/admin-only/` 401, đăng xuất 303 kèm lệnh xoá cookie.
- Chưa đăng nhập bằng tài khoản admin thật trên production.
- Trước khi bỏ một redirect, tìm xem code nào còn dựa vào nó.
