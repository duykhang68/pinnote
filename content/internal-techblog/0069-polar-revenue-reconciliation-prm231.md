# Nhật kí lập trình #0069 — Trang Doanh thu Polar & Đối soát D1 trong Admin Zone (PRM-231)

## Vấn đề

Admin cần một chỗ duy nhất trong Admin Zone để trả lời câu hỏi tiền: kỳ này thu bao nhiêu (gộp/thuần), đơn nào thuộc gói nào, và **sổ D1 có khớp với Polar hay không**. Trước đó dữ liệu chỉ nằm rải rác: dashboard metrics của Polar (không truy cập được từ Admin Zone, không đối chiếu được với D1), `polar_payments` trong D1 (chỉ là sổ webhook, không biết Polar thực tế ghi nhận gì), và bảng duyệt VietQR ở tab Người dùng & Gói (khác luồng).

Yêu cầu rõ ràng: **connect dữ liệu thật, không fallback**. Nếu thiếu token Polar hoặc API lỗi thì trang phải nói đúng mã lỗi, tuyệt đối không hiện số ước lượng hay dữ liệu mẫu.

## Điều tra & Terminal Log

1. Đọc `architecture.md` (nguồn sự thật kiến trúc) → xác nhận Admin Zone chia 4 pillar, tab con nằm trong `ApiSubView` của `src/components/AdminZoneView.tsx`, và endpoint admin mẫu là `GET /api/admin/monetization-funnel` (Admin SSO Bearer, 401/403).
2. Đọc Polar API docs để lấy đúng shape thật:
   - `GET /v1/metrics` → `periods[]` + `totals` (orders, revenue, net_revenue, checkouts, succeeded_checkouts, MRR, active/canceled subscriptions…), tiền tính bằng **cents**.
   - `GET /v1/orders` → `items[]` với `total_amount`/`net_amount`/`tax_amount`/`refunded_amount`, `status`, `checkout_id`, `customer.email`, `product`, `billing_reason`; phân trang `pagination.total_count` + `max_page`.
   - Scope cần: `orders:read` + `metrics:read`.
3. Kiểm tra Worker hiện có: `Env` đã có `POLAR_ACCESS_TOKEN`, `POLAR_API_BASE_URL`, `POLAR_ENV`; `polarPlanFromProductId(env, productId)` map product id → plan id; `requireAdmin()` trả 401/403; `json()` / `err()` là helper chuẩn.
4. Xác nhận schema sổ D1: `polar_payments` (`status` ∈ pending/paid/failed/revoked/refunded, `granted`, `expires_at`, `revoked_at`, `order_id`, `checkout_id`) — đủ khoá để ghép với đơn Polar.
5. Đối chiếu pattern UI: `AdminMonetizationFunnelTab.tsx` (fetch Bearer qua `getFirebaseIdToken()`, brand kit 0px radius, emerald `#137333`, đỏ `#EA4335` chỉ cho lỗi thật).

Quyết định kiến trúc: **hai nguồn thật, mỗi nguồn mang trạng thái riêng**. Polar API là sự thật về doanh thu; D1 `polar_payments` là sự thật về quyền đã cấp. Không nguồn nào thay thế nguồn kia, và không có đường nào sinh số giả.

## Giải pháp & Kiến trúc

### Worker — `GET /api/admin/polar/revenue`

- `requireAdmin()` trước tiên: chưa đăng nhập 401, không phải admin 403.
- Thiếu `POLAR_ACCESS_TOKEN` → `503 POLAR_NOT_CONFIGURED` (không trả rỗng, không trả 0).
- Tham số `from`, `to`, `interval=day|week|month`; mặc định 30 ngày GMT+7; chặn cửa sổ > 92 ngày (`RANGE_TOO_LARGE`) và `from > to` (`INVALID_RANGE`).
- Tự resolve `organization_id` (`/v1/organizations/?limit=1`) và cache theo isolate — token không rời module.
- Gọi song song `/v1/metrics/` và `/v1/orders/` (≤ 10 trang × 100 đơn, có cờ `truncated`); lỗi từng nguồn được mã hoá: `TOKEN_INVALID`, `SCOPE_MISSING`, `RATE_LIMITED`, `NETWORK`…
- Đọc D1 `polar_payments` trong cùng cửa sổ (giới hạn 5.000 dòng), lỗi query trả `ledgerError` chứ không làm sập trang.
- Đối soát từng cặp: ghép `order_id` trước, fallback `checkout_id`; sinh issue code:
  `MISSING_IN_LEDGER`, `MISSING_IN_POLAR`, `STATUS_MISMATCH`, `GRANT_MISSING`, `REFUND_NOT_APPLIED`, `VOID_STILL_GRANTED`, `PAID_WITHOUT_POLAR_ORDER`, `AMOUNT_MISMATCH` (so `amount_usd × 100` với `total_amount`), `ABANDONED_CHECKOUT`.
- Trả về: `window`, `polar.metrics{totals,periods}`, `polar.orders{totalCount,truncated}`, `orders[]`, `orderSum`, `ledger[]`, `ledgerBreakdown`, `productBreakdown`, `reconciliation.summary` (matched/clean/diverged + severity + issueCounts) và `reconciliation.rows`.

### UI — `AdminRevenuePolarTab.tsx` (`/admin/revenue`)

- 3 tab: **Tổng quan** (KPI metrics Polar + tổng từ danh sách đơn + doanh thu theo gói + sổ D1 theo gói/trạng thái), **Đối soát** (summary, chip issue code, bảng order⇄ledger có lọc email/order/checkout/gói/trạng thái và “chỉ dòng lệch”), **Giao dịch** (bảng đơn Polar đầy đủ cột để đối chiếu ID/thời gian/trạng thái/số tiền).
- Lọc ngày (giới hạn `max=today` GMT+7), interval, tải lại; xuất CSV cho cả bảng đối soát và bảng giao dịch (UTF-8 BOM để Excel mở đúng tiếng Việt).
- Khi metrics lỗi: dải amber ghi đúng mã lỗi (“nguồn dữ liệu này hiện không khả dụng — không hiển thị số ước lượng”). Khi order list lỗi: bảng giao dịch in mã lỗi thay vì rỗng.
- Brand kit: 0px radius, không shadow, `min-h-[36px]/[44px]` cho touch target, số dùng JetBrains Mono, emerald cho số dương, đỏ chỉ cho refund/lỗi thật.
- Mọi chuỗi đi qua `pick({vi,en})`; Admin Zone mặc định `vi`.

### Wiring Admin Zone

`ApiSubView` thêm `revenue`; deep-link `revenue` / `api/revenue` / `polar-revenue`; `subLabels` cho breadcrumb; nút nav cạnh “Phễu Monetization”; thêm mục vào `adminDestinations` để tìm kiếm ra trang.

## Kiểm chứng & Bài học

- `node scripts/audit-locale.mjs src/components/admin/AdminRevenuePolarTab.tsx src/components/AdminZoneView.tsx` → **0 vi phạm** (bản đầu bị 2 lỗi JSX text “Polar status”/“D1 status”, đã bọc thành biểu thức).
- `npx tsc --noEmit` → xanh; `npm run build` → xanh (AdminZoneView 389 kB / 84 kB gzip).
- `npm run arch:sync` → `architecture.md` + `worker/architecture.generated.ts` ghi nhận `/admin/revenue` và `GET /api/admin/polar/revenue`.
- Không có migration mới: chỉ **đọc** `D1 pinnotedb · polar_payments`, không ghi.
- Rebase lên `origin/main` mới (PRM-230) bằng `rebase.autoStash` để giữ nguyên phần WIP chưa commit của admin (GSC email + wordbreak-lifetime), không stash tay, không reset.

Bài học: “đối soát” không phải là một con số — nó là **tập hợp các cặp khoá**. Ghép theo `order_id` rồi mới tới `checkout_id` là điều kiện để không báo sai `MISSING_IN_POLAR` cho các đơn cũ chỉ lưu checkout. Và điều quan trọng nhất: khi một nguồn chết, hiển thị mã lỗi thật luôn trung thực hơn một con số 0 trông rất giống dữ liệu thật.
