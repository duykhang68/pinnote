import type { TechBlogPostEntry } from '../types/admin';
import type { NavTab } from '../types/notes';

/**
 * SEO insights data layer.
 *
 * Sources are deliberately honest about origin:
 * - Keyword coverage & per-post scores are computed live from the actual
 *   route metadata + published blog content in the store.
 * - Route schema/indexability health comes from `resolveRouteSeoMeta`.
 * - Menu visit frequency + dwell come from real in-app navigation tracking
 *   persisted on THIS device (there is no server-side analytics beacon on
 *   the static deployment); blog visits likewise.
 * - Internal-link indegree is a static graph of the app's own link sources
 *   (header, footer, bottom-nav, discovery cross-links).
 */

export const TARGET_KEYWORDS: readonly { phrase: string; vi: string; en: string }[] = [
  { phrase: 'App Thích Hợp Với iPhone Duo', vi: 'App Thích Hợp Với iPhone Duo', en: 'The right app for iPhone Duo' },
  { phrase: 'app ghi chú cho iphone DUO', vi: 'app ghi chú cho iphone DUO', en: 'note app for iPhone DUO' },
  { phrase: 'ứng dụng note cho DUO iphone', vi: 'ứng dụng note cho DUO iphone', en: 'notes app for DUO iPhone' },
] as const;

function countOccurrences(haystack: string, needle: string): number {
  const h = haystack.toLowerCase();
  const n = needle.toLowerCase();
  if (!n) return 0;
  let count = 0;
  let idx = 0;
  for (;;) {
    const found = h.indexOf(n, idx);
    if (found < 0) break;
    count += 1;
    idx = found + n.length;
  }
  return count;
}

export interface KeywordCoverageRow {
  phrase: string;
  vi: string;
  en: string;
  inHomeTitle: boolean;
  inHomeDescription: boolean;
  inBlogIndexMeta: boolean;
  blogPostsHit: number;
  blogPostsTotal: number;
  titleHits: number;
  totalOccurrences: number;
}

export function analyzeKeywordCoverage(params: {
  posts: readonly TechBlogPostEntry[];
  homeTitle: string;
  homeDescription: string;
  blogIndexDescription: string;
}): KeywordCoverageRow[] {
  const { posts, homeTitle, homeDescription, blogIndexDescription } = params;
  return TARGET_KEYWORDS.map((kw) => {
    let blogPostsHit = 0;
    let titleHits = 0;
    let totalOccurrences = 0;
    for (const post of posts) {
      const combined = `${post.titleVi} ${post.titleEn} ${post.excerptVi} ${post.excerptEn} ${post.bodyVi} ${post.bodyEn}`;
      const occ = countOccurrences(combined, kw.phrase);
      totalOccurrences += occ;
      if (occ > 0) blogPostsHit += 1;
      if (
        countOccurrences(`${post.titleVi} ${post.titleEn}`, kw.phrase) > 0
      ) {
        titleHits += 1;
      }
    }
    totalOccurrences +=
      countOccurrences(homeTitle, kw.phrase) +
      countOccurrences(homeDescription, kw.phrase) +
      countOccurrences(blogIndexDescription, kw.phrase);
    return {
      phrase: kw.phrase,
      vi: kw.vi,
      en: kw.en,
      inHomeTitle: countOccurrences(homeTitle, kw.phrase) > 0,
      inHomeDescription: countOccurrences(homeDescription, kw.phrase) > 0,
      inBlogIndexMeta: countOccurrences(blogIndexDescription, kw.phrase) > 0,
      blogPostsHit,
      blogPostsTotal: posts.length,
      titleHits,
      totalOccurrences,
    };
  });
}

export interface BlogPostSeoAnalysis {
  postId: string;
  slug: string;
  titleVi: string;
  wordsVi: number;
  wordsEn: number;
  headingCount: number;
  internalLinkCount: number;
  hasEnBody: boolean;
  hasExcerptEn: boolean;
  tagCount: number;
  readMinutesVi: number;
  /** 0-100 weighted optimization checklist score. */
  scorePercent: number;
  checks: { key: string; vi: string; en: string; ok: boolean }[];
}

export function analyzeBlogPost(post: TechBlogPostEntry): BlogPostSeoAnalysis {
  const wordsVi = countWords(post.bodyVi);
  const wordsEn = countWords(post.bodyEn);
  const headingCount = (post.bodyVi.match(/^#{1,3}\s/gm) ?? []).length;
  const internalLinkCount =
    countInternalLinks(post.bodyVi) + countInternalLinks(post.bodyEn);
  const readMinutesVi = Math.max(1, Math.round(wordsVi / 200));
  const checks = [
    { key: 'titleVi', vi: 'Tiêu đề VI', en: 'VI title', ok: post.titleVi.trim().length >= 10 },
    { key: 'titleEn', vi: 'Tiêu đề EN', en: 'EN title', ok: post.titleEn.trim().length >= 10 },
    { key: 'excerpt', vi: 'Tóm tắt VI+EN', en: 'VI+EN excerpts', ok: Boolean(post.excerptVi.trim() && post.excerptEn.trim()) },
    { key: 'bodyEn', vi: 'Thân bài EN', en: 'EN body', ok: post.bodyEn.trim().length >= 200 },
    { key: 'headings', vi: 'Cấu trúc heading', en: 'Heading structure', ok: headingCount >= 3 },
    { key: 'links', vi: 'Liên kết nội bộ (CTA)', en: 'Internal CTA links', ok: internalLinkCount >= 2 },
    { key: 'tags', vi: 'Thẻ chủ đề (≥3)', en: 'Topic tags (≥3)', ok: post.tags.length >= 3 },
    { key: 'length', vi: 'Độ dài ≥400 từ', en: 'Length ≥400 words', ok: wordsVi >= 400 },
  ];
  const scorePercent = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
  return {
    postId: post.id,
    slug: post.slug,
    titleVi: post.titleVi,
    wordsVi,
    wordsEn,
    headingCount,
    internalLinkCount,
    hasEnBody: post.bodyEn.trim().length > 0,
    hasExcerptEn: post.excerptEn.trim().length > 0,
    tagCount: post.tags.length,
    readMinutesVi,
    scorePercent,
    checks,
  };
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function countInternalLinks(markdown: string): number {
  const matches = markdown.match(/\]\((\/[a-z][^)\s]*)\)/g) ?? [];
  return matches.length;
}

// --- Menu visit frequency (persisted on this device) ---

export interface MenuVisitRecord {
  visits: number;
  dwellSeconds: number;
  lastVisitAt: string;
}

export type MenuVisitsMap = Partial<Record<string, MenuVisitRecord>>;

const MENU_VISITS_KEY = 'pinnote_menu_visits_v1';
const BLOG_VISITS_KEY = 'pinnote_blog_visits_v1';

export function loadMenuVisits(): MenuVisitsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MENU_VISITS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as MenuVisitsMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function recordMenuVisit(tab: NavTab): MenuVisitsMap {
  const map = loadMenuVisits();
  const current = map[tab] ?? { visits: 0, dwellSeconds: 0, lastVisitAt: '' };
  map[tab] = {
    visits: current.visits + 1,
    dwellSeconds: current.dwellSeconds,
    lastVisitAt: new Date().toISOString(),
  };
  saveMenuVisits(map);
  return map;
}

export function recordMenuDwell(tab: NavTab, dwellSeconds: number): MenuVisitsMap {
  if (dwellSeconds <= 0) return loadMenuVisits();
  const map = loadMenuVisits();
  const current = map[tab] ?? { visits: 0, dwellSeconds: 0, lastVisitAt: '' };
  map[tab] = { ...current, dwellSeconds: current.dwellSeconds + Math.round(dwellSeconds) };
  saveMenuVisits(map);
  return map;
}

function saveMenuVisits(map: MenuVisitsMap): void {
  try {
    window.localStorage.setItem(MENU_VISITS_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

export function loadBlogVisits(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(BLOG_VISITS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function recordBlogVisit(slug: string): Record<string, number> {
  const map = loadBlogVisits();
  map[slug] = (map[slug] ?? 0) + 1;
  try {
    window.localStorage.setItem(BLOG_VISITS_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
  return map;
}

export interface MenuRankingRow {
  tab: NavTab;
  vi: string;
  en: string;
  visits: number;
  sharePercent: number;
  avgDwellSeconds: number;
  lastVisitAt: string | null;
}

export const MENU_TAB_LABELS: Record<string, { vi: string; en: string }> = {
  notes: { vi: 'Workspace', en: 'Workspace' },
  game: { vi: 'Mini-games', en: 'Mini-Games' },
  focus: { vi: 'Tập trung', en: 'Focus Mode' },
  themes: { vi: 'Giao diện', en: 'Themes' },
  backup: { vi: 'Sao lưu', en: 'Backup' },
  pro: { vi: 'Bảng giá', en: 'Pricing' },
  branding: { vi: 'Thương hiệu', en: 'Branding' },
  changelog: { vi: 'Nhật ký thay đổi', en: 'Changelog' },
  admin: { vi: 'Admin Zone', en: 'Admin Zone' },
  templates: { vi: 'Mẫu ghi chú', en: 'Templates' },
  guides: { vi: 'Hướng dẫn', en: 'Guides' },
  'user-guide': { vi: 'Hướng dẫn sử dụng', en: 'User Guide' },
  blog: { vi: 'Tech Blog', en: 'Tech Blog' },
  features: { vi: 'iPhone Duo', en: 'iPhone Duo' },
  extension: { vi: 'Chrome Extension', en: 'Chrome Extension' },
  'extension-welcome': { vi: 'Chào mừng Extension', en: 'Extension Welcome' },
  auth: { vi: 'Đăng nhập', en: 'Sign In' },
  api: { vi: 'Developer API', en: 'Developer API' },
  'partner-report': { vi: 'Báo cáo đối tác', en: 'Partner Report' },
};

export function buildMenuRanking(visits: MenuVisitsMap): MenuRankingRow[] {
  const total = Object.values(visits).reduce((sum, r) => sum + (r?.visits ?? 0), 0);
  return Object.entries(visits)
    .map(([tab, record]) => {
      const labels = MENU_TAB_LABELS[tab] ?? { vi: tab, en: tab };
      const v = record?.visits ?? 0;
      return {
        tab: tab as NavTab,
        vi: labels.vi,
        en: labels.en,
        visits: v,
        sharePercent: total > 0 ? Math.round((v / total) * 1000) / 10 : 0,
        avgDwellSeconds: v > 0 ? Math.round((record?.dwellSeconds ?? 0) / v) : 0,
        lastVisitAt: record?.lastVisitAt || null,
      };
    })
    .sort((a, b) => b.visits - a.visits);
}

/**
 * Static internal-link graph (indegree): which routes link INTO each route
 * from the app's own chrome (desktop bar, footer, header, bottom-nav).
 * Keys are target paths; values count distinct link sources.
 */
export const INTERNAL_LINK_SOURCES: Record<string, string[]> = {
  '/': ['header-logo', 'bottom-nav-notes'],
  '/templates': ['desktop-bar', 'footer', 'guides-crosslink'],
  '/guides': ['desktop-bar', 'footer'],
  '/user-guide': ['desktop-bar', 'footer', 'admin-quickstrip'],
  '/blog': ['desktop-bar', 'footer'],
  '/pricing': ['account-menu', 'discovery-cta', 'footer-pro'],
  '/chrome-extension': ['desktop-bar', 'footer'],
  '/features/iphone-duo-tablet': ['footer', 'discovery-nav'],
  '/branding-identity': ['footer', 'admin-studio'],
  '/changelog': ['footer', 'account-menu'],
  '/auth': ['header-account', 'sync-bar'],
  '/developers': ['desktop-bar', 'footer'],
  '/admin': ['header-admin', 'bottom-nav-admin', 'account-menu'],
  '/app': ['blog-cta', 'pricing-cta', 'discovery-cta'],
};

export function internalLinkIndegree(path: string): number {
  return INTERNAL_LINK_SOURCES[path]?.length ?? 0;
}
