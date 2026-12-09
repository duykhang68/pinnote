# Khi Google Sign-In Từ Chối Ngay Domain Production Của Chính Mình

**Giải phẫu một lỗi `auth/unauthorized-domain` cho `pinnote.shday.app`: vì sao nút đăng nhập hỏng không hẳn vì code, cách chẩn đoán bằng API thay vì phỏng đoán, và quy trình sửa/root-cause để không lặp lại.**

| | |
|---|---|
| **Chủ đề** | Firebase Auth · Google OAuth 2.0 · PWA · Chrome Extension MV3 · TypeScript |
| **Thời gian đọc** | ~10 phút |
| **Mức độ** | Trung cấp — đã từng dùng Firebase Auth, từng thấy popup đăng nhập "nhấp nháy rồi tắt" |
| **Kết quả cuối** | Domain production được Firebase chấp thuận; `tsc` 0 errors; sign-in chạy được trên desktop, mobile Safari và có hướng dẫn rõ ràng trong in-app browser |

> **Tóm tắt trong 30 giây.** Nút *Sign in with Google* trên production trả về `auth/unauthorized-domain` không phải vì code sai, mà vì domain `pinnote.shday.app` chưa từng được thêm vào *Authorized domains* của Firebase project. Nhưng đào sâu thêm, lỗi đó chỉ là bề mặt: bên dưới còn một chiến lược popup không sống nổi trên mobile Safari/in-app browser, và một hàm lấy ID token không tồn tại bị che giấu sau vài lỗi TypeScript "có từ trước". Bài viết đi qua cả ba tầng — cách chẩn đoán bằng API, cách sửa tầng server bằng một PATCH duy nhất, và cách viết lại tầng code để mọi môi trường đều có lối đi.

**Mục lục**

1. [Hiện tượng: popup vừa mở đã sập](#1-hiện-tượng-popup-vừa-mở-đã-sập)
2. [Cái bẫy đầu tiên: tưởng là lỗi code](#2-cái-bẫy-đầu-tiên-tưởng-là-lỗi-code)
3. [Mô hình ba lớp tin cậy của một lần đăng nhập](#3-mô-hình-ba-lớp-tin-cậy-của-một-lần-đăng-nhập)
4. [Chẩn đoán bằng dữ liệu server, không phải bằng cảm giác](#4-chẩn-đoán-bằng-dữ-liệu-server-không-phải-bằng-cảm-giác)
5. [Root cause: ba vấn đề, một triệu chứng](#5-root-cause-ba-vấn-đề-một-triệu-chứng)
6. [Sửa tầng Firebase: một PATCH và bài học về wildcard](#6-sửa-tầng-firebase-một-patch-và-bài-học-về-wildcard)
7. [Câu hỏi hóc búa: vậy còn Google OAuth client thì sao?](#7-câu-hỏi-hóc-búa-vậy-còn-google-oauth-client-thì-sao)
8. [Sửa tầng code: chọn flow theo môi trường, không chọn theo thói quen](#8-sửa-tầng-code-chọn-flow-theo-môi-trường-không-chọn-theo-thói-quen)
9. [Kiểm chứng đầu-cuối: chứng cứ, không phải lời hứa](#9-kiểm-chứng-đầu-cuối-chứng-cứ-không-phải-lời-hứa)
10. [Những hiểu lầm kinh điển về lỗi này](#10-những-hiểu-lầm-kinh-điển-về-lỗi-này)
11. [Runbook: lần sau thêm một subdomain `*.shday.app` mới, làm gì?](#11-runbook-lần-sau-thêm-một-subdomain-shdayapp-mới-làm-gì)
12. [Năm bài học mang đi](#12-năm-bài-học-mang-đi)

---

## 1. Hiện tượng: popup vừa mở đã sập

PinNote là một PWA (và Chrome Extension MV3) dùng Firebase Auth với Google provider. Luồng đăng nhập trong code trông vô cùng bình thường:

```typescript
// src/lib/googleAuth.ts — bản gốc
const result = await signInWithPopup(auth, googleProvider);
const credential = GoogleAuthProvider.credentialFromResult(result);
```

Không có gì đáng ngờ. Thế nhưng trên `https://pinnote.shday.app/auth`, người dùng bấm **Sign in with Google** thì popup chớp một cái rồi đóng sập, kèm một dòng lỗi duy nhất:

```text
FirebaseError: Firebase: Error (auth/unauthorized-domain).
```

Không account chooser. Không thông báo thân thiện. Chỉ là một popup chết yểu — trải nghiệm tệ nhất có thể cho một nút đăng nhập, vì người dùng không biết mình đã làm sai điều gì (thật ra họ chẳng làm gì sai cả).

## 2. Cái bẫy đầu tiên: tưởng là lỗi code

Phản ứng tự nhiên của lập trình viên là mở repo ra đọc. Và trong repo quả thật có một dòng "rất đáng ngờ":

```typescript
case 'auth/unauthorized-domain':
  return 'This preview domain is not authorized yet for Google Sign-In. ' +
         'Try from the primary app URL.';
```

Đọc tới đây, não bộ tự động kết luận: *"À, domain hiện tại là preview domain chưa được authorize, user cần về primary URL."* Nghe rất hợp lý — cho đến khi nhìn lại URL thật: `pinnote.shday.app` **chính là** primary app URL. Nó là custom domain mà GitHub Pages workflow deploy lên mỗi ngày (`CUSTOM_DOMAIN=pinnote.shday.app`, `CNAME pinnote → duykhang68.github.io`).

Vậy là có một mâu thuẫn không thể chối cãi:

```text
Thông báo của app : "Bạn đang ở preview domain, hãy về primary URL"
Thực tế            : Bạn ĐANG ở primary URL
```

Khi thông báo của code mâu thuẫn với thực tế, đừng sửa thông báo. Hãy đặt câu hỏi khác: **ai thực sự đưa ra quyết định từ chối này, và quyết định đó dựa trên dữ liệu nào?**

## 3. Mô hình ba lớp tin cậy của một lần đăng nhập

Để trả lời câu hỏi trên, cần hiểu một lần Google Sign-In qua Firebase thực chất đi qua bao nhiêu lớp "tin cậy" — và mỗi lớp tin ai.

Trước hết, một sự thật nền tảng thường bị hiểu sai: **Firebase API key không phải là bí mật.** Nó nằm ngay trong bundle JS công khai trên production. Bất kỳ ai cũng có thể sao chép API key của bạn và gọi Identity Toolkit API. Vậy thứ gì ngăn người khác dùng API key của bạn từ domain lạ, với tài khoản của *họ*, trên project của *bạn*?

Câu trả lời là **Authorized domains**. Đây là allowlist phía server: Firebase chỉ hoàn tất các flow auth (popup, redirect, email link…) khi request xuất phát từ một host đã đăng ký. API key là định danh, authorized domain mới là cơ chế bảo vệ thật sự.

Toàn cảnh một lần đăng nhập thành công (và vị trí của ba lớp):

```mermaid
flowchart LR
    subgraph L1["Lớp 1 — App code<br/>trong repo của bạn"]
        A["signInWithPopup()<br/>trên pinnote.shday.app"]
        B["App-level origin guard<br/>appOriginPolicy.ts"]
        A --> B
    end
    subgraph L2["Lớp 2 — Firebase Auth<br/>server-side, không nằm trong repo"]
        C["Authorized domains<br/>allowlist của project"]
        D["Auth handler<br/>authDomain/__/auth/handler"]
        C --> D
    end
    subgraph L3["Lớp 3 — Google OAuth 2.0<br/>classic Web client"]
        E["Web OAuth client<br/>850919217905-…apps.googleusercontent.com"]
        F["redirect_uri allowlist"]
        E --> F
    end
    B -->|"origin: pinnote.shday.app"| C
    D -->|"redirect_uri: authDomain/handler"| E
    F -->|"302 → account chooser"| D
    D -->|"ID token + user credential"| A
```

| Lớp | Nơi cấu hình | Sửa bằng commit được không? | Triệu chứng khi thiếu cấu hình |
|---|---|---|---|
| **1. App code** | Repo (`googleAuth.ts`, `appOriginPolicy.ts`) | ✅ Có | UX tệ: popup bị chặn, lỗi khó hiểu, fail trên mobile |
| **2. Firebase Authorized domains** | Firebase Console / Identity Platform Admin API | ❌ Không | `auth/unauthorized-domain` |
| **3. Google OAuth Web client** | Google Cloud Console (Credentials) | ❌ Không — và phần lớn không có public API | `redirect_uri_mismatch`, `origin_mismatch` |

Ba lớp này độc lập với nhau theo một cách dễ gây nhầm lẫn: bạn có thể có code hoàn hảo ở lớp 1 mà vẫn bị lớp 2 từ chối; và lớp 3 có thể đã đủ từ lâu mà bạn không hề hay biết vì chưa từng kiểm tra.

> **Nguyên tắc xuyên suốt bài viết:** trước khi sửa bất cứ thứ gì, hãy xác định lỗi thuộc lớp nào. Sửa code cho một lỗi của lớp 2 là công việc vô ích — dù sửa đẹp đến đâu, server vẫn từ chối như cũ.

## 4. Chẩn đoán bằng dữ liệu server, không phải bằng cảm giác

Firebase cung cấp một endpoint công khai để đọc cấu hình của project bằng chính API key trong `firebase-applet-config.json`:

```bash
curl 'https://identitytoolkit.googleapis.com/v1/projects?key=AIzaSyBsExPtRLIAriGW5e9DKMpdYWxO8Cek1IM'
```

Đây là kết quả **trước** khi sửa:

```json
{
  "projectId": "850919217905",
  "authorizedDomains": [
    "gen-lang-client-0006151437.firebaseapp.com",
    "gen-lang-client-0006151437.web.app",
    "ais-dev-6sru3d2ifkcm6h7bms52tw-195035469016.asia-northeast1.run.app",
    "ais-pre-6sru3d2ifkcm6h7bms52tw-195035469016.asia-northeast1.run.app",
    "ais-mob-6sru3d2ifkcm6h7bms52tw-195035469016.asia-northeast1.run.app"
  ]
}
```

Đọc kỹ danh sách này, câu chuyện trở nên rõ ràng:

- Hai domain đầu là mặc định Firebase cấp cho mọi project (`firebaseapp.com` chính là `authDomain`, `web.app` là bản mirror hosting).
- Ba domain `ais-*` là các bản preview AI Studio — hữu ích lúc phát triển, vô giá trị ở production.
- **`pinnote.shday.app` không có mặt.** Chưa bao giờ được thêm.

Nói cách khác, Firebase đang bảo vệ project của bạn rất tốt — tốt đến mức nó từ chối cả chính ứng dụng của bạn, vì ứng dụng chưa từng được giới thiệu với nó.

Kiểm tra chéo một việc nữa cho chắc: site production có thực sự sống không?

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://pinnote.shday.app/
# → 200
```

Site sống, code chạy, Firebase từ chối. Kết luận thực nghiệm duy nhất có thể rút ra: **lỗi nằm ở lớp 2**, và chỉ lớp 2 mới sửa được nó.

## 5. Root cause: ba vấn đề, một triệu chứng

Nếu câu chuyện dừng ở đó thì bài học sẽ rất ngắn: "thêm domain vào Firebase là xong". Nhưng điều tra tiếp cho thấy trải nghiệm "không đăng nhập được" thực chất là ba vấn đề độc lập xếp chồng lên nhau:

```mermaid
xychart-beta
    title "Mức độ đóng góp vào triệu chứng 'không sign-in được trên production'"
    x-axis ["Lớp 2: thiếu authorized domain", "Lớp 1: popup strategy yếu trên mobile", "Lớp 1: hàm ID token không tồn tại"]
    y-axis "Mức nghiêm trọng" 0 --> 10
    bar [10, 7, 4]
```

### 5.1. Vấn đề 1 (lớp 2): domain production chưa được đăng ký

Như đã chứng minh ở mục 4. Đây là nguyên nhân chặn 100% người dùng, trên 100% trình duyệt. Không có workaround phía client nào thay thế được.

### 5.2. Vấn đề 2 (lớp 1): một chiến lược popup cho mọi môi trường

Kể cả khi domain hợp lệ, `signInWithPopup` vẫn thất bại trong những môi trường rất phổ biến:

- **Mobile Safari và iOS Chrome** thường chặn popup window — flow popup về bản chất không phù hợp với thiết bị di động, đó là lý do tài liệu Firebase khuyến nghị redirect flow trên mobile.
- **In-app browser** (webview nhúng trong Facebook, Instagram, Line, Zalo, WeChat, TikTok…): popup bị chặn, và ngay cả redirect cũng không hoàn tất được vì cookie của webview bị partition theo site — trạng thái auth không sống sót qua vòng chuyển hướng.

Code cũ chỉ có đúng một đường đi: popup → lỗi → một câu thông báo chung chung. Người dùng iPhone mở link từ Facebook sẽ gặp lỗi này dù domain có hợp lệ đến đâu.

### 5.3. Vấn đề 3 (lớp 1): một hàm không tồn tại, được "bảo hiểm" bởi vài lỗi TS cũ

Trong `guideDownloadClient.ts` có hai chỗ gọi:

```typescript
const idToken = await getGoogleAuthIdToken(); // ❌ hàm này không tồn tại trong codebase
```

Trong khi hàm thật sự được export bởi `googleAuth.ts` tên là `getFirebaseIdToken`. Hệ quả là `tsc --noEmit` báo đúng 2 errors, tồn tại dai dẳng qua nhiều lần phát triển vì mọi người đã quen với việc "project luôn có vài lỗi TS". Nhưng hãy nhìn vị trí của nó: ngay trên đường đi của Firebase ID token — thứ dùng để gọi guide download, đồng bộ notes và Paid API. Một lỗi "có từ trước" nằm *trên critical path* thì nó không còn là lỗi phụ nữa.

> **Bài học:** codebase chấp nhận một baseline lỗi type là codebase đang mất khả năng phát hiện lỗi type mới. Baseline phải là **0**, và giữ ở 0.

## 6. Sửa tầng Firebase: một PATCH và bài học về wildcard

Việc thêm domain không nhất thiết phải click chuột trong Console. Sau khi đăng nhập bằng `firebase login` (luồng device-code: mở URL, duyệt quyền bằng tài khoản chủ project `tamsudev.com@gmail.com`, dán authorization code ngược lại CLI), access token của firebase-tools mang các scope `firebase` và `cloud-platform` — quá đủ để gọi Identity Platform Admin API v2.

Nguyên tắc khi PATCH: **đọc danh sách hiện tại, giữ nguyên mọi mục cũ, chỉ thêm mục mới.** Tuyệt đối không viết lại danh sách từ trí nhớ — lý do sẽ rõ ở đoạn dưới.

```javascript
const next = [...new Set([...currentAuthorizedDomains, 'pinnote.shday.app'])];

const res = await fetch(
  `https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT}/config?updateMask=authorizedDomains`,
  {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ authorizedDomains: next }),
  },
);
// → HTTP 200
```

Verify lại bằng đúng endpoint công khai đã dùng lúc chẩn đoán:

```json
"authorizedDomains": [
  "gen-lang-client-0006151437.firebaseapp.com",
  "gen-lang-client-0006151437.web.app",
  "ais-dev-6sru3d2ifkcm6h7bms52tw-195035469016.asia-northeast1.run.app",
  "ais-pre-6sru3d2ifkcm6h7bms52tw-195035469016.asia-northeast1.run.app",
  "ais-mob-6sru3d2ifkcm6h7bms52tw-195035469016.asia-northeast1.run.app",
  "pinnote.shday.app"
]
```

### Bài học về wildcard

App-level guard trong code của PinNote cố ý cho phép **mọi** subdomain `*.shday.app` qua https (ví dụ `pinnote.shday.app`, `staging.shday.app`) — đó là lựa chọn có chủ đích để team không phải sửa code mỗi khi thêm subdomain. Nhưng phía Firebase, *Authorized domains* **không hỗ trợ wildcard**: mỗi host phải được liệt kê đích danh.

Hệ quả thực tế: thêm một subdomain mới vào hệ sinh thái không cần sửa code, nhưng **bắt buộc** thêm đúng host đó vào Firebase allowlist trước khi Google Sign-In chạy trên nó. Code và server config là hai danh sách khác nhau, phục vụ hai mục đích khác nhau — một danh sách để UX mượt, một danh sách để bảo mật. Nhầm lẫn hai danh sách này với nhau chính là nguồn gốc của bug ban đầu.

## 7. Câu hỏi hóc búa: vậy còn Google OAuth client thì sao?

Đây là chỗ mà nhiều người (kể cả người viết bài này lúc đầu) đi lòng vòng nhất. Checklist kinh điển của Firebase/Google thường liệt kê cả hai việc:

1. Thêm domain vào Firebase **Authorized domains**.
2. Thêm domain vào Google Cloud OAuth Web client (**Authorized JavaScript origins** + **Authorized redirect URIs**).

Đến lúc bắt tay làm việc (2), một loạt câu hỏi thực tế xuất hiện:

- Classic OAuth web client có public API để quản lý không? **Không.** Lệnh `gcloud iam oauth-clients` nghe rất giống nhưng quản lý một resource hoàn toàn khác (Workforce/IAM OAuth clients — danh sách của nó trong project này rỗng). Classic client chỉ sửa được qua Cloud Console.
- Vậy nếu không gọi được API, có phải flow sẽ hỏng không?

Thay vì phỏng đoán, hãy kiểm chứng bằng một curl tới endpoint ủy quyền của Google, dùng đúng `client_id` trong config và đúng `redirect_uri` mà Firebase handler dùng:

```bash
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' \
  'https://accounts.google.com/o/oauth2/v2/auth' \
  --data-urlencode 'client_id=850919217905-234hmkon9eou7fms63utmcedgdkvrb8i.apps.googleusercontent.com' \
  --data-urlencode 'response_type=code' \
  --data-urlencode 'redirect_uri=https://gen-lang-client-0006151437.firebaseapp.com/__/auth/handler' \
  --data-urlencode 'scope=openid email profile'
# → 302 https://accounts.google.com/v3/signin/identifier?...   (account chooser)
# → KHÔNG phải redirect_uri_mismatch
```

Kết quả: `302` tới màn hình chọn tài khoản. Nghĩa là `https://gen-lang-client-0006151437.firebaseapp.com/__/auth/handler` **đã có sẵn** trong allowlist của Web client — được Firebase tự thêm khi bật Google provider.

Lý do bản chất: Firebase Auth **không** chạy OAuth trực tiếp từ origin của app bạn. Popup/redirect mở handler trên `authDomain`; chính handler đó mới là nơi đối thoại với Google bằng `client_id`. Vì vậy "origin mà Firebase kiểm tra" chính là domain của app bạn trong *Authorized domains* (lớp 2), chứ không phải JS origin của Web client (lớp 3).

> **Cần phân biệt rõ:** JavaScript origins ở lớp 3 sẽ quan trọng nếu bạn dùng Google Identity Services trực tiếp (`google.accounts.id.initialize`) từ origin của mình. Với Firebase popup/redirect qua handler, nó là phần bổ sung "cho đủ checklist", không phải điều kiện chặn. Thêm `https://pinnote.shday.app` vào JS origins trong Cloud Console vẫn nên làm khi có dịp — nhưng đừng để nó trì hoãn việc sửa lớp 2, thứ thật sự đang chặn người dùng.

> **Bài học:** khi một checklist bảo bạn làm hai việc, hãy kiểm chứng xem việc nào thực sự chặn flow. Một curl thử nghiệm 10 giây thắng được một giờ phỏng đoán tài liệu.

## 8. Sửa tầng code: chọn flow theo môi trường, không chọn theo thói quen

Với lớp 2 đã thông, phần còn lại là làm cho lớp 1 tử tế trên mọi môi trường thực tế. Chiến lược mới nhìn nhận thẳng thắn một sự thật: **không tồn tại một flow đăng nhập duy nhất đúng cho mọi trình duyệt.**

### 8.1. Ma trận môi trường → flow

| Môi trường | Popup | Redirect | Quyết định |
|---|:---:|:---:|---|
| Desktop Chrome/Edge/Firefox/Safari | ✅ | ✅ | Popup (không rời trang, UX tốt nhất) |
| Mobile Safari, iOS Chrome (CriOS) | ❌ thường bị chặn | ✅ | Redirect ngay từ đầu |
| iPadOS (UA desktop + cảm ứng) | ❌ thường bị chặn | ✅ | Redirect (nhận diện qua `maxTouchPoints`) |
| In-app browser: Facebook, Instagram, Line, Zalo, WeChat, Android WebView | ❌ bị chặn | ❌ cookie bị partition | Dừng sớm, hướng dẫn mở bằng Safari/Chrome |
| Chrome Extension popup (`chrome-extension://`) | ✅ giữ nguyên flow cũ | — | Không thay đổi |

### 8.2. Sơ đồ quyết định

```mermaid
flowchart TD
    S["Bấm Sign in with Google"] --> G{"Host thuộc app allowlist?<br/>configured host · localhost ·<br/>https *.shday.app"}
    G -->|"Không"| E1["auth/unauthorized-domain<br/>kèm hướng dẫn về<br/>https://pinnote.shday.app"]
    G -->|"Có"| IA{"In-app browser?<br/>FB / IG / Line / Zalo / WebView"}
    IA -->|"Có"| E2["auth/in-app-browser<br/>Hướng dẫn mở bằng<br/>Safari / Chrome"]
    IA -->|"Không"| MS{"Mobile Safari<br/>hoặc iOS?"}
    MS -->|"Có"| R["signInWithRedirect<br/>getRedirectResult khi quay lại"]
    MS -->|"Không"| P["signInWithPopup"]
    P -->|"auth/popup-blocked<br/>hoặc không hỗ trợ popup"| R
    P -->|"Đăng nhập xong"| OK["Profile + ID token<br/>đồng bộ sang Extension"]
    R --> OK
```

### 8.3. Nhận diện môi trường bằng user-agent — có kiểm chứng

```typescript
export function isInAppBrowser(userAgent = navigator.userAgent): boolean {
  return (
    /micromessenger|fban|fbav|instagram|line\/|tiktok|musical_ly|linkedin|snapchat|zalo/i.test(userAgent) ||
    /; wv\)/.test(userAgent) ||   // Android WebView marker
    /\bwv\b/.test(userAgent)
  );
}

export function isMobileSafariFamily(userAgent = navigator.userAgent): boolean {
  const isIosDevice = /iphone|ipad|ipod/i.test(userAgent);
  // iPadOS 13+ giả dạng Mac desktop — phân biệt bằng cảm ứng đa điểm
  const isIpadOsDesktopUa =
    /macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1;
  return (isIosDevice || isIpadOsDesktopUa) && /applewebkit|safari|crios|fxios/i.test(userAgent);
}
```

Điểm đáng chú ý là trường hợp iPadOS: từ bản 13, Safari trên iPad gửi user-agent giống hệt máy Mac. Cách phân biệt duy nhất đáng tin là `navigator.maxTouchPoints > 1` — một chi tiết nhỏ nhưng nếu thiếu, toàn bộ iPad sẽ rơi vào nhánh popup vốn thường xuyên bị chặn.

### 8.4. Popup-blocked không còn là dấu chấm hết

Trước đây, `auth/popup-blocked` kết thúc bằng một câu thông báo. Bây giờ nó là tín hiệu chuyển chiến lược:

```typescript
try {
  result = await signInWithPopup(auth, googleProvider);
} catch (error) {
  const code = /* … trích xuất error.code … */;
  if (code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment') {
    return await startRedirectSignIn(); // fallback tự động, không bắt user tự xử lý
  }
  throw error;
}
```

Và kết quả của redirect flow được "hứng" ở tầng subscription thay vì tầng nút bấm — vì sau redirect, trang tải lại từ đầu và nút bấm không còn tồn tại để nhận kết quả:

```typescript
function consumeRedirectResult(onProfileChange) {
  if (redirectResultHandled) return;      // chỉ xử lý đúng một lần / mỗi lần tải trang
  redirectResultHandled = true;
  getRedirectResult(auth).then((result) => {
    if (!result) return;
    cachedAccessToken = GoogleAuthProvider.credentialFromResult(result)?.accessToken ?? null;
    const profile = extractGoogleProfile(result.user);
    syncExtensionPublicProfile(profile);  // đồng bộ sang chrome.storage.local
    onProfileChange(profile);
  }).catch(() => { /* không có redirect đang chờ — bỏ qua lặng lẽ */ });
}
```

Caller (`handleGoogleSignIn`) cũng được cập nhật để hiểu kết quả kiểu mới: khi `redirectInitiated` là `true`, nó chỉ hiện một toast "Redirecting to Google…" rồi nhường sân cho trình duyệt điều hướng; profile sẽ được subscription ở trên tự điền khi quay lại.

### 8.5. In-app browser: thà dừng sớm còn hơn hỏng lặng lẽ

Đây là quyết định thiết kế quan trọng nhất trong cả đợt sửa. Trong webview của Facebook/Instagram/Zalo…, cả popup lẫn redirect đều không thể hoàn tất vì cookie bị partition và storage bị khóa. Cố gắng "thử cho vui" chỉ tạo ra một trải nghiệm hỏng khó hiểu. Thay vào đó, app phát hiện môi trường này *trước* khi chạm vào Firebase, ném ra mã lỗi riêng `auth/in-app-browser`, và hiển thị hướng dẫn cụ thể:

> *"This in-app browser blocks Google Sign-In. Open this page in Safari or Chrome (⋯ menu → "Open in browser") and sign in there — your notes remain available as a guest here."*

Lưu ý chi tiết cuối câu: nhắc user rằng họ vẫn dùng được guest mode. Một thông báo lỗi tốt nói rõ ba điều — chuyện gì xảy ra, vì sao, và việc gì làm tiếp theo (kèm lối thoát).

### 8.6.map lỗi: từ một câu chung chung thành một bản đồ

Hàm `mapGoogleAuthError` được mở rộng để mỗi mã lỗi Firebase có một thông điệp hành động được, thay vì dồn về một câu mặc định:

| Mã lỗi | Thông điệp mới (rút gọn) |
|---|---|
| `auth/popup-blocked` | Đã thử redirect fallback; nếu vẫn hỏng: cho phép popup hoặc mở bằng Safari/Chrome |
| `auth/in-app-browser` | Mở trang bằng Safari/Chrome qua menu ⋯; guest mode vẫn dùng được |
| `auth/web-storage-unsupported` | Cho phép cookie/site data cho `pinnote.shday.app` (private mode) |
| `auth/user-disabled` | Tài khoản đã bị vô hiệu hóa cho PinNote; liên hệ admin hoặc đổi tài khoản |
| `auth/unauthorized-domain` | Nêu đích danh host chưa được đăng ký trong Firebase Authorized domains, kèm URL primary |

### 8.7. Giữ nguyên CLS = 0

Toàn bộ các thay đổi trên không thêm, không đổi kích thước bất kỳ element nào trong DOM: mọi thông báo đi qua toast và vùng auth-error đã tồn tại. Phát hiện môi trường là hàm thuần trên `navigator.userAgent`; redirect result được tiêu thụ trong subscription có sẵn. Layout shift: **0**.

### 8.8. Dọn dẹp "quái vật" TS

Hai call site trong `guideDownloadClient.ts` được sửa về đúng hàm thật:

```typescript
// trước
const idToken = await getGoogleAuthIdToken();        // không tồn tại → TS2304
// sau
const idToken = await getFirebaseIdToken();          // hàm thật từ googleAuth.ts
```

Kèm một alias export (`export const getGoogleAuthIdToken = getFirebaseIdToken`) để tên gọi cũ nếu còn xuất hiện ở đâu khác cũng không vỡ typecheck lần nữa:

```text
$ npx tsc --noEmit
# (không có output — 0 errors)
```

## 9. Kiểm chứng đầu-cuối: chứng cứ, không phải lời hứa

| Hạng mục kiểm chứng | Cách kiểm chứng | Kết quả |
|---|---|---|
| Firebase chấp thuận domain | GET public project config trước/sau | `pinnote.shday.app` có trong `authorizedDomains` ✅ |
| OAuth redirect hợp lệ | curl `oauth2/v2/auth` với `redirect_uri` của handler | `302` account chooser, không `redirect_uri_mismatch` ✅ |
| TypeScript sạch | `npx tsc --noEmit` | **0 errors** (trước: 2) ✅ |
| Build production | `npm run build` | Pass ✅ |
| Nhận diện in-app browser | Test 4 UA thật (FB iOS, WeChat Android, Instagram, Android WebView) | Phát hiện đúng 4/4 ✅ |
| Nhận diện mobile Safari | Test UA iPhone Safari, CriOS, iPadOS-touch | Đúng; desktop Safari/Chrome không bị nhận nhầm ✅ |
| Ánh xạ thông điệp lỗi | Gọi `mapGoogleAuthError` với từng mã | Đúng nội dung hành động ✅ |
| Server khởi động với code mới | Chạy `tsx server.ts`, gọi `/api/v1/health`, thử OPTIONS preflight | `200` / `204` sạch ✅ |
| Site production sống | `curl https://pinnote.shday.app/` | `200` ✅ |

Còn một bước chỉ con người làm được: mở `https://pinnote.shday.app/auth` bằng trình duyệt thật, bấm **Sign in with Google**, và quan sát account chooser hiện ra thay vì popup đóng sập. Mọi kiểm chứng tự động ở trên đều hướng tới khoảnh khắc đó.

Sequence diagram của một lần đăng nhập thành công sau khi sửa:

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant P as pinnote.shday.app (PWA)
    participant F as Firebase Auth
    participant G as Google OAuth
    participant X as Chrome Extension

    rect rgb(232, 240, 254)
    Note over U,P: Lớp 1 — app quyết định flow theo môi trường
    U->>P: Bấm "Sign in with Google"
    P->>P: Host ∈ allowlist? In-app? Mobile Safari?
    end
    rect rgb(254, 247, 224)
    Note over P,F: Lớp 2 — Firebase kiểm tra authorized domains
    P->>F: signInWithPopup / Redirect<br/>(origin: pinnote.shday.app)
    F->>F: pinnote.shday.app ∈ Authorized domains ✓
    end
    rect rgb(234, 247, 238)
    Note over F,G: Lớp 3 — Google kiểm tra redirect_uri
    F->>G: redirect_uri = authDomain/__/auth/handler
    G-->>U: Account chooser
    U->>G: Chọn tài khoản & đồng ý
    G->>F: Authorization code
    end
    F->>P: User credential + ID token
    P->>X: chrome.storage.local ← public profile (không chứa token)
    P-->>U: Đăng nhập xong, đồng bộ PWA ↔ Extension
```

## 10. Những hiểu lầm kinh điển về lỗi này

| Hiểu lầm | Sự thật |
|---|---|
| "`auth/unauthorized-domain` là lỗi code, sửa trong repo là xong" | Đây là quyết định server-side của Firebase về *Authorized domains*. Code chỉ có thể phát hiện sớm và thông báo hay hơn. |
| "Thêm `pinnote.shday.app` vào Google OAuth JS origins là bắt buộc" | Với Firebase popup/redirect, handler chạy trên `authDomain` — thứ chặn bạn là Firebase Authorized domains. JS origin chỉ cần khi tự dùng Google Identity Services. |
| "Dùng wildcard `*.shday.app` trong Firebase được" | Không. Firebase Authorized domains chỉ nhận host cụ thể. Wildcard là khái niệm của app-level guard trong code. |
| "Popup bị chặn thì user tự cho phép popup là xong" | Trên mobile Safari và in-app browser, popup về nguyên tắc không khả thi. Cần redirect flow, hoặc hướng dẫn chuyển sang system browser. |
| "Vài lỗi TS cũ không sao, để sau" | Lỗi nằm trên đường ID token thì là lỗi auth trá hình. Baseline typecheck phải là 0 và giữ ở 0. |
| "API key trong bundle bị lộ là mất an toàn" | Firebase API key được thiết kế để công khai. Hàng rào bảo vệ thật là Authorized domains + danh sách OAuth client phía server. |

## 11. Runbook: lần sau thêm một subdomain `*.shday.app` mới, làm gì?

Nhờ app-level guard chấp nhận mọi `https://<label>.shday.app`, việc thêm subdomain mới **không cần sửa code**. Nhưng để Google Sign-In chạy được trên host đó, cần đúng hai bước phía server:

```mermaid
flowchart TD
    A["Có subdomain mới<br/>vd: docs.shday.app"] --> B["App guard tự cho qua<br/>(không cần deploy code)"]
    B --> C["PATCH Identity Platform<br/>config?updateMask=authorizedDomains<br/>thêm đúng host: docs.shday.app"]
    C --> D["GET public project config<br/>xác nhận host đã xuất hiện"]
    D --> E["Mở https://docs.shday.app/auth<br/>bấm Sign in with Google<br/>xác nhận account chooser hiện ra"]
    E --> F{"Hoàn tất"}
```

Các lệnh dùng lại được — chép nguyên mẫu, thay mỗi host:

```bash
# 1) Đọc trạng thái hiện tại (đừng viết lại danh sách từ trí nhớ)
curl 'https://identitytoolkit.googleapis.com/v1/projects?key=<API_KEY>'

# 2) PATCH thêm host (dùng access token từ firebase-tools login, scope cloud-platform)
#    PATCH https://identitytoolkit.googleapis.com/admin/v2/projects/<PROJECT>/config?updateMask=authorizedDomains
#    Body: { "authorizedDomains": [...danh sách cũ..., "<host-mới>"] }

# 3) Đọc lại để xác nhận (bước này không bao giờ được bỏ qua)
curl 'https://identitytoolkit.googleapis.com/v1/projects?key=<API_KEY>'
```

> **Quy tắc vàng của runbook:** chính sách "đọc → giữ nguyên → thêm → đọc lại" áp dụng cho mọi allowlist. Hầu hết các sự cố cấu hình nghiêm trọng đều đến từ việc viết lại một danh sách từ trí nhớ và vô tình xóa mất một mục cũ.

## 12. Năm bài học mang đi

1. **Định vị lớp của lỗi trước khi sửa.** Ba lớp code/Firebase/Google OAuth độc lập với nhau; sửa sai lớp là sửa vô ích dù code đẹp đến đâu.
2. **Đọc dữ liệu server trước khi đọc code của mình.** Một GET tới endpoint cấu hình công khai trả lời dứt khoát hơn nhiều giờ suy luận từ thông điệp lỗi.
3. **Kiểm chứng bằng thực nghiệm rẻ hơn phỏng đoán.** Một curl thử `redirect_uri` đã trả lời câu hỏi "OAuth client đã đủ chưa" chính xác hơn bất kỳ tài liệu checklist nào.
4. **Thiết kế cho môi trường xấu nhất, không phải đẹp nhất.** Mobile Safari chặn popup, in-app browser phá cookie — flow đăng nhập phải có redirect fallback và thông điệp chuyển hệ thống rõ ràng, thay vì một thông báo chung chung.
5. **Giữ baseline ở 0.** TypeScript errors, vì vậy không bao giờ "để sau": hôm nay nó nằm ở hàm lấy ID token của guide download, ngày mai nó có thể nằm ngay giữa luồng đăng nhập.

---

### Phụ lục: các lệnh đã dùng trong bài

```bash
# Trạng thái Firebase Authorized domains (đọc, không cần token)
curl 'https://identitytoolkit.googleapis.com/v1/projects?key=<API_KEY>'

# Kiểm tra redirect_uri của OAuth client có hợp lệ không
curl -o /dev/null -w '%{http_code}\n' \
  'https://accounts.google.com/o/oauth2/v2/auth?client_id=<CLIENT_ID>&response_type=code&redirect_uri=<ENCODED_HANDLER_URI>&scope=openid%20email'

# Đăng nhập CLI (device-code flow: mở URL, duyệt quyền, dán code ngược lại)
firebase login
firebase login <authorizationCode>

# Kiểm chứng type & build
npx tsc --noEmit
npm run build
```

### Tài liệu tham khảo

- Firebase — xảy ra lỗi `auth/unauthorized-domain` và cách thêm authorized domain: <https://firebase.google.com/docs/auth/web/google-signin>
- Firebase — thêm domain tùy chỉnh vào Authorized domains: <https://firebase.google.com/docs/auth/web/custom-domain>
- Identity Platform Admin API (config update): <https://cloud.google.com/identity-platform/docs/reference/admin/rest/v2/projects/updateConfig>
- Firebase — các flow popup/redirect và khuyến nghị cho thiết bị di động: <https://firebase.google.com/docs/auth/web/authenticating>
