# Nhật kí lập trình: Hotfix P0 mất dữ liệu đồng bộ — demographics không có đường đọc, placeholder đè vault, Synced giả [PRM-216]

## Vấn đề

Người dùng báo mất dữ liệu trên `shday.app`: form Account Demographics lưu
không có xác nhận và logout/login thì về `Unspecified`; PinNote hiện badge
`Synced` xanh nhưng sửa ghi chú xong reload lại về dữ liệu seed mặc định
(`PinNote Scratchpad`, `Review sprint priorities`).

## Điều tra & Terminal Log

Đối chiếu D1 production trực tiếp (sub `108451734222697768424`):

- `user_demographics`: **có dòng thật** (`35-44 / male / Ho Chi Minh City`,
  updated 2026-12-11). Vậy backend ghi được — lỗi nằm ở chiều đọc:
  `GET https://shday.app/api/demographics` trả **404**, endpoint chỉ tồn tại
  dạng POST. Form chỉ hydrate từ `localStorage`, nên thiết bị khác / mất
  cache cục bộ là về trống dù D1 có dữ liệu.
- `syncDemographicsToServer` nuốt mọi lỗi thành `null` (mất token, 401,
  lỗi mạng) và `AuthView` dùng chính dữ liệu local để toast "đã đồng bộ D1"
  — false-positive kinh điển.
- `account_vaults`: version **106**, cập nhật trong ngày — đường ghi của
  cloud sync vẫn chạy. Cơ chế mất dữ liệu là race khi đăng nhập lại:
  `createDefaultFolders()` đóng dấu `Date.now()` cho mọi note seed;
  sau logout, bucket cục bộ bị wipe, đăng nhập lại tạo placeholder mới với
  timestamp "hiện tại", rồi login-effect upload/merge chúng — last-write-wins
  ở cả client (`mergeFoldersWithConflictDetection`) lẫn Worker
  (`folderStamp(client) >= folderStamp(server)`) đều chọn placeholder,
  vault thật trên D1 bị đè.
- Trạng thái `Synced` được khởi tạo mặc định (`useState('synced')`,
  `lastSyncedAt = Date.now()`), và `localFallbackResponse` trả `ok: true`
  khi thiếu token hoặc probe backend thất bại — UI tuyên bố synced trước
  khi có bất kỳ round-trip nào.

## Giải pháp & Kiến trúc

**Worker (`worker/index.ts`)**
- Thêm `GET /api/demographics`: verify Firebase identity → SELECT theo
  `sub` đã xác minh → trả record + `updatedAt` (`Chưa cập nhật` chuẩn hoá
  thành rỗng). POST demographics trả thêm bản ghi đã lưu + `updatedAt`.
- `handleCloudSync` bọc phần đọc/ghi D1 trong try/catch, trả 500
  `SYNC_WRITE_FAILED` kèm thông điệp gốc thay vì rơi xuống lỗi chung;
  response thêm `updatedAt` + `version` từ chính dòng vừa ghi.
- Merge phía server: tie (stamp bằng nhau) nghiêng về bản server
  (`>` thay vì `>=`) để payload replay không đè được vault.

**Client demographics**
- `DemographicsSyncError` mang HTTP status; `fetchMyDemographicsFromServer`
  (GET, `cache: no-store`) là nguồn sự thật; bản local chỉ là cache offline
  và chỉ thắng khi mới hơn hẳn theo `updatedAt`.
- AuthView thành state machine `idle → loading → hydrated | error`:
  nút Save bị chặn khi đang tải; lỗi tải/lưu hiện banner phẳng
  `#EA4335` (radius 0) kèm HTTP status + nút Retry; chỉ 2xx thật mới hiện
  `Saved to your account · HH:MM:SS` (JetBrains Mono).

**Client notes**
- `localFallbackResponse` gắn cờ `localOnly` trung thực; mọi lỗi server
  prefix `HTTP <status> —`. Mọi điểm xử lý kết quả trong App.tsx chuyển
  từ `res.ok || res.backendUnavailable` sang phân nhánh 4 trạng thái:
  server-2xx mới được `Synced · HH:MM:SS`; local-only → `Unsaved changes`
  + thông điệp; suppressed → queued; còn lại → `Sync failed`.
- Hydration guard: login-effect đặt `loading`; chưa có vault snapshot cục
  bộ thì **pull-only** (gửi `folders: []`, không bao giờ upload state
  placeholder); server trả folders mà local chỉ là seed nguyên vẹn
  (`isPlaceholderSeedFolders` so id/title/content, bỏ qua timestamp) thì
  **thay thế toàn bộ** thay vì merge. Auto-save bị chặn tới khi
  `hydrated`; nút **Save Now**/Retry ở header dùng đường force (uncapped,
  khác manual-sync 3/ngày) cho hành động người dùng chủ động.

## Kiểm chứng & Bài học

- `tsc --noEmit` PASS, `npm run build` PASS, `audit-locale` 0 vi phạm trên
  5 file đã chạm; `npm run arch:sync` đã chạy (thêm `GET /api/demographics`).
- Worker local (`wrangler dev`, D1 local): `GET /api/demographics` chưa
  đăng nhập → **401** (trước hotfix là 404), POST demographics 401,
  POST `/api/v1/sync/login` 401, `/api/v1/health` 200.
- Schema D1 remote đối chiếu trực tiếp: `user_demographics` và
  `account_vaults` khớp mọi cột truy vấn.
- Giới hạn trung thực: đường authenticated end-to-end (điền form → 200 →
  reload → logout/login) cần phiên Firebase thật trên trình duyệt, không
  kiểm chứng được từ shell — cần test tay trên production sau deploy.
  Đã ghi rõ điều này trong báo cáo cuối task thay vì tuyên bố PASS giả.

Bài học: (1) "không có đường đọc" là lỗi mất dữ liệu thầm lặng nguy hiểm
nhất — write-only API luôn phải đi kèm GET + hydrate; (2) seed data phải
mang timestamp 0 hoặc cờ riêng, tuyệt đối không `Date.now()`, nếu không nó
sẽ thắng mọi LWW; (3) `ok: true` cho fallback cục bộ là nói dối trạng thái
— mọi fallback phải tự khai `localOnly`; (4) nuốt lỗi ở tầng sync biến
mọi sự cố thành "thành công" trong mắt người dùng.
