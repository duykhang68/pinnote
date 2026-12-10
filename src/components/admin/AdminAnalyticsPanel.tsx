import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Globe,
  Search,
  TrendingUp,
} from 'lucide-react';
import type { AdminStoreState, AnalyticsConfig } from '../../types/admin';
import { computeSmartInsights } from '../../lib/adminStore';
import {
  aggregateDemographics,
  buildDemographicRecords,
  loadMyDemographicsRecord,
  type DemographicBucket,
} from '../../lib/demographics';

const BucketBar: React.FC<{ bucket: DemographicBucket }> = ({ bucket }) => (
  <div className="flex items-center gap-2 text-[11px]">
    <span className="w-[118px] shrink-0 truncate text-[#3C4043]">
      {bucket.vi}
      <span className="block text-[8.5px] text-[#8A9199]">{bucket.en}</span>
    </span>
    <span className="flex-1 h-[10px] border border-[#DADCE0] bg-[#F8F9FA] min-w-0">
      <span className="block h-full bg-[#34A853]" style={{ width: `${Math.min(100, bucket.pct)}%` }} />
    </span>
    <span className="w-[86px] shrink-0 text-right font-mono-num tabular-nums text-[#202124]">
      {bucket.count} · {bucket.pct}%
    </span>
  </div>
);
import {
  extractGscToken,
  isValidGa4Id,
  isValidGscToken,
  isValidPropertyUrl,
  normalizeGa4Id,
} from '../../lib/analyticsInjector';

interface AdminAnalyticsPanelProps {
  adminState: AdminStoreState;
  onSaveAnalyticsConfig: (config: AnalyticsConfig) => void;
  onToast: (msg: string) => void;
}

export const AdminAnalyticsPanel: React.FC<AdminAnalyticsPanelProps> = ({
  adminState,
  onSaveAnalyticsConfig,
  onToast,
}) => {
  const insights = computeSmartInsights(adminState);
  const demographicSummary = aggregateDemographics(
    buildDemographicRecords(adminState.users, loadMyDemographicsRecord())
  );
  const [ga4Input, setGa4Input] = useState(adminState.analyticsConfig.ga4MeasurementId);
  const [gscTokenInput, setGscTokenInput] = useState(
    adminState.analyticsConfig.gscVerificationToken
  );
  const [gscPropertyInput, setGscPropertyInput] = useState(
    adminState.analyticsConfig.gscPropertyUrl
  );

  const maxRev = Math.max(...insights.monthlySeries.map((m) => m.revenue), 1);
  const sparkPoints = insights.monthlySeries
    .map((m, idx) => {
      const x = (idx / Math.max(insights.monthlySeries.length - 1, 1)) * 240;
      const y = 42 - (m.revenue / maxRev) * 34;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedGa4 = normalizeGa4Id(ga4Input);
    const cleanedGscToken = extractGscToken(gscTokenInput);
    const trimmedProperty = gscPropertyInput.trim();

    if (!isValidGa4Id(normalizedGa4)) {
      onToast('Invalid GA4 ID. Expected format: G-XXXXXXXXXX (or leave empty).');
      return;
    }
    if (!isValidGscToken(cleanedGscToken)) {
      onToast('Invalid GSC verification token. Paste the meta tag or alphanumeric token.');
      return;
    }
    if (!isValidPropertyUrl(trimmedProperty)) {
      onToast('Invalid GSC Property URL. Use https://... or sc-domain:...');
      return;
    }

    onSaveAnalyticsConfig({
      ga4MeasurementId: normalizedGa4,
      gscVerificationToken: cleanedGscToken,
      gscPropertyUrl: trimmedProperty,
      lastSavedAt: new Date().toISOString(),
    });
    setGa4Input(normalizedGa4);
    setGscTokenInput(cleanedGscToken);
  };

  const ga4Connected = Boolean(adminState.analyticsConfig.ga4MeasurementId);
  const gscConnected = Boolean(adminState.analyticsConfig.gscVerificationToken);

  return (
    <div className="space-y-4">
      {/* 1. Live Financial KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {[
          {
            label: 'Gross Revenue',
            value: `$${insights.grossRevenue.toFixed(2)}`,
            sub: `+$${insights.pendingRevenue.toFixed(0)} pending`,
            accent: '#4285F4',
          },
          {
            label: 'Net Cashflow',
            value: `$${insights.netCashflow.toFixed(2)}`,
            sub: 'After ~3.4% fees',
            accent: '#34A853',
          },
          {
            label: 'Monthly Recurring (MRR)',
            value: `$${insights.mrr.toFixed(2)}`,
            sub: 'Active Pro subs',
            accent: '#4285F4',
          },
          {
            label: 'Lifetime Revenue',
            value: `$${insights.lifetimeRevenue.toFixed(2)}`,
            sub: 'One-time unlocks',
            accent: '#FBBC05',
          },
          {
            label: 'Free → Paid Conv.',
            value: `${insights.conversionRatePct.toFixed(1)}%`,
            sub: insights.hasSalesData ? `Top: ${insights.highestConvertingTier}` : 'Chưa có đơn · No orders yet',
            accent: '#34A853',
          },
          {
            label: 'Avg Retention / User',
            value: `${insights.avgRetentionHours.toFixed(1)}h`,
            sub: insights.hasUserData ? `${insights.retentionMultiplier}x upgrade lift` : 'Chưa đủ dữ liệu · No data',
            accent: '#202124',
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white border border-[#DADCE0] p-3 space-y-1"
            style={{ borderTopWidth: '3px', borderTopColor: kpi.accent }}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5F6368]">
              {kpi.label}
            </div>
            <div className="font-mono-num text-lg font-bold text-[#202124] leading-tight">
              {kpi.value}
            </div>
            <div className="font-mono-num text-[10px] text-[#5F6368]">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* 2. Mathematical Smart Insights + Flat Bar / Sparkline Charts */}
      <div className="bg-white border border-[#DADCE0] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DADCE0]">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
            <TrendingUp className="w-4 h-4 text-[#34A853]" />
            <span>Mathematical Smart Insights Engine</span>
          </div>
          <span className="px-1.5 py-0.5 bg-[#34A853] text-white font-mono-num text-[10px] font-bold">
            {insights.hasSalesData ? `+${insights.momGrowthPct}% MoM` : 'NO DATA'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* Flat Bar Chart: 6-Month Cashflow Trajectory */}
          <div className="border border-[#DADCE0] bg-[#F8F9FA] p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-[#202124] inline-flex items-center gap-1">
                <BarChart3 className="w-3.5 h-3.5 text-[#4285F4]" />
                6-Month Revenue (USD)
              </span>
              <span className="font-mono-num text-[10px] text-[#5F6368]">LIVE</span>
            </div>
            {insights.hasSalesData ? (
              <div className="grid grid-cols-6 gap-1.5 items-end h-[88px] pt-2">
                {insights.monthlySeries.map((bar, idx) => {
                  const heightPct = Math.max(Math.round((bar.revenue / maxRev) * 100), 12);
                  const isCurrent = idx === insights.monthlySeries.length - 1;
                  return (
                    <div key={bar.month} className="flex flex-col items-center gap-1 h-full justify-end">
                      <span className="font-mono-num text-[9px] text-[#5F6368]">
                        ${bar.revenue}
                      </span>
                      <div
                        className="w-full"
                        style={{
                          height: `${heightPct}%`,
                          backgroundColor: isCurrent ? '#4285F4' : '#202124',
                        }}
                      />
                      <span className="font-mono-num text-[10px] font-semibold text-[#202124]">
                        {bar.month}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="h-[88px] flex items-center justify-center border border-dashed border-[#DADCE0] text-[11px] text-[#5F6368]">
                Chưa có doanh thu thật · No real revenue yet
              </div>
            )}
          </div>

          {/* Sparkline + Projected 30-Day Runway */}
          <div className="border border-[#DADCE0] bg-[#F8F9FA] p-3 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-[#202124]">30-Day Cashflow Projection</span>
              <span className="font-mono-num text-xs font-bold text-[#34A853]">
                ${insights.projected30dRunway.toFixed(2)}
              </span>
            </div>
            <svg
              viewBox="0 0 240 48"
              className="w-full h-[48px] bg-white border border-[#DADCE0]"
              aria-label="Revenue trend sparkline"
            >
              <polyline
                fill="none"
                stroke="#34A853"
                strokeWidth="2.5"
                points={sparkPoints}
              />
            </svg>
            <div className="text-[11px] text-[#5F6368] leading-snug">
              Computed from active MRR (<span className="font-mono-num text-[#202124]">${insights.mrr}</span>) +
              weighted pending pipeline (<span className="font-mono-num text-[#202124]">${insights.pendingRevenue}</span>).
            </div>
          </div>
        </div>

        {/* Data-Driven Insight Cards */}
        {(insights.hasSalesData || insights.hasUserData) ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="p-2.5 bg-white border border-[#DADCE0] border-l-[3px] border-l-[#34A853] space-y-1">
            <div className="font-mono-num text-[10px] font-bold text-[#34A853]">
              RETENTION CORRELATION
            </div>
            <p className="text-xs text-[#202124] leading-snug">
              Users reaching <strong className="font-mono-num">2.0+ hours</strong> convert{' '}
              <strong className="font-mono-num">{insights.retentionMultiplier}x</strong> higher than
              sub-2h accounts.
            </p>
          </div>
          <div className="p-2.5 bg-white border border-[#DADCE0] border-l-[3px] border-l-[#4285F4] space-y-1">
            <div className="font-mono-num text-[10px] font-bold text-[#4285F4]">
              HIGHEST-CONVERTING TIER
            </div>
            <p className="text-xs text-[#202124] leading-snug">
              <strong>{insights.highestConvertingTier}</strong> leads paid upgrades; consider pinning
              it as the default badge on Pro Upgrade.
            </p>
          </div>
          <div className="p-2.5 bg-white border border-[#DADCE0] border-l-[3px] border-l-[#FBBC05] space-y-1">
            <div className="font-mono-num text-[10px] font-bold text-[#202124]">
              MOM GROWTH &amp; PIPELINE
            </div>
            <p className="text-xs text-[#202124] leading-snug">
              <strong className="font-mono-num">+{insights.momGrowthPct}%</strong> MoM with{' '}
              <strong className="font-mono-num">${insights.pendingRevenue}</strong> awaiting review in
              Payments.
            </p>
          </div>
        </div>
        ) : (
          <div className="p-3 bg-[#F8F9FA] border border-dashed border-[#DADCE0] text-[11px] text-[#5F6368]">
            Chưa có người dùng hoặc đơn hàng thật — các chỉ số sẽ tự xuất hiện khi có dữ liệu.
            <span className="block text-[10px]">No real users or orders yet — metrics appear automatically once data arrives.</span>
          </div>
        )}
      </div>

      {/* 3. GA4 & Google Search Console Integration Panel (Optional — ready when user connects) */}
      <form
        onSubmit={handleSaveConfig}
        className="bg-white border border-[#DADCE0] p-3.5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DADCE0]">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
            <Globe className="w-4 h-4 text-[#4285F4]" />
            <span>GA4 &amp; Google Search Console Integration</span>
          </div>
          <div className="flex items-center gap-1.5 font-mono-num text-[10px]">
            <span
              className="px-1.5 py-0.5 font-bold"
              style={{
                backgroundColor: ga4Connected ? '#34A853' : '#F8F9FA',
                color: ga4Connected ? '#FFFFFF' : '#5F6368',
                border: '1px solid #DADCE0',
              }}
            >
              GA4: {ga4Connected ? 'INJECTED' : 'STANDBY'}
            </span>
            <span
              className="px-1.5 py-0.5 font-bold"
              style={{
                backgroundColor: gscConnected ? '#34A853' : '#F8F9FA',
                color: gscConnected ? '#FFFFFF' : '#5F6368',
                border: '1px solid #DADCE0',
              }}
            >
              GSC: {gscConnected ? 'META ACTIVE' : 'STANDBY'}
            </span>
          </div>
        </div>

        <p className="text-[11px] text-[#5F6368]">
          Optional 3rd-party hook: leave blank to stay 100% offline, or enter your IDs later to
          safely inject <code className="font-mono-num text-[#202124]">gtag.js</code> and{' '}
          <code className="font-mono-num text-[#202124]">google-site-verification</code> into{' '}
          <code className="font-mono-num text-[#202124]">&lt;head&gt;</code>.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-[#202124]">
              GA4 Measurement ID
            </span>
            <input
              type="text"
              value={ga4Input}
              onChange={(e) => setGa4Input(e.target.value)}
              placeholder="G-XXXXXXXXXX (optional)"
              className="w-full min-h-[38px] px-2.5 font-mono-num text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-[#202124]">
              GSC Property URL
            </span>
            <input
              type="text"
              value={gscPropertyInput}
              onChange={(e) => setGscPropertyInput(e.target.value)}
              placeholder="https://pinnote.app or sc-domain:pinnote.app"
              className="w-full min-h-[38px] px-2.5 font-mono-num text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
            />
          </label>
        </div>

        <label className="space-y-1 block">
          <span className="text-[11px] font-bold text-[#202124]">
            GSC Verification Meta Tag or Content Token
          </span>
          <input
            type="text"
            value={gscTokenInput}
            onChange={(e) => setGscTokenInput(e.target.value)}
            placeholder='Paste token or <meta name="google-site-verification" content="..." />'
            className="w-full min-h-[38px] px-2.5 font-mono-num text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono-num text-[10px] text-[#5F6368]">
            {adminState.analyticsConfig.lastSavedAt
              ? `Last saved: ${new Date(adminState.analyticsConfig.lastSavedAt).toLocaleString()}`
              : 'Not connected yet — ready whenever you decide'}
          </span>
          <button
            type="submit"
            className="min-h-[38px] px-3.5 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Save &amp; Sync &lt;head&gt; Tags</span>
          </button>
        </div>
      </form>

      {/* 4. Organic Search & Traffic Telemetry */}
      <div className="bg-white border border-[#DADCE0] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DADCE0]">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
            <Search className="w-4 h-4 text-[#4285F4]" />
            <span>Organic Search &amp; Traffic Telemetry</span>
          </div>
          <span className="inline-flex items-center gap-1 font-mono-num text-[10px] font-bold text-[#34A853]">
            <Activity className="w-3 h-3" />
            <span>{adminState.activeUsersNow} ACTIVE NOW</span>
          </span>
        </div>

        <div className="grid grid-cols-3 border border-[#DADCE0] divide-x divide-[#DADCE0] bg-[#F8F9FA] text-center">
          <div className="p-2.5">
            <div className="font-mono-num text-base font-bold text-[#34A853]">
              {adminState.activeUsersNow}
            </div>
            <div className="text-[10px] font-semibold text-[#5F6368]">ACTIVE USERS</div>
          </div>
          <div className="p-2.5">
            <div className="font-mono-num text-base font-bold text-[#202124]">
              {adminState.pageviews24h.toLocaleString()}
            </div>
            <div className="text-[10px] font-semibold text-[#5F6368]">PAGEVIEWS (24H)</div>
          </div>
          <div className="p-2.5">
            <div className="font-mono-num text-base font-bold text-[#4285F4]">
              {adminState.pwaInstallCount}
            </div>
            <div className="text-[10px] font-semibold text-[#5F6368]">PWA INSTALLS</div>
          </div>
        </div>

        <div className="border border-[#DADCE0] divide-y divide-[#DADCE0]">
          <div className="grid grid-cols-12 px-2.5 py-1.5 bg-[#F8F9FA] text-[10px] font-bold uppercase text-[#5F6368]">
            <span className="col-span-6">Top Organic Query (Telex-Safe)</span>
            <span className="col-span-2 text-right">Impr.</span>
            <span className="col-span-2 text-right">Clicks</span>
            <span className="col-span-2 text-right">CTR</span>
          </div>
          {adminState.searchQueries.length === 0 ? (
            <div className="px-2.5 py-3 text-[11px] text-[#5F6368]">
              Chưa có dữ liệu truy vấn thật — kết nối Google Search Console để xem.
              <span className="block text-[10px]">No real query data yet — connect Google Search Console to populate.</span>
            </div>
          ) : adminState.searchQueries.map((q) => (
            <div
              key={q.query}
              className="grid grid-cols-12 px-2.5 py-2 text-xs items-center bg-white"
            >
              <div className="col-span-6 min-w-0 pr-1">
                <div className="font-semibold text-[#202124] truncate">{q.query}</div>
                <div className="font-mono-num text-[10px] text-[#5F6368]">
                  Pos #{q.position.toFixed(1)} · {q.telexSafe ? 'Telex-Safe' : 'Standard'}
                </div>
              </div>
              <span className="col-span-2 text-right font-mono-num text-[11px] text-[#5F6368]">
                {q.impressions.toLocaleString()}
              </span>
              <span className="col-span-2 text-right font-mono-num text-[11px] font-semibold text-[#202124]">
                {q.clicks.toLocaleString()}
              </span>
              <span className="col-span-2 text-right font-mono-num text-[11px] font-bold text-[#34A853]">
                {q.ctr.toFixed(1)}%
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Demographic analytics — deduplicated by Google sub */}
      <div className="border border-[#202124] bg-white">
        <div className="px-3 py-2.5 border-b border-[#DADCE0] flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-[#202124]">
            Thống kê nhân khẩu học theo Google `sub`
            <span className="block text-[9px] font-medium text-[#5F6368]">Demographic analytics grouped by Google sub (deduplicated)</span>
          </div>
          <span className="font-mono-num text-[10px] tabular-nums text-[#137333] font-bold">
            {demographicSummary.totalUsers} người dùng · users
          </span>
        </div>
        <div className="p-3 space-y-3">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-[#5F6368]">
            <span>
              Độ phủ tên · Name coverage:{' '}
              <strong className="font-mono-num tabular-nums text-[#202124]">
                {demographicSummary.totalUsers > 0
                  ? Math.round((demographicSummary.namedUsers / demographicSummary.totalUsers) * 100)
                  : 0}%
              </strong>
            </span>
            <span>
              Tuổi · Age:{' '}
              <strong className="font-mono-num tabular-nums text-[#202124]">{demographicSummary.coverage.age}%</strong>
            </span>
            <span>
              Giới tính · Gender:{' '}
              <strong className="font-mono-num tabular-nums text-[#202124]">{demographicSummary.coverage.gender}%</strong>
            </span>
            <span>
              Nơi ở · Location:{' '}
              <strong className="font-mono-num tabular-nums text-[#202124]">{demographicSummary.coverage.location}%</strong>
            </span>
          </div>
          <p className="m-0 text-[10px] leading-relaxed text-[#5F6368]">
            Google đăng nhập chỉ cung cấp tên/email/`sub` — tuổi, giới tính và nơi ở là dữ liệu tự nguyện do người dùng khai báo; thiếu sẽ hiện “Chưa cập nhật · Unspecified”, không suy đoán.
            <span className="block text-[9px] text-[#444746]">Google sign-in provides only name/email/`sub` — age, gender and location come from voluntary self-declaration; missing values show as “Unspecified”, never guessed.</span>
          </p>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-[#5F6368]">Nhóm tuổi · Age groups</div>
              {demographicSummary.ageBreakdown.map((b) => (
                <BucketBar key={`age-${b.key}`} bucket={b} />
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-[#5F6368]">Giới tính · Gender</div>
              {demographicSummary.genderBreakdown.map((b) => (
                <BucketBar key={`gender-${b.key}`} bucket={b} />
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-[#5F6368]">Nơi ở nổi bật · Top locations</div>
              {demographicSummary.topLocations.map((b) => (
                <BucketBar key={`loc-${b.key}`} bucket={b} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
