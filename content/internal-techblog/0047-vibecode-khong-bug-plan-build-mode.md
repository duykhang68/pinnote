# Nhật kí xuất bản: Bài Public Blog "Vibe Code Không Bug" — Plan Mode → Build Mode trên OpenCode

> **Ngày ghi nhận:** 2026-12-12 | **PRM:** PRM-205
> **Bài gốc công khai:** https://shday.app/blog/vibecode-khong-bug-voi-plan-mode-build-mode-opencode
> Bản sao nội bộ dưới đây là toàn bộ nội dung bài Public Blog (bản VI) để lưu vết trong Admin Zone, kèm ghi chú quy trình xuất bản bên dưới phần kết luận của bài gốc.

## Vấn đề

Cần một bài Public Blog chuẩn SEO lên `/blog` hướng dẫn quy trình vibe code không bug bằng AI Coding Agent trên terminal với OpenCode: Plan Mode (chỉ đọc/không thực thi) → Verify → Build Mode. Nỗi đau gốc: agent nhiệt tình nhưng dễ sửa nhầm file, viết trùng tính năng đã có sẵn trong repo, phá kiến trúc cũ vì cho agent vừa đọc vừa sửa ngay (blind execution) mà không kiểm chứng chéo với codebase thật.

## Điều tra & Hiện trạng kỹ thuật

Đối chiếu cấu trúc blog công khai hiện tại trước khi viết:

- Bài blog lưu dạng cặp file `src/content/blog-<slug>.md` (VI) + `blog-<slug>.en.md` (EN), import `?raw` và đăng ký trong `techBlogPosts` ở `src/lib/adminStore.ts` (đủ `titleVi/titleEn`, `excerptVi/excerptEn`, `bodyVi/bodyEn`, tags, `publishDate`, author).
- Giao diện `/blog` chọn nội dung theo `locale` — đúng một ngôn ngữ tại mỗi thời điểm, không chồng VI+EN. `BlogView.tsx` tự render H1 từ title của post, excerpt dạng callout, tags và mục lục từ các H2/H3 trong body.
- `public/sitemap.xml` khai báo thủ công từng URL bài viết — phải thêm entry mới.
- OG image 1200×630 được phát hiện tự động từ file `blog-*.md` bởi `scripts/generate_og_images.py` (stem bỏ tiền tố `blog-` thành slug), sinh `public/og/<slug>.png`, `src/assets/og-manifest.ts` và `scripts/og-routes.json` cho static HTML theo route ở bước build Cloudflare Pages.

## Giải pháp & Kiến trúc

- Slug: `vibecode-khong-bug-voi-plan-mode-build-mode-opencode` → URL công khai https://shday.app/blog/vibecode-khong-bug-voi-plan-mode-build-mode-opencode
- Nội dung theo dàn ý bắt buộc: nỗi đau vibe code mù quáng → Plan Mode là gì (Senior Reviewer, khóa cứng quyền sửa) → quy trình 3 bước Plan Mode → Verify → Build Mode (`Tab`) → bảng so sánh 4 tiêu chí → mẹo thực chiến (`AGENTS.md`/`architecture.md` làm nguồn sự thật, không bỏ qua cảnh báo lệch, ghi chú prompt hay vào PinNote kèm CTA cuối bài).
- SEO on-page: H1 → H2 → H3 đúng phân cấp, meta description qua excerpt VI/EN, canonical/OG do hệ thống route hiện có đảm nhiệm + OG image riêng cho slug.

---

# Vibe Code Không Bug: Bí Quyết Dùng Plan Mode & Build Mode Trên OpenCode

Vibe code bằng AI Coding Agent trên terminal nhanh thật — nhưng nếu để agent vừa đọc code vừa sửa ngay lập tức, tốc độ đó rất dễ biến thành tốc độ phá vỡ repo của chính bạn. Bài viết này chia sẻ quy trình thực chiến mà mình dùng hằng ngày với OpenCode: **Plan Mode → Kiểm chứng (Verify) → Build Mode**. Ba bước, một phím `Tab`, đổi hẳn cách agent làm việc từ "thợ gõ code mù quáng" thành "Senior Reviewer" đứng cạnh bạn.

## Nỗi đau lớn nhất khi "Vibe Code" bằng AI trên Terminal

AI Coding Agent rất nhanh và rất nhiệt tình. Vấn đề là sự nhiệt tình đó không đi kèm hiểu biết về codebase của bạn. Những kiểu "phá hoại có thiện chí" mình gặp thường xuyên nhất:

- **Hiểu nhầm prompt:** Bạn nói "thêm tracking cho nút checkout", agent hiểu thành gắn vào cả nút đăng nhập và nút xóa tài khoản.
- **Sửa nhầm file đang chạy ngon:** File càng dài, càng nhiều logic ẩn, agent càng dễ chạm vào đúng chỗ không nên chạm.
- **Viết trùng tính năng đã có sẵn:** Repo đã có sẵn một helper, agent không đọc kỹ nên viết thêm một helper khác y hệt — hoặc tệ hơn, viết lại cả một module đã ổn định.
- **Làm vỡ kiến trúc cũ:** Convention của dự án (cách đặt tên file, cấu trúc thư mục, pattern xử lý lỗi) bị agent "sáng tạo" lại theo thói quen từ dự án khác.

Nguyên nhân gốc không nằm ở năng lực của model. Nguyên nhân là bạn cho AI **vừa đọc vừa sửa ngay lập tức** — kiểu blind execution: không có bước kiểm chứng chéo với codebase thật trước khi dòng code đầu tiên được viết. Khi agent đã sửa 15 file rồi bạn mới phát hiện nó hiểu sai yêu cầu, chi phí không còn là "sửa lại một dòng" nữa, mà là đọc diff, revert, debug và dọn rác.

## Plan Mode trên OpenCode là gì và tại sao là tính năng "cứu cánh"?

Plan Mode là chế độ **chỉ đọc / không thực thi** của OpenCode. Khi bật Plan Mode, agent được toàn quyền:

- Đọc file, tìm kiếm trong repo, soi `git diff` và lịch sử commit
- Đối chiếu schema dữ liệu, kiểm tra route, lần theo các điểm tích hợp giữa các module
- Phát hiện mâu thuẫn giữa yêu cầu mới và code đang chạy

Đổi lại, agent **bị khóa cứng** quyền sửa/xóa file hay chạy các lệnh làm thay đổi hệ thống. Nó chỉ được đọc và lập kế hoạch — không được động vào repo của bạn.

Khóa cứng này nghe có vẻ hạn chế, nhưng đó chính là sức mạnh. Nó biến AI từ một thợ gõ code mù quáng thành một **Senior Reviewer** giúp bạn phát hiện rủi ro trước khi chúng thành bug:

1. **Phát hiện lệch giữa yêu cầu và code thật.** Ví dụ điển hình: bạn yêu cầu "gắn funnel tracking mới cho paywall", agent quét repo và báo lại rằng hệ thống *đã có* bảng sự kiện, endpoint ghi nhận và dashboard sẵn sàng — việc còn thiếu chỉ là chạy baseline đo số liệu. Nếu không có Plan Mode, bạn đã lãng phí cả buổi chiều để "xây mới" thứ đã tồn tại, hoặc tệ hơn là tạo ra hai hệ thống tracking song song.
2. **Bắt sớm câu hỏi mơ hồ.** Edge case, cấu trúc API chưa rõ, ảnh hưởng tới module cũ — tất cả đều lộ ra ở bước lập kế hoạch, khi chi phí chốt phương án là 0 đồng. Chốt trên giấy rẻ hơn chốt trong production rất nhiều.
3. **Giữ repo luôn sạch.** Kế hoạch sai thì sửa kế hoạch. Không có diff rác, không tốn công `git reset`, không phải đọc lại hàng trăm dòng thay đổi mà agent tự ý "sáng tạo".

> Nói ngắn gọn: Build Mode quyết định agent *làm* nhanh cỡ nào. Plan Mode quyết định nó làm *đúng* cái gì. Làm sai nhanh không có giá trị.

## Quy trình 3 bước Vibe Code không bug: Plan Mode → Verify → Build Mode

### Bước 1 — Bật Plan Mode trên OpenCode và ném yêu cầu vào

Mở terminal, bật Plan Mode, rồi đưa yêu cầu kèm ngữ cảnh thật: tính năng muốn làm, ràng buộc không được đụng vào, tiêu chí hoàn thành. Hữu ích nhất là yêu cầu agent **xuất ra một bản kế hoạch có cấu trúc**, gồm:

- Danh sách file dự kiến tạo/sửa và lý do chạm vào từng file
- Các điểm *đang lệch* với repo hiện tại (đã có sẵn tính năng này chưa? module nào sẽ bị ảnh hưởng?)
- Câu hỏi còn mơ hồ cần bạn chốt trước khi code

Để agent tự quét codebase thay bạn. Đây là phần việc tốn thời gian nhất với con người và rẻ nhất với agent — miễn là nó chưa được phép sửa file.

### Bước 2 — Kiểm chứng & Chốt phương án trong 30 giây

Đây là bước tạo ra toàn bộ hiệu quả của quy trình. Bạn đọc bản kế hoạch như một tech lead review một pull request:

- Loại bỏ các phần thừa mà agent tự thêm (thường là "tiện tay refactor" ngoài phạm vi)
- Sửa lại những chỗ agent hiểu nhầm yêu cầu — ngay trên giấy, chi phí bằng 0
- Trả lời dứt điểm các câu hỏi mơ hồ còn mở

Ba mươi giây ở bước này tiết kiệm hàng giờ debug về sau. Nếu bản kế hoạch đã mô tả đúng file cần chạm và đúng hành vi mong muốn, bạn đang cầm trong tay một blueprint đáng tin.

### Bước 3 — Chuyển sang Build Mode (`Tab`) và thực thi một mạch

Khi bản kế hoạch đã hoàn hảo, chuyển sang **Build Mode** bằng phím `Tab` và ra lệnh thực thi. Lúc này agent không còn phải đoán ý bạn nữa — nó bám đúng blueprint đã duyệt: đúng file, đúng phạm vi, đúng tiêu chí. Nhiệm vụ của agent chuyển từ "suy luận xem nên làm gì" thành "thi công đúng như đã thống nhất", và tỷ lệ code chuẩn ngay từ lần đầu tăng vọt. Bạn vẫn review diff cuối cùng như thường lệ, nhưng diff đó giờ là diff của một kế hoạch đã được kiểm chứng.

## Bảng so sánh nhanh: Vibe Code mù quáng vs. Plan Mode → Build Mode

| Tiêu chí | Vibe code mù quáng (blind execution) | Plan Mode → Verify → Build Mode |
|---|---|---|
| **Rủi ro sửa nhầm file** | Cao — agent sửa ngay theo hiểu biết đầu tiên, thường chạm vào file/module đang ổn định | Thấp — danh sách file cần chạm được duyệt trước, ngoài danh sách là không đụng |
| **Thời gian debug / rollback** | Lớn — phát hiện sai sau khi đã sửa hàng loạt file, tốn công đọc diff và `git reset` | Nhỏ — sai thì sửa bản kế hoạch (0 đồng); khi vào Build Mode hầu như không phải rollback |
| **Độ khớp với kiến trúc cũ** | Thấp — dễ viết trùng tính năng sẵn có, phá convention và pattern của dự án | Cao — Plan Mode đối chiếu yêu cầu với code thật và chỉ rõ điểm trùng lặp/lệch trước khi thi công |
| **Trải nghiệm dev** | Căng thẳng, luôn ở trạng thái "không biết agent vừa sửa gì" | Chủ động — bạn làm tech lead duyệt kế hoạch, agent làm thợ thi công đúng blueprint |

## Mẹo thực chiến để tối ưu Plan Mode trên OpenCode

- **Duy trì `AGENTS.md` / `architecture.md` làm nguồn sự thật.** Đây là hai file giá trị nhất trong repo khi dùng AI agent: luật lệ làm việc, route, bảng dữ liệu, ràng buộc kiến trúc. Plan Mode đọc chúng trước là đã tránh được phần lớn các hiểu nhầm. Repo nào không có hai file này thì hãy tạo chúng trước khi vibe code bất cứ thứ gì nghiêm túc.
- **Không bao giờ bỏ qua cảnh báo "phát hiện lệch".** Khi Plan Mode báo "tính năng này đã có sẵn một nửa trong repo" hay "điểm này mâu thuẫn với convention hiện tại", đó là lúc quy trình đang cứu bạn. Đọc kỹ và xử lý dứt điểm trước khi chuyển Build Mode.
- **Chốt phạm vi trong một câu lệnh.** Nêu rõ "chỉ sửa trong phạm vi X, không đụng Y" ngay từ đầu — agent tôn trọng ranh giới đã viết trong kế hoạch hơn nhiều so với ranh giới bạn nghĩ trong đầu.
- **Sau khi Build Mode chạy xong vẫn verify.** Chạy kiểm tra thật (test/build/đối chiếu production) trước khi tuyên bố xong. Plan Mode giảm bug, không phải phép màu loại bỏ chúng.
- **Ghi lại prompt và bài học hay vào PinNote.** Những prompt đã kiểm chứng, các blueprint lập được và bài học từ các lần agent hiểu sai đều là tài sản nên lưu lại. Mình lưu chúng trong [PinNote](https://shday.app/pinnote) — ghi chú local-first, mở nhanh ngay trên terminal/ extension, để lần sau ném lại đúng prompt đã chạy tốt thay vì viết lại từ đầu.

## Kết luận

Vibe code không bug không đến từ việc chọn model mạnh hơn. Nó đến từ một quy trình kỷ luật: để agent **đọc và tranh luận trước** (Plan Mode), bạn **kiểm chứng và chốt** (Verify), rồi mới cho agent **thi công** (Build Mode). Sửa một bản kế hoạch tốn 30 giây. Sửa một repo bị agent phá tốn cả buổi chiều — và đôi khi là cả niềm tin vào chính quy trình của bạn.

Từ lần tới khi định "thả" AI agent vào terminal, hãy cho nó một bản kế hoạch để bám theo thay vì một yêu cầu mơ hồ để đoán mò. Repo của bạn sẽ cảm ơn bạn.

---

## Kiểm chứng & Bài học

- Sinh OG image bằng `python3 scripts/generate_og_images.py`, chạy `npx tsc --noEmit`, `npm run build` và `node scripts/audit-locale.mjs` trên các file đã chạm — tất cả phải xanh/0 vi phạm trước khi commit.
- Bài học: quy trình blog của repo là đăng ký thủ công trong `adminStore.ts` + sitemap thủ công + OG tự phát hiện từ tên file. Bỏ sót bất kỳ mắt xích nào (đặc biệt sitemap) thì bài vẫn hiện trên web nhưng crawler không thấy.
- Sau khi push `main`, đối chiếu production thật: URL bài trả 200 và bundle đang phục vụ chứa slug/title mới.
