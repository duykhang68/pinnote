# Nhật ký lập trình: NetLog V2 lên production theo 5 stage deploy gate — GAS, Worker proxy, SSO/Polar dùng chung [PRM-182]

## Vấn đề

Yêu cầu triển khai end-to-end NetLog (V2) tại `https://shday.app/net-log-v2` với execution mode bắt buộc từng stage: build → deploy Cloudflare → verify live → dừng chờ xác nhận, không gộp stage. Ba điểm prompt gốc lệch thực tế repo phải chốt trước khi code: repo chạy thẳng branch `main` (không có `master`); token GAS không thể nằm trong bundle frontend (`VITE_*` lộ công khai) nên phải quyết theo kiến trúc thật; SSO/Polar phải dùng hạ tầng sẵn có của shday.app thay vì dựng mới. Ràng buộc cứng: zero mock/fallback data (empty state thật `0 ₫`), zero dev artifacts trong UI, `/focus` và legacy routes không đụng.

## Điều tra & Terminal Log

Audit ban đầu xác nhận cơ chế thật của repo: SPA Vite tự route bằng `parseLocationRoute()`/`buildPathForTabInternal()` trong `src/lib/seoEngine.ts`, tab khai báo ở `src/types/notes.ts` (`NavTab`), render theo `state.activeTab` trong `App.tsx` với lazy view theo pattern `PetClubView` (nhận `isSignedIn`, `onSignInGoogle`, entitlement). Worker (`worker/index.ts`) đã có sẵn `verifyIdentity` (Bearer Firebase ID token, cùng check với Polar checkout), helper `err()` song ngữ và `json()` no-store — đúng chỗ để gắn proxy. Frontend gọi API có auth theo pattern `polarClient.ts` (`getFirebaseIdToken()` + `Authorization: Bearer`). Grep kiểm chứng repo không có customer-portal endpoint cho Polar, nên nút gói phải về `/pricing` dùng chung.

Hai lần kiểm tra tự bắt lỗi trong phiên: (1) `tsc` báo lỗi narrowing type trong `netlogClient.ts` ở lần build đầu của Stage 4 — đã sửa kiểu wire response trước khi commit; (2) `audit-locale` báo false-positive trên ternary chuỗi dấu `+`/`-` trong `formatSignedVnd` và 5 dòng type-signature có từ trước trong `worker/index.ts` (đã đối chiếu bản HEAD: đúng 5 dòng cũ, handler mới thêm 0 vi phạm). `node --check` không đọc đuôi `.gs` nên đã copy sang `.js` để kiểm tra cú pháp GAS.

## Giải pháp & Kiến trúc

Quyết định kiến trúc trung tâm: **GAS URL/token là Pages secret phía Worker, frontend không bao giờ thấy token.** `GET /api/netlog/transactions` trong Worker bắt buộc Bearer Firebase → gắn token server-side → gọi GAS Web App (`redirect:'follow'` cho 302 của GAS). Thiếu secret trả `configured:false` + summary 0 để UI hiện empty state thật. Nhờ vậy Sync Settings không có form nhập token (trái prompt gốc nhưng đúng mô hình Polar/Paid API của dự án): chỉ hiển thị trạng thái kết nối, lần đồng bộ cuối, nút Làm mới và điều hướng gói.

Năm stage, mỗi stage một commit push `main` + một deploy gate riêng: Stage 1 route + shell + types + empty state; Stage 2 SSO + Polar entitlement; Stage 3 `gas/Code.gs` (`ensureSheetSchema`, `ingestBankEmails` với Lock + Set dedupe theo `Message_ID`, `split('|')`/`slice(3)`, regex fallback, trigger 5 phút, `doGet` token + KPIs) + `gas/README.md` + proxy Worker; Stage 4 API client + binding KPI/ledger thật + skeleton CLS=0 + banner lỗi đỏ/retry; Stage 5 filter Tất cả/Tiền vào/Tiền ra + search tức thì trên `Raw_Content` + đếm kết quả + audit cuối. Lỗi `PRM-182` được giữ xuyên suốt 5 stage, Sheet/`coding.md`/techblog đóng một lần ở Stage 5 để tiết kiệm quota theo thỏa thuận.

## Kiểm chứng & Bài học

Bằng chứng thật từng gate: Stage 1 route trả 200 sau deploy (run `48783630555` success); Stage 2/3/4 các run `48783854243`, `48784090683`, `48784454684` đều success nối tiếp; API production chưa đăng nhập trả `401 AUTH_REQUIRED` đúng thiết kế proxy; bundle local chứa chuỗi empty-state thật. Audit cuối Stage 5: `tsc` xanh, `audit-locale` 6 file UI = 0 vi phạm, grep `mock|sample|demo` và `rounded|shadow` trong component = 0 kết quả, diff từng stage chỉ gồm file NetLog (không đụng `/focus`/legacy). Push một số stage bị remote đi trước bởi commit changelog tự động dạng `[skip ci]` — xử lý bằng fetch + rebase sạch, không force-push.

Bài học: (1) prompt viết theo stack tưởng tượng (`VITE_TOKEN`, branch `master`, form token trong UI) phải được đối chiếu với kiến trúc bảo mật thật của repo trước khi code — quyết định đặt token phía server đổi cả Stage 3 lẫn Stage 4; (2) deploy gate từng stage giúp bắt lỗi sớm ở tầng rẻ nhất (lỗi type ở Stage 4 được chặn trước commit nhờ `tsc`, không phải chờ CI fail); (3) empty state thật là một tính năng, không phải thiếu sót — KPI `0 ₫` + ledger trống đúng chuẩn production, và là trạng thái mặc định trung thực khi GAS chưa cấu hình secret.
