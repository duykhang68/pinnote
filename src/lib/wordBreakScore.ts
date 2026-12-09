/**
 * Word Break lifetime score system — points are accumulated and PERSISTED
 * per account so they can feed the Labubu Blind Box odds.
 *
 * Storage contract:
 * - Logged-in users (any tier incl. Free): keyed by Google `sub`.
 * - Guests: keyed `guest` on this device only.
 * - Mirrored to `chrome.storage.local` inside the MV3 extension so the
 *   popup/full-page surfaces share the same balance.
 * - Legacy migration: the pre-existing global `pinnote_wordbreak_v1` score
 *   seeds a freshly created per-account record exactly once.
 *
 * Points never decrease. The Blind Box boost derived from them is capped
 * (see `computeWordBreakBoost`), so farming Word Break helps — within bounds.
 */

export interface WordBreakScoreRecord {
  version: 1;
  subKey: string;
  lifetimePoints: number;
  bestStreak: number;
  updatedAt: string;
}

const SCORE_KEY_PREFIX = 'pinnote_wordbreak_score_v1_';
const LEGACY_GAME_KEY = 'pinnote_wordbreak_v1';

export function wordBreakScoreKey(sub: string | null | undefined): string {
  const safe = (sub || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return `${SCORE_KEY_PREFIX}${safe}`;
}

function storageKeyFor(sub: string | null | undefined): string {
  return wordBreakScoreKey(sub);
}

function emptyRecord(subKey: string): WordBreakScoreRecord {
  return {
    version: 1,
    subKey,
    lifetimePoints: 0,
    bestStreak: 0,
    updatedAt: new Date().toISOString(),
  };
}

function mirrorToExtensionStorage(key: string, value: WordBreakScoreRecord): void {
  try {
    const g = globalThis as unknown as {
      chrome?: { storage?: { local?: { set?: (obj: Record<string, unknown>) => void } } };
    };
    g.chrome?.storage?.local?.set?.({ [key]: value });
  } catch {
    // Ignore extension storage errors
  }
}

function readLegacyScore(): { score: number; bestStreak: number } {
  try {
    const raw = window.localStorage.getItem(LEGACY_GAME_KEY);
    if (!raw) return { score: 0, bestStreak: 0 };
    const parsed = JSON.parse(raw) as { score?: unknown; bestStreak?: unknown };
    return {
      score: typeof parsed.score === 'number' && parsed.score > 0 ? Math.floor(parsed.score) : 0,
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
    };
  } catch {
    return { score: 0, bestStreak: 0 };
  }
}

export function loadWordBreakScore(sub: string | null | undefined): WordBreakScoreRecord {
  const key = storageKeyFor(sub);
  const subKey = (sub || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  if (typeof window === 'undefined') return emptyRecord(subKey);
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WordBreakScoreRecord>;
      if (parsed && parsed.version === 1) {
        return {
          ...emptyRecord(subKey),
          ...parsed,
          subKey,
          lifetimePoints:
            typeof parsed.lifetimePoints === 'number' && parsed.lifetimePoints > 0
              ? Math.floor(parsed.lifetimePoints)
              : 0,
          bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
        };
      }
    }
  } catch {
    // fall through to migration/fresh record
  }
  // One-time migration from the legacy global (unkeyed) Word Break state.
  const legacy = readLegacyScore();
  const migrated: WordBreakScoreRecord = {
    ...emptyRecord(subKey),
    lifetimePoints: legacy.score,
    bestStreak: legacy.bestStreak,
  };
  saveWordBreakScoreRecord(migrated);
  return migrated;
}

export function saveWordBreakScoreRecord(record: WordBreakScoreRecord): void {
  if (typeof window === 'undefined') return;
  const key = storageKeyFor(record.subKey === 'guest' ? null : record.subKey);
  const next: WordBreakScoreRecord = { ...record, updatedAt: new Date().toISOString() };
  try {
    window.localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  mirrorToExtensionStorage(key, next);
}

/** Adds earned points (Word Break words/bonuses) to the account lifetime balance. */
export function recordWordBreakPoints(
  sub: string | null | undefined,
  deltaPoints: number,
  bestStreak = 0
): WordBreakScoreRecord {
  const current = loadWordBreakScore(sub);
  const next: WordBreakScoreRecord = {
    ...current,
    lifetimePoints: current.lifetimePoints + Math.max(0, Math.floor(deltaPoints)),
    bestStreak: Math.max(current.bestStreak, bestStreak),
  };
  saveWordBreakScoreRecord(next);
  return next;
}

export interface WordBreakBoostTier {
  minPoints: number;
  /** Percentage points shifted from COMMON toward rarer Blind Box drops. */
  bonusPercent: number;
}

/** Lifetime-points tiers for the Blind Box rare-drop boost (capped at +40). */
export const WORD_BREAK_BOOST_TIERS: readonly WordBreakBoostTier[] = [
  { minPoints: 0, bonusPercent: 0 },
  { minPoints: 500, bonusPercent: 4 },
  { minPoints: 1000, bonusPercent: 8 },
  { minPoints: 2500, bonusPercent: 12 },
  { minPoints: 5000, bonusPercent: 16 },
  { minPoints: 10000, bonusPercent: 22 },
  { minPoints: 25000, bonusPercent: 30 },
  { minPoints: 50000, bonusPercent: 40 },
] as const;

export function computeWordBreakBoost(lifetimePoints: number): {
  bonusPercent: number;
  tierMinPoints: number;
  nextTierMinPoints: number | null;
  pointsToNext: number | null;
} {
  const points = Math.max(0, Math.floor(lifetimePoints));
  let current = WORD_BREAK_BOOST_TIERS[0];
  let next: WordBreakBoostTier | null = null;
  for (const tier of WORD_BREAK_BOOST_TIERS) {
    if (points >= tier.minPoints) current = tier;
  }
  const idx = WORD_BREAK_BOOST_TIERS.indexOf(current);
  next = idx + 1 < WORD_BREAK_BOOST_TIERS.length ? WORD_BREAK_BOOST_TIERS[idx + 1] : null;
  return {
    bonusPercent: current.bonusPercent,
    tierMinPoints: current.minPoints,
    nextTierMinPoints: next ? next.minPoints : null,
    pointsToNext: next ? Math.max(0, next.minPoints - points) : null,
  };
}
