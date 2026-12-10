import type { SupportedLocale } from '../data/seoContent';

/**
 * Retention Time ledger client (PRM-147).
 *
 * The server (D1 `pinnotedb.retention_balances`) is the source of truth for
 * accumulated seconds; this module only formats, fetches and syncs small
 * active-play deltas. The worker caps every sync server-side, so a tampered
 * client can never mint redeemable time. Guests never call these endpoints.
 */

export interface RetentionTier {
  id: string;
  costSeconds: number;
  rewardKey: string;
  rewardValue: number;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
}

export interface RetentionRedemption {
  id: string;
  tierId: string;
  costSeconds: number;
  rewardKey: string;
  rewardValue: number;
  createdAt: string;
}

export interface RetentionStatus {
  totalSeconds: number;
  availableSeconds: number;
  redeemedSeconds: number;
  hintBonusPool: number;
  proTrialUntil: string | null;
  lastSyncAt: string | null;
  tiers: RetentionTier[];
  history: RetentionRedemption[];
  creditedSeconds?: number;
  duplicate?: boolean;
  grantedTierId?: string;
}

/** Mirror of the seeded D1 tiers — fallback only when the API is unreachable. */
export const FALLBACK_RETENTION_TIERS: RetentionTier[] = [
  {
    id: 'hint_pack_20', costSeconds: 1800, rewardKey: 'hint_bonus', rewardValue: 20,
    titleVi: 'Gói 20 Hint Word-Break', titleEn: '20 Word-Break hints pack',
    descriptionVi: 'Cộng 20 lượt Hint vào ngân hàng hint — dùng khi hết lượt ngày.',
    descriptionEn: 'Adds 20 hints to your hint bank — spent after the daily limit runs out.',
  },
  {
    id: 'hint_pack_100', costSeconds: 7200, rewardKey: 'hint_bonus', rewardValue: 100,
    titleVi: 'Gói 100 Hint Word-Break', titleEn: '100 Word-Break hints pack',
    descriptionVi: 'Cộng 100 lượt Hint vào ngân hàng hint — dùng khi hết lượt ngày.',
    descriptionEn: 'Adds 100 hints to your hint bank — spent after the daily limit runs out.',
  },
  {
    id: 'pro_trial_1d', costSeconds: 43200, rewardKey: 'pro_trial_days', rewardValue: 1,
    titleVi: 'Pro dùng thử 1 ngày', titleEn: '1-day Pro trial',
    descriptionVi: 'Mở khoá Pro 24 giờ ngay sau khi đổi (cộng dồn nếu còn hạn dùng thử).',
    descriptionEn: 'Unlocks Pro for 24 hours right after redemption (stacks onto any remaining trial).',
  },
  {
    id: 'pro_trial_7d', costSeconds: 259200, rewardKey: 'pro_trial_days', rewardValue: 7,
    titleVi: 'Pro dùng thử 7 ngày', titleEn: '7-day Pro trial',
    descriptionVi: 'Mở khoá Pro 7 ngày ngay sau khi đổi (cộng dồn nếu còn hạn dùng thử).',
    descriptionEn: 'Unlocks Pro for 7 days right after redemption (stacks onto any remaining trial).',
  },
];

/** VI: `X giờ Y phút (Z ngày)` · EN: `Xh Ym (Z days)` — one language at a time. */
export function formatRetentionCumulative(totalSeconds: number, locale: SupportedLocale): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const days = safe / 86400;
  if (locale === 'vi') {
    const dayText = days.toFixed(1).replace('.', ',');
    return `${hours} giờ ${minutes} phút (${dayText} ngày)`;
  }
  return `${hours}h ${minutes}m (${days.toFixed(1)} days)`;
}

/** Live counter clock: `HH:MM:SS` (hours may exceed 24). */
export function formatRetentionClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = String(Math.floor(safe / 3600)).padStart(2, '0');
  const m = String(Math.floor((safe % 3600) / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

/** Short cost label for tiers/history: minutes under 1h, else `X giờ`. */
export function formatRetentionCost(totalSeconds: number, locale: SupportedLocale): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe < 3600) {
    const mins = Math.max(1, Math.round(safe / 60));
    return locale === 'vi' ? `${mins} phút` : `${mins} min`;
  }
  const hours = safe / 3600;
  const hourText = Number.isInteger(hours) ? String(hours) : hours.toFixed(1).replace('.', locale === 'vi' ? ',' : '.');
  return locale === 'vi' ? `${hourText} giờ` : `${hourText}h`;
}

async function authHeaders(): Promise<Record<string, string>> {
  const { getFirebaseIdToken } = await import('./googleAuth');
  const token = await getFirebaseIdToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function fetchRetentionStatus(): Promise<RetentionStatus | null> {
  try {
    const headers = await authHeaders();
    if (!headers.Authorization) return null;
    const resp = await fetch('/api/retention/status', { headers });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { ok?: boolean; data?: RetentionStatus };
    if (!json.ok || !json.data) return null;
    return {
      ...json.data,
      tiers: json.data.tiers?.length ? json.data.tiers : FALLBACK_RETENTION_TIERS,
      history: json.data.history ?? [],
    };
  } catch {
    return null;
  }
}

export async function syncRetentionDelta(
  deltaSeconds: number,
  opts: { keepalive?: boolean; token?: string | null } = {},
): Promise<RetentionStatus | null> {
  try {
    const delta = Math.max(0, Math.floor(deltaSeconds));
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (opts.token) {
      headers.Authorization = `Bearer ${opts.token}`;
    } else {
      Object.assign(headers, await authHeaders());
    }
    if (!headers.Authorization) return null;
    const resp = await fetch('/api/retention/sync', {
      method: 'POST',
      headers,
      body: JSON.stringify({ deltaSeconds: delta }),
      keepalive: Boolean(opts.keepalive),
    });
    if (!resp.ok) return null;
    const json = (await resp.json().catch(() => null)) as { ok?: boolean; data?: RetentionStatus } | null;
    return json?.ok && json.data ? json.data : null;
  } catch {
    return null;
  }
}

export async function exchangeRetention(
  tierId: string,
  idempotencyKey: string,
): Promise<RetentionStatus | null> {
  try {
    const headers = await authHeaders();
    if (!headers.Authorization) return null;
    headers['Content-Type'] = 'application/json';
    const resp = await fetch('/api/retention/exchange', {
      method: 'POST',
      headers,
      body: JSON.stringify({ tierId, idempotencyKey }),
    });
    const json = (await resp.json().catch(() => null)) as { ok?: boolean; data?: RetentionStatus } | null;
    if (!resp.ok || !json?.ok || !json.data) return null;
    return json.data;
  } catch {
    return null;
  }
}
