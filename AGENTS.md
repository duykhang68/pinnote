# PinNote — Quy tắc làm việc của Agent / Agent Workflow Rules

## Bắt buộc: Checkpoint changelog trước khi rời Plan mode / Mandatory: changelog checkpoint before leaving Plan mode

Trước **mỗi** lần chuyển từ Plan mode sang build mode (hoặc chế độ triển khai khác), agent **phải** ghi một checkpoint riêng vào `changelog.md`: tiêu đề `## ⏸ CHECKPOINT <YYYY-MM-DD> — <tên task>`, nêu rõ phát hiện đã kiểm chứng, kế hoạch, quyết định còn treo và trạng thái "chưa sửa file". Khi Plan mode khóa ghi file repo, agent soạn checkpoint vào `/Users/duynguyen/.opencode/plan/<tên>.md`, rồi **việc đầu tiên** sau khi switch là copy nội dung đó vào `changelog.md` trước khi code. Không gộp checkpoint vào mục deploy `## [v...]` hay vùng marker `<!-- ENTRIES:START -->`.

Before **every** Plan → build (or implementation) mode switch, the agent **must** write a dedicated checkpoint into `changelog.md` (`## ⏸ CHECKPOINT <YYYY-MM-DD> — <task name>`) with verified findings, the plan, open decisions and the untouched-file state. While Plan mode blocks repo writes, stage it in `/Users/duynguyen/.opencode/plan/<name>.md` and, as the **first action** after switching, copy it into `changelog.md` before coding. Never merge checkpoints into deploy entries `## [v...]` or the `<!-- ENTRIES:START -->` block.

## Bắt buộc: Đọc `architecture.md` trước khi code / Mandatory: read `architecture.md` before coding

**Ưu tiên cao nhất sau RULE-CORE.** Mọi AI agent **phải đọc toàn bộ `./architecture.md`**
trước khi lập kế hoạch, tạo route, sửa Worker, thêm bảng D1/R2/KV, hay thêm
tích hợp ngoài. Sitemap đó là nguồn sự thật về kiến trúc đang chạy (route
công khai, Admin Zone, API Worker, redirect legacy, bindings, bảng D1, GAS).

Khi agent thêm/đổi tên/xoá route, mini-app, bảng D1, bucket R2, binding hay
tích hợp ngoài, agent **bắt buộc chạy `npm run arch:sync`** và commit
`architecture.md` + `worker/architecture.generated.ts` **cùng commit của
task** trước khi push `main`. `node scripts/sync-architecture.mjs --check`
là cổng CI: sitemap lệch nguồn = build đỏ. Không sửa tay nội dung sinh tự
động; sửa scanner rồi chạy lại.

**Highest priority.** Every AI agent **must read all of `./architecture.md`**
before planning, creating routes, editing Workers, adding D1/R2/KV tables,
or adding external integrations. That sitemap is the source of truth for the
running architecture (public routes, Admin Zone, Worker APIs, legacy
redirects, bindings, D1 tables, GAS pipelines).

When the agent adds/renames/removes a route, mini-app, D1 table, R2 bucket,
binding, or external integration, it **must run `npm run arch:sync`** and
commit `architecture.md` + `worker/architecture.generated.ts` **with the
task's commit** before pushing `main`. `node scripts/sync-architecture.mjs
--check` is the CI gate: a sitemap out of sync fails the build. Never hand-
edit generated content; fix the scanner and re-run it.

## Skill dùng chung cho mọi AI agent / Shared skills for every AI agent

Nguồn duy nhất: `.agents/skills/<tên>/SKILL.md` (frontmatter `name` + `description`).
`.claude/skills/<tên>` là symlink trỏ về đó, để Claude Code tự nhận skill. Agent nào
không tự nạp skill (Codex, OpenCode, Cursor, Kilo…) thì **phải tự mở và đọc
`SKILL.md` tương ứng** khi task khớp trigger dưới đây, trước khi code. Sửa skill
thì chỉ sửa trong `.agents/skills/`, không sửa qua symlink, không nhân bản.

| Skill | Khi nào đọc |
|---|---|
| `design-system-guard` | Mọi thay đổi UI, CSS, copy, toast, modal: flat 0px, không shadow, CLS = 0, palette/font, VI mặc định + đủ VI/EN, không pop-up tự mở, đúng phạm vi |
| `smart-coding` | Bắt đầu tính năng, route, API, D1/R2, secret: code backend đặt ở `worker/index.ts` (không dùng `functions/`), diff gọn, không hardcode secret |
| `auto-fix-debug` | Build, typecheck, CI đỏ, API lỗi, bug người dùng báo: tái hiện, tìm root cause, sửa, kiểm chứng lại, hoặc dừng và báo cáo |
| `project-workflow-sync` | Mở task, trước commit/push, trước khi đóng phiên: worktree `/tmp`, cổng kiểm tra, `[PRM-XXX]`, webhook + `status.md`, dọn worktree |
| `polar-*`, `setup-polar` | Tích hợp hoặc kiểm thử thanh toán Polar |

Single source: `.agents/skills/<name>/SKILL.md`; `.claude/skills/<name>` symlinks
there so Claude Code auto-discovers them. Agents that do not auto-load skills
(Codex, OpenCode, Cursor, Kilo…) **must open and read the matching `SKILL.md`**
when a task matches the triggers above, before coding. Edit skills only under
`.agents/skills/`, never through the symlink and never by copying.

## Phạm vi công việc — không có khu vực cấm / Task scope — no protected surfaces

**Không route, trang hay component nào bị cấm sửa theo mặc định.** Nguồn
luật duy nhất của một task là **prompt do admin tạo ra cho task đó**: agent
chỉ làm việc trong phạm vi prompt giao, và **không tự ý mở rộng phạm vi
ngoài prompt của admin** — đây là quy tắc chống lan man ngoài task, không
phải lệnh cấm chạm vĩnh viễn vào bất kỳ bề mặt nào. Nếu prompt yêu cầu sửa
một khu vực, agent được sửa khu vực đó như mọi bề mặt khác.

`/focus` (https://shday.app/focus) là một bề mặt hiện tại của PinNote và
không bị cấm sửa theo mặc định. Agent được chỉnh sửa `/focus` khi prompt
của admin yêu cầu. Agent chỉ làm việc trong phạm vi prompt được giao và
không tự ý mở rộng sang các khu vực ngoài phạm vi đó.

**No route, page, or component is off-limits by default.** The only rule
source for a task is the **prompt the admin writes for that task**: the
agent works within the scope that prompt grants and **never expands scope
on its own** — this is an anti-drift rule, not a permanent prohibition on
touching any surface. When a prompt asks for a change in an area, the agent
may edit that area like any other surface.

`/focus` (https://shday.app/focus) is a current PinNote surface and is not
off-limits by default. The agent may edit `/focus` when the admin's prompt
requires it. The agent works only within the prompt's scope and never
expands into areas outside that scope.

Riêng **ngôn ngữ bề mặt người dùng**: US English là ngôn ngữ sản phẩm chính
thức (mặc định `en`), ghi đè các khóa VI-mặc định và VI-first ở các mục dưới
cho bề mặt user-facing; quy trình VI-first/song ngữ chỉ còn áp dụng cho
**bản ghi nội bộ** (tóm tắt `coding.md`, Internal Techblog, Google Sheet,
báo cáo với người dùng), vốn giữ nguyên tiếng Việt/song ngữ như trước.

For **user-facing language**: US English is the official product language
(default `en`), superseding the Vietnamese-default and Vietnamese-first
wording in the sections below for end-user surfaces; the Vietnamese-first /
bilingual workflow applies only to **internal records** (`coding.md`
entries, Internal Techblog, Google Sheet, reports to the user), which stay
Vietnamese/bilingual as before.

## Bắt buộc: Viết tiếng Việt trước, dịch sang English trước khi commit /
## Mandatory: Vietnamese-First, English-Translated-Before-Commit

Mọi tính năng, sửa lỗi hoặc thay đổi UI/nội dung đều tuân thủ quy trình
**viết tiếng Việt trước, song ngữ trước khi commit** để không bao giờ chỉ
ship một ngôn ngữ. `CLS = 0` (kích thước cố định, không xô lệch layout) áp
dụng mọi lúc.

Every feature, fix, or UI/content change follows a **Vietnamese-first,
bilingual-before-commit** workflow so nothing ever ships single-language.
`CLS = 0` (fixed dimensions, no layout shift) applies at all times.

1. **Soạn bằng tiếng Việt trước (`vi`)** — viết mọi tính năng, nhãn, thông
   điệp, toast, tooltip, modal, guide, template và copy mới bằng tiếng Việt
   làm bản gốc. Tiếng Việt cũng là ngôn ngữ mặc định của app
   (`loadInitialLocale()` trong `src/App.tsx` fallback về `vi`; preference đã
   lưu hoặc `?lang=` vẫn thắng).

   **Author in Vietnamese first (`vi`)** — write all new features, labels,
   messages, toasts, tooltips, modals, guides, templates, and copy in
   Vietnamese as the source baseline. Vietnamese is also the app's default
   UI locale (`loadInitialLocale()` in `src/App.tsx` falls back to `vi`;
   saved preference or `?lang=` still wins).

2. **Lượt soát & dịch cuối sang English (`en`)** — trước khi kết thúc, chạy
   một lượt rà soát riêng dịch mọi chuỗi đã thêm/sửa sang English, bao phủ
   toast, tooltip, modal, màn in/export, admin và extension. Cấu trúc theo
   cặp (ví dụ khối `BilingualText` `{vi, en}` trong user guide) luôn phải có
   đủ hai ngôn ngữ; mọi mục của `LOCALE_COPY` phải tồn tại cho cả hai locale.

   **Final English translation pass (`en`)** — before finishing, run a
   dedicated review pass translating every added/modified string into
   English, covering toasts, tooltips, modals, print/export views, admin
   surfaces, and extension surfaces. Paired structures (e.g. `BilingualText`
   `{vi, en}` blocks in the user guide) must always carry both languages;
   `LOCALE_COPY` entries must exist for both locales.

3. **Cổng song ngữ trước mọi commit** — kiểm chứng độ bao phủ `vi` + `en`
   đầy đủ, không sót khóa chưa dịch hay cặp ngôn ngữ thiếu (audit bằng
   chương trình với cấu trúc dữ liệu, ví dụ audit 98 khối song ngữ của
   guide). Chỉ khi đó mới chạy typecheck/build (`npx tsc --noEmit`,
   `npm run build`) và stage/commit.

   **Dual-language gate before every commit** — verify complete `vi` + `en`
   coverage with no untranslated leftover keys or missing pairs (audit
   programmatically where a data-driven structure exists, e.g. the 98-block
   bilingual guide audit). Only then run typecheck/build
   (`npx tsc --noEmit`, `npm run build`) and stage/commit.

4. **Ủy quyền thường trực: tự đẩy live khi CI xanh** — người dùng đã ủy
   quyền thường trực (10/12/2026): khi code xong, cổng song ngữ đạt và
   CI xanh (`tsc` + build), agent được tự `git commit` + `git push` lên
   live mà không cần hỏi lại từng lần. Chỉ hỏi trước với thay đổi lớn,
   mơ hồ hoặc khó đảo ngược, và vẫn tôn trọng mọi lệnh dừng trực tiếp của
   người dùng trong phiên.
   Không tạo Pull Request: push thẳng lên `main` (người dùng đặt 10/12/2026).

   **Standing authorization: auto-push when CI is green** — the user grants
   standing permission (2026-12-10): once code is finished, the bilingual
   gate passes, and CI is green (`tsc` + build), the agent may `git commit`
   + `git push` to live without asking each time. Still ask first for large,
   ambiguous, or hard-to-reverse changes, and always honor any direct
   stop instruction from the user in-session.
   Never open Pull Requests: push straight to `main` (set by the user on 2026-12-10).

## Phím tắt báo cáo `pp` / Report shortcut `pp`

- Khi người dùng nhập đúng một tin nhắn chỉ gồm `pp` rồi nhấn Enter, đó là
  **lệnh chạy báo cáo trạng thái live ngay** — agent thực thi luôn, không
  hỏi lại, không giải thích, không coi đó là nội dung cần phân tích.
- Các bước kiểm tra bắt buộc: `git status` (file chưa commit), `git log
  origin/main..HEAD` (commit chưa push), `gh run list` (lượt deploy gần
  nhất), và đối chiếu production thật (trang chủ trả 200, bundle JS đang
  phục vụ chứa tính năng mới nhất, thuộc tính `lang`).
- Báo cáo bằng tiếng Việt theo khung bảng ASCII chuẩn ở mục Quy ước thường
  trực bên dưới (Hạng mục | Trạng thái | Tiến | ETA GMT+7), kèm khung
  `GHI CHÚ` nếu còn điểm nghẽn; nêu rõ “lên live hết rồi” khi mọi mục DONE.
- **Khối LINK BẮT BUỘC ở cuối mọi báo cáo `pp` — tuyệt đối không được thiếu
  và không ngoại lệ:** ngay dưới bảng (và khung `GHI CHÚ` nếu có), luôn đính
  kèm link production thật của bề mặt vừa kiểm chứng (trang chủ + route/tính
  năng mới nhất, ví dụ `https://shday.app/blog/<slug>`), link nội bộ nếu bề
  mặt là nội bộ (ghi rõ “nội bộ (chỉ Admin)”), endpoint API liên quan nếu có,
  và link GitHub commit + Actions run khi đã có. Báo cáo `pp` không có khối
  link này là **chưa hoàn thành** — phải bổ sung trước khi gửi, tuyệt đối
  không chờ người dùng nhắc (người dùng từng phải nhắc lỗi này ngày
  11/12/2026).
- `pp` chỉ kích hoạt báo cáo — không tự commit/push thay đổi mới khi chạy
  `pp` (quy tắc ủy quyền thường trực ở mục 4 áp dụng cho các thay đổi code).

- When the user sends a message consisting solely of `pp` and presses
  Enter, that is a **command to run the live-status report immediately** —
  execute it without asking back, without explaining, and without treating
  it as content to analyze.
- Mandatory checks: `git status` (uncommitted files), `git log
  origin/main..HEAD` (unpushed commits), `gh run list` (latest deploys),
  and live production verification (homepage returns 200, the served JS
  bundle contains the newest features, `lang` attribute).
- Report in Vietnamese using the standard ASCII table frame under Standing
  conventions below (Item | Status | Progress | ETA GMT+7), plus a
  `GHI CHÚ` frame when blockers remain; state plainly that everything is
  live when every row is DONE.
- **Mandatory LINKS block at the end of every `pp` report — never omit it,
  no exceptions:** directly below the table (and the `GHI CHÚ` frame when
  present), always attach the real production URL of the surface just
  verified (homepage + newest route/feature, e.g.
  `https://shday.app/blog/<slug>`), the internal link when the surface is
  internal (labelled "internal (Admin-only)"), any related API endpoint, and
  the GitHub commit + Actions run links when available. A `pp` report
  without this block is **incomplete** — add it before sending, never wait
  for the user to remind you (the user had to flag this omission on
  2026-12-11).
- `pp` only triggers the report — it never commits/pushes new changes by
  itself (the standing authorization in rule 4 governs code changes).

## Phím tắt đồng bộ `bb` / Sync shortcut `bb`

- Khi người dùng nhập đúng một tin nhắn chỉ gồm `bb` rồi nhấn Enter, đó là
  **lệnh kiểm tra file chưa deploy + đồng bộ local repo ngay** — agent thực
  thi luôn, không hỏi lại, không giải thích, không coi đó là nội dung cần
  phân tích. `bb` = `pp` (báo cáo kiểm chứng) **cộng thêm** bước đồng bộ
  an toàn khi mọi thứ đã live và local không có issue.
- Các bước kiểm tra bắt buộc: `git fetch`; `git status` (file chưa commit);
  `git log origin/main..HEAD` (commit chưa push); `git log
  HEAD..origin/main` (local đứng sau origin); `gh run list` + lượt đang
  chạy (deploy mới nhất `success` và phủ tới HEAD của `origin/main`); đối
  chiếu production thật như `pp` (trang chủ 200, bundle chứa tính năng
  mới nhất, thuộc tính `lang`).
- **Đồng bộ chỉ khi sạch tuyệt đối:** working tree sạch, 0 commit chưa
  push, không có lượt deploy nào đang chạy/thất bại, và production/bundle
  xác nhận HEAD của `origin/main` đã live — khi đó mới fast-forward local
  bằng `git pull --ff-only` (hoặc `git merge --ff-only origin/main`).
  Local đã ngang origin thì báo “đã đồng bộ sẵn”, không chạy lệnh thừa.
- **Có issue thì không đồng bộ:** file chưa commit, commit chưa push,
  deploy đang chạy/thất bại, hoặc local↔origin phân kỳ — chỉ báo cáo,
  liệt kê blocker trong khung `GHI CHÚ`. Tuyệt đối không commit/push/
  deploy thay, không `reset --hard`, không `checkout` xóa thay đổi local.
  Chiều đồng bộ duy nhất của `bb` là origin → local, chỉ sau khi live đã
  được xác nhận.
- Báo cáo bằng tiếng Việt theo khung bảng ASCII chuẩn (Hạng mục | Trạng
  thái | Tiến | ETA GMT+7), kèm khung `GHI CHÚ` nếu còn điểm nghẽn; khi
  mọi mục DONE và đã đồng bộ thì nêu rõ “đã live hết, local đã đồng bộ”.
- **Khối LINK BẮT BUỘC ở cuối mọi báo cáo `bb` — tuyệt đối không được thiếu:**
  cùng quy định như khối LINK của `pp` ở trên (production URL thật của bề mặt
  vừa kiểm chứng + link nội bộ ghi rõ “chỉ Admin” + API nếu có + GitHub
  commit/run). Báo cáo `bb` thiếu khối link là chưa hoàn thành.

- When the user sends a message consisting solely of `bb` and presses
  Enter, that is a **command to check for undeployed files + sync the
  local repo immediately** — execute it without asking back, without
  explaining, and without treating it as content to analyze. `bb` = `pp`
  (the verified report) **plus** a safe sync step when everything is live
  and the local repo has no issues.
- Mandatory checks: `git fetch`; `git status` (uncommitted files);
  `git log origin/main..HEAD` (unpushed commits); `git log
  HEAD..origin/main` (local behind origin); `gh run list` plus any
  in-progress run (latest deploy `success` covering the `origin/main`
  HEAD); live production verification as in `pp` (homepage 200, served
  bundle contains the newest features, `lang` attribute).
- **Sync only when perfectly clean:** clean working tree, zero unpushed
  commits, no deploy running/failed, and production/bundle confirms the
  `origin/main` HEAD is live — only then fast-forward local with
  `git pull --ff-only` (or `git merge --ff-only origin/main`). If local
  already matches origin, report "already in sync" and run nothing extra.
- **With any issue, do not sync:** uncommitted files, unpushed commits, a
  deploy running/failed, or local↔origin divergence — report only and
  list blockers in a `GHI CHÚ` frame. Never commit/push/deploy on the
  user's behalf here, never `reset --hard`, never discard local changes
  via `checkout`. The only sync direction `bb` allows is origin → local,
  and only after live is confirmed.
- Report in Vietnamese using the standard ASCII table frame (Item |
  Status | Progress | ETA GMT+7), plus a `GHI CHÚ` frame for blockers;
  when every row is DONE and synced, state plainly that everything is
  live and the local repo is in sync.
- **Mandatory LINKS block at the end of every `bb` report — never omit it:**
  same rule as the `pp` links block above (real production URL of the
  surface just verified + internal link labelled Admin-only + API when
  relevant + GitHub commit/run). A `bb` report without it is incomplete.

## Phím tắt Integration Test `ii` / Integration-test shortcut `ii`

### Permanent Shortcut: `ii` (Integration Test)

- When the user types `ii` (or `ii <feature-or-route>`), immediately run an
  end-to-end integration test for the specified feature or routing URL.
- If no target is provided after `ii`, ask the user for the exact feature
  name or routing URL first, then run integration tests covering routing,
  auth/SSO, API response, and UI/DB state **without modifying `/focus` or
  legacy `/orange/*` routes**.

### Quy trình PinNote / PinNote workflow

- **Trigger:** tin nhắn chỉ gồm `ii` = hỏi ngay tên chức năng hoặc routing
  URL muốn test (dùng `question` tool nếu có, kèm gợi ý route từ
  `architecture.md`), không tự đoán. `ii <target>` = chạy luôn, không hỏi
  lại. `/ii` là bản slash-command tương đương.
- **Runner chính thức:** `npm run ii -- --target=<name|path|url> --env=<local|prod|both>`
  (hoặc `./scripts/ii-test.mjs`). `npm link` đã cấp lệnh `ii` toàn cục; trên
  macOS zsh còn alias `ii` trỏ về script của repo hiện tại. Dùng
  `npm run ii -- --list` để xem toàn bộ route/feature map được.
- **Mặc định local:** dò `http://127.0.0.1:3000` rồi `8787`; nếu chưa có
  PinNote server thì tự bật `npm run dev` và tự tắt sau khi test. `prod` =
  `https://shday.app`. `both` = local trước, prod sau.
- **Phạm vi kiểm tra:** routing + redirect legacy, HTML `lang`/title/mount,
  asset JS/CSS 200, auth/SSO gate (admin API phải 401/403 khi chưa đăng
  nhập), API response/shape, phát hiện 5xx. UI/DB state chỉ kiểm tra
  read-only khi có browser/session; nếu không thì ghi `SKIP` kèm lý do —
  tuyệt đối không giả PASS.
- **An toàn:** runner chỉ gửi GET/HEAD; không POST/PUT/DELETE, không ghi
  D1/R2, không tạo dữ liệu test. Không sửa `/focus` hay legacy `/orange/*`
  trong lúc test. Nếu vì lý do đặc biệt có tạo dữ liệu test thì phải dọn
  đúng các dòng do lần test đó tạo.
- **Báo cáo:** tiếng Việt, bảng ASCII `PASS/FAIL/SKIP` + bằng chứng
  (HTTP status, latency, redirect, asset), khung `GHI CHÚ`, và **khối LINK
  bắt buộc** cuối báo cáo (Production + nội bộ Admin-only + API + GitHub
  commit/run khi có). Exit code: 0 pass, 1 fail, 2 target mơ hồ, 3 thiếu
  target, 4 không có local server.
- **Run-ID log (bắt buộc trước mọi integration test):** mỗi lần chạy `ii`
  tự sinh Run ID `RUN-<YYYYMMDD-HHmmss GMT+7>-<4 ký tự hex>` (không nhập
  tay) và append một block riêng vào `logs/test_intergration.log`: dòng
  tiêu đề `=== BẮT ĐẦU INTEGRATION TEST: <target> ===`, thời gian bắt đầu
  ISO, danh sách task gạch đầu dòng kèm PASS/FAIL/SKIP, dòng
  `=== KẾT THÚC INTEGRATION TEST: <PASS>/<tổng> ===` + thời gian kết thúc;
  các block tách bằng dòng trống, không bao giờ ghi đè. Run ID hiện trên
  báo cáo và trong output `--json` để truy vết. Tắt bằng `--no-log` khi
  cần.
- **Cloudflare DB liên quan (tiêu chí báo cáo bắt buộc sau mỗi task
  code):** mọi báo cáo `ii` và báo cáo cuối task phải nêu rõ database
  Cloudflare liên quan tới thay đổi — tên D1/R2 kèm bảng liên quan (ví dụ
  `D1 pinnotedb · internal_techblog_posts`), hoặc ghi rõ “Không có DB nào
  bị chạm”. Runner tự suy từ target; báo cáo viết tay phải tự nêu, không
  im lặng bỏ qua.
- **Không tự deploy:** `ii` chỉ test; không commit/push/deploy. Failure phát
  hiện trong lúc test tuân theo quy tắc “phát hiện lỗi là tự sửa ngay” ở
  dưới, trong phạm vi an toàn của task.

## Bắt buộc: Template integration test 9 chiều [A1]–[I2] cho MỌI chức năng /
## Mandatory: 9-dimension integration-test template [A1]–[I2] for EVERY feature

Áp dụng cho **mọi** integration test về sau (mọi lần chạy `ii`, mọi chức
năng), không chỉ task hiện tại. Người dùng yêu cầu lưu template này vào
rules file (12/12/2026) — agent xác nhận đã lưu và khi bắt đầu mỗi test
lần sau phải tự mở lại template, chạy qua từng mục, không chờ nhắc.

### Phần 1 — Quy tắc bắt buộc (làm trước khi test)

- Sinh Run ID duy nhất mỗi lần chạy: `RUN-<YYYYMMDD-HHmmss>-<4 ký tự
  random>` (tự sinh trong runner, không nhập tay).
- Ghi log nối tiếp (append, không ghi đè) vào `logs/test_intergration.log`.
  Mỗi block gồm: Header `[<run_id>] === BẮT ĐẦU INTEGRATION TEST: <tên
  chức năng> ===`; dòng thời gian bắt đầu (ISO); danh sách task gạch đầu
  dòng kèm trạng thái PASS/FAIL/SKIP + ghi chú lỗi nếu FAIL; Footer
  `[<run_id>] === KẾT THÚC: <PASS>/<TOTAL> PASS — <thời gian kết thúc>
  ===` (runner hiện ghi `KẾT THÚC INTEGRATION TEST: <PASS>/<tổng>` kèm
  thời gian kết thúc — giữ nguyên định dạng đã được xác nhận).
- **Mỗi task trong log phải map với một mục trong template Phần 2, ghi kèm
  mã mục** (ví dụ `[D3]`, `[E2]`) để biết đã phủ chiều nào, còn thiếu
  chiều nào. Runner HTTP tự gắn mã cho các check của nó (A1/B1/D1/G1/I2);
  các chiều runner không bao phủ do agent bổ sung thủ công.
- Chiều nào không áp dụng được cho chức năng đang test → vẫn ghi dòng
  **SKIP kèm lý do**, không lặng lẽ bỏ qua.

### Phần 2 — Template kịch bản (9 nhóm chiều; ưu tiên failure/abuse trước happy path)

- **A. Chức năng:** [A1] Happy path · [A2] Boundary/edge (biên, rỗng, max
  length, null, unicode, số âm/0) · [A3] Negative (input sai, thiếu field,
  sai kiểu → lỗi rõ ràng, không crash) · [A4] State transition (thứ tự
  bước, gọi lại bước đã qua, nhảy cóc).
- **B. Tích hợp & hợp đồng:** [B1] API contract (schema request/response
  đúng tài liệu, không thiếu/thừa field) · [B2] Tích hợp bên thứ 3 (SSO,
  payment, email, queue: thành công/thất bại/timeout) · [B3] Timeout/retry/
  fallback khi dependency chậm hoặc chết · [B4] Thứ tự thao tác (sequencing:
  đảo thứ tự request có gây sai trạng thái không).
- **C. Xung đột & hồi quy:** [C1] Tương tác chức năng (A+B cùng bật) · [C2]
  Tương thích ngược (client/API version cũ) · [C3] Shared state (session,
  cache, DB, queue dùng chung: ghi đè/race) · [C4] Side effect làm hỏng
  chức năng khác.
- **D. Bảo mật:** [D1] AuthN/AuthZ bypass, privilege escalation, IDOR ·
  [D2] Input validation (SQLi, XSS, command, template, header injection) ·
  [D3] Token/session: fixation, expiry, revocation sau logout, chữ ký giả,
  `alg: none` · [D4] CSRF, SSRF, open redirect (`redirect_uri`, `state`) ·
  [D5] Lộ dữ liệu nhạy cảm (log, response, enumeration) · [D6] Rate
  limiting / brute force / lockout · [D7] Crypto (thuật toán, độ dài khóa,
  so sánh hằng thời gian).
- **E. Khai thác & gian lận:** [E1] Business-logic abuse (giá/khối lượng
  âm, vòng lặp reward, coupon stack, hoàn tiền 2 lần) · [E2] Bypass flow
  (bỏ qua MFA/xác nhận/thanh toán) · [E3] Replay request/token/nonce/OTP ·
  [E4] Race condition (double-spend/double-claim) · [E5] Enumeration (dò
  user/ID/endpoint ẩn) · [E6] Spoofing (header, IP, user-agent, referer,
  chữ ký) · [E7] Automation abuse (script/crawler có bị chặn không).
- **F. Độ tin cậy:** [F1] Concurrency · [F2] Idempotency (gọi lặp không
  gây side effect 2 lần) · [F3] Partial failure → rollback/compensate.
- **G. Toàn vẹn dữ liệu:** [G1] Transaction commit/rollback · [G2]
  Consistency giữa service/DB/cache · [G3] Cleanup (test xong không để
  lại rác: user/record/file tạm test). Lưu ý: dữ liệu test do agent tạo
  trên production phải dọn theo luật dọn dữ liệu test sẵn có.
- **H. Quan sát:** [H1] Log đủ debug, không lộ secret · [H2] Error message
  rõ cho dev, không lộ chi tiết cho user cuối · [H3] Metrics/alert khi có.
- **I. Môi trường:** [I1] Config dev/staging/prod (feature flag, URL,
  secret) · [I2] Timezone, locale, encoding.

### Phần 3 — Định dạng báo cáo ([RULE-TEST-REPORT], bắt buộc)

Áp dụng ngay sau khi ghi `logs/test_intergration.log`; không có báo cáo
này thì task test chưa hoàn thành. Báo cáo tổng hợp do agent xuất phải là
**bảng ASCII thuần** (`+---+` và `|`, căn bằng space, không tab) —
**không dùng markdown table**. Cột tối thiểu (được thêm, không được
bớt): **Mã mục** (`[D3]`, `[E2]`…) · **Hạng mục** · **Trạng thái**
(PASS/FAIL/SKIP) · **Bằng chứng** (HTTP code/dòng log/lý do SKIP) ·
**Mức độ** (Critical/High/Medium/Low, chỉ khi FAIL) · **CWE** (nếu map
được) · **Đề xuất fix** (bắt buộc — xem chất lượng bên dưới). Runner
`ii` in bảng đủ 7 cột này cho các check HTTP của nó; agent bổ sung các
chiều thủ công vào cùng một bảng khi báo cáo.

Mỗi test case chi tiết (khi cần diễn giải FAIL/SKIP) xuất kèm:

```text
[<mã mục>] <tên test case> → <PASS|FAIL|SKIP>
  - Kỳ vọng: <...>
  - Thực tế: <...>
  - Nếu FAIL: <mô tả lỗi> | CWE: <nếu map được> | Mức độ: <Critical/High/Medium/Low>
```

**Chất lượng cột "Đề xuất fix" (bắt buộc, không viết cho có):**
(a) research trước khi đề xuất — đọc code thật trong repo (file,
function, config), không phỏng đoán; (b) cụ thể tới mức hành động được:
sửa ở đâu, sửa cái gì, ví dụ ngắn nếu cần — cấm câu chung chung kiểu
“cần cải thiện bảo mật”/“nên thêm validation”/“cần xem lại”; (c) không
đề xuất sai/rủi ro — chưa chắc ghi “cần research thêm: \<hướng\>” thay vì
bịa; (d) Critical/High phải có fix cụ thể, Medium/Low ghi hướng + effort
(S/M/L); (e) không tự ý sửa code để làm PASS — chỉ đề xuất.

Cuối báo cáo bắt buộc tổng hợp: dòng `Tổng: <X> PASS · <Y> FAIL · <Z>
SKIP`; **bảng coverage** (đã phủ mục nào, SKIP mục nào + lý do); **danh
sách lỗ hổng FAIL** xếp theo mức độ giảm dần kèm CWE; đường dẫn
`logs/test_intergration.log` + Run ID; đường dẫn báo cáo chi tiết nếu
có. Báo cáo `ii`/cuối task vẫn giữ khối LINK + tiêu chí Cloudflare DB
như các mục trên. Thiếu bảng ASCII hoặc cột Đề xuất fix trống/rỗng
nghĩa/cùi = task chưa hoàn thành, agent tự sửa lại trước khi báo done.

### Phần 4 — Quy tắc ghi nhớ

- Template này bắt buộc cho **mọi** integration test về sau, không chỉ lần
  này. Nhận task test chức năng mới → tự động mở lại template, chạy qua
  từng mục [A1]–[I2].
- Không được “happy-path only”. Báo cáo chỉ toàn PASS mà không có bất kỳ
  FAIL/SKIP nào ở nhóm C, D, E → tự đánh giá lại vì khả năng cao đã bỏ
  sót.
- **Không tự ý sửa code để test PASS** trừ khi được yêu cầu rõ ràng.
  Nhiệm vụ là phát hiện, không phải che giấu — không nới lỏng assertion
  hay bỏ bước kiểm tra để làm xanh báo cáo. (Sửa code thử nghiệm chỉ khi
  người dùng giao riêng task sửa lỗi đó; khi đó vẫn báo cáo nguyên trạng
  kết quả trước sửa.)

### [RULE-TEST-ID] Mã định danh test case — BẮT BUỘC thống nhất

Áp dụng cho **mọi** loại test (chức năng, integration, bảo mật, hiệu
năng, hồi quy…) trong mọi dự án; thay thế cách đặt mã rời rạc trước đây
(chỉ dùng A1, D3… mà không có prefix).

- **Format chuẩn:** `[<PREFIX>-<MODULE>-<NNN>]` — PREFIX:
  `FUNC | INT | SEC | PERF | REG` (viết hoa); MODULE: tên module/chức
  năng viết hoa, không dấu, không space (vd `SSO`, `LOGIN`, `PAYMENT`,
  `VAULT`); NNN: số thứ tự 3 chữ số từ `001`. Độ dài khuyến nghị < 40
  ký tự. Ví dụ: `[SEC-SSO-001]`, `[FUNC-LOGIN-003]`, `[INT-SSO-005]`.
- **Sử dụng:** mã này là định danh chính của test case — dùng trong log
  (`logs/test_intergration.log`), báo cáo ASCII (RULE-TEST-REPORT) và
  tên file test nếu có. Không dùng mã trùng; thêm case mới cùng module
  thì tăng NNN. Mã dimension cũ ([A1], [D3]…) chỉ là nhãn phụ, không
  thay thế mã chính.
- **CVE/CWE:** CVE **không bắt buộc** — chỉ điền khi lỗ hổng thuộc thư
  viện/phần mềm bên thứ ba đã công bố CVE; lỗi nội bộ tự phát hiện để
  trống cột CVE. CWE nên map khi xác định được loại điểm yếu (vd
  CWE-307, CWE-347) — mã phân loại, không phải mã lỗ hổng cụ thể. Test
  không phải bảo mật: không cần CVE/CWE, chỉ dùng mã test case.
- **Báo cáo ASCII:** cột “Mã mục” dùng mã chuẩn ở trên, không chỉ dùng
  A1/D3 đơn thuần; giữ nhãn dimension thì ghi kèm trong ngoặc:
  `[SEC-SSO-001] (D6)`.

## [RULE-TASK-SEQUENTIAL] Nhiều task cùng lúc — BẮT BUỘC tuần tự /
## Multiple tasks at once — STRICTLY sequential

Áp dụng cho mọi trường hợp admin gửi nhiều task trong cùng một
message/prompt/phiên, trong mọi dự án (người dùng đặt 12/12/2026).

1. **Mặc định tuần tự theo thứ tự xuất hiện (Task 1 → 2 → 3…).** Không chạy
   song song; không gộp nhiều task vào một lần sửa code/một commit/một báo
   cáo; không nhảy cóc thứ tự không lý do; không bắt đầu Task N+1 khi Task
   N chưa hoàn thành (đã fix + verify + báo cáo theo RULE-TEST-REPORT nếu
   là test).
2. **Task chỉ xong khi** đã trọn vẹn (research → implement → verify → báo
   cáo nếu là test/fix), đã xuất báo cáo/kết quả cho admin theo đúng rule
   của task đó, không còn bước treo. Xong Task N phải báo rõ **“Task N
   hoàn thành”** rồi mới sang N+1 và ghi rõ đang bắt đầu task nào.
3. **Báo cáo tách theo từng task:** mỗi task run ID/báo cáo riêng (hoặc
   tách phần rõ ràng), không gộp nhiều task vào một bảng. Cuối cùng dòng
   tổng kết `Đã hoàn thành X/Y task` + liệt kê task xong/còn treo.
4. **Ngoại lệ duy nhất — admin override thứ tự thủ công rõ ràng** (ví dụ
   “Ưu tiên task 3 trước”, “Đảo thứ tự: 3 → 1 → 2”, “Chỉ làm task 1
   thôi”): agent xác nhận lại thứ tự mới bằng một dòng ngắn, ghi trong log
   “thứ tự được admin override”, vẫn tuần tự (chỉ đổi thứ tự). Không tự suy
   diễn ưu tiên từ độ quan trọng/độ dài/cảm tính — chỉ admin quyết định.
5. **Task bị block:** dừng task đó, báo rõ lý do, hỏi admin “Task N bị
   block vì \<lý do\>. Admin muốn bỏ qua làm N+1 hay chờ?” — chờ xác nhận
   mới làm tiếp, không tự nhảy task.
6. **Vi phạm = làm sai, phải làm lại tuần tự:** chạy song song, gộp task,
   hoặc đổi thứ tự không có yêu cầu rõ ràng của admin.

## Bắt buộc: Tự cập nhật `coding.md` sau mỗi task code /
## Mandatory: Auto-update `coding.md` after every coding task

Sau **mỗi** lần code xong một task (tính năng, sửa lỗi, thay đổi UI/nội dung —
**trước khi commit**), agent **tự động** ghi nội dung của task vừa làm vào
`coding.md` — không chờ người dùng nhắc, không hỏi lại. Đây là quy tắc thường
trực (người dùng đặt 10/12/2026), đứng ngang hàng với cổng song ngữ và ủy quyền
tự đẩy live ở trên.

After **every** finished coding task (feature, fix, UI/content change — **before
committing**), the agent **automatically** records that task's content into
`coding.md` — never wait to be reminded, never ask again. This is a standing
rule (set by the user on 2026-12-10), on par with the bilingual gate and the
standing auto-push authorization above.

1. **Chạy script cập nhật** — chạy
   `npm run coding:update -- --title-vi="..." --title-en="..." --summary-vi="..." --summary-en="..."`
   (VI trước, EN sau, đúng cặp song ngữ). Script
   (`scripts/update-coding.mjs`) chèn **một mục mới nhất** ngay dưới marker
   `<!-- CODING-TASKS:START -->` trong `coding.md`, gồm: thời điểm GMT+7,
   HEAD/working-tree, bảng file thay đổi kèm `+/−`, tóm tắt VI/EN và diff
   nguyên văn của task. Chạy lại cùng `--id` thì thay thế mục cũ (chống trùng).

   **Run the update script** — run
   `npm run coding:update -- --title-vi="..." --title-en="..." --summary-vi="..." --summary-en="..."`
   (Vietnamese first, English second, as a bilingual pair). The script
   (`scripts/update-coding.mjs`) inserts **one newest entry** right under the
   `<!-- CODING-TASKS:START -->` marker in `coding.md`, containing: GMT+7
   timestamp, HEAD/working-tree state, changed-file table with `+/−`, the
   VI/EN summary, and the task's verbatim diff. Re-running with the same
   `--id` replaces the old entry (idempotent).

2. **Vị trí trong quy trình** — cập nhật `coding.md` nằm **sau** cổng song ngữ
   + `tsc`/`build` xanh và **trước** bước `git commit`/`git push` (mục 4 ở
   trên). `coding.md` được stage/commit **cùng** commit của task đó; nếu
   `coding.md` tự nó gây vòng lặp (commit docs → lại ghi coding.md) thì chỉ
   ghi đúng một lần cho task code, không ghi lại cho chính commit `coding.md`.

   **Position in the workflow** — the `coding.md` update runs **after** the
   bilingual gate + green `tsc`/`build` and **before** `git commit`/`git push`
   (rule 4 above). `coding.md` is staged/committed **with** that task's
   commit; to avoid loops (docs commit → re-recording `coding.md`), record
   exactly once per code task, never again for the `coding.md` commit itself.

3. **Marker cố định** — `coding.md` phải giữ đúng marker
   `<!-- CODING-TASKS:START -->` / `<!-- CODING-TASKS:END -->` ngay dưới
   heading `## Nội dung file nguyên văn…`. Không sửa tay các mục do script
   sinh; muốn sửa thì sửa script rồi chạy lại với cùng `--id`.

   **Fixed markers** — `coding.md` must keep the exact
   `<!-- CODING-TASKS:START -->` / `<!-- CODING-TASKS:END -->` markers right
   under the `## Nội dung file nguyên văn…` heading. Never hand-edit
   script-generated entries; fix the script instead and re-run with the
   same `--id`.

## Bắt buộc: Tự ghi prompt vào Google Sheet sau mỗi task code /
## Mandatory: Auto-log prompts to Google Sheet after every coding task

Sau **mỗi** task code thành công (người dùng đặt 10/12/2026), agent **tự động**
thêm một dòng vào Google Sheet **Claude-Prompt Collection** — không chờ nhắc,
không hỏi lại. Spreadsheet ID: `1txb146BV5gaTOQsrtG6PEvSDLZ1m_s3zTu22LB4sdxA`
(quyền editor, truy cập bằng CLI `gsheets` của plugin Google Sheets).

After **every** successful coding task (set by the user on 2026-12-10), the
agent **automatically** appends one row to the **Claude-Prompt Collection**
Google Sheet — never wait to be reminded, never ask again. Spreadsheet ID:
`1txb146BV5gaTOQsrtG6PEvSDLZ1m_s3zTu22LB4sdxA` (editor access via the Google
Sheets plugin's `gsheets` CLI).

1. **Nội dung dòng** — đúng 8 cột như `Prompt_Archive`: Mã Prompt (`PRM-xxx`
   tăng dần), Ngày Tạo (`YYYY-MM-DD`), Nhóm Phân Loại, Hạng Mục Cụ Thể,
   Route / Phạm Vi Áp Dụng, Tóm Tắt Nội Dung Chính, Trạng Thái, Nội Dung
   Prompt Đầy Đủ. Cột cuối gồm: (a) tóm tắt yêu cầu gốc của người dùng,
   (b) prompt copy-paste để AI khác làm lại task thành công, (c) kết quả đã
   làm (file, commit).

   **Row content** — the same 8 columns as `Prompt_Archive`; the last column
   holds (a) a summary of the user's original request, (b) a copy-paste
   prompt another AI can use to redo the task successfully, and (c) what was
   done (files, commit).

2. **Cách ghi** — dùng `gsheets mutate batch <id> -f req.json` với
   `{"op":"append","range":"Claude-Prompt Collection!A1","data":[[...]]}`
   (giữ nguyên xuống dòng/dấu phẩy). Chỉ **append**: không xoá/ghi đè dòng cũ,
   không ghi secret/token. Đọc dòng `PRM-` cuối để đánh số tiếp. Nếu
   `gsheets auth status` chưa đăng nhập thì báo người dùng kết nối plugin.

   **How to write** — use `gsheets mutate batch` with an `append` op
   (preserves newlines/commas). **Append only**: never delete/overwrite
   existing rows, never write secrets/tokens. Read the last `PRM-` row to
   continue numbering. If `gsheets auth status` is not logged in, tell the
   user to connect the plugin.

3. **Vị trí trong quy trình** — chạy cùng bước `npm run coding:update`
   (sau cổng song ngữ + `tsc`/build xanh, trước `git commit`/`git push`),
   đúng một lần mỗi task code (không ghi cho commit docs-only).

   **Position in the workflow** — runs alongside `npm run coding:update`
   (after the bilingual gate + green `tsc`/build, before `git commit`/`git
   push`), exactly once per code task (not for docs-only commits).

## Bắt buộc: Gắn Prompt-ID vào commit message / Mandatory: Include Prompt-ID in commit messages

Khi agent triển khai một task gắn với một Prompt-ID (`PRM-XXX`), agent **phải**
gắn `[PRM-XXX]` vào Git commit message (ví dụ `ci: add automated prompt deploy
status tracker [PRM-143]`) để GitHub Actions tự động cập nhật `Status`,
`Result`, `Run Count` và `Last Run Info` trong `Prompt_Archive` qua webhook
tracker sau deploy (`PRM_TRACKER_URL` / `PRM_TRACKER_SECRET` trong GitHub
Repository Secrets — không hardcode giá trị secret vào repo).

Whenever an AI agent implements a task associated with a prompt ID (`PRM-XXX`),
it **MUST** include `[PRM-XXX]` in the Git commit message (e.g. `ci: add
automated prompt deploy status tracker [PRM-143]`) so GitHub Actions
automatically updates `Status`, `Result`, `Run Count`, and `Last Run Info` in
`Prompt_Archive` via the post-deploy tracker webhook (`PRM_TRACKER_URL` /
`PRM_TRACKER_SECRET` in GitHub Repository Secrets — never hardcode secret
values into the repository).

## Bắt buộc: Xuất bản Internal Techblog sau mỗi task code /
## Mandatory: Publish an Internal Techblog post after every coding task

Sau khi hoàn thành **mỗi** task code (kèm cập nhật `coding.md` và
`/admin/internal-changelog` như thường lệ), agent **bắt buộc** tổng hợp
toàn bộ phiên làm việc thành **một bài nhật kí lập trình tiếng Việt** và
publish vào Internal Techblog (`/admin/internal-techblog`, Admin-only,
D1 `pinnotedb` bảng `internal_techblog_posts`) — không chờ nhắc. Cấu trúc
bài bắt buộc: **Vấn đề → Điều tra & Terminal Log → Giải pháp & Kiến trúc →
Kiểm chứng & Bài học**, dựa trên terminal log thật của phiên (lệnh đã
chạy, output quyết định, truy vết debug, nguyên nhân gốc, file/commit đã
đổi) — tuyệt đối không bịa log hay dùng bài mẫu. Phần **kết luận cuối
mỗi bài bắt buộc** là khối liên kết Production/Nội bộ/backend/GitHub
(link frontend `https://shday.app`, link nội bộ của bề mặt task, endpoint
API, commit + Actions run) — script tự chèn khối này khi publish nếu
file nguồn chưa có marker `<!-- production-links-footer -->`; truyền
`--internal-url` / `--api-url` / `--run-url` theo task. Cách publish:

```bash
node scripts/publish-internal-techblog.mjs --file=content/internal-techblog/<NNNN>-<slug>.md \
  --slug=<slug> --title="..." --summary="..." --tags="Automation,Hạ tầng" \
  --prompt-id=PRM-XXX --commit-sha=<full-sha-cua-commit> [--terminal-file=<log.txt>]
```

Script upsert idempotent theo `slug` (chạy lại không nhân bản bài). Bài
viết chỉ nằm trong Admin Zone — không bao giờ đưa vào `/blog`, RSS hay
`sitemap.xml` công khai.

After completing **every** coding task (alongside the usual `coding.md`
and `/admin/internal-changelog` updates), the agent **must** synthesize
the whole work session into **one Vietnamese engineering diary post** and
publish it to the Internal Techblog (`/admin/internal-techblog`,
Admin-only, D1 `pinnotedb` table `internal_techblog_posts`) — never wait
to be reminded. Required structure: **Problem → Investigation & Terminal
Log → Solution & Architecture → Verification & Takeaways**, grounded in
the session's real terminal log (commands run, decisive outputs, debug
trace, root cause, files/commits changed) — never fabricate logs or use
placeholder posts. Every post must **conclude** with the
Production/Internal/backend/GitHub links block (frontend
`https://shday.app`, the task surface's internal link, API endpoint,
commit + Actions run) — the script auto-appends it on publish when the
source file lacks the `<!-- production-links-footer -->` marker; pass
`--internal-url` / `--api-url` / `--run-url` per task. Publish with:

```bash
node scripts/publish-internal-techblog.mjs --file=content/internal-techblog/<NNNN>-<slug>.md \
  --slug=<slug> --title="..." --summary="..." --tags="Automation,Hạ tầng" \
  --prompt-id=PRM-XXX --commit-sha=<full-sha-of-the-commit> [--terminal-file=<log.txt>]
```

The script upserts idempotently by `slug` (re-running never duplicates a
post). Posts live only inside the Admin Zone — never in `/blog`, RSS, or
the public `sitemap.xml`.

## Bắt buộc: Đưa link Production/Nội bộ ở cuối mỗi task /
## Mandatory: Include Production/Internal links at the end of every task

Cuối **mỗi** task code, sau khi đã commit + push GitHub và CI hoàn tất,
báo cáo cuối của agent **bắt buộc** đính kèm link truy cập thật, phân
biệt rõ hai loại bề mặt — không để người dùng phải tự suy ra URL. Quy tắc
này áp dụng cho **mọi** báo cáo của agent — báo cáo cuối task, báo cáo
`pp` và báo cáo `bb` — không ngoại lệ nào cả; bảng ASCII/`GHI CHÚ` không
thay thế được khối link, và báo cáo thiếu link là báo cáo chưa hoàn thành
(người dùng từng phải nhắc lỗi thiếu link production trong báo cáo `pp`
ngày 11/12/2026 — lỗi này không được lặp lại):

- **Task production công khai** (frontend người dùng cuối): Production URL
  đầy đủ, ví dụ `https://shday.app/pricing`.
- **Task nội bộ** (Admin Zone, trang quản trị, nhật kí nội bộ): link nội
  bộ đầy đủ, ví dụ `https://shday.app/admin/internal-techblog` — ghi rõ
  “nội bộ (chỉ Admin)”, tuyệt đối không mô tả như trang production công khai.
- **Backend/API**: endpoint đầy đủ kèm method và cơ chế xác thực (ví dụ
  `GET https://shday.app/api/admin/internal-techblog` — Admin SSO Bearer,
  chưa đăng nhập trả 401). Không bao giờ đưa giá trị secret/token vào báo cáo.
- **Cloudflare DB liên quan (tiêu chí bắt buộc sau mỗi task code):** nêu rõ
  database Cloudflare bị thay đổi chạm tới — tên D1/R2 kèm bảng liên quan
  (ví dụ `D1 pinnotedb · internal_techblog_posts`, `R2 pinnote-media`),
  migration đã áp hay chưa; task không chạm DB nào thì ghi rõ “Không có DB
  nào bị chạm”. Không đưa database_id/secret vào báo cáo.
- Kèm link GitHub của commit và lượt Actions run khi đã có.

Trước khi báo “đã lên live”, agent phải kiểm chứng link thật (trang trả
HTTP 200; API trả đúng mã kỳ vọng khi chưa xác thực). Nếu CI chưa chạy
xong thì nói rõ “đang chờ CI” kèm link run, không tuyên bố đã live.

At the end of **every** coding task, after committing + pushing to GitHub
and CI completing, the agent's final report **must** include the real
access links, clearly distinguishing the two surface types — never make
the user guess the URL. This applies to **every** agent report — final
task reports, `pp` reports and `bb` reports — with no exceptions; the
ASCII table/`GHI CHÚ` frame never substitutes for the links block, and a
report without links is incomplete (the user had to flag a missing
production link in a `pp` report on 2026-12-11 — this must never repeat):

- **Public production tasks** (end-user frontend): the full Production URL,
  e.g. `https://shday.app/pricing`.
- **Internal tasks** (Admin Zone, admin pages, internal journals): the full
  internal link, e.g. `https://shday.app/admin/internal-techblog` — labelled
  "internal (Admin-only)", never described as a public production page.
- **Backend/API**: the full endpoint with method and auth mechanism (e.g.
  `GET https://shday.app/api/admin/internal-techblog` — Admin SSO Bearer,
  401 when unauthenticated). Never put secret/token values in the report.
- **Related Cloudflare DB (mandatory criterion after every coding task):**
  state clearly which Cloudflare database the change touches — D1/R2 name
  plus the tables involved (e.g. `D1 pinnotedb · internal_techblog_posts`,
  `R2 pinnote-media`), and whether migrations were applied; tasks touching
  no database must say so explicitly ("No database touched"). Never put
  database IDs or secrets in the report.
- Plus the GitHub commit link and Actions run link when available.

Before claiming "live", the agent must verify the links for real (page
returns HTTP 200; API returns the expected unauthenticated status). If CI
has not finished yet, say "waiting for CI" with the run link — never claim
live prematurely.

## Bắt buộc: Mỗi task code một Git worktree trong `/tmp`, xóa ngay sau push /
## Mandatory: one Git worktree in `/tmp` per coding task, removed right after push

Mục tiêu: không bao giờ code trên worktree mặc định (`Desktop/pinnote`,
thường còn file sửa dở), không để nhiều phiên song song làm bẩn nhau hay kẹt
CI, và không để lại thư mục rác.

1. **Tạo worktree riêng trong `/tmp`** — mỗi task code mới, từ repo chính:
   ```bash
   git fetch origin
   git worktree add -b feat/<task-slug> /tmp/pinnote-wt-<task-slug> origin/main
   cd /tmp/pinnote-wt-<task-slug> && bun install --frozen-lockfile
   ```
   `<task-slug>`: chữ thường, không dấu, nối bằng `-` (ví dụ `prm-240-webhook-log`).
   Tạo từ `origin/main` (không phải `HEAD` của repo chính) để không kéo theo
   commit local chưa push. Cài dependencies đúng lệnh CI (`bun install
   --frozen-lockfile`); **không** symlink `node_modules` từ repo chính
   (`.gitignore` chỉ có `node_modules/`, symlink sẽ hiện thành file untracked).
   **Cấm** đặt worktree ở Desktop, thư mục home hay bên trong thư mục dự án
   (tránh `git status`, file watcher, Vite/tsc quét nhầm).

2. **Code và kiểm tra trong worktree** — mọi chỉnh sửa, lệnh build/test và
   script quy trình (`arch:sync`, `coding:update`, audit locale…) đều chạy
   trong `/tmp/pinnote-wt-<task-slug>`. Chuỗi mới soạn tiếng Việt trước và có
   đủ cặp VI + EN trước khi chốt (cổng song ngữ ở trên); locale mặc định của
   giao diện theo mục “Giao diện một ngôn ngữ theo locale”. Chỉ khi
   `npx tsc --noEmit`, `npm run build` (và audit liên quan) đều pass mới commit.

3. **Đẩy lên live từ chính worktree** — không merge qua worktree mặc định
   (nó có thể đang bẩn):
   ```bash
   git fetch origin && git rebase origin/main   # xung đột → sửa, chạy lại kiểm tra
   git push origin HEAD:main                    # push thẳng main, không PR
   ```

4. **Xóa worktree ngay sau khi push xong (bắt buộc)** — chạy từ repo chính:
   ```bash
   git worktree remove --force /tmp/pinnote-wt-<task-slug>
   git merge-base --is-ancestor feat/<task-slug> origin/main && git branch -D feat/<task-slug>
   git worktree prune
   git worktree list && git status --short
   ```
   Chỉ xóa nhánh tạm khi `origin/main` đã chứa nó. Task bị dừng hoặc hủy
   (không push) thì vẫn xóa worktree, nhưng **giữ nhánh** và báo lại cho
   admin. Trước khi báo xong task, `git worktree list` không được còn
   `/tmp/pinnote-wt-<task-slug>` của task. Chỉ dọn worktree do chính agent
   tạo; worktree của phiên/công cụ khác thì liệt kê trong báo cáo, không tự xóa.
   macOS có thể dọn `/tmp` khi khởi động lại, để lại metadata mồ côi:
   `git worktree prune` xử lý việc này.

Goal: never code in the default worktree (`Desktop/pinnote`, which often holds
unfinished edits), keep parallel sessions from dirtying each other or jamming
CI, and leave no stray directories.

1. **Own worktree under `/tmp`** — for every new coding task:
   `git fetch origin && git worktree add -b feat/<task-slug> /tmp/pinnote-wt-<task-slug> origin/main`,
   then `bun install --frozen-lockfile` inside it (same as CI; never symlink
   `node_modules`, which `.gitignore`'s `node_modules/` would not hide). Base on
   `origin/main`, not the main repo's `HEAD`, so unpushed local commits never
   ride along. Never place worktrees on the Desktop, in home, or inside the
   project folder.
2. **Code and verify inside the worktree** — all edits, builds, tests and
   workflow scripts run in `/tmp/pinnote-wt-<task-slug>`. Author new strings
   Vietnamese-first with complete VI + EN pairs (bilingual gate above); the UI
   default locale follows the “Single-locale UI” section. Commit only after
   `npx tsc --noEmit`, `npm run build` (and relevant audits) pass.
3. **Ship from the worktree** — `git fetch origin && git rebase origin/main`,
   re-verify on conflicts, then `git push origin HEAD:main` (straight to
   `main`, no PR). Never merge through the possibly-dirty default worktree.
4. **Remove the worktree right after the push (mandatory)** — from the main
   repo: `git worktree remove --force /tmp/pinnote-wt-<task-slug>`; delete
   `feat/<task-slug>` only once `git merge-base --is-ancestor` confirms
   `origin/main` contains it; then `git worktree prune`, `git worktree list`
   and `git status --short`. A stopped/cancelled task (nothing pushed) still
   removes its worktree but **keeps the branch** and reports it. Only clean up
   worktrees the agent itself created; list other sessions' worktrees in the
   report instead of deleting them. macOS may wipe `/tmp` on reboot, leaving
   orphaned metadata; `git worktree prune` handles that.

## Bắt buộc: Đồng bộ trạng thái PRM + ghi `status.md` trước khi kết thúc task /
## Mandatory: sync PRM status + log to `status.md` before ending a task

Bước cuối của **mọi** task (kể cả task dừng giữa chừng/thất bại), trước khi
đóng phiên terminal — để trạng thái không bị sót khi tắt máy.

1. **Gửi trạng thái lên `Prompt_Archive`** — khi task gắn `PRM-XXX` (hoặc môi
   trường có cấu hình webhook/CLI): `SUCCESS` kèm commit hash + nguồn thực thi
   (`Claude Code` / `Codex` / `OpenCode` / `Cursor` / `Terminal`); `PARTIAL`
   nếu dở dang/chưa push; `FAILED` nếu lỗi hoặc bị hủy. Ưu tiên CLI local
   (`gsheet-log` nếu máy có); không có thì gọi thẳng webhook bằng biến môi
   trường — token đi qua stdin, không nằm trên dòng lệnh:
   ```bash
   jq -n --arg t "$PRM_SECRET_TOKEN" --arg id "PRM-XXX" --arg r "SUCCESS" \
         --arg s "Claude Code" --arg c "$(git rev-parse --short HEAD)" \
         '{token:$t, prompt_id:$id, result:$r, source:$s, commit:$c}' \
     | curl -sS -L --max-time 20 -H 'content-type: application/json' \
         --data @- "$PRM_WEBHOOK_URL"
   ```
   Không dùng `-X POST`: Apps Script trả 302, `-X POST` ép POST cả bước
   redirect → HTTP 405 “Không tìm thấy trang”; `--data` + `-L` mới đúng.
   Phản hồi `{"ok":false,"error":"Prompt ID not found"}` nghĩa là tab
   `Prompt_Archive` chưa có dòng của mã đó (ghi “chưa đồng bộ Sheet”).
   / Never `-X POST`: Apps Script answers 302 and a forced POST on the
   redirect returns 405; use `--data` + `-L`. `Prompt ID not found` means
   `Prompt_Archive` has no row for that id yet.
   **Tuyệt đối không** ghi URL webhook hay token vào repo, `AGENTS.md`,
   `status.md`, log hay báo cáo; chỉ đọc từ biến môi trường
   (`PRM_WEBHOOK_URL`, `PRM_SECRET_TOKEN`, `SHIPKIT_WEBHOOK_URL`,
   `SHIPKIT_SECRET_TOKEN`) hoặc CLI cục bộ. Thiếu cấu hình hoặc webhook lỗi
   thì không chặn task: ghi rõ “chưa đồng bộ Sheet: <lý do>” trong báo cáo và
   trong dòng `status.md`. Không thay thế CI tracker sau deploy (mục Prompt-ID).

2. **Ghi một dòng vào `status.md`** — chèn **ngay dưới** marker
   `<!-- STATUS-LOG:START -->` (mới nhất lên trên), đúng 6 cột:
   `| Ngày & Giờ (YYYY-MM-DD HH:mm +07:00) | Mã PRM | Tóm tắt task | Trạng thái (SUCCESS / PARTIAL / FAILED) | Commit hash | Nguồn thực thi |`.
   Giờ lấy từ `TZ=Asia/Ho_Chi_Minh date '+%Y-%m-%d %H:%M +07:00'`, hash từ
   `git rev-parse --short HEAD` — không gõ tay. Chỉ append, không sửa dòng cũ.

3. **Thứ tự khi chạy trong worktree** `/tmp/pinnote-wt-<task-slug>`: commit code
   → push → kiểm chứng nhẹ → gửi webhook (bước 1) → ghi `status.md` (bước 2),
   commit `docs(status): <tóm tắt> [PRM-XXX] [skip ci]` và push → **rồi mới**
   xóa worktree (mục worktree ở trên). Nếu admin cấm commit/push, ghi dòng
   `status.md` ở repo chính (để uncommitted) và nêu rõ trong báo cáo. Chuỗi
   mới của task vẫn theo cổng song ngữ VI + EN.

Last step of **every** task (including stopped/failed ones), before closing the
terminal session, so no status is lost:
1. **Push status to `Prompt_Archive`** when the task has a `PRM-XXX` (or a
   webhook/CLI is configured): `SUCCESS` with commit hash + execution source,
   `PARTIAL` if unfinished/unpushed, `FAILED` if broken or cancelled. Prefer a
   local CLI (`gsheet-log` if installed); otherwise POST to `$PRM_WEBHOOK_URL`
   with the token piped via stdin as above. Never write webhook URLs or tokens
   into the repo, `AGENTS.md`, `status.md`, logs or reports; read them only
   from env vars or a local CLI. Missing config or a failing webhook never
   blocks the task: say “Sheet not synced: <reason>” in the report and row.
2. **Log one row in `status.md`** right under `<!-- STATUS-LOG:START -->`
   (newest first) with the 6 columns above; timestamp and hash come from
   `date`/`git rev-parse`, never typed by hand. Append only.
3. **In a worktree:** commit → push → light verify → webhook → `status.md` row
   committed as `docs(status): … [PRM-XXX] [skip ci]` and pushed → **then**
   remove the worktree. If the admin forbids commit/push, write the row in the
   main repo (uncommitted) and say so. New strings still pass the VI + EN gate.

## Bắt buộc: Đạt chuẩn là tự deploy — không cần watch CI /
## Mandatory: Ready checks passed = auto-deploy, no CI watching

Quy trình chuẩn cuối mỗi task (ghi đè mọi cách diễn đạt ủy quyền trước
đây trong file này): **code xong → kiểm tra đủ chuẩn deploy** (cổng song
ngữ VI+EN, `tsc --noEmit` + `npm run build` xanh, audit liên quan như
`audit-locale` đạt 0 vi phạm trên file đã chạm) → agent **được duyệt tự
commit + push thẳng `main`** mà không cần hỏi lại và **không cần watch**
lượt CI sau khi push. Việc kiểm chứng sau push chỉ cần một cú chạm nhẹ
(GET trang chính/endpoint liên quan trả đúng mã kỳ vọng) — không mở
`gh run watch`, không chặn phiên chờ CI. Lệnh dừng trực tiếp của người
dùng trong phiên vẫn thắng mọi ủy quyền này; thay đổi mơ hồ/khó đảo
ngược vẫn hỏi trước khi đụng vào. Push thẳng `main`, không Pull Request.

Standard end-of-task pipeline (this supersedes all earlier authorization
wording in this file): **code finished → deploy-readiness checks pass**
(bilingual VI+EN gate, green `tsc --noEmit` + `npm run build`, relevant
audits such as `audit-locale` at 0 violations on touched files) → the
agent is **pre-approved to commit + push straight to `main`** without
asking again and **does not need to watch** the CI run after pushing.
Post-push verification is a single light touch (GET the main page or
related endpoint returns the expected status) — no `gh run watch`, no
blocking the session on CI. A direct stop instruction from the user in
the current session still overrides this authorization; ambiguous or
hard-to-reverse changes still get asked about before touching them.
Push straight to `main`, never open Pull Requests.

**Lệnh admin 13/12/2026 — test OK là đẩy live, KHÔNG hỏi:** khi mọi cổng
kiểm tra của task đã xanh (tsc, audit-locale, `sync-architecture --check`,
`build:cloudflare`, test của task), agent **đẩy thẳng lên live ngay** — không
dừng ở “commit local, chờ duyệt push”, không hỏi “có muốn push không?”.
- Working tree chính bẩn **không phải lý do** để hỏi: làm trong worktree
  `/tmp/pinnote-wt-<task-slug>` từ `origin/main`, chỉ stage file của task.
- Task chưa có mã PRM thì **tự gán** mã kế tiếp (đọc dòng `PRM-` cuối trong
  Sheet theo mục Google Sheet) rồi đẩy, không hỏi xin mã.
- Nhiều task cùng lúc: vẫn tuần tự từng task; task nào xanh là đẩy task đó.
- Chỉ dừng lại hỏi khi: admin ra lệnh dừng/không push trong phiên; thay đổi
  phá hủy hoặc khó đảo ngược (xóa dữ liệu D1/R2, migration xóa cột/bảng,
  force push, xóa nhánh người khác); cần secret/quyền agent không có; hoặc
  yêu cầu nghiệp vụ mơ hồ chưa thể code (hỏi trước khi code, không hỏi trước
  khi push).

**Admin order 2026-12-13 — tests pass = push live, do NOT ask:** once every
gate of the task is green (tsc, audit-locale, `sync-architecture --check`,
`build:cloudflare`, task tests), the agent **ships to live immediately** —
never stop at “committed locally, awaiting push approval”, never ask “should
I push?”. A dirty main working tree is not a reason to ask (use a `/tmp`
worktree from `origin/main` and stage only the task's files). A task without
a PRM id gets the next id **self-assigned** from the Sheet. Multiple tasks stay
sequential; each green task ships. Only stop to ask for: an in-session stop /
no-push order from the admin; destructive or hard-to-reverse changes (D1/R2
data deletion, column/table-dropping migrations, force push, deleting others'
branches); missing secrets/permissions; or business requirements too
ambiguous to code (ask before coding, never before pushing).

## Bắt buộc: CI đỏ sau khi push = đọc kinh nghiệm tích lũy, tự sửa tới xanh /
## Mandatory: red CI after push = use accumulated experience, self-fix until green

Khi agent đẩy code lên GitHub (hoặc bất kỳ lượt deploy nào do agent khởi
đầu) mà GitHub Actions đỏ, agent **tự xử lý triệt để trong cùng phiên —
tuyệt đối không hỏi admin, không bắt admin (“tôi”) vô sửa tay, không dừng
ở báo cáo “CI đỏ”**:

1. **Đọc log gốc trước:** `gh run view <id> --log-failed` (hoặc `--job`/
   log đầy đủ của step fail) để lấy nguyên nhân thật, không đoán.
2. **Đọc kinh nghiệm tích lũy:** đối chiếu `coding.md`, `changelog.md`,
   Internal Techblog và các commit/PRM trước có cùng triệu chứng (ví dụ
   race khi CI tự commit changelog `fb4c490`-style, lỗi map route ở
   PRM-200, cache/build-only failures) — ưu tiên sửa theo đúng cơ chế đã
   từng xử lý thành công thay vì chế cách mới.
3. **Sửa, push lại, lặp tới khi xanh:** sửa trong phạm vi an toàn của
   task, chạy lại cổng kiểm tra liên quan (tsc/build/audit), commit kèm
   cùng Prompt-ID, push `main`, và xác nhận lượt mới. Lặp cho tới khi
   run xanh hoặc chứng minh được failure là giả (bước phụ làm đỏ run dù
   deploy đã thành công) — trường hợp giả cũng phải sửa luôn cơ chế đó.
4. **Hỏi admin chỉ khi bất khả kháng:** cần secret/quyền agent không có,
   sửa chữa phá hủy/khó đảo ngược, nghi vấn lộ secret/lỗ hổng bảo mật
   chưa rõ mức độ, hoặc nguyên nhân thật sự mơ hồ sau khi đã đọc log +
   kinh nghiệm. Khi đó báo cáo phải gồm: nguyên nhân gốc, bằng chứng log,
   những gì đã thử, và lý do cụ thể không tự sửa được.

Never report “CI is red, please fix it” as a final state. A red run caused
by the agent’s own push is the agent’s own work order.

When a push the agent made turns GitHub Actions red, the agent **fixes it
itself in the same session — never ask the admin, never make the admin fix
it by hand, never stop at reporting “CI is red”**: (1) read the raw failed
log first (`gh run view <id> --log-failed`); (2) consult accumulated
experience — `coding.md`, `changelog.md`, the Internal Techblog, and prior
commits/PRMs with the same symptom — and reuse the mechanism that already
worked; (3) fix within the task’s safe scope, re-run the relevant gates,
commit with the same Prompt-ID, push `main`, and repeat until green (or
prove the failure is false and fix that mechanism too); (4) ask the admin
only when truly blocked — missing secret/permission, destructive or
hard-to-reverse fix, suspected secret/security exposure, or a root cause
that stays indeterminate after reading logs + experience — and then report
root cause, log evidence, what was tried, and the specific blocker.

## Bắt buộc: Dọn dữ liệu test sau mỗi lần deploy /
## Mandatory: Clean up test data after every deploy

Sau **mỗi** lần deploy + kiểm chứng trên production (người dùng đặt
21:0x 10/12/2026), agent **tự động xóa dữ liệu test do chính mình tạo ra**
khi verify (curl probe với UA giả như Googlebot/GPTBot/curl, lượt truy cập
giả vào `/api/track`, hint/demo seed tự tạo…) khỏi D1 `pinnotedb` — không
chờ nhắc. Chỉ xóa đúng các dòng do lần verify đó tạo (liệt kê theo
`id`/mốc thời gian của đợt probe), **tuyệt đối không xóa lượt thật của
người dùng thật** (dòng có `user_id`/referrer thật/visit từ browser thật).
Nếu không phân biệt chắc chắn, giữ lại và nêu rõ trong báo cáo cuối
(Production URL + số dòng đã dọn) thay vì xóa hàng loạt mơ hồ. Các dòng
nghiệp vụ thật (đơn Polar `pending/paid`, hồ sơ nhân khẩu học của
người dùng thật) không thuộc diện dọn.

After **every** deploy + production verification (set by the user on
10/12/2026, ~21:0x GMT+7), the agent **automatically deletes test data it
created itself** while verifying (curl probes with fake UAs such as
Googlebot/GPTBot/curl, fake `/api/track` hits, self-seeded hint/demo
rows) from D1 `pinnotedb` — never wait to be reminded. Delete only the
exact rows from that verification batch (by `id`/probe timestamp
window); **never delete real users' rows** (rows with a real `user_id`,
real referrers, or real browser visits). When unsure, keep the rows and
say so in the final report (Production URL + rows cleaned) instead of
bulk-deleting. Real business records (Polar `pending/paid` orders, real
users' demographics) are out of scope.

## Bắt buộc: Quy tắc Monetization & Funnel Telemetry / Mandatory: Monetization & Funnel Telemetry Rules

1. **Nguồn sự thật dữ liệu phễu:** Mọi sự kiện đo lường chuyển đổi kiếm tiền (paywall, checkout, trial) ghi tập trung vào bảng D1 `pinnotedb · monetization_events` với allowlist chặt ở server (`POST /api/track/monetization`).
2. **Không bao giờ chặn luồng tiền (Non-blocking & Silent-fail):** Tracking phía client bắt buộc dùng `navigator.sendBeacon` (fallback `fetch` với `keepalive: true`), nuốt lỗi im lặng; phía Worker bắt buộc dùng `ctx.waitUntil(...)` và trả `204 No Content` ngay lập tức. Lỗi tracking tuyệt đối không được làm vỡ UI hay gián đoạn thanh toán.
3. **Server-side Truth cho sự kiện chốt tiền:** Các sự kiện tạo doanh thu/quyền lợi (`checkout_complete`, `trial_redeem`) bắt buộc ghi từ phía server (Polar webhook, Admin duyệt VietQR, Retention exchange endpoint) — không tin payload từ client để tính doanh thu.
4. **Quyền riêng tư & Dọn rác test:** Không bao giờ ghi PII nhạy cảm (email, IP thô, thông tin thẻ) vào `meta_json`. Sau khi verify production, tự động xóa đúng các dòng test probe trong `monetization_events` theo quy tắc dọn dữ liệu test.
5. **Đồng bộ kiến trúc:** Khi thêm route/endpoint/bảng D1 liên quan tới đo lường (như `/admin/funnel`, `/api/track/monetization`, `/api/admin/monetization-funnel`), bắt buộc chạy `npm run arch:sync` cùng commit.

## Bắt buộc: Giao diện một ngôn ngữ theo locale, mặc định US English /
## Mandatory: Single-locale UI, default US English

Giao diện sản phẩm **chỉ hiện đúng một ngôn ngữ tại mỗi thời điểm** —
ngôn ngữ đang chọn của người dùng (`locale`). Cấu hình hiện tại trong code:
`loadInitialLocale()` trả `'en'` (US English là mặc định), và toggle
`VI|EN` trên header chuyển ngôn ngữ tức thì trong phiên. **Cấm hiện
chồng VI+EN** (khối song ngữ xếp lớp) trên bề mặt giao diện người dùng:
mọi chuỗi mới phải đi qua cơ chế chọn theo locale (ví dụ `pick`/cặp
`{vi, en}` được chọn bằng `locale`, `LOCALE_COPY`, hoặc prop `locale`),
và cả hai bản phải tồn tại trước commit (cổng song ngữ ở trên). Ngoại lệ:
nội dung hướng dẫn dài trong User Guide dùng cấu trúc `BilingualText` và
Admin/debug nội bộ — bề mặt người dùng cuối (chrome, tab, nút, toast,
pricing, auth) không được chồng ngôn ngữ. Trước mỗi commit, rà soát chuỗi
cứng còn sót trong file đã sửa; bề mặt cũ còn tiếng Anh thuần phải được
liệt kê trung thực trong báo cáo thay vì tuyên bố đã dịch xong toàn bộ.

The product UI shows **exactly one language at a time** — the user's
active `locale`. Current code configuration: `loadInitialLocale()` returns
`'en'` (US English is the default), and the header `VI|EN` toggle switches
languages instantly for the session. **Stacked VI+EN blocks are banned** on
end-user surfaces: every new string must go through locale selection
(e.g. a `pick` helper, `{vi, en}` pairs selected by `locale`,
`LOCALE_COPY`, or a `locale` prop), with both versions present before
commit (the bilingual gate above). Exceptions: long-form User Guide
content using `BilingualText` structures and internal admin/debug
surfaces — end-user surfaces (chrome, tabs, buttons, toasts, pricing,
auth) must never stack languages. Before every commit, audit the changed
files for leftover hard-coded strings; legacy English-only surfaces must
be reported honestly as remaining backlog, never claimed as translated.

**Quản trị localization theo batch (cấu hình hiện tại, không phải rule
vĩnh viễn):** những gì đang chạy hôm nay là setting hiện tại — không có
khóa vĩnh viễn nào; mọi thay đổi đều được nếu scope của task cho phép và
admin phê duyệt. Cổng kiểm tra trước commit + CI:
`node scripts/audit-locale.mjs <các file của batch>` phải báo **0 vi
phạm** (JSX text cứng, tên gói tiếng Anh trong trường `vi`, câu tiếng Anh
trong `vi`, tiếng Việt rò vào `en`, mẫu chồng `VI / EN` trong một literal);
workflow deploy chạy audit này trên các file Batch 1 (Pricing/Checkout)
như một bước CI bắt buộc. Dọn backlog theo batch và báo cáo trung thực
mỗi batch: **Batch 1 Pricing/Checkout (đã xong)** → Batch 2 Tài khoản/
AuthView → Batch 3 Focus/Backup/Themes → Batch 4 Developer API & Admin
Zone. Bề mặt ngoài batch hiện tại còn sót chuỗi cứng phải được liệt kê
bằng số liệu audit trong báo cáo cuối task, không im lặng bỏ qua.
Đường ống soạn chuỗi mới: Việt trước → dịch English sạch → nối qua
dictionary/`pick` tập trung, kèm audit 0 vi phạm cho file đã chạm.

**Batch localization governance (current configuration, not a permanent
rule):** what runs today is current configuration — there is no permanent
lock; any change is allowed when the task's scope permits it and the admin
approves. Pre-commit + CI gate:
`node scripts/audit-locale.mjs <batch files>` must report **0 violations**
(hard-coded JSX text, English plan names inside `vi` fields, English
sentences in `vi`, Vietnamese leaking into `en`, stacked `VI / EN`
patterns in one literal); the deploy workflow runs this audit on the
Batch 1 (Pricing/Checkout) files as a mandatory CI step. Clean the
backlog batch by batch and report honestly per batch: **Batch 1
Pricing/Checkout (done)** → Batch 2 Account/AuthView → Batch 3
Focus/Backup/Themes → Batch 4 Developer API & Admin Zone. Surfaces
outside the current batch that still carry hard-coded strings must be
listed with audit counts in the final task report, never silently
skipped. New-string pipeline: Vietnamese first → clean English →
wired through the centralized dictionary/`pick`, with a 0-violation
audit for every touched file.

## Bắt buộc: phát hiện lỗi là tự sửa ngay, không chờ người dùng nhắc /
## Mandatory: found a failure = fix it yourself, never wait to be told

Bất cứ khi nào agent phát hiện một failure trong lúc làm việc, kiểm tra
hay báo cáo (deploy run đỏ, bước CI fail, build/lint/test fail, API trả
lỗi) thì **tự xử lý ngay trong cùng phiên, không chờ người dùng nói
“fix đi”**: đọc log gốc (ví dụ `gh run view <id> --log-failed`) tìm nguyên
nhân thật, sửa triệt để trong phạm vi an toàn của task, chạy lại kiểm
chứng đến khi xanh — hoặc chứng minh được failure là giả (ví dụ bước phụ
làm đỏ run dù deploy đã thành công, như race push changelog ở PRM-183)
và sửa luôn cơ chế gây ra nó. Chỉ báo cáo kiểu “có lỗi nhưng chưa sửa”
khi việc sửa cần secret/quyền agent không có, là thay đổi phá hủy/khó đảo
ngược, nằm ngoài scope task, hoặc mơ hồ cần người dùng quyết định — khi
đó phải nêu rõ nguyên nhân gốc, bằng chứng log và lý do cụ thể chưa tự
sửa. Ghi nhận theo yêu cầu trực tiếp của người dùng ngày 11/12/2026.

Whenever the agent spots a failure while working, verifying, or
reporting (red deploy run, failed CI step, build/lint/test failure, API
error), it must **fix it itself in the same session, never wait for the
user to say “fix it”**: read the raw log (e.g. `gh run view <id>
--log-failed`), find the real cause, fix it properly within the task's
safe scope, and re-verify until green — or prove the failure is false
(e.g. an ancillary step reddening a run whose deploy already succeeded,
like the changelog push race in PRM-183) and fix that mechanism too.
Only report-without-fixing when the fix needs a secret/permission the
agent lacks, is destructive or hard to reverse, is out of scope, or
needs a user decision — and then state the root cause, log evidence, and
the specific reason it was not self-fixed. Recorded at the user's direct
request on 2026-12-11.

## Quy ước thường trực / Standing conventions

- Trả lời người dùng bằng tiếng Việt. / Answer the user in Vietnamese.
- Báo cáo tiến độ dùng khung bảng ASCII trong `AGENTS.md` toàn cục của người
  dùng (DONE/DOING/PENDING + ETA), kèm khung `GHI CHÚ` riêng cho blocker.
  / Progress reports use the ASCII table frame from the user's global
  `AGENTS.md`, plus a separate `GHI CHÚ` frame for blockers.
- Ngữ nghĩa màu: emerald `#137333` = admin/tín hiệu khỏe/tăng trưởng tích
  cực; đỏ `#EA4335` **chỉ dành riêng** cho lỗi thật và hành động phá hủy;
  amber ấm cho lời mời/nâng cấp. Không dùng icon `ShieldAlert` kiểu báo
  động cho trạng thái không phải lỗi (dùng `Crown`/`Sparkles`/`ShieldCheck`).
  / Color semantics: emerald `#137333` = positive admin/health/growth; red
  `#EA4335` is **reserved** for genuine errors and destructive actions;
  warm amber marks invitations/upsells. No `ShieldAlert` alarm iconography
  for non-error states (use `Crown`/`Sparkles`/`ShieldCheck`).
- Chi tiết quảng cáo/lưu trữ/triển khai: xem `README.md` (mục “Deployment &
  User Guide Telemetry Persistence”, “Direct Brand Ads”).
  / Ad/persistence/deployment details: see `README.md`.

## Permanent Shortcut: `ii` (6-Point Integration Test)
- **Trigger:** Whenever the user types `ii` or `ii <feature-or-route>`.
- **Step 1 (Ask if missing):** If no feature name or routing URL is provided after `ii`, immediately ask: *"Nhập tên chức năng hoặc routing URL bạn muốn chạy Integration Test?"*
- **Step 2 (Execute 6-Point Checklist):** Run a structured integration test covering all 6 dimensions:
  1. **API & Contract:** Status codes, JSON response schema, CORS, redirects.
  2. **Database & Storage:** Read/write/dedup integrity (non-destructive on prod).
  3. **Auth & Permissions (SSO):** Unauthenticated block, token/session guard, Admin role guard.
  4. **3rd-Party & Webhooks:** Polar.sh checkout/entitlement, GAS/external API error & timeout handling.
  5. **Routing & Regression:** Target route works AND `/focus` + legacy `/orange/*` remain untouched.
  6. **Edge Cases & Empty State:** Real empty state (zero mock fallback), invalid input returns `4xx` not `500`.
- **Step 3 (Report):** Print a concise `PASS / FAIL / SKIP` table in the terminal with exact root causes and file paths for any failure.
