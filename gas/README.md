# NetLog (V2) — Google Apps Script backend

`Code.gs` thu thập email cảnh báo ngân hàng (chuyển tiếp qua iPhone Shortcuts hoặc Android MacroDroid),
ghi vào tab `Transactions` của Google Sheet, và xuất JSON qua Web App cho Cloudflare Worker proxy
(`GET /api/netlog/transactions` trên `https://shday.app/net-log-v2`) đọc.

## Định dạng email đầu vào

- Subject hoặc dòng đầu tiên: `VCB | [Amount] | [Time] | [Raw_Content]`
- Ví dụ Raw_Content: `Số dư TK VCB 0071000703*** +3,302 VND lúc 11-12-2026 18:33:04...`
- Fallback regex khi parse theo `|` thất bại: `([+-][\d,]+)(?=\s*VND)`
- **Văn bản thô từ notification/SMS được chuyển tiếp nguyên văn cũng được nhận:** khi email
  không chứa `|`, script tự nhận diện bank `VCB`, trích số tiền bằng regex trên, và lấy mốc
  `lúc dd-mm-yyyy hh:mm:ss` trong nội dung làm cột Time. Mẫu notification VCB thật:
  - Thu: `Số dư TK VCB 0071000703*** +3,302 VND lúc 11-12-2026 18:33:04. Số dư 11,5xx,xxx VND.`
  - Chi: `Số dư TK VCB 0071000703*** -10,000 VND lúc 11-12-2026 18:29:48. Số dư 11,557,008 VND. Ref MBVCB....`

## Các bước deploy (làm 1 lần)

1. Tạo Google Sheet mới trong Drive folder dành cho NetLog, đặt tên file là `NetLog Transactions`.
   Không cần tự tạo tab: script tự tạo tab `Transactions` kèm header khi chạy `setupTriggers`.
2. Gắn project với Sheet bằng một trong hai cách (script tìm Sheet theo thứ tự này):
   - Mở **Extensions → Apps Script** từ chính Sheet đó (script gắn kết dùng sheet đang mở), hoặc
   - Dùng project rời và đặt Script Property `SPREADSHEET_ID` = ID của Sheet
     (lấy từ URL `.../spreadsheets/d/<ID>/edit`).
   Cách thứ ba làm phương án dự phòng: script property `NETLOG_DRIVE_FOLDER_ID` = ID Drive folder
   chứa Sheet — script tìm file tên `NetLog Transactions` trong folder (không có thì lấy Sheet
   được sửa gần nhất). Đã có sẵn folder mặc định trong code, ghi đè bằng property nếu cần.
   Xóa nội dung mặc định trong `Code.gs`, dán toàn bộ `Code.gs` mới nhất → Save.
3. **Project Settings → Script properties**:
   - `API_TOKEN` = một chuỗi bí mật dài, ngẫu nhiên (sinh bằng `openssl rand -hex 32`).
   - `SPREADSHEET_ID` = ID của Sheet ở bước 1 (chỉ khi dùng project rời; bound script bỏ qua).
4. Chọn hàm `setupTriggers` → **Run** và cấp quyền Gmail/Sheet/Trigger khi được hỏi.
   Hàm này đăng ký trigger chạy `ingestBankEmails` mỗi 5 phút (idempotent: chạy lại không tạo trùng).
5. **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone** (bắt buộc với GAS Web App; API vẫn được bảo vệ bằng `API_TOKEN`,
     và Worker chỉ gọi GAS từ phía server)
   - Sao chép **Web app URL** (`https://script.google.com/macros/s/.../exec`).
6. Kiểm tra nhanh: mở `https://script.google.com/.../exec?token=<API_TOKEN>` trên trình duyệt →
   thấy JSON `{"ok":true,...}`. Sai/thiếu token → `{"ok":false,"error":"Unauthorized"}`.

## Nối vào Cloudflare Worker (bắt buộc để UI đọc được dữ liệu)

Frontend không bao giờ giữ token. Worker `worker/index.ts` yêu cầu phiên đăng nhập
(Firebase Bearer, cùng cơ chế Polar checkout) rồi mới gọi GAS bằng secret phía server.
Đặt 2 secret trên Pages project `pinnote` (không commit giá trị thật vào repo):

```bash
wrangler pages secret put NETLOG_GAS_URL --project-name=pinnote
wrangler pages secret put NETLOG_GAS_TOKEN --project-name=pinnote
```

- `NETLOG_GAS_URL` = Web app URL ở bước 5.
- `NETLOG_GAS_TOKEN` = giá trị `API_TOKEN` ở bước 3.

Chưa đặt secret → `GET /api/netlog/transactions` trả
`{ ok: true, configured: false, summary: <số 0>, transactions: [] }` và UI hiện empty state.

## Chuyển tiếp email từ điện thoại

- **iPhone (Pushcut + Shortcuts):** Shortcuts gốc không có trigger đọc notification của app
  khác; dùng Pushcut (trigger Notification từ VCB Digibank) → Run Shortcut `NetLog Forward`
  (Send Email tới hộp thư gắn script, Subject/Body = Shortcut Input là nguyên văn notification).
  File shortcut được sinh bởi `scripts/build-netlog-forward-shortcut.py` ở thư mục gốc repo.
- **iPhone Shortcuts (SMS):** automation Message chứa `VCB` → gửi email tới Gmail đích; nội dung
  SMS thô được parser xử lý như mục “văn bản thô” ở trên.
- **Android MacroDroid:** bắt Push Notification ngân hàng → gửi email tương tự tới cùng hộp thư.
- Script quét `is:unread -label:NetLog_Processed ("VCB |" OR "Số dư TK VCB")` mỗi 5 phút,
  dedupe theo `Message_ID`, gắn nhãn `NetLog_Processed` và đánh dấu đã đọc sau xử lý.
