# Nhật ký lập trình: GAS reader tự nhận diện Sheet HSBC theo schema tx_id, bỏ qua bound sheet cũ [PRM-188]

## Vấn đề

Sau đợt refactor HSBC Sao Kê (PRM-185), người dùng đã dán `gas/Code.gs` mới vào project NetLog GAS nhưng trang `/hsbc-sao-ke` vẫn không thấy giao dịch HSBC thật. Danh sách nghi phạm ban đầu gồm cả Worker, bundle giao diện và khâu GAS tìm Sheet. Phía production được đối chiếu trực tiếp: route mới trả 200, đường cũ trả 301 đúng đích, API chưa đăng nhập trả 401 đúng thiết kế và D1 `saokett-db` vẫn đủ 49 dòng với mốc mới nhất 11/12/2026 18:01 — tức Worker/UI/DB đều khỏe, điểm còn lại duy nhất là GAS đang đọc nhầm Sheet. Nguyên nhân nằm ở thứ tự phân giải cũ: bound spreadsheet được ưu tiên trước khi kiểm tra nội dung, nên một project từng gắn với Sheet NetLog cũ sẽ tiếp tục đọc sheet cũ (schema `Message_ID...`) bất kể ý định chuyển nguồn sang HSBC đã rõ ràng trong code mới.

## Giải pháp & Kiểm chứng

Thêm `sheetHasHsbcSchema_()` — tab `Transactions` tồn tại và ô header đầu tiên đúng chữ `tx_id` — và áp nó cho **mọi** ứng viên trong `getSpreadsheet_()` theo thứ tự Script Property `SPREADSHEET_ID` → bound spreadsheet → Drive folder: ứng viên sai schema bị log và bỏ qua, folder chỉ chấp nhận file đúng schema (ưu tiên tên “HSBC Balance Tracker”). Reader vẫn giữ nguyên tính chỉ-đọc: schema sai thì đi tìm ứng viên tiếp theo thay vì tự ý sửa sheet. Kiểm chứng bằng harness Node giả lập môi trường GAS: bound sheet mang schema cũ, không đặt property, folder chứa cả một sheet lạ (sửa gần nhất) lẫn Sheet HSBC — kết quả `doGet` trả `ok:true`, mở đúng file HSBC qua folder, map đúng dòng chi `-6.567.008` và không phát sinh lệnh ghi nào lên tab nguồn. `node --check` đạt; quy trình đóng gói gồm `coding:update` PRM-188, append Google Sheet, commit `[PRM-188]` push thẳng `main`.

## Bài học

(1) “Tìm đúng tài nguyên” trong Apps Script không nên dựa vào quan hệ gắn kết (bound) mà không kiểm chứng nội dung — schema header là một định danh mạnh và rẻ, biến việc chọn nhầm sheet thành điều kiện tự loại trừ thay vì lỗi dữ liệu âm thầm. (2) Khi một trang production trống dữ liệu dù backend nguồn đã đủ thông tin, hãy khoanh vùng bằng bằng chứng từng tầng (route, redirect, API chưa xác thực, DB đích) trước khi sửa — lần này chính việc xác nhận D1 đủ 49 dòng và API 401 đúng đã thu hẹp điểm gãy xuống đúng một hàm phân giải Sheet. (3) Cơ chế tự dò theo schema giúp khoan dung với các bước cấu hình thủ công dễ quên (đặt property) mà không đánh đổi tính xác định: property vẫn thắng khi đúng, và folder chỉ là lớp dự phòng sau cùng.
