# Nhật ký lập trình: Khử lỗi double “Original Vietnamese version” trong BlogView — dùng cơ chế song ngữ một lần như Notices [PRM-181]

## Vấn đề

Người dùng phát hiện lỗi nghiêm trọng trên bài blog PRM-180 (`/blog/pinnote-iphone-duo-note-taking-app/`): thân bài đã hiển thị song ngữ sóng đôi VI ngay trên EN, nhưng bên dưới còn nguyên section gập “Original Vietnamese version” dán lại toàn bộ nội dung lần thứ hai. Yêu cầu: khử double, giữ concept sóng đôi một lần (VI trên, EN dưới từng đoạn), bỏ UX khối đối chiếu; kiểm tra cả `/branding-identity#notices` — trùng thì khử, không trùng thì thôi. Chỉ đạo chốt: cơ chế song ngữ phải giống Notices — một body duy nhất render inline một lần.

## Điều tra & Terminal Log

Kiểm tra trực tiếp trong repo: `cmp` hai file `src/content/blog-pinnote-iphone-duo-note-taking-app.md` và `.en.md` cho kết quả identical (bài PRM-180 dùng cùng một bản song ngữ sóng đôi cho cả `bodyVi` và `bodyEn` theo yêu cầu format của task gốc). Trong `BlogView.tsx`, khối alt-lang chọn `altBody = locale==='en' ? bodyVi : bodyEn` và render thêm một `MarkdownRenderer` nữa trong section `#blog-alt-lang` với nhãn “Original Vietnamese version” — với hai body giống hệt, khối gập này trở thành bản sao toàn văn. Grep toàn `src/` cho thấy chuỗi “Original Vietnamese version” chỉ nằm trong `BlogView.tsx`, không ở nơi khác.

Phía Notices: grep `BrandIdentityView.tsx` chỉ có đúng một `filteredNotices.map` render danh sách thông cáo; merge notices trong `adminStore.ts` dedupe theo id. Kết luận: `#notices` không hề double — giữ nguyên, không đụng vào.

Bản xử lý đầu tiên (guard `bodiesIdentical` chỉ ẩn khối khi hai body giống hệt, commit `31f74de`) đã được push, nhưng người dùng chỉ đạo rõ hơn: dùng hẳn cơ chế của Notices. Vì vậy bản cuối gỡ bỏ toàn bộ khối alt-lang khỏi `BlogView` cho mọi bài viết — xóa state `altLangOpen`, ref `altLangRef`, `useSmartJumpExpand('blog-alt-lang', …)`, biến `altBody` và toàn bộ JSX section `#blog-alt-lang` — thay vì điều kiện ẩn từng bài.

## Giải pháp & Kiến trúc

Blog nay render đúng một `MarkdownRenderer content={activeBody}` duy nhất, giống cách `BrandIdentityView` render `notice.body` một lần: bài song ngữ sóng đôi nằm trọn trong một body (dòng VI, ngay dưới là dòng EN), không còn bất kỳ bản sao đối chiếu nào bên dưới. Các bài blog VI/EN tách riêng trước đây vẫn hoạt động theo `locale` như cũ — chỉ mất khối gập xem bản còn lại, đúng chủ đích “một lần duy nhất” của người dùng. Comment đầu file được cập nhật để ghi rõ cơ chế một-body-như-Notices, tránh người sau dựng lại khối đối chiếu.

## Kiểm chứng & Bài học

Chuỗi kiểm chứng thật: grep `Original Vietnamese version|blog-alt-lang|altBody` trong `BlogView.tsx` trả 0 kết quả; `npx tsc --noEmit` OK; `audit-locale` trên `BlogView.tsx` = 0 vi phạm; `npm run build:cloudflare` xanh và grep chuỗi “Original Vietnamese version” trong toàn bộ `dist/assets/*.js` = 0 ở mọi chunk (kể cả chunk `BlogView`). `coding:update` ghi/cập nhật mục `prm181-blog-alt-lang-dedupe` trong `coding.md`; append dòng PRM-181 vào Google Sheet. Push gặp commit changelog tự động ở remote nên đã fetch + rebase sạch trước khi push (HEAD cuối `1abf898b4b60b247870babace2c27d2c02ad3602`).

Bài học: (1) khi một body đã chứa cả hai ngôn ngữ, mọi cơ chế “thêm bản đối chiếu” mặc định của component sẽ thành lỗi nhân đôi — phải kiểm tra tính identical của dữ liệu trước khi kết luận component đúng; (2) fix theo triệu chứng (ẩn khi giống hệt) có thể bị chỉ đạo thay bằng fix theo kiến trúc (bỏ hẳn UX gây trùng, dùng đúng cơ chế của bề mặt đã chạy đúng là Notices) — lắng nghe chỉ đạo UX của người dùng thay vì giữ lại cơ chế cũ bằng điều kiện vá; (3) kiểm chứng ở tầng bundle đã build (grep chuỗi nhãn trong `dist/assets`) mạnh hơn chỉ đọc source.
