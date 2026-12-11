# Nhật kí lập trình: Làm sạch mô tả gói PinNote Pro — hook, bullets và note PDF tách riêng [PRM-179]

## Vấn đề

Toàn bộ mô tả 6 gói PinNote Pro (Monthly, Yearly, 3-Devices/Profiles, Student/Educator, Lifetime License, Daily Limit) đọc như tường chữ nén: quyền lợi bị ép vào chuỗi `Focus Mode · 6 themes · AES-256`, gói compact (Student/3-Devices/Daily Limit) không có bullets nào, chưa gói nào có câu hook 1 dòng, và note Free/A4 PDF bị chôn dưới chân bảng so sánh. Nghiêm trọng hơn, ghi chú 3-Devices và FAQ chứa caveat triển khai nội bộ lộ ra khách hàng: "device count is not technically enforced in the current build" / "The current build does not technically block device count".

## Điều tra & Terminal Log

Audit read-only toàn bộ bề mặt plan:

- `src/lib/pricingCatalog.ts` — `PRICING_TIERS` chỉ có `name/price/period/billingNote/tag`; không có field mô tả/hook/bullets.
- Bullets từng gói chỉ nằm cục bộ trong `tierBullets()` ở `ProUpgradeView.tsx:169-204`, viết dạng chuỗi nén `·`, và chỉ render khi `hero` — 3 thẻ compact không có bullets.
- `grep "current build|not technically|not enforced"` trong `ProUpgradeView.tsx` trúng đúng 2 chỗ: ghi chú bảng so sánh (dòng 745) và FAQ 3-Devices (dòng 805).
- `CheckoutView.tsx` — switcher chỉ hiện tên+giá; `unlockItems` dùng chung mọi gói; không có hook riêng theo gói.
- Không tồn tại `polar.config.*` trong repo; `worker/index.ts` chỉ map `POLAR_PLAN_AMOUNT`/tier/product ID. Mô tả sản phẩm Polar nằm trên dashboard Polar, ngoài repo — không sửa từ code.
- Mã PRM: `[PRM-164]` trong prompt mẫu đã bị dùng (mobile lazy-load `c786a57`), PRM-172 vừa dùng cho stale-chunk, Prompt_Archive đã có tới PRM-178 → chốt **PRM-179** qua Google Sheet.

## Giải pháp & Kiến trúc

- `pricingCatalog.ts` thành nguồn duy nhất của copy gói: thêm `hook` (1 dòng đọc ~1 giây), `bullets` (3 bullets quyền lợi gọn) và `pdfNote` (note Free/A4 PDF tách riêng) vào `PricingTier` cho cả 6 gói. `billingNote` được rút gọn phần thông tin chu kỳ thanh toán đã trùng với hook (Monthly bỏ "Cancel anytime" trùng lặp, Student bỏ "Academic email verification" vì đã nằm trong bullets).
- `ProUpgradeView.tsx`: xoá `tierBullets()` cục bộ; `renderTierCard` render hook đậm ngay dưới giá, rồi `billingNote`, rồi bullets **cho cả hero lẫn compact**; note PDF nằm trong khối `mt-auto` ngay trên nút CTA với đường kẻ phân tách `border-t` — quyền lợi Pro không bao giờ bị note chôn. Cả hai variant dùng chung `min-h-[252px]` để hàng thẻ đều nhau (CLS = 0), giữ `borderRadius: 0`, `boxShadow: none`, token màu cũ.
- Viết lại 3 ghi chú dưới bảng so sánh và FAQ 3-Devices theo góc nhìn khách hàng, bỏ hoàn toàn cụm "not technically enforced in the current build" ("...covers 3 profiles on your signed-in Google account... it follows you wherever you sign in"). Hàng Pomodoro đổi "Not in current build" → "— Not included".
- `CheckoutView.tsx`: khối "Unlocks immediately after payment" hiển thị thêm `tier.hook` từ cùng catalog — một nguồn copy cho cả Pricing lẫn Checkout.
- Cặp `pick({vi, en})` giữ nguyên cơ chế một ngôn ngữ tại mỗi thời điểm (mặc định EN): EN viết lại sạch US English, VI viết gọn tương ứng — không xoá VI để không phá cổng `audit-locale`.
- Không đụng logic tiền/webhook/entitlement trong `worker/`, không đụng `/focus` (diff chỉ gồm 3 file src + `coding.md`).

## Kiểm chứng & Bài học

- `node scripts/audit-locale.mjs` trên 3 file đã chạm: lượt đầu báo 2 vi phạm `VI-EN-PLAN` ("Toàn bộ quyền lợi Pro Yearly" — tên gói EN trong trường `vi`) → sửa thành "Toàn bộ quyền lợi Pro cả năm" → **0 vi phạm**.
- `npx tsc --noEmit` exit 0. `npm run build` xanh (`✓ built in 506ms`; hai warning chunk-size và `INEFFECTIVE_DYNAMIC_IMPORT` googleAuth là tồn đọng cũ, không liên quan).
- Kiểm chứng bundle: chunk `pricingCatalog-*.js` chứa hook mới "pay once, yours forever"; `grep "not technically enforced"` trên toàn bộ `dist/assets/*.js` = 0 kết quả.
- Push lần đầu bị từ chối non-fast-forward vì bot CI vừa commit `9e10389` (ghi changelog deploy PRM-172) → `git fetch` + `git rebase origin/main` sạch, push lại thành công `bf66408`.
- Bài học: copy gói nên có một nguồn duy nhất trong catalog để Pricing/Checkout không bao giờ lệch nhau; và mọi caveat kiểu "current build" đều là câu chuyện nội bộ — với khách hàng chỉ nên nói quyền lợi nhận được.
