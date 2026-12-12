/**
 * Pet Club local storage — the per-browser state layer for `/pet-club`.
 *
 * Care/cooldowns, stat decay, heartbeat presence and care streaks run on top
 * of `engine.ts`, persisted in localStorage. Collection unlocks are FREE and
 * deterministic: every character has a fixed Word-Break retention milestone
 * (`petMilestoneMinutes` in catalog.ts). `syncRetentionUnlocks` adds every
 * character whose milestone the account's cumulative retention time
 * (D1 `retention_balances.total_seconds`) has reached. No random draws, no
 * paid passes; reaching a milestone never deducts any time.
 */
import {
  PET_CLUB_CHARACTERS,
  PET_CLUB_STARTER,
  findPetCharacter,
  petsUnlockedAt,
  type PetCharacterEntry,
} from './catalog';
import {
  CARE_ACTIONS,
  HEARTBEAT_MIN_INTERVAL_SECONDS,
  HEARTBEAT_STEP_SECONDS,
  affectionLevelInfo,
  applyStatDecay,
  clampStat,
  computeUpdatedStreak,
  getVietnamClock,
  secureRandomUnit,
  type AffectionLevelInfo,
  type CareActionType,
  type VietnamClockState,
} from './engine';

export const PET_CLUB_STORAGE_KEY = 'pinnote_pet_club_v1';

/** How a pet entered the collection. `legacy` = kept from an older pilot build. */
export type ObtainedVia = 'starter' | 'retention' | 'legacy';

export interface OwnedPet {
  slug: string;
  obtainedVia: ObtainedVia;
  affection: number;
  unlockedAt: string;
  lastInteractedAt: string;
}

export interface StoredProfile {
  activePetSlug: string | null;
  energy: number;
  hydration: number;
  happiness: number;
  affection: number;
  presenceSecondsTotal: number;
  carePointsTotal: number;
  careStreak: number;
  bestStreak: number;
  lastCareVnDate: string | null;
  lastFeedAt: number;
  lastDrinkAt: number;
  lastPetAt: number;
  lastHeartbeatAt: number;
  lastDecayAt: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoredState {
  profile: StoredProfile;
  owned: OwnedPet[];
}

export interface PetClubProfileView {
  activePetSlug: string | null;
  energy: number;
  hydration: number;
  happiness: number;
  affection: number;
  affectionLevel: AffectionLevelInfo;
  presenceSecondsTotal: number;
  carePointsTotal: number;
  careStreak: number;
  bestStreak: number;
  lastCareVnDate: string | null;
  cooldowns: { feed: number; drink: number; pet: number };
  nextHeartbeatInSec: number;
}

export interface PetClubViewState {
  clock: VietnamClockState;
  profile: PetClubProfileView;
  ownedPets: OwnedPet[];
  totalCharacters: number;
  serverNowMs: number;
}

function nowIso(ms: number): string {
  return new Date(ms).toISOString();
}

function defaultProfile(nowMs: number): StoredProfile {
  const nowSec = Math.floor(nowMs / 1000);
  return {
    activePetSlug: null,
    energy: 80,
    hydration: 80,
    happiness: 80,
    affection: 0,
    presenceSecondsTotal: 0,
    carePointsTotal: 0,
    careStreak: 0,
    bestStreak: 0,
    lastCareVnDate: null,
    lastFeedAt: 0,
    lastDrinkAt: 0,
    lastPetAt: 0,
    lastHeartbeatAt: 0,
    lastDecayAt: nowSec,
    createdAt: nowIso(nowMs),
    updatedAt: nowIso(nowMs),
  };
}

/** Deterministic starter (0-minute milestone) — granted to everyone, no draw. */
function grantStarter(state: StoredState, nowMs: number): StoredState {
  if (state.owned.length > 0) return state;
  const iso = nowIso(nowMs);
  return {
    ...state,
    profile: { ...state.profile, activePetSlug: PET_CLUB_STARTER.slug, updatedAt: iso },
    owned: [
      { slug: PET_CLUB_STARTER.slug, obtainedVia: 'starter', affection: 0, unlockedAt: iso, lastInteractedAt: iso },
    ],
  };
}

function normaliseOwned(raw: unknown): OwnedPet | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<OwnedPet> & { obtainedVia?: string };
  if (typeof o.slug !== 'string' || !findPetCharacter(o.slug)) return null;
  const via: ObtainedVia = o.obtainedVia === 'starter' || o.obtainedVia === 'retention' ? o.obtainedVia : 'legacy';
  const iso = typeof o.unlockedAt === 'string' ? o.unlockedAt : new Date().toISOString();
  return {
    slug: o.slug,
    obtainedVia: via,
    affection: Number.isFinite(o.affection) ? Number(o.affection) : 0,
    unlockedAt: iso,
    lastInteractedAt: typeof o.lastInteractedAt === 'string' ? o.lastInteractedAt : iso,
  };
}

function readStored(): StoredState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(PET_CLUB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { profile?: Partial<StoredProfile>; owned?: unknown[] };
    if (!parsed || typeof parsed !== 'object' || !parsed.profile || !Array.isArray(parsed.owned)) return null;
    const base = defaultProfile(Date.now());
    const profile = Object.fromEntries(
      Object.keys(base).map((k) => [k, (parsed.profile as Record<string, unknown>)[k] ?? (base as unknown as Record<string, unknown>)[k]]),
    ) as unknown as StoredProfile;
    return {
      profile,
      owned: parsed.owned.map(normaliseOwned).filter((o): o is OwnedPet => o !== null),
    };
  } catch {
    return null;
  }
}

function writeStored(state: StoredState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(PET_CLUB_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private-mode/quota errors: state simply stays in-memory for the visit.
  }
}

/** Load (creating + granting the fixed starter on first visit) and persist. */
export function loadPetClubState(nowMs = Date.now()): StoredState {
  const existing = readStored();
  if (existing) {
    const granted = grantStarter(existing, nowMs);
    if (granted !== existing) writeStored(granted);
    return granted;
  }
  const created = grantStarter({ profile: defaultProfile(nowMs), owned: [] }, nowMs);
  writeStored(created);
  return created;
}

export function buildView(state: StoredState, nowMs = Date.now()): PetClubViewState {
  const nowSec = Math.floor(nowMs / 1000);
  const p = state.profile;
  const decayed = applyStatDecay(
    { energy: p.energy, hydration: p.hydration, happiness: p.happiness },
    p.lastDecayAt,
    nowSec,
  );
  const activeSlug =
    p.activePetSlug && state.owned.some((o) => o.slug === p.activePetSlug)
      ? p.activePetSlug
      : (state.owned[0]?.slug ?? null);
  return {
    clock: getVietnamClock(nowMs),
    profile: {
      activePetSlug: activeSlug,
      energy: decayed.energy,
      hydration: decayed.hydration,
      happiness: decayed.happiness,
      affection: p.affection,
      affectionLevel: affectionLevelInfo(p.affection),
      presenceSecondsTotal: p.presenceSecondsTotal,
      carePointsTotal: p.carePointsTotal,
      careStreak: p.careStreak,
      bestStreak: p.bestStreak,
      lastCareVnDate: p.lastCareVnDate,
      cooldowns: {
        feed: Math.max(0, p.lastFeedAt + CARE_ACTIONS.feed.cooldownSec - nowSec),
        drink: Math.max(0, p.lastDrinkAt + CARE_ACTIONS.drink.cooldownSec - nowSec),
        pet: Math.max(0, p.lastPetAt + CARE_ACTIONS.pet.cooldownSec - nowSec),
      },
      nextHeartbeatInSec:
        p.lastHeartbeatAt > 0 ? Math.max(0, p.lastHeartbeatAt + HEARTBEAT_MIN_INTERVAL_SECONDS - nowSec) : 0,
    },
    ownedPets: state.owned,
    totalCharacters: PET_CLUB_CHARACTERS.length,
    serverNowMs: nowMs,
  };
}

export function getPetClubView(nowMs = Date.now()): PetClubViewState {
  return buildView(loadPetClubState(nowMs), nowMs);
}

/**
 * Free milestone unlock: adds every character whose Word-Break retention
 * milestone is reached by `totalRetentionMinutes`. Idempotent; never removes
 * pets and never deducts time.
 */
export function syncRetentionUnlocks(
  totalRetentionMinutes: number,
  nowMs = Date.now(),
): { state: PetClubViewState; newlyUnlocked: PetCharacterEntry[] } {
  let stored = loadPetClubState(nowMs);
  const ownedSlugs = new Set(stored.owned.map((o) => o.slug));
  const fresh = petsUnlockedAt(totalRetentionMinutes).filter((c) => !ownedSlugs.has(c.slug));
  if (fresh.length > 0) {
    const iso = nowIso(nowMs);
    stored = {
      ...stored,
      owned: [
        ...stored.owned,
        ...fresh.map((c): OwnedPet => ({ slug: c.slug, obtainedVia: 'retention', affection: 0, unlockedAt: iso, lastInteractedAt: iso })),
      ],
    };
    writeStored(stored);
  }
  return { state: buildView(stored, nowMs), newlyUnlocked: fresh };
}

export type CareResult =
  | {
      ok: true;
      action: CareActionType;
      mood: 'happy' | 'heart' | 'shy' | 'music';
      reactionIndex: number;
      carePointsGained: number;
      affectionGained: number;
      state: PetClubViewState;
    }
  | { ok: false; code: 'INVALID_ACTION' | 'COOLDOWN' | 'NO_PET'; error: string; retryAfterSec?: number };

export function performCareAction(
  actionRaw: string,
  options: { nowMs?: number; rng?: () => number } = {},
): CareResult {
  const nowMs = options.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const rng = options.rng ?? secureRandomUnit;
  if (actionRaw !== 'feed' && actionRaw !== 'drink' && actionRaw !== 'pet') {
    return { ok: false, code: 'INVALID_ACTION', error: 'Hành động chăm sóc không hợp lệ.' };
  }
  const action: CareActionType = actionRaw;
  const rule = CARE_ACTIONS[action];
  let state = loadPetClubState(nowMs);
  const p = state.profile;
  if (state.owned.length === 0) {
    return { ok: false, code: 'NO_PET', error: 'Chuồng chưa có bé nào để chăm sóc.' };
  }
  const lastAt = action === 'feed' ? p.lastFeedAt : action === 'drink' ? p.lastDrinkAt : p.lastPetAt;
  const remainingCooldown = lastAt + rule.cooldownSec - nowSec;
  if (remainingCooldown > 0) {
    return {
      ok: false,
      code: 'COOLDOWN',
      error: `Bé vừa được ${rule.label.toLowerCase()}, đợi ${remainingCooldown} giây nữa nhé.`,
      retryAfterSec: remainingCooldown,
    };
  }
  const activeSlug =
    p.activePetSlug && state.owned.some((o) => o.slug === p.activePetSlug)
      ? p.activePetSlug
      : state.owned[0].slug;
  const activeChar = findPetCharacter(activeSlug) ?? PET_CLUB_CHARACTERS[0];
  const decayed = applyStatDecay(
    { energy: p.energy, hydration: p.hydration, happiness: p.happiness },
    p.lastDecayAt,
    nowSec,
  );
  const vnState = getVietnamClock(nowMs);
  const streak = computeUpdatedStreak(p.lastCareVnDate, p.careStreak, p.bestStreak, vnState.vnDate);
  const iso = nowIso(nowMs);
  const nextProfile: StoredProfile = {
    ...p,
    activePetSlug: activeSlug,
    energy: clampStat(decayed.energy + rule.energyDelta),
    hydration: clampStat(decayed.hydration + rule.hydrationDelta),
    happiness: clampStat(decayed.happiness + rule.happinessDelta),
    affection: p.affection + rule.affectionGain,
    carePointsTotal: p.carePointsTotal + rule.carePoints,
    careStreak: streak.careStreak,
    bestStreak: streak.bestStreak,
    lastCareVnDate: streak.lastCareVnDate,
    lastFeedAt: action === 'feed' ? nowSec : p.lastFeedAt,
    lastDrinkAt: action === 'drink' ? nowSec : p.lastDrinkAt,
    lastPetAt: action === 'pet' ? nowSec : p.lastPetAt,
    lastDecayAt: nowSec,
    updatedAt: iso,
  };
  state = {
    ...state,
    profile: nextProfile,
    owned: state.owned.map((o) =>
      o.slug === activeSlug ? { ...o, affection: o.affection + rule.affectionGain, lastInteractedAt: iso } : o,
    ),
  };
  writeStored(state);
  const reactions = activeChar.species === 'pikachu' ? rule.reactionsPikachu : rule.reactionsLabubu;
  const reactionIndex = Math.floor(Math.max(0, Math.min(0.999999, rng())) * reactions.length);
  return {
    ok: true,
    action,
    mood: rule.mood,
    reactionIndex,
    carePointsGained: rule.carePoints,
    affectionGained: rule.affectionGain,
    state: buildView(state, nowMs),
  };
}

export type HeartbeatResult =
  | { ok: true; accepted: boolean; addedSeconds: number; nextHeartbeatInSec: number; state: PetClubViewState };

export function recordHeartbeat(options: { nowMs?: number } = {}): HeartbeatResult {
  const nowMs = options.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  let stored = loadPetClubState(nowMs);
  const p = stored.profile;
  const tooSoon =
    p.lastHeartbeatAt > 0 &&
    nowSec - p.lastHeartbeatAt < HEARTBEAT_MIN_INTERVAL_SECONDS;
  if (tooSoon) {
    const wait = p.lastHeartbeatAt + HEARTBEAT_MIN_INTERVAL_SECONDS - nowSec;
    return { ok: true, accepted: false, addedSeconds: 0, nextHeartbeatInSec: wait, state: buildView(stored, nowMs) };
  }
  stored = {
    ...stored,
    profile: {
      ...p,
      presenceSecondsTotal: p.presenceSecondsTotal + HEARTBEAT_STEP_SECONDS,
      affection: p.affection + 2,
      lastHeartbeatAt: nowSec,
      updatedAt: nowIso(nowMs),
    },
  };
  writeStored(stored);
  return {
    ok: true,
    accepted: true,
    addedSeconds: HEARTBEAT_STEP_SECONDS,
    nextHeartbeatInSec: HEARTBEAT_MIN_INTERVAL_SECONDS,
    state: buildView(stored, nowMs),
  };
}

export type SelectPetResult =
  | { ok: true; activePetSlug: string; state: PetClubViewState }
  | { ok: false; code: 'NOT_OWNED'; error: string };

export function selectActivePet(petSlug: string, nowMs = Date.now()): SelectPetResult {
  const cleanSlug = String(petSlug ?? '').trim();
  let stored = loadPetClubState(nowMs);
  if (!stored.owned.some((o) => o.slug === cleanSlug)) {
    return { ok: false, code: 'NOT_OWNED', error: 'Bạn chưa sở hữu nhân vật này.' };
  }
  stored = {
    ...stored,
    profile: { ...stored.profile, activePetSlug: cleanSlug, updatedAt: nowIso(nowMs) },
  };
  writeStored(stored);
  return { ok: true, activePetSlug: cleanSlug, state: buildView(stored, nowMs) };
}

/* ── Guest (signed-out) limits ────────────────────────────────────────────
 * Guests may cuddle the camp pet at most GUEST_CUDDLE_LIMIT times (stage tap
 * and the "pet" care button share one counter) and may not change the camp
 * pet. The counter is a client-side soft gate in localStorage — there is no
 * server state for guests; signed-in users are never limited by it. */
export const PET_CLUB_GUEST_CUDDLE_KEY = 'pinnote_pet_club_guest_cuddles_v1';
export const GUEST_CUDDLE_LIMIT = 3;

export function getGuestCuddleCount(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const n = Number.parseInt(window.localStorage.getItem(PET_CLUB_GUEST_CUDDLE_KEY) ?? '0', 10);
    return Number.isFinite(n) && n > 0 ? Math.min(n, GUEST_CUDDLE_LIMIT) : 0;
  } catch {
    return 0;
  }
}

/**
 * Records one successful guest cuddle; returns the new count (capped).
 * `inMemory` is the caller's current count, so the gate still holds for the
 * session when localStorage is unavailable (private mode / disabled).
 */
export function recordGuestCuddle(inMemory = 0): number {
  const next = Math.min(GUEST_CUDDLE_LIMIT, Math.max(inMemory, getGuestCuddleCount()) + 1);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PET_CLUB_GUEST_CUDDLE_KEY, String(next));
    }
  } catch {
    /* storage full / disabled — the in-memory count still gates this session */
  }
  return next;
}
