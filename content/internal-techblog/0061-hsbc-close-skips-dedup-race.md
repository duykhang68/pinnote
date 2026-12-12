# Khép 2 SKIP audit HSBC: dedup tx_id ở Worker, snippet quét trùng GAS và mô phỏng race nhãn

## Vấn đề

Báo cáo audit trước để lại 2 mục SKIP: **[FUNC-HSBC-002]** chưa kiểm chứng đổi/gắn nhãn trên dữ liệu thật với session Admin (đặc biệt optimistic update có giữ nguyên qua poll 60s không), và **[INT-HSBC-003]** chưa rà soát trùng `tx_id` giữa Sheet/GAS và D1 `netlog_labels`. Admin yêu cầu tiếp tục kiểm chứng và hoàn thiện, kèm rà soát visual V2 ở màn hẹp 390/780px.

## Điều tra & Terminal Log

- Truy vấn D1 thật (chỉ đọc): `netlog_labels` có **8 nhãn**, khoá `PRIMARY KEY (tx_id)` nên trùng trong D1 là không thể — truy vấn nhóm trùng trả 0; `stat_resets` trống (chưa đặt mốc, counters đang toàn thời gian).
- GAS `Code.gs` không dedup: `readAllHsbcTransactions_` đẩy mọi dòng có `tx_id`, summary cộng trên tất cả — nếu Sheet trùng `tx_id` thì UI đếm trùng theo.
- Môi trường agent không có session Admin SSO và không có quyền đọc Sheet → hai phần đó không tự khép bằng pretend; thay vào đó đóng góp bằng dedup phía Worker (hiệu lực ngay không cần sửa Sheet) + snippet quét trùng để owner chạy trong GAS editor.
- Race nhãn: poll 60s thay toàn bộ `data`, có thể lấp giữa optimistic update và POST resolve; bản sửa trước (sequence guard + áp lại khi resolve) được mô phỏng ở tầng state trong harness.

## Giải pháp & Kiến trúc

1. **Worker dedup (`worker/index.ts`):** sau khi merge nhãn, khử trùng theo `messageId` giữ bản đầu tiên (GAS sort mới nhất trước), dòng thiếu `messageId` vẫn giữ — no-op khi không trùng, chặn đếm trùng + va chạm React key khi Sheet lỗi.
2. **Snippet GAS (`gas/check-duplicate-txids.gs`):** chỉ đọc, tái dùng `readAllHsbcTransactions_()`, log tổng dòng / số `tx_id` duy nhất / danh sách trùng kèm thời điểm và số tiền từng bản; owner dán vào project GAS và chạy `checkDuplicateTxIds_` để khép nốt phía Sheet.
3. **Harness mở rộng:** thêm mô phỏng dedup và race nhãn (optimistic → poll ghi đè tạm thời → resolve áp lại; load sequence guard loại response cũ) — tổng **38 PASS · 0 FAIL**.
4. **Visual V2:** rà soát tĩnh bố cục hẹp — nhãn delta/compare dùng truncate, con số khóa `shrink-0`, sparkline `w-full`, mục Chi tiết mặc định thu gọn; ảnh chụp 390/780 trên browser thật vẫn cần owner (ghi SKIP trung thực kèm snippet console kiểm tràn ngang).

## Kiểm chứng & Bài học

- `node scripts/verify-hsbc-math.mjs` → 38 PASS; GAS snippet parse OK; `tsc --noEmit` xanh; `build:cloudflare` xanh.
- Lượt deploy đầu đỏ vì cổng CI `arch:sync --check` phát hiện sitemap lệch hash sau khi thêm file GAS mới — chạy `npm run arch:sync`, commit `ecaaf2d` đưa run `48935793449` về xanh.
- Production: `/hsbc-sao-ke` 200, `lang="en"`, API chưa đăng nhập 401.

Bài học: thêm file vào `gas/` cũng lệch architecture hash trong CI — mọi thay đổi cấu trúc (kể cả file chẩn đoán) phải chạy `arch:sync` cùng commit. Và dedup nên đặt ở tầng phục vụ (Worker) để hiệu lực ngay, còn dọn gốc ở Sheet là việc của owner khi có bằng chứng trùng.
