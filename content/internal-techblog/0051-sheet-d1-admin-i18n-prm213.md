# Nhật kí lập trình: Trọn bộ Sheet ↔ D1 ↔ /admin/i18n — status, cấu hình động, sửa nhanh tại chỗ [PRM-213]

## Vấn đề

Pipeline ở PRM-210/212 mới có một chiều TSV→D1 và nút Sync Now tối giản.
Admin yêu cầu triển khai trọn bộ theo `locale-map.md` với secret chuẩn
`GOOGLE_SHEETS_SA_JSON` đã có ở cả GitHub Secrets lẫn Cloudflare Pages
Secrets: bảng `ui_translations` phải có cột `status` (AUTO/VERIFIED) và nơi
lưu cấu hình ngôn ngữ động; Worker phải có `GET /api/i18n` kèm `version` +
config, `POST /api/admin/i18n/sync`, `override`, `settings`; frontend đọc
cache đồng bộ để giữ `CLS = 0` và offline; dashboard `/admin/i18n` đủ 4
khối KPI — đồng bộ — cấu hình — bảng sửa nhanh, thiết kế phẳng emerald.

## Điều tra & Terminal Log

- Migration dừng ở `0013` → tạo `0014_ui_translations_status_settings.sql`:
  `ALTER TABLE ... ADD status ... CHECK (...)`, bảng `ui_settings(key,value)`
  seed sẵn `public_default_lang=en`, `public_toggle_enabled=1`,
  `admin_lang_mode=vi-force`, `i18n_version=1`.
- `App.tsx` hoá ra vẫn khoá cứng locale `'en'` từ PRM-170
  (`loadInitialLocale`/`persistLocalePreference`/`handleToggleLocale` đều ép
  `'en'`, nút menu chỉ ghi `'EN'`). Muốn toggle VI|EN nhận dữ liệu D1 phải
  tháo khoá này và nối `pickLabel` vào map D1 theo locale hiện tại.
- `workers-types` của repo chưa có kiểu `D1Database.batch` (lỗi TS2339 ở
  đợt trước) — handler sync dùng `.run()` tuần tự theo lô.
- Sync lần đầu từ Sheet bằng `scripts/sync-sheet-to-d1.mjs` (đọc bằng
  Service Account local): truy vấn D1 remote cho `status: AUTO = 712` — mọi
  dòng trên Sheet hiện chưa có dòng nào được đánh dấu VERIFIED trong cột
  Note, đúng thực tế.
- Audit locale bắt hai nhãn `<option>` hard-code ("English (en)" /
  "Tiếng Việt (vi)") trong dashboard mới — chuyển sang `pick()` là đạt 0.

## Giải pháp & Kiến trúc

**Worker (`worker/index.ts`)**
- `readUiSettings`/`bumpUiVersion` đọc/ghi bảng `ui_settings` (fallback mặc
  định an toàn khi bảng chưa tồn tại).
- `GET /api/i18n?scope=public|admin|all` (kèm alias cũ
  `/api/i18n/translations`): trả `{version, config, stats{total,auto,
  verified,missingVi}, rows[], translations{}, count}` với
  `cache-control: public, max-age=300, stale-while-revalidate=3600`; truy
  vấn kèm `status` có fallback không cột status nếu migration chưa áp.
- `POST /api/admin/i18n/sync` (alias cũ `/api/i18n/sync-from-sheet`): Admin
  SSO, JWT ký bằng WebCrypto từ `env.GOOGLE_SHEETS_SA_JSON` (fallback cặp
  `GOOGLE_SA_*` cũ), đọc `FORMATTED_VALUE`, upsert kèm `status` suy từ Note
  (chứa VERIFIED → VERIFIED, còn lại AUTO), bump version.
- `POST /api/admin/i18n/override`: tìm dòng theo `en_text` (+scope), UPDATE
  D1 `status=VERIFIED`, đọc Sheet tìm hàng theo cột D rồi ghi ngược
  `E=viText`, `F=VERIFIED` bằng RAW; response có `sheetSynced`.
- `POST /api/admin/i18n/settings`: validate từng khoá cấu hình rồi upsert +
  bump version. `POST /api/admin/i18n/clear-cache`: bump version để
  client/edge lấy bản mới.

**Frontend**
- `src/lib/d1I18n.ts` là lõi mới: cache `{version, config, translations}`
  nạp đồng bộ từ `localStorage` khi load module; `refreshUiTranslations()`
  gọi `/api/i18n?scope=all`, chỉ ghi cache khi version/bản dịch đổi, nuốt
  lỗi offline. `uiTranslations.ts` thu gọn thành shim re-export để 12 điểm
  `pick()` cũ không phải sửa import.
- `App.tsx`: `loadInitialLocale` đọc `getUiConfig().defaultLang`;
  `persistLocalePreference`/`handleSetLocale`/`handleToggleLocale` dùng
  giá trị thật; `pickLabel` tra `getUiTranslation(en)` khi locale là vi;
  nút VI|EN trong account menu hiện/ẩn theo `toggleEnabled` (đổi cả
  `grid-cols-2`/`grid-cols-1`); effect tải bản dịch cập nhật `uiConfig`.
- `AdminZoneView`: `locale = adminMode === 'follow' ? locale : 'vi'` — cấu
  hình động thay cho lệnh ép cứng trước đây.
- **CI**: thêm `.github/workflows/i18n-extract.yml` kích hoạt khi push main
  đổi `LOCALE.tsv`, chạy `push-locale-to-sheet.mjs` append dòng mới lên
  Sheet với công thức `=IF(D<row>="","",GOOGLETRANSLATE(D<row>,"en","vi"))`
  và Note `AUTO_TRANSLATED`; cron workflow cũ đổi sang secret
  `GOOGLE_SHEETS_SA_JSON`.

**Dashboard `/admin/i18n`** (`AdminI18nSyncTab` viết lại): KPI 4 ô (Tổng
chuỗi, AUTO, VERIFIED, Thiếu VI) từ `stats`; nút "Kéo từ Sheet → D1 ngay"
và "Xóa Cache Edge"; form cấu hình 3 select (mặc định public, bật/tắt
toggle, chế độ Admin); bảng lọc theo chữ + trạng thái, mỗi dòng sửa VI tại
chỗ với nút Lưu gọi override, badge VERIFIED xanh emerald `#137333`, khung
cố định chống CLS.

## Kiểm chứng & Bài học

- Migration áp local **và** remote đều ✅ (0014). Sync đầu từ Sheet:
  `status AUTO = 712` trên D1 remote; `ui_settings` có đủ 4 khoá seed.
- `tsc --noEmit` PASS, `npm run build` PASS, `audit-locale` trên 5 file đã
  chạm: 0 vi phạm (sau khi chuyển 2 nhãn option hard-code sang `pick()`),
  `arch:sync --check` OK — sitemap có thêm `/admin/api/i18n` và
  `POST /api/admin/i18n/sync-from-sheet` (alias cũ được scanner nhận diện).
- Extract dry-run sau các thay đổi: 983 chuỗi EN mới trên toàn `src/**`
  (tăng so với 968 vì thêm dashboard) — vẫn chưa append thật lên Sheet
  trong lượt này, chờ admin duyệt phạm vi public.
- Toàn bộ làm trong worktree sạch từ `origin/main`, PRM-213 (sau PRM-212),
  kèm `coding.md` + Prompt Archive + bài này.

Bài học: (1) cấu hình ngôn ngữ đặt trong D1 thay vì hard-code giúp đổi
hành vi toàn site không cần deploy lại frontend, nhưng mọi điểm ép locale
cứng rải rác (App, AdminZone) phải gom về một nguồn đọc cấu hình đồng bộ
từ cache thì mới nhất quán; (2) `status` suy từ cột Note của Sheet là cầu
nối rẻ giữa thói quen ghi chú của con người và truy vấn KPI; (3) ghi ngược
Sheet tại chỗ (override) biến Google Sheet thành mặt tiền sửa dịch thật —
D1 là bản sao phục vụ runtime, Sheet vẫn là nguồn sự thật.
