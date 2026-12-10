# Nhật kí lập trình: Tải nhanh mobile-first bằng lazy-load và listener passive [PRM-164]

## Vấn đề

Bundle khởi tạo là một chunk JS duy nhất khoảng 1.9MB vì `App.tsx` eager-import mọi view (Admin, Blog, Checkout, Pet Club, Word-Break...), khiến lần mở đầu trên mobile phải tải cả những màn hình người dùng không vào. Ngoài ra listener scroll/resize của slash-menu chưa passive và một số ảnh avatar thiếu dimension tường minh.

## Điều tra & Terminal Log

Kiểm tra trực tiếp cho thấy 0 `React.lazy` trong `src/`, mỗi view nặng chỉ được render đúng một chỗ trong `App.tsx`, và `FocusCanvas` được import eager — điểm này phải giữ nguyên theo guardrail không chạm `/focus`. Các ảnh trong `App.tsx`/`BlogView` phần lớn đã có `width/height`, riêng avatar ở `AuthView` thiếu. Lệnh `npm run build` trước khi sửa cho chunk chính 1.9MB.

## Giải pháp & Kiến trúc

Chuyển 18 view/modal nặng sang `React.lazy` với `.then(m => ({default: m.X}))`, bọc toàn bộ `<main>` trong một `React.Suspense` duy nhất với shell cố định `min-h-[420px]` để không xô lệch layout (CLS = 0); hai modal ngoài main dùng `fallback={null}` vì chúng không chiếm chỗ trong luồng trang. Listener scroll/resize chuyển sang `{ passive: true }` (handler chỉ đọc geometry và đặt lại menu, không preventDefault). Thêm `text-wrap: balance` cho heading và `pretty` cho paragraph trong `index.css`, bổ sung dimension/decoding cho avatar.

## Kiểm chứng & Bài học

`npx tsc --noEmit` 0 lỗi, `audit-locale` 0 vi phạm trên file đã chạm, build cho chunk chính 1.122MB (gzip 336KB) kèm các chunk lazy tách riêng cho từng view. Bài học: một Suspense boundary duy nhất quanh `<main>` là đủ khi các lazy view đều hội tụ trong đó — đỡ sửa 18 chỗ render mà vẫn giữ shell CLS ổn định.
