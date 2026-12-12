# Đẩy LCP deep-link xuống bằng preload hero trong stub HTML; picker nhãn Khác siết IME/poll

## Vấn đề

Sau hot-fix tách chunk, [PERF-BLOG-004] vẫn FAIL ở cấu hình Fast3G+4×CPU: LCP deep-link 2740ms (390px) / 3580ms (1280px). Đồng thời [FUNC-HSBC-006] cần siết luồng nhập nhãn Khác 75 ký tự cho IME tiếng Việt/Hàn và poll nền. Giữa chừng, thư mục làm việc cục bộ bị trống và được khôi phục từ snapshot cũ — đợt sửa chưa commit cuối bị mất và phải áp lại nguyên văn sau fast-forward về origin.

## Điều tra & Terminal Log

Cập nhật harness `verify-blog-perf.mjs` in thêm `lcpElement` (tag/url/start/load/size) và chạy chẩn đoán: LCP là chính ảnh hero `/og/<slug>.png` — file chỉ 37KB tải trong 86ms, nhưng **request chỉ bắt đầu ở ~4453ms** (390px, CPU 4×) vì trình duyệt chỉ biết <img> sau khi React mount bài viết; main JS (279KB gzip) parse mất 2145ms trong quãng chờ đó. Một fetch `i18n?scope=all` 42KB cũng chen vào cùng cửa sổ. Route blog đã có static stub HTML riêng nhưng chưa preload ảnh.

## Giải pháp & Kiến trúc

1. **Preload hero từ stub:** `scripts/build-cloudflare-pages.mjs` chèn `<link rel="preload" as="image" fetchpriority="high">` trỏ og:image vào stub của riêng route `/blog/*` — ảnh tải từ lúc parse HTML, trước cả JS; trang chủ và route không-blog không preload.
2. **Hoãn i18n lúc boot:** `refreshUiTranslations` chuyển sang `requestIdleCallback` (fallback 1500ms) để không tranh băng thông với hero/main chunk trong những giây đầu; cache + chuỗi đóng gói giữ nguyên cho lần paint đầu.
3. **Picker nhãn (HSBC):** `maxLength` được nhả trong lúc đang IME composition (tránh browser cắt cụm đang ghép, trần 75 chỉ áp khi composition kết thúc); Escape khi đang composing nhường IME tự huỷ, Escape thứ hai mới đóng; `load()` refresh nền giữ nguyên trạng thái `ready` nên poll 60s không còn nháy skeleton giữa lúc gõ và lỗi poll không thay thế dữ liệu đang hiển thị.

## Kiểm chứng & Bài học

- Stub production chứa đúng thẻ preload; trang chủ không có. Harness (median 3): deep-link LCP unthrottled 1024→**848ms** (390) và 1040→**832ms** (1280); Fast3G+4×CPU 2740→**2732ms** (390, gần như không đổi) và 3580→**2716ms** (1280). CLS ≤0.014 mọi cấu hình; 0 tràn ngang; long tasks ≤82ms. Kết luận trung thực: nút thắt còn lại là tải + parse main JS trong cửa sổ throttle (ảnh đã tải xong ở 2639–2714ms nhưng hàng đợi mạng/CPU vẫn chặn render) — ngưỡng 2.5s ở throttled deep-link chưa đạt, không nới ngưỡng.
- Picker: `tsc` xanh, `audit-locale` 0 vi phạm, build xanh, harness toán 42 PASS (từ nhịp trước); kiểm chứng IME/jitter bằng browser Admin thật vẫn là bước tay của owner.
- `node_modules` của bản khôi phục lỗi chữ ký native (bundle rolldown không nạp được) — gỡ thư mục và cài lại bằng bun theo `bun.lock` là đủ, không đổi lockfile.

Bài học: LCP của SPA thường thua ở *thời điểm trình duyệt biết tới tài nguyên* chứ không phải dung lượng của nó — preload từ HTML tĩnh là đòn rẻ nhất; và mọi đợt sửa chưa commit đều nên được coi là chưa tồn tại cho tới khi push, đặc biệt khi máy làm việc có thể bị thay đổi thư mục bất ngờ.
