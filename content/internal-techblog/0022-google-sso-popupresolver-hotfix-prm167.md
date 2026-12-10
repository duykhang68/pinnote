# Nhật kí lập trình: khẩn cấp khôi phục Google Sign-In — thiếu popupRedirectResolver [PRM-167]

## Vấn đề

Sau các thay đổi SSO trước đó, Google Sign-In trên `https://shday.app` (trước đó chạy bình thường) lỗi ngay lập tức và rơi vào nhánh mặc định: "Could not complete Google Sign-In right now. Please try again or continue in Guest mode." — trên cả desktop lẫn mobile, không có mã lỗi kỹ thuật nào hiển thị để chẩn đoán.

## Điều tra & Terminal Log

```
git log --all --oneline --grep="PRM-156"   -> fba95ca feat(og): OG image v2 (53 files, KHÔNG chạm googleAuth.ts/App.tsx/worker)
git show 944aab3 --stat                     -> fix(auth) [PRM-159]: src/lib/googleAuth.ts 238 dòng
git show 944aab3 -- src/lib/googleAuth.ts   -> getAuth(firebaseApp) bị thay bằng:
  initializeAuth(firebaseApp, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
  // KHÔNG có popupRedirectResolver
grep popupRedirectResolver src/              -> 0 kết quả trước hotfix
firebase-applet-config.json:5                -> authDomain vẫn gen-lang-client-0006151437.firebaseapp.com (giả thuyết đổi domain: SAI)
signInWithGoogleSSO (googleAuth.ts:473-499)  -> chỉ check đồng bộ rồi signInWithPopup ngay; không await setPersistence (giả thuyết mất gesture: SAI)
node_modules/@firebase/auth (runtime)        -> _assert(auth._popupRedirectResolver, auth, "argument-error")
mapGoogleAuthError default (googleAuth.ts)   -> không có entry auth/argument-error, không kèm (code), không console.error → nuốt lỗi thành câu mặc định
```

Bốn giả thuyết đối chiếu: (1) thiếu `popupRedirectResolver` — ĐÚNG, gốc lỗi; (2) đổi `authDomain`/proxy `/__/auth/*` — SAI; (3) `await` trước popup làm mất user gesture — SAI ở code hiện tại; (4) nuốt `error.code` ở nhánh `default:` — ĐÚNG, là lý do lỗi không có dấu vết. Attribution "sau [PRM-156]" trong prompt khẩn cấp không khớp lịch sử git của repo này: `[PRM-156]` (fba95ca) chỉ chạm OG/build script, commit gây vỡ là `[PRM-159]` (944aab3). Ngoài ra `[PRM-157]` đã tồn tại trong lịch sử git (3252e03) nên hotfix dùng mã trống tiếp theo `[PRM-167]` theo duyệt của người dùng.

## Giải pháp & Kiến trúc

Chỉ sửa `src/lib/googleAuth.ts` (+16/−2):

- Bổ sung `popupRedirectResolver: browserPopupRedirectResolver` (import từ `firebase/auth`) vào `initializeAuth` — theo tài liệu SDK, dependencies field này là bắt buộc khi dùng `signInWithPopup`/`signInWithRedirect`; `getAuth()` fallback trong catch vốn tự cung cấp resolver. Giữ nguyên persistence chain indexedDB + browserLocal ([PRM-159]) và `authDomain` gốc `*.firebaseapp.com` — popup dùng `window.opener.postMessage` nên vượt Safari ITP mà không cần đổi domain hay proxy handler.
- `mapGoogleAuthError()`: log `console.error('[PinNote SSO]', code || 'unknown', error)` (Firebase auth error chỉ chứa code/message, không token/PII) và nhánh mặc định hiển thị thêm hậu tố `(${code})`, đúng một ngôn ngữ vi/en theo locale.
- Giữ nguyên: popup-first đồng bộ trong click handler (không await trước), redirect chỉ fallback khi `auth/popup-blocked`/`operation-not-supported`, guard in-app browser, header `no-store` trên `/api/auth/me` (worker) và `cache: 'no-store'` khi hydrate role (authRole.ts). Không chạm `/focus` (`FocusCanvas.tsx` diff rỗng), không đổi style — `CLS = 0`, đơn ngôn ngữ.

## Kiểm chứng & Bài học

```
npx tsc --noEmit                    -> TSC_OK
node scripts/audit-locale.mjs src/lib/googleAuth.ts -> 0 hard-coded JSX sentence(s)
npm run build                       -> ✓ built (chỉ warning chunk/dynamic-import cũ)
git diff --name-only | grep -i focus -> không chạm /focus
gsheets mutate append PRM-167       -> Claude-Prompt Collection!A16:H16 (8 cells)
git push                            -> 40a193c..584dacd main
```

Bài học: `initializeAuth` là API footgun — mọi dependency dùng sau này (đặc biệt `popupRedirectResolver`) đều phải khai báo tường minh hoặc sẽ văng `auth/argument-error` lúc runtime; và nhánh lỗi mặc định không bao giờ được nuốt `error.code` — luôn log + hiển thị mã kỹ thuật gọn để lần hồi quy sau tự lộ nguyên nhân trong một lần thử.
