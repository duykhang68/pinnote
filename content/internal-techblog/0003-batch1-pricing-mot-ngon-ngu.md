# Nhật kí lập trình #3: Batch 1 — Pricing một ngôn ngữ 100% và cổng CI chặn chuỗi chồng VI+EN

Phần lớn Pricing tưởng đã “dịch xong” từ các batch trước — và đúng là khung `pick({vi, en})` đã có mặt ở khắp nơi. Nhưng bật locale tiếng Việt lên nhìn kỹ vẫn thấy chữ Anh: tên gói trong bảng so sánh, badge khuyến mãi, một đoạn tiếng Anh chèn giữa câu tiếng Việt. Bài này ghi lại cách rà sạch từng loại sót đó và khóa lại bằng một cổng CI để chúng không quay lại.

## 1. Vấn đề — Problem

Yêu cầu của phiên: **mọi bề mặt người dùng chỉ hiển thị đúng một ngôn ngữ tại mỗi thời điểm** (mặc định tiếng Việt), cấm tuyệt đối chuỗi chồng VI+EN kiểu “Thanh toán thẻ quốc tế chưa được cấu hình / International card payments are not configured yet”, và Batch 1 phải xử lý trọn luồng Pricing/Checkout (`ProUpgradeView`, `/pricing`, `/checkout`).

Khảo sát lõi trước khi đụng vào: `loadInitialLocale()` trong `App.tsx` đã đúng chuẩn — mặc định `vi`, chỉ `?lang=vi|en` hoặc preference đã lưu mới thắng; shell cốt lõi (bottom tab bar, account menu, Duo Pane 2, sync badge) đã chuyển ngôn ngữ qua `pickLabel` và phải giữ nguyên. Vấn đề nằm ở lớp dữ liệu và vài ngóc ngách hiển thị của riêng Pricing — những chỗ audit cũ không nhìn tới.

## 2. Điều tra & Terminal Log — Investigation

### 2.1 Audit cũ xanh không có nghĩa sạch

Repo đã có sẵn `scripts/audit-locale.mjs` nhưng nó chỉ bắt **JSX text nhiều từ** nằm cứng giữa `>` và `<`. Chạy trên ba file Pricing/Checkout/LivePreview nó báo 0 vi phạm — kết quả này đúng theo định nghĩa hẹp của nó, nhưng bỏ sót nguyên một lớp: tiếng Anh năm trong **trường `vi`** của dữ liệu song ngữ (audit không đọc cấu trúc `vi:`/`en:`), thuộc tính chuỗi cứng, và đoạn tiếng Anh chèn giữa câu tiếng Việt. Bài học đầu tiên của phiên: một guard xanh chỉ có giá trị trong đúng phạm vi nó quét; muốn tuyên bố “sạch 100%” phải mở rộng phạm vi quét trước, rồi mới sửa theo kết quả.

### 2.2 Danh sách sót thật khi đọc trọn ba file và catalog

Đọc toàn bộ `ProUpgradeView.tsx` (1.228 dòng), `CheckoutView.tsx` (774 dòng), `PricingLivePreview.tsx`, `pricingCatalog.ts` và `promoCodes.ts`, nhóm sót thành bốn loại:

1. **Tên gói phía `vi` vẫn là tiếng Anh** trong `COMPARISON_COLUMNS`: `Monthly`, `Yearly`, `Student / Educator`, `3-Devices / Profiles`, `Lifetime License` dùng nguyên tên Anh cho cả hai locale — trong khi chính `PRICING_TIERS` cùng file đã có tên Việt sạch (‘Theo năm’, ‘Hằng tháng’, ‘Học sinh / Giáo viên’, ‘Trọn đời’). Hai bảng trong cùng một trang dùng hai chuẩn đặt tên khác nhau.
2. **Badge gói là chuỗi cứng một ngôn ngữ**: trường `tag.text` của tier là `string` thuần (`BEST VALUE`, `MULTI`, `PROMO`, `FOREVER`) và render thẳng ra thẻ giá — người dùng VI thấy badge tiếng Anh bất kể toggle.
3. **Chuỗi Anh chèn trong câu Việt**: banner Polar ở CheckoutView viết “Cổng Polar chưa mở thanh toán live cho gói này **(Payments are currently unavailable)**” — nguyên một cụm tiếng Anh nằm lọt giữa câu tiếng Việt ở cả hai bản.
4. **Hiển thị enum gói**: badge trạng thái và câu thành công dùng thẳng `entitlement.planTier.toUpperCase()` (ví dụ `PRO YEARLY`) — giá trị enum lưu trong hệ thống là tiếng Anh, hiển thị thô cho người dùng VI là rò ngôn ngữ qua đường dữ liệu. Kèm theo một bẫy logic: nhận diện segment học sinh cho promo kiểm tra `license.plan.includes('student')`, nên nếu đổi tên gói sang tiếng Việt mà không sửa chỗ này, khách học sinh sẽ âm thầm rớt xuống segment `pro_yearly`.

Ngoài ra còn các vết nhỏ: placeholder `PRO-2026-UNLOCK` (chứa chữ Anh trong ví dụ định dạng khóa), nút `COPY` và `aria-label="Copy …"` cứng ở `CopyRow` của CheckoutView, nhãn segment trong `promoCodes.ts` phía `vi` vẫn là `Pro Monthly`/`Student / Giáo dục`/`Lifetime`, và mẫu thử của `PricingLivePreview` không đổi ngôn ngữ khi người dùng toggle VI/EN giữa chừng.

### 2.3 Đo backlog toàn app bằng chính audit mở rộng (số liệu thật)

Trước khi sửa, chạy audit trên toàn bộ components để biết quy mô phần còn lại — đây sẽ là số liệu báo cáo trung thực cuối phiên thay vì cảm tính:

```bash
$ node scripts/audit-locale.mjs src/components/*.tsx src/components/admin/*.tsx
[audit-locale] 46 file(s), 219 hard-coded JSX sentence(s)
```

Nặng nhất là `AdminContentStudioTab` (43), `AdminDirectAdsTab` (31), `AdminChangelogTechOps` (20), `BlogView` (18), `BrandScreenPreviews` (16), `PublicDiscoveryView` và `AdminZoneView` (13 mỗi). Riêng các file được gọi tên trong hàng đợi batch lại gần như sạch theo audit hiện tại: `AuthView` 0, `ThemesView` 0, `DeveloperApiView` 0, `BackupView` 1 — tức là phần việc còn lại tập trung ở Admin Zone và vài bề mặt khám phá/brand, đúng thứ tự Batch 2 → 3 → 4 đã vạch sẵn.

## 3. Giải pháp & Kiến trúc — Solution & Architecture

### 3.1 Chuẩn hoá dữ liệu ở catalog, không vá từng chỗ hiển thị

- Tên gói phía `vi` trong `COMPARISON_COLUMNS` được căn về đúng tên Việt của `PRICING_TIERS`: Hằng tháng, Theo năm, Học sinh / Giáo viên, 3 thiết bị / hồ sơ, Trọn đời; gói flash `$1` phía Việt là “Flash $1” (tên chiến dịch “Daily Limit” giữ ở phía `en`).
- Badge gói đổi kiểu từ `string` sang `BilingualText` (`{vi: 'ƯU ĐÃI NHẤT', en: 'BEST VALUE'}`…) và render qua `pick(tier.tag.text)` — một chỗ sửa ở catalog, mọi thẻ giá tự đúng ngôn ngữ.
- Thêm `formatPlanTierLabel(planTier, locale)` trong catalog: ánh xạ enum lưu trữ (`Pro Yearly`, `Lifetime`…) sang nhãn hiển thị theo locale, dùng cho badge trạng thái và câu thành công ở cả hai view; sửa luôn điều kiện nhận diện segment học sinh để khớp cả tên Việt lẫn tên Anh cũ: `includes('student') || includes('học sinh')`.

### 3.2 Vá sạch các điểm rò còn lại trong hai view

- `ProUpgradeView`: bullet/caption/chú thích bảng so sánh/FAQ phía `vi` bỏ hết tên gói tiếng Anh (kể cả “so với Monthly”, “Giá Pro Yearly”, “chỉ áp dụng cho Lifetime License”); mọi cụm “Daily Limit” trong chuỗi `vi` đổi thành “Flash $1”; banner Polar vốn đã là `pick` đơn ngữ đúng chuẩn nên giữ nguyên; hai placeholder cứng (`you@domain.com`, `PRO-2026-UNLOCK`) đổi thành `pick` theo locale và ví dụ định dạng trung lập `PRO-2026-XXXX`; tên gói lưu từ luồng Review Pass map hiển thị lại theo locale thay vì in thẳng chuỗi Anh đã lưu.
- `CheckoutView`: bỏ cụm `(Payments are currently unavailable)` chèn trong câu Việt (và rút gọn luôn ở bản Anh); `CopyRow` nhận thêm prop `locale`, nút hiện `SAO CHÉP`/`COPY` với `min-w-[72px]` + `justify-center` cố định để không xô lệch khi toggle ngôn ngữ — cùng tinh thần CLS=0 với các fix nút bấm khác.
- `PricingLivePreview`: mẫu sandbox chưa được người dùng sửa sẽ tự đổi theo locale khi toggle, người dùng đã gõ thì giữ nguyên văn bản của họ.

### 3.3 Mở rộng audit + khóa CI + governance trong AGENTS.md

`scripts/audit-locale.mjs` được mở rộng thêm ba nhóm kiểm tra trên mọi literal `vi:`/`en:`: tên gói tiếng Anh trong trường `vi`; câu tiếng Anh (≥2 stopword, không dấu tiếng Việt) trong trường `vi`; tiếng Việt rò vào trường `en`; và mẫu chồng `VI / EN` trong cùng một literal (có dấu tiếng Việt + dấu phân cách + stopword tiếng Anh phía sau). Chạy thử ngay lập tức bắt thêm đúng 2 sót cuối (“Tiết kiệm 20% so với Monthly”, “Giá Pro Yearly giảm sâu…”) — sửa xong audit về 0 trên cả 5 file Batch 1.

Guard được gắn thẳng vào CI: workflow `cloudflare-pages.yml` thêm bước “Audit single-language Pricing surface (i18n guard)” chạy audit trên đúng 5 file Batch 1 ngay sau `bun install` — từ nay Pricing mà tái phát chuỗi chồng hoặc tên gói Anh trong trường `vi` sẽ đỏ deploy thay vì lặng lẽ lên production. `AGENTS.md` khóa governance thường trực: lõi `loadInitialLocale` và shell cốt lõi phải giữ nguyên, đường ống soạn chuỗi mới là Việt trước → English sạch → dictionary/`pick`, cổng audit 0 vi phạm trước commit, và báo cáo backlog trung thực theo batch (Batch 1 xong → Batch 2 Auth → Batch 3 Focus/Backup/Themes → Batch 4 Developer API & Admin Zone).

## 4. Kiểm chứng & Bài học — Verification & Takeaways

**Kiểm chứng đã chạy thật trong phiên:**

```bash
$ node scripts/audit-locale.mjs \
    src/components/ProUpgradeView.tsx src/components/CheckoutView.tsx \
    src/components/PricingLivePreview.tsx src/lib/pricingCatalog.ts src/lib/promoCodes.ts
[audit-locale] 5 file(s), 0 hard-coded JSX sentence(s)

$ npx tsc --noEmit        # exit 0
$ npm run build            # ✓ built
$ npm run build:cloudflare # ✓ dist/_worker.js, OK base=/
```

- GitHub Actions (kèm bước audit guard mới): `completed success`; log bước guard hiện dòng lệnh audit chạy trên cả 5 file và job xanh toàn trình.
- Kiểm chứng production chỉ bằng GET (không ghi bất kỳ dòng nào vào D1): `/`, `/pricing`, `/checkout?plan=yearly` đều HTTP 200; bundle JS đang phục vụ chứa các chuỗi Việt mới (“KHUYẾN MÃI”, “Học sinh / Giáo viên”, “Pro theo năm”) — bằng chứng bản build mới đã lên thật, không phải cache cũ.

**Bài học rút ra:**

1. **“Dịch xong” phải đo bằng audit mở đủ phạm vi.** Audit chỉ quét JSX text đã báo xanh từ lâu trong khi tiếng Anh vẫn nằm trong trường `vi`, badge và câu văn — mở rộng phạm vi quét (field `vi`/`en`, literal chồng) mới lộ ra đúng phần việc thật.
2. **Chuẩn hoá ở tầng dữ liệu thắng vá từng chỗ hiển thị.** Đổi `tag.text` sang `BilingualText` và thêm một helper nhãn gói duy nhất sửa được mọi điểm rò cùng loại, thay vì rải rác sửa từng `div`.
3. **Đổi tên hiển thị có thể vỡ logic ẩn.** Nhận diện segment học sinh phụ thuộc vào chuỗi tên gói — đổi tên sang tiếng Việt mà quên cập nhật điều kiện kiểm tra sẽ làm sai quyền lợi promo một cách âm thầm; rà luôn các `includes()` dính vào chuỗi hiển thị khi đổi copy.
4. **Guard chỉ có giá trị khi nằm trên đường deploy.** Audit chạy tay là thói quen, audit trong CI là luật — gắn vào workflow cạnh bước install khiến hồi quy ngôn ngữ không thể lên production.
5. **Báo cáo backlog bằng số liệu, không bằng cảm giác.** 219 dòng audit còn lại trong 46 file là con số thật để chia batch tiếp theo, thay cho lời hứa “sẽ dịch nốt sau”.

Ghi chú hàng đợi: phiên CLS (khóa kích thước nút VI/EN, badge đồng bộ, container chung và `scrollbar-gutter`) đã khảo sát dở và được xếp ngay sau Batch 1 này theo chỉ đạo của người dùng — nguyên trạng hiện trường khảo sát được lưu trong nhật kí phiên, batch tiếp theo xử lý liền mạch không phải rà lại từ đầu.
