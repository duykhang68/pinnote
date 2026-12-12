# Nhật kí lập trình: Việt hoá toàn bộ Admin Zone qua LOCALE.tsv + đồng bộ Google Sheet Locale_Admin Zone [PRM-207]

## Vấn đề

Admin Zone (`/admin` và `/admin/*`) hiển thị tiếng Anh dù trong code đã có sẵn
bản tiếng Việt cho mọi chuỗi. Nguyên nhân gốc: mọi `pick()` trong
`AdminZoneView.tsx` và 11 tab con trong `src/components/admin/` đều ép trả
nhánh `en` (`(vi, en) => en` / `(text) => text.en`), bất kể `locale`. Ngoài ra
còn 31 chuỗi hard-code tiếng Anh nằm ngoài `pick()`: toast trong
`AdminDirectAdsTab.tsx` và các `placeholder`/`title`/`aria-label` rải rác.

Admin yêu cầu quy trình làm việc qua file trung gian: trích xuất toàn bộ
chuỗi cần dịch ra `LOCALE.tsv` (6 cột, tab-separated để dán thẳng vào Excel),
admin điền/sửa cột Vietnamese, agent validate rồi áp ngược vào code; sau đó
đồng bộ toàn bộ TSV lên Google Sheet "Locale_Admin Zone" trước khi commit/push.

## Điều tra & Terminal Log

- Đọc `architecture.md` + `package.json`: stack Vite + React 19 + TypeScript +
  Tailwind 4, không có `react-i18next`; i18n tự chế bằng `pick({vi,en})`, prop
  `locale` và `LOCALE_COPY` — đã đủ 2 locale nên dùng cơ chế hiện có, không
  hard-code thêm file ngôn ngữ.
- Inventory: `AdminZoneView.tsx` (1356 dòng) + 13 file
  `src/components/admin/*.tsx`; route `/admin` được lazy-load từ
  `src/App.tsx` theo cơ chế tab/slug, không phải file-router.
- Chạy `node scripts/audit-locale.mjs` trên 14 file admin: **0 vi phạm** —
  text nằm trong `pick()` chứ không hard-code dạng câu JSX.
- Viết extractor quét 4 mẫu: `pick({vi,en})`, `pick(vi,en)`, label-object
  `{vi,en}`, ternary `isVi`/`locale==='vi'`, cộng attr `placeholder/title/
  aria-label` và `onToast(...)` hard-code; loại các placeholder ví dụ thuần
  định dạng/URL/email. Kết quả: **794 dòng** đưa vào `LOCALE.tsv`.
- Phát hiện một lỗi có sẵn trong lúc trích: nhánh ternary ở
  `AdminZoneView.tsx` bị đảo ngược (`locale==='vi'` lại trả tiếng Anh
  `Internal Changelog · rollback`) — TSV đã ghi chú và bước áp dụng sửa luôn.
- Đồng bộ Google Sheet: CLI `gsheets` chỉ hỗ trợ `append`, không ghi đè;
  service account ban đầu chỉ có quyền đọc sheet "Locale_Admin Zone" nên PUT
  trả `403 PERMISSION_DENIED`. Sau khi admin share quyền Editor cho service
  account, ghi đè bằng Sheets API `valueInputOption=RAW` thành công:
  `updatedRange=Sheet1!A1:F795, updatedCells=4770`, clear phần thừa
  `A796:F1000`. Đối chiếu read-back với `LOCALE.tsv`: **795 dòng, 0 dòng khác
  biệt, 0 ô lỗi** (7 ô `#ERROR!` cũ do câu bắt đầu bằng dấu `+` bị hiểu là
  công thức đã được sửa bằng RAW).
- Xung đột khi push: remote `main` đã tiến lên 3 commit của cửa sổ làm task
  blog (PRM-206) trong lúc task này chạy. PRM của task này đổi từ 206 sang
  **207** để tránh trùng; cherry-pick vào worktree sạch, resolve conflict
  duy nhất ở `coding.md` bằng cách giữ cả hai mục nhật kí (mục mới nhất lên
  trên), push từ worktree nên working tree chính (đang chứa thay đổi dở của
  cửa sổ khác) không bị đụng vào. Đồng thời sửa dòng PRM-206 vừa append trong
  Prompt Archive thành PRM-207 trước khi commit lên remote.

## Giải pháp & Kiến trúc

Phương án A đã được admin duyệt: Admin Zone luôn hiển thị tiếng Việt bất kể
`locale` toàn cục.

1. `AdminZoneView.tsx`: ép `locale = 'vi'` ở đầu component (mọi ternary
   `isVi`/`locale==='vi'` phía dưới và `locale` truyền xuống tab con đều nhận
   `vi`); `pick` trả nhánh `vi`.
2. 11 tab con thuộc scope gốc: đổi định nghĩa `pick` từ `(text) => text.en`
   sang `(text) => text.vi`.
3. Dịch 28 chuỗi hard-code EN ở `AdminDirectAdsTab.tsx` (12 toast +
   placeholder/title/aria-label) và 1 placeholder ở `AdminTechBlogTab.tsx`,
   giữ nguyên mọi `${...}` và thuật ngữ kỹ thuật (`API`, `quota`, `slug`,
   `AdSense`...). Ba dòng cố tình giữ tiếng Anh được ghi trong TSV: placeholder
   ví dụ đường dẫn `/, /templates`, placeholder ví dụ tiêu đề tiếng Anh, và
   ví dụ tên công nghệ cho ô tags.
4. Sửa 11 chỗ lệch glossary trong `AdminZoneView.tsx` (vd `Về workspace` →
   `Quay lại workspace`, bỏ ngoặc tiếng Anh xếp chồng như
   `Nhật ký kiểm toán (Audit Log)` → `Nhật ký kiểm toán`).
5. Không đụng `AdminMonetizationFunnelTab.tsx` (task ở cửa sổ khác), không
   đổi logic/API/schema, không thêm route/binding nào.

## Kiểm chứng & Bài học

- `node scripts/audit-locale.mjs` trên 12 file đã chạm: **0 vi phạm**.
- `npm run lint` (`tsc --noEmit`): PASS. `npm run build`: PASS (chỉ cảnh báo
  chunk > 500 kB có từ trước).
- Runtime bằng vite preview + curl: `/`, `/admin`, `/admin/users`,
  `/admin/ads` đều HTTP 200 (shell SPA); bundle chứa bản Việt mới và không
  còn toast tiếng Anh cũ. Kiểm tra visual trong browser cần đăng nhập Admin
  SSO nên ghi SKIP kèm lý do — admin đã kiểm tra giao diện trực tiếp và duyệt.
- Đồng bộ Google Sheet verify bằng đọc lại toàn bộ `Sheet1!A1:F795` và so
  sánh từng ô với `LOCALE.tsv`: khớp 100%.
- Quy trình sau task theo `AGENTS.md`: cập nhật `coding.md` bằng
  `scripts/update-coding.mjs` trong worktree sạch (tránh lẫn diff của cửa
  sổ khác đang làm dở trong working tree chính), append dòng PRM-207 vào
  Prompt Archive của Google Sheet Claude-Prompt Collection, commit kèm
  `[PRM-207]` và push thẳng `main`.

Bài học chính: (1) khi nhiều cửa sổ cùng sửa một repo, cấp phát PRM phải đối
chiếu cả `git log` lẫn sheet và xử lý push bằng worktree thay vì đụng working
tree đang có thay đổi dở; (2) ghi dữ liệu lên Google Sheets phải dùng
`valueInputOption=RAW` nếu nội dung có thể bắt đầu bằng `+` hoặc `=` nếu không
sẽ thành công thức lỗi; (3) CLI `gsheets` tối giản chỉ có `append` — ghi đè
cần gọi thẳng Sheets API bằng cùng bộ credential của CLI.
