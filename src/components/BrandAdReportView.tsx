import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Copy,
  Download,
  FileJson,
  Lock,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import type { CampaignPerformanceReport, DirectAdsState } from '../types/ads';
import {
  buildCampaignPerformanceReport,
  serializeReportToCsv,
} from '../lib/adEngine';
import { fetchPartnerReportByToken } from '../lib/directAdsClient';
import { AD_SLOT_BY_ID } from '../lib/adEntitlement';

interface BrandAdReportViewProps {
  adsState: DirectAdsState;
  isAdmin: boolean;
  shareToken: string | null;
  selectedCampaignId: string | null;
  onSelectCampaign: (campaignId: string, shareToken: string) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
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

export const BrandAdReportView: React.FC<BrandAdReportViewProps> = ({
  adsState,
  isAdmin,
  shareToken,
  selectedCampaignId,
  onSelectCampaign,
  onBack,
  onToast,
}) => {
  const [remoteReport, setRemoteReport] = useState<CampaignPerformanceReport | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);

  // If opened with a shareToken not found locally, also check server-side report endpoint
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
      return buildCampaignPerformanceReport(adsState, localMatchedCampaign.id);
    }
    return remoteReport;
  }, [adsState, localMatchedCampaign, remoteReport]);

  if (loadingRemote) {
    return (
      <div className="bg-white border border-[#DADCE0] p-6 text-center text-xs text-[#5F6368]">
        Loading verified partner performance report…
      </div>
    );
  }

  // Strict Access Boundary: Require either verified Admin session OR valid campaign shareToken
  if (!report) {
    return (
      <div className="bg-white border border-[#DADCE0] border-t-[3px] border-t-[#202124] p-6 text-center space-y-3">
        <div className="w-10 h-10 mx-auto bg-[#F8F9FA] border border-[#DADCE0] flex items-center justify-center">
          <Lock className="w-5 h-5 text-[#202124]" />
        </div>
        <h1 className="m-0 text-base font-bold text-[#202124]">
          Brand Performance Report Unavailable
        </h1>
        <p className="m-0 text-xs text-[#5F6368] max-w-[400px] mx-auto leading-relaxed">
          Partner campaign reports are private and require either a valid brand share link
          (<code className="font-mono">/partner-report/&lt;token&gt;</code>) or an authorized Admin session.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-4 bg-[#202124] text-white text-xs font-bold cursor-pointer"
        >
          Back to Workspace
        </button>
      </div>
    );
  }

  const maxDailyImpr = Math.max(
    1,
    ...report.dailySeries.map((d) => d.impressions)
  );

  const handleExportCsv = () => {
    const csv = serializeReportToCsv(report);
    downloadBlob(
      `pinnote-brand-report-${report.campaign.orderCode.toLowerCase()}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
    onToast(`Exported CSV report for ${report.campaign.orderCode}.`);
  };

  const handleExportJson = () => {
    downloadBlob(
      `pinnote-brand-report-${report.campaign.orderCode.toLowerCase()}.json`,
      JSON.stringify(report, null, 2),
      'application/json;charset=utf-8'
    );
    onToast(`Exported JSON report for ${report.campaign.orderCode}.`);
  };

  const handleCopyShareLink = () => {
    const url = `${window.location.origin}/partner-report/${encodeURIComponent(
      report.campaign.shareToken
    )}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    onToast('Copied shareable Partner Report link.');
  };

  const pacingColor =
    report.totals.pacingStatus === 'On Track' ||
    report.totals.pacingStatus === 'Ahead' ||
    report.totals.pacingStatus === 'Completed'
      ? '#137333'
      : report.totals.pacingStatus === 'Under-Pacing'
        ? '#B06000'
        : '#5F6368';

  return (
    <div className="space-y-4">
      {/* Top Action Bar (Hidden when printing to PDF) */}
      <div className="bg-white border border-[#DADCE0] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-2.5 border border-[#DADCE0] bg-[#F8F9FA] hover:bg-[#E8EAED] text-[#202124] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isAdmin ? 'Admin Zone' : 'Back'}</span>
          </button>

          {isAdmin && adsState.campaigns.length > 0 && (
            <select
              aria-label="Select campaign report"
              value={report.campaign.id}
              onChange={(e) => {
                const next = adsState.campaigns.find((c) => c.id === e.target.value);
                if (next) onSelectCampaign(next.id, next.shareToken);
              }}
              className="min-h-[44px] px-2 bg-white border border-[#DADCE0] text-xs font-semibold text-[#202124] max-w-[240px]"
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
            <span>Share Link</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[44px] px-2.5 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#202124] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[44px] px-2.5 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#202124] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] px-3 bg-[#202124] hover:bg-[#3C4043] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Executive Brand Report Header */}
      <section className="bg-white border border-[#DADCE0]">
        <div
          className="h-[3px] w-full"
          style={{ backgroundColor: report.advertiser.brandColor }}
        />
        <div className="p-4 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-10 h-10 shrink-0 flex items-center justify-center font-mono-num text-sm font-bold text-white"
              style={{ backgroundColor: report.advertiser.brandColor }}
            >
              {report.advertiser.monogram}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-mono-num text-[#5F6368]">
                <span className="font-bold text-[#202124]">PINNOTE DIRECT SPONSORSHIP REPORT</span>
                <span>·</span>
                <span>{report.campaign.orderCode}</span>
                <span>·</span>
                <span style={{ color: pacingColor }} className="font-bold">
                  {report.totals.pacingStatus}
                </span>
              </div>
              <h1 className="m-0 text-lg font-bold text-[#202124] leading-tight">
                {report.advertiser.name} — {report.campaign.name}
              </h1>
              <div className="text-xs text-[#5F6368]">
                {report.advertiser.industry} · Flight{' '}
                <span className="font-mono-num text-[#202124] font-semibold">
                  {report.campaign.startDate} to {report.campaign.endDate}
                </span>{' '}
                ({report.totals.flightElapsedDays}/{report.totals.flightTotalDays} days elapsed ·{' '}
                {report.totals.flightRemainingDays} days remaining)
              </div>
            </div>
          </div>

          <div className="text-right font-mono-num text-[11px] text-[#5F6368] shrink-0">
            <div className="inline-flex items-center gap-1 text-[#137333] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>First-Party Verified Telemetry</span>
            </div>
            <div>Generated {new Date(report.generatedAt).toLocaleString()}</div>
            <div>
              Surfaces: {report.campaign.targetSurfaces.map((s) => s.toUpperCase()).join(' + ')}
            </div>
          </div>
        </div>

        {/* 6-Metric Executive KPI Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-t border-[#DADCE0] divide-y sm:divide-y-0 sm:divide-x divide-[#DADCE0]">
          <div className="p-3">
            <div className="text-[10px] font-semibold text-[#5F6368]">Delivered Impressions</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-[#202124]">
              {report.totals.impressions.toLocaleString()}
            </div>
            <div className="font-mono-num text-[10px] text-[#5F6368]">
              Goal {report.campaign.impressionGoal.toLocaleString()}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[10px] font-semibold text-[#5F6368]">Verified Clicks</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-[#4285F4]">
              {report.totals.clicks.toLocaleString()}
            </div>
            <div className="font-mono-num text-[10px] text-[#5F6368]">UTM-tracked exits</div>
          </div>
          <div className="p-3">
            <div className="text-[10px] font-semibold text-[#5F6368]">Blended CTR</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-[#34A853]">
              {report.totals.ctrPercent.toFixed(2)}%
            </div>
            <div className="font-mono-num text-[10px] text-[#5F6368]">MRC viewable</div>
          </div>
          <div className="p-3">
            <div className="text-[10px] font-semibold text-[#5F6368]">Goal Pacing</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-[#202124]">
              {report.totals.goalProgressPercent}%
            </div>
            <div className="font-mono-num text-[10px]" style={{ color: pacingColor }}>
              {report.totals.pacingStatus}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[10px] font-semibold text-[#5F6368]">Effective eCPM</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-[#202124]">
              ${report.totals.effectiveEcpmUsd.toFixed(2)}
            </div>
            <div className="font-mono-num text-[10px] text-[#5F6368]">
              Budget ${report.campaign.budgetUsd.toLocaleString()}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[10px] font-semibold text-[#5F6368]">Effective eCPC</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-[#202124]">
              ${report.totals.effectiveEcpcUsd.toFixed(2)}
            </div>
            <div className="font-mono-num text-[10px] text-[#5F6368]">
              Cap {report.campaign.frequencyCapPerSession}/session
            </div>
          </div>
        </div>
      </section>

      {/* Flight Delivery Pacing Visual + Daily Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 bg-white border border-[#DADCE0] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 text-xs font-bold text-[#202124]">
              Daily Impression &amp; Click Delivery
            </h2>
            <span className="font-mono-num text-[10px] text-[#5F6368]">
              {report.dailySeries.length} active delivery day(s)
            </span>
          </div>

          {report.dailySeries.length === 0 ? (
            <div className="p-6 text-center bg-[#F8F9FA] border border-[#DADCE0] text-xs text-[#5F6368]">
              No impressions delivered yet for this flight window.
            </div>
          ) : (
            <div className="space-y-2">
              {report.dailySeries.map((day) => {
                const widthPct = Math.max(4, Math.round((day.impressions / maxDailyImpr) * 100));
                return (
                  <div key={day.date} className="grid grid-cols-12 items-center gap-2 text-[11px]">
                    <div className="col-span-3 sm:col-span-2 font-mono-num text-[#5F6368]">
                      {day.date.slice(5)}
                    </div>
                    <div className="col-span-5 sm:col-span-6 h-[16px] bg-[#F1F3F4] flex items-center">
                      <div
                        className="h-full"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: report.advertiser.brandColor,
                        }}
                      />
                    </div>
                    <div className="col-span-4 text-right font-mono-num text-[#202124] whitespace-nowrap">
                      {day.impressions.toLocaleString()}{' '}
                      <span className="text-[#5F6368]">· {day.clicks} clk ({day.ctrPercent}%)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Slot & Surface Breakdown */}
        <section className="lg:col-span-5 bg-white border border-[#DADCE0] p-4 space-y-3">
          <h2 className="m-0 text-xs font-bold text-[#202124]">
            Placement Slot &amp; Surface Breakdown
          </h2>

          {report.slotBreakdown.length === 0 ? (
            <div className="p-4 bg-[#F8F9FA] border border-[#DADCE0] text-xs text-[#5F6368]">
              Awaiting delivery across assigned slots ({report.campaign.slotIds.join(', ')}).
            </div>
          ) : (
            <div className="divide-y divide-[#DADCE0] border border-[#DADCE0]">
              {report.slotBreakdown.map((slot) => (
                <div key={slot.slotId} className="p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#202124] truncate">{slot.slotName}</span>
                    <span className="font-mono-num text-[10px] text-[#5F6368] uppercase shrink-0">
                      {slot.surface} · {slot.sharePercent}% share
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono-num text-[11px] text-[#5F6368]">
                    <span>{slot.impressions.toLocaleString()} impressions</span>
                    <span className="text-[#202124] font-semibold">
                      {slot.clicks.toLocaleString()} clicks · {slot.ctrPercent}% CTR
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Delivery Methodology Note */}
          <div className="p-2.5 bg-[#F8F9FA] border border-[#DADCE0] text-[11px] text-[#5F6368] space-y-1">
            <div className="font-bold text-[#202124]">Measurement &amp; Brand Safety Standards</div>
            <p className="m-0 leading-relaxed">
              Direct first-party sponsorships only. Impressions are counted after ≥50% viewport
              visibility for ≥1000ms (MRC viewability). Paid Pro, Lifetime, Review Pass, Admin,
              and Focus Mode sessions are strictly excluded from ad delivery.
            </p>
          </div>
        </section>
      </div>

      {/* Creative Asset Breakdown Table */}
      <section className="bg-white border border-[#DADCE0] overflow-x-auto">
        <div className="px-4 py-2.5 bg-[#F8F9FA] border-b border-[#DADCE0] flex items-center justify-between gap-2">
          <h2 className="m-0 text-xs font-bold text-[#202124]">Creative Asset Performance</h2>
          <span className="font-mono-num text-[10px] text-[#5F6368]">
            {report.creativeBreakdown.length} creative(s)
          </span>
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#DADCE0] text-[11px] text-[#5F6368] bg-[#F8F9FA]">
              <th className="px-4 py-2 font-semibold">Creative &amp; Slot</th>
              <th className="px-3 py-2 font-semibold">Status</th>
              <th className="px-3 py-2 font-semibold text-right">Impressions</th>
              <th className="px-3 py-2 font-semibold text-right">Clicks</th>
              <th className="px-4 py-2 font-semibold text-right">CTR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DADCE0]">
            {report.creativeBreakdown.map((crv) => (
              <tr key={crv.creativeId}>
                <td className="px-4 py-2.5">
                  <div className="font-bold text-[#202124]">{crv.headline}</div>
                  <div className="text-[10px] font-mono-num text-[#5F6368] flex flex-wrap items-center gap-x-2">
                    <span>{crv.badgeText}</span>
                    <span>·</span>
                    <span>{AD_SLOT_BY_ID[crv.slotId]?.name ?? crv.slotId}</span>
                    <span>·</span>
                    <a
                      href={crv.trackedUrl}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      className="text-[#4285F4] hover:underline inline-flex items-center gap-0.5"
                    >
                      <span>Tracked URL</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                  </div>
                </td>
                <td className="px-3 py-2.5 font-mono-num text-[10px] uppercase font-bold">
                  <span className={crv.status === 'active' ? 'text-[#137333]' : 'text-[#5F6368]'}>
                    {crv.status}
                  </span>
                </td>
                <td className="px-3 py-2.5 font-mono-num text-right text-[#202124]">
                  {crv.impressions.toLocaleString()}
                </td>
                <td className="px-3 py-2.5 font-mono-num text-right text-[#4285F4] font-semibold">
                  {crv.clicks.toLocaleString()}
                </td>
                <td className="px-4 py-2.5 font-mono-num text-right text-[#137333] font-bold">
                  {crv.ctrPercent.toFixed(2)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
};
