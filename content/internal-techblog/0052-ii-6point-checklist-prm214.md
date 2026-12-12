# Nhật kí lập trình: Nâng cấp lệnh ii thường trực — prompt tương tác, checklist 6 điểm, devcontainer [PRM-214]

## Vấn đề

Lệnh `ii` của repo đã chạy ổn định ở chế độ tham số (`--target/--env/--json`)
kèm log Run-ID và template 9 chiều A1–I2, nhưng chưa có chế độ hỏi tương tác
đúng thói quen "gõ `ii` rồi trả lời" trong terminal, chưa có khối tổng kết
6 điểm (API & Contract, Database & Storage, Auth & SSO, 3rd-Party &
Webhooks, Routing & Regression, Edge Cases) dễ đọc cho người vận hành, và
chưa có devcontainer để lệnh `ii` có mặt toàn cục mỗi khi mở workspace cloud.
Yêu cầu kèm quy tắc an toàn: không sửa `/focus`, không phá legacy
`/orange/*`, test không phá dữ liệu production.

## Điều tra & Terminal Log

- `scripts/ii-test.mjs` hiện tại đã có sẵn: shebang + executable, `bin.ii` và
  `scripts.ii` trong `package.json`, `readline/promises`, hàm
  `promptForTarget` (chỉ hỏi khi stdin/stdout là TTY), log Run-ID vào
  `logs/test_intergration.log`, bộ route map từ `architecture.md`.
  Việc cần làm là mở rộng, không viết lại.
- Repo chỉ có branch `main` (không có `master` ở remote) — giữ nguyên
  `main` làm target branch thay vì tạo nhánh mới lệch lịch sử.
- Chạy thử bản mới trên production cho kết quả:
  `Tổng: 10 PASS · 0 FAIL · 2 SKIP` với các hàng mới lần lượt
  `DB health (read-only) HTTP 200 ok=true`,
  `Third-party Polar status HTTP 200`,
  `Edge probe HTTP 200 với ?__ii_edge=1`,
  `Regression /focus intact HTTP 200`,
  `Regression /orangev2/ intact HTTP 200 · redirect 301`.
- Prompt tương tác được kiểm chứng bằng pseudo-TTY (`script` trên macOS):
  dòng `Nhập tên chức năng hoặc routing URL muốn test` hiển thị đúng.
  Ở môi trường không phải TTY, script giữ nguyên hành vi cũ: báo rõ cần
  `--target` (exit 3) để agent tự hỏi người dùng.

## Giải pháp & Kiến trúc

1. **Prompt đúng spec**: câu hỏi môi trường đổi thành
   `1: Local (http://127.0.0.1:8787) | 2: Production (https://shday.app) | 3: Cả hai`
   (lựa chọn 3 giữ lại vì runner đã hỗ trợ `--env=both` từ trước; local tự
   dò cổng 3000 rồi 8787 và tự bật/tắt dev server như cũ).
2. **Hàng kiểm tra 6 điểm** (`checkSixPointExtras`, chỉ GET): DB health qua
   `/api/health` (phải 200 và `ok=true`, đọc trạng thái D1 chứ không ghi);
   Third-party qua `/api/v1/payments/polar/status` (phải dưới 500 khi chưa
   đăng nhập); Edge probe gắn `?__ii_edge=1` vào chính target (phải dưới
   500); Regression GET `/focus` (200) và `/orangev2/` theo redirect
   (200/3xx) — chỉ đọc, không sửa các route này. Tên hàng có tiền tố cố
   định để map vừa mã chiều A1–I2 cũ (G1/B2/A2/C1) vừa 6 điểm mới.
3. **Test suites theo keyword**: quét `*.test.*`/`*.spec.*` trong repo
   (bỏ `node_modules`/`dist`/thư mục ẩn), lọc theo tên/nội dung chứa
   keyword; chạy `vitest` nếu có trong `node_modules/.bin`, ngược lại
   `node --test` cho file `.mjs`; repo hiện chưa có file test nào nên hàng
   này SKIP có lý do rõ ràng.
4. **Báo cáo**: sau bảng chi tiết và dòng Tổng, in khối
   `Checklist 6 điểm` với PASS/FAIL/SKIP từng chiều (FAIL thắng PASS thắng
   SKIP), và ở cuối in đúng 2 dòng lệnh macOS:
   `npm link` và alias `~/.zshrc`. Chế độ `--json` giữ nguyên cấu trúc cũ
   (chỉ thêm các hàng kết quả mới).
5. **Cloud**: tạo `.devcontainer/devcontainer.json` tối thiểu
   (`javascript-node:22`, `postCreateCommand: npm install && npm link`) để
   lệnh `ii` toàn cục có ngay trong Codespaces/devcontainer.
6. **Agents rule**: append nguyên văn mục
   `Permanent Shortcut: ii (6-Point Integration Test)` vào cuối
   `AGENTS.md`, giữ nguyên toàn bộ rule cũ — template 9 chiều và
   RULE-TEST-REPORT tiếp tục hiệu lực, 6 điểm là lớp tổng kết cho người
   vận hành chứ không thay thế 9 chiều.

## Kiểm chứng & Bài học

- `node --check scripts/ii-test.mjs`: OK (cú pháp).
- Chạy thật trên production:
  `node scripts/ii-test.mjs --target=/admin/i18n --env=prod --no-log`
  → **10 PASS · 0 FAIL · 2 SKIP**, cả 6 điểm đều có trạng thái:
  API PASS, Database PASS (+suite SKIP), Auth SKIP ở lượt này (target dạng
  URL không sinh hàng Admin API; cổng auth đã kiểm chứng 401 ở PRM-213),
  Third-party PASS, Regression PASS, Edge PASS (+UI interaction SKIP).
- Prompt tương tác: hiển thị đúng dưới pseudo-TTY; đường không TTY vẫn
  exit 3 kèm hướng dẫn `--target` như hành vi cũ để agent không bị treo.
- `npm run lint` (tsc): PASS. `node scripts/sync-architecture.mjs --check`:
  OK (không có thay đổi route/bảng/script trong sitemap).
- Toàn bộ làm trong worktree sạch từ `origin/main`, PRM-214, kèm
  `coding.md` + Prompt Archive + bài này.

Bài học chính: (1) khi một runner đã có người dùng quen thuộc (tham số,
log Run-ID, exit code), mở rộng bằng hàng kiểm tra mới và khối tổng kết
thêm vào là an toàn hơn viết lại theo spec chữ nghĩa; (2) "không sửa
`/focus` hay legacy" nên được biến thành hàng kiểm tra regression trong
chính runner, để mỗi lần chạy `ii` đều tự chứng minh các route đó còn
nguyên thay vì chỉ là lời hứa trong tài liệu; (3) Pages/CI đều không có
TTY nên prompt tương tác phải tách bạch với chế độ máy đọc — TTY thì hỏi,
không TTY thì exit code riêng kèm hướng dẫn để agent hỏi thay.
