/**
 * Flat Geometric Block tree art ported verbatim from the Focus Garden source
 * (stillhere `src/svg.ts` treeShape): sharp rectangles only, 4 growth stages.
 * Species is accepted for API compatibility with the source garden.
 */

const BLOCK_TREE = {
  ground: '#D7CCC8',
  trunk: '#795548',
  deep: '#1B5E20',
  mid: '#0F9D58',
  primary: '#34A853',
  light: '#81C784',
  accent: '#FBBC05',
} as const;

function treeParticles(yLight: number, yAccent: number): string {
  return `<rect class="tree-spark tree-spark-a" x="20" y="${yLight}" width="6" height="6" fill="${BLOCK_TREE.light}"/>
    <rect class="tree-spark tree-spark-b" x="92" y="${yAccent}" width="5" height="5" fill="${BLOCK_TREE.accent}"/>`;
}

/** Inner SVG markup (no outer <svg>) for stages 1..4, copied from the source. */
export function treeShape(stage: number): string {
  const { ground, trunk, deep, mid, primary, light, accent } = BLOCK_TREE;
  if (stage <= 1) {
    return `<rect class="tree-ground" x="16" y="118" width="88" height="6" fill="${ground}"/>
      <g class="tree-stem"><rect x="52" y="106" width="16" height="12" fill="${trunk}"/></g>
      <g class="tree-canopy"><rect x="58" y="98" width="4" height="8" fill="${mid}"/><rect x="62" y="94" width="9" height="6" fill="${light}"/></g>
      ${treeParticles(94, 106)}`;
  }
  if (stage === 2) {
    return `<rect class="tree-ground" x="14" y="118" width="92" height="6" fill="${ground}"/>
      <g class="tree-stem"><rect x="56" y="92" width="8" height="26" fill="${trunk}"/><rect x="46" y="106" width="10" height="4" fill="${trunk}"/><rect x="64" y="100" width="10" height="4" fill="${trunk}"/></g>
      <g class="tree-canopy"><rect x="44" y="84" width="32" height="10" fill="${deep}"/><rect x="36" y="74" width="16" height="12" fill="${mid}"/><rect x="66" y="72" width="18" height="12" fill="${primary}"/><rect x="52" y="62" width="16" height="12" fill="${light}"/><rect x="42" y="66" width="8" height="8" fill="${primary}"/></g>
      ${treeParticles(72, 82)}`;
  }
  if (stage === 3) {
    return `<rect class="tree-ground" x="12" y="118" width="96" height="6" fill="${ground}"/>
      <g class="tree-stem"><rect x="54" y="72" width="12" height="46" fill="${trunk}"/><rect x="40" y="94" width="14" height="6" fill="${trunk}"/><rect x="66" y="84" width="14" height="6" fill="${trunk}"/></g>
      <g class="tree-canopy"><rect x="24" y="58" width="72" height="16" fill="${deep}"/><rect x="16" y="48" width="14" height="16" fill="${mid}"/><rect x="90" y="44" width="14" height="16" fill="${primary}"/><rect x="32" y="46" width="56" height="14" fill="${mid}"/><rect x="40" y="34" width="40" height="14" fill="${primary}"/><rect x="48" y="22" width="24" height="14" fill="${light}"/><rect x="28" y="62" width="10" height="6" fill="${mid}"/><rect x="82" y="58" width="10" height="6" fill="${primary}"/></g>
      ${treeParticles(28, 36)}`;
  }
  return `<rect class="tree-ground" x="10" y="118" width="100" height="6" fill="${ground}"/>
    <g class="tree-stem"><rect x="54" y="70" width="12" height="48" fill="${trunk}"/><rect x="36" y="98" width="18" height="6" fill="${trunk}"/><rect x="66" y="88" width="18" height="6" fill="${trunk}"/></g>
    <g class="tree-canopy"><rect x="18" y="56" width="84" height="18" fill="${deep}"/><rect x="8" y="46" width="16" height="18" fill="${mid}"/><rect x="96" y="42" width="16" height="18" fill="${primary}"/><rect x="18" y="34" width="12" height="12" fill="${mid}"/><rect x="90" y="30" width="12" height="12" fill="${primary}"/><rect x="26" y="42" width="68" height="16" fill="${mid}"/><rect x="34" y="28" width="52" height="16" fill="${primary}"/><rect x="42" y="16" width="36" height="12" fill="${light}"/><rect x="30" y="60" width="10" height="6" fill="${mid}"/><rect x="80" y="58" width="10" height="6" fill="${primary}"/></g>
    <rect class="tree-sun" x="96" y="8" width="12" height="12" fill="${accent}"/>
    ${treeParticles(28, 22)}`;
}
