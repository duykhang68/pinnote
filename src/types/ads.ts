import type { PlanTier, UserRole } from './admin';

export type AdSlotId =
  | 'footer_strip_320x50'
  | 'discovery_inline_card'
  | 'extension_footer_compact';

export type AdSurface = 'pwa' | 'extension';

export type AdViewportBucket = 'single-390' | 'duo-780' | 'desktop';

export type AdvertiserStatus = 'active' | 'paused' | 'archived';

export type CampaignStatus =
  | 'draft'
  | 'scheduled'
  | 'active'
  | 'paused'
  | 'completed'
  | 'archived';

export type CampaignPricingModel = 'flat_sponsorship' | 'cpm' | 'cpc';

export type AdDisclosureBadge = 'SPONSORED' | 'PARTNER' | 'DIRECT AD';

export type AdSlotStatus = 'active' | 'paused';

export interface AdSlotDefinition {
  id: string;
  name: string;
  surface: AdSurface;
  placementSummary: string;
  dimensionsLabel: string;
  lockedHeightPx: number;
  maxSlotsPerView: number;
  adsenseBestPracticeNote: string;
  allowedRoutes: string[];
}

export interface AdSpot {
  id: string;
  name: string;
  surface: AdSurface;
  placementSummary: string;
  dimensionsLabel: string;
  lockedHeightPx: number;
  maxSlotsPerView: number;
  adsenseBestPracticeNote: string;
  allowedRoutes: string[];
  /** Admin-managed lifecycle (separate from campaign flight status). */
  status: AdSlotStatus;
  /** Display/order priority in Admin AD Spot Manage (lower = earlier). */
  priority: number;
  /** System placements ship in code and can be edited/toggled but never deleted. */
  isSystem?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Advertiser {
  id: string;
  name: string;
  industry: string;
  contactName: string;
  contactEmail: string;
  websiteUrl: string;
  brandColor: string;
  monogram: string;
  status: AdvertiserStatus;
  createdAt: string;
}

export interface AdCampaign {
  id: string;
  orderCode: string;
  advertiserId: string;
  name: string;
  status: CampaignStatus;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  pricingModel: CampaignPricingModel;
  budgetUsd: number;
  impressionGoal: number;
  impressionCapTotal: number; // 0 = uncapped
  dailyImpressionCap: number; // 0 = uncapped
  frequencyCapPerSession: number; // max impressions per user session
  priority: 1 | 2 | 3; // 1 Standard, 2 Preferred, 3 Exclusive
  slotIds: string[];
  targetSurfaces: AdSurface[];
  shareToken: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdCreative {
  id: string;
  campaignId: string;
  advertiserId: string;
  slotId: string;
  headline: string;
  subcopy: string;
  badgeText: AdDisclosureBadge;
  ctaLabel: string;
  destinationUrl: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent?: string;
  accentColor: string;
  status: 'active' | 'paused';
  createdAt: string;
  updatedAt: string;
}

export interface AdDailyMetric {
  date: string; // YYYY-MM-DD
  campaignId: string;
  creativeId: string;
  slotId: string;
  surface: AdSurface;
  impressions: number;
  clicks: number;
}

export interface AdTelemetryEvent {
  id: string;
  timestamp: string;
  type: 'impression' | 'click';
  campaignId: string;
  creativeId: string;
  slotId: string;
  surface: AdSurface;
  viewportBucket: AdViewportBucket;
  userTier: 'guest' | 'free';
}

export interface AdGovernanceConfig {
  adsEnabled: boolean;
  collapseWhenEmpty: boolean;
  allowHouseUpgradeFallback: boolean;
  enforceNoAdsInEditor: true;
  maxActiveSlotsPerPage: 1;
  minViewableMs: number; // MRC viewability threshold (1000ms)
  updatedAt: string;
}

export interface DirectAdsState {
  version: number;
  governance: AdGovernanceConfig;
  /** Admin-managed AD Spot registry (falls back to seed spots for legacy snapshots). */
  spots?: AdSpot[];
  advertisers: Advertiser[];
  campaigns: AdCampaign[];
  creatives: AdCreative[];
  dailyMetrics: AdDailyMetric[];
  recentEvents: AdTelemetryEvent[];
}

/**
 * Sanitized ad serving unit safe for unauthenticated public clients
 * (excludes advertiser contact PII, budgets, internal notes, and share tokens).
 */
export interface ServedAdUnit {
  campaignId: string;
  creativeId: string;
  slotId: string;
  advertiserName: string;
  advertiserMonogram: string;
  brandColor: string;
  accentColor: string;
  badgeText: AdDisclosureBadge;
  headline: string;
  subcopy: string;
  ctaLabel: string;
  trackedDestinationUrl: string;
  orderCode: string;
  priority: 1 | 2 | 3;
}

export interface AdVisibilityDecision {
  showAds: boolean;
  adFree: boolean;
  reasonCode:
    | 'GUEST_AD_SUPPORTED'
    | 'FREE_TIER_AD_SUPPORTED'
    | 'PAID_PRO_AD_FREE'
    | 'PAID_LIFETIME_AD_FREE'
    | 'REVIEW_PASS_AD_FREE'
    | 'ADMIN_EXEMPT'
    | 'PROTECTED_NO_AD_SURFACE'
    | 'GLOBAL_ADS_DISABLED';
  reasonLabel: string;
  evaluatedRole: UserRole;
  evaluatedTier: PlanTier;
}

export interface CampaignPerformanceReport {
  generatedAt: string;
  campaign: AdCampaign;
  advertiser: {
    id: string;
    name: string;
    industry: string;
    websiteUrl: string;
    brandColor: string;
    monogram: string;
  };
  totals: {
    impressions: number;
    clicks: number;
    ctrPercent: number;
    goalProgressPercent: number;
    effectiveEcpmUsd: number;
    effectiveEcpcUsd: number;
    flightTotalDays: number;
    flightElapsedDays: number;
    flightRemainingDays: number;
    pacingStatus: 'On Track' | 'Ahead' | 'Under-Pacing' | 'Completed' | 'Scheduled' | 'Paused';
  };
  dailySeries: Array<{
    date: string;
    impressions: number;
    clicks: number;
    ctrPercent: number;
  }>;
  slotBreakdown: Array<{
    slotId: string;
    slotName: string;
    surface: AdSurface;
    impressions: number;
    clicks: number;
    ctrPercent: number;
    sharePercent: number;
  }>;
  surfaceBreakdown: Array<{
    surface: AdSurface;
    impressions: number;
    clicks: number;
    ctrPercent: number;
  }>;
  creativeBreakdown: Array<{
    creativeId: string;
    slotId: string;
    headline: string;
    badgeText: AdDisclosureBadge;
    ctaLabel: string;
    trackedUrl: string;
    status: 'active' | 'paused';
    impressions: number;
    clicks: number;
    ctrPercent: number;
  }>;
}
