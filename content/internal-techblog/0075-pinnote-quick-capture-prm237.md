# /pinnote ghi chép nhanh — bỏ PANE 2, một nút Lưu + Ctrl/⌘+S + "Đã lưu" [PRM-237]

## Vấn đề

`/pinnote` phải là đúng một mini app: ghi chép nhanh. Thực tế, trước vùng viết có **3 lớp chrome**:
- thanh sync có nút Manual Sync và email;
- dải "PANE 1" gồm Stack/3-Col, trạng thái sync lặp lại lần hai, Export .txt;
- banner gợi ý chơi game.

Bên cạnh còn **PANE 2** với 4 chế độ (Thư mục / Tập trung / Công cụ, trước PRM-235 còn Game), Workspace Summary, Quick JSON Snapshot, Export .txt/.json và Open Theme Switcher. Lại không có nút Lưu rõ ràng: người dùng không biết khi nào ghi chú đã an toàn để rời đi.

## Điều tra & Terminal Log

- `grep -nE "Compact Zero-CLS Workspace Sync Bar|DUO PANE 1|Pane 1 Action Strip|Quiet Natural-Pause|DUO PANE 2" src/App.tsx` cho thấy 5 khối, từ dòng 4334 tới hết tab `notes`.
- Kiểm tra trước khi gỡ để chắc không mất chức năng:
  - export/snapshot có ở `BackupView.tsx` (`handleCreateSnapshot`, `exportNotesAs*`);
  - theme ở `/themes` (link trong SiteFooter);
  - sync ở Sync Center (icon header → modal có `onManualSync`/`onRetryAutoSync`).
- Logic lưu: `updateState` đã gọi `storage.save` ở mọi thay đổi; `handleSaveNow` thì đòi đăng nhập và tự chuyển sang `/auth`, không hợp với một nút Lưu nhanh.

## Giải pháp & Kiến trúc

- Một thanh `h-[56px]` duy nhất:
  - tên thư mục (+ nút xóa nếu thư mục tự tạo);
  - ô trạng thái cố định `w-[132px] sm:w-[196px]`, `aria-live`: "Tự lưu khi gõ" → "✓ Đã lưu · HH:MM", lỗi sync hiện đỏ, bấm để mở Sync Center;
  - nút **Lưu** `w-[88px] h-[44px]`.
- `handleQuickSave`:
  - `updateState(prev => prev)` để ghi ngay bản mới nhất;
  - đã đăng nhập + online thì thêm `saveSubVaultSnapshot` + `flushEditAutoSync(force)`;
  - toast "Đã lưu trên thiết bị này" hoặc "Đã lưu và đồng bộ đám mây";
  - không bao giờ chuyển trang.
- Phím tắt Ctrl/⌘+S (`preventDefault` để chặn hộp lưu của trình duyệt), chỉ khi ở tab `notes`.
- Xóa section PANE 2 và wrapper `duo-split-grid`. Ba ghi chú luôn một cột; chế độ Chia đôi trong từng ghi chú vẫn cho soạn trái, xem trước phải.
- Copy: thay mô tả Pane 1/Pane 2 ở 6 file blog (VI+EN), User Guide, Guides (`seoContent`), trang chủ, PublicDiscovery, mô tả cờ Game trong admin, excerpt blog và ghi chú mẫu.
- `adminStore.ts` commit chọn lọc; thay đổi GSC dở dang của người dùng được giữ nguyên (so diff: PRESERVED).

## Kiểm chứng & Bài học

- `tsc` OK, `vite build` OK, `audit-locale` 0 vi phạm (4 file), `arch:check` OK.
- Playwright 390/780/1280 trên `vite preview`:
  - không còn chữ PANE 2 / Workspace Summary / Quick JSON Snapshot / Open Theme Switcher / Export .txt;
  - gõ chữ rồi nhấn ⌘S thì thanh hiện `Saved · HH:MM`, `barMoved=false`;
  - CLS ≤ 0.0002, overflow-x 0.
- Bài học: luồng "viết → lưu → rời đi" cần một tín hiệu hoàn tất rõ ràng ở vị trí cố định. Autosave âm thầm làm người dùng bất an, còn nhiều nút phụ quanh vùng viết làm loãng mục tiêu chính của trang.
