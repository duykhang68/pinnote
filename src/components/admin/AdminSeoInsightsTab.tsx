import React, { useEffect, useMemo, useState } from 'react';
import { getUiTranslation } from '../../lib/uiTranslations';
import { BarChart3, CheckCircle2, FileText, Globe, Menu, XCircle } from 'lucide-react';
import type { TechBlogPostEntry } from '../../types/admin';
import { FALLBACK_SITEMAP_ENTRIES } from '../../lib/sitemapTree';
import { isTechBlogPubliclyVisible } from '../../lib/adminStore';
import { parseLocationRoute, resolveRouteSeoMeta } from '../../lib/seoEngine';
import { resolvePostBody } from '../../lib/blogBodies';
import {
  analyzeBlogPost,
  analyzeKeywordCoverage,
  buildMenuRanking,
  internalLinkIndegree,
  type MenuVisitsMap,
} from '../../lib/seoInsights';

interface AdminSeoInsightsTabProps {
  posts: TechBlogPostEntry[];
  menuVisits: MenuVisitsMap;
  blogVisits: Record<string, number>;
  onToast: (msg: string) => void;
  locale?: 'vi' | 'en';
}

const ORIGIN = 'https://pinnote.shday.app';

function Flag({ ok, vi, en, locale = 'vi' }: { ok: boolean; vi: string; en: string; locale?: 'vi' | 'en' }) {
  return (
    <span className={`inline-flex items-center gap-1 text-[9px] font-bold ${ok ? 'text-[#137333]' : 'text-[#B06000]'}`} title={locale === 'vi' ? vi : en}>
      {ok ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
      {ok ? (locale === 'vi' ? 'ĐẠT' : 'OK') : (locale === 'vi' ? 'THIẾU' : 'MISS')}
    </span>
  );
}

function SectionTitle({ vi, en, icon, locale = 'vi' }: { vi: string; en: string; icon: React.ReactNode; locale?: 'vi' | 'en' }) {
  return (
    <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
      <span className="text-[#137333]">{icon}</span>
      <span>{locale === 'vi' ? vi : en}</span>
    </div>
  );
}

/**
 * SEO insights — keyword coverage for the three iPhone Duo target queries,
 * per-route metadata/schema health, per-blog optimization scores, and the
 * menu visit-frequency ranking measured on this device.
 */
export const AdminSeoInsightsTab: React.FC<AdminSeoInsightsTabProps> = ({ posts, menuVisits, blogVisits, locale = 'vi' }) => {
  const pick = (text: { vi: string; en: string }) => getUiTranslation(text.en) ?? text.vi;
  const publishedPosts = useMemo(() => posts.filter((p) => isTechBlogPubliclyVisible(p)), [posts]);

  // PRM-242: per-post details start collapsed — each card only shows title,
  // score, progress bar and its toggle until the admin expands it.
  const [expandedPosts, setExpandedPosts] = useState<Set<string>>(() => new Set());
  const togglePost = (postId: string) =>
    setExpandedPosts((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      return next;
    });

  // Seed posts ship empty bodyVi/bodyEn (bodies lazy-load per file), so score
  // against the resolved article bodies — otherwise in-body keyword hits,
  // headings, word counts and internal links are silently missed.
  const [scoredPosts, setScoredPosts] = useState<TechBlogPostEntry[]>(publishedPosts);
  useEffect(() => {
    let cancelled = false;
    setScoredPosts(publishedPosts);
    void Promise.all(
      publishedPosts.map(async (p) => {
        const [bodyVi, bodyEn] = await Promise.all([resolvePostBody(p, 'vi'), resolvePostBody(p, 'en')]);
        return { ...p, bodyVi, bodyEn };
      })
    ).then((resolved) => {
      if (!cancelled) setScoredPosts(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [publishedPosts]);

  // Resolve `/` through the router so the check reads the real public
  // homepage meta, never the private-workspace fallback.
  const homeMeta = useMemo(() => {
    const home = parseLocationRoute('/', '');
    return resolveRouteSeoMeta(home.tab, home.slug, '/', ORIGIN);
  }, []);
  const blogIndexMeta = useMemo(() => resolveRouteSeoMeta('blog', null, '/blog', ORIGIN), []);

  const keywordRows = useMemo(
    () =>
      analyzeKeywordCoverage({
        posts: scoredPosts,
        homeTitle: homeMeta.title,
        homeDescription: homeMeta.description,
        blogIndexDescription: blogIndexMeta.description,
      }),
    [scoredPosts, homeMeta, blogIndexMeta]
  );

  const blogAnalyses = useMemo(
    () =>
      scoredPosts
        .map(analyzeBlogPost)
        .sort((a, b) => b.scorePercent - a.scorePercent),
    [scoredPosts]
  );

  const routeHealth = useMemo(() => {
    return FALLBACK_SITEMAP_ENTRIES.filter((e) => !e.internal).map((entry) => {
      const parsed = parseLocationRoute(entry.path, '');
      const meta = resolveRouteSeoMeta(parsed.tab, parsed.slug, entry.path, ORIGIN);
      return {
        path: entry.path,
        title: meta.title,
        titleLen: meta.title.length,
        descLen: meta.description.length,
        schemaCount: meta.jsonLdGraph.length,
        indexable: meta.indexable,
        indegree: internalLinkIndegree(entry.path),
      };
    });
  }, []);

  const menuRanking = useMemo(() => buildMenuRanking(menuVisits), [menuVisits]);
  const totalVisits = menuRanking.reduce((sum, r) => sum + r.visits, 0);
  const topMenu = menuRanking[0] ?? null;
  const avgBlogScore = blogAnalyses.length
    ? Math.round(blogAnalyses.reduce((s, a) => s + a.scorePercent, 0) / blogAnalyses.length)
    : 0;
  const keywordCoveragePercent = keywordRows.length
    ? Math.round(
        (keywordRows.filter((r) => r.blogPostsHit > 0 && (r.inHomeTitle || r.inHomeDescription)).length /
          keywordRows.length) *
          100
      )
    : 0;
  const indexedRoutes = routeHealth.filter((r) => r.indexable).length;

  const measuredLoadMs = useMemo(() => {
    try {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      if (!nav) return null;
      return Math.round(nav.responseEnd || nav.duration || 0);
    } catch {
      return null;
    }
  }, []);

  return (
    <div className="space-y-3">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#DADCE0] divide-x divide-y lg:divide-y-0 divide-[#DADCE0] bg-white">
        <div className="p-3">
          <div className="font-mono-num text-lg font-bold tabular-nums text-[#137333]">{keywordCoveragePercent}%</div>
          <div className="text-[9px] font-bold uppercase text-[#5F6368]">
            {pick({ vi: 'Bao phủ từ khóa đích', en: 'Target-keyword coverage' })}
          </div>
        </div>
        <div className="p-3">
          <div className="font-mono-num text-lg font-bold tabular-nums text-[#202124]">{avgBlogScore}%</div>
          <div className="text-[9px] font-bold uppercase text-[#5F6368]">
            {pick({ vi: 'Điểm SEO blog TB', en: 'Avg blog SEO score' })}
          </div>
        </div>
        <div className="p-3">
          <div className="font-mono-num text-lg font-bold tabular-nums text-[#202124]">{indexedRoutes}/{routeHealth.length}</div>
          <div className="text-[9px] font-bold uppercase text-[#5F6368]">
            {pick({ vi: 'Route được lập chỉ mục', en: 'Indexable routes' })}
          </div>
        </div>
        <div className="p-3">
          <div className="font-mono-num text-lg font-bold tabular-nums text-[#202124]">
            {measuredLoadMs !== null ? `${measuredLoadMs}ms` : 'CLS 0'}
          </div>
          <div className="text-[9px] font-bold uppercase text-[#5F6368]">
            {pick({ vi: 'Tải trang thiết bị này · CLS 0', en: 'This-device load · Zero layout shift by design' })}
          </div>
        </div>
      </div>

      <p className="m-0 text-[10px] leading-relaxed text-[#444746]">
        {pick({ vi: 'Lượt thăm menu và lượt đọc blog được đo thật từ điều hướng trong máy này (host tĩnh không có máy chủ phân tích tập trung); số liệu SEO route lấy từ metadata đang chạy của app.', en: 'Menu visits and blog reads are measured from real in-app navigation on this device (the static host has no central analytics server); route SEO figures come from the app’s live metadata.' })}
      </p>

      {/* Keyword coverage */}
      <section className="bg-white border border-[#DADCE0] p-3 space-y-2.5">
        <SectionTitle vi="Bao phủ từ khóa đích — iPhone Duo" en="Target-keyword coverage — iPhone Duo" icon={<Globe className="w-4 h-4" />} locale={locale} />
        <div className="space-y-2">
          {keywordRows.map((row) => (
            <div key={row.phrase} className="border border-[#DADCE0] p-2.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#202124]">{row.phrase}</span>
                <span className="font-mono-num text-[10px] tabular-nums text-[#5F6368]">
                  {row.totalOccurrences} {pick({ vi: 'lần xuất hiện', en: 'occurrences' })}
                </span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <Flag ok={row.inHomeTitle} vi="Title trang chủ" en="Home title" locale={locale} />
                <Flag ok={row.inHomeDescription} vi="Mô tả trang chủ" en="Home description" locale={locale} />
                <Flag ok={row.inBlogIndexMeta} vi="Meta /blog" en="Blog index meta" locale={locale} />
                <span className="text-[10px] text-[#444746]">
                  {pick({ vi: 'Bài blog chứa:', en: 'Posts containing:' })}{' '}
                  <strong className="font-mono-num tabular-nums text-[#202124]">
                    {row.blogPostsHit}/{row.blogPostsTotal}
                  </strong>
                  <span className="text-[#5F6368]"> · {pick({ vi: 'trong tiêu đề:', en: 'in titles:' })} {row.titleHits}</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Route health */}
      <section className="bg-white border border-[#DADCE0] p-3 space-y-2.5">
        <SectionTitle vi="Sức khỏe SEO theo route (toàn dự án)" en="Per-route SEO health (whole project)" icon={<FileText className="w-4 h-4" />} locale={locale} />
        <div className="overflow-x-auto flat-scroll">
          <table className="w-full border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-[#DADCE0] bg-[#F8F9FA] text-[9px] uppercase text-[#5F6368]">
                <th className="px-2 py-1.5">{pick({ vi: 'Đường dẫn', en: 'Path' })}</th>
                <th className="px-2 py-1.5 text-right">Title</th>
                <th className="px-2 py-1.5 text-right">{pick({ vi: 'Mô tả', en: 'Desc' })}</th>
                <th className="px-2 py-1.5 text-right">Schema</th>
                <th className="px-2 py-1.5 text-right">{pick({ vi: 'Liên kết vào', en: 'In-deg' })}</th>
                <th className="px-2 py-1.5 text-right">{pick({ vi: 'Chỉ mục', en: 'Index' })}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DADCE0]">
              {routeHealth.map((r) => (
                <tr key={r.path}>
                  <td className="px-2 py-1.5 font-mono-num text-[#4285F4]">{r.path}</td>
                  <td className="px-2 py-1.5 text-right font-mono-num tabular-nums" title={r.title}>{r.titleLen}</td>
                  <td className="px-2 py-1.5 text-right font-mono-num tabular-nums">{r.descLen}</td>
                  <td className="px-2 py-1.5 text-right font-mono-num tabular-nums">{r.schemaCount}</td>
                  <td className="px-2 py-1.5 text-right font-mono-num tabular-nums">{r.indegree}</td>
                  <td className="px-2 py-1.5 text-right">
                    {r.indexable ? (
                      <span className="font-bold text-[#137333]">INDEX</span>
                    ) : (
                      <span className="font-bold text-[#5F6368]">NOINDEX</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Per-blog performance */}
      <section className="bg-white border border-[#DADCE0] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionTitle vi="Hiệu suất từng bài blog" en="Per-blog-post performance" icon={<FileText className="w-4 h-4" />} locale={locale} />
          {blogAnalyses.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const allOpen = blogAnalyses.every((a) => expandedPosts.has(a.postId));
                setExpandedPosts(allOpen ? new Set() : new Set(blogAnalyses.map((a) => a.postId)));
              }}
              className="inline-flex min-h-[32px] items-center justify-center border border-[#DADCE0] bg-white px-2.5 text-[10px] font-bold text-[#202124] hover:bg-[#F8F9FA] cursor-pointer"
              style={{ borderRadius: 0, boxShadow: 'none' }}
            >
              {blogAnalyses.every((a) => expandedPosts.has(a.postId))
                ? pick({ vi: 'Gập tất cả', en: 'Collapse all' })
                : pick({ vi: 'Mở tất cả', en: 'Expand all' })}
            </button>
          )}
        </div>
        {blogAnalyses.length === 0 ? (
          <p className="m-0 text-xs text-[#5F6368]">
            {pick({ vi: 'Chưa có bài nào được đăng. Hãy xuất bản bài đầu tiên trong tab Tech Blog!', en: 'No published posts yet. Publish the first one from the Tech Blog tab!' })}
          </p>
        ) : (
          <div className="space-y-2">
            {blogAnalyses.map((a) => {
              const isOpen = expandedPosts.has(a.postId);
              return (
                <div key={a.postId} className="border border-[#DADCE0] p-2.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#202124] min-w-0 truncate">{a.titleVi}</span>
                    <span className="font-mono-num text-[11px] font-bold tabular-nums text-[#137333]">{a.scorePercent}%</span>
                  </div>
                  <div className="h-[8px] w-full border border-[#DADCE0] bg-[#F8F9FA]">
                    <div className="h-full bg-[#34A853]" style={{ width: `${a.scorePercent}%` }} />
                  </div>
                  <button
                    type="button"
                    onClick={() => togglePost(a.postId)}
                    aria-expanded={isOpen}
                    aria-controls={`seo-post-details-${a.postId}`}
                    className="flex h-[32px] w-full items-center justify-between gap-2 text-left text-[10px] font-bold text-[#137333] hover:bg-[#F8F9FA] cursor-pointer"
                    style={{ borderRadius: 0, boxShadow: 'none' }}
                  >
                    <span>
                      {isOpen
                        ? pick({ vi: 'Gập chi tiết', en: 'Hide details' })
                        : pick({ vi: 'Mở chi tiết', en: 'Show details' })}
                    </span>
                    <span aria-hidden="true" className="font-mono-num text-[12px] shrink-0">{isOpen ? '−' : '+'}</span>
                  </button>
                  {isOpen && (
                    <div id={`seo-post-details-${a.postId}`} className="space-y-1.5">
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-[#444746]">
                        <span className="font-mono-num tabular-nums">/blog/{a.slug}</span>
                        <span>{locale === 'vi' ? `${a.wordsVi} từ VI` : `${a.wordsEn} EN words`}</span>
                        <span>{a.headingCount} {pick({ vi: 'đề mục', en: 'headings' })}</span>
                        <span>{a.internalLinkCount} {pick({ vi: 'CTA nội bộ', en: 'internal CTAs' })}</span>
                        <span>~{a.readMinutesVi} {pick({ vi: 'phút đọc', en: 'min read' })}</span>
                        <span>
                          {pick({ vi: 'Lượt đọc:', en: 'Reads:' })}{' '}
                          <strong className="font-mono-num tabular-nums text-[#202124]">{blogVisits[a.slug] ?? 0}</strong>
                        </span>
                        {!a.hasEnBody && <span className="font-semibold text-[#B06000]">{pick({ vi: 'Chưa có thân bài EN', en: 'EN body missing' })}</span>}
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {a.checks.map((c) => (
                          <Flag key={c.key} ok={c.ok} vi={c.vi} en={c.en} locale={locale} />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Menu visit frequency heatmap ranking */}
      <section className="bg-white border border-[#DADCE0] p-3 space-y-2.5">
        <SectionTitle vi="Bảng xếp hạng lượt thăm menu" en="Menu visit frequency ranking" icon={<Menu className="w-4 h-4" />} locale={locale} />
        <p className="m-0 text-[10px] leading-relaxed text-[#444746]">
          {pick({ vi: `Đo từ điều hướng thật trên thiết bị này: ${totalVisits} lượt thăm${topMenu ? ` — mục được thăm nhiều nhất: ${topMenu.vi} (${topMenu.sharePercent}%).` : '.'}`, en: `Measured from real navigation on this device: ${totalVisits} visits${topMenu ? ` — most-visited: ${topMenu.en} (${topMenu.sharePercent}%).` : '.'}` })}
        </p>
        {menuRanking.length === 0 ? (
          <div className="flex items-center gap-2 text-[11px] text-[#5F6368]">
            <BarChart3 className="w-3.5 h-3.5" />
            {pick({ vi: 'Chưa có lượt thăm nào được ghi — hãy điều hướng vài trang rồi quay lại đây.', en: 'No visits recorded yet — navigate a few pages and come back.' })}
          </div>
        ) : (
          <div className="space-y-1.5">
            {menuRanking.map((row) => (
              <div key={row.tab} className="flex items-center gap-2 text-[11px]">
                <span className="w-[132px] shrink-0 min-w-0">
                  <span className="block truncate font-semibold text-[#202124]">{row.en}</span>
                </span>
                <span className="flex-1 h-[12px] border border-[#DADCE0] bg-[#F8F9FA] min-w-0">
                  <span
                    className="block h-full"
                    style={{
                      width: `${row.sharePercent}%`,
                      backgroundColor: row.sharePercent >= 25 ? '#137333' : row.sharePercent >= 10 ? '#34A853' : '#FBBC05',
                    }}
                  />
                </span>
                <span className="w-[150px] shrink-0 text-right font-mono-num tabular-nums text-[#3C4043]">
                  {row.visits} {pick({ vi: 'lượt', en: 'visits' })} · {row.sharePercent}% · {pick({ vi: 'TB', en: 'Avg' })} {row.avgDwellSeconds}s
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
