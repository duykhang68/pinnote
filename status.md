# PinNote — Báo cáo trạng thái thực thi (2026-12-08 → 2026-12-13)

> Sinh tự động từ bằng chứng thật: `git log --all`, `git cherry`, `git status`, `git stash list`, `git worktree list`, `gh run list` (276 run gần nhất), mtime file. Không giờ/hash nào gõ tay.

## Tóm tắt tổng quan

- **Thời điểm xuất báo cáo:** 2026-12-13 03:25:52 +07:00
- **Nhánh hiện tại:** `main` — HEAD `656923a` (2026-12-12 21:53 +07:00) fix(ui): breadcrumb labels FinPocket/HSBC/Checkout and derives unknown routes from pathname
- **Commit mới nhất trên `origin/main`:** `e870c6a` (2026-12-13 01:55 +07:00) docs(techblog): publish 0081 admin academic test window
- **`main` local so với `origin/main`:** ahead 3 / behind 42 (đã phân kỳ — xem Bảng 2)
- **Phạm vi commit:** 504 commit từ 2026-12-08 (commit sớm nhất thực tế: 2026-12-10 00:16; không có commit nào ngày 08–09/12) = 295 commit người/agent + 209 commit bot changelog `github-actions[bot]` (không liệt kê từng dòng).
- **Mã PRM có bằng chứng:** 89 mã; 124 commit không gắn PRM (Bảng 1B).
- **CI:** run mới nhất `c23a806` 2026-12-13 01:54 → `success`; 35 run đỏ/hủy trong lịch sử, tất cả có run xanh sau đó.
- **`git stash list`:** trống.
- **Nguồn chạy:** chỉ ghi “Claude Code” khi commit có trailer `Co-Authored-By: Claude`, “OpenCode” khi commit nằm trên worktree OpenCode (theo `git worktree list`); còn lại ghi “Không xác định” kèm git author — git không lưu công cụ đã chạy.

## Nhật ký trạng thái task (mới nhất lên trên)

Mỗi task chèn 1 dòng ngay dưới marker START (quy tắc trong `AGENTS.md`, mục “Đồng bộ trạng thái PRM + ghi `status.md`”). Không ghi URL/token.

| Ngày & Giờ (YYYY-MM-DD HH:mm +07:00) | Mã PRM | Tóm tắt task | Trạng thái (SUCCESS / PARTIAL / FAILED) | Commit hash | Nguồn thực thi |
|---|---|---|---|---|---|
<!-- STATUS-LOG:START -->
| 2026-12-13 04:10 +07:00 | PRM-252 | Tìm money.md trên Mac (không còn, mất 12/12 14:03–21:29) + dựng lại money.md từ code thật | SUCCESS — đã push main; chưa đồng bộ Sheet Prompt_Archive: tab chưa có dòng PRM-252 | `237cc64` | Claude Code |
| 2026-12-13 03:51 +07:00 | PRM-251 | Hotfix /pinnote rớt về Hub: gỡ nhánh render Hub + chốt chặn tab home | SUCCESS — live (run 49024497140 xanh, bundle index-BZt7vepU.js); chưa đồng bộ Sheet Prompt_Archive: webhook trả “Prompt ID not found” (tab chưa có dòng mã này) | `46db7ac` | Claude Code |
| 2026-12-13 03:51 +07:00 | PRM-250 | Shell: header/footer/bottom nav mọi route + breadcrumb khớp route (30 route) | SUCCESS — live (run 49024497140 xanh, bundle index-BZt7vepU.js); chưa đồng bộ Sheet Prompt_Archive: webhook trả “Prompt ID not found” (tab chưa có dòng mã này) | `8519c2d` | Claude Code |
| 2026-12-13 03:51 +07:00 | PRM-249 | /pet-club: khách 3 lượt nựng chung + khóa Chọn ra chuồng, mời đăng nhập | SUCCESS — live (run 49024497140 xanh, bundle index-BZt7vepU.js); chưa đồng bộ Sheet Prompt_Archive: webhook trả “Prompt ID not found” (tab chưa có dòng mã này) | `95eda00` | Claude Code |
| 2026-12-13 03:42 +07:00 | — | Hotfix /pinnote rớt về Hub khi bấm quay lại: gỡ nhánh render Hub + chốt chặn tab 'home' | PARTIAL — commit local `ebce87a` trên `fix/pinnote-hub-flicker` (chồng lên `45b8779`, worktree `/tmp/pinnote-wt-pinnote-hub-flicker`), chưa push; không gửi webhook vì chưa có PRM | `ebce87a` | Claude Code |
| 2026-12-13 03:41 +07:00 | — | Shell: header/footer/bottom nav trên mọi route + breadcrumb khớp route (30 route đã render kiểm chứng) | PARTIAL — commit local `45b8779` trên `fix/shell-header-footer-breadcrumb` (worktree `/tmp/pinnote-wt-shell-header-footer-breadcrumb`), chưa push; không gửi webhook vì chưa có PRM | `45b8779` | Claude Code |
| 2026-12-13 03:36 +07:00 | — | /pet-club: khách chưa đăng nhập được 3 lượt nựng (tính chung), lời mời đăng nhập; khóa "Chọn ra chuồng", chỉ xem bé mặc định | PARTIAL — commit local `e0dae2d` trên nhánh `feat/pet-club-guest-limit` (worktree `/tmp/pinnote-wt-pet-club-guest-limit`), chưa push; không gửi webhook vì chưa có PRM | `e0dae2d` | Claude Code |
| 2026-12-13 03:30 +07:00 | — | Bộ skill dùng chung `.agents/skills/` (design-system-guard, smart-coding, auto-fix-debug, project-workflow-sync) + symlink `.claude/skills/` + chỉ mục AGENTS.md | PARTIAL — đã tạo, chưa commit; không gửi webhook vì task không gắn PRM | — (HEAD `656923a`) | Claude Code |
| 2026-12-13 03:26 +07:00 | — | AGENTS.md: quy tắc đồng bộ trạng thái PRM qua webhook + ghi `status.md` cuối mỗi task | PARTIAL — đã sửa, chưa commit; không gửi webhook vì task không gắn PRM | — (HEAD `656923a`) | Claude Code |
| 2026-12-13 03:26 +07:00 | — | Rà soát lịch sử 08–13/12 và xuất `status.md` | PARTIAL — file đã tạo, chưa commit; không gửi webhook vì task không gắn PRM | — (HEAD `656923a`) | Claude Code |
<!-- STATUS-LOG:END -->

## Bảng 1A — Đã hoàn thành (`SUCCESS`) theo mã PRM

Tiêu chí: có ít nhất một commit mang mã PRM nằm trên `origin/main` (đã push, đi qua pipeline deploy). Giờ hoàn thành = commit cuối của mã đó trên `origin/main` (GMT+7).

| STT | Mã PRM (nếu có) | Ngày & Giờ Hoàn Thành (YYYY-MM-DD HH:mm) | Tên Task / Phạm Vi | Commit Hash | Nguồn Chạy (Claude Code / Codex / Terminal) | Ghi Chú Kiểm Chứng |
|---|---|---|---|---|---|---|
| 1 | PRM-142 | 2026-12-11 03:35 | fix(ui): eliminate VI/EN toggle and tab-switch layout shift (CLS=0) | `b56de12` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 2 | PRM-143 | 2026-12-11 02:34 | ci: add automated prompt deploy status tracker | `89fd9d2` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 3 | PRM-144 | 2026-12-11 03:08 | feat(admin): add internal techblog journal and publish first post | `f1d7569`, `c8c8a41` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 4 | PRM-145 | 2026-12-11 03:31 | feat(auth): silent global role pre-check to eliminate route permission flash | `74962cf`, `ab1f85e` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 5 | PRM-146 | 2026-12-11 03:39 | fix(security): prevent private note leak on /focus after logout and isolate user storage | `facce09`, `6dc9279` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×1 |
| 6 | PRM-147 | 2026-12-11 04:06 | feat(word-break): add live retention time HUD and account retention exchange | `841b1de`, `339dd27`, `5e574cf`, `69e01e6`, `4abe3b0`, `58d4451` | Không xác định (git author: `duykhang68`) | 6 commit trên `origin/main`; CI: success×6 |
| 7 | PRM-148 | 2026-12-11 04:25 | fix(aiblog): restore aiblog.shday.app to Still Here, isolate techblog to workers.dev preview | `47a99df`, `51e1785` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 8 | PRM-149 | 2026-12-11 04:40 | fix(pricing): smart jump alignment and collapsible sections | `c870580` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 9 | PRM-150 | 2026-12-11 04:54 | feat(home): complete shday.app landing page, EN-first toggle, pro CTA, and /pinnote route | `15eb27f`, `a5e572e`, `7dd255d` | Không xác định (git author: `duykhang68`) | 3 commit trên `origin/main`; CI: success×3 |
| 10 | PRM-152 | 2026-12-11 05:20 | feat(pet-club): pilot port pet-club content and logic to /pet-club with shday branding | `508be3b`, `7f27bb3`, `c4cb523` | Không xác định (git author: `duykhang68`) | 3 commit trên `origin/main`; CI: success×2, failure×1 |
| 11 | PRM-153 | 2026-12-11 05:34 | feat(commerce): Polar D1 entitlement lifecycle, real Cloud Sync, CLS=0 and single-language UI | `8d1e2df`, `ff6fac1`, `0cf5391`, `163978e` | Không xác định (git author: `duykhang68`) | 4 commit trên `origin/main`; CI: success×1, failure×1 |
| 12 | PRM-154 | 2026-12-11 05:43 | feat(pet-club): wire real Polar payments via storage.ts seam — Free daily play + VIP passes $14/$24 | `6bacfe0`, `975b3de` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 13 | PRM-155 | 2026-12-11 07:09 | feat(inner-peace): port Focus Garden to public /inner-peace with quiet-session rebrand | `4f40b66`, `e381893`, `2dcbf4d`, `0741c06` | Không xác định (git author: `duykhang68`) | 4 commit trên `origin/main`; CI: success×2, failure×2 |
| 14 | PRM-156 | 2026-12-11 05:56 | feat(og): upgrade OG image system v2 (34 covers, WCAG AAA, static per-route stubs), public blog post, smart-jump fix | `fba95ca` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 15 | PRM-157 | 2026-12-11 06:19 | fix(changelog): footer counter uses shared public builder, shows true total | `3252e03`, `d78a2fc` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 16 | PRM-158 | 2026-12-11 06:19 | refactor(layout): extract pet-club layout architecture into shared primitives, document on branding | `15b8cf2`, `d78a2fc` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 17 | PRM-159 | 2026-12-11 06:19 | fix(auth): popup-first mobile Google SSO + redirect settlement race | `944aab3`, `d78a2fc` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 18 | PRM-160 | 2026-12-11 06:19 | feat(pet-club): harden Polar entitlement seam states, keep Free daily | `10c3950`, `d78a2fc` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 19 | PRM-161 | 2026-12-11 06:17 | chore(pet-club): configure live Polar VIP pass products (/) | `0f12cbf` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 20 | PRM-162 | 2026-12-11 06:23 | docs(agents): add bb shortcut - verify undeployed files and sync local when all live | `552dc57` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 21 | PRM-163 | 2026-12-11 06:32 | audit(security-sso-perf): full-stack security, Google SSO, and performance audit with permanent guardrails | `6409cf8`, `97962f3` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 22 | PRM-164 | 2026-12-11 06:35 | perf(ui): mobile-first lazy loading, passive listeners, and typography wrapping | `c786a57`, `3ff9a38` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×1, failure×1 |
| 23 | PRM-165 | 2026-12-11 21:15 | perf(ui): optimize PC, MacBook, tablet, and dual-pane layout, speed, and typography | `a6a8f2a`, `3ff9a38`, `e4a5733` | Không xác định (git author: `duykhang68`) | 3 commit trên `origin/main`; CI: success×2, failure×1 |
| 24 | PRM-166 | 2026-12-11 06:42 | refactor(shell): remove second desktop utility bar outside /focus, sync icon in main header | `fab9fbf`, `5167650` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 25 | PRM-167 | 2026-12-11 06:46 | hotfix(auth): restore working Firebase popup SSO — add missing popupRedirectResolver | `51cff47`, `584dacd` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×1, failure×1 |
| 26 | PRM-168 | 2026-12-11 06:58 | docs(agents): retire legacy /focus protection rule, English-first product scope | `3512808` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 27 | PRM-169 | 2026-12-11 07:06 | feat(inner-peace): restore legacy Lights On/Off feature from Desktop/stillhere | `2f43b9c`, `dff1877` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 28 | PRM-170 | 2026-12-11 07:06 | feat(copy): US English-first product scope and official press release | `fea5ae2`, `dff1877` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 29 | PRM-171 | 2026-12-11 07:09 | feat(home): add 3 featured product CTA banners on landing page | `2dcbf4d`, `0741c06` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×1, failure×1 |
| 30 | PRM-172 | 2026-12-11 07:16 | fix(cache): prevent and recover stale dynamic module chunk errors like WordBreakGame | `2baaef2`, `ef716f4`, `c752c1f` | Không xác định (git author: `duykhang68`) | 3 commit trên `origin/main`; CI: success×2, failure×1 |
| 31 | PRM-179 | 2026-12-11 07:27 | feat(pricing): polish scannable US English descriptions across all PinNote Pro plans | `8655bb6`, `bf66408`, `e243b26`, `4f36439` | Không xác định (git author: `duykhang68`) | 4 commit trên `origin/main`; CI: success×3, failure×1 |
| 32 | PRM-180 | 2026-12-11 19:10 | feat(content): add bilingual iPhone Duo blog and press release for PinNote | `45eb260`, `d4025bc` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×1, failure×1 |
| 33 | PRM-181 | 2026-12-12 06:43 | fix(blog): hide alt-language section when VI/EN bodies are identical | `31f74de`, `3d09e28`, `1abf898`, `5268297` | Không xác định (git author: `duykhang68`) | 4 commit trên `origin/main`; CI: success×3, failure×1 |
| 34 | PRM-182 | 2026-12-11 19:41 | feat(netlog): stage 1 route shell types and empty state for /net-log-v2 | `cd7efef`, `e014e65`, `aec6c84`, `ccf6c10`, `57f087d`, `d7e62a0` | Không xác định (git author: `duykhang68`) | 6 commit trên `origin/main`; CI: success×5, failure×1 |
| 35 | PRM-183 | 2026-12-11 19:45 | fix(ci): retry changelog push with rebase so ancillary step cannot fail successful deploy | `e7c86e8`, `8fd3c65` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: cancelled×1, success×1 |
| 36 | PRM-184 | 2026-12-11 21:23 | feat(netlog): GAS spreadsheet lookup, raw VCB notification parser, shortcut generator | `a950edc`, `44a6857` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 37 | PRM-185 | 2026-12-11 21:49 | feat(hsbc-sao-ke): direct read-only HSBC sheet access, manual labels, canonical route | `0a6569e`, `b638f0b` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 38 | PRM-186 | 2026-12-11 21:51 | feat(gas): standalone changelog monitor for HSBC sheet sync/edit history | `3fdb65d`, `fefeb9e` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 39 | PRM-187 | 2026-12-11 22:01 | feat(gas): auto-format all HSBC sheet tabs in changelog monitor | `d5ec579`, `3486ad3` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 40 | PRM-188 | 2026-12-11 22:23 | fix(gas): auto-detect HSBC sheet by tx_id schema, skip legacy bound sheets | `0e5ddce`, `f6d8ae9` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 41 | PRM-189 | 2026-12-11 22:30 | fix(hsbc-sao-ke): move transaction ledger to full-width row below summary | `7c78a98`, `c21b9d7` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 42 | PRM-190 | 2026-12-11 22:30 | feat(hsbc-sao-ke): visible per-row label button for transactions | `c21b9d7`, `e103c9e` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 43 | PRM-191 | 2026-12-11 22:34 | feat(hsbc-sao-ke): per-category colors and selected-row highlighting | `00a4680`, `1a533fb` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 44 | PRM-192 | 2026-12-11 22:48 | perf(hsbc-sao-ke): 30s owner-scoped edge cache and 60s auto-refresh | `9b58c4c`, `f9d3410` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 45 | PRM-193 | 2026-12-11 22:51 | feat(hsbc-sao-ke): add HSBC and Sacombank credit-debt repayment labels | `7fd72c8`, `f1a0cb3` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 46 | PRM-194 | 2026-12-11 23:11 | feat(finpocket): new finance app merging HSBC feed with manual ledger and budgets | `2bf0d25`, `a29bedb` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 47 | PRM-195 | 2026-12-11 23:19 | feat(hsbc-sao-ke): add period financial report with KPI bars and insights | `c95fca0`, `d24da57` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 48 | PRM-196 | 2026-12-12 00:02 | perf(finpocket): throttle background refresh and extend edge cache | `0fa1d84`, `e52abbc` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 49 | PRM-197 | 2026-12-12 03:36 | feat(home): add Other apps directory for every public and admin surface | `ca44fee`, `441a67d` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 50 | PRM-198 | 2026-12-12 03:53 | docs(rules): retire protected-surface rules and scope tasks to admin prompts | `e45788a` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 51 | PRM-199 | 2026-12-12 04:04 | feat(platform): living architecture sitemap, stats reset baseline, backup autofill guard | `bc116e5`, `194fc9d` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 52 | PRM-200 | 2026-12-12 04:31 | feat(tools): phím tắt ii integration test vĩnh viễn + run-ID log | `ca1c5fb`, `98c83af`, `850f519`, `134733d` | Không xác định (git author: `duykhang68`) | 4 commit trên `origin/main`; CI: success×4 |
| 53 | PRM-201 | 2026-12-12 04:36 | fix(security): rate-limit failed auth theo IP + negative-cache token sai | `9357f2a`, `76294b7` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 54 | PRM-202 | 2026-12-12 04:33 | docs(rules): [RULE-TASK-SEQUENTIAL] nhiều task bắt buộc xử lý tuần tự | `8a5f3a2` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 55 | PRM-203 | 2026-12-12 04:36 | docs(rules): [RULE-TEST-ID] mã test case thống nhất [PREFIX-MODULE-NNN] | `fc4b136` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 56 | PRM-204 | 2026-12-12 06:48 | docs(techblog): publish 0046 PinNote architecture & hybrid monetization audit (corrected) | `2a40c9f` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 57 | PRM-205 | 2026-12-12 06:54 | feat(blog): publish 'Vibe Code Không Bug' Plan/Build Mode post (VI+EN) + internal 0047 | `8707335` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 58 | PRM-206 | 2026-12-12 07:10 | feat(blog): paired VI→EN bilingual rendering for every post | `923db6f` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 59 | PRM-207 | 2026-12-12 07:17 | feat(admin): Việt hoá toàn bộ Admin Zone qua LOCALE.tsv + đồng bộ Google Sheet Locale_Admin Zone | `f80c09b`, `ef9ba09` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 60 | PRM-208 | 2026-12-12 07:21 | fix(blog): Vietnamese blocks in Forest ink #1B4332 for readability | `2db0fed` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 61 | PRM-209 | 2026-12-12 07:26 | feat(blog): complete EN for Google Sign-In + CVE posts (9/9 bilingual) + blog spacing standard & brand kit | `e949b2e` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 62 | PRM-210 | 2026-12-12 07:31 | docs(techblog): publish 0049 ui_translations D1 integration | `ceb8aea` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 63 | PRM-211 | 2026-12-12 07:35 | feat(branding): collapsed Color Palette sub-page illustrating every brand-kit color | `077189e` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 64 | PRM-212 | 2026-12-12 07:40 | feat(i18n): pipeline locale-map — extract EN ra TSV/Sheet, Sheet -> D1 qua Worker+cron, /admin/i18n | `adfe379`, `417ed00` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 65 | PRM-213 | 2026-12-12 07:53 | docs(techblog): publish 0051 Sheet-D1-admin i18n pipeline | `20fe85b` | Không xác định (git author: `duykhang68`) | 1 commit trên `origin/main`; CI: success×1 |
| 66 | PRM-214 | 2026-12-12 08:11 | feat(tools): nâng cấp lệnh ii thường trực — prompt tương tác + checklist 6 điểm + devcontainer | `037505b`, `6403df9` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 67 | PRM-215 | 2026-12-12 08:18 | fix(i18n): Sync Now Sheet->D1 batch lô 100 + lỗi chi tiết theo stage + banner #EA4335 | `41d3e40`, `448c1ce` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 68 | PRM-216 | 2026-12-12 08:55 | fix(persistence): P0 hotfix — demographics GET từ D1 + hydration guard chống placeholder đè vault + Synced trung thực | `ba8d09c`, `1ac2607` | Không xác định (git author: `duykhang68`) | 2 commit trên `origin/main`; CI: success×2 |
| 69 | PRM-222 | 2026-12-12 11:52 | blog: App Store Review Guidelines rejection risks VI+EN | `a9fd676`, `9b106f1` | Không xác định (git author: `smartbc-lab`) | 2 commit trên `origin/main`; CI: success×2 |
| 70 | PRM-229 | 2026-12-12 17:45 | feat(seo): iPhone Duo keyword coverage — fix checker, homepage meta, 4 Duo posts | `b39f27c`, `6c2863a` | Claude Code (trailer `Co-Authored-By: Claude`) | 2 commit trên `origin/main`; CI: success×2 |
| 71 | PRM-230 | 2026-12-12 17:55 | feat(admin-gsc): connect GSC via Service Account email + real Search Console API check | `6a115f1`, `f870814` | Claude Code (trailer `Co-Authored-By: Claude`) | 2 commit trên `origin/main`; CI: success×2 |
| 72 | PRM-231 | 2026-12-12 18:33 | feat(admin): Polar revenue & D1 reconciliation page using live Polar API | `f6dc363`, `1058c86` | Không xác định (git author: `smartbc-lab`) | 2 commit trên `origin/main`; CI: success×1 |
| 73 | PRM-232 | 2026-12-12 20:04 | fix(ui): CLS hotfix — header paints verified account on first frame, drop empty 40px trial slot | `a2ac66f`, `667f61b` | Claude Code (trailer `Co-Authored-By: Claude`) | 2 commit trên `origin/main`; CI: success×1 |
| 74 | PRM-233 | 2026-12-12 20:35 | feat(pet-club): remove blind boxes & VIP Care Pass; free retention-milestone unlocks for /word-break/labubu and /pet-club | `2401d50`, `530486c`, `c906475` | Claude Code (trailer `Co-Authored-By: Claude`) | 3 commit trên `origin/main`; CI: success×3, failure×1 |
| 75 | PRM-234 | 2026-12-12 21:00 | feat(ui): unified shell — locked header/breadcrumb/bottom bar + shared SiteFooter on every route, /admin grid refactor | `5de4987`, `83aaf3c` | Claude Code (trailer `Co-Authored-By: Claude`) | 2 commit trên `origin/main`; CI: success×1 |
| 76 | PRM-235 | 2026-12-12 21:06 | feat(word-break): game-only page — remove Notes workspace, folder controls and Back-to-Note from /word-break | `c94a55b`, `bd424f0` | Claude Code (trailer `Co-Authored-By: Claude`) | 2 commit trên `origin/main`; CI: success×1 |
| 77 | PRM-236 | 2026-12-12 21:09 | content: sync blog + press release with game-only /word-break and free retention unlocks | `66151f7`, `b062557` | Claude Code (trailer `Co-Authored-By: Claude`) | 2 commit trên `origin/main`; CI: success×1 |
| 78 | PRM-237 | 2026-12-12 21:15 | feat(pinnote): quick-capture workspace — drop PANE 2 + side widgets, single Save bar with Ctrl/Cmd+S and Saved status | `dd2258e`, `6c26c16` | Claude Code (trailer `Co-Authored-By: Claude`) | 2 commit trên `origin/main`; CI: success×1 |
| 79 | PRM-238 | 2026-12-12 21:19 | feat(payments): temporarily hide QR/VietQR checkout behind QR_PAYMENT_ENABLED flag — Polar only; sync FAQ/blog/press copy | `0418483`, `aa28a81` | Claude Code (trailer `Co-Authored-By: Claude`) | 2 commit trên `origin/main`; CI: success×1 |
| 80 | PRM-239 | 2026-12-12 21:24 | feat(admin): Admin Zone nav — search on top, Category grid, Category > Sub-category single page, public shortcuts at bottom | `0c4cadb`, `f6f3647` | Claude Code (trailer `Co-Authored-By: Claude`) | 2 commit trên `origin/main`; CI: success×1 |
| 81 | PRM-240 | 2026-12-12 21:54 | fix(admin,finpocket): studio hook-order hotfix + horizontal CLS lock & collapsed secondary blocks | `ff37fdd`, `a4855d5` | Không xác định (git author: `smartbc-lab`) | 2 commit trên `origin/main`; CI: success×2 |
| 82 | PRM-241 | 2026-12-12 22:06 | fix(ui): breadcrumb labels FinPocket/HSBC/Checkout and derives unknown routes from pathname | `eb2d6ba`, `b575014` | Không xác định (git author: `smartbc-lab`) | 2 commit trên `origin/main`; CI: success×1 |
| 83 | PRM-242 | 2026-12-12 22:06 | feat(admin): collapse architecture ASCII by default and per-post SEO details behind fixed toggles | `c79e7d4`, `b575014` | Không xác định (git author: `smartbc-lab`) | 2 commit trên `origin/main`; CI: success×1 |
| 84 | PRM-243 | 2026-12-12 22:09 | refactor(game): fit word-break board, rack and action row in one viewport | `4333c83` | OpenCode (worktree `~/.local/share/opencode/worktree/…/prm-breadcrumb-arch`) | 1 commit trên `origin/main`; CI: success×1 |
| 85 | PRM-244 | 2026-12-13 01:35 | feat(ui): VI-first UI, root /pinnote canonicalization, no smart-jump, FinPocket 3-row ledger | `44248ac` | OpenCode (worktree `$TMPDIR/opencode/pinnote-deploy-20261213`) | 1 commit trên `origin/main`; CI: success×1 |
| 86 | PRM-245 | 2026-12-13 01:35 | feat(ui): VI-first UI, root /pinnote canonicalization, no smart-jump, FinPocket 3-row ledger | `44248ac` | OpenCode (worktree `$TMPDIR/opencode/pinnote-deploy-20261213`) | 1 commit trên `origin/main`; CI: success×1 |
| 87 | PRM-246 | 2026-12-13 01:35 | feat(ui): VI-first UI, root /pinnote canonicalization, no smart-jump, FinPocket 3-row ledger | `44248ac` | OpenCode (worktree `$TMPDIR/opencode/pinnote-deploy-20261213`) | 1 commit trên `origin/main`; CI: success×1 |
| 88 | PRM-247 | 2026-12-13 01:43 | feat(checkout): academic email verification for Student plan, bound to Google account | `4bcbff7`, `9480278` | Claude Code (trailer `Co-Authored-By: Claude`) | 2 commit trên `origin/main`; CI: success×1 |
| 89 | PRM-248 | 2026-12-13 01:55 | feat(checkout): one-shot 30-min admin test window for academic verification | `c23a806`, `e870c6a` | Claude Code (trailer `Co-Authored-By: Claude`) | 2 commit trên `origin/main`; CI: success×1 |

## Bảng 1B — Đã hoàn thành (`SUCCESS`) không gắn mã PRM

Commit người/agent đã nằm trên `origin/main` nhưng message không có `PRM-XXX` (chủ yếu 10/12, trước khi quy tắc Prompt-ID áp dụng). Mã PRM để trống — cần đối chiếu thủ công với `Prompt_Archive` nếu muốn backfill.

| STT | Mã PRM (nếu có) | Ngày & Giờ Hoàn Thành (YYYY-MM-DD HH:mm) | Tên Task / Phạm Vi | Commit Hash | Nguồn Chạy (Claude Code / Codex / Terminal) | Ghi Chú Kiểm Chứng |
|---|---|---|---|---|---|---|
| 1 | — | 2026-12-10 00:16 | Initial commit | `87ec3db` | Không xác định (git author: `Harry`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 2 | — | 2026-12-10 00:17 | feat: add Chrome Extension MV3 manifest and core PWA configuration | `c6ce073` | Không xác định (git author: `Harry`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 3 | — | 2026-12-10 00:36 | feat(pages): GitHub Pages base + 404 fallback, custom domain pinnote.shday.app | `8ab680f` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×2 |
| 4 | — | 2026-12-10 00:53 | fix(seo): sitemap dung origin pinnote.shday.app + robots toi uu + validate trong build Pages | `b11ff4b` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 5 | — | 2026-12-10 01:23 | feat(ui): automatic viewport adaptation, remove simulator switcher; publish techblog1 | `cc12bec` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 6 | — | 2026-12-10 01:23 | fix(auth): allow *.shday.app origins, robust Google SSO flows, fix ID-token helper | `6a14190` | Không xác định (git author: `duykhang68`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 7 | — | 2026-12-10 01:24 | docs(copy): changelog notice reflects automatic viewport adaptation (no manual toggle) | `e7b063e` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 8 | — | 2026-12-10 01:34 | docs(changelog): add deploy changelog with auto-versioning system | `f69dfb9` | Không xác định (git author: `duykhang68`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 9 | — | 2026-12-10 01:36 | chore(ci): trigger GitHub Pages deploy for changelog system | `96a678e` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 10 | — | 2026-12-10 01:52 | feat(print): device IP left of date in A4 export footer | `b2c1373` | Không xác định (git author: `duykhang68`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 11 | — | 2026-12-10 01:52 | feat(telemetry): durable guide-download persistence, sample exclusion | `156978a` | Không xác định (git author: `duykhang68`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 12 | — | 2026-12-10 01:52 | feat(guide): bilingual user guide (VI primary, EN below) + SEO routes | `51d3ab8` | Không xác định (git author: `duykhang68`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 13 | — | 2026-12-10 01:52 | feat(admin): prominent studio lanes, visibility badges, safe deletes | `c0b4b7c` | Không xác định (git author: `duykhang68`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 14 | — | 2026-12-10 05:03 | feat(ads): durable direct-ads store, event eligibility, report sanitization | `fbf1b91` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 15 | — | 2026-12-10 05:03 | feat(responsive): mobile-first header, editor, print and bilingual guide | `4f3089c` | Không xác định (git author: `duykhang68`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 16 | — | 2026-12-10 05:16 | feat(print): clean A4 modal bar, PinNote+version / black IP footer | `ee6282b` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 17 | — | 2026-12-10 05:23 | feat(theme): calm color semantics — emerald admin, positive free states | `e0742c6` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 18 | — | 2026-12-10 05:25 | feat(i18n): Vietnamese default locale, stronger EN guide lines | `c07cf6b` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1, failure×1 |
| 19 | — | 2026-12-10 05:30 | docs(workflow): Vietnamese-first bilingual gate + standing auto-push on green CI | `53005c9` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 20 | — | 2026-12-10 05:32 | fix(sync): detect static hosting, stop 405 retry loop, local-first fallback | `f194799` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 21 | — | 2026-12-10 05:42 | feat(game): Labubu Pet Cuddle — animated WebP companions, retention exchange, gift & blind boxes | `81e1b83` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 22 | — | 2026-12-10 05:52 | feat(game): Rare-Night roster + blind box for all tiers with tiered drop rates | `b56ed46` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 23 | — | 2026-12-10 05:55 | feat(game): persisted Word Break lifetime points boost Blind Box rare rates | `63efedc` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1, failure×2 |
| 24 | — | 2026-12-10 06:10 | feat(blog): Admin tech-blog composer + public /blog with seeded techblog1 | `04a9773` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 25 | — | 2026-12-10 06:14 | feat(nav): global smart breadcrumb + Admin ASCII sitemap sub-page | `9b4d755` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 26 | — | 2026-12-10 06:22 | feat(theme): Admin crown icons -> glowing lightbulb | `303cb9c` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 27 | — | 2026-12-10 06:22 | docs(agents): add 'pp' shortcut for live-status report | `6cf541b` | Không xác định (git author: `duykhang68`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 28 | — | 2026-12-10 06:27 | feat(seo): iPhone Duo keyword optimization, 3 blog posts, SEO insights + demographics | `2d6c657` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 29 | — | 2026-12-10 06:39 | feat(payments): Polar.sh card checkout + verified idempotent webhook (env-gated) | `377d548` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 30 | — | 2026-12-10 06:40 | feat(blog): Polar.sh registration from Vietnam — step-by-step illustrated guide | `fc68593` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 31 | — | 2026-12-10 06:44 | feat(promo): daily limit plan (31-day window) + Admin promo code generator | `6ff97a0` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 32 | — | 2026-12-10 06:47 | feat(blog): automated OG image pipeline (1200x630) for every post | `449cc3d` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 33 | — | 2026-12-10 06:49 | feat(deploy): migrate frontend hosting GitHub Pages -> Cloudflare Pages | `8d906b9` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 34 | — | 2026-12-10 06:52 | feat(routes): dedicated sub-routes for every tab + copy-current-link | `26ce1c9` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 35 | — | 2026-12-10 06:55 | feat(tracking): trk_api route codes, visit recording, Admin API Hub analytics | `31fa37c` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 36 | — | 2026-12-10 06:56 | docs: dump verbatim session code into coding.md | `6350356` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: failure×1, success×1 |
| 37 | — | 2026-12-10 07:02 | ci(cloudflare): auto-create pinnote Pages project before deploy | `f5bc6a5` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1, failure×1 |
| 38 | — | 2026-12-10 07:09 | feat(ads): brand campaign report filters + demographics by Google sub; auto-update coding.md rule | `5a70baf` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 39 | — | 2026-12-10 07:18 | fix(auth): allow pinnote-5qb.pages.dev in app-level sign-in guard | `bf04a3e` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 40 | — | 2026-12-10 07:28 | feat(ads): complete dynamic AdSpot registry and fix TypeScript types | `bf5cef8` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 41 | — | 2026-12-10 07:31 | feat(admin): AD Spot Manage — managed ad spot registry with CRUD/toggle/reorder | `0e26f57` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 42 | — | 2026-12-10 11:55 | feat: dedicated /word-break route for the Game section | `2ae9fec` | Không xác định (git author: `Harry`) | trên `origin/main`; CI: success×1 |
| 43 | — | 2026-12-10 12:00 | docs: AGENTS.md rule to auto-log prompts to Google Sheet after each coding task | `7a9d080` | Không xác định (git author: `Harry`) | trên `origin/main`; CI: success×1 |
| 44 | — | 2026-12-10 12:24 | chore: add .agents/environment.json; AGENTS.md: push straight to main, no PRs | `cf5899b` | Không xác định (git author: `Harry`) | trên `origin/main`; CI: success×1 |
| 45 | — | 2026-12-10 12:32 | fix: single canonical URL per view site-wide; Game only at /word-break (aliases redirect) | `04fe4f5` | Không xác định (git author: `Harry`) | trên `origin/main`; CI: success×1 |
| 46 | — | 2026-12-10 12:36 | feat: shday.app as primary domain, pinnote.shday.app kept as alias (origin policy, SEO, extension, sitemap) | `08896c6` | Không xác định (git author: `Harry`) | trên `origin/main`; CI: success×1 |
| 47 | — | 2026-12-10 12:55 | feat: Cloudflare backend on D1 pinnotedb + R2 pinnote-media (Pages _worker.js, CI migrations) | `6f2e93a` | Không xác định (git author: `Harry`) | trên `origin/main`; CI: failure×1 |
| 48 | — | 2026-12-10 12:57 | ci: use wrangler 4 (reads wrangler.jsonc D1/R2 bindings) | `9e25600` | Không xác định (git author: `Harry`) | trên `origin/main`; CI: failure×1 |
| 49 | — | 2026-12-10 20:12 | docs(changelog): checkpoint domain swap shday.app -> Pinnote | `62fb78c` | Không xác định (git author: `duykhang68`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 50 | — | 2026-12-10 20:24 | feat(changelog): twin auto changelogs — public /changelog + internal /admin/internal-changelog | `5f94bff` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: failure×1 |
| 51 | — | 2026-12-10 20:26 | feat(beta): remove all demo/fallback data, source /changelog from real deploy log | `d926dc4` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: failure×1 |
| 52 | — | 2026-12-10 21:03 | feat(pricing): audit Pro entitlements + bilingual benefits comparison table | `da3f0af` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1, failure×3 |
| 53 | — | 2026-12-10 21:17 | feat(polar): wire Polar status/checkout/webhook into Pages Worker + D1 grant | `766c05c` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 54 | — | 2026-12-10 21:28 | feat(daily-limit): $1 flash sale via Polar card until 23:59 11-12-2026 GMT+7 | `eefb82f` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 55 | — | 2026-12-10 21:37 | feat(analytics): first-party route tracking + demographics dashboards on D1 | `b546888` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 56 | — | 2026-12-10 21:41 | fix(partner-report): admins see D1 dashboard even without campaigns | `ae6231e` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 57 | — | 2026-12-10 21:46 | feat(analytics): device-model + iPhone Duo layout stats for brand reports | `d430482` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 58 | — | 2026-12-10 21:51 | feat(word-break): 50 hints/day cap, +10/day for complete demographics | `7ddf4f5` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 59 | — | 2026-12-10 21:57 | chore: sync local Polar MCP config and agent skills to remote | `fa01c1e` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 60 | — | 2026-12-10 22:12 | docs(agents): rule — clean up verification test data after every deploy | `181d842` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 61 | — | 2026-12-10 22:20 | feat(i18n): single-locale UI chrome (Vietnamese default) + AGENTS rule | `872db4b` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 62 | — | 2026-12-10 22:26 | feat(admin): find-anything search + pinned demographics/traffic shortcuts | `4dbeba5` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 63 | — | 2026-12-10 22:37 | feat(i18n): Batch 1 — Pricing single-language by locale (vi default) | `e2841e4` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 64 | — | 2026-12-10 22:41 | feat(i18n): Batch 2 — Account/Auth single-language by locale | `bc9d000` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 65 | — | 2026-12-10 22:43 | feat(i18n): Batch 3a — Focus/Backup/Themes single-language by locale | `9146ee1` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 66 | — | 2026-12-10 22:46 | docs(agents): commerce scope rule + audit-locale allowlist update | `f604133` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 67 | — | 2026-12-10 22:46 | feat(i18n): Batch 3b — Word-Break & Sync modal single-language | `fc0cc99` | Không xác định (git author: `duykhang68`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 68 | — | 2026-12-10 22:48 | feat(i18n): Batch 4a — Developer API single-language by locale | `5b58ee4` | Không xác định (git author: `duykhang68`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 69 | — | 2026-12-10 22:49 | feat(i18n): Batch 4b — Route Tracking tab single-language by locale | `f4ae9c0` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 70 | — | 2026-12-10 22:50 | feat(commerce): full /pricing page + dedicated /checkout (VietQR + Polar) | `fbad59a` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: failure×1 |
| 71 | — | 2026-12-10 22:50 | feat(i18n): Batch 4c — Admin Analytics single-language by locale | `6567e7e` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: failure×1 |
| 72 | — | 2026-12-10 22:52 | feat(i18n): Batch 4d — Admin Promo/SEO/Sitemap single-language | `4a89043` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: failure×1 |
| 73 | — | 2026-12-10 23:20 | feat(i18n): Batch 4e — Admin Users/Payments single-language | `950aa37` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: failure×1 |
| 74 | — | 2026-12-10 23:21 | feat(i18n): Batch 4g — Internal Changelog labels single-language | `62a110f` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: cancelled×1 |
| 75 | — | 2026-12-10 23:21 | feat(i18n): Batch 4f — Admin API Ops single-language | `3cf2cf0` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: failure×1 |
| 76 | — | 2026-12-10 23:21 | fix(ci): regenerate bun.lock for qrcode deps | `a0e021a` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: failure×1 |
| 77 | — | 2026-12-10 23:22 | fix(ci): drop package-lock.json (bun.lock is canonical) | `103b2a0` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 78 | — | 2026-12-11 02:45 | feat(aiblog): add bilingual static AI engineering blog on Cloudflare Workers | `5df1c71` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 79 | — | 2026-12-11 02:54 | feat(aiblog): polish bilingual OG defaults, favicon and article metadata | `4a2a87f` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 80 | — | 2026-12-11 03:06 | docs(agents): require production/internal links at end of every task | `3dd738d` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 81 | — | 2026-12-11 03:07 | chore(deps): add googleapis and gsheets-cli for Google Sheets access | `d6d4f16` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 82 | — | 2026-12-11 03:10 | docs(techblog): publish journal post #2 — Google service account terminal setup | `ce76894` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 83 | — | 2026-12-11 03:11 | fix(techblog): publish script writes footer-appended content to D1 | `32b0d87` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 84 | — | 2026-12-11 03:20 | feat(i18n): Batch 1 — single-language Pricing/Checkout localization + CI guard | `c14286c` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 85 | — | 2026-12-11 03:22 | docs(techblog): publish journal post #3 — Batch 1 single-language Pricing | `3dd8447` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 86 | — | 2026-12-11 03:38 | docs(agents): ready checks passed = auto-deploy, no CI watching | `8220256` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: failure×1 |
| 87 | — | 2026-12-11 05:18 | chore(opencode): remove polar-sandbox MCP server | `1eba905` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 88 | — | 2026-12-11 19:24 | docs(rules): require production links block in every pp/bb/final report | `dcf7e4e` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 89 | — | 2026-12-11 19:45 | docs(rules): self-fix failures proactively, never wait for user reminder | `df8bcae` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 90 | — | 2026-12-11 20:02 | chore: redeploy to apply NetLog GAS secrets | `73cf1af` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 91 | — | 2026-12-11 20:17 | chore: redeploy to apply NetLog GAS token | `6cc26fc` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 92 | — | 2026-12-11 20:21 | chore: redeploy to apply NetLog GAS deployment | `0d97228` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 93 | — | 2026-12-12 04:52 | docs(agents): resolve priority conflict with RULE-CORE | `7d5b609` | Không xác định (git author: `duykhang68`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 94 | — | 2026-12-12 07:25 | feat(blog): publish CVE vs CWE post cve-vs-cwe-va-format-ma-dinh-danh-test | `9e7e9a2` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 95 | — | 2026-12-12 07:30 | feat(i18n): đồng bộ LOCALE.tsv vào D1 ui_translations + API Worker/Frontend VI | `1a1382a` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 96 | — | 2026-12-12 07:52 | feat(i18n): pipeline Sheet <-> D1 <-> /admin/i18n trọn bộ (status, settings, override, toggle VI | `5c405b5` | Không xác định (git author: `duykhang68`) | trên `origin/main`; CI: success×1 |
| 97 | — | 2026-12-12 10:03 | feat(hsbc): add Daily KPI column to Financial report, rebalance 5-col KPI grid | `8ccd83e` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 98 | — | 2026-12-12 10:05 | docs(techblog): publish 0055 Daily KPI HSBC financial report | `cd28583` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 99 | — | 2026-12-12 10:09 | feat(hsbc): add Latest update strip on top of Transaction ledger | `a67f1a2` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 100 | — | 2026-12-12 10:10 | docs(techblog): publish 0056 Latest update HSBC ledger | `0fab242` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 101 | — | 2026-12-12 10:14 | feat(hsbc): Latest update as top section with 10 newest txns, save feedback + smart badges | `1ad2a9e` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 102 | — | 2026-12-12 10:15 | docs(techblog): publish 0057 Latest update top section HSBC | `6e076a0` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 103 | — | 2026-12-12 11:11 | feat(hsbc): Other category opens free-text label input (max 30 chars) with Save | `7a17bb8` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 104 | — | 2026-12-12 11:13 | feat(hsbc): cap custom labels at 25 chars (matches longest preset) | `dbd1b08` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 105 | — | 2026-12-12 11:14 | docs(techblog): publish 0058 custom label Other HSBC | `80c0306` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 106 | — | 2026-12-12 11:17 | feat(hsbc): Financial report V2 Smart Advice layer (additive, existing blocks untouched) | `0903e63` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 107 | — | 2026-12-12 11:18 | docs(techblog): publish 0059 Financial report V2 Smart Advice HSBC | `f38b587` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 108 | — | 2026-12-12 11:55 | fix(hsbc): audit math/state discrepancies + visual-first Smart Advice V2 | `655d266` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 109 | — | 2026-12-12 11:56 | docs(techblog): publish 0060 HSBC audit + V2 visual | `1e7a997` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 110 | — | 2026-12-12 12:20 | fix(hsbc): dedup tx_id at Worker, GAS duplicate scanner, race harness cases | `f1a6e2d` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: failure×1 |
| 111 | — | 2026-12-12 12:21 | chore(arch): sync architecture sitemap after GAS duplicate scanner | `ecaaf2d` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 112 | — | 2026-12-12 12:22 | docs(techblog): publish 0061 HSBC dedup + race harness | `3146d8a` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 113 | — | 2026-12-12 13:10 | fix(tracking): remove dead POST /api/v1/tracking/route sync (404 per pageview) | `67f21a9` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 114 | — | 2026-12-12 13:11 | docs(techblog): publish 0062 HSBC browser verify + tracking 404 fix | `48c7cc3` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 115 | — | 2026-12-12 13:36 | perf(blog): split bodies+changelog out of main chunk (1458KB→879KB), CWV harness | `5fd0553` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 116 | — | 2026-12-12 13:39 | perf(blog): reserve article min-height to kill deep-link CLS footer shift | `8b75c0b` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 117 | — | 2026-12-12 13:41 | perf(shell): tall Suspense fallback keeps footer below fold during lazy mount (CLS) | `3905c79` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 118 | — | 2026-12-12 13:47 | feat(hsbc): custom label 75 chars, hot-orange Other button, IME-safe anti-jitter picker | `4406ceb` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 119 | — | 2026-12-12 13:50 | docs(techblog): publish 0063 blog CWV hot-fix + 0064 custom label 75/orange/IME | `3d90cbc` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 120 | — | 2026-12-12 14:19 | fix(hsbc): IME-safe label input (maxLength released while composing, Escape yields, poll keeps ready UI) | `2ff18f1` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 121 | — | 2026-12-12 14:19 | perf(blog): preload LCP hero from stub HTML, defer boot i18n fetch to idle | `2a71e8f` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; không có run CI riêng (commit `[skip ci]` hoặc gộp vào push khác) |
| 122 | — | 2026-12-12 14:23 | docs(techblog): publish 0065 blog LCP preload + IME picker hardening | `569c2b9` | Không xác định (git author: `smartbc-lab`) | trên `origin/main`; CI: success×1 |
| 123 | — | 2026-12-12 15:13 | docs(techblog): publish 0066 audit report HSBC V2 visual-first + Blog CWV/label 75 | `f49629f` | Claude Code (trailer `Co-Authored-By: Claude`) | trên `origin/main`; CI: success×1 |
| 124 | — | 2026-12-12 18:58 | feat(worker): add Word Break Lifetime polar plan | `338ee0d` | Claude Code (trailer `Co-Authored-By: Claude`) | trên `origin/main`; CI: success×1 |

## Bảng 2 — Chưa hoàn thành / Dở dang / Đã hủy (`NOT YET` / `PARTIAL` / `CANCELLED`)

| STT | Mã PRM (nếu có) | Ngày & Giờ Ghi Nhận (YYYY-MM-DD HH:mm) | Tên Task / Phạm Vi | Trạng Thái Chi Tiết | Lý Do / File Liên Quan |
|---|---|---|---|---|---|
| 1 | PRM-232 | 2026-12-12 20:02 | fix(ui): CLS hotfix — header paints verified account on first frame, drop empty 40px trial slot | ĐÃ CÓ TRÊN ORIGIN (bản tương đương) | `824bdfd` chỉ có trên `main` local nhưng `git cherry` báo patch tương đương đã có trên origin — không cần push |
| 2 | PRM-233 | 2026-12-12 20:30 | feat(pet-club): remove blind boxes & VIP Care Pass; free retention-milestone unlocks for /word-break/labubu and /pet-club | PARTIAL — commit local chưa push | `2d77b63` chỉ có trên `main` local (`git cherry`: nội dung không trùng bản trên origin); origin đã có 3 commit khác cùng mã |
| 3 | PRM-238 | 2026-12-12 21:53 | fix(ui): breadcrumb labels FinPocket/HSBC/Checkout and derives unknown routes from pathname | PARTIAL — commit local chưa push | `656923a` chỉ có trên `main` local (`git cherry`: nội dung không trùng bản trên origin); origin đã có 2 commit khác cùng mã |
| 4 | — | 2026-12-13 01:05 | Thanh chọn mini-game (Word Break / Labubu) trong shell app | PARTIAL — sửa dở chưa commit | `src/App.tsx` (+30 so với origin/main); nội dung không có trong bất kỳ commit nào (`git log --all --find-object`) |
| 5 | — | 2026-12-13 01:07 | FinPocket: bố cục tổng quan số dư + sổ thu chi (biến thể khác bản đã ship ở PRM-240/246) | PARTIAL — sửa dở chưa commit | `src/components/FinPocketView.tsx` (+217/−277 so với origin/main); không có trong commit nào |
| 6 | — | 2026-12-12 21:04 | Word Break: tự điền theo từng chữ, bỏ nút Submit, chặn kéo dở | PARTIAL — sửa dở chưa commit | `src/components/WordBreakGame.tsx` (+98/−56 so với origin/main); không có trong commit nào |
| 7 | PRM-230 (suy luận theo nội dung) | 2026-12-12 21:18 | Mặc định email Service Account GSC trong Admin Analytics | PARTIAL — sửa dở chưa commit | `src/components/admin/AdminAnalyticsPanel.tsx` (+4/−3, mtime 2026-12-12 18:33), `src/lib/adminStore.ts` (+1/−1); không có trong commit nào |
| 8 | PRM-244 (suy luận theo nội dung) | 2026-12-13 01:03 | CHECKPOINT 2026-12-13 “Chuyển toàn bộ UI sang tiếng Việt” trong changelog.md | PARTIAL — chưa commit | `changelog.md` (+35/−665 so với origin/main): bản local cũ hơn origin, có thêm khối checkpoint chưa đưa lên |
| 9 | — | 2026-12-13 01:07 | Mục tự sinh trong coding.md | PARTIAL — chưa commit | `coding.md` (+7428/−5582 so với origin/main); không có trong commit nào, lệch lớn với origin |
| 10 | PRM-244/245/246 | 2026-12-13 01:44 | Bản sao chưa dọn của commit `44248ac` trong working tree mặc định | KHÔNG PHẢI VIỆC DỞ — nội dung đã live | 29 file giống hệt `origin/main`; `CheckoutView.tsx`, `vietQR.ts`, `architecture.md`, `worker/architecture.generated.ts` và file Worker chính giống hệt `44248ac` (origin đã có bản mới hơn từ PRM-247/248). `AdminZoneView.tsx` khớp commit cũ `f6f3647`. |
| 11 | PRM-232 / PRM-244 | 2026-12-13 01:08 | 3 file untracked: techblog 0070, 0071, `SiteFooter.tsx` | KHÔNG PHẢI VIỆC DỞ — đã có trên origin | Hash từng file trùng khớp `origin/main:<path>`; chỉ là bản untracked do `main` local đứng sau origin |
| 12 | — | 2026-12-13 03:03 | Proxy `POST /api/webhook-log` + helper `src/lib/webhookLog.ts` (Claude Code, phiên này) | CANCELLED — admin dừng, đã revert sạch | Giờ ghi nhận = timestamp `arch:sync` của lượt đó (2026-12-12T20:03:22Z). Không commit/push; `grep` toàn repo 0 dấu vết |
| 13 | — | 2026-12-13 03:09 | Quy tắc Git worktree trong `/tmp` + tự dọn sau push (Claude Code, phiên này) | PARTIAL — đã sửa AGENTS.md, chưa commit | `AGENTS.md` (mtime 03:09); chưa commit vì AGENTS.md còn thay đổi của người khác |
| 14 | — | (file này) | Xuất báo cáo trạng thái `status.md` (Claude Code, phiên này) | PARTIAL — file đã tạo, chưa commit | `status.md` |
| 15 | — | (xếp hàng) | Bổ sung AGENTS.md: đồng bộ trạng thái webhook + cập nhật `status.md` cuối mỗi task | PARTIAL — đã sửa AGENTS.md (03:26), chưa commit | `AGENTS.md` |
| 16 | — | (xếp hàng) | Bộ skill dùng chung `.agents/skills/` cho mọi AI agent | PARTIAL — đã tạo (03:30), chưa commit | `.agents/skills/*/SKILL.md`, `.claude/skills/*`, `AGENTS.md` |
| 17 | PRM-233 | 2026-12-12 20:32 | feat(pet-club): remove blind boxes & VIP Care Pass; free retention-milestone unlocks for /word-break/labubu and /pet-club | CI FAILURE → đã có run xanh sau đó | run `48980243607` trên `2401d50`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 18 | — | 2026-12-12 12:20 | fix(hsbc): dedup tx_id at Worker, GAS duplicate scanner, race harness cases | CI FAILURE → đã có run xanh sau đó | run `48935684851` trên `f1a6e2d`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 19 | PRM-183 | 2026-12-11 19:45 | docs(techblog): diary source for workflow changelog push race fix | CI CANCELLED → đã có run xanh sau đó | run `48785331746` trên `8fd3c65`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 20 | PRM-182 | 2026-12-11 19:41 | feat(netlog): stage 5 filters search responsive polish and final audit | CI FAILURE → đã có run xanh sau đó | run `48784676798` trên `d7e62a0`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 21 | PRM-181 | 2026-12-11 19:29 | fix(blog): remove alt-language section entirely, render once like notices | CI FAILURE → đã có run xanh sau đó | run `48782845056` trên `1abf898`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 22 | PRM-180 | 2026-12-11 19:10 | feat(content): add bilingual iPhone Duo blog and press release for PinNote | CI FAILURE → đã có run xanh sau đó | run `48779859603` trên `d4025bc`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 23 | PRM-179 | 2026-12-11 07:24 | feat(pricing): polish scannable US English descriptions across all PinNote Pro plans | CI FAILURE → đã có run xanh sau đó | run `48681253955` trên `bf66408`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 24 | PRM-172 | 2026-12-11 07:14 | fix(cache): prevent and recover stale dynamic module chunk errors like WordBreakGame | CI FAILURE → đã có run xanh sau đó | run `48679736255` trên `ef716f4`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 25 | PRM-155, PRM-171 | 2026-12-11 07:09 | feat(home): add 3 featured product CTA banners on landing page | CI FAILURE → đã có run xanh sau đó | run `48679015446` trên `0741c06`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 26 | PRM-167 | 2026-12-11 06:46 | hotfix(auth): restore working Firebase popup SSO — add missing popupRedirectResolver | CI FAILURE → đã có run xanh sau đó | run `48675528372` trên `584dacd`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 27 | PRM-165 | 2026-12-11 06:34 | perf(ui): optimize PC, MacBook, tablet, and dual-pane layout, speed, and typography | CI FAILURE → đã có run xanh sau đó | run `48673715690` trên `a6a8f2a`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 28 | PRM-164 | 2026-12-11 06:34 | perf(ui): mobile-first lazy loading, passive listeners, and typography wrapping | CI FAILURE → đã có run xanh sau đó | run `48673632618` trên `c786a57`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 29 | PRM-155 | 2026-12-11 05:46 | feat(inner-peace): port Focus Garden to public /inner-peace with quiet-session rebrand | CI FAILURE → đã có run xanh sau đó | run `48665858767` trên `4f40b66`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 30 | PRM-153 | 2026-12-11 05:32 | docs(techblog): post #11 Polar entitlement + Cloud Sync retrospective | CI FAILURE → đã có run xanh sau đó | run `48663403335` trên `ff6fac1`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 31 | PRM-152 | 2026-12-11 05:06 | feat(pet-club): pilot port pet-club content and logic to /pet-club with shday branding | CI FAILURE → đã có run xanh sau đó | run `48658830702` trên `508be3b`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 32 | — | 2026-12-11 03:38 | docs(agents): ready checks passed = auto-deploy, no CI watching | CI FAILURE → đã có run xanh sau đó | run `48642342098` trên `8220256`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 33 | — | 2026-12-10 23:22 | feat(i18n): Batch 4g — Internal Changelog labels single-language | CI CANCELLED → đã có run xanh sau đó | run `48591827605` trên `62a110f`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 34 | — | 2026-12-10 23:21 | feat(i18n): Batch 4f — Admin API Ops single-language | CI FAILURE → đã có run xanh sau đó | run `48591747058` trên `3cf2cf0`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 35 | — | 2026-12-10 23:21 | fix(ci): regenerate bun.lock for qrcode deps | CI FAILURE → đã có run xanh sau đó | run `48591718167` trên `a0e021a`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 36 | — | 2026-12-10 23:20 | feat(i18n): Batch 4e — Admin Users/Payments single-language | CI FAILURE → đã có run xanh sau đó | run `48591567405` trên `950aa37`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 37 | — | 2026-12-10 22:52 | feat(i18n): Batch 4d — Admin Promo/SEO/Sitemap single-language | CI FAILURE → đã có run xanh sau đó | run `48585532189` trên `4a89043`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 38 | — | 2026-12-10 22:51 | feat(commerce): full /pricing page + dedicated /checkout (VietQR + Polar) | CI FAILURE → đã có run xanh sau đó | run `48585305658` trên `fbad59a`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 39 | — | 2026-12-10 22:51 | feat(i18n): Batch 4c — Admin Analytics single-language by locale | CI FAILURE → đã có run xanh sau đó | run `48585250637` trên `6567e7e`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 40 | — | 2026-12-10 21:09 | feat(pricing): audit Pro entitlements + bilingual benefits comparison table | CI FAILURE → đã có run xanh sau đó | run `48564351926` trên `da3f0af`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 41 | — | 2026-12-10 21:07 | feat(pricing): audit Pro entitlements + bilingual benefits comparison table | CI FAILURE → đã có run xanh sau đó | run `48563964960` trên `da3f0af`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 42 | — | 2026-12-10 21:03 | feat(pricing): audit Pro entitlements + bilingual benefits comparison table | CI FAILURE → đã có run xanh sau đó | run `48563176756` trên `da3f0af`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 43 | — | 2026-12-10 20:27 | feat(beta): remove all demo/fallback data, source /changelog from real deploy log | CI FAILURE → đã có run xanh sau đó | run `48556393171` trên `d926dc4`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 44 | — | 2026-12-10 20:26 | feat(changelog): twin auto changelogs — public /changelog + internal /admin/internal-changelog | CI FAILURE → đã có run xanh sau đó | run `48556251391` trên `5f94bff`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 45 | — | 2026-12-10 12:57 | ci: use wrangler 4 (reads wrangler.jsonc D1/R2 bindings) | CI FAILURE → đã có run xanh sau đó | run `48483448503` trên `9e25600`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 46 | — | 2026-12-10 12:55 | feat: Cloudflare backend on D1 pinnotedb + R2 pinnote-media (Pages _worker.js, CI migrations) | CI FAILURE → đã có run xanh sau đó | run `48483269569` trên `6f2e93a`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 47 | — | 2026-12-10 07:02 | ci(cloudflare): auto-create pinnote Pages project before deploy | CI FAILURE → đã có run xanh sau đó | run `48436082633` trên `f5bc6a5`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 48 | — | 2026-12-10 07:01 | docs: dump verbatim session code into coding.md | CI FAILURE → đã có run xanh sau đó | run `48435863147` trên `6350356`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 49 | — | 2026-12-10 05:56 | feat(game): persisted Word Break lifetime points boost Blind Box rare rates | CI FAILURE → đã có run xanh sau đó | run `48425385207` trên `63efedc`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 50 | — | 2026-12-10 05:55 | feat(game): persisted Word Break lifetime points boost Blind Box rare rates | CI FAILURE → đã có run xanh sau đó | run `48425268039` trên `63efedc`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |
| 51 | — | 2026-12-10 05:26 | feat(i18n): Vietnamese default locale, stronger EN guide lines | CI FAILURE → đã có run xanh sau đó | run `48420183496` trên `c07cf6b`; code đã được thay thế bởi các deploy `success` sau (run mới nhất `c23a806` success) |

### Mã PRM khuyết số (không có bằng chứng trong repo)

Không xuất hiện trong commit message/body, `coding.md` hay `changelog.md`: PRM-151, PRM-173, PRM-174, PRM-175, PRM-176, PRM-177, PRM-178, PRM-217, PRM-218, PRM-219, PRM-220, PRM-221, PRM-223, PRM-224, PRM-225, PRM-226, PRM-227, PRM-228. Có thể là prompt không cần code, bị hủy, hoặc ghi ngoài repo — trạng thái **KHÔNG RÕ**, cần đối chiếu `Prompt_Archive` trước khi backfill.

### Worktree đang tồn tại (`git worktree list`)

```text
/Users/duynguyen/Desktop/pinnote                                                           656923a [main]
/private/var/folders/tx/1nwd2n6j6r1f39y2p03wy4wm0000gn/T/opencode/pinnote-deploy-20261213  44248ac [deploy/session-2026-12-13]
/Users/duynguyen/.local/share/opencode/worktree/45e86e/prm-breadcrumb-arch                 4333c83 [live-ship]
/Users/duynguyen/Desktop/pinnote-task7-i18n                                                a4855d5 [task7-i18n-sync]
```

Cả 3 nhánh phụ (`deploy/session-2026-12-13`, `live-ship`, `task7-i18n-sync`) có 0 commit ngoài `origin/main` — nội dung đã lên live; worktree chỉ còn là thư mục chưa dọn.
