# Nhật kí lập trình: Khôi phục Lights On/Off cho /inner-peace [PRM-169]

## Vấn đề

Trang Inner Peace (`https://shday.app/inner-peace`) được port từ Focus Garden của stillhere ở bản MVP đã **bỏ rơi tính năng Tắt đèn** (`lights-out`) theo phạm vi đã duyệt. Người dùng yêu cầu khôi phục nguyên bản tính năng này từ thư mục tham chiếu `Desktop/stillhere`, với chuẩn dự án hiện tại: góc 0px, không shadow, CLS = 0, một ngôn ngữ theo locale.

## Điều tra & Terminal Log

Truy vết trong `~/Desktop/stillhere` cho ra đúng 3 điểm chạm:

- `public/assets/lights-out.js` (167 dòng) — toàn bộ logic: toggle `data-lights-out`, `requestFullscreen`, Wake Lock (`navigator.wakeLock.request("screen")`), nhãn trạng thái giữ sáng, thoát bằng nút / click bất kỳ / Esc / `fullscreenchange`, tự xin lại lock khi `visibilitychange` về visible và `pageshow` persisted; mọi lỗi wake lock chỉ đổi nhãn.
- `src/ui/pages/focus.ts:920–951` — CSS lớp tắt đèn: nền `rgb(17,16,14)`, ẩn toàn bộ trang trừ đồng hồ, vòng `min(86vw,76dvh,430px)`, track `rgb(41,37,36)`, thanh tiến trình linecap butt, paused mờ 0.55, ready ẩn thanh, cây pixel với mặt trời chỉ hiện khi hoàn thành, nút thoát ghim phải-trên 16px mờ 0.55, nhãn wake dưới cùng giữa màn hình.
- `src/ui/pages/focus.ts:447–453` — nút gốc (icon trăng lưỡi liềm SVG + nhãn "Tắt đèn"), bản gốc chỉ Paid/Admin; bản port Inner Peace hiện tại không có cổng entitlement nên nút hiển thị cho mọi người dùng — quyết định này ghi rõ trong kế hoạch.

Terminal log quyết định của phiên:

```text
$ grep -rn "lightsOut|wakeLock" src/   → 0 kết quả (tính năng chưa có)
$ curl shday.app/inner-peace           → 200, bundle chứa 0 dấu vết lights-out
$ npx tsc --noEmit                     → 1 lỗi strokeLinejoin="square" (React SVG type), sửa "miter"
$ node scripts/audit-locale.mjs InnerPeaceView.tsx copy.ts → 0 vi phạm
$ npm run build                        → ✓ built; bundle InnerPeaceView chứa "Wake lock on"
```

## Giải pháp & Kiến trúc

Không chép nguyên hack `visibility:hidden` lên `body *` của bản gốc (dễ vỡ với React shell/toast và focus phím vẫn chui xuống nền). Thay vào đó:

- **Fixed overlay bằng portal** (`createPortal` vào `document.body`, nền `rgb(17,16,14)`, `100dvh`): vòng/cây/giờ/trạng thái tái dùng đúng `progressPct`, `stageForProgress`, `displaySec`, `statusText` đã có — trang nền vẫn mount, tick 250ms và chuông hết phiên chạy tiếp phía sau overlay.
- **Wake Lock port nguyên vòng đời**: request id chống race, release listener, nhả khi tab ẩn/`pagehide`, xin lại khi visible/`pageshow`; 4 trạng thái nhãn qua `IP_COPY` (pending/on/off/unsupported) với chấm màu.
- **Exit đủ 4 đường gốc**: nút thoát trong overlay, click bất kỳ, `Escape`, mất fullscreen; fullscreen là tùy chọn (bọc catch).
- **CLS = 0**: overlay `position:fixed` không làm xô layout nền; nút toggle ở header panel có chiều cao cố định 32px từ lần render đầu; khóa scroll bằng `overflow:hidden` trên html (giữ `scrollbar-gutter: stable` sẵn có) và khôi phục nguyên trạng khi đóng.
- **A11y hơn bản gốc**: phần nền gắn `inert` khi overlay mở, focus chuyển vào nút thoát và trả về nút toggle khi đóng.
- Copy mới qua `IP_COPY` (8 khóa lights/wake, VI trước EN sau tại thời điểm làm) — đợt English-first [PRM-170] chuyển tiếp ở bước khóa locale.

## Kiểm chứng & Bài học

- `tsc --noEmit` 0 lỗi sau sửa `strokeLinejoin`; `npm run build` xanh; `audit-locale` trên file đã chạm = 0.
- Preview: `/inner-peace`, `/focus`, `/` đều 200; diff chỉ 3 file (`InnerPeaceView.tsx`, `copy.ts`, `index.css`) — `/focus` không đổi dòng nào trong task này.
- Bài học: cơ chế hiển thị của bản gốc (giữ node đồng hồ, chỉ đổi lớp hiển thị) là thiết kế đúng để timer không bao giờ bị gián đoạn — overlay portal của React giữ được nguyên tắc đó mà không cần CSS `visibility` toàn cục.
