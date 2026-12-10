import { OG_IMAGE_BY_SLUG } from '../assets/og-manifest';

/** Bump when OG artwork changes so Facebook/Zalo caches refresh via ?v=N. */
export const OG_IMAGE_VERSION = 2;

/**
 * Resolves the social/cover image for a blog slug.
 * Priority: an explicit post `coverImage` (URL or site path) → the generated
 * OG manifest (build-time pipeline in `scripts/generate_og_images.py`).
 * Returns a site-relative path (leading `/og/...`) or the explicit value.
 */
export function ogImageForSlug(slug: string | null | undefined): string | undefined {
  if (!slug) return undefined;
  return OG_IMAGE_BY_SLUG[slug];
}

export const BLOG_INDEX_OG_IMAGE_PATH = OG_IMAGE_BY_SLUG['blog'] ?? '/og/blog.png';

/**
 * Resolves the OG image for any public route path from the generated
 * manifest. Keys mirror the generator registry: `/` → `home`, plain routes
 * keep their path (`pricing`, `templates`), nested routes keep the full
 * path (`templates/<slug>`, `user-guide/admin`), blog posts use the bare
 * slug. Falls back to progressively shorter prefixes, then the blog index.
 */
export function ogImageForPath(pathname: string): string | undefined {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/') return OG_IMAGE_BY_SLUG['home'];
  const path = normalized.replace(/^\//, '');
  const candidates = [path];
  if (path.startsWith('blog/')) candidates.push(path.slice('blog/'.length));
  if (path.startsWith('user-guide/') || path.startsWith('templates/') || path.startsWith('guides/')) {
    candidates.push(path.split('/')[0]);
  }
  if (path.startsWith('features/')) candidates.push('features');
  if (path.startsWith('word-break/')) candidates.push('word-break');
  candidates.push('home');
  for (const key of candidates) {
    const hit = OG_IMAGE_BY_SLUG[key];
    if (hit) return hit;
  }
  return undefined;
}

/** Append the shared OG version query to generated `/og/*.png` paths. */
export function withOgVersion(sitePath: string): string {
  if (!sitePath.startsWith('/og/') || sitePath.includes('?')) return sitePath;
  return `${sitePath}?v=${OG_IMAGE_VERSION}`;
}

/** Absolute OG image URL for meta tags, respecting the Vite base path on sub-path builds. */
export function absoluteOgImageUrl(origin: string, sitePath: string): string {
  if (/^https?:\/\//i.test(sitePath)) return sitePath;
  const versioned = withOgVersion(sitePath);
  const base = import.meta.env.BASE_URL || '/';
  const withBase = `${base.endsWith('/') ? base : `${base}/`}${versioned.replace(/^\//, '')}`;
  return `${origin.replace(/\/+$/, '')}${withBase}`;
}
