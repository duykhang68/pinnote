# Đồng bộ nội dung Blog / Thông cáo với kiến trúc mới [PRM-236]

## Vấn đề

Sau PRM-233 (gỡ túi mù/VIP Care Pass), PRM-234 (shell thống nhất) và PRM-235 (`/word-break` chỉ còn game), nội dung bài viết phải khớp sản phẩm đang chạy. Không bài nào được mô tả game như một phần của không gian ghi chú, và không bài nào được nhắc cơ chế mua/quay ngẫu nhiên.

## Điều tra & Terminal Log

- Liệt kê nguồn nội dung:
  - `src/content/*.md` (bài blog VI + `.en`), `content/blog/*.vi-en.md`, `content/notices/*.md`;
  - `src/data/bilingualUserGuides.ts` (User Guide), `src/data/seoContent.ts` (Guides), thư mục `aiblog/`;
  - seed thông cáo `OFFICIAL_PRESS_RELEASE` trong `src/lib/adminStore.ts`.
- Xác nhận không có bản lưu D1: worker không có `techBlogPosts`/`admin_state`; override blog nằm ở localStorage `pinnote_blog_posts_v1`.
- `grep -iE "blind ?box|túi mù|VIP Care|Labubu|Pane 2|word-break|mini-game"`:
  - **0** bài còn nhắc túi mù/VIP Care Pass (README đã sạch từ PRM-233);
  - `blog-app-ghi-chu-cho-iphone-duo(.en).md` dòng 11 liệt kê "mini-game giải lao" trong Pane 2;
  - `adminStore.ts:173-174` có bullet Word Break/Pet Club của thông cáo English-first;
  - các nhắc `/word-break` trong bài OG image chỉ là dữ kiện lịch sử về ảnh bìa, đúng sự thật, nên giữ nguyên.
- Load-time merge `[DUO_PRESS_RELEASE, OFFICIAL_PRESS_RELEASE, ...parsed.notices]`, sau đó dedupe theo id (giữ bản đầu). Bản trong code luôn thắng, nên người dùng cũ cũng nhận thông cáo mới.
- `adminStore.ts` đang có thay đổi GSC dở dang của người dùng → commit chọn lọc. So diff cho kết quả `adminStore pre-existing diff PRESERVED`.

## Giải pháp & Kiến trúc

- Bài "App ghi chú cho iPhone Duo" (VI + EN):
  - Pane 2 chỉ còn thư mục đối chiếu, canvas tập trung, công cụ/ảnh chụp nhanh;
  - thêm câu: không gian ghi chú chỉ để ghi; Word Break nằm ở trang riêng `/word-break`.
- Thông cáo English-first:
  - Word Break là trang giải đố độc lập; thời gian chơi cộng dồn để đổi hint hoặc mở khóa thú miễn phí;
  - Pet Club mở khóa miễn phí ở các mốc thời gian chơi cố định, không mua, không quay ngẫu nhiên.

## Kiểm chứng & Bài học

- `tsc` OK, `vite build` OK. Grep sau sửa: 0 kết quả cho các từ khóa cũ trong 3 file đã chạm.
- Changelog công khai (`/changelog`) vẫn còn các mục lịch sử nhắc Blind Box. Đây là bản ghi lịch sử phát hành, không phải bài hướng dẫn, nên giữ nguyên và báo cáo rõ cho admin quyết định.
- Bài học: mỗi lần đổi kiến trúc sản phẩm cần một lượt grep nội dung theo bộ từ khóa cố định. Seed thông cáo trong code phải là nguồn thắng khi merge với state đã lưu, để sửa một lần là đúng cho mọi người.
