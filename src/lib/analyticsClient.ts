/**
 * First-party analytics client — talks to the Pages Worker analytics API
 * (D1 `pinnotedb`). Admin-only endpoints; returns null on any auth/network
 * failure so dashboards render a clean empty state instead of fake data.
 */
export type AnalyticsWindow = 'today' | '7d' | '30d' | 'all';

export interface TrafficRouteRow {
  path: string;
  humanViews: number;
  uniqueVisitors: number;
  googlebotHits: number;
  botHits: number;
  avgDwellMs: number;
  topReferrer: string;
}
export interface TrafficRoutesReport {
  kpis: {
    totalVisits: number; humanVisitors: number; googlebotCrawls: number; otherBots: number;
    humanRatioPct: number; activeRoutes: number;
  };
  breakdown: { human: number; googlebot: number; bots: number };
  routes: TrafficRouteRow[];
  mostVisitedRoute: string | null;
  mostCrawledRoute: string | null;
  recentHits: Array<{
    path: string; trafficType: string; botName: string | null;
    country: string; city: string; deviceType: string; createdAt: string;
  }>;
}
export interface DemographicBucketOut {
  key: string; labelVi: string; labelEn: string; count: number; pct: number;
}
export interface BrandAnalyticsReport {
  ads: {
    humanImpressions: number; humanClicks: number; ctrPct: number;
    uniqueHumanReach: number; botEventsFiltered: number; totalEvents: number;
  };
  demographics: {
    totalUsers: number; totalVisits: number;
    ageGroups: DemographicBucketOut[]; genders: DemographicBucketOut[];
    locations: DemographicBucketOut[]; countries: DemographicBucketOut[];
    devices: DemographicBucketOut[];
  };
  topRoutes: Array<{ path: string; count: number }>;
  peakHours: Array<{ hour: number; count: number }>;
  deviceModels: DemographicBucketOut[];
  layouts: DemographicBucketOut[];
  uniqueIps: number;
}

async function adminFetch(path: string): Promise<unknown | null> {
  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') return null;
  try {
    const { getFirebaseIdToken } = await import('./googleAuth');
    const token = await getFirebaseIdToken();
    if (!token) return null;
    const resp = await fetch(path, { headers: { Authorization: `Bearer ${token}` } });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { ok?: boolean; data?: unknown };
    return json.ok ? json.data ?? null : null;
  } catch {
    return null;
  }
}

export async function fetchTrafficRoutes(window: AnalyticsWindow): Promise<TrafficRoutesReport | null> {
  const data = await adminFetch(`/api/analytics/routes?window=${window}`);
  return data as TrafficRoutesReport | null;
}

export async function fetchBrandAnalytics(params: {
  window: AnalyticsWindow; spot?: string; route?: string;
}): Promise<BrandAnalyticsReport | null> {
  const qs = new URLSearchParams({ window: params.window });
  if (params.spot?.trim()) qs.set('spot', params.spot.trim());
  if (params.route?.trim()) qs.set('route', params.route.trim());
  const data = await adminFetch(`/api/analytics/brand?${qs.toString()}`);
  return data as BrandAnalyticsReport | null;
}
