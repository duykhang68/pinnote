import type { PlanTier, UserRole } from '../types/admin';
import type { NavTab, ProLicense } from '../types/notes';
import type { AdSlotDefinition, AdSlotId, AdVisibilityDecision } from '../types/ads';

/**
 * AdSense-Guided Limited Ad Spot Registry (CLS = 0, Non-Intrusive).
 * Maximum 1 active placement visible per viewport; zero interference with note editor or primary CTAs.
 */
export const AD_SLOTS: readonly AdSlotDefinition[] = [
  {
    id: 'footer_strip_320x50',
    name: 'Workspace Footer Sponsor Strip',
    surface: 'pwa',
    placementSummary: 'Anchored above bottom navigation bar with 1px separation; never overlaps editor or primary CTAs.',
    dimensionsLabel: '320×50 (390px) · 728×50 max (780px Duo / Desktop)',
    lockedHeightPx: 62,
    maxSlotsPerView: 1,
    adsenseBestPracticeNote:
      'Locked 62px outer wrapper prevents CLS; generous separation from bottom navigation avoids accidental taps.',
    allowedRoutes: ['/', '/app', '/changelog', '/branding-identity'],
  },
  {
    id: 'discovery_inline_card',
    name: 'Discovery Native Partner Unit',
    surface: 'pwa',
    placementSummary: 'Single inline partner unit cleanly placed at the footer of Templates, Guides & Feature discovery views.',
    dimensionsLabel: 'Full-width container × 84px locked min-height',
    lockedHeightPx: 84,
    maxSlotsPerView: 1,
    adsenseBestPracticeNote:
      'Explicit SPONSORED disclosure badge and distinct neutral frame separate partner copy from editorial guides.',
    allowedRoutes: ['/templates', '/guides', '/features/iphone-duo-tablet', '/chrome-extension'],
  },
  {
    id: 'extension_footer_compact',
    name: 'Chrome Extension Popup Footer',
    surface: 'extension',
    placementSummary: 'Single compact line anchored below the Extension workspace, clear of quick-capture controls.',
    dimensionsLabel: '360×44 inside locked 54px bar',
    lockedHeightPx: 54,
    maxSlotsPerView: 1,
    adsenseBestPracticeNote:
      'Strictly single-line compact sponsor placement; unmounts immediately for Pro/Lifetime accounts via chrome.storage sync.',
    allowedRoutes: ['chrome-extension://*'],
  },
] as const;

export const AD_SLOT_BY_ID: Record<AdSlotId, AdSlotDefinition> = {
  footer_strip_320x50: AD_SLOTS[0],
  discovery_inline_card: AD_SLOTS[1],
  extension_footer_compact: AD_SLOTS[2],
};

/**
 * Routes where ads are ALWAYS suppressed even for Guest & Free users
 * (Focus sanctuary, OAuth sign-in, Admin console, Checkout/Pricing, Partner Reports).
 */
export const PROTECTED_NO_AD_TABS: readonly NavTab[] = [
  'focus',
  'auth',
  'admin',
  'pro',
  'api',
  'partner-report' as NavTab,
];

export interface AdEntitlementPolicyRow {
  audience: string;
  planTier: string;
  adExperience: 'Direct Brand Ads (Limited)' | '100% Ad-Free';
  maxSlotsPerScreen: number;
  notes: string;
}

/**
 * Canonical documented Ad-Visibility & Tier Entitlement Policy preserving existing pricing tiers.
 */
export const AD_ENTITLEMENT_POLICY_MATRIX: readonly AdEntitlementPolicyRow[] = [
  {
    audience: 'Unauthenticated Guest',
    planTier: 'Guest ($0)',
    adExperience: 'Direct Brand Ads (Limited)',
    maxSlotsPerScreen: 1,
    notes: 'Max 1 fixed-height slot per screen; session frequency-capped; zero ads inside editor or Focus Mode.',
  },
  {
    audience: 'Signed-in Free Account',
    planTier: 'Free Forever ($0)',
    adExperience: 'Direct Brand Ads (Limited)',
    maxSlotsPerScreen: 1,
    notes: 'Same clean non-intrusive brand sponsorship; hides automatically when no active campaign is booked.',
  },
  {
    audience: 'Pro Monthly / Yearly / 3-Pack / Student',
    planTier: 'Pro ($4–$5/mo, $18/yr)',
    adExperience: '100% Ad-Free',
    maxSlotsPerScreen: 0,
    notes: 'All ad containers cleanly unmounted across PWA and synced Chrome Extension upon active entitlement.',
  },
  {
    audience: 'Lifetime License Holder',
    planTier: 'Lifetime ($99 once)',
    adExperience: '100% Ad-Free',
    maxSlotsPerScreen: 0,
    notes: 'Permanent ad-free guarantee across all devices and future surfaces.',
  },
  {
    audience: 'Review Pass Holder',
    planTier: 'Free Pro via Review',
    adExperience: '100% Ad-Free',
    maxSlotsPerScreen: 0,
    notes: 'Ad-free experience unlocked while Review Pass remains active.',
  },
  {
    audience: 'Authorized Admin',
    planTier: 'Admin RBAC',
    adExperience: '100% Ad-Free',
    maxSlotsPerScreen: 0,
    notes: 'Exempt from live ad delivery so admin sessions never skew brand impression telemetry.',
  },
];

/**
 * Authoritative Ad-Visibility & Ad-Free Entitlement Evaluator.
 * Used identically across PWA (`390px` / `780px Duo` / Desktop) and Chrome Extension (`MV3`).
 */
export function evaluateAdVisibility(params: {
  adsEnabled: boolean;
  effectiveRole: UserRole;
  planTier: PlanTier;
  isAdmin: boolean;
  isPro: boolean;
  license: Pick<ProLicense, 'active' | 'source'>;
  activeTab: NavTab;
}): AdVisibilityDecision {
  const { adsEnabled, effectiveRole, planTier, isAdmin, isPro, license, activeTab } = params;

  if (!adsEnabled) {
    return {
      showAds: false,
      adFree: true,
      reasonCode: 'GLOBAL_ADS_DISABLED',
      reasonLabel: 'Global ad delivery paused by Admin Governance',
      evaluatedRole: effectiveRole,
      evaluatedTier: planTier,
    };
  }

  if (isAdmin || effectiveRole === 'admin') {
    return {
      showAds: false,
      adFree: true,
      reasonCode: 'ADMIN_EXEMPT',
      reasonLabel: 'Admin sessions are ad-free to keep brand metrics clean',
      evaluatedRole: effectiveRole,
      evaluatedTier: planTier,
    };
  }

  if (effectiveRole === 'lifetime' || planTier === 'Lifetime') {
    return {
      showAds: false,
      adFree: true,
      reasonCode: 'PAID_LIFETIME_AD_FREE',
      reasonLabel: 'Lifetime License — Permanent 100% Ad-Free Experience',
      evaluatedRole: effectiveRole,
      evaluatedTier: planTier,
    };
  }

  if (isPro && license.active && license.source === 'review') {
    return {
      showAds: false,
      adFree: true,
      reasonCode: 'REVIEW_PASS_AD_FREE',
      reasonLabel: 'Review Pass Active — Ad-Free Experience Enabled',
      evaluatedRole: effectiveRole,
      evaluatedTier: planTier,
    };
  }

  if (isPro || effectiveRole === 'pro' || planTier === 'Pro Monthly' || planTier === 'Pro Yearly') {
    return {
      showAds: false,
      adFree: true,
      reasonCode: 'PAID_PRO_AD_FREE',
      reasonLabel: `${planTier} Active — 100% Ad-Free Across PWA & Extension`,
      evaluatedRole: effectiveRole,
      evaluatedTier: planTier,
    };
  }

  if (PROTECTED_NO_AD_TABS.includes(activeTab)) {
    return {
      showAds: false,
      adFree: false,
      reasonCode: 'PROTECTED_NO_AD_SURFACE',
      reasonLabel: 'Ads suppressed on Focus, Auth, Checkout, Admin & Report views',
      evaluatedRole: effectiveRole,
      evaluatedTier: planTier,
    };
  }

  if (effectiveRole === 'guest') {
    return {
      showAds: true,
      adFree: false,
      reasonCode: 'GUEST_AD_SUPPORTED',
      reasonLabel: 'Guest Mode — Direct Brand Sponsorships Active (Max 1 Slot)',
      evaluatedRole: 'guest',
      evaluatedTier: 'Free',
    };
  }

  return {
    showAds: true,
    adFree: false,
    reasonCode: 'FREE_TIER_AD_SUPPORTED',
    reasonLabel: 'Free Forever Tier — Direct Brand Sponsorships Active (Max 1 Slot)',
    evaluatedRole: 'free',
    evaluatedTier: 'Free',
  };
}
