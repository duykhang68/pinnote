import type {
  AdCampaign,
  AdCreative,
  AdDailyMetric,
  AdGovernanceConfig,
  AdSlotId,
  AdSurface,
  AdTelemetryEvent,
  AdViewportBucket,
  Advertiser,
  CampaignPerformanceReport,
  DirectAdsState,
  ServedAdUnit,
} from '../types/ads';
import { getAdSpotById, isAdSpotServable, normalizeAdSpots } from './adEntitlement';

export const DIRECT_ADS_STORAGE_KEY = 'pinnote_direct_ads_state_v1';
const SESSION_FREQ_KEY = 'pinnote_ad_session_freq_v1';

/**
 * Strictly validates external advertiser/destination URLs to allow ONLY https: or http:.
 * Blocks javascript:, data:, vbscript:, and malformed URLs to prevent XSS.
 */
export function sanitizeAdUrl(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Safely validates a hex brand/accent color (fallback to Google Blue #4285F4).
 */
export function sanitizeHexColor(raw: string | undefined | null, fallback = '#4285F4'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  return fallback;
}

/**
 * Builds an outbound destination URL with clean UTM tracking parameters.
 * Returns null if the base destination URL fails strict https/http validation.
 */
export function buildTrackedDestinationUrl(creative: Pick<
  AdCreative,
  'destinationUrl' | 'utmSource' | 'utmMedium' | 'utmCampaign' | 'utmContent'
>): string {
  const safeBase = sanitizeAdUrl(creative.destinationUrl);
  if (!safeBase) return 'https://pinnote.app/pricing';
  try {
    const url = new URL(safeBase);
    if (creative.utmSource.trim()) url.searchParams.set('utm_source', creative.utmSource.trim().slice(0, 48));
    if (creative.utmMedium.trim()) url.searchParams.set('utm_medium', creative.utmMedium.trim().slice(0, 48));
    if (creative.utmCampaign.trim()) url.searchParams.set('utm_campaign', creative.utmCampaign.trim().slice(0, 64));
    if (creative.utmContent?.trim()) url.searchParams.set('utm_content', creative.utmContent.trim().slice(0, 48));
    return url.href;
  } catch {
    return safeBase;
  }
}

export function getTodayIsoDate(now = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function addDaysIso(baseDate: Date, deltaDays: number): string {
  const d = new Date(baseDate.getTime() + deltaDays * 86_400_000);
  return getTodayIsoDate(d);
}

function daysBetweenIso(startIso: string, endIso: string): number {
  const a = new Date(`${startIso}T00:00:00Z`).getTime();
  const b = new Date(`${endIso}T00:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 1;
  return Math.max(1, Math.round((b - a) / 86_400_000) + 1);
}

/**
 * Generates an unpredictable URL-safe share token for read-only brand partner reporting.
 */
export function generateShareToken(prefix = 'rpt'): string {
  const bytes = new Uint8Array(12);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

export function createSeedDirectAdsState(now = new Date()): DirectAdsState {
  const today = getTodayIsoDate(now);
  const startA = addDaysIso(now, -6);
  const endA = addDaysIso(now, 23);
  const startB = addDaysIso(now, -4);
  const endB = addDaysIso(now, 18);
  const startC = addDaysIso(now, 3);
  const endC = addDaysIso(now, 33);

  const advertisers: Advertiser[] = [
    {
      id: 'adv-kodo-desk',
      name: 'Kodo Minimal Desk',
      industry: 'Workspace Hardware',
      contactName: 'Minh Anh Tran',
      contactEmail: 'partnerships@kododesk.example',
      websiteUrl: 'https://kododesk.example/duo-stand',
      brandColor: '#4285F4',
      monogram: 'KD',
      status: 'active',
      createdAt: `${addDaysIso(now, -14)}T09:00:00.000Z`,
    },
    {
      id: 'adv-saigon-roast',
      name: 'Saigon Brew Collective',
      industry: 'Specialty Coffee · HCMC',
      contactName: 'Liam Nguyen',
      contactEmail: 'growth@saigonbrew.example',
      websiteUrl: 'https://saigonbrew.example/remote-pass',
      brandColor: '#34A853',
      monogram: 'SB',
      status: 'active',
      createdAt: `${addDaysIso(now, -10)}T11:30:00.000Z`,
    },
    {
      id: 'adv-nord-focus',
      name: 'NordFocus Audio',
      industry: 'Deep-Work Audio Gear',
      contactName: 'Clara Lindqvist',
      contactEmail: 'media@nordfocus.example',
      websiteUrl: 'https://nordfocus.example/quiet-series',
      brandColor: '#202124',
      monogram: 'NF',
      status: 'active',
      createdAt: `${addDaysIso(now, -3)}T08:15:00.000Z`,
    },
  ];

  const campaigns: AdCampaign[] = [
    {
      id: 'cmp-kodo-q4',
      orderCode: 'IO-2026-041',
      advertiserId: 'adv-kodo-desk',
      name: 'iPhone Duo Aluminum Stand Launch',
      status: 'active',
      startDate: startA,
      endDate: endA,
      pricingModel: 'flat_sponsorship',
      budgetUsd: 1200,
      impressionGoal: 45000,
      impressionCapTotal: 60000,
      dailyImpressionCap: 3500,
      frequencyCapPerSession: 4,
      priority: 2,
      slotIds: ['footer_strip_320x50', 'discovery_inline_card', 'extension_footer_compact'],
      targetSurfaces: ['pwa', 'extension'],
      shareToken: 'rpt_kodo_2026_duo_9a8f4c12',
      notes: 'Direct 30-day Q4 flat sponsorship across PWA workspace footer, templates discovery, and Chrome Extension.',
      createdAt: `${addDaysIso(now, -8)}T10:00:00.000Z`,
      updatedAt: `${today}T08:00:00.000Z`,
    },
    {
      id: 'cmp-saigon-brew',
      orderCode: 'IO-2026-042',
      advertiserId: 'adv-saigon-roast',
      name: 'HCMC Remote Worker Coffee Pass',
      status: 'active',
      startDate: startB,
      endDate: endB,
      pricingModel: 'cpm',
      budgetUsd: 680,
      impressionGoal: 28000,
      impressionCapTotal: 32000,
      dailyImpressionCap: 2200,
      frequencyCapPerSession: 3,
      priority: 1,
      slotIds: ['footer_strip_320x50', 'discovery_inline_card'],
      targetSurfaces: ['pwa'],
      shareToken: 'rpt_saigonbrew_hcmc_7d3e11b4',
      notes: 'Targeted at expat & remote productivity audience in Ho Chi Minh City.',
      createdAt: `${addDaysIso(now, -6)}T14:20:00.000Z`,
      updatedAt: `${today}T08:00:00.000Z`,
    },
    {
      id: 'cmp-nord-scheduled',
      orderCode: 'IO-2026-043',
      advertiserId: 'adv-nord-focus',
      name: 'Quiet-Series ANC Headphones Pre-Order',
      status: 'scheduled',
      startDate: startC,
      endDate: endC,
      pricingModel: 'cpc',
      budgetUsd: 950,
      impressionGoal: 35000,
      impressionCapTotal: 40000,
      dailyImpressionCap: 2500,
      frequencyCapPerSession: 3,
      priority: 2,
      slotIds: ['discovery_inline_card', 'extension_footer_compact'],
      targetSurfaces: ['pwa', 'extension'],
      shareToken: 'rpt_nordfocus_anc_5c2b90e7',
      notes: 'Scheduled to start in 3 days; verified creative ready.',
      createdAt: `${addDaysIso(now, -2)}T16:00:00.000Z`,
      updatedAt: `${today}T08:00:00.000Z`,
    },
  ];

  const creatives: AdCreative[] = [
    {
      id: 'crv-kodo-footer',
      campaignId: 'cmp-kodo-q4',
      advertiserId: 'adv-kodo-desk',
      slotId: 'footer_strip_320x50',
      headline: 'Kodo MagSafe Duo Stand — Precision CNC Aluminum',
      subcopy: 'Built for dual-screen mobile note workflows · Ships globally & HCMC same-day',
      badgeText: 'SPONSORED',
      ctaLabel: 'Explore',
      destinationUrl: 'https://kododesk.example/duo-stand',
      utmSource: 'pinnote',
      utmMedium: 'direct_footer',
      utmCampaign: 'kodo_duo_stand_2026',
      utmContent: 'footer_320x50',
      accentColor: '#4285F4',
      status: 'active',
      createdAt: `${addDaysIso(now, -8)}T10:05:00.000Z`,
      updatedAt: `${today}T08:00:00.000Z`,
    },
    {
      id: 'crv-kodo-discovery',
      campaignId: 'cmp-kodo-q4',
      advertiserId: 'adv-kodo-desk',
      slotId: 'discovery_inline_card',
      headline: 'Ergonomic Desk Docks for iPhone, iPad & Large Screens',
      subcopy: 'Kodo Minimal Desk crafts zero-wobble magnetic stands engineered for clean split-screen setups.',
      badgeText: 'PARTNER',
      ctaLabel: 'View Stand',
      destinationUrl: 'https://kododesk.example/duo-stand',
      utmSource: 'pinnote',
      utmMedium: 'direct_discovery',
      utmCampaign: 'kodo_duo_stand_2026',
      utmContent: 'discovery_native',
      accentColor: '#4285F4',
      status: 'active',
      createdAt: `${addDaysIso(now, -8)}T10:08:00.000Z`,
      updatedAt: `${today}T08:00:00.000Z`,
    },
    {
      id: 'crv-kodo-ext',
      campaignId: 'cmp-kodo-q4',
      advertiserId: 'adv-kodo-desk',
      slotId: 'extension_footer_compact',
      headline: 'Kodo Minimal Desk — 15% off for PinNote Chrome users',
      subcopy: 'Code PINNOTE15 at checkout',
      badgeText: 'DIRECT AD',
      ctaLabel: 'Claim 15%',
      destinationUrl: 'https://kododesk.example/duo-stand',
      utmSource: 'pinnote_ext',
      utmMedium: 'extension_footer',
      utmCampaign: 'kodo_duo_stand_2026',
      utmContent: 'ext_compact',
      accentColor: '#4285F4',
      status: 'active',
      createdAt: `${addDaysIso(now, -8)}T10:12:00.000Z`,
      updatedAt: `${today}T08:00:00.000Z`,
    },
    {
      id: 'crv-saigon-discovery',
      campaignId: 'cmp-saigon-brew',
      advertiserId: 'adv-saigon-roast',
      slotId: 'discovery_inline_card',
      headline: 'Saigon Brew Collective — Quiet Coworking Coffee Pass',
      subcopy: 'Unlimited specialty pour-overs & high-speed fiber across 12 District 1, 2 & Thao Dien cafes.',
      badgeText: 'SPONSORED',
      ctaLabel: 'See Pass',
      destinationUrl: 'https://saigonbrew.example/remote-pass',
      utmSource: 'pinnote',
      utmMedium: 'direct_discovery',
      utmCampaign: 'saigon_brew_hcmc_pass',
      utmContent: 'discovery_native',
      accentColor: '#34A853',
      status: 'active',
      createdAt: `${addDaysIso(now, -6)}T14:25:00.000Z`,
      updatedAt: `${today}T08:00:00.000Z`,
    },
    {
      id: 'crv-saigon-footer',
      campaignId: 'cmp-saigon-brew',
      advertiserId: 'adv-saigon-roast',
      slotId: 'footer_strip_320x50',
      headline: 'Saigon Brew Remote Pass · 12 Fiber Cafes in HCMC',
      subcopy: 'First week specialty coffee trial for PinNote readers',
      badgeText: 'PARTNER',
      ctaLabel: 'Try Pass',
      destinationUrl: 'https://saigonbrew.example/remote-pass',
      utmSource: 'pinnote',
      utmMedium: 'direct_footer',
      utmCampaign: 'saigon_brew_hcmc_pass',
      utmContent: 'footer_320x50',
      accentColor: '#34A853',
      status: 'active',
      createdAt: `${addDaysIso(now, -6)}T14:28:00.000Z`,
      updatedAt: `${today}T08:00:00.000Z`,
    },
  ];

  // Realistic 7-day baseline telemetry for transparent brand partner reporting
  const kodoDayCurve = [1640, 1890, 2110, 1980, 2240, 2390, 1420];
  const saigonDayCurve = [0, 0, 1180, 1410, 1520, 1690, 980];
  const dailyMetrics: AdDailyMetric[] = [];

  for (let i = 0; i < 7; i += 1) {
    const dayIso = addDaysIso(now, -(6 - i));
    const kImp = kodoDayCurve[i];
    if (kImp > 0) {
      const footerImp = Math.round(kImp * 0.52);
      const discImp = Math.round(kImp * 0.31);
      const extImp = Math.max(0, kImp - footerImp - discImp);
      dailyMetrics.push(
        {
          date: dayIso,
          campaignId: 'cmp-kodo-q4',
          creativeId: 'crv-kodo-footer',
          slotId: 'footer_strip_320x50',
          surface: 'pwa',
          impressions: footerImp,
          clicks: Math.max(4, Math.round(footerImp * 0.0145)),
        },
        {
          date: dayIso,
          campaignId: 'cmp-kodo-q4',
          creativeId: 'crv-kodo-discovery',
          slotId: 'discovery_inline_card',
          surface: 'pwa',
          impressions: discImp,
          clicks: Math.max(3, Math.round(discImp * 0.023)),
        },
        {
          date: dayIso,
          campaignId: 'cmp-kodo-q4',
          creativeId: 'crv-kodo-ext',
          slotId: 'extension_footer_compact',
          surface: 'extension',
          impressions: extImp,
          clicks: Math.max(2, Math.round(extImp * 0.019)),
        }
      );
    }

    const sImp = saigonDayCurve[i];
    if (sImp > 0) {
      const discImp = Math.round(sImp * 0.58);
      const footerImp = Math.max(0, sImp - discImp);
      dailyMetrics.push(
        {
          date: dayIso,
          campaignId: 'cmp-saigon-brew',
          creativeId: 'crv-saigon-discovery',
          slotId: 'discovery_inline_card',
          surface: 'pwa',
          impressions: discImp,
          clicks: Math.max(3, Math.round(discImp * 0.026)),
        },
        {
          date: dayIso,
          campaignId: 'cmp-saigon-brew',
          creativeId: 'crv-saigon-footer',
          slotId: 'footer_strip_320x50',
          surface: 'pwa',
          impressions: footerImp,
          clicks: Math.max(2, Math.round(footerImp * 0.015)),
        }
      );
    }
  }

  return {
    version: 1,
    governance: {
      adsEnabled: true,
      collapseWhenEmpty: true,
      allowHouseUpgradeFallback: false,
      enforceNoAdsInEditor: true,
      maxActiveSlotsPerPage: 1,
      minViewableMs: 1000,
      updatedAt: `${today}T08:00:00.000Z`,
    },
    spots: normalizeAdSpots(undefined),
    advertisers,
    campaigns,
    creatives,
    dailyMetrics,
    recentEvents: [],
  };
}

export function loadDirectAdsStateSync(): DirectAdsState {
  const fallback = createSeedDirectAdsState();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(DIRECT_ADS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<DirectAdsState>;
    if (!parsed || !Array.isArray(parsed.advertisers) || !Array.isArray(parsed.campaigns)) {
      return fallback;
    }
    return {
      version: 1,
      governance: {
        ...fallback.governance,
        ...(parsed.governance ?? {}),
        enforceNoAdsInEditor: true,
        maxActiveSlotsPerPage: 1,
      },
      spots: normalizeAdSpots(parsed.spots),
      advertisers: parsed.advertisers,
      campaigns: parsed.campaigns,
      creatives: Array.isArray(parsed.creatives) ? parsed.creatives : fallback.creatives,
      dailyMetrics: Array.isArray(parsed.dailyMetrics) ? parsed.dailyMetrics : fallback.dailyMetrics,
      recentEvents: Array.isArray(parsed.recentEvents) ? parsed.recentEvents.slice(0, 100) : [],
    };
  } catch {
    return fallback;
  }
}

export function saveDirectAdsStateSync(state: DirectAdsState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DIRECT_ADS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function getSessionFrequencyMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(SESSION_FREQ_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function incrementSessionFrequency(campaignId: string, slotId: string): number {
  const key = `${campaignId}:${slotId}`;
  const map = getSessionFrequencyMap();
  const next = (map[key] ?? 0) + 1;
  map[key] = next;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(SESSION_FREQ_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }
  return next;
}

export function getCampaignTotals(
  state: DirectAdsState,
  campaignId: string,
  todayIso = getTodayIsoDate()
): { totalImpressions: number; totalClicks: number; todayImpressions: number } {
  let totalImpressions = 0;
  let totalClicks = 0;
  let todayImpressions = 0;
  for (const row of state.dailyMetrics) {
    if (row.campaignId !== campaignId) continue;
    totalImpressions += row.impressions;
    totalClicks += row.clicks;
    if (row.date === todayIso) {
      todayImpressions += row.impressions;
    }
  }
  return { totalImpressions, totalClicks, todayImpressions };
}

/**
 * Selects the highest-priority eligible Direct Brand Ad creative for a given slot & surface,
 * enforcing flight windows, advertiser/campaign/creative status, total & daily impression caps,
 * and per-session frequency caps.
 */
export function selectAdForSlot(params: {
  state: DirectAdsState;
  slotId: string;
  surface: AdSurface;
  sessionFreqMap?: Record<string, number>;
  now?: Date;
  rotationSeed?: number;
}): ServedAdUnit | null {
  const { state, slotId, surface, sessionFreqMap = {}, now = new Date(), rotationSeed = 0 } = params;
  if (!state.governance.adsEnabled) return null;
  if (!isAdSpotServable(state, slotId)) return null;

  const todayIso = getTodayIsoDate(now);
  const advertiserById = new Map(state.advertisers.map((a) => [a.id, a]));

  const eligible: Array<{ campaign: AdCampaign; creative: AdCreative; advertiser: Advertiser }> = [];

  for (const campaign of state.campaigns) {
    if (campaign.status !== 'active') continue;
    if (!campaign.slotIds.includes(slotId)) continue;
    if (!campaign.targetSurfaces.includes(surface)) continue;
    if (todayIso < campaign.startDate || todayIso > campaign.endDate) continue;

    const advertiser = advertiserById.get(campaign.advertiserId);
    if (!advertiser || advertiser.status !== 'active') continue;

    const totals = getCampaignTotals(state, campaign.id, todayIso);
    if (campaign.impressionCapTotal > 0 && totals.totalImpressions >= campaign.impressionCapTotal) {
      continue;
    }
    if (campaign.dailyImpressionCap > 0 && totals.todayImpressions >= campaign.dailyImpressionCap) {
      continue;
    }

    const sessionSeen = sessionFreqMap[`${campaign.id}:${slotId}`] ?? 0;
    if (campaign.frequencyCapPerSession > 0 && sessionSeen >= campaign.frequencyCapPerSession) {
      continue;
    }

    const activeCreatives = state.creatives.filter(
      (c) => c.campaignId === campaign.id && c.slotId === slotId && c.status === 'active'
    );
    if (activeCreatives.length === 0) continue;

    const chosenCreative = activeCreatives[rotationSeed % activeCreatives.length];
    eligible.push({ campaign, creative: chosenCreative, advertiser });
  }

  if (eligible.length === 0) return null;

  eligible.sort((a, b) => {
    if (b.campaign.priority !== a.campaign.priority) {
      return b.campaign.priority - a.campaign.priority;
    }
    return a.campaign.orderCode.localeCompare(b.campaign.orderCode);
  });

  const topPriority = eligible[0].campaign.priority;
  const topPool = eligible.filter((e) => e.campaign.priority === topPriority);
  const winner = topPool[rotationSeed % topPool.length];

  return {
    campaignId: winner.campaign.id,
    creativeId: winner.creative.id,
    slotId,
    advertiserName: winner.advertiser.name,
    advertiserMonogram: winner.advertiser.monogram,
    brandColor: sanitizeHexColor(winner.advertiser.brandColor),
    accentColor: sanitizeHexColor(winner.creative.accentColor, winner.advertiser.brandColor),
    badgeText: winner.creative.badgeText,
    headline: winner.creative.headline,
    subcopy: winner.creative.subcopy,
    ctaLabel: winner.creative.ctaLabel,
    trackedDestinationUrl: buildTrackedDestinationUrl(winner.creative),
    orderCode: winner.campaign.orderCode,
    priority: winner.campaign.priority,
  };
}

/**
 * Pure reducer that records a verified impression or click into daily aggregates + event log.
 */
export function recordAdEventInState(
  state: DirectAdsState,
  event: {
    type: 'impression' | 'click';
    campaignId: string;
    creativeId: string;
    slotId: string;
    surface: AdSurface;
    viewportBucket: AdViewportBucket;
    userTier: 'guest' | 'free';
  },
  now = new Date()
): DirectAdsState {
  const todayIso = getTodayIsoDate(now);
  const existingIdx = state.dailyMetrics.findIndex(
    (m) =>
      m.date === todayIso &&
      m.campaignId === event.campaignId &&
      m.creativeId === event.creativeId &&
      m.slotId === event.slotId &&
      m.surface === event.surface
  );

  const nextDaily = [...state.dailyMetrics];
  if (existingIdx >= 0) {
    const cur = nextDaily[existingIdx];
    nextDaily[existingIdx] = {
      ...cur,
      impressions: cur.impressions + (event.type === 'impression' ? 1 : 0),
      clicks: cur.clicks + (event.type === 'click' ? 1 : 0),
    };
  } else {
    nextDaily.push({
      date: todayIso,
      campaignId: event.campaignId,
      creativeId: event.creativeId,
      slotId: event.slotId,
      surface: event.surface,
      impressions: event.type === 'impression' ? 1 : 0,
      clicks: event.type === 'click' ? 1 : 0,
    });
  }

  const telemetryEntry: AdTelemetryEvent = {
    id: `adevt-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: now.toISOString(),
    ...event,
  };

  return {
    ...state,
    dailyMetrics: nextDaily,
    recentEvents: [telemetryEntry, ...state.recentEvents].slice(0, 120),
  };
}

/**
 * Computes a complete Brand Performance Report for a given campaign.
 */
export function buildCampaignPerformanceReport(
  state: DirectAdsState,
  campaignId: string,
  now = new Date(),
  filter?: CampaignReportFilter
): CampaignPerformanceReport | null {
  const campaign = state.campaigns.find((c) => c.id === campaignId);
  if (!campaign) return null;
  const advertiser = state.advertisers.find((a) => a.id === campaign.advertiserId);
  if (!advertiser) return null;

  const todayIso = getTodayIsoDate(now);
  const rows = filterDailyMetrics(state, campaign.id, filter);

  let totalImpressions = 0;
  let totalClicks = 0;

  const byDate = new Map<string, { impressions: number; clicks: number }>();
  const bySlot = new Map<string, { surface: AdSurface; impressions: number; clicks: number }>();
  const bySurface = new Map<AdSurface, { impressions: number; clicks: number }>();
  const byCreative = new Map<string, { impressions: number; clicks: number }>();

  for (const r of rows) {
    totalImpressions += r.impressions;
    totalClicks += r.clicks;

    const dEntry = byDate.get(r.date) ?? { impressions: 0, clicks: 0 };
    dEntry.impressions += r.impressions;
    dEntry.clicks += r.clicks;
    byDate.set(r.date, dEntry);

    const slEntry = bySlot.get(r.slotId) ?? { surface: r.surface, impressions: 0, clicks: 0 };
    slEntry.impressions += r.impressions;
    slEntry.clicks += r.clicks;
    bySlot.set(r.slotId, slEntry);

    const sfEntry = bySurface.get(r.surface) ?? { impressions: 0, clicks: 0 };
    sfEntry.impressions += r.impressions;
    sfEntry.clicks += r.clicks;
    bySurface.set(r.surface, sfEntry);

    const crEntry = byCreative.get(r.creativeId) ?? { impressions: 0, clicks: 0 };
    crEntry.impressions += r.impressions;
    crEntry.clicks += r.clicks;
    byCreative.set(r.creativeId, crEntry);
  }

  const ctrPercent = totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;
  const goalProgressPercent =
    campaign.impressionGoal > 0
      ? Number(Math.min(200, (totalImpressions / campaign.impressionGoal) * 100).toFixed(1))
      : 100;
  const effectiveEcpmUsd =
    totalImpressions > 0 ? Number(((campaign.budgetUsd / totalImpressions) * 1000).toFixed(2)) : 0;
  const effectiveEcpcUsd =
    totalClicks > 0 ? Number((campaign.budgetUsd / totalClicks).toFixed(2)) : 0;

  const flightTotalDays = daysBetweenIso(campaign.startDate, campaign.endDate);
  let flightElapsedDays = 0;
  let flightRemainingDays = flightTotalDays;
  if (todayIso >= campaign.startDate && todayIso <= campaign.endDate) {
    flightElapsedDays = daysBetweenIso(campaign.startDate, todayIso);
    flightRemainingDays = Math.max(0, flightTotalDays - flightElapsedDays);
  } else if (todayIso > campaign.endDate) {
    flightElapsedDays = flightTotalDays;
    flightRemainingDays = 0;
  }

  let pacingStatus: CampaignPerformanceReport['totals']['pacingStatus'] = 'On Track';
  if (campaign.status === 'completed' || todayIso > campaign.endDate) {
    pacingStatus = 'Completed';
  } else if (campaign.status === 'scheduled' || todayIso < campaign.startDate) {
    pacingStatus = 'Scheduled';
  } else if (campaign.status === 'paused' || campaign.status === 'draft') {
    pacingStatus = 'Paused';
  } else {
    const expectedPct = (flightElapsedDays / flightTotalDays) * 100;
    if (goalProgressPercent >= expectedPct + 8) {
      pacingStatus = 'Ahead';
    } else if (goalProgressPercent + 10 < expectedPct) {
      pacingStatus = 'Under-Pacing';
    } else {
      pacingStatus = 'On Track';
    }
  }

  const dailySeries = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, m]) => ({
      date,
      impressions: m.impressions,
      clicks: m.clicks,
      ctrPercent: m.impressions > 0 ? Number(((m.clicks / m.impressions) * 100).toFixed(2)) : 0,
    }));

  const slotBreakdown = Array.from(bySlot.entries()).map(([slotId, m]) => ({
    slotId,
    slotName: getAdSpotById(state, slotId)?.name ?? slotId,
    surface: m.surface,
    impressions: m.impressions,
    clicks: m.clicks,
    ctrPercent: m.impressions > 0 ? Number(((m.clicks / m.impressions) * 100).toFixed(2)) : 0,
    sharePercent:
      totalImpressions > 0 ? Number(((m.impressions / totalImpressions) * 100).toFixed(1)) : 0,
  }));

  const surfaceBreakdown = (['pwa', 'extension'] as AdSurface[])
    .filter((sf) => bySurface.has(sf))
    .map((surface) => {
      const m = bySurface.get(surface)!;
      return {
        surface,
        impressions: m.impressions,
        clicks: m.clicks,
        ctrPercent: m.impressions > 0 ? Number(((m.clicks / m.impressions) * 100).toFixed(2)) : 0,
      };
    });

  const creativeBreakdown = state.creatives
    .filter(
      (c) =>
        c.campaignId === campaign.id &&
        (!filter?.ctaLabel || filter.ctaLabel === 'all' || c.ctaLabel === filter.ctaLabel) &&
        (!filter?.slotId || filter.slotId === 'all' || c.slotId === filter.slotId)
    )
    .map((creative) => {
      const m = byCreative.get(creative.id) ?? { impressions: 0, clicks: 0 };
      return {
        creativeId: creative.id,
        slotId: creative.slotId,
        headline: creative.headline,
        badgeText: creative.badgeText,
        ctaLabel: creative.ctaLabel,
        trackedUrl: buildTrackedDestinationUrl(creative),
        status: creative.status,
        impressions: m.impressions,
        clicks: m.clicks,
        ctrPercent: m.impressions > 0 ? Number(((m.clicks / m.impressions) * 100).toFixed(2)) : 0,
      };
    });

  return {
    generatedAt: now.toISOString(),
    campaign,
    advertiser: {
      id: advertiser.id,
      name: advertiser.name,
      industry: advertiser.industry,
      websiteUrl: sanitizeAdUrl(advertiser.websiteUrl) ?? 'https://pinnote.app',
      brandColor: sanitizeHexColor(advertiser.brandColor),
      monogram: advertiser.monogram,
    },
    totals: {
      impressions: totalImpressions,
      clicks: totalClicks,
      ctrPercent,
      goalProgressPercent,
      effectiveEcpmUsd,
      effectiveEcpcUsd,
      flightTotalDays,
      flightElapsedDays,
      flightRemainingDays,
      pacingStatus,
    },
    dailySeries,
    slotBreakdown,
    surfaceBreakdown,
    creativeBreakdown,
  };
}

export interface CampaignReportFilter {
  fromDate?: string; // YYYY-MM-DD
  toDate?: string; // YYYY-MM-DD
  slotId?: string | 'all';
  surface?: AdSurface | 'all';
  ctaLabel?: string; // '' / 'all' = every CTA of the campaign
}

export interface CampaignReportComparison {
  deltaImpressions: number;
  deltaClicks: number;
  deltaCtrPts: number;
  deltaImprPct: number | null;
  deltaClickPct: number | null;
}

function filterDailyMetrics(state: DirectAdsState, campaignId: string, filter?: CampaignReportFilter): AdDailyMetric[] {
  return state.dailyMetrics.filter((m) => {
    if (m.campaignId !== campaignId) return false;
    if (filter?.fromDate && m.date < filter.fromDate) return false;
    if (filter?.toDate && m.date > filter.toDate) return false;
    if (filter?.slotId && filter.slotId !== 'all' && m.slotId !== filter.slotId) return false;
    if (filter?.surface && filter.surface !== 'all' && m.surface !== filter.surface) return false;
    if (filter?.ctaLabel && filter.ctaLabel !== 'all') {
      const creative = state.creatives.find((c) => c.id === m.creativeId);
      if (!creative || creative.ctaLabel !== filter.ctaLabel) return false;
    }
    return true;
  });
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Compares the filtered window against the immediately preceding window of
 * the same length (same slot/surface/CTA filters, dates shifted back).
 */
export function buildCampaignReportComparison(
  state: DirectAdsState,
  campaign: Pick<AdCampaign, 'id' | 'startDate' | 'endDate'>,
  filter: CampaignReportFilter | undefined,
  current: { impressions: number; clicks: number; ctrPercent: number }
): CampaignReportComparison | null {
  const from = filter?.fromDate ?? campaign.startDate;
  const to = filter?.toDate ?? campaign.endDate;
  if (!from || !to || from > to) return null;
  const lenDays = daysBetweenIso(from, to);
  const prevTo = shiftIsoDate(from, -1);
  const prevFrom = shiftIsoDate(prevTo, -(lenDays - 1));
  const prevRows = filterDailyMetrics(state, campaign.id, { ...filter, fromDate: prevFrom, toDate: prevTo });
  const prevImpr = prevRows.reduce((s, r) => s + r.impressions, 0);
  const prevClicks = prevRows.reduce((s, r) => s + r.clicks, 0);
  const prevCtr = prevImpr > 0 ? (prevClicks / prevImpr) * 100 : 0;
  const pct = (cur: number, prev: number): number | null => (prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : null);
  return {
    deltaImpressions: current.impressions - prevImpr,
    deltaClicks: current.clicks - prevClicks,
    deltaCtrPts: Math.round((current.ctrPercent - prevCtr) * 100) / 100,
    deltaImprPct: pct(current.impressions, prevImpr),
    deltaClickPct: pct(current.clicks, prevClicks),
  };
}

/** Parses a `dd-mm-yyyy` filter value; returns ISO `yyyy-mm-dd` or null when invalid. */
export function parseDdMmYyyy(value: string): string | null {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, dd, mm, yyyy] = match;
  const iso = `${yyyy}-${mm}-${dd}`;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

export function formatDdMmYyyy(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : isoDate;
}

/**
 * Escapes CSV fields safely against spreadsheet formula injection (`=`, `+`, `-`, `@`).
 */
function csvSafeCell(value: string | number): string {
  const raw = String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function serializeReportToCsv(report: CampaignPerformanceReport, locale: 'vi' | 'en' = 'vi'): string {
  const isVi = locale === 'vi';
  const lines: string[] = [];
  lines.push(
    [
      isVi ? 'Mã đơn hàng' : 'Order Code',
      isVi ? 'Nhà quảng cáo' : 'Advertiser',
      isVi ? 'Chiến dịch' : 'Campaign',
      isVi ? 'Bắt đầu' : 'Flight Start',
      isVi ? 'Kết thúc' : 'Flight End',
      isVi ? 'Trạng thái' : 'Status',
      isVi ? 'Ngày (dd-mm-yyyy)' : 'Date (dd-mm-yyyy)',
      isVi ? 'Hiển thị' : 'Impressions',
      isVi ? 'Nhấp' : 'Clicks',
      isVi ? 'CTR (%)' : 'CTR (%)',
    ]
      .map(csvSafeCell)
      .join(',')
  );

  if (report.dailySeries.length === 0) {
    lines.push(
      [
        report.campaign.orderCode,
        report.advertiser.name,
        report.campaign.name,
        formatDdMmYyyy(report.campaign.startDate),
        formatDdMmYyyy(report.campaign.endDate),
        report.totals.pacingStatus,
        'TOTAL',
        report.totals.impressions,
        report.totals.clicks,
        report.totals.ctrPercent,
      ]
        .map(csvSafeCell)
        .join(',')
    );
  } else {
    for (const day of report.dailySeries) {
      lines.push(
        [
          report.campaign.orderCode,
          report.advertiser.name,
          report.campaign.name,
          formatDdMmYyyy(report.campaign.startDate),
          formatDdMmYyyy(report.campaign.endDate),
          report.totals.pacingStatus,
          formatDdMmYyyy(day.date),
          day.impressions,
          day.clicks,
          day.ctrPercent,
        ]
          .map(csvSafeCell)
          .join(',')
      );
    }
  }

  return lines.join('\n');
}
