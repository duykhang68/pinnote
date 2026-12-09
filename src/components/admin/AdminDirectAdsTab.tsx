import React, { useMemo, useState } from 'react';
import {
  BarChart2,
  Building2,
  Copy,
  Eye,
  FileSpreadsheet,
  Megaphone,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Sliders,
  Trash2,
} from 'lucide-react';
import type {
  AdCampaign,
  AdCreative,
  AdDisclosureBadge,
  AdGovernanceConfig,
  AdSlotId,
  AdSurface,
  Advertiser,
  CampaignPricingModel,
  CampaignStatus,
  DirectAdsState,
  ServedAdUnit,
} from '../../types/ads';
import {
  AD_ENTITLEMENT_POLICY_MATRIX,
  AD_SLOTS,
  AD_SLOT_BY_ID,
} from '../../lib/adEntitlement';
import {
  buildCampaignPerformanceReport,
  buildTrackedDestinationUrl,
  generateShareToken,
  getTodayIsoDate,
  sanitizeAdUrl,
  sanitizeHexColor,
} from '../../lib/adEngine';
import { SponsorBanner } from '../SponsorBanner';

type AdsManagerSection = 'campaigns' | 'advertisers' | 'creatives' | 'governance';

interface AdminDirectAdsTabProps {
  adsState: DirectAdsState;
  onUpdateAdsState: (next: DirectAdsState, auditAction: string, auditDetails: string) => void;
  onOpenPartnerReport: (campaignId: string, shareToken: string) => void;
  onToast: (msg: string) => void;
}

export const AdminDirectAdsTab: React.FC<AdminDirectAdsTabProps> = ({
  adsState,
  onUpdateAdsState,
  onOpenPartnerReport,
  onToast,
}) => {
  const [section, setSection] = useState<AdsManagerSection>('campaigns');
  const [showNewAdvertiser, setShowNewAdvertiser] = useState(false);
  const [showNewCampaign, setShowNewCampaign] = useState(false);
  const [showNewCreative, setShowNewCreative] = useState(false);
  const [previewCreativeId, setPreviewCreativeId] = useState<string>(
    adsState.creatives[0]?.id ?? ''
  );

  // New Advertiser form state
  const [advName, setAdvName] = useState('');
  const [advIndustry, setAdvIndustry] = useState('');
  const [advContact, setAdvContact] = useState('');
  const [advEmail, setAdvEmail] = useState('');
  const [advUrl, setAdvUrl] = useState('https://');
  const [advColor, setAdvColor] = useState('#4285F4');
  const [advMonogram, setAdvMonogram] = useState('');

  // New Campaign form state
  const todayIso = getTodayIsoDate();
  const [cmpAdvId, setCmpAdvId] = useState(adsState.advertisers[0]?.id ?? '');
  const [cmpName, setCmpName] = useState('');
  const [cmpStart, setCmpStart] = useState(todayIso);
  const [cmpEnd, setCmpEnd] = useState(() => {
    const d = new Date(Date.now() + 30 * 86_400_000);
    return getTodayIsoDate(d);
  });
  const [cmpModel, setCmpModel] = useState<CampaignPricingModel>('flat_sponsorship');
  const [cmpBudget, setCmpBudget] = useState('800');
  const [cmpGoal, setCmpGoal] = useState('30000');
  const [cmpDailyCap, setCmpDailyCap] = useState('2500');
  const [cmpFreqCap, setCmpFreqCap] = useState('4');
  const [cmpPriority, setCmpPriority] = useState<1 | 2 | 3>(2);
  const [cmpSlots, setCmpSlots] = useState<AdSlotId[]>([
    'footer_strip_320x50',
    'discovery_inline_card',
  ]);
  const [cmpSurfaces, setCmpSurfaces] = useState<AdSurface[]>(['pwa', 'extension']);

  // New Creative form state
  const [crvCampaignId, setCrvCampaignId] = useState(adsState.campaigns[0]?.id ?? '');
  const [crvSlotId, setCrvSlotId] = useState<AdSlotId>('footer_strip_320x50');
  const [crvBadge, setCrvBadge] = useState<AdDisclosureBadge>('SPONSORED');
  const [crvHeadline, setCrvHeadline] = useState('');
  const [crvSubcopy, setCrvSubcopy] = useState('');
  const [crvCta, setCrvCta] = useState('Explore');
  const [crvUrl, setCrvUrl] = useState('https://');
  const [crvUtmCampaign, setCrvUtmCampaign] = useState('');
  const [crvAccent, setCrvAccent] = useState('#4285F4');

  const advertiserMap = useMemo(
    () => new Map(adsState.advertisers.map((a) => [a.id, a])),
    [adsState.advertisers]
  );

  const summary = useMemo(() => {
    let impressions = 0;
    let clicks = 0;
    for (const row of adsState.dailyMetrics) {
      impressions += row.impressions;
      clicks += row.clicks;
    }
    const activeCampaigns = adsState.campaigns.filter((c) => c.status === 'active').length;
    const bookedRevenue = adsState.campaigns
      .filter((c) => c.status === 'active' || c.status === 'scheduled' || c.status === 'completed')
      .reduce((sum, c) => sum + c.budgetUsd, 0);
    const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) : '0.00';
    return { impressions, clicks, ctr, activeCampaigns, bookedRevenue };
  }, [adsState]);

  const previewUnit = useMemo<ServedAdUnit | null>(() => {
    const crv = adsState.creatives.find((c) => c.id === previewCreativeId) ?? adsState.creatives[0];
    if (!crv) return null;
    const adv = advertiserMap.get(crv.advertiserId);
    const cmp = adsState.campaigns.find((c) => c.id === crv.campaignId);
    if (!adv || !cmp) return null;
    return {
      campaignId: cmp.id,
      creativeId: crv.id,
      slotId: crv.slotId,
      advertiserName: adv.name,
      advertiserMonogram: adv.monogram,
      brandColor: sanitizeHexColor(adv.brandColor),
      accentColor: sanitizeHexColor(crv.accentColor, adv.brandColor),
      badgeText: crv.badgeText,
      headline: crv.headline,
      subcopy: crv.subcopy,
      ctaLabel: crv.ctaLabel,
      trackedDestinationUrl: buildTrackedDestinationUrl(crv),
      orderCode: cmp.orderCode,
      priority: cmp.priority,
    };
  }, [adsState.creatives, adsState.campaigns, advertiserMap, previewCreativeId]);

  const handleCopyPartnerLink = (campaign: AdCampaign) => {
    const url = `${window.location.origin}/partner-report/${encodeURIComponent(campaign.shareToken)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    onToast(`Copied shareable Brand Performance Report URL for ${campaign.orderCode}.`);
  };

  const handleCreateAdvertiser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = advName.trim();
    const safeUrl = sanitizeAdUrl(advUrl);
    if (cleanName.length < 2) {
      onToast('Enter an advertiser brand name.');
      return;
    }
    if (!safeUrl) {
      onToast('Website URL must start with https:// or http://.');
      return;
    }
    const mono =
      (advMonogram.trim() ||
        cleanName
          .split(/\s+/)
          .map((w) => w[0])
          .join(''))
        .toUpperCase()
        .slice(0, 3) || 'AD';

    const created: Advertiser = {
      id: `adv-${Date.now().toString(36)}`,
      name: cleanName.slice(0, 64),
      industry: advIndustry.trim().slice(0, 48) || 'Productivity Partner',
      contactName: advContact.trim().slice(0, 64) || 'Brand Lead',
      contactEmail: advEmail.trim().slice(0, 120),
      websiteUrl: safeUrl,
      brandColor: sanitizeHexColor(advColor),
      monogram: mono,
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    onUpdateAdsState(
      { ...adsState, advertisers: [created, ...adsState.advertisers] },
      'AD_ADVERTISER_CREATED',
      `Added direct brand partner "${created.name}" (${created.industry}).`
    );
    setAdvName('');
    setAdvIndustry('');
    setAdvContact('');
    setAdvEmail('');
    setAdvUrl('https://');
    setAdvMonogram('');
    setCmpAdvId(created.id);
    setShowNewAdvertiser(false);
    onToast(`Brand partner "${created.name}" added.`);
  };

  const handleToggleAdvertiserStatus = (advId: string) => {
    const target = adsState.advertisers.find((a) => a.id === advId);
    if (!target) return;
    const nextStatus = target.status === 'active' ? 'paused' : 'active';
    onUpdateAdsState(
      {
        ...adsState,
        advertisers: adsState.advertisers.map((a) =>
          a.id === advId ? { ...a, status: nextStatus } : a
        ),
      },
      'AD_ADVERTISER_STATUS',
      `Set advertiser "${target.name}" status to ${nextStatus}.`
    );
  };

  const handleCreateCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAdvId = cmpAdvId || adsState.advertisers[0]?.id;
    const cleanName = cmpName.trim();
    if (!targetAdvId || cleanName.length < 3) {
      onToast('Select an advertiser and enter a campaign name.');
      return;
    }
    if (cmpSlots.length === 0) {
      onToast('Assign at least one AdSense-guided ad slot.');
      return;
    }
    if (cmpEnd < cmpStart) {
      onToast('Campaign end date must be on or after the start date.');
      return;
    }

    const orderNumber = 40 + adsState.campaigns.length + 1;
    const status: CampaignStatus = cmpStart > todayIso ? 'scheduled' : 'active';
    const nowIso = new Date().toISOString();
    const created: AdCampaign = {
      id: `cmp-${Date.now().toString(36)}`,
      orderCode: `IO-${new Date().getFullYear()}-${String(orderNumber).padStart(3, '0')}`,
      advertiserId: targetAdvId,
      name: cleanName.slice(0, 72),
      status,
      startDate: cmpStart,
      endDate: cmpEnd,
      pricingModel: cmpModel,
      budgetUsd: Math.max(0, Number(cmpBudget) || 0),
      impressionGoal: Math.max(1000, Number(cmpGoal) || 10000),
      impressionCapTotal: Math.max(0, Math.round((Number(cmpGoal) || 10000) * 1.2)),
      dailyImpressionCap: Math.max(0, Number(cmpDailyCap) || 0),
      frequencyCapPerSession: Math.max(1, Math.min(20, Number(cmpFreqCap) || 4)),
      priority: cmpPriority,
      slotIds: cmpSlots,
      targetSurfaces: cmpSurfaces.length > 0 ? cmpSurfaces : ['pwa'],
      shareToken: generateShareToken('rpt'),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    onUpdateAdsState(
      { ...adsState, campaigns: [created, ...adsState.campaigns] },
      'AD_CAMPAIGN_CREATED',
      `Booked ${created.orderCode} "${created.name}" (${created.startDate} → ${created.endDate}, $${created.budgetUsd}).`
    );
    setCmpName('');
    setCrvCampaignId(created.id);
    setShowNewCampaign(false);
    onToast(`Campaign ${created.orderCode} booked (${status}).`);
  };

  const handleSetCampaignStatus = (campaignId: string, nextStatus: CampaignStatus) => {
    const target = adsState.campaigns.find((c) => c.id === campaignId);
    if (!target) return;
    onUpdateAdsState(
      {
        ...adsState,
        campaigns: adsState.campaigns.map((c) =>
          c.id === campaignId ? { ...c, status: nextStatus, updatedAt: new Date().toISOString() } : c
        ),
      },
      'AD_CAMPAIGN_STATUS',
      `Updated ${target.orderCode} "${target.name}" status to ${nextStatus}.`
    );
  };

  const handleCreateCreative = (e: React.FormEvent) => {
    e.preventDefault();
    const targetCmp =
      adsState.campaigns.find((c) => c.id === crvCampaignId) ?? adsState.campaigns[0];
    const safeUrl = sanitizeAdUrl(crvUrl);
    if (!targetCmp) {
      onToast('Create a campaign first.');
      return;
    }
    if (crvHeadline.trim().length < 4) {
      onToast('Enter a clear creative headline.');
      return;
    }
    if (!safeUrl) {
      onToast('Destination URL must start with https:// or http://.');
      return;
    }
    const nowIso = new Date().toISOString();
    const created: AdCreative = {
      id: `crv-${Date.now().toString(36)}`,
      campaignId: targetCmp.id,
      advertiserId: targetCmp.advertiserId,
      slotId: crvSlotId,
      headline: crvHeadline.trim().slice(0, 64),
      subcopy: crvSubcopy.trim().slice(0, 110),
      badgeText: crvBadge,
      ctaLabel: crvCta.trim().slice(0, 20) || 'Learn More',
      destinationUrl: safeUrl,
      utmSource: crvSlotId === 'extension_footer_compact' ? 'pinnote_ext' : 'pinnote',
      utmMedium: `direct_${crvSlotId}`,
      utmCampaign:
        crvUtmCampaign.trim().replace(/\s+/g, '_').toLowerCase().slice(0, 48) ||
        targetCmp.orderCode.toLowerCase(),
      utmContent: crvSlotId,
      accentColor: sanitizeHexColor(crvAccent),
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    onUpdateAdsState(
      { ...adsState, creatives: [created, ...adsState.creatives] },
      'AD_CREATIVE_CREATED',
      `Added creative "${created.headline}" for ${targetCmp.orderCode} (${created.slotId}).`
    );
    setCrvHeadline('');
    setCrvSubcopy('');
    setCrvUrl('https://');
    setPreviewCreativeId(created.id);
    setShowNewCreative(false);
    onToast('Direct ad creative saved & ready to serve.');
  };

  const handleToggleCreative = (creativeId: string) => {
    const target = adsState.creatives.find((c) => c.id === creativeId);
    if (!target) return;
    const nextStatus = target.status === 'active' ? 'paused' : 'active';
    onUpdateAdsState(
      {
        ...adsState,
        creatives: adsState.creatives.map((c) =>
          c.id === creativeId
            ? { ...c, status: nextStatus, updatedAt: new Date().toISOString() }
            : c
        ),
      },
      'AD_CREATIVE_STATUS',
      `Set creative "${target.headline}" to ${nextStatus}.`
    );
  };

  const handleDeleteCreative = (creativeId: string) => {
    const target = adsState.creatives.find((c) => c.id === creativeId);
    if (!target) return;
    onUpdateAdsState(
      {
        ...adsState,
        creatives: adsState.creatives.filter((c) => c.id !== creativeId),
      },
      'AD_CREATIVE_DELETED',
      `Deleted creative "${target.headline}".`
    );
  };

  const handleUpdateGovernance = (patch: Partial<AdGovernanceConfig>, label: string) => {
    onUpdateAdsState(
      {
        ...adsState,
        governance: {
          ...adsState.governance,
          ...patch,
          enforceNoAdsInEditor: true,
          maxActiveSlotsPerPage: 1,
          updatedAt: new Date().toISOString(),
        },
      },
      'AD_GOVERNANCE_UPDATED',
      label
    );
  };

  const toggleSlotCheckbox = (slotId: AdSlotId) => {
    setCmpSlots((prev) =>
      prev.includes(slotId) ? prev.filter((id) => id !== slotId) : [...prev, slotId]
    );
  };

  const toggleSurfaceCheckbox = (sf: AdSurface) => {
    setCmpSurfaces((prev) =>
      prev.includes(sf) ? prev.filter((s) => s !== sf) : [...prev, sf]
    );
  };

  return (
    <div className="space-y-3">
      {/* Compact Direct Sponsorship KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border border-[#DADCE0] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#DADCE0]">
        <div className="p-2.5">
          <div className="text-[10px] font-semibold text-[#5F6368]">Active Flights</div>
          <div className="mt-0.5 font-mono-num text-base font-bold text-[#202124]">
            {summary.activeCampaigns}{' '}
            <span className="text-[11px] font-normal text-[#5F6368]">
              / {adsState.campaigns.length}
            </span>
          </div>
        </div>
        <div className="p-2.5">
          <div className="text-[10px] font-semibold text-[#5F6368]">Total Impressions</div>
          <div className="mt-0.5 font-mono-num text-base font-bold text-[#202124]">
            {summary.impressions.toLocaleString()}
          </div>
        </div>
        <div className="p-2.5">
          <div className="text-[10px] font-semibold text-[#5F6368]">Clicks · Blended CTR</div>
          <div className="mt-0.5 font-mono-num text-base font-bold text-[#4285F4]">
            {summary.clicks.toLocaleString()}{' '}
            <span className="text-[11px] text-[#5F6368]">({summary.ctr}%)</span>
          </div>
        </div>
        <div className="p-2.5">
          <div className="text-[10px] font-semibold text-[#5F6368]">Booked Direct Value</div>
          <div className="mt-0.5 font-mono-num text-base font-bold text-[#34A853]">
            ${summary.bookedRevenue.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'campaigns', label: 'Campaigns', icon: Megaphone, count: adsState.campaigns.length },
              { id: 'advertisers', label: 'Brands', icon: Building2, count: adsState.advertisers.length },
              { id: 'creatives', label: 'Creatives', icon: Eye, count: adsState.creatives.length },
              { id: 'governance', label: 'Slots & Rules', icon: Sliders },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`h-[30px] px-2.5 text-[11px] font-bold border inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#202124] text-white border-[#202124]'
                    : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>
                  {item.label}
                  {'count' in item ? ` (${item.count})` : ''}
                </span>
              </button>
            );
          })}
        </div>

        {adsState.campaigns[0] && (
          <button
            type="button"
            onClick={() =>
              onOpenPartnerReport(adsState.campaigns[0].id, adsState.campaigns[0].shareToken)
            }
            className="h-[30px] px-2.5 bg-[#4285F4] hover:bg-[#3367D6] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>Open Partner Reports</span>
          </button>
        )}
      </div>

      {/* SECTION 1: CAMPAIGNS & BOOKING WINDOWS */}
      {section === 'campaigns' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#202124]">
              Insertion Orders &amp; Booking Windows
            </div>
            <button
              type="button"
              onClick={() => setShowNewCampaign((v) => !v)}
              className="h-[30px] px-2.5 bg-[#34A853] hover:bg-[#2B8A44] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showNewCampaign ? 'Close Form' : 'Book Campaign'}</span>
            </button>
          </div>

          {showNewCampaign && (
            <form
              onSubmit={handleCreateCampaign}
              className="bg-[#F8F9FA] border border-[#202124] p-3 space-y-2.5 text-xs"
            >
              <div className="font-bold text-[#202124]">New Direct Sponsorship Insertion Order</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">Brand Partner</span>
                  <select
                    value={cmpAdvId}
                    onChange={(e) => setCmpAdvId(e.target.value)}
                    className="w-full h-[34px] px-2 bg-white border border-[#DADCE0] text-xs"
                  >
                    {adsState.advertisers.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">Campaign Name</span>
                  <input
                    type="text"
                    value={cmpName}
                    onChange={(e) => setCmpName(e.target.value)}
                    placeholder="e.g. Q1 Productivity Desk Launch"
                    className="w-full h-[34px] px-2 bg-white border border-[#DADCE0] text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">Flight Start</span>
                  <input
                    type="date"
                    value={cmpStart}
                    onChange={(e) => setCmpStart(e.target.value)}
                    className="w-full h-[34px] px-2 bg-white border border-[#DADCE0] font-mono-num text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">Flight End</span>
                  <input
                    type="date"
                    value={cmpEnd}
                    onChange={(e) => setCmpEnd(e.target.value)}
                    className="w-full h-[34px] px-2 bg-white border border-[#DADCE0] font-mono-num text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">Pricing Model</span>
                  <select
                    value={cmpModel}
                    onChange={(e) => setCmpModel(e.target.value as CampaignPricingModel)}
                    className="w-full h-[34px] px-2 bg-white border border-[#DADCE0] text-xs"
                  >
                    <option value="flat_sponsorship">Flat Sponsorship</option>
                    <option value="cpm">CPM (Cost per 1K Impr.)</option>
                    <option value="cpc">CPC (Cost per Click)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">Budget (USD)</span>
                  <input
                    type="number"
                    min="0"
                    value={cmpBudget}
                    onChange={(e) => setCmpBudget(e.target.value)}
                    className="w-full h-[34px] px-2 bg-white border border-[#DADCE0] font-mono-num text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">Impression Goal</span>
                  <input
                    type="number"
                    min="1000"
                    value={cmpGoal}
                    onChange={(e) => setCmpGoal(e.target.value)}
                    className="w-full h-[34px] px-2 bg-white border border-[#DADCE0] font-mono-num text-xs"
                  />
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  <label className="space-y-1">
                    <span className="block text-[10px] font-semibold text-[#5F6368]">Daily Cap</span>
                    <input
                      type="number"
                      min="0"
                      value={cmpDailyCap}
                      onChange={(e) => setCmpDailyCap(e.target.value)}
                      className="w-full h-[34px] px-1.5 bg-white border border-[#DADCE0] font-mono-num text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[10px] font-semibold text-[#5F6368]">Freq/Sess</span>
                    <input
                      type="number"
                      min="1"
                      max="20"
                      value={cmpFreqCap}
                      onChange={(e) => setCmpFreqCap(e.target.value)}
                      className="w-full h-[34px] px-1.5 bg-white border border-[#DADCE0] font-mono-num text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[10px] font-semibold text-[#5F6368]">Priority</span>
                    <select
                      value={cmpPriority}
                      onChange={(e) => setCmpPriority(Number(e.target.value) as 1 | 2 | 3)}
                      className="w-full h-[34px] px-1 bg-white border border-[#DADCE0] font-mono-num text-xs"
                    >
                      <option value={1}>P1 Std</option>
                      <option value={2}>P2 Pref</option>
                      <option value={3}>P3 Excl</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <div className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">Assigned Slots</span>
                  <div className="flex flex-wrap gap-2">
                    {AD_SLOTS.map((slot) => (
                      <label key={slot.id} className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cmpSlots.includes(slot.id)}
                          onChange={() => toggleSlotCheckbox(slot.id)}
                        />
                        <span>{slot.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">Surfaces</span>
                  <div className="flex items-center gap-2.5">
                    {(['pwa', 'extension'] as AdSurface[]).map((sf) => (
                      <label key={sf} className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cmpSurfaces.includes(sf)}
                          onChange={() => toggleSurfaceCheckbox(sf)}
                        />
                        <span className="uppercase font-mono-num">{sf}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="h-[34px] px-4 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer"
              >
                Save Insertion Order
              </button>
            </form>
          )}

          <div className="space-y-2">
            {adsState.campaigns.map((campaign) => {
              const report = buildCampaignPerformanceReport(adsState, campaign.id);
              const adv = advertiserMap.get(campaign.advertiserId);
              if (!report || !adv) return null;
              const pct = Math.min(100, report.totals.goalProgressPercent);

              return (
                <div
                  key={campaign.id}
                  className="bg-white border border-[#DADCE0] p-3 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono-num text-[#5F6368]">
                        <span className="font-bold text-[#202124]">{campaign.orderCode}</span>
                        <span>·</span>
                        <span>{adv.name}</span>
                        <span>·</span>
                        <span>
                          {campaign.startDate} → {campaign.endDate}
                        </span>
                        <span>·</span>
                        <span
                          className="font-bold"
                          style={{
                            color:
                              campaign.status === 'active'
                                ? '#137333'
                                : campaign.status === 'scheduled'
                                  ? '#1967D2'
                                  : '#5F6368',
                          }}
                        >
                          {campaign.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-[#202124]">{campaign.name}</div>
                      <div className="text-[11px] text-[#5F6368] font-mono-num">
                        Budget ${campaign.budgetUsd.toLocaleString()} ({campaign.pricingModel.replace('_', ' ')}) ·
                        Priority P{campaign.priority} · Cap {campaign.frequencyCapPerSession}/sess ·{' '}
                        {campaign.slotIds.length} slot(s) · {campaign.targetSurfaces.join('+').toUpperCase()}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleSetCampaignStatus(
                            campaign.id,
                            campaign.status === 'active' ? 'paused' : 'active'
                          )
                        }
                        className="h-[28px] px-2 border border-[#DADCE0] bg-[#F8F9FA] hover:bg-[#E8EAED] text-[#202124] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {campaign.status === 'active' ? (
                          <>
                            <Pause className="w-3 h-3" /> Pause
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3" /> Activate
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPartnerReport(campaign.id, campaign.shareToken)}
                        className="h-[28px] px-2 bg-[#4285F4] hover:bg-[#3367D6] text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3 h-3" /> Report
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyPartnerLink(campaign)}
                        title="Copy read-only shareable Brand Partner Report URL"
                        className="h-[28px] px-2 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#202124] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" /> Share
                      </button>
                    </div>
                  </div>

                  {/* Pacing & Delivery Bar */}
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono-num text-[10px]">
                      <span className="text-[#202124] font-semibold">
                        {report.totals.impressions.toLocaleString()} /{' '}
                        {campaign.impressionGoal.toLocaleString()} impr ({report.totals.goalProgressPercent}%)
                      </span>
                      <span className="text-[#5F6368]">
                        {report.totals.clicks.toLocaleString()} clicks · CTR {report.totals.ctrPercent}% ·{' '}
                        <strong className="text-[#202124]">{report.totals.pacingStatus}</strong>
                      </span>
                    </div>
                    <div className="h-[5px] w-full bg-[#E8EAED]">
                      <div
                        className="h-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor:
                            report.totals.pacingStatus === 'Under-Pacing'
                              ? '#FBBC05'
                              : report.totals.pacingStatus === 'Paused'
                                ? '#5F6368'
                                : '#34A853',
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 2: ADVERTISERS / BRANDS */}
      {section === 'advertisers' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#202124]">Direct Brand Partners</div>
            <button
              type="button"
              onClick={() => setShowNewAdvertiser((v) => !v)}
              className="h-[30px] px-2.5 bg-[#34A853] hover:bg-[#2B8A44] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showNewAdvertiser ? 'Close Form' : 'Add Brand'}</span>
            </button>
          </div>

          {showNewAdvertiser && (
            <form
              onSubmit={handleCreateAdvertiser}
              className="bg-[#F8F9FA] border border-[#202124] p-3 space-y-2.5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={advName}
                  onChange={(e) => setAdvName(e.target.value)}
                  placeholder="Brand name (e.g. Kodo Minimal Desk)"
                  className="h-[34px] px-2.5 bg-white border border-[#DADCE0] text-xs"
                />
                <input
                  type="text"
                  value={advIndustry}
                  onChange={(e) => setAdvIndustry(e.target.value)}
                  placeholder="Industry (e.g. Workspace Hardware)"
                  className="h-[34px] px-2.5 bg-white border border-[#DADCE0] text-xs"
                />
                <input
                  type="text"
                  value={advContact}
                  onChange={(e) => setAdvContact(e.target.value)}
                  placeholder="Partner contact name"
                  className="h-[34px] px-2.5 bg-white border border-[#DADCE0] text-xs"
                />
                <input
                  type="email"
                  value={advEmail}
                  onChange={(e) => setAdvEmail(e.target.value)}
                  placeholder="partner@brand.com"
                  className="h-[34px] px-2.5 bg-white border border-[#DADCE0] text-xs"
                />
                <input
                  type="url"
                  value={advUrl}
                  onChange={(e) => setAdvUrl(e.target.value)}
                  placeholder="https://brand-website.com"
                  className="h-[34px] px-2.5 bg-white border border-[#DADCE0] text-xs"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={advMonogram}
                    onChange={(e) => setAdvMonogram(e.target.value)}
                    placeholder="Monogram (2-3)"
                    maxLength={3}
                    className="flex-1 h-[34px] px-2.5 bg-white border border-[#DADCE0] font-mono-num uppercase text-xs"
                  />
                  <input
                    type="color"
                    value={advColor}
                    onChange={(e) => setAdvColor(e.target.value)}
                    aria-label="Brand color"
                    className="w-[42px] h-[34px] bg-white border border-[#DADCE0] cursor-pointer"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="h-[34px] px-4 bg-[#202124] text-white text-xs font-bold cursor-pointer"
              >
                Save Brand Partner
              </button>
            </form>
          )}

          <div className="divide-y divide-[#DADCE0] border border-[#DADCE0] bg-white">
            {adsState.advertisers.map((adv) => {
              const cmpCount = adsState.campaigns.filter((c) => c.advertiserId === adv.id).length;
              return (
                <div key={adv.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 shrink-0 flex items-center justify-center font-mono-num text-xs font-bold text-white"
                      style={{ backgroundColor: adv.brandColor }}
                    >
                      {adv.monogram}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#202124] truncate">{adv.name}</div>
                      <div className="text-[11px] text-[#5F6368] truncate">
                        {adv.industry} · {adv.contactName || 'Partner'} ({adv.contactEmail || 'direct'}) ·{' '}
                        <span className="font-mono-num">{cmpCount} campaign(s)</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleAdvertiserStatus(adv.id)}
                    className={`h-[28px] px-2.5 border text-[10px] font-bold cursor-pointer ${
                      adv.status === 'active'
                        ? 'bg-[#E6F4EA] text-[#137333] border-[#34A853]'
                        : 'bg-[#F8F9FA] text-[#5F6368] border-[#DADCE0]'
                    }`}
                  >
                    {adv.status === 'active' ? 'ACTIVE' : 'PAUSED'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 3: CREATIVES & ZERO-TELEMETRY LIVE PREVIEW */}
      {section === 'creatives' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#202124]">Creative Assets &amp; UTM Links</div>
            <button
              type="button"
              onClick={() => setShowNewCreative((v) => !v)}
              className="h-[30px] px-2.5 bg-[#34A853] hover:bg-[#2B8A44] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showNewCreative ? 'Close Form' : 'New Creative'}</span>
            </button>
          </div>

          {showNewCreative && (
            <form
              onSubmit={handleCreateCreative}
              className="bg-[#F8F9FA] border border-[#202124] p-3 space-y-2.5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={crvCampaignId}
                  onChange={(e) => setCrvCampaignId(e.target.value)}
                  className="h-[34px] px-2 bg-white border border-[#DADCE0] text-xs"
                >
                  {adsState.campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.orderCode} · {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={crvSlotId}
                  onChange={(e) => setCrvSlotId(e.target.value as AdSlotId)}
                  className="h-[34px] px-2 bg-white border border-[#DADCE0] text-xs"
                >
                  {AD_SLOTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={crvHeadline}
                  onChange={(e) => setCrvHeadline(e.target.value)}
                  placeholder="Headline (max 64 chars)"
                  maxLength={64}
                  className="h-[34px] px-2.5 bg-white border border-[#DADCE0] text-xs"
                />
                <input
                  type="text"
                  value={crvSubcopy}
                  onChange={(e) => setCrvSubcopy(e.target.value)}
                  placeholder="Supporting copy (for native discovery slot)"
                  maxLength={110}
                  className="h-[34px] px-2.5 bg-white border border-[#DADCE0] text-xs"
                />
                <input
                  type="url"
                  value={crvUrl}
                  onChange={(e) => setCrvUrl(e.target.value)}
                  placeholder="https://partner.example/offer"
                  className="h-[34px] px-2.5 bg-white border border-[#DADCE0] text-xs"
                />
                <input
                  type="text"
                  value={crvUtmCampaign}
                  onChange={(e) => setCrvUtmCampaign(e.target.value)}
                  placeholder="utm_campaign slug (optional)"
                  className="h-[34px] px-2.5 bg-white border border-[#DADCE0] font-mono-num text-xs"
                />
                <div className="grid grid-cols-3 gap-1.5 sm:col-span-2">
                  <select
                    value={crvBadge}
                    onChange={(e) => setCrvBadge(e.target.value as AdDisclosureBadge)}
                    className="h-[34px] px-2 bg-white border border-[#DADCE0] font-mono-num text-xs"
                  >
                    <option value="SPONSORED">SPONSORED</option>
                    <option value="PARTNER">PARTNER</option>
                    <option value="DIRECT AD">DIRECT AD</option>
                  </select>
                  <input
                    type="text"
                    value={crvCta}
                    onChange={(e) => setCrvCta(e.target.value)}
                    placeholder="CTA label"
                    maxLength={20}
                    className="h-[34px] px-2.5 bg-white border border-[#DADCE0] text-xs"
                  />
                  <input
                    type="color"
                    value={crvAccent}
                    onChange={(e) => setCrvAccent(e.target.value)}
                    aria-label="CTA accent color"
                    className="w-full h-[34px] bg-white border border-[#DADCE0] cursor-pointer"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="h-[34px] px-4 bg-[#202124] text-white text-xs font-bold cursor-pointer"
              >
                Publish Creative
              </button>
            </form>
          )}

          {/* Zero-Telemetry Live Slot Preview */}
          {previewUnit && (
            <div className="border border-[#DADCE0] bg-[#F8F9FA] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num text-[#5F6368]">
                <span className="font-bold text-[#202124]">
                  ADMIN LIVE PREVIEW · {AD_SLOT_BY_ID[previewUnit.slotId].name} (0 impressions logged)
                </span>
                <span>{previewUnit.orderCode}</span>
              </div>
              <SponsorBanner
                slotId={previewUnit.slotId}
                surface={previewUnit.slotId === 'extension_footer_compact' ? 'extension' : 'pwa'}
                viewportBucket="desktop"
                adsState={adsState}
                visibility={{
                  showAds: true,
                  adFree: false,
                  reasonCode: 'FREE_TIER_AD_SUPPORTED',
                  reasonLabel: 'Admin preview',
                  evaluatedRole: 'free',
                  evaluatedTier: 'Free',
                }}
                previewUnit={previewUnit}
                onRecordEvent={() => {}}
                onOpenUpgrade={() => {}}
              />
            </div>
          )}

          <div className="divide-y divide-[#DADCE0] border border-[#DADCE0] bg-white">
            {adsState.creatives.map((crv) => {
              const cmp = adsState.campaigns.find((c) => c.id === crv.campaignId);
              const tracked = buildTrackedDestinationUrl(crv);
              return (
                <div key={crv.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 text-[10px] font-mono-num text-[#5F6368]">
                      <span className="font-bold text-[#202124]">{crv.badgeText}</span>
                      <span>·</span>
                      <span>{AD_SLOT_BY_ID[crv.slotId]?.name ?? crv.slotId}</span>
                      <span>·</span>
                      <span>{cmp?.orderCode ?? crv.campaignId}</span>
                    </div>
                    <div className="text-xs font-bold text-[#202124] truncate">{crv.headline}</div>
                    <div className="text-[10px] font-mono-num text-[#5F6368] truncate">{tracked}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewCreativeId(crv.id)}
                      className="h-[26px] px-2 border border-[#DADCE0] bg-[#F8F9FA] text-[10px] font-bold text-[#202124] cursor-pointer"
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCreative(crv.id)}
                      className={`h-[26px] px-2 border text-[10px] font-bold cursor-pointer ${
                        crv.status === 'active'
                          ? 'bg-[#E6F4EA] text-[#137333] border-[#34A853]'
                          : 'bg-white text-[#5F6368] border-[#DADCE0]'
                      }`}
                    >
                      {crv.status === 'active' ? 'ON' : 'PAUSED'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCreative(crv.id)}
                      aria-label={`Delete creative ${crv.headline}`}
                      className="h-[26px] w-[26px] flex items-center justify-center border border-[#DADCE0] text-[#EA4335] hover:bg-[#FCE8E6] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 4: AD SPOT GOVERNANCE & ENTITLEMENT POLICY */}
      {section === 'governance' && (
        <div className="space-y-3">
          {/* Governance Controls */}
          <div className="bg-white border border-[#DADCE0] p-3 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
              <ShieldCheck className="w-4 h-4 text-[#34A853]" />
              <span>AdSense-Guided Placement Governance (CLS = 0)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="p-2.5 bg-[#F8F9FA] border border-[#DADCE0] flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <div className="font-bold text-[#202124]">Direct Brand Ads Master Switch</div>
                  <div className="text-[11px] text-[#5F6368]">
                    Instantly enable or pause all direct brand placements
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={adsState.governance.adsEnabled}
                  onChange={(e) =>
                    handleUpdateGovernance(
                      { adsEnabled: e.target.checked },
                      `Master direct ads delivery ${e.target.checked ? 'enabled' : 'paused'}.`
                    )
                  }
                />
              </label>

              <label className="p-2.5 bg-[#F8F9FA] border border-[#DADCE0] flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <div className="font-bold text-[#202124]">Collapse Empty Slots Cleanly</div>
                  <div className="text-[11px] text-[#5F6368]">
                    Unmount container when no booked campaign matches
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={adsState.governance.collapseWhenEmpty}
                  onChange={(e) =>
                    handleUpdateGovernance(
                      {
                        collapseWhenEmpty: e.target.checked,
                        allowHouseUpgradeFallback: e.target.checked
                          ? false
                          : adsState.governance.allowHouseUpgradeFallback,
                      },
                      `Empty slot collapse set to ${e.target.checked}.`
                    )
                  }
                />
              </label>

              <label className="p-2.5 bg-[#F8F9FA] border border-[#DADCE0] flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <div className="font-bold text-[#202124]">House Pro Upgrade Fallback</div>
                  <div className="text-[11px] text-[#5F6368]">
                    Show subtle PinNote Pro strip only if Collapse is off
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={adsState.governance.allowHouseUpgradeFallback}
                  onChange={(e) =>
                    handleUpdateGovernance(
                      {
                        allowHouseUpgradeFallback: e.target.checked,
                        collapseWhenEmpty: e.target.checked
                          ? false
                          : adsState.governance.collapseWhenEmpty,
                      },
                      `House upgrade fallback ${e.target.checked ? 'enabled' : 'disabled'}.`
                    )
                  }
                />
              </label>

              <div className="p-2.5 bg-[#F8F9FA] border border-[#DADCE0] flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-[#202124]">MRC Viewability Dwell</div>
                  <div className="text-[11px] text-[#5F6368]">
                    Minimum visible duration before counting impression
                  </div>
                </div>
                <select
                  value={adsState.governance.minViewableMs}
                  onChange={(e) =>
                    handleUpdateGovernance(
                      { minViewableMs: Number(e.target.value) || 1000 },
                      `Set MRC viewability threshold to ${e.target.value}ms.`
                    )
                  }
                  className="h-[30px] px-2 bg-white border border-[#DADCE0] font-mono-num text-xs"
                >
                  <option value={1000}>1000ms</option>
                  <option value={1500}>1500ms</option>
                  <option value={2000}>2000ms</option>
                </select>
              </div>
            </div>
          </div>

          {/* Curated Ad Spot Registry */}
          <div className="bg-white border border-[#DADCE0] divide-y divide-[#DADCE0]">
            <div className="px-3 py-2 bg-[#F8F9FA] text-[11px] font-bold text-[#202124]">
              Limited Curated Ad Spot Inventory (Hard-Capped at 1 Slot / Viewport)
            </div>
            {AD_SLOTS.map((slot) => (
              <div key={slot.id} className="p-3 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#202124]">{slot.name}</span>
                  <span className="font-mono-num text-[10px] text-[#5F6368]">
                    {slot.id} · {slot.surface.toUpperCase()} · {slot.lockedHeightPx}px locked
                  </span>
                </div>
                <p className="m-0 text-[11px] text-[#5F6368]">{slot.placementSummary}</p>
                <div className="text-[10px] font-mono-num text-[#137333]">
                  AdSense Guidance: {slot.adsenseBestPracticeNote}
                </div>
              </div>
            ))}
          </div>

          {/* Ad-Visibility & Tier Entitlement Matrix */}
          <div className="bg-white border border-[#DADCE0] overflow-x-auto">
            <div className="px-3 py-2 bg-[#F8F9FA] border-b border-[#DADCE0] text-[11px] font-bold text-[#202124]">
              Enforced Ad-Visibility &amp; Tier Entitlement Rules (PWA + Chrome Extension)
            </div>
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-[#DADCE0] text-[#5F6368] bg-[#F8F9FA]">
                  <th className="px-3 py-2 font-semibold">Audience</th>
                  <th className="px-3 py-2 font-semibold">Tier</th>
                  <th className="px-3 py-2 font-semibold">Ad Experience</th>
                  <th className="px-3 py-2 font-semibold text-right">Max Slots</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DADCE0]">
                {AD_ENTITLEMENT_POLICY_MATRIX.map((row) => (
                  <tr key={row.audience}>
                    <td className="px-3 py-2 font-semibold text-[#202124]">{row.audience}</td>
                    <td className="px-3 py-2 font-mono-num text-[#5F6368]">{row.planTier}</td>
                    <td className="px-3 py-2 font-semibold">
                      <span
                        className={
                          row.maxSlotsPerScreen === 0 ? 'text-[#137333]' : 'text-[#202124]'
                        }
                      >
                        {row.adExperience}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono-num text-right text-[#202124]">
                      {row.maxSlotsPerScreen}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
