# NetLog (V2) — Google Apps Script backend

`Code.gs` thu thập email cảnh báo ngân hàng (chuyển tiếp qua iPhone Shortcuts hoặc Android MacroDroid),
ghi vào tab `Transactions` của Google Sheet, và xuất JSON qua Web App cho Cloudflare Worker proxy
(`GET /api/netlog/transactions` trên `https://shday.app/net-log-v2`) đọc.

## Định dạng email đầu vào

- Subject hoặc dòng đầu tiên: `VCB | [Amount] | [Time] | [Raw_Content]`
- Ví dụ Raw_Content: `Số dư TK VCB 0071000703486 +3,302 VND lúc 11-12-2026 18:33:04...`
- Fallback regex khi parse theo `|` thất bại: `([+-][\d,]+)(?=\s*VND)`

## Các bước deploy (làm 1 lần)

1. Tạo Google Sheet mới, đặt tên tab là `Transactions` (script tự tạo tab + header nếu thiếu).
2. Mở **Extensions → Apps Script**, xóa nội dung mặc định, dán toàn bộ `Code.gs`. Nếu script
   không gắn với Sheet ở bước 1, gắn qua **Extensions → Apps Script** từ chính Sheet đó
   (script dùng `SpreadsheetApp.getActiveSpreadsheet()`).
3. **Project Settings → Script properties**: thêm `API_TOKEN` = một chuỗi bí mật dài, ngẫu nhiên.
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

- **iPhone Shortcuts:** nhận SMS/macro chuyển tiếp → gửi email tới Gmail đích với subject
  `VCB | <số tiền có dấu> | <thời gian> | <nội dung gốc>`.
- **Android MacroDroid:** bắt Push Notification ngân hàng → gửi email tương tự tới cùng hộp thư.
- Script quét `is:unread -label:NetLog_Processed ("VCB |" OR "Số dư TK VCB")` mỗi 5 phút,
  dedupe theo `Message_ID`, gắn nhãn `NetLog_Processed` và đánh dấu đã đọc sau xử lý.
