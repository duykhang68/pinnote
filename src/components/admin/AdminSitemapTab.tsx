import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getUiTranslation } from '../../lib/uiTranslations';
import { Copy, Network, RefreshCw, Search } from 'lucide-react';
import {
  FALLBACK_SITEMAP_ENTRIES,
  buildSitemapTreeText,
  groupSitemapEntries,
  mergeInternalSupplements,
  parseSitemapXml,
  type SitemapEntry,
  type SitemapGroupId,
} from '../../lib/sitemapTree';

interface AdminSitemapTabProps {
  onToast: (msg: string) => void;
  locale?: 'vi' | 'en';
}

type BadgeLevel = 0 | 1 | 2 | 3;

/** Char width budget at 11px JetBrains Mono (~6.6px/char) with side padding. */
function badgeLevelForWidth(width: number): BadgeLevel {
  if (width >= 720) return 3;
  if (width >= 480) return 2;
  if (width >= 340) return 1;
  return 0;
}

function truncateMiddle(path: string, budget: number): string {
  if (path.length <= budget) return path;
  if (budget <= 8) return `${path.slice(0, Math.max(1, budget - 1))}…`;
  const head = Math.ceil(budget * 0.6);
  const tail = budget - head - 1;
  return `${path.slice(0, head)}…${tail > 0 ? path.slice(-tail) : ''}`;
}

/**
 * Admin → Sitemap: live ASCII tree of the deployed sitemap.xml.
 * Elastic by container width (ResizeObserver): badge columns drop out
 * progressively on narrow screens and over-long paths truncate in the
 * middle, so box-drawing alignment never wraps (CLS = 0, fixed row height).
 */
export const AdminSitemapTab: React.FC<AdminSitemapTabProps> = ({ onToast, locale = 'vi' }) => {
  const pick = (text: { vi: string; en: string }) => getUiTranslation(text.en) ?? text.vi;
  const [entries, setEntries] = useState<SitemapEntry[]>([]);
  const [source, setSource] = useState<'live' | 'fallback'>('fallback');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<ReadonlySet<SitemapGroupId>>(new Set());
  const [containerWidth, setContainerWidth] = useState(800);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadSitemap = async () => {
    setLoading(true);
    try {
      const base = import.meta.env.BASE_URL || '/';
      const url = `${base.endsWith('/') ? base : `${base}/`}sitemap.xml`;
      const resp = await fetch(url, { credentials: 'omit' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const text = await resp.text();
      const parsed = parseSitemapXml(text);
      if (parsed.length === 0) throw new Error('Empty sitemap');
      setEntries(mergeInternalSupplements(parsed));
      setSource('live');
    } catch {
      setEntries(mergeInternalSupplements([...FALLBACK_SITEMAP_ENTRIES]));
      setSource('fallback');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSitemap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((records) => {
      const width = records[0]?.contentRect.width;
      if (width && width > 0) setContainerWidth(Math.round(width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? entries.filter((e) => e.path.toLowerCase().includes(q)) : entries;
  }, [entries, query]);

  const groups = useMemo(() => groupSitemapEntries(filteredEntries), [filteredEntries]);
  const badgeLevel = badgeLevelForWidth(containerWidth);
  const searching = query.trim().length > 0;

  const latestUpdate = useMemo(() => {
    const dates = entries.map((e) => e.lastmod).filter(Boolean) as string[];
    return dates.length > 0 ? [...dates].sort().at(-1) : undefined;
  }, [entries]);

  const toggleGroup = (id: SitemapGroupId) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyAscii = async () => {
    const text = buildSitemapTreeText(groupSitemapEntries(mergeInternalSupplements(entries)), {
      vi: 'Sơ đồ trang PinNote',
      en: 'PinNote site map',
      count: entries.length,
      source: source === 'live' ? pick({ vi: 'sitemap.xml (trực tiếp)', en: 'sitemap.xml (live)' }) : pick({ vi: 'manifest dự phòng', en: 'static fallback manifest' }),
    }, locale);
    try {
      await navigator.clipboard.writeText(text);
      onToast(pick({ vi: `Đã sao chép cây ASCII (${entries.length} đường dẫn)`, en: `ASCII tree copied (${entries.length} routes)` }));
    } catch {
      onToast(pick({ vi: 'Không sao chép được — trình duyệt chặn clipboard.', en: 'Clipboard blocked by the browser.' }));
    }
  };

  const renderBadges = (entry: SitemapEntry) => {
    const badges: React.ReactNode[] = [];
    const chip = (key: string, text: string, className: string) => (
      <span key={key} className={`ml-1.5 inline-block border px-1 py-px align-middle text-[8.5px] font-bold leading-none ${className}`}>
        {text}
      </span>
    );
    if (entry.priority && badgeLevel >= 1) {
      badges.push(chip('p', `P${entry.priority}`, 'border-[#FBBC05] bg-[#FEF7E0] text-[#B06000]'));
    }
    if (entry.changefreq && badgeLevel >= 2) {
      badges.push(chip('f', entry.changefreq, 'border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368]'));
    }
    if (entry.lastmod && badgeLevel >= 3) {
      badges.push(chip('d', entry.lastmod, 'border-[#DADCE0] bg-white text-[#5F6368]'));
    }
    if (entry.internal) {
      badges.push(chip('i', pick({ vi: 'NỘI BỘ', en: 'INTERNAL' }), 'border-[#EA4335] bg-[#FCE8E6] text-[#C5221F]'));
    }
    return badges;
  };

  const charBudget = Math.max(28, Math.floor((containerWidth - 28) / 6.6));

  return (
    <div className="space-y-3">
      {/* Header + stats + actions */}
      <div className="bg-white border border-[#DADCE0] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="m-0 text-xs font-bold text-[#202124] flex items-center gap-1.5">
              <Network className="w-3.5 h-3.5 text-[#137333]" />
              {pick({ vi: 'Sơ đồ trang trực tiếp', en: 'Live sitemap' })}
            </h3>
            <p className="m-0 text-[10px] text-[#5F6368]">
              {pick({ vi: 'Đọc trực tiếp từ `sitemap.xml` đang triển khai; mất mạng sẽ dùng manifest dự phòng trong code.', en: 'Read live from the deployed `sitemap.xml`; offline it falls back to the in-code route manifest.' })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadSitemap()}
              className="min-h-[44px] px-3 bg-white border border-[#DADCE0] text-[#202124] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {pick({ vi: 'Tải lại', en: 'Reload' })}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyAscii()}
              className="min-h-[44px] px-3 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {pick({ vi: 'Sao chép cây ASCII', en: 'Copy ASCII Sitemap' })}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-[#5F6368]">
          <span>
            {pick({ vi: 'Tổng đường dẫn:', en: 'Routes:' })}{' '}
            <strong className="font-mono-num tabular-nums text-[#202124]">{entries.length}</strong>
          </span>
          <span>
            {pick({ vi: 'Nhóm:', en: 'Groups:' })} <strong className="font-mono-num tabular-nums text-[#202124]">{groups.length}</strong>
          </span>
          {latestUpdate && (
            <span>
              {pick({ vi: 'Mới nhất:', en: 'Latest:' })} <strong className="font-mono-num tabular-nums text-[#202124]">{latestUpdate}</strong>
            </span>
          )}
          <span
            className={`px-1.5 py-0.5 border text-[9px] font-bold ${source === 'live' ? 'border-[#137333] bg-[#E6F4EA] text-[#137333]' : 'border-[#FBBC05] bg-[#FEF7E0] text-[#B06000]'}`}
          >
            {source === 'live' ? pick({ vi: 'NGUỒN: SITEMAP.XML TRỰC TIẾP', en: 'SOURCE: LIVE SITEMAP.XML' }) : pick({ vi: 'NGUỒN: MANIFEST DỰ PHÒNG', en: 'SOURCE: STATIC FALLBACK' })}
          </span>
        </div>

        <div className="flex items-center gap-2 border border-[#DADCE0] px-2.5 min-h-[44px] bg-[#F8F9FA]">
          <Search className="w-3.5 h-3.5 text-[#5F6368] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={pick({ vi: 'Tìm đường dẫn… (ví dụ blog, user-guide)', en: 'Filter routes (e.g. blog, user-guide)' })}
            aria-label={pick({ vi: 'Tìm đường dẫn', en: 'Filter routes' })}
            className="flex-1 min-w-0 bg-transparent text-xs focus:outline-none"
          />
          {searching && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="min-h-[32px] px-2 text-[10px] font-bold text-[#5F6368] cursor-pointer shrink-0"
            >
              {pick({ vi: 'Xóa', en: 'Clear' })}
            </button>
          )}
        </div>
      </div>

      {/* ASCII tree (elastic; fixed row height, no wrapping) */}
      <div ref={containerRef} className="bg-[#202124] border border-[#202124] p-3 overflow-x-auto flat-scroll">
        <div className="font-mono-num text-[11px] leading-[1.6] text-[#E8EAED] whitespace-pre min-w-0" aria-label={pick({ vi: 'Cây sơ đồ trang ASCII', en: 'ASCII sitemap tree' })}>
          <div>
            <span className="text-[#34A853]">┌──</span> <span className="font-bold text-white">pinnote.shday.app</span>
            <span className="text-[#9AA0A6]"> — {entries.length} {pick({ vi: 'đường dẫn', en: 'routes' })}</span>
          </div>
          {loading && <div className="text-[#9AA0A6]">{pick({ vi: 'Đang tải sitemap.xml…', en: 'Loading sitemap.xml…' })}</div>}
          {!loading &&
            groups.map((group, gi) => {
              const groupLast = gi === groups.length - 1;
              const isCollapsed = !searching && collapsed.has(group.def.id);
              const continuation = groupLast ? '    ' : '│   ';
              return (
                <div key={group.def.id}>
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.def.id)}
                    aria-expanded={!isCollapsed}
                    aria-label={pick({ vi: `${isCollapsed ? 'Mở rộng' : 'Thu gọn'} nhóm ${group.def.labelVi}`, en: `${isCollapsed ? 'Expand' : 'Collapse'} ${group.def.labelEn} branch` })}
                    className="block w-full text-left cursor-pointer"
                  >
                    <span className="text-[#34A853]">{groupLast ? '└──' : '├──'}</span>{' '}
                    <span className="text-white">{isCollapsed ? '[+]' : '[−]'}</span>{' '}
                    <span className="font-bold text-white">{locale === 'vi' ? group.def.labelVi : group.def.labelEn}</span>
                    <span className="text-[#9AA0A6]"> ({group.entries.length})</span>
                  </button>
                  {!isCollapsed &&
                    group.entries.map((entry, ei) => {
                      const leafLast = ei === group.entries.length - 1;
                      const prefix = `${continuation}${leafLast ? '└──' : '├──'} `;
                      const pathBudget = Math.max(10, charBudget - prefix.length);
                      const displayPath = truncateMiddle(entry.path, pathBudget);
                      const href = entry.internal ? entry.path : entry.loc;
                      return (
                        <div key={entry.path} className="whitespace-pre">
                          <span className="text-[#34A853]">{continuation}</span>
                          <span className="text-[#34A853]">{leafLast ? '└──' : '├──'}</span>{' '}
                          <a
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            title={pick({ vi: `${entry.loc} · Mở trong tab mới`, en: `${entry.loc} · Open in new tab` })}
                            className="text-[#7DB4FF] hover:text-white hover:underline"
                          >
                            {displayPath}
                          </a>
                          {renderBadges(entry)}
                        </div>
                      );
                    })}
                </div>
              );
            })}
          {!loading && groups.length === 0 && (
            <div className="text-[#9AA0A6]">{pick({ vi: 'Không có đường dẫn nào khớp bộ lọc.', en: 'No routes match your filter.' })}</div>
          )}
        </div>
      </div>

      <p className="m-0 text-[10px] leading-relaxed text-[#444746]">
        {pick({ vi: 'Cây tự co giãn theo bề rộng màn hình: màn hẹp sẽ ẩn bớt cột ngày/thay đổi và rút gọn đường dẫn dài ở giữa — bấm vào đường dẫn để mở trang thật. Các đường dẫn Nội bộ (đỏ) không nằm trong sitemap công khai.', en: 'The tree elastically adapts to container width: narrow screens drop date/frequency badges and middle-truncate long paths — click a route to open it. Red INTERNAL routes never appear in the public sitemap.' })}
      </p>
    </div>
  );
};
