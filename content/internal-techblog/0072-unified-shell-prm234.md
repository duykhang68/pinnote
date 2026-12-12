# Shell thống nhất: Header / Breadcrumb / Bottom Bar / Footer khóa cứng trên mọi route + refactor /admin [PRM-234]

## Vấn đề

Chuyển giữa `shday.app`, `/pinnote`, `/focus`, `/backup`, `/word-break`, `/word-break/labubu`, `/pricing`, `/admin` thì các thanh khung cao thấp khác nhau: trang chủ có header 56px riêng, `/focus` trên desktop có thêm một thanh tiện ích 44px chỉ riêng nó, footer là dải `flex-wrap` mà chiều cao phụ thuộc độ dài chữ theo locale, trang chủ có footer khác hẳn. `/admin` dồn masthead `flex-wrap`, dải "QUICK EDIT" cuộn ngang và dải tab con cuộn ngang, nên nhãn bị cắt ở mép phải. Người dùng yêu cầu thêm: flat, mọi thanh ngang nhau về chiều ngang và chiều cao ở mọi màn hình, một thể thống nhất.

## Điều tra & Terminal Log

- Đọc `architecture.md` (route công khai + Admin Zone), rồi khảo sát `src/App.tsx`:
  - thanh tiện ích `hidden lg:flex` chỉ cho `activeTab === 'focus'`, nên header phải dịch `lg:top-[44px]`;
  - header `min-h-[52px]`, bottom nav `min-h-[58px]`, footer `px-3 py-2 … flex flex-wrap`.
- `HomeLandingView` header `h-[56px]`, footer riêng 3 link.
- Mọi mục của thanh /focus đều đã có chỗ khác: Templates, Guides, User Guide, Tech Blog, Extension và API nằm ở footer; trạng thái sync nằm ở icon Sync Center → modal (có `onManualSync`/`onRetryAutoSync`); đăng nhập nằm ở menu tài khoản.
- Đo bằng Playwright (global `/opt/homebrew/lib/node_modules/playwright`) trên `vite preview` cho 9 route × 390/780/1280:
  - Sau đợt sửa đầu, header/bottom đã đồng nhất, nhưng CLS vẫn còn: `/backup` 780 → `0.1008`, 1280 → `0.066`; `/admin` 390 → `0.0224`.
  - `PerformanceObserver` chỉ ra nguồn: `FOOTER … 0→693 h0→141` cùng slot sponsor `h-[62px]`. Ô giữ chỗ Suspense `min-h-[calc(100dvh+200px)]` lớn hơn view thật, nên khi lazy view tải xong, footer bị kéo từ dưới màn hình lên vùng nhìn thấy. Lỗi có từ trước, nay lộ rõ vì footer mới cao hơn.
  - Trang chủ 780 → `0.0087`. So chiều cao DOM lúc đầu và lúc đã ổn định: `P … 42 → 21`, `SPAN … 17 → 33`. Đây là font-swap Be Vietnam Pro làm đổi số dòng.

## Giải pháp & Kiến trúc

- `src/index.css`:
  - token `:root` gồm `--shell-max-w: 1100px`, `--shell-header-h: 52px`, `--shell-subnav-h: 40px`, `--shell-bottom-h: 58px`, `--shell-banner-h: 36px`;
  - class `.shell-frame`, `.shell-header`, `.shell-bottom`, `.shell-banner` khóa bằng `height`/`min-height`/`max-height`, cộng thêm `env(safe-area-inset-*)`.
- `src/components/layout/SiteFooter.tsx` (mới):
  - lưới 12 ô cố định 2/4/6 cột (12 chia hết cho cả ba nên không có hàng lẻ);
  - ô `h-[36px]` truncate, hairline `gap-px`, dòng version 32px;
  - nhãn VI/EN theo `locale`.
- `App.tsx`:
  - bỏ thanh 44px của /focus và nút Game trùng ở header (bottom bar đã có Game);
  - bottom nav tách thành `bottomNav` (ô `h-[57px]`, nhãn truncate);
  - `siteFooter` cùng `bottomNav` render cho cả trang chủ qua prop `footer`;
  - `main` dùng `min-h-[calc(100dvh-92px)]`, nên footer luôn bắt đầu dưới mép màn hình;
  - fallback Suspense đổi sang màu canvas, hết chớp trắng;
  - banner bảo trì/offline khóa 36px;
  - selector mini-game khóa `h-[48px]`.
- `HomeLandingView`:
  - header dùng `shell-header` + `shell-frame` (52px, cùng chiều rộng 1100);
  - bỏ footer riêng;
  - khóa slot chữ chống font-swap: `min-h-[42px]`, thân thẻ `h-[50px] line-clamp-3`.
- `AdminZoneView`:
  - masthead 1 hàng `h-[52px]` không wrap, slot PENDING cố định `w-[84px]`;
  - Quick Edit và tab con chuyển từ dải cuộn ngang sang lưới ô đều `h-[44px]`, nhãn truncate;
  - skeleton role-pending khớp khung thật;
  - root `min-h-[calc(100dvh-160px)]`, nên đổi tab không giật footer.

## Kiểm chứng & Bài học

- `npx tsc --noEmit` OK, `vite build` OK, `audit-locale` 0 vi phạm (4 file), `arch:check` OK. Không đổi route nên không cần `arch:sync`.
- Playwright sau sửa, 9 route × 3 độ rộng:
  - header luôn `52`, breadcrumb `40`, bottom bar `58`;
  - footer `255/144/107` px, giống nhau trên mọi route ở cùng breakpoint;
  - overflow-x `0`;
  - CLS ≤ `0.0005`; phần còn lại là font-swap đổi bề rộng chữ, không đổi chiều cao.
- `/admin` đã đăng nhập không đo tự động được (cần Google SSO Admin), nên ghi SKIP; khung skeleton và cấu trúc lưới đã kiểm tra qua build + tsc.
- Bài học:
  - (1) Ô giữ chỗ Suspense cao hơn nội dung thật là nguồn CLS ẩn: footer bị kéo vào vùng nhìn thấy. Cách đúng là cho container min-height theo viewport chứ không đoán chiều cao view.
  - (2) Muốn mọi thanh "ngang nhau" thì phải dùng một bộ token + một component dùng chung, không vá từng màn.
  - (3) Font-swap chỉ khử triệt để được bằng slot chữ có chiều cao cố định.
