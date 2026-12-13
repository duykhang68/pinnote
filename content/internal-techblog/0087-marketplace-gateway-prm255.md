# Trang chủ shday.app: một redirect không nằm trong code

## Vấn đề

`https://shday.app/` chuyển sang `/pinnote` thay vì hiện Life App Marketplace. Yêu cầu: bỏ redirect, giữ PinNote là app chủ lực, `/focus` là của PinNote, Focus Garden của ShDay đổi tên thành `/inner-peace`.

## Điều tra & Terminal Log

```text
HEAD https://shday.app/              301  location: https://shday.app/pinnote
HEAD https://shday.app/changelog.md  301  location: /changelog
HEAD https://developer.shday.app/?zz=1  301  location: https://shday.app/pinnote?zz=1
```

`_redirects` của Pages trả location tương đối. Redirect ở `/` trả location tuyệt đối và áp cả `developer.shday.app`, host do Worker `stillhere` phục vụ. Vì vậy nguồn là rule cấp zone trên Cloudflare, không phải hai repo. Sửa code không gỡ được nó.

Repo `shday` vẫn có Marketplace ở `/`, nhưng apex đã thuộc Pages `pinnote` nên các mini-app trên `shday.app` rơi vào SPA của PinNote.

## Giải pháp & Kiến trúc

- `worker/gateway.ts`: PinNote giữ trang, file và API của mình; phần còn lại chuyển sang `stillhere` qua service binding `SHDAY`.
- `_routes.json` loại trừ các trang PinNote nên chúng vẫn là file tĩnh.
- Namespace `/api` dùng chung: PinNote trả lời trước, gặp 404 thì hỏi `stillhere`.
- Repo `shday`: đổi `/focus` thành `/inner-peace`, thêm thẻ PinNote chủ lực và các thẻ còn thiếu, bỏ route apex.

## Kiểm chứng & Bài học

- `shday`: `npm run check` 1778/1778. GitHub Actions không khởi chạy vì lỗi thanh toán tài khoản, nên deploy bằng `wrangler deploy`.
- `pinnote`: CI xanh. `/inner-peace`, `/chill`, `/wallet` do `stillhere` trả; `/pinnote`, `/focus`, `/api/health` vẫn của PinNote.
- `/` vẫn 301 cho tới khi tắt rule trên Cloudflare.
- 30 đường dẫn mini-app trả 503 vì đang bật bảo trì từ trước.

Bài học: trước khi sửa redirect, so header `location` giữa các host để biết tầng nào phát ra nó.
