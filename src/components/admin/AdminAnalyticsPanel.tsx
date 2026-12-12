import React, { useCallback, useEffect, useState } from 'react';
import { getUiTranslation } from '../../lib/uiTranslations';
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

const BucketBar: React.FC<{ bucket: DemographicBucket; locale?: 'vi' | 'en' }> = ({ bucket, locale = 'vi' }) => (
  <div className="flex items-center gap-2 text-[11px]">
    <span className="w-[118px] shrink-0 truncate text-[#3C4043]">
      {bucket.en}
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
  isValidGa4Id,
  isValidPropertyUrl,
  normalizeGa4Id,
} from '../../lib/analyticsInjector';

const DEFAULT_GSC_PROPERTY = 'https://shday.app';
const SA_EMAIL_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}@[a-z0-9][a-z0-9-]{0,62}\.iam\.gserviceaccount\.com$/i;

/** Server-verified GSC state — "connected" only ever comes from the API. */
interface GscServerState {
  phase: 'checking' | 'connected' | 'disconnected';
  siteUrl: string;
  permissionLevel: string;
  verifiedAt: string;
  message: string;
}

interface GscApiPayload {
  ok?: boolean;
  data?: {
    connected?: boolean;
    serviceAccountEmail?: string;
    propertyUrl?: string;
    siteUrl?: string;
    permissionLevel?: string;
    verifiedAt?: string;
    error?: { code?: string; message?: string };
  };
  error?: { code?: string; message?: string };
}

interface AdminAnalyticsPanelProps {
  adminState: AdminStoreState;
  onSaveAnalyticsConfig: (config: AnalyticsConfig) => void;
  onToast: (msg: string) => void;
  locale?: 'vi' | 'en';
}

export const AdminAnalyticsPanel: React.FC<AdminAnalyticsPanelProps> = ({
  adminState,
  onSaveAnalyticsConfig,
  onToast,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => getUiTranslation(text.en) ?? text.vi;
  const insights = computeSmartInsights(adminState);
  const demographicSummary = aggregateDemographics(
    buildDemographicRecords(adminState.users, loadMyDemographicsRecord())
  );
  const [ga4Input, setGa4Input] = useState(adminState.analyticsConfig.ga4MeasurementId);
  const [gscEmailInput, setGscEmailInput] = useState(
    adminState.analyticsConfig.gscServiceAccountEmail ?? ''
  );
  const [gscPropertyInput, setGscPropertyInput] = useState(
    adminState.analyticsConfig.gscPropertyUrl || DEFAULT_GSC_PROPERTY
  );
  const [gscState, setGscState] = useState<GscServerState>({
    phase: 'checking',
    siteUrl: '',
    permissionLevel: '',
    verifiedAt: '',
    message: '',
  });
  const [gscBusy, setGscBusy] = useState(false);
  const apiLang = locale === 'en' ? 'en' : 'vi';

  const getAdminToken = useCallback(async (): Promise<string | null> => {
    try {
      const { getFirebaseIdToken } = await import('../../lib/googleAuth');
      return await getFirebaseIdToken();
    } catch {
      return null;
    }
  }, []);

  // On mount: ask the server, which re-verifies the saved connection live.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const token = await getAdminToken();
      if (!token) {
        if (!cancelled) {
          setGscState({ phase: 'disconnected', siteUrl: '', permissionLevel: '', verifiedAt: '', message: pick({ vi: 'Chưa đăng nhập Admin nên chưa kiểm tra được kết nối GSC.', en: 'Admin is not signed in, so the GSC connection could not be checked.' }) });
        }
        return;
      }
      try {
        const resp = await fetch('/api/admin/gsc/status', {
          headers: { Authorization: `Bearer ${token}`, 'Accept-Language': apiLang },
        });
        const payload = (await resp.json().catch(() => ({}))) as GscApiPayload;
        if (cancelled) return;
        const data = payload.data;
        if (!resp.ok || !payload.ok || !data) {
          setGscState({ phase: 'disconnected', siteUrl: '', permissionLevel: '', verifiedAt: '', message: payload.error?.message || pick({ vi: `Không đọc được trạng thái GSC (HTTP ${resp.status}).`, en: `Could not read GSC status (HTTP ${resp.status}).` }) });
          return;
        }
        if (data.serviceAccountEmail) setGscEmailInput((cur) => cur || data.serviceAccountEmail || '');
        if (data.propertyUrl) setGscPropertyInput(data.propertyUrl.replace(/\/$/, ''));
        setGscState({
          phase: data.connected ? 'connected' : 'disconnected',
          siteUrl: data.siteUrl ?? '',
          permissionLevel: data.permissionLevel ?? '',
          verifiedAt: data.verifiedAt ?? '',
          message: data.connected ? '' : data.error?.message ?? '',
        });
      } catch {
        if (!cancelled) {
          setGscState({ phase: 'disconnected', siteUrl: '', permissionLevel: '', verifiedAt: '', message: pick({ vi: 'Không kết nối được máy chủ để kiểm tra GSC.', en: 'Could not reach the server to check GSC.' }) });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleVerifyGsc = async () => {
    const email = gscEmailInput.trim().toLowerCase();
    const property = gscPropertyInput.trim() || DEFAULT_GSC_PROPERTY;
    if (!SA_EMAIL_PATTERN.test(email)) {
      setGscState((prev) => ({ ...prev, phase: prev.phase === 'connected' ? 'connected' : 'disconnected', message: pick({ vi: 'Email Service Account không đúng định dạng …@….iam.gserviceaccount.com.', en: 'The Service Account email must look like …@….iam.gserviceaccount.com.' }) }));
      return;
    }
    if (!isValidPropertyUrl(property)) {
      setGscState((prev) => ({ ...prev, phase: prev.phase === 'connected' ? 'connected' : 'disconnected', message: pick({ vi: 'URL thuộc tính GSC không hợp lệ. Dùng https://shday.app hoặc sc-domain:shday.app.', en: 'Invalid GSC property URL. Use https://shday.app or sc-domain:shday.app.' }) }));
      return;
    }
    setGscBusy(true);
    try {
      const token = await getAdminToken();
      if (!token) {
        setGscState((prev) => ({ ...prev, message: pick({ vi: 'Chưa đăng nhập Admin.', en: 'Admin not signed in.' }) }));
        return;
      }
      const resp = await fetch('/api/admin/gsc/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Accept-Language': apiLang },
        body: JSON.stringify({ serviceAccountEmail: email, propertyUrl: property }),
      });
      const payload = (await resp.json().catch(() => ({}))) as GscApiPayload;
      const data = payload.data;
      if (resp.ok && payload.ok && data?.connected) {
        setGscState({ phase: 'connected', siteUrl: data.siteUrl ?? '', permissionLevel: data.permissionLevel ?? '', verifiedAt: data.verifiedAt ?? '', message: '' });
        setGscEmailInput(email);
        onSaveAnalyticsConfig({
          ...adminState.analyticsConfig,
          gscServiceAccountEmail: email,
          gscPropertyUrl: property,
          lastSavedAt: new Date().toISOString(),
        });
        onToast(pick({ vi: `Đã kết nối GSC: ${data.siteUrl ?? property}`, en: `GSC connected: ${data.siteUrl ?? property}` }));
        return;
      }
      // A failed attempt never flips the badge to connected; a previously
      // verified connection stays as the server still has it saved.
      setGscState((prev) => ({
        ...prev,
        phase: prev.phase === 'connected' ? 'connected' : 'disconnected',
        message: payload.error?.message || pick({ vi: `Kiểm tra GSC thất bại (HTTP ${resp.status}).`, en: `GSC check failed (HTTP ${resp.status}).` }),
      }));
    } catch {
      setGscState((prev) => ({ ...prev, message: pick({ vi: 'Không kết nối được máy chủ để kiểm tra GSC.', en: 'Could not reach the server to check GSC.' }) }));
    } finally {
      setGscBusy(false);
    }
  };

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
    const trimmedEmail = gscEmailInput.trim().toLowerCase();
    const trimmedProperty = gscPropertyInput.trim();

    if (!isValidGa4Id(normalizedGa4)) {
      onToast(pick({ vi: 'GA4 ID không hợp lệ. Định dạng: G-XXXXXXXXXX (hoặc để trống).', en: 'Invalid GA4 ID. Expected format: G-XXXXXXXXXX (or leave empty).' }));
      return;
    }
    if (trimmedEmail && !SA_EMAIL_PATTERN.test(trimmedEmail)) {
      onToast(pick({ vi: 'Email Service Account không đúng định dạng …@….iam.gserviceaccount.com.', en: 'The Service Account email must look like …@….iam.gserviceaccount.com.' }));
      return;
    }
    if (!isValidPropertyUrl(trimmedProperty)) {
      onToast(pick({ vi: 'URL thuộc tính GSC không hợp lệ. Dùng https://... hoặc sc-domain:...', en: 'Invalid GSC Property URL. Use https://... or sc-domain:...' }));
      return;
    }

    // Saving never marks GSC connected — only "Check & Connect" (server-verified) does.
    onSaveAnalyticsConfig({
      ...adminState.analyticsConfig,
      ga4MeasurementId: normalizedGa4,
      gscServiceAccountEmail: trimmedEmail,
      gscPropertyUrl: trimmedProperty,
      lastSavedAt: new Date().toISOString(),
    });
    setGa4Input(normalizedGa4);
    setGscEmailInput(trimmedEmail);
  };

  const ga4Connected = Boolean(adminState.analyticsConfig.ga4MeasurementId);
  const gscConnected = gscState.phase === 'connected';

  return (
    <div className="space-y-4">
      {/* 1. Live Financial KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {[
          {
            label: pick({ vi: 'Doanh thu gộp', en: 'Gross Revenue' }),
            value: `$${insights.grossRevenue.toFixed(2)}`,
            sub: pick({ vi: `+$${insights.pendingRevenue.toFixed(0)} đang chờ`, en: `+$${insights.pendingRevenue.toFixed(0)} pending` }),
            accent: '#4285F4',
          },
          {
            label: pick({ vi: 'Dòng tiền ròng', en: 'Net Cashflow' }),
            value: `$${insights.netCashflow.toFixed(2)}`,
            sub: pick({ vi: 'Sau phí ~3,4%', en: 'After ~3.4% fees' }),
            accent: '#34A853',
          },
          {
            label: pick({ vi: 'Doanh thu định kỳ tháng (MRR)', en: 'Monthly Recurring (MRR)' }),
            value: `$${insights.mrr.toFixed(2)}`,
            sub: pick({ vi: 'Thuê bao Pro đang mở', en: 'Active Pro subs' }),
            accent: '#4285F4',
          },
          {
            label: pick({ vi: 'Doanh thu trọn đời', en: 'Lifetime Revenue' }),
            value: `$${insights.lifetimeRevenue.toFixed(2)}`,
            sub: pick({ vi: 'Mở khoá một lần', en: 'One-time unlocks' }),
            accent: '#FBBC05',
          },
          {
            label: pick({ vi: 'Chuyển đổi Miễn phí → Trả phí', en: 'Free → Paid Conv.' }),
            value: `${insights.conversionRatePct.toFixed(1)}%`,
            sub: insights.hasSalesData ? `${pick({ vi: 'Đỉnh:', en: 'Top:' })} ${insights.highestConvertingTier}` : pick({ vi: 'Chưa có đơn', en: 'No orders yet' }),
            accent: '#34A853',
          },
          {
            label: pick({ vi: 'Lưu giữ TB / người dùng', en: 'Avg Retention / User' }),
            value: `${insights.avgRetentionHours.toFixed(1)}h`,
            sub: insights.hasUserData ? pick({ vi: `${insights.retentionMultiplier}x tăng nâng cấp`, en: `${insights.retentionMultiplier}x upgrade lift` }) : pick({ vi: 'Chưa đủ dữ liệu', en: 'No data' }),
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
            <span>{pick({ vi: 'Bộ máy Phân tích Thông minh', en: 'Mathematical Smart Insights Engine' })}</span>
          </div>
          <span className="px-1.5 py-0.5 bg-[#34A853] text-white font-mono-num text-[10px] font-bold">
            {insights.hasSalesData ? `+${insights.momGrowthPct}% ${pick({ vi: 'so cùng kỳ trước', en: 'MoM' })}` : pick({ vi: 'CHƯA CÓ DỮ LIỆU', en: 'NO DATA' })}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* Flat Bar Chart: 6-Month Cashflow Trajectory */}
          <div className="border border-[#DADCE0] bg-[#F8F9FA] p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-[#202124] inline-flex items-center gap-1">
                <BarChart3 className="w-3.5 h-3.5 text-[#4285F4]" />
                {pick({ vi: 'Doanh thu 6 tháng (USD)', en: '6-Month Revenue (USD)' })}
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
                No real revenue yet
              </div>
            )}
          </div>

          {/* Sparkline + Projected 30-Day Runway */}
          <div className="border border-[#DADCE0] bg-[#F8F9FA] p-3 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-[#202124]">{pick({ vi: 'Dự phóng dòng tiền 30 ngày', en: '30-Day Cashflow Projection' })}</span>
              <span className="font-mono-num text-xs font-bold text-[#34A853]">
                ${insights.projected30dRunway.toFixed(2)}
              </span>
            </div>
            <svg
              viewBox="0 0 240 48"
              className="w-full h-[48px] bg-white border border-[#DADCE0]"
              aria-label={pick({ vi: 'Đường xu hướng doanh thu', en: 'Revenue trend sparkline' })}
            >
              <polyline
                fill="none"
                stroke="#34A853"
                strokeWidth="2.5"
                points={sparkPoints}
              />
            </svg>
            <div className="text-[11px] text-[#5F6368] leading-snug">
              {pick({ vi: 'Tính từ MRR đang mở', en: 'Computed from active MRR' })} (<span className="font-mono-num text-[#202124]">${insights.mrr}</span>) + {pick({ vi: 'pipeline đang chờ có trọng số', en: 'weighted pending pipeline' })} (<span className="font-mono-num text-[#202124]">${insights.pendingRevenue}</span>).
            </div>
          </div>
        </div>

        {/* Data-Driven Insight Cards */}
        {(insights.hasSalesData || insights.hasUserData) ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="p-2.5 bg-white border border-[#DADCE0] border-l-[3px] border-l-[#34A853] space-y-1">
            <div className="font-mono-num text-[10px] font-bold text-[#34A853]">
              {pick({ vi: 'TƯƠNG QUAN LƯU GIỮ', en: 'RETENTION CORRELATION' })}
            </div>
            <p className="text-xs text-[#202124] leading-snug">
              {pick({ vi: 'Người dùng đạt 2,0+ giờ chuyển đổi cao gấp', en: 'Users reaching 2.0+ hours convert' })} <strong className="font-mono-num">{insights.retentionMultiplier}x</strong> {pick({ vi: 'so với tài khoản dưới 2 giờ.', en: 'higher than sub-2h accounts.' })}
            </p>
          </div>
          <div className="p-2.5 bg-white border border-[#DADCE0] border-l-[3px] border-l-[#4285F4] space-y-1">
            <div className="font-mono-num text-[10px] font-bold text-[#4285F4]">
              {pick({ vi: 'GÓI CHUYỂN ĐỔI CAO NHẤT', en: 'HIGHEST-CONVERTING TIER' })}
            </div>
            <p className="text-xs text-[#202124] leading-snug">
              <strong>{insights.highestConvertingTier}</strong> {pick({ vi: 'dẫn đầu nâng cấp trả phí; cân nhắc ghim làm huy hiệu mặc định ở trang Nâng cấp Pro.', en: 'leads paid upgrades; consider pinning it as the default badge on Pro Upgrade.' })}
            </p>
          </div>
          <div className="p-2.5 bg-white border border-[#DADCE0] border-l-[3px] border-l-[#FBBC05] space-y-1">
            <div className="font-mono-num text-[10px] font-bold text-[#202124]">
              {pick({ vi: 'TĂNG TRƯỞNG & PIPELINE', en: 'MOM GROWTH & PIPELINE' })}
            </div>
            <p className="text-xs text-[#202124] leading-snug">
              <strong className="font-mono-num">+{insights.momGrowthPct}%</strong> {pick({ vi: 'so cùng kỳ trước với', en: 'MoM with' })}{' '}
              <strong className="font-mono-num">${insights.pendingRevenue}</strong> {pick({ vi: 'đang chờ duyệt ở mục Thanh toán.', en: 'awaiting review in Payments.' })}
            </p>
          </div>
        </div>
        ) : (
          <div className="p-3 bg-[#F8F9FA] border border-dashed border-[#DADCE0] text-[11px] text-[#5F6368]">
            {pick({ vi: 'Chưa có người dùng hoặc đơn hàng thật — các chỉ số sẽ tự xuất hiện khi có dữ liệu.', en: 'No real users or orders yet — metrics appear automatically once data arrives.' })}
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
            <span>{pick({ vi: 'Tích hợp GA4 & Google Search Console', en: 'GA4 & Google Search Console Integration' })}</span>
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
              GA4: {ga4Connected ? pick({ vi: 'ĐÃ GẮN', en: 'INJECTED' }) : pick({ vi: 'CHỜ KẾT NỐI', en: 'STANDBY' })}
            </span>
            <span
              className="px-1.5 py-0.5 font-bold"
              style={{
                backgroundColor: gscConnected ? '#34A853' : '#F8F9FA',
                color: gscConnected ? '#FFFFFF' : '#5F6368',
                border: '1px solid #DADCE0',
              }}
            >
              GSC: {gscState.phase === 'checking'
                ? pick({ vi: 'ĐANG KIỂM TRA', en: 'CHECKING' })
                : gscConnected
                  ? pick({ vi: 'ĐÃ KẾT NỐI', en: 'CONNECTED' })
                  : pick({ vi: 'CHỜ KẾT NỐI', en: 'STANDBY' })}
            </span>
          </div>
        </div>

        <p className="text-[11px] text-[#5F6368]">
          {pick({ vi: 'Hook bên thứ ba tuỳ chọn: để trống để giữ 100% ngoại tuyến, hoặc nhập ID sau để gắn an toàn', en: 'Optional 3rd-party hook: leave blank to stay 100% offline, or enter your IDs later to safely inject' })} <code className="font-mono-num text-[#202124]">gtag.js</code> {pick({ vi: 'và', en: 'and' })}{' '}
          <code className="font-mono-num text-[#202124]">google-site-verification</code> {pick({ vi: 'vào', en: 'into' })}{' '}
          <code className="font-mono-num text-[#202124]">&lt;head&gt;</code>.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-[#202124]">
              {pick({ vi: 'ID đo lường GA4', en: 'GA4 Measurement ID' })}
            </span>
            <input
              type="text"
              value={ga4Input}
              onChange={(e) => setGa4Input(e.target.value)}
              placeholder={pick({ vi: 'G-XXXXXXXXXX (tuỳ chọn)', en: 'G-XXXXXXXXXX (optional)' })}
              className="w-full min-h-[38px] px-2.5 font-mono-num text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-[#202124]">
              {pick({ vi: 'URL thuộc tính GSC', en: 'GSC Property URL' })}
            </span>
            <input
              type="text"
              value={gscPropertyInput}
              onChange={(e) => setGscPropertyInput(e.target.value)}
              placeholder="https://shday.app · sc-domain:shday.app"
              className="w-full min-h-[38px] px-2.5 font-mono-num text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
            />
          </label>
        </div>

        <div className="space-y-1.5">
          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-[#202124]">
              {pick({ vi: 'Email Service Account GSC', en: 'GSC Service Account Email' })}
            </span>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                inputMode="email"
                autoComplete="off"
                spellCheck={false}
                value={gscEmailInput}
                onChange={(e) => setGscEmailInput(e.target.value)}
                placeholder="ten-sa@ten-project.iam.gserviceaccount.com"
                className="flex-1 min-w-0 min-h-[38px] px-2.5 font-mono-num text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
              />
              <button
                type="button"
                onClick={() => void handleVerifyGsc()}
                disabled={gscBusy}
                className="min-h-[38px] w-full sm:w-[168px] shrink-0 px-3 bg-white hover:bg-[#F8F9FA] text-[#137333] border border-[#137333] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60 disabled:cursor-wait"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{gscBusy ? pick({ vi: 'Đang kiểm tra…', en: 'Checking…' }) : pick({ vi: 'Kiểm tra & Kết nối', en: 'Check & Connect' })}</span>
              </button>
            </div>
          </label>
          <p className="m-0 text-[10px] leading-relaxed text-[#5F6368]">
            {pick({ vi: 'Chỉ nhập email. Khóa JSON của Service Account nằm ở secret phía server, không bao giờ dán vào đây. Thêm email này vào GSC → Cài đặt → Người dùng và quyền trước khi kiểm tra.', en: 'Enter the email only. The Service Account JSON key lives in a server-side secret and is never pasted here. Add this email under GSC → Settings → Users and permissions before checking.' })}
          </p>
          <p
            role="status"
            aria-live="polite"
            className={`m-0 min-h-[30px] text-[10px] leading-snug ${gscState.phase === 'connected' && !gscState.message ? 'text-[#137333]' : gscState.message ? 'text-[#EA4335]' : 'text-[#5F6368]'}`}
          >
            {gscState.phase === 'checking'
              ? pick({ vi: 'Đang kiểm tra kết nối GSC với máy chủ…', en: 'Checking the GSC connection with the server…' })
              : gscState.message
                ? gscState.message
                : gscConnected
                  ? pick({
                      vi: `Đã xác minh qua Search Console API: ${gscState.siteUrl} · quyền ${gscState.permissionLevel}${gscState.verifiedAt ? ` · ${new Date(gscState.verifiedAt).toLocaleString()}` : ''}`,
                      en: `Verified via the Search Console API: ${gscState.siteUrl} · permission ${gscState.permissionLevel}${gscState.verifiedAt ? ` · ${new Date(gscState.verifiedAt).toLocaleString()}` : ''}`,
                    })
                  : pick({ vi: 'Chưa kết nối GSC.', en: 'GSC is not connected yet.' })}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono-num text-[10px] text-[#5F6368]">
            {adminState.analyticsConfig.lastSavedAt
              ? pick({ vi: `Lưu gần nhất: ${new Date(adminState.analyticsConfig.lastSavedAt).toLocaleString()}`, en: `Last saved: ${new Date(adminState.analyticsConfig.lastSavedAt).toLocaleString()}` })
              : pick({ vi: 'Chưa kết nối — sẵn sàng khi bạn quyết định', en: 'Not connected yet — ready whenever you decide' })}
          </span>
          <button
            type="submit"
            className="min-h-[38px] px-3.5 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{pick({ vi: 'Lưu & Đồng bộ thẻ head', en: 'Save & Sync head Tags' })}</span>
          </button>
        </div>
      </form>

      {/* 4. Organic Search & Traffic Telemetry */}
      <div className="bg-white border border-[#DADCE0] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DADCE0]">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
            <Search className="w-4 h-4 text-[#4285F4]" />
            <span>{pick({ vi: 'Đo lường tìm kiếm tự nhiên & lưu lượng', en: 'Organic Search & Traffic Telemetry' })}</span>
          </div>
          <span className="inline-flex items-center gap-1 font-mono-num text-[10px] font-bold text-[#34A853]">
            <Activity className="w-3 h-3" />
            <span>{adminState.activeUsersNow} {pick({ vi: 'ĐANG HOẠT ĐỘNG', en: 'ACTIVE NOW' })}</span>
          </span>
        </div>

        <div className="grid grid-cols-3 border border-[#DADCE0] divide-x divide-[#DADCE0] bg-[#F8F9FA] text-center">
          <div className="p-2.5">
            <div className="font-mono-num text-base font-bold text-[#34A853]">
              {adminState.activeUsersNow}
            </div>
            <div className="text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'NGƯỜI DÙNG ĐANG MỞ', en: 'ACTIVE USERS' })}</div>
          </div>
          <div className="p-2.5">
            <div className="font-mono-num text-base font-bold text-[#202124]">
              {adminState.pageviews24h.toLocaleString()}
            </div>
            <div className="text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'LƯỢT XEM (24H)', en: 'PAGEVIEWS (24H)' })}</div>
          </div>
          <div className="p-2.5">
            <div className="font-mono-num text-base font-bold text-[#4285F4]">
              {adminState.pwaInstallCount}
            </div>
            <div className="text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'CÀI ĐẶT PWA', en: 'PWA INSTALLS' })}</div>
          </div>
        </div>

        <div className="border border-[#DADCE0] divide-y divide-[#DADCE0]">
          <div className="grid grid-cols-12 px-2.5 py-1.5 bg-[#F8F9FA] text-[10px] font-bold uppercase text-[#5F6368]">
            <span className="col-span-6">{pick({ vi: 'Truy vấn tự nhiên hàng đầu (An toàn Telex)', en: 'Top Organic Query (Telex-Safe)' })}</span>
            <span className="col-span-2 text-right">{pick({ vi: 'Hiển thị', en: 'Impr.' })}</span>
            <span className="col-span-2 text-right">{pick({ vi: 'Nhấp', en: 'Clicks' })}</span>
            <span className="col-span-2 text-right">CTR</span>
          </div>
          {adminState.searchQueries.length === 0 ? (
            <div className="px-2.5 py-3 text-[11px] text-[#5F6368]">
              {pick({ vi: 'Chưa có dữ liệu truy vấn thật — kết nối Google Search Console để xem.', en: 'No real query data yet — connect Google Search Console to populate.' })}
            </div>
          ) : adminState.searchQueries.map((q) => (
            <div
              key={q.query}
              className="grid grid-cols-12 px-2.5 py-2 text-xs items-center bg-white"
            >
              <div className="col-span-6 min-w-0 pr-1">
                <div className="font-semibold text-[#202124] truncate">{q.query}</div>
                <div className="font-mono-num text-[10px] text-[#5F6368]">
                  Pos #{q.position.toFixed(1)} · {q.telexSafe ? pick({ vi: 'An toàn Telex', en: 'Telex-Safe' }) : pick({ vi: 'Thường', en: 'Standard' })}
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
            {pick({ vi: 'Thống kê nhân khẩu học theo Google `sub`', en: 'Demographic analytics grouped by Google sub (deduplicated)' })}
          </div>
          <span className="font-mono-num text-[10px] tabular-nums text-[#137333] font-bold">
            {demographicSummary.totalUsers} {pick({ vi: 'người dùng', en: 'users' })}
          </span>
        </div>
        <div className="p-3 space-y-3">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-[#5F6368]">
            <span>
              {pick({ vi: 'Độ phủ tên:', en: 'Name coverage:' })}{' '}
              <strong className="font-mono-num tabular-nums text-[#202124]">
                {demographicSummary.totalUsers > 0
                  ? Math.round((demographicSummary.namedUsers / demographicSummary.totalUsers) * 100)
                  : 0}%
              </strong>
            </span>
            <span>
              {pick({ vi: 'Tuổi:', en: 'Age:' })}{' '}
              <strong className="font-mono-num tabular-nums text-[#202124]">{demographicSummary.coverage.age}%</strong>
            </span>
            <span>
              {pick({ vi: 'Giới tính:', en: 'Gender:' })}{' '}
              <strong className="font-mono-num tabular-nums text-[#202124]">{demographicSummary.coverage.gender}%</strong>
            </span>
            <span>
              {pick({ vi: 'Nơi ở:', en: 'Location:' })}{' '}
              <strong className="font-mono-num tabular-nums text-[#202124]">{demographicSummary.coverage.location}%</strong>
            </span>
          </div>
          <p className="m-0 text-[10px] leading-relaxed text-[#5F6368]">
            {pick({ vi: 'Google đăng nhập chỉ cung cấp tên/email/`sub` — tuổi, giới tính và nơi ở là dữ liệu tự nguyện do người dùng khai báo; thiếu sẽ hiện “Chưa cập nhật”, không suy đoán.', en: 'Google sign-in provides only name/email/`sub` — age, gender and location come from voluntary self-declaration; missing values show as “Unspecified”, never guessed.' })}
          </p>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Nhóm tuổi', en: 'Age groups' })}</div>
              {demographicSummary.ageBreakdown.map((b) => (
                <BucketBar key={`age-${b.key}`} bucket={b} locale={locale} />
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Giới tính', en: 'Gender' })}</div>
              {demographicSummary.genderBreakdown.map((b) => (
                <BucketBar key={`gender-${b.key}`} bucket={b} locale={locale} />
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Nơi ở nổi bật', en: 'Top locations' })}</div>
              {demographicSummary.topLocations.map((b) => (
                <BucketBar key={`loc-${b.key}`} bucket={b} locale={locale} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
