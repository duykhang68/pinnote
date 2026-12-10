# Nhật kí lập trình #6: Retention Time HUD + Đổi thời gian tích luỹ (PRM-147)

Một phiên mở đầu bằng audit thay vì code: nhiều prompt viết sẵn giả định (tên DB, SHcoin, bảng exchange) không khớp với repo thật. Bài này ghi lại cách đối chiếu từng giả định với mã nguồn, thiết kế sổ retention chạy trên D1 gắn đúng các perks đã có (Hint Word-Break và ngày Pro), và cách chống gian lận ngay từ hợp đồng sync đầu tiên.

## 1. Vấn đề — Problem

Yêu cầu PRM-147: trên `/word-break` hiển thị HUD thời gian tích luỹ theo thời gian thực cho mọi tài khoản đã đăng nhập (ẩn hoàn toàn với khách), và trong Tài khoản thường có mục `Đổi thời gian tích luỹ` đổi giây đã chơi lấy phần thưởng thật. Nhưng prompt gốc liệt kê một loạt tiền đề cần kiểm chứng trước: DB “shdaydb”, hệ SHcoin, bảng retention/exchange có sẵn. Viết thẳng theo tiền đề sai sẽ tạo một hệ song song không nối được vào perks thật của app.

## 2. Điều tra & Terminal Log — Investigation

Audit repo cho ra bốn sự thật: (1) D1 duy nhất là **`pinnotedb`** (`wrangler.jsonc`, binding `PINNOTE_DB`) — không tồn tại `shdaydb`; (2) **không có SHcoin** ở bất kỳ đâu trong mã; (3) retention hiện hữu là hook toàn cục `useActiveRetention` trong `App` — chỉ cộng khi tab hiện hữu, loại tick treo quá 5 giây — nuôi kinh tế Labubu bằng phút lưu localStorage theo `sub` và chỉ persisted cho tài khoản trả phí; (4) perks server thật sự có chỉ hai loại: **hint Word-Break đếm trên D1** (migration 0004, 50/ngày +10 nếu đủ nhân khẩu học) và **Pro qua `polar_payments`** được `/api/auth/me` xác thực. Kết luận audit: không có sổ retention server nào để “reuse” — phải dựng mới, nhưng neo vào đúng hai perks trên thay vì bịa tiền tệ mới.

## 3. Giải pháp & Kiến trúc — Solution & Architecture

### 3.1 Sổ cái D1 (migration 0006 trên `pinnotedb`)

Ba bảng: `retention_balances` (tổng giây, giây đổi được, giây đã đổi, pool hint thưởng, `pro_trial_until`, mốc sync cuối), `retention_exchange_tiers` seed sẵn 4 gói có thể mở rộng bằng dữ liệu (20 Hint đổi 30 phút chơi; 100 Hint đổi 2 giờ; Pro dùng thử 1 ngày đổi 12 giờ; 7 ngày đổi 72 giờ), và `retention_redemptions` với `UNIQUE(user_id, idempotency_key)` làm chốt chống đổi trùng ở tầng schema.

### 3.2 Sync chống gian lận ngay trong hợp đồng

`POST /api/retention/sync` không tin `deltaSeconds`: mỗi lần chỉ cộng tối đa 120 giây và không vượt thời gian tường thật trôi qua từ lần sync trước (+30 giây ân hận); hai sync cách nhau dưới 5 giây thì không được cộng gì. Hệ quả là bơm số lên 99999 cũng chỉ được ghi đúng phần thời gian thật đã trôi qua. Client chỉ gửi delta của thời gian chơi chủ động (tab hiện hữu + tương tác trong 90 giây + bảng chưa hoàn thành), heartbeat mỗi 30 giây chơi, flush khi ẩn tab/`pagehide` bằng `fetch` keepalive (giữ được header `Authorization` mà `sendBeacon` không gắn được).

### 3.3 HUD hai trạng thái trong một khung cố định

`RetentionHud` chỉ mount ở trang game đầy đủ — không xuất hiện trong Duo Pane 2 — và trả `null` tuyệt đối cho khách. Khung 46px giữ nguyên kích thước ở cả hai trạng thái: nghỉ thì hiện tổng tích luỹ `X giờ Y phút (Z ngày)` (VI, dấu phẩy thập phân) / `Xh Ym (Z days)` (EN); đang chơi thì chuyển sang đồng hồ sống `HH:MM:SS` JetBrains Mono `tabular-nums` đếm tổng tích luỹ ngay trong cùng hộp — không một pixel nào xô lệch.

### 3.4 Đổi điểm nguyên tử, cấp perk tức thì

`POST /api/retention/exchange` kiểm tra khoá idempotency trước, rồi `UPDATE … WHERE available_seconds >= ?` — trừ điểm và cộng perk (pool hint hoặc cộng dồn `pro_trial_until`) trong cùng một câu lệnh điều kiện; không đủ điểm thì `changes = 0` và trả 409, ghi redemption sau khi trừ thành công làm bằng chứng. Hint thưởng được chính hint API tiêu trừ khi vượt mức ngày, còn ngày Pro dùng thử được `/api/auth/me` công nhận ngay — đổi xong là dùng được, không cần quy trình chờ duyệt.

## 4. Kiểm chứng & Bài học — Verification & Takeaways

**Đã kiểm chứng trong phiên:** migration 0006 áp lên `pinnotedb` remote thành công và SELECT xác nhận đủ 4 tiers; `tsc --noEmit` và cả hai bản build xanh; `audit-locale` trên 5 file mới/sửa đạt **0 vi phạm** (riêng `App.tsx` còn 8 chuỗi cứng cũ ngoài phạm vi — đã liệt kê trung thực ở báo cáo cuối task chứ không tuyên bố sạch); sau deploy, trang chủ và `/word-break` trả 200, `/api/retention/status` và `/api/retention/sync` trả 401 khi chưa đăng nhập đúng hợp đồng. `/focus` không bị chạm vào trong suốt phiên.

**Bài học rút ra:**

1. **Prompt là giả thuyết, repo là sự thật.** Tên DB sai, tiền tệ không tồn tại, hệ có sẵn không có — dành phút đầu đọc migrations/wrangler/hook hiện hữu rẻ hơn nhiều so với dựng một hệ thay thế rồi mới phát hiện không nối được perk nào.
2. **Chống gian lận rẻ nhất nằm ở hợp đồng sync.** Không cần chữ ký hay làm tròn phức tạp: trần theo thời gian tường trôi qua giữa hai lần sync biến việc bơm số thành vô nghĩa về mặt toán học.
3. **Perk server-native thắng perk bịa.** Gắn đổi điểm vào đúng hai thứ backend đã hiểu (hint pool, ngày Pro) giúp phần thưởng có hiệu lực tức thì và kiểm chứng được end-to-end, thay vì một “xu” mới phải tự chế thêm cả nền kinh tế.
4. **Idempotency hai lớp.** Khoá chống trùng ở schema (`UNIQUE`) cộng với UPDATE điều kiện nguyên tử khiến “đổi hai lần” không còn là một trạng thái có thể xảy ra, kể cả khi client double-click hay mạng retry.

Phiên PRM-147 khép lại bằng một commit gắn `[PRM-147]` để tracker tự cập nhật `Prompt_Archive`, một dòng `coding.md` cho task code và quyết định kiến trúc “pinnotedb là DB thật” được ghi rõ trong cả hai nơi — để phiên sau không phải audit lại từ đầu.

**Ghi chú sau deploy (cùng phiên):** người dùng phản ánh không thấy HUD trên prod. Điều tra cho thấy code HUD đã nằm trong bundle prod (chuỗi `/api/retention/status` và nhãn đều có mặt), nhưng `App` chỉ bật HUD khi `activeTab === 'game'` — trong khi đường vào Word-Break phổ biến nhất trên desktop lại mở **Duo Pane 2** (`activeTab = 'notes'`, `duoRightMode = 'break'`, URL vẫn `/word-break`). Vá một dòng: hiện HUD cả khi `duoRightMode === 'break'`. Bài học thứ năm: **“đã có trong bundle” không đồng nghĩa “người dùng nhìn thấy”** — phải lần theo đúng đường vào mà người dùng thật đi, kể cả khi URL trông giống hệt nhau. Ngay sau đó HUD còn được làm nổi bật hơn nữa (dải 52px nền xanh nhạt, chấm vuông báo đang chạy, số đếm 14px) để tài khoản đã đăng nhập không thể lướt qua — vẫn trong khung cố định nên CLS không đổi.
