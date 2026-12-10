/**
 * Bộ sưu tập nhân vật hiếm Flat Geometric Block (<rect> 0px) cho Pet Club (`/pet-club`):
 * Labubu hiếm + Pikachu hiếm, chép nguyên trạng từ bản nguồn kèm theo module này.
 */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type CharacterSpecies = "labubu" | "pikachu";
export type CharacterPlanId = "grove" | "keeper" | "admin";
export type CharacterVipLevel = "standard" | "high" | "ultra";
export type CharacterMood = "calm" | "happy" | "shy" | "heart" | "music";

export interface CharacterPalette {
  bg: string;
  fur: string;
  furShade: string;
  furLight: string;
  face: string;
  earInner: string;
  earTip?: string;
  cheek: string;
  cheekHot: string;
  nose: string;
  ground: string;
  particleA: string;
  particleB: string;
  accent: string;
  accentAlt?: string;
}

export type CharacterAccessory =
  | "berry-cap"
  | "matcha-leaf"
  | "taro-cloud"
  | "pumpkin-hat"
  | "arctic-scarf"
  | "sakura-clip"
  | "gold-emperor"
  | "galaxy-astro"
  | "honey-bee"
  | "panda-bamboo"
  | "pika-classic"
  | "pika-detective"
  | "pika-surf"
  | "pika-ninja"
  | "pika-shiny"
  | "emerald-dragon"
  | "cyber-neon"
  | "obsidian-king"
  | "crystal-aurora"
  | "jade-lotus"
  | "phoenix-ember"
  | "lunar-eclipse"
  | "steampunk-clock"
  | "coral-mermaid"
  | "phantom-opera"
  | "velvet-vampire"
  | "samurai-shogun"
  | "porcelain-ming"
  | "amber-fossil"
  | "prism-diamond"
  | "celestial-angel"
  | "espresso-barista"
  | "moss-guardian"
  | "thunder-kirin"
  | "starlight-alchemist";

export interface RareCharacterSpec {
  slug: string;
  species: CharacterSpecies;
  name: string;
  shortLabel: string;
  description: string;
  rarityLabel: string;
  planId: CharacterPlanId;
  vipLevel: CharacterVipLevel;
  quantity: number;
  sortOrder: number;
  defaultMood: CharacterMood;
  accessory: CharacterAccessory;
  palette: CharacterPalette;
  nightBadge?: boolean;
}

export const RARE_LABUBUS: readonly RareCharacterSpec[] = [
  {
    slug: "labubu-berry-secret",
    species: "labubu",
    name: "Berry Secret (Dâu Rừng Hiếm)",
    shortLabel: "Berry Secret",
    description: "Labubu phúc bồn tử đội mũ lá dâu rừng và hạt lấp lánh.",
    rarityLabel: "Secret · 1/72",
    planId: "keeper",
    vipLevel: "high",
    quantity: 2,
    sortOrder: 11,
    defaultMood: "heart",
    accessory: "berry-cap",
    palette: {
      bg: "#FDF2F6",
      fur: "#AD1457",
      furShade: "#880E4F",
      furLight: "#D81B60",
      face: "#F5EFE6",
      earInner: "#F48FB1",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#795548",
      ground: "#D7CCC8",
      particleA: "#FBBC05",
      particleB: "#FF4D6D",
      accent: "#2E7D32",
      accentAlt: "#81C784",
    },
  },
  {
    slug: "labubu-matcha-zen",
    species: "labubu",
    name: "Matcha Zen (Trà Xanh Lá Dứa)",
    shortLabel: "Matcha Zen",
    description: "Labubu matcha tĩnh tâm với chồi trà non trên đỉnh đầu.",
    rarityLabel: "Rare · 1/24",
    planId: "grove",
    vipLevel: "standard",
    quantity: 1,
    sortOrder: 12,
    defaultMood: "calm",
    accessory: "matcha-leaf",
    palette: {
      bg: "#EFF7F0",
      fur: "#2E7D32",
      furShade: "#1B5E20",
      furLight: "#66BB6A",
      face: "#F5EFE6",
      earInner: "#F48FB1",
      cheek: "#FF8A80",
      cheekHot: "#FF4D6D",
      nose: "#795548",
      ground: "#D7CCC8",
      particleA: "#FBBC05",
      particleB: "#81C784",
      accent: "#F5EFE6",
      accentAlt: "#34A853",
    },
  },
  {
    slug: "labubu-taro-cloud",
    species: "labubu",
    name: "Taro Cloud (Khoai Môn Mây Tím)",
    shortLabel: "Taro Cloud",
    description: "Labubu khoai môn tím pastel cài mây trắng và sao vàng.",
    rarityLabel: "Secret · 1/72",
    planId: "keeper",
    vipLevel: "high",
    quantity: 2,
    sortOrder: 13,
    defaultMood: "music",
    accessory: "taro-cloud",
    palette: {
      bg: "#F4F1FB",
      fur: "#7E57C2",
      furShade: "#5E35B1",
      furLight: "#B39DDB",
      face: "#F5EFE6",
      earInner: "#F48FB1",
      cheek: "#FF8A80",
      cheekHot: "#FF4D6D",
      nose: "#5E35B1",
      ground: "#D7CCC8",
      particleA: "#FBBC05",
      particleB: "#B39DDB",
      accent: "#FFFFFF",
      accentAlt: "#FBBC05",
    },
  },
  {
    slug: "labubu-pumpkin-boo",
    species: "labubu",
    name: "Pumpkin Boo (Bí Ngô Phù Thủy)",
    shortLabel: "Pumpkin Boo",
    description: "Labubu bí ngô cam rực tinh nghịch với mũ phù thủy pixel.",
    rarityLabel: "Limited Edition · 1/72",
    planId: "keeper",
    vipLevel: "high",
    quantity: 2,
    sortOrder: 14,
    defaultMood: "happy",
    accessory: "pumpkin-hat",
    palette: {
      bg: "#FFF5EC",
      fur: "#EF6C00",
      furShade: "#BF360C",
      furLight: "#FF9800",
      face: "#FFF3E0",
      earInner: "#FFCC80",
      cheek: "#FF8A80",
      cheekHot: "#FF4D6D",
      nose: "#5D4037",
      ground: "#D7CCC8",
      particleA: "#FBBC05",
      particleB: "#FF7043",
      accent: "#37474F",
      accentAlt: "#FBBC05",
    },
  },
  {
    slug: "labubu-arctic-snow",
    species: "labubu",
    name: "Arctic Snow (Bông Tuyết Bắc Cực)",
    shortLabel: "Arctic Snow",
    description: "Labubu tuyết xám băng ấm áp với khăn quàng xanh dương.",
    rarityLabel: "Rare · 1/24",
    planId: "grove",
    vipLevel: "standard",
    quantity: 1,
    sortOrder: 15,
    defaultMood: "calm",
    accessory: "arctic-scarf",
    palette: {
      bg: "#F0F7FA",
      fur: "#90A4AE",
      furShade: "#607D8B",
      furLight: "#CFD8DC",
      face: "#FFFFFF",
      earInner: "#81D4FA",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#455A64",
      ground: "#D7CCC8",
      particleA: "#38BDF8",
      particleB: "#FBBC05",
      accent: "#0288D1",
      accentAlt: "#BAE6FD",
    },
  },
  {
    slug: "labubu-sakura-mochi",
    species: "labubu",
    name: "Sakura Mochi (Anh Đào Ngọt)",
    shortLabel: "Sakura Mochi",
    description: "Labubu hoa anh đào hồng pastel cài hoa nở mùa xuân.",
    rarityLabel: "Secret · 1/72",
    planId: "keeper",
    vipLevel: "high",
    quantity: 2,
    sortOrder: 16,
    defaultMood: "shy",
    accessory: "sakura-clip",
    palette: {
      bg: "#FFF3F7",
      fur: "#F06292",
      furShade: "#C2185B",
      furLight: "#F8BBD0",
      face: "#FFF5F7",
      earInner: "#FFFFFF",
      cheek: "#FF8A80",
      cheekHot: "#FF4D6D",
      nose: "#AD1457",
      ground: "#D7CCC8",
      particleA: "#FF4D6D",
      particleB: "#FBBC05",
      accent: "#4A7C59",
      accentAlt: "#FBBC05",
    },
  },
  {
    slug: "labubu-gold-imperial",
    species: "labubu",
    name: "Golden Emperor (Hoàng Kim Đế Vương)",
    shortLabel: "Golden Emperor",
    description: "Labubu hoàng kim siêu hiếm đội vương miện đính ngọc bích.",
    rarityLabel: "Super Secret · 1/144",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 3,
    sortOrder: 17,
    defaultMood: "happy",
    accessory: "gold-emperor",
    palette: {
      bg: "#FFFBEB",
      fur: "#D97706",
      furShade: "#92400E",
      furLight: "#FBBF24",
      face: "#FFF8E1",
      earInner: "#FDE68A",
      cheek: "#FF8A80",
      cheekHot: "#FF4D6D",
      nose: "#795548",
      ground: "#D7CCC8",
      particleA: "#FBBC05",
      particleB: "#0F9D58",
      accent: "#FBBC05",
      accentAlt: "#0F9D58",
    },
  },
  {
    slug: "labubu-galaxy-astro",
    species: "labubu",
    name: "Astro Galaxy (Phi Hành Gia Vũ Trụ)",
    shortLabel: "Astro Galaxy",
    description: "Labubu vũ trụ xanh đêm với kính bảo hộ pixel phát sáng.",
    rarityLabel: "Super Secret · 1/144",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 3,
    sortOrder: 18,
    defaultMood: "calm",
    accessory: "galaxy-astro",
    palette: {
      bg: "#EFF4FF",
      fur: "#1E3A8A",
      furShade: "#172554",
      furLight: "#3B82F6",
      face: "#EFF6FF",
      earInner: "#93C5FD",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#1E40AF",
      ground: "#D7CCC8",
      particleA: "#FBBC05",
      particleB: "#38BDF8",
      accent: "#38BDF8",
      accentAlt: "#BAE6FD",
    },
  },
  {
    slug: "labubu-honey-bee",
    species: "labubu",
    name: "Honey Bee (Ong Mật Năng Động)",
    shortLabel: "Honey Bee",
    description: "Labubu ong mật sọc vàng đen cùng đôi cánh pixel trắng.",
    rarityLabel: "Rare · 1/24",
    planId: "grove",
    vipLevel: "standard",
    quantity: 1,
    sortOrder: 19,
    defaultMood: "happy",
    accessory: "honey-bee",
    palette: {
      bg: "#FEFCE8",
      fur: "#F59E0B",
      furShade: "#B45309",
      furLight: "#FDE047",
      face: "#FFF8E1",
      earInner: "#FDE68A",
      cheek: "#FF8A80",
      cheekHot: "#FF4D6D",
      nose: "#263238",
      ground: "#D7CCC8",
      particleA: "#FBBC05",
      particleB: "#81C784",
      accent: "#263238",
      accentAlt: "#E0F2FE",
    },
  },
  {
    slug: "labubu-panda-bamboo",
    species: "labubu",
    name: "Panda Bamboo (Gấu Trúc Lá Trúc)",
    shortLabel: "Panda Bamboo",
    description: "Labubu gấu trúc đen trắng hiếm cầm cành trúc xanh.",
    rarityLabel: "Limited Edition · 1/144",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 3,
    sortOrder: 20,
    defaultMood: "calm",
    accessory: "panda-bamboo",
    palette: {
      bg: "#F4F8F4",
      fur: "#F5EFE6",
      furShade: "#212121",
      furLight: "#FFFFFF",
      face: "#FFFFFF",
      earInner: "#424242",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#212121",
      ground: "#D7CCC8",
      particleA: "#34A853",
      particleB: "#FBBC05",
      accent: "#34A853",
      accentAlt: "#81C784",
    },
  },
  {
    slug: "labubu-emerald-dragon",
    species: "labubu",
    name: "Emerald Dragon (Rồng Ngọc Xanh Đêm)",
    shortLabel: "Emerald Dragon",
    description: "Labubu rồng ngọc xanh cực hiếm, xuất hiện chỉ ban đêm, mang badge Night để phân biệt.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 21,
    defaultMood: "heart",
    accessory: "emerald-dragon",
    palette: {
      bg: "#064E3B",
      fur: "#0F766E",
      furShade: "#065F46",
      furLight: "#34D399",
      face: "#F5EFE6",
      earInner: "#34D399",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#065F46",
      ground: "#D7CCC8",
      particleA: "#34D399",
      particleB: "#10B981",
      accent: "#10B981",
      accentAlt: "#34D399",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-cyber-neon",
    species: "labubu",
    name: "Cyber Neon (Neon Không Gian Đêm)",
    shortLabel: "Cyber Neon",
    description: "Labubu cyberpunk ánh neon rực rỡ ban đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 22,
    defaultMood: "calm",
    accessory: "cyber-neon",
    palette: {
      bg: "#020617",
      fur: "#0F172A",
      furShade: "#1E293B",
      furLight: "#22D3EE",
      face: "#E2E8F0",
      earInner: "#22D3EE",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#1E293B",
      ground: "#D7CCC8",
      particleA: "#22D3EE",
      particleB: "#06B6D4",
      accent: "#22D3EE",
      accentAlt: "#06B6D4",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-obsidian-king",
    species: "labubu",
    name: "Obsidian King (Vua Obsidian Đêm)",
    shortLabel: "Obsidian King",
    description: "Labubu đá obsidian đen tuyền dominance đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 23,
    defaultMood: "happy",
    accessory: "obsidian-king",
    palette: {
      bg: "#09090B",
      fur: "#171717",
      furShade: "#000000",
      furLight: "#F5F5F4",
      face: "#F5F5F4",
      earInner: "#F59E0B",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#000000",
      ground: "#D7CCC8",
      particleA: "#F59E0B",
      particleB: "#D97706",
      accent: "#F59E0B",
      accentAlt: "#D97706",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-crystal-aurora",
    species: "labubu",
    name: "Crystal Aurora (Tinh Thạch Bắc Cực Đêm)",
    shortLabel: "Crystal Aurora",
    description: "Labubu tinh thạch aurora lấp lánh trên bầu trời đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 24,
    defaultMood: "music",
    accessory: "crystal-aurora",
    palette: {
      bg: "#0B0C10",
      fur: "#6D28D9",
      furShade: "#4C1D95",
      furLight: "#8B5CF6",
      face: "#F3E8FF",
      earInner: "#A78BFA",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#4C1D95",
      ground: "#D7CCC8",
      particleA: "#8B5CF6",
      particleB: "#A78BFA",
      accent: "#8B5CF6",
      accentAlt: "#A78BFA",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-jade-lotus",
    species: "labubu",
    name: "Jade Lotus (Sen Ngọc Đêm)",
    shortLabel: "Jade Lotus",
    description: "Labubu sen ngọc kín đáo dưới ánh trăng đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 25,
    defaultMood: "shy",
    accessory: "jade-lotus",
    palette: {
      bg: "#F0FDF4",
      fur: "#0F766E",
      furShade: "#065F46",
      furLight: "#34D399",
      face: "#ECFDF5",
      earInner: "#6EE7B7",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#065F46",
      ground: "#D7CCC8",
      particleA: "#34D399",
      particleB: "#10B981",
      accent: "#34D399",
      accentAlt: "#10B981",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-phoenix-ember",
    species: "labubu",
    name: "Phoenix Ember (Phượng Hoàng Than Đêm)",
    shortLabel: "Phoenix Ember",
    description: "Labubu phượng hoàng than cháy nhẹ ban đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 26,
    defaultMood: "heart",
    accessory: "phoenix-ember",
    palette: {
      bg: "#18181B",
      fur: "#7F1D1D",
      furShade: "#450A0A",
      furLight: "#EF4444",
      face: "#FFF1F2",
      earInner: "#EF4444",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#450A0A",
      ground: "#D7CCC8",
      particleA: "#EF4444",
      particleB: "#F97316",
      accent: "#EF4444",
      accentAlt: "#F97316",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-lunar-eclipse",
    species: "labubu",
    name: "Lunar Eclipse (Mặt Trăng Đêm)",
    shortLabel: "Lunar Eclipse",
    description: "Labubu mặt trăng kín ánh trăng đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 27,
    defaultMood: "calm",
    accessory: "lunar-eclipse",
    palette: {
      bg: "#09090B",
      fur: "#3F3F46",
      furShade: "#27272A",
      furLight: "#F59E0B",
      face: "#FAFAF9",
      earInner: "#F59E0B",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#27272A",
      ground: "#D7CCC8",
      particleA: "#F59E0B",
      particleB: "#D97706",
      accent: "#F59E0B",
      accentAlt: "#D97706",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-steampunk-clock",
    species: "labubu",
    name: "Steampunk Clock (Đồng Hồ Hơi Nước Đêm)",
    shortLabel: "Steampunk Clock",
    description: "Labubu đồng hồ hơi nước kim loại tối cổ ban đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 28,
    defaultMood: "happy",
    accessory: "steampunk-clock",
    palette: {
      bg: "#18181B",
      fur: "#403A3A",
      furShade: "#292524",
      furLight: "#D97706",
      face: "#F5F5F4",
      earInner: "#D97706",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#292524",
      ground: "#D7CCC8",
      particleA: "#D97706",
      particleB: "#B45309",
      accent: "#D97706",
      accentAlt: "#B45309",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-coral-mermaid",
    species: "labubu",
    name: "Coral Mermaid (Ngư Nữ Sông Đá Đêm)",
    shortLabel: "Coral Mermaid",
    description: "Labubu ngư nữ đá san hô dưới biển đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 29,
    defaultMood: "music",
    accessory: "coral-mermaid",
    palette: {
      bg: "#030712",
      fur: "#0F5257",
      furShade: "#0E7490",
      furLight: "#22D3EE",
      face: "#F0FDFA",
      earInner: "#22D3EE",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#0E7490",
      ground: "#D7CCC8",
      particleA: "#22D3EE",
      particleB: "#06B6D4",
      accent: "#22D3EE",
      accentAlt: "#06B6D4",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-phantom-opera",
    species: "labubu",
    name: "Phantom Opera (Ma Quái Tuồng Đêm)",
    shortLabel: "Phantom Opera",
    description: "Labubu ma quái tuồng aria đêm tuyệt mỹ, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 30,
    defaultMood: "heart",
    accessory: "phantom-opera",
    palette: {
      bg: "#09090B",
      fur: "#1C1917",
      furShade: "#0F0D0C",
      furLight: "#7F1D1D",
      face: "#FFF1F2",
      earInner: "#7F1D1D",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#0F0D0C",
      ground: "#D7CCC8",
      particleA: "#7F1D1D",
      particleB: "#D97706",
      accent: "#7F1D1D",
      accentAlt: "#D97706",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-velvet-vampire",
    species: "labubu",
    name: "Velvet Vampire (Ma cà rồng Sam Đêm)",
    shortLabel: "Velvet Vampire",
    description: "Labubu ma cà rồng vải tuýp hồng tím đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 31,
    defaultMood: "shy",
    accessory: "velvet-vampire",
    palette: {
      bg: "#0F0013",
      fur: "#581C87",
      furShade: "#3B0764",
      furLight: "#BE185D",
      face: "#FDF4FF",
      earInner: "#BE185D",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#3B0764",
      ground: "#D7CCC8",
      particleA: "#BE185D",
      particleB: "#D97706",
      accent: "#BE185D",
      accentAlt: "#D97706",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-samurai-shogun",
    species: "labubu",
    name: "Samurai Shogun (Võ Sĩ Shōgun Đêm)",
    shortLabel: "Samurai Shogun",
    description: "Labubu võ sĩ shogun đeo nón הצבא đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 32,
    defaultMood: "calm",
    accessory: "samurai-shogun",
    palette: {
      bg: "#09090B",
      fur: "#222222",
      furShade: "#0B0B0B",
      furLight: "#B45309",
      face: "#F5F5F4",
      earInner: "#B45309",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#0B0B0B",
      ground: "#D7CCC8",
      particleA: "#B45309",
      particleB: "#7F3D1C",
      accent: "#B45309",
      accentAlt: "#7F3D1C",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-porcelain-ming",
    species: "labubu",
    name: "Porcelain Ming (Thổ Ceram Minh Đêm)",
    shortLabel: "Porcelain Ming",
    description: "Labubu thổ ceram nhà Minh trắng tinh tế đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 33,
    defaultMood: "music",
    accessory: "porcelain-ming",
    palette: {
      bg: "#0B1024",
      fur: "#1E3A8A",
      furShade: "#172554",
      furLight: "#FBBF24",
      face: "#F8FAFC",
      earInner: "#FBBF24",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#172554",
      ground: "#D7CCC8",
      particleA: "#FBBF24",
      particleB: "#1E3A8A",
      accent: "#FBBF24",
      accentAlt: "#1E3A8A",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-amber-fossil",
    species: "labubu",
    name: "Amber Fossil (Hóa Sil Máy Đêm)",
    shortLabel: "Amber Fossil",
    description: "Labubu hóa sil trong nhựa vàng ma sơn đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 34,
    defaultMood: "heart",
    accessory: "amber-fossil",
    palette: {
      bg: "#18181B",
      fur: "#78350F",
      furShade: "#451A03",
      furLight: "#D97706",
      face: "#FFFBEB",
      earInner: "#FBBF24",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#451A03",
      ground: "#D7CCC8",
      particleA: "#D97706",
      particleB: "#B45309",
      accent: "#D97706",
      accentAlt: "#B45309",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-prism-diamond",
    species: "labubu",
    name: "Prism Diamond (Kim Cương Thạch Đêm)",
    shortLabel: "Prism Diamond",
    description: "Labubu kim cương thạch phân tích ánh sao đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 35,
    defaultMood: "calm",
    accessory: "prism-diamond",
    palette: {
      bg: "#020617",
      fur: "#1E293B",
      furShade: "#0F172A",
      furLight: "#8B5CF6",
      face: "#F8FAFC",
      earInner: "#8B5CF6",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#0F172A",
      ground: "#D7CCC8",
      particleA: "#8B5CF6",
      particleB: "#C026D3",
      accent: "#8B5CF6",
      accentAlt: "#C026D3",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-celestial-angel",
    species: "labubu",
    name: "Celestial Angel (Thiên Sinh Thiên Thần Đêm)",
    shortLabel: "Celestial Angel",
    description: "Labubu thiên thần thiên văn trên bầu trời đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 36,
    defaultMood: "heart",
    accessory: "celestial-angel",
    palette: {
      bg: "#0B0C10",
      fur: "#5B21B6",
      furShade: "#4C1D95",
      furLight: "#FBBF24",
      face: "#F3E8FF",
      earInner: "#A78BFA",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#4C1D95",
      ground: "#D7CCC8",
      particleA: "#FBBF24",
      particleB: "#8B5CF6",
      accent: "#FBBF24",
      accentAlt: "#8B5CF6",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-espresso-barista",
    species: "labubu",
    name: "Espresso Barista (Phê Espresso Đêm)",
    shortLabel: "Espresso Barista",
    description: "Labubu barista phê espresso đen trong đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 37,
    defaultMood: "music",
    accessory: "espresso-barista",
    palette: {
      bg: "#18181B",
      fur: "#451A03",
      furShade: "#291304",
      furLight: "#D97706",
      face: "#FEF3C7",
      earInner: "#D97706",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#291304",
      ground: "#D7CCC8",
      particleA: "#D97706",
      particleB: "#B45309",
      accent: "#D97706",
      accentAlt: "#B45309",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-moss-guardian",
    species: "labubu",
    name: "Moss Guardian (Bảo Vệ Rêu Đêm)",
    shortLabel: "Moss Guardian",
    description: "Labubu bảo vệ rêu rừng đêm trinh trắc, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 38,
    defaultMood: "calm",
    accessory: "moss-guardian",
    palette: {
      bg: "#064E3B",
      fur: "#14532D",
      furShade: "#0F4D2C",
      furLight: "#34D399",
      face: "#F5F5F4",
      earInner: "#34D399",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#0F4D2C",
      ground: "#D7CCC8",
      particleA: "#34D399",
      particleB: "#10B981",
      accent: "#34D399",
      accentAlt: "#10B981",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-thunder-kirin",
    species: "labubu",
    name: "Thunder Kirin (Kilin Sét Đêm)",
    shortLabel: "Thunder Kirin",
    description: "Labubu kilin sét chớp ngút đêm, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 39,
    defaultMood: "calm",
    accessory: "thunder-kirin",
    palette: {
      bg: "#020617",
      fur: "#0F172A",
      furShade: "#020617",
      furLight: "#F59E0B",
      face: "#E2E8F0",
      earInner: "#F59E0B",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#020617",
      ground: "#D7CCC8",
      particleA: "#F59E0B",
      particleB: "#D97706",
      accent: "#F59E0B",
      accentAlt: "#D97706",
    },
    nightBadge: true,
  },
  {
    slug: "labubu-starlight-alchemist",
    species: "labubu",
    name: "Starlight Alchemist (Hóa Học Sao Đêm)",
    shortLabel: "Starlight Alchemist",
    description: "Labubu hóa học sao giữa đêm kín, mang badge Night.",
    rarityLabel: "Mythic · 1/512",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 5,
    sortOrder: 40,
    defaultMood: "calm",
    accessory: "starlight-alchemist",
    palette: {
      bg: "#0A0A12",
      fur: "#1E1B4B",
      furShade: "#16152A",
      furLight: "#FBBF24",
      face: "#EFF6FF",
      earInner: "#FBBF24",
      cheek: "#F48FB1",
      cheekHot: "#FF4D6D",
      nose: "#16152A",
      ground: "#D7CCC8",
      particleA: "#FBBF24",
      particleB: "#C026D3",
      accent: "#FBBF24",
      accentAlt: "#C026D3",
    },
    nightBadge: true,
  },
];

export const RARE_PIKACHUS: readonly RareCharacterSpec[] = [
  {
    slug: "pikachu-classic-spark",
    species: "pikachu",
    name: "Pikachu Tia Chớp (Classic Spark)",
    shortLabel: "Pikachu Tia Chớp",
    description: "Pikachu vàng khối vuông với đuôi tia chớp và tia sét xanh.",
    rarityLabel: "Pikachu Rare · 1/24",
    planId: "grove",
    vipLevel: "standard",
    quantity: 1,
    sortOrder: 21,
    defaultMood: "calm",
    accessory: "pika-classic",
    palette: {
      bg: "#FEFCE8",
      fur: "#FBBC05",
      furShade: "#D97706",
      furLight: "#FDE047",
      face: "#FBBC05",
      earInner: "#F59E0B",
      earTip: "#141413",
      cheek: "#FF4D6D",
      cheekHot: "#EF4444",
      nose: "#141413",
      ground: "#D7CCC8",
      particleA: "#FBBC05",
      particleB: "#38BDF8",
      accent: "#795548",
      accentAlt: "#38BDF8",
    },
  },
  {
    slug: "pikachu-detective-hat",
    species: "pikachu",
    name: "Pikachu Thám Tử (Detective Cap)",
    shortLabel: "Pikachu Thám Tử",
    description: "Pikachu đội mũ thám tử nâu hạt dẻ cùng kính lúp pixel.",
    rarityLabel: "Pikachu Secret · 1/72",
    planId: "keeper",
    vipLevel: "high",
    quantity: 2,
    sortOrder: 22,
    defaultMood: "happy",
    accessory: "pika-detective",
    palette: {
      bg: "#FBF6EE",
      fur: "#FBBC05",
      furShade: "#D97706",
      furLight: "#FDE047",
      face: "#FBBC05",
      earInner: "#F59E0B",
      earTip: "#141413",
      cheek: "#FF4D6D",
      cheekHot: "#EF4444",
      nose: "#141413",
      ground: "#D7CCC8",
      particleA: "#38BDF8",
      particleB: "#FBBC05",
      accent: "#795548",
      accentAlt: "#38BDF8",
    },
  },
  {
    slug: "pikachu-surf-wave",
    species: "pikachu",
    name: "Pikachu Lướt Sóng (Surfing Wave)",
    shortLabel: "Pikachu Lướt Sóng",
    description: "Pikachu đeo kính râm ngầu cùng khăn sóng biển xanh ngọc.",
    rarityLabel: "Pikachu Limited · 1/72",
    planId: "keeper",
    vipLevel: "high",
    quantity: 2,
    sortOrder: 23,
    defaultMood: "calm",
    accessory: "pika-surf",
    palette: {
      bg: "#F0F9FF",
      fur: "#FBC02D",
      furShade: "#D97706",
      furLight: "#FEF08A",
      face: "#FBC02D",
      earInner: "#F59E0B",
      earTip: "#141413",
      cheek: "#FF4D6D",
      cheekHot: "#EF4444",
      nose: "#141413",
      ground: "#D7CCC8",
      particleA: "#0288D1",
      particleB: "#FBBC05",
      accent: "#0288D1",
      accentAlt: "#BAE6FD",
    },
  },
  {
    slug: "pikachu-forest-ninja",
    species: "pikachu",
    name: "Pikachu Ninja Rừng (Forest Ninja)",
    shortLabel: "Pikachu Ninja",
    description: "Pikachu đeo băng trán xanh rừng và phi tiêu shuriken pixel.",
    rarityLabel: "Pikachu Secret · 1/144",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 3,
    sortOrder: 24,
    defaultMood: "shy",
    accessory: "pika-ninja",
    palette: {
      bg: "#F4F8F4",
      fur: "#FBBC05",
      furShade: "#D97706",
      furLight: "#FDE047",
      face: "#FBBC05",
      earInner: "#F59E0B",
      earTip: "#141413",
      cheek: "#FF4D6D",
      cheekHot: "#EF4444",
      nose: "#141413",
      ground: "#D7CCC8",
      particleA: "#34A853",
      particleB: "#FBBC05",
      accent: "#166534",
      accentAlt: "#90A4AE",
    },
  },
  {
    slug: "pikachu-royal-shiny",
    species: "pikachu",
    name: "Pikachu Hoàng Kim Shiny (Shiny Crown)",
    shortLabel: "Pikachu Shiny",
    description: "Pikachu Shiny sắc cam vàng hiếm đội vương miện đính hồng ngọc.",
    rarityLabel: "Super Secret · 1/144",
    planId: "admin",
    vipLevel: "ultra",
    quantity: 3,
    sortOrder: 25,
    defaultMood: "heart",
    accessory: "pika-shiny",
    palette: {
      bg: "#FFF7ED",
      fur: "#F59E0B",
      furShade: "#B45309",
      furLight: "#FCD34D",
      face: "#F59E0B",
      earInner: "#D97706",
      earTip: "#141413",
      cheek: "#FF4D6D",
      cheekHot: "#E11D48",
      nose: "#141413",
      ground: "#D7CCC8",
      particleA: "#FBBC05",
      particleB: "#38BDF8",
      accent: "#FBBC05",
      accentAlt: "#FF4D6D",
    },
  },
];

export const ALL_RARE_CHARACTERS: readonly RareCharacterSpec[] = [...RARE_LABUBUS, ...RARE_PIKACHUS];

const BY_SLUG = new Map(ALL_RARE_CHARACTERS.map((c) => [c.slug, c]));

export function findRareCharacterBySlug(slug: string): RareCharacterSpec | undefined {
  return BY_SLUG.get(slug);
}

export function findRareCharacterByItemName(name: string): RareCharacterSpec | undefined {
  const lower = name.toLowerCase();
  return ALL_RARE_CHARACTERS.find((c) => c.name.toLowerCase() === lower || lower.includes(c.shortLabel.toLowerCase()));
}

function pixelTeeth(yTop: number, count: 3 | 5, mouthHeight: number): string {
  const startX = count === 5 ? 46 : 51;
  const cols = Array.from({ length: count }, (_, i) => startX + i * 6);
  const mouthW = count === 5 ? 32 : 22;
  const mouthX = count === 5 ? 44 : 49;
  const corners = count === 5
    ? `<rect x="41" y="${yTop - 2}" width="3" height="4" fill="#141413"/><rect x="76" y="${yTop - 2}" width="3" height="4" fill="#141413"/>`
    : "";
  const teeth = cols
    .map(
      (x) => `<rect x="${x}" y="${yTop}" width="4" height="3" fill="#FFFFFF"/><rect x="${x + 1}" y="${yTop + 3}" width="2" height="2" fill="#FFFFFF"/>`,
    )
    .join("");
  return `${corners}<rect x="${mouthX}" y="${yTop}" width="${mouthW}" height="${mouthHeight}" fill="#141413"/>${teeth}`;
}

function pikaMouth(yTop: number, openSmile: boolean): string {
  if (openSmile) {
    return `<rect x="52" y="${yTop}" width="16" height="3" fill="#141413"/>
      <rect x="54" y="${yTop + 3}" width="12" height="5" fill="#B91C1C"/>
      <rect x="56" y="${yTop + 5}" width="8" height="3" fill="#FF8A80"/>`;
  }
  return `<rect x="50" y="${yTop}" width="4" height="3" fill="#141413"/>
    <rect x="54" y="${yTop + 2}" width="4" height="3" fill="#141413"/>
    <rect x="58" y="${yTop}" width="4" height="3" fill="#141413"/>
    <rect x="62" y="${yTop + 2}" width="4" height="3" fill="#141413"/>
    <rect x="66" y="${yTop}" width="4" height="3" fill="#141413"/>`;
}

function labubuFaces(p: CharacterPalette, accessory: CharacterAccessory): string {
  const pandaPatches = accessory === "panda-bamboo"
    ? `<rect x="41" y="47" width="11" height="13" fill="#212121"/><rect x="68" y="47" width="11" height="13" fill="#212121"/>`
    : "";
  const eyeColor = accessory === "panda-bamboo" ? "#FFFFFF" : "#141413";
  const shineColor = accessory === "panda-bamboo" ? "#212121" : "#FFFFFF";
  const visor = accessory === "galaxy-astro"
    ? `<rect x="38" y="46" width="44" height="14" fill="#38BDF8"/><rect x="42" y="48" width="12" height="4" fill="#BAE6FD"/><rect x="66" y="48" width="12" height="4" fill="#BAE6FD"/>`
    : "";

  const calmEyes = `<g class="lb-eye lb-eye-l"><rect x="44" y="49" width="6" height="10" fill="${eyeColor}"/><rect x="45" y="50" width="2" height="3" fill="${shineColor}"/></g><g class="lb-eye lb-eye-r"><rect x="70" y="49" width="6" height="10" fill="${eyeColor}"/><rect x="71" y="50" width="2" height="3" fill="${shineColor}"/></g>`;

  return `${pandaPatches}
    <g class="lb-face lb-face-calm">${calmEyes}${visor}${pixelTeeth(66, 5, 5)}</g>
    <g class="lb-face lb-face-happy">
      <rect x="43" y="49" width="4" height="3" fill="${eyeColor}"/><rect x="47" y="52" width="4" height="3" fill="${eyeColor}"/><rect x="43" y="55" width="4" height="3" fill="${eyeColor}"/>
      <rect x="73" y="49" width="4" height="3" fill="${eyeColor}"/><rect x="69" y="52" width="4" height="3" fill="${eyeColor}"/><rect x="73" y="55" width="4" height="3" fill="${eyeColor}"/>
      <rect x="35" y="59" width="7" height="6" fill="${p.cheekHot}"/><rect x="78" y="59" width="7" height="6" fill="${p.cheekHot}"/>
      ${pixelTeeth(65, 5, 7)}
      <rect x="56" y="71" width="8" height="2" fill="#FF8A80"/>
    </g>
    <g class="lb-face lb-face-shy">
      <rect x="42" y="53" width="3" height="3" fill="${eyeColor}"/><rect x="45" y="50" width="4" height="3" fill="${eyeColor}"/><rect x="49" y="53" width="3" height="3" fill="${eyeColor}"/>
      <rect x="68" y="53" width="3" height="3" fill="${eyeColor}"/><rect x="71" y="50" width="4" height="3" fill="${eyeColor}"/><rect x="75" y="53" width="3" height="3" fill="${eyeColor}"/>
      <rect x="35" y="59" width="8" height="6" fill="#FF8A80"/><rect x="77" y="59" width="8" height="6" fill="#FF8A80"/>
      ${pixelTeeth(66, 3, 4)}
    </g>
    <g class="lb-face lb-face-heart">
      <rect x="42" y="49" width="4" height="4" fill="#FF4D6D"/><rect x="48" y="49" width="4" height="4" fill="#FF4D6D"/><rect x="42" y="52" width="10" height="4" fill="#FF4D6D"/><rect x="45" y="56" width="4" height="3" fill="#FF4D6D"/>
      <rect x="68" y="49" width="4" height="4" fill="#FF4D6D"/><rect x="74" y="49" width="4" height="4" fill="#FF4D6D"/><rect x="68" y="52" width="10" height="4" fill="#FF4D6D"/><rect x="71" y="56" width="4" height="3" fill="#FF4D6D"/>
      <rect x="35" y="59" width="7" height="6" fill="#FF4D6D"/><rect x="78" y="59" width="7" height="6" fill="#FF4D6D"/>
      ${pixelTeeth(65, 5, 6)}
    </g>
    <g class="lb-face lb-face-music">
      <rect x="44" y="49" width="6" height="10" fill="${eyeColor}"/><rect x="45" y="50" width="2" height="3" fill="${shineColor}"/><rect x="48" y="55" width="2" height="2" fill="#FBBC05"/>
      <rect x="70" y="49" width="6" height="10" fill="${eyeColor}"/><rect x="71" y="50" width="2" height="3" fill="${shineColor}"/><rect x="74" y="55" width="2" height="2" fill="#FBBC05"/>
      ${pixelTeeth(66, 5, 5)}
      <rect x="101" y="18" width="3" height="14" fill="#4A7C59"/><rect x="104" y="18" width="6" height="4" fill="#4A7C59"/><rect x="97" y="29" width="7" height="5" fill="#4A7C59"/>
    </g>`;
}

function pikachuFaces(p: CharacterPalette, accessory: CharacterAccessory): string {
  const shades = accessory === "pika-surf"
    ? `<rect x="36" y="49" width="18" height="9" fill="#141413"/><rect x="66" y="49" width="18" height="9" fill="#141413"/><rect x="54" y="51" width="12" height="3" fill="#141413"/><rect x="39" y="51" width="5" height="3" fill="#BAE6FD"/><rect x="69" y="51" width="5" height="3" fill="#BAE6FD"/>`
    : "";

  const calmEyes = `<g class="lb-eye lb-eye-l"><rect x="42" y="49" width="7" height="9" fill="#141413"/><rect x="43" y="50" width="3" height="3" fill="#FFFFFF"/></g>
    <g class="lb-eye lb-eye-r"><rect x="71" y="49" width="7" height="9" fill="#141413"/><rect x="72" y="50" width="3" height="3" fill="#FFFFFF"/></g>${shades}`;

  return `<g class="lb-face lb-face-calm">${calmEyes}${pikaMouth(65, false)}</g>
    <g class="lb-face lb-face-happy">
      <rect x="42" y="49" width="4" height="3" fill="#141413"/><rect x="46" y="52" width="4" height="3" fill="#141413"/><rect x="42" y="55" width="4" height="3" fill="#141413"/>
      <rect x="74" y="49" width="4" height="3" fill="#141413"/><rect x="70" y="52" width="4" height="3" fill="#141413"/><rect x="74" y="55" width="4" height="3" fill="#141413"/>
      <rect x="33" y="60" width="9" height="8" fill="${p.cheekHot}"/><rect x="78" y="60" width="9" height="8" fill="${p.cheekHot}"/>
      ${pikaMouth(65, true)}
    </g>
    <g class="lb-face lb-face-shy">
      <rect x="41" y="53" width="3" height="3" fill="#141413"/><rect x="44" y="50" width="4" height="3" fill="#141413"/><rect x="48" y="53" width="3" height="3" fill="#141413"/>
      <rect x="69" y="53" width="3" height="3" fill="#141413"/><rect x="72" y="50" width="4" height="3" fill="#141413"/><rect x="76" y="53" width="3" height="3" fill="#141413"/>
      <rect x="33" y="60" width="9" height="8" fill="${p.cheekHot}"/><rect x="78" y="60" width="9" height="8" fill="${p.cheekHot}"/>
      ${pikaMouth(65, false)}
    </g>
    <g class="lb-face lb-face-heart">
      <rect x="41" y="49" width="4" height="4" fill="#FF4D6D"/><rect x="47" y="49" width="4" height="4" fill="#FF4D6D"/><rect x="41" y="52" width="10" height="4" fill="#FF4D6D"/><rect x="44" y="56" width="4" height="3" fill="#FF4D6D"/>
      <rect x="69" y="49" width="4" height="4" fill="#FF4D6D"/><rect x="75" y="49" width="4" height="4" fill="#FF4D6D"/><rect x="69" y="52" width="10" height="4" fill="#FF4D6D"/><rect x="72" y="56" width="4" height="3" fill="#FF4D6D"/>
      <rect x="33" y="60" width="9" height="8" fill="${p.cheekHot}"/><rect x="78" y="60" width="9" height="8" fill="${p.cheekHot}"/>
      ${pikaMouth(65, true)}
    </g>
    <g class="lb-face lb-face-music">
      <rect x="42" y="49" width="7" height="9" fill="#141413"/><rect x="43" y="50" width="3" height="3" fill="#FFFFFF"/><rect x="47" y="54" width="2" height="2" fill="#38BDF8"/>
      <rect x="71" y="49" width="7" height="9" fill="#141413"/><rect x="72" y="50" width="3" height="3" fill="#FFFFFF"/><rect x="76" y="54" width="2" height="2" fill="#38BDF8"/>
      ${pikaMouth(65, true)}
      <rect x="103" y="18" width="3" height="14" fill="#0288D1"/><rect x="106" y="18" width="6" height="4" fill="#0288D1"/><rect x="99" y="29" width="7" height="5" fill="#0288D1"/>
    </g>`;
}

function labubuAccessoryParts(spec: RareCharacterSpec): { bodyExtra: string; headExtra: string; sideExtra: string } {
  const p = spec.palette;
  switch (spec.accessory) {
    case "berry-cap":
      return {
        bodyExtra: `<rect x="52" y="88" width="4" height="4" fill="#AD1457"/><rect x="64" y="92" width="4" height="4" fill="#AD1457"/><rect x="58" y="96" width="4" height="4" fill="#FF4D6D"/>`,
        headExtra: `<rect x="50" y="28" width="20" height="6" fill="${p.accent}"/><rect x="54" y="22" width="12" height="6" fill="${p.accentAlt ?? "#81C784"}"/><rect x="44" y="38" width="3" height="3" fill="#FFF5F6"/><rect x="73" y="38" width="3" height="3" fill="#FFF5F6"/>`,
        sideExtra: "",
      };
    case "matcha-leaf":
      return {
        bodyExtra: `<rect x="40" y="78" width="40" height="6" fill="${p.accent}"/><rect x="56" y="84" width="8" height="4" fill="#81C784"/>`,
        headExtra: `<rect x="58" y="24" width="4" height="10" fill="#1B5E20"/><rect x="62" y="20" width="10" height="6" fill="#81C784"/><rect x="50" y="22" width="8" height="5" fill="#66BB6A"/>`,
        sideExtra: "",
      };
    case "taro-cloud":
      return {
        bodyExtra: `<rect x="54" y="88" width="12" height="10" fill="#FBBC05"/><rect x="57" y="91" width="6" height="4" fill="#FFF8E1"/>`,
        headExtra: `<rect x="48" y="28" width="24" height="6" fill="#FFFFFF"/><rect x="52" y="23" width="16" height="5" fill="#FFFFFF"/><rect x="57" y="25" width="6" height="5" fill="#FBBC05"/>`,
        sideExtra: "",
      };
    case "pumpkin-hat":
      return {
        bodyExtra: `<rect x="52" y="80" width="16" height="5" fill="${p.accent}"/><rect x="57" y="80" width="6" height="5" fill="#FBBC05"/>`,
        headExtra: `<rect x="44" y="30" width="32" height="4" fill="${p.accent}"/><rect x="50" y="22" width="20" height="8" fill="${p.accent}"/><rect x="54" y="15" width="12" height="7" fill="#263238"/><rect x="50" y="27" width="20" height="3" fill="#FBBC05"/>`,
        sideExtra: "",
      };
    case "arctic-scarf":
      return {
        bodyExtra: `<rect x="38" y="78" width="44" height="7" fill="${p.accent}"/><rect x="44" y="85" width="10" height="10" fill="${p.accent}"/><rect x="46" y="92" width="6" height="3" fill="#BAE6FD"/>`,
        headExtra: `<rect x="52" y="28" width="16" height="6" fill="#0288D1"/><rect x="56" y="22" width="8" height="6" fill="#BAE6FD"/>`,
        sideExtra: "",
      };
    case "sakura-clip":
      return {
        bodyExtra: `<rect x="54" y="88" width="12" height="10" fill="#F48FB1"/><rect x="58" y="91" width="4" height="4" fill="#FBBC05"/>`,
        headExtra: `<rect x="64" y="30" width="10" height="6" fill="#FF4D6D"/><rect x="67" y="32" width="4" height="3" fill="#FBBC05"/><rect x="58" y="31" width="6" height="4" fill="#4A7C59"/>`,
        sideExtra: "",
      };
    case "gold-emperor":
      return {
        bodyExtra: `<rect x="40" y="78" width="40" height="6" fill="#0F9D58"/><rect x="56" y="84" width="8" height="14" fill="#0F9D58"/><rect x="58" y="88" width="4" height="4" fill="#FBBC05"/>`,
        headExtra: `<rect x="51" y="28" width="18" height="6" fill="#FBBC05"/><rect x="51" y="22" width="4" height="6" fill="#FBBC05"/><rect x="58" y="20" width="4" height="8" fill="#FBBC05"/><rect x="65" y="22" width="4" height="6" fill="#FBBC05"/><rect x="59" y="29" width="2" height="3" fill="#0F9D58"/>`,
        sideExtra: "",
      };
    case "galaxy-astro":
      return {
        bodyExtra: `<rect x="42" y="78" width="36" height="6" fill="#93C5FD"/><rect x="52" y="87" width="16" height="10" fill="#38BDF8"/><rect x="56" y="90" width="8" height="4" fill="#FBBC05"/>`,
        headExtra: `<rect x="58" y="22" width="4" height="12" fill="#93C5FD"/><rect x="56" y="18" width="8" height="5" fill="#FBBC05"/>`,
        sideExtra: "",
      };
    case "honey-bee":
      return {
        bodyExtra: `<rect x="36" y="85" width="48" height="5" fill="#263238"/><rect x="36" y="95" width="48" height="5" fill="#263238"/>`,
        headExtra: `<rect x="52" y="24" width="4" height="10" fill="#263238"/><rect x="64" y="24" width="4" height="10" fill="#263238"/><rect x="50" y="20" width="6" height="4" fill="#FBBC05"/><rect x="64" y="20" width="6" height="4" fill="#FBBC05"/>`,
        sideExtra: `<rect x="14" y="72" width="10" height="12" fill="#E0F2FE"/><rect x="96" y="72" width="10" height="12" fill="#E0F2FE"/>`,
      };
    case "panda-bamboo":
      return {
        bodyExtra: `<rect x="36" y="78" width="48" height="8" fill="#212121"/>`,
        headExtra: `<rect x="56" y="26" width="8" height="6" fill="#34A853"/><rect x="60" y="22" width="8" height="4" fill="#81C784"/>`,
        sideExtra: `<rect x="98" y="64" width="5" height="48" fill="#34A853"/><rect x="103" y="72" width="6" height="5" fill="#81C784"/><rect x="92" y="84" width="6" height="5" fill="#81C784"/>`,
      };
    case "emerald-dragon":
      return {
        bodyExtra: `<rect x="52" y="88" width="16" height="4" fill="#34D399"/><rect x="52" y="92" width="16" height="4" fill="#0F766E"/>`,
        headExtra: `<rect x="46" y="6" width="28" height="6" fill="#0F766E"/><rect x="32" y="6" width="4" height="10" fill="#065F46"/><rect x="84" y="6" width="4" height="10" fill="#065F46"/>`,
        sideExtra: "",
      };
    case "cyber-neon":
      return {
        bodyExtra: `<rect x="44" y="88" width="32" height="3" fill="#22D3EE"/><rect x="44" y="92" width="32" height="3" fill="#0F172A"/>`,
        headExtra: `<rect x="40" y="4" width="40" height="7" fill="#1E293B"/><rect x="34" y="4" width="4" height="10" fill="#1E293B"/><rect x="82" y="4" width="4" height="10" fill="#1E293B"/>`,
        sideExtra: "",
      };
    case "obsidian-king":
      return {
        bodyExtra: `<rect x="50" y="88" width="20" height="6" fill="#A1A1AA"/>`,
        headExtra: `<rect x="44" y="6" width="32" height="7" fill="#F59E0B"/><rect x="32" y="6" width="4" height="10" fill="#000000"/><rect x="84" y="6" width="4" height="10" fill="#000000"/>`,
        sideExtra: "",
      };
    case "crystal-aurora":
      return {
        bodyExtra: `<rect x="50" y="88" width="20" height="6" fill="#8B5CF6"/><rect x="52" y="94" width="16" height="3" fill="#8B5CF6"/>`,
        headExtra: `<rect x="42" y="6" width="36" height="7" fill="#4C1D95"/><rect x="32" y="6" width="4" height="10" fill="#4C1D95"/><rect x="84" y="6" width="4" height="10" fill="#4C1D95"/>`,
        sideExtra: "",
      };
    case "jade-lotus":
      return {
        bodyExtra: `<rect x="48" y="88" width="24" height="5" fill="#34D399"/><rect x="52" y="93" width="16" height="4" fill="#34D399"/>`,
        headExtra: `<rect x="48" y="20" width="24" height="8" fill="#34D399"/><rect x="54" y="16" width="12" height="4" fill="#34D399"/>`,
        sideExtra: "",
      };
    case "phoenix-ember":
      return {
        bodyExtra: `<rect x="52" y="88" width="16" height="4" fill="#EF4444"/><rect x="52" y="92" width="16" height="4" fill="#991B1B"/>`,
        headExtra: `<rect x="46" y="4" width="28" height="7" fill="#991B1B"/><rect x="32" y="4" width="4" height="10" fill="#450A0A"/><rect x="84" y="4" width="4" height="10" fill="#450A0A"/>`,
        sideExtra: "",
      };
    case "lunar-eclipse":
      return {
        bodyExtra: `<rect x="52" y="88" width="16" height="4" fill="#F59E0B"/><rect x="52" y="92" width="16" height="4" fill="#D97706"/>`,
        headExtra: `<rect x="44" y="4" width="32" height="9" fill="#27272A"/><rect x="52" y="8" width="16" height="5" fill="#F5F5F4"/><rect x="32" y="6" width="4" height="10" fill="#27272A"/><rect x="84" y="6" width="4" height="10" fill="#27272A"/>`,
        sideExtra: "",
      };
    case "steampunk-clock":
      return {
        bodyExtra: `<rect x="48" y="88" width="24" height="6" fill="#D97706"/><rect x="54" y="94" width="12" height="3" fill="#D97706"/><rect x="52" y="97" width="16" height="3" fill="#B45309"/>`,
        headExtra: `<rect x="48" y="16" width="24" height="10" fill="#292524"/><rect x="54" y="14" width="12" height="3" fill="#D97706"/><rect x="56" y="10" width="8" height="4" fill="#F5F5F4"/>`,
        sideExtra: "",
      };
    case "coral-mermaid":
      return {
        bodyExtra: `<rect x="40" y="104" width="14" height="8" fill="#22D3EE"/><rect x="66" y="104" width="14" height="8" fill="#22D3EE"/>`,
        headExtra: `<rect x="42" y="6" width="36" height="7" fill="#0E7490"/>`,
        sideExtra: "",
      };
    case "phantom-opera":
      return {
        bodyExtra: `<rect x="40" y="78" width="40" height="6" fill="#7F1D1D"/><rect x="40" y="84" width="40" height="4" fill="#7F1D1D"/>`,
        headExtra: `<rect x="44" y="16" width="32" height="7" fill="#0F0D0C"/><rect x="52" y="10" width="16" height="6" fill="#FFF1F2"/>`,
        sideExtra: "",
      };
    case "velvet-vampire":
      return {
        bodyExtra: `<rect x="36" y="78" width="48" height="6" fill="#7F1D1D"/><rect x="40" y="84" width="40" height="4" fill="#BE185D"/>`,
        headExtra: `<rect x="46" y="4" width="28" height="7" fill="#9D174D"/>`,
        sideExtra: "",
      };
    case "samurai-shogun":
      return {
        bodyExtra: `<rect x="38" y="78" width="44" height="7" fill="#5B21B6"/><rect x="50" y="84" width="20" height="4" fill="#B45309"/>`,
        headExtra: `<rect x="42" y="4" width="36" height="10" fill="#0B0B0B"/><rect x="52" y="8" width="16" height="6" fill="#F5F5F4"/><rect x="32" y="6" width="4" height="10" fill="#0B0B0B"/><rect x="84" y="6" width="4" height="10" fill="#0B0B0B"/>`,
        sideExtra: "",
      };
    case "porcelain-ming":
      return {
        bodyExtra: `<rect x="48" y="88" width="24" height="4" fill="#1E3A8A"/><rect x="52" y="92" width="16" height="4" fill="#FBBF24"/>`,
        headExtra: `<rect x="46" y="6" width="28" height="7" fill="#172554"/>`,
        sideExtra: "",
      };
    case "amber-fossil":
      return {
        bodyExtra: `<rect x="52" y="88" width="16" height="4" fill="#D97706"/><rect x="52" y="92" width="16" height="4" fill="#B45309"/>`,
        headExtra: `<rect x="46" y="4" width="28" height="7" fill="#92400E"/><rect x="32" y="6" width="4" height="10" fill="#451A03"/><rect x="84" y="6" width="4" height="10" fill="#451A03"/>`,
        sideExtra: "",
      };
    case "prism-diamond":
      return {
        bodyExtra: `<rect x="48" y="88" width="24" height="6" fill="#8B5CF6"/><rect x="54" y="94" width="12" height="3" fill="#8B5CF6"/><rect x="52" y="97" width="16" height="3" fill="#C026D3"/>`,
        headExtra: `<rect x="44" y="4" width="32" height="8" fill="#0F172A"/><rect x="52" y="6" width="16" height="4" fill="#F8FAFC"/>`,
        sideExtra: "",
      };
    case "celestial-angel":
      return {
        bodyExtra: `<rect x="40" y="78" width="40" height="6" fill="#8B5CF6"/><rect x="52" y="84" width="16" height="4" fill="#FBBF24"/>`,
        headExtra: `<rect x="48" y="2" width="24" height="9" fill="#0B0C10"/><rect x="56" y="6" width="8" height="4" fill="#FBBF24"/>`,
        sideExtra: "",
      };
    case "espresso-barista":
      return {
        bodyExtra: `<rect x="40" y="78" width="40" height="6" fill="#78350F"/><rect x="52" y="84" width="16" height="4" fill="#D97706"/>`,
        headExtra: `<rect x="44" y="4" width="32" height="8" fill="#0F172A"/><rect x="54" y="6" width="12" height="4" fill="#FEF3C7"/>`,
        sideExtra: "",
      };
    case "moss-guardian":
      return {
        bodyExtra: `<rect x="40" y="78" width="40" height="6" fill="#065F46"/><rect x="52" y="84" width="16" height="4" fill="#34D399"/>`,
        headExtra: `<rect x="46" y="4" width="28" height="7" fill="#0F4D2C"/>`,
        sideExtra: "",
      };
    case "thunder-kirin":
      return {
        bodyExtra: `<rect x="50" y="88" width="20" height="4" fill="#F59E0B"/><rect x="52" y="92" width="16" height="4" fill="#D97706"/>`,
        headExtra: `<rect x="44" y="4" width="32" height="8" fill="#020617"/><rect x="52" y="6" width="16" height="4" fill="#F59E0B"/><rect x="32" y="4" width="4" height="10" fill="#020617"/><rect x="84" y="4" width="4" height="10" fill="#020617"/>`,
        sideExtra: "",
      };
    case "starlight-alchemist":
      return {
        bodyExtra: `<rect x="48" y="88" width="24" height="6" fill="#FBBF24"/><rect x="54" y="94" width="12" height="3" fill="#FBBF24"/><rect x="52" y="97" width="16" height="3" fill="#C026D3"/>`,
        headExtra: `<rect x="42" y="4" width="36" height="8" fill="#0A0A12"/><rect x="54" y="6" width="12" height="4" fill="#FBBF24"/>`,
        sideExtra: "",
      };
    default:
      return { bodyExtra: "", headExtra: "", sideExtra: "" };
  }
}

function pikachuAccessoryParts(spec: RareCharacterSpec): { bodyExtra: string; headExtra: string; sideExtra: string } {
  const p = spec.palette;
  switch (spec.accessory) {
    case "pika-detective":
      return {
        bodyExtra: `<rect x="44" y="80" width="32" height="5" fill="#795548"/><rect x="56" y="85" width="8" height="4" fill="#5D4037"/>`,
        headExtra: `<rect x="40" y="30" width="40" height="5" fill="#5D4037"/><rect x="45" y="20" width="30" height="10" fill="#795548"/><rect x="45" y="27" width="30" height="3" fill="#5D4037"/>`,
        sideExtra: `<rect x="14" y="76" width="8" height="8" fill="#38BDF8"/><rect x="16" y="78" width="4" height="4" fill="#E0F2FE"/><rect x="16" y="84" width="4" height="10" fill="#795548"/>`,
      };
    case "pika-surf":
      return {
        bodyExtra: `<rect x="40" y="78" width="40" height="6" fill="${p.accent}"/><rect x="46" y="84" width="10" height="10" fill="#80DEEA"/>`,
        headExtra: "",
        sideExtra: `<rect x="12" y="66" width="10" height="46" fill="#0288D1"/><rect x="15" y="72" width="4" height="34" fill="#BAE6FD"/>`,
      };
    case "pika-ninja":
      return {
        bodyExtra: `<rect x="38" y="78" width="44" height="7" fill="${p.accent}"/><rect x="44" y="85" width="10" height="12" fill="#4A7C59"/>`,
        headExtra: `<rect x="32" y="35" width="56" height="7" fill="${p.accent}"/><rect x="50" y="36" width="20" height="5" fill="#C8DEC9"/><rect x="57" y="37" width="6" height="3" fill="#166534"/>`,
        sideExtra: `<rect x="12" y="42" width="10" height="4" fill="#90A4AE"/><rect x="15" y="39" width="4" height="10" fill="#90A4AE"/>`,
      };
    case "pika-shiny":
      return {
        bodyExtra: `<rect x="40" y="78" width="40" height="6" fill="#B45309"/><rect x="56" y="84" width="8" height="10" fill="#FBBC05"/>`,
        headExtra: `<rect x="49" y="28" width="22" height="6" fill="#FBBC05"/><rect x="49" y="21" width="5" height="7" fill="#FBBC05"/><rect x="57" y="19" width="6" height="9" fill="#FBBC05"/><rect x="66" y="21" width="5" height="7" fill="#FBBC05"/><rect x="58" y="29" width="4" height="3" fill="#FF4D6D"/>`,
        sideExtra: "",
      };
    case "pika-classic":
    default:
      return {
        bodyExtra: `<rect x="42" y="82" width="36" height="4" fill="#F59E0B"/><rect x="46" y="92" width="28" height="4" fill="#F59E0B"/>`,
        headExtra: "",
        sideExtra: "",
      };
  }
}

export interface CharacterRenderOptions {
  /** Kích thước khung: 120x136 cho sân nựng & file static; 120x120 cho ô bộ sưu tập /forest. */
  canvas?: "stage" | "card";
  /** Hiện nền phẳng bên trong SVG (dùng cho file static và thẻ /forest). */
  withBackdrop?: boolean;
  /** Biểu cảm mặc định khi render tĩnh. */
  staticMood?: CharacterMood;
  className?: string;
}

function renderLabubuInner(spec: RareCharacterSpec, staticMood?: CharacterMood): string {
  const p = spec.palette;
  const { bodyExtra, headExtra, sideExtra } = labubuAccessoryParts(spec);
  const earFur = spec.accessory === "panda-bamboo" ? "#212121" : p.fur;
  const earLight = spec.accessory === "panda-bamboo" ? "#424242" : p.furLight;
  const pawColor = spec.accessory === "panda-bamboo" ? "#212121" : p.face;
  const faces = labubuFaces(p, spec.accessory);
  const faceMarkup = staticMood ? isolateStaticMood(faces, staticMood) : faces;

  return `<rect class="lb-ground" x="16" y="118" width="88" height="6" fill="${p.ground}"/>
  ${sideExtra}
  <g class="lb-body">
    <rect x="41" y="106" width="14" height="8" fill="${p.furShade}"/>
    <rect x="39" y="112" width="16" height="6" fill="${pawColor}"/>
    <rect x="65" y="106" width="14" height="8" fill="${p.furShade}"/>
    <rect x="65" y="112" width="16" height="6" fill="${pawColor}"/>
    <g class="lb-arm lb-arm-l">
      <rect x="24" y="82" width="12" height="14" fill="${earFur}"/>
      <rect x="24" y="94" width="10" height="6" fill="${pawColor}"/>
    </g>
    <g class="lb-arm lb-arm-r">
      <rect x="84" y="82" width="12" height="14" fill="${earFur}"/>
      <rect x="86" y="94" width="10" height="6" fill="${pawColor}"/>
    </g>
    <rect x="36" y="78" width="48" height="30" fill="${p.fur}"/>
    <rect x="36" y="102" width="48" height="6" fill="${p.furShade}"/>
    <rect x="46" y="84" width="28" height="20" fill="${p.face}"/>
    ${bodyExtra}
    <g class="lb-head">
      <g class="lb-ear lb-ear-l">
        <rect x="34" y="12" width="16" height="28" fill="${earFur}"/>
        <rect x="38" y="8" width="8" height="4" fill="${earLight}"/>
        <rect x="38" y="16" width="8" height="18" fill="${p.earInner}"/>
      </g>
      <g class="lb-ear lb-ear-r">
        <rect x="70" y="12" width="16" height="28" fill="${earFur}"/>
        <rect x="74" y="8" width="8" height="4" fill="${earLight}"/>
        <rect x="74" y="16" width="8" height="18" fill="${p.earInner}"/>
      </g>
      ${headExtra}
      <rect x="34" y="34" width="52" height="4" fill="${p.furLight}"/>
      <rect x="26" y="38" width="68" height="42" fill="${p.fur}"/>
      <rect x="22" y="46" width="4" height="22" fill="${p.furShade}"/>
      <rect x="94" y="46" width="4" height="22" fill="${p.furShade}"/>
      <rect x="30" y="76" width="60" height="4" fill="${p.furShade}"/>
      <rect x="38" y="42" width="44" height="4" fill="${p.face}"/>
      <rect x="34" y="46" width="52" height="30" fill="${p.face}"/>
      <rect x="58" y="59" width="4" height="3" fill="${p.nose}"/>
      <g class="lb-cheeks">
        <rect class="lb-cheek" x="36" y="60" width="6" height="5" fill="${p.cheek}"/>
        <rect class="lb-cheek" x="78" y="60" width="6" height="5" fill="${p.cheek}"/>
        <rect class="lb-cheek-hot" x="36" y="60" width="6" height="5" fill="${p.cheekHot}"/>
        <rect class="lb-cheek-hot" x="78" y="60" width="6" height="5" fill="${p.cheekHot}"/>
      </g>
      ${faceMarkup}
    </g>
  </g>
  <rect class="lb-spark lb-spark-a" x="14" y="28" width="6" height="6" fill="${p.particleA}"/>
  <rect class="lb-spark lb-spark-b" x="100" y="22" width="5" height="5" fill="${p.particleB}"/>
  <rect class="lb-spark lb-spark-c" x="18" y="72" width="4" height="4" fill="${p.particleB}"/>`;
}

function renderPikachuInner(spec: RareCharacterSpec, staticMood?: CharacterMood): string {
  const p = spec.palette;
  const { bodyExtra, headExtra, sideExtra } = pikachuAccessoryParts(spec);
  const faces = pikachuFaces(p, spec.accessory);
  const faceMarkup = staticMood ? isolateStaticMood(faces, staticMood) : faces;
  const tip = p.earTip ?? "#141413";
  const tailBase = spec.accessory === "pika-surf" ? "#0288D1" : "#795548";

  return `<rect class="lb-ground" x="16" y="118" width="88" height="6" fill="${p.ground}"/>
  ${sideExtra}
  <g class="lb-body">
    <g class="lb-tail">
      <rect x="82" y="96" width="8" height="6" fill="${tailBase}"/>
      <rect x="88" y="88" width="8" height="10" fill="${p.furShade}"/>
      <rect x="92" y="76" width="12" height="12" fill="${p.fur}"/>
      <rect x="96" y="60" width="14" height="16" fill="${p.furLight}"/>
    </g>
    <rect x="41" y="108" width="12" height="6" fill="${p.furShade}"/>
    <rect x="38" y="112" width="15" height="6" fill="${p.furLight}"/>
    <rect x="67" y="108" width="12" height="6" fill="${p.furShade}"/>
    <rect x="67" y="112" width="15" height="6" fill="${p.furLight}"/>
    <g class="lb-arm lb-arm-l">
      <rect x="26" y="84" width="10" height="14" fill="${p.fur}"/>
      <rect x="26" y="94" width="8" height="5" fill="${p.furLight}"/>
    </g>
    <g class="lb-arm lb-arm-r">
      <rect x="84" y="84" width="10" height="14" fill="${p.fur}"/>
      <rect x="86" y="94" width="8" height="5" fill="${p.furLight}"/>
    </g>
    <rect x="36" y="78" width="48" height="32" fill="${p.fur}"/>
    <rect x="36" y="104" width="48" height="6" fill="${p.furShade}"/>
    <rect x="46" y="84" width="28" height="18" fill="${p.furLight}"/>
    ${bodyExtra}
    <g class="lb-head">
      <g class="lb-ear lb-ear-l">
        <rect x="34" y="24" width="12" height="18" fill="${p.fur}"/>
        <rect x="28" y="16" width="12" height="12" fill="${p.fur}"/>
        <rect x="24" y="10" width="10" height="8" fill="${tip}"/>
      </g>
      <g class="lb-ear lb-ear-r">
        <rect x="74" y="24" width="12" height="18" fill="${p.fur}"/>
        <rect x="80" y="16" width="12" height="12" fill="${p.fur}"/>
        <rect x="86" y="10" width="10" height="8" fill="${tip}"/>
      </g>
      ${headExtra}
      <rect x="36" y="34" width="48" height="4" fill="${p.furLight}"/>
      <rect x="30" y="38" width="60" height="40" fill="${p.fur}"/>
      <rect x="26" y="48" width="4" height="22" fill="${p.fur}"/>
      <rect x="90" y="48" width="4" height="22" fill="${p.fur}"/>
      <rect x="34" y="74" width="52" height="4" fill="${p.furShade}"/>
      <rect x="58" y="59" width="4" height="3" fill="${p.nose}"/>
      <g class="lb-cheeks">
        <rect class="lb-cheek" x="33" y="60" width="8" height="7" fill="${p.cheek}"/>
        <rect class="lb-cheek" x="79" y="60" width="8" height="7" fill="${p.cheek}"/>
        <rect class="lb-cheek-hot" x="33" y="60" width="8" height="7" fill="${p.cheekHot}"/>
        <rect class="lb-cheek-hot" x="79" y="60" width="8" height="7" fill="${p.cheekHot}"/>
      </g>
      ${faceMarkup}
    </g>
  </g>
  <rect class="lb-spark lb-spark-a" x="14" y="28" width="6" height="6" fill="${p.particleA}"/>
  <rect class="lb-spark lb-spark-b" x="102" y="24" width="5" height="5" fill="${p.particleB}"/>
  <rect class="lb-spark lb-spark-c" x="16" y="54" width="4" height="4" fill="${p.particleB}"/>`;
}

/** Chỉ giữ lại duy nhất group biểu cảm cần render cho SVG tĩnh hoặc thẻ /forest. */
function isolateStaticMood(faces: string, mood: CharacterMood): string {
  const re = new RegExp(`<g class="lb-face lb-face-${mood}">([\\s\\S]*?)</g>\\s*(?=<g class="lb-face|$)`);
  const m = re.exec(faces);
  return m ? `<g class="lb-face lb-face-${mood}">${m[1]}</g>` : "";
}

export function renderCharacterBlockSvg(spec: RareCharacterSpec, options: CharacterRenderOptions = {}): string {
  const canvas = options.canvas ?? "stage";
  const viewBox = canvas === "card" ? "0 0 120 120" : "0 0 120 136";
  const backdrop = options.withBackdrop
    ? `<rect width="120" height="${canvas === "card" ? 120 : 136}" fill="${spec.palette.bg}"/>`
    : "";
  const inner = spec.species === "pikachu"
    ? renderPikachuInner(spec, options.staticMood)
    : renderLabubuInner(spec, options.staticMood);
  const body = canvas === "card" ? `<g transform="translate(0 -9)">${inner}</g>` : inner;
  const cls = options.className ?? "labubu-svg";
  const aria = options.withBackdrop
    ? ` role="img" aria-label="${escapeHtml(spec.name)}"`
    : ` aria-hidden="true" focusable="false"`;

  return `<svg class="${escapeHtml(cls)}" viewBox="${viewBox}" shape-rendering="crispEdges"${aria}>${backdrop}${body}</svg>`;
}

export function renderStaticCharacterFileSvg(spec: RareCharacterSpec): string {
  const inner = spec.species === "pikachu"
    ? renderPikachuInner(spec, spec.defaultMood)
    : renderLabubuInner(spec, spec.defaultMood);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 136" shape-rendering="crispEdges" role="img" aria-label="${escapeHtml(spec.name)}">
  <rect width="120" height="136" fill="${spec.palette.bg}"/>
  ${inner}
</svg>\n`;
}
