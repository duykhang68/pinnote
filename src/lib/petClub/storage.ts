/**
 * Pet Club local storage — the public pilot state layer for `/pet-club`.
 *
 * Runs the exact same rules as the source store (care/cooldowns, decay,
 * heartbeat presence, streaks, mystery-shard & streak pity, golden-hour
 * windows, cycle requirements) on top of `engine.ts`, persisted per-browser
 * in localStorage. The starter pet is granted on first visit with no
 * sign-in; only extra daily bags are gated by the Polar pass (below).
 *
 * Entitlement seam (PRM-154): Polar is wired through the injected
 * `PetPassEntitlement` argument — D1 is the source of truth, this file only
 * reads it. Free players (guest or signed-in without a pass) still play:
 * starter pet + unlimited care + 1 golden-window bag per day. An active
 * pass unlocks all 3 windows daily. `engine.ts` stays untouched.
 */
import {
  PET_CLUB_CHARACTERS,
  RARITY_TIERS,
  findPetCharacter,
  type PetCharacterEntry,
  type PetRarityTier,
} from './catalog';
import {
  CARE_ACTIONS,
  HEARTBEAT_MIN_INTERVAL_SECONDS,
  HEARTBEAT_STEP_SECONDS,
  SHARDS_FOR_GUARANTEED_NEW,
  affectionLevelInfo,
  applyStatDecay,
  clampStat,
  computeUpdatedStreak,
  cycleRequirementsForOwnedCount,
  getVietnamWindowState,
  pickStarterCharacter,
  rollBlindBoxCharacter,
  rollGuaranteedNewCharacter,
  secureRandomUnit,
  unclaimedStreakMilestones,
  type AffectionLevelInfo,
  type CareActionType,
  type CycleRequirement,
  type GoldenWindowId,
  type VietnamWindowState,
} from './engine';

export const PET_CLUB_STORAGE_KEY = 'pinnote_pet_club_v1';

/** Entitlement injected from the shared Polar/D1 system (/api/auth/me petPass). */
export interface PetPassEntitlement {
  active: boolean;
  planId?: string | null;
  expiresAt?: string | null;
}

/** Free plan allowance: golden-window bags per VN day without an active pass. */
export const FREE_WINDOW_PULLS_PER_DAY = 1;

export function isPetPassActive(
  pass: PetPassEntitlement | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!pass?.active) return false;
  if (pass.expiresAt) {
    const exp = Date.parse(pass.expiresAt);
    if (Number.isFinite(exp) && exp <= nowMs) return false;
  }
  return true;
}

/** Alias kept so outer UI/host code reads the seam with one clear name. */
export function hasPetClubEntitlement(
  pass: PetPassEntitlement | null | undefined,
  nowMs = Date.now(),
): boolean {
  return isPetPassActive(pass, nowMs);
}

/**
 * PRM-160 deterministic entitlement status for the outer gate UI (engine
 * untouched). Host hydration stays in App.tsx (`GET /api/auth/me` →
 * `serverEntitlement.petPass`); this pure resolver only maps that injected
 * state to one status so loading never flashes a false lock/unlock:
 * entitled > loading > error > unauthenticated > unconfigured > locked.
 * Free daily play (1 golden-window bag/day, ungated pity) sits UNDER
 * 'locked'/'unauthenticated' — the pass gate never blocks the starter/care.
 */
export type PetClubEntitlementStatus =
  | 'loading'
  | 'entitled'
  | 'unauthenticated'
  | 'locked'
  | 'error'
  | 'unconfigured';

export interface PetClubEntitlementInput {
  petPass?: PetPassEntitlement | null;
  isSignedIn: boolean;
  loading?: boolean;
  error?: boolean;
  polarConfigured?: boolean;
}

export function resolvePetClubEntitlementStatus(
  input: PetClubEntitlementInput,
  nowMs = Date.now(),
): PetClubEntitlementStatus {
  if (isPetPassActive(input.petPass ?? null, nowMs)) return 'entitled';
  if (input.loading) return 'loading';
  if (input.error) return 'error';
  if (!input.isSignedIn) return 'unauthenticated';
  if (input.polarConfigured === false) return 'unconfigured';
  return 'locked';
}

export type ObtainedVia = 'starter' | 'blindbox' | 'pity_shards' | 'pity_streak';

export interface OwnedPet {
  slug: string;
  obtainedVia: ObtainedVia;
  copies: number;
  affection: number;
  unlockedAt: string;
  lastInteractedAt: string;
}

export interface DrawRecord {
  id: string;
  vnDate: string;
  windowId: GoldenWindowId | 'pity_shards' | 'pity_streak';
  petSlug: string;
  rarityTier: PetRarityTier;
  isNew: boolean;
  shardsAwarded: number;
  createdAt: string;
}

export interface StoredProfile {
  activePetSlug: string | null;
  energy: number;
  hydration: number;
  happiness: number;
  affection: number;
  presenceSecondsTotal: number;
  cyclePresenceSeconds: number;
  cycleCarePoints: number;
  carePointsTotal: number;
  mysteryShards: number;
  pityCounter: number;
  careStreak: number;
  bestStreak: number;
  lastCareVnDate: string | null;
  claimedStreakMilestones: number[];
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
  draws: DrawRecord[];
}

export interface PetClubProfileView {
  activePetSlug: string | null;
  energy: number;
  hydration: number;
  happiness: number;
  affection: number;
  affectionLevel: AffectionLevelInfo;
  presenceSecondsTotal: number;
  cyclePresenceSeconds: number;
  cycleCarePoints: number;
  carePointsTotal: number;
  mysteryShards: number;
  shardsForGuaranteed: number;
  pityCounter: number;
  careStreak: number;
  bestStreak: number;
  lastCareVnDate: string | null;
  claimedStreakMilestones: number[];
  unclaimedStreakMilestones: number[];
  cooldowns: { feed: number; drink: number; pet: number };
  nextHeartbeatInSec: number;
}

export interface PetClubViewState {
  window: VietnamWindowState;
  todayClaimedWindows: GoldenWindowId[];
  profile: PetClubProfileView;
  cycle: CycleRequirement & { presenceReady: boolean; careReady: boolean; ready: boolean };
  ownedPets: OwnedPet[];
  totalCharacters: number;
  recentDraws: Array<DrawRecord & { petName: string }>;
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
    cyclePresenceSeconds: 0,
    cycleCarePoints: 0,
    carePointsTotal: 0,
    mysteryShards: 0,
    pityCounter: 0,
    careStreak: 0,
    bestStreak: 0,
    lastCareVnDate: null,
    claimedStreakMilestones: [],
    lastFeedAt: 0,
    lastDrinkAt: 0,
    lastPetAt: 0,
    lastHeartbeatAt: 0,
    lastDecayAt: nowSec,
    createdAt: nowIso(nowMs),
    updatedAt: nowIso(nowMs),
  };
}

function grantStarter(state: StoredState, nowMs: number, rng: () => number): StoredState {
  if (state.owned.length > 0) return state;
  const starter = pickStarterCharacter(rng);
  const iso = nowIso(nowMs);
  return {
    ...state,
    profile: { ...state.profile, activePetSlug: starter.slug, updatedAt: iso },
    owned: [
      {
        slug: starter.slug,
        obtainedVia: 'starter',
        copies: 1,
        affection: 0,
        unlockedAt: iso,
        lastInteractedAt: iso,
      },
    ],
  };
}

function readStored(): StoredState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(PET_CLUB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredState;
    if (!parsed || typeof parsed !== 'object' || !parsed.profile || !Array.isArray(parsed.owned)) return null;
    return {
      profile: { ...defaultProfile(Date.now()), ...parsed.profile },
      owned: parsed.owned.filter((o) => o && typeof o.slug === 'string'),
      draws: Array.isArray(parsed.draws) ? parsed.draws : [],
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

/** Load (creating + granting the starter on first visit) and persist. */
export function loadPetClubState(nowMs = Date.now(), rng: () => number = secureRandomUnit): StoredState {
  const existing = readStored();
  if (existing) {
    const granted = grantStarter(existing, nowMs, rng);
    if (granted !== existing) writeStored(granted);
    return granted;
  }
  const created = grantStarter(
    { profile: defaultProfile(nowMs), owned: [], draws: [] },
    nowMs,
    rng,
  );
  writeStored(created);
  return created;
}

/** Test/seed hook: replace the whole stored state (used by smoke tests). */
export function savePetClubState(state: StoredState): void {
  writeStored(state);
}

export function buildView(state: StoredState, nowMs = Date.now()): PetClubViewState {
  const windowState = getVietnamWindowState(nowMs);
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
  const profile: PetClubProfileView = {
    activePetSlug: activeSlug,
    energy: decayed.energy,
    hydration: decayed.hydration,
    happiness: decayed.happiness,
    affection: p.affection,
    affectionLevel: affectionLevelInfo(p.affection),
    presenceSecondsTotal: p.presenceSecondsTotal,
    cyclePresenceSeconds: p.cyclePresenceSeconds,
    cycleCarePoints: p.cycleCarePoints,
    carePointsTotal: p.carePointsTotal,
    mysteryShards: p.mysteryShards,
    shardsForGuaranteed: SHARDS_FOR_GUARANTEED_NEW,
    pityCounter: p.pityCounter,
    careStreak: p.careStreak,
    bestStreak: p.bestStreak,
    lastCareVnDate: p.lastCareVnDate,
    claimedStreakMilestones: p.claimedStreakMilestones,
    unclaimedStreakMilestones: unclaimedStreakMilestones(p.bestStreak, p.claimedStreakMilestones),
    cooldowns: {
      feed: Math.max(0, p.lastFeedAt + CARE_ACTIONS.feed.cooldownSec - nowSec),
      drink: Math.max(0, p.lastDrinkAt + CARE_ACTIONS.drink.cooldownSec - nowSec),
      pet: Math.max(0, p.lastPetAt + CARE_ACTIONS.pet.cooldownSec - nowSec),
    },
    nextHeartbeatInSec:
      p.lastHeartbeatAt > 0
        ? Math.max(0, p.lastHeartbeatAt + HEARTBEAT_MIN_INTERVAL_SECONDS - nowSec)
        : 0,
  };
  const cycleReq = cycleRequirementsForOwnedCount(state.owned.length);
  const presenceReady = profile.cyclePresenceSeconds >= cycleReq.presenceSeconds;
  const careReady = profile.cycleCarePoints >= cycleReq.carePoints;
  const todayClaimedWindows = state.draws
    .filter(
      (d) =>
        d.vnDate === windowState.vnDate &&
        (d.windowId === 'dawn' || d.windowId === 'noon' || d.windowId === 'midnight'),
    )
    .map((d) => d.windowId as GoldenWindowId);
  return {
    window: windowState,
    todayClaimedWindows,
    profile,
    cycle: { ...cycleReq, presenceReady, careReady, ready: presenceReady && careReady },
    ownedPets: state.owned,
    totalCharacters: PET_CLUB_CHARACTERS.length,
    recentDraws: [...state.draws]
      .slice(-12)
      .reverse()
      .map((d) => ({ ...d, petName: findPetCharacter(d.petSlug)?.name ?? d.petSlug })),
    serverNowMs: nowMs,
  };
}

export function getPetClubView(nowMs = Date.now()): PetClubViewState {
  return buildView(loadPetClubState(nowMs), nowMs);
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
  let state = loadPetClubState(nowMs, rng);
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
  const vnState = getVietnamWindowState(nowMs);
  const streak = computeUpdatedStreak(p.lastCareVnDate, p.careStreak, p.bestStreak, vnState.vnDate);
  const iso = nowIso(nowMs);
  const nextProfile: StoredProfile = {
    ...p,
    activePetSlug: activeSlug,
    energy: clampStat(decayed.energy + rule.energyDelta),
    hydration: clampStat(decayed.hydration + rule.hydrationDelta),
    happiness: clampStat(decayed.happiness + rule.happinessDelta),
    affection: p.affection + rule.affectionGain,
    cycleCarePoints: p.cycleCarePoints + rule.carePoints,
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
      cyclePresenceSeconds: p.cyclePresenceSeconds + HEARTBEAT_STEP_SECONDS,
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

export type BlindBoxMode = 'window' | 'pity_shards' | 'pity_streak';

export interface BlindBoxCharacterPayload {
  slug: string;
  name: string;
  fullName: string;
  species: 'labubu' | 'pikachu';
  tier: PetRarityTier;
  tierLabel: string;
  accentColor: string;
  accentBg: string;
}

export type BlindBoxResult =
  | {
      ok: true;
      mode: BlindBoxMode;
      windowId: GoldenWindowId | 'pity_shards' | 'pity_streak';
      character: BlindBoxCharacterPayload;
      isNew: boolean;
      shardsAwarded: number;
      streakMilestoneUsed: number | null;
      state: PetClubViewState;
    }
  | {
      ok: false;
      code:
        | 'INVALID_MODE'
        | 'PASS_REQUIRED'
        | 'WINDOW_CLOSED'
        | 'WINDOW_ALREADY_CLAIMED'
        | 'CYCLE_NOT_READY'
        | 'SHARDS_NOT_ENOUGH'
        | 'NO_STREAK_TICKET'
        | 'ALL_OWNED';
      error: string;
      missingPresenceSec?: number;
      missingCarePoints?: number;
      nextWindowInSec?: number;
      nextWindowName?: string;
    };

function toCharacterPayload(entry: PetCharacterEntry): BlindBoxCharacterPayload {
  return {
    slug: entry.slug,
    name: entry.name,
    fullName: entry.fullName,
    species: entry.species,
    tier: entry.tier,
    tierLabel: RARITY_TIERS[entry.tier].label,
    accentColor: entry.accentColor,
    accentBg: entry.accentBg,
  };
}

function newDrawId(): string {
  return `pcdraw_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e9).toString(36)}`;
}

export function openBlindBox(
  modeRaw: string,
  options: { nowMs?: number; rng?: () => number; petPass?: PetPassEntitlement | null } = {},
): BlindBoxResult {
  const nowMs = options.nowMs ?? Date.now();
  const iso = nowIso(nowMs);
  const rng = options.rng ?? secureRandomUnit;
  if (modeRaw !== 'window' && modeRaw !== 'pity_shards' && modeRaw !== 'pity_streak') {
    return { ok: false, code: 'INVALID_MODE', error: 'Chế độ xé túi mù không hợp lệ.' };
  }
  const mode: BlindBoxMode = modeRaw;
  let stored = loadPetClubState(nowMs, rng);
  const p = stored.profile;
  const ownedSet = new Set(stored.owned.map((o) => o.slug));
  const windowState = getVietnamWindowState(nowMs);
  const drawId = newDrawId();

  if (mode === 'pity_shards') {
    if (p.mysteryShards < SHARDS_FOR_GUARANTEED_NEW) {
      return {
        ok: false,
        code: 'SHARDS_NOT_ENOUGH',
        error: `Cần đủ ${SHARDS_FOR_GUARANTEED_NEW} Mảnh Hộp Bí Ẩn (hiện có ${p.mysteryShards}).`,
      };
    }
    const picked = rollGuaranteedNewCharacter(ownedSet, rng);
    if (!picked) {
      return { ok: false, code: 'ALL_OWNED', error: 'Bạn đã sưu tập trọn bộ nhân vật Labubu & Pikachu!' };
    }
    stored = {
      profile: { ...p, mysteryShards: p.mysteryShards - SHARDS_FOR_GUARANTEED_NEW, pityCounter: 0, updatedAt: iso },
      owned: [
        ...stored.owned,
        { slug: picked.slug, obtainedVia: 'pity_shards', copies: 1, affection: 0, unlockedAt: iso, lastInteractedAt: iso },
      ],
      draws: [
        ...stored.draws,
        {
          id: drawId,
          vnDate: windowState.vnDate,
          windowId: 'pity_shards',
          petSlug: picked.slug,
          rarityTier: picked.tier,
          isNew: true,
          shardsAwarded: 0,
          createdAt: iso,
        },
      ],
    };
    writeStored(stored);
    return {
      ok: true,
      mode,
      windowId: 'pity_shards',
      character: toCharacterPayload(picked),
      isNew: true,
      shardsAwarded: 0,
      streakMilestoneUsed: null,
      state: buildView(stored, nowMs),
    };
  }

  if (mode === 'pity_streak') {
    const available = unclaimedStreakMilestones(p.bestStreak, p.claimedStreakMilestones);
    if (available.length === 0) {
      return {
        ok: false,
        code: 'NO_STREAK_TICKET',
        error: 'Chưa có vé thưởng chuỗi chăm sóc (đạt 3 / 7 / 14 ngày liên tiếp để mở).',
      };
    }
    const picked = rollGuaranteedNewCharacter(ownedSet, rng);
    if (!picked) {
      return { ok: false, code: 'ALL_OWNED', error: 'Bạn đã sưu tập trọn bộ nhân vật Labubu & Pikachu!' };
    }
    const milestoneUsed = available[0];
    stored = {
      profile: {
        ...p,
        claimedStreakMilestones: [...p.claimedStreakMilestones, milestoneUsed].sort((a, b) => a - b),
        pityCounter: 0,
        updatedAt: iso,
      },
      owned: [
        ...stored.owned,
        { slug: picked.slug, obtainedVia: 'pity_streak', copies: 1, affection: 0, unlockedAt: iso, lastInteractedAt: iso },
      ],
      draws: [
        ...stored.draws,
        {
          id: drawId,
          vnDate: windowState.vnDate,
          windowId: 'pity_streak',
          petSlug: picked.slug,
          rarityTier: picked.tier,
          isNew: true,
          shardsAwarded: 0,
          createdAt: iso,
        },
      ],
    };
    writeStored(stored);
    return {
      ok: true,
      mode,
      windowId: 'pity_streak',
      character: toCharacterPayload(picked),
      isNew: true,
      shardsAwarded: 0,
      streakMilestoneUsed: milestoneUsed,
      state: buildView(stored, nowMs),
    };
  }

  if (!windowState.activeWindow) {
    return {
      ok: false,
      code: 'WINDOW_CLOSED',
      error: `Chưa tới khung giờ vàng. Khung kế tiếp: ${windowState.nextWindow.name} (${windowState.nextWindow.timeRangeLabel} giờ VN).`,
      nextWindowInSec: windowState.nextWindowInSec,
      nextWindowName: windowState.nextWindow.name,
    };
  }
  const activeWin = windowState.activeWindow;
  const viewBefore = buildView(stored, nowMs);
  if (viewBefore.todayClaimedWindows.includes(activeWin.id)) {
    return {
      ok: false,
      code: 'WINDOW_ALREADY_CLAIMED',
      error: `Bạn đã xé ${activeWin.name} hôm nay rồi. Hẹn khung kế tiếp: ${windowState.nextWindow.name} (${windowState.nextWindow.timeRangeLabel}).`,
      nextWindowInSec: windowState.nextWindowInSec,
      nextWindowName: windowState.nextWindow.name,
    };
  }
  if (
    !isPetPassActive(options.petPass ?? null, nowMs) &&
    viewBefore.todayClaimedWindows.length >= FREE_WINDOW_PULLS_PER_DAY
  ) {
    return {
      ok: false,
      code: 'PASS_REQUIRED',
      error: 'Gói Free đã xé lượt hôm nay. Mở VIP Care Pass để xé đủ 3 khung giờ vàng mỗi ngày.',
    };
  }
  const cycleReq = cycleRequirementsForOwnedCount(stored.owned.length);
  const missingPresenceSec = Math.max(0, cycleReq.presenceSeconds - p.cyclePresenceSeconds);
  const missingCarePoints = Math.max(0, cycleReq.carePoints - p.cycleCarePoints);
  if (missingPresenceSec > 0 || missingCarePoints > 0) {
    return {
      ok: false,
      code: 'CYCLE_NOT_READY',
      error: 'Chưa đủ điều kiện chu kỳ chuồng nuôi để xé túi mù khung giờ này.',
      missingPresenceSec,
      missingCarePoints,
    };
  }

  const rolled = rollBlindBoxCharacter(activeWin.id, rng);
  const isNew = !ownedSet.has(rolled.slug);
  const shardsAwarded = isNew ? 0 : RARITY_TIERS[rolled.tier].duplicateShards;
  const draw: DrawRecord = {
    id: drawId,
    vnDate: windowState.vnDate,
    windowId: activeWin.id,
    petSlug: rolled.slug,
    rarityTier: rolled.tier,
    isNew,
    shardsAwarded,
    createdAt: iso,
  };
  if (isNew) {
    stored = {
      profile: { ...p, cyclePresenceSeconds: 0, cycleCarePoints: 0, pityCounter: 0, updatedAt: iso },
      owned: [
        ...stored.owned,
        { slug: rolled.slug, obtainedVia: 'blindbox', copies: 1, affection: 0, unlockedAt: iso, lastInteractedAt: iso },
      ],
      draws: [...stored.draws, draw],
    };
  } else {
    stored = {
      profile: {
        ...p,
        cyclePresenceSeconds: 0,
        cycleCarePoints: 0,
        mysteryShards: p.mysteryShards + shardsAwarded,
        pityCounter: p.pityCounter + 1,
        updatedAt: iso,
      },
      owned: stored.owned.map((o) =>
        o.slug === rolled.slug ? { ...o, copies: o.copies + 1, lastInteractedAt: iso } : o,
      ),
      draws: [...stored.draws, draw],
    };
  }
  writeStored(stored);
  return {
    ok: true,
    mode,
    windowId: activeWin.id,
    character: toCharacterPayload(rolled),
    isNew,
    shardsAwarded,
    streakMilestoneUsed: null,
    state: buildView(stored, nowMs),
  };
}
