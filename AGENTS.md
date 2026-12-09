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
