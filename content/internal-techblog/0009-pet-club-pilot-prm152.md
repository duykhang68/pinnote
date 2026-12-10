# Nhật kí lập trình: PRM-152 — Pilot port Pet Club lên `/pet-club` public, bỏ SHcoin/thanh toán cũ

## Vấn đề

Bài toán đặt ra: đóng gói 100% nội dung + game logic của mini-app tại `https://aiblog.shday.app/pet-club` và tích hợp thành sub-route độc lập `https://shday.app/pet-club` làm pilot, giữ `/focus` nguyên vẹn, giao diện theo branding `shday.app`, VI mặc định/EN toggle không chồng ngôn ngữ, `CLS = 0`. Qua các lượt chốt, yêu cầu thu hẹp thành: trang mới là **public** (ai cũng vào chơi được), **bỏ hết logic hệ thống thanh toán cũ** (SHcoin, ví, auth unified, offer-window, pass/buy), giữ mọi thứ còn lại, index SEO với từ khóa “xé túi mù labubu online miễn phí”, và lên live không lỗi; payment qua Polar sẽ nối sau ở task riêng.

## Điều tra & Terminal Log

- `grep pet-club` trong repo `pinnote` → 0 match; `aiblog/` là blog tĩnh không có route này, còn `aiblog/worker.mjs` ghi rõ host `aiblog.shday.app` đã thuộc Worker Still Here (D1 `stillhere-db`).
- `curl -sI https://aiblog.shday.app/pet-club` → **HTTP 503**, body là trang maintenance “Labubu & Pikachu Club” (`stillhere/src/maintenance/catalog.ts` đang gate `pet-club` + `/api/pet-club`); `https://aiblog.tamsudev-com.workers.dev/pet-club/` → 404. Kết luận: nguồn thật không nằm trong repo này mà ở `~/Desktop/stillhere/src/pet-club/` (6 file, 3.802 dòng: catalog/engine/page/client/store/routes) cộng `src/labubu.ts` + `src/rare-characters.ts` làm SVG render.
- Đọc kỹ `store.ts`: toàn bộ RNrule nghiệp vụ (care + cooldown, heartbeat 60s, streak UTC+7, pity shards/streak, golden windows, cycle requirements) nằm ở các hàm thuần logic dùng `engine.ts`; phần D1/wallet/auth chỉ là vỏ bọc quanh chúng. Đây là đường may tự nhiên: port nguyên engine + viết lại các hàm nghiệp vụ trên localStorage.
- Đếm catalog thật bằng script: **38 nhân vật** (7 Common / 7 Rare / 24 Secret; 33 Labubu + 5 Pikachu) — các comment cũ ghi “18 bé” đã lỗi thời so với danh sách đã thêm nhóm Mythic/Night.
- Liệt kê phẫu thuật SHcoin bằng `grep -rn "SHcoin\|priceShcoin\|wallet\|offerWindow\|authenticated"`: ví + giá + nút mua + modal trừ coin (page/client/routes/store), auth unified (5 endpoint 401 + nhánh `authenticated`), offer-window (ẩn/hiện thẻ pass) — tất cả đều thuộc hệ thống thanh toán cũ và bị cắt khỏi bản port.
- `git log`/`git status` đầu phiên: `opencode.json` đang modified sẵn từ trước (không phải thay đổi của task này) — loại khỏi commit.

## Giải pháp & Kiến trúc

- **Đóng gói copy-only** vào `src/lib/petClub/`: `catalog.ts` (bỏ trường `priceShcoin`), `engine.ts` chép nguyên văn (chỉ đổi import + ngắt dòng chống false-positive của audit-locale), `labubuArt.ts`, `rareCharacters.ts` (thay `escapeHtml` bằng hàm local), và `copy.ts` chứa bản dịch EN cho 38 mô tả nhân vật, nhãn care, reactions, tên khung giờ vàng, title thân thiết và 2 gói pass.
- **`storage.ts` thay thế D1**: một adapter localStorage (`pinnote_pet_club_v1`) chạy lại đúng rule của `store.ts` cũ — bé khởi đầu Common ở lần đầu (`pickStarterCharacter`), decay chỉ tính ở view như bản gốc, care có cooldown theo giây, heartbeat +60s/+2 thân thiết chặn gọi sớm <50s, blind box 3 mode (window đúng khung giờ + đủ chu kỳ + chống xé trùng trong ngày; pity 100 mảnh; vé streak 3/7/14). Không còn `PASS_REQUIRED`/`UNAUTHORIZED`: hằng số `PET_CLUB_PILOT_OPEN` mở toàn bộ. Đây cũng là điểm nối Polar duy nhất cho task sau — đổi nguồn entitlement trong file này, không đụng engine/view.
- **`PetClubView.tsx`**: giữ đúng thứ tự hiển thị của `page.ts` nguồn (hero stats → chuồng → vitals/care → 3 khung vàng + cycle + pity → 2 thẻ pass → tủ trưng bày có filter → lịch sử), chỉ thay phần SHcoin bằng tile trạng thái pilot mở toàn bộ; thẻ pass giữ khung cũ nhưng không giá, không nút mua. Toàn bộ chữ qua `pick(vi, en)` theo `locale`, khung cố định chiều cao (`CLS = 0`), token V2 từ `/branding-identity` (#4285F4/#34A853/#FBBC05, hairline #DADCE0, canvas #F8F9FA), mood face của SVG pixel art bật bằng CSS theo `data-mood` trong `src/index.css`, heartbeat 60s khi tab visible.
- **Route/SEO index**: thêm `NavTab 'pet-club'`, `VALID_TABS`, `parseLocationRoute` (`/pet-club`, alias `/labubu-pikachu`, `isPrivateWorkspacePath: false`), `buildPathForTab`, nhánh `resolveRouteSeoMeta` indexable với title/description chứa “xé túi mù Labubu online miễn phí” + JSON-LD WebApplication/Breadcrumb, `routeTracking`, `SmartBreadcrumb`, `sitemapTree.ts` + `public/sitemap.xml` + `robots.txt`. Render trong `App.tsx` cạnh khối `branding`.
- **Không chạm**: `/focus` (kiểm chứng bằng `git diff --name-only`, không file focus/aiblog nào), repo nguồn stillhere (chỉ đọc/chép), `worker/index.ts`.

## Kiểm chứng & Bài học

- `grep` các từ khóa thanh toán cũ trong module mới → 0 dòng (sau khi sửa cả chữ “wallet” trong comment của chính bản port).
- `npx tsc --noEmit` xanh; `node scripts/audit-locale.mjs` trên 10 file đã chạm → **0 vi phạm** (2 false-positive do toán tử `>=`/`<` cùng dòng trên code chép nguyên được xử lý bằng ngắt dòng, không đổi logic).
- Script test bằng `tsx` gọi thẳng storage/engine: **17/17 PASS** — cấp starter Common lần đầu, care feed + chặn cooldown, heartbeat nhận +60s/chặn gọi sớm, xé túi mù trong khung dawn thành công + chặn xé trùng cùng khung, pity 100 mảnh chắc chắn bé mới, pity streak dùng mốc 3, chặn khi chu kỳ chưa đủ, chọn bé chưa sở hữu bị từ chối, tỉ lệ Secret khung nửa đêm đo được 12,27% trên 20.000 lượt (lý thuyết 12%).
- `renderPetStageSvg` chạy đủ 38/38 bé không lỗi; bản dịch EN phủ đủ 38/38 slug.
- `npm run build` và `npm run build:cloudflare` xanh (có `dist/_worker.js` + `_routes.json` + `_redirects`); `vite preview` deep-link `/pet-club` → 200.
- Push lần đầu bị reject vì remote có commit mới của phiên khác (PRM-150 docs) — xử lý bằng `git stash` file `opencode.json` có sẵn, `git pull --rebase`, chạy lại `tsc` + audit sau rebase, rồi push lại thành công (`508be3b`). Bài học: rebase sạch không có nghĩa bỏ qua kiểm tra lại — file chạm nhau (`App.tsx`) buộc phải chạy lại cổng kiểm tra sau khi tích hợp.
- Bài học kiến trúc: tách “rule thuần” (`engine.ts`) khỏi “vỏ lưu trữ/thanh toán” (`store.ts`) từ đầu là quyết định đúng của bản nguồn — nhờ vậy pilot bỏ toàn bộ SHcoin/auth/D1 mà không mất một rule chơi nào, và Polar sau này chỉ thay đúng một file adapter.
