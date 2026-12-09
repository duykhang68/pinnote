import type { PlanTier, UserRole } from '../types/admin';
import type {
  AdminUserApiOverride,
  ApiAddOnPack,
  ApiAddOnPackId,
  ApiScope,
  EffectiveApiEntitlement,
  TierApiPolicy,
} from '../types/api';

export const ALL_API_SCOPES: Array<{
  id: ApiScope;
  label: string;
  description: string;
}> = [
  {
    id: 'notes:read',
    label: 'notes:read',
    description: 'Read folders, notes, pinned items, and tags for personal websites or scripts.',
  },
  {
    id: 'notes:sync',
    label: 'notes:sync',
    description: 'Run incremental cursor sync (GET/POST /api/v1/notes/sync?since=...) across devices.',
  },
  {
    id: 'notes:write',
    label: 'notes:write',
    description: 'Push note edits, quick-captures, pins, and tags from personal devices or CLI tools.',
  },
  {
    id: 'export:read',
    label: 'export:read',
    description: 'Pull clean JSON, Markdown, or RSS-ready feeds for static blogs (Astro, Next.js, Hugo).',
  },
  {
    id: 'webhooks:manage',
    label: 'webhooks:manage',
    description: 'Trigger and manage signed HTTPS webhooks on note pin/update/sync events.',
  },
];

/**
 * Autonomous Tier-to-API Entitlement Matrix
 * Preserves all existing PinNote pricing tiers completely unchanged while mapping
 * clear, least-privilege Paid API capabilities to each existing plan.
 */
export const TIER_API_POLICY: Record<PlanTier, TierApiPolicy> = {
  Free: {
    planTier: 'Free',
    apiLabel: 'Docs & Playground Only (Add-On Eligible)',
    apiEnabled: false,
    maxActiveKeys: 0,
    rateLimitPerMinute: 0,
    monthlyRequestQuota: 0,
    maxPayloadKb: 0,
    minSyncIntervalSec: 0,
    maxWebhooks: 0,
    allowedScopes: [],
    exportFormats: [],
    summary:
      'Free Forever includes unlimited local notes & iPhone Duo. Upgrade to Pro/Lifetime or add the $9/yr Personal Site Feed Pass to issue live API keys.',
  },
  'Pro Monthly': {
    planTier: 'Pro Monthly',
    apiLabel: 'Developer Starter API',
    apiEnabled: true,
    maxActiveKeys: 2,
    rateLimitPerMinute: 30,
    monthlyRequestQuota: 10_000,
    maxPayloadKb: 128,
    minSyncIntervalSec: 60,
    maxWebhooks: 1,
    allowedScopes: ['notes:read', 'notes:sync', 'export:read'],
    exportFormats: ['json', 'markdown'],
    summary:
      'Included with Pro Monthly ($5/mo) & Student ($18/yr): Read & incremental pull-sync API for personal websites, static blogs, and device dashboards.',
  },
  'Pro Yearly': {
    planTier: 'Pro Yearly',
    apiLabel: 'Pro Bi-Directional Sync API',
    apiEnabled: true,
    maxActiveKeys: 5,
    rateLimitPerMinute: 60,
    monthlyRequestQuota: 50_000,
    maxPayloadKb: 512,
    minSyncIntervalSec: 15,
    maxWebhooks: 3,
    allowedScopes: ['notes:read', 'notes:write', 'notes:sync', 'export:read', 'webhooks:manage'],
    exportFormats: ['json', 'markdown', 'rss'],
    summary:
      'Included with Pro Yearly ($4/mo) & 3-Devices Pack ($60/yr): Full bi-directional Note Sync API, write/quick-capture endpoints, RSS/Markdown feeds, and 3 HTTPS webhooks.',
  },
  Lifetime: {
    planTier: 'Lifetime',
    apiLabel: 'Founder Personal API',
    apiEnabled: true,
    maxActiveKeys: 10,
    rateLimitPerMinute: 120,
    monthlyRequestQuota: 150_000,
    maxPayloadKb: 1024,
    minSyncIntervalSec: 5,
    maxWebhooks: 10,
    allowedScopes: ['notes:read', 'notes:write', 'notes:sync', 'export:read', 'webhooks:manage'],
    exportFormats: ['json', 'markdown', 'rss'],
    summary:
      'Included with Lifetime License ($99 once): High-throughput personal sync API (120 req/min, 150K/mo), 10 scoped keys, 10 signed webhooks, and static-blog feeds.',
  },
};

/**
 * Autonomous Add-On API Monetization Catalog
 * Additive monetization layer tailored to a personal note & quick-capture ecosystem
 * without modifying the core PinNote tier structure.
 */
export const API_ADDON_PACKS: ApiAddOnPack[] = [
  {
    id: 'personal-site-feed-pass',
    name: 'Personal Site Feed Pass',
    priceLabel: '$9/yr',
    billingCycle: 'yearly',
    amountUsd: 9,
    tagline: 'Publish pinned notes straight to Astro, Next.js, Hugo, or your digital garden',
    targetUseCase: 'Free-tier creators wanting a read-only personal site API without full Pro',
    grantsCredits: 25_000,
    extraKeys: 1,
    extraWebhooks: 1,
    unlocksReadApiForFree: true,
    extraScopes: ['notes:read', 'export:read'],
  },
  {
    id: 'credits-100k',
    name: '100K API Credit Top-Up',
    priceLabel: '$5 once',
    billingCycle: 'one-time',
    amountUsd: 5,
    tagline: 'Non-expiring rollover request pack for traffic spikes or heavy device sync',
    targetUseCase: 'Pay-as-you-go headroom above monthly plan quota',
    grantsCredits: 100_000,
    extraKeys: 0,
    extraWebhooks: 0,
    unlocksReadApiForFree: false,
    extraScopes: [],
  },
  {
    id: 'credits-500k',
    name: '500K Builder Credit Pack',
    priceLabel: '$19 once',
    billingCycle: 'one-time',
    amountUsd: 19,
    tagline: '500,000 rollover requests + 5 extra scoped keys for multi-device scripts',
    targetUseCase: 'Power users running personal automations, CLI sync, and multiple sites',
    grantsCredits: 500_000,
    extraKeys: 5,
    extraWebhooks: 2,
    unlocksReadApiForFree: false,
    extraScopes: [],
  },
  {
    id: 'webhook-relay-pack',
    name: 'Webhook & Automation Relay',
    priceLabel: '$4/mo',
    billingCycle: 'monthly',
    amountUsd: 4,
    tagline: '+10 HMAC-signed webhooks for Vercel/Cloudflare rebuilds, Raycast & iOS Shortcuts',
    targetUseCase: 'Instant static-site rebuilds when a note is pinned or updated',
    grantsCredits: 25_000,
    extraKeys: 2,
    extraWebhooks: 10,
    unlocksReadApiForFree: false,
    extraScopes: ['webhooks:manage'],
  },
];

export function resolveEffectiveApiEntitlement(
  planTier: PlanTier,
  role: UserRole,
  override?: AdminUserApiOverride | null
): EffectiveApiEntitlement {
  const base = TIER_API_POLICY[planTier] ?? TIER_API_POLICY.Free;
  const isAdmin = role === 'admin';
  const activeAddOns: ApiAddOnPackId[] = override?.activeAddOns ?? [];
  const apiSuspended = !isAdmin && Boolean(override?.apiSuspended);

  let apiEnabled = isAdmin || base.apiEnabled;
  let maxActiveKeys = isAdmin ? 25 : base.maxActiveKeys;
  let rateLimitPerMinute = isAdmin ? 300 : base.rateLimitPerMinute;
  let monthlyRequestQuota = isAdmin ? 1_000_000 : base.monthlyRequestQuota;
  let maxPayloadKb = isAdmin ? 2048 : base.maxPayloadKb;
  let minSyncIntervalSec = isAdmin ? 1 : base.minSyncIntervalSec;
  let maxWebhooks = isAdmin ? 25 : base.maxWebhooks;
  const scopeSet = new Set<ApiScope>(
    isAdmin
      ? ['notes:read', 'notes:write', 'notes:sync', 'export:read', 'webhooks:manage']
      : base.allowedScopes
  );
  const formatSet = new Set<'json' | 'markdown' | 'rss'>(
    isAdmin ? ['json', 'markdown', 'rss'] : base.exportFormats
  );

  let addOnCredits = 0;

  for (const packId of activeAddOns) {
    const pack = API_ADDON_PACKS.find((p) => p.id === packId);
    if (!pack) continue;
    if (pack.billingCycle !== 'one-time') {
      addOnCredits += pack.grantsCredits;
    }
    maxActiveKeys += pack.extraKeys;
    maxWebhooks += pack.extraWebhooks;
    for (const s of pack.extraScopes) {
      scopeSet.add(s);
    }
    if (pack.unlocksReadApiForFree) {
      apiEnabled = true;
      rateLimitPerMinute = Math.max(rateLimitPerMinute, 30);
      maxPayloadKb = Math.max(maxPayloadKb, 128);
      minSyncIntervalSec = minSyncIntervalSec === 0 ? 60 : Math.min(minSyncIntervalSec, 60);
      formatSet.add('json');
      formatSet.add('markdown');
    }
  }

  const bonusCredits = Math.max(0, (override?.bonusCredits ?? 0) + addOnCredits);

  if (typeof override?.customMonthlyQuota === 'number' && override.customMonthlyQuota >= 0) {
    monthlyRequestQuota = override.customMonthlyQuota;
    if (monthlyRequestQuota > 0 && !apiEnabled) {
      apiEnabled = true;
      maxActiveKeys = Math.max(maxActiveKeys, 2);
      rateLimitPerMinute = Math.max(rateLimitPerMinute, 30);
      maxPayloadKb = Math.max(maxPayloadKb, 128);
      scopeSet.add('notes:read');
      scopeSet.add('notes:sync');
      scopeSet.add('export:read');
      formatSet.add('json');
      formatSet.add('markdown');
    }
  }

  if (
    typeof override?.customRateLimitPerMinute === 'number' &&
    override.customRateLimitPerMinute > 0
  ) {
    rateLimitPerMinute = override.customRateLimitPerMinute;
  }

  if (apiSuspended) {
    apiEnabled = false;
  }

  const apiLabel = isAdmin
    ? 'Admin Unlimited API'
    : apiSuspended
      ? 'Suspended by Admin'
      : activeAddOns.includes('personal-site-feed-pass') && planTier === 'Free'
        ? 'Personal Site Feed Pass'
        : base.apiLabel;

  return {
    apiEnabled,
    apiSuspended,
    apiLabel,
    planTier,
    role,
    maxActiveKeys,
    rateLimitPerMinute,
    monthlyRequestQuota,
    bonusCredits,
    totalAvailableQuota: monthlyRequestQuota + bonusCredits,
    maxPayloadKb,
    minSyncIntervalSec,
    maxWebhooks,
    allowedScopes: Array.from(scopeSet),
    exportFormats: Array.from(formatSet),
    activeAddOns,
    overrideNote: override?.note,
  };
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Strict SSRF-safe HTTPS webhook URL validator shared by client & server.
 * Blocks non-HTTPS schemes, localhost, loopback, link-local metadata, and private RFC1918 / IPv6 ranges.
 */
export function validateSafeWebhookUrl(rawUrl: string): { ok: true; href: string } | { ok: false; reason: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, reason: 'Webhook URL is required.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Enter a valid URL (e.g. https://api.mysite.dev/hooks/pinnote).' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Webhook URLs must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Webhook URLs must not contain embedded credentials.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return { ok: false, reason: 'Loopback and internal hostnames are blocked for webhook security.' };
  }

  // Block private IPv4 ranges (127.0.0.0/8, 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 169.254.0.0/16)
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return { ok: false, reason: 'Private, loopback, and link-local IP addresses are not permitted.' };
    }
  }

  // Block private IPv6 literals (fc00::/7, fe80::/10)
  const cleanV6 = host.replace(/^\[|\]$/g, '');
  if (
    cleanV6.includes(':') &&
    (cleanV6.startsWith('fc') ||
      cleanV6.startsWith('fd') ||
      cleanV6.startsWith('fe8') ||
      cleanV6.startsWith('fe9') ||
      cleanV6.startsWith('fea') ||
      cleanV6.startsWith('feb') ||
      cleanV6 === '::1' ||
      cleanV6 === '::')
  ) {
    return { ok: false, reason: 'Private and loopback IPv6 webhook destinations are blocked.' };
  }

  return { ok: true, href: parsed.href };
}

export function validateOriginList(raw: string): string[] {
  return raw
    .split(/[,\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .reduce<string[]>((acc, candidate) => {
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol === 'https:' || parsed.hostname === 'localhost') {
          const origin = parsed.origin;
          if (!acc.includes(origin) && acc.length < 5) {
            acc.push(origin);
          }
        }
      } catch {
        // Skip invalid origin entries
      }
      return acc;
    }, []);
}
