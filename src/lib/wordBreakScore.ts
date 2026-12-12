/**
 * Word Break lifetime score system — points are accumulated and PERSISTED
 * per account (display/bragging only; they never affect any unlock odds).
 *
 * Storage contract:
 * - Logged-in users (any tier incl. Free): keyed by Google `sub`.
 * - Guests: keyed `guest` on this device only.
 * - Mirrored to `chrome.storage.local` inside the MV3 extension so the
 *   popup/full-page surfaces share the same balance.
 * - Legacy migration: the pre-existing global `pinnote_wordbreak_v1` score
 *   seeds a freshly created per-account record exactly once.
 *
 * Points never decrease.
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
