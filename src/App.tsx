import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  Cloud,
  CloudOff,
  Coffee,
  Columns3,
  Crown,
  Lightbulb,
  Download,
  Gamepad2,
  Globe,
  LogOut,
  Maximize2,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Rows3,
  ShieldCheck,
  Smartphone,
  StickyNote,
  Terminal,
  Trash2,
  UserCheck,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AppState,
  BackupSnapshot,
  DuoRightMode,
  Folder,
  ManualSyncQuotaState,
  NavTab,
  NoteSlot,
  PricingPlanId,
  ProLicense,
  QuickCaptureClipPayload,
  SyncConflictItem,
  SyncHealthStatus,
  ThemeId,
} from './types/notes';
import { createNoteSlots, GUEST_STORAGE_OWNER, isPlaceholderSeedFolders, setStorageOwner, storageAdapter, wipeStorageOwner } from './lib/storageAdapter';
import { THEMES } from './lib/themes';
import {
  countFolderWords,
  createBackupSnapshot,
  exportNotesAsJson,
  exportNotesAsTxt,
} from './lib/backupEngine';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { useViewportBucket, VIEWPORT_DUO_MIN_PX } from './hooks/useViewportBucket';
import { useActiveRetention } from './hooks/useActiveRetention';
import { grantProWelcomeGiftBox } from './lib/labubuGame';
import { loadWordBreakScore } from './lib/wordBreakScore';
import { recordRouteVisit } from './lib/routeTracking';
import { setMonetizationUserSub, trackTrialExpireIfDue } from './lib/monetizationTracking';
import {
  DAILY_LIMIT_PRICE_USD,
  DAILY_LIMIT_WINDOW_END_ISO,
  formatGmt7,
  formatVndFromUsd,
  promoDiscountUsdValue,
  validatePromoRedemption,
  type PromoUserSegment,
} from './lib/promoCodes';
import {
  loadBlogVisits,
  loadMenuVisits,
  recordBlogVisit,
  recordMenuDwell,
  recordMenuVisit,
  type MenuVisitsMap,
} from './lib/seoInsights';
import { NoteCard } from './components/NoteCard';
import { ChunkErrorBoundary } from './components/ChunkErrorBoundary';
import { safeLazy, importWithRecovery } from './lib/lazyChunk';
import { resolvePostBody } from './lib/blogBodies';
import { FocusCanvas } from './components/FocusCanvas';
import { SponsorBanner } from './components/SponsorBanner';
import { LabubuPetCuddle } from './components/LabubuPetCuddle';
import { PUBLIC_CHANGELOG_KEYS } from './lib/changelogCounts.generated';
import { SandboxRoleSwitcher } from './components/SandboxRoleSwitcher';
import { HeaderNoticeTicker } from './components/HeaderNoticeTicker';
import type { MarkdownEditorHandle } from './components/MarkdownSlashEditor';
import type { DiscoverySection } from './components/PublicDiscoveryView';
import { AuthView } from './components/AuthView';
import { SmartBreadcrumb } from './components/SmartBreadcrumb';
import { HomeLandingView } from './components/HomeLandingView';
import { GoogleSignInButton } from './components/GoogleSignInButton';

// PRM-164: heavy non-initial views load on demand instead of bloating the
// first-paint chunk. FocusCanvas stays eager (no lazy split) so the /focus
// tab keeps its current instant-load shell. Each lazy view renders
// inside the fixed-height Suspense shell in <main> below (CLS = 0).
// PRM-172: safeLazy routes stale-chunk failures (previous deploy's hashes)
// through the one-shot cache-clearing reload instead of surfacing
// "Failed to fetch dynamically imported module" crashes.
const ThemesView = safeLazy(() => import('./components/ThemesView'), (m) => m.ThemesView);
const BackupView = safeLazy(() => import('./components/BackupView'), (m) => m.BackupView);
const ProUpgradeView = safeLazy(() => import('./components/ProUpgradeView'), (m) => m.ProUpgradeView);
const CheckoutView = safeLazy(() => import('./components/CheckoutView'), (m) => m.CheckoutView);
const BrandIdentityView = safeLazy(() => import('./components/BrandIdentityView'), (m) => m.BrandIdentityView);
const PetClubView = safeLazy(() => import('./components/PetClubView'), (m) => m.PetClubView);
const InnerPeaceView = safeLazy(() => import('./components/InnerPeaceView'), (m) => m.InnerPeaceView);
const WordBreakGame = safeLazy(() => import('./components/WordBreakGame'), (m) => m.WordBreakGame);
const AdminZoneView = safeLazy(() => import('./components/AdminZoneView'), (m) => m.AdminZoneView);
const ChangelogView = safeLazy(() => import('./components/ChangelogView'), (m) => m.ChangelogView);
const DeveloperApiView = safeLazy(() => import('./components/DeveloperApiView'), (m) => m.DeveloperApiView);
const BrandAdReportView = safeLazy(() => import('./components/BrandAdReportView'), (m) => m.BrandAdReportView);
/** Shared BlogView loader: safeLazy + deep-link/idle/hover prefetch all
 * funnel through the same dynamic import so the chunk fetches once. */
const loadBlogView = () => importWithRecovery(() => import('./components/BlogView'));
const BlogView = safeLazy(loadBlogView, (m) => m.BlogView);
const NetLogV2View = safeLazy(() => import('./components/NetLogV2View'), (m) => m.NetLogV2View);
const FinPocketView = safeLazy(() => import('./components/FinPocketView'), (m) => m.FinPocketView);
const UserGuideView = safeLazy(() => import('./components/UserGuideView'), (m) => m.UserGuideView);
const PublicDiscoveryView = safeLazy(() => import('./components/PublicDiscoveryView'), (m) => m.PublicDiscoveryView);
const ExtensionWelcomeView = safeLazy(() => import('./components/ExtensionWelcomeView'), (m) => m.ExtensionWelcomeView);
const SyncStatusModal = safeLazy(() => import('./components/SyncStatusModal'), (m) => m.SyncStatusModal);
const NotePrintModal = safeLazy(() => import('./components/NotePrintModal'), (m) => m.NotePrintModal);
import {
  fetchAdminGuideDownloadAnalytics,
  loadLocalGuideDownloadAnalytics,
} from './lib/guideDownloadClient';
import type {
  GuideDownloadAnalyticsSummary,
  GuideDownloadLogEntry,
  UserGuideRoleId,
} from './types/userGuide';
import type { AdSlotId, AdSurface, AdViewportBucket, DirectAdsState } from './types/ads';
import {
  loadDirectAdsStateSync,
  recordAdEventInState,
  saveDirectAdsStateSync,
} from './lib/adEngine';
import { evaluateAdVisibility } from './lib/adEntitlement';
import {
  broadcastDirectAdsState,
  fetchAdminDirectAdsState,
  postAdTelemetryEvent,
  subscribeDirectAdsUpdates,
  syncAdminDirectAdsStateToServer,
} from './lib/directAdsClient';
import {
  mapGoogleAuthError,
  resolveAuthenticatedUserRole,
  signInWithGoogleSSO,
  signOutGoogleSSO,
  readProfileHint,
  subscribeGoogleAuth,
  type GoogleUserProfile,
} from './lib/googleAuth';
import {
  ANONYMOUS_ROLE_STATE,
  clearCachedRoles,
  fetchServerRole,
  PENDING_ROLE_STATE,
  readCachedRole,
  roleStateFromPayload,
  writeCachedRole,
  type RoleHydrationState,
} from './lib/authRole';
import {
  applyQuickCaptureClip,
  broadcastSyncEvent,
  drainQueuedExtensionClips,
  formatSyncStatusLabel,
  getCurrentSurface,
  getSyncSenderId,
  loadSubVaultFromChromeStorage,
  loadSubVaultSnapshotSync,
  mergeFoldersWithConflictDetection,
  publishSessionEnvelope,
  resolveAccountEntitlement,
  saveSubVaultSnapshot,
  subscribeCrossSurfaceSync,
} from './lib/syncEngine';
import {
  getLocalDateKey,
  loadManualSyncQuotaSync,
  syncAfterNoteEdit,
  syncOnGoogleLogin,
  triggerManualAccountSync,
  isSyncBackendUnavailable,
  getSyncBackoffRemainingMs,
} from './lib/googleSyncClient';
import {
  LOCALE_COPY,
  type PublicTemplateItem,
  type SupportedLocale,
} from './data/seoContent';
import {
  applyRouteSeoHead,
  buildPathForTab,
  parseLocationRoute,
  resolveRouteSeoMeta,
  stripBasePath,
  withBasePath,
} from './lib/seoEngine';
import type {
  AdminStoreState,
  AnalyticsConfig,
  BrandingKitContent,
  BrandingKitPost,
  ChangelogEntry,
  FeatureFlags,
  GameEconomyConfig,
  NoticeEntry,
  PaymentOrder,
  PlanTier,
  TechNoteEntry,
  TechBlogPostEntry,
  PromoCodeEntry,
  PromoRedemptionEntry,
  UserRole,
} from './types/admin';
import {
  appendAuditEntry,
  buildUserDisplayRecord,
  loadAdminStateSync,
  getLegacyBlogPosts,
  isTechBlogPubliclyVisible,
  loadSandboxRoleSync,
  mapPlanTierToRole,
  saveAdminState,
  saveSandboxRole,
  upsertGoogleUserInDirectory,
  OFFICIAL_PRESS_RELEASE_ID,
} from './lib/adminStore';
import { refreshUiTranslations, getUiConfig, getUiTranslation } from './lib/uiTranslations';
import { getCanonicalOrigin } from './lib/appOriginPolicy';
import { APP_VERSION } from './lib/appVersion';
import { smartJumpToElement, smartJumpToId } from './lib/smartJump';
import { applyAnalyticsHeadTags, trackAnalyticsEvent } from './lib/analyticsInjector';
import type {
  AdminUserApiOverride,
  ApiAddOnPackId,
  ApiScope,
  PaidApiStateSnapshot,
} from './types/api';
import { getCurrentMonthKey, resolveEffectiveApiEntitlement } from './lib/apiTierPolicy';
import {
  activatePaidApiAddOn,
  createPaidApiKey,
  createPaidApiWebhook,
  deletePaidApiWebhook,
  fetchAccountApiState,
  fetchAdminApiOps,
  loadPaidApiStateSync,
  mirrorWorkspaceToApi,
  revokePaidApiKey,
  rotatePaidApiKey,
  testPaidApiWebhook,
  updateAdminUserApiOverride,
  type AccountApiStateResult,
} from './lib/paidApiClient';

interface ToastState {
  message: string;
  undo?: () => void;
}

const LOCALE_STORAGE_KEY = 'pinnote_ui_locale_v1';

function loadInitialLocale(): SupportedLocale {
  // Ngôn ngữ khởi tạo theo cấu hình D1 (ui_settings.public_default_lang, qua
  // cache đồng bộ ở d1I18n) — mặc định 'en' khi chưa từng tải được cấu hình.
  return getUiConfig().defaultLang;
}

type ChromeLocaleStorage = {
  chrome?: {
    storage?: {
      local?: {
        get?: (keys: string[], cb: (items: Record<string, unknown>) => void) => void;
        set?: (obj: Record<string, unknown>) => void;
      };
    };
  };
};

/** Persists the locale choice to localStorage and (inside the MV3 extension) chrome.storage.local. */
function persistLocalePreference(next: SupportedLocale): void {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
  } catch {
    // Ignore storage errors
  }
  try {
    (globalThis as ChromeLocaleStorage).chrome?.storage?.local?.set?.({
      [LOCALE_STORAGE_KEY]: next,
    });
  } catch {
    // Ignore extension storage errors
  }
}

function syncBrowserPath(tab: NavTab, slug?: string | null): string {
  const targetPath = buildPathForTab(tab, slug);
  if (typeof window === 'undefined') return targetPath;
  if (window.location.protocol === 'chrome-extension:') return targetPath;
  const currentFull = `${window.location.pathname}${window.location.search}`;
  if (currentFull !== targetPath) {
    try {
      window.history.pushState({ tab, slug: slug ?? null }, '', targetPath);
    } catch {
      // Ignore restricted history API contexts
    }
  }
  return targetPath.split('?')[0] || '/';
}

// PRM-153: Pro-trial countdown (Retention exchange). Fixed 40px height.
const TrialCountdownBar: React.FC<{
  expiresAt: string;
  locale: SupportedLocale;
  onUpgrade: () => void;
}> = ({ expiresAt, locale, onUpgrade }) => {
  const pickTrial = (text: { vi: string; en: string }) => (text.en);
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  // Client-side trial_expire (deduped per expiresAt in localStorage).
  useEffect(() => {
    trackTrialExpireIfDue(expiresAt);
  }, [expiresAt, nowMs]);
  const remainingMs = Math.max(0, Date.parse(expiresAt) - nowMs);
  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const clock = days > 0 ? `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return (
    <div role="status" className="h-[40px] px-3 border-b border-[#FBBC05] bg-[#FEF7E0] flex items-center justify-between gap-2 print:hidden">
      <span className="text-[11px] font-bold text-[#7A4D00] truncate">
        {pickTrial({ vi: 'Đang dùng thử Pro', en: 'Pro trial active' })}
        <span className="font-mono-num tabular-nums"> · {clock}</span>
      </span>
      <button
        type="button"
        onClick={onUpgrade}
        className="min-h-[30px] px-3 bg-[#34A853] hover:bg-[#2B8A44] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
      >
        {pickTrial({ vi: 'Giữ Pro — Chỉ từ $48/năm', en: 'Keep Pro — from $48/yr' })}
      </button>
    </div>
  );
};

export default function App() {
  const initialRoute =
    typeof window !== 'undefined'
      ? parseLocationRoute(window.location.pathname, window.location.search)
      : { tab: 'notes' as NavTab, slug: null, pathname: '/', isPrivateWorkspacePath: false };

  // Zero-latency synchronous hydration from localStorage (<5ms, zero spinner)
  const [state, setState] = useState<AppState>(() => {
    const hydrated = storageAdapter.loadSync();
    if (
      initialRoute.tab === 'game' &&
      typeof window !== 'undefined' &&
      window.innerWidth >= VIEWPORT_DUO_MIN_PX
    ) {
      return { ...hydrated, activeTab: 'notes', duoRightMode: 'break' };
    }
    if (
      initialRoute.pathname !== '/' ||
      initialRoute.tab !== 'notes'
    ) {
      return { ...hydrated, activeTab: initialRoute.tab };
    }
    return hydrated;
  });
  const [routeSlug, setRouteSlug] = useState<string | null>(initialRoute.slug);
  const [currentPathname, setCurrentPathname] = useState<string>(initialRoute.pathname);
  const [locale, setLocale] = useState<SupportedLocale>(() => loadInitialLocale());
  const [uiConfig, setUiConfig] = useState(() => getUiConfig());
  // PRM-159: live locale mirror for async auth callbacks (single-language errors).
  const localeRef = useRef<SupportedLocale>(locale);
  // PRM-150/PRM-170: landing and workspace are English-first.
  const [landingLocale, setLandingLocale] = useState<SupportedLocale>('en');
  const [miniGameMode, setMiniGameMode] = useState<'wordbreak' | 'labubu'>(
    initialRoute.tab === 'game' && initialRoute.slug === 'labubu' ? 'labubu' : 'wordbreak'
  );
  const [adminTrailSegment, setAdminTrailSegment] = useState<{ vi: string; en: string } | null>(null);
  const [wordBreakPoints, setWordBreakPoints] = useState<number>(() =>
    loadWordBreakScore(null).lifetimePoints
  );
  const [menuVisits, setMenuVisits] = useState<MenuVisitsMap>(() => loadMenuVisits());
  const [blogVisits, setBlogVisits] = useState<Record<string, number>>(() => loadBlogVisits());
  const lastTabForDwellRef = useRef<NavTab | null>(null);
  const tabEnteredAtRef = useRef(Date.now());

  const { secondsRef: retentionSecondsRef, minuteTick: retentionMinuteTick } = useActiveRetention();
  const prevPaidAccountRef = useRef<{ sub: string | null; paid: boolean }>({ sub: null, paid: false });
  const [adminState, setAdminState] = useState<AdminStoreState>(() => loadAdminStateSync());
  const [sandboxRole, setSandboxRole] = useState<UserRole>(() =>
    loadSandboxRoleSync(storageAdapter.loadSync().license.active ? 'pro' : 'free')
  );
  const [googleProfile, setGoogleProfile] = useState<GoogleUserProfile | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  // CLS hotfix: last Firebase-verified identity, read synchronously so the
  // header chrome paints the real account on first frame (display-only).
  const [profileHint] = useState(() => readProfileHint());
  const headerProfile: { name: string; picture: string } | null =
    googleProfile ?? (authResolved ? null : profileHint);
  const [roleHydration, setRoleHydration] = useState<RoleHydrationState>(PENDING_ROLE_STATE);
  // PRM-153: latest silent-revalidate closure, exposed via
  // refreshRoleHydration() so checkout/retention flows can re-check the
  // server entitlement on demand (e.g. right after a Polar payment).
  const refreshRoleRef = useRef<(() => Promise<boolean>) | null>(null);
  const storageOwnerRef = useRef<string>(GUEST_STORAGE_OWNER);

  useEffect(() => {
    setWordBreakPoints(loadWordBreakScore(googleProfile?.sub ?? null).lifetimePoints);
  }, [googleProfile?.sub]);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sandboxOpen, setSandboxOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('demo') === '1';
  });
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [newFolderModalOpen, setNewFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [iosModalOpen, setIosModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [breakSuggestion, setBreakSuggestion] = useState<'pause' | 'completed' | null>(null);
  const [highlightedNoticeId, setHighlightedNoticeId] = useState<string | null>(null);
  const [scrollToNoticesNonce, setScrollToNoticesNonce] = useState(0);
  const [printNoteTarget, setPrintNoteTarget] = useState<{
    note: NoteSlot;
    folderName: string;
  } | null>(null);
  // Honest initial state: nothing is 'synced' until a verified server 2xx.
  const [syncStatus, setSyncStatus] = useState<SyncHealthStatus>('pending');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncHydration, setSyncHydration] = useState<'idle' | 'loading' | 'hydrated' | 'error'>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncTrigger, setLastSyncTrigger] = useState<'login' | 'auto-edit' | 'manual' | 'local'>('local');
  const [pendingChangesCount, setPendingChangesCount] = useState(0);
  const [syncConflicts, setSyncConflicts] = useState<SyncConflictItem[]>([]);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [manualSyncQuota, setManualSyncQuota] = useState<ManualSyncQuotaState>(() =>
    loadManualSyncQuotaSync(null)
  );
  const [paidApiState, setPaidApiState] = useState<PaidApiStateSnapshot>(() =>
    loadPaidApiStateSync()
  );
  const [accountApiView, setAccountApiView] = useState<AccountApiStateResult | null>(null);
  const [directAdsState, setDirectAdsState] = useState<DirectAdsState>(() => loadDirectAdsStateSync());
  const [partnerReportCampaignId, setPartnerReportCampaignId] = useState<string | null>(null);
  const [guideDownloads, setGuideDownloads] = useState<GuideDownloadAnalyticsSummary>(() =>
    loadLocalGuideDownloadAnalytics()
  );
  const [adminInitialSection, setAdminInitialSection] = useState<
    'studio-notices' | 'studio-press' | 'studio-branding' | 'api-dashboard' | null
  >(null);
  const toastTimerRef = useRef<number | null>(null);
  const syncPulseTimerRef = useRef<number | null>(null);
  const editAutoSyncTimerRef = useRef<number | null>(null);
  const latestFoldersRef = useRef<Folder[]>(state.folders);
  latestFoldersRef.current = state.folders;

  // Refs for Behavioral UX: exact cursor restoration & quiet natural-pause detection
  const pane1SectionRef = useRef<HTMLElement | null>(null);
  const pane2SectionRef = useRef<HTMLElement | null>(null);
  const noteEditorRefs = useRef<Record<number, MarkdownEditorHandle | null>>({});
  const lastCursorRef = useRef<{ slotIndex: 0 | 1 | 2; start: number; end: number }>({
    slotIndex: 0,
    start: 0,
    end: 0,
  });
  const previousRightModeRef = useRef<DuoRightMode>('folder');
  const hasTypedInSessionRef = useRef(false);
  const lastTypingAtRef = useRef<number>(0);
  const breakDismissedUntilRef = useRef<number>(0);

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, isExtension, install } = usePWAInstall();

  // Hydrate asynchronously from chrome.storage.local when running in Chrome Extension MV3
  useEffect(() => {
    let mounted = true;
    storageAdapter.hydrateChromeStorage().then((chromeState) => {
      if (mounted && chromeState) {
        setState(chromeState);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback((message: string, undo?: () => void) => {
    setToast({ message, undo });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, undo ? 5200 : 2800);
  }, []);

  const updateState = useCallback((updater: (prev: AppState) => AppState) => {
    setState((prev) => {
      const next = updater(prev);
      storageAdapter.save(next);
      return next;
    });
  }, []);

  const updateAdminState = useCallback(
    (updater: (prev: AdminStoreState) => AdminStoreState) => {
      setAdminState((prev) => {
        const next = updater(prev);
        saveAdminState(next);
        return next;
      });
    },
    []
  );

  const navigateToTab = useCallback(
    (requestedTab: NavTab, slug: string | null = null) => {
      // PRM-150: the landing page is web-only — inside the MV3 extension the
      // root surface is always the Notes workspace at /pinnote.
      const tab: NavTab =
        requestedTab === 'home' &&
        typeof window !== 'undefined' &&
        window.location.protocol === 'chrome-extension:'
          ? 'notes'
          : requestedTab;
      setMenuVisits(recordMenuVisit(tab));
      const nextPath = syncBrowserPath(tab, slug);
      trackAnalyticsEvent('page_view', { page_path: nextPath });
      const apply = () => {
        setRouteSlug(slug);
        setCurrentPathname(nextPath);
        updateState((prev) => ({ ...prev, activeTab: tab }));
      };
      // Blog chunk loads async: transition keeps the current screen painted
      // until BlogView is ready instead of flashing the Suspense fallback.
      if (tab === 'blog') React.startTransition(apply);
      else apply();
    },
    [updateState]
  );

  // Blog tier-2: admin overrides (full bodies) load lazily on first Blog/
  // Admin entry — boot state above is metadata-only. Deep-links also warm
  // the article body in parallel with the BlogView chunk (no waterfall).
  const blogOverridesLoadedRef = useRef(false);
  useEffect(() => {
    if (state.activeTab !== 'blog' && state.activeTab !== 'admin') return;
    if (!blogOverridesLoadedRef.current) {
      blogOverridesLoadedRef.current = true;
      void import('./lib/blogOverrides')
        .then((m) => {
          const overrides = m.loadBlogOverrides(getLegacyBlogPosts());
          if (overrides.length > 0) {
            setAdminState((prev) => ({
              ...prev,
              techBlogPosts: m.mergeBlogOverridePosts(prev.techBlogPosts, overrides),
            }));
          }
        })
        .catch(() => {
          blogOverridesLoadedRef.current = false;
        });
    }
    if (state.activeTab === 'blog' && routeSlug) {
      void loadBlogView();
      const post = adminState.techBlogPosts.find((p) => p.slug === routeSlug);
      if (post) {
        void resolvePostBody(post, 'vi');
        void resolvePostBody(post, 'en');
      }
    }
  }, [state.activeTab, routeSlug, adminState.techBlogPosts]);

  // Idle prefetch of the BlogView chunk after load (skipped on Data Saver);
  // hover/focus on the Blog nav button warms it on demand.
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    let idleId: number | undefined;
    let timer: number | undefined;
    const schedule = () => {
      const w = window as unknown as {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof w.requestIdleCallback === 'function') {
        idleId = w.requestIdleCallback(() => void loadBlogView(), { timeout: 4000 });
      } else {
        timer = window.setTimeout(() => void loadBlogView(), 2500);
      }
    };
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });
    return () => {
      window.removeEventListener('load', schedule);
      const w = window as unknown as { cancelIdleCallback?: (id: number) => void };
      if (idleId !== undefined) w.cancelIdleCallback?.(idleId);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  /** Dedicated checkout route with the selected plan preserved in the query string. */
  const navigateToCheckout = useCallback(
    (planId: PricingPlanId) => {
      setMenuVisits(recordMenuVisit('checkout'));
      try {
        window.history.pushState({ tab: 'checkout', slug: null }, '', `/checkout?plan=${planId}`);
      } catch {
        // Ignore restricted history API contexts (extension surface)
      }
      setRouteSlug(null);
      setCurrentPathname('/checkout');
      trackAnalyticsEvent('page_view', { page_path: '/checkout' });
      updateState((prev) => ({ ...prev, activeTab: 'checkout' }));
    },
    [updateState]
  );

  // Menu dwell tracking: flush time spent on the previous tab whenever it changes.
  useEffect(() => {
    const prev = lastTabForDwellRef.current;
    if (prev && prev !== state.activeTab) {
      const secs = (Date.now() - tabEnteredAtRef.current) / 1000;
      if (secs >= 1) setMenuVisits(recordMenuDwell(prev, secs));
    }
    if (prev !== state.activeTab) {
      if (prev === null) setMenuVisits(recordMenuVisit(state.activeTab));
      lastTabForDwellRef.current = state.activeTab;
      tabEnteredAtRef.current = Date.now();
    }
  }, [state.activeTab]);

  // Mini-game mode selection stays in sync with the /game[/labubu] sub-route
  // whenever the full-page Game tab is active (duo-pane URL is synced by the duo effect).
  const handleSelectMiniGame = useCallback(
    (mode: 'wordbreak' | 'labubu') => {
      setMiniGameMode(mode);
      if (state.activeTab === 'game') {
        const nextPath = syncBrowserPath('game', mode === 'labubu' ? 'labubu' : null);
        setRouteSlug(mode === 'labubu' ? 'labubu' : null);
        setCurrentPathname(nextPath);
      }
    },
    [state.activeTab]
  );

  // Deep links: /word-break/labubu lands directly in Labubu Pet Cuddle.
  useEffect(() => {
    if (state.activeTab !== 'game') return;
    if (routeSlug === 'labubu') setMiniGameMode('labubu');
    else if (routeSlug === 'wordbreak') setMiniGameMode('wordbreak');
  }, [state.activeTab, routeSlug]);

  // Copy the exact current sub-route URL (breadcrumb copy-link button).
  const handleCopyCurrentLink = useCallback(() => {
    const url = window.location.href;
    const done = () => showToast('Link copied');
    try {
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(url).then(done).catch(() => done());
      } else {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        done();
      }
    } catch {
      done();
    }
  }, [showToast]);

  const googleSubRef = useRef<string | null>(null);
  useEffect(() => {
    googleSubRef.current = googleProfile?.sub ?? null;
    setMonetizationUserSub(googleProfile?.sub ?? null);
  }, [googleProfile?.sub]);

  // Route tracking: record each distinct (tab, slug, pathname) landing once
  // per navigation (covers tab clicks, popstate, and deep-link arrivals).
  const lastRecordedRouteRef = useRef<string>('');
  useEffect(() => {
    const key = `${state.activeTab}:${routeSlug ?? ''}:${currentPathname}`;
    if (lastRecordedRouteRef.current === key) return;
    lastRecordedRouteRef.current = key;
    const canonicalPath = buildPathForTab(state.activeTab, routeSlug).split('?')[0];
    recordRouteVisit(canonicalPath, { tab: state.activeTab, sub: googleSubRef.current });
  }, [state.activeTab, routeSlug, currentPathname, googleProfile?.sub]);

  const handleToggleLocale = useCallback(() => {
    const next: SupportedLocale = locale === 'vi' ? 'en' : 'vi';
    setLocale(next);
    persistLocalePreference(next);
  }, [locale]);

  const handleSetLocale = useCallback((next: SupportedLocale) => {
    setLocale(next);
    persistLocalePreference(next);
  }, []);

  const handleLandingLocaleChange = useCallback(
    (next: SupportedLocale) => {
      setLandingLocale(next);
      handleSetLocale(next);
    },
    [handleSetLocale]
  );

  // Bản dịch UI từ D1 (ui_translations): tải cache nền một lần lúc khởi động;
  // offline/API lỗi thì giữ nguyên cache + chuỗi đóng gói (xem uiTranslations.ts).
  // Deferred to idle: the 42KB ?scope=all fetch must not compete with the
  // main chunk / LCP hero during the first paint on slow networks.
  useEffect(() => {
    let cancelled = false;
    const run = () => {
      if (!cancelled) {
        void refreshUiTranslations().then(() => {
          if (!cancelled) setUiConfig(getUiConfig());
        });
      }
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(run, { timeout: 3000 });
      return () => {
        cancelled = true;
        w.cancelIdleCallback?.(id);
      };
    }
    const t = window.setTimeout(run, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, []);

  // Keep <html lang> truthful for screen readers/SEO as the user toggles.
  // On the EN-first landing the landing locale wins over the workspace one.
  useEffect(() => {
    localeRef.current = locale;
    if (typeof document !== 'undefined') {
      document.documentElement.lang =
        state.activeTab === 'home' ? landingLocale : locale;
    }
  }, [locale, landingLocale, state.activeTab]);

  // Chrome Extension surfaces share one origin's localStorage, but adopt a
  // locale previously saved to chrome.storage.local when this surface has no
  // local preference yet (no ?lang= override either).
  useEffect(() => {
    if (typeof window === 'undefined' || window.location.protocol !== 'chrome-extension:') return;
    try {
      if (new URLSearchParams(window.location.search).get('lang')) return;
      if (window.localStorage.getItem(LOCALE_STORAGE_KEY)) return;
      (globalThis as ChromeLocaleStorage).chrome?.storage?.local?.get?.(
        [LOCALE_STORAGE_KEY],
        (items) => {
          const saved = items?.[LOCALE_STORAGE_KEY];
          if (saved === 'en') setLocale('en');
        }
      );
    } catch {
      // Ignore extension storage errors
    }
  }, []);

  const handleUseTemplate = useCallback(
    (template: PublicTemplateItem) => {
      const now = Date.now();
      updateState((prev) => {
        const existingFolder = prev.folders.find(
          (f) => f.name.toLowerCase() === template.folderName.toLowerCase()
        );
        if (existingFolder) {
          const nextFolders = prev.folders.map((folder) => {
            if (folder.id !== existingFolder.id) return folder;
            const nextNotes = [...folder.notes] as Folder['notes'];
            nextNotes[0] = {
              ...nextNotes[0],
              title: template.slotTitle,
              content: template.content,
              updatedAt: now,
            };
            return { ...folder, notes: nextNotes };
          });
          return {
            ...prev,
            folders: nextFolders,
            activeFolderId: existingFolder.id,
            activeNoteIndex: 0,
            activeTab: 'notes',
          };
        }

        const folderId = `tpl-${template.slug}-${now}`;
        const newFolder: Folder = {
          id: folderId,
          name: template.folderName,
          isDefault: false,
          createdAt: now,
          notes: createNoteSlots(
            folderId,
            [template.slotTitle, 'Scratchpad', 'Links'],
            [template.content, '', '']
          ),
        };
        return {
          ...prev,
          folders: [...prev.folders, newFolder],
          activeFolderId: folderId,
          activeNoteIndex: 0,
          activeTab: 'notes',
        };
      });
      const nextPath = syncBrowserPath('notes');
      setRouteSlug(null);
      setCurrentPathname(nextPath);
      showToast(`Loaded template "${template.title}" into PinNote.`);
    },
    [showToast, updateState]
  );

  // Sync strict route-level SEO metadata, index/noindex boundaries, canonical, OG & JSON-LD
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const seoBlogPost =
      state.activeTab === 'blog' && routeSlug
        ? (adminState.techBlogPosts.find((p) => p.slug === routeSlug &&
            isTechBlogPubliclyVisible(p)) ?? null)
        : null;
    const seoMeta = resolveRouteSeoMeta(
      state.activeTab,
      routeSlug,
      currentPathname,
      getCanonicalOrigin(),
      seoBlogPost
        ? {
            titleVi: seoBlogPost.titleVi,
            titleEn: seoBlogPost.titleEn,
            excerptVi: seoBlogPost.excerptVi,
            excerptEn: seoBlogPost.excerptEn,
            publishDate: seoBlogPost.publishDate,
            tags: seoBlogPost.tags,
            author: seoBlogPost.author,
            coverImage: seoBlogPost.coverImage,
          }
        : null
    );
    applyRouteSeoHead(
      seoMeta,
      state.activeTab === 'home' ? landingLocale : locale
    );
  }, [state.activeTab, routeSlug, currentPathname, locale, landingLocale]);

  // Sync optional GA4 & GSC <head> tags whenever config changes
  useEffect(() => {
    applyAnalyticsHeadTags(adminState.analyticsConfig);
  }, [adminState.analyticsConfig]);

  // Keyboard shortcut Ctrl+Shift+D (or Cmd+Shift+D) toggles Sandbox Role Switcher
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setSandboxOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Listen to browser Back/Forward across all public discovery & private workspace routes
  useEffect(() => {
    const onPopState = () => {
      const parsed = parseLocationRoute(window.location.pathname, window.location.search);
      setRouteSlug(parsed.slug);
      setCurrentPathname(parsed.pathname);
      const duo = window.innerWidth >= VIEWPORT_DUO_MIN_PX;
      setState((prev) => {
        // Duo layout hosts Word Break inside Pane 2 (tab stays `notes`).
        if (duo && parsed.tab === 'game') {
          if (prev.duoRightMode !== 'break') previousRightModeRef.current = prev.duoRightMode;
          return { ...prev, activeTab: 'notes', duoRightMode: 'break' };
        }
        if (duo && parsed.tab === 'notes' && prev.duoRightMode === 'break') {
          const restore: DuoRightMode =
            previousRightModeRef.current === 'break' ? 'folder' : previousRightModeRef.current;
          return { ...prev, activeTab: 'notes', duoRightMode: restore };
        }
        return { ...prev, activeTab: parsed.tab };
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Subscribe to unified Google SSO session state (PWA + Chrome Extension alignment)
  // PRM-159: redirect-settlement errors (e.g. mobile storage partitioning)
  // surface as a single-language message instead of a silent logged-out loop.
  useEffect(() => {
    return subscribeGoogleAuth(
      (profile) => {
        setGoogleProfile(profile);
        setAuthResolved(true);
        if (profile) {
          setAuthError(null);
        }
      },
      (error) => {
        setAuthError(mapGoogleAuthError(error, localeRef.current === 'vi' ? 'vi' : 'en'));
      }
    );
  }, []);

  // Silent global role pre-check: hydrate the authoritative role once per
  // signed-in user (sessionStorage cache first, then background /api/auth/me
  // revalidation). Sub-route navigation renders instantly from this store —
  // no per-page permission-check flash. Cleared on logout or server 401/403.
  useEffect(() => {
    if (!authResolved) return;
    if (!googleProfile) {
      clearCachedRoles();
      setRoleHydration((prev) => (prev.status === 'anonymous' ? prev : ANONYMOUS_ROLE_STATE));
      return;
    }
    const sub = googleProfile.sub;
    const cached = readCachedRole(sub);
    if (cached) setRoleHydration(cached);
    let cancelled = false;
    const revalidate = async (): Promise<boolean> => {
      const res = await fetchServerRole();
      if (cancelled) return false;
      if (res.kind === 'denied') {
        clearCachedRoles();
        setRoleHydration((prev) => (prev.userSub === sub ? ANONYMOUS_ROLE_STATE : prev));
        return false;
      }
      if (res.kind === 'ok') {
        writeCachedRole(sub, res.payload);
        setRoleHydration(roleStateFromPayload(sub, res.payload));
        return Boolean(res.payload.entitlement?.isPro ?? res.payload.permissions?.isPro) || Boolean(res.payload.permissions?.isAdmin);
      }
      // Network unavailable: keep cache; without cache fall back to the
      // synchronous local allowlist verdict already embedded in the profile.
      if (!cached) {
        setRoleHydration((prev) =>
          prev.userSub === sub && prev.status === 'ready'
            ? prev
            : {
                status: 'ready',
                role: googleProfile.isAdmin ? 'admin' : 'free',
                isAdmin: googleProfile.isAdmin,
                isPro: false,
                zones: googleProfile.isAdmin ? ['internal-techblog', 'admin', 'pro-features'] : [],
                userSub: sub,
                verifiedAt: null,
                entitlement: null,
              },
        );
      }
      return cached?.isPro ?? false;
    };
    refreshRoleRef.current = revalidate;
    void revalidate();
    const timer = window.setInterval(() => { void revalidate(); }, 5 * 60_000);
    const onVisible = () => { if (document.visibilityState === 'visible') void revalidate(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authResolved, googleProfile?.sub]);

  // PRM-153: on-demand server revalidation (post-Polar-payment, post-trial).
  const refreshRoleHydration = useCallback(async (): Promise<boolean> => {
    const refresh = refreshRoleRef.current;
    if (!refresh) return false;
    return refresh();
  }, []);

  // User-scoped storage isolation (PRM-146): switching identity (login,
  // logout, account switch) swaps the notes bucket to that user's own
  // namespace — a guest or another account never reads the previous
  // user's persisted state. Current tab is preserved to avoid nav jumps.
  useEffect(() => {
    if (!authResolved) return;
    const nextOwner = googleProfile?.sub ?? GUEST_STORAGE_OWNER;
    if (storageOwnerRef.current === nextOwner) return;
    storageOwnerRef.current = nextOwner;
    setStorageOwner(nextOwner);
    const bucket = storageAdapter.loadSyncForOwner(nextOwner);
    setState((prev) => ({ ...bucket, activeTab: prev.activeTab }));
  }, [authResolved, googleProfile?.sub]);

  // Authoritative RBAC & Google-ID-linked Entitlement Resolution
  const localAccountEntitlement = resolveAccountEntitlement(
    googleProfile,
    adminState,
    state.license.active,
    state.license.plan,
    state.license.status
  );
  // PRM-153: once the server has answered for this signed-in user, its D1
  // entitlement is the source of truth — a stale local license/cache can
  // no longer self-grant Pro when the server says free. Before that
  // answer (or for guests) the local resolution above applies unchanged.
  const serverEntitlement = Boolean(
    googleProfile && roleHydration.status === 'ready' && roleHydration.userSub === googleProfile.sub && roleHydration.entitlement,
  )
    ? roleHydration.entitlement
    : null;
  const accountEntitlement = (() => {
    if (!serverEntitlement || !googleProfile) return localAccountEntitlement;
    const ent = serverEntitlement;
    const planTier: PlanTier = !ent.isPro
      ? 'Free'
      : ent.planTier === 'Lifetime' || ent.source === 'admin'
        ? 'Lifetime'
        : ent.planTier === 'Pro Yearly'
          ? 'Pro Yearly'
          : 'Pro Monthly';
    return {
      ...localAccountEntitlement,
      planTier,
      effectiveRole: (planTier === 'Lifetime' ? 'lifetime' : planTier === 'Free' ? 'free' : 'pro') as typeof localAccountEntitlement.effectiveRole,
      status: ent.isPro ? ('active' as const) : localAccountEntitlement.isLocked ? ('revoked' as const) : ('expired' as const),
    };
  })();
  const effectiveRole: UserRole = googleProfile
    ? resolveAuthenticatedUserRole(googleProfile, adminState.users, state.license)
    : sandboxRole === 'admin'
      ? 'free'
      : sandboxRole;
  // Strict RBAC: Admin privileges ONLY when authenticated via Google SSO matching the configured allowlist
  const isAdmin = Boolean(googleProfile && googleProfile.isAdmin && effectiveRole === 'admin');
  // Silent role store readiness: cache hit hydrates in the same render the
  // profile appears, so role-gated views never flash a checks/403 state.
  const cachedRole = useMemo(
    () => (googleProfile?.sub ? readCachedRole(googleProfile.sub) : null),
    [googleProfile?.sub],
  );
  const roleReady = roleHydration.status === 'ready' || cachedRole !== null;
  const roleIsAdmin = Boolean(
    (roleHydration.userSub && roleHydration.userSub === googleProfile?.sub && roleHydration.isAdmin) ||
      cachedRole?.isAdmin,
  );
  const isPro = googleProfile
    ? serverEntitlement
      ? Boolean(serverEntitlement.isPro || isAdmin)
      : isAdmin ||
        effectiveRole === 'pro' ||
        effectiveRole === 'lifetime' ||
        (!accountEntitlement.isLocked &&
          accountEntitlement.status === 'active' &&
          accountEntitlement.planTier !== 'Free')
    : state.license.active || effectiveRole === 'pro' || effectiveRole === 'lifetime' || isAdmin;
  const activeThemeId: ThemeId = isPro ? state.theme : 'google-flat';
  const gameEnabled = adminState.featureFlags.wordscapesMiniGame;
  const labubuEnabled = adminState.featureFlags.labubuPetCuddle;

  // Labubu Pro welcome gift: the moment a signed-in account becomes paid,
  // grant exactly one pending Gift Box (written only for paid accounts).
  useEffect(() => {
    const sub = googleProfile?.sub ?? null;
    const paid = Boolean(googleProfile && isPro);
    const prev = prevPaidAccountRef.current;
    if (sub && paid && !(prev.sub === sub && prev.paid)) {
      grantProWelcomeGiftBox(sub);
    }
    prevPaidAccountRef.current = { sub, paid };
  }, [googleProfile?.sub, isPro]);
  const pendingOrdersCount = adminState.orders.filter((o) => o.status === 'Pending').length;
  // PRM-157: count from the SAME merged builder /changelog renders
  // (admin-published + generated PUBLIC entries, deduped) — counting only
  // adminState.changelogs showed 0 while the page listed dozens of releases.
  const publishedChangelogCount = useMemo(() => {
    // Same dedup semantics as buildPublicChangelogItems (admin published
    // wins by version/sourceSha), computed from the lightweight generated
    // keys so the full ~480KB changelog array stays out of the main chunk
    // (it ships only in the lazy ChangelogView/Admin chunks).
    const entries = adminState.changelogs;
    const adminPublished = entries.filter((e) => e.status === 'published');
    const adminVersions = new Set(adminPublished.map((e) => e.version));
    const adminSourceShas = new Set(
      entries.filter((e) => e.sourceSha).map((e) => e.sourceSha as string),
    );
    const autoCount = PUBLIC_CHANGELOG_KEYS.filter((key) => {
      const sep = key.indexOf('\u0001');
      const version = sep >= 0 ? key.slice(0, sep) : key;
      const sourceSha = sep >= 0 ? key.slice(sep + 1) : '';
      return !adminVersions.has(version) && !adminSourceShas.has(sourceSha);
    }).length;
    return adminPublished.length + autoCount;
  }, [adminState.changelogs]);
  const themeTokens = THEMES[activeThemeId] ?? THEMES['google-flat'];
  const activeFolder =
    state.folders.find((f) => f.id === state.activeFolderId) ?? state.folders[0];
  const secondaryFolder =
    state.folders.find((f) => f.id === state.secondaryFolderId) ??
    state.folders[1] ??
    state.folders[0];
  const totalWords = countFolderWords(state.folders);
  const canInstallPWA = !isInstalled && !isExtension && (isInstallable || isIOS);

  // Authoritative Ad-Visibility & Tier Entitlement evaluation (PWA + Chrome Extension)
  const adVisibility = useMemo(
    () =>
      evaluateAdVisibility({
        adsEnabled: directAdsState.governance.adsEnabled,
        effectiveRole,
        planTier: accountEntitlement.planTier,
        isAdmin,
        isPro,
        license: state.license,
        activeTab: state.activeTab,
      }),
    [
      directAdsState.governance.adsEnabled,
      effectiveRole,
      accountEntitlement.planTier,
      isAdmin,
      isPro,
      state.license,
      state.activeTab,
    ]
  );

  const adSurface: AdSurface = isExtension ? 'extension' : 'pwa';
  // Automatic bucket from the device's real viewport (no manual preset
  // switcher): <600px stacks single-column, 600–1023px splits duo,
  // >=1024px uses the wide desktop shell.
  const viewportBucket = useViewportBucket();
  const adViewportBucket: AdViewportBucket =
    viewportBucket === 'single' ? 'single-390' : viewportBucket === 'duo' ? 'duo-780' : 'desktop';
  const isDiscoveryTab =
    state.activeTab === 'templates' ||
    state.activeTab === 'guides' ||
    state.activeTab === 'features' ||
    state.activeTab === 'extension';

  // Keep Direct Brand Ads state synchronized across tabs/extension and load Admin server store
  useEffect(() => {
    const unsub = subscribeDirectAdsUpdates(() => {
      setDirectAdsState(loadDirectAdsStateSync());
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    void fetchAdminDirectAdsState().then((serverAds) => {
      if (active && serverAds) {
        setDirectAdsState(serverAds);
        saveDirectAdsStateSync(serverAds);
      }
    });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const handleRecordAdEvent = useCallback(
    (payload: {
      type: 'impression' | 'click';
      campaignId: string;
      creativeId: string;
      slotId: string;
      surface: AdSurface;
      viewportBucket: AdViewportBucket;
      userTier: 'guest' | 'free';
    }) => {
      setDirectAdsState((prev) => {
        const next = recordAdEventInState(prev, payload);
        saveDirectAdsStateSync(next);
        broadcastDirectAdsState(next);
        return next;
      });
      void postAdTelemetryEvent(payload);
    },
    []
  );

  const handleAdminUpdateDirectAdsState = useCallback(
    (next: DirectAdsState, auditAction: string, auditDetails: string) => {
      if (!isAdmin) return;
      setDirectAdsState(next);
      saveDirectAdsStateSync(next);
      void syncAdminDirectAdsStateToServer(next);
      updateAdminState((prev) => ({
        ...prev,
        auditLog: appendAuditEntry(
          prev.auditLog,
          googleProfile?.email || 'admin@pinnote.app',
          auditAction,
          'ADS',
          auditDetails
        ),
      }));
    },
    [isAdmin, googleProfile?.email, updateAdminState]
  );

  const handleOpenPartnerReport = useCallback(
    (campaignId: string, shareToken: string) => {
      setPartnerReportCampaignId(campaignId);
      navigateToTab('partner-report', shareToken);
    },
    [navigateToTab]
  );

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', themeTokens.swatchPrimary);
    }
  }, [themeTokens]);

  const pulseSyncCompleted = useCallback(() => {
    if (syncPulseTimerRef.current) {
      window.clearTimeout(syncPulseTimerRef.current);
    }
    setSyncStatus('syncing');
    syncPulseTimerRef.current = window.setTimeout(() => {
      setSyncStatus((prev) => (prev === 'conflict' ? 'conflict' : isOnline ? 'synced' : 'offline'));
      setLastSyncedAt(Date.now());
    }, 260);
  }, [isOnline]);

  // Refresh daily manual sync quota whenever user identity changes or date boundary rolls over
  useEffect(() => {
    setManualSyncQuota(loadManualSyncQuotaSync(googleProfile?.sub ?? null));
    if (!googleProfile) return;
    const intervalId = window.setInterval(() => {
      const today = getLocalDateKey();
      setManualSyncQuota((prev) =>
        prev.dateKey !== today ? loadManualSyncQuotaSync(googleProfile.sub) : prev
      );
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, [googleProfile]);

  // Clean up debounced edit auto-sync timer on unmount
  useEffect(() => {
    return () => {
      if (editAutoSyncTimerRef.current) window.clearTimeout(editAutoSyncTimerRef.current);
    };
  }, []);

  // Reflect offline/online network transitions cleanly and flush pending local-first edits on reconnect
  useEffect(() => {
    if (!isOnline) {
      setSyncStatus('offline');
      return;
    }
    if (syncConflicts.length > 0) {
      setSyncStatus('conflict');
      return;
    }
    if (pendingChangesCount > 0) {
      if (googleProfile) {
        saveSubVaultSnapshot(googleProfile.sub, state.folders, getCurrentSurface());
        setSyncStatus('syncing');
        void syncAfterNoteEdit(
          googleProfile.sub,
          state.folders,
          accountEntitlement.planTier
        ).then((res) => {
          if (res.ok && res.source === 'server') {
            if (res.manualQuota) setManualSyncQuota(res.manualQuota);
            setPendingChangesCount(0);
            setSyncError(null);
            setLastSyncTrigger('auto-edit');
            setLastSyncedAt(res.syncedAt ?? Date.now());
            setSyncStatus('synced');
          } else if (res.backendUnavailable || res.localOnly) {
            // Device-local save only — nothing reached D1, never claim Synced.
            setPendingChangesCount((c) => Math.max(1, c));
            setSyncError(res.errorMessage ?? 'Chưa đồng bộ đám mây · Not cloud-synced yet');
            setSyncStatus('pending');
          } else if (res.suppressed) {
            setPendingChangesCount((c) => Math.max(1, c));
            setSyncStatus('pending');
          } else {
            setSyncError(res.errorMessage ?? 'Đồng bộ thất bại · Sync failed');
            setSyncStatus('retry');
          }
        });
      } else {
        setPendingChangesCount(0);
        pulseSyncCompleted();
      }
      broadcastSyncEvent({
        type: 'NOTES_SYNC',
        senderId: getSyncSenderId(),
        googleSub: googleProfile?.sub ?? null,
        folders: state.folders,
        updatedAt: Date.now(),
        originSurface: getCurrentSurface(),
      });
    } else if (syncStatus === 'offline') {
      setSyncStatus('synced');
    }
  }, [
    isOnline,
    pendingChangesCount,
    syncConflicts.length,
    googleProfile,
    state.folders,
    accountEntitlement.planTier,
    pulseSyncCompleted,
    syncStatus,
  ]);

  // AUTO-SYNC TRIGGER #1: On Successful Google Login (Pulls & merges local, extension & cloud vault; never consumes 3/day manual cap)
  useEffect(() => {
    if (!googleProfile) return;
    let cancelled = false;
    const surfaceLabel: 'PWA' | 'Extension' = isExtension ? 'Extension' : 'PWA';

    updateAdminState((prev) => ({
      ...prev,
      users: upsertGoogleUserInDirectory(prev.users, googleProfile, surfaceLabel),
    }));

    setManualSyncQuota(loadManualSyncQuotaSync(googleProfile.sub));

    // Non-destructive timestamp merge helper
    const mergeVaultFolders = (remoteFolders: Folder[], remoteSurface: 'pwa' | 'extension') => {
      setState((prev) => {
        const result = mergeFoldersWithConflictDetection(prev.folders, remoteFolders, remoteSurface);
        if (result.conflicts.length > 0) {
          setSyncConflicts((existing) => [...existing, ...result.conflicts]);
          setSyncStatus('conflict');
        }
        if (!result.changed) {
          saveSubVaultSnapshot(googleProfile.sub, prev.folders, getCurrentSurface());
          return prev;
        }
        const next: AppState = { ...prev, folders: result.merged };
        storageAdapter.save(next);
        saveSubVaultSnapshot(googleProfile.sub, next.folders, getCurrentSurface());
        latestFoldersRef.current = next.folders;
        return next;
      });
    };

    setSyncHydration('loading');
    setSyncError(null);
    const syncVault = loadSubVaultSnapshotSync(googleProfile.sub);
    // Pull-only when this device has no vault snapshot for the account:
    // uploading the current in-memory folders here would send factory
    // placeholders (fresh Date.now() stamps) that win LWW over the D1 vault.
    let pullFolders: Folder[] = latestFoldersRef.current;
    if (syncVault) {
      mergeVaultFolders(syncVault.folders, syncVault.originSurface);
      pullFolders = latestFoldersRef.current;
    } else {
      pullFolders = [];
    }

    loadSubVaultFromChromeStorage(googleProfile.sub).then((extVault) => {
      if (!cancelled && extVault) {
        mergeVaultFolders(extVault.folders, extVault.originSurface);
      }
    });

    if (isOnline) {
      setSyncStatus('syncing');
      void syncOnGoogleLogin(
        googleProfile.sub,
        pullFolders,
        accountEntitlement.planTier
      ).then((res) => {
        if (cancelled) return;
        if (res.ok && res.source === 'server') {
          setSyncHydration('hydrated');
          setSyncError(null);
          if (res.folders && res.folders.length > 0) {
            if (!syncVault || isPlaceholderSeedFolders(latestFoldersRef.current)) {
              // No local vault (or only untouched factory placeholders):
              // the D1 vault replaces local state wholesale — never merge.
              const serverFolders = res.folders;
              setState((prev) => {
                const next: AppState = { ...prev, folders: serverFolders };
                storageAdapter.save(next);
                saveSubVaultSnapshot(googleProfile.sub, serverFolders, getCurrentSurface());
                latestFoldersRef.current = serverFolders;
                return next;
              });
            } else {
              mergeVaultFolders(res.folders, getCurrentSurface());
            }
          }
          if (res.manualQuota) {
            setManualSyncQuota(res.manualQuota);
          }
          setLastSyncTrigger('login');
          setLastSyncedAt(res.syncedAt ?? Date.now());
          setSyncStatus((cur) => (cur === 'conflict' ? 'conflict' : 'synced'));
        } else if (res.backendUnavailable || res.localOnly) {
          // Nothing reached D1: stay un-hydrated so auto-save cannot overwrite
          // the vault with unverified local state; Save Now/Retry re-runs pull.
          setSyncHydration('error');
          setSyncError(res.errorMessage ?? 'Chưa kết nối được máy chủ đồng bộ · Sync server unreachable');
          setPendingChangesCount((c) => Math.max(1, c));
          setSyncStatus('pending');
        } else {
          setSyncHydration('error');
          setSyncError(res.errorMessage ?? 'Đồng bộ đăng nhập thất bại · Login sync failed');
          setSyncStatus('retry');
        }
      });
    } else {
      setSyncHydration('error');
      setSyncStatus('offline');
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleProfile?.sub]);

  // Propagate verified session & entitlement envelope (zero raw tokens!) across PWA tabs & Chrome Extension
  useEffect(() => {
    publishSessionEnvelope({
      version: 1,
      authenticated: Boolean(googleProfile),
      sub: googleProfile?.sub ?? null,
      email: googleProfile?.email ?? null,
      name: googleProfile?.name ?? null,
      picture: googleProfile?.picture ?? null,
      effectiveRole,
      planTier: accountEntitlement.planTier,
      entitlementStatus: accountEntitlement.status,
      originSurface: getCurrentSurface(),
      syncedAt: Date.now(),
      sessionExpiresAt: googleProfile ? googleProfile.signedInAt + 60 * 60 * 1000 : null,
    });
  }, [
    googleProfile,
    effectiveRole,
    accountEntitlement.planTier,
    accountEntitlement.status,
  ]);

  // Live Cross-Surface Sync Bus: receives note edits, Admin entitlement approvals/revocations, sign-out, & extension clips
  const applyIncomingClip = useCallback(
    (clip: QuickCaptureClipPayload) => {
      let capturedFolderName = 'Quick';
      let capturedFolders: Folder[] | null = null;
      updateState((prev) => {
        const { folders, targetFolderId, targetSlotIndex } = applyQuickCaptureClip(prev.folders, clip);
        capturedFolders = folders;
        capturedFolderName = folders.find((f) => f.id === targetFolderId)?.name ?? 'Quick';
        if (googleProfile) {
          saveSubVaultSnapshot(googleProfile.sub, folders, getCurrentSurface());
        }
        if (isOnline) {
          broadcastSyncEvent({
            type: 'NOTES_SYNC',
            senderId: getSyncSenderId(),
            googleSub: googleProfile?.sub ?? null,
            folders,
            updatedAt: Date.now(),
            originSurface: getCurrentSurface(),
          });
        } else {
          setPendingChangesCount((c) => c + 1);
          setSyncStatus('offline');
        }
        return {
          ...prev,
          folders,
          activeFolderId: targetFolderId,
          activeNoteIndex: targetSlotIndex,
        };
      });
      if (googleProfile && isOnline && capturedFolders && syncHydration === 'hydrated') {
        setSyncStatus('syncing');
        void syncAfterNoteEdit(
          googleProfile.sub,
          capturedFolders,
          accountEntitlement.planTier
        ).then((res) => {
          if (res.ok && res.source === 'server') {
            if (res.manualQuota) setManualSyncQuota(res.manualQuota);
            setPendingChangesCount(0);
            setSyncError(null);
            setLastSyncTrigger('auto-edit');
            setLastSyncedAt(res.syncedAt ?? Date.now());
            setSyncStatus((cur) => (cur === 'conflict' ? 'conflict' : 'synced'));
          } else if (res.backendUnavailable || res.localOnly) {
            setPendingChangesCount((c) => Math.max(1, c));
            setSyncError(res.errorMessage ?? 'Chưa đồng bộ đám mây · Not cloud-synced yet');
            setSyncStatus('pending');
          } else if (res.suppressed) {
            setPendingChangesCount((c) => Math.max(1, c));
            setSyncStatus('pending');
          } else {
            setSyncError(res.errorMessage ?? 'Đồng bộ thất bại · Sync failed');
            setSyncStatus('retry');
          }
        });
      } else if (googleProfile) {
        setPendingChangesCount((c) => Math.max(1, c));
        setSyncStatus((cur) => (cur === 'conflict' ? 'conflict' : 'pending'));
      } else {
        pulseSyncCompleted();
      }
      showToast(`Captured "${clip.title}" into ${capturedFolderName}.`);
    },
    [googleProfile, isOnline, accountEntitlement.planTier, pulseSyncCompleted, showToast, updateState]
  );

  useEffect(() => {
    // Drain any clips queued while PWA was closed
    const queued = drainQueuedExtensionClips();
    for (const clip of queued) {
      applyIncomingClip(clip);
    }

    return subscribeCrossSurfaceSync({
      onRemoteNotes: (remoteFolders, remoteSurface, remoteSub) => {
        if (remoteSub && googleProfile && remoteSub !== googleProfile.sub) return;
        setState((prev) => {
          const result = mergeFoldersWithConflictDetection(prev.folders, remoteFolders, remoteSurface);
          if (result.conflicts.length > 0) {
            setSyncConflicts((existing) => [...existing, ...result.conflicts]);
            setSyncStatus('conflict');
            showToast('Sync conflict detected between PWA & Extension — open Sync Center to resolve.');
          }
          if (!result.changed) return prev;
          const next: AppState = { ...prev, folders: result.merged };
          storageAdapter.save(next);
          return next;
        });
        setLastSyncedAt(Date.now());
      },
      onRemoteAdminUpdated: () => {
        setAdminState(loadAdminStateSync());
        setLastSyncedAt(Date.now());
      },
      onRemoteSessionSignedOut: () => {
        setGoogleProfile(null);
      },
      onQuickCaptureClip: (clip) => {
        applyIncomingClip(clip);
      },
    });
  }, [applyIncomingClip, googleProfile, showToast]);

  // Behavioral UX: gentle 45s natural-pause break suggestion (never interrupts active typing)
  useEffect(() => {
    if (
      !gameEnabled ||
      state.activeTab !== 'notes' ||
      state.duoRightMode === 'break' ||
      breakSuggestion
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (
        hasTypedInSessionRef.current &&
        lastTypingAtRef.current > 0 &&
        now - lastTypingAtRef.current >= 45_000 &&
        now >= breakDismissedUntilRef.current
      ) {
        setBreakSuggestion('pause');
      }
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [gameEnabled, state.activeTab, state.duoRightMode, breakSuggestion]);

  const triggerNaturalPausePrompt = useCallback(
    (reason: 'pause' | 'completed') => {
      if (!gameEnabled || state.activeTab !== 'notes' || state.duoRightMode === 'break') return;
      if (Date.now() < breakDismissedUntilRef.current) return;
      setBreakSuggestion(reason);
    },
    [gameEnabled, state.activeTab, state.duoRightMode]
  );

  const handleDismissBreakSuggestion = useCallback(() => {
    setBreakSuggestion(null);
    breakDismissedUntilRef.current = Date.now() + 5 * 60_000;
  }, []);

  const isDuoSplitViewport = useCallback(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth >= VIEWPORT_DUO_MIN_PX;
  }, []);

  const handleOpenWordBreak = useCallback(() => {
    setBreakSuggestion(null);
    if (isDuoSplitViewport()) {
      // URL (/word-break) is synced by the duo-game URL effect below.
      setRouteSlug(null);
      updateState((prev) => {
        if (prev.duoRightMode !== 'break') {
          previousRightModeRef.current = prev.duoRightMode;
        }
        return { ...prev, activeTab: 'notes', duoRightMode: 'break' };
      });
    } else {
      syncBrowserPath('game');
      setRouteSlug(null);
      updateState((prev) => ({ ...prev, activeTab: 'game' }));
    }
  }, [isDuoSplitViewport, updateState]);

  const handleReturnToNote = useCallback(() => {
    const restoreMode: DuoRightMode =
      previousRightModeRef.current === 'break' ? 'folder' : previousRightModeRef.current;
    const { slotIndex, start } = lastCursorRef.current;
    updateState((prev) => ({
      ...prev,
      activeTab: 'notes',
      activeNoteIndex: slotIndex,
      duoRightMode: restoreMode,
    }));
    window.requestAnimationFrame(() => {
      // Single-column (stacked) layouts only: on split viewports Pane 1 is
      // already visible beside Pane 2, so no scroll (and no layout shift).
      if (typeof window !== 'undefined' && window.innerWidth < VIEWPORT_DUO_MIN_PX) {
        smartJumpToElement(pane1SectionRef.current);
      }
      const editor = noteEditorRefs.current[slotIndex];
      if (editor) {
        editor.focus(start);
      }
    });
  }, [updateState]);

  // Site-wide smart-jump coordinator (PRM-149): intercepts #hash navigation and
  // in-page anchor clicks (excluding /focus) so jumping expands collapsed targets
  // and lands on exact coordinates beneath the sticky headers.
  useEffect(() => {
    if (typeof window === 'undefined' || state.activeTab === 'focus') return;

    const jumpCurrentHash = () => {
      if (window.location.hash && window.location.hash.length > 1) {
        smartJumpToId(window.location.hash, { behavior: 'smooth' });
      }
    };

    const onAnchorClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest<HTMLAnchorElement>('a[href^="#"]');
      if (!anchor) return;
      const href = anchor.getAttribute('href') || '';
      if (href.length <= 1) return;
      event.preventDefault();
      smartJumpToId(href, { behavior: 'smooth', updateHash: true });
    };

    jumpCurrentHash();
    window.addEventListener('hashchange', jumpCurrentHash);
    document.addEventListener('click', onAnchorClick);
    return () => {
      window.removeEventListener('hashchange', jumpCurrentHash);
      document.removeEventListener('click', onAnchorClick);
    };
  }, [state.activeTab, routeSlug]);

  // SINGLE SOURCE OF TRUTH (state → address bar) for the whole site.
  // Every tab/view owns exactly ONE canonical URL (buildPathForTab). Whatever
  // code path changed the state (nav click, Pane 2 tab, popstate, legacy
  // `updateState({ activeTab })` calls), this effect guarantees the address bar
  // matches the visible view, and rewrites legacy alias URLs (/game,
  // /mini-game, …) to the canonical one so two URLs never coexist.
  // Word Break inside the duo Pane 2 keeps `activeTab === 'notes'`, so it is
  // mapped to the `game` tab here.
  const urlSyncFirstRunRef = useRef(true);
  useEffect(() => {
    const first = urlSyncFirstRunRef.current;
    urlSyncFirstRunRef.current = false;
    if (typeof window === 'undefined') return;
    if (window.location.protocol === 'chrome-extension:') return;
    const duoGame =
      state.activeTab === 'notes' && state.duoRightMode === 'break' && isDuoSplitViewport();
    const effTab: NavTab = duoGame ? 'game' : state.activeTab;
    const effSlug = duoGame ? (miniGameMode === 'labubu' ? 'labubu' : null) : routeSlug;
    const loc = parseLocationRoute(window.location.pathname, window.location.search);
    const strippedPath = stripBasePath(window.location.pathname).replace(/\/+$/, '') || '/';
    let target: string | null = null;
    let replace = first;
    const gameSlug = (v: string | null | undefined) => (v === 'labubu' ? 'labubu' : null);
    if (
      loc.tab !== effTab ||
      (effTab === 'game' && gameSlug(loc.slug) !== gameSlug(effSlug))
    ) {
      target = buildPathForTab(effTab, effSlug);
    } else if (
      loc.tab !== 'notes' &&
      loc.tab !== 'extension-welcome' &&
      loc.pathname !== strippedPath
    ) {
      // Same view reached through a legacy alias → canonical URL, no new history entry.
      target = `${withBasePath(loc.pathname)}${window.location.search}`;
      replace = true;
    }
    if (!target) return;
    const current = `${window.location.pathname}${window.location.search}`;
    if (current === target) return;
    try {
      if (replace) window.history.replaceState({ tab: effTab }, '', target);
      else window.history.pushState({ tab: effTab }, '', target);
    } catch {
      return;
    }
    const pathOnly = target.split('?')[0] || '/';
    setCurrentPathname(pathOnly);
    if (!replace) trackAnalyticsEvent('page_view', { page_path: pathOnly });
  }, [state.activeTab, state.duoRightMode, miniGameMode, routeSlug, isDuoSplitViewport]);

  // AUTO-SYNC TRIGGER #2: Immediate local/extension broadcast + debounced cloud auto-sync right after note edits (unlimited, separate from 3/day manual cap)
  const flushEditAutoSync = useCallback(
    (foldersToSync: Folder[], force = false) => {
      if (!googleProfile) {
        setLastSyncTrigger('local');
        pulseSyncCompleted();
        return;
      }
      // Hydration gate: no cloud writes before the login pull has completed
      // (or explicitly failed), so placeholder/stale local state can never
      // overwrite the D1 vault. Manual Save Now/Retry passes force=true.
      if (!force && syncHydration !== 'hydrated') {
        setPendingChangesCount((c) => Math.max(1, c));
        setSyncStatus((cur) => (cur === 'conflict' ? 'conflict' : 'pending'));
        return;
      }
      if (!isOnline) {
        setPendingChangesCount((c) => Math.max(1, c));
        setSyncStatus('offline');
        return;
      }
      setSyncStatus('syncing');
      void syncAfterNoteEdit(
        googleProfile.sub,
        foldersToSync,
        accountEntitlement.planTier
      ).then((res) => {
        if (res.ok && res.source === 'server') {
          if (res.manualQuota) setManualSyncQuota(res.manualQuota);
          setPendingChangesCount(0);
          setSyncError(null);
          if (force) setSyncHydration('hydrated');
          setLastSyncTrigger('auto-edit');
          setLastSyncedAt(res.syncedAt ?? Date.now());
          setSyncStatus((cur) => (cur === 'conflict' ? 'conflict' : 'synced'));
        } else if (res.backendUnavailable || res.localOnly) {
          setPendingChangesCount((c) => Math.max(1, c));
          setSyncError(res.errorMessage ?? 'Chưa đồng bộ đám mây · Not cloud-synced yet');
          setSyncStatus('pending');
        } else if (res.suppressed) {
          // Backoff active: stay queued without a Retry loop; the next edit
          // after the cooldown retries automatically.
          setPendingChangesCount((c) => Math.max(1, c));
          setSyncStatus('pending');
        } else {
          setPendingChangesCount((c) => Math.max(1, c));
          setSyncError(res.errorMessage ?? 'Đồng bộ thất bại · Sync failed');
          setSyncStatus('retry');
        }
      });
    },
    [googleProfile, isOnline, accountEntitlement.planTier, pulseSyncCompleted, syncHydration]
  );

  // Manual Save Now: explicit user-triggered cloud write (uncapped auto path,
  // distinct from the 3/day manual sync) — bypasses the hydration gate only
  // because the user explicitly asked to persist current state right now.
  const handleSaveNow = useCallback(() => {
    if (!googleProfile) {
      showToast(locale === 'vi' ? 'Đăng nhập Google để đồng bộ đám mây.' : 'Sign in with Google to sync to the cloud.');
      navigateToTab('auth');
      return;
    }
    if (!isOnline) {
      setSyncStatus('offline');
      showToast(locale === 'vi' ? 'Bạn đang ngoại tuyến — thay đổi vẫn an toàn trên thiết bị này.' : 'You are offline — changes stay safe on this device.');
      return;
    }
    saveSubVaultSnapshot(googleProfile.sub, latestFoldersRef.current, getCurrentSurface());
    flushEditAutoSync(latestFoldersRef.current, true);
  }, [googleProfile, isOnline, locale, navigateToTab, showToast, flushEditAutoSync]);

  const propagateFolderMutation = useCallback(
    (nextFolders: Folder[], immediateCloud = false) => {
      latestFoldersRef.current = nextFolders;
      if (googleProfile) {
        saveSubVaultSnapshot(googleProfile.sub, nextFolders, getCurrentSurface());
      }
      if (!isOnline) {
        setPendingChangesCount((c) => c + 1);
        setSyncStatus('offline');
        return;
      }
      broadcastSyncEvent({
        type: 'NOTES_SYNC',
        senderId: getSyncSenderId(),
        googleSub: googleProfile?.sub ?? null,
        folders: nextFolders,
        updatedAt: Date.now(),
        originSurface: getCurrentSurface(),
      });

      if (!googleProfile) {
        setLastSyncTrigger('local');
        pulseSyncCompleted();
        return;
      }

      setSyncStatus('syncing');
      if (editAutoSyncTimerRef.current) {
        window.clearTimeout(editAutoSyncTimerRef.current);
      }
      if (immediateCloud) {
        flushEditAutoSync(nextFolders);
      } else {
        editAutoSyncTimerRef.current = window.setTimeout(() => {
          flushEditAutoSync(latestFoldersRef.current, true);
        }, 750);
      }
    },
    [googleProfile, isOnline, pulseSyncCompleted, flushEditAutoSync]
  );

  const handleNoteTitleChange = (folderId: string, slotIndex: 0 | 1 | 2, title: string) => {
    hasTypedInSessionRef.current = true;
    lastTypingAtRef.current = Date.now();
    if (breakSuggestion) setBreakSuggestion(null);
    const now = Date.now();
    const surface = getCurrentSurface();
    updateState((prev) => {
      const nextFolders = prev.folders.map((folder) => {
        if (folder.id !== folderId) return folder;
        const nextNotes = [...folder.notes] as Folder['notes'];
        nextNotes[slotIndex] = {
          ...nextNotes[slotIndex],
          title,
          updatedAt: now,
          sourceSurface: surface,
        };
        return { ...folder, updatedAt: now, notes: nextNotes };
      });
      propagateFolderMutation(nextFolders);
      return { ...prev, folders: nextFolders };
    });
  };

  const handleNoteContentChange = (folderId: string, slotIndex: 0 | 1 | 2, content: string) => {
    hasTypedInSessionRef.current = true;
    lastTypingAtRef.current = Date.now();
    if (breakSuggestion) setBreakSuggestion(null);
    const now = Date.now();
    const surface = getCurrentSurface();
    updateState((prev) => {
      const nextFolders = prev.folders.map((folder) => {
        if (folder.id !== folderId) return folder;
        const nextNotes = [...folder.notes] as Folder['notes'];
        nextNotes[slotIndex] = {
          ...nextNotes[slotIndex],
          content,
          updatedAt: now,
          deletedAt: null,
          sourceSurface: surface,
        };
        return { ...folder, updatedAt: now, notes: nextNotes };
      });
      propagateFolderMutation(nextFolders);
      return { ...prev, folders: nextFolders };
    });
  };

  const handleToggleNotePin = (folderId: string, slotIndex: 0 | 1 | 2) => {
    const now = Date.now();
    const surface = getCurrentSurface();
    let pinnedNow = false;
    updateState((prev) => {
      const nextFolders = prev.folders.map((folder) => {
        if (folder.id !== folderId) return folder;
        const nextNotes = [...folder.notes] as Folder['notes'];
        pinnedNow = !nextNotes[slotIndex].pinned;
        nextNotes[slotIndex] = {
          ...nextNotes[slotIndex],
          pinned: pinnedNow,
          updatedAt: now,
          sourceSurface: surface,
        };
        return { ...folder, updatedAt: now, notes: nextNotes };
      });
      propagateFolderMutation(nextFolders, true);
      return { ...prev, folders: nextFolders };
    });
    showToast(pinnedNow ? 'Note pinned.' : 'Note unpinned.');
  };

  // Retry failed auto-sync without touching the 3/day manual sync counter
  const handleRetryAutoSync = useCallback(() => {
    if (!isOnline) {
      setSyncStatus('offline');
      showToast('Vẫn ngoại tuyến — ghi chú vẫn được xếp hàng an toàn trên thiết bị này · Still offline — notes stay safely queued on this device.');
      return;
    }
    if (isSyncBackendUnavailable()) {
      // Static hosting has no sync backend to retry against: notes are safe
      // locally, but they are NOT cloud-synced — keep them visibly unsaved.
      setPendingChangesCount((c) => Math.max(1, c));
      setSyncError('Chế độ cục bộ trên máy này — ghi chú chưa lên đám mây · Local mode on this device — notes are not on the cloud yet');
      setSyncStatus((cur) => (cur === 'conflict' ? 'conflict' : 'pending'));
      showToast('Chế độ cục bộ trên máy này — ghi chú đã lưu an toàn trên thiết bị, chưa đồng bộ đám mây · Local mode on this device — saved locally, not cloud-synced');
      return;
    }
    if (getSyncBackoffRemainingMs() > 0) {
      setSyncStatus('pending');
      showToast('Đồng bộ tự động đang tạm dừng sau lỗi lặp lại — ghi chú đã lưu cục bộ · Auto-sync paused after repeated failures — notes are saved locally');
      return;
    }
    flushEditAutoSync(latestFoldersRef.current);
    showToast('Đang thử đồng bộ tài khoản Google tự động… · Retrying automatic Google account sync…');
  }, [isOnline, flushEditAutoSync, showToast]);

  // MANUAL SYNC BUTTON: Strictly capped at 3 times per day per signed-in Google account (resets daily)
  const handleManualSync = useCallback(async () => {
    if (!googleProfile) {
      showToast('Sign in with Google to run cloud account sync.');
      navigateToTab('auth');
      return;
    }
    if (!isOnline) {
      setSyncStatus('offline');
      showToast('Offline — changes stay queued safely on this device until connection returns.');
      return;
    }

    const currentQuota = loadManualSyncQuotaSync(googleProfile.sub);
    setManualSyncQuota(currentQuota);
    if (currentQuota.remaining <= 0) {
      showToast('Daily manual sync limit reached (3/3 used today). Auto-sync on edit remains active; resets tomorrow.');
      return;
    }

    setSyncStatus('syncing');
    saveSubVaultSnapshot(googleProfile.sub, state.folders, getCurrentSurface());
    broadcastSyncEvent({
      type: 'NOTES_SYNC',
      senderId: getSyncSenderId(),
      googleSub: googleProfile.sub,
      folders: state.folders,
      updatedAt: Date.now(),
      originSurface: getCurrentSurface(),
    });
    setAdminState(loadAdminStateSync());

    const result = await triggerManualAccountSync(
      googleProfile.sub,
      state.folders,
      accountEntitlement.planTier
    );

    if (result.manualQuota) {
      setManualSyncQuota(result.manualQuota);
    }

    if (result.limitReached) {
      setSyncStatus((cur) => (cur === 'conflict' ? 'conflict' : 'pending'));
      showToast(
        result.errorMessage ||
          'Daily manual sync limit reached (3/3 used today). Manual sync resets tomorrow.'
      );
      return;
    }

    if (!result.ok) {
      setSyncError(result.errorMessage || 'Manual sync failed — check connection and retry.');
      setSyncStatus('retry');
      showToast(result.errorMessage || 'Manual sync failed — check connection and retry.');
      return;
    }

    if (result.localOnly || result.backendUnavailable || result.source !== 'server') {
      // Local-only result: quota consumed locally, but nothing reached D1.
      setSyncError(result.errorMessage ?? 'Đã lưu cục bộ — chưa đồng bộ đám mây · Saved locally — not cloud-synced');
      setPendingChangesCount((c) => Math.max(1, c));
      setSyncStatus('pending');
      showToast(result.errorMessage ?? 'Đã lưu cục bộ trên thiết bị này (chưa lên đám mây) · Saved on this device (not cloud-synced)');
      return;
    }

    if (result.folders && result.folders.length > 0) {
      setState((prev) => {
        const merged = mergeFoldersWithConflictDetection(
          prev.folders,
          result.folders!,
          getCurrentSurface()
        );
        if (merged.conflicts.length > 0) {
          setSyncConflicts((existing) => [...existing, ...merged.conflicts]);
          setSyncStatus('conflict');
        }
        if (!merged.changed) return prev;
        const next: AppState = { ...prev, folders: merged.merged };
        storageAdapter.save(next);
        saveSubVaultSnapshot(googleProfile.sub, next.folders, getCurrentSurface());
        return next;
      });
    }

    setPendingChangesCount(0);
    setSyncError(null);
    setLastSyncTrigger('manual');
    setLastSyncedAt(result.syncedAt ?? Date.now());
    setSyncStatus((cur) => (cur === 'conflict' ? 'conflict' : 'synced'));
    const rem = result.manualQuota?.remaining ?? Math.max(0, currentQuota.remaining - 1);
    showToast(
      result.backendUnavailable
        ? 'Đã lưu cục bộ trên thiết bị (host tĩnh không có backend đồng bộ) · Saved locally on this device (static host has no sync backend)'
        : `Manual sync complete (${rem}/3 left today). Đồng bộ thủ công hoàn tất (${rem}/3 còn hôm nay).`
    );
  }, [
    googleProfile,
    isOnline,
    state.folders,
    accountEntitlement.planTier,
    navigateToTab,
    showToast,
  ]);

  const handleResolveSyncConflict = useCallback(
    (conflictId: string, strategy: 'local' | 'remote' | 'merge') => {
      const target = syncConflicts.find((c) => c.id === conflictId);
      if (!target) return;
      const now = Date.now();
      updateState((prev) => {
        const nextFolders = prev.folders.map((folder) => {
          if (folder.id !== target.folderId) return folder;
          const nextNotes = [...folder.notes] as Folder['notes'];
          const resolved: NoteSlot =
            strategy === 'local'
              ? { ...target.localNote, updatedAt: now }
              : strategy === 'remote'
                ? { ...target.remoteNote, updatedAt: now }
                : {
                    ...target.localNote,
                    content: `${target.localNote.content.trim()}\n\n---\n${target.remoteNote.content.trim()}`,
                    pinned: Boolean(target.localNote.pinned || target.remoteNote.pinned),
                    updatedAt: now,
                  };
          nextNotes[target.slotIndex] = resolved;
          return { ...folder, updatedAt: now, notes: nextNotes };
        });
        propagateFolderMutation(nextFolders, true);
        return { ...prev, folders: nextFolders };
      });
      setSyncConflicts((prev) => {
        const remaining = prev.filter((c) => c.id !== conflictId);
        if (remaining.length === 0) {
          setSyncStatus(isOnline ? 'synced' : 'offline');
        }
        return remaining;
      });
      showToast(`Conflict resolved (${strategy === 'merge' ? 'merged both' : `kept ${strategy}`}).`);
    },
    [isOnline, propagateFolderMutation, showToast, syncConflicts, updateState]
  );

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const id = `folder-${Date.now()}`;
    const folder: Folder = {
      id,
      name: trimmed,
      isDefault: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      notes: createNoteSlots(id),
    };
    updateState((prev) => {
      const nextFolders = [...prev.folders, folder];
      propagateFolderMutation(nextFolders, true);
      return {
        ...prev,
        folders: nextFolders,
        activeFolderId: id,
        activeNoteIndex: 0,
        activeTab: 'notes',
      };
    });
    setNewFolderName('');
    setNewFolderModalOpen(false);
    showToast(`Created folder "${trimmed}".`);
  };

  const handleDeleteFolder = (folderId: string) => {
    const target = state.folders.find((f) => f.id === folderId);
    if (!target || target.isDefault) return;
    updateState((prev) => {
      const remaining = prev.folders.filter((f) => f.id !== folderId);
      if (remaining.length === 0) return prev;
      propagateFolderMutation(remaining, true);
      return {
        ...prev,
        folders: remaining,
        activeFolderId:
          prev.activeFolderId === folderId ? remaining[0].id : prev.activeFolderId,
        secondaryFolderId:
          prev.secondaryFolderId === folderId ? remaining[0].id : prev.secondaryFolderId,
      };
    });
    showToast(`Deleted folder "${target.name}".`);
  };

  const handleActivateLicense = (license: ProLicense) => {
    const boundLicense: ProLicense = googleProfile
      ? {
          ...license,
          googleSub: googleProfile.sub,
          email: googleProfile.email,
          status: 'active',
          updatedAt: Date.now(),
        }
      : license;
    updateState((prev) => ({ ...prev, license: boundLicense }));

    if (googleProfile) {
      const mappedTier: PlanTier = boundLicense.plan.toLowerCase().includes('lifetime')
        ? 'Lifetime'
        : boundLicense.plan.toLowerCase().includes('monthly')
          ? 'Pro Monthly'
          : 'Pro Yearly';
      updateAdminState((prev) => ({
        ...prev,
        users: upsertGoogleUserInDirectory(
          prev.users,
          googleProfile,
          isExtension ? 'Extension' : 'PWA'
        ).map((u) =>
          u.googleSub.toLowerCase() === googleProfile.sub.toLowerCase() ||
          u.email.toLowerCase() === googleProfile.email.toLowerCase()
            ? {
                ...u,
                planTier: u.role === 'admin' ? 'Lifetime' : mappedTier,
                role: mapPlanTierToRole(mappedTier, u.role),
                entitlementStatus: 'active',
              }
            : u
        ),
      }));
      broadcastSyncEvent({
        type: 'ENTITLEMENT_SYNC',
        senderId: getSyncSenderId(),
        targetSub: googleProfile.sub,
        targetEmail: googleProfile.email,
        updatedAt: Date.now(),
      });
    }
  };

  const handleDeactivateLicense = () => {
    updateState((prev) => ({
      ...prev,
      theme: 'google-flat',
      license: {
        active: false,
        key: '',
        email: '',
        plan: '',
        activatedAt: null,
        source: null,
        googleSub: undefined,
        status: undefined,
        updatedAt: Date.now(),
      },
    }));
    if (googleProfile && !googleProfile.isAdmin) {
      updateAdminState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.googleSub.toLowerCase() === googleProfile.sub.toLowerCase() ||
          u.email.toLowerCase() === googleProfile.email.toLowerCase()
            ? { ...u, planTier: 'Free', role: 'free', entitlementStatus: 'active' }
            : u
        ),
      }));
      broadcastSyncEvent({
        type: 'ENTITLEMENT_SYNC',
        senderId: getSyncSenderId(),
        targetSub: googleProfile.sub,
        targetEmail: googleProfile.email,
        updatedAt: Date.now(),
      });
    }
  };

  const handleAddSnapshot = (snapshot: BackupSnapshot) => {
    updateState((prev) => ({
      ...prev,
      snapshots: [snapshot, ...prev.snapshots].slice(0, 20),
    }));
  };

  const handleDeleteSnapshot = (snapshotId: string) => {
    updateState((prev) => ({
      ...prev,
      snapshots: prev.snapshots.filter((s) => s.id !== snapshotId),
    }));
    showToast('Snapshot deleted.');
  };

  const handleRestoreWorkspace = (folders: Folder[], activeFolderId: string) => {
    updateState((prev) => ({
      ...prev,
      folders,
      activeFolderId,
      secondaryFolderId: folders[1]?.id ?? folders[0].id,
      activeNoteIndex: 0,
      secondaryNoteIndex: 0,
    }));
  };

  const handleQuickSnapshot = async () => {
    if (!isPro) {
      updateState((prev) => ({ ...prev, activeTab: 'pro' }));
      return;
    }
    const snap = await createBackupSnapshot(
      state.folders,
      state.activeFolderId,
      '',
      `Quick Snapshot (${activeFolder.name})`
    );
    handleAddSnapshot(snap);
    showToast('Quick JSON snapshot saved to Backup history.');
  };

  const handleGoogleSignIn = useCallback(async () => {
    if (authLoading) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const { profile, redirectInitiated } = await signInWithGoogleSSO();
      if (redirectInitiated || !profile) {
        // Mobile Safari / popup-blocked fallback: the browser is navigating
        // to Google; on return subscribeGoogleAuth() sets the profile.
        showToast('Redirecting to Google to sign in…');
        return;
      }
      setGoogleProfile(profile);
      setAccountMenuOpen(false);
      if (profile.isAdmin) {
        showToast(`Signed in as ${profile.email} — Admin Zone unlocked.`);
      } else {
        showToast(`Signed in as ${profile.name} (${profile.email}).`);
      }
    } catch (error) {
      const message = mapGoogleAuthError(error, localeRef.current === 'vi' ? 'vi' : 'en');
      setAuthError(message);
      showToast(message);
    } finally {
      setAuthLoading(false);
    }
  }, [authLoading, showToast]);

  const handleSubmitActivationRequest = (payload: {
    pricingPlanId: PricingPlanId;
    planTier: Exclude<PlanTier, 'Free'>;
    amountUsd: number;
    proofNote: string;
  }) => {
    if (!googleProfile) {
      showToast('Sign in with Google first to link your activation request.');
      return;
    }
    const orderCode = `PN-${new Date().toISOString().slice(2, 7).replace('-', '')}-${String(
      Math.floor(1000 + Math.random() * 9000)
    )}`;
    const newOrder: PaymentOrder = {
      id: `ord-${Date.now()}`,
      orderCode,
      googleSub: googleProfile.sub,
      userEmail: googleProfile.email,
      userName: googleProfile.name,
      planTier: payload.planTier,
      pricingPlanId: payload.pricingPlanId,
      amountUsd: payload.amountUsd,
      proofNote: payload.proofNote,
      status: 'Pending',
      createdAt: new Date().toISOString(),
      originSurface: isExtension ? 'Extension' : 'PWA',
    };

    updateAdminState((prev) => {
      const withUser = upsertGoogleUserInDirectory(
        prev.users,
        googleProfile,
        isExtension ? 'Extension' : 'PWA'
      ).map((u) =>
        u.googleSub.toLowerCase() === googleProfile.sub.toLowerCase() ||
        u.email.toLowerCase() === googleProfile.email.toLowerCase()
          ? {
              ...u,
              entitlementStatus: u.planTier === 'Free' ? ('pending' as const) : u.entitlementStatus,
            }
          : u
      );
      return {
        ...prev,
        users: withUser,
        orders: [newOrder, ...prev.orders],
        auditLog: appendAuditEntry(
          prev.auditLog,
          googleProfile.email,
          'ACTIVATION_REQUESTED',
          'PAYMENT',
          `Submitted ${orderCode} ($${payload.amountUsd} ${payload.planTier}) for Google sub ${googleProfile.sub}.`
        ),
      };
    });

    broadcastSyncEvent({
      type: 'ENTITLEMENT_SYNC',
      senderId: getSyncSenderId(),
      targetSub: googleProfile.sub,
      targetEmail: googleProfile.email,
      updatedAt: Date.now(),
    });
    showToast(`Activation request ${orderCode} submitted for Admin review.`);
  };

  const handleGoogleSignOut = useCallback(async () => {
    if (authLoading) return;
    setAuthLoading(true);
    setAuthError(null);
    const departingSub = googleProfile?.sub ?? null;
    try {
      await signOutGoogleSSO();
      setSyncHydration('idle');
      setSyncError(null);
      setSyncStatus('pending');
      setPendingChangesCount(0);
      // PRM-146 security wipe: delete this account's local bucket outright
      // so no later guest/session on this browser can ever read it back.
      // Cloud vault sync (when present) is the source to restore from.
      if (departingSub) wipeStorageOwner(departingSub);
      setGoogleProfile(null);
      setAccountMenuOpen(false);
      broadcastSyncEvent({
        type: 'SESSION_SIGNED_OUT',
        senderId: getSyncSenderId(),
        signedOutAt: Date.now(),
      });
      if (state.activeTab === 'admin') {
        navigateToTab('notes');
      }
      showToast(locale === 'vi'
        ? 'Đã đăng xuất. Dữ liệu cục bộ của tài khoản này đã bị xóa khỏi thiết bị.'
        : 'Signed out. This account\'s local data was wiped from this device.');
    } catch {
      showToast(locale === 'vi' ? 'Không đăng xuất sạch được. Hãy thử lại.' : 'Could not sign out cleanly. Please retry.');
    } finally {
      setAuthLoading(false);
    }
  }, [authLoading, googleProfile?.sub, locale, navigateToTab, showToast, state.activeTab]);

  const handleSelectSandboxRole = (nextRole: UserRole) => {
    if (nextRole === 'admin') {
      showToast('Admin access strictly requires signing in with an authorized Google account.');
      return;
    }
    if (googleProfile) {
      showToast('Signed in with Google SSO — sign out to preview UI tiers.');
      return;
    }
    setSandboxRole(nextRole);
    saveSandboxRole(nextRole);
    if (state.activeTab === 'admin') {
      navigateToTab('notes');
    }
    showToast(`Tier preview switched to ${nextRole.toUpperCase()}.`);
  };

  // --- Admin Zone Action Handlers (strictly RBAC-guarded, persisted & audit logged) ---
  const adminActorEmail = googleProfile?.email || 'unauthorized';

  const notifyEntitlementChanged = (targetSub?: string, targetEmail?: string) => {
    broadcastSyncEvent({
      type: 'ENTITLEMENT_SYNC',
      senderId: getSyncSenderId(),
      targetSub,
      targetEmail,
      updatedAt: Date.now(),
    });
  };

  const handleAdminChangeUserPlan = (userId: string, tier: PlanTier) => {
    if (!isAdmin) return;
    const target = adminState.users.find((u) => u.id === userId);
    if (!target) return;
    updateAdminState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId
          ? {
              ...u,
              planTier: tier,
              role: mapPlanTierToRole(tier, u.role),
              entitlementStatus: 'active',
            }
          : u
      ),
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'USER_PLAN_UPDATED',
        'RBAC',
        `Updated ${target.email} (sub: ${target.googleSub}) from ${target.planTier} to ${tier}.`
      ),
    }));
    notifyEntitlementChanged(target.googleSub, target.email);
    showToast(`Updated ${target.name} to ${tier} & synced across PWA/Extension.`);
  };

  const handleAdminRevokeUserEntitlement = (userId: string) => {
    if (!isAdmin) return;
    const target = adminState.users.find((u) => u.id === userId);
    if (!target || target.role === 'admin') return;
    updateAdminState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId
          ? {
              ...u,
              planTier: 'Free',
              role: 'free',
              entitlementStatus: 'revoked',
              lastAdminNote: `Entitlement revoked by ${adminActorEmail}`,
            }
          : u
      ),
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'ENTITLEMENT_REVOKED',
        'RBAC',
        `Revoked ${target.planTier} entitlement for ${target.email} (sub: ${target.googleSub}).`
      ),
    }));
    notifyEntitlementChanged(target.googleSub, target.email);
    showToast(`Revoked entitlement for ${target.name} & synced immediately.`);
  };

  const handleAdminGrantLabubu = (userId: string) => {
    if (!isAdmin) return;
    const target = adminState.users.find((u) => u.id === userId);
    if (!target) return;
    updateAdminState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId ? { ...u, labubuCount: u.labubuCount + 1 } : u
      ),
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'LABUBU_GRANTED',
        'RBAC',
        `Granted +1 random Labubu to ${target.email} (total ${target.labubuCount + 1}).`
      ),
    }));
    showToast(`Granted +1 Labubu to ${target.name}.`);
  };

  const handleAdminGrantBlindBox = (userId: string) => {
    if (!isAdmin) return;
    const target = adminState.users.find((u) => u.id === userId);
    if (!target) return;
    updateAdminState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId ? { ...u, blindBoxTickets: u.blindBoxTickets + 1 } : u
      ),
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'BLIND_BOX_GRANTED',
        'RBAC',
        `Granted +1 Blind Box Ticket to ${target.email}.`
      ),
    }));
    showToast(`Granted +1 Blind Box Ticket to ${target.name}.`);
  };

  const handleAdminToggleUserLock = (userId: string) => {
    if (!isAdmin) return;
    const target = adminState.users.find((u) => u.id === userId);
    if (!target || target.role === 'admin') return;
    const nextStatus = target.status === 'Active' ? 'Locked' : 'Active';
    updateAdminState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? { ...u, status: nextStatus } : u)),
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        nextStatus === 'Locked' ? 'ACCOUNT_LOCKED' : 'ACCOUNT_UNLOCKED',
        'RBAC',
        `${nextStatus} account ${target.email} (sub: ${target.googleSub}).`
      ),
    }));
    notifyEntitlementChanged(target.googleSub, target.email);
    showToast(`${nextStatus} ${target.name}.`);
  };

  const handleAdminQuickGrantEmail = (email: string, tier: PlanTier, googleSub?: string) => {
    if (!isAdmin) return;
    updateAdminState((prev) => {
      const existing = prev.users.find(
        (u) =>
          (googleSub && u.googleSub.toLowerCase() === googleSub.toLowerCase()) ||
          u.email.toLowerCase() === email.toLowerCase()
      );
      const nextUsers = existing
        ? prev.users.map((u) =>
            u.id === existing.id
              ? {
                  ...u,
                  googleSub: googleSub || u.googleSub,
                  planTier: tier,
                  role: mapPlanTierToRole(tier, u.role),
                  entitlementStatus: 'active' as const,
                  status: 'Active' as const,
                  lastAdminNote: `Granted ${tier} by ${adminActorEmail}`,
                }
              : u
          )
        : [buildUserDisplayRecord(email, tier, googleSub), ...prev.users];
      return {
        ...prev,
        users: nextUsers,
        auditLog: appendAuditEntry(
          prev.auditLog,
          adminActorEmail,
          'QUICK_GRANT_LICENSE',
          'RBAC',
          `Granted ${tier} license to ${email}${googleSub ? ` (sub: ${googleSub})` : ''}.`
        ),
      };
    });
    notifyEntitlementChanged(googleSub, email);
    showToast(`Granted ${tier} license to ${email} & synced.`);
  };

  const handleAdminApproveOrder = (orderId: string, adminNote?: string): PaymentOrder | null => {
    if (!isAdmin) return null;
    const target = adminState.orders.find((o) => o.id === orderId);
    if (!target || target.status !== 'Pending') return null;

    const perkGranted =
      target.planTier === 'Lifetime'
        ? 'Lifetime Blind Box Ticket (+2) + Golden Window Access'
        : 'Pro Labubu Welcome Gift (+1)';
    const receiptNumber = `RCP-${new Date().getFullYear()}-${target.orderCode.slice(-4)}`;
    const processedAt = new Date().toISOString();
    const updatedOrder: PaymentOrder = {
      ...target,
      status: 'Approved',
      processedAt,
      reviewedBy: adminActorEmail,
      adminNote: adminNote || 'Verified & approved for Google ID sync',
      receiptNumber,
      perkGranted,
    };

    updateAdminState((prev) => {
      const matchUser = (u: { googleSub: string; email: string }) =>
        Boolean(
          (target.googleSub &&
            u.googleSub.toLowerCase() === target.googleSub.toLowerCase()) ||
            u.email.toLowerCase() === target.userEmail.toLowerCase()
        );
      const userExists = prev.users.some(matchUser);
      const nextUsers = userExists
        ? prev.users.map((u) =>
            matchUser(u)
              ? {
                  ...u,
                  planTier: target.planTier,
                  role: mapPlanTierToRole(target.planTier, u.role),
                  entitlementStatus: 'active' as const,
                  lastAdminNote: updatedOrder.adminNote,
                  labubuCount:
                    target.planTier === 'Lifetime' ? u.labubuCount : u.labubuCount + 1,
                  blindBoxTickets:
                    target.planTier === 'Lifetime'
                      ? u.blindBoxTickets + 2
                      : u.blindBoxTickets,
                }
              : u
          )
        : [
            buildUserDisplayRecord(target.userEmail, target.planTier, target.googleSub, target.userName),
            ...prev.users,
          ];

      return {
        ...prev,
        users: nextUsers,
        orders: prev.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
        auditLog: appendAuditEntry(
          prev.auditLog,
          adminActorEmail,
          'ORDER_APPROVED',
          'PAYMENT',
          `Approved ${target.orderCode} ($${target.amountUsd} ${target.planTier}) for ${target.userEmail}${target.googleSub ? ` [sub: ${target.googleSub}]` : ''}${adminNote ? ` · Note: ${adminNote}` : ''}.`
        ),
      };
    });
    notifyEntitlementChanged(target.googleSub, target.userEmail);
    showToast(`Approved ${target.orderCode} & synced entitlement to Google ID.`);
    return updatedOrder;
  };

  const handleAdminRejectOrder = (orderId: string, adminNote?: string) => {
    if (!isAdmin) return;
    const target = adminState.orders.find((o) => o.id === orderId);
    if (!target || target.status !== 'Pending') return;
    const processedAt = new Date().toISOString();
    updateAdminState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        (target.googleSub && u.googleSub.toLowerCase() === target.googleSub.toLowerCase()) ||
        u.email.toLowerCase() === target.userEmail.toLowerCase()
          ? {
              ...u,
              entitlementStatus: u.planTier === 'Free' ? ('rejected' as const) : u.entitlementStatus,
              lastAdminNote: adminNote || 'Activation request rejected',
            }
          : u
      ),
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'Rejected',
              processedAt,
              reviewedBy: adminActorEmail,
              adminNote: adminNote || 'Payment proof could not be verified',
            }
          : o
      ),
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'ORDER_REJECTED',
        'PAYMENT',
        `Rejected order ${target.orderCode} (${target.userEmail})${adminNote ? ` · Note: ${adminNote}` : ''}.`
      ),
    }));
    notifyEntitlementChanged(target.googleSub, target.userEmail);
    showToast(`Rejected order ${target.orderCode}.`);
  };

  const handleAdminRevokeOrder = (orderId: string, adminNote?: string) => {
    if (!isAdmin) return;
    const target = adminState.orders.find((o) => o.id === orderId);
    if (!target || target.status !== 'Approved') return;
    const processedAt = new Date().toISOString();
    updateAdminState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        ((target.googleSub && u.googleSub.toLowerCase() === target.googleSub.toLowerCase()) ||
          u.email.toLowerCase() === target.userEmail.toLowerCase()) &&
        u.role !== 'admin'
          ? {
              ...u,
              planTier: 'Free',
              role: 'free',
              entitlementStatus: 'revoked' as const,
              lastAdminNote: adminNote || `Order ${target.orderCode} revoked by Admin`,
            }
          : u
      ),
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'Revoked',
              processedAt,
              reviewedBy: adminActorEmail,
              adminNote: adminNote || 'Activation revoked by Admin',
            }
          : o
      ),
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'ORDER_REVOKED',
        'PAYMENT',
        `Revoked approved order ${target.orderCode} for ${target.userEmail}${adminNote ? ` · Note: ${adminNote}` : ''}.`
      ),
    }));
    notifyEntitlementChanged(target.googleSub, target.userEmail);
    showToast(`Revoked activation ${target.orderCode} & synced across PWA/Extension.`);
  };

  const handleAdminSaveAnalytics = (config: AnalyticsConfig) => {
    if (!isAdmin) return;
    updateAdminState((prev) => ({
      ...prev,
      analyticsConfig: config,
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'ANALYTICS_CONFIG_SAVED',
        'ANALYTICS',
        `Updated GA4 (${config.ga4MeasurementId || 'Standby'}) & GSC (${config.gscVerificationToken ? 'Meta Active' : 'Standby'}).`
      ),
    }));
    showToast('Saved GA4 & GSC settings and synced <head> tags.');
  };

  const handleAdminGenerateDraft = () => {
    if (!isAdmin) return;
    const latest = adminState.changelogs[0];
    const nextPatchNum = adminState.changelogs.length + 1;
    const draftVersion = latest
      ? `v2.${Math.min(9, 4 + Math.floor(nextPatchNum / 3))}.${nextPatchNum % 3}`
      : 'v2.4.1';
    const newDraft: ChangelogEntry = {
      id: `chg-${Date.now()}`,
      version: draftVersion,
      releaseDate: new Date().toISOString().slice(0, 10),
      title: 'Workspace Performance & Feature Updates',
      changes: [
        'Refined Dual-Screen iPhone Duo (780px) and Single Phone (390px) responsiveness.',
        'Updated Word Break mini-game puzzle pool and improved instant Back to Note cursor sync.',
        'Polished Pro license receipt generation and local-first AES-256 backup reliability.',
      ],
      status: 'draft',
      createdAt: new Date().toISOString(),
    };
    updateAdminState((prev) => ({
      ...prev,
      changelogs: [newDraft, ...prev.changelogs],
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'CHANGELOG_DRAFT_GENERATED',
        'CHANGELOG',
        `Generated draft ${draftVersion} awaiting manual admin approval.`
      ),
    }));
    showToast(`Generated draft ${draftVersion} (not public until approved).`);
  };

  const handleAdminUpdateChangelog = (id: string, patch: Partial<ChangelogEntry>) => {
    if (!isAdmin) return;
    updateAdminState((prev) => ({
      ...prev,
      changelogs: prev.changelogs.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'CHANGELOG_EDITED',
        'CHANGELOG',
        `Edited changelog entry ${patch.version ?? id}.`
      ),
    }));
    showToast('Saved changelog draft changes.');
  };

  const handleAdminPublishChangelog = (id: string) => {
    if (!isAdmin) return;
    const target = adminState.changelogs.find((c) => c.id === id);
    if (!target) return;
    updateAdminState((prev) => ({
      ...prev,
      changelogs: prev.changelogs.map((c) =>
        c.id === id
          ? { ...c, status: 'published', publishedAt: new Date().toISOString() }
          : c
      ),
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'CHANGELOG_PUBLISHED',
        'CHANGELOG',
        `Approved and published ${target.version} to public /changelog.`
      ),
    }));
    showToast(`Published ${target.version} to /changelog.`);
  };

  const handleAdminUnpublishChangelog = (id: string) => {
    if (!isAdmin) return;
    const target = adminState.changelogs.find((c) => c.id === id);
    if (!target) return;
    updateAdminState((prev) => ({
      ...prev,
      changelogs: prev.changelogs.map((c) =>
        c.id === id ? { ...c, status: 'draft' } : c
      ),
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'CHANGELOG_UNPUBLISHED',
        'CHANGELOG',
        `Moved ${target.version} back to draft (removed from /changelog).`
      ),
    }));
    showToast(`Moved ${target.version} back to draft.`);
  };

  const handleAdminAddTechBlogPost = (post: Omit<TechBlogPostEntry, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (!isAdmin) return;
    const now = new Date().toISOString();
    const created: TechBlogPostEntry = { ...post, id: `blog-${Date.now()}`, createdAt: now, updatedAt: now };
    updateAdminState((prev) => ({
      ...prev,
      techBlogPosts: [created, ...prev.techBlogPosts],
      auditLog: appendAuditEntry(prev.auditLog, adminActorEmail, 'TECH_BLOG_CREATED', 'TECH_BLOG', `Created tech blog post “${created.titleVi}”.`),
    }));
    showToast(`Đã tạo bài “${created.titleVi}” · Created “${created.titleVi}”`);
  };

  const handleAdminUpdateTechBlogPost = (id: string, patch: Partial<TechBlogPostEntry>) => {
    if (!isAdmin) return;
    updateAdminState((prev) => ({
      ...prev,
      techBlogPosts: prev.techBlogPosts.map((p) =>
        p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p
      ),
      auditLog: appendAuditEntry(prev.auditLog, adminActorEmail, 'TECH_BLOG_UPDATED', 'TECH_BLOG', `Updated tech blog post ${id}.`),
    }));
    showToast('Đã lưu bài viết · Post saved');
  };

  const handleAdminPublishTechBlogPost = (id: string) => {
    if (!isAdmin) return;
    const target = adminState.techBlogPosts.find((p) => p.id === id);
    if (!target) return;
    updateAdminState((prev) => ({
      ...prev,
      techBlogPosts: prev.techBlogPosts.map((p) =>
        p.id === id ? { ...p, status: 'published', updatedAt: new Date().toISOString() } : p
      ),
      auditLog: appendAuditEntry(prev.auditLog, adminActorEmail, 'TECH_BLOG_PUBLISHED', 'TECH_BLOG', `Published “${target.titleVi}” to /blog.`),
    }));
    showToast(`Đã đăng “${target.titleVi}” lên /blog · Published to /blog`);
  };

  const handleAdminUnpublishTechBlogPost = (id: string) => {
    if (!isAdmin) return;
    updateAdminState((prev) => ({
      ...prev,
      techBlogPosts: prev.techBlogPosts.map((p) =>
        p.id === id ? { ...p, status: 'draft', updatedAt: new Date().toISOString() } : p
      ),
      auditLog: appendAuditEntry(prev.auditLog, adminActorEmail, 'TECH_BLOG_UNPUBLISHED', 'TECH_BLOG', `Moved tech blog post ${id} back to draft.`),
    }));
    showToast('Đã chuyển bài về bản nháp · Moved back to draft');
  };

  const handleAdminDeleteTechBlogPost = (id: string) => {
    if (!isAdmin) return;
    const target = adminState.techBlogPosts.find((p) => p.id === id);
    if (!target) return;
    updateAdminState((prev) => ({
      ...prev,
      techBlogPosts: prev.techBlogPosts.filter((p) => p.id !== id),
      auditLog: appendAuditEntry(prev.auditLog, adminActorEmail, 'TECH_BLOG_DELETED', 'TECH_BLOG', `Deleted tech blog post “${target.titleVi}”.`),
    }));
    showToast('Đã xóa bài viết · Post deleted');
  };

  const handleAdminCreatePromoCode = (post: Omit<PromoCodeEntry, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (!isAdmin) return;
    const now = new Date().toISOString();
    const created: PromoCodeEntry = { ...post, id: `promo-${Date.now()}`, createdAt: now, updatedAt: now };
    updateAdminState((prev) => ({
      ...prev,
      promoCodes: [created, ...prev.promoCodes],
      auditLog: appendAuditEntry(prev.auditLog, adminActorEmail, 'PROMO_CREATED', 'TECH_BLOG', `Created promo code ${created.code} for daily limit.`),
    }));
  };

  const handleAdminExtendPromoCode = (id: string, extraDays: number) => {
    if (!isAdmin) return;
    updateAdminState((prev) => ({
      ...prev,
      promoCodes: prev.promoCodes.map((c) =>
        c.id === id
          ? { ...c, expiresAt: new Date(Date.parse(c.expiresAt) + extraDays * 86_400_000).toISOString(), updatedAt: new Date().toISOString() }
          : c
      ),
      auditLog: appendAuditEntry(prev.auditLog, adminActorEmail, 'PROMO_EXTENDED', 'TECH_BLOG', `Extended promo code ${id} by ${extraDays}d.`),
    }));
    showToast(`Đã gia hạn mã thêm ${extraDays} ngày · Extended by ${extraDays} day(s)`);
  };

  const handleAdminRevokePromoCode = (id: string) => {
    if (!isAdmin) return;
    const target = adminState.promoCodes.find((c) => c.id === id);
    if (!target) return;
    updateAdminState((prev) => ({
      ...prev,
      promoCodes: prev.promoCodes.map((c) =>
        c.id === id ? { ...c, status: 'revoked', updatedAt: new Date().toISOString() } : c
      ),
      auditLog: appendAuditEntry(prev.auditLog, adminActorEmail, 'PROMO_REVOKED', 'TECH_BLOG', `Revoked promo code ${target.code}.`),
    }));
    showToast(`Đã thu hồi mã ${target.code} · Revoked code ${target.code}`);
  };

  const handleRedeemDailyLimitPromo = (
    codeInput: string
  ): { ok: boolean; messageVi: string; messageEn: string; accessUntil?: string } => {
    if (!googleProfile?.sub) {
      return {
        ok: false,
        messageVi: 'Bạn cần đăng nhập Google SSO thành công trước khi đổi mã daily limit.',
        messageEn: 'You must complete Google SSO sign-in before redeeming daily limit.',
      };
    }
    if (accountEntitlement.isLocked) {
      return {
        ok: false,
        messageVi: 'Tài khoản đang bị khóa nên không đổi được mã. Hãy liên hệ admin.',
        messageEn: 'Your account is locked, so codes cannot be redeemed. Please contact an admin.',
      };
    }
    const licensePlanLabel = state.license.plan || '';
    const segment: PromoUserSegment =
      licensePlanLabel.toLowerCase().includes('student')
        ? 'student'
        : accountEntitlement.planTier === 'Lifetime'
          ? 'lifetime'
          : accountEntitlement.planTier === 'Pro Yearly'
            ? 'pro_yearly'
            : accountEntitlement.planTier === 'Pro Monthly'
              ? 'pro_monthly'
              : 'free';
    const result = validatePromoRedemption({
      codeInput,
      codes: adminState.promoCodes,
      redemptions: adminState.promoRedemptions,
      sub: googleProfile.sub,
      segment,
    });
    if (!result.ok) {
      return { ok: false, messageVi: result.reasonVi, messageEn: result.reasonEn };
    }
    const promo = result.promo;
    const accessUntil = DAILY_LIMIT_WINDOW_END_ISO;
    const discountLabel =
      promo.discountType === 'percent'
        ? `${promo.discountValue}% · ${formatVndFromUsd(promoDiscountUsdValue(promo))}`
        : `$${promo.discountValue} · ${formatVndFromUsd(promo.discountValue)}`;
    const redemption: PromoRedemptionEntry = {
      id: `promor-${Date.now()}`,
      promoId: promo.id,
      code: promo.code,
      sub: googleProfile.sub,
      userEmail: googleProfile.email,
      planId: 'daily-limit',
      discountLabel,
      coversFully: result.coversFully,
      accessUntil,
      redeemedAt: new Date().toISOString(),
    };

    if (!result.coversFully) {
      const remaining = Math.max(0, Math.round((DAILY_LIMIT_PRICE_USD - result.discountUsd) * 100) / 100);
      const orderCode = `PN-${new Date().toISOString().slice(2, 7).replace('-', '')}-${String(
        Math.floor(1000 + Math.random() * 9000)
      )}`;
      updateAdminState((prev) => ({
        ...prev,
        promoRedemptions: [redemption, ...prev.promoRedemptions],
        orders: [
          {
            id: `ord-${Date.now()}`,
            orderCode,
            googleSub: googleProfile.sub,
            userEmail: googleProfile.email,
            userName: googleProfile.name,
            planTier: 'Pro Monthly',
            pricingPlanId: 'daily-limit',
            amountUsd: remaining,
            proofNote: `PROMO ${promo.code} (-${discountLabel}) · daily limit`,
            status: 'Pending',
            createdAt: new Date().toISOString(),
            originSurface: isExtension ? 'Extension' : 'PWA',
          },
          ...prev.orders,
        ],
        auditLog: appendAuditEntry(prev.auditLog, googleProfile.email, 'PROMO_REDEEMED_PARTIAL', 'TECH_BLOG', `Promo ${promo.code} partial redeem; remainder $${remaining} pending.`),
      }));
      return {
        ok: true,
        messageVi: `Mã giảm ${discountLabel} đã áp dụng — còn lại $${remaining} (${formatVndFromUsd(remaining)}) thanh toán qua QR để admin duyệt.`,
        messageEn: `Code applied ${discountLabel} — $${remaining} remains via QR for admin approval.`,
        accessUntil,
      };
    }

    const orderCode = `PN-PROMO-${String(Math.floor(1000 + Math.random() * 9000))}`;
    updateAdminState((prev) => {
      const withUser = upsertGoogleUserInDirectory(prev.users, googleProfile, isExtension ? 'Extension' : 'PWA');
      return {
        ...prev,
        promoRedemptions: [redemption, ...prev.promoRedemptions],
        users: withUser.map((u) =>
          u.googleSub === googleProfile.sub
            ? { ...u, planTier: 'Pro Monthly' as const, entitlementStatus: 'active' as const, lastAdminNote: `Daily limit promo ${promo.code} redeemed` }
            : u
        ),
        orders: [
          {
            id: `ord-${Date.now()}`,
            orderCode,
            googleSub: googleProfile.sub,
            userEmail: googleProfile.email,
            userName: googleProfile.name,
            planTier: 'Pro Monthly',
            pricingPlanId: 'daily-limit',
            amountUsd: 0,
            proofNote: `PROMO ${promo.code} · daily limit (100% · ${formatVndFromUsd(DAILY_LIMIT_PRICE_USD)})`,
            status: 'Approved',
            createdAt: new Date().toISOString(),
            processedAt: new Date().toISOString(),
            reviewedBy: 'promo-redemption',
            adminNote: 'Auto-approved promo redemption (daily limit)',
            receiptNumber: `RCP-PROMO-${Date.now().toString().slice(-6)}`,
            perkGranted: 'daily limit via promo (until 2026-12-11)',
            originSurface: isExtension ? 'Extension' : 'PWA',
          } as import('./types/admin').PaymentOrder,
          ...prev.orders,
        ],
        auditLog: appendAuditEntry(prev.auditLog, googleProfile.email, 'PROMO_REDEEMED', 'TECH_BLOG', `Redeemed promo ${promo.code} for daily limit (free).`),
      };
    });
    updateState((prev) => ({
      ...prev,
      license: {
        active: true,
        key: `PROMO-${promo.code}`,
        email: googleProfile.email,
        plan: 'daily limit',
        activatedAt: Date.now(),
        source: 'promo',
        googleSub: googleProfile.sub,
        status: 'active',
        updatedAt: Date.now(),
      },
    }));
    return {
      ok: true,
      messageVi: `Đã mở khóa daily limit miễn phí đến ${formatGmt7(accessUntil)}!`,
      messageEn: `Daily limit unlocked for free until ${formatGmt7(accessUntil)}!`,
      accessUntil,
    };
  };

  const handleAdminDeleteChangelog = (id: string) => {
    if (!isAdmin) return;
    const target = adminState.changelogs.find((c) => c.id === id);
    if (!target) return;
    updateAdminState((prev) => ({
      ...prev,
      changelogs: prev.changelogs.filter((c) => c.id !== id),
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'CHANGELOG_DELETED',
        'CHANGELOG',
        `Deleted changelog ${target.version}.`
      ),
    }));
    showToast(`Deleted changelog ${target.version}.`);
  };

  const handleOpenNotice = useCallback(
    (noticeId?: string) => {
      setHighlightedNoticeId(noticeId ?? null);
      setScrollToNoticesNonce((n) => n + 1);
      if (typeof window !== 'undefined' && window.location.protocol !== 'chrome-extension:') {
        try {
          window.history.pushState(
            { tab: 'branding' },
            '',
            `${import.meta.env.BASE_URL}branding-identity#notices`
          );
        } catch {
          // Ignore restricted history API contexts
        }
      }
      trackAnalyticsEvent('page_view', { page_path: '/branding-identity#notices' });
      updateState((prev) => ({ ...prev, activeTab: 'branding' }));
    },
    [updateState]
  );

  const handleAdminAddNotice = (notice: Omit<NoticeEntry, 'id'>) => {
    if (!isAdmin) return;
    const created: NoticeEntry = { ...notice, id: `ntc-${Date.now()}` };
    updateAdminState((prev) => ({
      ...prev,
      notices: [created, ...prev.notices],
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'NOTICE_PUBLISHED',
        'NOTICE',
        `Published ${notice.category.toUpperCase()} "${notice.headline}"${
          notice.pinnedToHeader ? ' (pinned to Header Ticker)' : ''
        }.`
      ),
    }));
    showToast('Published announcement to Notices & Press Releases.');
  };

  const handleAdminUpdateNotice = (id: string, patch: Partial<NoticeEntry>) => {
    if (!isAdmin) return;
    updateAdminState((prev) => ({
      ...prev,
      notices: prev.notices.map((n) => (n.id === id ? { ...n, ...patch } : n)),
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'NOTICE_UPDATED',
        'NOTICE',
        `Updated notice "${patch.headline ?? id}".`
      ),
    }));
    showToast('Updated announcement.');
  };

  const handleAdminToggleNoticePin = (id: string) => {
    if (!isAdmin) return;
    const target = adminState.notices.find((n) => n.id === id);
    if (!target) return;
    const nextPinned = !target.pinnedToHeader;
    updateAdminState((prev) => ({
      ...prev,
      notices: prev.notices.map((n) =>
        n.id === id ? { ...n, pinnedToHeader: nextPinned } : n
      ),
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        nextPinned ? 'NOTICE_PINNED_HEADER' : 'NOTICE_UNPINNED_HEADER',
        'NOTICE',
        `${nextPinned ? 'Pinned' : 'Unpinned'} "${target.headline}" on Header Ticker.`
      ),
    }));
    showToast(nextPinned ? 'Pinned to Header Notice Ticker.' : 'Unpinned from Header Ticker.');
  };

  const handleAdminDeleteNotice = (id: string) => {
    if (!isAdmin) return;
    const target = adminState.notices.find((n) => n.id === id);
    if (!target) return;
    updateAdminState((prev) => ({
      ...prev,
      notices: prev.notices.filter((n) => n.id !== id),
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'NOTICE_DELETED',
        'NOTICE',
        `Deleted announcement "${target.headline}".`
      ),
    }));
    showToast('Deleted announcement.');
  };

  const handleAdminUpdateBrandingKit = (patch: Partial<BrandingKitContent>) => {
    if (!isAdmin) return;
    updateAdminState((prev) => ({
      ...prev,
      brandingKit: {
        ...prev.brandingKit,
        ...patch,
        updatedAt: new Date().toISOString().slice(0, 10),
      },
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'BRANDING_KIT_UPDATED',
        'BRANDING',
        `Updated /branding-identity copy ("${patch.heroTitle ?? prev.brandingKit.heroTitle}").`
      ),
    }));
    showToast('Saved Branding Kit changes to /branding-identity.');
  };

  const handleAdminAddBrandingPost = (post: Omit<BrandingKitPost, 'id'>) => {
    if (!isAdmin) return;
    const created: BrandingKitPost = { ...post, id: `bk-post-${Date.now()}` };
    updateAdminState((prev) => ({
      ...prev,
      brandingKit: {
        ...prev.brandingKit,
        updatedAt: new Date().toISOString().slice(0, 10),
        posts: [created, ...prev.brandingKit.posts],
      },
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'BRANDING_POST_CREATED',
        'BRANDING',
        `Added Branding Kit post "${created.title}" (${created.status}).`
      ),
    }));
    showToast(`Published Branding Kit post "${created.title}".`);
  };

  const handleAdminUpdateBrandingPost = (id: string, patch: Partial<BrandingKitPost>) => {
    if (!isAdmin) return;
    updateAdminState((prev) => ({
      ...prev,
      brandingKit: {
        ...prev.brandingKit,
        updatedAt: new Date().toISOString().slice(0, 10),
        posts: prev.brandingKit.posts.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      },
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'BRANDING_POST_UPDATED',
        'BRANDING',
        `Updated Branding Kit post "${patch.title ?? id}".`
      ),
    }));
    showToast('Updated Branding Kit post.');
  };

  const handleAdminDeleteBrandingPost = (id: string) => {
    if (!isAdmin) return;
    const target = adminState.brandingKit.posts.find((p) => p.id === id);
    if (!target) return;
    updateAdminState((prev) => ({
      ...prev,
      brandingKit: {
        ...prev.brandingKit,
        updatedAt: new Date().toISOString().slice(0, 10),
        posts: prev.brandingKit.posts.filter((p) => p.id !== id),
      },
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'BRANDING_POST_DELETED',
        'BRANDING',
        `Deleted Branding Kit post "${target.title}".`
      ),
    }));
    showToast('Deleted Branding Kit post.');
  };

  const handleRefreshGuideDownloads = useCallback(() => {
    void fetchAdminGuideDownloadAnalytics().then((summary) => {
      setGuideDownloads(summary);
    });
  }, []);

  const handleGuideDownloadRecorded = useCallback(
    (entry: GuideDownloadLogEntry, analytics: GuideDownloadAnalyticsSummary) => {
      setGuideDownloads(analytics);
      updateAdminState((prev) => ({
        ...prev,
        auditLog: appendAuditEntry(
          prev.auditLog,
          entry.userEmail,
          'GUIDE_DOWNLOADED',
          'GUIDE',
          `Downloaded ${entry.guideRole.toUpperCase()} bilingual guide (${entry.format.toUpperCase()}) with tracking code ${entry.trackingCode}.`
        ),
      }));
    },
    [updateAdminState]
  );

  const handleAdminAddTechNote = (note: Omit<TechNoteEntry, 'id'>) => {
    if (!isAdmin) return;
    const created: TechNoteEntry = { ...note, id: `tn-${Date.now()}` };
    updateAdminState((prev) => ({
      ...prev,
      techNotes: [created, ...prev.techNotes],
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'TECH_NOTE_LOGGED',
        'TECH',
        `Logged ${note.versionTag} (${note.environment}) commit ${note.commitSha.slice(0, 7)}.`
      ),
    }));
    showToast(`Logged GitHub deployment ${note.versionTag}.`);
  };

  const handleAdminToggleFlag = (flag: keyof FeatureFlags) => {
    if (!isAdmin) return;
    const nextVal = !adminState.featureFlags[flag];
    updateAdminState((prev) => ({
      ...prev,
      featureFlags: { ...prev.featureFlags, [flag]: nextVal },
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'FEATURE_FLAG_TOGGLED',
        'OPS',
        `Set ${flag} = ${nextVal ? 'ON' : 'OFF'}.`
      ),
    }));
    if (flag === 'wordscapesMiniGame' && !nextVal && state.duoRightMode === 'break') {
      updateState((prev) => ({ ...prev, duoRightMode: 'folder' }));
    }
    showToast(`Feature flag "${flag}" set to ${nextVal ? 'ON' : 'OFF'}.`);
  };

  const handleAdminUpdateEconomy = (economy: GameEconomyConfig) => {
    if (!isAdmin) return;
    updateAdminState((prev) => ({
      ...prev,
      gameEconomy: economy,
      auditLog: appendAuditEntry(
        prev.auditLog,
        adminActorEmail,
        'GAME_ECONOMY_UPDATED',
        'OPS',
        `Updated Labubu threshold to ${economy.minutesPerLabubu} min & ${economy.goldenWindows.length} Golden Windows.`
      ),
    }));
    showToast('Updated Game Economy & Golden Windows.');
  };

  const handleAdminImportFullState = (next: AdminStoreState) => {
    if (!isAdmin) return;
    const withAudit: AdminStoreState = {
      ...next,
      auditLog: appendAuditEntry(
        next.auditLog,
        adminActorEmail,
        'FULL_STATE_RESTORED',
        'OPS',
        'Restored full Admin JSON backup snapshot.'
      ),
    };
    setAdminState(withAudit);
    saveAdminState(withAudit);
  };

  // --- Paid Sync API: Mirror Workspace, Refresh Telemetry, Key/Webhook Lifecycle & Admin API Ops ---
  const activeApiSub = googleProfile?.sub || 'guest-local';
  const activeApiEmail = googleProfile?.email || 'guest@local';

  const refreshPaidApiState = useCallback(async () => {
    const latestLocal = loadPaidApiStateSync();
    if (isAdmin && googleProfile) {
      const mergedAdmin = await fetchAdminApiOps(latestLocal);
      setPaidApiState(mergedAdmin);
      const acct = await fetchAccountApiState(
        activeApiSub,
        accountEntitlement.planTier,
        effectiveRole,
        mergedAdmin
      );
      setAccountApiView(acct);
      return;
    }
    const acct = await fetchAccountApiState(
      activeApiSub,
      accountEntitlement.planTier,
      effectiveRole,
      latestLocal
    );
    setAccountApiView(acct);
    setPaidApiState(latestLocal);
  }, [accountEntitlement.planTier, activeApiSub, effectiveRole, googleProfile, isAdmin]);

  // Debounced mirror of user workspace & active plan tier to /api/v1/workspace/mirror when signed in
  useEffect(() => {
    if (!googleProfile || !isOnline) return;
    const timer = window.setTimeout(() => {
      void mirrorWorkspaceToApi(state.folders, accountEntitlement.planTier);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [googleProfile, isOnline, state.folders, accountEntitlement.planTier]);

  // Refresh live Paid API & Guide Download telemetry whenever opening Developer API portal or Admin Zone
  useEffect(() => {
    if (state.activeTab === 'api' || (state.activeTab === 'admin' && isAdmin)) {
      void refreshPaidApiState();
    }
    if (state.activeTab === 'admin' && isAdmin) {
      handleRefreshGuideDownloads();
    }
  }, [state.activeTab, isAdmin, refreshPaidApiState, handleRefreshGuideDownloads]);

  const resolvedDevApi = accountApiView ?? {
    entitlement: resolveEffectiveApiEntitlement(
      accountEntitlement.planTier,
      effectiveRole,
      paidApiState.overrides[activeApiSub] ?? null
    ),
    usage: paidApiState.usageBySub[activeApiSub] ?? {
      googleSub: activeApiSub,
      monthKey: getCurrentMonthKey(),
      requestsThisMonth: 0,
      syncOpsThisMonth: 0,
      payloadBytesThisMonth: 0,
      requestsLastMinute: 0,
      activeKeyCount: paidApiState.keys.filter(
        (k) => k.googleSub === activeApiSub && k.status === 'active'
      ).length,
      webhookCount: paidApiState.webhooks.filter((w) => w.googleSub === activeApiSub && w.active)
        .length,
    },
    keys: paidApiState.keys.filter((k) => k.googleSub === activeApiSub),
    webhooks: paidApiState.webhooks.filter((w) => w.googleSub === activeApiSub),
    recentLogs: paidApiState.logs.filter((l) => l.googleSub === activeApiSub).slice(0, 30),
    source: 'local' as const,
  };

  const handleCreateApiKey = async (params: {
    label: string;
    scopes: ApiScope[];
    expiresInDays: number;
    allowedOriginsRaw: string;
  }) => {
    const res = await createPaidApiKey({
      googleSub: activeApiSub,
      userEmail: activeApiEmail,
      planTier: accountEntitlement.planTier,
      role: effectiveRole,
      ...params,
      localSnapshot: paidApiState,
    });
    if (res.ok) {
      setPaidApiState(res.nextSnapshot);
      await refreshPaidApiState();
      return { ok: true as const, plaintextKey: res.plaintextKey };
    }
    return { ok: false as const, error: res.error };
  };

  const handleRotateApiKey = async (keyId: string) => {
    const res = await rotatePaidApiKey(keyId, paidApiState);
    if (res.ok) {
      setPaidApiState(res.nextSnapshot);
      await refreshPaidApiState();
      return { ok: true as const, plaintextKey: res.plaintextKey };
    }
    return { ok: false as const, error: res.error };
  };

  const handleRevokeApiKey = async (keyId: string) => {
    const res = await revokePaidApiKey(keyId, paidApiState);
    if (res.ok) {
      setPaidApiState(res.nextSnapshot);
      await refreshPaidApiState();
      return { ok: true };
    }
    return { ok: false, error: res.error };
  };

  const handleCreateApiWebhook = async (params: {
    url: string;
    events: Array<'note.updated' | 'note.pinned' | 'sync.completed'>;
  }) => {
    const res = await createPaidApiWebhook({
      googleSub: activeApiSub,
      planTier: accountEntitlement.planTier,
      role: effectiveRole,
      ...params,
      localSnapshot: paidApiState,
    });
    if (res.ok) {
      setPaidApiState(res.nextSnapshot);
      await refreshPaidApiState();
      return { ok: true as const, signingSecret: res.signingSecret };
    }
    return { ok: false as const, error: res.error };
  };

  const handleDeleteApiWebhook = async (webhookId: string) => {
    const res = await deletePaidApiWebhook(webhookId, paidApiState);
    if (res.ok) {
      setPaidApiState(res.nextSnapshot);
      await refreshPaidApiState();
      return { ok: true };
    }
    return { ok: false, error: res.error };
  };

  const handleTestApiWebhook = async (webhookId: string) => {
    const res = await testPaidApiWebhook(webhookId, paidApiState);
    if (res.ok) {
      setPaidApiState(res.nextSnapshot);
      await refreshPaidApiState();
      return {
        ok: true as const,
        signatureHeader: res.signatureHeader,
        payload: res.payload,
      };
    }
    return { ok: false as const, error: res.error };
  };

  const handleActivateApiAddOn = async (packId: ApiAddOnPackId) => {
    const res = await activatePaidApiAddOn({
      packId,
      googleSub: activeApiSub,
      userEmail: activeApiEmail,
      localSnapshot: paidApiState,
    });
    if (res.ok) {
      setPaidApiState(res.nextSnapshot);
      await refreshPaidApiState();
      showToast('API Add-On pack activated for your Google ID.');
      return { ok: true };
    }
    return { ok: false, error: res.error };
  };

  const handleAdminUpdateUserApiOverride = (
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
  ) => {
    if (!isAdmin) return;
    void updateAdminUserApiOverride({
      googleSub,
      userEmail,
      actorEmail: adminActorEmail,
      patch,
      localSnapshot: paidApiState,
    }).then((res) => {
      setPaidApiState(res.nextSnapshot);
      updateAdminState((prev) => ({
        ...prev,
        auditLog: appendAuditEntry(
          prev.auditLog,
          adminActorEmail,
          'ADMIN_API_OVERRIDE',
          'OPS',
          `Updated Paid API limits/entitlement for ${userEmail} (sub: ${googleSub}): ${patch.note || 'override saved'}.`
        ),
      }));
    });
  };

  const handleAdminForceRevokeApiKey = (keyId: string) => {
    if (!isAdmin) return;
    const target = paidApiState.keys.find((k) => k.id === keyId);
    void revokePaidApiKey(keyId, paidApiState).then((res) => {
      if (res.ok) {
        setPaidApiState(res.nextSnapshot);
        updateAdminState((prev) => ({
          ...prev,
          auditLog: appendAuditEntry(
            prev.auditLog,
            adminActorEmail,
            'ADMIN_API_KEY_REVOKED',
            'OPS',
            `Force-revoked API key ${target?.keyPrefix ?? keyId} (${target?.userEmail ?? 'unknown'}).`
          ),
        }));
      }
    });
  };

  const planBadge = isAdmin
    ? { label: 'ADMIN', bg: '#137333', color: '#FFFFFF' }
    : effectiveRole === 'lifetime'
      ? { label: 'LIFE', bg: '#FBBC05', color: '#202124' }
      : !isPro
        ? { label: effectiveRole === 'guest' ? 'GUEST' : 'FREE', bg: '#E6F4EA', color: '#137333' }
        : state.license.source === 'review'
          ? { label: 'PASS', bg: '#FBBC05', color: '#202124' }
          : { label: 'PRO', bg: '#34A853', color: '#FFFFFF' };

  const isGameActive =
    gameEnabled &&
    (state.activeTab === 'game' ||
      (state.activeTab === 'notes' && state.duoRightMode === 'break'));

  // UI renders in ONE active locale (default vi) — never stacked VI+EN.
  const pickLabel = (vi: string, en: string) => (locale === 'vi' ? (getUiTranslation(en) ?? vi) : en);
  const baseNavItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    badgeBg?: string;
    badgeText?: string;
  }> = [
    { id: 'notes', label: pickLabel('Ghi chú', 'Notes'), icon: StickyNote },
    gameEnabled
      ? { id: 'game', label: pickLabel('Trò chơi', 'Game'), icon: Gamepad2 }
      : { id: 'themes', label: pickLabel('Giao diện', 'Themes'), icon: Palette },
    { id: 'focus', label: pickLabel('Tập trung', 'Focus'), icon: Maximize2 },
    {
      id: 'backup',
      label: pickLabel('Sao lưu', 'Backup'),
      icon: ShieldCheck,
      badge: state.snapshots.length > 0 ? String(state.snapshots.length) : undefined,
      badgeBg: '#4285F4',
      badgeText: '#FFFFFF',
    },
    {
      id: 'pro',
      label: 'Pro',
      icon: Crown,
      badge: isPro ? undefined : '✦',
      badgeBg: '#FBBC05',
      badgeText: '#202124',
    },
  ];

  // PRM-153 (CLS = 0): the bottom nav grid is permanently 5 columns.
  // Admin entry stays in the header Admin button / account menu, so role
  // hydration can never reflow the mobile nav from 5 to 6 columns.
  const navItems = baseNavItems;

  const miniGameSelector = labubuEnabled ? (
    <div
      role="tablist"
      aria-label="Chọn mini-game · Choose mini-game"
      className="mb-3 flex border border-[#DADCE0] divide-x divide-[#DADCE0] bg-white"
    >
      <button
        type="button"
        role="tab"
        aria-selected={miniGameMode === 'wordbreak'}
        onClick={() => handleSelectMiniGame('wordbreak')}
        className={`flex-1 min-h-[44px] px-2 text-[11px] font-bold cursor-pointer ${miniGameMode === 'wordbreak' ? 'bg-[#202124] text-white' : 'bg-white text-[#5F6368]'}`}
      >
        {pickLabel('Giải đố chữ', 'Word Break')}
        <span className="block text-[9px] font-medium opacity-80">{pickLabel('Trò chơi từ vựng', 'Vocabulary game')}</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={miniGameMode === 'labubu'}
        onClick={() => handleSelectMiniGame('labubu')}
        className={`flex-1 min-h-[44px] px-2 text-[11px] font-bold cursor-pointer ${miniGameMode === 'labubu' ? 'bg-[#137333] text-white' : 'bg-white text-[#137333]'}`}
      >
        Labubu Pet Cuddle
        <span className="block text-[9px] font-medium opacity-80">{pickLabel('Nựng và ôm', 'Cuddle and hug')}</span>
      </button>
    </div>
  ) : null;

  const renderActiveMiniGame = () =>
    miniGameMode === 'labubu' && labubuEnabled ? (
      <LabubuPetCuddle
        googleSub={googleProfile?.sub ?? null}
        isPaidLoggedIn={Boolean(googleProfile && isPro)}
        blindTier={
          !googleProfile || !isPro
            ? 'guest-free'
            : effectiveRole === 'lifetime' || accountEntitlement.planTier === 'Lifetime'
              ? 'lifetime'
              : 'pro'
        }
        retentionSecondsRef={retentionSecondsRef}
        retentionMinuteTick={retentionMinuteTick}
        goldenWindows={adminState.gameEconomy.goldenWindows}
        blindBoxEnabled={adminState.featureFlags.lifetimeBlindBoxGoldenWindows}
        wordBreakPoints={wordBreakPoints}
        onToast={(msg) => showToast(msg)}
        onSignInGoogle={handleGoogleSignIn}
        onOpenUpgrade={() => navigateToTab('pro')}
        locale={locale}
      />
    ) : (
      <WordBreakGame
        locale={locale}
        onReturnToNote={handleReturnToNote}
        onToast={(msg) => showToast(msg)}
        googleSub={googleProfile?.sub ?? null}
        onScoreRecorded={setWordBreakPoints}
        showRetentionHud={state.activeTab === 'game' || state.duoRightMode === 'break'}
      />
    );

  // PRM-170: English-first — the header language segment is now a fixed EN
  // indicator (44px reservoir preserved for CLS = 0; no VI toggle remains).
  const localeSegmentedControl = (
    <div
      role="group"
      aria-label="Language: English"
      className="flex items-stretch h-[44px] min-h-[44px] border-2 border-[#202124] bg-white shrink-0"
      style={{ borderRadius: 0, boxShadow: 'none' }}
    >
      <span className="hidden min-[480px]:flex items-center pl-2 pr-0.5 text-[#202124]" aria-hidden="true">
        <Globe className="w-4 h-4" />
      </span>
      <span
        aria-pressed={true}
        title="English"
        className="w-[44px] min-w-[44px] flex items-center justify-center tabular-nums text-[12px] font-bold bg-[#202124] text-white cursor-default"
      >
        EN
      </span>
    </div>
  );

  const rootStyle = themeTokens.vars as React.CSSProperties;

  return (
    <div
      className="min-h-dvh w-full max-w-full flex flex-col bg-[var(--ws-canvas)] text-[var(--ws-ink)]"
      style={rootStyle}
      data-viewport-bucket={viewportBucket}
    >
      {/* PRM-150: `/` renders the dedicated EN-first landing page instead of
          the workspace shell; Notes live at /pinnote. The MV3 extension
          surface always renders the workspace (home is guarded above). */}
      {state.activeTab === 'home' && !isExtension ? (
        <HomeLandingView
          locale={landingLocale}
          onOpenNotes={() => navigateToTab('notes')}
          onOpenPro={() => navigateToTab('pro')}
          onNavigate={(tab, slug) => navigateToTab(tab, slug ?? null)}
          onLocaleChange={handleLandingLocaleChange}
        />
      ) : (
      <>
      {/* Desktop utility bar (>= 1024px) — FOCUS TAB ONLY (PRM-166).
          Removed from every other surface: all of its entries duplicate
          the footer, account menu, and workspace sync bar, and the
          8-button row overflowed/clipped at 1024-1280px. The /focus tab
          keeps its current instant-load utility shell. */}
      <div
        data-sticky-header="true"
        className={`${state.activeTab === 'focus' ? 'hidden lg:flex' : 'hidden'} sticky top-0 z-40 h-[44px] w-full items-center justify-between px-5 bg-white border-b border-[#DADCE0] text-[#202124] print:hidden`}
      >
        <button
          type="button"
          onClick={() => navigateToTab('home')}
          className="font-bold tracking-tight text-xs text-left cursor-pointer"
        >
          PinNote
        </button>

        <div className="flex items-center gap-1.5 text-[11px] font-mono-num text-[#5F6368]">
          <button
            type="button"
            onClick={() =>
              navigateToTab(state.activeTab === 'templates' ? 'notes' : 'templates')
            }
            className="h-[28px] px-2 border font-sans text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: state.activeTab === 'templates' ? '#4285F4' : '#FFFFFF',
              color: state.activeTab === 'templates' ? '#FFFFFF' : '#202124',
              borderColor: state.activeTab === 'templates' ? '#4285F4' : '#DADCE0',
            }}
          >
            {pickLabel('Mẫu ghi chú', 'Templates')}
          </button>
          <button
            type="button"
            onClick={() =>
              navigateToTab(state.activeTab === 'guides' ? 'notes' : 'guides')
            }
            className="h-[28px] px-2 border font-sans text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: state.activeTab === 'guides' ? '#34A853' : '#FFFFFF',
              color: state.activeTab === 'guides' ? '#FFFFFF' : '#202124',
              borderColor: state.activeTab === 'guides' ? '#34A853' : '#DADCE0',
            }}
          >
            {pickLabel('Hướng dẫn', 'Guides')}
          </button>
          <button
            type="button"
            onClick={() =>
              navigateToTab(state.activeTab === 'user-guide' ? 'notes' : 'user-guide')
            }
            className="h-[28px] px-2 border font-sans text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: state.activeTab === 'user-guide' ? '#137333' : '#FFFFFF',
              color: state.activeTab === 'user-guide' ? '#FFFFFF' : '#202124',
              borderColor: state.activeTab === 'user-guide' ? '#137333' : '#DADCE0',
            }}
          >
            {pickLabel('Hướng dẫn sử dụng', 'User Guide')}
          </button>
          <button
            type="button"
            onPointerEnter={() => void loadBlogView()}
            onFocus={() => void loadBlogView()}
            onClick={() =>
              navigateToTab(state.activeTab === 'blog' ? 'notes' : 'blog')
            }
            className="h-[28px] px-2 border font-sans text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: state.activeTab === 'blog' ? '#137333' : '#FFFFFF',
              color: state.activeTab === 'blog' ? '#FFFFFF' : '#202124',
              borderColor: state.activeTab === 'blog' ? '#137333' : '#DADCE0',
            }}
          >
            {pickLabel('Nhật ký kỹ thuật', 'Tech Blog')}
          </button>
          <button
            type="button"
            onClick={() =>
              navigateToTab(state.activeTab === 'extension' ? 'notes' : 'extension')
            }
            className="h-[28px] px-2 border font-sans text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: state.activeTab === 'extension' ? '#202124' : '#FFFFFF',
              color: state.activeTab === 'extension' ? '#FFFFFF' : '#202124',
              borderColor: state.activeTab === 'extension' ? '#202124' : '#DADCE0',
            }}
          >
            {pickLabel('Tiện ích Chrome', 'Chrome Extension')}
          </button>
          <button
            type="button"
            onClick={() => navigateToTab(state.activeTab === 'api' ? 'notes' : 'api')}
            className="h-[28px] px-2 border font-sans text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: state.activeTab === 'api' ? '#4285F4' : '#FFFFFF',
              color: state.activeTab === 'api' ? '#FFFFFF' : '#202124',
              borderColor: state.activeTab === 'api' ? '#4285F4' : '#DADCE0',
            }}
          >
            {pickLabel('API cho lập trình viên', 'Developer API')}
          </button>
          <button
            type="button"
            onClick={() => setSyncModalOpen(true)}
            title="Open PWA & Chrome Extension Sync Center + Quick Capture"
            className="h-[28px] min-w-[168px] px-2 border font-mono-num text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor:
                syncStatus === 'conflict'
                  ? '#EA4335'
                  : syncStatus === 'offline' || syncStatus === 'pending'
                    ? '#FBBC05'
                    : '#F8F9FA',
              color:
                syncStatus === 'conflict'
                  ? '#FFFFFF'
                  : syncStatus === 'offline' || syncStatus === 'pending'
                    ? '#202124'
                    : '#34A853',
              borderColor:
                syncStatus === 'conflict'
                  ? '#EA4335'
                  : syncStatus === 'offline' || syncStatus === 'pending'
                    ? '#FBBC05'
                    : '#DADCE0',
            }}
          >
            {isOnline ? <Cloud className="w-3 h-3" /> : <CloudOff className="w-3 h-3" />}
            <span>{formatSyncStatusLabel(syncStatus, pendingChangesCount, syncConflicts.length, locale, lastSyncedAt)}</span>
          </button>
          {googleProfile && (pendingChangesCount > 0 || syncStatus === 'retry') && (
            <button
              type="button"
              disabled={syncStatus === 'syncing'}
              onClick={handleSaveNow}
              title={syncError ?? undefined}
              className="h-[28px] px-2 border border-[#202124] bg-[#202124] text-white font-sans text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {syncStatus === 'retry'
                ? pickLabel('Thử lại', 'Retry')
                : pickLabel('Lưu ngay', 'Save Now')}
            </button>
          )}
          {syncStatus === 'retry' && syncError && (
            <span role="alert" className="max-w-[240px] truncate text-[10px] font-bold text-[#EA4335]" title={syncError}>
              {syncError}
            </span>
          )}
          <button
            type="button"
            onClick={() => navigateToTab(state.activeTab === 'auth' ? 'notes' : 'auth')}
            title={googleProfile ? `Signed in as ${googleProfile.email}` : 'Sign in with Google SSO'}
            className="h-[28px] px-2 border font-sans text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: state.activeTab === 'auth' ? '#4285F4' : '#FFFFFF',
              color: state.activeTab === 'auth' ? '#FFFFFF' : '#202124',
              borderColor: state.activeTab === 'auth' ? '#4285F4' : '#DADCE0',
            }}
          >
            {headerProfile?.picture ? (
              <img
                src={headerProfile.picture}
                alt=""
                width={16}
                height={16}
                referrerPolicy="no-referrer"
                className="w-4 h-4 shrink-0 object-cover border border-[#DADCE0]"
              />
            ) : (
              <UserCheck className="w-3.5 h-3.5" />
            )}
            <span>{headerProfile ? headerProfile.name.split(' ')[0] : pickLabel('Đăng nhập', 'Sign In')}</span>
          </button>
        </div>
      </div>

      {/* Centered App Shell — fluid 100vw on phones/tablets; on desktop it
          grows with the real viewport up to a comfortable reading measure */}
      <div
        className={`flex-1 w-full mx-auto flex flex-col bg-[var(--ws-canvas)] lg:border-x lg:border-[#DADCE0] lg:max-w-[1100px] ${
          printNoteTarget ? 'app-shell-print-hide' : ''
        }`}
      >
        {/* Sticky Top App Header — Locked 52px height, zero CLS */}
        <header
          data-sticky-header="true"
          className={`sticky top-0 ${state.activeTab === 'focus' ? 'lg:top-[44px]' : 'lg:top-0'} z-30 min-h-[52px] shrink-0 flex items-center justify-between px-2.5 sm:px-3 bg-white border-b border-[#DADCE0] safe-pt safe-px print:hidden`}
        >
          {/* Left Zone: 28x28 Blue Monogram + Folder Selector + 38x38 Square + Button */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => navigateToTab('home')}
              title="PinNote — Dual-Screen Quick Notes"
              aria-label="PinNote Home"
              className="w-11 h-11 min-w-[44px] shrink-0 flex items-center justify-center bg-[#4285F4] text-white font-mono-num font-bold text-xs cursor-pointer select-none"
            >
              PN
            </button>

            <div className="relative shrink-0 w-[60px] sm:w-[132px]">
              <select
                value={activeFolder.id}
                onChange={(e) =>
                  updateState((prev) => ({
                    ...prev,
                    activeFolderId: e.target.value,
                    activeNoteIndex: 0,
                  }))
                }
                aria-label="Active folder"
                className="w-full h-[44px] min-h-[44px] pl-2 pr-6 text-xs font-semibold bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] appearance-none truncate cursor-pointer"
              >
                {state.folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#5F6368] pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2" />
            </div>

            <button
              type="button"
              onClick={() => {
                setNewFolderName('');
                setNewFolderModalOpen(true);
              }}
              title="Create new folder"
              aria-label="Create new folder"
              className="h-[44px] min-h-[44px] min-w-[44px] shrink-0 flex items-center justify-center bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] transition-colors cursor-pointer w-[44px]"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {/* Center Slot: Interactive Admin Notice Ticker / Broadcast Pill (Locked h-[38px], CLS = 0) */}
          <HeaderNoticeTicker
            notices={adminState.notices}
            onOpenNotice={(noticeId) => handleOpenNotice(noticeId)}
          />

          {/* Right Zone: Language Switch + Admin Zone Button (RBAC admin only) + Game Button + Account Menu.
              Fixed min-width (sized for the admin state) so the center ticker
              never shifts when auth/role hydrates (PRM-153, CLS = 0). */}
          <div className="flex items-center justify-end gap-1 sm:gap-1.5 shrink-0 min-w-[148px] sm:min-w-[212px]">
            {localeSegmentedControl}
            {isAdmin && (
              <button
                type="button"
                onClick={() =>
                  navigateToTab(state.activeTab === 'admin' ? 'notes' : 'admin')
                }
                aria-pressed={state.activeTab === 'admin'}
                title="Mở Admin Zone (/admin) · Open Admin Zone (/admin)"
                className="h-[44px] min-h-[44px] px-2 flex items-center gap-1 bg-[#137333] hover:bg-[#0F5C28] text-white border border-[#137333] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Lightbulb fill="#FBBC05" fillOpacity={0.35} className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Admin</span>
                {pendingOrdersCount > 0 && (
                  <span className="px-1 py-0.5 bg-[#FBBC05] text-[#202124] font-mono-num text-[10px] font-bold leading-none">
                    {pendingOrdersCount}
                  </span>
                )}
              </button>
            )}

            {gameEnabled && (
              <button
                type="button"
                onClick={() => {
                  if (isGameActive) {
                    handleReturnToNote();
                  } else {
                    handleOpenWordBreak();
                  }
                }}
                aria-pressed={isGameActive}
                title="Play Word Break mini-game"
                className="h-[44px] min-h-[44px] px-2 hidden sm:flex items-center gap-1 border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: isGameActive ? '#34A853' : '#FFFFFF',
                  color: isGameActive ? '#FFFFFF' : '#34A853',
                  borderColor: '#34A853',
                }}
              >
                <Gamepad2 className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Game</span>
              </button>
            )}

            {/* Sync Center icon (PRM-166): replaces the removed desktop
                utility bar's wide sync pill — fixed 44x44 (CLS = 0), full
                status text stays in the account menu + workspace sync bar. */}
            <button
              type="button"
              onClick={() => setSyncModalOpen(true)}
              title="Open PWA & Chrome Extension Sync Center + Quick Capture"
              aria-label="Open Sync Center & Quick Capture"
              className="h-[44px] min-h-[44px] w-[44px] min-w-[44px] px-2 hidden sm:flex items-center justify-center border transition-colors cursor-pointer shrink-0 print:hidden"
              style={{
                backgroundColor:
                  syncStatus === 'conflict'
                    ? '#EA4335'
                    : syncStatus === 'offline' || syncStatus === 'pending'
                      ? '#FBBC05'
                      : '#FFFFFF',
                color:
                  syncStatus === 'conflict'
                    ? '#FFFFFF'
                    : syncStatus === 'offline' || syncStatus === 'pending'
                      ? '#202124'
                      : '#34A853',
                borderColor:
                  syncStatus === 'conflict'
                    ? '#EA4335'
                    : syncStatus === 'offline' || syncStatus === 'pending'
                      ? '#FBBC05'
                      : '#DADCE0',
              }}
            >
              {isOnline ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
            </button>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                aria-expanded={accountMenuOpen}
                aria-label="Account and plan menu"
                className="min-h-[44px] h-[44px] px-2 flex items-center gap-1.5 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] transition-colors cursor-pointer whitespace-nowrap"
              >
                {headerProfile?.picture && (
                  <img
                    src={headerProfile.picture}
                    alt={headerProfile.name}
                    width={20}
                    height={20}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 border border-[#DADCE0] object-cover shrink-0"
                  />
                )}
                <span
                  className="hidden min-[420px]:inline-block min-w-[58px] text-center px-1.5 py-0.5 text-[10px] font-bold font-mono-num leading-none"
                  style={{ backgroundColor: planBadge.bg, color: planBadge.color }}
                >
                  {planBadge.label}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#5F6368]" />
              </button>

            {accountMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setAccountMenuOpen(false)}
                />
                <div
                  role="menu"
                  aria-label="Account actions"
                  className="absolute right-0 top-[48px] z-50 w-[256px] max-w-[calc(100vw-16px)] max-h-[calc(100dvh-120px)] overflow-y-auto overscroll-contain bg-white border border-[#202124] divide-y divide-[#DADCE0]"
                >
                  {/* 1. Compact Profile Summary */}
                  <div className="p-3 space-y-1 bg-[#F8F9FA]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {googleProfile?.picture && (
                          <img
                            src={googleProfile.picture}
                            alt={googleProfile.name}
                            width={24}
                            height={24}
                            referrerPolicy="no-referrer"
                            className="w-6 h-6 border border-[#202124] object-cover shrink-0"
                          />
                        )}
                        <span className="text-xs font-bold text-[#202124] truncate">
                          {googleProfile ? googleProfile.name : 'Guest / Local Profile'}
                        </span>
                      </div>
                      <span
                        className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num shrink-0"
                        style={{ backgroundColor: planBadge.bg, color: planBadge.color }}
                      >
                        {planBadge.label}
                      </span>
                    </div>
                    <p className="m-0 text-[11px] font-mono-num text-[#5F6368] truncate">
                      {googleProfile
                        ? googleProfile.email
                        : isPro
                          ? state.license.key || 'PRO ACTIVE'
                          : storageAdapter.getBackendName()}
                    </p>
                    {googleProfile && (
                      <p className="m-0 text-[10px] font-mono-num text-[#5F6368] truncate">
                        SUB: {googleProfile.sub}
                      </p>
                    )}
                  </div>

                  {/* 2. Primary Auth Entry (Guest Sign-In) or Verified Account Link */}
                  {!googleProfile && (
                    <div className="p-2.5 bg-white">
                      <GoogleSignInButton
                        onClick={handleGoogleSignIn}
                        loading={authLoading}
                        compact
                        fullWidth
                        label="Sign in with Google"
                      />
                    </div>
                  )}

                  {/* 3. Essential User Actions Only */}
                  <div className="divide-y divide-[#DADCE0]">
                    {googleProfile && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          navigateToTab('auth');
                        }}
                        className="w-full min-h-[38px] px-3 flex items-center justify-between text-left text-xs font-semibold text-[#202124] hover:bg-[#F8F9FA] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <UserCheck className="w-3.5 h-3.5 text-[#4285F4]" />
                          <span>{pickLabel('Tài khoản Google', 'Google Account')}</span>
                        </span>
                        <span className="font-mono-num text-[10px] text-[#5F6368]">/auth</span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setSyncModalOpen(true);
                      }}
                      className="w-full min-h-[38px] px-3 flex items-center justify-between text-left text-xs font-semibold text-[#202124] hover:bg-[#F8F9FA] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        {isOnline ? (
                          <Cloud className="w-3.5 h-3.5 text-[#34A853]" />
                        ) : (
                          <CloudOff className="w-3.5 h-3.5 text-[#FBBC05]" />
                        )}
                        <span>{pickLabel('Trung tâm đồng bộ', 'Sync Center')}</span>
                      </span>
                      <span
                        className="font-mono-num text-[10px] font-bold"
                        style={{
                          color:
                            syncStatus === 'retry' || syncStatus === 'conflict'
                              ? '#EA4335'
                              : syncStatus === 'offline' || syncStatus === 'pending'
                                ? '#B06000'
                                : syncStatus === 'syncing'
                                  ? '#4285F4'
                                  : '#137333',
                        }}
                      >
                        {formatSyncStatusLabel(syncStatus, pendingChangesCount, syncConflicts.length, locale, lastSyncedAt)}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        navigateToTab('pro');
                      }}
                      className="w-full min-h-[38px] px-3 flex items-center justify-between text-left text-xs font-semibold text-[#4285F4] hover:bg-[#F8F9FA] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Crown className="w-3.5 h-3.5" />
                        <span>{isPro ? pickLabel('Quản lý gói', 'Manage Plan') : pickLabel('Nâng cấp Pro ($4/tháng)', 'Upgrade to Pro ($4/mo)')}</span>
                      </span>
                      <span className="font-mono-num text-[10px]">/pricing</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        navigateToTab('api');
                      }}
                      className="w-full min-h-[38px] px-3 flex items-center justify-between text-left text-xs font-semibold text-[#202124] hover:bg-[#F8F9FA] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Terminal className="w-3.5 h-3.5 text-[#4285F4]" />
                        <span>{pickLabel('API cho lập trình viên & Khoá', 'Developer API & Keys')}</span>
                      </span>
                      <span className="font-mono-num text-[10px] text-[#4285F4]">/api</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        navigateToTab('user-guide');
                      }}
                      className="w-full min-h-[38px] px-3 flex items-center justify-between text-left text-xs font-semibold text-[#202124] hover:bg-[#F8F9FA] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <BookOpen className="w-3.5 h-3.5 text-[#34A853]" />
                        <span>{pickLabel('Hướng dẫn sử dụng', 'User Guide')}</span>
                      </span>
                      <span className="font-mono-num text-[10px] text-[#137333]">/user-guide</span>
                    </button>

                    <div className={`grid ${uiConfig.toggleEnabled ? 'grid-cols-2' : 'grid-cols-1'} divide-x divide-[#DADCE0]`}>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          navigateToTab('themes');
                        }}
                        className="min-h-[36px] px-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#202124] hover:bg-[#F8F9FA] cursor-pointer"
                      >
                        <Palette className="w-3.5 h-3.5 text-[#5F6368]" />
                        <span>{pickLabel('Giao diện', 'Themes')}</span>
                      </button>
                      {uiConfig.toggleEnabled && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            handleToggleLocale();
                            showToast(
                              locale === 'en'
                                ? 'Đã chuyển nhãn sang Tiếng Việt.'
                                : 'Switched labels to English.'
                            );
                          }}
                          className="min-h-[36px] px-2.5 flex items-center justify-center gap-1 text-xs font-mono-num font-bold text-[#4285F4] hover:bg-[#F8F9FA] cursor-pointer"
                        >
                          <span>{locale === 'vi' ? 'VI' : 'EN'}</span>
                        </button>
                      )}
                    </div>

                    {canInstallPWA && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          if (isIOS) {
                            setIosModalOpen(true);
                          } else {
                            install();
                          }
                        }}
                        className="w-full min-h-[38px] px-3 flex items-center gap-2 text-left text-xs font-semibold text-[#202124] hover:bg-[#F8F9FA] cursor-pointer"
                      >
                        <Smartphone className="w-3.5 h-3.5 text-[#4285F4]" />
                        <span>{isIOS ? pickLabel('Cài trên Safari iOS', 'Install on iOS Safari') : pickLabel('Cài PWA ngoại tuyến', 'Install Offline PWA')}</span>
                      </button>
                    )}

                    {/* 4. Single Admin Zone Entry — Strictly Visible ONLY to Authorized Admin Google SSO */}
                    {isAdmin && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          navigateToTab('admin');
                        }}
                        className="w-full min-h-[40px] px-3 flex items-center justify-between text-left text-xs font-bold bg-[#137333]/[0.06] text-[#137333] hover:bg-[#137333] hover:text-white transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Lightbulb fill="#FBBC05" fillOpacity={0.35} className="w-3.5 h-3.5" />
                          <span>{pickLabel('Khu vực Quản trị', 'Admin Zone')}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono-num text-[10px]">
                          {pendingOrdersCount > 0 && (
                            <span className="px-1 py-0.5 bg-[#FBBC05] text-[#202124] font-bold leading-none">
                              {pendingOrdersCount}
                            </span>
                          )}
                          <span>/admin</span>
                        </span>
                      </button>
                    )}

                    {/* 5. Sign Out */}
                    {googleProfile && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleGoogleSignOut}
                        disabled={authLoading}
                        className="w-full min-h-[38px] px-3 flex items-center gap-2 text-left text-xs font-bold text-[#5F6368] hover:bg-[#F1F3F4] hover:text-[#202124] cursor-pointer disabled:opacity-50"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{pickLabel('Đăng xuất', 'Sign Out')}</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
            </div>
          </div>
        </header>

        {/* PRM-153: Pro-trial countdown — fixed 40px, mounted only when a real
            trial entitlement exists. CLS hotfix: the previous empty 40px slot
            for every signed-in user pushed the whole page down once the
            server answered. */}
        {googleProfile && roleHydration.status === 'ready' && serverEntitlement?.source === 'trial' && serverEntitlement.expiresAt && (
          <div className="h-[40px] shrink-0 print:hidden">
            <TrialCountdownBar
              expiresAt={serverEntitlement.expiresAt}
              locale={locale}
              onUpgrade={() => navigateToCheckout('yearly')}
            />
          </div>
        )}

        {/* Smart Breadcrumb — fixed 40px slot on every route/role (CLS = 0) */}
        <SmartBreadcrumb
          activeTab={state.activeTab}
          slug={routeSlug}
          folderName={activeFolder.name}
          noteTitle={activeFolder.notes[state.activeNoteIndex]?.title?.trim() ? activeFolder.notes[state.activeNoteIndex].title : null}
          folders={state.folders}
          activeFolderId={state.activeFolderId}
          onSelectFolder={(folderId) =>
            updateState((prev) => ({ ...prev, activeFolderId: folderId, activeNoteIndex: 0 }))
          }
          miniGameMode={miniGameMode}
          onSelectMiniGame={handleSelectMiniGame}
          canLabubu={labubuEnabled}
          blogPostTitle={
            state.activeTab === 'blog' && routeSlug
              ? (() => {
                  const post = adminState.techBlogPosts.find((p) => p.slug === routeSlug);
                  return post ? { vi: post.titleVi, en: post.titleEn || post.titleVi } : null;
                })()
              : null
          }
          adminSegment={state.activeTab === 'admin' ? adminTrailSegment : null}
          onNavigate={(tab, slug) => navigateToTab(tab, slug ?? null)}
          onCopyCurrentLink={handleCopyCurrentLink}
        />

        {/* Maintenance Mode Banner (Controlled live by Admin Ops Kill-Switch) */}
        {adminState.featureFlags.maintenanceMode && !isAdmin && (
          <div className="px-3 py-2 bg-[#FBBC05] text-[#202124] border-b border-[#202124] flex items-center justify-between gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{pickLabel('Bảo trì theo lịch — ghi chú vẫn dùng ngoại tuyến 100%.', 'Scheduled maintenance — your notes stay 100% available offline.')}</span>
            </span>
            <span className="font-mono-num text-[10px] font-bold">MAINT</span>
          </div>
        )}

        {/* Offline Banner (only shown when network disconnects) */}
        {!isOnline && (
          <div className="px-3 py-2 bg-[#FBBC05] text-[#202124] border-b border-[#202124] flex items-center justify-between text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="w-3.5 h-3.5" />
              <span>{pickLabel('Chế độ ngoại tuyến — mọi sửa đổi lưu cục bộ, không mất dữ liệu.', 'Offline mode — every edit saves locally with zero data loss.')}</span>
            </span>
            <span className="font-mono-num text-[10px]">OFFLINE</span>
          </div>
        )}

        {/* Main Scrollable Workspace Content */}
        <main className="flex-1 p-3 sm:p-4">
          {/* PRM-164: fixed-height shell so lazy view loads never shift layout (CLS = 0). */}
          {/* PRM-172: ChunkErrorBoundary catches stale-chunk rejections locally instead of crashing the whole shell. */}
          <ChunkErrorBoundary locale={locale}>
          <React.Suspense
            fallback={<div aria-busy="true" className="min-h-[calc(100dvh+200px)] w-full border border-[#DADCE0] bg-white" />}
          >
          {state.activeTab === 'notes' && (
            <div className="space-y-3">
              {/* Compact Zero-CLS Workspace Sync Bar (Auto-Sync Status + 3x/Day Manual Sync Button) */}
              <div
                aria-label="Google account sync bar"
                className="min-h-[44px] bg-white border border-[#DADCE0] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 print:hidden"
              >
                <button
                  type="button"
                  onClick={() => setSyncModalOpen(true)}
                  className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer hover:opacity-80"
                  title="Open Sync Center & Storage Audit"
                >
                  {syncStatus === 'offline' ? (
                    <CloudOff className="w-3.5 h-3.5 text-[#EA4335] shrink-0" />
                  ) : syncStatus === 'retry' || syncStatus === 'conflict' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-[#EA4335] shrink-0" />
                  ) : (
                    <Cloud
                      className={`w-3.5 h-3.5 shrink-0 ${
                        syncStatus === 'syncing' ? 'text-[#4285F4]' : 'text-[#34A853]'
                      }`}
                    />
                  )}
                  <span
                    className="font-mono-num text-[10px] font-bold shrink-0"
                    style={{
                      color:
                        syncStatus === 'retry' || syncStatus === 'conflict'
                          ? '#EA4335'
                          : syncStatus === 'offline' || syncStatus === 'pending'
                            ? '#B06000'
                            : syncStatus === 'syncing'
                              ? '#4285F4'
                              : '#137333',
                    }}
                  >
                    {formatSyncStatusLabel(syncStatus, pendingChangesCount, syncConflicts.length, locale, lastSyncedAt)}
                  </span>
                  <span className="hidden sm:inline text-[11px] text-[#5F6368] truncate">
                    ·{' '}
                    {googleProfile
                      ? `Auto-sync on login & edit (${googleProfile.email})`
                      : 'Local-only · Sign in with Google for cloud sync'}
                  </span>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {syncStatus === 'retry' && googleProfile && (
                    <button
                      type="button"
                      onClick={handleRetryAutoSync}
                      className="min-h-[44px] px-2 bg-[#EA4335] hover:bg-[#C5221F] text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                  )}

                  {googleProfile ? (
                    <button
                      type="button"
                      onClick={() => void handleManualSync()}
                      disabled={
                        manualSyncQuota.remaining <= 0 || syncStatus === 'syncing' || !isOnline
                      }
                      title={
                        manualSyncQuota.remaining <= 0
                          ? 'Daily manual sync limit reached (3/3 used today) — resets tomorrow'
                          : `Trigger on-demand manual sync (${manualSyncQuota.remaining}/${manualSyncQuota.limit} left today)`
                      }
                      className={`min-h-[44px] px-2 border font-mono-num text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap ${
                        manualSyncQuota.remaining <= 0 || !isOnline
                          ? 'bg-[#F1F3F4] text-[#5F6368] border-[#DADCE0] cursor-not-allowed'
                          : 'bg-[#4285F4] hover:bg-[#3367D6] text-white border-[#4285F4] cursor-pointer'
                      }`}
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                      />
                      <span>
                        Manual Sync · {manualSyncQuota.remaining}/{manualSyncQuota.limit} left
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={authLoading}
                      className="min-h-[44px] px-2 bg-[#202124] hover:bg-[#3C4043] text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      Sign in to Sync
                    </button>
                  )}
                </div>
              </div>

              <div className="duo-split-grid">
              {/* DUO PANE 1 (Left in 780px Duo / Full in 390px Single): Primary Folder 3-Note Workspace */}
              <section
                ref={pane1SectionRef}
                aria-label="Primary 3-note workspace"
                className="space-y-3 min-w-0"
              >
                {/* Pane 1 Action Strip */}
                <div className="bg-[var(--ws-surface)] border border-[var(--ws-border)] p-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#4285F4] text-white shrink-0">
                      PANE 1
                    </span>
                    <span className="text-xs font-bold text-[var(--ws-ink)] truncate">
                      {activeFolder.name}
                    </span>
                    {!activeFolder.isDefault && (
                      <button
                        type="button"
                        onClick={() => handleDeleteFolder(activeFolder.id)}
                        title={`Delete folder "${activeFolder.name}"`}
                        aria-label={`Delete folder ${activeFolder.name}`}
                        className="h-[44px] w-[44px] min-h-[44px] min-w-[44px] inline-flex items-center justify-center border border-[#DADCE0] text-[#5F6368] hover:border-[#EA4335] hover:text-[#EA4335] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div
                      role="group"
                      aria-label="Note layout"
                      className="flex border border-[var(--ws-border)] divide-x divide-[var(--ws-border)]"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          updateState((prev) => ({ ...prev, viewArrangement: 'stacked' }))
                        }
                        aria-pressed={state.viewArrangement === 'stacked'}
                        title="Stacked 3-note grid"
                        className="min-h-[44px] px-2 flex items-center gap-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor:
                            state.viewArrangement === 'stacked' ? '#4285F4' : '#FFFFFF',
                          color: state.viewArrangement === 'stacked' ? '#FFFFFF' : '#5F6368',
                        }}
                      >
                        <Rows3 className="w-3.5 h-3.5" />
                        <span>Stack</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateState((prev) => ({ ...prev, viewArrangement: 'columns' }))
                        }
                        aria-pressed={state.viewArrangement === 'columns'}
                        title="3-column grid"
                        className="min-h-[44px] px-2 flex items-center gap-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor:
                            state.viewArrangement === 'columns' ? '#4285F4' : '#FFFFFF',
                          color: state.viewArrangement === 'columns' ? '#FFFFFF' : '#5F6368',
                        }}
                      >
                        <Columns3 className="w-3.5 h-3.5" />
                        <span>3-Col</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSyncModalOpen(true)}
                      title="Sync status & Quick-Capture clipper (PWA ↔ Chrome Extension)"
                      aria-label="Open Sync and Quick Capture center"
                      className="min-h-[44px] px-2 flex items-center justify-center gap-1 border font-mono-num text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap min-[420px]:min-w-[132px]"
                      style={{
                        backgroundColor:
                          syncStatus === 'conflict'
                            ? '#EA4335'
                            : syncStatus === 'offline' || syncStatus === 'pending'
                              ? '#FBBC05'
                              : '#FFFFFF',
                        color:
                          syncStatus === 'conflict'
                            ? '#FFFFFF'
                            : syncStatus === 'offline' || syncStatus === 'pending'
                              ? '#202124'
                              : '#34A853',
                        borderColor:
                          syncStatus === 'conflict'
                            ? '#EA4335'
                            : syncStatus === 'offline' || syncStatus === 'pending'
                              ? '#FBBC05'
                              : '#DADCE0',
                      }}
                    >
                      {isOnline ? (
                        <Cloud className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <CloudOff className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="hidden min-[420px]:inline">
                        {formatSyncStatusLabel(syncStatus, pendingChangesCount, syncConflicts.length, locale, lastSyncedAt)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        exportNotesAsTxt(state.folders);
                        showToast('Exported all notes as .txt');
                        triggerNaturalPausePrompt('completed');
                      }}
                      title="Export .txt"
                      aria-label="Export all notes as text"
                      className="min-h-[44px] px-2 flex items-center gap-1 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">.txt</span>
                    </button>
                  </div>
                </div>

                {/* Behavioral UX: Quiet Natural-Pause Break Prompt (only at pause/export/copy, never while typing) */}
                {breakSuggestion && state.duoRightMode !== 'break' && (
                  <div
                    role="region"
                    aria-label="Optional Word Break suggestion"
                    className="bg-white border border-[#DADCE0] border-l-[3px] border-l-[#34A853] px-2.5 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Coffee className="w-3.5 h-3.5 text-[#34A853] shrink-0" />
                      <span className="text-[11px] font-medium text-[#202124] truncate">
                        {breakSuggestion === 'completed'
                          ? 'Done with that note? Take a 60s Word Break.'
                          : 'Natural pause — refresh your focus for 60s?'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={handleOpenWordBreak}
                        className="min-h-[44px] px-2.5 bg-[#4285F4] hover:bg-[#3367D6] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Play Break
                      </button>
                      <button
                        type="button"
                        onClick={handleDismissBreakSuggestion}
                        aria-label="Dismiss break suggestion"
                        className="w-[44px] h-[44px] min-w-[44px] min-h-[44px] flex items-center justify-center bg-white text-[#5F6368] border border-[#DADCE0] hover:border-[#202124] hover:text-[#202124] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* 3 Note Cards */}
                <div
                  className={
                    state.viewArrangement === 'columns' && viewportBucket === 'desktop'
                      ? 'grid grid-cols-3 gap-2'
                      : 'flex flex-col gap-2.5'
                  }
                >
                  {activeFolder.notes.map((note) => (
                    <NoteCard
                      key={`p1-${note.id}`}
                      note={note}
                      isActive={state.activeNoteIndex === note.slotIndex}
                      arrangement={state.viewArrangement}
                      accentColor="#4285F4"
                      editorRef={(handle) => {
                        noteEditorRefs.current[note.slotIndex] = handle;
                      }}
                      onCursorChange={(start, end) => {
                        lastCursorRef.current = {
                          slotIndex: note.slotIndex,
                          start,
                          end,
                        };
                      }}
                      onActivate={() =>
                        updateState((prev) => ({ ...prev, activeNoteIndex: note.slotIndex }))
                      }
                      onChangeTitle={(title) =>
                        handleNoteTitleChange(activeFolder.id, note.slotIndex, title)
                      }
                      onChangeContent={(content) =>
                        handleNoteContentChange(activeFolder.id, note.slotIndex, content)
                      }
                      onClearNote={(previousContent) =>
                        showToast(`Cleared "${note.title}".`, () =>
                          handleNoteContentChange(activeFolder.id, note.slotIndex, previousContent)
                        )
                      }
                      onCopied={(title) => {
                        showToast(`Copied "${title}" to clipboard.`);
                        triggerNaturalPausePrompt('completed');
                      }}
                      onRequestPrint={() =>
                        setPrintNoteTarget({ note, folderName: activeFolder.name })
                      }
                      onTogglePin={() => handleToggleNotePin(activeFolder.id, note.slotIndex)}
                      onRequestFocusMode={() => {
                        updateState((prev) => ({ ...prev, activeNoteIndex: note.slotIndex }));
                        navigateToTab('focus');
                      }}
                    />
                  ))}
                </div>
              </section>

              {/* DUO PANE 2 (Right in 780px Duo / Stacked below in 390px Single): Independent Companion Screen */}
              <section
                ref={pane2SectionRef}
                aria-label="Duo companion screen"
                className="space-y-3 min-w-0"
              >
                {/* Pane 2 Independent Mode Selector */}
                <div className="bg-[var(--ws-surface)] border border-[var(--ws-border)] p-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#202124] text-white shrink-0">
                    PANE 2
                  </span>

                  <div
                    role="tablist"
                    aria-label="Duo Pane 2 feature selector"
                    className={`flex-1 min-w-0 grid ${gameEnabled ? 'grid-cols-4' : 'grid-cols-3'} border border-[var(--ws-border)] divide-x divide-[var(--ws-border)]`}
                  >
                    {(
                      [
                        { id: 'folder', label: pickLabel('Thư mục', 'Folder') },
                        { id: 'focus', label: pickLabel('Tập trung', 'Focus') },
                        ...(gameEnabled ? [{ id: 'break', label: pickLabel('Trò chơi', 'Game') }] : []),
                        { id: 'snapshots', label: pickLabel('Công cụ', 'Tools') },
                      ] as Array<{ id: DuoRightMode; label: string }>
                    ).map((mode) => {
                      const active = state.duoRightMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            if (mode.id === 'break') {
                              setBreakSuggestion(null);
                              updateState((prev) => {
                                if (prev.duoRightMode !== 'break') {
                                  previousRightModeRef.current = prev.duoRightMode;
                                }
                                return { ...prev, duoRightMode: 'break' };
                              });
                            } else {
                              previousRightModeRef.current = mode.id;
                              updateState((prev) => ({ ...prev, duoRightMode: mode.id }));
                            }
                          }}
                          className="min-h-[44px] w-full min-w-0 px-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1"
                          style={{
                            backgroundColor: active
                              ? mode.id === 'break'
                                ? '#34A853'
                                : '#4285F4'
                              : '#FFFFFF',
                            color: active
                              ? '#FFFFFF'
                              : mode.id === 'break'
                                ? '#34A853'
                                : '#5F6368',
                          }}
                        >
                          {mode.id === 'break' && <Gamepad2 className="w-3 h-3" />}
                          <span>{mode.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Pane 2 Content: 2nd Independent Folder */}
                {state.duoRightMode === 'folder' && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--ws-surface)] border border-[var(--ws-border)] px-2.5 py-1.5">
                      <span className="text-[11px] font-semibold text-[var(--ws-muted)]">
                        Compare / Edit Folder:
                      </span>
                      <select
                        value={secondaryFolder.id}
                        onChange={(e) =>
                          updateState((prev) => ({
                            ...prev,
                            secondaryFolderId: e.target.value,
                            secondaryNoteIndex: 0,
                          }))
                        }
                        aria-label="Secondary Duo folder"
                        className="min-h-[44px] px-2 text-xs font-semibold bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] hover:border-[#34A853] cursor-pointer max-w-full"
                      >
                        {state.folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {secondaryFolder.notes.map((note) => (
                      <NoteCard
                        key={`p2-${note.id}`}
                        note={note}
                        isActive={state.secondaryNoteIndex === note.slotIndex}
                        arrangement="stacked"
                        accentColor="#34A853"
                        onActivate={() =>
                          updateState((prev) => ({
                            ...prev,
                            secondaryNoteIndex: note.slotIndex,
                          }))
                        }
                        onChangeTitle={(title) =>
                          handleNoteTitleChange(secondaryFolder.id, note.slotIndex, title)
                        }
                        onChangeContent={(content) =>
                          handleNoteContentChange(secondaryFolder.id, note.slotIndex, content)
                        }
                        onClearNote={(previousContent) =>
                          showToast(`Cleared "${note.title}".`, () =>
                            handleNoteContentChange(
                              secondaryFolder.id,
                              note.slotIndex,
                              previousContent
                            )
                          )
                        }
                        onCopied={(title) => showToast(`Copied "${title}" to clipboard.`)}
                        onRequestPrint={() =>
                          setPrintNoteTarget({ note, folderName: secondaryFolder.name })
                        }
                        onTogglePin={() => handleToggleNotePin(secondaryFolder.id, note.slotIndex)}
                        onRequestFocusMode={() =>
                          updateState((prev) => ({
                            ...prev,
                            secondaryNoteIndex: note.slotIndex,
                            duoRightMode: 'focus',
                          }))
                        }
                      />
                    ))}
                  </div>
                )}

                {/* Pane 2 Content: Live Side-by-Side Focus Canvas */}
                {state.duoRightMode === 'focus' && (
                  <FocusCanvas
                    locale={locale}
                    folders={state.folders}
                    activeFolderId={secondaryFolder.id}
                    activeNoteIndex={state.secondaryNoteIndex}
                    isPro={Boolean(googleProfile) && isPro}
                    compact
                    onSelectFolder={(folderId) =>
                      updateState((prev) => ({
                        ...prev,
                        secondaryFolderId: folderId,
                        secondaryNoteIndex: 0,
                      }))
                    }
                    onSelectNoteIndex={(index) =>
                      updateState((prev) => ({ ...prev, secondaryNoteIndex: index }))
                    }
                    onChangeTitle={handleNoteTitleChange}
                    onChangeContent={handleNoteContentChange}
                    onRequestPrint={(note, folderName) =>
                      setPrintNoteTarget({ note, folderName })
                    }
                    onOpenUpgrade={() =>
                      updateState((prev) => ({ ...prev, activeTab: 'pro' }))
                    }
                  />
                )}

                {/* Pane 2 Content: Offline Word Break Mini-Game (Micro-Break Crossword) */}
                {state.duoRightMode === 'break' && (
                  <div>
                    {miniGameSelector}
                    {renderActiveMiniGame()}
                  </div>
                )}

                {/* Pane 2 Content: Quick Duo Tools & Snapshots */}
                {(state.duoRightMode === 'snapshots' || state.duoRightMode === 'quick-tools') && (
                  <div className="bg-[var(--ws-surface)] border border-[var(--ws-border)] divide-y divide-[var(--ws-border)]">
                    <div className="p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[var(--ws-ink)]">
                          Workspace Summary
                        </span>
                        <span className="font-mono-num text-[11px] font-bold text-[#34A853]">
                          LOCAL-FIRST
                        </span>
                      </div>
                      <div className="grid grid-cols-3 border border-[var(--ws-border)] divide-x divide-[var(--ws-border)] bg-[var(--ws-canvas)]">
                        <div className="p-2.5 text-center">
                          <div className="text-base font-bold font-mono-num text-[var(--ws-ink)]">
                            {state.folders.length}
                          </div>
                          <div className="text-[10px] font-semibold text-[var(--ws-muted)]">
                            FOLDERS
                          </div>
                        </div>
                        <div className="p-2.5 text-center">
                          <div className="text-base font-bold font-mono-num text-[var(--ws-ink)]">
                            {totalWords}
                          </div>
                          <div className="text-[10px] font-semibold text-[var(--ws-muted)]">
                            WORDS
                          </div>
                        </div>
                        <div className="p-2.5 text-center">
                          <div className="text-base font-bold font-mono-num text-[var(--ws-ink)]">
                            {state.snapshots.length}
                          </div>
                          <div className="text-[10px] font-semibold text-[var(--ws-muted)]">
                            SNAPSHOTS
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 space-y-2">
                      <div className="text-xs font-bold text-[var(--ws-ink)]">{pickLabel('Thao tác nhanh', 'Quick Actions')}</div>
                      <button
                        type="button"
                        onClick={handleQuickSnapshot}
                        className="w-full min-h-[40px] px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-xs font-semibold cursor-pointer"
                      >
                        {isPro ? 'Save Quick JSON Snapshot' : 'Unlock Pro Encrypted Snapshots'}
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            exportNotesAsTxt(state.folders);
                            showToast('Exported all notes as .txt');
                          }}
                          className="min-h-[38px] px-2.5 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-xs font-semibold cursor-pointer"
                        >
                          Export .txt
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            exportNotesAsJson(state.folders, activeFolder.id);
                            showToast('Exported all notes as .json');
                          }}
                          className="min-h-[38px] px-2.5 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-xs font-semibold cursor-pointer"
                        >
                          Export .json
                        </button>
                      </div>
                    </div>

                    <div className="p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[var(--ws-ink)]">
                          Active Theme
                        </span>
                        <span className="text-[11px] font-mono-num text-[var(--ws-muted)]">
                          {themeTokens.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateState((prev) => ({ ...prev, activeTab: 'themes' }))
                        }
                        className="w-full min-h-[38px] px-3 bg-[#202124] text-white border border-[#202124] text-xs font-semibold cursor-pointer"
                      >
                        Open Theme Switcher
                      </button>
                    </div>
                  </div>
                )}
              </section>
              </div>
            </div>
          )}

          {state.activeTab === 'game' && (
            <div className="max-w-[560px] mx-auto">
              {miniGameSelector}
              {renderActiveMiniGame()}
            </div>
          )}

          {state.activeTab === 'focus' && (
            <FocusCanvas
              locale={locale}
              folders={state.folders}
              activeFolderId={activeFolder.id}
              activeNoteIndex={state.activeNoteIndex}
              isPro={Boolean(googleProfile) && isPro}
              onSelectFolder={(folderId) =>
                updateState((prev) => ({
                  ...prev,
                  activeFolderId: folderId,
                  activeNoteIndex: 0,
                }))
              }
              onSelectNoteIndex={(index) =>
                updateState((prev) => ({ ...prev, activeNoteIndex: index }))
              }
              onChangeTitle={handleNoteTitleChange}
              onChangeContent={handleNoteContentChange}
              onRequestPrint={(note, folderName) => setPrintNoteTarget({ note, folderName })}
              onOpenUpgrade={() => updateState((prev) => ({ ...prev, activeTab: 'pro' }))}
              onExitFocus={() => updateState((prev) => ({ ...prev, activeTab: 'notes' }))}
            />
          )}

          {state.activeTab === 'themes' && (
            <ThemesView
              locale={locale}
              isPro={isPro}
              activeTheme={activeThemeId}
              onSelectTheme={(nextTheme) => {
                updateState((prev) => ({ ...prev, theme: nextTheme }));
                showToast(locale === 'vi' ? `Đã áp dụng giao diện “${THEMES[nextTheme].name}”.` : `Applied "${THEMES[nextTheme].name}" theme.`);
              }}
              onOpenUpgrade={() => navigateToCheckout('yearly')}
            />
          )}

          {state.activeTab === 'backup' && (
            <BackupView
              locale={locale}
              isPro={isPro}
              folders={state.folders}
              activeFolderId={activeFolder.id}
              snapshots={state.snapshots}
              canInstallPWA={canInstallPWA}
              isIOS={isIOS}
              onInstallPWA={install}
              onShowIOSModal={() => setIosModalOpen(true)}
              onOpenUpgrade={() => navigateToCheckout('yearly')}
              onAddSnapshot={handleAddSnapshot}
              onDeleteSnapshot={handleDeleteSnapshot}
              onRestoreWorkspace={handleRestoreWorkspace}
              onToast={(msg) => showToast(msg)}
            />
          )}

          {state.activeTab === 'pro' && (
            <ProUpgradeView
              license={state.license}
              googleProfile={googleProfile}
              entitlement={accountEntitlement}
              authLoading={authLoading}
              onSignInGoogle={handleGoogleSignIn}
              onSubmitActivationRequest={handleSubmitActivationRequest}
              onActivateLicense={handleActivateLicense}
              onDeactivateLicense={handleDeactivateLicense}
              onOpenDeveloperApi={() => navigateToTab('api')}
              onGoCheckout={navigateToCheckout}
              onRedeemDailyLimitPromo={handleRedeemDailyLimitPromo}
              onToast={(msg) => showToast(msg)}
              locale={locale}
            />
          )}

          {state.activeTab === 'checkout' && (
            <CheckoutView
              license={state.license}
              googleProfile={googleProfile}
              entitlement={accountEntitlement}
              authLoading={authLoading}
              onSignInGoogle={handleGoogleSignIn}
              onSubmitActivationRequest={handleSubmitActivationRequest}
              onRedeemDailyLimitPromo={handleRedeemDailyLimitPromo}
              promoCodes={adminState.promoCodes}
              promoRedemptions={adminState.promoRedemptions}
              onGoPricing={() => navigateToTab('pro')}
              onOpenWorkspace={() => navigateToTab('notes')}
              onToast={(msg) => showToast(msg)}
              onRefreshRole={refreshRoleHydration}
              locale={locale}
            />
          )}

          {state.activeTab === 'branding' && (
            <BrandIdentityView
              locale={locale}
              notices={adminState.notices}
              brandingKit={adminState.brandingKit}
              isAdmin={isAdmin}
              highlightedNoticeId={highlightedNoticeId}
              scrollToNoticesNonce={scrollToNoticesNonce}
              onOpenAdminBrandingEditor={() => {
                setAdminInitialSection('studio-branding');
                navigateToTab('admin');
              }}
              onOpenUserGuide={() => navigateToTab('user-guide')}
              onBackToWorkspace={() => navigateToTab('notes')}
              onToast={(msg) => showToast(msg)}
            />
          )}

          {state.activeTab === 'pet-club' && (
            <PetClubView
              locale={locale}
              onBackToWorkspace={() => navigateToTab('notes')}
              onToast={(msg) => showToast(msg)}
              petPass={serverEntitlement?.petPass ?? cachedRole?.entitlement?.petPass ?? null}
              entitlementLoading={Boolean(googleProfile && roleHydration.status !== 'ready' && !cachedRole)}
              isSignedIn={Boolean(googleProfile)}
              onSignInGoogle={handleGoogleSignIn}
              onRefreshPetPass={refreshRoleHydration}
            />
          )}

          {state.activeTab === 'inner-peace' && (
            <InnerPeaceView
              locale={locale}
              onBackToWorkspace={() => navigateToTab('notes')}
              onToast={(msg) => showToast(msg)}
            />
          )}

          {state.activeTab === 'netlog-v2' && (
            <NetLogV2View
              locale={locale}
              onBackToWorkspace={() => navigateToTab('notes')}
              isSignedIn={Boolean(googleProfile)}
              authLoading={authLoading}
              userName={googleProfile?.name ?? null}
              userEmail={googleProfile?.email ?? null}
              planTier={accountEntitlement.planTier}
              onSignInGoogle={handleGoogleSignIn}
              onOpenPricing={() => navigateToTab('pro')}
              onRefreshEntitlement={refreshRoleHydration}
            />
          )}

          {state.activeTab === 'finpocket' && (
            <FinPocketView
              locale={locale}
              isSignedIn={Boolean(googleProfile)}
              authLoading={authLoading}
              userName={googleProfile?.name ?? null}
              userEmail={googleProfile?.email ?? null}
              onSignInGoogle={handleGoogleSignIn}
              onBackToWorkspace={() => navigateToTab('notes')}
            />
          )}

          {state.activeTab === 'user-guide' && (
            <UserGuideView
              initialRole={routeSlug}
              brandingKit={adminState.brandingKit}
              googleProfile={googleProfile}
              userPlanTier={accountEntitlement.planTier}
              authLoading={authLoading}
              onSignInGoogle={handleGoogleSignIn}
              onSelectRolePath={(roleId: UserGuideRoleId) => {
                navigateToTab('user-guide', roleId);
              }}
              onDownloadRecorded={handleGuideDownloadRecorded}
              onOpenBrandingKit={() => navigateToTab('branding')}
              onBackToWorkspace={() => navigateToTab('notes')}
              onToast={(msg) => showToast(msg)}
              locale={locale}
            />
          )}

          {state.activeTab === 'changelog' && (
            <ChangelogView
              entries={adminState.changelogs}
              onBackToWorkspace={() => navigateToTab('notes')}
              locale={locale}
            />
          )}

          {state.activeTab === 'blog' && (
            <BlogView
              posts={adminState.techBlogPosts.filter((p) => isTechBlogPubliclyVisible(p))}
              slug={routeSlug}
              locale={locale}
              onOpenPost={(slug) => {
                setBlogVisits(recordBlogVisit(slug));
                navigateToTab('blog', slug);
              }}
              onOpenFeatures={() => navigateToTab('features')}
              onBackToList={() => navigateToTab('blog')}
              onBackToWorkspace={() => navigateToTab('notes')}
            />
          )}

          {state.activeTab === 'admin' && (
            <AdminZoneView
              onOpenTab={(tab) => navigateToTab(tab)}
              role={effectiveRole}
              googleProfile={googleProfile}
              roleReady={roleReady}
              roleIsAdmin={roleIsAdmin}
              authLoading={authLoading}
              onSignInGoogle={handleGoogleSignIn}
              adminState={adminState}
              initialSection={adminInitialSection}
              onConsumeInitialSection={() => setAdminInitialSection(null)}
              onChangeUserPlan={handleAdminChangeUserPlan}
              onRevokeUserEntitlement={handleAdminRevokeUserEntitlement}
              onGrantLabubu={handleAdminGrantLabubu}
              onGrantBlindBox={handleAdminGrantBlindBox}
              onToggleUserLock={handleAdminToggleUserLock}
              onQuickGrantEmail={handleAdminQuickGrantEmail}
              onApproveOrder={handleAdminApproveOrder}
              onRejectOrder={handleAdminRejectOrder}
              onRevokeOrder={handleAdminRevokeOrder}
              onSaveAnalyticsConfig={handleAdminSaveAnalytics}
              onGenerateChangelogDraft={handleAdminGenerateDraft}
              onUpdateChangelog={handleAdminUpdateChangelog}
              onPublishChangelog={handleAdminPublishChangelog}
              onUnpublishChangelog={handleAdminUnpublishChangelog}
              onDeleteChangelog={handleAdminDeleteChangelog}
              onAddNotice={handleAdminAddNotice}
              onUpdateNotice={handleAdminUpdateNotice}
              onToggleNoticePin={handleAdminToggleNoticePin}
              onDeleteNotice={handleAdminDeleteNotice}
              onUpdateBrandingKit={handleAdminUpdateBrandingKit}
              onAddBrandingPost={handleAdminAddBrandingPost}
              onUpdateBrandingPost={handleAdminUpdateBrandingPost}
              onDeleteBrandingPost={handleAdminDeleteBrandingPost}
              onOpenNoticesSection={(noticeId) => handleOpenNotice(noticeId)}
              onOpenBrandingPage={() => navigateToTab('branding')}
              onOpenUserGuide={() => navigateToTab('user-guide')}
              onAddTechNote={handleAdminAddTechNote}
              onAddTechBlogPost={handleAdminAddTechBlogPost}
              onUpdateTechBlogPost={handleAdminUpdateTechBlogPost}
              onPublishTechBlogPost={handleAdminPublishTechBlogPost}
              onUnpublishTechBlogPost={handleAdminUnpublishTechBlogPost}
              onDeleteTechBlogPost={handleAdminDeleteTechBlogPost}
              onPreviewTechBlogPost={(slug) => navigateToTab('blog', slug)}
              onCreatePromoCode={handleAdminCreatePromoCode}
              onExtendPromoCode={handleAdminExtendPromoCode}
              onRevokePromoCode={handleAdminRevokePromoCode}
              onAdminTrailChange={setAdminTrailSegment}
              menuVisits={menuVisits}
              blogVisits={blogVisits}
              initialAdminSlug={routeSlug}
              onToggleFeatureFlag={handleAdminToggleFlag}
              onUpdateEconomy={handleAdminUpdateEconomy}
              onImportFullState={handleAdminImportFullState}
              onOpenPublicChangelog={() => navigateToTab('changelog')}
              onBackToWorkspace={() => navigateToTab('notes')}
              onToast={(msg) => showToast(msg)}
              apiOpsState={paidApiState}
              guideDownloads={guideDownloads}
              onRefreshGuideDownloads={handleRefreshGuideDownloads}
              onUpdateUserApiOverride={handleAdminUpdateUserApiOverride}
              onForceRevokeApiKey={handleAdminForceRevokeApiKey}
              directAdsState={directAdsState}
              onUpdateDirectAdsState={handleAdminUpdateDirectAdsState}
              onOpenPartnerReport={handleOpenPartnerReport}
              locale={locale}
            />
          )}
          {(state.activeTab === 'templates' ||
            state.activeTab === 'guides' ||
            state.activeTab === 'features' ||
            state.activeTab === 'extension') && (
            <PublicDiscoveryView
              section={state.activeTab as DiscoverySection}
              slug={routeSlug}
              locale={locale}
              canInstallPWA={canInstallPWA}
              isIOS={isIOS}
              onNavigateDiscovery={(nextSection, nextSlug) =>
                navigateToTab(nextSection, nextSlug ?? null)
              }
              onUseTemplate={handleUseTemplate}
              onOpenApp={() => navigateToTab('notes')}
              onOpenPricing={() => navigateToTab('pro')}
              onOpenExtensionWelcome={() => navigateToTab('extension-welcome')}
              onInstallPWA={install}
              onShowIOSModal={() => setIosModalOpen(true)}
              partnerAdSlot={
                <SponsorBanner
                  slotId="discovery_inline_card"
                  surface={adSurface}
                  viewportBucket={adViewportBucket}
                  adsState={directAdsState}
                  visibility={adVisibility}
                  onRecordEvent={handleRecordAdEvent}
                  onOpenUpgrade={() => navigateToTab('pro')}
                  locale={locale}
                />
              }
            />
          )}

          {state.activeTab === 'partner-report' && (
            <BrandAdReportView
              adsState={directAdsState}
              isAdmin={isAdmin}
              shareToken={routeSlug}
              selectedCampaignId={partnerReportCampaignId}
              onSelectCampaign={handleOpenPartnerReport}
              onBack={() => navigateToTab(isAdmin ? 'admin' : 'notes')}
              onToast={(msg) => showToast(msg)}
              locale={locale}
              demographicUsers={adminState.users}
            />
          )}

          {state.activeTab === 'extension-welcome' && (
            <ExtensionWelcomeView
              canInstallPWA={canInstallPWA}
              isIOS={isIOS}
              onUseTemplate={handleUseTemplate}
              onOpenWorkspace={() => navigateToTab('notes')}
              onOpenPricing={() => navigateToTab('pro')}
              onInstallPWA={install}
              onShowIOSModal={() => setIosModalOpen(true)}
              locale={locale}
            />
          )}

          {state.activeTab === 'auth' && (
            <AuthView
              locale={locale}
              googleProfile={googleProfile}
              effectiveRole={effectiveRole}
              authLoading={authLoading}
              authError={authError}
              isExtension={isExtension}
              onSignInGoogle={handleGoogleSignIn}
              onSignOutGoogle={handleGoogleSignOut}
              onOpenWorkspace={() => navigateToTab('notes')}
              onOpenAdmin={() => navigateToTab('admin')}
              onOpenPricing={() => navigateToTab('pro')}
              onToast={(msg) => showToast(msg)}
            />
          )}

          {state.activeTab === 'api' && (
            <DeveloperApiView
              locale={locale}
              googleProfile={googleProfile}
              planTier={accountEntitlement.planTier}
              role={effectiveRole}
              entitlement={resolvedDevApi.entitlement}
              usage={resolvedDevApi.usage}
              keys={resolvedDevApi.keys}
              webhooks={resolvedDevApi.webhooks}
              recentLogs={resolvedDevApi.recentLogs}
              apiSource={resolvedDevApi.source}
              onBack={() => navigateToTab('notes')}
              onOpenPricing={() => navigateToTab('pro')}
              onOpenAuth={() => navigateToTab('auth')}
              onCreateKey={handleCreateApiKey}
              onRotateKey={handleRotateApiKey}
              onRevokeKey={handleRevokeApiKey}
              onCreateWebhook={handleCreateApiWebhook}
              onDeleteWebhook={handleDeleteApiWebhook}
              onTestWebhook={handleTestApiWebhook}
              onActivateAddOn={handleActivateApiAddOn}
              onRefreshState={() => {
                void refreshPaidApiState();
              }}
            />
          )}
          </React.Suspense>
          </ChunkErrorBoundary>
        </main>

        {/* Compact Organic Discovery & Changelog Footer Strip (Zero CLS, always accessible) */}
        <footer className="px-3 py-2 bg-[#F8F9FA] border-t border-[#DADCE0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5F6368] print:hidden">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono-num font-bold text-[#202124]">
              PinNote · {APP_VERSION}
            </span>
            <button
              type="button"
              onClick={() => navigateToTab('templates')}
              className="font-semibold text-[#5F6368] hover:text-[#4285F4] cursor-pointer"
            >
              {LOCALE_COPY[locale].templatesNav}
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('guides')}
              className="font-semibold text-[#5F6368] hover:text-[#4285F4] cursor-pointer"
            >
              {LOCALE_COPY[locale].guidesNav}
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('features')}
              className="font-semibold text-[#5F6368] hover:text-[#4285F4] cursor-pointer"
            >
              {LOCALE_COPY[locale].featuresNav}
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('extension')}
              className="font-semibold text-[#5F6368] hover:text-[#4285F4] cursor-pointer"
            >
              {LOCALE_COPY[locale].extensionNav}
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('user-guide')}
              className="font-semibold text-[#137333] hover:underline cursor-pointer"
            >
              {pickLabel('Hướng dẫn sử dụng', 'User Guide')}
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('blog')}
              className="font-semibold text-[#137333] hover:underline cursor-pointer"
              title="Nhật ký kỹ thuật PinNote · The PinNote technical journal"
            >
              Tech Blog
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('api')}
              className="font-semibold text-[#4285F4] hover:underline cursor-pointer"
            >
              API
            </button>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigateToTab('changelog')}
              className="font-semibold text-[#4285F4] hover:underline cursor-pointer"
            >
              Changelog (<span className="inline-block min-w-[2ch] text-right tabular-nums">{publishedChangelogCount}</span>)
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('branding')}
              className="font-semibold text-[#5F6368] hover:text-[#202124] cursor-pointer"
            >
              Brand
            </button>
            <button
              type="button"
              onClick={() => handleOpenNotice(OFFICIAL_PRESS_RELEASE_ID)}
              className="font-semibold text-[#5F6368] hover:text-[#202124] cursor-pointer"
              aria-label="Press Releases"
            >
              Press
            </button>
          </div>
        </footer>

        {/* AdSense-Guided Direct Brand Sponsorship Slot — Zero CLS, Max 1 Slot/View, Strictly Unmounted for Pro/Lifetime/Review/Admin */}
        {!isDiscoveryTab && (!authResolved ? (
          // PRM-153 (CLS = 0): reserve the 62px sponsor slot until auth has
          // resolved, so a Pro/Admin user never sees a banner flash in/out.
          <div aria-hidden="true" className="h-[62px] shrink-0 w-full border-t border-[var(--ws-border)] bg-[var(--ws-canvas)] print:hidden" />
        ) : adVisibility.showAds && (
          <SponsorBanner
            slotId={isExtension ? 'extension_footer_compact' : 'footer_strip_320x50'}
            surface={adSurface}
            viewportBucket={adViewportBucket}
            adsState={directAdsState}
            visibility={adVisibility}
            onRecordEvent={handleRecordAdEvent}
            onOpenUpgrade={() => navigateToTab('pro')}
            locale={locale}
          />
        ))}

        {/* Sticky Bottom Navigation Bar — Locked min-h-[58px], always 5 tabs (PRM-153) */}
        <nav
          aria-label="Primary navigation"
          className="sticky bottom-0 z-30 min-h-[58px] shrink-0 grid grid-cols-5 bg-white border-t border-[#DADCE0] safe-pb safe-px print:hidden"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.id === 'game'
                ? isGameActive
                : item.id === 'notes'
                  ? state.activeTab === 'notes' && !isGameActive
                  : state.activeTab === item.id;
            const activeColor =
              item.id === 'admin'
                ? '#137333'
                : item.id === 'game'
                  ? '#34A853'
                  : '#4285F4';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'game') {
                    handleOpenWordBreak();
                  } else if (item.id === 'notes' && isGameActive) {
                    handleReturnToNote();
                  } else {
                    navigateToTab(item.id);
                  }
                }}
                aria-current={active ? 'page' : undefined}
                className="relative min-h-[56px] px-0.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  color: active ? activeColor : item.id === 'admin' ? '#137333' : '#5F6368',
                  backgroundColor: active
                    ? item.id === 'admin'
                      ? 'rgba(234, 67, 53, 0.06)'
                      : item.id === 'game'
                        ? 'rgba(52, 168, 83, 0.06)'
                        : 'rgba(66, 133, 244, 0.05)'
                    : '#FFFFFF',
                }}
              >
                {/* 3px Solid Active Top Indicator Bar flush against top border */}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-0 right-0 h-[3px]"
                    style={{ backgroundColor: activeColor }}
                  />
                )}

                <span className="relative inline-flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                  {item.badge && (
                    <span
                      className="absolute -top-1.5 -right-3 font-mono-num text-[10px] font-bold px-1 leading-[14px]"
                      style={{
                        backgroundColor: item.badgeBg ?? '#EA4335',
                        color: item.badgeText ?? '#FFFFFF',
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="text-[10px] font-semibold tabular-nums leading-none whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
      </>
      )}

      {/* Internal tier preview switcher (Ctrl+Shift+D — Admin strictly requires Google SSO) */}
      {sandboxOpen && (
        <SandboxRoleSwitcher
          role={effectiveRole}
          isVerifiedAdmin={isAdmin}
          onSelectRole={handleSelectSandboxRole}
          onOpenAdmin={() => navigateToTab('admin')}
          onOpenChangelog={() => navigateToTab('changelog')}
          onClose={() => setSandboxOpen(false)}
          locale={locale}
        />
      )}

      {/* Transient Dark Toast (bottom-20, #202124, sharp 0px) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 max-w-[360px] w-[calc(100%-24px)] bg-[#202124] text-white border border-[#202124] px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 print:hidden"
        >
          <span className="flex-1 text-center">{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
              className="px-2 py-1 bg-[#FBBC05] text-[#202124] text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Undo</span>
            </button>
          )}
        </div>
      )}

      {/* Sharp 0px Modal: Create Custom Folder */}
      {newFolderModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create new folder"
          className="fixed inset-0 z-50 frosted-paywall flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleCreateFolder}
            className="w-full max-w-[360px] bg-white border border-[#202124] divide-y divide-[#DADCE0]"
          >
            <div className="p-4">
              <h2 className="text-sm font-bold text-[#202124]">{pickLabel('Thư mục mới', 'New Folder')}</h2>
              <p className="mt-1 text-xs text-[#5F6368]">
                Creates a dedicated 3-note workspace saved locally on this device.
              </p>
            </div>
            <div className="p-4">
              <label htmlFor="new-folder-name" className="block text-[11px] font-semibold text-[#5F6368] mb-1.5">
                Folder Name
              </label>
              <input
                id="new-folder-name"
                type="text"
                autoFocus
                maxLength={24}
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="e.g. Personal, Sprint 12, Ideas"
                className="w-full min-h-[40px] px-3 text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
              />
            </div>
            <div className="p-3 bg-[#F8F9FA] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewFolderModalOpen(false)}
                className="min-h-[38px] px-3.5 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newFolderName.trim()}
                className="min-h-[38px] px-4 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-xs font-semibold disabled:opacity-45 cursor-pointer"
              >
                Create Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Sharp 0px Modal: iOS / iPadOS Safari PWA Install Guide */}
      {iosModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install PinNote on iPhone or iPad"
          className="fixed inset-0 z-50 frosted-paywall flex items-center justify-center p-4 print:hidden"
        >
          <div className="w-full max-w-[380px] bg-white border border-[#202124] divide-y divide-[#DADCE0]">
            <div className="p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="m-0 text-sm font-bold text-[#202124]">
                  Install PinNote on iPhone &amp; iPad
                </h2>
                <span className="px-1.5 py-0.5 bg-[#4285F4] text-white font-mono-num text-[10px] font-bold">
                  SAFARI PWA
                </span>
              </div>
              <p className="m-0 text-xs text-[#5F6368] leading-relaxed">
                1. Open PinNote in <strong className="text-[#202124]">Safari</strong> on iOS or iPadOS.
                <br />
                2. Tap the <strong className="text-[#202124]">Share</strong> icon (bottom bar on iPhone, top-right on iPad).
                <br />
                3. Tap <strong className="text-[#202124]">{pickLabel('Thêm vào Màn hình chính', 'Add to Home Screen')}</strong> → <strong className="text-[#202124]">Add</strong> for full-screen offline notes with zero browser chrome.
              </p>
            </div>
            <div className="p-3 bg-[#F8F9FA] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setIosModalOpen(false);
                  navigateToTab('guides', 'install-pinnote-pwa-iphone-ipad');
                }}
                className="min-h-[38px] px-3 bg-white text-[#4285F4] border border-[#DADCE0] hover:border-[#4285F4] text-xs font-semibold cursor-pointer"
              >
                Full iOS / iPad Guide
              </button>
              <button
                type="button"
                onClick={() => setIosModalOpen(false)}
                className="min-h-[38px] px-4 bg-[#202124] text-white border border-[#202124] text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Sharp 0px Modal: PWA ↔ Chrome Extension Sync Center & Quick-Capture Clipper */}
      {syncModalOpen && (
        <ChunkErrorBoundary locale={locale}>
        <React.Suspense fallback={null}>
        <SyncStatusModal
          locale={locale}
          syncStatus={syncStatus}
          lastSyncedAt={lastSyncedAt}
          lastSyncTrigger={lastSyncTrigger}
          pendingChangesCount={pendingChangesCount}
          conflicts={syncConflicts}
          manualQuota={manualSyncQuota}
          googleProfile={googleProfile}
          entitlement={accountEntitlement}
          isOnline={isOnline}
          isExtension={isExtension}
          folders={state.folders}
          activeFolderId={activeFolder.id}
          authLoading={authLoading}
          onManualSync={() => void handleManualSync()}
          onRetryAutoSync={handleRetryAutoSync}
          onQuickCapture={applyIncomingClip}
          onResolveConflict={handleResolveSyncConflict}
          onSignInGoogle={handleGoogleSignIn}
          onClose={() => setSyncModalOpen(false)}
        />
        </React.Suspense>
        </ChunkErrorBoundary>
      )}

      {/* Sharp 0px Modal: A4 Markdown Print & Export PDF (with Google Sub ID + Barcode footer watermark for non-Lifetime) */}
      {printNoteTarget && (
        <ChunkErrorBoundary locale={locale}>
        <React.Suspense fallback={null}>
        <NotePrintModal
          locale={locale}
          note={printNoteTarget.note}
          folderName={printNoteTarget.folderName}
          userRole={effectiveRole}
          verifiedGoogleSub={googleProfile?.sub ?? null}
          accountSeed={
            googleProfile?.email ||
            (isAdmin
              ? adminActorEmail
              : state.license.email || state.license.key || 'pinnote-local-device')
          }
          onUpgradeLifetime={() => navigateToTab('pro')}
          onClose={() => setPrintNoteTarget(null)}
        />
        </React.Suspense>
        </ChunkErrorBoundary>
      )}
    </div>
  );
}
