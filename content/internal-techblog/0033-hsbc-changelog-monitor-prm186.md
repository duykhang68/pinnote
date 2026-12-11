# Nhật ký lập trình: Changelog monitor độc lập cho Sheet HSBC — chỉ đọc Transactions, ghi mỗi tab Changelog [PRM-186]

## Vấn đề

Yêu cầu bổ sung khả năng giám sát cho chuỗi HSBC (GAS watcher → Sheet “HSBC Balance Tracker” → D1 `saokett-db`): tạo một hàm/file riêng `changelog.gs` trong cùng project Apps Script của watcher để dựng tab `Changelog` mới trong chính workbook đó, ghi lịch sử sync và lịch sử chỉnh sửa Sheet. Ràng buộc cứng từ chủ dự án: không đụng vào Apps Script watcher hiện có và không sửa tab `Transactions` — file mới phải là một module cộng thêm hoàn toàn độc lập, chỉ đọc dữ liệu giao dịch.

## Điều tra & Quyết định thiết kế

Cách bắt sự kiện cổ điển trong Apps Script là `onEdit(e)`, nhưng simple trigger này chỉ hoạt động với script gắn trực tiếp vào spreadsheet; project watcher truy cập workbook qua Drive folder nên không dựa được vào nó. Hướng thay thế là monitor dạng polling: mỗi 5 phút đọc toàn bộ tab `Transactions`, so theo `tx_id` với snapshot lưu trong Script Properties của lần trước, rồi ghi phần chênh lệch vào tab `Changelog`. Với hướng này, lịch sử sync được suy ra chính xác từ cột `synced_at` (trống → có giá trị = sự kiện SYNCED), còn mọi chỉnh sửa tay từng ô đều thành sự kiện ROW_CHANGED theo trường có giá trị cũ/mới — không cần watcher biết tới sự tồn tại của monitor. Lần chạy đầu tiên chỉ ghi một dòng BASELINE kèm tổng số dòng thay vì bắn hàng chục sự kiện ROW_ADDED giả tạo.

## Giải pháp & Kiến trúc

`gas/changelog.gs` gồm hai điểm vào công khai: `setupChangelogMonitor()` (tạo tab `Changelog` + header `logged_at | event_type | tx_id | field | old_value | new_value | details`, xoá trigger cũ của chính nó và tạo trigger 5 phút cho `monitorChangelog`) và `monitorChangelog()` (khóa `LockService`, đọc snapshot hiện tại, diff theo từng ô, append các dòng sự kiện, lưu snapshot mới). Mọi lệnh ghi trong file đều nhắm vào tab `Changelog`; đường đọc `Transactions` chỉ gọi `getValues()`. Snapshot lưu trong Script Properties theo `tx_id` giúp so sánh ổn định kể cả khi thứ tự dòng thay đổi, và các sự kiện ROW_ADDED/ROW_REMOVED đính kèm tóm tắt occurred_at/số tiền để tra cứu nhanh mà không cần mở lại dòng gốc.

## Kiểm chứng & Bài học

Kiểm chứng bằng harness Node giả lập môi trường GAS với workbook giả mà tab `Transactions` được gắn chốt chặn: mọi lệnh ghi vào tab này đều ném lỗi. Kịch bản chạy thật: `setupChangelogMonitor()` tạo đúng một trigger 5 phút và tab Changelog kèm header; lượt `monitorChangelog()` đầu tiên ghi BASELINE với 2 dòng mẫu; sau khi mô phỏng sửa amount, điền `synced_at`, xoá một dòng và thêm một dòng mới, lượt chạy tiếp theo ghi đúng 4 sự kiện `ROW_CHANGED` (amount cũ → mới), `SYNCED` (synced_at trống → có giá trị), `ROW_REMOVED`, `ROW_ADDED` — và không phát sinh bất kỳ lệnh ghi nào lên `Transactions`. Quy trình đóng gói: `coding:update` PRM-186, append Google Sheet, commit `[PRM-186]` push thẳng `main`.

Bài học: (1) giám sát thay đổi dữ liệu có thể làm thuần bằng snapshot-diff định kỳ, không cần sửa code ghi dữ liệu gốc — tách bạch reader/monitor khỏi writer giúp bảo toàn nguyên tắc “nguồn sự thật chỉ có một writer”; (2) simple trigger kiểu `onEdit` chỉ hợp với bound script, còn script truy cập workbook qua Drive thì polling theo snapshot là cách duy nhất không xâm lấn; (3) baseline lần đầu là chi tiết quan trọng — thiếu nó, lần chạy đầu sẽ biến toàn bộ lịch sử thành sự kiện giả, mất ý nghĩa giám sát.
