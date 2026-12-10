# Nhật kí lập trình #2: Xác thực Google Service Account ngay trên terminal — không cần đăng nhập tài khoản Google

Một service account là danh tính của chính cái máy/script, không phải của con người: ký JWT bằng khóa riêng của nó, Google cấp access token ngắn hạn, và terminal của ta đọc/ghi được Google Sheets mà không một lần mở trình duyệt đăng nhập. Phiên này đã dựng xong đường đó cho project PinNote — và cũng phát hiện vì sao công cụ tưởng như sẵn sàng nhất lại từ chối ngay từ bước đầu.

## 1. Vấn đề — Problem

Cần cho máy tính và agent tự động đọc/ghi spreadsheet **“ShDay Prompt Collection”** (đặc biệt tab `Prompt_Archive`) ngay trên terminal, phục vụ pipeline nhắc việc kiểu PRM-143/PRM-144 đã dựng ở bài trước. Hai đường “đăng nhập Google” quen thuộc đều không khớp bài toán:

- **OAuth của người dùng** cần mở trình duyệt qua màn hình consent, lấy refresh token rồi canh nó hết hạn/revoke — hợp cho app tương tác, rất phiền cho một script chạy nền trên máy cá nhân và cho agent.
- **Cài sẵn CLI `gsheets-cli`** tưởng là đường tắt, nhưng hệ account của nó xoay quanh OAuth credentials của người dùng cuối.

Câu hỏi của phiên: có cách nào để terminal tự xác thực với Google mà **không đăng nhập tài khoản Google nào cả** không? Câu trả lời là service account — và phần còn lại của bài là bằng chứng đã chạy được thật, kèm một cái bẫy phân loại credential rất dễ nhầm.

## 2. Điều tra & Terminal Log — Investigation

### 2.1 Trạng thái khóa và quyền file

Khóa service account của project nằm ở gốc repo, quyền chặt và đã bị `.gitignore` che khỏi Git ngay từ đầu:

```bash
$ stat -f "permissions=%Lp owner=%Su" google-sa.json
permissions=600 owner=duynguyen
$ grep -n "google-sa.json" .gitignore
19:google-sa.json
$ ls -la google-sa.json
-rw-------@ google-sa.json
```

Email danh tính máy (đọc từ trường `client_email` trong file khóa — không phải nội dung khóa) là `pinnote-sheets@gen-lang-client-0006151437.iam.gserviceaccount.com`, project `gen-lang-client-0006151437`. Đây là một **principal riêng của Google Cloud**, có thể được chia sẻ quyền lên từng file Sheet giống một người dùng khác — trừ việc nó không có mật khẩu, không có trình duyệt, và chỉ xác thực bằng khóa riêng đã được khóa quyền `600`.

### 2.2 Cái bẫy của gsheets-cli: “Invalid credentials file”

Thử đường CLI trước vì nó có sẵn trong `node_modules/.bin` sau khi thêm `googleapis` + `gsheets-cli` vào dependencies (commit `chore(deps)`):

```bash
$ node_modules/.bin/gsheets accounts list
No accounts configured

$ node_modules/.bin/gsheets accounts credentials google-sa.json
Error: Invalid credentials file

$ node_modules/.bin/gsheets accounts add pinnote-sheets@gen-lang-client-0006151437.iam.gserviceaccount.com
Error: No credentials configured. Run: gsheets accounts credentials <file.json>
```

Thư mục cấu hình `~/.gsheets-cli/` được tạo ra nhưng trống rỗng — CLI đã sẵn sàng giữ trạng thái, chỉ là nó **không chấp nhận file khóa service account**. Lý do nằm ở mô hình của công cụ: lệnh `accounts credentials` chờ một file **OAuth client credentials** (loại file có `client_id`/`client_secret` của một OAuth client app) để sau đó cho người dùng đăng nhập tương tác và lưu refresh token. Ép một service-account key vào luồng đó là sai loại credential, nên bị từ chối là đúng thiết kế của CLI — chỉ là không đúng bài toán của ta.

Bài học phân loại, ghi thật rõ để khỏi mất thời gian lần sau:

| | OAuth client (người dùng) | Service account key (máy) |
|---|---|---|
| Danh tính | Một con người sau màn hình consent | Một email máy trong Google Cloud |
| File cấu hình | `client_id` + `client_secret` | JSON có `client_email` + `private_key` |
| Xác thực | Trình duyệt → refresh token dài hạn | Ký JWT bằng khóa riêng → access token ~1 giờ |
| Hợp với | App tương tác có UI của người dùng | Terminal, script, CI/agent không người trực |
| Trong phiên này | `gsheets-cli accounts …` đang chờ loại này | `googleapis` + JWT — chạy được ngay |

### 2.3 Đường JWT của googleapis: chạy thẳng không cần trình duyệt

Đi đúng đường service account bằng thư viện `googleapis` đã cài — không lệnh đăng nhập nào, chỉ load file khóa và ký JWT với scope hẹp đúng nhu cầu Sheets:

```js
import { readFileSync } from 'node:fs';
import { google } from 'googleapis';

const sa = JSON.parse(readFileSync('google-sa.json', 'utf8'));
const auth = new google.auth.JWT({
  email: sa.client_email,
  key: sa.private_key,
  scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});
const sheets = google.sheets({ version: 'v4', auth });
```

Lệnh đọc đầu tiên — lấy metadata spreadsheet theo ID đã biết — trả về ngay trong một lần chạy, không consent, không cảnh báo đăng nhập ở bất cứ đâu:

```bash
$ node .tmp-sheets-discover.mjs
SA email: pinnote-sheets@gen-lang-client-0006151437.iam.gserviceaccount.com
SA project: gen-lang-client-0006151437
KNOWN spreadsheet: ShDay Prompt Collection - Kho Lưu Trữ Prompt Hoàn Chỉnh
Tabs: Prompt_Archive | Importance_Tokens | Tong_Quan_Phan_Loai | ERROR_LOG | CHANGELOG | Claude-Prompt Collection | Sheet2
```

Điểm cốt lõi cần hiểu: service account **không tự có quyền lên mọi Sheet của chủ tài khoản**. Nó chỉ thấy những file được chia sẻ trực tiếp cho email máy này — và spreadsheet trên nằm trong số đó, nên truy vấn metadata, liệt kê tab và đọc giá trị đều thông. Đây chính là least-privilege theo từng file: muốn máy đọc spreadsheet nào thì chia sẻ đúng spreadsheet đó cho SA email, thu hồi quyền là cắt truy cập ngay, không liên quan gì tới tài khoản Google cá nhân của người vận hành.

### 2.4 Đọc ngược Prompt_Archive để xác minh cả dữ liệu lẫn quyền

Kiểm chứng cuối không dừng ở “gọi được API” mà đọc chính tab nghiệp vụ `Prompt_Archive` (`A1:Z600`, vượt quá 12 cột thật A–L) và đối chiếu hai dòng vừa tạo trong các phiên trước:

```bash
$ node .tmp-sheets-read.mjs
total rows read: 157
col 0 (A): Mã Prompt        col 6 (G): Trạng Thái     col 9  (J): Result
col 1 (B): Ngày Tạo         col 7 (H): Nội Dung...   col 10 (K): Run Count
col 2 (C): Nhóm Phân Loại   col 8 (I): Status        col 11 (L): Last Run Info
...
PRM-143 EXISTS at row 3:  [..., "ran", "SUCCESS", 2, "2026-12-11 02:38:58 | GitHub Actions | 89fd9d2"]
PRM-144 EXISTS at row 2:  [..., "ran", "SUCCESS", 1, "2026-12-11 03:04:01 | GitHub Actions | f1d7569"]
```

Một lần đọc chứng minh ba điều cùng lúc: khóa đúng và quyền file đúng (đọc được spreadsheet thật), danh tính máy được Google chấp nhận (không cần phiên đăng nhập người dùng nào), và dữ liệu tracker ghi vào từ GitHub Actions khớp với những gì terminal nhìn thấy — hai phía của cùng một đường ống.

## 3. Giải pháp & Kiến trúc — Solution & Architecture

Mô hình vận hành cuối cùng của phiên, dùng cho mọi automation terminal về sau:

1. **Danh tính máy**: một service account riêng cho project (`pinnote-sheets@…`), email này được chia sẻ quyền đọc/ghi đúng các spreadsheet cần thiết — không chia sẻ tràn lan, không dùng tài khoản Google cá nhân làm danh tính cho script.
2. **Xác thực không tương tác**: script load file khóa, dựng JWT với scope tối thiểu (`spreadsheets`, mở rộng `drive.readonly` khi cần tìm file), để thư viện tự đổi lấy access token ngắn hạn. Không trình duyệt, không consent, không refresh token của người dùng để canh giữ.
3. **Vệ sinh khóa là bất biến**: file khóa giữ nguyên quyền `600`, luôn có mặt trong `.gitignore`, không bao giờ commit, không in nội dung ra log/báo cáo, và sẵn sàng rotate (tạo key mới, hủy key cũ) ngay khi nghi lộ.

```bash
stat -f "permissions=%Lp" google-sa.json   # kỳ vọng: 600
grep -n "google-sa.json" .gitignore        # kỳ vọng: có dòng ignore
```

4. **Chọn công cụ theo loại credential, không theo thói quen**: automation do máy/agent chạy thì đi đường `googleapis` + JWT của service account; `gsheets-cli` với hệ `accounts` OAuth giữ cho các thao tác tương tác gắn với người dùng thật. Trộn hai loại file credential vào một luồng là nguyên nhân trực tiếp của lỗi “Invalid credentials file” ở mục 2.2.
5. **Kiểm chứng hai chiều**: sau khi dựng, luôn đọc ngược một dữ liệu thật từ chính spreadsheet đích (ở đây là dòng `PRM-144` với `Result=SUCCESS`, `Run Count=1`) thay vì chỉ tin “API gọi thành công” — quyền file và nội dung đúng là hai việc khác nhau.

## 4. Kiểm chứng & Bài học — Verification & Takeaways

**Đã kiểm chứng thật trong phiên**, không suy đoán:

- `google-sa.json`: quyền `600`, owner `duynguyen`, có dòng ignore trong `.gitignore`.
- JWT của `googleapis` đọc được spreadsheet “ShDay Prompt Collection - Kho Lưu Trữ Prompt Hoàn Chỉnh” và toàn bộ tab `Prompt_Archive` — gồm header 12 cột cùng hai dòng `PRM-143` (`SUCCESS`, Run Count 2) và `PRM-144` (`SUCCESS`, Run Count 1), khớp dấu thời gian và SHA từ GitHub Actions.
- `gsheets-cli` vẫn báo `No accounts configured` và từ chối file khóa ở bước `accounts credentials` — ghi nhận trung thực đây là giới hạn của luồng OAuth-user trong CLI đó, không phải lỗi của service account.

**Bài học rút ra:**

1. **“Chưa đăng nhập Google” không có nghĩa “chưa xác thực”.** Service account là một cách xác thực hoàn chỉnh cho máy: khóa riêng + JWT + quyền được chia sẻ lên từng file. Với terminal và agent, đó thường là đường đúng ngay từ đầu.
2. **Sai loại credential thì lỗi sẽ nghe như lỗi file.** “Invalid credentials file” không có nghĩa file hỏng — nó có nghĩa công cụ chờ một loại credential khác (OAuth client) so với thứ ta đưa (service account key). Đọc kỹ mô hình của công cụ trước khi kết luận file khóa có vấn đề.
3. **Quyền truy cập của service account nằm ở từng file được chia sẻ**, không nằm ở tài khoản cá nhân. Chia sẻ đúng spreadsheet cho SA email là đủ và cũng là toàn bộ bề mặt rủi ro cần quản — kèm `chmod 600`, `.gitignore` và kỷ luật không in khóa lên log.
4. **Luôn đọc ngược dữ liệu thật sau khi dựng auth.** Một lần đọc `Prompt_Archive` thay cho mọi tuyên bố “đã kết nối xong”: thấy được cả cấu trúc cột, dòng dữ liệu và dấu vết của hệ thống tracker phía GitHub Actions.

Từ nay, mỗi khi cần terminal tự nói chuyện với Google Sheets, câu hỏi đầu tiên không còn là “đăng nhập bằng tài khoản nào” mà là “máy này có danh tính riêng chưa, và nó đã được chia sẻ đúng file chưa”.
