# Gỡ túi mù & VIP Care Pass — Labubu/Pet Club mở khóa miễn phí theo retention time [PRM-233]

## Vấn đề

Sản phẩm Polar của PinNote phải là **phần mềm ghi chú** hợp lệ. Hai bề mặt mini-game `/word-break/labubu` và `/pet-club` lại có cơ chế ngẫu nhiên kiểu túi mù (blind box, khung giờ vàng, mảnh bí ẩn, pity ticket, hộp quà Pro, tỉ lệ rơi theo gói) và gói trả phí **Pet Club VIP Care Pass** 180/365 ngày bán qua Polar. Yêu cầu: gỡ toàn bộ, đưa hai trang về **miễn phí theo retention time** của `/word-break`, giữ nguyên cơ chế retention + trang đổi hint, và giữ nguyên các thay đổi dở dang khác trong repo.

## Điều tra & Terminal Log

- Nguồn retention: D1 `retention_balances.total_seconds` (cộng dồn, không bao giờ bị trừ; đổi hint chỉ tiêu `available_seconds`), đọc qua `GET /api/retention/status`.
- Grep sweep ban đầu: blind box/golden window/petPass trải trên client (`labubuGame.ts`, `petClub/*`, `LabubuPetCuddle.tsx`, `PetClubView.tsx`, admin), worker (`resolvePetPass`, plan `petclub-*`), `server.ts`, `wrangler.jsonc`, SEO/OG.
- Rủi ro webhook: sản phẩm Polar bị archive mà webhook vẫn tới thì nhánh revoke không-plan có thể thu hồi nhầm Pro → thêm cờ `unknownProduct`.
- Working tree có 3 file trộn phần Task 1 với thay đổi dở dang của người dùng (`worker/index.ts`, `WordBreakGame.tsx`, `adminStore.ts`). Tách bằng Edit tool + `git update-index --cacheinfo` (stage bản chỉ-Task-1, working tree giữ nguyên; `diff -q` → `worker working tree restored IDENTICAL`).
- Kiểm chứng snapshot index bằng `git checkout-index` ra thư mục tạm: `TSC_OK`, `BUILD_OK`, `[arch:check] OK — sitemap body matches sources`.
- Push lần đầu bị từ chối (origin đã có `a2ac66f`, `338ee0d`). `git range-diff` → `824bdfd = a2ac66f`; cherry-pick lên `origin/main` trong worktree riêng, giải conflict `worker/index.ts` (giữ `wordbreak-lifetime` của origin, bỏ petclub), chạy lại tsc/build/arch:check xanh → push `2401d50`.
- CI: Deploy Cloudflare **success**; workflow "i18n TSV to Sheet" đỏ: `Error: ENOENT: no such file or directory, open '.../google-sa.json'`. Nguyên nhân gốc: `$GITHUB_ENV` chỉ có hiệu lực cho **step sau**, nên `node scripts/push-locale-to-sheet.mjs` chạy cùng step rơi về đường dẫn mặc định macOS trong `scripts/lib-google-sheet.mjs`. Lỗi có sẵn, lộ ra vì commit này đụng `LOCALE.tsv`.

## Giải pháp & Kiến trúc

- `labubuGame.ts`: 32 nhân vật có `thresholdMinutes` cố định (15 → 9360 phút); `unlockedLabubuIds`/`nextLabubuMilestone` (chặn NaN); sanctuary v2 chỉ lưu trạng thái cosmetic.
- `petClub/catalog.ts`: 38 bé — common [0–180], rare [240–900], secret 1080 + i·240 (tối đa 6600 phút); `storage.ts` có `syncRetentionUnlocks`, bé khởi đầu cố định, pet cũ giữ nhãn `legacy`.
- Hook `useWordBreakRetentionTotal` (khách: 0, không gọi mạng; đã đăng nhập: poll 60s khi tab hiển thị).
- Worker/server/client/wrangler: gỡ plan `petclub-*`, `resolvePetPass`, `petPass` trong `/api/auth/me`; webhook bỏ qua sản phẩm đã gỡ (`unknownProduct`), không revoke Pro.
- Admin: gỡ cột/nút Blind Box ticket, cờ & editor khung giờ vàng; duyệt VietQR không còn cấp vật phẩm game.
- Polar (MCP): archive Pet Club 180d/365d + Daily Limit $1; mô tả Monthly/Lifetime rút còn 4 gạch đầu dòng 6–8 từ, có "cancel anytime"/"One-time payment"; giữ Word Break Lifetime ($29.99).
- CI fix `530486c`: `export GOOGLE_APPLICATION_CREDENTIALS` ngay trong step ghi SA JSON.

## Kiểm chứng & Bài học

- Production: `/` 200 (`lang="en"`), `/word-break/labubu` 200, `/pet-club/` 200; chunk `PetClubView-Do3GhiMe.js` + `WordBreakGame-vJkIHCXZ.js` live chứa copy mới, 0 chuỗi "blind box"/"VIP Care Pass"; `/api/auth/me` chưa đăng nhập = 401; Polar status chỉ còn monthly/yearly/pack-3/student/lifetime/daily-limit/wordbreak-lifetime.
- Run i18n dispatch lại sau fix: success. Không tạo dữ liệu test nào trên D1.
- Bài học: (1) working tree trộn việc → stage chọn lọc bằng `update-index --cacheinfo` + kiểm chứng snapshot index, không đụng working tree; (2) biến ghi qua `$GITHUB_ENV` không có hiệu lực trong cùng step; (3) gỡ một sản phẩm trả phí phải xử lý luôn webhook của sản phẩm đã archive.
