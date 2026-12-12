/**
 * Engine toán học thuần cho /pet-club:
 * - Ngày Việt Nam UTC+7 cho chuỗi chăm sóc (streak).
 * - Hành động chăm sóc, suy giảm chỉ số, độ thân thiết.
 * Việc mở khóa bé hoàn toàn miễn phí theo mốc retention time của Word Break
 * (xem `petMilestoneMinutes` trong catalog.ts) — không có bốc thăm ngẫu nhiên.
 */

export const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export interface VietnamClockState {
  vnDate: string;
  vnTimeLabel: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Chuyển mốc Unix ms sang ngày/giờ Việt Nam UTC+7. */
export function getVietnamClock(nowMs: number): VietnamClockState {
  const shifted = new Date(nowMs + VN_OFFSET_MS);
  const vnDate = `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
  const vnTimeLabel = `${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}:${pad2(shifted.getUTCSeconds())}`;
  return { vnDate, vnTimeLabel };
}

export function previousVnDate(vnDate: string): string {
  const [y, m, d] = vnDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1) - 86400_000);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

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

/** RNG an toàn bằng Web Crypto của trình duyệt. */
export function secureRandomUnit(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 4294967296;
}
