# Nhật kí lập trình: thêm 3 banner CTA sản phẩm nổi bật lên trang chủ [PRM-155]

## Vấn đề

Prompt [PRM-155] (Add 3 Featured Product CTA Banners on https://shday.app/) đã nằm chờ sẵn trên Prompt_Archive — cùng nội dung với bản trùng PRM-171 — nhưng chưa từng được thực thi: landing trang chủ `src/components/HomeLandingView.tsx` chỉ có 1 Pro CTA banner và khối Final CTA, không có banner riêng dẫn tới 3 sản phẩm nổi bật PinNote (/pinnote), Word-Break (/word-break), Pet Club (/pet-club).

## Điều tra & Terminal Log

```
gsheets Prompt_Archive (quét banner/CTA/trang chủ) -> PRM-171 row11 + PRM-155 row24, cùng nội dung, trạng thái "Sẵn sàng chạy"
git log --grep=PRM-171 -> rỗng; git log --grep=PRM-155 -> Inner Peace port [PRM-155] (khác việc, hệ số sheet lệch git)
grep banner/CTA HomeLandingView.tsx -> chỉ Pro CTA banner (dòng 290) + Final CTA (400)
NavTab (src/types/notes.ts) -> notes = /pinnote, game = /word-break (routeTracking.ts:71), pet-club = /pet-club
HomeLandingView props (App.tsx:3532) -> onOpenNotes=navigateToTab('notes'), onNavigate=navigateToTab(tab)
```

Việc thi hành được xếp hàng theo chỉ đạo của người dùng: đợi các tiến trình khác (lượt quét Accessibility/Lighthouse đang dở với ~47 file bẩn, [PRM-169] Lights restore, [PRM-170] English-first copy) commit xong và deploy xanh rồi mới làm. Tại thời điểm bắt đầu: working tree sạch, HEAD `dff1877`, deploy mới nhất success.

## Giải pháp & Kiến trúc

Chỉ sửa `src/components/HomeLandingView.tsx` (+58 dòng), đặt section mới ngay sau Pro CTA banner:

- Ba banner dùng lại cơ chế điều hướng SPA sẵn có — PinNote qua `onOpenNotes()` (`/pinnote`), Word-Break qua `onNavigate('game')` (`/word-break`), Pet Club qua `onNavigate('pet-club')` — không thêm route hay logic mới.
- Mỗi banner là một `<button>` toàn thẻ với handler `openProduct(target)`, icon lucide (StickyNote / Puzzle / PawPrint) gắn `aria-hidden="true"`, viền accent trên 4px theo màu sản phẩm (`#4285F4` / `#137333` / `#B06000` qua inline `borderTop` để chắc chắn hiển thị), `border-radius: 0`, `box-shadow: none`.
- Chiều cao khóa cứng `min-h-[168px]` + CTA ghim đáy bằng `mt-auto` để `CLS = 0` cả khi đổi locale; lưới 1 cột trên mobile, 3 cột từ `md`.
- Copy thêm theo cặp song ngữ trong `LANDING_COPY` (EN trước, VI sau, chọn đúng một ngôn ngữ theo `locale` — mặc định EN, VI qua toggle), không chuỗi xếp chồng.

## Kiểm chứng & Bài học

```
npx tsc --noEmit -> TSC_OK
node scripts/audit-locale.mjs src/components/HomeLandingView.tsx -> 0 hard-coded JSX sentence(s)
grep rounded-/shadow- HomeLandingView.tsx -> 0 matches
npm run build -> ✓ built; bundle index chứa "Three ways to use PinNote today." (EN) và "Khám phá Pet Club" (VI)
git diff -> chỉ HomeLandingView.tsx + coding.md; FocusCanvas.tsx không đụng
git push lần 1 bị remote từ chối (bot changelog cd2bb04 vừa lên) -> rebase sạch lên origin/main -> push 0741c06
gsheets append PRM-171 -> Claude-Prompt Collection!A20:H20
```

Bài học: khi hệ số PRM trên Sheet (hàng chờ tới 178) lệch với git (tới 170), commit nên mang cả mã nguồn prompt trên Sheet ([PRM-155]) lẫn mã tuần tự tiếp theo của git ([PRM-171]) để tracker đối chiếu đúng việc đã chạy, và push vào `main` nhiều tác nhân song song thì rebase lên bot-commit mới là đủ — không cần merge commit thừa.
