/**
 * Central app-origin / host policy for PinNote (web/PWA + Chrome Extension).
 *
 * Single source of truth for "which origins may run the app / attempt Google
 * Sign-In". Pure functions only: no DOM access, no rendering, no side effects,
 * so consulting this policy cannot cause layout shift (CLS = 0).
 *
 * Existing configured domains are preserved verbatim:
 * - Production primary: https://shday.app (apex custom domain; frontend served
 *   by Cloudflare Pages, GitHub is only the source/CI trigger)
 * - Production alias:   https://pinnote.shday.app (same app, previous primary)
 * - Legacy hardcoded fallbacks: https://pinnote.app (adEngine / DeveloperApiView)
 * - GitHub Pages mirror (legacy): https://duykhang68.github.io/pinnote/
 * - Cloudflare Pages project:  https://pinnote-5qb.pages.dev (exact host only,
 *   added to Firebase Authorized domains on 2026-12-10 — arbitrary
 *   `*.pages.dev` hosts are NOT trusted)
 * - Firebase authDomain:       gen-lang-client-0006151437.firebaseapp.com
 * - Dev / extension bridge:    http://localhost:3000, chrome-extension:// pages
 *
 * On top of those, ANY https subdomain of shday.app (plus the apex host itself) (`<label>.shday.app`,
 * e.g. pinnote.shday.app or a future app.shday.app) is permitted.
 *
 * NOTE: `auth/unauthorized-domain` itself is enforced server-side by Firebase
 * Auth for the popup handler domain (`authDomain` in firebase-applet-config.json).
 * This module is the app-level guard; a brand-new *.shday.app host must ALSO be
 * added in Firebase Console (Authentication → Settings → Authorized domains)
 * and Google Cloud OAuth (Authorized JavaScript origins) before Firebase will
 * complete sign-in from it. The app-level check here ensures we never block
 * such a host ourselves or attempt a doomed popup from a foreign preview host.
 */

export const PRIMARY_APP_ORIGIN = 'https://shday.app';
/** Previous production origin; stays a fully supported alias (same app, same SSO). */
export const LEGACY_APP_ORIGIN = 'https://pinnote.shday.app';
export const SHDAY_APP_HOST_SUFFIX = '.shday.app';

/** Exact hosts already configured across the codebase, kept as-is. */
export const CONFIGURED_APP_HOSTS: readonly string[] = [
  'shday.app',
  'pinnote.shday.app',
  'pinnote.app',
  'pinnote-5qb.pages.dev',
  'duykhang68.github.io',
  'gen-lang-client-0006151437.firebaseapp.com',
];

const DNS_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/\.$/, '');
}

/**
 * True only for a real `<label>.shday.app` host under https semantics.
 * Safe against partial-string tricks: requires the dot boundary, a non-empty
 * valid DNS label before the suffix, and rejects look-alikes such as
 * `shday.app`, `evilshday.app`, `pinnote.shday.app.evil.com`, `pinnote..shday.app`.
 */
export function isShdayAppSubdomain(hostname: string): boolean {
  const host = normalizeHostname(hostname);
  if (!host.endsWith(SHDAY_APP_HOST_SUFFIX)) return false;
  const subdomain = host.slice(0, -SHDAY_APP_HOST_SUFFIX.length);
  if (!subdomain) return false;
  // Every label before the suffix must be a valid DNS label (rejects "..", "-x", spaces, "@", ":").
  return subdomain.split('.').every((label) => DNS_LABEL_RE.test(label));
}

/** Parse an absolute URL/origin; returns null for anything unparseable. */
function parseUrl(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

/**
 * True when `raw` is a credential-free https origin whose host is either an
 * exact configured host or any `*.shday.app` subdomain. A non-default port
 * (e.g. pinnote.shday.app:8443) is rejected so the suffix rule cannot be
 * stretched onto an unexpected service on the same name.
 */
export function isAllowedAppOrigin(raw: string): boolean {
  const parsed = parseUrl(raw);
  if (!parsed || parsed.username || parsed.password) return false;

  if (parsed.protocol === 'chrome-extension:') return true;

  const host = normalizeHostname(parsed.hostname);
  const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
  if (isLocalhost) return parsed.protocol === 'http:' || parsed.protocol === 'https:';

  if (parsed.protocol !== 'https:' || parsed.port) return false;
  return CONFIGURED_APP_HOSTS.includes(host) || isShdayAppSubdomain(host);
}

/** Hostname-only variant for callers that already hold `location.hostname`. */
export function isAllowedAppHost(
  hostname: string,
  protocol: string = 'https:',
): boolean {
  const host = normalizeHostname(hostname);
  if (!host) return false;
  if (protocol === 'chrome-extension:') return true;
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
    return protocol === 'http:' || protocol === 'https:';
  }
  if (protocol !== 'https:') return false;
  return CONFIGURED_APP_HOSTS.includes(host) || isShdayAppSubdomain(host);
}

/**
 * Google Sign-In preflight for the current page. Chrome Extension pages
 * (`chrome-extension://…`) keep their existing flow untouched; web/PWA pages
 * must be https on a configured host or any `*.shday.app` subdomain.
 * Server/SSR contexts (no window) are not blocked here.
 */
export function isGoogleSignInDomainAuthorized(
  loc: { protocol: string; hostname: string } | undefined = typeof window !== 'undefined'
    ? window.location
    : undefined,
): boolean {
  if (!loc) return true;
  return isAllowedAppHost(loc.hostname, loc.protocol);
}

export function getCurrentHostname(): string {
  return typeof window !== 'undefined' ? normalizeHostname(window.location.hostname) : '';
}

/**
 * Per-API-key CORS helper (server.ts): an origin is allowed when it is in the
 * key's explicit allowlist (existing behaviour, preserved), or — only for keys
 * that already trust the production origin — when it is an https
 * `*.shday.app` subdomain origin. Keys are never trusted on suffix alone
 * without that production anchor.
 */
export function isOriginAllowedForApiKey(
  allowedOrigins: readonly string[],
  requestOrigin: string,
): boolean {
  if (allowedOrigins.includes(requestOrigin)) return true;
  if (!allowedOrigins.includes(PRIMARY_APP_ORIGIN) && !allowedOrigins.includes(LEGACY_APP_ORIGIN)) {
    return false;
  }
  const parsed = parseUrl(requestOrigin);
  if (!parsed || parsed.protocol !== 'https:' || parsed.port || parsed.username || parsed.password) {
    return false;
  }
  return isShdayAppSubdomain(parsed.hostname) || normalizeHostname(parsed.hostname) === 'shday.app';
}

/**
 * Canonical origin for SEO tags (canonical/OG/JSON-LD). Every production host
 * (shday.app, pinnote.shday.app, *.pages.dev, …) advertises the single primary
 * origin so the two domains never compete as duplicate content; localhost and
 * extension pages keep their own origin.
 */
export function getCanonicalOrigin(
  loc: { protocol: string; hostname: string; origin: string } | undefined = typeof window !== 'undefined'
    ? window.location
    : undefined,
): string {
  if (!loc) return PRIMARY_APP_ORIGIN;
  const host = normalizeHostname(loc.hostname);
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  if (isLocal || loc.protocol === 'chrome-extension:' || loc.protocol === 'http:') return loc.origin;
  return PRIMARY_APP_ORIGIN;
}
