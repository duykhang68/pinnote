# FinPocket: khóa CLS ngang + gập khối phụ; hotfix Studio hook-order [PRM-240]

## Vấn đề

Hai sự cố cùng lúc trên production:

1. **`/admin` → Trung tâm nội dung · Studio** hiện "This part of the app could not be loaded" ngay sau refactor điều hướng PRM-239 (`f6f3647`). Các nhánh khác của Admin Zone vẫn mở bình thường.
2. **`/finpocket` bị rộng ngang rồi co đột ngột** khi dữ liệu về: sổ thu chi ban đầu chỉ là skeleton hẹp, khi render xong thì các chuỗi dài (tên ngân hàng, ghi chú giao dịch, chip danh mục) đẩy chiều ngang trang ra rồi co lại; thanh cuộn dọc của danh sách xuất hiện muộn cũng làm khung nhảy kích thước.

## Điều tra & Terminal Log

- Lỗi Studio không phải lỗi chunk: `ChunkErrorBoundary` bắt **mọi** lỗi render, không riêng lỗi tải chunk, nên thông điệp chung che mất nguyên nhân thật.
- Đối chiếu `AdminZoneView.tsx`: PRM-239 thêm hai ref điều hướng
  `subListRef`, `categoryGridRef` bằng `useRef` **sau** các early-return kiểm tra role (pending/unauthorized). Trước refactor component không có `useRef` nào. Hook count vì thế khác nhau giữa lượt render "đang chờ role" và lượt render "đã là admin" → React ném `Rendered more hooks than during the previous render`, boundary bắt và hiện màn hình lỗi.
- `finpocket`: đọc `FinPocketView.tsx` cho thấy danh sách giao dịch đổi ba trạng thái khác khung (`min-h-[240px]` skeleton → `min-h-[160px]` empty → `ul max-h-[560px] overflow-y-auto`), không có `scrollbar-gutter`, nhiều flex item thiếu `min-w-0`, chuỗi dài chỉ có `break-words` mà không có `[overflow-wrap:anywhere]`.
- Đo bằng Chrome DevTools Protocol (Edge headless, preview `vite`):
  `Emulation.setDeviceMetricsOverride` ở 390/780/1280px, so `documentElement.scrollWidth`, bbox của `main`, `#finpocket-summary`, `#finpocket-ledger`, `#finpocket-utility` tại 3 thời điểm: sau mount, sau load dữ liệu, sau mở disclosure.

## Giải pháp & Kiến trúc

- **Studio (AdminZoneView):** di chuyển `subListRef`/`categoryGridRef` lên cùng cụm hook phía trên, trước mọi early-return RBAC; không đổi logic điều hướng. Hook order giờ cố định ở mọi nhánh role.
- **FinPocket khóa chiều ngang:**
  - Page, header, `main`, summary, ledger, aside đều thêm `w-full max-w-full min-w-0`; `main` vẫn `max-w-[1480px]`.
  - Khung sổ thu chi cố định `h-[380px] sm:h-[420px]` + `overflow-y-scroll overflow-x-hidden [scrollbar-gutter:stable]`; skeleton, empty và danh sách dùng **cùng một khung** nên chiều rộng/cao không đổi khi dữ liệu về.
  - Hàng giao dịch: chip ngân hàng `max-w-[112px] truncate`, nội dung `break-words [overflow-wrap:anywhere]`, cột tiền `max-w-[46%] truncate`; filter chuyển thành `w-full sm:w-auto` với nút `flex-1 min-w-0`.
- **Gập mặc định khối phụ (CLS 0):** component `FinCollapsible` phẳng, header cao cố định `44px`, `aria-expanded`, chỉ render body khi mở. Áp dụng cho **Mốc thống kê**, **Ngân sách danh mục** và **Tiện ích & công cụ** (aside); trạng thái meta (mốc thời gian, số checklist `x/4`) luôn hiện trên header. Sổ thu chi vẫn mở sẵn ở vị trí trung tâm.
- Anchor mobile "Tiện ích" mở sẵn aside khi bấm để không cuộn tới khối đang đóng.
- Kết quả file: `AdminZoneView.tsx` +`FinPocketView.tsx` (282 insert / 215 delete phần code) + `coding.md`.

## Kiểm chứng & Bài học

- `npx tsc --noEmit`: pass. `npm run build`: pass (`FinPocketView-lAF3bsoc.js`, 36.14 kB gzip 10.67 kB).
- `node scripts/audit-locale.mjs src/components/AdminZoneView.tsx src/components/FinPocketView.tsx`: 0 vi phạm.
- CDP sau khi ổn định: cả 390 / 780 / 1280px đều `drift = []` — `scrollWidth` trang, bbox summary/ledger/aside và chiều cao khung sổ (380px mobile, 420px tablet/desktop) không đổi giữa lúc mount, lúc có dữ liệu và khi mở/đóng disclosure.
- Bài học:
  1. Hook phải nằm trước mọi `return` có điều kiện; error boundary chung dễ che lỗi hook-order thành "không tải được".
  2. Với danh sách có scroll riêng, phải khóa **một khung cao cố định + gutter cố định** cho mọi trạng thái loading/empty/loaded, nếu không CLS ngang và dọc đều xảy ra.
  3. Disclosure header cao cố định giữ được CLS 0 khi gập/mở mà không cần đo chiều cao động.
