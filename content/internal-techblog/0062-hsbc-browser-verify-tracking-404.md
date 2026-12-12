# Kiểm chứng trình duyệt thật HSBC Sao Kê: V2 không tràn ở 390/780, và sửa lỗi 404 telemetry toàn site

## Vấn đề

Hai mục SKIP còn lại của audit trước cần trình duyệt thật: ảnh chụp V2 visual ở 390/780px và tương tác gắn nhãn với session Admin. Môi trường agent không có session Admin SSO, nhưng có Playwright headless (đã tải chromium headless shell) — đủ để đo tràn ngang, tương tác mục Chi tiết và lỗi console/network trên production ở trạng thái chưa đăng nhập.

## Điều tra & Terminal Log

Chụp production `/hsbc-sao-ke` ở 390×844 và 780×900 (chưa đăng nhập), đo mọi phần tử có `right > clientWidth + 1`:

- Cả hai bề rộng: `scrollWidth == innerWidth`, **0 phần tử tràn**, Financial report + khối Smart Advice V2 render đúng (trạng thái rỗng), Latest update ẩn đúng thiết kế khi chưa đăng nhập.
- Tương tác thật: bấm summary của thẻ V2 → `<details>` mở, đoạn chi tiết hiện, vẫn không tràn ngang (`overflowX: false`).
- Bắt lỗi console: mỗi pageview có một **404 `POST /api/v1/tracking/route`**. Truy vết: `routeTracking.ts` gửi luồng sync cũ tới endpoint này sau `probeSyncBackend()`, nhưng Worker không có route (handler thật là `POST /api/track` ghi `route_pageviews`, và luồng này đã được gửi song song qua `sendFirstPartyTrack`).

## Giải pháp & Kiến trúc

Bỏ `postRouteEventToBackend` cùng import `probeSyncBackend` khỏi `src/lib/routeTracking.ts`, thay bằng ghi chú nêu rõ endpoint cũ không tồn tại; dữ liệu route vẫn được giữ ở local log và ghi D1 qua beacon `/api/track` như trước (không thêm Worker route giả để tránh đếm trùng pageview). Đây là lỗi toàn site, sửa một chỗ hưởng mọi route kể cả HSBC.

## Kiểm chứng & Bài học

- Trước sửa: 390/780 đều `overflowX: false`, 0 offender; Chi tiết mở được; 1 lỗi console 404 duy nhất là tracking route.
- Sau sửa + deploy (run `48940132627` success): chạy lại đo network — **không còn request ≥400**, console errors rỗng, Chi tiết vẫn mở bình thường.
- Chưa kiểm chứng được bằng browser thật: trạng thái có dữ liệu của các mini-visual (sparkline/bars với số liệu thật) và luồng gắn nhãn Admin — vẫn là SKIP dành cho browser owner, nay thu hẹp còn đúng phần dữ liệu thật.

Bài học: test trình duyệt thật (kể cả chưa đăng nhập) bắt được cả lỗi layout lẫn lỗi network mà kiểm tra HTTP tĩnh bỏ sót; và telemetry trùng lặp hai đường (một đường chết) là nguồn 404 âm thầm trên mọi pageview.
