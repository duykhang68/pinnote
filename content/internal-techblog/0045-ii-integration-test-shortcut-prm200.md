# Nhật ký lập trình: Phím tắt `ii` — Integration Test một chạm cho mọi chức năng (Local + Cloud)

## Vấn đề (Problem)

Người dùng yêu cầu thêm một phím tắt **vĩnh viễn** có tên `ii`: khi code, chỉ cần gõ `ii` là chạy integration test cho một ứng dụng hoặc bất kì chức năng nào, và lúc chạy màn hình phải hỏi **tên chức năng hoặc routing URL muốn test**. Các yêu cầu bổ sung đến dần trong phiên: cấp quyền `chmod +x scripts/ii-test.mjs`; thêm vào `package.json` dạng `"bin": { "ii": "./scripts/ii-test.mjs" }` và `"scripts": { "ii": "node scripts/ii-test.mjs" }`; chạy tiếp `npm link` để có lệnh `ii` toàn cục; luật cho AI Coding Agents trong `agents.md` với tiêu đề **Permanent Shortcut: `ii` (Integration Test)**; và trên macOS zsh cần một alias dùng vĩnh viễn mọi thư mục trỏ về script của repo hiện tại.

Ràng buộc an toàn kèm theo: không sửa `/focus` hay legacy `/orange/*` trong lúc test; test phải bao quát routing, auth/SSO, API response và UI/DB state nhưng tuyệt đối không giả PASS.

## Điều tra & Terminal Log (Investigation)

Các số liệu nền đã đọc trước khi code: repo chưa có Vitest/Playwright hay thư mục test nào; `npm run dev` chạy cổng 3000 trong khi bản nháp của người dùng cố định 8787; `~/.config/opencode/opencode.jsonc` chỉ chứa `$schema`, chưa có thư mục `commands/`; `package.json` chưa có trường `bin`.

Hai quyết định được chốt bằng câu hỏi trong phiên: mức test là **HTTP/API tự chứa, không thêm dependency**; local dùng **auto 3000 → 8787**. Người dùng cũng đã dán một bản nháp runner dùng `readline/promises` với hai câu hỏi (target + môi trường) — bản này được giữ nguyên trải nghiệm tương tác, nhưng phải thay `npx vitest run --grep` vì repo không có Vitest, và thay `execSync` chuỗi bằng logic kiểm tra HTTP thuần để không treo khi chạy qua agent và không có lỗ command injection.

Một điểm tinh chỉnh quan trọng: tài liệu OpenCode chính thức xác nhận slash command `commands/*.md` được reload tự động, global nằm ở `~/.config/opencode/commands/` còn project nằm ở `.opencode/commands/`, và biến `$ARGUMENTS` ở bản V2 giữ nguyên whole string thay vì `$1/$2`. Do đó `/ii` được thiết kế dừng lại hỏi tên chức năng khi `$ARGUMENTS` trống, thay vì đoán.

Log kiểm chứng quyết định (rút gọn):

```text
./scripts/ii-test.mjs --target=/focus --env=local
✅ Dev server sẵn sàng sau 1541ms. (tự bật npm run dev ở 3100)
| HTTP route | local | PASS | HTTP 200 · 243ms |
| HTML lang | local | PASS | lang="en" |
| Assets | local | PASS | 2/2 asset trả 200 |
Tổng: 5 PASS · 0 FAIL · 1 SKIP · EXIT=0

./scripts/ii-test.mjs --target=sso --env=prod        → 5 PASS (map sso → /auth)
./scripts/ii-test.mjs --target=net-log-v2 --env=prod → 6 PASS (301 → /hsbc-sao-ke)
./scripts/ii-test.mjs --target=/admin/internal-techblog --env=prod
                                                   → 6 PASS (shell 200 + auth/me 401)
./scripts/ii-test.mjs --target=/api/v1/health --env=prod   ← LỖI PHÁT HIỆN Ở ĐÂY
| API ANY | prod | PASS | HTTP 404 ... https://shday.app/api/ |  ← map nhầm /api/ (prefix ANY)

./scripts/ii-test.mjs --target=khong-ton-tai-xyz     → EXIT=2 (hướng dẫn --list)
./scripts/ii-test.mjs                              → EXIT=3 (không treo khi non-TTY)
lsof ports 3000/3100/3101/8787 → free (dev server tự tắt sạch)
```

Nguyên nhân lỗi map `/api/v1/health`: hàm tìm route dùng `find` theo prefix trên danh sách API nên entry đầu tiên `ANY /api/` thắng trước entry chính xác `GET /api/v1/health`. Cách sửa là tách exact-match trước, prefix-match sau và luôn chọn prefix dài nhất. Ngoài ra còn một lỗi nhỏ cần sửa trong lúc cài: `which ii` báo `ii` đã là một *function* của zsh nên `which` trả về chữ "function" — phải kiểm tra bằng `command ii` ở thư mục ngoài repo.

## Giải pháp & Kiến trúc (Solution & Architecture)

### `scripts/ii-test.mjs` (runner chính thức, `chmod +x`, shebang `#!/usr/bin/env node`)

- **Resolve target:** parse khối ASCII sitemap trong `architecture.md` thành public/admin/API/legacy rồi map: URL đầy đủ → path trực tiếp → tên chức năng qua bảng alias (tiếng Việt không dấu + có dấu, ví dụ `sso` → `/auth`, `techblog` → `/admin/internal-techblog`) → fuzzy match có ngưỡng; target mơ hồ liệt kê tối đa 6 ứng viên và exit 2; thiếu target ở phiên non-TTY exit 3.
- **Môi trường:** `--env=local|prod|both` (mặc định tương tác 1/2/3, local mặc định). Local dò `127.0.0.1:3000` rồi `8787` bằng probe kiểm tra đúng title PinNote; không có server nào thì `spawn` `npm run dev` ở port trống từ 3100, chờ tối đa 60s, và kill cả process group khi xong. `--base` ghi đè, `--no-serve` tắt hành vi tự bật.
- **Kiểm tra trang:** HTTP status, redirect chain, Content-Type HTML, `lang="en"`, title + mount `#root`, toàn bộ JS/CSS same-origin trả 200 (HEAD, fallback GET có Range). Trang admin cộng thêm gate `GET /api/auth/me` chưa đăng nhập phải 401/403.
- **Kiểm tra API:** GET public kỳ vọng 200 + JSON hợp lệ; health kỳ vọng `{ok:true}`; admin kỳ vọng 401; endpoint ghi dữ liệu (POST/PUT/DELETE) chỉ test mismatch METHOD và ghi SKIP cho phần còn lại — **không gửi method gây ghi** nên không tạo dòng D1 nào.
- **Kiểm tra legacy:** prod assert status + Location đúng `_redirects`; local ghi SKIP (redirect chỉ chạy trên Cloudflare) rồi vẫn test đích đến.
- **Báo cáo:** bảng ASCII PASS/FAIL/SKIP kèm bằng chứng, khung `GHI CHÚ`, khối LINK Production/Nội bộ Admin-only/API; `--json` cho máy đọc; exit code `0/1/2/3/4`.
- **Run-ID log:** ngay khi resolve target xong, runner tự sinh `RUN-<YYYYMMDD-HHmmss GMT+7>-<4 hex>` và append một block duy nhất vào `logs/test_intergration.log` gồm header BẮT ĐẦU, thời gian bắt đầu ISO, từng task gạch đầu dòng `→ PASS/FAIL/SKIP (bằng chứng)`, và footer `KẾT THÚC ... <PASS>/<tổng>` kèm thời gian kết thúc; block sau cách block trước một dòng trống. Run ID in lên báo cáo và nằm trong payload `--json` để truy vết giữa file log và màn hình terminal.

### Cài đặt local/cloud

- `package.json`: thêm `"bin": { "ii": "./scripts/ii-test.mjs" }` và `"scripts": { "ii": "node scripts/ii-test.mjs" }`; đã chạy `npm link` → `which ii` trỏ `~/.nvm/.../bin/ii`, chạy được từ `/tmp`.
- `~/.zshrc`: thêm hàm `ii()` — trong git repo có `scripts/ii-test.mjs` thì chạy `node <repo>/scripts/ii-test.mjs`, ngoài repo fallback `command ii` toàn cục. (Biến thể alias một dòng của người dùng không dùng được vì `ii` đã là function do `npm link` tạo và đồng thời sẽ tự đệ quy.)
- Luật `ii` song ngữ thêm vào `AGENTS.md` của repo và `~/.config/opencode/AGENTS.md`: đúng hai dòng Permanent Shortcut đầu tiên theo văn bản người dùng, kèm quy trình PinNote (runner, local auto, phạm vi kiểm tra, an toàn GET/HEAD-only, không commit/push khi chạy `ii`, báo cáo + khối link).
- Slash command `/ii`: file toàn cục `~/.config/opencode/commands/ii.md` và bản project `.opencode/commands/ii.md` (đi cùng repo cho cloud) — trống `$ARGUMENTS` thì dừng hỏi tên chức năng/route, không tự đoán.
- `npm run arch:sync` đã chạy: `architecture.md` + `worker/architecture.generated.ts` cùng commit (script mới xuất hiện ở mục Repository scripts).

## Kiểm chứng & Bài học (Verification & Takeaways)

- `node --check scripts/ii-test.mjs` OK; `npx tsc --noEmit` exit 0; `npm run build` xanh.
- Ma trận test đã chạy thật: `--list` (22 public + admin + legacy + API), local `/focus`, prod `sso`, prod `net-log-v2`, prod admin techblog, prod `/api/v1/health`, prod `/api/admin/architecture` (401 đúng cổng), `--env=both` cho `sso` (10 PASS), `--json`, target lạ exit 2, thiếu target exit 3, `npm run ii`, lệnh `ii` toàn cục từ `/tmp`, hàm zsh từ trong và ngoài repo.
- Sau mỗi lần test, các port 3000/3100/3101/8787 đều free — runner tự dọn dev server nó bật.
- `ii` chỉ gửi GET/HEAD nên không tạo dữ liệu D1/R2; không cần dọn dữ liệu test sau deploy.

Bài học chính: (1) thứ tự khớp route phải là exact-match trước, longest-prefix sau — nếu không, entry `ANY /api/` luôn nuốt mất các endpoint cụ thể; (2) công cụ test phục vụ agent phải có đường không-tương-tác (`--target`) vì prompt TTY sẽ treo trong phiên tự động; (3) khi một tên lệnh đã là function của shell, alias một dòng sẽ tự đệ quy — cần hàm có controller rõ ràng và fallback `command`.