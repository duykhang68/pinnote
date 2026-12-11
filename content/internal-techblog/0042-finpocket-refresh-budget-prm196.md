# Nhật ký lập trình: Siết ngân sách làm mới của FinPocket [PRM-196]

## Vấn đề

Người dùng phản ánh trang `/finpocket` làm mới 3 giây một lần, quá dày và gây tải cho server, đồng thời yêu cầu soi cách các tính năng khác xử lý nhịp làm mới để áp dụng cho đúng.

## Điều tra & Terminal Log

Trước hết kiểm tra toàn bộ mã nguồn và bundle đang phục vụ production:

```
$ grep -rn "setInterval" src
src/components/NetLogV2View.tsx: 60000
src/components/FinPocketView.tsx: 60000
src/components/PetClubView.tsx: 2000   (poll thanh toán, tối đa 10 lần)
src/components/CheckoutView.tsx: 2000  (poll kích hoạt, tối đa 15 lần)
src/components/RetentionHud.tsx: 1000  (tick UI, heartbeat mạng 30 giây)
src/App.tsx: 60000 / 300_000 / 1000 / 5000
```

Bundle FinPocket trên production:

```
$ curl -s https://shday.app/assets/FinPocketView-*.js | grep -o "setInterval([^)]*)"
setInterval(e,6e4)
```

Không có mốc 3000 nào trong chunk. Trong bundle chính, `3e3` chỉ xuất hiện một lần và là timeout chờ `ack` của kênh messaging, không phải polling. So sánh với các bề mặt khác: NetLog `/hsbc-sao-ke` 60 giây + cache edge 30 giây; quyền lợi tài khoản revalidate 5 phút + khi tab hiện lại; retention gửi heartbeat mỗi 30 giây hoạt động; polling thanh toán 2 giây nhưng bị giới hạn số lần và chỉ chạy trong cửa sổ quay về từ checkout.

Dù nhịp thực tế đã là 60 giây, vẫn còn ba điểm có thể siết: mỗi lần cửa sổ được focus là một lần gọi API, không có chặn gọi trùng khi request đang chạy, và mỗi lần refresh nền lại đặt `loading` khiến toàn bộ số liệu bị thay bằng skeleton trong lúc chờ GAS.

## Giải pháp & Kiến trúc

- `FinPocketView`: thêm `loadingRef` (return sớm nếu đang tải), `lastLoadAtRef` (mốc lần tải gần nhất) và `hasLoadedOnceRef`. Interval 60 giây với gap tối thiểu 55 giây; focus chỉ refetch nếu đã quá 30 giây và tab đang hiển thị. Nhờ vậy alt-tab liên tục không thể tạo bão request.
- Chỉ lần tải đầu hiện skeleton. Refresh nền giữ nguyên số liệu đang hiển thị; nếu refresh nền thất bại thì giữ dữ liệu cũ thay vì thay cả trang bằng màn lỗi.
- Worker: nâng cache edge của `/api/finpocket/bootstrap` và `/api/netlog/transactions` từ 30 lên 60 giây — khớp nhịp watcher HSBC 1 phút nên không tăng độ trễ cảm nhận đáng kể, nhưng giảm một nửa số lần gọi GAS khi cả hai trang cùng mở.
- `ensureFinpocketTables`: thêm cờ module-level `finpocketTablesReady`, chỉ chạy DDL một lần mỗi isolate và gọi sau bước kiểm tra cache, cắt 4 round-trip D1 khỏi mỗi request (kể cả cache hit).

## Kiểm chứng & Bài học

```
$ npx tsc --noEmit
TSC:0
$ node scripts/audit-locale.mjs src/components/FinPocketView.tsx
[audit-locale] 1 file(s), 0 hard-coded JSX sentence(s)
AUDIT:0
$ npm run build:cloudflare
[cloudflare-pages] OK — base=/ ...
$ grep -o "3e4\|55e3\|6e4" dist/assets/FinPocketView-*.js | sort | uniq -c
   1 3e4
   1 55e3
   1 6e4
$ grep -o "max-age=60" dist/_worker.js | wc -l
2
$ grep -o "max-age=30" dist/_worker.js | wc -l
0
```

Sau deploy, trang `/finpocket` trả 200, chunk `FinPocketView-A9KaDjtV.js` phục vụ đúng các mốc 3e4/55e3/6e4 và API bootstrap trả 401 khi chưa đăng nhập.

Bài học: (1) trước khi sửa theo phản ánh về hiệu năng, phải đo đúng nguồn — bundle production là bằng chứng đáng tin hơn phỏng đoán, và ở đây nhịp thật là 60 giây; (2) dù vậy vẫn có không gian tối ưu thật ở các cạnh: focus không được phép bắn request tùy ý, refresh nền không được làm nhấp nháy dữ liệu, DDL không cần chạy lại mỗi request; (3) cache 60 giây khớp nhịp watcher 1 phút là điểm cân bằng giữa độ tươi và tải GAS — với dữ liệu ngân hàng cập nhật theo email, trễ tối đa một nhịp là chấp nhận được.
