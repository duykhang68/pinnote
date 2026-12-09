# PinNote — Quy tắc làm việc của Agent / Agent Workflow Rules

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

   **Standing authorization: auto-push when CI is green** — the user grants
   standing permission (2026-12-10): once code is finished, the bilingual
   gate passes, and CI is green (`tsc` + build), the agent may `git commit`
   + `git push` to live without asking each time. Still ask first for large,
   ambiguous, or hard-to-reverse changes, and always honor any direct
   stop instruction from the user in-session.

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
- `pp` only triggers the report — it never commits/pushes new changes by
  itself (the standing authorization in rule 4 governs code changes).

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
