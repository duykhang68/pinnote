# Nhật kí lập trình: Sửa dứt điểm lỗi chunk động cũ sau deploy và tự phục hồi phía client [PRM-172]

## Vấn đề

Người dùng gặp lỗi `Failed to fetch dynamically imported module: https://shday.app/assets/WordBreakGame-B_xR3CGc.js` khi một bản build mới đổi hash của chunk trong lúc HTML shell cũ (cache trình duyệt, Service Worker runtime cache, hoặc tab mở lâu) vẫn còn trỏ tới hash cũ. Câu hỏi đặt ra trước khi sửa: "task này có ai làm chưa?" — kiểm tra cho thấy chưa: mã `[PRM-164]` trong repo thuộc task mobile-first lazy loading (`c786a57`), chính là task tạo ra 18 `React.lazy()` không có guard trong `src/App.tsx:95-112` (gồm cả `WordBreakGame`); quét `vite:preloadError`/chunk-retry thì 0 kết quả, `git log --grep chunk/stale` không có commit nào xử lý. PRM-164 đã bị dùng, PRM-171 trong Google Sheet lại thuộc task banner landing của một phiên song song (đã commit `0741c06` trong lúc phiên này đang làm) — nên task này dùng mã tiếp theo **PRM-172**.

## Điều tra & Terminal Log

Các lệnh quyết định của phiên (output thật):

```text
$ grep PRM-164 src/App.tsx coding.md changelog.md
src/App.tsx:91:  // PRM-164: heavy non-initial views load on demand...
src/App.tsx:102: const WordBreakGame = React.lazy(() => import('./components/WordBreakGame')...)
coding.md: ## [prm164-mobile] Tải nhanh mobile-first, lazy-load view nặng [PRM-164]

$ grep "vite:preloadError|Failed to fetch dynamically|chunk.*error" src/
0 matches

$ curl -sI https://shday.app/sw.js   (kiểm tra production thật)
cache-control: public, max-age=0, must-revalidate        (/)
cache-control: public, max-age=14400, must-revalidate    (/sw.js — 4 giờ!)

$ git log --oneline -5
5a309bd docs(changelog): ... [PRM-155] [skip ci]
2dcbf4d docs(techblog): ... [PRM-155][PRM-171]
0741c06 feat(home): add 3 featured product CTA banners [PRM-155][PRM-171]
```

Nguyên nhân gốc gồm bốn điểm: (1) 18 `React.lazy()` không guard — lỗi chunk nổi thẳng lên `RootErrorBoundary` toàn màn hình ở `src/main.tsx`, chỉ có nút dọn cache thủ công và biến `isVi` bị hard-code `false`; (2) `CACHE_VERSION = 'v2.0.0'` trong `public/sw.js` không đổi theo build nên SW cũ giữ nguyên cache chunk hết hạn, navigation còn bị lưu vào runtime cache rồi phát lại shell cũ khi offline; (3) `public/_headers` chỉ khai `/assets/* immutable`, `/sw.js` dựa vào mặc định Cloudflare `max-age=14400`; (4) không có cơ chế phát hiện bản deploy mới cho tab đang mở.

## Giải pháp & Kiến trúc

- **`src/lib/lazyChunk.ts` (mới):** `isChunkLoadError()` nhận diện đúng lớp lỗi (`Failed to fetch dynamically imported module`, `ChunkLoadError`, `Loading chunk`, `Importing a module script failed`...); `recoverFromChunkErrorOnce()` dọn SW registrations + toàn bộ Cache Storage rồi `location.reload()`, có guard `sessionStorage` 60 giây để không bao giờ lặp vô hạn (nút bấm thủ công dùng `force`); `safeLazy<M, P>` thay `React.lazy` nhưng giữ nguyên inference props của từng component; `registerChunkPreloadErrorHandler()` xử lý event `vite:preloadError` của Vite.
- **`src/components/ChunkErrorBoundary.tsx` (mới):** boundary cục bộ quanh Suspense chính và hai modal (Sync/Print) trong `App.tsx` — khung cố định `min-h-[420px]` trùng với fallback hiện có nên `CLS = 0`, `borderRadius: 0`, `boxShadow: none`, chữ qua `pick({vi, en})` theo prop `locale` (một ngôn ngữ tại mỗi thời điểm, font Be Vietnam Pro/JetBrains Mono sẵn có của app). Lỗi chunk kích hoạt phục hồi tự động trước; UI khôi phục chỉ hiện khi guard đã cạn.
- **`src/main.tsx`:** `RootErrorBoundary` tự gọi recovery khi bắt lỗi chunk, đọc đúng locale đã lưu (`pinnote_ui_locale_v1`) thay nhánh `isVi` chết; đăng ký SW xong gọi `reg.update()` và kiểm tra lại khi tab visible (throttle 60 giây).
- **`public/sw.js` + `vite.config.ts`:** `vite.config.ts` (plugin `closeBundle` sẵn có) đóng dấu lại `CACHE_VERSION` trong `dist/sw.js` bằng sha256[:12] của `dist/index.html` và ghi `dist/version.json` — mỗi deploy là một SW mới, bước `activate` purge toàn bộ cache của bản trước; navigation không còn ghi vào runtime cache (offline fallback về shell precache theo đúng phiên bản SW), precache thêm `index.html`.
- **`public/_headers`:** thêm `max-age=0, must-revalidate` tường minh cho `/index.html`, `/sw.js`, `/manifest.json`; giữ `/assets/*` immutable 1 năm vì file đã có hash trong tên.

`/focus`/`FocusCanvas` không bị chạm (import vẫn eager như cũ) và toàn bộ logic payment/game giữ nguyên — bản vá chỉ nằm ở tầng tải module và cache.

## Kiểm chứng & Bài học

```text
$ npx tsc --noEmit            (vòng 1: hàng loạt TS7006 implicit-any ở callback props của lazy view
                               vì safeLazy trả về ComponentType<any> — siết generic <M, P> thì hết)
$ npx tsx test-chunk-recovery.mts
PASS "Failed to fetch dynamically imported module: ...WordBreakGame-B_xR3CGc.js" -> true
PASS "Loading chunk 123 failed" -> true
PASS "Failed to fetch" -> false
guard within 60s blocked: PASS
guard after 60s allowed: PASS

$ node scripts/audit-locale.mjs <5 file đã chạm>
[audit-locale] 5 file(s), 0 hard-coded JSX sentence(s)
(vòng 1 dính 2 false-positive do regex bắt cặp >...< của toán tử so sánh/generic TS
 trên cùng một dòng trong lazyChunk.ts — tách dòng và đổi cách viết so sánh là hết)

$ npm run build:cloudflare
[cloudflare-pages] OK — base=/ ... OG stubs: 33 route HTML tĩnh
$ grep CACHE_VERSION dist/sw.js
const CACHE_VERSION = 'v6d4b6e674798';    (đóng dấu riêng theo build)
```

Bài học 1: `border-radius`/CLS không phải vấn đề lớn nhất ở đây — lỗi chunk là lỗi tải module nên phải xử lý ở đúng tầng `import()` bằng one-shot reload có guard, boundary toàn màn hình chỉ là lưới đỡ cuối cùng. Bài học 2: một `CACHE_VERSION` hard-code không bao giờ tự purge đúng lúc; đóng dấu version theo nội dung build (`index.html`) là cách rẻ nhất để mỗi deploy tự dọn cache của bản trước. Bài học 3: quy trình mã PRM phải tra cả Google Sheet lẫn git history trước khi chốt số — trong phiên này PRM-164 và PRM-171 đều đã có chủ (`0741c06` commit ngay giữa phiên), mã đúng là PRM-172. Bài học 4: script `audit-locale` quét bằng regex trên từng dòng nên generic/toán tử `>` `<` của TypeScript có thể tạo false-positive kiểu JSX text; cách sửa là viết lại biểu thức (tách dòng return type, dùng `<=`/`>=` thay cho cặp `>`…`<`), không tắt audit.

File đổi: `src/lib/lazyChunk.ts`, `src/components/ChunkErrorBoundary.tsx` (mới), `src/App.tsx`, `src/main.tsx`, `public/sw.js`, `public/_headers`, `vite.config.ts`, `coding.md`. Commit `ef716f414cda2ce21a0ebe91e383e8be6bfc5f4e` trên `main`.
