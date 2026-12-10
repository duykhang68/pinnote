import type {
  AdSlotId,
  AdSurface,
  AdViewportBucket,
  CampaignPerformanceReport,
  DirectAdsState,
} from '../types/ads';
import { getFirebaseIdToken } from './googleAuth';
import { DIRECT_ADS_STORAGE_KEY } from './adEngine';

const ADS_SYNC_CHANNEL = 'pinnote_direct_ads_bus_v1';

async function adminHeaders(): Promise<Record<string, string> | null> {
  const token = await getFirebaseIdToken();
  if (!token) return null;
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

/**
 * Sends a verified ad impression or click to the first-party Express API (non-blocking).
 */
export async function postAdTelemetryEvent(payload: {
  type: 'impression' | 'click';
  campaignId: string;
  creativeId: string;
  slotId: string;
  surface: AdSurface;
  viewportBucket: AdViewportBucket;
  userTier: 'guest' | 'free';
}): Promise<void> {
  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') return;
  try {
    await fetch('/api/v1/ads/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    });
  } catch {
    // Offline-first PWA: local telemetry already persisted
  }
  // First-party D1 ad analytics (bot-classified server-side at /api/track).
  try {
    const beaconBody = JSON.stringify({
      path: window.location.pathname,
      fullUrl: window.location.href,
      sessionId: '',
      adEvent: { spotId: payload.slotId, campaignName: payload.campaignId, type: payload.type },
    });
    const blob = new Blob([beaconBody], { type: 'application/json' });
    if (!navigator.sendBeacon('/api/track', blob)) {
      void fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: beaconBody, keepalive: true }).catch(() => undefined);
    }
  } catch {
    // Analytics beacon is best-effort.
  }
}

/**
 * Fetches server-side Admin Direct Ads state when an authorized Admin Google SSO session is active.
 */
export async function fetchAdminDirectAdsState(): Promise<DirectAdsState | null> {
  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') return null;
  const headers = await adminHeaders();
  if (!headers) return null;
  try {
    const resp = await fetch('/api/v1/admin/ads/state', { headers });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { ok?: boolean; data?: { state?: DirectAdsState } };
    return json.ok && json.data?.state ? json.data.state : null;
  } catch {
    return null;
  }
}

/**
 * Persists Admin Direct Ads state changes to the server (RBAC-enforced) and broadcasts across tabs/extension.
 */
export async function syncAdminDirectAdsStateToServer(state: DirectAdsState): Promise<boolean> {
  broadcastDirectAdsState(state);
  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') return false;
  const headers = await adminHeaders();
  if (!headers) return false;
  try {
    const resp = await fetch('/api/v1/admin/ads/state', {
      method: 'PUT',
      headers,
      body: JSON.stringify({ state }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

/**
 * Fetches a shareable read-only Brand Partner Performance Report by its shareToken.
 */
export async function fetchPartnerReportByToken(
  shareToken: string
): Promise<CampaignPerformanceReport | null> {
  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') return null;
  try {
    const resp = await fetch(`/api/v1/ads/report/${encodeURIComponent(shareToken)}`);
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      ok?: boolean;
      data?: { report?: CampaignPerformanceReport };
    };
    return json.ok && json.data?.report ? json.data.report : null;
  } catch {
    return null;
  }
}

/**
 * Broadcasts updated Direct Ads config & campaign telemetry across open PWA tabs and Chrome Extension.
 */
export function broadcastDirectAdsState(state: DirectAdsState): void {
  if (typeof window === 'undefined') return;
  try {
    const json = JSON.stringify(state);
    window.localStorage.setItem(DIRECT_ADS_STORAGE_KEY, json);
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(ADS_SYNC_CHANNEL);
      ch.postMessage({ type: 'DIRECT_ADS_UPDATED', updatedAt: Date.now() });
      ch.close();
    }
    const g = globalThis as unknown as {
      chrome?: { storage?: { local?: { set?: (obj: Record<string, unknown>) => void } } };
    };
    g.chrome?.storage?.local?.set?.({ [DIRECT_ADS_STORAGE_KEY]: json });
  } catch {
    // ignore storage/channel errors
  }
}

export function subscribeDirectAdsUpdates(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleStorage = (e: StorageEvent) => {
    if (e.key === DIRECT_ADS_STORAGE_KEY) onChange();
  };
  window.addEventListener('storage', handleStorage);

  let ch: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    ch = new BroadcastChannel(ADS_SYNC_CHANNEL);
    ch.onmessage = (evt) => {
      if (evt.data?.type === 'DIRECT_ADS_UPDATED') onChange();
    };
  }
  return () => {
    window.removeEventListener('storage', handleStorage);
    ch?.close();
  };
}
