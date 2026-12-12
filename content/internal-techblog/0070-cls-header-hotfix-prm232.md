# Nhật kí lập trình #0070 — Hotfix CLS: header nháy 2 nhịp & khối trống 40px đẩy trang (PRM-232)

## Vấn đề

Yêu cầu: khử triệt để giựt/chớp giao diện trên trang sản phẩm và toàn app shell của shday.app (CLS = 0, zero flicker), giữ nguyên các file đang sửa dở trong repo (`WordBreakGame.tsx`, `AdminAnalyticsPanel.tsx`, `adminStore.ts`, `worker/index.ts`). Trong lúc làm, admin bổ sung hai ràng buộc: **chỉ dữ liệu thật, không placeholder/fallback** và **hotfix không được làm hỏng bất kỳ tính năng nào**.

## Điều tra & Terminal Log

1. Đọc `architecture.md`, `index.html`, `src/index.css`, `src/main.tsx`. Các lớp chống CLS từ PRM-142/153 vẫn đúng: `@font-face` fallback có `size-adjust`/`ascent-override` cho Be Vietnam Pro & JetBrains Mono, Google Fonts `display=swap`, `scrollbar-gutter: stable` + `overflow-y: scroll`.
2. Quét class gây nhảy khung trong `src`:
   ```
   grep -rnoE 'transition-all|animate-(pulse|bounce|spin|ping)|hover:scale-…|hover:-?translate-…' src
   ```
   Chỉ còn `animate-spin` (icon loading, không đổi layout) và **một** `group-hover:translate-x-0.5` ở `HomeLandingView.tsx:438`.
3. Quét timer trong `src/App.tsx`: interval 1 giây nằm trong `TrialCountdownBar` (component lá, đã cô lập); interval quota 60 giây trả `prev` nên không re-render; revalidate role 5 phút. Không có timer nào làm cả khung trang re-render theo nhịp.
4. Truy luồng auth: `googleProfile` khởi tạo `null`, chỉ được gán trong callback `onAuthStateChanged` của Firebase. Firebase dùng `indexedDBLocalPersistence`, vốn **bất đồng bộ**, nên lần vẽ đầu luôn là header khách ("Sign In" + icon), vài trăm ms sau mới nhảy sang tên + ảnh. Nút đổi độ rộng nên các phần tử khác trên header xô theo, cả desktop lẫn chip tài khoản mobile.
5. Truy các khối mount theo role (`grep -n "roleHydration.status" src/App.tsx`):
   ```
   4395:        {googleProfile && roleHydration.status === 'ready' && (
   ```
   Khối này luôn chiếm `h-[40px]` cho **mọi** user đã đăng nhập ngay khi server trả role, kể cả khi không có trial: một khoảng trống 40px chèn dưới header, đẩy toàn bộ nội dung trang xuống. Đây là nguồn layout shift lớn nhất, và cũng là kiểu placeholder rỗng mà admin không muốn.

## Giải pháp & Kiến trúc

- **Khối trial 40px:** chỉ mount khi `serverEntitlement?.source === 'trial' && serverEntitlement.expiresAt`. Không còn khung trống cho user không có trial.
- **Header vẽ đúng tài khoản ngay lần đầu, dùng dữ liệu thật:** module Google SSO (`src/lib`) ghi bản tóm tắt profile **đã được Firebase xác minh** (`sub`, `name`, `picture`; không email, không token) vào `localStorage` key `pinnote_sso_profile_hint_v1` ngay trong `syncExtensionPublicProfile`. Hàm này vốn đã được gọi ở mọi đường: onAuthStateChanged, redirect settlement, sign-in, sign-out. Đăng xuất thì xóa. `readProfileHint()` đọc đồng bộ và làm sạch lại URL ảnh bằng `sanitizeAvatarUrl`.
- `App.tsx`: `headerProfile = googleProfile ?? (authResolved ? null : profileHint)`, **chỉ** dùng cho nút tài khoản desktop và ảnh trên chip mobile. `googleProfile`, `authResolved`, role hydration, sync, quyền admin/pro **không đổi**: hotfix thuần hiển thị, không tính năng nào đọc bản tóm tắt này.
- `HomeLandingView.tsx`: bỏ `transition-transform group-hover:translate-x-0.5` trên mũi tên CTA.
- Giữ nguyên khung 62px chờ auth của banner tài trợ ở cuối trang: nó không đẩy nội dung phía trên, và đổi nó sẽ ảnh hưởng tới luật hiển thị quảng cáo cho Pro/Admin.

## Kiểm chứng & Bài học

```
npx tsc --noEmit                      → exit 0
npm run build                         → ✓ built in 479ms (chỉ còn cảnh báo chunk có sẵn)
node scripts/audit-locale.mjs HomeLandingView.tsx → 0 hard-coded JSX sentence(s)
```

Không có chuỗi giao diện mới, nên cổng song ngữ VI/EN không phát sinh khóa mới.

Sự cố khi ship:
- `git push` bị từ chối (non-fast-forward): `origin/main` đã có `338ee0d` (Word Break Lifetime) + `4dc2290` (changelog), trong đó có sửa `worker/index.ts`, đúng file đang sửa dở trên máy. Rebase với `--autostash` sẽ chạm working tree và có nguy cơ conflict, nên tôi dựng lại commit bằng plumbing: `read-tree origin/main` vào index tạm, `update-index --cacheinfo` cho 4 file của task, `write-tree`, `commit-tree -p origin/main`, rồi push SHA. Working tree của admin không bị đụng.
- Bẫy zsh: biến vòng lặp tên `path` ghi đè `PATH` (`command not found: git`); `$NEW:refs/heads/main` bị zsh hiểu `:r` là modifier. Cách tránh: dùng tên biến khác và `"${NEW}:refs/heads/main"`.

Bài học: khi tối ưu CLS, rà mọi khối **mount có điều kiện theo dữ liệu bất đồng bộ** (auth/role/entitlement) trước, vì chúng gây shift lớn hơn font hay hover. Trạng thái đăng nhập nên vẽ từ bản tóm tắt thật đã xác minh thay vì chờ IndexedDB.

Database Cloudflare: không có DB nào bị chạm.
