import React, { useMemo, useState } from 'react';
import { getUiTranslation } from '../../lib/uiTranslations';
import {
  BarChart2,
  Building2,
  Copy,
  Eye,
  FileSpreadsheet,
  LayoutGrid,
  Megaphone,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Sliders,
  ArrowDown,
  ArrowUp,
  Pencil,
  Power,
  Trash2,
} from 'lucide-react';
import type {
  AdCampaign,
  AdCreative,
  AdDisclosureBadge,
  AdGovernanceConfig,
  AdSurface,
  Advertiser,
  CampaignPricingModel,
  CampaignStatus,
  DirectAdsState,
  ServedAdUnit,
} from '../../types/ads';
import {
  AD_ENTITLEMENT_POLICY_MATRIX,
  MOUNTED_AD_SLOT_IDS,
  getAdSpotById,
  getAdSpots,
  isValidAdSpotId,
  normalizeAdSpots,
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

type AdsManagerSection = 'campaigns' | 'advertisers' | 'creatives' | 'spots' | 'governance';

interface AdminDirectAdsTabProps {
  locale?: 'vi' | 'en';
  initialSection?: AdsManagerSection;
  adsState: DirectAdsState;
  onUpdateAdsState: (next: DirectAdsState, auditAction: string, auditDetails: string) => void;
  onOpenPartnerReport: (campaignId: string, shareToken: string) => void;
  onToast: (msg: string) => void;
}

export const AdminDirectAdsTab: React.FC<AdminDirectAdsTabProps> = ({
  locale = 'vi',
  initialSection,
  adsState,
  onUpdateAdsState,
  onOpenPartnerReport,
  onToast,
}) => {
  const [section, setSection] = useState<AdsManagerSection>(initialSection ?? 'campaigns');
  const prevInitialSectionRef = React.useRef(initialSection);
  React.useEffect(() => {
    if (initialSection && prevInitialSectionRef.current !== initialSection) {
      setSection(initialSection);
    }
    prevInitialSectionRef.current = initialSection;
  }, [initialSection]);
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
  const [cmpSlots, setCmpSlots] = useState<string[]>([
    'footer_strip_320x50',
    'discovery_inline_card',
  ]);
  const [cmpSurfaces, setCmpSurfaces] = useState<AdSurface[]>(['pwa', 'extension']);

  // New Creative form state
  const [crvCampaignId, setCrvCampaignId] = useState(adsState.campaigns[0]?.id ?? '');
  const [crvSlotId, setCrvSlotId] = useState<string>('footer_strip_320x50');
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

  const managedSpots = useMemo(() => getAdSpots(adsState), [adsState.spots]);
  const spotById = useMemo(() => new Map(managedSpots.map((s) => [s.id, s])), [managedSpots]);
  const spotBindings = useMemo(() => {
    const map = new Map<string, { campaigns: number; creatives: number; impressions: number; clicks: number }>();
    for (const spot of managedSpots) {
      map.set(spot.id, {
        campaigns: adsState.campaigns.filter((c) => c.slotIds.includes(spot.id)).length,
        creatives: adsState.creatives.filter((c) => c.slotId === spot.id).length,
        impressions: adsState.dailyMetrics.filter((m) => m.slotId === spot.id).reduce((s, m) => s + m.impressions, 0),
        clicks: adsState.dailyMetrics.filter((m) => m.slotId === spot.id).reduce((s, m) => s + m.clicks, 0),
      });
    }
    return map;
  }, [managedSpots, adsState.campaigns, adsState.creatives, adsState.dailyMetrics]);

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
    onToast(`Đã sao chép URL Báo cáo hiệu quả thương hiệu có thể chia sẻ cho ${campaign.orderCode}.`);
  };

  const handleCreateAdvertiser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = advName.trim();
    const safeUrl = sanitizeAdUrl(advUrl);
    if (cleanName.length < 2) {
      onToast('Hãy nhập tên thương hiệu của nhà quảng cáo.');
      return;
    }
    if (!safeUrl) {
      onToast('URL website phải bắt đầu bằng https:// hoặc http://.');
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
    onToast(`Đã thêm đối tác thương hiệu "${created.name}".`);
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
      onToast('Hãy chọn nhà quảng cáo và nhập tên chiến dịch.');
      return;
    }
    if (cmpSlots.length === 0) {
      onToast('Hãy gán ít nhất một vị trí quảng cáo theo hướng dẫn AdSense.');
      return;
    }
    if (cmpEnd < cmpStart) {
      onToast('Ngày kết thúc chiến dịch phải từ ngày bắt đầu trở đi.');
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
    onToast(`Đã đặt chiến dịch ${created.orderCode} (${status}).`);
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
      onToast('Hãy tạo chiến dịch trước.');
      return;
    }
    if (crvHeadline.trim().length < 4) {
      onToast('Hãy nhập tiêu đề sáng tạo rõ ràng.');
      return;
    }
    if (!safeUrl) {
      onToast('URL đích phải bắt đầu bằng https:// hoặc http://.');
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
    onToast('Quảng cáo trực tiếp đã lưu và sẵn sàng hiển thị.');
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

  // --- AD Spot Manage (managed registry; system spots editable, never deletable) ---
  const isVi = locale === 'vi';
  const pick = (text: { vi: string; en: string }) => getUiTranslation(text.en) ?? text.vi;
  const [showNewSpot, setShowNewSpot] = useState(false);
  const [editingSpotId, setEditingSpotId] = useState<string | null>(null);
  const [spotForm, setSpotForm] = useState({
    id: '',
    name: '',
    surface: 'pwa' as AdSurface,
    lockedHeightPx: '62',
    dimensionsLabel: '',
    maxSlotsPerView: '1',
    allowedRoutes: '/',
    placementSummary: '',
    adsenseBestPracticeNote: '',
    priority: '99',
    status: 'active' as 'active' | 'paused',
  });
  const resetSpotForm = () =>
    setSpotForm({
      id: '',
      name: '',
      surface: 'pwa',
      lockedHeightPx: '62',
      dimensionsLabel: '',
      maxSlotsPerView: '1',
      allowedRoutes: '/',
      placementSummary: '',
      adsenseBestPracticeNote: '',
      priority: '99',
      status: 'active',
    });

  const commitSpots = (nextSpots: ReturnType<typeof normalizeAdSpots>, action: string, details: string) =>
    onUpdateAdsState({ ...adsState, spots: normalizeAdSpots(nextSpots) }, action, details);

  const handleToggleSpotStatus = (spotId: string) => {
    const target = spotById.get(spotId);
    if (!target) return;
    const nextStatus = target.status === 'active' ? 'paused' : 'active';
    commitSpots(
      managedSpots.map((s) => (s.id === spotId ? { ...s, status: nextStatus, updatedAt: new Date().toISOString() } : s)),
      'AD_SPOT_STATUS',
      isVi
        ? `Đặt vị trí quảng cáo "${target.name}" (${spotId}) thành ${nextStatus === 'active' ? 'đang bật' : 'tạm dừng'}.`
        : `Set ad spot "${target.name}" (${spotId}) to ${nextStatus}.`
    );
    onToast(
      isVi
        ? `Đã ${nextStatus === 'active' ? 'bật' : 'tạm dừng'} vị trí ${target.name}.`
        : `Ad spot ${target.name} ${nextStatus === 'active' ? 'enabled' : 'paused'}.`
    );
  };

  const handleMoveSpot = (spotId: string, dir: -1 | 1) => {
    const idx = managedSpots.findIndex((s) => s.id === spotId);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= managedSpots.length) return;
    const next = [...managedSpots];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    commitSpots(
      next.map((s, i) => ({ ...s, priority: i + 1 })),
      'AD_SPOT_REORDER',
      isVi ? `Đổi thứ tự vị trí quảng cáo "${moved.name}" lên/xuống.` : `Reordered ad spot "${moved.name}".`
    );
  };

  const handleDeleteSpot = (spotId: string) => {
    const target = spotById.get(spotId);
    if (!target || target.isSystem) return;
    if (spotBindings.get(spotId)?.campaigns) {
      onToast(
        isVi
          ? 'Không xoá được: vị trí đang được chiến dịch dùng. Hãy gỡ liên kết chiến dịch trước.'
          : 'Cannot delete: campaigns still reference this spot. Unlink them first.'
      );
      return;
    }
    commitSpots(
      managedSpots.filter((s) => s.id !== spotId),
      'AD_SPOT_DELETED',
      isVi ? `Đã xoá vị trí quảng cáo "${target.name}" (${spotId}).` : `Deleted ad spot "${target.name}" (${spotId}).`
    );
    onToast(isVi ? `Đã xoá vị trí ${target.name}.` : `Ad spot ${target.name} deleted.`);
  };

  const handleEditSpot = (spotId: string) => {
    const target = spotById.get(spotId);
    if (!target) return;
    setEditingSpotId(spotId);
    setSpotForm({
      id: target.id,
      name: target.name,
      surface: target.surface,
      lockedHeightPx: String(target.lockedHeightPx),
      dimensionsLabel: target.dimensionsLabel,
      maxSlotsPerView: String(target.maxSlotsPerView),
      allowedRoutes: target.allowedRoutes.join(', '),
      placementSummary: target.placementSummary,
      adsenseBestPracticeNote: target.adsenseBestPracticeNote,
      priority: String(target.priority),
      status: target.status,
    });
    setShowNewSpot(true);
  };

  const handleSaveSpot = (e: React.FormEvent) => {
    e.preventDefault();
    const id = spotForm.id.trim().toLowerCase();
    const name = spotForm.name.trim();
    if (!isValidAdSpotId(id)) {
      onToast(
        isVi
          ? 'Mã vị trí không hợp lệ: bắt đầu bằng chữ thường, chỉ gồm chữ số/gạch dưới, dài 3–48 ký tự.'
          : 'Invalid spot key: start with a lowercase letter, letters/digits/underscores only, 3–48 chars.'
      );
      return;
    }
    if (name.length < 3) {
      onToast(isVi ? 'Hãy nhập tên vị trí (ít nhất 3 ký tự).' : 'Enter a spot name (at least 3 characters).');
      return;
    }
    const existing = spotById.get(id);
    const parsedHeight = Number(spotForm.lockedHeightPx) || 62;
    const lockedHeightPx = Math.min(240, Math.max(40, Math.round(parsedHeight)));
    const routes = [
      ...new Set(
        spotForm.allowedRoutes
          .split(',')
          .map((r) => r.trim())
          .filter(Boolean)
      ),
    ].slice(0, 12);
    const spot = {
      id,
      name: name.slice(0, 64),
      surface: spotForm.surface,
      placementSummary: spotForm.placementSummary.trim().slice(0, 160) || name.slice(0, 160),
      dimensionsLabel: spotForm.dimensionsLabel.trim().slice(0, 80) || `${lockedHeightPx}px locked`,
      lockedHeightPx,
      maxSlotsPerView: Math.max(1, Math.min(3, Number(spotForm.maxSlotsPerView) || 1)),
      adsenseBestPracticeNote: spotForm.adsenseBestPracticeNote.trim().slice(0, 200),
      allowedRoutes: routes.length > 0 ? routes : ['/'],
      status: spotForm.status,
      priority: Math.max(1, Math.min(999, Number(spotForm.priority) || 99)),
      isSystem: existing?.isSystem === true,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const next = existing
      ? managedSpots.map((s) => (s.id === id ? spot : s))
      : [...managedSpots, spot];
    commitSpots(
      next,
      existing ? 'AD_SPOT_UPDATED' : 'AD_SPOT_CREATED',
      isVi
        ? `${existing ? 'Đã cập nhật' : 'Đã tạo'} vị trí quảng cáo "${name}" (${id}, ${spot.surface.toUpperCase()}, khoá ${lockedHeightPx}px, ${spot.status}).`
        : `${existing ? 'Updated' : 'Created'} ad spot "${name}" (${id}, ${spot.surface.toUpperCase()}, ${lockedHeightPx}px locked, ${spot.status}).`
    );
    onToast(
      isVi
        ? `${existing ? 'Đã cập nhật' : 'Đã tạo'} vị trí ${name}.`
        : `Ad spot ${name} ${existing ? 'updated' : 'created'}.`
    );
    setEditingSpotId(null);
    setShowNewSpot(false);
    resetSpotForm();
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

  const toggleSlotCheckbox = (slotId: string) => {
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
          <div className="text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'Đợt chạy đang hoạt động', en: 'Active Flights' })}</div>
          <div className="mt-0.5 font-mono-num text-base font-bold text-[#202124]">
            {summary.activeCampaigns}{' '}
            <span className="text-[11px] font-normal text-[#5F6368]">
              / {adsState.campaigns.length}
            </span>
          </div>
        </div>
        <div className="p-2.5">
          <div className="text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'Tổng lượt hiển thị', en: 'Total Impressions' })}</div>
          <div className="mt-0.5 font-mono-num text-base font-bold text-[#202124]">
            {summary.impressions.toLocaleString()}
          </div>
        </div>
        <div className="p-2.5">
          <div className="text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'Lượt nhấp · CTR tổng hợp', en: 'Clicks · Blended CTR' })}</div>
          <div className="mt-0.5 font-mono-num text-base font-bold text-[#4285F4]">
            {summary.clicks.toLocaleString()}{' '}
            <span className="text-[11px] text-[#5F6368]">({summary.ctr}%)</span>
          </div>
        </div>
        <div className="p-2.5">
          <div className="text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'Giá trị trực tiếp đã đặt trước', en: 'Booked Direct Value' })}</div>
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
              { id: 'spots', label: 'AD Spot Manage · Quản lý vị trí', icon: LayoutGrid },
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
            <span>{pick({ vi: 'Mở báo cáo đối tác', en: 'Open Partner Reports' })}</span>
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
              <div className="font-bold text-[#202124]">{pick({ vi: 'Đơn đặt tài trợ trực tiếp mới', en: 'New Direct Sponsorship Insertion Order' })}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'Đối tác thương hiệu', en: 'Brand Partner' })}</span>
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
                  <span className="block text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'Tên chiến dịch', en: 'Campaign Name' })}</span>
                  <input
                    type="text"
                    value={cmpName}
                    onChange={(e) => setCmpName(e.target.value)}
                    placeholder="Ví dụ: Ra mắt bàn làm việc Q1"
                    className="w-full h-[34px] px-2 bg-white border border-[#DADCE0] text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'Ngày bắt đầu đợt chạy', en: 'Flight Start' })}</span>
                  <input
                    type="date"
                    value={cmpStart}
                    onChange={(e) => setCmpStart(e.target.value)}
                    className="w-full h-[34px] px-2 bg-white border border-[#DADCE0] font-mono-num text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'Ngày kết thúc đợt chạy', en: 'Flight End' })}</span>
                  <input
                    type="date"
                    value={cmpEnd}
                    onChange={(e) => setCmpEnd(e.target.value)}
                    className="w-full h-[34px] px-2 bg-white border border-[#DADCE0] font-mono-num text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'Mô hình giá', en: 'Pricing Model' })}</span>
                  <select
                    value={cmpModel}
                    onChange={(e) => setCmpModel(e.target.value as CampaignPricingModel)}
                    className="w-full h-[34px] px-2 bg-white border border-[#DADCE0] text-xs"
                  >
                    <option value="flat_sponsorship">{pick({ vi: 'Tài trợ cố định', en: 'Flat Sponsorship' })}</option>
                    <option value="cpm">{pick({ vi: 'CPM (Chi phí mỗi 1.000 lượt hiển thị)', en: 'CPM (Cost per 1K Impr.)' })}</option>
                    <option value="cpc">{pick({ vi: 'CPC (Chi phí mỗi lượt nhấp)', en: 'CPC (Cost per Click)' })}</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'Ngân sách (USD)', en: 'Budget (USD)' })}</span>
                  <input
                    type="number"
                    min="0"
                    value={cmpBudget}
                    onChange={(e) => setCmpBudget(e.target.value)}
                    className="w-full h-[34px] px-2 bg-white border border-[#DADCE0] font-mono-num text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'Mục tiêu hiển thị', en: 'Impression Goal' })}</span>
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
                    <span className="block text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'Giới hạn mỗi ngày', en: 'Daily Cap' })}</span>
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
                      <option value={1}>{pick({ vi: 'P1 Tiêu chuẩn', en: 'P1 Std' })}</option>
                      <option value={2}>{pick({ vi: 'P2 Ưu tiên', en: 'P2 Pref' })}</option>
                      <option value={3}>{pick({ vi: 'P3 Độc quyền', en: 'P3 Excl' })}</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <div className="space-y-1">
                  <span className="block text-[10px] font-semibold text-[#5F6368]">{pick({ vi: 'Vị trí đã gán', en: 'Assigned Slots' })}</span>
                  <div className="flex flex-wrap gap-2">
                    {managedSpots.map((slot) => (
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
                        title="Sao chép URL Báo cáo đối tác thương hiệu chỉ đọc có thể chia sẻ"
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
            <div className="text-xs font-bold text-[#202124]">{pick({ vi: 'Đối tác thương hiệu trực tiếp', en: 'Direct Brand Partners' })}</div>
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
                  placeholder="Tên thương hiệu (ví dụ: Kodo Minimal Desk)"
                  className="h-[34px] px-2.5 bg-white border border-[#DADCE0] text-xs"
                />
                <input
                  type="text"
                  value={advIndustry}
                  onChange={(e) => setAdvIndustry(e.target.value)}
                  placeholder="Ngành hàng (ví dụ: Phần cứng văn phòng)"
                  className="h-[34px] px-2.5 bg-white border border-[#DADCE0] text-xs"
                />
                <input
                  type="text"
                  value={advContact}
                  onChange={(e) => setAdvContact(e.target.value)}
                  placeholder="Tên người liên hệ đối tác"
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
                    placeholder="Ký hiệu chữ (2-3)"
                    maxLength={3}
                    className="flex-1 h-[34px] px-2.5 bg-white border border-[#DADCE0] font-mono-num uppercase text-xs"
                  />
                  <input
                    type="color"
                    value={advColor}
                    onChange={(e) => setAdvColor(e.target.value)}
                    aria-label="Màu thương hiệu"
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
            <div className="text-xs font-bold text-[#202124]">{pick({ vi: 'Tài nguyên sáng tạo & liên kết UTM', en: 'Creative Assets & UTM Links' })}</div>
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
                  onChange={(e) => setCrvSlotId(e.target.value)}
                  className="h-[34px] px-2 bg-white border border-[#DADCE0] text-xs"
                >
                  {managedSpots.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={crvHeadline}
                  onChange={(e) => setCrvHeadline(e.target.value)}
                  placeholder="Tiêu đề (tối đa 64 ký tự)"
                  maxLength={64}
                  className="h-[34px] px-2.5 bg-white border border-[#DADCE0] text-xs"
                />
                <input
                  type="text"
                  value={crvSubcopy}
                  onChange={(e) => setCrvSubcopy(e.target.value)}
                  placeholder="Nội dung hỗ trợ (cho vị trí khám phá gốc)"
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
                  placeholder="slug utm_campaign (không bắt buộc)"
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
                    <option value="DIRECT AD">{pick({ vi: 'QUẢNG CÁO TRỰC TIẾP', en: 'DIRECT AD' })}</option>
                  </select>
                  <input
                    type="text"
                    value={crvCta}
                    onChange={(e) => setCrvCta(e.target.value)}
                    placeholder="Nhãn CTA"
                    maxLength={20}
                    className="h-[34px] px-2.5 bg-white border border-[#DADCE0] text-xs"
                  />
                  <input
                    type="color"
                    value={crvAccent}
                    onChange={(e) => setCrvAccent(e.target.value)}
                    aria-label="Màu nhấn CTA"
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
                  ADMIN LIVE PREVIEW · {spotById.get(previewUnit.slotId)?.name ?? previewUnit.slotId} (0 impressions logged)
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
                      <span>{spotById.get(crv.slotId)?.name ?? crv.slotId}</span>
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
                      aria-label={`Xoá quảng cáo ${crv.headline}`}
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

      {/* SECTION: AD SPOT MANAGE — quản lý vị trí quảng cáo */}
      {section === 'spots' && (
        <div className="space-y-3">
          <div className="bg-white border border-[#DADCE0] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
                <LayoutGrid className="w-4 h-4 text-[#4285F4]" />
                <span>
                  AD Spot Manage
                  <span className="block text-[9px] font-medium text-[#5F6368]">
                    Ad spots: id, surface, locked height (CLS = 0), routes, status, priority and campaign bindings
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingSpotId(null);
                  resetSpotForm();
                  setShowNewSpot((v) => !v);
                }}
                className="min-h-[44px] px-3 bg-[#202124] hover:bg-[#3C4043] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isVi ? 'Tạo vị trí mới' : 'New ad spot'}</span>
              </button>
            </div>
            <p className="m-0 text-[11px] text-[#5F6368] leading-relaxed">
              {isVi
                ? 'Vị trí hệ thống (footer/discovery/extension) đã có vùng hiển thị thật và không xoá được. Vị trí mới quản lý được ngay trong Admin nhưng chỉ phát quảng cáo khi đang bật VÀ đã gắn vùng hiển thị `SponsorBanner` vào route thật — chiều cao khoá đổi sẽ áp dụng cho vùng hiển thị đã gắn (CLS = 0).'
                : 'System placements (footer/discovery/extension) already have a mounted surface and cannot be deleted. New spots are manageable in Admin immediately but only serve when active AND mounted via `SponsorBanner` on a real route — locked-height edits apply to mounted surfaces (CLS = 0).'}
            </p>

            {showNewSpot && (
              <form
                onSubmit={handleSaveSpot}
                className="border border-[#DADCE0] bg-[#F8F9FA] p-3 space-y-2.5"
              >
                <div className="text-xs font-bold text-[#202124]">
                  {editingSpotId
                    ? isVi
                      ? `Sửa vị trí · ${editingSpotId}`
                      : `Edit spot · ${editingSpotId}`
                    : isVi
                      ? 'Tạo vị trí quảng cáo mới'
                      : 'Create a new ad spot'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="space-y-1 block">
                    <span className="block text-[10px] font-bold text-[#5F6368]">
                      {isVi ? 'Mã vị trí (slot id)' : 'Slot ID'}
                    </span>
                    <input
                      type="text"
                      value={spotForm.id}
                      disabled={Boolean(editingSpotId)}
                      onChange={(e) => setSpotForm((f) => ({ ...f, id: e.target.value.toLowerCase() }))}
                      placeholder="workspace_header_strip"
                      className="w-full min-h-[44px] px-2.5 bg-white border border-[#DADCE0] font-mono-num tabular-nums text-xs text-[#202124] disabled:opacity-60"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="block text-[10px] font-bold text-[#5F6368]">
                      {isVi ? 'Tên vị trí' : 'Spot name'}
                    </span>
                    <input
                      type="text"
                      value={spotForm.name}
                      onChange={(e) => setSpotForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder={isVi ? 'Dải tài trợ đầu workspace' : 'Workspace header sponsor strip'}
                      maxLength={64}
                      className="w-full min-h-[44px] px-2.5 bg-white border border-[#DADCE0] text-xs text-[#202124]"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="block text-[10px] font-bold text-[#5F6368]">{isVi ? 'Bề mặt' : 'Surface'}</span>
                    <select
                      value={spotForm.surface}
                      onChange={(e) => setSpotForm((f) => ({ ...f, surface: e.target.value as AdSurface }))}
                      className="w-full min-h-[44px] px-2 bg-white border border-[#DADCE0] text-xs font-mono-num text-[#202124]"
                    >
                      <option value="pwa">pwa</option>
                      <option value="extension">extension</option>
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="block text-[10px] font-bold text-[#5F6368]">
                      {isVi ? 'Chiều cao khoá (px, 40–240)' : 'Locked height (px, 40–240)'}
                    </span>
                    <input
                      type="number"
                      min={40}
                      max={240}
                      value={spotForm.lockedHeightPx}
                      onChange={(e) => setSpotForm((f) => ({ ...f, lockedHeightPx: e.target.value }))}
                      className="w-full min-h-[44px] px-2.5 bg-white border border-[#DADCE0] font-mono-num tabular-nums text-xs text-[#202124]"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="block text-[10px] font-bold text-[#5F6368]">
                      {isVi ? 'Kích thước hiển thị' : 'Dimensions label'}
                    </span>
                    <input
                      type="text"
                      value={spotForm.dimensionsLabel}
                      onChange={(e) => setSpotForm((f) => ({ ...f, dimensionsLabel: e.target.value }))}
                      placeholder="320×50 (390px)"
                      maxLength={80}
                      className="w-full min-h-[44px] px-2.5 bg-white border border-[#DADCE0] font-mono-num text-xs text-[#202124]"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="block text-[10px] font-bold text-[#5F6368]">
                      {isVi ? 'Route đích (cách nhau dấu phẩy)' : 'Allowed routes (comma-separated)'}
                    </span>
                    <input
                      type="text"
                      value={spotForm.allowedRoutes}
                      onChange={(e) => setSpotForm((f) => ({ ...f, allowedRoutes: e.target.value }))}
                      placeholder="/, /templates"
                      className="w-full min-h-[44px] px-2.5 bg-white border border-[#DADCE0] font-mono-num text-xs text-[#202124]"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="block text-[10px] font-bold text-[#5F6368]">
                      {isVi ? 'Quy tắc AdSense guidance' : 'AdSense guidance note'}
                    </span>
                    <input
                      type="text"
                      value={spotForm.adsenseBestPracticeNote}
                      onChange={(e) => setSpotForm((f) => ({ ...f, adsenseBestPracticeNote: e.target.value }))}
                      maxLength={200}
                      className="w-full min-h-[44px] px-2.5 bg-white border border-[#DADCE0] text-xs text-[#202124]"
                    />
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-1 block">
                      <span className="block text-[10px] font-bold text-[#5F6368]">{isVi ? 'Thứ tự' : 'Priority'}</span>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={spotForm.priority}
                        onChange={(e) => setSpotForm((f) => ({ ...f, priority: e.target.value }))}
                        className="w-full min-h-[44px] px-2 bg-white border border-[#DADCE0] font-mono-num tabular-nums text-xs text-[#202124]"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="block text-[10px] font-bold text-[#5F6368]">Max/view</span>
                      <input
                        type="number"
                        min={1}
                        max={3}
                        value={spotForm.maxSlotsPerView}
                        onChange={(e) => setSpotForm((f) => ({ ...f, maxSlotsPerView: e.target.value }))}
                        className="w-full min-h-[44px] px-2 bg-white border border-[#DADCE0] font-mono-num tabular-nums text-xs text-[#202124]"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="block text-[10px] font-bold text-[#5F6368]">{isVi ? 'Trạng thái' : 'Status'}</span>
                      <select
                        value={spotForm.status}
                        onChange={(e) => setSpotForm((f) => ({ ...f, status: e.target.value as 'active' | 'paused' }))}
                        className="w-full min-h-[44px] px-2 bg-white border border-[#DADCE0] text-xs font-mono-num text-[#202124]"
                      >
                        <option value="active">{isVi ? 'Đang bật' : 'Active'}</option>
                        <option value="paused">{isVi ? 'Tạm dừng' : 'Paused'}</option>
                      </select>
                    </label>
                  </div>
                  <label className="space-y-1 block sm:col-span-2">
                    <span className="block text-[10px] font-bold text-[#5F6368]">
                      {isVi ? 'Mô tả vị trí' : 'Placement summary'}
                    </span>
                    <input
                      type="text"
                      value={spotForm.placementSummary}
                      onChange={(e) => setSpotForm((f) => ({ ...f, placementSummary: e.target.value }))}
                      maxLength={160}
                      className="w-full min-h-[44px] px-2.5 bg-white border border-[#DADCE0] text-xs text-[#202124]"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    className="min-h-[44px] px-3.5 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer"
                  >
                    {editingSpotId ? (isVi ? 'Lưu thay đổi' : 'Save changes') : isVi ? 'Tạo vị trí' : 'Create spot'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewSpot(false);
                      setEditingSpotId(null);
                      resetSpotForm();
                    }}
                    className="min-h-[44px] px-3 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#202124] text-xs font-bold cursor-pointer"
                  >
                    {isVi ? 'Huỷ' : 'Cancel'}
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              {managedSpots.map((spot, idx) => {
                const binding = spotBindings.get(spot.id) ?? { campaigns: 0, creatives: 0, impressions: 0, clicks: 0 };
                const mounted = MOUNTED_AD_SLOT_IDS.has(spot.id);
                return (
                  <div key={spot.id} className="border border-[#DADCE0] bg-white p-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#202124] min-w-0 truncate">
                        <span className="font-mono-num tabular-nums text-[#5F6368]">#{spot.priority} </span>
                        {spot.name}
                        {spot.isSystem && (
                          <span className="ml-1.5 px-1 py-px bg-[#F8F9FA] border border-[#DADCE0] font-mono-num text-[9px] font-bold text-[#5F6368]">
                            {isVi ? 'HỆ THỐNG' : 'SYSTEM'}
                          </span>
                        )}
                      </span>
                      <span
                        className={`font-mono-num tabular-nums text-[10px] font-bold ${
                          spot.status === 'active' ? 'text-[#137333]' : 'text-[#B06000]'
                        }`}
                      >
                        {spot.status === 'active' ? (isVi ? 'ĐANG BẬT' : 'ACTIVE') : isVi ? 'TẠM DỪNG' : 'PAUSED'}
                      </span>
                    </div>
                    <div className="font-mono-num tabular-nums text-[10px] text-[#5F6368] break-all">
                      {spot.id} · {spot.surface.toUpperCase()} · {spot.lockedHeightPx}px locked · {spot.dimensionsLabel}
                    </div>
                    <p className="m-0 text-[11px] text-[#5F6368] leading-relaxed">{spot.placementSummary}</p>
                    <div className="text-[10px] font-mono-num break-all text-[#5F6368]">
                      {spot.allowedRoutes.join(' · ')}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono-num tabular-nums text-[11px] text-[#5F6368]">
                      <span>
                        {isVi ? 'Chiến dịch' : 'Campaigns'}: <strong className="text-[#202124]">{binding.campaigns}</strong>
                      </span>
                      <span>
                        {isVi ? 'Mẫu quảng cáo' : 'Creatives'}: <strong className="text-[#202124]">{binding.creatives}</strong>
                      </span>
                      <span>
                        {isVi ? 'Hiển thị' : 'Impressions'}: <strong className="text-[#202124]">{binding.impressions.toLocaleString()}</strong>
                      </span>
                      <span>
                        {isVi ? 'Nhấp' : 'Clicks'}: <strong className="text-[#202124]">{binding.clicks.toLocaleString()}</strong>
                      </span>
                    </div>
                    <div
                      className={`text-[10px] font-bold ${mounted ? 'text-[#137333]' : 'text-[#B06000]'}`}
                    >
                      {mounted
                        ? isVi
                          ? 'Đã gắn vùng hiển thị thật (SponsorBanner).'
                          : 'Mounted surface present (SponsorBanner).'
                        : isVi
                          ? 'Chưa gắn vùng hiển thị — chưa phát quảng cáo dù đang bật.'
                          : 'No mounted surface yet — will not serve even when active.'}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleToggleSpotStatus(spot.id)}
                        className={`min-h-[44px] px-2.5 border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                          spot.status === 'active'
                            ? 'bg-white text-[#B06000] border-[#DADCE0] hover:border-[#B06000]'
                            : 'bg-[#E6F4EA] text-[#137333] border-[#34A853]'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>
                          {spot.status === 'active' ? (isVi ? 'Tạm dừng' : 'Pause') : isVi ? 'Bật lại' : 'Enable'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditSpot(spot.id)}
                        className="min-h-[44px] px-2.5 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#202124] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{isVi ? 'Sửa' : 'Edit'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveSpot(spot.id, -1)}
                        disabled={idx === 0}
                        aria-label={isVi ? 'Đưa lên' : 'Move up'}
                        className="min-h-[44px] w-[44px] flex items-center justify-center border border-[#DADCE0] bg-white text-[#202124] cursor-pointer disabled:opacity-40"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveSpot(spot.id, 1)}
                        disabled={idx === managedSpots.length - 1}
                        aria-label={isVi ? 'Đưa xuống' : 'Move down'}
                        className="min-h-[44px] w-[44px] flex items-center justify-center border border-[#DADCE0] bg-white text-[#202124] cursor-pointer disabled:opacity-40"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      {!spot.isSystem && (
                        <button
                          type="button"
                          onClick={() => handleDeleteSpot(spot.id)}
                          aria-label={`${isVi ? 'Xoá' : 'Delete'} ${spot.name}`}
                          className="min-h-[44px] w-[44px] flex items-center justify-center border border-[#DADCE0] text-[#EA4335] hover:bg-[#FCE8E6] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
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
              <span>{pick({ vi: 'Quản trị bố trí theo hướng dẫn AdSense (CLS = 0)', en: 'AdSense-Guided Placement Governance (CLS = 0)' })}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="p-2.5 bg-[#F8F9FA] border border-[#DADCE0] flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <div className="font-bold text-[#202124]">{pick({ vi: 'Công tắc chính quảng cáo thương hiệu trực tiếp', en: 'Direct Brand Ads Master Switch' })}</div>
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
                  <div className="font-bold text-[#202124]">{pick({ vi: 'Thu gọn vị trí trống gọn gàng', en: 'Collapse Empty Slots Cleanly' })}</div>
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
                  <div className="font-bold text-[#202124]">{pick({ vi: 'Dự phòng nâng cấp Pro nội bộ', en: 'House Pro Upgrade Fallback' })}</div>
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
                  <div className="font-bold text-[#202124]">{pick({ vi: 'Thời gian hiển thị đạt chuẩn MRC', en: 'MRC Viewability Dwell' })}</div>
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
              {isVi ? 'Kho vị trí quảng cáo đã quản lý (tối đa 1 vị trí/khung nhìn) — sửa tại tab AD Spot Manage' : 'Managed ad spot inventory (hard-capped at 1 slot / viewport) — edit in the AD Spot Manage tab'}
            </div>
            {managedSpots.map((slot) => (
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
                  <th className="px-3 py-2 font-semibold">{pick({ vi: 'Trải nghiệm quảng cáo', en: 'Ad Experience' })}</th>
                  <th className="px-3 py-2 font-semibold text-right">{pick({ vi: 'Số vị trí tối đa', en: 'Max Slots' })}</th>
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
