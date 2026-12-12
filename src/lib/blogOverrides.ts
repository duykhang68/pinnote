import type { TechBlogPostEntry } from '../types/admin';

/**
 * Blog overrides live under their own localStorage key so app boot (every
 * route) never parses full article bodies. Loaded lazily the first time
 * the Blog or Admin surface mounts; legacy combined-key posts migrate on
 * that first load. Admin edits still win per slug.
 */
export const BLOG_OVERRIDES_STORAGE_KEY = 'pinnote_blog_posts_v1';

let loaded = false;
let cache: TechBlogPostEntry[] = [];

export function isBlogOverridesLoaded(): boolean {
  return loaded;
}

export function loadBlogOverrides(legacy?: TechBlogPostEntry[] | null): TechBlogPostEntry[] {
  if (loaded) return cache;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(BLOG_OVERRIDES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        cache = parsed as TechBlogPostEntry[];
        return cache;
      }
    }
  } catch {
    // fall through to legacy/empty
  }
  cache = legacy ?? [];
  if (cache.length > 0) {
    try {
      window.localStorage.setItem(BLOG_OVERRIDES_STORAGE_KEY, JSON.stringify(cache));
    } catch {
      // quota — migration retries next visit
    }
  }
  return cache;
}

export function saveBlogOverrides(posts: TechBlogPostEntry[]): void {
  // Never overwrite stored overrides before the first lazy load merged
  // them (boot state holds metadata-only seeds with empty bodies).
  if (!loaded) return;
  cache = posts;
  try {
    window.localStorage.setItem(BLOG_OVERRIDES_STORAGE_KEY, JSON.stringify(posts));
  } catch {
    // Ignore localStorage quota failures (same policy as admin state).
  }
}

/** Overrides win per slug; current (seed metadata) posts not overridden stay. */
export function mergeBlogOverridePosts(
  current: TechBlogPostEntry[],
  overrides: TechBlogPostEntry[],
): TechBlogPostEntry[] {
  if (overrides.length === 0) return current;
  const overrideBySlug = new Map(overrides.map((p) => [p.slug, p]));
  const merged = current.map((p) => overrideBySlug.get(p.slug) ?? p);
  const currentSlugs = new Set(current.map((p) => p.slug));
  for (const p of overrides) {
    if (!currentSlugs.has(p.slug)) merged.push(p);
  }
  return merged;
}
