import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  CreditCard,
  LayoutGrid,
  Feather,
  FileCode2,
  History,
  KeyRound,
  Link2,
  ListChecks,
  Lock,
  BadgePercent,
  Megaphone,
  Network,
  Newspaper,
  Palette,
  Plus,
  Search,
  Lightbulb,
  ShieldCheck,
  Sliders,
  Users,
  Languages,} from 'lucide-react';
import type {
  AdminStoreState,
  AnalyticsConfig,
  AuditLogEntry,
  BrandingKitContent,
  BrandingKitPost,
  ChangelogEntry,
  TechBlogPostEntry,
  PromoCodeEntry,
  FeatureFlags,
  GameEconomyConfig,
  NoticeEntry,
  PaymentOrder,
  PlanTier,
  TechNoteEntry,
  UserRole,
} from '../types/admin';
import { AdminPaymentsTab, AdminUsersTab } from './admin/AdminUsersPayments';
import { AdminAnalyticsPanel } from './admin/AdminAnalyticsPanel';
import {
  AdminChangelogTab,
  AdminOpsTab,
} from './admin/AdminChangelogTechOps';
import { AdminInternalChangelogTab } from './admin/AdminInternalChangelogTab';
import { AdminInternalTechblogTab } from './admin/AdminInternalTechblogTab';
import {
  AdminContentStudioTab,
  type ContentStudioSection,
} from './admin/AdminContentStudioTab';
import { AdminApiOpsTab } from './admin/AdminApiOpsTab';
import { AdminTechBlogTab } from './admin/AdminTechBlogTab';
import { AdminSitemapTab } from './admin/AdminSitemapTab';
import { AdminSeoInsightsTab } from './admin/AdminSeoInsightsTab';
import { AdminRouteTrackingTab } from './admin/AdminRouteTrackingTab';
import { AdminMonetizationFunnelTab } from './admin/AdminMonetizationFunnelTab';
import { AdminRevenuePolarTab } from './admin/AdminRevenuePolarTab';
import { AdminI18nSyncTab } from './admin/AdminI18nSyncTab';
import { trackAdminVietQrCheckoutComplete } from '../lib/monetizationTracking';
import { AdminPromoCodesTab } from './admin/AdminPromoCodesTab';
import { ArchitectureSitemapView } from './ArchitectureSitemapView';
import { getUiTranslation, getUiConfig } from '../lib/uiTranslations';
import type { NavTab } from '../types/notes';
import type { MenuVisitsMap } from '../lib/seoInsights';
import { AdminDirectAdsTab } from './admin/AdminDirectAdsTab';
import { ReceiptModal } from './ReceiptModal';
import { GoogleSignInButton } from './GoogleSignInButton';
import type { GoogleUserProfile } from '../lib/googleAuth';
import type { AdminUserApiOverride, PaidApiStateSnapshot } from '../types/api';
import type { DirectAdsState } from '../types/ads';
import type { GuideDownloadAnalyticsSummary } from '../types/userGuide';

type AdminPillarId = 'content-studio' | 'api-dashboard' | 'people' | 'ads-ops';
type ContentSubView = 'studio' | 'changelog' | 'internal-changelog' | 'internal-techblog' | 'tech-notes' | 'tech-blog' | 'sitemap' | 'promo-codes';
type ApiSubView = 'api-ops' | 'analytics' | 'audit' | 'seo-insights' | 'route-tracking' | 'architecture' | 'funnel' | 'revenue' | 'i18n';
type PeopleSubView = 'users' | 'payments';
type AdsOpsSubView = 'ads' | 'ad-spots' | 'ops';

interface AdminZoneViewProps {
  role: UserRole;
  googleProfile: GoogleUserProfile | null;
  /** Global silent role store (App pre-check): verdict already resolved. */
  roleReady?: boolean;
  roleIsAdmin?: boolean;
  authLoading?: boolean;
  onSignInGoogle: () => void;
  adminState: AdminStoreState;
  initialSection?: 'studio-notices' | 'studio-press' | 'studio-branding' | 'api-dashboard' | null;
  onConsumeInitialSection?: () => void;
  onChangeUserPlan: (userId: string, tier: PlanTier) => void;
  onRevokeUserEntitlement: (userId: string) => void;
  onGrantLabubu: (userId: string) => void;
  onToggleUserLock: (userId: string) => void;
  onQuickGrantEmail: (email: string, tier: PlanTier, googleSub?: string) => void;
  onApproveOrder: (orderId: string, adminNote?: string) => PaymentOrder | null;
  onRejectOrder: (orderId: string, adminNote?: string) => void;
  onRevokeOrder: (orderId: string, adminNote?: string) => void;
  onSaveAnalyticsConfig: (config: AnalyticsConfig) => void;
  onGenerateChangelogDraft: () => void;
  onUpdateChangelog: (id: string, patch: Partial<ChangelogEntry>) => void;
  onPublishChangelog: (id: string) => void;
  onUnpublishChangelog: (id: string) => void;
  onDeleteChangelog: (id: string) => void;
  onAddNotice: (notice: Omit<NoticeEntry, 'id'>) => void;
  onUpdateNotice: (id: string, patch: Partial<NoticeEntry>) => void;
  onToggleNoticePin: (id: string) => void;
  onDeleteNotice: (id: string) => void;
  onUpdateBrandingKit: (patch: Partial<BrandingKitContent>) => void;
  onAddBrandingPost: (post: Omit<BrandingKitPost, 'id'>) => void;
  onUpdateBrandingPost: (id: string, patch: Partial<BrandingKitPost>) => void;
  onDeleteBrandingPost: (id: string) => void;
  onOpenNoticesSection: (noticeId?: string) => void;
  onOpenBrandingPage: () => void;
  onOpenUserGuide: () => void;
  /** Navigate to a top-level app tab (used by the pinned demographics/traffic shortcuts). */
  onOpenTab?: (tab: NavTab) => void;
  onAddTechNote: (note: Omit<TechNoteEntry, 'id'>) => void;
  onAddTechBlogPost: (post: Omit<TechBlogPostEntry, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateTechBlogPost: (id: string, patch: Partial<TechBlogPostEntry>) => void;
  onPublishTechBlogPost: (id: string) => void;
  onUnpublishTechBlogPost: (id: string) => void;
  onDeleteTechBlogPost: (id: string) => void;
  onPreviewTechBlogPost: (slug: string) => void;
  onCreatePromoCode: (code: Omit<PromoCodeEntry, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onExtendPromoCode: (id: string, extraDays: number) => void;
  onRevokePromoCode: (id: string) => void;
  /** Reports the current admin trail segment up to the global Smart Breadcrumb. */
  onAdminTrailChange?: (segment: { vi: string; en: string } | null) => void;
  /** This-device navigation telemetry for SEO insights (menu visits + blog reads). */
  menuVisits?: MenuVisitsMap;
  blogVisits?: Record<string, number>;
  /** Deep-link slug under /admin/* (e.g. 'sitemap' from /admin/sitemap). */
  initialAdminSlug?: string | null;
  onToggleFeatureFlag: (flag: keyof FeatureFlags) => void;
  onUpdateEconomy: (economy: GameEconomyConfig) => void;
  onImportFullState: (next: AdminStoreState) => void;
  onOpenPublicChangelog: () => void;
  onBackToWorkspace: () => void;
  onToast: (msg: string) => void;
  apiOpsState: PaidApiStateSnapshot;
  guideDownloads: GuideDownloadAnalyticsSummary;
  onRefreshGuideDownloads: () => void;
  onUpdateUserApiOverride: (
    googleSub: string,
    userEmail: string,
    patch: Partial<
      Pick<
        AdminUserApiOverride,
        | 'apiSuspended'
        | 'customMonthlyQuota'
        | 'customRateLimitPerMinute'
        | 'bonusCredits'
        | 'activeAddOns'
        | 'note'
      >
    >
  ) => void;
  onForceRevokeApiKey: (keyId: string) => void;
  locale?: 'vi' | 'en';
  directAdsState: DirectAdsState;
  onUpdateDirectAdsState: (next: DirectAdsState, auditAction: string, auditDetails: string) => void;
  onOpenPartnerReport: (campaignId: string, shareToken: string) => void;
}

export const AdminZoneView: React.FC<AdminZoneViewProps> = ({
  locale = 'vi',
  role,
  googleProfile,
  roleReady,
  roleIsAdmin,
  authLoading = false,
  onSignInGoogle,
  adminState,
  initialSection = null,
  onConsumeInitialSection,
  onChangeUserPlan,
  onRevokeUserEntitlement,
  onGrantLabubu,
  onToggleUserLock,
  onQuickGrantEmail,
  onApproveOrder,
  onRejectOrder,
  onRevokeOrder,
  onSaveAnalyticsConfig,
  onGenerateChangelogDraft,
  onUpdateChangelog,
  onPublishChangelog,
  onUnpublishChangelog,
  onDeleteChangelog,
  onAddNotice,
  onUpdateNotice,
  onToggleNoticePin,
  onDeleteNotice,
  onUpdateBrandingKit,
  onAddBrandingPost,
  onUpdateBrandingPost,
  onDeleteBrandingPost,
  onOpenNoticesSection,
  onOpenBrandingPage,
  onOpenUserGuide,
  onOpenTab,
  onAddTechNote,
  onAddTechBlogPost,
  onUpdateTechBlogPost,
  onPublishTechBlogPost,
  onUnpublishTechBlogPost,
  onDeleteTechBlogPost,
  onPreviewTechBlogPost,
  onCreatePromoCode,
  onExtendPromoCode,
  onRevokePromoCode,
  onAdminTrailChange,
  menuVisits,
  blogVisits,
  initialAdminSlug,
  onToggleFeatureFlag,
  onUpdateEconomy,
  onImportFullState,
  onOpenPublicChangelog,
  onBackToWorkspace,
  onToast,
  apiOpsState,
  guideDownloads,
  onRefreshGuideDownloads,
  onUpdateUserApiOverride,
  onForceRevokeApiKey,
  directAdsState,
  onUpdateDirectAdsState,
  onOpenPartnerReport,
}) => {
  // Admin Zone: chế độ ngôn ngữ theo cấu hình D1 (mặc định ép VI; 'follow' = theo locale người dùng).
  locale = getUiConfig().adminMode === 'follow' ? locale : 'vi';
  const [activePillar, setActivePillar] = useState<AdminPillarId>(() =>
    initialSection === 'api-dashboard' ? 'api-dashboard' : 'content-studio'
  );
  const [contentView, setContentView] = useState<ContentSubView>('studio');
  const [studioSection, setStudioSection] = useState<ContentStudioSection>(() =>
    initialSection === 'studio-press'
      ? 'press'
      : initialSection === 'studio-branding'
        ? 'branding'
        : 'notices'
  );
  // Apply (and immediately consume) deep-link sections such as
  // "Edit Branding Kit" from /branding-identity, so revisiting /admin later
  // always lands on the default studio instead of a stale sub-tab.
  useEffect(() => {
    if (!initialSection) return;
    if (initialSection === 'api-dashboard') {
      setActivePillar('api-dashboard');
    } else {
      setActivePillar('content-studio');
      setContentView('studio');
      setStudioSection(
        initialSection === 'studio-press'
          ? 'press'
          : initialSection === 'studio-branding'
            ? 'branding'
            : 'notices'
      );
    }
    onConsumeInitialSection?.();
    // onConsumeInitialSection is intentionally applied once per section change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSection]);

  const [quickCreateNonce, setQuickCreateNonce] = useState(0);
  const [apiView, setApiView] = useState<ApiSubView>('api-ops');
  const [peopleView, setPeopleView] = useState<PeopleSubView>('users');
  const [adsOpsView, setAdsOpsView] = useState<AdsOpsSubView>('ads');
  const [internalTechblogPostSlug, setInternalTechblogPostSlug] = useState<string | null>(null);
  const [adminSearch, setAdminSearch] = useState('');
  // Single-locale rendering (Vietnamese default) — never stacked VI+EN.
  const pick = useCallback((vi: string, en: string) => getUiTranslation(en) ?? vi, [locale]);
  const stripDiacritics = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

  // Deep links: /admin/<slug> -> pillar + sub-view (also honours back/forward).
  const pushAdminSlug = useCallback((slug: string) => {
    try {
      const base = import.meta.env.BASE_URL || '/';
      window.history.pushState({}, '', `${base.endsWith('/') ? base : `${base}/`}admin/${slug}`);
    } catch {
      // Ignore restricted history API contexts
    }
  }, []);

  useEffect(() => {
    // Deep link Nhật kí lập trình: /admin/internal-techblog[/<post-slug>]
    if (initialAdminSlug?.startsWith('internal-techblog')) {
      setActivePillar('content-studio');
      setContentView('internal-techblog');
      const rest = initialAdminSlug.slice('internal-techblog'.length).replace(/^\/+/, '').trim();
      setInternalTechblogPostSlug(rest || null);
      return;
    }
    switch (initialAdminSlug) {
      case 'sitemap':
        setActivePillar('content-studio');
        setContentView('sitemap');
        break;
      case 'promo-codes':
        setActivePillar('content-studio');
        setContentView('promo-codes');
        break;
      case 'tech-blog':
        setActivePillar('content-studio');
        setContentView('tech-blog');
        break;
      case 'changelog':
        setActivePillar('content-studio');
        setContentView('changelog');
        break;
      case 'internal-changelog':
      case 'internal':
      case 'tech-notes':
        setActivePillar('content-studio');
        setContentView('internal-changelog');
        break;
      case 'studio':
      case 'content-studio':
        setActivePillar('content-studio');
        setContentView('studio');
        break;
      case 'api-dashboard':
        setActivePillar('api-dashboard');
        setApiView('api-ops');
        break;
      case 'analytics':
        setActivePillar('api-dashboard');
        setApiView('analytics');
        break;
      case 'audit':
        setActivePillar('api-dashboard');
        setApiView('audit');
        break;
      case 'seo-insights':
      case 'api/seo-insights':
        setActivePillar('api-dashboard');
        setApiView('seo-insights');
        break;
      case 'api':
      case 'api/api-ops':
        setActivePillar('api-dashboard');
        setApiView('api-ops');
        break;
      case 'api/analytics':
        setActivePillar('api-dashboard');
        setApiView('analytics');
        break;
      case 'api/audit':
        setActivePillar('api-dashboard');
        setApiView('audit');
        break;
      case 'route-tracking':
      case 'api/route-tracking':
        setActivePillar('api-dashboard');
        setApiView('route-tracking');
        break;
      case 'funnel':
      case 'api/funnel':
      case 'monetization-funnel':
        setActivePillar('api-dashboard');
        setApiView('funnel');
        break;
      case 'revenue':
      case 'api/revenue':
      case 'polar-revenue':
        setActivePillar('api-dashboard');
        setApiView('revenue');
        break;
      case 'i18n':
      case 'api/i18n':
        setActivePillar('api-dashboard');
        setApiView('i18n');
        break;
      case 'architecture':
      case 'api/architecture':
        setActivePillar('api-dashboard');
        setApiView('architecture');
        break;
      case 'people':
      case 'users':
        setActivePillar('people');
        setPeopleView('users');
        break;
      case 'payments':
        setActivePillar('people');
        setPeopleView('payments');
        break;
      case 'ads-ops':
      case 'ads':
        setActivePillar('ads-ops');
        setAdsOpsView('ads');
        break;
      case 'ad-spots':
      case 'ads/spots':
        setActivePillar('ads-ops');
        setAdsOpsView('ad-spots');
        break;
      case 'ops':
        setActivePillar('ads-ops');
        setAdsOpsView('ops');
        break;
      default:
        break;
    }
  }, [initialAdminSlug]);

  // Report the current trail segment to the global Smart Breadcrumb.
  useEffect(() => {
    if (!onAdminTrailChange) return;
    const pillarLabels: Record<AdminPillarId, { vi: string; en: string }> = {
      'content-studio': { vi: 'Trung tâm nội dung', en: 'Content Studio' },
      'api-dashboard': { vi: 'Tổng API', en: 'API Hub' },
      people: { vi: 'Người dùng & Gói', en: 'Users & Plans' },
      'ads-ops': { vi: 'Quảng cáo & Vận hành', en: 'Ads & Ops' },
    };
    const subLabels: Record<string, { vi: string; en: string }> = {
      studio: { vi: 'Studio', en: 'Studio' },
      changelog: { vi: 'Nhật ký thay đổi', en: 'Changelog' },
      'internal-changelog': { vi: 'Nhật ký kỹ thuật nội bộ', en: 'Internal Changelog' },
      'internal-techblog': { vi: 'Nhật kí lập trình nội bộ', en: 'Internal Techblog' },
      'tech-notes': { vi: 'Nhật ký kỹ thuật nội bộ', en: 'Internal Changelog' },
      'tech-blog': { vi: 'Blog kỹ thuật', en: 'Tech Blog' },
      sitemap: { vi: 'Sơ đồ trang', en: 'Sitemap' },
      'promo-codes': { vi: 'Mã khuyến mãi', en: 'Promo codes' },
      'api-ops': { vi: 'Vận hành API', en: 'API Ops' },
      analytics: { vi: 'Phân tích', en: 'Analytics' },
      audit: { vi: 'Nhật ký kiểm tra', en: 'Audit Log' },
      'seo-insights': { vi: 'Thông tin SEO', en: 'SEO insights' },
      'route-tracking': { vi: 'Thống kê Tracking Link', en: 'Route Tracking' },
      funnel: { vi: 'Phễu Monetization', en: 'Monetization Funnel' },
      revenue: { vi: 'Doanh thu Polar', en: 'Polar Revenue' },
      i18n: { vi: 'Đa ngôn ngữ (D1)', en: 'Localization (D1)' },
      users: { vi: 'Người dùng', en: 'Users' },
      payments: { vi: 'Thanh toán', en: 'Payments' },
      ads: { vi: 'Quảng cáo trực tiếp', en: 'Direct Ads' },
      'ad-spots': { vi: 'Quản lý vị trí quảng cáo', en: 'AD Spot Manage' },
      ops: { vi: 'Vận hành', en: 'Ops' },
    };
    const pillar = pillarLabels[activePillar];
    const subKey =
      activePillar === 'content-studio'
        ? contentView
        : activePillar === 'api-dashboard'
          ? apiView
          : activePillar === 'people'
            ? peopleView
            : adsOpsView;
    const sub = subLabels[subKey] ?? subLabels.studio;
    onAdminTrailChange({ vi: `${pillar.vi} · ${sub.vi}`, en: `${pillar.en} · ${sub.en}` });
  }, [activePillar, contentView, apiView, peopleView, adsOpsView, onAdminTrailChange]);

  const [receiptOrder, setReceiptOrder] = useState<PaymentOrder | null>(null);
  const [auditCategory, setAuditCategory] = useState<'ALL' | AuditLogEntry['category']>('ALL');
  const [auditSearch, setAuditSearch] = useState('');

  const filteredAuditLog = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return adminState.auditLog.filter((entry) => {
      if (auditCategory !== 'ALL' && entry.category !== auditCategory) return false;
      if (!q) return true;
      return (
        entry.action.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        entry.actorEmail.toLowerCase().includes(q)
      );
    });
  }, [adminState.auditLog, auditCategory, auditSearch]);

  // Silent RBAC guard: the verdict comes from the global role store (App
  // pre-check + sessionStorage cache + /api/auth/me), so confirmed admins
  // render synchronously with zero permission-check flash. While the store
  // is still pending we show only a fixed-frame shell — never a blocking
  // "checking permissions" section. Server routes still enforce 401/403.
  const confirmedAdmin = roleIsAdmin ?? Boolean(googleProfile?.isAdmin && role === 'admin');
  const rolePending = roleReady === undefined ? !googleProfile : !roleReady;
  if (!confirmedAdmin && rolePending) {
    return (
      <div className="space-y-2.5 min-h-[calc(100dvh-160px)]" aria-hidden="true">
        <div className="h-[55px] bg-white border border-[#DADCE0] border-t-[3px] border-t-[#137333]" />
        <div className="h-[44px] bg-white border border-[#DADCE0]" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#DADCE0] border border-[#DADCE0]">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-[44px] bg-white" />)}
        </div>
        <div className="h-[54px] bg-[#F8F9FA] border border-[#DADCE0]" />
      </div>
    );
  }
  if (!confirmedAdmin) {
    return (
      <div className="bg-white border border-[#DADCE0] border-t-[3px] border-t-[#137333] p-6 text-center space-y-4">
        <div className="w-10 h-10 mx-auto bg-[#137333]/[0.08] border border-[#137333] flex items-center justify-center">
          <Lock className="w-5 h-5 text-[#137333]" />
        </div>
        <div className="space-y-1.5">
          <div className="font-mono-num text-[11px] font-bold text-[#137333]">
            {pick('403 · YÊU CẦU ĐĂNG NHẬP GOOGLE SSO ADMIN', '403 · AUTHORIZED ADMIN GOOGLE SSO REQUIRED')}
          </div>
          <h1 className="m-0 text-base font-bold text-[#202124]">
            {pick('Truy cập Admin bị hạn chế', 'Admin Access Restricted')}
          </h1>
          {googleProfile ? (
            <p className="m-0 text-xs text-[#5F6368] max-w-[380px] mx-auto leading-relaxed">
              {pick('Đã đăng nhập là', 'Signed in as')}{' '}
              <strong className="text-[#202124]">{googleProfile.email}</strong> (
              {pick('quyền', 'role')}:{' '}
              <span className="font-mono-num uppercase">{role}</span>),{' '}
              {pick(
                'không thuộc allowlist Admin đã cấu hình (sub / email). Hãy chuyển sang tài khoản Google Admin được ủy quyền hoặc quay về ghi chú.',
                "which does not match the configured Admin allowlist (sub / email). Switch to an authorized Admin Google account or return to your notes.",
              )}
            </p>
          ) : (
            <p className="m-0 text-xs text-[#5F6368] max-w-[380px] mx-auto leading-relaxed">
              {pick('Khách chưa đăng nhập không truy cập được', 'Unauthenticated guests cannot access')}{' '}
              <code className="font-mono">/admin</code>.{' '}
              {pick(
                'Đăng nhập bằng tài khoản Google Admin được ủy quyền để mở khóa Admin Zone.',
                'Sign in with an authorized Admin Google account to unlock Admin Zone controls.',
              )}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <GoogleSignInButton
            onClick={onSignInGoogle}
            loading={authLoading}
            compact
            label={googleProfile ? pick('Chuyển tài khoản Google', 'Switch Google Account') : pick('Đăng nhập Google', 'Sign in with Google')}
          />
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="min-h-[44px] px-4 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer"
          >
            {pick('Quay lại workspace', 'Back to Workspace')}
          </button>
        </div>
      </div>
    );
  }

  const pendingOrdersCount = adminState.orders.filter((o) => o.status === 'Pending').length;
  const draftChangelogsCount = adminState.changelogs.filter((c) => c.status === 'draft').length;
  const activeAdCampaignsCount = directAdsState.campaigns.filter((c) => c.status === 'active').length;

  const launchStudioAction = (section: ContentStudioSection, openComposer: boolean) => {
    setActivePillar('content-studio');
    setContentView('studio');
    setStudioSection(section);
    if (openComposer) {
      setQuickCreateNonce((n) => n + 1);
    }
  };

  const pillars: Array<{
    id: AdminPillarId;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
    countLabel?: string;
  }> = [
    {
      id: 'content-studio',
      label: pick('Nội dung & Thương hiệu', 'Content & Branding'),
      shortLabel: pick('Nội dung', 'Content'),
      icon: Megaphone,
      accent: '#34A853',
      countLabel: `${adminState.notices.length + adminState.brandingKit.posts.length}`,
    },
    {
      id: 'api-dashboard',
      label: pick('Thống kê & API', 'Analytics & API'),
      shortLabel: pick('Thống kê', 'Stats'),
      icon: KeyRound,
      accent: '#4285F4',
      countLabel: `${guideDownloads.totalDownloads} DL`,
    },
    {
      id: 'people',
      label: pick('Người dùng & Gói', 'Users & Plans'),
      shortLabel: pick('Người dùng', 'Users'),
      icon: Users,
      accent: '#B06000',
      countLabel: pendingOrdersCount > 0 ? `${pendingOrdersCount} ${pick('Chờ duyệt', 'pending')}` : `${adminState.users.length}`,
    },
    {
      id: 'ads-ops',
      label: pick('Quảng cáo & Vận hành', 'Ads & Ops'),
      shortLabel: pick('Quảng cáo', 'Ads'),
      icon: Sliders,
      accent: '#202124',
      countLabel: `${activeAdCampaignsCount} ads`,
    },
  ];

  // Index of every admin destination for the find-anything search above.
  const adminDestinations: Array<{ id: string; label: string; keywords: string; action: () => void }> = [
    { id: 'demographics', label: pick('Báo cáo nhân khẩu học & Ad Spot (D1)', 'Demographics & Ad Spot Report (D1)'), keywords: 'nhan khau hoc demographics audience bao cao ad spot brand khach hang', action: () => onOpenPartnerReport('', '') },
    { id: 'traffic', label: pick('Thống kê truy cập (/developers)', 'Traffic Analytics (/developers)'), keywords: 'thong ke truy cap traffic analytics bot hits pageviews developers', action: () => onOpenTab?.('api') },
    { id: 'users', label: pick('Hồ sơ người dùng', 'User Directory'), keywords: 'nguoi dung user directory tai khoan plans goi', action: () => { setActivePillar('people'); setPeopleView('users'); pushAdminSlug('users'); } },
    { id: 'payments', label: pick('Duyệt kích hoạt thanh toán', 'Activation Approvals'), keywords: 'thanh toan payment duyet don hang pending orders', action: () => { setActivePillar('people'); setPeopleView('payments'); pushAdminSlug('payments'); } },
    { id: 'analytics', label: pick('Phân tích & SEO', 'Analytics & SEO'), keywords: 'phan tich analytics seo traffic', action: () => { setActivePillar('api-dashboard'); setApiView('analytics'); pushAdminSlug('api/analytics'); } },
    { id: 'route-tracking', label: pick('Thống kê Tracking Link theo URL', 'Per-URL Route Tracking'), keywords: 'tracking ma code url link route trk_api', action: () => { setActivePillar('api-dashboard'); setApiView('route-tracking'); pushAdminSlug('api/route-tracking'); } },
    { id: 'revenue', label: pick('Doanh thu Polar & đối soát D1', 'Polar Revenue & D1 Reconciliation'), keywords: 'doanh thu revenue polar orders don hang doi soat reconcile metrics payout hoan tien refund', action: () => { setActivePillar('api-dashboard'); setApiView('revenue'); pushAdminSlug('revenue'); } },
    { id: 'seo-insights', label: pick('Thông tin SEO', 'SEO Insights'), keywords: 'seo insights tim kiem search', action: () => { setActivePillar('api-dashboard'); setApiView('seo-insights'); pushAdminSlug('api/seo-insights'); } },
    { id: 'architecture', label: pick('Sitemap kiến trúc (Local + Global)', 'Architecture Sitemap (Local + Global)'), keywords: 'architecture sitemap kien truc living ascii sync manual d1', action: () => { setActivePillar('api-dashboard'); setApiView('architecture'); pushAdminSlug('api/architecture'); } },
    { id: 'i18n', label: pick('Đa ngôn ngữ (D1) — đồng bộ Sheet → D1', 'Localization (D1) — sync Sheet → D1'), keywords: 'da ngon ngu locale i18n dich ui_translations google sheet sync dong bo', action: () => { setActivePillar('api-dashboard'); setApiView('i18n'); pushAdminSlug('api/i18n'); } },
    { id: 'audit', label: pick('Nhật ký kiểm toán', 'Audit Log'), keywords: 'audit nhat ky kiem toan log', action: () => { setActivePillar('api-dashboard'); setApiView('audit'); pushAdminSlug('api/audit'); } },
    { id: 'api-keys', label: pick('API key, quota & lượt tải hướng dẫn', 'API Keys, Quotas & Guide Downloads'), keywords: 'api keys quota tai huong dan guide downloads', action: () => { setActivePillar('api-dashboard'); setApiView('api-ops'); pushAdminSlug('api'); } },
    { id: 'ads', label: pick('Chiến dịch quảng cáo trực tiếp', 'Direct Brand Ads'), keywords: 'chien dich quang cao ads campaigns brand', action: () => { setActivePillar('ads-ops'); setAdsOpsView('ads'); pushAdminSlug('ads'); } },
    { id: 'ad-spots', label: pick('Quản lý vị trí quảng cáo', 'Ad Spot Management'), keywords: 'vi tri quang cao ad spot manage slots', action: () => { setActivePillar('ads-ops'); setAdsOpsView('ad-spots'); pushAdminSlug('ad-spots'); } },
    { id: 'ops', label: pick('Cờ hệ thống & Vận hành', 'System Flags & Ops'), keywords: 'he thong flags ops van hanh cai dat', action: () => { setActivePillar('ads-ops'); setAdsOpsView('ops'); pushAdminSlug('ops'); } },
    { id: 'promo', label: pick('Mã khuyến mãi', 'Promo Codes'), keywords: 'ma khuyen mai promo codes daily limit giam gia', action: () => { setActivePillar('content-studio'); setContentView('promo-codes'); pushAdminSlug('promo-codes'); } },
    { id: 'notices', label: pick('Thông báo & Thông cáo Studio', 'Notices & Press Studio'), keywords: 'thong bao notices press thong cao studio viet bai', action: () => launchStudioAction('notices', false) },
    { id: 'branding', label: pick('Bộ nhận diện thương hiệu', 'Branding Kit'), keywords: 'thuong hieu branding kit mau sac', action: () => launchStudioAction('branding', false) },
    { id: 'changelog', label: pick('Nhật ký thay đổi', 'Changelog'), keywords: 'nhat ky thay doi changelog cap nhat', action: () => { setActivePillar('content-studio'); setContentView('changelog'); pushAdminSlug('changelog'); } },
    { id: 'techblog', label: pick('Tech Blog — soạn & duyệt bài', 'Tech Blog — compose & publish'), keywords: 'blog bai viet techblog dang bai', action: () => { setActivePillar('content-studio'); setContentView('tech-blog'); pushAdminSlug('tech-blog'); } },
    { id: 'internal-techblog', label: pick('Nhật kí lập trình nội bộ', 'Internal Techblog'), keywords: 'nhat ki lap trinh engineering journal techblog noi bo diary', action: () => { setActivePillar('content-studio'); setContentView('internal-techblog'); setInternalTechblogPostSlug(null); pushAdminSlug('internal-techblog'); } },
    { id: 'sitemap', label: pick('Sơ đồ trang', 'Sitemap'), keywords: 'so do trang sitemap route urls', action: () => { setActivePillar('content-studio'); setContentView('sitemap'); pushAdminSlug('sitemap'); } },
  ] as Array<{ id: string; label: string; keywords: string; action: () => void }>;

  const handleApproveAndShowReceipt = (orderId: string, adminNote?: string) => {
    const approved = onApproveOrder(orderId, adminNote);
    if (approved) {
      setReceiptOrder(approved);
      // Server-side truth (admin-verified): record the VietQR completion in
      // monetization_events. Fire-and-forget; the Worker only accepts
      // checkout_complete from a verified admin Bearer token.
      void trackAdminVietQrCheckoutComplete({
        userSub: approved.googleSub ?? null,
        planId: approved.pricingPlanId ?? null,
        amountUsd: approved.amountUsd,
        refCode: approved.receiptNumber ?? approved.orderCode ?? null,
      });
    }
  };

  return (
    <div className="space-y-2.5 min-h-[calc(100dvh-160px)]">
      {/* Compact Admin Zone Masthead + 1-Click Quick Publish Strip (Zero CLS) */}
      <div className="bg-white border border-[#DADCE0] border-t-[3px] border-t-[#137333] divide-y divide-[#DADCE0]">
        <div className="h-[52px] px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-7 h-7 bg-[#137333] text-white flex items-center justify-center shrink-0">
              <Lightbulb fill="#FBBC05" fillOpacity={0.35} className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0 whitespace-nowrap">
                <h1 className="m-0 truncate text-sm font-bold text-[#202124] tracking-tight">{pick('Khu vực quản trị', 'Admin Zone')}</h1>
                <span className="shrink-0 font-mono-num text-[10px] font-bold text-[#5F6368]">/admin</span>
                <span className="hidden sm:inline-flex shrink-0 items-center gap-1 font-mono-num text-[10px] font-bold text-[#137333]">
                  <ShieldCheck className="w-3 h-3" /> VERIFIED SSO
                </span>
              </div>
              <p className="m-0 font-mono-num text-[10px] text-[#5F6368] truncate">
                {googleProfile?.email ?? ''} · SUB {(googleProfile?.sub ?? '').slice(-8)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 font-mono-num text-[10px] shrink-0">
            {/* Fixed-width slot: the pending count arriving never shifts the row. */}
            <span className="w-[84px] h-[26px] flex justify-end">
              {pendingOrdersCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActivePillar('people');
                    setPeopleView('payments');
                  }}
                  className="h-[26px] max-w-full px-2 bg-[#FBBC05] text-[#202124] font-bold cursor-pointer whitespace-nowrap truncate"
                >
                  {pendingOrdersCount} PENDING
                </button>
              )}
            </span>
            <button
              type="button"
              onClick={onOpenUserGuide}
              className="h-[26px] px-2 bg-[#F8F9FA] hover:border-[#4285F4] border border-[#DADCE0] text-[#202124] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3 h-3 text-[#4285F4]" />
              <span className="hidden sm:inline">/user-guide</span>
            </button>
          </div>
        </div>

        {/* 1-Click Direct Publishing Shortcuts — Never Hunt for Editors */}
        <div className="p-1 bg-[#F8F9FA] grid grid-cols-2 lg:grid-cols-4 gap-1 [&>button]:h-[44px] [&>button]:min-w-0 [&>button]:justify-center [&>button>svg]:shrink-0 [&>button>span]:truncate">
          <button
            type="button"
            onClick={() => launchStudioAction('notices', true)}
            className="min-h-[44px] px-2.5 bg-[#4285F4] hover:bg-[#3367D6] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            <span>{pick('Thông báo mới', 'New Notice')}</span>
          </button>
          <button
            type="button"
            onClick={() => launchStudioAction('press', true)}
            className="min-h-[44px] px-2.5 bg-[#FBBC05] hover:bg-[#F2B100] text-[#202124] border border-[#202124] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Newspaper className="w-3 h-3" />
            <span>{pick('Thông cáo báo chí mới', 'New Press Release')}</span>
          </button>
          <button
            type="button"
            onClick={() => launchStudioAction('branding', false)}
            className="min-h-[44px] px-2.5 bg-[#34A853] hover:bg-[#2B8A43] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Palette className="w-3 h-3" />
            <span>{pick('Sửa bộ nhận diện', 'Edit Branding Kit')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActivePillar('api-dashboard');
              setApiView('api-ops');
              onRefreshGuideDownloads();
            }}
            className="min-h-[44px] px-2.5 bg-white hover:border-[#202124] border border-[#DADCE0] text-[#202124] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <KeyRound className="w-3 h-3 text-[#4285F4]" />
            <span>Guide Downloads ({guideDownloads.totalDownloads})</span>
          </button>
        </div>
      </div>

      {/* Find-anything search + pinned shortcuts — demographics & traffic are
          one tap away instead of buried inside campaign rows. */}
      <div className="bg-white border border-[#DADCE0] p-2.5 space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#5F6368] shrink-0" />
          <input
            type="search"
            value={adminSearch}
            onChange={(e) => setAdminSearch(e.target.value)}
            placeholder={pick('Tìm mục quản trị… (ví dụ: nhân khẩu học, thanh toán, tracking)', 'Find an admin area… (e.g. demographics, payments, tracking)')}
            aria-label={pick('Tìm mục quản trị', 'Find an admin area')}
            className="w-full min-h-[44px] pl-9 pr-3 bg-[#F8F9FA] border border-[#DADCE0] text-xs font-semibold text-[#202124]"
            style={{ borderRadius: 0, boxShadow: 'none' }}
          />
        </div>
        <div className="min-h-[44px]">
          {adminSearch.trim() ? (
            (() => {
              const q = stripDiacritics(adminSearch.trim());
              const results = adminDestinations.filter((d) => stripDiacritics(`${d.label} ${d.keywords}`).includes(q)).slice(0, 8);
              return results.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 max-h-[176px] overflow-y-auto" role="listbox" aria-label={pick('Kết quả tìm kiếm', 'Search results')}>
                  {results.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      role="option"
                      aria-selected="false"
                      onClick={() => { d.action(); setAdminSearch(''); }}
                      className="min-h-[36px] px-2.5 bg-[#E8F0FE] hover:bg-[#4285F4] hover:text-white border border-[#4285F4] text-[#202124] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      style={{ borderRadius: 0, boxShadow: 'none' }}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="m-0 flex items-center min-h-[44px] text-[11px] text-[#5F6368]">
                  {pick('Không thấy mục nào khớp — thử từ khóa khác (nhân khẩu, tracking, thanh toán…).', 'No matches — try another keyword (demographics, tracking, payments…).')}
                </p>
              );
            })()
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onOpenPartnerReport('', '')}
                className="min-h-[44px] px-2.5 bg-[#137333] hover:bg-[#0F5C28] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                style={{ borderRadius: 0, boxShadow: 'none' }}
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span className="truncate">{pick('Báo cáo nhân khẩu học & Ad Spot', 'Demographics & Ad Spot Report')}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenTab?.('api')}
                className="min-h-[44px] px-2.5 bg-white hover:border-[#4285F4] border border-[#DADCE0] text-[#202124] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                style={{ borderRadius: 0, boxShadow: 'none' }}
              >
                <Activity className="w-4 h-4 shrink-0 text-[#4285F4]" />
                <span className="truncate">{pick('Thống kê truy cập (/developers)', 'Traffic Analytics (/developers)')}</span>
              </button>
              <button
                type="button"
                onClick={() => { setActivePillar('api-dashboard'); setApiView('route-tracking'); pushAdminSlug('api/route-tracking'); }}
                className="min-h-[44px] px-2.5 bg-white hover:border-[#4285F4] border border-[#DADCE0] text-[#202124] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                style={{ borderRadius: 0, boxShadow: 'none' }}
              >
                <Link2 className="w-4 h-4 shrink-0 text-[#4285F4]" />
                <span className="truncate">{pick('Mã tracking từng URL', 'Per-URL tracking codes')}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4-Pillar Primary Navigation — Clean on 390px Single Phone, 780px Duo & Desktop */}
      <div
        role="tablist"
        aria-label="Các khu vực vận hành admin"
        className="grid grid-cols-2 sm:grid-cols-4 border border-[#DADCE0] bg-white divide-y sm:divide-y-0 divide-x divide-[#DADCE0]"
      >
        {pillars.map((pillar) => {
          const Icon = pillar.icon;
          const active = activePillar === pillar.id;
          return (
            <button
              key={pillar.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => { setActivePillar(pillar.id); pushAdminSlug(pillar.id === 'content-studio' ? 'studio' : pillar.id === 'api-dashboard' ? 'api' : pillar.id); }}
              className="relative h-[44px] px-2 flex items-center justify-center gap-1.5 text-[11px] font-bold transition-colors cursor-pointer min-w-0"
              style={{
                backgroundColor: active ? 'rgba(32, 33, 36, 0.04)' : '#FFFFFF',
                color: active ? '#202124' : '#5F6368',
              }}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-0 right-0 h-[3px]"
                  style={{ backgroundColor: pillar.accent }}
                />
              )}
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden truncate">{pillar.shortLabel}</span>
              <span className="hidden sm:inline truncate">{pillar.label}</span>
              {pillar.countLabel && (
                <span className="font-mono-num text-[10px] text-[#5F6368] shrink-0 hidden md:inline">
                  · {pillar.countLabel}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Contextual Sub-View Bar per Pillar */}
      <div className="bg-[#F8F9FA] border border-[#DADCE0] p-1 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1 [&>button]:h-[44px] [&>button]:min-w-0 [&>button]:whitespace-nowrap [&>button]:justify-start [&>button>svg]:shrink-0 [&>button>span]:truncate">
        {activePillar === 'content-studio' && (
          <>
            <button
              type="button"
              onClick={() => { setContentView('studio'); pushAdminSlug('studio'); }}
              aria-pressed={contentView === 'studio'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                contentView === 'studio'
                  ? 'bg-[#34A853] text-white border-[#34A853]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>{pick('Studio thông báo, thông cáo & nhận diện', 'Notices, Press & Branding Studio')}</span>
            </button>
            <button
              type="button"
              onClick={() => { setContentView('changelog'); pushAdminSlug('changelog'); }}
              aria-pressed={contentView === 'changelog'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                contentView === 'changelog'
                  ? 'bg-[#34A853] text-white border-[#34A853]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>
                Changelog{draftChangelogsCount > 0 ? ` (${draftChangelogsCount} draft)` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => { setContentView('internal-changelog'); pushAdminSlug('internal-changelog'); }}
              aria-pressed={contentView === 'internal-changelog'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                contentView === 'internal-changelog'
                  ? 'bg-[#137333] text-white border-[#137333]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>
                {locale === 'vi' ? 'Nhật ký kỹ thuật nội bộ' : 'Internal Changelog'}
                <span className="block text-[9px] font-medium opacity-80">
                  {locale === 'vi' ? 'Nhật ký kỹ thuật nội bộ · rollback' : 'Internal Changelog · rollback'}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => { setContentView('tech-blog'); pushAdminSlug('tech-blog'); }}
              aria-pressed={contentView === 'tech-blog'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                contentView === 'tech-blog'
                  ? 'bg-[#137333] text-white border-[#137333]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <Feather className="w-3.5 h-3.5" />
              <span>{pick('Blog kỹ thuật', 'Tech Blog')}</span>
            </button>
            <button
              type="button"
              onClick={() => { setContentView('internal-techblog'); setInternalTechblogPostSlug(null); pushAdminSlug('internal-techblog'); }}
              aria-pressed={contentView === 'internal-techblog'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                contentView === 'internal-techblog'
                  ? 'bg-[#137333] text-white border-[#137333]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <Lightbulb fill="#FBBC05" fillOpacity={0.35} className="w-3.5 h-3.5" />
              <span>{locale === 'vi' ? 'Nhật kí lập trình nội bộ' : 'Internal Techblog'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setContentView('sitemap');
                try {
                  const base = import.meta.env.BASE_URL || '/';
                  window.history.pushState({}, '', `${base.endsWith('/') ? base : `${base}/`}admin/sitemap`);
                } catch {
                  // Ignore restricted history API contexts
                }
              }}
              aria-pressed={contentView === 'sitemap'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                contentView === 'sitemap'
                  ? 'bg-[#137333] text-white border-[#137333]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span>Sitemap</span>
            </button>
            <button
              type="button"
              onClick={() => { setContentView('promo-codes'); pushAdminSlug('promo-codes'); }}
              aria-pressed={contentView === 'promo-codes'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                contentView === 'promo-codes'
                  ? 'bg-[#137333] text-white border-[#137333]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <BadgePercent className="w-3.5 h-3.5" />
              <span>{pick('Mã khuyến mãi', 'Promo codes')}</span>
            </button>
          </>
        )}

        {activePillar === 'api-dashboard' && (
          <>
            <button
              type="button"
              onClick={() => { setApiView('api-ops'); pushAdminSlug('api'); }}
              aria-pressed={apiView === 'api-ops'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                apiView === 'api-ops'
                  ? 'bg-[#4285F4] text-white border-[#4285F4]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>API key, quota &amp; lượt tải hướng dẫn ({guideDownloads.totalDownloads})</span>
            </button>
            <button
              type="button"
              onClick={() => { setApiView('analytics'); pushAdminSlug('api/analytics'); }}
              aria-pressed={apiView === 'analytics'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                apiView === 'analytics'
                  ? 'bg-[#4285F4] text-white border-[#4285F4]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{pick('Phân tích & SEO', 'Analytics & SEO')}</span>
            </button>
            <button
              type="button"
              onClick={() => { setApiView('audit'); pushAdminSlug('api/audit'); }}
              aria-pressed={apiView === 'audit'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                apiView === 'audit'
                  ? 'bg-[#4285F4] text-white border-[#4285F4]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Audit Log ({adminState.auditLog.length})</span>
            </button>
            <button
              type="button"
              onClick={() => { setApiView('seo-insights'); pushAdminSlug('api/seo-insights'); }}
              aria-pressed={apiView === 'seo-insights'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                apiView === 'seo-insights'
                  ? 'bg-[#4285F4] text-white border-[#4285F4]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>{pick('Thông tin SEO', 'SEO insights')}</span>
            </button>
            <button
              type="button"
              onClick={() => { setApiView('route-tracking'); pushAdminSlug('api/route-tracking'); }}
              aria-pressed={apiView === 'route-tracking'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                apiView === 'route-tracking'
                  ? 'bg-[#4285F4] text-white border-[#4285F4]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{pick('Thống kê Tracking Link theo tuyến', 'Route Tracking Analytics')}</span>
            </button>
            <button
              type="button"
              onClick={() => { setApiView('funnel'); pushAdminSlug('funnel'); }}
              aria-pressed={apiView === 'funnel'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                apiView === 'funnel'
                  ? 'bg-[#4285F4] text-white border-[#4285F4]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{pick('Phễu Monetization', 'Monetization Funnel')}</span>
            </button>
            <button
              type="button"
              onClick={() => { setApiView('revenue'); pushAdminSlug('revenue'); }}
              aria-pressed={apiView === 'revenue'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                apiView === 'revenue'
                  ? 'bg-[#4285F4] text-white border-[#4285F4]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>{pick('Doanh thu Polar', 'Polar Revenue')}</span>
            </button>
            <button
              type="button"
              onClick={() => { setApiView('i18n'); pushAdminSlug('api/i18n'); }}
              aria-pressed={apiView === 'i18n'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                apiView === 'i18n'
                  ? 'bg-[#4285F4] text-white border-[#4285F4]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{pick('Đa ngôn ngữ (D1)', 'Localization (D1)')}</span>
            </button>
            <button
              type="button"
              onClick={() => { setApiView('architecture'); pushAdminSlug('api/architecture'); }}
              aria-pressed={apiView === 'architecture'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                apiView === 'architecture'
                  ? 'bg-[#4285F4] text-white border-[#4285F4]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span>{pick('Sitemap kiến trúc', 'Architecture Sitemap')}</span>
            </button>
          </>
        )}

        {activePillar === 'people' && (
          <>
            <button
              type="button"
              onClick={() => { setPeopleView('users'); pushAdminSlug('users'); }}
              aria-pressed={peopleView === 'users'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                peopleView === 'users'
                  ? 'bg-[#202124] text-white border-[#202124]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{pick(`Hồ sơ người dùng (${adminState.users.length})`, `User Directory (${adminState.users.length})`)}</span>
            </button>
            <button
              type="button"
              onClick={() => { setPeopleView('payments'); pushAdminSlug('payments'); }}
              aria-pressed={peopleView === 'payments'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                peopleView === 'payments'
                  ? 'bg-[#202124] text-white border-[#202124]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>
                {pick(`Duyệt kích hoạt thanh toán${pendingOrdersCount > 0 ? ` (${pendingOrdersCount})` : ''}`, `Activation Approvals${pendingOrdersCount > 0 ? ` (${pendingOrdersCount})` : ''}`)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onOpenPartnerReport('', '')}
              className="min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer bg-white text-[#137333] border-[#137333] hover:bg-[#E6F4EA]"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{pick('Nhân khẩu học & Brand Report (D1)', 'Demographics & Brand Report (D1)')}</span>
            </button>
          </>
        )}

        {activePillar === 'ads-ops' && (
          <>
            <button
              type="button"
              onClick={() => { setAdsOpsView('ads'); pushAdminSlug('ads'); }}
              aria-pressed={adsOpsView === 'ads'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                adsOpsView === 'ads'
                  ? 'bg-[#202124] text-white border-[#202124]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Direct Brand Ads ({activeAdCampaignsCount})</span>
            </button>
            <button
              type="button"
              onClick={() => { setAdsOpsView('ad-spots'); pushAdminSlug('ad-spots'); }}
              aria-pressed={adsOpsView === 'ad-spots'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                adsOpsView === 'ad-spots'
                  ? 'bg-[#202124] text-white border-[#202124]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>
                AD Spot Manage
                <span className="block text-[9px] font-medium opacity-80">Manage ad placements ({directAdsState.spots?.length ?? 3})</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => { setAdsOpsView('ops'); pushAdminSlug('ops'); }}
              aria-pressed={adsOpsView === 'ops'}
              className={`min-h-[44px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                adsOpsView === 'ops'
                  ? 'bg-[#202124] text-white border-[#202124]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>{pick('Cờ hệ thống & vận hành', 'System Flags & Ops')}</span>
            </button>
          </>
        )}
      </div>

      {/* Operational panel flows with the page (no nested scroll trap):
          editors opened from Quick Edit / Edit buttons scroll naturally into view. */}
      <div className="space-y-3">
        {activePillar === 'content-studio' && contentView === 'studio' && (
          <AdminContentStudioTab
            activeSection={studioSection}
            onChangeSection={setStudioSection}
            quickCreateNonce={quickCreateNonce}
            notices={adminState.notices}
            brandingKit={adminState.brandingKit}
            onAddNotice={onAddNotice}
            onUpdateNotice={onUpdateNotice}
            onToggleNoticePin={onToggleNoticePin}
            onDeleteNotice={onDeleteNotice}
            onUpdateBrandingKit={onUpdateBrandingKit}
            onAddBrandingPost={onAddBrandingPost}
            onUpdateBrandingPost={onUpdateBrandingPost}
            onDeleteBrandingPost={onDeleteBrandingPost}
            onOpenNoticesSection={onOpenNoticesSection}
            onOpenBrandingPage={onOpenBrandingPage}
            onToast={onToast}
            locale={locale}
          />
        )}

        {activePillar === 'content-studio' && contentView === 'changelog' && (
          <AdminChangelogTab
            locale={locale}
            entries={adminState.changelogs}
            onGenerateDraft={onGenerateChangelogDraft}
            onUpdateEntry={onUpdateChangelog}
            onPublishEntry={onPublishChangelog}
            onUnpublishEntry={onUnpublishChangelog}
            onDeleteEntry={onDeleteChangelog}
            onOpenPublicChangelog={onOpenPublicChangelog}
            onOpenInternalChangelog={() => { setContentView('internal-changelog'); pushAdminSlug('internal-changelog'); }}
          />
        )}

        {activePillar === 'content-studio' && contentView === 'internal-changelog' && (
          <AdminInternalChangelogTab
            notes={adminState.techNotes}
            onAddTechNote={onAddTechNote}
            onToast={onToast}
            locale={locale}
          />
        )}

        {activePillar === 'content-studio' && contentView === 'internal-techblog' && (
          <AdminInternalTechblogTab
            locale={locale}
            onToast={onToast}
            initialPostSlug={internalTechblogPostSlug}
            onOpenPost={(slug) => {
              setInternalTechblogPostSlug(slug);
              pushAdminSlug(slug ? `internal-techblog/${slug}` : 'internal-techblog');
            }}
          />
        )}

        {activePillar === 'content-studio' && contentView === 'tech-blog' && (
          <AdminTechBlogTab
            locale={locale}
            posts={adminState.techBlogPosts}
            onCreatePost={onAddTechBlogPost}
            onUpdatePost={onUpdateTechBlogPost}
            onPublishPost={onPublishTechBlogPost}
            onUnpublishPost={onUnpublishTechBlogPost}
            onDeletePost={onDeleteTechBlogPost}
            onPreviewPost={onPreviewTechBlogPost}
            onToast={onToast}
          />
        )}

        {activePillar === 'content-studio' && contentView === 'sitemap' && (
          <AdminSitemapTab
            locale={locale} onToast={onToast} />
        )}

        {activePillar === 'content-studio' && contentView === 'promo-codes' && (
          <AdminPromoCodesTab locale={locale}
            codes={adminState.promoCodes}
            redemptions={adminState.promoRedemptions}
            onCreatePromo={onCreatePromoCode}
            onExtendPromo={onExtendPromoCode}
            onRevokePromo={onRevokePromoCode}
            onToast={onToast}
          />
        )}

        {activePillar === 'api-dashboard' && apiView === 'api-ops' && (
          <AdminApiOpsTab
            locale={locale}
            users={adminState.users}
            apiOpsState={apiOpsState}
            guideDownloads={guideDownloads}
            onRefreshGuideDownloads={onRefreshGuideDownloads}
            onUpdateUserApiOverride={onUpdateUserApiOverride}
            onForceRevokeApiKey={onForceRevokeApiKey}
            onToast={onToast}
          />
        )}

        {activePillar === 'api-dashboard' && apiView === 'analytics' && (
          <AdminAnalyticsPanel
            locale={locale}
            adminState={adminState}
            onSaveAnalyticsConfig={onSaveAnalyticsConfig}
            onToast={onToast}
          />
        )}

        {activePillar === 'api-dashboard' && apiView === 'route-tracking' && (
          <AdminRouteTrackingTab posts={adminState.techBlogPosts} onToast={onToast} locale={locale} />
        )}

        {activePillar === 'api-dashboard' && apiView === 'funnel' && (
          <AdminMonetizationFunnelTab locale={locale} />
        )}

        {activePillar === 'api-dashboard' && apiView === 'revenue' && (
          <AdminRevenuePolarTab locale={locale} />
        )}

        {activePillar === 'api-dashboard' && apiView === 'i18n' && (
          <AdminI18nSyncTab onToast={onToast} />
        )}

        {activePillar === 'api-dashboard' && apiView === 'seo-insights' && (
          <AdminSeoInsightsTab
            locale={locale}
            posts={adminState.techBlogPosts}
            menuVisits={menuVisits ?? {}}
            blogVisits={blogVisits ?? {}}
            onToast={onToast}
          />
        )}

        {activePillar === 'api-dashboard' && apiView === 'architecture' && (
          <ArchitectureSitemapView locale={locale} onToast={onToast} />
        )}

        {activePillar === 'api-dashboard' && apiView === 'audit' && (
          <div className="bg-white border border-[#DADCE0] divide-y divide-[#DADCE0]">
            <div className="p-3 bg-[#F8F9FA] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-[180px] bg-white border border-[#DADCE0] px-2 min-h-[44px]">
                <Search className="w-3.5 h-3.5 text-[#5F6368] shrink-0" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Lọc nhật ký kiểm toán theo thao tác, email hoặc chi tiết…"
                  className="w-full text-xs text-[#202124] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    'ALL',
                    'NOTICE',
                    'BRANDING',
                    'GUIDE',
                    'RBAC',
                    'PAYMENT',
                    'ADS',
                    'OPS',
                    'CHANGELOG',
                    'ANALYTICS',
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setAuditCategory(cat)}
                    className={`h-[26px] px-2 border font-mono-num text-[10px] font-bold cursor-pointer ${
                      auditCategory === cat
                        ? 'bg-[#202124] text-white border-[#202124]'
                        : 'bg-white text-[#5F6368] border-[#DADCE0] hover:border-[#202124]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredAuditLog.length === 0 ? (
              <div className="p-4 text-xs text-[#5F6368]">{pick('Không có nhật ký kiểm toán khớp.', 'No matching audit entries.')}</div>
            ) : (
              <div className="divide-y divide-[#DADCE0]">
                {filteredAuditLog.slice(0, 60).map((entry) => (
                  <div
                    key={entry.id}
                    className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap font-mono-num text-[10px]">
                        <span className="font-bold text-[#4285F4]">{entry.category}</span>
                        <span className="text-[#5F6368]">·</span>
                        <span className="font-bold text-[#202124]">{entry.action}</span>
                        <span className="text-[#5F6368]">by {entry.actorEmail}</span>
                      </div>
                      <p className="m-0 text-[11px] text-[#5F6368] break-words">{entry.details}</p>
                    </div>
                    <span className="font-mono-num text-[10px] text-[#5F6368] shrink-0">
                      {entry.timestamp.slice(0, 19).replace('T', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activePillar === 'people' && peopleView === 'users' && (
          <AdminUsersTab
              locale={locale}
            users={adminState.users}
            onChangePlan={onChangeUserPlan}
            onRevokeUserEntitlement={onRevokeUserEntitlement}
            onGrantLabubu={onGrantLabubu}
            onToggleLock={onToggleUserLock}
            onQuickGrantEmail={onQuickGrantEmail}
            onToast={onToast}
          />
        )}

        {activePillar === 'people' && peopleView === 'payments' && (
          <AdminPaymentsTab
              locale={locale}
            orders={adminState.orders}
            onApproveOrder={handleApproveAndShowReceipt}
            onRejectOrder={onRejectOrder}
            onRevokeOrder={onRevokeOrder}
            onViewReceipt={(order) => setReceiptOrder(order)}
          />
        )}

        {activePillar === 'ads-ops' && (adsOpsView === 'ads' || adsOpsView === 'ad-spots') && (
          <AdminDirectAdsTab
            locale={locale}
            initialSection={adsOpsView === 'ad-spots' ? 'spots' : undefined}
            adsState={directAdsState}
            onUpdateAdsState={onUpdateDirectAdsState}
            onOpenPartnerReport={onOpenPartnerReport}
            onToast={onToast}
          />
        )}

        {activePillar === 'ads-ops' && adsOpsView === 'ops' && (
          <AdminOpsTab
            locale={locale}
            adminState={adminState}
            onToggleFlag={onToggleFeatureFlag}
            onUpdateEconomy={onUpdateEconomy}
            onImportFullState={onImportFullState}
            onToast={onToast}
          />
        )}
      </div>

      {/* Printable A4 Electronic Receipt Modal */}
      {receiptOrder && (
        <ReceiptModal order={receiptOrder} onClose={() => setReceiptOrder(null)} locale={locale} />
      )}
    </div>
  );
};
