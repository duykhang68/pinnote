# Nhật kí lập trình: PRM-154 — Nối thanh toán Polar thật cho `/pet-club` qua seam `storage.ts`

## Vấn đề

`/pet-club` lên live ở pilot PRM-152 với `PET_CLUB_PILOT_OPEN = true` mở toàn bộ chuồng nuôi, cố ý cắt SHcoin/thanh toán cũ và chừa một đường may duy nhất trong `storage.ts`. Task này thay đường may đó bằng entitlement thật từ hệ thống thanh toán dùng chung của dự án (Polar + D1 `polar_payments` + Google auth, nền vừa được PRM-153 xây vòng đời `expires_at`/`revoked_at`/`refunded`), đồng thời bổ sung gói Free để người chơi chưa trả tiền vẫn chơi được mỗi ngày — theo quyết định giá đã chốt bằng tâm lý học hành vi: **Free $0 · Nửa Năm $14 · Trọn Năm $24** (một lần, không tự gia hạn; neo bởi Pro Yearly $48).

## Điều tra & Terminal Log

- `grep PET_CLUB_PILOT_OPEN` toàn repo → chỉ còn dòng định nghĩa ở `storage.ts:46`, **không có logic gate nào** dùng nó sau pilot: điểm thay thế sạch, không phải gỡ dây rối.
- `worker/index.ts` grep `pet-club` → 0 kết quả: chưa từng có endpoint/product nào cho Pet Club. Hệ Polar dùng chung vận hành theo `PolarPlanId` union + `polarProductId()` + `POLAR_PLAN_TIER/AMOUNT`, webhook resolve plan theo metadata → pending row → product id, và `polarExpiresAt()` đã có sẵn cơ chế extend-from-existing cho monthly.
- Giá gốc ở bản nguồn stillhere là 750.000/1.500.000 SHcoin (tiền game, không quy đổi được) — giá USD mới được neo theo thang Pro hiện có ($5 tháng, $48 năm) chứ không theo SHcoin.
- Mở rộng `PolarPlanId` làm `tsc` báo lỗi ở dev-server mirror `server.ts` (`Record<PolarPlanId, PlanTier>`): xử lý bằng nới map sang `string` + cast tại hai điểm ghi record, đồng thời chặn `petclub-*` trong `polarGrantTierForSub` để pass Pet Club không bao giờ cấp tier Pro cho mirror.
- Cổng audit lần đầu báo 7 dòng ở `worker/index.ts`/`server.ts` — kiểm tra từng file src đã chạm thì **0 vi phạm**; 7 dòng còn lại nằm ngoài diff (chữ ký type/đếm dwell có từ trước), không thuộc batch này.

## Giải pháp & Kiến trúc

- **Backend (additive, dùng lại webhook nguyên vẹn):** thêm `'petclub-half-year'`/`'petclub-full-year'` vào union, tier `Pet Club · 180/365 days`, amount 14/24, env `POLAR_PRODUCT_PETCLUB_HALF_YEAR`/`_FULL_YEAR`, expiry +180/+365 ngày theo đúng cơ chế extend từ hạn cũ. `resolvePetPass()` truy vấn `polar_payments` (paid + granted + chưa hết hạn, khớp `google_sub` trước rồi email verified như `resolveEntitlement`), lộ qua `/api/auth/me` trong `entitlement.petPass`. `success_url` của checkout rẽ về `/pet-club?status=success` riêng cho plan petclub.
- **Seam `storage.ts` (file logic duy nhất của game bị chạm):** xóa `PET_CLUB_PILOT_OPEN`, thêm `isPetPassActive(pass, nowMs)` thuần và **một điểm gate duy nhất** trong `openBlindBox` ở window mode: Free xé tối đa `FREE_WINDOW_PULLS_PER_DAY = 1` lượt/ngày GMT+7, vượt lượt trả `PASS_REQUIRED`; hai mode pity (mảnh/streak) **không gate** để tiến trình Free tích lũy được tôn trọng. `engine.ts` giữ nguyên từng byte.
- **View:** `PetClubView` nhận `petPass`/`isSignedIn`/`onSignInGoogle`/`onRefreshPetPass` từ `App.tsx` (nguồn `serverEntitlement.petPass`), thẻ pass hiện giá + quy đổi ¢/ngày trong khung cố định (CLS=0), CTA đổi theo trạng thái: chưa đăng nhập → Google; chưa cấu hình Polar product → "Sắp mở bán" disabled; đã cấu hình → hosted checkout; đang active → badge ngày hết hạn. Quay về `?status=success` thì poll entitlement 2s×10 như CheckoutView của PRM-153.
- **Env-gated trung thực:** tiền thật chỉ chảy khi đặt 2 env product Pet Club (tạo product trên Polar dashboard rồi điền `wrangler.jsonc`). Chưa đặt thì CTA disabled — không giả lập giá sống.

## Kiểm chứng & Bài học

- Test `tsx` seam **16/16 PASS**: 7 case `isPetPassActive` (kể cả biên expiry đúng bằng now), Free xé lượt đầu ở khung dawn thành công sau khi đủ presence/care, lượt hai cùng ngày VN trả `PASS_REQUIRED`, active pass qua gate, pass hết hạn bị chặn, pity mode không gate, thú sở hữu bảo toàn nguyên vẹn qua mọi lần chặn.
- `npx tsc --noEmit` xanh; `node scripts/audit-locale.mjs` trên các file src đã chạm → **0 vi phạm**; `npm run build` + `npm run build:cloudflare` xanh (có `dist/_worker.js`).
- Push `6bacfe0` lên `main`, Actions run 48665123055. Bài học: mở rộng một union dùng chung (`PolarPlanId`) rẻ hơn nhiều so với làm hệ thanh toán riêng — toàn bộ webhook/idempotency/lifecycle của PRM-153 tái sử dụng nguyên vẹn cho sản phẩm mới, phần việc thật chỉ là 2 dòng env + 1 hàm resolve + 1 gate ở seam.
