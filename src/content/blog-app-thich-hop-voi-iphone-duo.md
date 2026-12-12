# App Thích Hợp Với iPhone Duo: 7 Tiêu Chí Chọn Đúng Trong 10 Giây

iPhone Duo không phải một chiếc điện thoại dài hơn bình thường — đó là hai màn hình đặt cạnh nhau, và cách bạn ghi chú thay đổi hoàn toàn khi tận dụng được cả hai nửa. Một **app thích hợp với iPhone Duo** không chỉ "mở được" trên đó, mà phải biến bề rộng 780px thành lợi thế: soạn bên trái, xem lại bên phải, không cần chuyển qua lại khiến mạch suy nghĩ bị đứt.

Bài này giúp bạn chọn đúng ứng dụng ghi chú cho iPhone Duo trong vài phút, dựa trên trải nghiệm vận hành thực tế của PinNote — một PWA kiêm Chrome Extension được thiết kế cho cả màn hình đơn 390px lẫn màn hình đôi 780px.

## 1. Chia đôi thật, không phải phóng to

Tiêu chí đầu tiên và quan trọng nhất: ứng dụng có tự nhận diện bề rộng màn hình thật và sắp xếp lại layout hay không? PinNote dùng CSS media queries kèm `matchMedia` theo thời gian thực — dưới 600px xếp chồng một cột, từ 600px trở lên tự tách thành hai cột (Pane 1 ghi chú chính, Pane 2 độc lập), trên desktop dùng khung rộng tối đa linh hoạt. Không có nút chuyển chế độ thủ công, không có preset giả lập: bạn gập máy, xoay máy hay mở rộng cửa sổ, layout tự co giãn theo.

Kiểm tra nhanh khi chọn app: hãy nghiêng máy hoặc thay đổi kích thước cửa sổ. Nếu nội dung vỡ layout, tràn ngang hay phải cuộn dọc liên tục — đó chưa phải app thích hợp với iPhone Duo.

## 2. Ghi nhanh là một tính năng, không phải khẩu hiệu

Trên màn hình đôi, tốc độ nằm ở khả năng ghi ngay ở nửa trái trong khi nửa phải vẫn hiển thị thư mục, công cụ hay bản xem trước. PinNote lưu mọi phím gõ đồng bộ xuống máy trong dưới 5 mili giây, không có nút "Lưu" nào để quên bấm. Lệnh `/` mở menu khối Markdown ngay tại con trỏ — tiêu đề, danh sách đầu việc, trích dẫn, khối code — giúp bạn ghi có cấu trúc mà không rời tay khỏi bàn phím.

## 3. Đồng bộ liền mạch giữa hai nửa và mọi thiết bị

Một app ghi chú cho iPhone Duo tốt phải đồng bộ hai màn hình như thể chúng là một hệ thống duy nhất. Trong PinNote, Pane 1 và Pane 2 hoạt động độc lập (thư mục khác nhau, ghi chú khác nhau) nhưng chia sẻ cùng một kho dữ liệu; thêm vào đó là đồng bộ chéo thiết bị qua tài khoản Google, extension trình duyệt và sao lưu mã hóa AES-256. Bạn bắt đầu ghi trên điện thoại, mở tiếp trên máy tính — đúng vị trí con trỏ như lúc rời đi.

## 4. Tôn trọng sự tập trung

Chia đôi mà xao nhãng thì vô ích. PinNote có chế độ Focus toàn màn hình cho lúc cần viết sâu, và quảng cáo tài trợ trực tiếp (khi có) không bao giờ chen vào editor hay chế độ tập trung. Tài khoản trả phí được miễn quảng cáo hoàn toàn; người dùng miễn phí chỉ thấy tối đa một vị trí tài trợ cố định chiều cao, không che nút bấm chính.

## 5. Xuất bản và in ấn tử tế

Ghi chú tốt cần đường ra tốt. PinNote xuất A4 sạch watermark cho gói Lifetime với footer xác thực gồm mã định danh tài khoản, barcode, địa chỉ IP thiết bị và thời gian xuất bản — đầu ra đọc được trên giấy như một văn bản hoàn chỉnh, không phải ảnh chụp màn hình.

## Kết luận: chọn app theo cách máy được dùng

Nếu bạn sở hữu iPhone Duo và thói quen của bạn là ghi — rồi xem lại — rồi ghi tiếp, hãy ưu tiên những ứng dụng tự thích ứng theo bề rộng thật, ghi nhanh không cần lưu thủ công, đồng bộ đa thiết bị và có chế độ tập trung. Đó chính là lý do PinNote tồn tại: một app thích hợp với iPhone Duo theo đúng nghĩa đen, chứ không chỉ là một app điện thoại được phóng to.

[Mở Workspace trên iPhone Duo của bạn](/app) · [Xem các mẫu ghi chú sẵn dùng](/templates) · [Đọc hướng dẫn song ngữ Việt–English](/user-guide/paid)

## Đọc thêm

Chọn xong tiêu chí, bước tiếp theo là xem chúng vận hành ra sao trong thực tế — từ cách ghi hai bên cho tới phép thử tốc độ của một ứng dụng note cho DUO iPhone:

- [App ghi chú cho iPhone Duo: ghi nhanh hai bên, xem lại một mạch](/blog/app-ghi-chu-cho-iphone-duo)
- [Ứng dụng note cho DUO iPhone: split screen 780px có thật sự nhanh hơn?](/blog/ung-dung-note-cho-duo-iphone)
- [App ghi chú cho iPhone Duo theo trang: họp, phác thảo và bảng điểm MTG](/blog/pinnote-iphone-duo-note-taking-app)
