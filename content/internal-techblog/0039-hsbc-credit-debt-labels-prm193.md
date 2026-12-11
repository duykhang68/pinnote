# Nhật ký lập trình: Thêm nhãn Trả nợ tín dụng HSBC và Sacombank cho HSBC Sao Kê [PRM-193]

## Vấn đề

Người dùng tham chiếu cách MoMo tổ chức phân loại chi tiêu — giao diện nhiều mục, mỗi mục một nhãn riêng dễ chạm chọn — và yêu cầu bổ sung đúng hai nhãn nghiệp vụ còn thiếu trong bộ phân loại của HSBC Sao Kê: trả nợ tín dụng HSBC và trả nợ tín dụng Sacombank. Hai khoản này là dòng tiền ra đều đặn, dễ nhầm với chuyển khoản thông thường nếu không tách riêng, nên việc gắn nhãn riêng giúp thống kê nhóm chi lớn nhất và biểu đồ theo nhãn đọc đúng bản chất.

## Giải pháp

Thêm đúng hai mục vào `NETLOG_CATEGORIES` trong `src/types/netlog.ts` (đặt sau “Chuyển khoản”, trước “Thu nhập”) kèm màu riêng trong bảng màu tập trung `NETLOG_CATEGORY_STYLES`: Trả nợ tín dụng HSBC dùng nền đỏ đậm `#FADBD8` với chữ `#922B21` (phân biệt với đỏ nhạt của Ăn uống), Trả nợ tín dụng Sacombank dùng xanh dương `#D6EAF8`/`#154360`/`#AED6F1` (khác hẳn xanh rất nhạt của Di chuyển). Vì Worker import chung danh sách này để validate khi lưu nhãn, endpoint `POST /api/netlog/transactions/category` tự động chấp nhận hai nhãn mới mà không cần sửa thêm dòng logic nào — giao diện, màu chip và phía lưu dữ liệu nhất quán từ cùng một nguồn định nghĩa duy nhất.

## Kiểm chứng & Bài học

Kiểm chứng tại máy: `tsc` xanh, `audit-locale` trên types/view 0 vi phạm, `build:cloudflare` xanh, bundle NetLog chứa cả hai chuỗi nhãn mới và `_worker.js` chứa nhãn Sacombank trong mảng validate. Quy trình đóng gói: `coding:update` PRM-193, append Google Sheet, commit `[PRM-193]` push thẳng `main`.

Bài học: (1) danh mục phân loại nên là dữ liệu tập trung dùng chung frontend–backend thay vì hai danh sách rời dễ lệch nhau — thêm một nhãn chỉ là thêm một phần tử và một mục màu; (2) màu của nhãn nghiệp vụ mới nên tham chiếu nhận diện của từng đối tượng (đỏ HSBC, xanh Sacombank) nhưng vẫn phải giữ đủ độ tương phản chữ trên nền nhạt và phân biệt được với các nhãn kề cận trong cùng thanh chọn; (3) các nhãn trả nợ tín dụng tách riêng khỏi “Chuyển khoản” giúp thống kê nhóm chi không bị phình một cách vô nghĩa bởi những khoản chuyển nội bộ mang tính hoàn trả dư nợ.
