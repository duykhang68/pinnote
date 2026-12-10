# Nhật kí lập trình: gỡ thanh desktop utility bar thứ hai, gộp Sync vào Header chính [PRM-166]

## Vấn đề

Ở desktop ≥1024px, ngay phía trên Header chính xuất hiện một thanh bar thứ hai cao 44px chứa 6 nút điều hướng, pill trạng thái đồng bộ và nút tài khoản. Hàng nút `whitespace-nowrap` cộng pill Sync ép `min-w-[168px]` khiến cụm phải tràn và cắt chữ ở vùng 1024–1280px, đồng thời mọi mục trong bar đều trùng với lối vào ở Footer, Account Menu hoặc workspace.

## Điều tra & Terminal Log

Truy vết chỉ đọc trước khi sửa — toàn bộ bar là một `<div data-sticky-header="true">` inline trong `src/App.tsx:3575-3725`:

```
grep setSyncModalOpen            -> bar (3672) + Account Menu (3957) + workspace sync bar (4208) + Pane 1 (4369); modal mount duy nhất 5479
footer links                     -> templates/guides/user-guide/blog/extension/api đủ cả 6 (App.tsx:5154-5203)
account menu                     -> Sync Center đủ trạng thái chữ (3952-3984), nút account ở Header chính (3845)
smartJump offset                 -> đo trực tiếp DOM [data-sticky-header] (smartJump.ts:36-49), không hard-code 44px
heads-up đối chiếu production    -> chuỗi "3f · 132w" không có trong HEAD; số liệu folders/words nằm ở Workspace Summary Pane 2 (4702-4727)
```

Kết luận điều tra: không mục nào chỉ tồn tại duy nhất trong bar; chi phí duy nhất của việc gỡ là mất hàng điều hướng luôn-hiện trên desktop.

## Giải pháp & Kiến trúc

- Bar chỉ còn render ở tab `focus` (ẩn bằng class `hidden` ở mọi tab khác, `display:none` bị `smartJump` bỏ qua sẵn) — shell `/focus` giữ nguyên tuyệt đối, đúng guardrail không sửa `/focus`; `FocusCanvas.tsx` diff rỗng.
- Header chính đổi `lg:top-[44px]` có điều kiện theo tab: `focus` giữ `44px`, mọi tab khác về `lg:top-0`. Không sửa `smartJump.ts` vì offset được đo lại từ DOM.
- Thêm nút Sync icon cố định `44×44` cạnh nút Account trong Header chính (ẩn dưới breakpoint `sm` để không ép ticker): màu nền/icon theo trạng thái sync như pill cũ, click mở nguyên `SyncStatusModal`; chữ trạng thái đầy đủ giữ ở Account Menu và workspace sync bar. Kích thước cố định → `CLS = 0`, hết tràn chữ vì hàng 8 nút biến mất.
- Lần sửa đầu dùng bọc điều kiện `{activeTab === 'focus' && …}` khiến `tsc` báo lỗi narrowing TS2367 hàng loạt trong khối bar; chuyển sang ẩn/hiện bằng class thì sạch lỗi mà hành vi giữ nguyên.

## Kiểm chứng & Bài học

```
npx tsc --noEmit                 -> TSC_EXIT:0 (sau khi bỏ điều kiện bọc khối)
node scripts/audit-locale.mjs src/App.tsx -> 0 hard-coded JSX sentence(s)
npm run build:cloudflare         -> OK (33 OG stubs)
git diff --stat                  -> chỉ src/App.tsx (+ coding.md): 40 insertions, 5 deletions
git diff FocusCanvas             -> rỗng
gh run list                      -> Deploy 48674689325 success (headSha fab9fbf)
GET https://shday.app/pricing/   -> 200, <html lang="vi">
bundle production                -> chứa "Open Sync Center & Quick Capture" (nút Sync mới) và top-[44px] (nhánh focus)
```

Bài học: một hàng điều hướng thứ hai chỉ tồn tại được khi nó chứa thứ không có ở nơi khác; khi audit cho thấy trùng lặp 100%, cách gọn nhất là xóa hàng đó và cho tín hiệu trạng thái (Sync) một chỗ đứng nhỏ cố định trong header chính — đồng thời nhớ rằng offset sticky nên luôn đo từ DOM thay vì hard-code chiều cao.
