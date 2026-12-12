import type { TechBlogPostEntry } from '../types/admin';

/**
 * Tier-2 blog bodies: each article body (.md?raw) loads on demand per
 * (slug, lang) so opening one post never pulls every translation into the
 * main chunk. Seed posts carry empty bodyVi/bodyEn plus bodyFileVi/
 * bodyFileEn file names; admin-edited posts carry their body inline.
 */
const BODY_FILES = import.meta.glob('../content/*.md', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>;

const bodyCache = new Map<string, Promise<string>>();

export function loadBlogBodyFile(file: string): Promise<string> {
  const key = `../content/${file}`;
  const hit = bodyCache.get(key);
  if (hit) return hit;
  const loader = BODY_FILES[key];
  const pending = loader ? loader().catch(() => '') : Promise.resolve('');
  bodyCache.set(key, pending);
  return pending;
}

/** Inline body (admin override) wins; otherwise lazy-load the seed file. */
export function resolvePostBody(post: TechBlogPostEntry, lang: 'vi' | 'en'): Promise<string> {
  const inline = lang === 'vi' ? post.bodyVi : post.bodyEn;
  if (inline.trim()) return Promise.resolve(inline);
  const file = lang === 'vi' ? post.bodyFileVi : post.bodyFileEn;
  return file ? loadBlogBodyFile(file) : Promise.resolve('');
}

export function preloadPostBody(post: TechBlogPostEntry): void {
  void resolvePostBody(post, 'vi');
  void resolvePostBody(post, 'en');
}
