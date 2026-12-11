/**
 * Monetization funnel telemetry (client).
 *
 * Rule (AGENTS.md — Monetization & Funnel Telemetry): tracking must NEVER
 * block the money flow. Everything here is fire-and-forget: `sendBeacon`
 * first, `fetch(keepalive)` fallback, errors swallowed silently.
 * Server-side truth events (`checkout_complete`, `trial_redeem`) are NOT
 * sent from here — the Worker records them (Polar webhook / retention
 * exchange / admin-verified VietQR approval) and the server rejects
 * client-sent copies.
 */

export const MONETIZATION_EVENTS = [
  'paywall_impression',
  'paywall_click',
  'checkout_start',
  'checkout_complete',
  'trial_redeem',
  'trial_expire',
] as const;
export type MonetizationEventName = (typeof MONETIZATION_EVENTS)[number];

export const MONETIZATION_GATES = ['focus', 'themes', 'snapshot', 'api', 'pdf', 'note_limit', 'ads'] as const;
export type MonetizationGate = (typeof MONETIZATION_GATES)[number];

export const MONETIZATION_PLANS = [
  'monthly', 'yearly', 'student', 'pack-3', 'lifetime', 'daily-limit', 'petclub-half', 'petclub-full',
] as const;
export type MonetizationPlanId = (typeof MONETIZATION_PLANS)[number];

export const MONETIZATION_PROVIDERS = ['polar', 'vietqr', 'retention'] as const;
export type MonetizationProvider = (typeof MONETIZATION_PROVIDERS)[number];

export interface MonetizationEventInput {
  gate?: MonetizationGate | null;
  planId?: string | null;
  provider?: MonetizationProvider | null;
  route?: string | null;
  meta?: Record<string, unknown> | null;
  /** Buyer Google sub — only for the admin-verified VietQR completion path. */
  userSub?: string | null;
}

const ANON_ID_KEY = 'pinnote_anon_id_v1';
let cachedAnonId: string | null = null;
let cachedUserSub: string | null = null;

/** Signed-in Google sub for funnel joins — set by App on auth changes. */
export function setMonetizationUserSub(sub: string | null): void {
  cachedUserSub = sub && sub.trim() ? sub.trim().slice(0, 128) : null;
}

export function getMonetizationAnonId(): string {
  if (cachedAnonId) return cachedAnonId;
  try {
    const existing = window.localStorage.getItem(ANON_ID_KEY);
    if (existing) {
      cachedAnonId = existing;
      return cachedAnonId;
    }
  } catch {
    // Storage unavailable (private mode) — fall through to an in-memory id.
  }
  const fresh = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `anon-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  cachedAnonId = fresh;
  try {
    window.localStorage.setItem(ANON_ID_KEY, fresh);
  } catch {
    // Ignore — in-memory id still works for this session.
  }
  return fresh;
}

/** Normalise app-internal plan ids to the funnel-table vocabulary. */
export function toMonetizationPlanId(planId: string | null | undefined): MonetizationPlanId | null {
  switch ((planId || '').trim()) {
    case 'monthly':
    case 'yearly':
    case 'student':
    case 'pack-3':
    case 'lifetime':
    case 'daily-limit':
      return planId as MonetizationPlanId;
    case 'petclub-half-year':
    case 'petclub-half':
      return 'petclub-half';
    case 'petclub-full-year':
    case 'petclub-full':
      return 'petclub-full';
    default:
      return null;
  }
}

function buildPayload(eventName: MonetizationEventName, input: MonetizationEventInput): string {
  return JSON.stringify({
    eventName,
    userSub: input.userSub ?? cachedUserSub,
    anonId: getMonetizationAnonId(),
    gate: input.gate ?? null,
    planId: toMonetizationPlanId(input.planId),
    provider: input.provider ?? null,
    route: (input.route ?? (typeof window !== 'undefined' ? window.location.pathname : null))?.slice(0, 200) ?? null,
    meta: input.meta ?? null,
  });
}

/**
 * Fire-and-forget funnel event. Client may only emit impression/click/start/
 * trial_expire; revenue events are recorded server-side.
 */
export function trackMonetizationEvent(eventName: MonetizationEventName, input: MonetizationEventInput = {}): void {
  try {
    if (eventName === 'checkout_complete' || eventName === 'trial_redeem') return;
    const payload = buildPayload(eventName, input);
    if (typeof navigator !== 'undefined' && 'sendBeacon' in navigator) {
      const blob = new Blob([payload], { type: 'application/json' });
      if (navigator.sendBeacon('/api/track/monetization', blob)) return;
    }
    void fetch('/api/track/monetization', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Silent-fail: tracking must never break UI or payment.
  }
}

/**
 * Admin-verified VietQR completion: called right after an admin approves a
 * VietQR order. Sends the Firebase admin Bearer token; the Worker only
 * accepts `checkout_complete` from a verified admin identity, so the buyer
 * `user_sub` in the payload is safe to trust at that point.
 */
export async function trackAdminVietQrCheckoutComplete(input: {
  userSub?: string | null;
  planId?: string | null;
  amountUsd?: number | null;
  refCode?: string | null;
}): Promise<void> {
  try {
    const { getFirebaseIdToken } = await import('./googleAuth');
    const token = await getFirebaseIdToken();
    if (!token) return;
    const payload = buildPayload('checkout_complete', {
      userSub: input.userSub ?? null,
      planId: input.planId ?? null,
      provider: 'vietqr',
      meta: {
        ...(typeof input.amountUsd === 'number' ? { amount_usd: input.amountUsd } : {}),
        ...(input.refCode ? { ref_code: input.refCode.slice(0, 64) } : {}),
      },
    });
    await fetch('/api/track/monetization', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: payload,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Silent-fail.
  }
}

/** Client-side trial_expire reporting with localStorage dedupe per expiry timestamp. */
export function trackTrialExpireIfDue(expiresAtIso: string): void {
  try {
    const expiresMs = Date.parse(expiresAtIso);
    if (!Number.isFinite(expiresMs) || Date.now() < expiresMs) return;
    const key = `pinnote_trial_expire_tracked_v1_${expiresAtIso}`;
    if (window.localStorage.getItem(key)) return;
    window.localStorage.setItem(key, '1');
    trackMonetizationEvent('trial_expire', {
      provider: 'retention',
      meta: { expires_at: expiresAtIso },
    });
  } catch {
    // Silent-fail.
  }
}
