/**
 * Sitemap parsing + grouping for the Admin ASCII Sitemap view.
 * Live source is the deployed `sitemap.xml`; when fetch fails (offline,
 * local dev without the built sitemap, file protocol), a static fallback
 * manifest mirroring the public sitemap keeps the tree fully usable.
 */

export interface SitemapEntry {
  loc: string;
  path: string;
  lastmod?: string;
  changefreq?: string;
  priority?: string;
  /** Internal/non-indexed routes supplemented locally (never in public sitemap.xml). */
  internal?: boolean;
}

export type SitemapGroupId = 'public' | 'workspace' | 'guides' | 'admin';

export interface SitemapGroupDef {
  id: SitemapGroupId;
  labelVi: string;
  labelEn: string;
}

export const SITEMAP_GROUPS: readonly SitemapGroupDef[] = [
  { id: 'public', labelVi: 'Trang công khai', labelEn: 'Public Pages' },
  { id: 'workspace', labelVi: 'Workspace & Công cụ', labelEn: 'Workspace & Tools' },
  { id: 'guides', labelVi: 'Hướng dẫn & Tài liệu', labelEn: 'Guides & Docs' },
  { id: 'admin', labelVi: 'Admin & Nội bộ', labelEn: 'Admin & Internal' },
] as const;

export function parseSitemapXml(xmlText: string): SitemapEntry[] {
  const entries: SitemapEntry[] = [];
  const urlBlocks = xmlText.match(/<url>[\s\S]*?<\/url>/g) ?? [];
  for (const block of urlBlocks) {
    const read = (tag: string): string | undefined => {
      const m = new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(block);
      return m ? m[1].trim() : undefined;
    };
    const loc = read('loc');
    if (!loc) continue;
    let path = loc;
    try {
      path = new URL(loc).pathname;
    } catch {
      path = loc;
    }
    if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
    entries.push({
      loc,
      path,
      lastmod: read('lastmod'),
      changefreq: read('changefreq'),
      priority: read('priority'),
    });
  }
  return entries;
}

export function classifySitemapPath(path: string): SitemapGroupId {
  if (
    path === '/admin' ||
    path.startsWith('/admin/') ||
    path === '/auth' ||
    path.startsWith('/partner-report') ||
    path.startsWith('/orangev')
  ) {
    return 'admin';
  }
  if (path.startsWith('/user-guide') || path.startsWith('/guides')) return 'guides';
  if (
    path === '/app' ||
    path === '/pricing' ||
    path === '/developers' ||
    path === '/api' ||
    path === '/chrome-extension' ||
    path === '/extension-welcome'
  ) {
    return 'workspace';
  }
  return 'public';
}

export interface SitemapTreeGroup {
  def: SitemapGroupDef;
  entries: SitemapEntry[];
}

export function groupSitemapEntries(entries: readonly SitemapEntry[]): SitemapTreeGroup[] {
  const byGroup = new Map<SitemapGroupId, SitemapEntry[]>();
  for (const entry of entries) {
    const gid = classifySitemapPath(entry.path);
    const list = byGroup.get(gid) ?? [];
    list.push(entry);
    byGroup.set(gid, list);
  }
  return SITEMAP_GROUPS.map((def) => ({
    def,
    entries: [...(byGroup.get(def.id) ?? [])].sort((a, b) => a.path.localeCompare(b.path)),
  })).filter((g) => g.entries.length > 0);
}

/** Internal routes that never appear in the public sitemap.xml but belong in the admin tree. */
export const INTERNAL_SITEMAP_SUPPLEMENTS: readonly SitemapEntry[] = [
  { loc: '/admin', path: '/admin', priority: '0.3', internal: true },
  { loc: '/admin/sitemap', path: '/admin/sitemap', priority: '0.3', internal: true },
  { loc: '/admin/internal-changelog', path: '/admin/internal-changelog', priority: '0.3', internal: true },
  { loc: '/admin/internal-techblog', path: '/admin/internal-techblog', priority: '0.3', internal: true },
  { loc: '/auth', path: '/auth', priority: '0.2', internal: true },
] as const;

/** Static fallback mirroring `public/sitemap.xml` (plus internal supplements). */
export const FALLBACK_SITEMAP_ENTRIES: readonly SitemapEntry[] = [
  { loc: 'https://shday.app/', path: '/', lastmod: '2026-12-09', changefreq: 'weekly', priority: '1.0' },
  { loc: 'https://shday.app/templates', path: '/templates', lastmod: '2026-12-09', changefreq: 'weekly', priority: '0.9' },
  { loc: 'https://shday.app/guides', path: '/guides', lastmod: '2026-12-09', changefreq: 'weekly', priority: '0.8' },
  { loc: 'https://shday.app/user-guide', path: '/user-guide', lastmod: '2026-12-10', changefreq: 'monthly', priority: '0.85' },
  { loc: 'https://shday.app/user-guide/admin', path: '/user-guide/admin', lastmod: '2026-12-10', changefreq: 'monthly', priority: '0.8' },
  { loc: 'https://shday.app/user-guide/paid', path: '/user-guide/paid', lastmod: '2026-12-10', changefreq: 'monthly', priority: '0.8' },
  { loc: 'https://shday.app/user-guide/free', path: '/user-guide/free', lastmod: '2026-12-10', changefreq: 'monthly', priority: '0.8' },
  { loc: 'https://shday.app/user-guide/guest', path: '/user-guide/guest', lastmod: '2026-12-10', changefreq: 'monthly', priority: '0.8' },
  { loc: 'https://shday.app/blog', path: '/blog', lastmod: '2026-12-09', changefreq: 'weekly', priority: '0.8' },
  { loc: 'https://shday.app/blog/google-sign-in-unauthorized-domain-production', path: '/blog/google-sign-in-unauthorized-domain-production', lastmod: '2026-12-09', changefreq: 'monthly', priority: '0.7' },
  { loc: 'https://shday.app/blog/pinnote-iphone-duo-note-taking-app', path: '/blog/pinnote-iphone-duo-note-taking-app', lastmod: '2026-12-11', changefreq: 'monthly', priority: '0.8' },
  { loc: 'https://shday.app/changelog', path: '/changelog', lastmod: '2026-12-09', changefreq: 'weekly', priority: '0.7' },
  { loc: 'https://shday.app/branding-identity', path: '/branding-identity', lastmod: '2026-12-09', changefreq: 'monthly', priority: '0.7' },
  { loc: 'https://shday.app/pet-club', path: '/pet-club', lastmod: '2026-12-11', changefreq: 'daily', priority: '0.8' },
  { loc: 'https://shday.app/inner-peace', path: '/inner-peace', lastmod: '2026-12-11', changefreq: 'daily', priority: '0.8' },
  { loc: 'https://shday.app/features/iphone-duo-tablet', path: '/features/iphone-duo-tablet', lastmod: '2026-12-09', changefreq: 'monthly', priority: '0.7' },
  { loc: 'https://shday.app/chrome-extension', path: '/chrome-extension', lastmod: '2026-12-09', changefreq: 'monthly', priority: '0.7' },
  { loc: 'https://shday.app/pricing', path: '/pricing', lastmod: '2026-12-09', changefreq: 'monthly', priority: '0.7' },
  { loc: 'https://shday.app/developers', path: '/developers', lastmod: '2026-12-09', changefreq: 'monthly', priority: '0.6' },
  ...INTERNAL_SITEMAP_SUPPLEMENTS,
] as const;

export function mergeInternalSupplements(entries: readonly SitemapEntry[]): SitemapEntry[] {
  const seen = new Set(entries.map((e) => e.path));
  const merged = [...entries];
  for (const sup of INTERNAL_SITEMAP_SUPPLEMENTS) {
    if (!seen.has(sup.path)) merged.push(sup);
  }
  return merged;
}

function entryBadgeSuffix(entry: SitemapEntry): string {
  const parts: string[] = [];
  if (entry.priority) parts.push(`P${entry.priority}`);
  if (entry.changefreq) parts.push(entry.changefreq);
  if (entry.lastmod) parts.push(entry.lastmod);
  if (entry.internal) parts.push('NỘI BỘ · INTERNAL');
  return parts.length > 0 ? `  [${parts.join(' · ')}]` : '';
}

/**
 * Builds the plain-text ASCII tree (copy/export format — always full width,
 * every badge included). The on-screen tree adapts its badges to the
 * container width; this text form never truncates.
 */
export function buildSitemapTreeText(
  groups: readonly SitemapTreeGroup[],
  header?: { vi: string; en: string; count: number; source: string },
  locale: 'vi' | 'en' = 'vi'
): string {
  const lines: string[] = [];
  if (header) {
    lines.push(locale === 'vi' ? `${header.vi} (${header.count} đường dẫn)` : `${header.en} (${header.count} routes)`);
    lines.push(locale === 'vi' ? `Nguồn: ${header.source}` : `Source: ${header.source}`);
    lines.push('');
  }
  lines.push('shday.app');
  const lastGroupIdx = groups.length - 1;
  groups.forEach((group, gi) => {
    const groupLast = gi === lastGroupIdx;
    const connector = groupLast ? '└──' : '├──';
    lines.push(`${connector} ${locale === 'vi' ? group.def.labelVi : group.def.labelEn} (${group.entries.length})`);
    const continuation = groupLast ? '    ' : '│   ';
    group.entries.forEach((entry, ei) => {
      const leaf = ei === group.entries.length - 1 ? '└──' : '├──';
      lines.push(`${continuation}${leaf} ${entry.path}${entryBadgeSuffix(entry)}`);
    });
  });
  return lines.join('\n');
}
