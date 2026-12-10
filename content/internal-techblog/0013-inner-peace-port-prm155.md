# Nhật kí lập trình: PRM-155 — Port Focus Garden sang nhà mới `/inner-peace`

## Vấn đề

Focus Garden ở `aiblog.shday.app/focus` (Worker Still Here) đang trả 503 bảo trì giống Pet Club trước đây — tài sản logic tốt nhưng chết. Task: chuyển sang nhà mới `https://shday.app/inner-peace` theo đúng mẫu pilot Pet Club (PRM-152), nhưng lần này đổi cả định danh: toàn bộ text giới thiệu/content thành **Inner Peace** — một ứng dụng của những khoảng lặng có nhịp — để người dùng hiểu đây là sản phẩm mới, không còn dùng tên Focus nữa. Phạm vi đã duyệt: MVP gọn (bỏ challenge phép tính, Lights Out, nhạc nền), public không đăng nhập với localStorage, giữ hình ảnh cây lớn dần, và `/focus` Markdown private hiện tại của PinNote giữ nguyên song song.

## Điều tra & Terminal Log

- Nguồn thật nằm ở `~/Desktop/stillhere`: `src/ui/pages/focus.ts` (972 dòng — frame/garden/insights/history), `public/assets/timer.js` (1.042 dòng — rhythm Pomodoro/phiên tĩnh, cây lớn dần, BroadcastChannel một-tab-điều-khiển), `src/focus/insights.ts` (aggregation thuần), `src/svg.ts` (`treeShape` Flat Geometric Block 4 giai đoạn, loài không ảnh hưởng hình).
- Live `curl -sI https://aiblog.shday.app/focus` → **503** trang bảo trì Focus Garden — cùng pattern với pet-club trước khi port.
- Đường may tự nhiên giống hệt Pet Club: engine thuần (rhythm/stage/insights) tách khỏi vỏ D1/auth/SHcoin (`src/api.ts` `/api/focus/*`, `focus-pro.js`, Gold Lock modal). Port engine + viết lại storage trên localStorage, cắt toàn bộ vỏ thanh toán.
- Test `tsx` lần đầu bắt được lỗi thật: **16/20 PASS, 4 FAIL** — khi tab ngủ qua nhiều nhịp, `advanceSession` cộng deadline từ `now` khiến phiên kẹt ở break đầu tiên. Sửa bằng cách cộng dồn từ deadline gốc của pha (`phaseEndsAtMs + break/planned`), chạy lại **20/20**.

## Giải pháp & Kiến trúc

- **`src/lib/innerPeace/engine.ts`** — thuần túy: preset 5/15/25/45/60 + custom 1–120', hai mode "Nhịp đều" (25/5×4) và "Lặng liền mạch", `deriveSession` theo timestamp (reload giữa chừng vẫn đúng), `advanceSession` cộng dồn deadline, `stageForProgress` (25%→Cây non, 60%→Trưởng thành như bản gốc), `insightsFromHistory` giữ nguyên ngữ nghĩa aggregation của nguồn (peak hour GMT+7, best day, delta 7 ngày trước).
- **`storage.ts`** — `pinnote_inner_peace_v1` thay D1: prefs, phiên đang chạy (timestamp-based), lịch sử, cây đã trồng; trồng cây khi phiên đạt ≥60 giây lặng, cây hoàn tất trọn vẹn đạt giai đoạn 4.
- **`treeArt.ts`** — chép nguyên `treeShape` từ `stillhere/src/svg.ts` (chỉ rect sắc cạnh, 0px).
- **`InnerPeaceView.tsx`** — dial vòng tiến độ + cây giữa tâm, ý định cho phiên, chọn nhịp/thời lượng, tạm dừng/tiếp tục/dừng sớm có xác nhận/reset, bỏ qua nghỉ; vườn hôm nay 6 ô + thống kê; lịch sử và insights 7 ngày; một tab điều khiển duy nhất bằng leader-election qua localStorage (tab khác xem-only); chuông nhẹ khi trọn phiên. Khung cố định toàn bộ (`CLS = 0`), radius 0, không bóng.
- **Copy:** toàn bộ VI soạn trước rồi EN qua `IP_COPY` — "Focus Garden"→Inner Peace, "Đang tập trung"→"Đang lắng lại", "Trồng rừng"→"Gieo một khoảng lặng", "Khu vườn tập trung"→"Khu vườn bình yên"; bề mặt người dùng không còn chữ Focus, một ngôn ngữ tại mỗi thời điểm.
- **Route/SEO:** `NavTab 'inner-peace'`, parse `/inner-peace` public, `buildPathForTab`, nhánh SEO indexable + JSON-LD WebApplication (HealthApplication, giá 0)/Breadcrumb, `routeTracking`, `SmartBreadcrumb`, `sitemapTree` + `sitemap.xml` + `robots.txt`; render cạnh `pet-club` trong `App.tsx`. Hỗ trợ sẵn `?minutes=25` như bản gốc. Không chạm `/focus`, repo stillhere hay `worker/index.ts`.

## Kiểm chứng & Bài học

- `npx tsx` test engine+storage **20/20 PASS** sau khi sửa lỗi cộng dồn deadline (gồm: pause/resume cộng đúng, dừng sớm 60s trồng cây stage 3, rhythm 4 vòng hoàn tất qua một lần tick dài với actual = 240s, insights tổng đúng).
- `npx tsc --noEmit` xanh; `audit-locale` trên 12 file đã chạm → **0 vi phạm** (1 false-positive `>=`/`&&` cùng dòng xử lý bằng ngắt biến như bài học PRM-152); `npm run build` + `build:cloudflare` xanh.
- `vite preview` deep-link: `/inner-peace`, `/pet-club`, `/focus`, `/` đều **200** — `/focus` cũ nguyên vẹn sau khi route mới lên.
- Bài học: chuyển pha theo deadline cộng dồn (scheduled-end + duration) thay vì `now + duration` là khác biệt giữa "đồng hồ chạy đúng khi tab ngủ" và "đồng hồ kẹt ở nhịp đầu" — test ngủ-qua-nhiều-nhịp nên là test mặc định cho mọi timer port về sau.
