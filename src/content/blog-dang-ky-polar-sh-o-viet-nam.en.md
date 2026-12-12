# Registering for Polar.sh from Vietnam: A Step-by-Step Guide to Selling to International Customers

If you run a digital product and want to charge international customers by card, Polar.sh is one of the most practical options for sellers in Vietnam. The core reason: **Vietnam is on Polar's supported payout country list** via Stripe Connect Express, and Polar acts as your *Merchant of Record* — it collects payment in its own name and handles sales tax (VAT/GST/US sales tax) in every country you sell to, instead of you dealing with it market by market.

This article walks through every step from creating your account to having products ready to take money, with ASCII screen illustrations you can follow along against. The final section is the checklist for wiring Polar into PinNote so you can redo it later.

## Prerequisites: read these three lines first

1. **You do not need a Stripe Payments account.** Polar uses Stripe Connect Express *only to pay you out* — customers pay Polar (US), not your Stripe account. Stripe Payments being invite-only in some countries does not block this path.
2. **A payout account must exist before you can take money.** Polar will not collect customer money it cannot pay out to you. This is a required item in the organization review checklist.
3. **The bank account must be in the same country as the payout account and in local currency.** For an individual account in Vietnam: a Vietnamese bank, a VND account. Multi-currency accounts like Wise/Payoneer are usually rejected when Stripe onboarding does not accept them — a domestic bank account is the safe choice.

## Step 1 — Create a Polar account and Organization

1. Open [polar.sh](https://polar.sh) and click **Sign up / Get started** (GitHub, Google, or email).
2. Create your first **Organization** — pick a short name/slug, e.g. `pinnote`. The Organization is your "store" holding products, orders, and balance.
3. Confirm your email if prompted. This email also becomes your customer support address later (the support email must be verified in the review checklist).

Screen after signing in:

```text
┌────────────────────────────────────────────────────────┐
│ polar.sh / <your-organization>                         │
├──────────────┬─────────────────────────────────────────┤
│ Dashboard    │  Welcome 👋 — no products yet           │
│ Products     │  [ Create your first product → ]        │
│ Orders       │                                         │
│ Customers    │  Available balance: $0.00               │
│ Finance      │  Payout account: ✗ not connected        │
│ Settings     │                                         │
└──────────────┴─────────────────────────────────────────┘
```

## Step 2 — Connect a payout account (the most important step)

1. Go to **Finance → Account**.
2. Click **Create payout account**.
3. Pick your country: for a personal account choose **Vietnam** (country of residence); for a business, the country of tax residency.
4. Complete onboarding on **Stripe Connect Express**: personal identity details (ID documents as requested), address, and your Vietnamese VND bank account.
5. Once Stripe confirms, the payout account is ready to receive money. The member who completes onboarding becomes the payout account's owner.

```text
Finance → Account
┌──────────────────────────────────────────────────────┐
│ Payout accounts                                      │
│  [ + Create payout account ]                         │
│                                                      │
│  Country: Vietnam (individual)                       │
│  Bank: •••• 1234 (VND)                               │
│  Status: ● Ready                                     │
│  [ Open in Stripe ]  [ Make Active ]                 │
└──────────────────────────────────────────────────────┘
```

> Practical tip: prepare a valid CCCD/passport, the phone number receiving your bank's OTPs, and a VND account in your own legal name beforehand. Mismatches between ID names and bank account names are the most common reason onboarding stalls.

## Step 3 — Complete the review checklist

Polar reviews organizations before letting them reliably accept payments. The typical checklist includes: payout account connected (Step 2), **support email verified**, and clear organization/product information so reviewers understand what you sell. Payouts requested while under review sit in *Held for review* and pay out automatically once approved.

## Step 4 — Create your first Product and Price

1. Go to **Products → Create product**: name, description, priced in USD for the simplest international checkout.
2. Pick the price type: **one-time** or **subscription** (monthly/yearly).
3. Create every plan you sell — for PinNote for example: Pro Monthly, Pro Yearly, Student, Lifetime — each plan its own Product (or Price), and save each **Product ID** for Step 6.

```text
Products → pinnote-yearly
┌──────────────────────────────────────────────────────┐
│ Yearly — $48/yr                                      │
│  ✓ Subscription · USD                                │
│  Product ID: prod_xxxxxxxxxxxx                       │
│  [ Checkout link ] [ API ]                           │
└──────────────────────────────────────────────────────┘
```

Note: customers can buy from almost anywhere (except US-sanctioned countries), and Polar takes on sales-tax responsibility in the customer's country — you do not need to register for VAT market by market.

## Step 5 — Understand the money flow: from payment to bank account

Money moves like this: the customer pays Polar → after sales tax and Polar's fees the amount appears in **Finance → Payouts** as Available Balance → you click **Withdraw** manually → Polar sends it to your Stripe Connect Express payout account → Stripe pays your bank, typically within **4–7 business days**.

```text
Customer (international card)
   │
   ▼
Polar (Merchant of Record) ── minus tax + Polar fees
   │
   ▼
Polar balance ──[ you click Withdraw, max 1 per 24h ]──► Stripe Connect Express
                                                        │
                                                        ▼
                                                  Your VND bank account
```

Key numbers to remember:

| Item | Typical value |
|---|---|
| Settlement delay into balance | 7 days for organizations created from 12 May 2026 |
| Minimum payout balance | $10 USD (varies by currency) |
| Stripe payout fee | 0.25% + $0.25 per payout |
| Active payout account fee | $2 when no payout in the previous 30 days |
| Time to your bank | 4–7 business days after Withdraw |

Batch withdrawals into fewer, larger payouts: every withdrawal carries fixed fees.

## Step 6 — Get API keys + webhooks and wire them into your app

Once products are ready, the technical step so your app gets paid automatically:

1. In **Settings → Developers**, create an **API Access Token** (starts with `polar_oat_…`). Separate Sandbox from Production from day one — test in sandbox first, go live after.
2. Create a **Webhook endpoint** pointing at your server (e.g. `https://your-domain.com/api/v1/payments/polar/webhook`) and subscribe to successful-payment events (`order.paid`, successful checkout events). Save the **webhook secret** (`polar_whs_…`) — your server uses it to verify the `webhook-id` / `webhook-timestamp` / `webhook-signature` signatures before granting anything.
3. Set the app's environment variables (for PinNote: `POLAR_ENV`, `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `APP_BASE_URL`, and each `POLAR_PRODUCT_*` per plan). While a Product ID is still empty, the checkout UI shows a "not configured" state for that plan and suggests picking another one — every configured plan keeps paying normally.

## Step 7 — Test end-to-end, then go live

1. In **Sandbox**, run a test checkout with Polar's test cards and verify: the webhook reaches your server, the app grants exactly the purchased plan, and replaying the same webhook does not grant twice (idempotency).
2. Check the post-payment success page (`success_url`) renders correctly and returns the user to your app.
3. Switch to **Production**: swap in real tokens + Product IDs, recreate the production webhook endpoint, then buy your cheapest plan with a real card to audit balance, fees, and bank arrival time.

## Summary checklist to redo later

- [ ] Create a Polar account + Organization, verify email
- [ ] Finance → Account → create payout account: Vietnam (individual), own-name VND bank
- [ ] Complete the review checklist (support email, payout account, product info)
- [ ] Create Products for every pricing plan (USD), save Product IDs
- [ ] Sandbox: API token + webhook endpoint + secret → test checkout & idempotent webhooks
- [ ] Production: real token/Product IDs, set app env vars, buy the cheapest plan as a test
- [ ] Watch Finance → Payouts: 7-day settlement, withdraw from $10, bank arrival in 4–7 business days

Finish these steps and you have a legitimate international card-payment channel from Vietnam — no foreign entity or Stripe Payments account required — and your app activates the plan the moment Polar confirms payment.

[Back to PinNote's payment overview — pick a plan and pay via Polar](/pricing) · [Read PinNote's bilingual Vietnamese–English user guide](/user-guide/paid) · [Back to the Tech Blog index](/blog)
