/**
 * Danh mục nhân vật pixel art (33 Labubu + 5 Pikachu = 38 bé) và 2 gói VIP Care Pass cho /pet-club.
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
  normalRatePct: number;
  midnightRatePct: number;
  duplicateShards: number;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
}

export const RARITY_TIERS: Record<PetRarityTier, PetTierMeta> = {
  common: {
    id: "common",
    label: "Common / Uncommon",
    shortLabel: "Common",
    normalRatePct: 66,
    midnightRatePct: 58,
    duplicateShards: 20,
    badgeBg: "#EEF6EE",
    badgeText: "#166534",
    badgeBorder: "#8FB39A",
  },
  rare: {
    id: "rare",
    label: "Rare / Epic",
    shortLabel: "Rare · Epic",
    normalRatePct: 28,
    midnightRatePct: 30,
    duplicateShards: 35,
    badgeBg: "#EFF6FF",
    badgeText: "#1D4ED8",
    badgeBorder: "#93C5FD",
  },
  secret: {
    id: "secret",
    label: "Ultra Rare / Secret",
    shortLabel: "Secret",
    normalRatePct: 6,
    midnightRatePct: 12,
    duplicateShards: 60,
    badgeBg: "#FFF3D6",
    badgeText: "#7A4E0D",
    badgeBorder: "#F59E0B",
  },
};

export type PetPassPlanId = "half_year" | "full_year";

export interface PetPassPlan {
  id: PetPassPlanId;
  name: string;
  subtitle: string;
  durationDays: number;
  /** One-time Polar price in USD. Must match worker POLAR_PLAN_AMOUNT pets and the Polar product price. */
  priceUsd: number;
  recommended: boolean;
  badge: string;
}

/**
 * Đúng 2 gói VIP Care Pass. Free plan (guest or signed-in without a pass)
 * still plays daily: starter pet, unlimited care, 1 window bag per day.
 * A pass unlocks all 3 golden windows per day (see isPetPassActive in storage.ts).
 */
export const PET_CLUB_PASS_PLANS: readonly PetPassPlan[] = [
  {
    id: "half_year",
    name: "Gói Nửa Năm",
    subtitle: "180 ngày vào trại nuôi & xé túi mù hằng ngày",
    durationDays: 180,
    priceUsd: 14,
    recommended: false,
    badge: "180 ngày",
  },
  {
    id: "full_year",
    name: "Gói 1 Năm",
    subtitle: "365 ngày chăm bé, giữ chuỗi streak & săn Secret",
    durationDays: 365,
    priceUsd: 24,
    recommended: true,
    badge: "365 ngày · Trọn năm",
  },
] as const;

export function findPassPlan(planId: string): PetPassPlan | undefined {
  return PET_CLUB_PASS_PLANS.find((p) => p.id === planId);
}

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

/** Tỷ lệ rơi từng bé cụ thể (%) cho khung giờ thường và khung Nửa Đêm 00:00–01:00. */
export function characterDropRates(entry: PetCharacterEntry): { normalPct: number; midnightPct: number } {
  const meta = RARITY_TIERS[entry.tier];
  const count = charactersByTier(entry.tier).length;
  return {
    normalPct: Number((meta.normalRatePct / count).toFixed(2)),
    midnightPct: Number((meta.midnightRatePct / count).toFixed(2)),
  };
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
