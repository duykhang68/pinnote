import { OG_IMAGE_BY_SLUG } from '../assets/og-manifest';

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

/** Absolute OG image URL for meta tags, respecting the Vite base path on sub-path builds. */
export function absoluteOgImageUrl(origin: string, sitePath: string): string {
  if (/^https?:\/\//i.test(sitePath)) return sitePath;
  const base = import.meta.env.BASE_URL || '/';
  const withBase = `${base.endsWith('/') ? base : `${base}/`}${sitePath.replace(/^\//, '')}`;
  return `${origin.replace(/\/+$/, '')}${withBase}`;
}
