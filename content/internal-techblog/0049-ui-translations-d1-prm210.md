# Nhật kí lập trình: Tích hợp bản dịch UI từ D1 (ui_translations) — LOCALE.tsv → D1 → Worker → Frontend [PRM-210]

## Vấn đề

Sau khi Việt hoá Admin Zone (PRM-207), bản dịch còn đóng gói cứng trong
bundle: đổi một câu dịch phải sửa code và deploy lại frontend. Admin yêu cầu
xây luồng: `LOCALE.tsv` → Cloudflare D1 `pinnotedb` (bảng `ui_translations`)
→ Worker API → Frontend, để người dùng production chọn `VI | EN` và nhận
bản dịch cập nhật từ D1 mà không vỡ `CLS = 0` và không mất chế độ offline.

## Điều tra & Terminal Log

- `migrations/` dừng ở `0012_monetization_funnel.sql` → migration tiếp theo
  là `0013_ui_translations.sql`, đúng schema được giao (scope, source_key,
  en_text, vi_text, source_file, note, updated_at, UNIQUE(scope, source_key)).
- CI deploy (`.github/workflows/cloudflare-pages.yml`) đã có sẵn bước
  `wrangler d1 migrations apply pinnotedb --remote` trước khi deploy code,
  nên migration mới tự áp khi push.
- Worker là một file duy nhất `worker/index.ts`, route dạng chuỗi
  `url.pathname === '...'` nối tiếp nhau; binding D1 là `env.PINNOTE_DB`
  (optional trong kiểu `Env`, các handler khác guard hoặc try/catch).
- Frontend: `pick()` được định nghĩa cục bộ ở 16 nơi trong Admin Zone; CLI
  `gsheets` chỉ phục vụ Google Sheet, không liên quan đường này.
- Dry-run script đồng bộ: `[i18n:sync] 794 dòng sẽ upsert (bỏ trống: 0, giữ
  EN có chủ đích: 3) theo scope: {"admin":794}`.
- Typecheck lần đầu lỗi 3 dòng: `env.PINNOTE_DB` possibly undefined và
  `results` possibly undefined trong handler mới — sửa bằng guard
  `if (!env.PINNOTE_DB)` và `{ results = [] }`, typecheck lại PASS.
- Áp migration remote: `0013_ui_translations.sql ✅`. Chạy sync:
  `rows_written: 3012` (kèm index/trigger nội bộ của wrangler). Truy vấn
  kiểm chứng: `SELECT scope, COUNT(*) FROM ui_translations GROUP BY scope`
  → `admin: 712`. Con số 712 < 794 vì khoá là theo chuỗi tiếng Anh: nhiều
  dòng TSV trùng `en_text` giữa các file gộp thành một bản ghi (upsert).
- Kiểm tra nhất quán glossary: 12 dòng TSV còn giữ bản nháp cũ
  (`Về workspace`, `Tech Blog`...) lệch với bản đã sửa trong code ở PRM-207;
  đã đồng bộ lại TSV theo bản đóng gói rồi chạy sync lại, và đồng bộ lại
  Google Sheet "Locale_Admin Zone" — nếu không, D1 sẽ ghi đè các chỗ đã sửa
  glossary ngược về bản cũ.

## Giải pháp & Kiến trúc

1. **Migration** `0013_ui_translations.sql` — bảng đúng schema được giao,
   kèm index theo `scope`.
2. **Sync script** `scripts/sync-ui-translations.mjs` (`npm run i18n:sync`):
   đọc `LOCALE.tsv`, suy scope từ đường dẫn file (Admin → `admin`, pricing/
   checkout → `pricing`, còn lại `public`), `source_key` =
   slug(en_text) rút gọn 40 ký tự + `-` + `sha256(en_text)[:10]` (xác định,
   chạy lại không nhân bản), dòng Vietnamese trống thì bỏ, dòng ghi chú
   "giữ nguyên: ..." thì `vi_text = en_text`. Sinh SQL upsert
   `ON CONFLICT(scope, source_key) DO UPDATE` và thực thi bằng
   `wrangler d1 execute pinnotedb --remote --file` (có `--local`, `--dry-run`).
3. **Worker API** `GET /api/i18n/translations?scope=admin,public,pricing`:
   allowlist scope chặt, SELECT tối đa 5000 dòng, trả
   `{ ok, scopes, count, translations: { <en_text>: <vi_text> } }` với
   `cache-control: public, max-age=60, stale-while-revalidate=600`.
   DB vắng/lỗi → trả map rỗng HTTP 200 để frontend fallback âm thầm.
4. **Frontend** `src/lib/uiTranslations.ts`:
   - Cache từ `localStorage` được nạp **đồng bộ** ngay khi module load —
     paint đầu tiên của lần ghé sau đã dùng bản D1, nên không có cú nhảy
     layout (`CLS = 0`).
   - Lần ghé đầu chưa có cache: dùng đúng chuỗi đóng gói trong bundle;
     `App.tsx` gọi `refreshUiTranslations()` một lần khi mount, fetch nền
     chỉ ghi cache cho các lần render/toggle ngôn ngữ kế tiếp, không ép
     re-render toàn cây.
   - Offline/API lỗi: nuốt lỗi im lặng, giữ cache + bản đóng gói.
   - `pick()` trong `AdminZoneView` và 11 tab con (trừ
     `AdminMonetizationFunnelTab` của task khác) đổi thành
     `getUiTranslation(en) ?? vi` đóng gói.
5. **Đồng bộ kiến trúc**: chạy `npm run arch:sync` — sitemap ghi thêm route
   `GET /api/i18n/translations`, bảng `ui_translations` và script `i18n:sync`;
   `node scripts/sync-architecture.mjs --check` OK.

## Kiểm chứng & Bài học

- `tsc --noEmit`: PASS (exit 0). `npm run build`: PASS.
  `audit-locale` trên các file đã chạm: 0 vi phạm.
- D1 remote: bảng có 712 bản ghi `scope=admin`; truy vấn mẫu
  `Back to Workspace → Quay lại workspace`, `Audit Log → Nhật ký kiểm toán`,
  `Tech Blog → Blog kỹ thuật` đều khớp glossary đã sửa trong code.
- Google Sheet "Locale_Admin Zone" đã đồng bộ lại sau khi sửa 12 dòng TSV
  (PUT RAW `Sheet1!A1:F795`, clear phần thừa) để sheet, TSV, D1 và code cùng
  một nguồn sự thật.
- Toàn bộ việc được làm trong worktree sạch từ `origin/main` vì working tree
  chính đang chứa thay đổi dở của cửa sổ khác (blog); commit/PRM-210 theo
  đúng quy trình (coding.md, Prompt Archive, push thẳng `main`).

Bài học: (1) khi bản dịch sống ở cả code lẫn D1, phải coi một trong hai là
nguồn sự thật duy nhất ở từng thời điểm — ở đây TSV/D1 là nguồn cho các điểm
`pick()`, còn các ternary `isVi` chưa qua `pick()` vẫn dùng bản đóng gói, là
hạn chế đã biết cần mở rộng dần; (2) khoá theo `en_text` giúp frontend tra
cứu đơn giản nhưng gộp các câu trùng giữa nhiều file thành một bản ghi —
chấp nhận được khi bản dịch các nơi trùng nhau vốn giống nhau; (3) `CLS = 0`
đạt được nhờ cache đồng bộ trước render đầu + không ép re-render khi fetch
xong, đổi lại bản dịch mới áp dụng từ lần render/toggle kế tiếp.
