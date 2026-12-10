# Nhật kí lập trình #5: Hotfix bảo mật PRM-146 — /focus không còn rò note thật sau lưng paywall

Một lỗ rò dữ liệu nghiêm trọng bị phát hiện ngay trước ngày mở bán: đăng nhập tài khoản Pro, viết ghi chú trong `/focus`, đăng xuất — rồi mở `/focus` dưới dạng khách chưa đăng nhập, nội dung ghi chú riêng vẫn nằm trong DOM sau lớp paywall mờ. Người dùng không nhìn rõ bằng mắt thường, nhưng bất kỳ ai mở DevTools cũng đọc được toàn bộ. Bài này ghi lại cách vá tận gốc ở cả ba tầng: render, lưu trữ và kiểm chứng backend.

## 1. Vấn đề — Problem

`FocusCanvas` khi chưa có Pro chỉ phủ một lớp `frosted-paywall` mờ lên trên giao diện đã render sẵn. Bên dưới lớp mờ đó, mọi thứ của người dùng trước vẫn hiện diện đầy đủ trong DOM: tên thư mục thật trong `<select>`, tiêu đề ghi chú trong ô input, toàn bộ nội dung trong editor và cả bản preview, thậm chí số từ/ký tự của ghi chú thật ở footer. Paywall mờ chỉ chặn mắt, không chặn dữ liệu.

Gốc rễ sâu hơn nằm ở tầng lưu trữ: toàn bộ trạng thái ứng dụng (gồm mọi ghi chú) được lưu trong **một khóa localStorage toàn cục** `sticky_notes_pro_state_v1`, nạp lại bất kể ai đang đăng nhập. Tài khoản B (hoặc khách) trên cùng trình duyệt sẽ đọc đúng bucket của tài khoản A vừa rời đi. Hai lỗi độc lập cộng hưởng thành một kịch bản rò rỉ hoàn chỉnh: dữ liệu không bị xóa khi đăng xuất, và bề mặt nhạy cảm nhất lại mount nó lên ngay cả khi đã khóa.

## 2. Điều tra & Terminal Log — Investigation

Đọc trọn `FocusCanvas.tsx` cho thấy paywall chỉ là nhánh render cuối cùng (`{!isPro && <div className="absolute inset-0 …frosted-paywall">}`) trong khi toàn bộ cây giao diện phía trên nó dùng trực tiếp `folders`/`note` thật truyền từ `App`. Không có bất kỳ điều kiện nào thay dữ liệu mẫu khi khóa — kể cả ở bản compact trong Duo Pane 2.

Ở tầng lưu trữ, `storageAdapter` dùng đúng một key cho localStorage và một key gương cho `chrome.storage.local`; `loadSync()` lúc khởi động nạp bucket đó bất kể định danh. Handler đăng xuất (`handleGoogleSignOut`) chỉ gọi `signOutGoogleSSO()`, đóng menu và phát broadcast — không xóa state ghi chú, không xóa khóa lưu trữ, và câu toast còn khẳng định ngược lại rằng “ghi chú cục bộ vẫn an toàn trên thiết bị”. Trong khi đó bản thân câu khẳng định đó chính là mô tả của lỗ rò.

Kiểm tra backend để khẳng định phạm vi: worker bảo vệ `/api/v1/vault` và `/api/v1/media` bằng `verifyIdentity` (401 khi chưa xác thực, lọc theo `google_sub` của phiên), `/api/auth/me` từ Bài #4 cũng 401 với khách, các route admin trả 401/403 độc lập; phía origin `server.ts`, endpoint download cũng qua `requireGoogleSession`/`requireAdminSession`. Tức là rò rỉ là **thuần client-side** — vá đúng hai tầng render + storage là đóng kín được, không cần thay đổi hợp đồng API.

## 3. Giải pháp & Kiến trúc — Solution & Architecture

### 3.1 Render guard: chưa phải Pro đã xác thực thì không bao giờ mount note thật

`FocusCanvas` giờ tự thay toàn bộ dữ liệu hiển thị bằng một **thư mục mẫu tĩnh** (`focus-demo`) khi `!isPro`: tên thư mục mẫu, ba slot mẫu với nội dung generic theo locale (“Bản xem trước mẫu… Nội dung thật của bạn không hiển thị ở đây khi chưa mở khoá Pro”). Mọi handler sửa (đổi thư mục, tiêu đề, nội dung, tick todo) đều bị chặn khi khóa, nên lớp demo không thể ghi ngược vào state thật dù người dùng thao tác. Khung hình, header, footer đếm từ giữ nguyên nguyên trạng — paywall vẫn phủ đúng chỗ cũ, chỉ khác là phía dưới nó nay chỉ còn dữ kiện mẫu công khai.

Ở tầng `App`, cả hai điểm mount `FocusCanvas` (tab `/focus` đầy đủ và bản compact trong Duo Pane 2) đều truyền `isPro={Boolean(googleProfile) && isPro}`: khách chưa đăng nhập luôn rơi vào nhánh demo kể cả khi thiết bị còn license cục bộ — đúng tinh thần “chưa xác thực thì không mount dữ liệu thật”.

### 3.2 Storage khóa theo user + xóa sạch khi đăng xuất

`storageAdapter` chuyển sang bucket theo chủ sở hữu: `sticky_notes_pro_state_v1:<googleSub>` cho từng tài khoản, `:guest` cho khách. Bucket toàn cục cũ được migrate **một lần duy nhất vào guest** rồi xóa khóa cũ — tuyệt đối không gán dữ liệu cũ cho tài khoản đăng nhập tiếp theo. `App` theo dõi owner hiện tại: mỗi lần định danh thay đổi (đăng nhập, đăng xuất, chuyển tài khoản) là nạp bucket của đúng chủ đó vào state (giữ tab hiện tại để không nhảy điều hướng). Đăng xuất chủ động thì xóa sạch bucket của tài khoản vừa rời khỏi cả hai backend (localStorage + chrome.storage) trước khi chuyển về guest; ghi chú đã đồng bộ lên cloud vault vẫn khôi phục được khi đăng nhập lại, còn dữ liệu cục bộ của tài khoản đã rời máy thì không còn dấu vết để phiên khách đọc trộm.

### 3.3 Luật vận hành mới trong AGENTS.md

Phiên này cũng khóa một rule quy trình ghi đè các ủy quyền trước: code xong → đạt chuẩn kiểm tra (song ngữ, `tsc`/`build`, audit liên quan xanh) → **được duyệt tự deploy** thẳng `main` và **không cần watch CI**; kiểm chứng sau push chỉ một cú GET nhẹ. Rule cũ dạng “hỏi trước với thay đổi lớn” bị thay thế tường minh, lệnh dừng trực tiếp trong phiên vẫn thắng.

## 4. Kiểm chứng & Bài học — Verification & Takeaways

**Đã kiểm chứng trong phiên:** `tsc --noEmit` exit 0; `npm run build` và `build:cloudflare` xanh; `audit-locale` trên `FocusCanvas.tsx` + `storageAdapter.ts` báo 0 vi phạm (mọi chuỗi mới qua `pick` VI/EN). Kiểm chứng kịch bản rò rỉ bằng cấu trúc code: ở trạng thái guest/chưa Pro, cây DOM của Focus chỉ còn dữ liệu từ `focus-demo` — không còn đường nào để tên thư mục, tiêu đề, nội dung hay số đếm thật lọt vào, kể cả qua props. Backend đối chiếu trực tiếp trong mã nguồn worker/origin như mục 2 đã ghi. (Việc mở DevTools xác nhận bằng mắt trên trình duyệt thật vẫn khuyến nghị thực hiện một vòng trước giờ mở bán — môi trường phiên này không có trình duyệt tự động để chụp DOM.)

**Bài học rút ra:**

1. **Paywall mờ không phải kiểm soát truy cập.** Ẩn dữ liệu bằng lớp phủ thị giác mà vẫn mount dữ liệu thật trong DOM là tự lừa mình — dữ liệu nhạy cảm chỉ được an toàn khi nó không được render, không được truyền xuống, không nằm trong props.
2. **Đăng xuất phải kết thúc vòng đời dữ liệu cục bộ của tài khoản đó.** State trong bộ nhớ, bucket lưu trữ và cache role là ba nơi cùng phải chuyển chủ hoặc xóa; sót bất kỳ nơi nào cũng tạo đường đọc trộm cho phiên kế tiếp trên cùng máy.
3. **Key lưu trữ toàn cục là nợ bảo mật tích lũy.** Ngay cả khi app “chỉ có một người dùng”, khóa theo định danh từ đầu rẻ hơn nhiều so với một phiên hotfix trước ngày mở bán; migrate bucket cũ vào guest (thay vì gán cho người đăng nhập tiếp theo) là lựa chọn an toàn duy nhất khi không biết bucket cũ thuộc về ai.
4. **Kiểm chứng bảo mật bằng kịch bản tái hiện tường minh.** “Đăng nhập → ghi chú bí mật → đăng xuất → mở lại bằng khách → tìm chuỗi bí mật trong DOM” là một bài kiểm tra một dòng tư duy, và nó bắt được cả hai tầng lỗi (render lẫn storage) trong một kịch bản duy nhất.

Phiên hotfix khép lại bằng một commit bảo mật gắn `[PRM-146]` để tracker tự cập nhật dòng trạng thái trong `Prompt_Archive`, cùng một commit tài liệu khóa rule tự-deploy không-watch vào `AGENTS.md` — để những phiên khẩn cấp sau này đi thẳng từ vá lỗi tới production trên một đường ống đã được duyệt sẵn.
