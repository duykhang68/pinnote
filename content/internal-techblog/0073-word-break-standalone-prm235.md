# /word-break chỉ còn game — gỡ toàn bộ phần Ghi chú khỏi trang game [PRM-235]

## Vấn đề

Quy tắc mới: 1 trang = 1 mini app. Nhưng `/word-break` trên màn ≥600px lại không phải trang game riêng. Nó render **workspace Notes**, với game nằm ở Duo Pane 2. Trên màn nhỏ, trang game vẫn còn bộ chọn thư mục và nút "+" ở header, ô "Ghi chú / Tập trung / Sao lưu" ở bottom bar, và nút "Về ghi chú" ngay trong game.

## Điều tra & Terminal Log

- `grep "duoRightMode\|isGameActive\|handleOpenWordBreak" src/App.tsx` cho thấy 4 điểm gắn game vào Notes:
  - khởi tạo state: `initialRoute.tab === 'game' && innerWidth >= VIEWPORT_DUO_MIN_PX` → `{ activeTab: 'notes', duoRightMode: 'break' }`;
  - `onPopState` cũng map `game` → `notes + break`;
  - `handleOpenWordBreak` có nhánh duo;
  - effect đồng bộ URL coi `notes + break` là alias của `/word-break`.
- `isGameActive` tính cả `activeTab === 'notes' && duoRightMode === 'break'`. Bộ chọn Pane 2 có chế độ `break` (Game), và Pane 2 render `miniGameSelector + renderActiveMiniGame()`.
- `WordBreakGame.tsx` có prop `onReturnToNote` và nút "Về ghi chú / Back to Note", cùng 2 câu UX "nằm ở Duo Pane 2 cạnh ghi chú". File này đang chứa thay đổi autofill dở dang của người dùng, nên phải commit chọn lọc:
  - áp cùng script sửa cho bản `origin/main` (để commit) và bản working tree;
  - so diff → `pre-existing autofill diff PRESERVED (98 lines)`.

## Giải pháp & Kiến trúc

- `App.tsx`:
  - bỏ mọi nhánh duo ở trên; `/word-break` luôn là tab `game` ở mọi độ rộng;
  - state cũ `duoRightMode: 'break'` rơi về `'folder'`;
  - bộ chọn Pane 2 của Notes còn 3 chế độ: Thư mục / Tập trung / Công cụ.
- Header trang game: nhãn "Word Break" cố định `w-[108px] sm:w-[182px] h-[44px]`, đúng bằng folder select + nút "+", nên header không xô lệch khi đổi route.
- Bottom bar trang game:
  - `type BottomNavItem` thêm `key/onSelect/isActive/accent`;
  - `gameNavItems` gồm 5 ô: Trang chủ · Giải đố chữ · Giải cứu thú · Pet Club · Pro, cùng lưới 5 cột và chiều cao 58px của PRM-234.
- `WordBreakGame`:
  - bỏ prop + nút "Về ghi chú";
  - viết lại 2 câu UX theo hướng trang game riêng, thời gian chơi để đổi hint/mở khóa thú miễn phí;
  - `showRetentionHud` chỉ còn điều kiện `activeTab === 'game'`.

## Kiểm chứng & Bài học

- `tsc` OK, `vite build` OK, `audit-locale` 0 vi phạm, `arch:check` OK (không đổi route).
- Playwright trên `vite preview`:
  - `/word-break` và `/word-break/labubu` ở 390/780/1280 có `noteEditor: 0`, `folderSelect: false`, `backToNote: false`;
  - nav = `Home|Word Break|Animal Rescue|Pet Club|Pro`;
  - header 52, bottom 58, CLS ≤ 0.0002 (trước đây `/word-break` ở 1280 render 14 ô soạn ghi chú).
  - `/pinnote` giữ nguyên nav Notes.
- Bài học: một route nên ánh xạ đúng một `activeTab`. Alias kiểu "tab A + pane mode B = route C" làm rò UI của mini app này sang mini app khác và làm URL-sync phức tạp.
