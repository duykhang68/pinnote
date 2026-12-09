import type { PlanTier, UserRole } from './admin';

export type ApiScope =
  | 'notes:read'
  | 'notes:write'
  | 'notes:sync'
  | 'export:read'
  | 'webhooks:manage';

export type ApiAddOnPackId =
  | 'personal-site-feed-pass'
  | 'credits-100k'
  | 'credits-500k'
  | 'webhook-relay-pack';

export type ApiKeyStatus = 'active' | 'revoked' | 'expired';

export interface TierApiPolicy {
  planTier: PlanTier;
  apiLabel: string;
  apiEnabled: boolean;
  maxActiveKeys: number;
  rateLimitPerMinute: number;
  monthlyRequestQuota: number;
  maxPayloadKb: number;
  minSyncIntervalSec: number;
  maxWebhooks: number;
  allowedScopes: ApiScope[];
  exportFormats: Array<'json' | 'markdown' | 'rss'>;
  summary: string;
}

export interface ApiAddOnPack {
  id: ApiAddOnPackId;
  name: string;
  priceLabel: string;
  billingCycle: 'one-time' | 'yearly' | 'monthly';
  amountUsd: number;
  tagline: string;
  targetUseCase: string;
  grantsCredits: number;
  extraKeys: number;
  extraWebhooks: number;
  unlocksReadApiForFree: boolean;
  extraScopes: ApiScope[];
}

export interface ApiKeyRecord {
  id: string;
  googleSub: string;
  userEmail: string;
  label: string;
  /** Masked display prefix only, e.g. pn_live_7f3a...9c12 */
  keyPrefix: string;
  /** SHA-256 hex digest — plaintext key is NEVER stored after issuance */
  keyHash: string;
  scopes: ApiScope[];
  allowedOrigins: string[];
  status: ApiKeyStatus;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt?: string | null;
  requestCount: number;
}

export interface ApiWebhookRecord {
  id: string;
  googleSub: string;
  url: string;
  events: Array<'note.updated' | 'note.pinned' | 'sync.completed'>;
  secretPreview: string;
  active: boolean;
  createdAt: string;
  lastTriggeredAt: string | null;
  lastStatusCode: number | null;
}

export interface AdminUserApiOverride {
  googleSub: string;
  userEmail: string;
  apiSuspended: boolean;
  customMonthlyQuota?: number | null;
  customRateLimitPerMinute?: number | null;
  bonusCredits: number;
  activeAddOns: ApiAddOnPackId[];
  updatedAt: string;
  updatedBy: string;
  note?: string;
}

export interface ApiRequestLogEntry {
  id: string;
  timestamp: string;
  googleSub: string;
  userEmail: string;
  keyPrefix: string;
  method: string;
  endpoint: string;
  statusCode: number;
  payloadBytes: number;
  latencyMs: number;
  surface: 'personal-site' | 'device' | 'playground' | 'pwa' | 'extension';
}

export interface EffectiveApiEntitlement {
  apiEnabled: boolean;
  apiSuspended: boolean;
  apiLabel: string;
  planTier: PlanTier;
  role: UserRole;
  maxActiveKeys: number;
  rateLimitPerMinute: number;
  monthlyRequestQuota: number;
  bonusCredits: number;
  totalAvailableQuota: number;
  maxPayloadKb: number;
  minSyncIntervalSec: number;
  maxWebhooks: number;
  allowedScopes: ApiScope[];
  exportFormats: Array<'json' | 'markdown' | 'rss'>;
  activeAddOns: ApiAddOnPackId[];
  overrideNote?: string;
}

export interface ApiUsageSummary {
  googleSub: string;
  monthKey: string;
  requestsThisMonth: number;
  syncOpsThisMonth: number;
  payloadBytesThisMonth: number;
  requestsLastMinute: number;
  activeKeyCount: number;
  webhookCount: number;
}

export interface ApiNoteItem {
  id: string;
  folderId: string;
  folderName: string;
  slotIndex: 0 | 1 | 2;
  title: string;
  content: string;
  pinned: boolean;
  tags: string[];
  updatedAt: number;
  deletedAt: number | null;
  sourceSurface: 'pwa' | 'extension' | 'api';
}

export interface PaidApiStateSnapshot {
  keys: ApiKeyRecord[];
  webhooks: ApiWebhookRecord[];
  overrides: Record<string, AdminUserApiOverride>;
  usageBySub: Record<string, ApiUsageSummary>;
  logs: ApiRequestLogEntry[];
}
