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
import cyberImg from '../assets/labubu/labubu-cyber-neon.webp';
import diamondImg from '../assets/labubu/labubu-prism-diamond.webp';
import sakuraImg from '../assets/labubu/labubu-sakura-mochi.webp';
import taroImg from '../assets/labubu/labubu-taro-cloud.webp';
import obsidianImg from '../assets/labubu/labubu-obsidian-king.webp';
import amberFossilImg from '../assets/labubu/labubu-amber-fossil.webp';
import celestialImg from '../assets/labubu/labubu-celestial-angel.webp';
import coralImg from '../assets/labubu/labubu-coral-mermaid.webp';
import crystalImg from '../assets/labubu/labubu-crystal-aurora.webp';
import emeraldDragonImg from '../assets/labubu/labubu-emerald-dragon.webp';
import espressoImg from '../assets/labubu/labubu-espresso-barista.webp';
import jadeLotusImg from '../assets/labubu/labubu-jade-lotus.webp';
import lunarImg from '../assets/labubu/labubu-lunar-eclipse.webp';
import mossImg from '../assets/labubu/labubu-moss-guardian.webp';
import phantomImg from '../assets/labubu/labubu-phantom-opera.webp';
import phoenixImg from '../assets/labubu/labubu-phoenix-ember.webp';
import porcelainImg from '../assets/labubu/labubu-porcelain-ming.webp';
import samuraiImg from '../assets/labubu/labubu-samurai-shogun.webp';
import alchemistImg from '../assets/labubu/labubu-starlight-alchemist.webp';
import steampunkImg from '../assets/labubu/labubu-steampunk-clock.webp';
import kirinImg from '../assets/labubu/labubu-thunder-kirin.webp';
import vampireImg from '../assets/labubu/labubu-velvet-vampire.webp';

/**
 * Labubu Pet Cuddle — roster and the free retention-milestone unlock rule.
 *
 * Unlock rule (transparent, never sold): every character carries a fixed
 * `thresholdMinutes` milestone. A character is unlocked the moment the
 * account's cumulative Word-Break retention time (D1
 * `retention_balances.total_seconds`, the same ledger the /word-break HUD
 * writes) reaches that milestone. Milestones never spend or deduct time, so
 * the hint-exchange balance on /word-break is untouched. No random draws,
 * no paid tiers, no purchasable odds.
 *
 * Persistence: signed-in accounts keep cosmetic sanctuary state (affection,
 * last selected companion) in localStorage keyed by Google `sub`; guests
 * play in ephemeral React state only.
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
  /** Cumulative Word-Break retention minutes that unlock this character for free. */
  thresholdMinutes: number;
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
    name: 'Labubu Cyber Neon',
    titleVi: 'Cyber Neon đêm: bốn màu Google lệch kênh, tín hiệu nhiễu đáng yêu',
    titleEn: 'Google 4-color channel-shift glitch, static-heart signature',
    rarity: 'MYTHIC',
    thresholdMinutes: 5400,
    eyes: 'squint',
    accessory: 'glitch',
    palette: { suit: '#3C4043', suitShade: '#202124', face: '#E8F0FE', innerEar: '#4285F4', cheek: '#FBBC05', accent: '#34A853' },
    image: cyberImg,
  },
  {
    id: 'diamond',
    name: 'Labubu Prism Diamond',
    titleVi: 'Kim cương lăng kính đêm, ngực gắn bảo thạch cầu vồng',
    titleEn: 'Crystal-white suit with a rainbow prism gem on its chest',
    rarity: 'MYTHIC',
    thresholdMinutes: 5760,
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
    thresholdMinutes: 6120,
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
    thresholdMinutes: 6480,
    eyes: 'round',
    accessory: 'obsidian-crown',
    palette: { suit: '#2B2B33', suitShade: '#17171D', face: '#E8E4F5', innerEar: '#8E7CC3', cheek: '#B39DDB', accent: '#8E7CC3' },
    image: obsidianImg,
  },
  {
    id: 'moss',
    name: 'Labubu Moss Guardian',
    titleVi: 'Hộ vệ rêu rừng — người gác thầm lặng của khu vườn đêm',
    titleEn: 'Moss Guardian — quiet keeper of the night garden',
    rarity: 'RARE',
    thresholdMinutes: 1800,
    eyes: 'round',
    accessory: 'sprout',
    palette: { suit: '#7A9B6D', suitShade: '#5C7A52', face: '#FFF6E9', innerEar: '#B9D9A8', cheek: '#A8C69A', accent: '#137333' },
    image: mossImg,
  },
  {
    id: 'espresso',
    name: 'Labubu Espresso Barista',
    titleVi: 'Barista espresso đêm — thức khuya cùng bạn',
    titleEn: 'Night espresso barista — keeps you company past midnight',
    rarity: 'RARE',
    thresholdMinutes: 2160,
    eyes: 'round',
    accessory: 'heart',
    palette: { suit: '#8D6E63', suitShade: '#6D4C41', face: '#FFF3E0', innerEar: '#D7CCC8', cheek: '#BCAAA4', accent: '#FBBC05' },
    image: espressoImg,
  },
  {
    id: 'jade-lotus',
    name: 'Labubu Jade Lotus',
    titleVi: 'Sen ngọc bích thanh tịnh giữa hồ đêm',
    titleEn: 'Jade lotus serenity on a midnight pond',
    rarity: 'RARE',
    thresholdMinutes: 2520,
    eyes: 'round',
    accessory: 'leaf-crown',
    palette: { suit: '#57B98A', suitShade: '#3E9A6A', face: '#EFFAF3', innerEar: '#B9E7CC', cheek: '#8FD0AE', accent: '#F8BBD0' },
    image: jadeLotusImg,
  },
  {
    id: 'coral',
    name: 'Labubu Coral Mermaid',
    titleVi: 'Nàng tiên cá san hô dưới làn nước đêm',
    titleEn: 'Coral mermaid beneath moonlit water',
    rarity: 'RARE',
    thresholdMinutes: 2880,
    eyes: 'heart',
    accessory: 'heart',
    palette: { suit: '#F08A7A', suitShade: '#D96A57', face: '#FFF1EA', innerEar: '#FFC9B8', cheek: '#FF9E8A', accent: '#4285F4' },
    image: coralImg,
  },
  {
    id: 'lunar',
    name: 'Labubu Lunar Eclipse',
    titleVi: 'Nhật thực đêm — vành hào quang quanh người',
    titleEn: 'Lunar eclipse — a corona halo around its silhouette',
    rarity: 'SECRET',
    thresholdMinutes: 3240,
    eyes: 'round',
    accessory: 'visor',
    palette: { suit: '#3C4043', suitShade: '#202124', face: '#E8EAED', innerEar: '#9AA0A6', cheek: '#BDC1C6', accent: '#FBBC05' },
    image: lunarImg,
  },
  {
    id: 'vampire',
    name: 'Labubu Velvet Vampire',
    titleVi: 'Ma cà rồng nhung — quý tộc của màn đêm',
    titleEn: 'Velvet vampire — royalty of the night',
    rarity: 'SECRET',
    thresholdMinutes: 3600,
    eyes: 'squint',
    accessory: 'hat',
    palette: { suit: '#5E2129', suitShade: '#40161D', face: '#F1E4E4', innerEar: '#D7A1A1', cheek: '#C98A94', accent: '#EA4335' },
    image: vampireImg,
  },
  {
    id: 'phantom',
    name: 'Labubu Phantom Opera',
    titleVi: 'Bóng ma nhà hát — giai điệu ám ảnh dưới đèn chùm',
    titleEn: 'Phantom of the opera — haunting melodies under the chandelier',
    rarity: 'SECRET',
    thresholdMinutes: 3960,
    eyes: 'squint',
    accessory: 'hat',
    palette: { suit: '#444B6E', suitShade: '#323757', face: '#ECEFFA', innerEar: '#C5CAE9', cheek: '#9FA8DA', accent: '#FBBC05' },
    image: phantomImg,
  },
  {
    id: 'celestial',
    name: 'Labubu Celestial Angel',
    titleVi: 'Thiên thần giáng thế — cánh trắng ánh sao',
    titleEn: 'Celestial angel — starlit white wings',
    rarity: 'SECRET',
    thresholdMinutes: 4320,
    eyes: 'heart',
    accessory: 'wings',
    palette: { suit: '#F5F0E6', suitShade: '#E3D8C3', face: '#FFFFFF', innerEar: '#FFE9A8', cheek: '#F8BBD0', accent: '#FBBC05' },
    image: celestialImg,
  },
  {
    id: 'crystal',
    name: 'Labubu Crystal Aurora',
    titleVi: 'Cực quang pha lê — ánh bắc cực chảy trên bộ lông',
    titleEn: 'Crystal aurora — northern lights flowing over its fur',
    rarity: 'SECRET',
    thresholdMinutes: 4680,
    eyes: 'round',
    accessory: 'prism',
    palette: { suit: '#A8D8EA', suitShade: '#7FB8D4', face: '#F2FBFF', innerEar: '#C8F0FF', cheek: '#A8D8EA', accent: '#34A853' },
    image: crystalImg,
  },
  {
    id: 'porcelain',
    name: 'Labubu Porcelain Ming',
    titleVi: 'Sứ Minh hoa lam — thanh nhã như đồ gốm quý',
    titleEn: 'Ming porcelain blue-and-white — elegant as fine ceramic',
    rarity: 'SECRET',
    thresholdMinutes: 5040,
    eyes: 'round',
    accessory: 'leaf-crown',
    palette: { suit: '#F4F8FC', suitShade: '#D6E4F0', face: '#FFFFFF', innerEar: '#A8C8E8', cheek: '#B9D2EC', accent: '#4285F4' },
    image: porcelainImg,
  },
  {
    id: 'amber',
    name: 'Labubu Amber Fossil',
    titleVi: 'Hóa thạch hổ phách — bảo vật từ thời xa xưa',
    titleEn: 'Amber fossil — a treasure from ancient times',
    rarity: 'MYTHIC',
    thresholdMinutes: 6840,
    eyes: 'round',
    accessory: 'prism',
    palette: { suit: '#D98E2B', suitShade: '#B06E14', face: '#FFF3D6', innerEar: '#FFD98A', cheek: '#F2B95E', accent: '#8D5524' },
    image: amberFossilImg,
  },
  {
    id: 'emerald-dragon',
    name: 'Labubu Emerald Dragon',
    titleVi: 'Rồng ngọc lục bảo — hơi thở thần thoại',
    titleEn: 'Emerald dragon — a mythic breath of legend',
    rarity: 'MYTHIC',
    thresholdMinutes: 7200,
    eyes: 'squint',
    accessory: 'leaf-crown',
    palette: { suit: '#0E7A5F', suitShade: '#095C48', face: '#E2F5EC', innerEar: '#8FE3C0', cheek: '#5FC9A0', accent: '#FBBC05' },
    image: emeraldDragonImg,
  },
  {
    id: 'phoenix',
    name: 'Labubu Phoenix Ember',
    titleVi: 'Phượng hoàng than lửa — tái sinh từ tro tàn',
    titleEn: 'Phoenix ember — reborn from the ashes',
    rarity: 'MYTHIC',
    thresholdMinutes: 7560,
    eyes: 'squint',
    accessory: 'wings',
    palette: { suit: '#E8590C', suitShade: '#C2410C', face: '#FFF1E0', innerEar: '#FFD8A8', cheek: '#FFA94D', accent: '#FBBC05' },
    image: phoenixImg,
  },
  {
    id: 'samurai',
    name: 'Labubu Samurai Shogun',
    titleVi: 'Võ sĩ Shogun — danh dự và kiếm trong đêm',
    titleEn: 'Samurai Shogun — honor and blade in the night',
    rarity: 'MYTHIC',
    thresholdMinutes: 7920,
    eyes: 'squint',
    accessory: 'hat',
    palette: { suit: '#37474F', suitShade: '#263238', face: '#ECEFF1', innerEar: '#B0BEC5', cheek: '#90A4AE', accent: '#EA4335' },
    image: samuraiImg,
  },
  {
    id: 'alchemist',
    name: 'Labubu Starlight Alchemist',
    titleVi: 'Nhà giả kim ánh sao — biến đêm thành vàng',
    titleEn: 'Starlight alchemist — turns night into gold',
    rarity: 'MYTHIC',
    thresholdMinutes: 8280,
    eyes: 'round',
    accessory: 'visor',
    palette: { suit: '#5E35B1', suitShade: '#4527A0', face: '#EDE7F6', innerEar: '#B39DDB', cheek: '#9575CD', accent: '#FBBC05' },
    image: alchemistImg,
  },
  {
    id: 'steampunk',
    name: 'Labubu Steampunk Clock',
    titleVi: 'Đồng hồ hơi nước — người canh giữ thời gian',
    titleEn: 'Steampunk clock — keeper of time itself',
    rarity: 'MYTHIC',
    thresholdMinutes: 8640,
    eyes: 'round',
    accessory: 'crown',
    palette: { suit: '#8D6E63', suitShade: '#6D4C41', face: '#FBE9D9', innerEar: '#D2A679', cheek: '#BCAAA4', accent: '#E8A317' },
    image: steampunkImg,
  },
  {
    id: 'kirin',
    name: 'Labubu Thunder Kirin',
    titleVi: 'Kỳ lân sấm — thánh thú gọi bão đêm',
    titleEn: 'Thunder Kirin — sacred beast calling the storm',
    rarity: 'MYTHIC',
    thresholdMinutes: 9000,
    eyes: 'squint',
    accessory: 'visor',
    palette: { suit: '#78909C', suitShade: '#546E7A', face: '#E3F2FD', innerEar: '#BBDEFB', cheek: '#90CAF9', accent: '#34E1E1' },
    image: kirinImg,
  },
  {
    id: 'taro',
    name: 'Labubu Taro Cloud',
    titleVi: 'Bộ lông tím khoai môn mềm như mây, mắt mơ màng',
    titleEn: 'Soft taro-purple cloud suit, dreamy eyes',
    rarity: 'MYTHIC',
    thresholdMinutes: 9360,
    eyes: 'round',
    accessory: 'sakura',
    palette: { suit: '#C5A3E0', suitShade: '#A678D1', face: '#F6EEFF', innerEar: '#E3D0FF', cheek: '#D8B4FE', accent: '#8E44AD' },
    image: taroImg,
  },
] as const;

export const LABUBU_BY_ID: Record<string, LabubuCharacterDef> = Object.fromEntries(
  LABUBU_ROSTER.map((c) => [c.id, c])
);

/** Roster ordered by unlock milestone (ascending) — the free unlock path. */
export const LABUBU_UNLOCK_ORDER: readonly LabubuCharacterDef[] = [...LABUBU_ROSTER].sort(
  (a, b) => a.thresholdMinutes - b.thresholdMinutes
);

/** Characters unlocked by `totalMinutes` of cumulative retention time. */
export function unlockedLabubuIds(totalMinutes: number): string[] {
  const safe = Number.isFinite(totalMinutes) ? Math.max(0, Math.floor(totalMinutes)) : 0;
  return LABUBU_UNLOCK_ORDER.filter((c) => safe >= c.thresholdMinutes).map((c) => c.id);
}

/** Next character still locked at `totalMinutes` (null once everyone is unlocked). */
export function nextLabubuMilestone(totalMinutes: number): LabubuCharacterDef | null {
  const safe = Number.isFinite(totalMinutes) ? Math.max(0, Math.floor(totalMinutes)) : 0;
  return LABUBU_UNLOCK_ORDER.find((c) => safe < c.thresholdMinutes) ?? null;
}

export interface LabubuSanctuaryState {
  version: 2;
  /** Google sub this sanctuary belongs to — never carried across accounts. */
  sub: string;
  affection: Record<string, number>;
  selectedId: string | null;
  createdAt: string;
  updatedAt: string;
}

const SANCTUARY_STORAGE_KEY = 'pinnote_labubu_sanctuary_v2';

export function createEmptySanctuary(sub: string): LabubuSanctuaryState {
  const now = new Date().toISOString();
  return { version: 2, sub, affection: {}, selectedId: null, createdAt: now, updatedAt: now };
}

/** Loads cosmetic sanctuary state for a signed-in account (guests pass null). */
export function loadSanctuary(sub: string | null): LabubuSanctuaryState | null {
  if (!sub || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SANCTUARY_STORAGE_KEY);
    if (!raw) return createEmptySanctuary(sub);
    const parsed = JSON.parse(raw) as Partial<LabubuSanctuaryState>;
    if (!parsed || parsed.sub !== sub || parsed.version !== 2) return createEmptySanctuary(sub);
    return {
      ...createEmptySanctuary(sub),
      ...parsed,
      affection: parsed.affection && typeof parsed.affection === 'object' ? parsed.affection : {},
      selectedId: typeof parsed.selectedId === 'string' && LABUBU_BY_ID[parsed.selectedId] ? parsed.selectedId : null,
    };
  } catch {
    return createEmptySanctuary(sub);
  }
}

/** Persists cosmetic sanctuary state. Callers gate on a signed-in account. */
export function saveSanctuary(state: LabubuSanctuaryState): void {
  if (typeof window === 'undefined') return;
  try {
    const next: LabubuSanctuaryState = { ...state, updatedAt: new Date().toISOString() };
    window.localStorage.setItem(SANCTUARY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage quota / private mode — in-memory state still serves this session.
  }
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
