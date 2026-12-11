# Nhật ký lập trình: Tăng tốc HSBC Sao Kê — cache Worker 30 giây theo chủ sở hữu và tự tải lại mỗi 60 giây [PRM-192]

## Vấn đề

Người dùng phản hồi `/hsbc-sao-ke` truy cập phải chờ hẳn một nhịp mới vào được trang, và yêu cầu độ tươi dữ liệu ngang với saokett (giao dịch mới trong khoảng 1 phút, hard reload là thấy). Hai câu hỏi cần tách bạch trước khi sửa: nhịp trễ nằm ở khâu tải trang (bundle chính) hay ở khâu dữ liệu (mỗi lần mở trang lại chờ GAS đọc Sheet)?

## Điều tra & Số đo thật

Đo trực tiếp production bằng curl: HTML trả 200 với TTFB 0,21s và tổng 0,30s (5,8KB) — lớp vỏ trang nhanh. Bundle chính `index` nặng 1,24MB có TTFB tới 2,49s và tổng 3,09s trong mẫu đo đó — đây là điểm nghẽn của cảm giác “vào trang chậm”, xuất phát từ việc toàn bộ lõi app (kể cả nội dung blog và admin store dùng chung) nằm trong chunk khởi động. Chunk riêng của NetLog chỉ 19KB. API chưa xác thực trả 401 trong 0,26s cho thấy Worker tự nó không chậm; phần chậm còn lại ở đường dữ liệu là mỗi lần tải đều phải chờ GAS execute và đọc toàn bộ Sheet. Một lỗi type cũng xuất hiện ngay khi thêm cache: `caches.default` không tồn tại trong kiểu `CacheStorage` của TypeScript DOM lib, buộc phải cast tường minh sang dạng của Workers runtime.

## Giải pháp

Hai biện pháp ít rủi ro, không đụng cấu trúc bundle: (1) cache cạnh 30 giây cho `GET /api/netlog/transactions` bằng Cache API của Workers — khóa cache gắn thêm định danh chủ sở hữu (`sub`) nên không bao giờ lẫn dữ liệu giữa các tài khoản, việc xác thực và kiểm tra quyền chủ sở hữu luôn chạy trước khi tra cache, và chỉ phản hồi thành công (đã ghép nhãn) mới được lưu với `cache-control: public, max-age=30`; (2) giao diện tự tải lại mỗi 60 giây khi đã đăng nhập và tab đang hiển thị, cộng tải lại khi cửa sổ được focus — giữ nguyên nút Refresh thủ công. Nhờ vậy lần mở trang thứ hai trong vòng 30 giây không phải chờ GAS, và trang mở lâu tự cập nhật trong nhịp 1 phút đúng yêu cầu độ tươi, mà không cần thay đổi kiến trúc đọc Sheet hay thu hẹp bundle khởi động (phần việc lớn hơn, rủi ro hồi quy cao hơn, để dành nếu số đo sau này vẫn chưa đạt).

## Kiểm chứng & Bài học

Kiểm chứng tại máy: sửa lỗi type `caches.default` bằng cast rõ ràng sang `{ default: Cache }`, `tsc` xanh, `audit-locale` trên các file UI liên quan 0 vi phạm, `build:cloudflare` xanh với `_worker.js` chứa `max-age=30` và khoá `_owner`, chunk giao diện chứa bộ đếm 60000ms. Quy trình đóng gói: `coding:update` PRM-192, append Google Sheet, commit `[PRM-192]` push thẳng `main` (rebase qua commit changelog tự động của bot như thường lệ).

Bài học: (1) “trang chậm” phải đo tách bạch HTML, bundle khởi động, chunk theo route và API mới kết luận đúng tầng — ở đây HTML và Worker đều nhanh, điểm nghẽn là bundle chính và khâu GAS lặp lại mỗi lần tải; (2) cache cho dữ liệu cá nhân chỉ an toàn khi khoá cache gắn định danh và xác thực luôn chạy trước khi tra cache — cache theo URL trần sẽ là lỗ hổng rò rỉ chéo tài khoản; (3) độ tươi “1 phút” là bài toán hai đầu: nguồn dữ liệu chậm tới đâu thì UI poll nhanh tới đó cũng chỉ giúp cảm nhận tức thì trong giới hạn độ trễ nguồn, và cache 30 giây ở giữa là điểm cân bằng hợp lý giữa tốc độ cảm nhận và tính mới của dữ liệu sao kê.
