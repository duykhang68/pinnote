// Device/caller IP resolution for print/export footers.
// Priority: same-origin backend echo (`/api/client-ip`, reflects the real
// request metadata incl. X-Forwarded-For behind a proxy) -> public IP lookup
// -> last-known cached value -> clean "N/A" fallback. Never blocks rendering:
// results are cached (memory + localStorage with TTL) and every network call
// has its own abort timeout.

const DEVICE_IP_CACHE_KEY = 'pinnote_device_ip_v1';
const DEVICE_IP_CACHE_TTL_MS = 30 * 60 * 1000;
const SERVER_TIMEOUT_MS = 1200;
const PUBLIC_LOOKUP_TIMEOUT_MS = 2500;
export const DEVICE_IP_FALLBACK = 'N/A';

interface CachedDeviceIp {
  ip: string;
  resolvedAt: number;
}

let memoryIp: string | null = null;
let inFlight: Promise<string> | null = null;

function stripIpDecorations(raw: string): string {
  let value = raw.trim();
  if (value.startsWith('[') && value.endsWith(']')) value = value.slice(1, -1);
  const zoneIdx = value.indexOf('%');
  if (zoneIdx >= 0) value = value.slice(0, zoneIdx);
  if (/^::ffff:/i.test(value)) value = value.slice('::ffff:'.length);
  return value;
}

export function isValidIpAddress(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const value = stripIpDecorations(raw);
  if (!value || value.length > 45) return false;
  // IPv4: four decimal octets 0-255
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(value)) {
    return value.split('.').every((part) => Number(part) <= 255 && String(Number(part)) === String(part).replace(/^0+(?=\d)/, ''));
  }
  // IPv6: hex groups separated by ':', at least one ':', optional '::' compression
  if (value.includes(':')) {
    if (!/^[0-9a-fA-F:.]+$/.test(value)) return false;
    if (value.includes('::') && value.indexOf('::') !== value.lastIndexOf('::')) return false;
    return value.split(':').every((g) => g === '' || /^[0-9a-fA-F]{1,4}$/.test(g) || /^\d{1,3}(\.\d{1,3}){3}$/.test(g));
  }
  return false;
}

export function normalizeIpAddress(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = stripIpDecorations(raw);
  return isValidIpAddress(value) ? value : null;
}

function readCachedDeviceIp(): CachedDeviceIp | null {
  try {
    const raw = window.localStorage.getItem(DEVICE_IP_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedDeviceIp>;
    const ip = normalizeIpAddress(parsed.ip);
    if (!ip || typeof parsed.resolvedAt !== 'number') return null;
    return { ip, resolvedAt: parsed.resolvedAt };
  } catch {
    return null;
  }
}

function writeCachedDeviceIp(ip: string): void {
  try {
    const entry: CachedDeviceIp = { ip, resolvedAt: Date.now() };
    window.localStorage.setItem(DEVICE_IP_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Storage quota / private mode — memory cache still applies.
  }
}

/** Last known IP for instant first paint (fresh or stale cache, else memory). */
export function getLastKnownDeviceIp(): string | null {
  if (memoryIp && memoryIp !== DEVICE_IP_FALLBACK) return memoryIp;
  return readCachedDeviceIp()?.ip ?? null;
}

function isCacheFresh(entry: CachedDeviceIp | null): boolean {
  return Boolean(entry && Date.now() - entry.resolvedAt < DEVICE_IP_CACHE_TTL_MS);
}

async function fetchIpFromUrl(url: string, timeoutMs: number): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { ip?: unknown; data?: { ip?: unknown } };
    return normalizeIpAddress(json.data?.ip ?? json.ip);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function serverIpCandidateUrls(): string[] {
  const env = typeof import.meta !== 'undefined' ? import.meta.env : undefined;
  const base = env?.BASE_URL || '/';
  const urls: string[] = [];
  // Optional separately-deployed backend (same env as guide telemetry) first.
  const apiBase = ((env?.VITE_GUIDE_API_BASE_URL as string | undefined) || '')
    .trim()
    .replace(/\/+$/, '');
  if (apiBase) urls.push(`${apiBase}/api/client-ip`);
  urls.push('/api/client-ip');
  const prefixed = `${base.endsWith('/') ? base : `${base}/`}api/client-ip`;
  if (prefixed !== '/api/client-ip') urls.push(prefixed);
  return urls;
}

/**
 * Resolves the device/caller IP with caching + timeout protection.
 * Always resolves (never rejects): falls back to the last-known cached IP,
 * then to "N/A" when offline/unavailable, so print/export is never blocked.
 */
export function resolveDeviceIp(options?: { force?: boolean }): Promise<string> {
  if (!options?.force) {
    if (memoryIp) return Promise.resolve(memoryIp);
    const cached = readCachedDeviceIp();
    if (isCacheFresh(cached) && cached) {
      memoryIp = cached.ip;
      return Promise.resolve(memoryIp);
    }
  }
  if (inFlight) return inFlight;

  inFlight = (async (): Promise<string> => {
    let resolved: string | null = null;
    for (const url of serverIpCandidateUrls()) {
      resolved = await fetchIpFromUrl(url, SERVER_TIMEOUT_MS);
      if (resolved) break;
    }
    if (!resolved) {
      resolved = await fetchIpFromUrl('https://api.ipify.org?format=json', PUBLIC_LOOKUP_TIMEOUT_MS);
    }
    if (resolved) {
      memoryIp = resolved;
      writeCachedDeviceIp(resolved);
      return resolved;
    }
    const stale = readCachedDeviceIp()?.ip ?? null;
    memoryIp = stale ?? DEVICE_IP_FALLBACK;
    return memoryIp;
  })().finally(() => {
    inFlight = null;
  });

  return inFlight;
}
