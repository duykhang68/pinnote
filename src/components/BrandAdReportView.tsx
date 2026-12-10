import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  CalendarRange,
  Clock3,
  Copy,
  Download,
  FileJson,
  FileText,
  Filter,
  Lock,
  MapPin,
  Printer,
  Route,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UserRound,
  UsersRound,
} from 'lucide-react';
import type { CampaignPerformanceReport, DirectAdsState } from '../types/ads';
import type { SupportedLocale } from '../data/seoContent';
import {
  buildCampaignPerformanceReport,
  buildCampaignReportComparison,
  formatDdMmYyyy,
  getTodayIsoDate,
  parseDdMmYyyy,
  serializeReportToCsv,
  type CampaignReportFilter,
} from '../lib/adEngine';
import { fetchPartnerReportByToken } from '../lib/directAdsClient';
import { AD_SLOT_BY_ID } from '../lib/adEntitlement';
import {
  buildBrandDemographicReport,
  loadMyDemographicsRecord,
  type DemographicBucket,
} from '../lib/demographics';
import { buildMenuRanking, loadMenuVisits } from '../lib/seoInsights';
import { BrandD1Dashboard } from './BrandD1Dashboard';
import type { AdminUserRecord } from '../types/admin';

const BRAND_REPORT_COPY = {
  vi: {
    backAdmin: 'Admin Zone',
    back: 'Quay lại',
    shareLink: 'Chia sẻ link',
    copySummary: 'Sao chép tóm tắt',
    csv: 'CSV',
    json: 'JSON',
    printPdf: 'In / PDF',
    kicker: 'BÁO CÁO TÀI TRỢ TRỰC TIẾP PINNOTE',
    pacing: {
      'On Track': 'Đúng nhịp',
      Ahead: 'Vượt nhịp',
      'Under-Pacing': 'Chậm nhịp',
      Completed: 'Đã hoàn thành',
      Scheduled: 'Đã lên lịch',
      Paused: 'Tạm dừng',
    } as Record<string, string>,
    flight: 'Lịch chạy',
    daysElapsed: 'ngày đã qua',
    daysTotal: 'ngày tổng',
    daysRemaining: 'ngày còn lại',
    verified: 'Telemetry bên thứ nhất đã xác minh',
    generated: 'Tạo lúc',
    surfaces: 'Bề mặt',
    impressions: 'Lượt hiển thị đã giao',
    clicks: 'Lượt nhấp đã xác minh',
    ctr: 'CTR gộp',
    goalPacing: 'Tiến độ mục tiêu',
    eCPM: 'eCPM hiệu dụng',
    eCPC: 'eCPC hiệu dụng',
    goal: 'Mục tiêu',
    utmNote: 'Thoát có UTM',
    mrc: 'MRC viewable',
    budget: 'Ngân sách',
    capSession: 'Giới hạn/phiên',
    filterTitle: 'Lọc báo cáo',
    filterHint: ' lọc theo brand/chiến dịch, khoảng ngày, vị trí và CTA.',
    brandCampaign: 'Brand / Chiến dịch',
    advertiserPrefix: 'Nhà quảng cáo',
    dateFrom: 'Từ ngày (dd-mm-yyyy)',
    dateTo: 'Đến ngày (dd-mm-yyyy)',
    placement: 'Vị trí / Placement',
    surface: 'Bề mặt / Surface',
    cta: 'CTA',
    all: 'Tất cả',
    apply: 'Áp dụng lọc',
    reset: 'Đặt lại',
    invalidDate: 'Ngày không hợp lệ — dùng định dạng dd-mm-yyyy (ví dụ 01-12-2026).',
    invalidRange: 'Khoảng ngày không hợp lệ — “Từ ngày” phải trước hoặc bằng “Đến ngày”.',
    periodLabel: 'Kỳ báo cáo',
    comparisonTitle: 'So sánh kỳ trước',
    comparisonHint: 'Cùng độ dài kỳ, dịch ngược về quá khứ, giữ nguyên bộ lọc vị trí/CTA.',
    deltaImpr: 'Δ hiển thị',
    deltaClicks: 'Δ nhấp',
    deltaCtr: 'Δ CTR (điểm %)',
    noPriorData: 'Chưa có dữ liệu kỳ trước trong khoảng lân cận.',
    dailyTitle: 'Hiển thị & nhấp theo ngày',
    activeDays: 'ngày giao hàng đang hoạt động',
    noDelivery: 'Chưa có lượt hiển thị nào trong cửa sổ này.',
    slotTitle: 'Phân rã vị trí & bề mặt',
    share: 'tỷ trọng',
    awaiting: 'Đang chờ giao hàng tại các vị trí đã gán',
    methodTitle: 'Đo lường & tiêu chuẩn an toàn thương hiệu',
    methodBody:
      'Tài trợ trực tiếp bên thứ nhất. Lượt hiển thị được đếm sau ≥50% diện tích khung nhìn trong ≥1000ms (MRC viewability). Các phiên Pro trả phí, Lifetime, Review Pass, Admin và Focus Mode bị loại trừ nghiêm ngặt khỏi phân phối quảng cáo.',
    creativeTitle: 'Hiệu quả mẫu quảng cáo',
    creativeCount: 'mẫu quảng cáo',
    creativeCol: 'Mẫu & vị trí',
    statusCol: 'Trạng thái',
    impressionsCol: 'Hiển thị',
    clicksCol: 'Nhấp',
    ctrCol: 'CTR',
    trackedUrl: 'URL có gắn tracking',
    demoTitle: 'Thống kê nhân khẩu học',
    demoSubtitle: 'Tổng hợp theo Google Sub ID duy nhất — không định danh cá nhân',
    demoSourceNote:
      'Google đăng nhập chỉ cung cấp tên/email/`sub` — tuổi, giới tính và nơi ở là dữ liệu tự nguyện do người dùng khai báo; thiếu sẽ hiện “Chưa cập nhật · Unspecified”, không suy đoán và không chia sẻ định danh xuống báo cáo brand công khai.',
    uniqueUsers: 'Người dùng duy nhất',
    nameCoverage: 'Độ phủ Tên',
    ageCoverage: 'Tuổi',
    genderCoverage: 'Giới tính',
    locationCoverage: 'Nơi ở',
    ageGroups: 'Nhóm tuổi',
    gender: 'Giới tính',
    topLocations: 'Nơi ở nổi bật',
    nameProfile: 'Tên / Hồ sơ',
    retentionTitle: 'Lưu giữ & tương tác tuyến đích',
    retentionSub: 'Trung bình theo người dùng duy nhất (Google Sub ID)',
    retentionAvg: 'Lưu giữ trung bình',
    retentionUsers: 'người dùng có dữ liệu lưu giữ',
    retentionTotal: 'Tổng giờ lưu giữ',
    hours: 'giờ',
    routeDestination: 'Tuyến đích',
    routeVisits: 'Lượt thăm',
    routeShare: 'Tỷ trọng',
    routeDwell: 'Dwell TB',
    seconds: 'giây',
    noRouteData: 'Chưa có dữ liệu tương tác tuyến trên thiết bị này.',
    privacyCap: 'Quyền riêng tư: nhóm dưới 5 người dùng đã được ẩn chi tiết — mọi phân rã đều hiện “Chưa cập nhật”.',
    demoSourceLocal: 'Nguồn cục bộ: hồ sơ người dùng trên thiết bị này + khai báo tự nguyện theo Google sub.',
    demoSourceRemote: 'Báo cáo công khai qua share token: nhân khẩu học chi tiết bị ẩn theo quy tắc quyền riêng tư; chỉ hiển thị tóm tắt đã tổng hợp khi phiên Admin/host cục bộ xác minh.',
    copyDemo: 'Sao chép Thống kê nhân khẩu học',
    copyDemoDone: 'Đã sao chép Thống kê nhân khẩu học.',
    copiedShare: 'Đã sao chép link báo cáo đối tác có thể chia sẻ.',
    copySummaryDone: 'Đã sao chép tóm tắt báo cáo.',
    exportedCsv: 'Đã xuất báo cáo CSV.',
    exportedJson: 'Đã xuất báo cáo JSON.',
    loading: 'Đang tải báo cáo đối tác đã xác minh…',
    unavailableTitle: 'Báo cáo hiệu quả brand không khả dụng',
    unavailableBody:
      'Báo cáo chiến dịch đối tác là riêng tư và yêu cầu link chia sẻ brand hợp lệ (/partner-report/<token>) hoặc phiên Admin được ủy quyền.',
    adminNoCampaignTitle: 'Bạn đã đăng nhập Admin — chưa có chiến dịch nào',
    adminNoCampaignBody:
      'Tài khoản Admin của bạn đã được xác thực, nhưng danh sách chiến dịch quảng cáo trên thiết bị này đang trống nên không có báo cáo theo chiến dịch để hiển thị. Dashboard thống kê D1 bên dưới vẫn xem được bình thường.',
    backWorkspace: 'Về không gian làm việc',
    summaryHeader: 'TÓM TẮT BÁO CÁO HIỆU QUẢ CHIẾN DỊCH',
    summaryLines: {
      impressions: 'Hiển thị',
      clicks: 'Nhấp',
      ctr: 'CTR',
      goal: 'Mục tiêu',
      pacing: 'Nhịp giao',
      ecpm: 'eCPM',
      ecpc: 'eCPC',
    },
  },
  en: {
    backAdmin: 'Admin Zone',
    back: 'Back',
    shareLink: 'Share Link',
    copySummary: 'Copy Summary',
    csv: 'CSV',
    json: 'JSON',
    printPdf: 'Print / PDF',
    kicker: 'PINNOTE DIRECT SPONSORSHIP REPORT',
    pacing: {
      'On Track': 'On Track',
      Ahead: 'Ahead',
      'Under-Pacing': 'Under-Pacing',
      Completed: 'Completed',
      Scheduled: 'Scheduled',
      Paused: 'Paused',
    } as Record<string, string>,
    flight: 'Flight',
    daysElapsed: 'days elapsed',
    daysTotal: 'days total',
    daysRemaining: 'days remaining',
    verified: 'First-Party Verified Telemetry',
    generated: 'Generated',
    surfaces: 'Surfaces',
    impressions: 'Delivered Impressions',
    clicks: 'Verified Clicks',
    ctr: 'Blended CTR',
    goalPacing: 'Goal Pacing',
    eCPM: 'Effective eCPM',
    eCPC: 'Effective eCPC',
    goal: 'Goal',
    utmNote: 'UTM-tracked exits',
    mrc: 'MRC viewable',
    budget: 'Budget',
    capSession: 'Cap per session',
    filterTitle: 'Report filters',
    filterHint: ' filter by brand/campaign, date range, placement and CTA.',
    brandCampaign: 'Brand / Campaign',
    advertiserPrefix: 'Advertiser',
    dateFrom: 'From date (dd-mm-yyyy)',
    dateTo: 'To date (dd-mm-yyyy)',
    placement: 'Placement',
    surface: 'Surface',
    cta: 'CTA',
    all: 'All',
    apply: 'Apply filters',
    reset: 'Reset',
    invalidDate: 'Invalid date — use dd-mm-yyyy format (e.g. 01-12-2026).',
    invalidRange: 'Invalid range — “From date” must be on or before “To date”.',
    periodLabel: 'Reporting period',
    comparisonTitle: 'Period-over-period comparison',
    comparisonHint: 'Same-length previous window, shifted back in time, keeping placement/CTA filters.',
    deltaImpr: 'Δ impressions',
    deltaClicks: 'Δ clicks',
    deltaCtr: 'Δ CTR (pts)',
    noPriorData: 'No prior-period data in the adjacent window yet.',
    dailyTitle: 'Daily Impression & Click Delivery',
    activeDays: 'active delivery day(s)',
    noDelivery: 'No impressions delivered yet for this window.',
    slotTitle: 'Placement Slot & Surface Breakdown',
    share: 'share',
    awaiting: 'Awaiting delivery across assigned slots',
    methodTitle: 'Measurement & Brand Safety Standards',
    methodBody:
      'Direct first-party sponsorships only. Impressions are counted after ≥50% viewport visibility for ≥1000ms (MRC viewability). Paid Pro, Lifetime, Review Pass, Admin, and Focus Mode sessions are strictly excluded from ad delivery.',
    creativeTitle: 'Creative Asset Performance',
    creativeCount: 'creative(s)',
    creativeCol: 'Creative & Slot',
    statusCol: 'Status',
    impressionsCol: 'Impressions',
    clicksCol: 'Clicks',
    ctrCol: 'CTR',
    trackedUrl: 'Tracked URL',
    demoTitle: 'Demographic Analytics',
    demoSubtitle: 'Aggregated by unique Google Sub ID — no personal identification',
    demoSourceNote:
      'Google sign-in provides only name/email/`sub` — age, gender and location come from voluntary self-declaration; missing values show as “Unspecified”, never guessed, and identifiers are never sent into public brand reports.',
    uniqueUsers: 'Unique users',
    nameCoverage: 'Name coverage',
    ageCoverage: 'Age',
    genderCoverage: 'Gender',
    locationCoverage: 'Location',
    ageGroups: 'Age groups',
    gender: 'Gender',
    topLocations: 'Top locations',
    nameProfile: 'Name / Profile',
    retentionTitle: 'Retention & Destination Route Engagement',
    retentionSub: 'Per unique user average (Google Sub ID)',
    retentionAvg: 'Average retention',
    retentionUsers: 'users with retention data',
    retentionTotal: 'Total retention hours',
    hours: 'hours',
    routeDestination: 'Destination route',
    routeVisits: 'Visits',
    routeShare: 'Share',
    routeDwell: 'Avg dwell',
    seconds: 'sec',
    noRouteData: 'No route engagement data on this device yet.',
    privacyCap: 'Privacy: cohorts under 5 users have detail suppressed — every breakdown shows “Unspecified”.',
    demoSourceLocal: 'Local source: user directory on this device + voluntary declaration per Google sub.',
    demoSourceRemote: 'Public share-token report: detailed demographics are hidden by privacy rules; only aggregated summary shows when a verified Admin/host session is present.',
    copyDemo: 'Copy Demographic Analytics',
    copyDemoDone: 'Demographic analytics copied.',
    copiedShare: 'Copied shareable Partner Report link.',
    copySummaryDone: 'Report summary copied.',
    exportedCsv: 'CSV report exported.',
    exportedJson: 'JSON report exported.',
    loading: 'Loading verified partner performance report…',
    unavailableTitle: 'Brand Performance Report Unavailable',
    unavailableBody:
      'Partner campaign reports are private and require either a valid brand share link (/partner-report/<token>) or an authorized Admin session.',
    adminNoCampaignTitle: 'You are signed in as Admin — no campaigns yet',
    adminNoCampaignBody:
      'Your admin account is verified, but the ad campaign list on this device is empty, so there is no per-campaign report to show. The D1 analytics dashboard below is still fully available.',
    backWorkspace: 'Back to Workspace',
    summaryHeader: 'CAMPAIGN PERFORMANCE REPORT SUMMARY',
    summaryLines: {
      impressions: 'Impressions',
      clicks: 'Clicks',
      ctr: 'CTR',
      goal: 'Goal',
      pacing: 'Pacing',
      ecpm: 'eCPM',
      ecpc: 'eCPC',
    },
  },
} as const;

interface BrandAdReportViewProps {
  adsState: DirectAdsState;
  isAdmin: boolean;
  shareToken: string | null;
  selectedCampaignId: string | null;
  onSelectCampaign: (campaignId: string, shareToken: string) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
  /** App locale (VI default). Demographic buckets keep their own vi/en labels. */
  locale?: SupportedLocale;
  /** Directory users for local/admin demographics (deduped by Google sub). Optional on public share-token view. */
  demographicUsers?: readonly AdminUserRecord[];
}

function downloadBlob(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const BucketBar: React.FC<{ bucket: DemographicBucket; label: string }> = ({ bucket, label }) => (
  <div className="flex items-center gap-2 text-[11px] min-h-[28px]">
    <span className="w-[118px] shrink-0 truncate text-[#3C4043]" title={label}>
      {label}
    </span>
    <span className="flex-1 h-[10px] border border-[#DADCE0] bg-[#F8F9FA] min-w-0" aria-hidden="true">
      <span className="block h-full bg-[#34A853]" style={{ width: `${Math.min(100, bucket.pct)}%` }} />
    </span>
    <span className="w-[86px] shrink-0 text-right font-mono-num tabular-nums text-[#202124]">
      {bucket.count} · {bucket.pct}%
    </span>
  </div>
);

export const BrandAdReportView: React.FC<BrandAdReportViewProps> = ({
  adsState,
  isAdmin,
  shareToken,
  selectedCampaignId,
  onSelectCampaign,
  onBack,
  onToast,
  locale = 'vi',
  demographicUsers,
}) => {
  const t = BRAND_REPORT_COPY[locale];
  const [remoteReport, setRemoteReport] = useState<CampaignPerformanceReport | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [fromInput, setFromInput] = useState('');
  const [toInput, setToInput] = useState('');
  const [draftSlot, setDraftSlot] = useState<string>('all');
  const [draftSurface, setDraftSurface] = useState<string>('all');
  const [draftCta, setDraftCta] = useState<string>('all');
  const [appliedFilter, setAppliedFilter] = useState<CampaignReportFilter | undefined>(undefined);
  const [filterError, setFilterError] = useState<string | null>(null);

  const localMatchedCampaign = useMemo(() => {
    if (shareToken) {
      const byToken = adsState.campaigns.find((c) => c.shareToken === shareToken);
      if (byToken) return byToken;
    }
    if (isAdmin) {
      if (selectedCampaignId) {
        const byId = adsState.campaigns.find((c) => c.id === selectedCampaignId);
        if (byId) return byId;
      }
      return adsState.campaigns[0] ?? null;
    }
    return null;
  }, [adsState.campaigns, shareToken, isAdmin, selectedCampaignId]);

  // Reset the date window whenever the campaign changes (fixed flight window).
  useEffect(() => {
    if (!localMatchedCampaign) return;
    setFromInput(formatDdMmYyyy(localMatchedCampaign.startDate));
    setToInput(formatDdMmYyyy(localMatchedCampaign.endDate));
    setDraftSlot('all');
    setDraftSurface('all');
    setDraftCta('all');
    setAppliedFilter(undefined);
    setFilterError(null);
  }, [localMatchedCampaign?.id]);

  useEffect(() => {
    if (!shareToken || localMatchedCampaign) {
      setRemoteReport(null);
      return;
    }
    let cancelled = false;
    setLoadingRemote(true);
    void fetchPartnerReportByToken(shareToken).then((rep) => {
      if (!cancelled) {
        setRemoteReport(rep);
        setLoadingRemote(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [shareToken, localMatchedCampaign]);

  const report = useMemo<CampaignPerformanceReport | null>(() => {
    if (localMatchedCampaign) {
      return buildCampaignPerformanceReport(adsState, localMatchedCampaign.id, new Date(), appliedFilter);
    }
    return remoteReport;
  }, [adsState, localMatchedCampaign, remoteReport, appliedFilter]);

  const comparison = useMemo(() => {
    if (!localMatchedCampaign || !report) return null;
    return buildCampaignReportComparison(
      adsState,
      localMatchedCampaign,
      appliedFilter,
      report.totals
    );
  }, [adsState, localMatchedCampaign, appliedFilter, report]);

  const ctaOptions = useMemo(() => {
    if (!localMatchedCampaign) return [];
    const seen = new Set<string>();
    for (const c of adsState.creatives) {
      if (c.campaignId === localMatchedCampaign.id) seen.add(c.ctaLabel);
    }
    return [...seen].sort((a, b) => a.localeCompare(b));
  }, [adsState.creatives, localMatchedCampaign]);

  const demographicReport = useMemo(() => {
    if (!report || !localMatchedCampaign || !demographicUsers) return null;
    const ranking = buildMenuRanking(loadMenuVisits()).slice(0, 6);
    return buildBrandDemographicReport({
      users: demographicUsers,
      mine: loadMyDemographicsRecord(),
      routeEngagement: ranking.map((r) => ({
        tab: r.tab,
        labelVi: r.vi,
        labelEn: r.en,
        visits: r.visits,
        sharePercent: r.sharePercent,
        avgDwellSeconds: r.avgDwellSeconds,
      })),
      locale,
      campaignLabel: `${report.advertiser.name} — ${report.campaign.name}`,
      periodLabel: `${formatDdMmYyyy(appliedFilter?.fromDate ?? report.campaign.startDate)} → ${formatDdMmYyyy(appliedFilter?.toDate ?? report.campaign.endDate)}`,
    });
  }, [report, localMatchedCampaign, demographicUsers, locale, appliedFilter]);

  if (loadingRemote) {
    return (
      <div className="bg-white border border-[#DADCE0] p-6 text-center text-xs text-[#5F6368] min-h-[120px]">
        {t.loading}
      </div>
    );
  }

  if (!report) {
    // Admin without any campaign on this device still gets the D1 analytics
    // dashboard below — the per-campaign report is empty, not forbidden.
    const adminNoCampaign = isAdmin && !shareToken;
    return (
      <div className="space-y-4">
        <div className="bg-white border border-[#DADCE0] border-t-[3px] border-t-[#202124] p-6 text-center space-y-3">
          <div className="w-10 h-10 mx-auto bg-[#F8F9FA] border border-[#DADCE0] flex items-center justify-center">
            <Lock className="w-5 h-5 text-[#202124]" />
          </div>
          <h1 className="m-0 text-base font-bold text-[#202124]">
            {adminNoCampaign ? t.adminNoCampaignTitle : t.unavailableTitle}
          </h1>
          <p className="m-0 text-xs text-[#5F6368] max-w-[440px] mx-auto leading-relaxed">
            {adminNoCampaign ? t.adminNoCampaignBody : t.unavailableBody}
          </p>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-4 bg-[#202124] text-white text-xs font-bold cursor-pointer"
          >
            {t.backWorkspace}
          </button>
        </div>
        {isAdmin && <BrandD1Dashboard locale={locale} onToast={onToast} />}
      </div>
    );
  }

  const maxDailyImpr = Math.max(1, ...report.dailySeries.map((d) => d.impressions));
  const pacingLabel = t.pacing[report.totals.pacingStatus] ?? report.totals.pacingStatus;

  const handleExportCsv = () => {
    downloadBlob(
      `pinnote-brand-report-${report.campaign.orderCode.toLowerCase()}.csv`,
      serializeReportToCsv(report, locale),
      'text/csv;charset=utf-8'
    );
    onToast(t.exportedCsv);
  };

  const handleExportJson = () => {
    downloadBlob(
      `pinnote-brand-report-${report.campaign.orderCode.toLowerCase()}.json`,
      JSON.stringify(report, null, 2),
      'application/json;charset=utf-8'
    );
    onToast(t.exportedJson);
  };

  const handleCopyShareLink = () => {
    const url = `${window.location.origin}/partner-report/${encodeURIComponent(report.campaign.shareToken)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    onToast(t.copiedShare);
  };

  const buildSummaryText = (): string => {
    const L = t.summaryLines;
    const lines = [
      t.summaryHeader,
      `${report.advertiser.name} — ${report.campaign.name} (${report.campaign.orderCode})`,
      `${t.flight}: ${formatDdMmYyyy(report.campaign.startDate)} → ${formatDdMmYyyy(report.campaign.endDate)} · ${pacingLabel}`,
      `${L.impressions}: ${report.totals.impressions.toLocaleString()} · ${L.goal}: ${report.totals.goalProgressPercent}%`,
      `${L.clicks}: ${report.totals.clicks.toLocaleString()} · ${L.ctr}: ${report.totals.ctrPercent.toFixed(2)}%`,
      `${L.ecpm}: $${report.totals.effectiveEcpmUsd.toFixed(2)} · ${L.ecpc}: $${report.totals.effectiveEcpcUsd.toFixed(2)} · ${L.pacing}: ${pacingLabel}`,
    ];
    if (demographicReport) {
      lines.push('', demographicReport.summaryText);
    }
    return lines.join('\n');
  };

  const handleCopySummary = () => {
    navigator.clipboard?.writeText(buildSummaryText()).catch(() => {});
    onToast(t.copySummaryDone);
  };

  const handleCopyDemographics = () => {
    if (!demographicReport) return;
    navigator.clipboard?.writeText(demographicReport.summaryText).catch(() => {});
    onToast(t.copyDemoDone);
  };

  const handleApplyFilters = () => {
    const fromIso = fromInput.trim() ? parseDdMmYyyy(fromInput) : null;
    const toIso = toInput.trim() ? parseDdMmYyyy(toInput) : null;
    if ((fromInput.trim() && !fromIso) || (toInput.trim() && !toIso)) {
      setFilterError(t.invalidDate);
      return;
    }
    if (fromIso && toIso && fromIso > toIso) {
      setFilterError(t.invalidRange);
      return;
    }
    setFilterError(null);
    setAppliedFilter({
      fromDate: fromIso ?? undefined,
      toDate: toIso ?? undefined,
      slotId: draftSlot === 'all' ? 'all' : (draftSlot as CampaignReportFilter['slotId']),
      surface: draftSurface === 'all' ? 'all' : (draftSurface as CampaignReportFilter['surface']),
      ctaLabel: draftCta,
    });
  };

  const handleResetFilters = () => {
    if (localMatchedCampaign) {
      setFromInput(formatDdMmYyyy(localMatchedCampaign.startDate));
      setToInput(formatDdMmYyyy(localMatchedCampaign.endDate));
    } else {
      setFromInput('');
      setToInput('');
    }
    setDraftSlot('all');
    setDraftSurface('all');
    setDraftCta('all');
    setAppliedFilter(undefined);
    setFilterError(null);
  };

  const pacingColor =
    report.totals.pacingStatus === 'On Track' ||
    report.totals.pacingStatus === 'Ahead' ||
    report.totals.pacingStatus === 'Completed'
      ? '#137333'
      : report.totals.pacingStatus === 'Under-Pacing'
        ? '#B06000'
        : '#5F6368';

  const fmtDelta = (v: number | null, suffix = ''): string =>
    v === null ? '—' : `${v > 0 ? '+' : ''}${v}${suffix}`;
  const periodFrom = appliedFilter?.fromDate ?? report.campaign.startDate;
  const periodTo = appliedFilter?.toDate ?? report.campaign.endDate;

  return (
    <div className="space-y-4">
      {/* Top Action Bar (hidden when printing) */}
      <div className="bg-white border border-[#DADCE0] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-2.5 border border-[#DADCE0] bg-[#F8F9FA] hover:bg-[#E8EAED] text-[#202124] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isAdmin ? t.backAdmin : t.back}</span>
          </button>

          {isAdmin && adsState.campaigns.length > 0 && (
            <select
              aria-label={t.brandCampaign}
              value={report.campaign.id}
              onChange={(e) => {
                const next = adsState.campaigns.find((c) => c.id === e.target.value);
                if (next) onSelectCampaign(next.id, next.shareToken);
              }}
              className="min-h-[44px] px-2 bg-white border border-[#DADCE0] text-xs font-semibold text-[#202124] max-w-[260px] font-mono-num tabular-nums"
            >
              {adsState.campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.orderCode} · {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="min-h-[44px] px-2.5 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#202124] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{t.shareLink}</span>
          </button>
          <button
            type="button"
            onClick={handleCopySummary}
            className="min-h-[44px] px-2.5 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#202124] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{t.copySummary}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[44px] px-2.5 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#202124] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.csv}</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[44px] px-2.5 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#202124] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>{t.json}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] px-3 bg-[#202124] hover:bg-[#3C4043] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t.printPdf}</span>
          </button>
        </div>
      </div>

      {/* Executive header */}
      <section className="bg-white border border-[#DADCE0]">
        <div className="h-[3px] w-full" style={{ backgroundColor: report.advertiser.brandColor }} />
        <div className="p-4 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-10 h-10 shrink-0 flex items-center justify-center font-mono-num text-sm font-bold text-white"
              style={{ backgroundColor: report.advertiser.brandColor }}
            >
              {report.advertiser.monogram}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-mono-num tabular-nums text-[#5F6368]">
                <span className="font-bold text-[#202124]">{t.kicker}</span>
                <span>·</span>
                <span>{report.campaign.orderCode}</span>
                <span>·</span>
                <span style={{ color: pacingColor }} className="font-bold">
                  {pacingLabel}
                </span>
              </div>
              <h1 className="m-0 text-lg font-bold text-[#202124] leading-tight">
                {report.advertiser.name} — {report.campaign.name}
              </h1>
              <div className="text-xs text-[#5F6368]">
                {report.advertiser.industry} · {t.flight}{' '}
                <span className="font-mono-num tabular-nums text-[#202124] font-semibold">
                  {formatDdMmYyyy(report.campaign.startDate)} → {formatDdMmYyyy(report.campaign.endDate)}
                </span>{' '}
                ({report.totals.flightElapsedDays}/{report.totals.flightTotalDays} {t.daysElapsed} ·{' '}
                {report.totals.flightRemainingDays} {t.daysRemaining})
              </div>
            </div>
          </div>

          <div className="text-right font-mono-num tabular-nums text-[11px] text-[#5F6368] shrink-0">
            <div className="inline-flex items-center gap-1 text-[#137333] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t.verified}</span>
            </div>
            <div>
              {t.generated}{' '}
              {new Date(report.generatedAt).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
            </div>
            <div>
              {t.surfaces}: {report.campaign.targetSurfaces.map((s) => s.toUpperCase()).join(' + ')}
            </div>
          </div>
        </div>

        {/* Filter bar */}
        {localMatchedCampaign && (
          <div className="border-t border-[#DADCE0] px-4 py-3 bg-[#F8F9FA] print:hidden">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
              <Filter className="w-3.5 h-3.5 text-[#4285F4]" />
              <span>
                {t.filterTitle}
                <span className="font-medium text-[#5F6368]">{t.filterHint}</span>
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              <label className="space-y-1 block min-w-0">
                <span className="block text-[10px] font-bold text-[#5F6368]">{t.brandCampaign}</span>
                <select
                  aria-label={t.brandCampaign}
                  value={report.campaign.id}
                  onChange={(e) => {
                    const next = adsState.campaigns.find((c) => c.id === e.target.value);
                    if (next) onSelectCampaign(next.id, next.shareToken);
                  }}
                  className="w-full min-h-[44px] px-2 bg-white border border-[#DADCE0] text-xs font-semibold text-[#202124] font-mono-num tabular-nums min-w-0"
                >
                  {adsState.campaigns.map((c) => {
                    const adv = adsState.advertisers.find((a) => a.id === c.advertiserId);
                    return (
                      <option key={c.id} value={c.id}>
                        {adv ? `${adv.name} · ` : ''}
                        {c.orderCode} · {c.name}
                      </option>
                    );
                  })}
                </select>
              </label>
              <label className="space-y-1 block min-w-0">
                <span className="block text-[10px] font-bold text-[#5F6368]">
                  <CalendarRange className="inline w-3 h-3 mr-0.5 -mt-0.5" />
                  {t.dateFrom}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="dd-mm-yyyy"
                  value={fromInput}
                  onChange={(e) => setFromInput(e.target.value)}
                  className="w-full min-h-[44px] px-2 bg-white border border-[#DADCE0] text-xs font-mono-num tabular-nums text-[#202124]"
                />
              </label>
              <label className="space-y-1 block min-w-0">
                <span className="block text-[10px] font-bold text-[#5F6368]">
                  <CalendarRange className="inline w-3 h-3 mr-0.5 -mt-0.5" />
                  {t.dateTo}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="dd-mm-yyyy"
                  value={toInput}
                  onChange={(e) => setToInput(e.target.value)}
                  className="w-full min-h-[44px] px-2 bg-white border border-[#DADCE0] text-xs font-mono-num tabular-nums text-[#202124]"
                />
              </label>
              <label className="space-y-1 block min-w-0">
                <span className="block text-[10px] font-bold text-[#5F6368]">{t.placement}</span>
                <select
                  aria-label={t.placement}
                  value={draftSlot}
                  onChange={(e) => setDraftSlot(e.target.value)}
                  className="w-full min-h-[44px] px-2 bg-white border border-[#DADCE0] text-xs font-semibold text-[#202124] min-w-0"
                >
                  <option value="all">
                    {t.all} · {t.placement}
                  </option>
                  {Object.values(AD_SLOT_BY_ID).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 block min-w-0">
                <span className="block text-[10px] font-bold text-[#5F6368]">{t.surface}</span>
                <select
                  aria-label={t.surface}
                  value={draftSurface}
                  onChange={(e) => setDraftSurface(e.target.value)}
                  className="w-full min-h-[44px] px-2 bg-white border border-[#DADCE0] text-xs font-semibold text-[#202124] font-mono-num min-w-0"
                >
                  <option value="all">
                    {t.all} · {t.surface}
                  </option>
                  <option value="pwa">PWA</option>
                  <option value="extension">Extension</option>
                </select>
              </label>
              <label className="space-y-1 block min-w-0">
                <span className="block text-[10px] font-bold text-[#5F6368]">{t.cta}</span>
                <select
                  aria-label={t.cta}
                  value={draftCta}
                  onChange={(e) => setDraftCta(e.target.value)}
                  className="w-full min-h-[44px] px-2 bg-white border border-[#DADCE0] text-xs font-semibold text-[#202124] min-w-0"
                >
                  <option value="all">
                    {t.all} · CTA
                  </option>
                  {ctaOptions.map((cta) => (
                    <option key={cta} value={cta}>
                      {cta}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleApplyFilters}
                className="min-h-[44px] px-3.5 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer"
              >
                {t.apply}
              </button>
              <button
                type="button"
                onClick={handleResetFilters}
                className="min-h-[44px] px-3 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#202124] text-xs font-bold cursor-pointer"
              >
                {t.reset}
              </button>
              <span className="font-mono-num tabular-nums text-[10px] text-[#5F6368]">
                {t.periodLabel}: {formatDdMmYyyy(periodFrom)} → {formatDdMmYyyy(periodTo)}
              </span>
              {filterError && (
                <span role="alert" className="text-[11px] font-bold text-[#EA4335]">
                  {filterError}
                </span>
              )}
            </div>
          </div>
        )}

        {/* KPI grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-t border-[#DADCE0] divide-y sm:divide-y-0 sm:divide-x divide-[#DADCE0]">
          {[
            { label: t.impressions, value: report.totals.impressions.toLocaleString(), sub: `${t.goal} ${report.campaign.impressionGoal.toLocaleString()}`, color: '#202124' },
            { label: t.clicks, value: report.totals.clicks.toLocaleString(), sub: t.utmNote, color: '#4285F4' },
            { label: t.ctr, value: `${report.totals.ctrPercent.toFixed(2)}%`, sub: t.mrc, color: '#34A853' },
            { label: t.goalPacing, value: `${report.totals.goalProgressPercent}%`, sub: pacingLabel, color: '#202124' },
            { label: t.eCPM, value: `$${report.totals.effectiveEcpmUsd.toFixed(2)}`, sub: `${t.budget} $${report.campaign.budgetUsd.toLocaleString()}`, color: '#202124' },
            { label: t.eCPC, value: `$${report.totals.effectiveEcpcUsd.toFixed(2)}`, sub: `${t.capSession} ${report.campaign.frequencyCapPerSession}`, color: '#202124' },
          ].map((kpi) => (
            <div key={kpi.label} className="p-3 min-h-[76px]">
              <div className="text-[10px] font-semibold text-[#5F6368]">{kpi.label}</div>
              <div className="mt-1 font-mono-num tabular-nums text-lg font-bold leading-tight" style={{ color: kpi.color }}>
                {kpi.value}
              </div>
              <div className="font-mono-num tabular-nums text-[10px] text-[#5F6368]">{kpi.sub}</div>
            </div>
          ))}
        </div>

        {/* Period comparison */}
        {localMatchedCampaign && (
          <div className="border-t border-[#DADCE0] px-4 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 bg-[#F8F9FA]">
            <span className="text-xs font-bold text-[#202124] inline-flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-[#4285F4]" />
              {t.comparisonTitle}
            </span>
            <span className="text-[10px] text-[#5F6368]">{t.comparisonHint}</span>
            {comparison && (comparison.deltaImprPct !== null || comparison.deltaClickPct !== null) ? (
              <span className="font-mono-num tabular-nums text-[11px] text-[#202124] inline-flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1">
                  {comparison.deltaImpressions >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5 text-[#137333]" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5 text-[#B06000]" />
                  )}
                  {t.deltaImpr}: <strong>{fmtDelta(comparison.deltaImpressions)} ({fmtDelta(comparison.deltaImprPct, '%')})</strong>
                </span>
                <span>
                  {t.deltaClicks}: <strong>{fmtDelta(comparison.deltaClicks)} ({fmtDelta(comparison.deltaClickPct, '%')})</strong>
                </span>
                <span>
                  {t.deltaCtr}: <strong>{fmtDelta(comparison.deltaCtrPts)}</strong>
                </span>
              </span>
            ) : (
              <span className="text-[11px] text-[#5F6368]">{t.noPriorData}</span>
            )}
          </div>
        )}
      </section>

      {/* Daily + slot breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 bg-white border border-[#DADCE0] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 text-xs font-bold text-[#202124]">{t.dailyTitle}</h2>
            <span className="font-mono-num tabular-nums text-[10px] text-[#5F6368]">
              {report.dailySeries.length} {t.activeDays}
            </span>
          </div>

          {report.dailySeries.length === 0 ? (
            <div className="p-6 text-center bg-[#F8F9FA] border border-[#DADCE0] text-xs text-[#5F6368] min-h-[72px]">
              {t.noDelivery}
            </div>
          ) : (
            <div className="space-y-2">
              {report.dailySeries.map((day) => {
                const widthPct = Math.max(4, Math.round((day.impressions / maxDailyImpr) * 100));
                return (
                  <div key={day.date} className="grid grid-cols-12 items-center gap-2 text-[11px]">
                    <div className="col-span-3 sm:col-span-2 font-mono-num tabular-nums text-[#5F6368]">
                      {formatDdMmYyyy(day.date)}
                    </div>
                    <div className="col-span-5 sm:col-span-6 h-[16px] bg-[#F1F3F4] flex items-center">
                      <div className="h-full" style={{ width: `${widthPct}%`, backgroundColor: report.advertiser.brandColor }} />
                    </div>
                    <div className="col-span-4 text-right font-mono-num tabular-nums text-[#202124] whitespace-nowrap">
                      {day.impressions.toLocaleString()}{' '}
                      <span className="text-[#5F6368]">
                        · {day.clicks} ({day.ctrPercent}%)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-[#DADCE0] p-4 space-y-3">
          <h2 className="m-0 text-xs font-bold text-[#202124]">{t.slotTitle}</h2>

          {report.slotBreakdown.length === 0 ? (
            <div className="p-4 bg-[#F8F9FA] border border-[#DADCE0] text-xs text-[#5F6368]">
              {t.awaiting} ({report.campaign.slotIds.join(', ')}).
            </div>
          ) : (
            <div className="divide-y divide-[#DADCE0] border border-[#DADCE0]">
              {report.slotBreakdown.map((slot) => (
                <div key={slot.slotId} className="p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#202124] truncate">{slot.slotName}</span>
                    <span className="font-mono-num tabular-nums text-[10px] text-[#5F6368] uppercase shrink-0">
                      {slot.surface} · {slot.sharePercent}% {t.share}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono-num tabular-nums text-[11px] text-[#5F6368]">
                    <span>{slot.impressions.toLocaleString()} {t.impressionsCol.toLowerCase()}</span>
                    <span className="text-[#202124] font-semibold">
                      {slot.clicks.toLocaleString()} {t.clicksCol.toLowerCase()} · {slot.ctrPercent}% CTR
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="p-2.5 bg-[#F8F9FA] border border-[#DADCE0] text-[11px] text-[#5F6368] space-y-1">
            <div className="font-bold text-[#202124]">{t.methodTitle}</div>
            <p className="m-0 leading-relaxed">{t.methodBody}</p>
          </div>
        </section>
      </div>

      {/* Demographic analytics */}
      <section className="bg-white border border-[#202124]" aria-label={t.demoTitle}>
        <div className="px-4 py-2.5 bg-[#F8F9FA] border-b border-[#DADCE0] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="m-0 text-xs font-bold text-[#202124] inline-flex items-center gap-1.5">
              <UsersRound className="w-4 h-4 text-[#4285F4]" />
              {t.demoTitle}
            </h2>
            <div className="text-[10px] text-[#5F6368]">{locale === 'vi' ? 'Thống kê nhân khẩu học' : 'Demographic Analytics'} · {t.demoSubtitle}</div>
          </div>
          {demographicReport && (
            <button
              type="button"
              onClick={handleCopyDemographics}
              className="min-h-[44px] px-2.5 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#202124] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer print:hidden"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{t.copyDemo}</span>
            </button>
          )}
        </div>

        <div className="p-4 space-y-3">
          {demographicReport ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 border border-[#DADCE0] divide-x divide-[#DADCE0] bg-white text-center">
                <div className="p-2.5 min-h-[64px]">
                  <div className="font-mono-num tabular-nums text-base font-bold text-[#202124]">{demographicReport.summary.totalUsers}</div>
                  <div className="text-[10px] font-semibold text-[#5F6368]">{t.uniqueUsers}</div>
                </div>
                <div className="p-2.5 min-h-[64px]">
                  <div className="font-mono-num tabular-nums text-base font-bold text-[#137333]">{demographicReport.nameCoveragePct}%</div>
                  <div className="text-[10px] font-semibold text-[#5F6368]">{t.nameCoverage} · {t.nameProfile}</div>
                </div>
                <div className="p-2.5 min-h-[64px]">
                  <div className="font-mono-num tabular-nums text-base font-bold text-[#202124]">{demographicReport.summary.coverage.age}%</div>
                  <div className="text-[10px] font-semibold text-[#5F6368]">{t.ageCoverage}</div>
                </div>
                <div className="p-2.5 min-h-[64px]">
                  <div className="font-mono-num tabular-nums text-base font-bold text-[#202124]">{demographicReport.summary.coverage.gender}%</div>
                  <div className="text-[10px] font-semibold text-[#5F6368]">{t.genderCoverage}</div>
                </div>
                <div className="p-2.5 min-h-[64px]">
                  <div className="font-mono-num tabular-nums text-base font-bold text-[#202124]">{demographicReport.summary.coverage.location}%</div>
                  <div className="text-[10px] font-semibold text-[#5F6368]">{t.locationCoverage}</div>
                </div>
              </div>

              <p className="m-0 text-[10px] leading-relaxed text-[#5F6368]">
                {t.demoSourceNote}
                <span className="block mt-1 text-[9px] font-mono-num tabular-nums text-[#444746]">{t.demoSourceLocal}</span>
              </p>

              {demographicReport.suppressedSmallCohort && (
                <div className="p-2.5 bg-[#FEF7E0] border border-[#B06000] text-[11px] font-bold text-[#202124]">
                  {t.privacyCap}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase text-[#5F6368] inline-flex items-center gap-1">
                    <UserRound className="w-3.5 h-3.5" /> {t.ageGroups}
                  </div>
                  {demographicReport.summary.ageBreakdown.map((b) => (
                    <BucketBar key={`age-${b.key}`} bucket={b} label={locale === 'vi' ? b.vi : b.en} />
                  ))}
                </div>
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase text-[#5F6368]">{t.gender}</div>
                  {demographicReport.summary.genderBreakdown.map((b) => (
                    <BucketBar key={`gender-${b.key}`} bucket={b} label={locale === 'vi' ? b.vi : b.en} />
                  ))}
                </div>
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase text-[#5F6368] inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" /> {t.topLocations}
                  </div>
                  {demographicReport.summary.topLocations.map((b) => (
                    <BucketBar key={`loc-${b.key}`} bucket={b} label={b.vi} />
                  ))}
                </div>
              </div>

              {/* Retention + route engagement */}
              <div className="border border-[#DADCE0]">
                <div className="px-3 py-2 bg-[#F8F9FA] border-b border-[#DADCE0] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#202124] inline-flex items-center gap-1.5">
                    <Clock3 className="w-3.5 h-3.5 text-[#4285F4]" />
                    {t.retentionTitle}
                  </span>
                  <span className="text-[10px] text-[#5F6368]">{t.retentionSub}</span>
                </div>
                <div className="p-3 space-y-3">
                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-[11px] text-[#5F6368] font-mono-num tabular-nums">
                    <span>
                      {t.retentionAvg}:{' '}
                      <strong className="text-[#202124]">
                        {demographicReport.retention.avgRetentionHours} {t.hours}
                      </strong>
                    </span>
                    <span>
                      {demographicReport.retention.usersWithRetention} {t.retentionUsers}
                    </span>
                    <span>
                      {t.retentionTotal}:{' '}
                      <strong className="text-[#202124]">
                        {demographicReport.retention.totalRetentionHours} {t.hours}
                      </strong>
                    </span>
                  </div>

                  {demographicReport.routeEngagement.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#DADCE0] text-[11px] text-[#5F6368] bg-[#F8F9FA]">
                            <th className="px-2.5 py-1.5 font-semibold">
                              <span className="inline-flex items-center gap-1">
                                <Route className="w-3.5 h-3.5" /> {t.routeDestination}
                              </span>
                            </th>
                            <th className="px-2.5 py-1.5 font-semibold text-right">{t.routeVisits}</th>
                            <th className="px-2.5 py-1.5 font-semibold text-right">{t.routeShare}</th>
                            <th className="px-2.5 py-1.5 font-semibold text-right">{t.routeDwell}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DADCE0]">
                          {demographicReport.routeEngagement.map((r) => (
                            <tr key={r.tab}>
                              <td className="px-2.5 py-1.5 font-semibold text-[#202124]">
                                {locale === 'vi' ? r.labelVi : r.labelEn}
                              </td>
                              <td className="px-2.5 py-1.5 font-mono-num tabular-nums text-right text-[#202124]">{r.visits}</td>
                              <td className="px-2.5 py-1.5 font-mono-num tabular-nums text-right text-[#5F6368]">{r.sharePercent}%</td>
                              <td className="px-2.5 py-1.5 font-mono-num tabular-nums text-right text-[#5F6368]">
                                {r.avgDwellSeconds} {t.seconds}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="m-0 text-[11px] text-[#5F6368]">{t.noRouteData}</p>
                  )}
                </div>
              </div>
            </>
          ) : (
            <p className="m-0 text-[11px] leading-relaxed text-[#5F6368]">{t.demoSourceRemote}</p>
          )}
        </div>
      </section>

      <BrandD1Dashboard locale={locale} onToast={onToast} />

      {/* Creative table */}
      <section className="bg-white border border-[#DADCE0] overflow-x-auto">
        <div className="px-4 py-2.5 bg-[#F8F9FA] border-b border-[#DADCE0] flex items-center justify-between gap-2">
          <h2 className="m-0 text-xs font-bold text-[#202124]">{t.creativeTitle}</h2>
          <span className="font-mono-num tabular-nums text-[10px] text-[#5F6368]">
            {report.creativeBreakdown.length} {t.creativeCount}
          </span>
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#DADCE0] text-[11px] text-[#5F6368] bg-[#F8F9FA]">
              <th className="px-4 py-2 font-semibold">{t.creativeCol}</th>
              <th className="px-3 py-2 font-semibold">{t.statusCol}</th>
              <th className="px-3 py-2 font-semibold text-right">{t.impressionsCol}</th>
              <th className="px-3 py-2 font-semibold text-right">{t.clicksCol}</th>
              <th className="px-4 py-2 font-semibold text-right">{t.ctrCol}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DADCE0]">
            {report.creativeBreakdown.map((crv) => (
              <tr key={crv.creativeId}>
                <td className="px-4 py-2.5">
                  <div className="font-bold text-[#202124]">{crv.headline}</div>
                  <div className="text-[10px] font-mono-num tabular-nums text-[#5F6368] flex flex-wrap items-center gap-x-2">
                    <span>{crv.badgeText}</span>
                    <span>·</span>
                    <span>{AD_SLOT_BY_ID[crv.slotId]?.name ?? crv.slotId}</span>
                    <span>·</span>
                    <span className="font-semibold text-[#202124]">{crv.ctaLabel}</span>
                    <span>·</span>
                    <a
                      href={crv.trackedUrl}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      className="text-[#4285F4] hover:underline inline-flex items-center gap-0.5"
                    >
                      <span>{t.trackedUrl}</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                  </div>
                </td>
                <td className="px-3 py-2.5 font-mono-num tabular-nums text-[10px] uppercase font-bold">
                  <span className={crv.status === 'active' ? 'text-[#137333]' : 'text-[#5F6368]'}>{crv.status}</span>
                </td>
                <td className="px-3 py-2.5 font-mono-num tabular-nums text-right text-[#202124]">
                  {crv.impressions.toLocaleString()}
                </td>
                <td className="px-3 py-2.5 font-mono-num tabular-nums text-right text-[#4285F4] font-semibold">
                  {crv.clicks.toLocaleString()}
                </td>
                <td className="px-4 py-2.5 font-mono-num tabular-nums text-right text-[#137333] font-bold">
                  {crv.ctrPercent.toFixed(2)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="flex items-center gap-1.5 text-[10px] font-mono-num tabular-nums text-[#5F6368] print:hidden">
        <ShieldCheck className="w-3.5 h-3.5 text-[#137333]" />
        <span>
          {report.campaign.orderCode} · {formatDdMmYyyy(periodFrom)} → {formatDdMmYyyy(periodTo)} · {getTodayIsoDate()}
        </span>
      </div>
    </div>
  );
};
