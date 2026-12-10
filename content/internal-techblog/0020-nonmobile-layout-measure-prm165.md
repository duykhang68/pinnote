# Nhật kí lập trình: Siết độ dài dòng đọc cho PC, tablet và Duo [PRM-165]

## Vấn đề

Ở màn hình rộng 1536px trở lên, prose dài trong shell 1100px bị dàn thành những dòng quá dài khó đọc, và link trong Markdown dùng `break-all` khiến việc ngắt từ không tự nhiên. Đồng thời cần chắc chắn các thay đổi mobile-first ở PRM-164 không làm hồi quy layout tablet/Duo/desktop.

## Điều tra & Terminal Log

Shell đã được cap sẵn ở `lg:max-w-[1100px]` trong `App.tsx` và `SiteLayout`, nhiều đoạn prose đã có measure 62–72ch (subtitle, Inner Peace, Brand Identity) — vấn đề còn lại nằm ở thân bài Blog, User Guide và link Markdown (`MarkdownRenderer.tsx` dùng `break-all`). `SponsorBanner` kiểm tra thấy đã có sẵn `min-w-0 flex-1` nên không sửa thừa.

## Giải pháp & Kiến trúc

Giữ nguyên cap shell 1100px (nó là nhịp kiến trúc đúng, không nới rộng), bọc thân bài Blog trong `max-w-[75ch]`, thêm `max-w-[75ch]` cho paragraph của `BilingualBlock` trong User Guide, và đổi link Markdown từ `break-all` sang `[overflow-wrap:anywhere]` để chỉ ngắt khi token thật sự dài. Heading balance và paragraph pretty áp dụng toàn cục từ PRM-164 giúp mọi viewport tránh orphan.

## Kiểm chứng & Bài học

`tsc --noEmit` 0 lỗi, `audit-locale` 0 vi phạm, build xanh với chunk chính giữ ở 1.123MB. Bài học: trên màn rộng, lỗi đọc khó chịu nhất không nằm ở bề rộng shell mà ở độ dài dòng bên trong — siết measure theo `ch` ở prose là sửa đúng chỗ và không ảnh hưởng mobile.
