/**
 * VKey download analytics for the vkey-download.pages.dev landing page.
 *
 * Downloads are recorded silently through the existing POST /api/track
 * (path `/vkey-download`, first-party D1 `route_pageviews`) — the page never
 * renders a "tracking code", it only sends a beacon when the DMG link is used.
 *
 * This module serves the Admin-only report and the CORS headers the /cta page
 * needs to call shday.app with a Firebase Google-SSO token.
 */
import { VKeyDownloadEnv } from './vkeyReportTypes';

export const VKEY_DOWNLOAD_PATH = '/vkey-download';
const ALLOWED_ORIGINS = new Set(['https://vkey-download.pages.dev']);

interface D1Result<T = unknown> { results?: T[] }
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = unknown>(): Promise<D1Result<T>>;
}
interface D1Database { prepare(query: string): D1PreparedStatement }

interface Row {
  downloads: number;
  visitors: number;
}
interface GroupRow {
  name: string | null;
  downloads: number;
}
interface DailyRow {
  day: string;
  downloads: number;
  visitors: number;
}
interface RecentRow {
  created_at: string;
  country: string | null;
  device_type: string | null;
  browser: string | null;
  os: string | null;
  referrer: string | null;
  utm_source: string | null;
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

export function vkeyCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin') || '';
  if (!ALLOWED_ORIGINS.has(origin)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-max-age': '86400',
    vary: 'Origin',
  };
}

export function vkeyPreflight(request: Request): Response {
  return new Response(null, { status: 204, headers: vkeyCorsHeaders(request) });
}

export function withVKeyCors(response: Response, request: Request): Response {
  const headers = vkeyCorsHeaders(request);
  if (!Object.keys(headers).length) return response;
  const copy = new Response(response.body, response);
  for (const [key, value] of Object.entries(headers)) copy.headers.set(key, value);
  return copy;
}

function sinceIso(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

async function totals(db: D1Database, since?: string): Promise<Row> {
  const where = since
    ? `WHERE path = ? AND created_at >= ?`
    : `WHERE path = ?`;
  const stmt = db.prepare(
    `SELECT COUNT(*) AS downloads, COUNT(DISTINCT visitor_hash) AS visitors FROM route_pageviews ${where}`
  );
  const bound = since ? stmt.bind(VKEY_DOWNLOAD_PATH, since) : stmt.bind(VKEY_DOWNLOAD_PATH);
  const row = await bound.all<Row>();
  return row.results?.[0] ?? { downloads: 0, visitors: 0 };
}

async function group(db: D1Database, column: string, limit = 12): Promise<Array<{ name: string; downloads: number }>> {
  // `column` chỉ nhận tên cột nội bộ do caller truyền, không lấy từ request.
  const { results } = await db.prepare(
    `SELECT COALESCE(NULLIF(${column}, ''), 'Không rõ') AS name, COUNT(*) AS downloads
     FROM route_pageviews WHERE path = ? GROUP BY name ORDER BY downloads DESC LIMIT ${limit}`
  ).bind(VKEY_DOWNLOAD_PATH).all<GroupRow>();
  return (results ?? []).map((r) => ({ name: String(r.name ?? 'Không rõ'), downloads: Number(r.downloads) || 0 }));
}

export async function handleVKeyDownloadReport(request: Request,
                                               env: VKeyDownloadEnv,
                                               url: URL): Promise<Response> {
  const window = url.searchParams.get('window') || '30d';
  if (!env.PINNOTE_DB) {
    return json({ ok: false, error: { code: 'DB_NOT_BOUND', message: 'Chưa gắn D1 pinnotedb.' } }, 503);
  }
  const db = env.PINNOTE_DB as D1Database;
  const since = window === '24h' ? sinceIso(1) : window === '7d' ? sinceIso(7) : sinceIso(30);

  const [
    allTotals, d30, d7, d24h,
    daily, countries, devices, browsers, systems, sources, traffic, recent,
  ] = await Promise.all([
    totals(db),
    totals(db, sinceIso(30)),
    totals(db, sinceIso(7)),
    totals(db, sinceIso(1)),
    db.prepare(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS downloads,
              COUNT(DISTINCT visitor_hash) AS visitors
       FROM route_pageviews WHERE path = ? AND created_at >= ?
       GROUP BY day ORDER BY day`
    ).bind(VKEY_DOWNLOAD_PATH, sinceIso(30)).all<DailyRow>(),
    group(db, 'country'),
    group(db, 'device_type'),
    group(db, 'browser'),
    group(db, 'os'),
    group(db, 'utm_source'),
    db.prepare(
      `SELECT traffic_type AS name, COUNT(*) AS downloads FROM route_pageviews
       WHERE path = ? GROUP BY traffic_type`
    ).bind(VKEY_DOWNLOAD_PATH).all<GroupRow>(),
    db.prepare(
      `SELECT created_at, country, device_type, browser, os, referrer, utm_source
       FROM route_pageviews WHERE path = ? ORDER BY created_at DESC LIMIT 20`
    ).bind(VKEY_DOWNLOAD_PATH).all<RecentRow>(),
  ]);

  return json({
    ok: true,
    data: {
      generatedAt: new Date().toISOString(),
      window,
      path: VKEY_DOWNLOAD_PATH,
      downloads: {
        all: allTotals,
        last30Days: d30,
        last7Days: d7,
        last24Hours: d24h,
      },
      daily: daily.results ?? [],
      countries,
      devices,
      browsers,
      operatingSystems: systems,
      traffic: (traffic.results ?? []).map((r) => ({ name: String(r.name ?? 'unknown'), downloads: Number(r.downloads) || 0 })),
      campaignSources: sources,
      recent: (recent.results ?? []).map((r) => ({
        at: r.created_at,
        country: r.country || '—',
        device: r.device_type || '—',
        browser: r.browser || '—',
        os: r.os || '—',
        referrer: r.referrer || '',
        utmSource: r.utm_source || '',
      })),
    },
  });
}
