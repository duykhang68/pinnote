# Nhật ký lập trình: Ledger xuống hàng riêng tràn ngang và nút gắn nhãn nhìn thấy được trên HSBC Sao Kê [PRM-189/PRM-190]

## Vấn đề

Hai phản hồi liên tiếp từ người dùng khi xem dữ liệu thật trên `/hsbc-sao-ke`: (1) khối Transaction ledger bị kẹp giữa hai section Summary và Sync ở cột giữa, khó đọc và không tận dụng chiều ngang màn hình; (2) “chưa có tính năng chủ động gắn nhãn giao dịch” — dù khối chọn nhãn đã được đưa vào từ đợt refactor PRM-185.

## Điều tra & Quyết định

Đối chiếu bundle đang phục vụ trên production `NetLogV2View-DI1xuwVt.js` cho thấy cả thanh chọn nhãn lẫn endpoint lưu `transactions/category` đều đã live — tính năng không thiếu, vấn đề là khả năng phát hiện: thanh chọn nhãn chỉ xuất hiện sau khi chạm vào dòng, không có bất kỳ dấu hiệu trực quan nào trên dòng rằng dòng đó chạm được. Đây là lỗi thiết kế affordance kinh điển: cơ chế đúng nhưng tín hiệu giao diện bằng không. Với layout, lưới ba cột desktop đặt ledger ở cột giữa khiến chiều đọc bị bó hẹp đúng lúc danh sách giao dịch (phần nội dung chính) cần bề rộng nhất.

## Giải pháp & Kiến trúc

Hai thay đổi thuần giao diện trong `NetLogV2View`, không đụng logic dữ liệu. Về bố cục: các section được sắp lại bằng CSS order/col-span — biểu đồ dòng tiền tràn ngang trên cùng; hàng thứ hai là Summary (2 cột desktop, lưới KPI chuyển sang 2 cột cho cân đối) và Sync & Account (1 cột); Transaction ledger chiếm hàng riêng tràn hết chiều ngang ở dưới cùng (3 cột desktop, 2 cột tablet, xếp dọc trên mobile). Về gắn nhãn: mỗi dòng giao dịch có nút nhìn thấy ngay cạnh số tiền — chưa có nhãn hiện “+ Gắn nhãn”, đã có nhãn hiện chính nhãn đó — chạm nút mở thanh chọn nhãn của đúng dòng đó (dừng lan truyền để không toggle chọn dòng), kèm dòng gợi ý “Chạm vào một giao dịch để gắn nhãn phân loại” trong khối điều khiển của sổ. Logic lưu nhãn optimistic kèm rollback khi lỗi và endpoint ở Worker giữ nguyên từ PRM-185.

## Kiểm chứng & Bài học

Kiểm chứng: `tsc` xanh, `audit-locale` trên `NetLogV2View` 0 vi phạm, `build:cloudflare` xanh với bundle chứa nút “+ Gắn nhãn”, thanh chọn nhãn và các class order/col-span mới; đối chiếu production trước khi sửa xác nhận chunk live đã có endpoint lưu nhãn (loại trừ giả thuyết thiếu tính năng ở tầng deploy). Quy trình đóng gói: hai commit liên tiếp trên `main` — layout (PRM-189) và nút gắn nhãn (PRM-190), mỗi commit kèm `coding:update`, dòng Sheet tương ứng và bài nhật ký này bìa cả hai thay đổi.

Bài học: (1) một tính năng chỉ tồn tại sau một cử chỉ ẩn (chạm vào dòng) thì về mặt người dùng là không tồn tại — affordance phải nhìn thấy được trước khi tương tác, nhất là trên giao diện cảm ứng; (2) khi người dùng báo thiếu tính năng, bước đầu tiên là đối chiếu bundle/chunk đang phục vụ thật trên production để tách bạch “chưa deploy” khỏi “có nhưng không phát hiện được”, tránh làm lại phần đã chạy đúng; (3) sắp xếp lại trang sao kê nên ưu tiên bề rộng cho ledger — phần nội dung chính — và đẩy các panel phụ (tổng quan, đồng bộ) lên hàng trên thay vì chèn ngang thân danh sách.
