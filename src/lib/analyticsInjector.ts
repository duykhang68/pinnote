import type { AnalyticsConfig } from '../types/admin';

const GA4_PATTERN = /^G-[A-Z0-9]{4,16}$/;
const GSC_TOKEN_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

export function normalizeGa4Id(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidGa4Id(id: string): boolean {
  if (!id) return true; // Empty means disabled
  return GA4_PATTERN.test(normalizeGa4Id(id));
}

/**
 * Accepts either a raw verification token or a full `<meta name="google-site-verification" content="...">` string,
 * safely extracting ONLY the validated alphanumeric/base64url token without touching innerHTML.
 */
export function extractGscToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const contentMatch = trimmed.match(/content\s*=\s*["']([^"']+)["']/i);
  const candidate = (contentMatch ? contentMatch[1] : trimmed).trim();
  return candidate;
}

export function isValidGscToken(raw: string): boolean {
  const token = extractGscToken(raw);
  if (!token) return true;
  return GSC_TOKEN_PATTERN.test(token);
}

export function isValidPropertyUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('sc-domain:')) {
    return /^sc-domain:[a-z0-9.-]+\.[a-z]{2,}$/i.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Safely injects GA4 `gtag.js` script and Google Search Console `<meta name="google-site-verification">`
 * into `document.head` using strictly validated DOM APIs (zero innerHTML / raw script evaluation).
 */
export function applyAnalyticsHeadTags(config: AnalyticsConfig): {
  ga4Active: boolean;
  gscActive: boolean;
} {
  if (typeof document === 'undefined') {
    return { ga4Active: false, gscActive: false };
  }

  let ga4Active = false;
  let gscActive = false;

  // 1. Google Search Console meta tag
  const gscToken = extractGscToken(config.gscVerificationToken);
  const existingGsc = document.querySelector<HTMLMetaElement>(
    'meta[name="google-site-verification"][data-pinnote-gsc="true"]'
  );
  if (gscToken && GSC_TOKEN_PATTERN.test(gscToken)) {
    if (existingGsc) {
      existingGsc.setAttribute('content', gscToken);
    } else {
      const meta = document.createElement('meta');
      meta.setAttribute('name', 'google-site-verification');
      meta.setAttribute('content', gscToken);
      meta.setAttribute('data-pinnote-gsc', 'true');
      document.head.appendChild(meta);
    }
    gscActive = true;
  } else if (existingGsc) {
    existingGsc.remove();
  }

  // 2. Google Analytics 4 gtag.js loader
  const ga4Id = normalizeGa4Id(config.ga4MeasurementId);
  const existingGaScript = document.querySelector<HTMLScriptElement>(
    'script[data-pinnote-ga4="true"]'
  );
  if (ga4Id && GA4_PATTERN.test(ga4Id)) {
    const expectedSrc = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4Id)}`;
    if (!existingGaScript || existingGaScript.getAttribute('src') !== expectedSrc) {
      if (existingGaScript) existingGaScript.remove();
      const script = document.createElement('script');
      script.async = true;
      script.src = expectedSrc;
      script.setAttribute('data-pinnote-ga4', 'true');
      document.head.appendChild(script);
    }

    const win = window as unknown as {
      dataLayer?: unknown[][];
      gtag?: (...args: unknown[]) => void;
    };
    win.dataLayer = win.dataLayer || [];
    if (typeof win.gtag !== 'function') {
      win.gtag = (...args: unknown[]) => {
        win.dataLayer?.push(args);
      };
    }
    win.gtag('js', new Date());
    win.gtag('config', ga4Id, { send_page_view: true });
    ga4Active = true;
  } else if (existingGaScript) {
    existingGaScript.remove();
  }

  return { ga4Active, gscActive };
}

export function trackAnalyticsEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>
): void {
  if (typeof window === 'undefined') return;
  const win = window as unknown as { gtag?: (...args: unknown[]) => void };
  if (typeof win.gtag === 'function') {
    win.gtag('event', eventName, params ?? {});
  }
}
