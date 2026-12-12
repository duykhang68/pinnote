/**
 * Danh mục nhân vật pixel art (33 Labubu + 5 Pikachu = 38 bé) cho /pet-club.
 * Mỗi bé mở khóa miễn phí ở một mốc thời gian chơi Word Break cố định
 * (retention time tích lũy) — không bốc thăm, không bán bằng tiền.
 * Đồ họa chép nguyên trạng từ `labubuArt.ts` và `rareCharacters.ts` kèm theo module này.
 */

import { LABUBU_PALETTES, labubuSvg } from "./labubuArt";
import {
  RARE_LABUBUS,
  RARE_PIKACHUS,
  renderCharacterBlockSvg,
  type CharacterMood,
  type CharacterSpecies,
  type RareCharacterSpec,
} from "./rareCharacters";

export type PetRarityTier = "common" | "rare" | "secret";

export interface PetTierMeta {
  id: PetRarityTier;
  label: string;
  shortLabel: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
}

export const RARITY_TIERS: Record<PetRarityTier, PetTierMeta> = {
  common: {
    id: "common",
    label: "Common / Uncommon",
    shortLabel: "Common",
    badgeBg: "#EEF6EE",
    badgeText: "#166534",
    badgeBorder: "#8FB39A",
  },
  rare: {
    id: "rare",
    label: "Rare / Epic",
    shortLabel: "Rare · Epic",
    badgeBg: "#EFF6FF",
    badgeText: "#1D4ED8",
    badgeBorder: "#93C5FD",
  },
  secret: {
    id: "secret",
    label: "Ultra Rare / Secret",
    shortLabel: "Secret",
    badgeBg: "#FFF3D6",
    badgeText: "#7A4E0D",
    badgeBorder: "#F59E0B",
  },
};

export interface PetCharacterEntry {
  slug: string;
  species: CharacterSpecies;
  name: string;
  fullName: string;
  description: string;
  tier: PetRarityTier;
  staticSvgUrl: string;
  defaultMood: CharacterMood;
  accentColor: string;
  accentBg: string;
  accentShade: string;
  classicVariant?: "moss" | "cream" | "rose";
  rareSpec?: RareCharacterSpec;
  nightBadge?: boolean;
}

const RARE_MAP = new Map<string, RareCharacterSpec>(
  [...RARE_LABUBUS, ...RARE_PIKACHUS].map((spec) => [spec.slug, spec]),
);

function requireRareSpec(slug: string): RareCharacterSpec {
  const spec = RARE_MAP.get(slug);
  if (!spec) {
    throw new Error(`Thiếu dữ liệu nhân vật hiếm trong src/rare-characters.ts: ${slug}`);
  }
  return spec;
}

function fromRare(slug: string, tier: PetRarityTier, displayName?: string): PetCharacterEntry {
  const spec = requireRareSpec(slug);
  return {
    slug: spec.slug,
    species: spec.species,
    name: displayName ?? spec.shortLabel,
    fullName: spec.name,
    description: spec.description,
    tier,
    staticSvgUrl: `/static/${spec.slug}.svg`,
    defaultMood: spec.defaultMood,
    accentColor: spec.palette.fur,
    accentBg: spec.palette.bg,
    accentShade: spec.palette.furShade,
    rareSpec: spec,
    nightBadge: Boolean(spec.nightBadge),
  };
}

/**
 * Toàn bộ 38 nhân vật (33 Labubu + 5 Pikachu):
 * - Common / Uncommon (7): Macaron Rêu, Kem Sữa, Hồng Đất, Matcha Zen, Taro Cloud, Pikachu Tia Chớp, Pikachu Lướt Sóng
 * - Rare / Epic (7): Pumpkin Boo, Arctic Snow, Sakura Mochi, Honey Bee, Panda Bamboo, Pikachu Thám Tử, Pikachu Ninja
 * - Ultra Rare / Secret (24): 4 bé chaser gốc + 20 bé Mythic/Night phía dưới
 */
export const PET_CLUB_CHARACTERS: readonly PetCharacterEntry[] = [
  // Common / Uncommon (7)
  {
    slug: "labubu-macaron",
    species: "labubu",
    name: "Macaron Rêu",
    fullName: "Labubu Macaron Rêu",
    description: "Labubu rêu rừng cổ điển, tính cách điềm tĩnh và rất thích được vuốt tai.",
    tier: "common",
    staticSvgUrl: "/static/labubu-macaron.svg",
    defaultMood: "calm",
    accentColor: LABUBU_PALETTES.moss.fur,
    accentBg: "#EFF7F0",
    accentShade: LABUBU_PALETTES.moss.furShade,
    classicVariant: "moss",
  },
  {
    slug: "labubu-seat",
    species: "labubu",
    name: "Kem Sữa",
    fullName: "Labubu Kem Sữa",
    description: "Labubu tông kem sữa ngọt dịu, luôn cười tươi mỗi khi được cho ăn đúng bữa.",
    tier: "common",
    staticSvgUrl: "/static/labubu-seat.svg",
    defaultMood: "happy",
    accentColor: "#B08968",
    accentBg: "#FFFDF7",
    accentShade: "#7F5539",
    classicVariant: "cream",
  },
  {
    slug: "labubu-happy",
    species: "labubu",
    name: "Hồng Đất",
    fullName: "Labubu Hồng Đất",
    description: "Labubu hồng đất ấm áp, hay ngại ngùng nhưng bám chủ cực kỳ nhanh.",
    tier: "common",
    staticSvgUrl: "/static/labubu-happy.svg",
    defaultMood: "shy",
    accentColor: LABUBU_PALETTES.rose.furShade,
    accentBg: "#FFF5F6",
    accentShade: "#9D4B50",
    classicVariant: "rose",
  },
  fromRare("labubu-matcha-zen", "common", "Matcha Zen"),
  fromRare("labubu-taro-cloud", "common", "Taro Cloud"),
  fromRare("pikachu-classic-spark", "common", "Pikachu Tia Chớp"),
  fromRare("pikachu-surf-wave", "common", "Pikachu Lướt Sóng"),

  // Rare / Epic (7)
  fromRare("labubu-pumpkin-boo", "rare", "Pumpkin Boo"),
  fromRare("labubu-arctic-snow", "rare", "Arctic Snow"),
  fromRare("labubu-sakura-mochi", "rare", "Sakura Mochi"),
  fromRare("labubu-honey-bee", "rare", "Honey Bee"),
  fromRare("labubu-panda-bamboo", "rare", "Panda Bamboo"),
  fromRare("pikachu-detective-hat", "rare", "Pikachu Thám Tử"),
  fromRare("pikachu-forest-ninja", "rare", "Pikachu Ninja"),

  // Ultra Rare / Secret (4 — Chaser Items)
  fromRare("labubu-berry-secret", "secret", "Berry Secret"),
  fromRare("labubu-gold-imperial", "secret", "Golden Emperor"),
  fromRare("labubu-galaxy-astro", "secret", "Astro Galaxy"),
  fromRare("pikachu-royal-shiny", "secret", "Pikachu Shiny"),

  // Mythic / Night (Ultra-Rare · Chaser Items, xuất hiện ban đêm, gắn badge Night)
  fromRare("labubu-emerald-dragon", "secret", "Emerald Dragon"),
  fromRare("labubu-cyber-neon", "secret", "Cyber Neon"),
  fromRare("labubu-obsidian-king", "secret", "Obsidian King"),
  fromRare("labubu-crystal-aurora", "secret", "Crystal Aurora"),
  fromRare("labubu-jade-lotus", "secret", "Jade Lotus"),
  fromRare("labubu-phoenix-ember", "secret", "Phoenix Ember"),
  fromRare("labubu-lunar-eclipse", "secret", "Lunar Eclipse"),
  fromRare("labubu-steampunk-clock", "secret", "Steampunk Clock"),
  fromRare("labubu-coral-mermaid", "secret", "Coral Mermaid"),
  fromRare("labubu-phantom-opera", "secret", "Phantom Opera"),
  fromRare("labubu-velvet-vampire", "secret", "Velvet Vampire"),
  fromRare("labubu-samurai-shogun", "secret", "Samurai Shogun"),
  fromRare("labubu-porcelain-ming", "secret", "Porcelain Ming"),
  fromRare("labubu-amber-fossil", "secret", "Amber Fossil"),
  fromRare("labubu-prism-diamond", "secret", "Prism Diamond"),
  fromRare("labubu-celestial-angel", "secret", "Celestial Angel"),
  fromRare("labubu-espresso-barista", "secret", "Espresso Barista"),
  fromRare("labubu-moss-guardian", "secret", "Moss Guardian"),
  fromRare("labubu-thunder-kirin", "secret", "Thunder Kirin"),
  fromRare("labubu-starlight-alchemist", "secret", "Starlight Alchemist"),
] as const;

export const FEATURED_BANNER_SLUGS = [
  "labubu-gold-imperial",
  "labubu-berry-secret",
  "labubu-galaxy-astro",
  "pikachu-royal-shiny",
] as const;

const CHARACTER_BY_SLUG = new Map<string, PetCharacterEntry>(
  PET_CLUB_CHARACTERS.map((entry) => [entry.slug, entry]),
);

export function findPetCharacter(slug: string): PetCharacterEntry | undefined {
  return CHARACTER_BY_SLUG.get(slug);
}

export function charactersByTier(tier: PetRarityTier): PetCharacterEntry[] {
  return PET_CLUB_CHARACTERS.filter((c) => c.tier === tier);
}

/**
 * Mốc mở khóa miễn phí theo tổng thời gian chơi Word Break (phút), theo đúng
 * thứ tự danh mục: Common → Rare/Epic → Secret. Bé đầu tiên (0 phút) là bé
 * khởi đầu cố định cho mọi người. Mốc không trừ thời gian đã tích lũy.
 */
const COMMON_MILESTONES = [0, 15, 30, 60, 90, 120, 180] as const;
const RARE_MILESTONES = [240, 300, 360, 480, 600, 720, 900] as const;
const SECRET_FIRST_MILESTONE = 1080;
const SECRET_MILESTONE_STEP = 240;

const MILESTONE_BY_SLUG = new Map<string, number>(
  (() => {
    const pairs: Array<[string, number]> = [];
    charactersByTier("common").forEach((c, i) => pairs.push([c.slug, COMMON_MILESTONES[Math.min(i, COMMON_MILESTONES.length - 1)]]));
    charactersByTier("rare").forEach((c, i) => pairs.push([c.slug, RARE_MILESTONES[Math.min(i, RARE_MILESTONES.length - 1)]]));
    charactersByTier("secret").forEach((c, i) => pairs.push([c.slug, SECRET_FIRST_MILESTONE + i * SECRET_MILESTONE_STEP]));
    return pairs;
  })(),
);

/** Số phút retention cần để mở khóa miễn phí bé này. */
export function petMilestoneMinutes(slug: string): number {
  return MILESTONE_BY_SLUG.get(slug) ?? Number.POSITIVE_INFINITY;
}

/** Danh mục sắp theo mốc mở khóa tăng dần. */
export const PET_CLUB_UNLOCK_ORDER: readonly PetCharacterEntry[] = [...PET_CLUB_CHARACTERS].sort(
  (a, b) => petMilestoneMinutes(a.slug) - petMilestoneMinutes(b.slug),
);

/** Bé khởi đầu cố định (mốc 0 phút). */
export const PET_CLUB_STARTER: PetCharacterEntry = PET_CLUB_UNLOCK_ORDER[0];

/** Các bé đã đạt mốc với `totalMinutes` retention. */
export function petsUnlockedAt(totalMinutes: number): PetCharacterEntry[] {
  const safe = Number.isFinite(totalMinutes) ? Math.max(0, Math.floor(totalMinutes)) : 0;
  return PET_CLUB_UNLOCK_ORDER.filter((c) => safe >= petMilestoneMinutes(c.slug));
}

/** Bé kế tiếp chưa đạt mốc (null khi đã mở khóa toàn bộ). */
export function nextPetMilestone(totalMinutes: number): PetCharacterEntry | null {
  const safe = Number.isFinite(totalMinutes) ? Math.max(0, Math.floor(totalMinutes)) : 0;
  return PET_CLUB_UNLOCK_ORDER.find((c) => safe < petMilestoneMinutes(c.slug)) ?? null;
}

/** Render inline SVG pixel art sắc cạnh 0px để hiển thị sống động trong chuồng nuôi. */
export function renderPetStageSvg(entry: PetCharacterEntry): string {
  if (entry.rareSpec) {
    return renderCharacterBlockSvg(entry.rareSpec, {
      canvas: "stage",
      withBackdrop: false,
      className: "labubu-svg pc-pet-svg",
    });
  }
  return labubuSvg(4, entry.classicVariant ?? "moss");
}
