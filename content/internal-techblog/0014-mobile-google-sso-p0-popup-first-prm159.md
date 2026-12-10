# Nhật kí lập trình: vá vòng lặp đăng nhập Google trên mobile (SSO P0) [PRM-159]

## Vấn đề

Trên iOS Safari, iOS Chrome và các mobile browser chặt chẽ, người dùng bấm Google Sign-In, chọn tài khoản xong quay về shday.app vẫn ở trạng thái chưa đăng nhập — kẹt trong vòng lặp đăng nhập.

## Điều tra & Terminal Log

Đọc `src/lib/googleAuth.ts` thấy ba lỗi chồng nhau:

- `shouldUseRedirectSignIn()` ép `signInWithRedirect` cho toàn bộ họ mobile Safari, trong khi `firebase-applet-config.json` khai `authDomain` cross-origin `*.firebaseapp.com`. Dưới Safari ITP / Chrome storage partitioning, credential chờ nằm ở storage của firebaseapp.com, iframe xác thực cross-origin của shday.app không đọc được → `getRedirectResult(auth)` trả `null`.
- `consumeRedirectResult` nuốt mọi lỗi bằng `.catch(() => {})` — kể cả `auth/missing-initial-state`.
- `subscribeGoogleAuth` phát sự kiện `null` từ `onAuthStateChanged` ngay lập tức, khóa `authResolved = true` trước khi redirect kịp settle.

Output kiểm chứng trước khi vá: chuỗi lỗi `auth/unauthorized-domain` trả về dạng chồng `${vi} · ${en}` — vi phạm quy tắc đơn ngữ.

## Giải pháp & Kiến trúc

- Popup-first ở mọi trình duyệt: gọi `signInWithPopup` đồng bộ trong thao tác chạm (không `await` trước đó), redirect chỉ còn là fallback khi popup bị chặn thật (`auth/popup-blocked`, `auth/operation-not-supported-in-this-environment`).
- Cờ `sessionStorage` `pinnote_sso_redirect_pending` (TTL 2 phút) đặt trước redirect; lúc callback, `await auth.authStateReady()` rồi mới `getRedirectResult`, và hoãn phát trạng thái đăng xuất tới khi settlement xong — hết race `authResolved` và flash “chưa đăng nhập”.
- Lỗi redirect được đưa lên UI qua callback `onAuthError` thay vì nuốt im lặng.
- Persistence tường minh `indexedDBLocalPersistence` → `browserLocalPersistence` fallback.
- `mapGoogleAuthError(error, locale)` trả đúng một ngôn ngữ theo locale hiện tại; worker thêm `Vary: Authorization, Accept-Language` cạnh `no-store` sẵn có; `fetchServerRole` thêm `credentials: 'include'`.

## Kiểm chứng & Bài học

```
npx tsc --noEmit            -> EXIT:0
npm run build               -> built thành công
audit-locale (3 file)       -> 0 hard-coded JSX sentence(s)
grep rounded-/shadow-       -> 0 matches
gh run list                 -> Deploy 48669574193 success
GET /api/auth/me (chưa auth)-> 401 đúng kỳ vọng
```

Bài học: flow redirect “đúng sách” với Firebase chỉ đúng khi authDomain cùng origin hoặc trình duyệt cho phép lưu trữ bên thứ ba; trên mobile hiện đại, popup đồng bộ trong user gesture ổn định hơn hẳn redirect ép buộc. Cần test lại trên máy iOS/Android thật trước khi tuyên bố hoàn tất tuyệt đối.

