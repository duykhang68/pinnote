# Bài Học Xương Máu Trên macOS: Gỡ Little Snitch Bằng Cách Kéo Vào Thùng Rác Và Cái Kết Mất Sạch Wi-Fi

Câu chuyện rất ngắn: mình gỡ Little Snitch bằng cách kéo `Little Snitch.app` vào Thùng rác như mọi app khác. Năm phút sau, Wi-Fi vẫn hiện đầy vạch, nhưng mở trang nào cũng trắng, `ping 8.8.8.8` chết không một hồi đáp, Terminal không `git pull` nổi. Biểu tượng mạng nói "ổn", thực tế máy đã cắt mạng hoàn toàn.

Không có bảng hỏi nào của Little Snitch hiện lên để mình bấm Allow — vì app giao diện chính đã nằm trong Thùng rác rồi. Thứ đang chặn gói tin là phần còn lại của nó, chạy im lặng trong nhân hệ điều hành.

## Triệu chứng: Wi-Fi "đầy vạch" nhưng Internet chết hẳn

Dấu hiệu nhận biết để bạn đối chiếu nhanh:

- Biểu tượng Wi-Fi trên thanh menu vẫn hiển thị đã kết nối, cường độ đầy vạch.
- Trình duyệt không load nổi trang web nào (kể cả trang local thường mở nhanh).
- `ping` ra ngoài bị chặn đứng hoặc timeout toàn bộ.
- App khác như Slack, Update, brew… đều báo lỗi mạng.
- **Nhưng** không có popup cảnh báo nào từ tường lửa — vì "người hỏi quyền" đã bị xóa.

Đây là kiểu hỏng khó hiểu nhất: phần mềm can thiệp tầng mạng bị gỡ nửa vời, nó không chết hẳn mà chuyển sang trạng thái "chặn tất cả mà không hỏi ai".

## Giải phẫu nguyên nhân: vì sao kéo vào Thùng rác là không đủ

Trên macOS hiện đại, không phải app nào cũng là một thư mục `.app` đơn giản. Các phần mềm can thiệp tầng mạng (firewall, VPN, proxy, filter) gồm ba lớp:

1. **App giao diện (UI)** — thứ bạn thấy, thứ bạn kéo vào Thùng rác.
2. **Network Extension / System Extension** — thành phần đăng ký vào nhân macOS, ngồi trên đường đi của mọi gói tin ra vào. Đây là thứ quyết định "cho phép hay chặn".
3. **LaunchDaemons / LaunchAgents** — các tiến trình chạy ngầm tự khởi động cùng hệ thống, tên dạng `at.obdev.littlesnitch.daemon` và `at.obdev.littlesnitch.agent`, nằm trong `/Library/LaunchDaemons/` và `/Library/LaunchAgents/`.

Kéo `.app` vào Thùng rác chỉ xóa lớp 1. Lớp 2 và lớp 3 vẫn bám trụ. Kết quả: bộ lọc mạng vẫn hoạt động, nhưng app hiển thị bảng hỏi cấp quyền đã biến mất — nên lưu lượng bị chặn vĩnh viễn mà không có đường "Allow".

## Truy vết bằng Terminal: xem nó còn bám ở đâu

Mở Terminal và chạy hai lệnh để thấy rõ tàn dư:

```bash
systemextensionsctl list
sfltool dumpbtm
```

- `systemextensionsctl list` liệt kê mọi System/Network Extension còn đăng ký trong hệ thống. Little Snitch nếu còn nằm ở trạng thái `activated` chính là thủ phạm.
- `sfltool dumpbtm` dump toàn bộ Background Task Management — danh sách daemon/agent tự khởi động, cho bạn thấy `at.obdev.littlesnitch.*` có còn trong danh sách cho phép chạy nền hay không.

Đối chiếu tiếp bằng lệnh liệt kê file còn sót:

```bash
ls -la /Library/LaunchDaemons/at.obdev.littlesnitch.*
ls -la /Library/LaunchAgents/at.obdev.littlesnitch.*
```

Còn file ở đó nghĩa là tiến trình chặn mạng vẫn sẽ được macOS nạp lại ở lần boot kế tiếp.

## Quy trình cứu mạng và dọn sạch tàn dư

### Bước 1: Tắt Network Extension trong Cài đặt hệ thống

Vào **System Settings → General → Login Items & Extensions → Network Extensions**, tìm mục Little Snitch và gạt công tắc tắt. Đây là bước chặn lưu lượng đang hoạt động ngay lúc này — làm trước, phần còn lại làm sau.

### Bước 2: Truy vết tiến trình ngầm và Extension

```bash
systemextensionsctl list
sfltool dumpbtm
```

Ghi lại chính xác những mục `at.obdev.littlesnitch.*` còn hoạt động để bước 3 không xóa hụt.

### Bước 3: Xóa sạch Daemon/Agent và reset danh sách nền

```bash
sudo rm -f /Library/LaunchDaemons/at.obdev.littlesnitch.*
sudo rm -f /Library/LaunchAgents/at.obdev.littlesnitch.*
sudo sfltool resetbtm
```

Giải thích nhanh ba lệnh:

- Hai lệnh `rm -f` xóa sạch file plist của daemon và agent, chặn macOS tự nạp lại tiến trình chặn mạng ở lần khởi động sau.
- `sudo sfltool resetbtm` reset lại toàn bộ danh sách Background Task Management, xóa trạng thái cấp quyền cũ còn treo trong hệ thống.

### Bước 4: Khởi động lại máy Mac

Bắt buộc phải **Restart**. Extension đã kích hoạt và tiến trình đang giữ kết nối được tải vào nhân từ lúc boot — chỉ sau khởi động lại, macOS mới giải phóng hoàn toàn bộ lọc mạng và trả lại đường truyền bình thường. Không restart thì phần tàn dư còn trong RAM vẫn có thể tiếp tục chặn.

Sau khi restart, thử lại:

```bash
ping -c 4 8.8.8.8
```

Có hồi đáp là mạng đã về.

## Bài học rút ra cho anh em dùng Mac

- **Không bao giờ kéo phần mềm hệ thống vào Thùng rác.** Firewall, VPN, proxy, filter mạng — bất kỳ thứ gì can thiệp tầng mạng — đều phải gỡ bằng bộ Uninstaller chính chủ đi kèm file `.dmg`. Nhà phát hành viết bộ gỡ đó vì họ biết rõ app của mình đăng ký extension và daemon ở đâu.
- **Quản lý chặt tiến trình tự khởi động.** Đừng để danh sách chạy nền đầy rác vô hại cho tới ngày một daemon cũ quay lại chặn mạng. Kiểm tra định kỳ bằng `sfltool dumpbtm` và soát kỹ `/Library/LaunchDaemons/` cùng `~/Library/LaunchAgents/`.
- **Hiểu ba lớp của app macOS.** UI, Extension, Daemon là ba thứ rời nhau. Xóa UI không đồng nghĩa xóa hệ thống — đây là lỗi gỡ app kiểu "kéo thả" luôn gặp phải với phần mềm mạng.
- **Khi mất mạng mà Wi-Fi vẫn đầy vạch, hãy nghi ngờ bộ lọc trước, rồi mới nghi ngờ router.** Một lệnh `systemextensionsctl list` đủ để chỉ mặt gọi tên thủ phạm trong 10 giây.

Mạng trở lại bình thường sau khoảng 10 phút dọn dẹp — kể từ lúc tắt Extension đến lúc `ping` chạy được. Bài học này ghi nhớ lâu, vì cái giá là nửa ngày không có Internet đúng lúc đang cần nhất.

Khám phá thêm các công cụ, thủ thuật macOS và chia sẻ kỹ thuật khác tại [shday.app](https://shday.app/) và [shday.app/blog](https://shday.app/blog/).
