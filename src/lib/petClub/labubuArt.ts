/**
 * Labubu inline SVG cho Pet Club (`/pet-club`).
 * Phong cách Flat Geometric Block (Minecraft tối giản): 100% <rect> sắc cạnh 0px,
 * màu phẳng, không đường cong/gradient/viền đen.
 * Biểu cảm được đổi bằng data-mood trên nút chứa SVG.
 */

export const LABUBU_STAGE_NAMES = [
  "Trứng mới",
  "Mầm nhỏ",
  "Bạn đồng hành",
  "Rất vui vẻ",
  "Labubu trưởng thành",
] as const;

export function labubuStageName(stage: number): string {
  const index = Math.max(0, Math.min(LABUBU_STAGE_NAMES.length - 1, Math.floor(stage)));
  return LABUBU_STAGE_NAMES[index];
}

export interface LabubuBlockPalette {
  fur: string;
  furShade: string;
  furLight: string;
  face: string;
  earInner: string;
  cheek: string;
  cheekHot: string;
  nose: string;
  ground: string;
  particleA: string;
  particleB: string;
  accent: string;
}

export const LABUBU_PALETTES = {
  chestnut: {
    fur: "#795548",
    furShade: "#5D4037",
    furLight: "#8D6E63",
    face: "#F5EFE6",
    earInner: "#F48FB1",
    cheek: "#F48FB1",
    cheekHot: "#FF4D6D",
    nose: "#E5989B",
    ground: "#D7CCC8",
    particleA: "#FBBC05",
    particleB: "#81C784",
    accent: "#4A7C59",
  },
  cream: {
    fur: "#F5EFE6",
    furShade: "#DDD1C1",
    furLight: "#FFFDF9",
    face: "#FFF9F2",
    earInner: "#E5989B",
    cheek: "#FF8A80",
    cheekHot: "#FF4D6D",
    nose: "#C97B7F",
    ground: "#D7CCC8",
    particleA: "#FBBC05",
    particleB: "#F48FB1",
    accent: "#795548",
  },
  rose: {
    fur: "#E5989B",
    furShade: "#C97B7F",
    furLight: "#F2B5B8",
    face: "#F5EFE6",
    earInner: "#FDE2E4",
    cheek: "#F48FB1",
    cheekHot: "#FF4D6D",
    nose: "#795548",
    ground: "#D7CCC8",
    particleA: "#FBBC05",
    particleB: "#FF8A80",
    accent: "#795548",
  },
  moss: {
    fur: "#4A7C59",
    furShade: "#355E42",
    furLight: "#6B9E78",
    face: "#F5EFE6",
    earInner: "#F48FB1",
    cheek: "#FF8A80",
    cheekHot: "#FF4D6D",
    nose: "#E5989B",
    ground: "#D7CCC8",
    particleA: "#FBBC05",
    particleB: "#81C784",
    accent: "#FBBC05",
  },
} as const satisfies Record<string, LabubuBlockPalette>;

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

function labubuFaces(p: LabubuBlockPalette): string {
  const rectEyes = `<g class="lb-eye lb-eye-l"><rect x="44" y="49" width="6" height="10" fill="#141413"/><rect x="45" y="50" width="2" height="3" fill="#FFFFFF"/></g><g class="lb-eye lb-eye-r"><rect x="70" y="49" width="6" height="10" fill="#141413"/><rect x="71" y="50" width="2" height="3" fill="#FFFFFF"/></g>`;
  return `<g class="lb-face lb-face-calm">
      ${rectEyes}
      ${pixelTeeth(66, 5, 5)}
    </g>
    <g class="lb-face lb-face-happy">
      <rect x="43" y="49" width="4" height="3" fill="#141413"/><rect x="47" y="52" width="4" height="3" fill="#141413"/><rect x="43" y="55" width="4" height="3" fill="#141413"/>
      <rect x="73" y="49" width="4" height="3" fill="#141413"/><rect x="69" y="52" width="4" height="3" fill="#141413"/><rect x="73" y="55" width="4" height="3" fill="#141413"/>
      <rect x="35" y="59" width="7" height="6" fill="${p.cheekHot}"/><rect x="78" y="59" width="7" height="6" fill="${p.cheekHot}"/>
      ${pixelTeeth(65, 5, 7)}
      <rect x="56" y="71" width="8" height="2" fill="#FF8A80"/>
    </g>
    <g class="lb-face lb-face-shy">
      <rect x="42" y="53" width="3" height="3" fill="#141413"/><rect x="45" y="50" width="4" height="3" fill="#141413"/><rect x="49" y="53" width="3" height="3" fill="#141413"/>
      <rect x="68" y="53" width="3" height="3" fill="#141413"/><rect x="71" y="50" width="4" height="3" fill="#141413"/><rect x="75" y="53" width="3" height="3" fill="#141413"/>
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
      <rect x="44" y="49" width="6" height="10" fill="#141413"/><rect x="45" y="50" width="2" height="3" fill="#FFFFFF"/><rect x="48" y="55" width="2" height="2" fill="#FBBC05"/>
      <rect x="70" y="49" width="6" height="10" fill="#141413"/><rect x="71" y="50" width="2" height="3" fill="#FFFFFF"/><rect x="74" y="55" width="2" height="2" fill="#FBBC05"/>
      ${pixelTeeth(66, 5, 5)}
      <rect x="101" y="18" width="3" height="14" fill="#4A7C59"/><rect x="104" y="18" width="6" height="4" fill="#4A7C59"/><rect x="97" y="29" width="7" height="5" fill="#4A7C59"/>
    </g>`;
}

function eggStageSvg(): string {
  const p = LABUBU_PALETTES.chestnut;
  return `<svg class="labubu-svg" viewBox="0 0 120 136" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
  <rect class="lb-ground" x="16" y="118" width="88" height="6" fill="${p.ground}"/>
  <g class="lb-body">
    <g class="lb-head">
      <rect x="44" y="50" width="32" height="10" fill="#F5EFE6"/>
      <rect x="36" y="60" width="48" height="58" fill="#F5EFE6"/>
      <rect x="36" y="108" width="48" height="10" fill="#DDD1C1"/>
      <rect x="78" y="60" width="6" height="58" fill="#DDD1C1"/>
      <rect x="40" y="76" width="10" height="4" fill="#795548"/>
      <rect x="50" y="80" width="10" height="4" fill="#795548"/>
      <rect x="60" y="76" width="10" height="4" fill="#795548"/>
      <rect x="70" y="80" width="10" height="4" fill="#795548"/>
      <rect x="52" y="44" width="16" height="6" fill="#E5989B"/>
      <g class="lb-face lb-face-calm">
        <g class="lb-eye lb-eye-l"><rect x="48" y="90" width="5" height="6" fill="#141413"/><rect x="49" y="91" width="2" height="2" fill="#FFFFFF"/></g>
        <g class="lb-eye lb-eye-r"><rect x="67" y="90" width="5" height="6" fill="#141413"/><rect x="68" y="91" width="2" height="2" fill="#FFFFFF"/></g>
      </g>
      <g class="lb-face lb-face-happy"><rect x="48" y="91" width="5" height="3" fill="#141413"/><rect x="67" y="91" width="5" height="3" fill="#141413"/></g>
      <g class="lb-face lb-face-shy"><rect x="48" y="91" width="5" height="3" fill="#141413"/><rect x="67" y="91" width="5" height="3" fill="#141413"/></g>
      <g class="lb-face lb-face-heart"><rect x="48" y="90" width="5" height="5" fill="#FF4D6D"/><rect x="67" y="90" width="5" height="5" fill="#FF4D6D"/></g>
      <g class="lb-face lb-face-music"><rect x="48" y="90" width="5" height="6" fill="#141413"/><rect x="67" y="90" width="5" height="6" fill="#141413"/></g>
    </g>
  </g>
  <rect class="lb-spark lb-spark-a" x="18" y="54" width="6" height="6" fill="#FBBC05"/>
  <rect class="lb-spark lb-spark-b" x="96" y="46" width="5" height="5" fill="#81C784"/>
</svg>`;
}

/**
 * Render nhân vật Labubu theo Flat Geometric Block (<rect> 0px).
 * Tầng phát triển 1..4 giữ cùng tỷ lệ và đế đất #D7CCC8 với treeShape().
 */
export function labubuSvg(stage: number, variant: keyof typeof LABUBU_PALETTES = "chestnut"): string {
  const s = Math.max(0, Math.min(4, Math.floor(stage)));
  if (s <= 0) return eggStageSvg();

  const p = LABUBU_PALETTES[variant];
  const earOffset = s === 1 ? 6 : 0;
  const collar = s >= 3
    ? `<rect x="40" y="78" width="40" height="6" fill="${p.accent}"/><rect x="56" y="84" width="8" height="4" fill="#81C784"/>`
    : "";
  const headAccessory = s === 3
    ? `<rect x="58" y="24" width="4" height="10" fill="#4A7C59"/><rect x="62" y="20" width="8" height="6" fill="#81C784"/>`
    : s >= 4
      ? `<rect x="51" y="29" width="18" height="5" fill="#FBBC05"/><rect x="51" y="24" width="4" height="5" fill="#FBBC05"/><rect x="58" y="23" width="4" height="6" fill="#FBBC05"/><rect x="65" y="24" width="4" height="5" fill="#FBBC05"/><rect x="59" y="30" width="2" height="2" fill="#4A7C59"/>`
      : "";
  const extraSpark = s >= 3
    ? `<rect class="lb-spark lb-spark-c" x="16" y="74" width="4" height="4" fill="#F48FB1"/>`
    : "";

  return `<svg class="labubu-svg" viewBox="0 0 120 136" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
  <rect class="lb-ground" x="16" y="118" width="88" height="6" fill="${p.ground}"/>
  <g class="lb-body">
    <rect x="41" y="106" width="14" height="8" fill="${p.furShade}"/>
    <rect x="39" y="112" width="16" height="6" fill="${p.face}"/>
    <rect x="65" y="106" width="14" height="8" fill="${p.furShade}"/>
    <rect x="65" y="112" width="16" height="6" fill="${p.face}"/>
    <g class="lb-arm lb-arm-l">
      <rect x="24" y="82" width="12" height="14" fill="${p.fur}"/>
      <rect x="24" y="94" width="10" height="6" fill="${p.face}"/>
    </g>
    <g class="lb-arm lb-arm-r">
      <rect x="84" y="82" width="12" height="14" fill="${p.fur}"/>
      <rect x="86" y="94" width="10" height="6" fill="${p.face}"/>
    </g>
    <rect x="36" y="78" width="48" height="30" fill="${p.fur}"/>
    <rect x="36" y="102" width="48" height="6" fill="${p.furShade}"/>
    <rect x="46" y="84" width="28" height="20" fill="${p.face}"/>
    ${collar}
    <g class="lb-head">
      <g class="lb-ear lb-ear-l">
        <rect x="34" y="${12 + earOffset}" width="16" height="${28 - earOffset}" fill="${p.fur}"/>
        <rect x="38" y="${8 + earOffset}" width="8" height="4" fill="${p.furLight}"/>
        <rect x="38" y="${16 + earOffset}" width="8" height="${18 - earOffset}" fill="${p.earInner}"/>
      </g>
      <g class="lb-ear lb-ear-r">
        <rect x="70" y="${12 + earOffset}" width="16" height="${28 - earOffset}" fill="${p.fur}"/>
        <rect x="74" y="${8 + earOffset}" width="8" height="4" fill="${p.furLight}"/>
        <rect x="74" y="${16 + earOffset}" width="8" height="${18 - earOffset}" fill="${p.earInner}"/>
      </g>
      ${headAccessory}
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
      ${labubuFaces(p)}
    </g>
  </g>
  <rect class="lb-spark lb-spark-a" x="14" y="30" width="6" height="6" fill="${p.particleA}"/>
  <rect class="lb-spark lb-spark-b" x="100" y="24" width="5" height="5" fill="${p.particleB}"/>
  ${extraSpark}
</svg>`;
}
