export type UserRole = 'guest' | 'free' | 'pro' | 'lifetime' | 'admin';

export type PlanTier = 'Free' | 'Pro Monthly' | 'Pro Yearly' | 'Lifetime';

export type AdminSubTab =
  | 'users'
  | 'payments'
  | 'analytics'
  | 'changelog'
  | 'notices'
  | 'tech-notes'
  | 'ops'
  | 'api-ops';

export type NoticeCategory = 'press' | 'notice' | 'urgent';
export type NoticeStatus = 'published' | 'draft' | 'scheduled';

export interface NoticeEntry {
  id: string;
  category: NoticeCategory;
  headline: string;
  subtitle?: string;
  body: string;
  publishDate: string; // YYYY-MM-DD
  scheduledFor?: string; // Optional YYYY-MM-DDTHH:mm
  status?: NoticeStatus;
  pinnedToHeader: boolean;
  author: string;
  markdownEnabled?: boolean;
}

export interface BrandingKitPost {
  id: string;
  slug: string;
  category: 'Brand Story' | 'Visual Guidelines' | 'Typography & Color' | 'Press Asset';
  title: string;
  summary: string;
  bodyMarkdown: string;
  updatedAt: string; // YYYY-MM-DD
  status: 'published' | 'draft';
  featured?: boolean;
}

export interface BrandingKitContent {
  brandName: string;
  monogram: string;
  versionBadge: string;
  heroTitle: string;
  heroDescription: string;
  tagline: string;
  telexHeading: string;
  telexRationale: string;
  v1Summary: string;
  v2Summary: string;
  exportHeadline: string;
  exportDescription: string;
  updatedAt: string;
  posts: BrandingKitPost[];
}

export type ActivationLifecycleStatus = 'active' | 'pending' | 'expired' | 'rejected' | 'revoked';

export interface AdminUserRecord {
  id: string;
  googleSub: string;
  name: string;
  email: string;
  picture?: string;
  role: UserRole;
  planTier: PlanTier;
  entitlementStatus?: ActivationLifecycleStatus;
  retentionHours: number;
  /** Optional self-declared demographics (never from Google profile claims). */
  ageGroup?: string;
  gender?: string;
  location?: string;
  labubuCount: number;
  blindBoxTickets: number;
  status: 'Active' | 'Locked';
  joinedAt: string; // YYYY-MM-DD
  lastActiveAt?: string; // ISO or YYYY-MM-DD HH:mm
  syncedSurfaces?: Array<'PWA' | 'Extension'>;
  lastAdminNote?: string;
}

export type OrderStatus = 'Pending' | 'Approved' | 'Rejected' | 'Revoked';

export interface PaymentOrder {
  id: string;
  orderCode: string;
  googleSub?: string;
  userEmail: string;
  userName: string;
  planTier: Exclude<PlanTier, 'Free'>;
  pricingPlanId?: string;
  amountUsd: number;
  proofNote: string;
  status: OrderStatus;
  createdAt: string; // ISO string
  processedAt?: string;
  reviewedBy?: string;
  adminNote?: string;
  receiptNumber?: string;
  perkGranted?: string;
  originSurface?: 'PWA' | 'Extension';
}

export interface ChangelogEntry {
  id: string;
  version: string;
  releaseDate: string; // YYYY-MM-DD
  title: string;
  changes: string[];
  /** Tiêu đề song ngữ tùy chọn (VI trước) cho mục public tự sinh/đã duyệt. · Optional bilingual title (VI first). */
  titleVi?: string;
  titleEn?: string;
  changesVi?: string[];
  changesEn?: string[];
  /** Nguồn: 'admin' = soạn/duyệt tay trong Admin Zone · 'auto' = tự sinh từ deploy. · Source. */
  source?: 'admin' | 'auto';
  /** SHA phiên deploy nguồn (khớp với PUBLIC_CHANGELOG_ENTRIES). · Source deploy SHA. */
  sourceSha?: string;
  status: 'draft' | 'published';
  createdAt: string;
  publishedAt?: string;
}

export type DeployEnvironment = 'Production' | 'Staging' | 'Chrome Web Store';
export type RollbackRisk = 'Safe to Revert' | 'Requires Storage Migration';

export interface TechBlogPostEntry {
  id: string;
  slug: string;
  /** Vietnamese-first title (source baseline). */
  titleVi: string;
  /** English translation pass. */
  titleEn: string;
  excerptVi: string;
  excerptEn: string;
  /** Article body authored in Vietnamese first (Markdown). Empty for seed
   * posts whose body loads lazily via bodyFileVi/bodyFileEn (blog tier-2). */
  bodyVi: string;
  /** Optional English translation of the body; empty = translation pending
   * (or not yet lazy-loaded from bodyFileEn). */
  bodyEn: string;
  /** Seed body file names under src/content/ (lazy tier-2 loading). */
  bodyFileVi?: string;
  bodyFileEn?: string;
  tags: string[];
  /** Optional explicit cover/OG image URL or path; falls back to the generated OG manifest. */
  coverImage?: string;
  status: 'draft' | 'published' | 'scheduled';
  featured: boolean;
  publishDate: string; // YYYY-MM-DD
  scheduledFor?: string; // ISO datetime when status === 'scheduled'
  author: string;
  createdAt: string;
  updatedAt: string;
}

export interface TechNoteEntry {
  id: string;
  versionTag: string;
  deployDate: string; // YYYY-MM-DD HH:mm
  environment: DeployEnvironment;
  commitSha: string; // 40-char SHA
  summary: string;
  rollbackRisk: RollbackRisk;
  author: string;
}

export interface FeatureFlags {
  wordscapesMiniGame: boolean;
  labubuPetCuddle: boolean;
  lifetimeBlindBoxGoldenWindows: boolean;
  publicRegistration: boolean;
  maintenanceMode: boolean;
}

export interface GoldenWindowSlot {
  id: string;
  label: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
}

export interface GameEconomyConfig {
  minutesPerLabubu: number;
  goldenWindows: GoldenWindowSlot[];
}

export interface AnalyticsConfig {
  ga4MeasurementId: string;
  /** Legacy `google-site-verification` meta token (still injected if saved earlier). */
  gscVerificationToken: string;
  /** Service Account email the server checks against its own SA key (never the key itself). */
  gscServiceAccountEmail: string;
  gscPropertyUrl: string;
  lastSavedAt: string | null;
}

export interface SearchQueryMetric {
  query: string;
  impressions: number;
  clicks: number;
  ctr: number;
  position: number;
  telexSafe: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  action: string;
  category:
    | 'RBAC'
    | 'PAYMENT'
    | 'CHANGELOG'
    | 'NOTICE'
    | 'BRANDING'
    | 'GUIDE'
    | 'TECH' | 'TECH_BLOG'
    | 'OPS'
    | 'ANALYTICS'
    | 'ADS';
  details: string;
}

export interface PromoCodeEntry {
  id: string;
  code: string;
  /** Locked to the daily limit plan (business rule). */
  planId: 'daily-limit';
  discountType: 'percent' | 'fixed';
  discountValue: number;
  /** Target user segment key from PROMO_TARGET_OPTIONS ('all' = any signed-in user). */
  targetUserType: string;
  perUserLimit: number;
  globalCap: number | null;
  startsAt: string; // ISO instant
  expiresAt: string; // ISO instant
  note?: string;
  status: 'active' | 'revoked';
  createdAt: string;
  updatedAt: string;
}

export interface PromoRedemptionEntry {
  id: string;
  promoId: string;
  code: string;
  sub: string;
  userEmail: string;
  planId: 'daily-limit';
  discountLabel: string;
  coversFully: boolean;
  accessUntil: string;
  redeemedAt: string;
}

export interface AdminStoreState {
  version: number;
  users: AdminUserRecord[];
  orders: PaymentOrder[];
  changelogs: ChangelogEntry[];
  notices: NoticeEntry[];
  brandingKit: BrandingKitContent;
  techNotes: TechNoteEntry[];
  techBlogPosts: TechBlogPostEntry[];
  promoCodes: PromoCodeEntry[];
  promoRedemptions: PromoRedemptionEntry[];
  featureFlags: FeatureFlags;
  gameEconomy: GameEconomyConfig;
  analyticsConfig: AnalyticsConfig;
  searchQueries: SearchQueryMetric[];
  pwaInstallCount: number;
  pageviews24h: number;
  activeUsersNow: number;
  auditLog: AuditLogEntry[];
}
