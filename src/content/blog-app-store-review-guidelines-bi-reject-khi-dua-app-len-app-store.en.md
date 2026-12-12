# App Store Review Guidelines Explained: Sensitive Points That Get Apps Rejected on the App Store

If you are moving a web app or PWA to iOS, getting **rejected on the App Store** usually has little to do with whether the app opens. It is about whether the app lives up to the spirit of the **App Store Review Guidelines**: a web wrapper with no native experience (Guideline 4.2), a sign-in flow that breaks the rules (Guideline 4.8), or digital benefits sold through a channel other than Apple In-App Purchase (Guideline 3.1.1). This guide goes straight at those sensitive points — and shows how to prepare your architecture early so you never have to rebuild it later.

> **Quick summary for busy developers**
>
> - **Guideline 4.2:** a PWA/web wrapper must offer value beyond a repackaged website — features, content, and UI that feel like a real app.
> - **Early stage:** ship a local guest mode first; do not force sign-in if the app does not yet need accounts.
> - **Guideline 4.8:** on iOS, Google Sign-In for the primary account must be paired with an equivalent Sign in with Apple option.
> - **Guideline 3.1.1:** digital benefits unlocked inside the iOS app must use Apple In-App Purchase (StoreKit), not a redirect to web/Polar checkout.
> - **Durable approach:** build thin `AuthService` and `PurchaseService` adapters outside your core logic, so Sign in with Apple and StoreKit can be plugged in later without touching the original UI.

## What the App Store Review Guidelines are, and what reviewers actually look at

The App Store Review Guidelines are Apple's rules for approving apps before release. Many developers misunderstand them as a crash test. In reality, reviewers use the app like a real person: they tap every button, walk every main screen, try sign-in (with the demo account you provide), try purchasing if in-app purchases exist, and compare your metadata against the real experience.

That means a button that does nothing, an empty screen you meant to fill later, or a leftover web menu can all become rejection reasons — not because reviewers are picky, but because the app is not "complete" in the sense of Guideline 2.1 and 4.2. The best defense is to review your own app like a reviewer before you press Submit.

## Guideline 4.2 — the biggest trap when moving a PWA to iOS: a wrapper without a native experience

Guideline 4.2 (Minimum Functionality) states that your app should include features, content, and UI that elevate it beyond a repackaged website. If your app is not particularly useful, unique, or “app-like,” it does not belong on the App Store. The sensitive points web/PWA teams hit most often:

### Signs reviewers will see a web wrapper

- The whole experience is a WebView loading a website, including navigation, the Back button, and system dialogs.
- The app opens as slowly as a browser, scrolls jankily, and basic gestures (save, share, go back) have no native feel.
- It uses none of the platform capabilities: local storage/offline, notifications, the share sheet, haptics, system Dark Mode, or familiar iOS navigation patterns.
- The app is primarily a marketing page, a link collection, or aggregated content with no standalone function.

### Empty or leftover UI, and residue from the parent web app

These are everyday mistakes — and extremely easy for reviewers to catch:

- **Empty or excess UI:** tabs and menus that lead nowhere, blank screens with no next-step guidance, or blocks copied verbatim from the web that look lost on an iPhone.
- **Leftovers from the parent web app that no longer exist on iOS:** “Open in browser” buttons, website footer menus, links to web checkout for digital benefits, banners promoting web-only features, or copy like “sign in at shday.app to continue.”
- **Dead buttons and placeholders:** controls that do nothing, untouched sample text, missing cover art, or features advertised in the description that cannot be found in the app.

A practical test: ask one question of every screen — *“If this were the first app a user opened, could it explain what it does on its own, without depending on the website?”* If the answer is no, it is not time to submit.

### Adding minimum native value without rewriting everything

You do not need to turn your PWA into a fully native app. You need enough upgrades for a reviewer to feel “this is an app”:

- iOS-standard navigation and interaction: familiar tab bars/sheets, smooth transitions, and clear loading and empty states with guidance.
- Local storage so the app works partially offline, launches fast, and never loses data on a flaky connection.
- System surfaces where they belong: sharing, local notifications, light haptics on key actions.
- Removal of all web residue: footer menus, unnecessary browser links, and shortcuts to web payment pages for in-app digital benefits.

## Guideline 4.8 — sign-in: guest mode first, Sign in with Apple when third-party SSO exists

Apple has two distinct sign-in expectations, and both shape your early architecture decisions.

### Prefer a local guest mode in the early stage

Following the spirit of Guideline 5.1.1(v): if your app has no account-dependent core features, let people use it without logging in. For a first iOS build of a web/PWA product, this is a very pragmatic strategy:

- Users open the app and use it immediately; progress and light data stay stored locally on the device.
- Reviewers get in right away too, with no demo-account gymnastics — removing one common reason for back-and-forth during review.
- Only add accounts later, when there is a clear reason (multi-device sync, long-term saved progress…).

Do not carry a web “Google sign-in” straight into iOS just because the web has it. Every sign-in method you add on iOS drags in the obligations below.

A related technical headache many web teams hit in production is documented in our post on [Google Sign-In rejecting its own production domain](https://shday.app/blog/google-sign-in-unauthorized-domain-production) — when sign-in moves to a new platform, verify domain/redirect configuration instead of assuming “the old code worked, so it will be fine.”

### If you use Google SSO on iOS, Sign in with Apple is mandatory alongside it

Guideline 4.8 (Login Services) requires that apps using a third-party or social login service — such as Google Sign-In or Facebook Login — to set up or authenticate the user's primary account must also offer another equivalent login option that limits data collection, lets users keep their email private, and does not collect app interactions for advertising without consent. **Sign in with Apple** meets those criteria directly.

In short, for developers:

- A **Google Sign-In** button for the primary account on iOS ⇒ a **Sign in with Apple** button of equal prominence — not shrunk, hidden, or buried.
- Using only your own company account system (no third party) falls outside this specific requirement as written — but read Apple's stated exceptions carefully before concluding.
- Do not turn sign-in into a gate to the app when core features do not depend on an account; reviewers are rightly sensitive to unjustified login walls.

### If accounts exist, account deletion must exist in-app

One companion obligation: if your app supports account creation, Guideline 5.1.1(v) requires users to initiate account deletion **within the app**. A help webpage, a support email, or an external form is generally not enough. Design an easy-to-find deletion flow — with clear confirmation and handling of associated data — from the start, instead of patching it after a rejection.

## Guideline 3.1.1 — payments: Apple In-App Purchase for digital benefits, Polar for the web

This is the sensitive point that hurts web teams most when bringing an app to the App Store, because the web monetization model is completely different from the iOS one.

The principle of Guideline 3.1.1 (In-App Purchase): if you want to unlock features or functionality within your app — subscriptions, in-game currency, game levels, premium content, or unlocking the full version — you must use in-app purchase. Apps may not use their own unlocking mechanisms such as license keys, QR codes, or cryptocurrency wallets for those benefits.

### Choosing between Polar and Apple IAP by context

| Context | Appropriate payment channel | Practical note |
|---|---|---|
| Purchase on the website (web/PWA in a browser) | Polar / web checkout | Polar's home turf: sell plans, grant benefits via server webhooks. |
| Digital benefits unlocked inside the iOS app | Apple In-App Purchase (StoreKit) | Subscriptions, premium content, and in-app feature unlocks belong here by default. |
| Physical goods or real-world services | Non-IAP payment may be allowed | Real food delivery, in-person services — not digital benefits consumed in-app. |

In other words, Polar and Apple IAP are not interchangeable “pick whichever you like” options: they serve different surfaces. Digital benefits opened in iOS go through StoreKit; benefits bought on the web keep using Polar. Your job is to map both worlds onto one *entitlement* concept, rather than letting purchase logic leak across the UI.

For the web side of that split, see our step-by-step on [registering for Polar.sh from Vietnam](https://shday.app/blog/dang-ky-polar-sh-o-viet-nam) to keep the web flow intact while carving out the iOS flow.

### What to avoid on the iOS build

- “Buy on the web” buttons, QR codes, or links that redirect to a Polar checkout page to unlock digital benefits in-app.
- In-app copy that encourages users to bypass in-app purchase (for example, emphasizing “cheaper elsewhere”) on storefronts where Apple prohibits such calls to action.
- Manual license keys or digital gift codes to unlock content that must be bought via IAP, instead of Apple's own credit/gifting mechanisms.

One important nuance against over-simplifying: Guideline 3.1.1(a) sets region-specific rules for external purchase link entitlements, and the United States storefront is treated differently from other storefronts. Because these rules vary by region and change over time, check the current [Apple Developer guidelines](https://developer.apple.com/app-store/review/guidelines/) at submission time — and default to designing the iOS build around StoreKit for digital benefits, the safest and most durable choice in most cases.

Also remember the obligations that come with IAP: a restore mechanism for subscriptions and restorable items, clear pricing and subscription period disclosure, and a sandbox flow reviewers can complete.

## Prepare early: thin adapters so Sign in with Apple and StoreKit/IAP slot in cleanly

The way web/PWA teams avoid chaos on iOS is to keep sign-in and payment logic out of the UI and core features. Build two thin adapters from day one instead:

```typescript
interface AuthService {
  signInAsGuest(): Promise<GuestSession>;
  signInWithApple(): Promise<AccountSession>;   // iOS build
  signInWithGoogle(): Promise<AccountSession>;  // web/Android build
  deleteAccount(): Promise<void>;
}

interface PurchaseService {
  getEntitlement(): Promise<Entitlement>;       // current benefits, provider hidden
  purchase(planId: string): Promise<void>;
  restorePurchases(): Promise<void>;
}
```

The core idea:

- **Core logic only asks “what is the current entitlement?”** — it does not know whether it came from Polar, StoreKit, or guest mode. The app UI stays put; only the adapter underneath changes.
- **Web uses Polar + Google**, **iOS uses StoreKit + Sign in with Apple** (when needed), both returning one shared `Entitlement` such as `isPro`, `expiresAt`, and `source`.
- **Guest mode is the default adapter** in the early stage: no account, no in-app purchase, local data — just enough to pass the first review smoothly.
- When real StoreKit arrives, add server-side transaction verification (App Store Server API/receipts) and an SKU ↔ entitlement mapping table, instead of trusting client callbacks outright.

That makes migration a clean three-step path: (1) web/PWA runs guest + Polar as today; (2) ship the iOS package with a guest adapter and minimum native UI; (3) enable Sign in with Apple and StoreKit once accounts and in-app monetization are real — without revisiting the original screens.

## Pre-submit checklist: review yourself like a reviewer

Before pressing Submit, walk this table on a real device (do not trust the simulator alone):

| Area | Self-check question | Risk sign |
|---|---|---|
| Guideline 4.2 — wrapper | Turn off networking; do launching, scrolling, and core actions feel like a native app? | Just a WebView of the website, no standalone value |
| Empty/excess UI | Does every tab, menu, and button go somewhere useful? | Dead buttons, blank screens without guidance, web-copied blocks |
| Web residue | Any browser links, web footers, or shortcuts to web checkout for digital benefits? | “Sign in / buy on the website to continue” copy in the iOS build |
| Sign-in (4.8) | Can users reach core features without an account? If Google exists, is Sign in with Apple equally prominent? | Unjustified login wall; Google only; Apple button hidden |
| Account deletion (5.1.1(v)) | If accounts can be created, can they be deleted in-app? | Support email or external link only |
| Payments (3.1.1) | Are iOS digital benefits bought via StoreKit, restorable, with clear price/period? | Polar/QR/web-link buttons for digital benefits in-app |
| Metadata (2.1–2.3) | Do description and screenshots match the real app? Demo account and review notes complete? | Advertising unfinished features; no demo account; backend off during review |

## Once rejected: read Apple's letter and respond the right way

One rejection is not a disaster; responding badly is what stretches the loop. Work in this order:

1. **Read the cited guideline number** and identify the root cause (a 4.2 rejection usually means “not enough native value,” not “change a button color”).
2. **Fix it properly in the app** — do not argue subjective impressions with the reviewer.
3. **Write concrete resubmission notes:** what was added or fixed, where to find it in the app, demo account and IAP sandbox details if relevant.
4. **Re-run the full checklist above** before resubmitting, because reviewers may spot additional issues in the next pass.

## Frequently asked questions about bringing an app to the App Store

### Is packaging a PWA for iOS banned outright?

No. What gets rejected is a package without standalone app value — Guideline 4.2. A PWA upgraded with native navigation, local/offline storage, appropriate system surfaces, and web residue removed can pass, as long as the overall experience stands on its own as an app.

### If the app is guest-only, is Sign in with Apple required?

If there is no third-party sign-in for the primary account — and users need no account to use the app — the pairing requirement in Guideline 4.8 does not arise. It appears when you add Google Sign-In as the primary account method on iOS.

### Does a Google Sign-In button on iOS require adding Sign in with Apple?

Under Guideline 4.8, in principle yes: using a third-party service to set up or authenticate the primary account requires an equivalent alternative, and Sign in with Apple satisfies those criteria. Present both options with equal prominence.

### Can Polar sell benefits for the iOS build?

Digital benefits unlocked inside the iOS app must use Apple In-App Purchase under Guideline 3.1.1. Polar remains a strong choice for the web/out-of-app surface; the iOS side should use StoreKit mapped to the same server-side entitlement truth. Note the region-specific carve-outs in Guideline 3.1.1(a) — check the current text before relying on any shortcut.

### With no account system yet, is a delete-account button required?

No — the in-app deletion obligation (Guideline 5.1.1(v)) arises when the app supports account creation. A local-only guest mode does not need that flow yet; but design the adapter so account deletion ships together with accounts when they arrive.

## Conclusion

Bringing a web/PWA product to the App Store is rarely hard because of packaging technology. The hard part is convincing a reviewer that this is a real app — with rule-abiding sign-in and rule-abiding monetization. Three habits put you well ahead of the typical submission: treat Guideline 4.2 as an experience problem, not paperwork; start with guest mode and add accounts/payments only for clear reasons; and build `AuthService`/`PurchaseService` adapters early so Sign in with Apple and StoreKit plug in without breaking what already works. Do those three things before submitting, and the App Store review loop gets much lighter.

*Running a web app or PWA and selling to international users? Start with the web payment flow in [Registering for Polar.sh from Vietnam](https://shday.app/blog/dang-ky-polar-sh-o-viet-nam), then use the adapter architecture above to expand to iOS when you are ready.*
