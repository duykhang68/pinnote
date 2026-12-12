# Locale Map — Kiến trúc Đa ngôn ngữ End-to-End (PinNote)

> Google Sheet nguồn: [Locale_Admin Zone](https://docs.google.com/spreadsheets/d/1G9-faWEhH1j4M1sdiydYawqV6AoZndnis2lNNnSj_Cs/edit?gid=0#gid=0)  
> Service Account (Editor): `pinnote-sheets@gen-lang-client-0006151437.iam.gserviceaccount.com`  
> Cloudflare D1: `pinnotedb` · Bảng: `ui_translations` · Admin UI: `/admin/i18n`

---

## 1. Kiến trúc tổng thể (End-to-End Localization Pipeline)

```text
+-----------------------------------------------------------------------------+
| BƯỚC 1: CODE TÍNH NĂNG / MENU MỚI (Mặc định: US English `en`)               |
| Dev / AI viết UI bằng hàm chuẩn: t("Export PDF") hoặc pick({ en: "..." })   |
+--------------------------------------+--------------------------------------+
                                       | git push main
                                       v
+-----------------------------------------------------------------------------+
| BƯỚC 2: QUÉT CHUỖI & XUẤT TSV (GitHub Actions / `npm run i18n:extract`)     |
| Script quét `src/**/*.tsx` -> tìm các chuỗi EN mới chưa có trong `LOCALE.tsv`|
| -> Cập nhật `LOCALE.tsv` (chỉ thêm key mới, không đụng dòng cũ)             |
+--------------------------------------+--------------------------------------+
                                       | Google Sheets API (Service Account:
                                       | pinnote-sheets@gen-lang-client-...)
                                       v
+-----------------------------------------------------------------------------+
| BƯỚC 3: ĐẨY LÊN GOOGLE SHEET & TỰ DỊCH (`Locale_Admin Zone`)                |
| - CI tự động APPEND các dòng EN mới vào cuối Sheet1                         |
| - Cột `Vietnamese` tự điền công thức: =GOOGLETRANSLATE(D796, "en", "vi")    |
| - Cột `Note` gắn nhãn: `AUTO_TRANSLATED` (bạn vào sửa tay -> `VERIFIED`)    |
+--------------------------------------+--------------------------------------+
                                       | 2 cách kích hoạt:
                                       | (a) Tự động: Cron Worker / sau deploy
                                       | (b) Chủ động: Bấm nút [Sync Now] ở /admin/i18n
                                       v
+-----------------------------------------------------------------------------+
| BƯỚC 4: ĐỒNG BỘ NGƯỢC TỪ SHEET -> CLOUDFLARE D1 (`pinnotedb`)               |
| Worker dùng Service Account đọc `valueRenderOption=FORMATTED_VALUE`         |
| (lấy chữ đã dịch xong, không lấy công thức) -> UPSERT vào `ui_translations` |
| -> Xóa cache Edge cho `/api/i18n`                                           |
+--------------------------------------+--------------------------------------+
                                       | GET /api/i18n (Edge Cache + localStorage)
                                       v
+-----------------------------------------------------------------------------+
| BƯỚC 5: USER PRODUCTION CHỌN NGÔN NGỮ (`VI | EN`)                           |
| - Lần đầu mở web: render ngay ngôn ngữ mặc định (CLS = 0, chạy offline)     |
| - Nền tải bản dịch mới nhất từ D1 -> bấm nút `VI | EN` đổi tức thì toàn app |
+-----------------------------------------------------------------------------+
```
