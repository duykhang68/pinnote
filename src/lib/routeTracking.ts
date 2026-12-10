import type { TechBlogPostEntry } from '../types/admin';
import type { NavTab } from '../types/notes';
import { BILINGUAL_USER_GUIDES } from '../data/bilingualUserGuides';
import type { UserGuideRoleId } from '../types/userGuide';
import { probeSyncBackend } from './googleSyncClient';
import { loadMyDemographicsRecord } from './demographics';

/**
 * API-style route tracking codes (`trk_api_<route_slug>_<short_hash>`).
 *
 * Codes are DETERMINISTIC: the same canonical path always yields the same
 * code on every device and session, so a code can be shared, printed in
 * docs, and joined against server-ingested events. The hash is FNV-1a over
 * the canonical path (6 base36 chars) — collision-safe enough for a route
 * registry of this size, and registry building disambiguates if needed.
 *
 * Visit events are recorded locally first (localStorage, deduped per
 * session), then best-effort POSTed to the Node backend when one answers
 * the health probe — on static hosting nothing is sent anywhere and the
 * Admin hub simply reads this device's local log.
 */

export interface RouteTrackingDef {
  /** Canonical sub-route path, e.g. `/word-break/labubu`. */
  path: string;
  tab: NavTab;
  labelVi: string;
  labelEn: string;
  /** Menu group the route belongs to (tab, admin sub-view, blog post…). */
  group: 'tabs' | 'guides' | 'blog' | 'admin' | 'workspace';
  code: string;
}

export interface RouteVisitEvent {
  id: string;
  code: string;
  path: string;
  tab: string;
  sub: string | null;
  sessionId: string;
  ts: number;
}

const EVENTS_STORAGE_KEY = 'pinnote_route_tracking_events_v1';
const SESSION_STORAGE_KEY = 'pinnote_route_tracking_session_v1';
const MAX_LOCAL_EVENTS = 1000;
const DEDUPE_WINDOW_MS = 2000;

function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).padStart(6, '0').slice(-6);
}

export function routeSlugFromPath(path: string): string {
  const cleaned = path.replace(/^\/+/, '').replace(/\/+$/, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned || 'home';
}

/** Deterministic `trk_api_<route_slug>_<hash6>` code for a canonical path. */
export function trackingCodeForPath(path: string): string {
  return `trk_api_${routeSlugFromPath(path)}_${fnv1aHash(path)}`;
}

const STATIC_ROUTE_DEFS: readonly Omit<RouteTrackingDef, 'code'>[] = [
  { path: '/', tab: 'home', labelVi: 'Trang chủ', labelEn: 'Home Landing', group: 'tabs' },
  { path: '/pinnote', tab: 'notes', labelVi: 'Workspace', labelEn: 'Workspace', group: 'tabs' },
  { path: '/word-break', tab: 'game', labelVi: 'Mini-games', labelEn: 'Mini-Games', group: 'tabs' },
  { path: '/word-break/labubu', tab: 'game', labelVi: 'Labubu Pet Cuddle', labelEn: 'Labubu Pet Cuddle', group: 'tabs' },
  { path: '/focus', tab: 'focus', labelVi: 'Tập trung', labelEn: 'Focus Mode', group: 'workspace' },
  { path: '/themes', tab: 'themes', labelVi: 'Giao diện', labelEn: 'Themes', group: 'workspace' },
  { path: '/backup', tab: 'backup', labelVi: 'Sao lưu', labelEn: 'Backup', group: 'workspace' },
  { path: '/pricing', tab: 'pro', labelVi: 'Bảng giá', labelEn: 'Pricing', group: 'tabs' },
  { path: '/checkout', tab: 'checkout', labelVi: 'Thanh toán', labelEn: 'Checkout', group: 'tabs' },
  { path: '/templates', tab: 'templates', labelVi: 'Mẫu ghi chú', labelEn: 'Templates', group: 'tabs' },
  { path: '/guides', tab: 'guides', labelVi: 'Hướng dẫn khám phá', labelEn: 'Discovery Guides', group: 'guides' },
  { path: '/features/iphone-duo-tablet', tab: 'features', labelVi: 'iPhone Duo', labelEn: 'iPhone Duo', group: 'tabs' },
  { path: '/chrome-extension', tab: 'extension', labelVi: 'Chrome Extension', labelEn: 'Chrome Extension', group: 'tabs' },
  { path: '/extension-welcome', tab: 'extension-welcome', labelVi: 'Chào mừng Extension', labelEn: 'Extension Welcome', group: 'tabs' },
  { path: '/user-guide', tab: 'user-guide', labelVi: 'Hướng dẫn sử dụng', labelEn: 'User Guide', group: 'guides' },
  { path: '/blog', tab: 'blog', labelVi: 'Tech Blog', labelEn: 'Tech Blog', group: 'blog' },
  { path: '/changelog', tab: 'changelog', labelVi: 'Nhật ký thay đổi', labelEn: 'Changelog', group: 'tabs' },
  { path: '/branding-identity', tab: 'branding', labelVi: 'Nhận diện thương hiệu', labelEn: 'Brand Identity', group: 'tabs' },
  { path: '/pet-club', tab: 'pet-club', labelVi: 'Labubu & Pikachu Club', labelEn: 'Labubu & Pikachu Club', group: 'tabs' },
  { path: '/inner-peace', tab: 'inner-peace', labelVi: 'Inner Peace', labelEn: 'Inner Peace', group: 'tabs' },
  { path: '/developers', tab: 'api', labelVi: 'Developer API', labelEn: 'Developer API', group: 'workspace' },
  { path: '/auth', tab: 'auth', labelVi: 'Đăng nhập', labelEn: 'Sign In', group: 'tabs' },
  { path: '/partner-report', tab: 'partner-report', labelVi: 'Báo cáo đối tác', labelEn: 'Partner Report', group: 'admin' },
  { path: '/admin', tab: 'admin', labelVi: 'Admin Zone', labelEn: 'Admin Zone', group: 'admin' },
  { path: '/admin/api', tab: 'admin', labelVi: 'Tổng API', labelEn: 'API Hub', group: 'admin' },
  { path: '/admin/api/route-tracking', tab: 'admin', labelVi: 'Thống kê Tracking Link', labelEn: 'Route Tracking', group: 'admin' },
  { path: '/admin/api/analytics', tab: 'admin', labelVi: 'Phân tích & SEO', labelEn: 'Analytics & SEO', group: 'admin' },
  { path: '/admin/api/seo-insights', tab: 'admin', labelVi: 'Thông tin SEO', labelEn: 'SEO Insights', group: 'admin' },
  { path: '/admin/promo-codes', tab: 'admin', labelVi: 'Mã Promo', labelEn: 'Promo Codes', group: 'admin' },
  { path: '/admin/sitemap', tab: 'admin', labelVi: 'Sơ đồ trang', labelEn: 'Sitemap', group: 'admin' },
  { path: '/admin/tech-blog', tab: 'admin', labelVi: 'Tech Blog (soạn bài)', labelEn: 'Tech Blog (composer)', group: 'admin' },
  { path: '/admin/internal-changelog', tab: 'admin', labelVi: 'Nhật ký kỹ thuật nội bộ', labelEn: 'Internal Changelog', group: 'admin' },
  { path: '/admin/internal-techblog', tab: 'admin', labelVi: 'Nhật kí lập trình nội bộ', labelEn: 'Internal Techblog', group: 'admin' },
] as const;

const ROLE_KEYS: readonly UserGuideRoleId[] = ['admin', 'paid', 'free', 'guest'];

/**
 * Builds the full route/menu tracking registry: static routes + user-guide
 * roles + every published blog post (dynamic slug routes).
 */
export function buildRouteTrackingRegistry(
  blogPosts: readonly TechBlogPostEntry[] = []
): RouteTrackingDef[] {
  const defs: Omit<RouteTrackingDef, 'code'>[] = [...STATIC_ROUTE_DEFS];
  for (const role of ROLE_KEYS) {
    const guide = BILINGUAL_USER_GUIDES[role];
    defs.push({
      path: `/user-guide/${role}`,
      tab: 'user-guide',
      labelVi: guide.shortLabel.vi,
      labelEn: guide.shortLabel.en,
      group: 'guides',
    });
  }
  for (const post of blogPosts) {
    defs.push({
      path: `/blog/${post.slug}`,
      tab: 'blog',
      labelVi: post.titleVi,
      labelEn: post.titleEn || post.titleVi,
      group: 'blog',
    });
  }
  const seenPaths = new Set<string>();
  const seenCodes = new Map<string, string>();
  const registry: RouteTrackingDef[] = [];
  for (const def of defs) {
    if (seenPaths.has(def.path)) continue;
    seenPaths.add(def.path);
    let code = trackingCodeForPath(def.path);
    if (seenCodes.has(code) && seenCodes.get(code) !== def.path) {
      code = `${code}-2`;
    }
    seenCodes.set(code, def.path);
    registry.push({ ...def, code });
  }
  return registry;
}

// --- Session + local event log ---

export function getRouteTrackingSessionId(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    let id = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!id) {
      id = `ses_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return 'unknown-session';
  }
}

export function loadLocalRouteEvents(): RouteVisitEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(EVENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RouteVisitEvent[];
    return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e.code === 'string') : [];
  } catch {
    return [];
  }
}

function saveLocalRouteEvents(events: RouteVisitEvent[]): void {
  try {
    window.localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(events.slice(-MAX_LOCAL_EVENTS)));
  } catch {
    // Ignore quota errors
  }
}

interface FirstPartyTrackPayload {
  path: string;
  fullUrl: string;
  referrer: string;
  tab: string;
  sub: string | null;
  sessionId: string;
  language: string;
  webdriver: boolean;
  viewport: { w: number; h: number };
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  durationMs?: number;
  dwellOnly?: boolean;
  demographics?: { ageGroup?: string; gender?: string; location?: string; displayName?: string };
}

/** First-party analytics beacon → Pages Worker POST /api/track (D1). Non-blocking, never throws. */
function sendFirstPartyTrack(payload: FirstPartyTrackPayload): void {
  try {
    if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') return;
    const body = JSON.stringify(payload);
    let sent = false;
    try {
      const blob = new Blob([body], { type: 'application/json' });
      sent = navigator.sendBeacon('/api/track', blob);
    } catch { sent = false; }
    if (!sent) {
      void fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => undefined);
    }
  } catch {
    // Analytics must never affect rendering or navigation.
  }
}

let dwellState: { path: string; since: number; sub: string | null; tab: string } | null = null;
let dwellListenerInstalled = false;
function installDwellListener(): void {
  if (dwellListenerInstalled || typeof window === 'undefined') return;
  dwellListenerInstalled = true;
  window.addEventListener('pagehide', () => {
    if (!dwellState) return;
    const durationMs = Date.now() - dwellState.since;
    if (durationMs < 500) return;
    sendFirstPartyTrack({
      path: dwellState.path,
      fullUrl: window.location.href,
      referrer: document.referrer || '',
      tab: dwellState.tab,
      sub: dwellState.sub,
      sessionId: getRouteTrackingSessionId(),
      language: navigator.language || '',
      webdriver: Boolean(navigator.webdriver),
      viewport: { w: window.innerWidth, h: window.innerHeight },
      utmSource: '', utmMedium: '', utmCampaign: '',
      durationMs,
      dwellOnly: true,
    });
  });
}

async function postRouteEventToBackend(event: RouteVisitEvent): Promise<void> {
  try {
    if (!(await probeSyncBackend())) return;
    await fetch('/api/v1/tracking/route', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event),
      keepalive: true,
    });
  } catch {
    // Best-effort only — the local log is the source of truth on static hosting.
  }
}

/**
 * Records a visit to a canonical route. Dedupes rapid re-entries of the same
 * code within one session (2s window) so render double-invokes and instant
 * back-and-forth taps do not inflate counts. Returns the event (or null when deduped).
 */
export function recordRouteVisit(
  path: string,
  opts?: { tab?: string; sub?: string | null }
): RouteVisitEvent | null {
  if (typeof window === 'undefined') return null;
  const canonicalPath = path.startsWith('/') ? path : `/${path}`;
  const code = trackingCodeForPath(canonicalPath);
  const sessionId = getRouteTrackingSessionId();
  const now = Date.now();
  const events = loadLocalRouteEvents();
  const lastSame = [...events].reverse().find((e) => e.code === code && e.sessionId === sessionId);
  if (lastSame && now - lastSame.ts < DEDUPE_WINDOW_MS) return null;

  const event: RouteVisitEvent = {
    id: `trk_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    code,
    path: canonicalPath,
    tab: opts?.tab ?? '',
    sub: opts?.sub ?? null,
    sessionId,
    ts: now,
  };
  events.push(event);
  saveLocalRouteEvents(events);
  void postRouteEventToBackend(event);
  // First-party D1 analytics (Pages Worker /api/track) + dwell timing for pagehide.
  installDwellListener();
  dwellState = { path: canonicalPath, since: now, sub: opts?.sub ?? null, tab: opts?.tab ?? '' };
  const search = new URLSearchParams(window.location.search);
  const mine = loadMyDemographicsRecord();
  sendFirstPartyTrack({
    path: canonicalPath,
    fullUrl: window.location.href,
    referrer: document.referrer || '',
    tab: opts?.tab ?? '',
    sub: opts?.sub ?? null,
    sessionId,
    language: navigator.language || '',
    webdriver: Boolean(navigator.webdriver),
    viewport: { w: window.innerWidth, h: window.innerHeight },
    utmSource: search.get('utm_source') || '',
    utmMedium: search.get('utm_medium') || '',
    utmCampaign: search.get('utm_campaign') || '',
    demographics: mine && opts?.sub && mine.sub === opts.sub
      ? { ageGroup: mine.ageGroup, gender: mine.gender, location: mine.location }
      : undefined,
  });
  return event;
}

// --- Aggregation ---

export interface RouteTrackingSummaryRow {
  code: string;
  path: string;
  labelVi: string;
  labelEn: string;
  group: RouteTrackingDef['group'];
  visits: number;
  uniqueSessions: number;
  uniqueUsers: number;
  lastVisitedAt: number | null;
  sharePercent: number;
}

export function summarizeRouteTracking(
  registry: readonly RouteTrackingDef[],
  events: readonly RouteVisitEvent[]
): { rows: RouteTrackingSummaryRow[]; totalVisits: number; uniqueSessions: number; uniqueUsers: number } {
  const byCode = new Map<string, RouteVisitEvent[]>();
  const sessions = new Set<string>();
  const users = new Set<string>();
  for (const event of events) {
    const list = byCode.get(event.code) ?? [];
    list.push(event);
    byCode.set(event.code, list);
    sessions.add(event.sessionId);
    if (event.sub) users.add(event.sub);
  }
  const rows: RouteTrackingSummaryRow[] = registry.map((def) => {
    const list = byCode.get(def.code) ?? [];
    return {
      code: def.code,
      path: def.path,
      labelVi: def.labelVi,
      labelEn: def.labelEn,
      group: def.group,
      visits: list.length,
      uniqueSessions: new Set(list.map((e) => e.sessionId)).size,
      uniqueUsers: new Set(list.map((e) => e.sub).filter(Boolean)).size,
      lastVisitedAt: list.length ? Math.max(...list.map((e) => e.ts)) : null,
      sharePercent: 0,
    };
  });
  const totalVisits = events.length;
  for (const row of rows) {
    row.sharePercent = totalVisits > 0 ? Math.round((row.visits / totalVisits) * 1000) / 10 : 0;
  }
  rows.sort((a, b) => b.visits - a.visits || a.path.localeCompare(b.path));
  return { rows, totalVisits, uniqueSessions: sessions.size, uniqueUsers: users.size };
}

export function mergeRouteEvents(
  localEvents: readonly RouteVisitEvent[],
  serverEvents: readonly RouteVisitEvent[]
): RouteVisitEvent[] {
  const byId = new Map<string, RouteVisitEvent>();
  for (const e of serverEvents) byId.set(e.id, e);
  for (const e of localEvents) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => a.ts - b.ts);
}

// --- Server fetch helpers (Admin hub) ---

export async function fetchServerRouteEvents(): Promise<RouteVisitEvent[] | null> {
  try {
    const { getFirebaseIdToken } = await import('./googleAuth');
    const token = await getFirebaseIdToken();
    if (!token) return null;
    const resp = await fetch('/api/v1/admin/tracking/routes', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { ok?: boolean; data?: { events?: RouteVisitEvent[] } };
    return json.ok && Array.isArray(json.data?.events) ? json.data.events : null;
  } catch {
    return null;
  }
}

export async function clearServerRouteEvents(): Promise<boolean> {
  try {
    const { getFirebaseIdToken } = await import('./googleAuth');
    const token = await getFirebaseIdToken();
    if (!token) return false;
    const resp = await fetch('/api/v1/admin/tracking/routes', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export function clearLocalRouteEvents(): void {
  try {
    window.localStorage.removeItem(EVENTS_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
