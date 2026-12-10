# Nâng cấp OG Image v2 + sửa smart jump lệch toạ độ (PRM-156)

## Vấn đề

Mọi link `shday.app` chia sẻ lên Facebook/Zalo đều hiện icon vuông `pwa-512x512.png` (trang chủ) hoặc mất ảnh (trang con, vì meta gắn bằng JS mà crawler không chạy JS). Ảnh blog cũ dùng gradient neon 3 điểm làm chữ trắng chìm. Kèm theo: smart jump trên các trang công khai nhảy lệch toạ độ, và yêu cầu bổ sung một bài blog công khai kể lại đợt nâng cấp.

## Điều tra & Terminal Log

- Đọc `scripts/generate_og_images.py`: `GRADIENT_VARIANTS` neon, `draw_pixel_heart`, domain cứng `PINNOTE.SHDAY.APP/BLOG`, font fallback DejaVu/Arial theo máy.
- Tính WCAG 2.1 cho bảng màu đề xuất: `#1D4ED8` chỉ 6.70:1, `#0F766E` 5.47:1, domain `#B45309` 5.02:1 — spec khẳng định ≥9.8–11.5:1 là sai với điểm sáng nhất của gradient. Chốt phương án: `ensure_contrast()` tự tối/sáng hoá từng bước 5% tới ≥7.0:1.
- `seoEngine.ts`: home trỏ nhầm `/og/blog.png`; các route công khai khác không có `image` nên runtime xoá `og:image` tĩnh.
- `smartJump.ts`: fallback settle cứng 550ms bắn giữa animation cuộn dài; `smartJumpToId` chỉ chờ 2 rAF trong khi expand Mục lục/bản dịch render Markdown nặng hơn thế; landing `/` không có `[data-sticky-header]` nên rơi về offset cứng 112/68px sai thực tế (header landing 56px).
- Tải font: Be Vietnam Pro Medium/SemiBold/Bold qua Google Fonts CSS API (UA cũ để lấy TTF) + JetBrains Mono Medium từ `~/Library/Fonts`, đóng gói vào `scripts/fonts/`.

## Giải pháp & Kiến trúc

- **Generator v2** (giữ khung 3 tầng 1200×630): 5 theme màu phủ 2 điểm trầm sâu (home/commerce/blog/guide/play), lưới 24px, cửa sổ mockup 780px viền 2px nhãn `shday.app`, bỏ pixel-heart/sparkle, thanh accent 4px, PN căn giữa bằng `textbbox`, domain thật theo route, tiêu đề VI 46→32px tối đa 2 dòng chống mồ-côi, blog giữ nền indigo trầm và xoay thanh accent theo md5(slug). Registry `STATIC_PAGES` + blog tự quét `src/content/*.md` sinh 34 PNG, `src/assets/og-manifest.ts` và `scripts/og-routes.json` (nguồn duy nhất cho cả ảnh lẫn meta stub).
- **Crawler-first delivery**: `build-cloudflare-pages.mjs` nhân bản `dist/index.html` thành stub tĩnh cho 33 route (thay title/og:/twitter:/canonical/robots), vẫn tĩnh 100% trên Cloudflare Edge, chỉ `/api/*` qua Worker. `index.html` dùng `https://shday.app/og/home.png?v=2` 1200×630; `seoEngine`/`ogImages` đồng bộ `?v=2`, suy ảnh theo route từ manifest, checkout/word-break giữ `noindex` nhưng có ảnh riêng.
- **Smart jump**: single-flight token huỷ settle cũ, polling ổn định layout (scrollY đứng yên 2 nhịp 80ms) thay mốc 550ms, `smartJumpToId` chờ document-Y của target ổn định (tối đa ~600ms), gắn `data-sticky-header` cho header landing.
- **Bài blog công khai** `nang-cap-og-image-1200x630-cho-pinnote` (VI+EN) trong `src/content/`, đăng ký seed `adminStore.ts` + sitemap — tự nó cũng có OG riêng và stub.

## Kiểm chứng & Bài học

- `python3 scripts/generate_og_images.py --check`: 34 ảnh đúng 1200×630, <120KB, mọi cặp chữ/nền ≥7.0:1 (band trắng 7.22–11.42:1, domain 7.04–7.41:1, meta 7.58:1, title 17.85:1).
- Xem trực tiếp 3 PNG (home, bài blog mới, pet-club): dấu `ư/ơ/ệ/ữ` hiển thị đúng nhờ Be Vietnam Pro cục bộ.
- `npx tsc --noEmit` xanh; `npm run build:cloudflare` xanh và in `OG stubs: 33 route`. Kiểm tra chương trình trên `dist/`: cả 34 route có `og:image` tuyệt đối `?v=2` + width 1200, không còn `pwa-512x512.png` trong og:image.
- `audit-locale` trên file đã chạm báo 2 false-positive (`smartJump.ts:42`, `adminStore.ts:604`) — đã kiểm chứng bằng `git stash` rằng tồn tại nguyên vẹn ở HEAD sạch, không phải do đợt sửa này.
- `git diff` xác nhận không chạm `src/components/FocusCanvas.tsx`.

Bài học: (1) meta cho crawler phải là HTML tĩnh, JS-injected meta chỉ phục vụ trình duyệt; (2) độ tương phản phải đo bằng máy trong pipeline — phép đo đã bác bỏ chính bảng màu "đẹp trong báo cáo"; (3) smart-jump đúng toạ độ là bài toán chờ layout ổn định, không phải mốc thời gian cứng.
