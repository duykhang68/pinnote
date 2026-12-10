# Nâng Cấp OG Image 1200×630 Cho PinNote: Ảnh Riêng Cho Từng Đường Link

Khi bạn dán một đường link PinNote vào Facebook, Zalo hay Telegram, ảnh đại diện hiện ra quyết định ngay người đọc có bấm vào hay không. Trước đây, mọi đường link trên `shday.app` đều hiện cùng một icon vuông `pwa-512x512.png` — còn các bài blog thì dùng dải gradient neon ba màu khiến chữ trắng chìm hẳn trên nền sáng. Bài viết này kể lại toàn bộ quá trình nâng cấp hệ thống Open Graph Image: giữ nguyên khung biên tập ba tầng đã quen thuộc, nhưng thay lớp màu, font chữ và cách phát hành để **từng đường link công khai đều có ảnh riêng 1200×630 sắc nét**, đọc được cả bởi crawler không chạy JavaScript.

## Vấn đề: một icon vuông cho mọi đường link

Trang chủ khai báo `og:image` trỏ tới `pwa-512x512.png` — ảnh vuông 512px, không đúng tỉ lệ ngang 1200×630 mà Facebook và X ưu tiên. Các trang con như `/pricing` hay `/pet-club` thì không có `og:image` tĩnh nào: thẻ được gắn bằng JavaScript phía client qua `seoEngine`, mà crawler của Facebook **không chạy JavaScript**. Kết quả: crawler đành đoán mò, hoặc rơi về icon mặc định, hoặc lấy nhầm ảnh bài blog cho trang chủ.

Đáng chú ý hơn, chính các ảnh blog đã sinh sẵn cũng chưa đạt chuẩn đọc được: gradient coral → magenta → violet có điểm giữa rất sáng, chữ trắng đặt lên đó chỉ đạt tương phản khoảng 3:1 — mờ dưới nắng và nhìn nghiệp dư trên nền trắng của Facebook.

## Điều tra: meta chỉ tồn tại sau khi JavaScript chạy

Đọc lại pipeline, lỗi gốc nằm ở kiến trúc chứ không phải một thẻ sai duy nhất:

- `index.html` gốc dùng icon vuông cho `og:image` và `twitter:image`.
- `seoEngine.ts` gắn `og:image` động theo route, nhưng chỉ vài route có ảnh; trang chủ còn trỏ nhầm sang `blog.png`.
- Cloudflare Pages phục vụ cùng một `dist/index.html` cho mọi route qua SPA fallback `/* /index.html 200`, nên crawler nhận được meta của trang chủ dù đang mở `/pricing`.

Muốn crawler đọc đúng ảnh riêng, mỗi route công khai cần một file HTML tĩnh của riêng nó ngay trong bản build — vẫn là file tĩnh thuần trên Cloudflare Edge, không cần gọi Worker.

## Giải pháp: giữ khung ba tầng, thay hệ màu và cách phát hành

Bố cục OG cũ vốn đã tốt — mockup không gian làm việc ở trên, dải thương hiệu ở giữa, thẻ biên tập ở dưới — nên chúng tôi giữ nguyên khung `1200×630` đó và nâng cấp từng lớp:

- **Bảng màu phủ hai điểm trầm sâu**, phân nhóm theo loại trang: Cobalt Ink cho trang chủ, Emerald Trust cho `/pricing` và `/checkout`, Indigo Slate cho blog (thanh nhấn 4px xoay bốn màu theo từng bài), Graphite Warm cho hướng dẫn và nhận diện, Midnight Plum cho `/word-break` và `/pet-club`.
- **Kiểm chứng tương phản WCAG AAA ngay trong generator**: hàm `contrast_ratio()` theo công thức độ sáng tương đối WCAG 2.1 đo chữ với điểm sáng nhất của dải nền; nếu dưới `7.0:1`, thuật toán tự tối hoặc sáng hóa từng bước 5% cho tới khi đạt. Báo cáo độ tương phản in ra trong `--check` cho từng ảnh.
- **Font tiếng Việt đóng gói cục bộ**: Be Vietnam Pro (Bold/SemiBold/Medium) và JetBrains Mono (Medium) nằm trong `scripts/fonts/`, được nạp trực tiếp khi sinh ảnh — dấu `ư`, `ơ`, `ệ`, `ữ` không còn vỡ như khi dựa vào DejaVu hay Arial của hệ thống, và CI cũng chạy được mà không cần font máy chủ.
- **Mockup phẳng tinh tế hơn**: lưới kỹ thuật 24px, cửa sổ Dual-Screen 780px viền 2px có nhãn `shday.app`, bỏ hẳn trái tim pixel và dấu cộng vàng bay lơ lửng, thêm badge ngữ cảnh của từng trang.
- **Trang chủ và mọi link con đều có ảnh**: generator sinh ảnh cho toàn bộ trang công khai trong sitemap (33 URL) cộng `/checkout` và `/word-break`, cùng mọi bài blog — ảnh mới nằm ở `public/og/<route>.png`, gắn tham số phiên bản `?v=2`.

## Phát hành đúng cho crawler: HTML tĩnh theo từng route

Điểm thay đổi quan trọng nhất nằm ở bước build. `build-cloudflare-pages.mjs` giờ sinh một `index.html` riêng cho từng route (`dist/pricing/index.html`, `dist/blog/<slug>/index.html`, …) bằng cách nhân bản khuôn trang chủ và thay chính xác `og:title`, `og:description`, `og:url`, `og:image` tuyệt đối, kích thước `1200×630` và các thẻ Twitter tương ứng — dữ liệu lấy từ `scripts/og-routes.json` mà generator xuất ra, là nguồn duy nhất cho cả ảnh lẫn thẻ meta. File tĩnh được Cloudflare Pages ưu tiên phục vụ trước SPA fallback, nên Facebook Sharing Debugger đọc được meta đúng route ngay lập tức, trong khi ứng dụng vẫn là SPA tĩnh 100% và chỉ `/api/*` mới chạm Worker.

Phía runtime cũng được đồng bộ: `seoEngine` không còn trỏ trang chủ sang ảnh blog, mọi route công khai đều suy ra ảnh OG từ manifest kèm `?v=2`, và kiểm tra cuối build dừng lại nếu còn sót tham chiếu tới icon vuông cũ trong bất kỳ stub nào.

## Kiểm chứng: từ độ tương phản tới `curl`

Quy trình kiểm chứng khép kín gồm bốn lớp:

1. `python3 scripts/generate_og_images.py --check` — mọi ảnh đúng `1200×630`, dưới `120KB`, và mọi cặp chữ/nền đạt độ tương phản `≥ 7.0:1`.
2. `npx tsc --noEmit` và `npm run build` xanh sạch, kèm audit đơn ngôn ngữ cho các file đã chạm.
3. `grep og:image` trên các file HTML trong `dist/` — trang chủ, `/pricing`, `/blog` và một bài blog mẫu đều có URL tuyệt đối `https://shday.app/og/<name>.png?v=2`, không còn `pwa-512x512.png`.
4. Facebook Sharing Debugger xác nhận crawler lấy đúng ảnh và tiêu đề riêng cho từng link; nhất nút **Scrape Again** một lần để xoá cache cũ là ảnh mới hiện ngay.

## Bài học rút ra

Ba bài học đáng nhớ: một, meta cho crawler phải là HTML tĩnh — việc gắn thẻ bằng JavaScript chỉ phục vụ trình duyệt, không phục vụ bộ chia sẻ. Hai, độ tương phản nên là kiểm tra tự động trong pipeline sinh ảnh, không phải lời hứa trong tài liệu; chính phép đo đã phát hiện vài cặp màu "đẹp trong báo cáo" chỉ đạt 5–6.7:1. Và ba, giữ nguyên bố cục đã tốt rồi nâng cấp lớp màu, font và khâu phát hành tạo ra thay đổi lớn mà không phá vỡ nhận diện quen thuộc của sản phẩm.

Thử dán thử vài đường link lên Facebook hoặc Zalo để thấy ảnh mới: [trang chủ](https://shday.app/), [bảng giá](https://shday.app/pricing), [blog](https://shday.app/blog) và [Pet Club](https://shday.app/pet-club).
