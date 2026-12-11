# Nhật ký lập trình: Màu riêng cho từng nhãn và tô nền dòng được chọn trên HSBC Sao Kê [PRM-191]

## Vấn đề

Hai yêu cầu trực tiếp từ người dùng khi xem dữ liệu thật trên `/hsbc-sao-ke`: mỗi nhãn phân loại giao dịch cần một màu riêng để nhận diện nhanh bằng mắt, và dòng giao dịch đang được chọn (để gắn nhãn) phải được tô nền đậm hơn hẳn các dòng còn lại kèm trạng thái hover khi rê chuột — thay cho nền xám rất nhạt trước đó gần như không phân biệt được dòng đang chọn.

## Giải pháp

Thêm bảng màu tập trung `NETLOG_CATEGORY_STYLES` trong `src/types/netlog.ts` theo đúng cấu trúc dữ liệu của các danh mục: 9 nhãn với nền nhạt, chữ đậm dễ đọc và viền cùng tông (Ăn uống đỏ nhạt, Di chuyển xanh dương, Hóa đơn vàng, Mua sắm hồng, Học tập indigo, Sức khỏe teal, Chuyển khoản tím, Thu nhập xanh lá, Khác xám). Màu này được dùng thống nhất ở ba nơi: nhãn gắn trên dòng giao dịch, các chip trong thanh chọn nhãn (nhãn đang áp dụng được viền đậm màu chữ và chữ đậm hơn), và làm điểm tham chiếu màu duy nhất để mọi bề mặt sau này dùng chung. Đối với dòng được chọn, nền chuyển sang `#E8F0FE` đậm rõ cộng vạch nhấn trái 3px `#4285F4` — vạch này tồn tại ở dạng trong suốt trên các dòng thường nên việc chọn/bỏ chọn không gây xô lệch layout (CLS giữ nguyên 0); các dòng thường được `hover:bg` sáng nền nhẹ khi rê chuột. Không thay đổi bất kỳ logic lưu nhãn hay dữ liệu nào.

## Kiểm chứng & Bài học

Kiểm chứng tại máy: `tsc` xanh, `audit-locale` trên các file đã chạm 0 vi phạm, `build:cloudflare` xanh và bundle chứa mã màu của các nhãn cùng nền dòng chọn. Quy trình đóng gói: `coding:update` PRM-191, append Google Sheet, commit `[PRM-191]` push thẳng `main` (rebase qua commit changelog tự động của bot như thường lệ, không force-push).

Bài học: (1) màu cho danh mục chỉ bền khi nó là dữ liệu tập trung (một bảng màu dùng chung cho chip trên dòng, picker và các thống kê sau này) thay vì rải mã hex trong từng component; (2) trạng thái chọn trên danh sách dài nên được truyền đạt bằng cả nền đậm và vạch nhấn không chiếm thêm bề rộng (transparent border giữ chỗ) — tín hiệu mạnh nhưng không làm nội dung nhảy layout khi đổi lựa chọn; (3) hover và selected là hai trạng thái khác nhau cần hai mức đậm nhạt tách bạch, nếu không người dùng sẽ không phân biệt được “đang rê” với “đã chọn”.
