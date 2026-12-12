# Nhãn Khác trên HSBC Sao Kê: nâng 75 ký tự, hot orange, gõ IME không vỡ và picker không còn giật layout

## Vấn đề

Sau khi chốt 25 ký tự theo UX (khớp nhãn preset dài nhất), admin yêu cầu nâng giới hạn nhãn tự do ở luồng "Khác" lên **75 ký tự**, làm nút Khác nổi bật bằng hot orange, và khử giật layout khi mở ô nhập — kèm gõ tiếng Việt Telex/IME không bị cắt chữ, Enter lưu nhanh, Escape huỷ sạch.

## Điều tra & Terminal Log

- Giới hạn nằm đồng bộ ở 3 chỗ: `CUSTOM_LABEL_MAX_LENGTH` trong `NetLogV2View.tsx`, `maxLength` của input + bộ đếm, và validation `category.length > 25` ở Worker `handleNetlogCategory` — sửa một chỗ mà sót chỗ kia sẽ thành client cho lưu nhưng server từ chối.
- Ô nhập cũ mount có điều kiện ngay dưới hàng nút (thêm 40px mỗi lần mở) và thanh feedback mount đột ngột — đúng hai nguồn jitter.
- Hệ quả hiển thị của 75 ký tự: chip nhãn ở Latest/ledger/top-category và nút nhãn trên dòng sẽ tràn hàng nếu không cắt hiển thị.

## Giải pháp & Kiến trúc

1. **75 ký tự hai đầu:** hằng số client 25 → 75 (bộ đếm `X/75` tự theo), Worker chặn `> 75` kèm thông điệp song ngữ mới; dữ liệu lưu đủ 75, hiển thị cắt bằng `max-w` + truncate kèm `title` đầy đủ ở cả 4 bề mặt chip.
2. **Hot orange cho nút Khác:** thường nền `#FFF7ED`, chữ `#EA580C`, viền 1px `#F97316`; active nền `#C2410C` chữ trắng viền 2px `#EA580C` (tương phản ~4.9:1 cho chữ nhỏ đậm); flat 0px, không bóng, chỉ áp cho nút picker.
3. **Chống jitter bằng slot cố định:** hàng nhập nằm trong slot cao 40px và vùng feedback `min-height` 34px luôn hiện diện nên mở/đóng/lưu không đổi chiều cao picker; focus bằng ref khi mở; nút Lưu hiện trạng thái "Đang lưu…".
4. **IME-safe:** theo dõi composition — trong lúc ghép dấu giữ nguyên giá trị thô, Enter bị chặn khi đang composing (Enter dùng để chốt chữ ứng viên), chỉ áp giới hạn 75 khi composition kết thúc; Escape đóng ô và khôi phục draft cũ.

## Kiểm chứng & Bài học

- Harness mở rộng case biên độ dài (75 nhận / 76 từ chối / rỗng từ chối): **42 PASS · 0 FAIL** cùng các case toán trước.
- `tsc --noEmit` xanh, `audit-locale` 0 vi phạm, `build:cloudflare` xanh; `_worker.js` chứa thông điệp 75 ký tự; chunk production chứa `#F97316`/`#C2410C`, route 200.
- Chưa kiểm chứng được bằng browser thật: cảm giác gõ Telex thật và độ giật khi mở đóng lặp lại — cần session Admin của owner (ghi SKIP trung thực như các nhịp trước).

Bài học: giới hạn độ dài phải đổi đồng bộ client + server + hiển thị; và chống layout shift cho form tương tác đạt được bằng cách dành chỗ cố định trong layout chứ không phải animation — slot trống rẻ hơn nhiều so với cảm giác giật.
