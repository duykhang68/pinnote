# Xoá hero, banner Pro vàng và dark CTA khỏi trang chủ — PRM-165

## Vấn đề

Trang chủ `/` (landing `HomeLandingView`) có ba khối CTA lớn xếp chồng: hero trắng
"Notes at the speed of thought." kèm tag PWA + Chrome Extension và hai nút bấm, ngay
bên dưới là banner vàng PinNote Pro (khi tài khoản đã Pro thì hiện "You are already on
Pro."), và ở cuối trang là dải đen "Start writing in seconds.". Người dùng yêu cầu xoá
sạch cả cụm hero/CTA này khỏi codebase mà không vỡ các section xung quanh, giữ nhịp
layout và CLS = 0, không đụng `/focus`.

## Điều tra & Terminal Log

Cả hai chuỗi đặc trưng đều nằm trong một file duy nhất:

```text
$ grep "Notes at the speed of thought|PINNOTE PRO|You are already on Pro" src/
src/components/HomeLandingView.tsx:32  heroTitle: 'Notes at the speed of thought.'
src/components/HomeLandingView.tsx:44  proActiveTitle: 'You are already on Pro.'

$ grep "Start writing in seconds|Compare Pro plans" src/
src/components/HomeLandingView.tsx:87-90  finalTitle / finalBody / finalCtaNotes / finalCtaPro
```

Đọc toàn bộ `HomeLandingView.tsx` (506 dòng) xác định cấu trúc: header cố định 56px →
hero (280–314) → banner Pro vàng (316–340) → Products (342–372) → features → layouts →
ecosystem → dark Final CTA (458–484) → footer chuẩn (487–503). Prop `isPro` chỉ dùng cho
banner vàng (khai báo 176, destructure 187, biến phái sinh 204–206, điều kiện 326);
caller ở `App.tsx:3540` truyền `isPro={isPro}`. Hero chứa `<h1>` duy nhất của trang.

Hai quyết định được chốt với người dùng trước khi code: (1) nâng tiêu đề Products thành
H1 duy nhất để không mất heading cấp cao nhất; (2) banner vàng và banner đen đều xoá
toàn bộ, footer chuẩn giữ nguyên.

Nguy cơ nhịp layout đã được tính trước: sau khi cắt, Ecosystem (`border-b`) sẽ đứng liền
footer (`border-t`, cùng màu `#DADCE0`) tạo đường kẻ đôi 2px — phải bỏ `border-t` của
footer. Phía trên, Products đã có `py-10 sm:py-12` nên header đứng liền trước vẫn đủ
khoảng thở, không cần cộng padding.

## Giải pháp & Kiến trúc

Chỉ sửa hai file (`HomeLandingView.tsx`, `App.tsx`), tổng −140/+2 dòng:

- Xoá hero section, toàn bộ banner Pro vàng và dark Final CTA; không để lại section
  rỗng giữ chỗ nên không phát sinh CLS.
- Xoá toàn bộ copy keys `hero*`, `pro*`, `final*` đối xứng ở cả `en` và `vi` trong
  `LANDING_COPY` — không sót chuỗi cứng, không chồng VI+EN.
- Xoá biến phái sinh `proTitle/proBody/proCta` và prop `isPro` khỏi interface,
  destructure và điểm truyền ở `App.tsx`. Các prop `onOpenNotes`/`onOpenPro` giữ nguyên
  vì header, product cards và footer Pricing vẫn dùng.
- Đổi `<h2>` của `productsTitle` thành `<h1>`, giữ nguyên toàn bộ class.
- Bỏ `border-t` của footer để chỉ còn một đường kẻ duy nhất với Ecosystem.
- Icon `Crown`/`ArrowRight` không xoá khỏi import vì vẫn dùng ở header, Products và
  Ecosystem — đã grep xác nhận trước khi kết luận.

## Kiểm chứng & Bài học

```text
$ node scripts/audit-locale.mjs src/components/HomeLandingView.tsx src/App.tsx
[audit-locale] 2 file(s), 0 hard-coded JSX sentence(s)

$ npx tsc --noEmit        → exit 0
$ npm run build           → ✓ built (chỉ cảnh báo chunk-size có từ trước)

$ grep -rq "Notes at the speed of thought" dist/assets/index-*.js → ABSENT_HERO
$ grep -rq "Start writing in seconds"       dist/assets/index-*.js → ABSENT_FINAL
$ grep -rq "You are already on Pro"         dist/assets/index-*.js → ABSENT_PRO
$ git diff --name-only | grep -i focus      → FOCUS_UNTOUCHED
```

Bài học: xoá một section tưởng đơn giản nhưng luôn rà ba lớp đi kèm — copy keys hai
locale (để lại key chết là nợ song ngữ), prop/biến phái sinh chỉ phục vụ section đó
(để lại sẽ thành dead code hoặc lỗi unused), và ngữ nghĩa heading/SEO (hero chứa H1 duy
nhất nên phải có phương án thay thế trước khi xoá). Kiểm tra border kề nhau cũng cần làm
vì hai section liền kề cùng khai báo đường kẻ sẽ nhân đôi độ dày mà mắt thường khó thấy.

<!-- production-links-footer -->
