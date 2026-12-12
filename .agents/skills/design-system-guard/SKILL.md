---
name: design-system-guard
description: |
  PinNote UI/UX guard. Use BEFORE and AFTER any change to a .tsx component, src/index.css, copy, toast, modal, banner or layout: enforces light flat UI (0px radius, no shadow), CLS = 0, the project palette and fonts, single-locale VI-default UI with complete VI + EN pairs, no auto-opening pop-ups, and the admin prompt's scope. Triggers: "UI", "giao diện", "layout", "button", "modal", "copy", "dịch", "translate", "CLS", "màu", "font".
---

# design-system-guard — chuẩn giao diện PinNote

Mọi quy ước dưới đây đã kiểm chứng trong code (`src/index.css`, `src/lib/d1I18n.ts`,
`scripts/audit-locale.mjs`, `.github/workflows/cloudflare-pages.yml`). Luật gốc nằm
trong `AGENTS.md`; skill này là checklist thi hành.

## 1. Phẳng, sáng, góc vuông

- `src/index.css` ép toàn cục `*, *::before, *::after { border-radius: 0px !important; box-shadow: none !important; }`.
  → **Không thêm** `rounded-*`, `shadow-*`, `drop-shadow`, `ring` giả bóng: chúng là code chết, gây nhiễu review.
- Chỉ light mode. Không thêm `dark:` variant hay `prefers-color-scheme: dark`.
- Phân tách bằng viền 1px `#DADCE0` và nền `#F8F9FA`, không dùng bóng hay gradient.

Bảng màu (đếm thực tế trong `src/components`):

| Vai trò | Hex |
|---|---|
| Chữ chính / phụ | `#202124` / `#5F6368` |
| Viền / nền phụ / nền | `#DADCE0` / `#F8F9FA` / `#FFFFFF` |
| Primary, link | `#4285F4` |
| Tích cực, admin, sức khỏe | `#137333` (emerald), `#34A853` |
| **Chỉ** lỗi thật và hành động phá hủy | `#EA4335` |
| Lời mời, nâng cấp | `#FBBC05` (amber) |

Trạng thái không phải lỗi không dùng icon `ShieldAlert`; dùng `Crown`, `Sparkles` hoặc `ShieldCheck`.

Font: `"Be Vietnam Pro"` cho UI, `"JetBrains Mono"` cho code và số liệu, kèm face fallback có
metric override đã khai báo trong `src/index.css`. Không thêm font mới, không nạp font từ CDN khác.

## 2. CLS = 0 (không xô lệch layout)

- Mọi vùng tải bất đồng bộ phải **giữ chỗ trước** bằng chiều cao cố định: `h-[48px]`,
  `min-h-[240px]`, skeleton `aria-hidden="true"` cùng kích thước với nội dung thật.
- Toggle ngôn ngữ, đổi tab hay trạng thái đăng nhập **không được đổi kích thước khung**: chuỗi
  VI dài hơn EN thì dùng `truncate` hoặc chiều cao cố định, không để khung nở ra.
  (Tiền lệ: PRM-142 toggle VI/EN, PRM-232 header ở frame đầu.)
- Ảnh và media luôn có `width`/`height` hoặc `aspect-*`. Không chèn banner phía trên nội dung đã hiển thị.

## 3. Ngôn ngữ: một locale tại một thời điểm, mặc định `vi`

- Mặc định thật trong code: `DEFAULT_CONFIG.defaultLang = 'vi'` (`src/lib/d1I18n.ts`), có thể bị
  D1 `ui_settings.public_default_lang` ghi đè. Preference đã lưu hoặc `?lang=` vẫn thắng.
- Mọi chuỗi người dùng thấy phải đi qua bộ chọn theo locale: helper cục bộ
  `pick(vi, en)` / `t(vi, en)` gắn với `locale`, `LOCALE_COPY` (`src/data/seoContent.ts`), hoặc prop `locale`.
- **Cấm** hiện chồng VI + EN trên bề mặt người dùng. Ngoại lệ: `BilingualText` trong User Guide và màn admin/debug.
- **Cấm** helper bỏ qua locale (ví dụ `const pick = (x) => x.en`): mỗi lần sửa chỗ có mẫu này phải báo lại.
- Soạn tiếng Việt trước, rồi dịch sang English sạch. Không có chuỗi nào chỉ có một ngôn ngữ.
- Cổng bắt buộc trên các file đã chạm:
  ```bash
  node scripts/audit-locale.mjs <file đã sửa...>   # phải báo 0 vi phạm
  ```
  CI chạy audit này trên `src/components/*.tsx src/components/admin/*.tsx` và một số file lib, nên vi phạm sẽ làm đỏ deploy.

## 4. Đoạn văn, pop-up

- Đoạn nội dung dài (blog, guide, mô tả nhiều câu) dùng `text-justify hyphens-auto`, kèm `lang`
  đúng ngôn ngữ đang hiện để ngắt từ chuẩn. **Không** canh đều cho nhãn, nút, bảng hay ô số.
- Không tự bật modal, toast hay overlay khi tải trang hoặc sau timer. Modal chỉ mở theo thao tác người dùng.

## 5. Phạm vi & vùng ổn định

- Không có vùng cấm mặc định (`AGENTS.md`). Phạm vi duy nhất là **prompt admin của task**, nên
  không sửa lan sang route hoặc mini-app khác.
- Khi admin hoặc comment trong file đánh dấu một khu vực là khóa, không đụng vào. Mini-app nằm
  ở route riêng (`/finpocket`, `/hsbc-sao-ke`, `/word-break/labubu`, `/pet-club`…, xem
  `architecture.md`); sửa một mini-app thì không chạm shell chung nếu prompt không yêu cầu.
- Khi chạy integration test (`ii`), không sửa `/focus` hay legacy `/orange/*`.

## Checklist trước khi báo xong

- [ ] Không có `rounded-`, `shadow-` hay `dark:` mới trong diff (`git diff | grep -E "rounded-|shadow-|dark:"`).
- [ ] Màu mới nằm trong bảng trên; `#EA4335` chỉ cho lỗi hoặc phá hủy.
- [ ] Vùng async đã giữ chỗ cố định; đổi VI↔EN không đổi chiều cao khung.
- [ ] Mọi chuỗi mới có đủ VI + EN qua `pick`/`t`/`LOCALE_COPY`; `audit-locale` báo 0 vi phạm.
- [ ] Không có pop-up tự mở; diff không vượt phạm vi prompt.
