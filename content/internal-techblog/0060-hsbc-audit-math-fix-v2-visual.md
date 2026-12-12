# Audit HSBC Sao Kê end-to-end: sửa lệch toán/state và nâng Smart Advice V2 lên visual-first

## Vấn đề

Admin yêu cầu kiểm toán toàn diện `/hsbc-sao-ke`: đồng bộ dữ liệu sao kê, hành vi Reset và counters sau khi dữ liệu mới về, tính chính xác 100% của mọi thống kê — rồi nâng Smart Advice V2 từ khối văn bản dài thành giao diện trực quan, giữ nguyên công thức và khối V1.

## Điều tra & Terminal Log

- Bản đồ luồng: Sheet HSBC → GAS `Code.gs` (sort newest-first theo `occurredTs`, định dạng `dd-MM-yyyy HH:mm:ss`) → Worker `handleNetlogTransactions` (merge nhãn từ D1 `netlog_labels` theo `tx_id`, edge-cache 60s gắn `_stat`) → client `NetLogV2View` (poll 60s, optimistic nhãn). Reset: UI → `POST /api/netlog/stats-reset` → upsert `stat_resets(scope='netlog')` → lọc `statsTransactions` theo đầu ngày mốc.
- Harness độc lập `scripts/verify-hsbc-math.mjs` mã hoá ngữ nghĩa dự định bằng kỳ vọng tính tay + mô phỏng vòng lặp cho lãi kép: **33 PASS · 0 FAIL** (rỗng, dòng 0₫, thập phân, hoàn tiền, biên reset, span tháng nhuận, velocity/slope/EMA/HHI/CV).
- Runner `ii` trên production: **10 PASS · 0 FAIL · 2 SKIP** (UI interaction cần browser/session thật; test suites theo key không có file khớp). API chưa đăng nhập trả 401 như kỳ vọng.

## Giải pháp & Kiến trúc — các lệch đã sửa

1. **Latest update lệch mốc Reset:** trước đây lấy từ toàn bộ `transactions` nên sau Reset vẫn hiện giao dịch cũ trong khi counters về 0. Đã chuyển sang `statsTransactions` — counters và Latest cùng restart theo mốc; ledger vẫn giữ toàn bộ lịch sử để truy vết.
2. **Phân loại theo dấu số tiền:** `amount >= 0` xếp dòng 0₫ vào thu nhập. Đã chuyển sang `tx.type` (IN/OUT) ở cả Summary lẫn Financial report, đồng thời tròn số ₫ tại aggregation (`Math.round`) để số thực từ Sheet không trôi tổng theo float.
3. **Race poll vs optimistic:** poll 60s có thể ghi đè nhãn vừa gắn giữa lúc optimistic và POST resolve; thêm sequence guard cho `load()` và áp lại nhãn lên state mới nhất khi POST thành công (server đã giữ nhãn).

## Smart Advice V2 visual-first

Công thức và toàn bộ văn bản giữ nguyên; chỉ thay cách trình bày: header thêm badge đếm cảnh tốt/cần chú ý, KPI cards thêm mini-bar ngưỡng, mỗi advice thành thẻ gồm status tag, con số khóa lớn (JetBrains Mono) và mini-visual chuyên biệt — delta bars nửa kỳ, sparkline SVG của dòng tiền ròng, gauge burn multiple vạch mốc 1.0, meter đệm an toàn, stack bar tỷ trọng danh mục, compare bars góp thẳng vs lãi kép, thang CV; văn giải thích chuyển vào `<details>` "Chi tiết" thu gọn mặc định. Khối V1 không đổi một dòng (deletions chỉ nằm ở các điểm sửa/tái trình bày V2).

## Kiểm chứng & Bài học

- `node scripts/verify-hsbc-math.mjs` → 33 PASS; `npx tsc --noEmit` xanh; `audit-locale` 0 vi phạm; `build:cloudflare` xanh.
- Commit `655d266` push `main`, Actions run `48933357404` success; production `/hsbc-sao-ke` 200 `lang="en"`, chunk chứa Smart Advice V2 + khối cũ; `ii` prod 10 PASS / 0 FAIL / 2 SKIP.
- Chưa kiểm chứng được bằng session Admin thật: luồng click gắn nhãn trên dữ liệu thật và duplicate `tx_id` trong Sheet (GAS không dedup) — ghi SKIP trung thực thay vì giả PASS.

Bài học: kiểm toán toán phải có nguồn kỳ vọng độc lập (tính tay + mô phỏng) thay vì chạy lại cùng công thức của app; và mọi bề mặt hiển thị dẫn xuất từ state dùng chung phải đi cùng một scope (mốc thống kê) nếu không counters và phần hiển thị sẽ lệch nhau sau mỗi lần reset.
