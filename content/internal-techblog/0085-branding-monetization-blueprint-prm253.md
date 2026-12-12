# Nhật kí lập trình: Đưa money.md lên /branding-identity thành “Bản thiết kế Kiếm tiền” (PRM-253)

## Vấn đề

Admin yêu cầu lấy nội dung `money.md` đưa lên `https://shday.app/branding-identity` thành một section con. Agent tự đặt tên, trình bày đẹp và khoa học, có ASCII wireframe và infographic khi cần.

Có hai ràng buộc ngầm cần cân nhắc trước khi code:

1. **`/branding-identity` là trang công khai.** `money.md` là tài liệu nội bộ (PRM-252, dựng lại từ code). File này có tên biến môi trường Polar, tên bảng D1, route admin, cơ chế chống xử lý trùng của webhook, mã lỗi đối soát và mục “rủi ro còn mở”. Đưa nguyên văn lên trang công khai là tự vẽ bản đồ hạ tầng cho người ngoài.
2. **Số liệu không được lệch.** Nếu gõ cứng giá vào JSX, lần đổi giá sau trang branding sẽ nói sai.

## Điều tra & Terminal Log

```bash
git worktree add -b feat/branding-monetization-blueprint /tmp/pinnote-wt-branding-money origin/main
grep -nE "<section|SectionPanel|pick\(" src/components/BrandIdentityView.tsx
# 26:  import { SectionPanel } from './layout/SiteLayout';
# 147: const pick = (vi: string, en: string) => (locale === 'vi' ? vi : en);
# 955: <SectionPanel eyebrow={pick('KIẾN TRÚC BỐ CỤC · /layout-architecture', …)}
```

Trang đã có khuôn section con: `SectionPanel` với `eyebrow`, `title`, `id`. Section mới đi theo đúng khuôn này. Dữ liệu sống lấy từ hai nguồn:

- `src/lib/pricingCatalog.ts`: `PRICING_TIERS` gồm 6 gói, có `amountUsd`, `category` và tên song ngữ.
- `src/lib/retention.ts`: `FALLBACK_RETENTION_TIERS` gồm 4 mức đổi quà, có tiêu đề và mô tả VI/EN.

Kiểm tra thẳng hàng cho ASCII bắt được lỗi. Khung wireframe quảng cáo rộng 40 ký tự nhưng có 3 dòng dài 41, nên viền phải bị lệch:

```text
41 '| PN | Quick | + | VI/EN | cloud | FREE |'
41 '| Ghi chú | Trò chơi | Tập trung | Pro  |'
→ sửa xong: {40}
```

Script render thử lần đầu lỗi `ERR_MODULE_NOT_FOUND` vì chạy từ thư mục scratchpad, nơi không tìm thấy `vite`. Chạy lại ngay trong worktree (file tạm, xóa sau khi chạy) thì render được.

## Giải pháp & Kiến trúc

Thêm component mới `src/components/MonetizationBlueprintSection.tsx`, gắn vào `BrandIdentityView` ngay sau mục “Kiến trúc Bố cục”, với anchor `#monetization-blueprint`. Nút “Xem bảng giá” đi qua prop mới `onOpenPricing`, được nối thành `navigateToTab('pro')` trong `App.tsx`.

Section có một dải KPI và 8 khối:

| Khối | Dạng | Nguồn dữ liệu |
|---|---|---|
| KPI | 4 ô số mono | tính từ `PRICING_TIERS` |
| 01 Thang giá trị | thanh ngang chi phí 12 tháng đầu | `PRICING_TIERS` (gói tháng ×12) |
| 02 Ranh giới Free/Pro | bảng ✓ / — | khớp `COMPARISON_ROWS` |
| 03 Luồng thanh toán | ASCII `<pre>` | money.md (rút gọn) |
| 04 Server xét quyền Pro | 4 bậc có viền màu | `resolveEntitlement` |
| 05 Chơi để đổi quà | thẻ + thanh thời gian | `FALLBACK_RETENTION_TIERS` |
| 06 Phễu chuyển đổi | phễu 4 bậc, bậc server màu emerald | `MONETIZATION_EVENTS` |
| 07 Quảng cáo | wireframe ASCII điện thoại + 3 luật | `adEntitlement.ts` |
| 08 Nguyên tắc | lưới 5 ô | money.md mục 9 |

Ba quyết định chính:

- **Lọc công khai:** không đưa lên trang tên biến môi trường, bảng D1, route admin, mã đối soát hay rủi ro nội bộ. Những thứ đó chỉ ở `money.md`.
- **Số liệu sống:** % tiết kiệm của gói năm, giá học thuật và điểm hoà vốn Lifetime đều tính từ catalog.
- **Chuẩn giao diện:** góc 0px, viền 1px, mọi hàng có chiều cao cố định (CLS = 0), chuỗi đi qua `pick(vi, en)`. Phễu ghi rõ “độ rộng chỉ minh hoạ thứ tự”, để không bị hiểu là số liệu doanh thu thật.

## Kiểm chứng & Bài học

```text
TSC=0
[audit-locale] 61 file(s), 0 hard-coded JSX sentence(s)
ARCH=0 · BUILD=0 (✓ built in 555ms)
[vi] id=true rows=23 pre=2 vi-diacritics=622
[en] id=true rows=23 pre=2 vi-diacritics=0      ← không hiện chồng ngôn ngữ
KPI: 6 gói · tiết kiệm 20% · $18 · hoà vốn 20 tháng (2.1 năm so với gói năm)
LADDER: $0 · Flash $1 · Học thuật $18 · Năm $48 · Tháng $60 · Pack-3 $60 · Trọn đời $99
```

Bài học:

- Biến tài liệu nội bộ thành trang công khai thì phải có **một lượt lọc riêng**, không copy nguyên văn.
- Mọi con số trên trang marketing nên **suy ra từ nguồn dữ liệu chạy thật**: lần đổi giá sau, trang branding tự đúng.
- Với ASCII art, nên chạy một script kiểm tra độ rộng từng dòng. Mắt người khó thấy lệch 1 ký tự, còn mono font thì lộ ngay.
