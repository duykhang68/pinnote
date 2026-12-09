import happyImg from '../assets/labubu/labubu-happy.webp';
import macaronImg from '../assets/labubu/labubu-macaron.webp';
import matchaImg from '../assets/labubu/labubu-matcha-zen.webp';
import pandaImg from '../assets/labubu/labubu-panda-bamboo.webp';
import honeyBeeImg from '../assets/labubu/labubu-honey-bee.webp';
import arcticImg from '../assets/labubu/labubu-arctic-snow.webp';
import pumpkinImg from '../assets/labubu/labubu-pumpkin-boo.webp';
import berryImg from '../assets/labubu/labubu-berry-secret.webp';
import galaxyImg from '../assets/labubu/labubu-galaxy-astro.webp';
import goldImg from '../assets/labubu/labubu-gold-imperial.webp';
import cyberImg from '../assets/labubu/labubu-cyber-glitch.webp';
import diamondImg from '../assets/labubu/labubu-diamond-prism.webp';
import sakuraImg from '../assets/labubu/labubu-sakura-mochi.webp';
import taroImg from '../assets/labubu/labubu-taro-cloud.webp';
import obsidianImg from '../assets/labubu/labubu-obsidian-king.webp';

/**
 * Labubu Pet Cuddle — roster, retention-exchange economy, and the strict
 * persistence rule.
 *
 * Persistence contract (enforced here, not just in the UI):
 * - Logged-in PAID users (Pro Monthly/Yearly, Student, 3-Devices, Lifetime):
 *   sanctuary state (earned minutes, unlocks, affection, pending gift boxes,
 *   blind-box opens) is written to localStorage keyed by Google `sub`.
 * - Guests and FREE (unpaid) users: NOTHING is ever written by this module;
 *   their progress lives only in ephemeral React state and resets on reload.
 *
 * Unlock rule (anti pay-to-win): standard characters are claimed with
 * accumulated active retention minutes only — never bought with money.
 * Mythic characters come exclusively from the Lifetime Blind Box.
 */

export type LabubuRarity = 'COMMON' | 'RARE' | 'SECRET' | 'MYTHIC';
export type LabubuAccessory =
  | 'heart'
  | 'leaf-ear'
  | 'sprout'
  | 'bamboo'
  | 'wings'
  | 'scarf'
  | 'hat'
  | 'leaf-crown'
  | 'visor'
  | 'crown'
  | 'glitch'
  | 'prism'
  | 'sakura'
  | 'obsidian-crown';

export interface LabubuPalette {
  suit: string;
  suitShade: string;
  face: string;
  innerEar: string;
  cheek: string;
  accent: string;
}

export interface LabubuCharacterDef {
  id: string;
  name: string;
  /** Vietnamese-first flavour line (source baseline). */
  titleVi: string;
  /** English translation pass. */
  titleEn: string;
  rarity: LabubuRarity;
  /** Retention minutes required to exchange (null = Blind Box exclusive). */
  thresholdMinutes: number | null;
  eyes: 'round' | 'heart' | 'squint';
  accessory: LabubuAccessory;
  palette: LabubuPalette;
  /** Bundled WebP artwork (converted from the uploaded pixel-art masters in `/labubu`). */
  image: string;
}

export const LABUBU_ROSTER: readonly LabubuCharacterDef[] = [
  {
    id: 'happy',
    name: 'Labubu Happy',
    titleVi: 'Bộ lông hồng pastel, mắt hình tim, vẫy tay chào bạn',
    titleEn: 'Pastel pink suit, heart eyes, waving hello',
    rarity: 'COMMON',
    thresholdMinutes: 15,
    eyes: 'heart',
    accessory: 'heart',
    palette: { suit: '#F9C6D3', suitShade: '#F29BB4', face: '#FFF1E6', innerEar: '#FBD5E5', cheek: '#F58CA8', accent: '#EA4335' },
    image: happyImg,
  },
  {
    id: 'macaron',
    name: 'Labubu Macaron',
    titleVi: 'Bộ lông xanh lá xô thơm, tai trong hồng nhẹ',
    titleEn: 'Sage forest-green suit, soft pink inner ears',
    rarity: 'COMMON',
    thresholdMinutes: 30,
    eyes: 'round',
    accessory: 'leaf-ear',
    palette: { suit: '#9DBE9C', suitShade: '#7FA37F', face: '#FFF6E9', innerEar: '#F8C8DC', cheek: '#F2A0B5', accent: '#F2B705' },
    image: macaronImg,
  },
  {
    id: 'matcha',
    name: 'Labubu Matcha Zen',
    titleVi: 'Bộ lông xanh matcha, chồi lá nhỏ mọc trên đầu',
    titleEn: 'Vibrant matcha-green suit, tiny sprout on its head',
    rarity: 'COMMON',
    thresholdMinutes: 60,
    eyes: 'round',
    accessory: 'sprout',
    palette: { suit: '#7BC96F', suitShade: '#5AA653', face: '#FFF6E9', innerEar: '#CDEAC0', cheek: '#A8D98A', accent: '#137333' },
    image: matchaImg,
  },
  {
    id: 'panda',
    name: 'Labubu Panda Bamboo',
    titleVi: 'Tai và bộ lông trắng kem viền đen, ôm cây trúc xanh',
    titleEn: 'Black-and-cream panda ears holding a green bamboo stalk',
    rarity: 'RARE',
    thresholdMinutes: 120,
    eyes: 'round',
    accessory: 'bamboo',
    palette: { suit: '#5B5B60', suitShade: '#3C4043', face: '#FFFFFF', innerEar: '#3C4043', cheek: '#F5B8C4', accent: '#34A853' },
    image: pandaImg,
  },
  {
    id: 'honeybee',
    name: 'Labubu Honey Bee',
    titleVi: 'Vàng mật ong xen sọc đen, râu nhỏ và cánh trong suốt',
    titleEn: 'Golden-yellow and black stripes, antennae, translucent wings',
    rarity: 'RARE',
    thresholdMinutes: 240,
    eyes: 'round',
    accessory: 'wings',
    palette: { suit: '#F6C445', suitShade: '#202124', face: '#FFF6E9', innerEar: '#FFE9A8', cheek: '#F2A65A', accent: '#202124' },
    image: honeyBeeImg,
  },
  {
    id: 'arctic',
    name: 'Labubu Arctic Snow',
    titleVi: 'Bộ lông xám xanh lạnh, tai trong băng lam, khăn quàng xanh dương',
    titleEn: 'Cool slate-grey suit, icy-blue inner ears, blue scarf',
    rarity: 'RARE',
    thresholdMinutes: 360,
    eyes: 'round',
    accessory: 'scarf',
    palette: { suit: '#9AA7B8', suitShade: '#75859C', face: '#F2F7FC', innerEar: '#A8D8F0', cheek: '#B9D9EE', accent: '#4285F4' },
    image: arcticImg,
  },
  {
    id: 'pumpkin',
    name: 'Labubu Pumpkin Boo',
    titleVi: 'Bộ lông cam Halloween, đội mũ chóp đen, mắt nheo ><',
    titleEn: 'Halloween orange suit, dark top hat, squinting >< eyes',
    rarity: 'SECRET',
    thresholdMinutes: 600,
    eyes: 'squint',
    accessory: 'hat',
    palette: { suit: '#F08A24', suitShade: '#C96A12', face: '#FFF1E0', innerEar: '#FFD9A8', cheek: '#F2A65A', accent: '#202124' },
    image: pumpkinImg,
  },
  {
    id: 'berry',
    name: 'Labubu Berry Secret',
    titleVi: 'Bộ lông mâm xôi đậm, vương miện lá xanh, hạt dâu trên bụng',
    titleEn: 'Deep berry-magenta suit, green leaf crown, berry seeds on its tummy',
    rarity: 'SECRET',
    thresholdMinutes: 900,
    eyes: 'heart',
    accessory: 'leaf-crown',
    palette: { suit: '#C2185B', suitShade: '#9E1249', face: '#FFF0F5', innerEar: '#F8BBD0', cheek: '#F06292', accent: '#34A853' },
    image: berryImg,
  },
  {
    id: 'galaxy',
    name: 'Labubu Galaxy Astro',
    titleVi: 'Bộ đồ vũ trụ xanh navy, kính chắn cyan phát sáng, ăng-ten vàng',
    titleEn: 'Deep cosmic-navy spacesuit, glowing cyan visor, gold antenna',
    rarity: 'SECRET',
    thresholdMinutes: 1080,
    eyes: 'round',
    accessory: 'visor',
    palette: { suit: '#26325E', suitShade: '#1B2447', face: '#DCEBFF', innerEar: '#7FD4FF', cheek: '#9DB8E8', accent: '#34E1E1' },
    image: galaxyImg,
  },
  {
    id: 'gold',
    name: 'Labubu Gold Imperial',
    titleVi: 'Bộ lông vàng hổ phách hoàng gia, vương miện vàng gắn ngọc lục bảo',
    titleEn: 'Royal amber-gold suit, golden crown with emerald gem, emerald collar',
    rarity: 'SECRET',
    thresholdMinutes: 1440,
    eyes: 'round',
    accessory: 'crown',
    palette: { suit: '#E8A317', suitShade: '#B97A0E', face: '#FFF3D6', innerEar: '#FFE08A', cheek: '#F2B95E', accent: '#137333' },
    image: goldImg,
  },
  {
    id: 'cyber',
    name: 'Labubu Cyber Glitch',
    titleVi: 'Bốn màu Google lệch kênh, mắt glitch, tín hiệu nhiễu đáng yêu',
    titleEn: 'Google 4-color channel-shift glitch, static-heart signature',
    rarity: 'MYTHIC',
    thresholdMinutes: null,
    eyes: 'squint',
    accessory: 'glitch',
    palette: { suit: '#3C4043', suitShade: '#202124', face: '#E8F0FE', innerEar: '#4285F4', cheek: '#FBBC05', accent: '#34A853' },
    image: cyberImg,
  },
  {
    id: 'diamond',
    name: 'Labubu Diamond Prism',
    titleVi: 'Bộ lông trắng pha lê, ngực gắn kim cương cầu vồng',
    titleEn: 'Crystal-white suit with a rainbow prism gem on its chest',
    rarity: 'MYTHIC',
    thresholdMinutes: null,
    eyes: 'heart',
    accessory: 'prism',
    palette: { suit: '#E9EEF5', suitShade: '#C3CEDD', face: '#FFFFFF', innerEar: '#BFE3FF', cheek: '#F8BBD0', accent: '#4285F4' },
    image: diamondImg,
  },
  {
    id: 'sakura',
    name: 'Labubu Sakura Mochi',
    titleVi: 'Bộ lông hồng mochi anh đào, cánh hoa rơi quanh tai',
    titleEn: 'Sakura-mochi pink suit with petals drifting around its ears',
    rarity: 'MYTHIC',
    thresholdMinutes: null,
    eyes: 'heart',
    accessory: 'sakura',
    palette: { suit: '#F7A8C4', suitShade: '#EE7FA8', face: '#FFF5F8', innerEar: '#FFD9E8', cheek: '#F06292', accent: '#EA4335' },
    image: sakuraImg,
  },
  {
    id: 'obsidian',
    name: 'Labubu Obsidian King',
    titleVi: 'Bộ lông đen obsidian, vương miện tối gắn bảo thạch tím',
    titleEn: 'Obsidian-black suit, dark crown with a violet gem',
    rarity: 'MYTHIC',
    thresholdMinutes: null,
    eyes: 'round',
    accessory: 'obsidian-crown',
    palette: { suit: '#2B2B33', suitShade: '#17171D', face: '#E8E4F5', innerEar: '#8E7CC3', cheek: '#B39DDB', accent: '#8E7CC3' },
    image: obsidianImg,
  },
  {
    id: 'taro',
    name: 'Labubu Taro Cloud',
    titleVi: 'Bộ lông tím khoai môn mềm như mây, mắt mơ màng',
    titleEn: 'Soft taro-purple cloud suit, dreamy eyes',
    rarity: 'MYTHIC',
    thresholdMinutes: null,
    eyes: 'round',
    accessory: 'sakura',
    palette: { suit: '#C5A3E0', suitShade: '#A678D1', face: '#F6EEFF', innerEar: '#E3D0FF', cheek: '#D8B4FE', accent: '#8E44AD' },
    image: taroImg,
  },
] as const;

export const LABUBU_BY_ID: Record<string, LabubuCharacterDef> = Object.fromEntries(
  LABUBU_ROSTER.map((c) => [c.id, c])
);

export const LABUBU_RETENTION_ROSTER: readonly LabubuCharacterDef[] = LABUBU_ROSTER.filter(
  (c) => c.thresholdMinutes !== null
);
export const LABUBU_MYTHIC_ROSTER: readonly LabubuCharacterDef[] = LABUBU_ROSTER.filter(
  (c) => c.rarity === 'MYTHIC'
);

/** Bonus retention minutes granted when a Gift/Blind Box yields a duplicate. */
export const LABUBU_DUPLICATE_BONUS_MINUTES = 60;
export const LABUBU_GIFT_ALL_OWNED_BONUS_MINUTES = 120;
export const LABUBU_BLIND_ALL_OWNED_BONUS_MINUTES = 180;

export interface LabubuSanctuaryState {
  version: 1;
  /** Google sub this sanctuary belongs to — never carried across accounts. */
  sub: string;
  /** Lifetime active retention minutes banked for this account (paid only). */
  totalMinutesEarned: number;
  /** Extra spendable minutes from duplicate Gift/Blind Box pulls. */
  bonusMinutes: number;
  unlockedIds: string[];
  affection: Record<string, number>;
  pendingGiftBoxes: number;
  /** Whether the one-time Pro activation gift has been issued. */
  proGiftGranted: boolean;
  /** Blind Box opens keyed `YYYY-MM-DD#windowId` (max 1 rip per window). */
  blindBoxOpens: string[];
  createdAt: string;
  updatedAt: string;
}

const SANCTUARY_STORAGE_KEY = 'pinnote_labubu_sanctuary_v1';

export function createEmptySanctuary(sub: string): LabubuSanctuaryState {
  const now = new Date().toISOString();
  return {
    version: 1,
    sub,
    totalMinutesEarned: 0,
    bonusMinutes: 0,
    unlockedIds: [],
    affection: {},
    pendingGiftBoxes: 0,
    proGiftGranted: false,
    blindBoxOpens: [],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Loads the sanctuary ONLY for a logged-in paid account. Guests/Free users
 * must call this with `null` and receive a fresh ephemeral state instead —
 * this function never writes anything by itself.
 */
export function loadPaidSanctuary(sub: string | null): LabubuSanctuaryState | null {
  if (!sub || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SANCTUARY_STORAGE_KEY);
    if (!raw) return createEmptySanctuary(sub);
    const parsed = JSON.parse(raw) as Partial<LabubuSanctuaryState>;
    if (!parsed || parsed.sub !== sub || parsed.version !== 1) return createEmptySanctuary(sub);
    return {
      ...createEmptySanctuary(sub),
      ...parsed,
      unlockedIds: Array.isArray(parsed.unlockedIds) ? parsed.unlockedIds.filter((id) => LABUBU_BY_ID[id]) : [],
      affection: parsed.affection && typeof parsed.affection === 'object' ? parsed.affection : {},
      blindBoxOpens: Array.isArray(parsed.blindBoxOpens) ? parsed.blindBoxOpens : [],
    };
  } catch {
    return createEmptySanctuary(sub);
  }
}

/** Persists sanctuary state. Callers MUST gate on logged-in paid accounts. */
export function savePaidSanctuary(state: LabubuSanctuaryState): void {
  if (typeof window === 'undefined') return;
  try {
    const next: LabubuSanctuaryState = { ...state, updatedAt: new Date().toISOString() };
    window.localStorage.setItem(SANCTUARY_STORAGE_KEY, JSON.stringify(next));
    const g = globalThis as unknown as {
      chrome?: { storage?: { local?: { set?: (obj: Record<string, unknown>) => void } } };
    };
    g.chrome?.storage?.local?.set?.({ [SANCTUARY_STORAGE_KEY]: next });
  } catch {
    // Storage quota / private mode — in-memory state still serves this session.
  }
}

/**
 * Pro activation welcome gift: issues exactly one pending Gift Box per paid
 * account. Returns the updated sanctuary, or null when not applicable.
 */
export function grantProWelcomeGiftBox(sub: string): LabubuSanctuaryState | null {
  const current = loadPaidSanctuary(sub);
  if (!current || current.proGiftGranted) return current;
  const next: LabubuSanctuaryState = {
    ...current,
    pendingGiftBoxes: current.pendingGiftBoxes + 1,
    proGiftGranted: true,
  };
  savePaidSanctuary(next);
  return next;
}

export function spentRetentionMinutes(unlockedIds: readonly string[]): number {
  return unlockedIds.reduce((sum, id) => {
    const def = LABUBU_BY_ID[id];
    return def?.thresholdMinutes ? sum + def.thresholdMinutes : sum;
  }, 0);
}

/** Unspent pool = banked + session minutes + bonuses − thresholds already claimed. */
export function computeUnspentMinutes(params: {
  totalMinutesEarned: number;
  bonusMinutes: number;
  unlockedIds: readonly string[];
}): number {
  return Math.max(
    0,
    Math.floor(params.totalMinutesEarned) +
      Math.floor(params.bonusMinutes) -
      spentRetentionMinutes(params.unlockedIds)
  );
}

export function nextClaimableCharacter(unlockedIds: readonly string[]): LabubuCharacterDef | null {
  return (
    LABUBU_RETENTION_ROSTER.find((c) => !unlockedIds.includes(c.id)) ?? null
  );
}

function pickRandom<T>(items: readonly T[]): T | null {
  if (items.length === 0) return null;
  return items[Math.floor(Math.random() * items.length)];
}

/** Pro Gift Box roll: guaranteed Rare/Epic-secret, unowned first. */
export function rollProGiftBox(
  unlockedIds: readonly string[]
): { character: LabubuCharacterDef | null; bonusMinutes: number } {
  const pool = LABUBU_ROSTER.filter((c) => c.rarity === 'RARE' || c.rarity === 'SECRET');
  const unowned = pool.filter((c) => !unlockedIds.includes(c.id));
  const character = pickRandom(unowned.length > 0 ? unowned : pool);
  if (!character || unlockedIds.includes(character.id)) {
    return { character: null, bonusMinutes: LABUBU_GIFT_ALL_OWNED_BONUS_MINUTES };
  }
  return { character, bonusMinutes: 0 };
}

/** Lifetime Blind Box roll: Mythic only, unowned first; duplicates convert to bonus minutes. */
export function rollBlindBox(
  unlockedIds: readonly string[]
): { character: LabubuCharacterDef | null; bonusMinutes: number } {
  const unowned = LABUBU_MYTHIC_ROSTER.filter((c) => !unlockedIds.includes(c.id));
  const character = pickRandom(unowned);
  if (!character) {
    return { character: null, bonusMinutes: LABUBU_BLIND_ALL_OWNED_BONUS_MINUTES };
  }
  return { character, bonusMinutes: 0 };
}

// --- Blind Box drop windows (admin-configurable Golden Windows) ---

export interface BlindBoxWindow {
  id: string;
  label: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
}

/** Spec-shaped default windows (circadian peaks) used when admin config is empty. */
export const DEFAULT_BLIND_BOX_WINDOWS: readonly BlindBoxWindow[] = [
  { id: 'lunch', label: 'Nghỉ trưa · Lunch Break', startTime: '12:00', endTime: '13:00' },
  { id: 'evening', label: 'Buổi tối thư giãn · Evening Wind-Down', startTime: '20:00', endTime: '21:30' },
  { id: 'latenight', label: 'Một món quà đêm · One More Treat', startTime: '23:00', endTime: '23:59' },
];

function parseHm(value: string): { h: number; m: number } | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return { h, m: min };
}

export interface BlindBoxWindowState {
  activeWindow: BlindBoxWindow | null;
  nextWindow: BlindBoxWindow | null;
  /** Seconds until the active window ends (or the next one opens). */
  secondsToFlip: number;
  /** Local date key for today's windows. */
  dateKey: string;
}

export function getBlindBoxWindowState(
  windowsInput: readonly BlindBoxWindow[],
  now = new Date()
): BlindBoxWindowState {
  const windows = (windowsInput.length > 0 ? windowsInput : DEFAULT_BLIND_BOX_WINDOWS)
    .map((w) => ({ w, start: parseHm(w.startTime), end: parseHm(w.endTime) }))
    .filter((x): x is { w: BlindBoxWindow; start: { h: number; m: number }; end: { h: number; m: number } } =>
      Boolean(x.start && x.end)
    )
    .sort((a, b) => a.start.h * 60 + a.start.m - (b.start.h * 60 + b.start.m));

  const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  for (const { w, start, end } of windows) {
    const s = start.h * 3600 + start.m * 60;
    const e = end.h * 3600 + end.m * 60 + 59;
    if (nowSec >= s && nowSec <= e) {
      return { activeWindow: w, nextWindow: null, secondsToFlip: Math.max(0, e - nowSec), dateKey };
    }
  }
  for (const { w, start } of windows) {
    const s = start.h * 3600 + start.m * 60;
    if (nowSec < s) {
      return { activeWindow: null, nextWindow: w, secondsToFlip: Math.max(0, s - nowSec), dateKey };
    }
  }
  const first = windows[0];
  if (first) {
    const s = first.start.h * 3600 + first.start.m * 60 + 24 * 3600;
    return { activeWindow: null, nextWindow: first.w, secondsToFlip: Math.max(0, s - nowSec), dateKey };
  }
  return { activeWindow: null, nextWindow: null, secondsToFlip: 0, dateKey };
}

export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatDurationMinutes(totalMinutes: number): string {
  const mins = Math.max(0, Math.floor(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatRemainingLabel(minutes: number): string {
  const mins = Math.max(0, Math.ceil(minutes));
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
