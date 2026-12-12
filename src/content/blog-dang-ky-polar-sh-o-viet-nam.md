# Đăng Ký Polar.sh Từ Việt Nam: Quy Trình Từng Bước Để Bán Cho Khách Quốc Tế

Nếu bạn đang vận hành một sản phẩm số và muốn thu tiền từ khách nước ngoài bằng thẻ quốc tế, Polar.sh là một trong những lựa chọn thực tế nhất cho người bán ở Việt Nam. Lý do cốt lõi: **Việt Nam nằm trong danh sách quốc gia được Polar payout** qua Stripe Connect Express, và Polar đóng vai trò *Merchant of Record* — tức Polar đứng tên thu tiền, tự xử lý thuế bán hàng (VAT/GST/thuế Mỹ) ở mọi quốc gia bạn bán tới, thay vì bạn tự lo.

Bài này đi từng bước từ lúc tạo tài khoản tới khi sản phẩm sẵn sàng nhận tiền, kèm minh họa màn hình dạng khung ASCII để bạn đối chiếu khi làm theo. Phần cuối là checklist nối Polar vào PinNote để đọc và làm lại sau.

## Điều kiện tiên quyết: đọc kỹ 3 dòng này trước khi bắt đầu

1. **Bạn không cần tài khoản Stripe Payments.** Polar dùng Stripe Connect Express *chỉ để chuyển tiền về cho bạn* — khách hàng trả tiền cho Polar (Hoa Kỳ), không phải cho tài khoản Stripe của bạn. Quốc gia "mở theo lời mời" của Stripe Payments không chặn đường này.
2. **Phải có payout account trước khi nhận tiền.** Polar sẽ không thu tiền từ khách nếu không có nơi trả về cho bạn. Đây là mục bắt buộc trong checklist xét duyệt tổ chức (review checklist).
3. **Tài khoản ngân hàng phải cùng quốc gia với tài khoản payout và đúng đồng nội tệ.** Với tài khoản cá nhân ở Việt Nam: ngân hàng Việt Nam, tài khoản VND. Tài khoản đa tiền tệ kiểu Wise/Payoneer thường bị từ chối khi onboarding Stripe không chấp nhận — dùng ngân hàng nội địa cho chắc.

## Bước 1 — Tạo tài khoản Polar và Organization

1. Mở [polar.sh](https://polar.sh) và bấm **Sign up / Get started** (đăng ký bằng GitHub, Google hoặc email).
2. Tạo **Organization** đầu tiên — đặt tên tổ chức/slug gọn, ví dụ `pinnote`. Organization là "cửa hàng" chứa sản phẩm, đơn hàng và số dư của bạn.
3. Xác nhận email nếu hệ thống yêu cầu. Email này cũng là địa chỉ hỗ trợ khách hàng về sau (support email phải được verify trong checklist xét duyệt).

Minh họa màn hình sau khi đăng nhập:

```text
┌────────────────────────────────────────────────────────┐
│ polar.sh / <organization> của bạn                      │
├──────────────┬─────────────────────────────────────────┤
│ Dashboard    │  Xin chào 👋 — chưa có sản phẩm nào     │
│ Products     │  [ Create your first product → ]        │
│ Orders       │                                         │
│ Customers    │  Số dư khả dụng: $0.00                  │
│ Finance      │  Payout account: ✗ chưa kết nối         │
│ Settings     │                                         │
└──────────────┴─────────────────────────────────────────┘
```

## Bước 2 — Kết nối Payout Account (quan trọng nhất)

1. Vào **Finance → Account**.
2. Bấm **Create payout account**.
3. Chọn quốc gia: tài khoản cá nhân chọn **Việt Nam** (nơi cư trú); nếu là doanh nghiệp, chọn quốc gia đăng ký thuế của doanh nghiệp.
4. Hoàn tất onboarding trên **Stripe Connect Express**: thông tin định danh cá nhân (giấy tờ tùy thân theo yêu cầu), địa chỉ, và tài khoản ngân hàng Việt Nam bằng VND.
5. Khi Stripe xác nhận, payout account ở trạng thái sẵn sàng nhận tiền. Người hoàn tất onboarding trở thành chủ sở hữu payout account này.

```text
Finance → Account
┌──────────────────────────────────────────────────────┐
│ Payout accounts                                      │
│  [ + Create payout account ]                         │
│                                                      │
│  Country: Vietnam (individual)                       │
│  Bank: •••• 1234 (VND)                               │
│  Status: ● Ready                                     │
│  [ Open in Stripe ]  [ Make Active ]                 │
└──────────────────────────────────────────────────────┘
```

> Mẹo thực tế: chuẩn bị trước CCCD/hộ chiếu còn hạn, số điện thoại nhận OTP của ngân hàng, và số tài khoản VND chính chủ đứng tên trùng với thông tin định danh. Sai lệch tên giữa giấy tờ và tài khoản ngân hàng là lý do onboarding bị treo thường gặp nhất.

## Bước 3 — Hoàn tất Review Checklist

Polar xét duyệt tổ chức trước khi cho phép nhận tiền ổn định. Checklist điển hình gồm: payout account đã kết nối (Bước 2), **support email đã verify**, và thông tin tổ chức/sản phẩm rõ ràng để đội ngũ review hiểu bạn bán gì. Payout được yêu cầu trong lúc đang review sẽ ở trạng thái *Held for review* và tự động được trả sau khi duyệt xong.

## Bước 4 — Tạo Product và Price đầu tiên

1. Vào **Products → Create product**: tên, mô tả, đặt giá theo USD là đơn giản nhất cho khách quốc tế.
2. Chọn loại giá: **one-time** (mua một lần) hoặc **subscription** (định kỳ theo tháng/năm).
3. Tạo tối đa các gói bạn bán — ví dụ với PinNote: Pro Monthly, Pro Yearly, Student, Lifetime — mỗi gói là một Product (hoặc một Price) riêng, lấy **Product ID** để cấu hình ở Bước 6.

```text
Products → pinnote-yearly
┌──────────────────────────────────────────────────────┐
│ Yearly — $48/yr                                      │
│  ✓ Subscription · USD                                │
│  Product ID: prod_xxxxxxxxxxxx                       │
│  [ Checkout link ] [ API ]                           │
└──────────────────────────────────────────────────────┘
```

Lưu ý: khách có thể mua từ hầu như mọi quốc gia (trừ nước bị Mỹ cấm vận), và Polar chịu trách nhiệm thuế bán hàng ở nước của khách — bạn không cần tự đăng ký VAT từng thị trường.

## Bước 5 — Hiểu dòng tiền: từ thanh toán tới tài khoản ngân hàng

Dòng tiền chạy như sau: khách trả tiền cho Polar → sau thuế và phí của Polar, số tiền hiện trong **Finance → Payouts** dưới dạng Available Balance → bạn bấm **Withdraw** thủ công → Polar chuyển vào payout account Stripe Connect Express → Stripe trả về ngân hàng của bạn, thường mất **4–7 ngày làm việc**.

```text
Khách (thẻ quốc tế)
   │
   ▼
Polar (Merchant of Record) ── trừ thuế + phí Polar
   │
   ▼
Số dư Polar ──[ bạn bấm Withdraw, tối đa 1 lần/24h ]──► Stripe Connect Express
                                                        │
                                                        ▼
                                                  Ngân hàng VND của bạn
```

Các mốc cần nhớ:

| Mục | Giá trị điển hình |
|---|---|
| Chậm thanh toán về số dư (settlement delay) | 7 ngày cho tổ chức tạo từ 12/05/2026 |
| Số dư rút tối thiểu | $10 USD (tùy loại tiền tệ) |
| Phí payout Stripe | 0.25% + $0.25/lần rút |
| Phí tài khoản payout chủ động | $2 nếu 30 ngày trước đó chưa payout lần nào |
| Thời gian tiền về ngân hàng | 4–7 ngày làm việc sau khi bấm Withdraw |

Rút tiền nên gom thành các khoản lớn hơn thay vì rút lẻ: mỗi lần rút đều có phí cố định.

## Bước 6 — Lấy API Key, Webhook và nối vào ứng dụng

Khi sản phẩm đã sẵn sàng, bước kỹ thuật để ứng dụng nhận tiền tự động:

1. Trong **Settings → Developers**, tạo **API Access Token** (bắt đầu bằng `polar_oat_…`). Phân biệt môi trường Sandbox và Production ngay từ đầu — test bằng sandbox trước, thật sau.
2. Tạo **Webhook endpoint** trỏ về máy chủ của bạn (ví dụ `https://tenmiencuaban.com/api/v1/payments/polar/webhook`) và đăng ký các sự kiện thanh toán thành công (`order.paid`, sự kiện checkout thành công). Lưu **webhook secret** (`polar_whs_…`) — đây là khóa để máy chủ kiểm chứng chữ ký `webhook-id` / `webhook-timestamp` / `webhook-signature` trước khi cấp quyền.
3. Đặt các biến môi trường cho ứng dụng (ví dụ với PinNote): `POLAR_ENV`, `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `APP_BASE_URL` và từng `POLAR_PRODUCT_*` theo gói. Khi Product ID còn trống, giao diện thanh toán sẽ hiện trạng thái “chưa cấu hình” cho đúng gói đó và gợi ý chọn gói khác — các gói đã cấu hình vẫn thanh toán bình thường.

## Bước 7 — Test đầu-cuối rồi mới Go Live

1. Ở môi trường **Sandbox**, tạo một checkout thử bằng thẻ test của Polar và kiểm tra: webhook được gọi tới máy chủ của bạn, ứng dụng cấp quyền đúng gói đã mua, và gửi trùng webhook không làm cấp quyền hai lần (tính idempotent).
2. Kiểm tra trang thành công sau thanh toán (`success_url`) hiển thị đúng và người dùng được đưa về ứng dụng.
3. Chuyển sang **Production**: đổi token + Product ID thật, tạo lại webhook endpoint production, rồi mua thử một gói giá trị nhỏ nhất bằng thẻ thật để soát số dư, phí và thời gian về ngân hàng.

## Checklist tổng kết để làm lại sau

- [ ] Tạo tài khoản Polar + Organization, verify email
- [ ] Finance → Account → tạo payout account: Việt Nam (cá nhân), ngân hàng VND chính chủ
- [ ] Hoàn tất review checklist (support email, payout account, thông tin sản phẩm)
- [ ] Tạo đủ Product cho từng gói giá (USD), lưu Product ID
- [ ] Sandbox: API token + webhook endpoint + secret → test checkout & webhook idempotent
- [ ] Production: đổi token/Product ID thật, đặt env cho ứng dụng, mua thử gói nhỏ nhất
- [ ] Theo dõi Finance → Payouts: settlement 7 ngày, rút từ $10, tiền về ngân hàng 4–7 ngày làm việc

Làm xong các bước trên, bạn có một kênh thu tiền thẻ quốc tế hợp lệ ngay tại Việt Nam mà không cần pháp nhân nước ngoài hay tài khoản Stripe Payments — và ứng dụng của bạn tự kích hoạt gói cho khách ngay khi Polar xác nhận thanh toán.

[Về trang tổng quan thanh toán của PinNote — chọn gói và thanh toán qua Polar](/pricing) · [Đọc hướng dẫn song ngữ Việt–English của PinNote](/user-guide/paid) · [Quay lại danh sách bài Tech Blog](/blog)
