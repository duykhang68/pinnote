# Nhật kí lập trình: Hiện thực hoá locale-map — trích xuất chuỗi EN, đồng bộ Sheet → D1, trang /admin/i18n [PRM-212]

## Vấn đề

Sau PRM-210, bản dịch đã sống trong D1 nhưng luồng đưa chuỗi mới vào vẫn thủ
công: thêm một câu tiếng Anh trong code thì phải tự nhớ thêm dòng vào
`LOCALE.tsv`, tự đồng bộ lên Google Sheet và D1. Admin giao tài liệu
`locale-map.md` mô tả pipeline end-to-end mong muốn: code EN → quét chuỗi và
xuất TSV → đẩy Google Sheet kèm tự dịch `GOOGLETRANSLATE` → đồng bộ ngược
Sheet về D1 → frontend nhận qua `/api/i18n`. Hai điểm kích hoạt đồng bộ
cuối: cron tự động và nút Sync Now ở Admin UI `/admin/i18n`.

## Điều tra & Terminal Log

- Repo là Cloudflare **Pages** (static `dist/` + `_worker.js` từ
  `worker/index.ts`), không phải Worker độc lập — Pages không hỗ trợ
  `scheduled` handler. Hệ quả: đường "cron" không thể đặt trong Worker mà
  phải chạy bằng GitHub Actions cron gọi script Node (đã có sẵn tiền lệ
  `scripts/update-changelog.mjs` tự commit lúc nửa đêm).
- Dry-run của extractor cho thấy quy mô thật: `[i18n:extract] 968 chuỗi EN
  mới (TSV hiện có 712 keys, max STT 794)`, phần lớn là `aria-label`/`title`
  ở các bề mặt public ngoài Admin Zone. Đây là lần trích đầu tiên cho toàn
  bộ `src/**` chứ không chỉ admin, nên không tự động append 968 dòng máy
  dịch vào sheet trong lượt này — để admin duyệt phạm vi trước.
- `workers-types` đi kèm repo chưa khai báo `D1Database.batch` trong kiểu
  TypeScript (`error TS2339: Property 'batch' does not exist`), dù runtime
  hỗ trợ. Handler đồng bộ trong Worker vì vậy dùng `.run()` tuần tự theo
  lô 500 thay vì `batch()`.
- `architecture.md` tự sinh từ scanner đã nhận diện được route mới
  (`/admin/api/i18n` từ `pushAdminSlug`, `POST /api/i18n/sync-from-sheet`)
  và hai script npm mới sau khi chạy `arch:sync`; `--check` OK.

## Giải pháp & Kiến trúc

1. **`locale-map.md`** (gốc repo): tài liệu kiến trúc 5 bước như bản admin
   giao, là nguồn để các bước dưới đối chiếu.
2. **`scripts/extract-locale.mjs`** (`npm run i18n:extract`): quét
   `src/**/*.{ts,tsx}` các mẫu `pick({vi,en})`, `pick('vi','en')`,
   `t("...")`, `placeholder/title/aria-label="..."`; lọc URL/email/token
   định dạng; dedupe theo `en_text` với TSV hiện có; chỉ append dòng mới
   (`Note=extract-auto`, Vietnamese lấy bản đóng gói nếu là cặp pick).
   Cờ `--dry-run` chỉ báo cáo. Cờ `--sheet` append cùng các dòng này lên
   Sheet1 của Google Sheet "Locale_Admin Zone" bằng Service Account, điền
   cột Vietnamese bằng công thức `=GOOGLETRANSLATE(D<row>,"en","vi")`
   (ghi riêng bằng `USER_ENTERED` để công thức được tính) và
   `Note=AUTO_TRANSLATED`. Logic Google API dùng chung nằm ở
   `scripts/lib-google-sheet.mjs` (JWT RS256 bằng `node:crypto`, cùng file
   credential mặc định với CLI `gsheets`).
3. **`scripts/sync-sheet-to-d1.mjs`** (`npm run i18n:sheet-sync`): đọc
   `Sheet1!A2:F` bằng `FORMATTED_VALUE` (lấy chữ đã dịch kể cả kết quả
   `GOOGLETRANSLATE`, không lấy công thức), bỏ dòng trống/ô lỗi `#...`,
   suy scope theo file, `source_key` = slug + `sha256(en)[:10]` y hệt
   `sync-ui-translations.mjs`, upsert bằng `wrangler d1 execute --remote`.
   GitHub Actions `.github/workflows/i18n-sheet-sync.yml` chạy script này
   theo cron `*/30 * * * *` (secret `GOOGLE_SA_JSON` +
   `CLOUDFLARE_API_TOKEN/ACCOUNT_ID` có sẵn của repo).
4. **Worker**: `POST /api/i18n/sync-from-sheet` (bắt buộc Admin SSO qua
   `requireAdmin`) đọc Sheet tương tự bằng Service Account JWT ký bằng
   WebCrypto (`crypto.subtle.importKey` PKCS#8 từ env
   `GOOGLE_SA_CLIENT_EMAIL`/`GOOGLE_SA_PRIVATE_KEY`); thiếu secret thì trả
   503 rõ ràng thay vì lỗi mơ hồ. Đây là đường cho nút Sync Now.
5. **Admin UI `/admin/i18n`**: `AdminI18nSyncTab` trong API Hub (slug
   `api/i18n`, cả hai dạng `i18n` và `api/i18n` đều vào được) — hiện số bản
   ghi D1 scope admin, nút Sync Now gọi endpoint bằng Firebase Bearer, link
   mở Google Sheet. Thiết kế phẳng 0px, nút cao 44px như các tab khác.

## Kiểm chứng & Bài học

- `node --check` cả ba script: OK. Extract `--dry-run`: 968 chuỗi EN mới
  (chưa ghi TSV/Sheet — chờ admin duyệt phạm vi public trước khi append
  hàng loạt bản máy dịch).
- `tsc --noEmit`: PASS sau khi bỏ `batch()` (kiểu chưa có) chuyển sang
  `.run()` tuần tự. `npm run build`: PASS. `audit-locale` trên file đã
  chạm: 0 vi phạm. `arch:sync --check`: OK.
- Chưa kiểm chứng được đường Worker thật (chữ ký JWT trong môi trường
  Pages) vì chưa đặt Pages secrets `GOOGLE_SA_*` — endpoint sẽ trả 503 cho
  tới khi đặt; đường cron qua GitHub Actions dùng cùng logic phía Node đã
  kiểm chứng cú pháp và dry-run của extractor.
- Toàn bộ làm trong worktree sạch từ `origin/main` (PRM tiếp theo là 212
  vì cửa sổ blog vừa dùng PRM-211), commit kèm `[PRM-212]` push thẳng main,
  kèm mục `coding.md` và dòng Prompt Archive 212.

Bài học chính: (1) Pages không có cron/scheduled — tự động hoá định kỳ
phải đi qua GitHub Actions hoặc dịch vụ ngoài, không cố nhồi vào Worker;
(2) cột công thức trong Google Sheet phải ghi tách bằng `USER_ENTERED`
trong khi dữ liệu chữ ghi bằng `RAW` để tránh biến `+...` thành lỗi
công thức (đã gặp ở đợt đồng bộ trước); (3) khi trích xuất toàn repo lần
đầu, số chuỗi mới lớn hơn nhiều so với phạm vi admin đã làm — cần duyệt
phạm vi trước khi để máy tự dịch hàng loạt lên sheet nguồn.
