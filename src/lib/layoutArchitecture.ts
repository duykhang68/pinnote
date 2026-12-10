/**
 * Site layout architecture tokens (PRM-158) — extracted from the `/pet-club`
 * spatial system (`src/components/PetClubView.tsx`), STRUCTURE ONLY.
 *
 * Pet Club spatial grammar that became the shared system:
 * - Root cadence: `space-y-5` (20px) between page zones.
 * - Hero zone: full-width panel, 3px top strip, inner padding 16px → 20px
 *   (`p-4 sm:p-5`), header row = eyebrow (JetBrains Mono 10px) + title +
 *   subtitle (`max-w-[62ch]`) left, fixed-height action right.
 * - Stat trio: `grid-cols-1 sm:grid-cols-3 gap-2`, cells `min-h-[64px]`,
 *   padding `px-3 py-2.5`, 1px hairline borders.
 * - Main split: `grid-cols-1 lg:grid-cols-2 gap-5 items-start` (stacks at
 *   390px and at the 780px Duo breakpoint; two rails only on desktop).
 * - Section panels: 1px hairline border, header `px-4 pt-4`, body padding
 *   16px → 20px, internal grids `gap-2`, fixed media/action heights.
 *
 * COLOR EXCLUSION (PRM-158 guardrail): every Pet Club palette hex below is
 * documentation of what must NEVER leak into shared layout primitives. The
 * primitives in `src/components/layout/SiteLayout.tsx` carry zero hex colors
 * — they inherit each surface's existing CSS variables
 * (`--ws-surface`, `--ws-border`, `--ws-ink`, `--ws-muted`, `--ws-accent`,
 * `--ws-canvas`), so every page keeps its native palette 100% intact.
 */
export const SITE_LAYOUT_TOKENS = {
  /** Unified content container (matches the landing page shell). */
  containerMaxPx: 1100,
  /** Horizontal page gutter: 16px phone → 24px (`sm:` and up). */
  gutterMobilePx: 16,
  gutterDesktopPx: 24,
  /** Vertical cadence between major zones (`space-y-5`). */
  sectionGapPx: 20,
  /** Panel/hero inner padding rhythm (`p-4 sm:p-5`). */
  panelPaddingMobilePx: 16,
  panelPaddingDesktopPx: 20,
  /** Hairline divider/border weight everywhere (flat 0px geometry). */
  hairlinePx: 1,
  /** Reserved top accent strip height on hero zones. */
  topStripPx: 3,
  /** Fixed/reserved heights keeping CLS = 0 while content hydrates. */
  heroActionMinHeightPx: 38,
  statCellMinHeightPx: 64,
  passActionMinHeightPx: 40,
  /** Responsive breakpoints: 390 single phone · 780 iPhone Duo · 1024 desktop · 1280 wide. */
  breakpointsPx: {
    singlePhone: 390,
    iphoneDuo: 780,
    desktop: 1024,
    wideDesktop: 1280,
  },
} as const;

/**
 * Pet Club color tokens that are EXCLUDED from the shared layout system by
 * design (kept here only as an audit receipt for the PRM-158 review).
 */
export const PET_CLUB_EXCLUDED_COLOR_TOKENS = [
  '#4285F4',
  '#34A853',
  '#137333',
  '#FBBC05',
  '#EA4335',
  '#E6F4EA',
  '#202124',
  '#3C4043',
  '#5F6368',
  '#DADCE0',
  '#F8F9FA',
  '#FFFFFF',
] as const;
