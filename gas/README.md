# HSBC Sao Kê — NetLog reader GAS (READ-ONLY)

`Code.gs` trong thư mục này là **reader** cho `/hsbc-sao-ke` (tên nội bộ trong code vẫn là
NetLog V2): nó đọc **trực tiếp** Google Sheet sao kê HSBC và trả JSON cho Cloudflare Worker
proxy (`GET /api/netlog/transactions`).

**Nguyên tắc cứng: reader chỉ đọc, tuyệt đối không ghi vào Sheet HSBC.** Không append dòng,
không tạo tab, không tạo/sửa header — thiếu tab hay sai schema thì trả lỗi rõ ràng thay vì tự sửa Sheet.
Writer duy nhất của Sheet HSBC là project Apps Script HSBC Balance Watcher hiện có bên ngoài repo này
(nó cũng đồng bộ Sheet → D1 `saokett-db` cho site saokett như cũ).

## Sheet được đọc

- File: **HSBC Balance Tracker** — mở bằng Script Property `SPREADSHEET_ID` (ưu tiên số 1),
  fallback bound spreadsheet, cuối cùng mới tìm trong Drive folder `NETLOG_DRIVE_FOLDER_ID`
  (mặc định folder NetLog trong code; file tên `HSBC Balance Tracker` được ưu tiên).
- Tab: `Transactions` với header:
  `tx_id | occurred_at | account_masked | direction | amount | currency | balance_after | raw_message | status | synced_at`
- Ánh xạ sang JSON cũ của UI:
  - `messageId` = `tx_id`; `time` = `occurred_at` đổi sang `dd-MM-yyyy HH:mm:ss` (Asia/Ho_Chi_Minh)
  - `amount` = số tiền có dấu theo `direction` (`in` → +, `out` → −); `type` = `IN`/`OUT`
  - `rawContent` = `raw_message`; `bank` = `HSBC`; `ingestedAt` = `synced_at`
  - Summary: `netBalance` = `balance_after` của dòng mới nhất (số dư hiện tại),
    `totalIncome`/`totalExpense` cộng toàn bộ dòng, `savingsRate` theo (thu − chi)/thu.

Mẫu `raw_message` HSBC thật (che số tài khoản):

- Thu: `Tài khoản 090****41001 của Quý Khách đã phát sinh biến động số dư +100.000 VND vào ngày 2026-11-25. Số dư khả dụng hiện tại là 100.000 VND`
- Chi: `Tài khoản 090****41001 của Quý Khách đã phát sinh biến động số dư -6.567.008 VND vào ngày 2026-12-11. Số dư khả dụng hiện tại là 0 VND`

Lưu ý: email HSBC chỉ chứa biến động số dư và số dư sau giao dịch, **không có diễn giải/người
nhận** do bảo mật ngân hàng. Vì vậy app không tự phân loại giao dịch; nhãn phân loại do người dùng
chạm gắn trực tiếp trên giao diện `/hsbc-sao-ke` và lưu ở `pinnotedb.netlog_labels` phía Worker —
không ghi ngược vào Sheet HSBC.

## Deploy (làm 1 lần khi đổi code reader)

1. Mở **project Apps Script của NetLog reader** (project đang giữ Web App URL mà Cloudflare secret
   `NETLOG_GAS_URL` đang trỏ tới). Xóa nội dung `Code.gs` cũ, dán toàn bộ `Code.gs` trong thư mục này.
2. **Project Settings → Script properties** — đảm bảo có đúng các property sau (gõ đúng từng chữ):
   - `API_TOKEN` — token hiện tại đang khớp với secret `NETLOG_GAS_TOKEN` trên Cloudflare
     (giữ nguyên nếu không rotate; rotate thì đặt lại cả hai nơi cùng một giá trị).
   - `SPREADSHEET_ID` — ID của Sheet **HSBC Balance Tracker**
     (phần giữa trong URL dạng `.../spreadsheets/d/<ID>/edit...`). Nên đặt đúng giá trị này để
     reader khóa đúng Sheet; nếu chưa đặt/sai, reader vẫn tự dò theo schema HSBC (`tx_id`):
     bound sheet sai schema sẽ bị bỏ qua và nó tìm tiếp trong Drive folder NetLog.
3. **Deploy → Manage deployments → bút chì (Edit deployment) → Version: New version → Deploy.**
   Cách này giữ nguyên Web app URL và token — Cloudflare không cần đổi secret nào.
   (Chỉ khi tạo deployment hoàn toàn mới thì URL mới khác, cần đặt lại secret `NETLOG_GAS_URL`.)
4. Kiểm tra: mở `<Web app URL>?token=<API_TOKEN>` → thấy
   `{"ok":true,"configured":true,"summary":{...},"transactions":[...]}` với giao dịch thật.
   Token sai → `{"ok":false,"error":"Unauthorized"}`.

## Kết nối với Cloudflare Worker

Frontend không bao giờ giữ token. Worker `worker/index.ts` yêu cầu phiên đăng nhập chủ sở hữu
(Firebase Bearer + admin allowlist) rồi mới gọi GAS bằng secret phía server
(`NETLOG_GAS_URL`, `NETLOG_GAS_TOKEN` đặt bằng `wrangler pages secret put` trên project `pinnote`).
Chưa đặt secret → API trả `configured:false` + summary rỗng, UI hiện empty state — không có dữ liệu mẫu.

Sau khi đặt/đổi secret, cần một lượt deploy mới để secret có hiệu lực (một commit rỗng là đủ).

## Sheet NetLog cũ (1CvW...)

Sheet của NetLog VCB trước đây **không còn được hệ thống đọc hay ghi**. Giữ lại làm lưu trữ tùy ý;
mọi dữ liệu cho `/hsbc-sao-ke` giờ đến từ Sheet HSBC qua reader này.

## Super Prompt: đồng bộ 3 tab prompt gần thời gian thực (`super-prompt-sync.gs`)

Project Apps Script riêng, không gộp với `Code.gs`. Script gửi mã băm của mọi dòng, rồi chỉ gửi dòng D1 chưa có;
Worker khử dữ liệu trong bộ nhớ trước khi ghi. Mọi bản mới đều chờ duyệt.

1. Tạo project mới tại script.google.com, dán `super-prompt-sync.gs`.
2. **Script Properties**: `SP_SYNC_SECRET` (chuỗi ngẫu nhiên từ 32 ký tự) và `SP_SOURCES`:
   `{"ios":{"spreadsheetId":"...","gid":0},"all_code":{"spreadsheetId":"...","gid":0},"smart_dashboard":{"spreadsheetId":"...","gid":0}}`
3. Chạy `setup()` một lần. Script tự cài trigger khi Sheet thay đổi và trigger 5 phút
   (dòng do API ghi không kích hoạt trigger thay đổi, nên cần cả hai).
4. **Deploy → New deployment → Web app**, Execute as **Me**, Access **Anyone**. Người lạ gọi được địa chỉ này nhưng
   thiếu chữ ký thì script không làm gì.
5. Trên Pages `pinnote`: đặt secret `SUPER_PROMPT_SYNC_SECRET` (trùng `SP_SYNC_SECRET`) và
   `SUPER_PROMPT_SYNC_TRIGGER_URL` (địa chỉ `/exec`), rồi deploy lại. Thiếu secret thì endpoint trả 503.

**English:** a separate Apps Script project that sends only changed rows, signed with HMAC-SHA256. Set the two script
properties, run `setup()`, deploy as a web app, then set the two Pages secrets above and redeploy.
