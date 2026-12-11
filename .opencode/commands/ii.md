---
description: Integration test PinNote theo phím tắt ii
---

Bạn đang thực thi phím tắt `ii` cho repo PinNote. Target người dùng nhập: $ARGUMENTS

Nếu target trống: **DỪNG LẠI NGAY** và hỏi người dùng tên chức năng hoặc routing URL muốn test (question tool nếu có; kèm gợi ý như `focus`, `sso`, `pricing`, `techblog`, `net-log-v2`). Không tự đoán.

Sau khi có target, chạy runner chính thức của repo:

```bash
npm run ii -- --target="<target>" --env=local
```

- `--env=local` mặc định: dò `http://127.0.0.1:3000` rồi `8787`, tự bật `npm run dev` nếu chưa có và tự tắt sau khi test.
- `--env=prod`: test `https://shday.app`.
- `--env=both`: local trước, prod sau.
- Xem route map: `npm run ii -- --list`.
- Mỗi lần chạy tự sinh **Run ID** (`RUN-<YYYYMMDD-HHmmss GMT+7>-<4 hex>`) và ghi một block append-only vào `logs/test_intergration.log` (header BẮT ĐẦU, thời gian bắt đầu, danh sách task PASS/FAIL/SKIP gạch đầu dòng, footer KẾT THÚC + thời gian kết thúc, tách block bằng dòng trống). Tắt bằng `--no-log`, đổi đường dẫn bằng `--log <path>`.

Phạm vi kiểm tra: routing + redirect legacy, HTML `lang`/title/mount, asset JS/CSS, auth/SSO gate (admin API phải 401/403 khi chưa đăng nhập), API response/shape, phát hiện 5xx. UI/DB state chỉ read-only khi có browser/session; nếu không ghi SKIP kèm lý do.

An toàn: chỉ GET/HEAD; không POST/PUT/DELETE, không ghi D1/R2, không tạo dữ liệu test; không sửa `/focus` hay legacy `/orange/*` trong lúc test; không commit/push/deploy khi chạy `ii`.

Báo cáo tiếng Việt: bảng ASCII PASS/FAIL/SKIP + bằng chứng, `GHI CHÚ`, tiêu chí **Cloudflare DB liên quan** (D1/R2 + bảng liên quan, hoặc “Không có DB nào bị chạm”), khối LINK bắt buộc (Production + nội bộ Admin-only + API + GitHub khi có). Failure tuân theo quy tắc "phát hiện lỗi là tự sửa ngay" trong phạm vi an toàn.
