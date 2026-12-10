import React, { useEffect, useMemo, useState } from 'react';
import { fetchBrandAnalytics, type AnalyticsWindow, type BrandAnalyticsReport, type DemographicBucketOut } from '../lib/analyticsClient';
import type { SupportedLocale } from '../data/seoContent';

interface BilingualText { vi: string; en: string; }
const COPY: Record<string, BilingualText> = {
  title: { vi: 'Báo cáo Ad Spot & Nhân khẩu học Khách hàng (D1)', en: 'Ad Spot & Audience Demographics Report (D1)' },
  subtitle: { vi: 'Chỉ số người thật đã lọc bot — dữ liệu thật từ D1, không lộ ID/email người dùng.', en: 'Bot-filtered human metrics — real D1 data, no raw user IDs or emails exposed.' },
  impressions: { vi: 'Impression người thật', en: 'Verified Human Impressions' },
  clicks: { vi: 'Click người thật', en: 'Verified Human Clicks' },
  ctr: { vi: 'CTR thật', en: 'Real CTR' },
  reach: { vi: 'Người dùng duy nhất', en: 'Unique Human Reach' },
  filtered: { vi: 'Bot đã lọc bỏ', en: 'Bot Traffic Filtered Out' },
  users: { vi: 'Người dùng trong D1', en: 'Users in D1' },
  locations: { vi: 'Khu vực / Tỉnh thành', en: 'Location / City' },
  countries: { vi: 'Quốc gia', en: 'Countries' },
  ages: { vi: 'Nhóm độ tuổi', en: 'Age Group' },
  genders: { vi: 'Giới tính', en: 'Gender' },
  devices: { vi: 'Thiết bị & Hệ điều hành', en: 'Device & Platform' },
  deviceModels: { vi: 'Thiết bị cụ thể (iPhone / Samsung…)', en: 'Specific Devices (iPhone / Samsung…)' },
  layouts: { vi: 'Bố cục màn hình — iPhone Duo', en: 'Screen Layout — iPhone Duo' },
  uniqueIps: { vi: 'IP duy nhất (đã hash)', en: 'Unique IPs (hashed)' },
  ipNote: { vi: 'IP chỉ lưu dạng hash SHA-256, không lưu địa chỉ thô và không hiển thị IP cụ thể trong báo cáo brand.', en: 'IPs are stored only as SHA-256 hashes — never raw addresses, and no specific IP is shown in brand reports.' },
  topRoutes: { vi: 'Trang hiệu quả (Top Routes)', en: 'Top Performing Routes' },
  peakHours: { vi: 'Khung giờ vàng (GMT+7)', en: 'Peak Hours (GMT+7)' },
  window: { vi: 'Khoảng thời gian', en: 'Date Range' },
  spot: { vi: 'Ad Spot / Campaign', en: 'Ad Spot / Campaign' },
  route: { vi: 'Route', en: 'Route' },
  apply: { vi: 'Áp dụng', en: 'Apply' },
  export: { vi: 'Xuất Báo Cáo Brand (CSV / In PDF)', en: 'Export Brand Report (CSV / Print PDF)' },
  csv: { vi: 'Xuất CSV', en: 'Export CSV' },
  print: { vi: 'In PDF', en: 'Print PDF' },
  loading: { vi: 'Đang tải báo cáo D1…', en: 'Loading D1 report…' },
  empty: { vi: 'Chưa có sự kiện quảng cáo/thống kê người thật nào trong lựa chọn này. Impression & click thật (đã lọc bot) sẽ hiện tại đây.', en: 'No human ad events/analytics in this selection yet. Real bot-filtered impressions & clicks will appear here.' },
  denied: { vi: 'Báo cáo D1 này chỉ dành cho Admin đã đăng nhập. Khách xem bằng link chia sẻ vẫn thấy báo cáo chiến dịch phía trên.', en: 'This D1 report is for signed-in admins only. Share-link viewers still see the campaign report above.' },
  exported: { vi: 'Đã xuất báo cáo CSV (không chứa ID/email cá nhân).', en: 'CSV report exported (no personal IDs/emails).' },
  today: { vi: 'Hôm nay', en: 'Today' },
  d7: { vi: '7 ngày', en: '7D' },
  d30: { vi: '30 ngày', en: '30D' },
  all: { vi: 'Tất cả', en: 'All' },
};

const BucketBar: React.FC<{ bucket: DemographicBucketOut; locale: SupportedLocale }> = ({ bucket, locale }) => (
  <div className="flex items-center gap-2 text-[11px] min-h-[26px]">
    <span className="w-[130px] shrink-0 truncate text-[#3C4043]" title={locale === 'vi' ? bucket.labelVi : bucket.labelEn}>
      {locale === 'vi' ? bucket.labelVi : bucket.labelEn}
    </span>
    <span className="flex-1 h-[10px] border border-[#DADCE0] bg-[#F8F9FA] min-w-0" aria-hidden="true">
      <span className="block h-full bg-[#4285F4]" style={{ width: `${Math.min(100, bucket.pct)}%` }} />
    </span>
    <span className="w-[86px] shrink-0 text-right font-mono-num tabular-nums text-[#202124]">{bucket.count} · {bucket.pct}%</span>
  </div>
);

export const BrandD1Dashboard: React.FC<{ locale?: SupportedLocale; onToast?: (msg: string) => void }> = ({ locale = 'vi', onToast }) => {
  const t = (key: string) => (locale === 'vi' ? COPY[key].vi : COPY[key].en);
  const [win, setWin] = useState<AnalyticsWindow>('30d');
  const [spotInput, setSpotInput] = useState('');
  const [routeInput, setRouteInput] = useState('');
  const [applied, setApplied] = useState<{ spot: string; route: string }>({ spot: '', route: '' });
  const [data, setData] = useState<BrandAnalyticsReport | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'denied'>('loading');

  useEffect(() => {
    let alive = true;
    setState('loading');
    void fetchBrandAnalytics({ window: win, spot: applied.spot, route: applied.route }).then((res) => {
      if (!alive) return;
      if (res) { setData(res); setState('ready'); } else { setData(null); setState('denied'); }
    });
    return () => { alive = false; };
  }, [win, applied]);

  const peakTop = useMemo(() => {
    if (!data) return [];
    return [...data.peakHours].sort((a, b) => b.count - a.count).filter((h) => h.count > 0).slice(0, 5);
  }, [data]);

  const handleCsv = () => {
    if (!data) return;
    const rows: string[][] = [
      ['PinNote Brand Report (D1, bot-filtered)', t('window'), win],
      ['Human impressions', String(data.ads.humanImpressions)],
      ['Human clicks', String(data.ads.humanClicks)],
      ['CTR %', String(data.ads.ctrPct)],
      ['Unique human reach', String(data.ads.uniqueHumanReach)],
      ['Bot events filtered', String(data.ads.botEventsFiltered)],
      ['Users in D1', String(data.demographics.totalUsers)],
      [],
      ['Age group', 'Count', 'Pct'],
      ...data.demographics.ageGroups.map((b) => [locale === 'vi' ? b.labelVi : b.labelEn, String(b.count), `${b.pct}%`]),
      [],
      ['Gender', 'Count', 'Pct'],
      ...data.demographics.genders.map((b) => [locale === 'vi' ? b.labelVi : b.labelEn, String(b.count), `${b.pct}%`]),
      [],
      ['Location', 'Count', 'Pct'],
      ...data.demographics.locations.map((b) => [b.key, String(b.count), `${b.pct}%`]),
      [],
      ['Top route', 'Human views'],
      ...data.topRoutes.map((r) => [r.path, String(r.count)]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pinnote-brand-d1-report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onToast?.(t('exported'));
  };

  const isEmpty = state === 'ready' && data && data.ads.totalEvents === 0 && data.demographics.totalUsers === 0;

  return (
    <section className="bg-white border border-[#202124]" style={{ borderRadius: 0, boxShadow: 'none' }} aria-label={t('title')}>
      <div className="h-[3px] w-full bg-[#4285F4]" />
      <div className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="m-0 text-xs font-bold text-[#202124]">{t('title')}</h2>
            <p className="m-0 mt-0.5 text-[11px] text-[#5F6368]">{t('subtitle')}</p>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wide text-[#5F6368]">{t('export')}</span>
        </div>

        <div className="flex flex-wrap items-end gap-2 text-[11px]">
          <label className="space-y-1">
            <span className="block font-semibold text-[#5F6368]">{t('window')}</span>
            <select
              value={win}
              onChange={(e) => setWin(e.target.value as AnalyticsWindow)}
              className="h-[32px] px-2 border border-[#DADCE0] bg-white text-[#202124] cursor-pointer"
              style={{ borderRadius: 0, boxShadow: 'none' }}
            >
              <option value="today">{t('today')}</option>
              <option value="7d">{t('d7')}</option>
              <option value="30d">{t('d30')}</option>
              <option value="all">{t('all')}</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="block font-semibold text-[#5F6368]">{t('spot')}</span>
            <input value={spotInput} onChange={(e) => setSpotInput(e.target.value)} placeholder="footer_strip_320x50" className="h-[32px] px-2 border border-[#DADCE0] bg-white font-mono-num text-[#202124] w-[170px]" style={{ borderRadius: 0, boxShadow: 'none' }} />
          </label>
          <label className="space-y-1">
            <span className="block font-semibold text-[#5F6368]">{t('route')}</span>
            <input value={routeInput} onChange={(e) => setRouteInput(e.target.value)} placeholder="/focus" className="h-[32px] px-2 border border-[#DADCE0] bg-white font-mono-num text-[#202124] w-[130px]" style={{ borderRadius: 0, boxShadow: 'none' }} />
          </label>
          <button type="button" onClick={() => setApplied({ spot: spotInput, route: routeInput })} className="h-[32px] px-3 bg-[#202124] text-white text-[11px] font-bold cursor-pointer" style={{ borderRadius: 0, boxShadow: 'none' }}>
            {t('apply')}
          </button>
          <span className="flex gap-1.5 ml-auto print:hidden">
            <button type="button" onClick={handleCsv} disabled={!data} className="h-[32px] px-2.5 border border-[#4285F4] text-[#4285F4] bg-white text-[11px] font-semibold cursor-pointer disabled:opacity-40" style={{ borderRadius: 0, boxShadow: 'none' }}>{t('csv')}</button>
            <button type="button" onClick={() => window.print()} className="h-[32px] px-2.5 border border-[#202124] text-[#202124] bg-white text-[11px] font-semibold cursor-pointer" style={{ borderRadius: 0, boxShadow: 'none' }}>{t('print')}</button>
          </span>
        </div>

        <div className="min-h-[120px]">
          {state === 'loading' && <p className="m-0 text-[11px] text-[#5F6368]">{t('loading')}</p>}
          {state === 'denied' && <p className="m-0 text-[11px] leading-relaxed text-[#5F6368] border border-dashed border-[#BDC1C6] px-3 py-3">{t('denied')}</p>}
          {state === 'ready' && data && isEmpty && (
            <p className="m-0 text-[11px] leading-relaxed text-[#5F6368] border border-dashed border-[#BDC1C6] px-3 py-3">{t('empty')}</p>
          )}
          {state === 'ready' && data && !isEmpty && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border border-[#DADCE0] divide-x divide-y sm:divide-y-0 divide-[#DADCE0]">
                {[
                  { label: t('impressions'), value: data.ads.humanImpressions, color: '#137333' },
                  { label: t('clicks'), value: data.ads.humanClicks },
                  { label: t('ctr'), value: `${data.ads.ctrPct}%` },
                  { label: t('reach'), value: data.ads.uniqueHumanReach },
                  { label: t('filtered'), value: data.ads.botEventsFiltered, color: '#B06000' },
                  { label: t('users'), value: data.demographics.totalUsers },
                ].map((k) => (
                  <div key={k.label} className="p-2.5 space-y-0.5 min-h-[52px]">
                    <div className="font-mono-num tabular-nums text-base font-bold leading-tight" style={{ color: k.color ?? '#202124' }}>{k.value}</div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[#5F6368] leading-tight">{k.label}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="border border-[#DADCE0] p-3 space-y-1.5">
                  <h3 className="m-0 text-[11px] font-bold uppercase tracking-wide text-[#202124]">{t('locations')}</h3>
                  {data.demographics.locations.length
                    ? data.demographics.locations.map((b) => <BucketBar key={`loc-${b.key}`} bucket={b} locale={locale} />)
                    : <p className="m-0 text-[11px] text-[#5F6368]">—</p>}
                </div>
                <div className="border border-[#DADCE0] p-3 space-y-1.5">
                  <h3 className="m-0 text-[11px] font-bold uppercase tracking-wide text-[#202124]">{t('countries')}</h3>
                  {data.demographics.countries.length
                    ? data.demographics.countries.map((b) => <BucketBar key={`cty-${b.key}`} bucket={b} locale={locale} />)
                    : <p className="m-0 text-[11px] text-[#5F6368]">—</p>}
                </div>
                <div className="border border-[#DADCE0] p-3 space-y-1.5">
                  <h3 className="m-0 text-[11px] font-bold uppercase tracking-wide text-[#202124]">{t('ages')}</h3>
                  {data.demographics.ageGroups.map((b) => <BucketBar key={`age-${b.key}`} bucket={b} locale={locale} />)}
                </div>
                <div className="border border-[#DADCE0] p-3 space-y-1.5">
                  <h3 className="m-0 text-[11px] font-bold uppercase tracking-wide text-[#202124]">{t('genders')}</h3>
                  {data.demographics.genders.map((b) => <BucketBar key={`gen-${b.key}`} bucket={b} locale={locale} />)}
                </div>
                <div className="border border-[#DADCE0] p-3 space-y-1.5">
                  <h3 className="m-0 text-[11px] font-bold uppercase tracking-wide text-[#202124]">{t('devices')}</h3>
                  {data.demographics.devices.length
                    ? data.demographics.devices.map((b) => <BucketBar key={`dev-${b.key}`} bucket={b} locale={locale} />)
                    : <p className="m-0 text-[11px] text-[#5F6368]">—</p>}
                </div>
                <div className="border border-[#DADCE0] p-3 space-y-1.5">
                  <h3 className="m-0 text-[11px] font-bold uppercase tracking-wide text-[#202124]">{t('deviceModels')}</h3>
                  {data.deviceModels?.length
                    ? data.deviceModels.map((b) => <BucketBar key={`model-${b.key}`} bucket={b} locale={locale} />)
                    : <p className="m-0 text-[11px] text-[#5F6368]">—</p>}
                </div>
                <div className="border border-[#DADCE0] p-3 space-y-1.5">
                  <h3 className="m-0 text-[11px] font-bold uppercase tracking-wide text-[#202124]">{t('layouts')}</h3>
                  {data.layouts?.length
                    ? data.layouts.map((b) => <BucketBar key={`layout-${b.key}`} bucket={b} locale={locale} />)
                    : <p className="m-0 text-[11px] text-[#5F6368]">—</p>}
                  <p className="m-0 pt-1 text-[11px] text-[#5F6368]">
                    {t('uniqueIps')}: <span className="font-mono-num tabular-nums font-bold text-[#202124]">{data.uniqueIps ?? 0}</span>
                  </p>
                  <p className="m-0 text-[10px] leading-relaxed text-[#5F6368]">{t('ipNote')}</p>
                </div>
                <div className="border border-[#DADCE0] p-3 space-y-1.5">
                  <h3 className="m-0 text-[11px] font-bold uppercase tracking-wide text-[#202124]">{t('topRoutes')}</h3>
                  {data.topRoutes.length ? (
                    <ul className="m-0 p-0 list-none space-y-1">
                      {data.topRoutes.map((r) => (
                        <li key={r.path} className="flex justify-between text-[11px] border-b border-[#F1F3F4] pb-1 last:border-0">
                          <span className="font-mono-num tabular-nums font-semibold text-[#202124]">{r.path}</span>
                          <span className="font-mono-num tabular-nums text-[#137333] font-bold">{r.count}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="m-0 text-[11px] text-[#5F6368]">—</p>}
                  <h3 className="m-0 pt-1 text-[11px] font-bold uppercase tracking-wide text-[#202124]">{t('peakHours')}</h3>
                  <p className="m-0 font-mono-num tabular-nums text-[11px] text-[#5F6368]">
                    {peakTop.length ? peakTop.map((h) => `${String(h.hour).padStart(2, '0')}:00 — ${h.count}`).join(' · ') : '—'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
