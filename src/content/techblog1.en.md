# When Google Sign-In Rejects Its Own Production Domain

**Anatomy of an `auth/unauthorized-domain` error on `pinnote.shday.app`: why a broken sign-in button is not necessarily a code bug, how to diagnose it with the API instead of guessing, and the root-cause fix so it never repeats.**

| | |
|---|---|
| **Topic** | Firebase Auth · Google OAuth 2.0 · PWA · Chrome Extension MV3 · TypeScript |
| **Reading time** | ~10 minutes |
| **Level** | Intermediate — you have used Firebase Auth before and seen a sign-in popup "flash and vanish" |
| **Final result** | The production domain is approved by Firebase; `tsc` reports 0 errors; sign-in works on desktop and mobile Safari, with clear guidance inside in-app browsers |

> **The 30-second summary.** The *Sign in with Google* button on production returns `auth/unauthorized-domain` not because the code is wrong, but because the domain `pinnote.shday.app` was never added to the Firebase project's *Authorized domains*. Dig deeper, though, and that error is only the surface: underneath sits a popup strategy that cannot survive mobile Safari or in-app browsers, plus a non-existent ID-token function hiding behind a few "pre-existing" TypeScript errors. This article walks through all three layers — diagnosing with the API, fixing the server layer with a single PATCH, and rewriting the code layer so every environment has a working path.

**Table of contents**

1. [The phenomenon: the popup opens and slams shut](#1-the-phenomenon-the-popup-opens-and-slams-shut)
2. [The first trap: thinking it is a code bug](#2-the-first-trap-thinking-it-is-a-code-bug)
3. [A three-layer trust model for one sign-in](#3-a-three-layer-trust-model-for-one-sign-in)
4. [Diagnosing with server data, not with feelings](#4-diagnosing-with-server-data-not-with-feelings)
5. [Root cause: three problems, one symptom](#5-root-cause-three-problems-one-symptom)
6. [Fixing the Firebase layer: one PATCH and a lesson on wildcards](#6-fixing-the-firebase-layer-one-patch-and-a-lesson-on-wildcards)
7. [The tricky question: so what about the Google OAuth client?](#7-the-tricky-question-so-what-about-the-google-oauth-client)
8. [Fixing the code layer: choose the flow by environment, not by habit](#8-fixing-the-code-layer-choose-the-flow-by-environment-not-by-habit)
9. [End-to-end verification: evidence, not promises](#9-end-to-end-verification-evidence-not-promises)
10. [Classic misunderstandings about this error](#10-classic-misunderstandings-about-this-error)
11. [Runbook: next time you add a new `*.shday.app` subdomain, what do you do?](#11-runbook-next-time-you-add-a-new-shdayapp-subdomain-what-do-you-do)
12. [Five lessons to take away](#12-five-lessons-to-take-away)

---

## 1. The phenomenon: the popup opens and slams shut

PinNote is a PWA (and a Chrome Extension MV3) using Firebase Auth with the Google provider. The sign-in flow in code looks perfectly ordinary:

```typescript
// src/lib/googleAuth.ts — original version
const result = await signInWithPopup(auth, googleProvider);
const credential = GoogleAuthProvider.credentialFromResult(result);
```

Nothing looks suspicious. Yet on `https://pinnote.shday.app/auth`, when a user clicks **Sign in with Google**, the popup flashes once and slams shut, with a single error line:

```text
FirebaseError: Firebase: Error (auth/unauthorized-domain).
```

No account chooser. No friendly message. Just a stillborn popup — the worst possible experience for a sign-in button, because the user has no idea what they did wrong (in fact, they did nothing wrong).

## 2. The first trap: thinking it is a code bug

A developer's natural reaction is to open the repo and read. And the repo really does contain one very suspicious line:

```typescript
case 'auth/unauthorized-domain':
  return 'This preview domain is not authorized yet for Google Sign-In. ' +
         'Try from the primary app URL.';
```

Reading that far, your brain automatically concludes: *"Ah, the current domain is a preview domain that has not been authorized; the user needs to go back to the primary URL."* It sounds entirely reasonable — until you look at the actual URL: `pinnote.shday.app` **is** the primary app URL. It is the custom domain the GitHub Pages workflow deploys to every day (`CUSTOM_DOMAIN=pinnote.shday.app`, `CNAME pinnote → duykhang68.github.io`).

So there is an undeniable contradiction:

```text
App message : "You are on a preview domain, go back to the primary URL"
Reality     : You ARE on the primary URL
```

When the code's message contradicts reality, don't fix the message. Ask a different question: **who actually makes this rejection decision, and based on what data?**

## 3. A three-layer trust model for one sign-in

To answer that question, you need to understand how many "trust" layers a single Firebase Google Sign-In actually passes through — and whom each layer trusts.

First, a foundational fact that is commonly misunderstood: **a Firebase API key is not a secret.** It sits right inside the public JS bundle on production. Anyone can copy your API key and call the Identity Toolkit API. So what stops someone else from using your API key from a strange domain, with *their* account, on *your* project?

The answer is **Authorized domains**. This is a server-side allowlist: Firebase only completes auth flows (popup, redirect, email link…) when the request originates from a registered host. The API key is the identity; the authorized domain is the real protection mechanism.

The full picture of one successful sign-in (and where the three layers sit):

```mermaid
flowchart LR
    subgraph L1["Layer 1 — App code<br/>in your repo"]
        A["signInWithPopup()<br/>on pinnote.shday.app"]
        B["App-level origin guard<br/>appOriginPolicy.ts"]
        A --> B
    end
    subgraph L2["Layer 2 — Firebase Auth<br/>server-side, not in the repo"]
        C["Authorized domains<br/>the project's allowlist"]
        D["Auth handler<br/>authDomain/__/auth/handler"]
        C --> D
    end
    subgraph L3["Layer 3 — Google OAuth 2.0<br/>classic Web client"]
        E["Web OAuth client<br/>850919217905-…apps.googleusercontent.com"]
        F["redirect_uri allowlist"]
        E --> F
    end
    B -->|"origin: pinnote.shday.app"| C
    D -->|"redirect_uri: authDomain/handler"| E
    F -->|"302 → account chooser"| D
    D -->|"ID token + user credential"| A
```

| Layer | Configured where | Fixable by commit? | Symptom when missing |
|---|---|---|---|
| **1. App code** | Repo (`googleAuth.ts`, `appOriginPolicy.ts`) | ✅ Yes | Bad UX: blocked popups, cryptic errors, mobile failures |
| **2. Firebase Authorized domains** | Firebase Console / Identity Platform Admin API | ❌ No | `auth/unauthorized-domain` |
| **3. Google OAuth Web client** | Google Cloud Console (Credentials) | ❌ No — and mostly no public API | `redirect_uri_mismatch`, `origin_mismatch` |

These three layers are independent in a confusing way: you can have perfect layer-1 code and still be rejected by layer 2; and layer 3 may have been complete for ages without you ever knowing, because you never checked.

> **The principle running through this article:** before fixing anything, determine which layer the error belongs to. Fixing code for a layer-2 error is wasted work — no matter how beautiful the fix, the server still rejects it the same way.

## 4. Diagnosing with server data, not with feelings

Firebase provides a public endpoint to read a project's configuration using the very API key in `firebase-applet-config.json`:

```bash
curl 'https://identitytoolkit.googleapis.com/v1/projects?key=AIzaSyBsExPtRLIAriGW5e9DKMpdYWxO8Cek1IM'
```

Here is the result **before** the fix:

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

Read this list carefully and the story becomes clear:

- The first two domains are Firebase defaults granted to every project (`firebaseapp.com` is the `authDomain`; `web.app` is the hosting mirror).
- The three `ais-*` domains are AI Studio preview builds — useful in development, worthless in production.
- **`pinnote.shday.app` is not on the list.** It was never added.

In other words, Firebase is protecting your project so well that it rejects your own application — because the application was never introduced to it.

Cross-check one more thing for certainty: is the production site actually alive?

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://pinnote.shday.app/
# → 200
```

The site is alive, the code runs, Firebase refuses. The only practical conclusion: **the error sits in layer 2**, and only layer 2 can fix it.

## 5. Root cause: three problems, one symptom

If the story stopped there, the lesson would be short: "add the domain to Firebase and done." But investigating further shows that the "cannot sign in" experience is actually three independent problems stacked on top of each other:

```mermaid
xychart-beta
    title "Contribution to the 'cannot sign in on production' symptom"
    x-axis ["Layer 2: missing authorized domain", "Layer 1: weak popup strategy on mobile", "Layer 1: non-existent ID token function"]
    y-axis "Severity" 0 --> 10
    bar [10, 7, 4]
```

### 5.1. Problem 1 (layer 2): the production domain was never registered

As proven in section 4. This blocks 100% of users, on 100% of browsers. No client-side workaround can substitute for it.

### 5.2. Problem 2 (layer 1): one popup strategy for every environment

Even with a valid domain, `signInWithPopup` still fails in very common environments:

- **Mobile Safari and iOS Chrome** usually block popup windows — the popup flow is fundamentally unsuited to mobile devices, which is why Firebase's documentation recommends the redirect flow on mobile.
- **In-app browsers** (webviews embedded in Facebook, Instagram, Line, Zalo, WeChat, TikTok…): popups are blocked, and even redirects cannot complete because webview cookies are partitioned per site — auth state does not survive the redirect round-trip.

The old code had exactly one path: popup → error → one generic message. An iPhone user opening a link from Facebook hits this error no matter how valid the domain is.

### 5.3. Problem 3 (layer 1): a non-existent function, "insured" by a few old TS errors

In `guideDownloadClient.ts` there are two call sites:

```typescript
const idToken = await getGoogleAuthIdToken(); // ❌ this function does not exist in the codebase
```

While the real function exported by `googleAuth.ts` is named `getFirebaseIdToken`. The consequence is that `tsc --noEmit` reports exactly 2 errors, persisting through many rounds of development because everyone got used to "the project always has a few TS errors." But look at its position: right on the path of the Firebase ID token — the thing used to call guide downloads, sync notes, and the Paid API. A "pre-existing" error sitting *on the critical path* is no longer a side issue.

> **Lesson:** a codebase that accepts a type-error baseline is a codebase losing the ability to detect new type errors. The baseline must be **0**, and stay at 0.

## 6. Fixing the Firebase layer: one PATCH and a lesson on wildcards

Adding a domain does not have to mean clicking around in the Console. After signing in with `firebase login` (the device-code flow: open a URL, approve with the project owner's account `tamsudev.com@gmail.com`, paste the authorization code back into the CLI), the firebase-tools access token carries the `firebase` and `cloud-platform` scopes — more than enough to call Identity Platform Admin API v2.

The principle when PATCHing: **read the current list, keep every existing entry, add only the new one.** Never rewrite the list from memory — the reason will be clear below.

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

Verify again with the same public endpoint used during diagnosis:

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

### The wildcard lesson

PinNote's app-level guard deliberately allows **every** `*.shday.app` subdomain over https (for example `pinnote.shday.app`, `staging.shday.app`) — a deliberate choice so the team never has to edit code when adding a subdomain. But on the Firebase side, *Authorized domains* **does not support wildcards**: each host must be listed by name.

The practical consequence: adding a new subdomain to the ecosystem needs no code change, but you **must** add that exact host to the Firebase allowlist before Google Sign-In runs on it. Code and server config are two different lists serving two different purposes — one list for smooth UX, one list for security. Confusing the two lists is exactly the origin of the original bug.

## 7. The tricky question: so what about the Google OAuth client?

This is where many people (including the author of this article at first) go around in circles. The classic Firebase/Google checklist usually lists both jobs:

1. Add the domain to Firebase **Authorized domains**.
2. Add the domain to the Google Cloud OAuth Web client (**Authorized JavaScript origins** + **Authorized redirect URIs**).

When you actually start job (2), a series of practical questions appears:

- Does the classic OAuth web client have a public API to manage it? **No.** The command `gcloud iam oauth-clients` sounds very similar but manages a completely different resource (Workforce/IAM OAuth clients — whose list in this project is empty). The classic client can only be edited through the Cloud Console.
- So if the API is unreachable, does the flow break?

Instead of guessing, verify with a curl to Google's authorization endpoint, using the exact `client_id` from the config and the exact `redirect_uri` the Firebase handler uses:

```bash
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' \
  'https://accounts.google.com/o/oauth2/v2/auth' \
  --data-urlencode 'client_id=850919217905-234hmkon9eou7fms63utmcedgdkvrb8i.apps.googleusercontent.com' \
  --data-urlencode 'response_type=code' \
  --data-urlencode 'redirect_uri=https://gen-lang-client-0006151437.firebaseapp.com/__/auth/handler' \
  --data-urlencode 'scope=openid email profile'
# → 302 https://accounts.google.com/v3/signin/identifier?...   (account chooser)
# → NOT a redirect_uri_mismatch
```

Result: `302` to the account chooser screen. That means `https://gen-lang-client-0006151437.firebaseapp.com/__/auth/handler` was **already present** in the Web client's allowlist — Firebase added it automatically when the Google provider was enabled.

The underlying reason: Firebase Auth does **not** run OAuth directly from your app's origin. The popup/redirect opens the handler on `authDomain`; that handler is what talks to Google with the `client_id`. So the "origin Firebase checks" is your app's domain in *Authorized domains* (layer 2), not the Web client's JS origin (layer 3).

> **Make the distinction clear:** layer-3 JavaScript origins matter if you use Google Identity Services directly (`google.accounts.id.initialize`) from your own origin. With Firebase popup/redirect through the handler, it is a "complete the checklist" addition, not a blocking condition. Adding `https://pinnote.shday.app` to JS origins in the Cloud Console is still worth doing when you get the chance — but don't let it delay fixing layer 2, the thing actually blocking users.

> **Lesson:** when a checklist tells you to do two things, verify which one actually blocks the flow. A 10-second experimental curl beats an hour of guessing from documentation.

## 8. Fixing the code layer: choose the flow by environment, not by habit

With layer 2 cleared, the rest is making layer 1 decent on every real environment. The new strategy faces one truth head-on: **there is no single sign-in flow that is right for every browser.**

### 8.1. Environment → flow matrix

| Environment | Popup | Redirect | Decision |
|---|:---:|:---:|---|
| Desktop Chrome/Edge/Firefox/Safari | ✅ | ✅ | Popup (no page navigation, best UX) |
| Mobile Safari, iOS Chrome (CriOS) | ❌ usually blocked | ✅ | Redirect from the start |
| iPadOS (desktop UA + touch) | ❌ usually blocked | ✅ | Redirect (detected via `maxTouchPoints`) |
| In-app browser: Facebook, Instagram, Line, Zalo, WeChat, Android WebView | ❌ blocked | ❌ cookies partitioned | Stop early, guide the user to Safari/Chrome |
| Chrome Extension popup (`chrome-extension://`) | ✅ keep the old flow | — | No change |

### 8.2. Decision diagram

```mermaid
flowchart TD
    S["Click Sign in with Google"] --> G{"Host on the app allowlist?<br/>configured host · localhost ·<br/>https *.shday.app"}
    G -->|"No"| E1["auth/unauthorized-domain<br/>with guidance back to<br/>https://pinnote.shday.app"]
    G -->|"Yes"| IA{"In-app browser?<br/>FB / IG / Line / Zalo / WebView"}
    IA -->|"Yes"| E2["auth/in-app-browser<br/>Guide to open in<br/>Safari / Chrome"]
    IA -->|"No"| MS{"Mobile Safari<br/>or iOS?"}
    MS -->|"Yes"| R["signInWithRedirect<br/>getRedirectResult on return"]
    MS -->|"No"| P["signInWithPopup"]
    P -->|"auth/popup-blocked<br/>or popup unsupported"| R
    P -->|"After sign-in"| OK["Profile + ID token<br/>synced to the Extension"]
    R --> OK
```

### 8.3. Detecting the environment by user-agent — with verification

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
  // iPadOS 13+ masquerades as a Mac desktop — distinguish by multi-touch
  const isIpadOsDesktopUa =
    /macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1;
  return (isIosDevice || isIpadOsDesktopUa) && /applewebkit|safari|crios|fxios/i.test(userAgent);
}
```

The noteworthy case is iPadOS: since version 13, Safari on iPad sends a user-agent identical to a Mac. The only reliable way to tell them apart is `navigator.maxTouchPoints > 1` — a small detail, but without it every iPad falls into the popup branch, which is frequently blocked.

### 8.4. Popup-blocked is no longer the end of the road

Previously, `auth/popup-blocked` ended with an error message. Now it is a strategy-switching signal:

```typescript
try {
  result = await signInWithPopup(auth, googleProvider);
} catch (error) {
  const code = /* … extract error.code … */;
  if (code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment') {
    return await startRedirectSignIn(); // automatic fallback; the user need not handle it
  }
  throw error;
}
```

And the redirect flow's result is "caught" at the subscription layer instead of the button layer — because after a redirect, the page reloads from scratch and the button no longer exists to receive the result:

```typescript
function consumeRedirectResult(onProfileChange) {
  if (redirectResultHandled) return;      // handle exactly once / once per page load
  redirectResultHandled = true;
  getRedirectResult(auth).then((result) => {
    if (!result) return;
    cachedAccessToken = GoogleAuthProvider.credentialFromResult(result)?.accessToken ?? null;
    const profile = extractGoogleProfile(result.user);
    syncExtensionPublicProfile(profile);  // sync to chrome.storage.local
    onProfileChange(profile);
  }).catch(() => { /* no pending redirect — pass quietly */ });
}
```

The caller (`handleGoogleSignIn`) was also updated to understand the new result shape: when `redirectInitiated` is `true`, it only shows a "Redirecting to Google…" toast and yields the stage to browser navigation; the profile will be filled in by the subscription above when the user returns.

### 8.5. In-app browser: better to stop early than fail quietly

This is the most important design decision of the whole fix. Inside a Facebook/Instagram/Zalo webview, neither popup nor redirect can complete because cookies are partitioned and storage is locked. Trying anyway ("just to see") only creates a confusing broken experience. Instead, the app detects this environment *before* touching Firebase, throws the dedicated error code `auth/in-app-browser`, and shows specific guidance:

> *"This in-app browser blocks Google Sign-In. Open this page in Safari or Chrome (⋯ menu → "Open in browser") and sign in there — your notes remain available as a guest here."*

Note the final detail: remind the user they can still use guest mode. A good error message states three things clearly — what happened, why, and what to do next (with an escape hatch).

### 8.6. Error mapping: from one generic sentence to a map

`mapGoogleAuthError` was extended so each Firebase error code gets an actionable message, instead of collapsing into one default sentence:

| Error code | New message (abridged) |
|---|---|
| `auth/popup-blocked` | Tried the redirect fallback; if still broken: allow popups or open in Safari/Chrome |
| `auth/in-app-browser` | Open the page in Safari/Chrome via the ⋯ menu; guest mode still works |
| `auth/web-storage-unsupported` | Allow cookies/site data for `pinnote.shday.app` (private mode) |
| `auth/user-disabled` | The account has been disabled for PinNote; contact an admin or switch accounts |
| `auth/unauthorized-domain` | Name the exact host missing from Firebase Authorized domains, with the primary URL |

### 8.7. Keeping CLS = 0

None of the changes above add or resize any DOM element: every message goes through the existing toast and auth-error region. Environment detection is a pure function over `navigator.userAgent`; the redirect result is consumed in the existing subscription. Layout shift: **0**.

### 8.8. Cleaning up the TS "monster"

Two call sites in `guideDownloadClient.ts` were fixed to call the real function:

```typescript
// before
const idToken = await getGoogleAuthIdToken();        // does not exist → TS2304
// after
const idToken = await getFirebaseIdToken();          // the real function from googleAuth.ts
```

Plus an export alias (`export const getGoogleAuthIdToken = getFirebaseIdToken`) so the old name, if it appears anywhere else, cannot break typechecking again:

```text
$ npx tsc --noEmit
# (no output — 0 errors)
```

## 9. End-to-end verification: evidence, not promises

| Verification item | How it was verified | Result |
|---|---|---|
| Firebase approves the domain | GET public project config before/after | `pinnote.shday.app` is in `authorizedDomains` ✅ |
| OAuth redirect is valid | curl `oauth2/v2/auth` with the handler's `redirect_uri` | `302` account chooser, no `redirect_uri_mismatch` ✅ |
| TypeScript is clean | `npx tsc --noEmit` | **0 errors** (before: 2) ✅ |
| Production build | `npm run build` | Pass ✅ |
| In-app browser detection | Tested 4 real UAs (FB iOS, WeChat Android, Instagram, Android WebView) | Detected 4/4 correctly ✅ |
| Mobile Safari detection | Tested iPhone Safari, CriOS, iPadOS-touch UAs | Correct; desktop Safari/Chrome not misclassified ✅ |
| Error message mapping | Called `mapGoogleAuthError` with each code | Correct actionable content ✅ |
| Server starts with new code | Ran `tsx server.ts`, called `/api/v1/health`, tried OPTIONS preflight | Clean `200` / `204` ✅ |
| Production site is alive | `curl https://pinnote.shday.app/` | `200` ✅ |

One step only a human can do: open `https://pinnote.shday.app/auth` in a real browser, click **Sign in with Google**, and watch the account chooser appear instead of the popup slamming shut. Every automated check above points at that moment.

Sequence diagram of one successful sign-in after the fix:

```mermaid
sequenceDiagram
    actor U as User
    participant P as pinnote.shday.app (PWA)
    participant F as Firebase Auth
    participant G as Google OAuth
    participant X as Chrome Extension

    rect rgb(232, 240, 254)
    Note over U,P: Layer 1 — the app picks the flow by environment
    U->>P: Click "Sign in with Google"
    P->>P: Host ∈ allowlist? In-app? Mobile Safari?
    end
    rect rgb(254, 247, 224)
    Note over P,F: Layer 2 — Firebase checks authorized domains
    P->>F: signInWithPopup / Redirect<br/>(origin: pinnote.shday.app)
    F->>F: pinnote.shday.app ∈ Authorized domains ✓
    end
    rect rgb(234, 247, 238)
    Note over F,G: Layer 3 — Google checks redirect_uri
    F->>G: redirect_uri = authDomain/__/auth/handler
    G-->>U: Account chooser
    U->>G: Pick account & consent
    G->>F: Authorization code
    end
    F->>P: User credential + ID token
    P->>X: chrome.storage.local ← public profile (contains no token)
    P-->>U: Signed in, PWA ↔ Extension synced
```

## 10. Classic misunderstandings about this error

| Misunderstanding | Reality |
|---|---|
| "`auth/unauthorized-domain` is a code bug; fix it in the repo and done" | This is Firebase's server-side decision about *Authorized domains*. Code can only detect it early and communicate better. |
| "Adding `pinnote.shday.app` to Google OAuth JS origins is mandatory" | With Firebase popup/redirect, the handler runs on `authDomain` — what blocks you is Firebase Authorized domains. JS origins are only needed when using Google Identity Services directly. |
| "Wildcards like `*.shday.app` work in Firebase" | No. Firebase Authorized domains only accepts concrete hosts. Wildcards are a concept of the app-level guard in code. |
| "If the popup is blocked, the user just allows popups and done" | On mobile Safari and in-app browsers, popups are impossible in principle. You need the redirect flow, or guidance to switch to a system browser. |
| "A few old TS errors are fine, later" | An error on the ID-token path is a disguised auth error. The typecheck baseline must be 0 and stay at 0. |
| "The API key in the bundle is exposed, so it's unsafe" | Firebase API keys are designed to be public. The real protective fence is Authorized domains + the server-side OAuth client list. |

## 11. Runbook: next time you add a new `*.shday.app` subdomain, what do you do?

Thanks to the app-level guard accepting every `https://<label>.shday.app`, adding a new subdomain **needs no code change**. But for Google Sign-In to work on that host, exactly two server-side steps are required:

```mermaid
flowchart TD
    A["New subdomain exists<br/>e.g. docs.shday.app"] --> B["App guard lets it through<br/>(no code deploy needed)"]
    B --> C["PATCH Identity Platform<br/>config?updateMask=authorizedDomains<br/>add the exact host: docs.shday.app"]
    C --> D["GET public project config<br/>confirm the host appears"]
    D --> E["Open https://docs.shday.app/auth<br/>click Sign in with Google<br/>confirm the account chooser appears"]
    E --> F{"Done"}
```

Reusable commands — copy the template, swap each host:

```bash
# 1) Read the current state (never rewrite the list from memory)
curl 'https://identitytoolkit.googleapis.com/v1/projects?key=<API_KEY>'

# 2) PATCH to add the host (access token from firebase-tools login, cloud-platform scope)
#    PATCH https://identitytoolkit.googleapis.com/admin/v2/projects/<PROJECT>/config?updateMask=authorizedDomains
#    Body: { "authorizedDomains": [...the old list..., "<new-host>"] }

# 3) Read it back to confirm (this step is never skipped)
curl 'https://identitytoolkit.googleapis.com/v1/projects?key=<API_KEY>'
```

> **The runbook's golden rule:** the "read → keep → add → read back" policy applies to every allowlist. Most serious configuration incidents come from rewriting a list from memory and accidentally deleting an old entry.

## 12. Five lessons to take away

1. **Locate the error's layer before fixing.** The code/Firebase/Google OAuth layers are independent; fixing the wrong layer is wasted work however beautiful the code.
2. **Read server data before reading your own code.** One GET to the public config endpoint answers more decisively than hours of reasoning from error messages.
3. **Cheap experiments beat speculation.** One curl testing the `redirect_uri` answered "is the OAuth client complete?" more precisely than any checklist documentation.
4. **Design for the worst environment, not the nicest.** Mobile Safari blocks popups, in-app browsers break cookies — the sign-in flow needs a redirect fallback and a clear system-switch message, not one generic notice.
5. **Keep the baseline at 0.** TypeScript errors are never "for later": today one sits in the guide-download ID-token function, tomorrow it can sit right in the middle of the sign-in flow.

---

### Appendix: the commands used in this article

```bash
# Firebase Authorized domains status (read-only, no token needed)
curl 'https://identitytoolkit.googleapis.com/v1/projects?key=<API_KEY>'

# Check whether the OAuth client's redirect_uri is valid
curl -o /dev/null -w '%{http_code}\n' \
  'https://accounts.google.com/o/oauth2/v2/auth?client_id=<CLIENT_ID>&response_type=code&redirect_uri=<ENCODED_HANDLER_URI>&scope=openid%20email'

# CLI sign-in (device-code flow: open URL, approve, paste code back)
firebase login
firebase login <authorizationCode>

# Verify types & build
npx tsc --noEmit
npm run build
```

### References

- Firebase — the `auth/unauthorized-domain` error and adding an authorized domain: <https://firebase.google.com/docs/auth/web/google-signin>
- Firebase — adding a custom domain to Authorized domains: <https://firebase.google.com/docs/auth/web/custom-domain>
- Identity Platform Admin API (config update): <https://cloud.google.com/identity-platform/docs/reference/admin/rest/v2/projects/updateConfig>
- Firebase — popup/redirect flows and mobile recommendations: <https://firebase.google.com/docs/auth/web/authenticating>
