/**
 * Engine toán học thuần cho /pet-club:
 * - Khung giờ vàng xé túi mù theo giờ Việt Nam UTC+7 (07:00–08:00, 12:00–13:00, 00:00–01:00).
 * - Chu kỳ tích lũy thời gian trong chuồng + điểm chăm sóc để mở khóa tuần tự.
 * - Xác suất biến thiên (Variable Ratio) + cơ chế Mảnh Hộp Bí Ẩn (Pity) & Chuỗi Streak 3/7/14 ngày.
 */

import {
  PET_CLUB_CHARACTERS,
  RARITY_TIERS,
  charactersByTier,
  type PetCharacterEntry,
  type PetRarityTier,
} from "./catalog";

export const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export type GoldenWindowId = "midnight" | "dawn" | "noon";

export interface GoldenWindowSpec {
  id: GoldenWindowId;
  name: string;
  shortLabel: string;
  startHour: number;
  endHour: number;
  timeRangeLabel: string;
  secretBoost: boolean;
  highlightNote: string;
}

/** 3 khung giờ vàng mỗi ngày (UTC+7). */
export const GOLDEN_WINDOWS: readonly GoldenWindowSpec[] = [
  {
    id: "dawn",
    name: "Túi mù Bình Minh",
    shortLabel: "Bình Minh",
    startHour: 7,
    endHour: 8,
    timeRangeLabel: "07:00 – 08:00",
    secretBoost: false,
    highlightNote: "Khởi động ngày mới · mở khóa chu kỳ sáng",
  },
  {
    id: "noon",
    name: "Túi mù Giữa Trưa",
    shortLabel: "Giữa Trưa",
    startHour: 12,
    endHour: 13,
    timeRangeLabel: "12:00 – 13:00",
    secretBoost: false,
    highlightNote: "Giờ nghỉ trưa · tích lũy mảnh hộp",
  },
  {
    id: "midnight",
    name: "Túi mù Nửa Đêm",
    shortLabel: "Nửa Đêm · 2× Secret",
    startHour: 0,
    endHour: 1,
    timeRangeLabel: "00:00 – 01:00",
    secretBoost: true,
    highlightNote: "Tăng gấp đôi xác suất Secret (6% → 12%)",
  },
] as const;

export interface VietnamWindowState {
  vnDate: string;
  vnTimeLabel: string;
  hour: number;
  minute: number;
  second: number;
  activeWindow: GoldenWindowSpec | null;
  activeWindowRemainingSec: number;
  nextWindow: GoldenWindowSpec;
  nextWindowInSec: number;
  nextWindowAtIso: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Chuyển mốc Unix ms sang ngày/giờ Việt Nam UTC+7 và tính khung giờ vàng hiện tại / kế tiếp. */
export function getVietnamWindowState(nowMs: number): VietnamWindowState {
  const shifted = new Date(nowMs + VN_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();

  const vnDate = `${year}-${pad2(month)}-${pad2(day)}`;
  const vnTimeLabel = `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`;
  const secOfDay = hour * 3600 + minute * 60 + second;

  const sortedByHour: GoldenWindowSpec[] = [
    GOLDEN_WINDOWS[2], // 00:00
    GOLDEN_WINDOWS[0], // 07:00
    GOLDEN_WINDOWS[1], // 12:00
  ];

  let activeWindow: GoldenWindowSpec | null = null;
  let activeWindowRemainingSec = 0;

  for (const win of sortedByHour) {
    const startSec = win.startHour * 3600;
    const endSec = win.endHour * 3600;
    const inWindow =
      secOfDay >= startSec &&
      secOfDay < endSec;
    if (inWindow) {
      activeWindow = win;
      activeWindowRemainingSec = Math.max(1, endSec - secOfDay);
      break;
    }
  }

  let nextWindow: GoldenWindowSpec = sortedByHour[0];
  let nextWindowInSec = 86400 - secOfDay;
  for (const win of sortedByHour) {
    const startSec = win.startHour * 3600;
    if (startSec > secOfDay) {
      nextWindow = win;
      nextWindowInSec = startSec - secOfDay;
      break;
    }
  }

  const nextWindowAtIso = new Date(nowMs + nextWindowInSec * 1000).toISOString();

  return {
    vnDate,
    vnTimeLabel,
    hour,
    minute,
    second,
    activeWindow,
    activeWindowRemainingSec,
    nextWindow,
    nextWindowInSec,
    nextWindowAtIso,
  };
}

export function previousVnDate(vnDate: string): string {
  const [y, m, d] = vnDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1) - 86400_000);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export const STREAK_MILESTONES = [3, 7, 14] as const;
export const SHARDS_FOR_GUARANTEED_NEW = 100;
export const HEARTBEAT_STEP_SECONDS = 60;
export const HEARTBEAT_MIN_INTERVAL_SECONDS = 50;

export type CareActionType = "feed" | "drink" | "pet";

export interface CareActionRule {
  id: CareActionType;
  label: string;
  statLabel: string;
  cooldownSec: number;
  energyDelta: number;
  hydrationDelta: number;
  happinessDelta: number;
  carePoints: number;
  affectionGain: number;
  mood: "happy" | "heart" | "shy" | "music";
  reactionsLabubu: readonly string[];
  reactionsPikachu: readonly string[];
}

export const CARE_ACTIONS: Record<CareActionType, CareActionRule> = {
  feed: {
    id: "feed",
    label: "Cho ăn",
    statLabel: "Năng lượng",
    cooldownSec: 30,
    energyDelta: 18,
    hydrationDelta: 2,
    happinessDelta: 4,
    carePoints: 10,
    affectionGain: 6,
    mood: "happy",
    reactionsLabubu: ["Ngon quá! Chomp chomp!", "No bụng rồi, cảm ơn bạn!", "Bánh giòn tan luôn!"],
    reactionsPikachu: ["Pika! Quả mọng ngon quá!", "Đầy năng lượng sét rồi!", "Pika-pi~ thêm chút nữa!"],
  },
  drink: {
    id: "drink",
    label: "Cho uống",
    statLabel: "Sức sống",
    cooldownSec: 30,
    energyDelta: 2,
    hydrationDelta: 20,
    happinessDelta: 4,
    carePoints: 10,
    affectionGain: 6,
    mood: "music",
    reactionsLabubu: ["Mát lành quá đi!", "Uống xong tỉnh táo liền!", "Nước mật rừng thơm quá!"],
    reactionsPikachu: ["Pika~ mát lạnh sảng khoái!", "Sức sống dâng tràn rồi!", "Tia điện sáng bừng luôn!"],
  },
  pet: {
    id: "pet",
    label: "Nựng / Vuốt ve",
    statLabel: "Hạnh phúc",
    cooldownSec: 15,
    energyDelta: 0,
    hydrationDelta: 0,
    happinessDelta: 16,
    carePoints: 8,
    affectionGain: 8,
    mood: "heart",
    reactionsLabubu: ["Hihi thích quá, vuốt nữa đi!", "Đỏ mặt rồi nè~", "Cảm giác thân thiết tăng vọt!"],
    reactionsPikachu: ["Pika-chuuu~ ấm áp quá!", "Vẫy đuôi tia chớp mừng rỡ!", "Tím mắt vì quá vui luôn!"],
  },
};

export interface CycleRequirement {
  presenceSeconds: number;
  carePoints: number;
  cycleNumber: number;
}

/**
 * Điều kiện mở khóa tuần tự cho lượt xé túi mù kế tiếp:
 * tăng dần nhẹ theo số bé đã sở hữu, đảm bảo user thực sự ở lại chuồng và chăm bé.
 */
export function cycleRequirementsForOwnedCount(ownedCount: number): CycleRequirement {
  const safeOwned = Math.max(0, Math.min(PET_CLUB_CHARACTERS.length, Math.floor(ownedCount)));
  const tierStep = Math.floor(Math.max(0, safeOwned - 1) / 2);
  const presenceSeconds = Math.min(600, 180 + tierStep * 60); // 3 phút → tối đa 10 phút
  const carePoints = Math.min(90, 30 + tierStep * 10); // 30 → tối đa 90 điểm chăm sóc
  return {
    presenceSeconds,
    carePoints,
    cycleNumber: safeOwned + 1,
  };
}

export interface PetVitals {
  energy: number;
  hydration: number;
  happiness: number;
}

/** Suy giảm tự nhiên nhẹ theo giờ (không tụt dưới 15 để giữ cảm giác dễ thương, khuyến khích quay lại). */
export function applyStatDecay(vitals: PetVitals, lastDecayAtSec: number, nowSec: number): PetVitals {
  if (!lastDecayAtSec || nowSec <= lastDecayAtSec) {
    return {
      energy: clampStat(vitals.energy),
      hydration: clampStat(vitals.hydration),
      happiness: clampStat(vitals.happiness),
    };
  }
  const elapsedHours = Math.floor((nowSec - lastDecayAtSec) / 3600);
  if (elapsedHours <= 0) {
    return {
      energy: clampStat(vitals.energy),
      hydration: clampStat(vitals.hydration),
      happiness: clampStat(vitals.happiness),
    };
  }
  return {
    energy: Math.max(15, clampStat(vitals.energy) - elapsedHours * 2),
    hydration: Math.max(15, clampStat(vitals.hydration) - elapsedHours * 2),
    happiness: Math.max(15, clampStat(vitals.happiness) - elapsedHours),
  };
}

export function clampStat(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

export interface AffectionLevelInfo {
  level: number;
  title: string;
  currentInLevel: number;
  nextThreshold: number;
  progressPct: number;
}

const AFFECTION_TITLES = [
  "Mới làm quen",
  "Bạn cùng chuồng",
  "Thân thiết",
  "Tri kỷ pixel",
  "Gắn kết tuyệt đối",
] as const;

export function affectionLevelInfo(affection: number): AffectionLevelInfo {
  const safe = Math.max(0, Math.floor(affection));
  const step = 120;
  const level = Math.floor(safe / step) + 1;
  const currentInLevel = safe % step;
  const titleIndex = Math.min(AFFECTION_TITLES.length - 1, level - 1);
  return {
    level,
    title: AFFECTION_TITLES[titleIndex],
    currentInLevel,
    nextThreshold: step,
    progressPct: Math.min(100, Math.round((currentInLevel / step) * 100)),
  };
}

export function computeUpdatedStreak(
  lastCareVnDate: string | null,
  currentStreak: number,
  bestStreak: number,
  todayVnDate: string,
): { careStreak: number; bestStreak: number; lastCareVnDate: string } {
  if (lastCareVnDate === todayVnDate) {
    const safeStreak = Math.max(1, currentStreak);
    return {
      careStreak: safeStreak,
      bestStreak: Math.max(bestStreak, safeStreak),
      lastCareVnDate: todayVnDate,
    };
  }
  const yesterday = previousVnDate(todayVnDate);
  const nextStreak = lastCareVnDate === yesterday ? Math.max(1, currentStreak) + 1 : 1;
  return {
    careStreak: nextStreak,
    bestStreak: Math.max(bestStreak, nextStreak),
    lastCareVnDate: todayVnDate,
  };
}

/** Danh sách mốc streak (3 / 7 / 14 ngày) đã đạt nhưng chưa nhận vé Xé Túi Chắc Chắn Ra Bé Mới. */
export function unclaimedStreakMilestones(
  bestStreak: number,
  claimed: readonly number[],
): number[] {
  const claimedSet = new Set(claimed);
  return STREAK_MILESTONES.filter((m) => bestStreak >= m && !claimedSet.has(m));
}

/** RNG an toàn bằng Web Crypto của trình duyệt. */
export function secureRandomUnit(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 4294967296;
}

/** Chọn ngẫu nhiên 01 bé khởi đầu thuộc nhóm Common khi vừa mua gói VIP Care Pass. */
export function pickStarterCharacter(rng: () => number = secureRandomUnit): PetCharacterEntry {
  const commons = charactersByTier("common");
  const idx = Math.min(commons.length - 1, Math.floor(Math.max(0, Math.min(0.999999, rng())) * commons.length));
  return commons[idx];
}

/** Quay túi mù theo tỷ lệ toán học; khung `midnight` (00:00–01:00) tăng gấp đôi xác suất Secret. */
export function rollBlindBoxCharacter(
  windowId: GoldenWindowId,
  rng: () => number = secureRandomUnit,
): PetCharacterEntry {
  const isMidnight = windowId === "midnight";
  const secretCutoff = isMidnight ? RARITY_TIERS.secret.midnightRatePct : RARITY_TIERS.secret.normalRatePct;
  const rareCutoff = secretCutoff + (isMidnight ? RARITY_TIERS.rare.midnightRatePct : RARITY_TIERS.rare.normalRatePct);

  const rollPct = Math.max(0, Math.min(0.999999, rng())) * 100;
  let tier: PetRarityTier = "common";
  if (rollPct < secretCutoff) tier = "secret";
  else if (rollPct < rareCutoff) tier = "rare";

  const pool = charactersByTier(tier);
  const subRoll = Math.max(0, Math.min(0.999999, rng()));
  const idx = Math.min(pool.length - 1, Math.floor(subRoll * pool.length));
  return pool[idx];
}

/**
 * Xé Túi Mù Chắc Chắn Ra Bé Mới (Pity Mảnh Hộp hoặc Mốc Streak 3/7/14 ngày):
 * ưu tiên theo bậc độ hiếm còn thiếu (Common → Rare → Secret theo trọng số ưu tiên cao hơn khi càng về cuối),
 * đảm bảo 100% không trùng nếu user chưa đủ 18 bé.
 */
export function rollGuaranteedNewCharacter(
  ownedSlugs: ReadonlySet<string>,
  rng: () => number = secureRandomUnit,
): PetCharacterEntry | null {
  const unowned = PET_CLUB_CHARACTERS.filter((c) => !ownedSlugs.has(c.slug));
  if (unowned.length === 0) return null;

  // Ưu tiên phân bổ theo bậc độ hiếm: Secret được trọng số cao nhất trong lượt bảo hiểm, kế đến Rare, rồi Common.
  const tierWeight: Record<PetRarityTier, number> = {
    secret: 45,
    rare: 35,
    common: 20,
  };

  const availableTiers = (["secret", "rare", "common"] as const).filter((tier) =>
    unowned.some((c) => c.tier === tier),
  );
  const totalWeight = availableTiers.reduce((sum, tier) => sum + tierWeight[tier], 0);
  const pickWeight = Math.max(0, Math.min(0.999999, rng())) * totalWeight;

  let chosenTier: PetRarityTier = availableTiers[0];
  let acc = 0;
  for (const tier of availableTiers) {
    acc += tierWeight[tier];
    if (pickWeight < acc) {
      chosenTier = tier;
      break;
    }
  }

  const pool = unowned.filter((c) => c.tier === chosenTier);
  const idx = Math.min(pool.length - 1, Math.floor(Math.max(0, Math.min(0.999999, rng())) * pool.length));
  return pool[idx];
}

export function formatCountdownHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}
