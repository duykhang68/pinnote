import React, { useEffect, useState } from 'react';
import { fetchTrafficRoutes, type AnalyticsWindow, type TrafficRoutesReport } from '../lib/analyticsClient';
import type { SupportedLocale } from '../data/seoContent';

interface BilingualText { vi: string; en: string; }
const WINDOWS: Array<{ id: AnalyticsWindow; label: BilingualText }> = [
  { id: 'today', label: { vi: 'Hôm nay', en: 'Today' } },
  { id: '7d', label: { vi: '7 ngày', en: '7D' } },
  { id: '30d', label: { vi: '30 ngày', en: '30D' } },
  { id: 'all', label: { vi: 'Tất cả', en: 'All' } },
];

const COPY: Record<string, BilingualText> = {
  title: { vi: 'Thống kê Truy cập & Phân loại Bot', en: 'Traffic & Bot Intelligence' },
  subtitle: { vi: 'Dữ liệu first-party từ D1 — không dùng Google Analytics, không số liệu giả.', en: 'First-party data from D1 — no Google Analytics, no fake numbers.' },
  total: { vi: 'Tổng lượt truy cập', en: 'Total Visits' },
  human: { vi: 'Người thật (Human)', en: 'Verified Humans' },
  googlebot: { vi: 'Googlebot', en: 'Googlebot Crawls' },
  bots: { vi: 'Bot khác', en: 'AI & Other Bots' },
  ratio: { vi: 'Tỉ lệ người thật', en: 'Human Ratio' },
  routes: { vi: 'Route đang hoạt động', en: 'Active Routes' },
  mostVisited: { vi: 'Mục được truy cập nhiều nhất', en: 'Most Visited Menu / Feature' },
  mostCrawled: { vi: 'Mục Googlebot index mạnh nhất', en: 'Most Crawled by Googlebot' },
  route: { vi: 'Route URL', en: 'Route URL' },
  unique: { vi: 'Khách duy nhất', en: 'Unique Visitors' },
  dwell: { vi: 'Dwell TB', en: 'Avg Dwell' },
  referrer: { vi: 'Referrer nổi bật', en: 'Top Referrer' },
  recent: { vi: 'Lượt truy cập gần nhất', en: 'Recent Hits' },
  loading: { vi: 'Đang tải thống kê từ D1…', en: 'Loading analytics from D1…' },
  empty: { vi: 'Chưa có lượt truy cập nào được ghi trong cửa sổ này. Mở các trang trong app — mỗi lượt truy cập thật sẽ hiện tại đây.', en: 'No visits recorded in this window yet. Open pages in the app — every real visit will appear here.' },
  denied: { vi: 'Dashboard này chỉ dành cho Admin đã đăng nhập Google. Hãy đăng nhập tài khoản Admin để xem thống kê thật từ D1.', en: 'This dashboard is for signed-in admins only. Sign in with the admin Google account to view real D1 analytics.' },
  apiRef: { vi: 'Tham chiếu API trực tiếp', en: 'Live API Reference' },
  none: { vi: '—', en: '—' },
};

export const SmartTrafficDashboard: React.FC<{ locale?: SupportedLocale }> = ({ locale = 'vi' }) => {
  const t = (key: string) => (locale === 'vi' ? COPY[key].vi : COPY[key].en);
  const [win, setWin] = useState<AnalyticsWindow>('30d');
  const [data, setData] = useState<TrafficRoutesReport | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'denied'>('loading');

  useEffect(() => {
    let alive = true;
    setState('loading');
    void fetchTrafficRoutes(win).then((res) => {
      if (!alive) return;
      if (res) { setData(res); setState('ready'); } else { setData(null); setState('denied'); }
    });
    return () => { alive = false; };
  }, [win]);

  const total = data?.kpis.totalVisits ?? 0;
  const segPct = (n: number) => (total > 0 ? Math.round((n / total) * 1000) / 10 : 0);
  const kpis = data ? [
    { label: t('total'), value: data.kpis.totalVisits },
    { label: t('human'), value: data.kpis.humanVisitors, color: '#137333' },
    { label: t('googlebot'), value: data.kpis.googlebotCrawls, color: '#4285F4' },
    { label: t('bots'), value: data.kpis.otherBots, color: '#5F6368' },
    { label: t('ratio'), value: `${data.kpis.humanRatioPct}%` },
    { label: t('routes'), value: data.kpis.activeRoutes },
  ] : [];

  return (
    <section className="bg-white border border-[#202124]" style={{ borderRadius: 0, boxShadow: 'none' }} aria-label={t('title')}>
      <div className="h-[3px] w-full bg-[#202124]" />
      <div className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="m-0 text-xs font-bold uppercase tracking-wider text-[#202124]">{t('title')}</h2>
            <p className="m-0 mt-0.5 text-[11px] text-[#5F6368]">{t('subtitle')}</p>
          </div>
          <div className="flex border border-[#DADCE0]" role="group" aria-label={t('title')}>
            {WINDOWS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setWin(w.id)}
                aria-pressed={win === w.id}
                className={`min-h-[32px] px-2.5 text-[11px] font-semibold cursor-pointer border-r border-[#DADCE0] last:border-r-0 ${win === w.id ? 'bg-[#202124] text-white' : 'bg-white text-[#5F6368] hover:bg-[#F8F9FA]'}`}
                style={{ borderRadius: 0, boxShadow: 'none' }}
              >
                {locale === 'vi' ? w.label.vi : w.label.en}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-[148px]">
          {state === 'loading' && <p className="m-0 text-[11px] text-[#5F6368]">{t('loading')}</p>}
          {state === 'denied' && <p className="m-0 text-[11px] leading-relaxed text-[#5F6368]">{t('denied')}</p>}
          {state === 'ready' && data && total === 0 && (
            <p className="m-0 text-[11px] leading-relaxed text-[#5F6368] border border-dashed border-[#BDC1C6] px-3 py-3">{t('empty')}</p>
          )}
          {state === 'ready' && data && total > 0 && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border border-[#DADCE0] divide-x divide-y sm:divide-y-0 divide-[#DADCE0]">
                {kpis.map((k) => (
                  <div key={k.label} className="p-2.5 space-y-0.5 min-h-[52px]">
                    <div className="font-mono-num tabular-nums text-base font-bold leading-tight" style={{ color: k.color ?? '#202124' }}>{k.value}</div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[#5F6368] leading-tight">{k.label}</div>
                  </div>
                ))}
              </div>

              <div>
                <div className="flex h-[14px] w-full border border-[#202124]" aria-hidden="true">
                  <span className="h-full bg-[#34A853]" style={{ width: `${segPct(data.breakdown.human)}%` }} />
                  <span className="h-full bg-[#4285F4]" style={{ width: `${segPct(data.breakdown.googlebot)}%` }} />
                  <span className="h-full bg-[#9AA0A6]" style={{ width: `${segPct(data.breakdown.bots)}%` }} />
                </div>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[10px] font-mono-num tabular-nums text-[#5F6368]">
                  <span><span className="inline-block w-2 h-2 bg-[#34A853] mr-1" />{t('human')}: {data.breakdown.human} ({segPct(data.breakdown.human)}%)</span>
                  <span><span className="inline-block w-2 h-2 bg-[#4285F4] mr-1" />Googlebot: {data.breakdown.googlebot} ({segPct(data.breakdown.googlebot)}%)</span>
                  <span><span className="inline-block w-2 h-2 bg-[#9AA0A6] mr-1" />{t('bots')}: {data.breakdown.bots} ({segPct(data.breakdown.bots)}%)</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="border border-[#DADCE0] px-2.5 py-2">
                  <span className="text-[#5F6368]">{t('mostVisited')}: </span>
                  <span className="font-mono-num tabular-nums font-bold text-[#137333]">{data.mostVisitedRoute ?? t('none')}</span>
                </div>
                <div className="border border-[#DADCE0] px-2.5 py-2">
                  <span className="text-[#5F6368]">{t('mostCrawled')}: </span>
                  <span className="font-mono-num tabular-nums font-bold text-[#4285F4]">{data.mostCrawledRoute ?? t('none')}</span>
                </div>
              </div>

              <div className="overflow-x-auto border border-[#DADCE0]" style={{ borderRadius: 0, boxShadow: 'none' }}>
                <table className="w-full min-w-[720px] border-collapse text-left text-[11px]" style={{ borderRadius: 0, boxShadow: 'none' }}>
                  <thead>
                    <tr className="bg-[#F8F9FA] border-b border-[#DADCE0] text-[#5F6368]">
                      <th className="px-2.5 py-2 font-semibold">{t('route')}</th>
                      <th className="px-2.5 py-2 font-semibold text-right">{t('human')}</th>
                      <th className="px-2.5 py-2 font-semibold text-right">{t('unique')}</th>
                      <th className="px-2.5 py-2 font-semibold text-right">Googlebot</th>
                      <th className="px-2.5 py-2 font-semibold text-right">{t('bots')}</th>
                      <th className="px-2.5 py-2 font-semibold text-right">{t('dwell')}</th>
                      <th className="px-2.5 py-2 font-semibold">{t('referrer')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DADCE0]">
                    {data.routes.map((r) => (
                      <tr key={r.path}>
                        <td className="px-2.5 py-1.5 font-mono-num tabular-nums font-semibold text-[#202124]">{r.path}</td>
                        <td className="px-2.5 py-1.5 font-mono-num tabular-nums text-right text-[#137333] font-bold">{r.humanViews}</td>
                        <td className="px-2.5 py-1.5 font-mono-num tabular-nums text-right text-[#202124]">{r.uniqueVisitors}</td>
                        <td className="px-2.5 py-1.5 font-mono-num tabular-nums text-right text-[#4285F4]">{r.googlebotHits}</td>
                        <td className="px-2.5 py-1.5 font-mono-num tabular-nums text-right text-[#5F6368]">{r.botHits}</td>
                        <td className="px-2.5 py-1.5 font-mono-num tabular-nums text-right text-[#202124]">{r.avgDwellMs ? `${Math.round(r.avgDwellMs / 100) / 10}s` : t('none')}</td>
                        <td className="px-2.5 py-1.5 text-[#5F6368] max-w-[180px] truncate" title={r.topReferrer}>{r.topReferrer || t('none')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {data.recentHits.length > 0 && (
                <div>
                  <h3 className="m-0 mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[#202124]">{t('recent')}</h3>
                  <ul className="m-0 space-y-1 p-0 list-none">
                    {data.recentHits.slice(0, 8).map((h, i) => (
                      <li key={`${h.createdAt}-${i}`} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] border border-[#DADCE0] px-2 py-1.5">
                        <span className="font-mono-num tabular-nums text-[#5F6368]">{h.createdAt.slice(5, 19).replace('T', ' ')}</span>
                        <span className="font-mono-num tabular-nums font-semibold text-[#202124]">{h.path}</span>
                        <span
                          className="px-1.5 py-0.5 font-mono-num text-[9px] font-bold"
                          style={{
                            backgroundColor: h.trafficType === 'human' ? '#E6F4EA' : h.trafficType === 'googlebot' ? '#E8F0FE' : '#F1F3F4',
                            color: h.trafficType === 'human' ? '#137333' : h.trafficType === 'googlebot' ? '#4285F4' : '#5F6368',
                          }}
                        >
                          {h.trafficType === 'human' ? t('human') : h.botName || h.trafficType}
                        </span>
                        <span className="text-[#5F6368]">{[h.city, h.country, h.deviceType].filter(Boolean).join(' · ')}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="border border-[#202124] bg-[#F8F9FA] px-3 py-2.5">
          <h3 className="m-0 mb-1 text-[11px] font-bold uppercase tracking-wide text-[#202124]">{t('apiRef')}</h3>
          <pre className="m-0 font-mono-num tabular-nums text-[10px] leading-relaxed text-[#3C4043] overflow-x-auto" style={{ borderRadius: 0, boxShadow: 'none' }}>
{`POST /api/track            { path, fullUrl, referrer, utm*, language, webdriver, sub? }
GET  /api/analytics/routes?window=today|7d|30d|all   (Admin)
GET  /api/analytics/brand?window=30d&spot=&route=    (Admin)`}
          </pre>
        </div>
      </div>
    </section>
  );
};
