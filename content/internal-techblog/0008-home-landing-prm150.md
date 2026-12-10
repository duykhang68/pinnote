# Nhật kí lập trình: PRM-150 — landing EN-first tại `/`, route Notes `/pinnote`, tích hợp AI Studio SW v2

## Vấn đề

Trang chủ `https://shday.app/` rơi thẳng vào workspace Notes (route mặc định `/`), thanh top-bar desktop hiển thị các pill đường dẫn thô (`/templates`, `/guides`, `/user-guide`, `/blog`, `/chrome`, `/api`) kèm bộ đếm `f · w` gây nhiễu, và workspace chưa có route riêng — mọi điều hướng về Notes đều trỏ về `/`.

## Điều tra & Terminal Log

- `git pull --ff-only origin main` → HEAD `34c2d56` (PRM-149), không có dấu vết PRM-150 trên `main`.
- Đọc `src/lib/seoEngine.ts`: `parseLocationRoute('/')` rơi xuống fallback `{ tab: 'notes', pathname: '/' }`; `buildPathForTab('notes')` trả `'/'`. Tức `/` chính là workspace.
- Đọc `src/App.tsx` dòng ~3439–3582: desktop utility bar chứa 6 pill text thô `/templates … /api` và `<span>{folders}f · {words}w</span>`.
- `node scripts/audit-locale.mjs src/App.tsx` (trước sửa): 8 vi phạm JSX cứng có sẵn.
- Sau bản commit đầu `15eb27f`, chạy `npx tsc --noEmit` phát hiện lỗi nghiêm trọng do refactor controlled-locale bị ngắt giữa chừng: `HomeLandingViewProps` yêu cầu prop `locale` nhưng `App.tsx` chưa truyền — landing sẽ crash khi render (`LANDING_COPY[undefined]`). Đây là lý do phải có commit sửa nóng `a5e572e` ngay sau đó; bài học: luôn chạy `tsc` sau mọi refactor dở dang, kể cả khi `vite build` vẫn xanh (build không typecheck).
- Đối chiếu thư mục AI Studio (`~/Downloads/ai-studio-prm149`, snapshot PRM-149): `worker/` và `scripts/` giống hệt repo; lệch ở `src/main.tsx` (RootErrorBoundary + dọn SW khi dev), `public/sw.js` v2.0.0 (bypass `/api/` và endpoint dev, chỉ cache asset tĩnh) và `server.ts` (route parity preview-only). Phần preview-only không đưa vào production.

## Giải pháp & Kiến trúc

- Thêm `NavTab 'home'`: `/` là landing PinNote công khai, **tiếng Anh mặc định** (chỉ `?lang=vi` hoặc toggle VI mới chuyển sang tiếng Việt), đúng một ngôn ngữ tại mỗi thời điểm qua cặp copy `{vi, en}` chọn theo locale. Landing gồm header cố định 56px, hero, **banner CTA Pro nổi bật** (vàng `#FBBC05`, viền `#202124`), lưới tính năng, bố cục 390px/780px/Desktop, quy trình 3 bước và hệ sinh thái (Extension, Templates, User Guide, Developer API).
- Notes workspace chuyển sang route canonical `/pinnote` (`buildPathForTab('notes') = '/pinnote'`, noindex qua `PRIVATE_PATH_PREFIXES`). Mọi điều hướng nội bộ dùng `navigateToTab` nên tự động về `/pinnote`; breadcrumb "Home" về landing `/`.
- Desktop top-bar: bỏ bộ đếm và toàn bộ pill thô, thay bằng nhãn người đọc qua `pickLabel` theo locale (Mẫu ghi chú/Templates, Hướng dẫn/Guides, …). Landing không dùng workspace shell nên strip này không còn xuất hiện ở trang chủ.
- Locale của landing được quản lý controlled từ `App` (`landingLocale`, mặc định `en`), đồng bộ `<html lang>` và SEO head khi ở tab `home`; extension MV3 luôn bị guard về workspace.
- Tích hợp từ bản AI Studio: `public/sw.js` v2.0.0 (không bao giờ cache `/api/`, `/src/`, HMR endpoints; chỉ cache `/assets/*` và icon/image tĩnh; `addAll` không làm hỏng install khi thiếu một asset) và `src/main.tsx` với `RootErrorBoundary` (màn hình khôi phục + dọn cache khi lỗi render) kèm dọn service worker chỉ trong dev.
- Sửa luôn 8 vi phạm audit-locale có sẵn trong `App.tsx` bằng `pickLabel` để cổng song ngữ đạt 0 vi phạm trên mọi file đã chạm.

## Kiểm chứng & Bài học

- `npx tsc --noEmit` → sạch sau commit sửa nóng; `node scripts/audit-locale.mjs` trên 6 file đã chạm → **0 vi phạm**; `npm run build` → thành công.
- Deploy: run `48655740730` (PRM-150) và `48656354999` (sửa nóng) đều `success` trên Cloudflare Pages; bundle đang phục vụ chứa chuỗi landing và `https://shday.app/sw.js` trả bản v2.0.0.
- Bài học 1: `vite build` xanh không đồng nghĩa type-safe — refactor bị ngắt giữa chừng đã lọt qua build và chỉ bị `tsc` bắt. Cổng kiểm tra cuối phiên bắt buộc gồm `tsc --noEmit`.
- Bài học 2: snapshot AI Studio là bản sao preview của cùng mã nguồn; chỉ tích hợp có chọn lọc file phục vụ production (`sw.js`, ErrorBoundary), bỏ phần preview-only (`server.ts` parity routes).
- Bài học 3: push bị reject vì commit changelog tự động sau deploy — xử lý bằng `git pull --rebase` rồi push lại, không force-push.
