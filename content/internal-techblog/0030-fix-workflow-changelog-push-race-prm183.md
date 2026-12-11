# Nhật ký lập trình: Fix race condition push changelog trong workflow deploy — bước phụ không còn làm đỏ run đã thành công [PRM-183]

## Vấn đề

Báo cáo `pp` cho thấy run Stage 5 của NetLog (`48784676798`, PRM-182) báo failure, trong khi production đã xác nhận live bản Stage 5 qua run kế tiếp (`48784732374` success). Người dùng yêu cầu sửa failed nếu có. Nghi vấn ban đầu là deploy hoặc code Stage 5 lỗi; log thật cho thấy cả hai đều không phải nguyên nhân.

## Điều tra & Terminal Log

`gh run view 48784676798 --log-failed` chỉ ra đúng một bước đỏ: “Record successful deploy in changelog.md”. Trong log, script đã sinh xong dữ liệu changelog, đã tạo commit `[main 2c82ff5] docs(changelog): record successful Cloudflare deploy d7e62a0 [PRM-182] [skip ci]`, rồi `git push origin HEAD:main` bị reject: `! [rejected] HEAD -> main (fetch first)`. Nguyên nhân gốc: commit docs techblog `57f087d` được push xuống `main` trong lúc run đang chạy (hai commit liên tiếp cách nhau vài giây theo quy trình thường trực), khiến HEAD của runner không còn là descendant của remote. Workflow vốn đã có `concurrency: group: cloudflare-pages, cancel-in-progress: false` nên race không nằm giữa các run — nó nằm giữa push ngoài (agent/người dùng) và bước push ngược của bot ở cuối run.

## Giải pháp & Kiến trúc

Sửa `.github/workflows/cloudflare-pages.yml`: thay lệnh `git push origin HEAD:main` trần bằng vòng retry tối đa 3 lượt — push thử, bị reject thì `git fetch origin main` + `git rebase origin/main` rồi thử lại sau `sleep 3`. Hai đường thoát không làm đỏ run: fetch thất bại hoặc rebase xung đột (sau `rebase --abort`) thì in `::warning::` và `exit 0`; hết 3 lượt vẫn không push được cũng chỉ warning. Lý do thiết kế: bước ghi changelog là bước phụ chạy **sau** khi Cloudflare deploy đã thành công — nó không bao giờ được phép biến một deploy thành công thành run đỏ, cùng triết lý non-blocking với bước tracker Prompt_Archive ngay dưới nó trong cùng workflow. Đánh đổi được chấp nhận: nếu xung đột thật sự xảy ra, bản ghi changelog của phiên đó bị bỏ qua thay vì làm hỏng trạng thái run; phiên deploy kế tiếp sẽ ghi lại theo ordinal.

## Kiểm chứng & Bài học

Kiểm chứng tại chỗ: `ruby -ryaml` parse workflow OK; trích đoạn script của bước và chạy `bash -n` cho kết quả `SHELL_SYNTAX_OK`; `tsc --noEmit` xanh (thay đổi chỉ nằm ở YAML/shell, không đụng code ứng dụng). `coding:update` ghi mục `prm183-workflow-changelog-push-retry`, append dòng PRM-183 vào Google Sheet. Commit workflow được push thẳng `main` — chính lượt deploy của commit này là phép thử sống: nếu cơ chế retry đúng, run của nó phải kết thúc success kể cả khi có commit khác chen vào giữa chừng.

Bài học: (1) một run đỏ không đồng nghĩa deploy đỏ — luôn đọc `--log-failed` đến dòng cuối trước khi kết luận nguyên nhân, nhất là khi production đã xác nhận bản mới live; (2) mọi bước “push ngược” từ CI phải được thiết kế chịu được push ngoài chen ngang (fetch+rebase+retry), vì quy trình làm việc hiện tại chủ động push liên tiếp nhiều commit trong vài phút; (3) bước phụ sau deploy thành công nên non-blocking — trạng thái run phải phản ánh đúng việc deploy, không phải tình trạng của một commit tài liệu đi kèm.
