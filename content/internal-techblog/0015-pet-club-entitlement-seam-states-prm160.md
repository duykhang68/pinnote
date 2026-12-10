# Nhật kí lập trình: siết trạng thái entitlement Pet Club qua seam storage.ts [PRM-160]

## Vấn đề

PRM-154 đã nối Pet Club với Polar thật qua seam `storage.ts`, nhưng bề mặt thẻ pass chưa có trạng thái `loading` rõ ràng: người đã mua pass có thể thấy CTA mua lặp lại trong vài giây đầu trước khi `/api/auth/me` hydrate xong, và poll hậu checkout hết lượt thì im lặng bỏ cuộc.

## Điều tra & Terminal Log

Audit seam hiện tại bằng code đã chạy:

```
grep PET_CLUB_PILOT_OPEN src/ worker/   -> 0 active (chỉ còn trong docs lịch sử)
resolvePetPass (worker)                 -> D1 polar_payments, lộ qua entitlement.petPass
App.tsx serverEntitlement               <- roleHydration /api/auth/me
PetClubView passActive                  <- isPetPassActive(petPass)
```

`engine.ts` không hề bị chạm; gate duy nhất nằm ở `openBlindBox` (Free 1 lượt cửa sổ vàng/ngày, pity không gate).

## Giải pháp & Kiến trúc

Thêm resolver thuần `resolvePetClubEntitlementStatus` trong `storage.ts` với thứ tự xác định: `entitled > loading > error > unauthenticated > unconfigured > locked`, kèm alias `hasPetClubEntitlement`. `PetClubView` nhận thêm `entitlementLoading` từ App (`roleHydration` chưa `ready` và chưa có cache) để thẻ pass hiện placeholder cố định `min-h-[40px]` thay vì CTA nhấp nháy; nút “Làm mới quyền truy cập” cho người đã đăng nhập chưa có pass; poll hậu checkout (`?status=success`, 10 lần × 2s) hết lượt thì báo một lần và chỉ tới nút làm mới. Mô hình Free mỗi ngày giữ nguyên như đã chốt — không khóa toàn bộ chuồng nuôi với người dùng free, toàn bộ save `pinnote_pet_club_v1` được giữ nguyên ở mọi trạng thái.

## Kiểm chứng & Bài học

```
npx tsx (seam test 7 trạng thái + pass hết hạn) -> SEAM_TEST_PASS
npx tsc --noEmit                                -> EXIT:0
npm run build:cloudflare                        -> OK
audit-locale                                    -> 0 violations
git diff FocusCanvas.tsx / engine.ts            -> rỗng (untouched)
gh run list                                     -> Deploy 48669763774 success
```

Bài học: khi entitlement đến từ server hydration bất đồng bộ, trạng thái `loading` phải là một trạng thái tường minh có khung cố định — nếu không, UI sẽ nháy qua trạng thái sai (mua lại khi đã có pass) dù dữ liệu cuối cùng đúng.

