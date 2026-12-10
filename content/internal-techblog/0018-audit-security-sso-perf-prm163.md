# Nhật kí lập trình: Audit bảo mật, Google SSO và hiệu năng toàn diện [PRM-163]

## Vấn đề

Ba lớp rủi ro cần một đợt kiểm chứng tận gốc: bảo mật Worker/D1 và quyền truy cập, vòng đời Google SSO trên mobile (nhất là sau fix popup-first PRM-159), và hiệu năng tải trang (bundle một chunk ~1.9MB). Yêu cầu là bằng chứng file:line, không suy đoán, và chỉ sửa những gì xác định được là an toàn.

## Điều tra & Terminal Log

Đã đọc trực tiếp các điểm nóng và xác minh bằng công cụ trong phiên: `worker/index.ts` (verifyIdentity:112-140, webhook Polar:460-622, `/api/auth/me`:1037-1077, media serve:213-230, analytics:1079-1119), `src/lib/googleAuth.ts` (popup-first:489-510, settlement:326-382), `src/lib/appOriginPolicy.ts` (domain guard:59-125), cùng `wrangler.jsonc` xác nhận đường production là Pages tĩnh + Worker chỉ route `/api/*`, và `public/_redirects` cho SPA fallback. Kết quả kiểm tra mẫu: không có `public/_headers`, không có thư mục `functions/`, migration 0001–0007 đã có nhiều index tốt.

## Giải pháp & Kiến trúc

Kết luận chính: không có P0 khai thác được xác nhận. Hai điểm P1 thật nằm ở webhook — ghi nhiều bước không nguyên tử (SELECT kiểm tra trùng trước, INSERT processed sau hàng loạt lệnh ghi) và event paid không map được plan vẫn bị đánh dấu processed (nuốt sự kiện vĩnh viễn). Điểm yếu thứ ba là thiếu security headers cho HTML. Chuỗi SSO được xác minh lành mạnh: popup-first mọi trình duyệt, settlement đúng một lần, chống flash logged-out, token lấy mới mỗi lần gọi API, sign-out xoá token đệm.

Các sửa đổi an toàn đã áp dụng: thêm `public/_headers` (nosniff, Referrer-Policy, Permissions-Policy, cache immutable cho assets), migration 0008 tạo expression index cho `lower(user_email)`/`lower(email)`, bổ sung `revoked_at IS NULL` vào ba truy vấn entitlement, và song song hoá hai lần đọc D1 trong `/api/auth/me`. Webhook nguyên tử hoá bằng claim-first + `db.batch()` cùng CSP enforce được liệt kê thành Action Items vì cần test replay và rollout report-only, không sửa mù trong task audit.

## Kiểm chứng & Bài học

`npx tsc --noEmit` đạt 0 lỗi trước khi chạy `coding:update` và commit `97962f3` lên `main` với `[PRM-163]`. Bài học: audit bảo mật hiệu quả nhất khi phân biệt rõ “đã chứng minh” với “nghi vấn cần theo dõi”; ghi processed ở cuối webhook là đúng hướng durable-first nhưng vẫn cần nguyên tử hoá để đóng cửa sổ race.
