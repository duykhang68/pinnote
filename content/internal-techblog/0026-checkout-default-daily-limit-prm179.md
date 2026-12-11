# Mặc định gói daily-limit tại /checkout + quyền lợi admin — nhật ký PRM-179

## Vấn đề

Người dùng yêu cầu ngắn gọn: "Bật mặc định https://shday.app/checkout?plan=daily-limit add quyền lợi cho admin (tamsudev.com@gmail.com)". Hai điểm mơ hồ cần làm rõ trước khi đụng code: (1) "mặc định" nghĩa là đặt daily-limit làm gói được chọn sẵn khi vào /checkout không kèm ?plan=, hay gia hạn cửa sổ flash; (2) "add quyền lợi cho admin" nghĩa là cấp entitlement mới trong D1, hay xác nhận quyền sẵn có. Đồng hồ thực tế rất gấp: cửa sổ flash $1 đóng lúc 23:59:59 ngày 11/12/2026 GMT+7, lúc bắt đầu phiên là 07:22 cùng ngày.

## Điều tra & Terminal Log

- `grep "daily-limit"` trong src/ — gói đã có mặt ở pricingCatalog, CheckoutView, promoCodes, Worker (`POLAR_PLAN_IDS` gồm daily-limit, `polarExpiresAt` trả cuối cửa sổ flash) và server.ts (gate 503 ngoài cửa sổ).
- Đọc `readPlanFromUrl()` trong CheckoutView.tsx — fallback cứng `'yearly'` khi thiếu/sai `?plan=`. Đây là điểm duy nhất cần đổi để "mặc định".
- Kiểm chứng production bằng GET thuần: `/checkout?plan=daily-limit` trả 200 sau redirect 308; `GET /api/v1/payments/polar/status` trả `daily-limit: true`, đủ product + checkout link, `missing: []` — URL đích đã mua được.
- Rà soát admin: `tamsudev.com@gmail.com` đã nằm cứng trong `DEFAULT_ADMIN_EMAILS` ở cả ba lớp — `src/lib/googleAuth.ts:47` (bắt buộc emailVerified), `worker/index.ts:87` kèm short-circuit `resolveEntitlement` trả `isPro: true, planTier: 'admin', expiresAt: null`, và `server.ts:91`. Client lại map admin thành planTier Lifetime (`adminStore`, App.tsx). Tức "add quyền lợi" thực chất đã xong từ trước; phần còn thiếu là hiển thị rõ trạng thái này ngay tại /checkout.
- Hỏi người dùng 2 câu quyết định và nhận lựa chọn khuyến nghị cả hai: mặc định khi còn flash; xác nhận quyền sẵn có.

## Giải pháp & Kiến trúc

Chỉ sửa một file nghiệp vụ — `src/components/CheckoutView.tsx` (+18/−2):

1. Thêm `getDefaultCheckoutPlan()`: cửa sổ flash đang `open` thì trả `'daily-limit'`, đã đóng thì `'yearly'`; `readPlanFromUrl()` dùng helper này thay fallback cứng. `?plan=` hợp lệ trên URL luôn thắng nên mọi link hiện có (`?plan=yearly`, `?plan=daily-limit`) không đổi hành vi. Sau 23:59:59 tối nay default tự về yearly và nút daily-limit tự khóa theo logic sẵn có — không cần sửa Worker, không gia hạn cửa sổ, không đổi ngày hết hạn Polar (vẫn suy ra từ `DAILY_LIMIT_WINDOW_END_ISO`).
2. Thêm dải trạng thái admin trong identity card khi `googleProfile.isAdmin`: icon ShieldCheck, emerald `#137333`, `border-radius: 0`, `box-shadow: none`, `min-h-[28px]` cố định, một ngôn ngữ tại một thời điểm qua `pick` (VI: "Tài khoản admin — quyền lợi Lifetime/admin đã kích hoạt, không cần thanh toán." / EN: "Admin account — Lifetime/admin entitlement is active; no payment needed."). Dải này không chặn luồng mua để admin vẫn tự kiểm tra được checkout Polar thật.
3. Không thêm allowlist, không ghi dòng D1 `polar_payments`, không deploy lại Worker — entitlement admin là tính toán trực tiếp theo allowlist tại thời điểm xác thực, nên thêm row D1 là thừa và dễ sai lệch nguồn sự thật.

Quy trình ghi chép đi kèm: `coding:update` thêm mục `prm-179-checkout-default-daily-limit` vào coding.md; append dòng PRM-179 vào Google Sheet Prompt_Archive (số lớn nhất trước đó là PRM-178). Lưu ý trung thực: một phiên làm việc song song cũng dùng nhãn PRM-179 cho task "plan copy polish" (commit 8655bb6) — push lần đầu bị remote từ chối, đã `fetch` + `rebase origin/main` sạch rồi push lại thành `e243b26`. Dòng Sheet PRM-179 và tracker có thể ghi nhận chéo giữa hai task; không sửa hồi tố theo nguyên tắc append-only.

## Kiểm chứng & Bài học

- `npx tsc --noEmit` xanh; `npm run build` xanh (chỉ cảnh báo chunk-size sẵn có); `node scripts/audit-locale.mjs src/components/CheckoutView.tsx` → 0 vi phạm.
- Bundle `CheckoutView-*.js` chứa cả hai chuỗi VI và EN của dải admin — bằng chứng bản build mới thật.
- `git diff --name-only` trước commit chỉ gồm `CheckoutView.tsx` và `coding.md`; `/focus` không bị đụng.
- Sau push: trang chủ 200, `/checkout?plan=daily-limit` 200 sau redirect, Polar status vẫn `daily-limit: true` trong cửa sổ flash.

Bài học: yêu cầu một dòng kiểu "bật mặc định + thêm quyền cho admin" thường chứa cả phần đã có sẵn trong code (allowlist ba lớp) lẫn phần tưởng đã chạy nhưng chưa mặc định (fallback yearly). Hỏi đúng hai câu quyết định trước khi code rẻ hơn nhiều so với việc ghi D1 thừa một entitlement admin vốn không bao giờ hết hạn. Thứ hai: khi nhiều phiên agent chạy song song trên cùng main, push-reject + rebase là chuyện thường — kiểm tra `git log origin/main..HEAD` và nội dung commit lạ trước khi tích hợp, tuyệt đối không force-push.
