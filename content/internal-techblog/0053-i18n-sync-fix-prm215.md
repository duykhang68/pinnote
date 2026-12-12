# Nhật kí lập trình: Sửa Sync Now Sheet → D1 — batch theo lô, lỗi chi tiết theo stage, banner đỏ tại dashboard [PRM-215]

## Vấn đề

Nút "Kéo từ Sheet → D1 ngay" ở `/admin/i18n` (route `POST /api/admin/i18n/sync`)
bị hỏng trên production dù route và cổng Admin SSO đã đúng. Yêu cầu điều tra
gồm: đối chiếu path/method/auth giữa nút bấm và Worker, cách Worker đọc
Google Sheet "Locale_Admin Zone", cách ghi 700+ dòng vào D1, xoá cache và
refresh KPI sau sync, và cách hiển thị lỗi cho người vận hành.

## Điều tra & Terminal Log

- Frontend gọi đúng `POST /api/admin/i18n/sync` bằng Firebase Bearer (cùng
  mẫu với tab funnel), Worker có route cả bản chính lẫn alias cũ
  `/api/i18n/sync-from-sheet`, cổng `requireAdmin` trả 401 khi chưa đăng
  nhập — phần routing/auth **không** phải nguyên nhân.
- Đọc handler đồng bộ thấy vòng lặp ghi D1 dạng
  `for (const stmt of statements) await stmt.run();` với ngưỡng flush 500:
  712 dòng là 712 lượt ghi tuần tự trong **một** request. Đây là ứng viên
  root cause chính: dễ chạm giới hạn subrequest/CPU của môi trường
  Pages/Workers và treo hoặc lỗi giữa chừng với thông điệp chung chung.
- `googleSheetsAccessToken` cũ nuốt mọi lỗi thành `null`, handler dịch
  thành "Chưa cấu hình secret" kể cả khi secret có mặt nhưng sai định
  dạng/khoá không ký được — chẩn đoán sai lệch khiến người vận hành không
  biết sửa từ đâu. Ngoài ra handler không có try/catch riêng: mọi exception
  rơi xuống catch chung của Worker thành 500 "Lỗi máy chủ.".
- Response thành công thiếu `syncedCount` và `updatedAt` theo contract mới;
  dashboard báo lỗi chỉ bằng toast (dễ trôi mất) và tải lại KPI qua
  `GET /api/i18n` bị edge cache `max-age=300` giữ số cũ sau sync.

## Giải pháp & Kiến trúc

1. **Batch D1 theo lô 100**: helper `runD1Statements()` gọi `db.batch()`
   cho từng lô tối đa 100 statement (mỗi statement 7 bind params, xa dưới
   giới hạn SQLite). Repo dùng `workers-types` chưa khai báo kiểu `batch`
   nên truy cập qua giao diện hẹp tự khai báo và fallback chạy tuần tự nếu
   runtime thiếu `batch` — đúng kiểu dữ liệu ở runtime nhưng không phụ
   thuộc phiên bản types.
2. **Lỗi chi tiết theo stage**: `googleSheetsAccessTokenDetailed()` trả
   `missing` (thiếu secret → 503) tách bạch với `failed` (JSON secret hỏng,
   ký JWT lỗi, hoặc token endpoint trả lỗi kèm HTTP status +
   `error_description` đã lọc, không lộ khoá). Toàn bộ sync sau cổng admin
   được bọc try/catch theo từng bước `stage` (lấy token → đọc Sheet →
   chuẩn hoá → ghi D1 → bump version) và trả 502 với bước lỗi cụ thể; lỗi
   đọc Sheet kèm HTTP status và trích đoạn body tối đa 200 ký tự.
3. **Response chuẩn hoá**: thành công trả thêm
   `{ syncedCount, updatedAt }` bên cạnh các field cũ
   (`upserted, skipped, sheetRows, version`) để tương thích ngược mọi
   client đang dùng.
4. **Dashboard**: banner lỗi phẳng `border #EA4335` (nền `#FCE8E6`, bo góc
   0px) hiện `HTTP <status> — <thông điệp>` ngay trong trang cho cả sync,
   settings, override, clear-cache; toast vẫn giữ song song. Hàm `load()`
   dùng `cache: 'no-store'` để KPI (Tổng/AUTO/VERIFIED/Thiếu VI) cập nhật
   ngay sau sync thay vì chờ edge cache hết hạn.
5. Cache invalidation phía server giữ nguyên cơ chế đã có: bump
   `i18n_version` trong `ui_settings` sau sync thành công.

## Kiểm chứng & Bài học

- `npm run lint` (`tsc --noEmit`): PASS. `npm run build`: PASS.
  `audit-locale` trên `AdminI18nSyncTab.tsx`: 0 vi phạm.
- Chạy Worker local bằng `wrangler dev` trên D1 local đã nạp 712 dòng:
  `GET /api/i18n?scope=admin` → 200 với đúng 712 bản ghi;
  `POST /api/admin/i18n/sync` không token → 401 `AUTH_REQUIRED` (đúng kỳ
  vọng, không lọt ghi). Đường sync thành công với token Admin thật không
  kiểm chứng được từ môi trường này (cần phiên Firebase Admin) nên ghi rõ
  là chưa kiểm chứng end-to-end tại thiết bị — cần bấm thử trên
  production sau deploy.
- Toàn bộ làm trong worktree sạch từ `origin/main` (repo chỉ có `main`,
  không tạo `master`), PRM-215, kèm `coding.md` + Prompt Archive + bài này.

Bài học chính: (1) "chạy được ở code review" không đồng nghĩa chạy được
trong giới hạn runtime — ghi hàng loạt phải đi qua `batch()` theo lô nhỏ
kèm fallback; (2) lỗi ở đường tích hợp bên thứ ba phải phân biệt
thiếu cấu hình / cấu hình sai / đối tác trả lỗi, nếu không người trực
không có điểm bắt đầu; (3) sau một thao tác ghi, bước đọc lại số liệu
phải bỏ qua cache nếu không người dùng tưởng sync không có tác dụng.
