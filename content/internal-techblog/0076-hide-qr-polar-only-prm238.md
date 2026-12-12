# Tạm ẩn thanh toán QR/VietQR, chỉ giữ Polar — cờ QR_PAYMENT_ENABLED [PRM-238]

## Vấn đề

Admin yêu cầu tạm ẩn mọi UI và luồng thanh toán QR/VietQR, chỉ giữ Polar. Code QR phải còn nguyên để bật lại sau. Copy FAQ, blog và thông cáo không được nhắc QR nữa. CLS = 0, không để lại khoảng trống ở chỗ QR cũ.

## Điều tra & Terminal Log

- Quét `vietqr|qr code|mã qr|chuyển khoản|bank transfer|QR`:
  - `CheckoutView.tsx` 47 chỗ, `ProUpgradeView.tsx` 23, `vietQR.ts` 10;
  - phần còn lại là tracking/admin (`monetizationTracking`, `AdminZoneView`, funnel) — giữ nguyên vì phục vụ dữ liệu lịch sử.
- `CheckoutView` khởi tạo `useState<'qr'|'polar'>('qr')`; nhánh mã promo bao phủ 100% lại nằm trong khung QR. Ẩn QR thì luồng promo 100% mất đường vào, nên phải dời sang khung Polar.
- `ProUpgradeView`: selector 2 kênh + form mã tham chiếu; FAQ "VietQR vs Polar"; thông báo lỗi Polar gợi ý "dùng QR ở trên".
- Nội dung: blog Polar (VI+EN) dòng 114/134; thông cáo English-first trong `adminStore.ts:183` ("VietQR payment continue exactly as before").
- Giữ nguyên, vì không nói về thanh toán của PinNote:
  - blog App Store (QR là ví dụ vi phạm Guideline 3.1.1);
  - template HCMC trong `seoContent` ("MoMo / local QR transfer").
- `audit-locale` báo 1 vi phạm có sẵn từ trước ở `vietQR.ts:67`: dấu `<= 50` trong doc comment bị hiểu là JSX. Đổi thành `≤`, còn 0 vi phạm.

## Giải pháp & Kiến trúc

- `src/lib/vietQR.ts`: `export const QR_PAYMENT_ENABLED = false` kèm comment hướng dẫn bật lại.
- `/checkout`:
  - mặc định Polar; dải tab thay bằng một dòng Polar `h-[48px]`, bằng chiều cao dải tab cũ;
  - ẩn "Quy đổi VietQR";
  - thêm nhánh `totalUsd <= 0` vào khung Polar (form mở khoá bằng promo dùng lại `handleSubmitQrActivation`);
  - copy "Polar chưa live" và lưu ý promo có biến thể không QR.
- `/pricing`:
  - selector + form QR nằm sau cờ;
  - FAQ đổi thành "Thanh toán bằng cách nào" (Polar, webhook kích hoạt tức thì, mở khoá mini app shday.app);
  - sửa FAQ Học sinh, dòng bảo mật, ghi chú kích hoạt.
- Copy: blog Polar VI+EN, thông cáo, toast promo một phần trong `App.tsx`.
- `adminStore.ts` commit chọn lọc; diff GSC dở dang của người dùng: PRESERVED.

## Kiểm chứng & Bài học

- `tsc` OK, `vite build` OK, `audit-locale` 0 vi phạm (4 file), `arch:check` OK.
- Playwright `/checkout?plan=yearly` & `/pricing` (mở panel kích hoạt) ở 390/780/1280:
  - 0 chữ VietQR / "QR /" / Bank Transfer / Chuyển khoản, 0 ảnh QR;
  - overflow-x 0, CLS ≤ 0.001.
- Bài học: khi ẩn một kênh thanh toán phải dò mọi luồng con đang trú trong kênh đó (ở đây là promo 100%). Nếu không, ẩn UI cũng là cắt luôn một tính năng còn sống.
