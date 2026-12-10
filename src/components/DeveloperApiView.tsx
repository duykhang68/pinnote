import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Code2,
  Copy,
  KeyRound,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  Terminal,
  Trash2,
  Webhook,
  Zap,
} from 'lucide-react';
import type { PlanTier, UserRole } from '../types/admin';
import type {
  ApiAddOnPackId,
  ApiKeyRecord,
  ApiRequestLogEntry,
  ApiScope,
  ApiUsageSummary,
  ApiWebhookRecord,
  EffectiveApiEntitlement,
} from '../types/api';
import type { GoogleUserProfile } from '../lib/googleAuth';
import {
  ALL_API_SCOPES,
  API_ADDON_PACKS,
  TIER_API_POLICY,
} from '../lib/apiTierPolicy';
import {
  executeLiveApiPlaygroundRequest,
  type PlaygroundResponse,
} from '../lib/paidApiClient';

type DevSubTab = 'overview' | 'keys' | 'playground' | 'webhooks' | 'docs';

import { SmartTrafficDashboard } from './SmartTrafficDashboard';
import type { SupportedLocale } from '../data/seoContent';

interface DeveloperApiViewProps {
  locale?: SupportedLocale;
  googleProfile: GoogleUserProfile | null;
  planTier: PlanTier;
  role: UserRole;
  entitlement: EffectiveApiEntitlement;
  usage: ApiUsageSummary;
  keys: ApiKeyRecord[];
  webhooks: ApiWebhookRecord[];
  recentLogs: ApiRequestLogEntry[];
  apiSource: 'server' | 'local';
  onBack: () => void;
  onOpenPricing: () => void;
  onOpenAuth: () => void;
  onCreateKey: (params: {
    label: string;
    scopes: ApiScope[];
    expiresInDays: number;
    allowedOriginsRaw: string;
  }) => Promise<{ ok: true; plaintextKey: string } | { ok: false; error: string }>;
  onRotateKey: (
    keyId: string
  ) => Promise<{ ok: true; plaintextKey: string } | { ok: false; error: string }>;
  onRevokeKey: (keyId: string) => Promise<{ ok: boolean; error?: string }>;
  onCreateWebhook: (params: {
    url: string;
    events: Array<'note.updated' | 'note.pinned' | 'sync.completed'>;
  }) => Promise<{ ok: true; signingSecret: string } | { ok: false; error: string }>;
  onDeleteWebhook: (webhookId: string) => Promise<{ ok: boolean; error?: string }>;
  onTestWebhook: (
    webhookId: string
  ) => Promise<
    | { ok: true; signatureHeader: string; payload: Record<string, unknown> }
    | { ok: false; error: string }
  >;
  onActivateAddOn: (packId: ApiAddOnPackId) => Promise<{ ok: boolean; error?: string }>;
  onRefreshState: () => void;
}

const DEFAULT_SYNC_BODY = JSON.stringify(
  {
    items: [
      {
        id: 'api-clip-01',
        folderId: 'quick',
        folderName: 'Quick',
        slotIndex: 2,
        title: 'CLI Sync Note',
        content: '# Synced from Personal Device\n- Pushed via POST /api/v1/notes/sync',
        pinned: true,
        tags: ['device', 'public'],
        updatedAt: Date.now(),
      },
    ],
  },
  null,
  2
);

const PLAYGROUND_PRESETS: Array<{
  label: string;
  method: 'GET' | 'POST';
  path: string;
  body?: string;
}> = [
  { label: 'Health', method: 'GET', path: '/api/v1/health' },
  { label: 'All Notes', method: 'GET', path: '/api/v1/notes?limit=20' },
  { label: 'Pinned Only', method: 'GET', path: '/api/v1/notes?pinned=true' },
  { label: 'Pull Sync', method: 'GET', path: '/api/v1/notes/sync?since=0' },
  { label: 'Push Sync', method: 'POST', path: '/api/v1/notes/sync', body: DEFAULT_SYNC_BODY },
  { label: 'Export JSON', method: 'GET', path: '/api/v1/export?format=json' },
  { label: 'Export MD', method: 'GET', path: '/api/v1/export?format=markdown' },
  { label: 'Export RSS', method: 'GET', path: '/api/v1/export?format=rss' },
];

export const DeveloperApiView: React.FC<DeveloperApiViewProps> = ({
  locale = 'vi',
  googleProfile,
  planTier,
  entitlement,
  usage,
  keys,
  webhooks,
  recentLogs,
  apiSource,
  onBack,
  onOpenPricing,
  onOpenAuth,
  onCreateKey,
  onRotateKey,
  onRevokeKey,
  onCreateWebhook,
  onDeleteWebhook,
  onTestWebhook,
  onActivateAddOn,
  onRefreshState,
}) => {
  const [subTab, setSubTab] = useState<DevSubTab>('overview');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Key generation state
  const [keyLabel, setKeyLabel] = useState('Personal Website Feed');
  const [selectedScopes, setSelectedScopes] = useState<ApiScope[]>(['notes:read', 'export:read']);
  const [expiresInDays, setExpiresInDays] = useState<number>(365);
  const [allowedOriginsRaw, setAllowedOriginsRaw] = useState('');
  const [creatingKey, setCreatingKey] = useState(false);
  const [oneTimeSecretKey, setOneTimeSecretKey] = useState<string | null>(null);

  // Playground state
  const [pgMethod, setPgMethod] = useState<'GET' | 'POST'>('GET');
  const [pgPath, setPgPath] = useState('/api/v1/notes?limit=20');
  const [pgApiKey, setPgApiKey] = useState('');
  const [pgBody, setPgBody] = useState(DEFAULT_SYNC_BODY);
  const [pgLoading, setPgLoading] = useState(false);
  const [pgResponse, setPgResponse] = useState<PlaygroundResponse | null>(null);

  // Webhook state
  const [whUrl, setWhUrl] = useState('');
  const [whEvents, setWhEvents] = useState<Array<'note.updated' | 'note.pinned' | 'sync.completed'>>([
    'note.pinned',
    'note.updated',
  ]);
  const [creatingWh, setCreatingWh] = useState(false);
  const [oneTimeWhSecret, setOneTimeWhSecret] = useState<string | null>(null);
  const [whTestResult, setWhTestResult] = useState<{
    webhookId: string;
    signatureHeader: string;
    payload: Record<string, unknown>;
  } | null>(null);

  // Add-on busy state
  const [activatingPackId, setActivatingPackId] = useState<ApiAddOnPackId | null>(null);

  const quotaPct = useMemo(() => {
    if (entitlement.totalAvailableQuota <= 0) return 0;
    return Math.min(100, Math.round((usage.requestsThisMonth / entitlement.totalAvailableQuota) * 100));
  }, [usage.requestsThisMonth, entitlement.totalAvailableQuota]);

  const activeKeys = useMemo(() => keys.filter((k) => k.status === 'active'), [keys]);
  const inactiveKeys = useMemo(() => keys.filter((k) => k.status !== 'active'), [keys]);

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const toggleScope = (scope: ApiScope) => {
    if (!entitlement.allowedScopes.includes(scope)) return;
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleGenerateKeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!googleProfile) {
      setFeedback({ type: 'err', text: 'Sign in with Google SSO first to bind API keys to your Google ID.' });
      return;
    }
    const effectiveScopes = selectedScopes.filter((s) => entitlement.allowedScopes.includes(s));
    if (effectiveScopes.length === 0) {
      setFeedback({ type: 'err', text: 'Select at least one enabled scope.' });
      return;
    }
    setCreatingKey(true);
    try {
      const res = await onCreateKey({
        label: keyLabel.trim() || 'Personal Sync Key',
        scopes: effectiveScopes,
        expiresInDays,
        allowedOriginsRaw,
      });
      if (res.ok) {
        setOneTimeSecretKey(res.plaintextKey);
        setPgApiKey(res.plaintextKey);
        setKeyLabel('');
        setAllowedOriginsRaw('');
        setFeedback({
          type: 'ok',
          text: 'API key generated and stored as SHA-256 hash. Copy it now — it will never be shown again.',
        });
      } else {
        setFeedback({ type: 'err', text: res.error });
      }
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRotate = async (keyId: string) => {
    setFeedback(null);
    const res = await onRotateKey(keyId);
    if (res.ok) {
      setOneTimeSecretKey(res.plaintextKey);
      setPgApiKey(res.plaintextKey);
      setFeedback({
        type: 'ok',
        text: 'Key rotated. Old hash revoked immediately — copy your new secret key now.',
      });
    } else {
      setFeedback({ type: 'err', text: res.error });
    }
  };

  const handleRevoke = async (keyId: string) => {
    setFeedback(null);
    const res = await onRevokeKey(keyId);
    if (res.ok) {
      setFeedback({ type: 'ok', text: 'API key revoked immediately.' });
    } else {
      setFeedback({ type: 'err', text: res.error || 'Could not revoke key.' });
    }
  };

  const handleRunPlayground = async () => {
    setPgLoading(true);
    try {
      const resp = await executeLiveApiPlaygroundRequest({
        method: pgMethod,
        path: pgPath,
        apiKey: pgApiKey,
        bodyJson: pgMethod === 'POST' ? pgBody : undefined,
      });
      setPgResponse(resp);
      onRefreshState();
    } finally {
      setPgLoading(false);
    }
  };

  const handleCreateWebhookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!googleProfile) {
      setFeedback({ type: 'err', text: 'Sign in with Google SSO to configure webhooks.' });
      return;
    }
    setCreatingWh(true);
    try {
      const res = await onCreateWebhook({ url: whUrl, events: whEvents });
      if (res.ok) {
        setOneTimeWhSecret(res.signingSecret);
        setWhUrl('');
        setFeedback({ type: 'ok', text: 'HTTPS webhook registered with HMAC-SHA256 signing secret.' });
      } else {
        setFeedback({ type: 'err', text: res.error });
      }
    } finally {
      setCreatingWh(false);
    }
  };

  const handleTestWebhook = async (webhookId: string) => {
    setFeedback(null);
    const res = await onTestWebhook(webhookId);
    if (res.ok) {
      setWhTestResult({
        webhookId,
        signatureHeader: res.signatureHeader,
        payload: res.payload,
      });
      setFeedback({ type: 'ok', text: 'Signed HMAC-SHA256 webhook dry-run payload generated.' });
    } else {
      setFeedback({ type: 'err', text: res.error });
    }
  };

  const handleActivatePack = async (packId: ApiAddOnPackId) => {
    setFeedback(null);
    if (!googleProfile) {
      onOpenAuth();
      return;
    }
    setActivatingPackId(packId);
    try {
      const res = await onActivateAddOn(packId);
      if (res.ok) {
        setFeedback({ type: 'ok', text: 'Add-on pack applied to your Google ID API entitlement.' });
      } else {
        setFeedback({ type: 'err', text: res.error || 'Could not activate add-on pack.' });
      }
    } finally {
      setActivatingPackId(null);
    }
  };

  const originBase =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://pinnote.app';

  const astroSnippet = `// Astro / Next.js build-time fetch for your personal website or digital garden
const res = await fetch("${originBase}/api/v1/export?format=json&pinned=true", {
  headers: {
    Authorization: \`Bearer \${process.env.PINNOTE_API_KEY}\`,
  },
});
const { data } = await res.json();
// data.items -> [{ id, folderName, title, content, tags, pinned, updatedAt }]`;

  const curlSyncSnippet = `# 1. Incremental pull since your last saved epochMs cursor
curl -s "${originBase}/api/v1/notes/sync?since=1746000000000" \\
  -H "Authorization: Bearer pn_live_YOUR_KEY"

# 2. Push quick-capture / edited notes from a personal device or CLI
curl -s -X POST "${originBase}/api/v1/notes/sync" \\
  -H "Authorization: Bearer pn_live_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"items":[{"id":"device-n1","folderId":"quick","title":"Field Note","content":"# Synced","pinned":true,"tags":["cli"],"updatedAt":1746900000000}]}'`;

  const subTabs: Array<{ id: DevSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Plans & Quota', icon: <Zap className="w-3.5 h-3.5" /> },
    { id: 'keys', label: `API Keys (${activeKeys.length})`, icon: <KeyRound className="w-3.5 h-3.5" /> },
    { id: 'playground', label: 'Playground', icon: <Play className="w-3.5 h-3.5" /> },
    { id: 'webhooks', label: `Webhooks (${webhooks.length})`, icon: <Webhook className="w-3.5 h-3.5" /> },
    { id: 'docs', label: 'Quickstart Docs', icon: <Code2 className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8F9FA]">
      <div className="p-3 sm:p-4 space-y-3">
        {/* Top Bar — Zero CLS */}
        <div className="bg-white border border-[#DADCE0] p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="h-[32px] px-2.5 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#202124] text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Notes
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Terminal className="w-4 h-4 text-[#4285F4] shrink-0" />
                <h1 className="text-sm font-bold text-[#202124] truncate">
                  PinNote Paid Sync API
                </h1>
                <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#E8F0FE] text-[#4285F4] border border-[#4285F4]/30 font-mono">
                  v1
                </span>
              </div>
              <p className="text-[11px] text-[#5F6368] truncate">
                Sync notes to personal sites, static blogs & devices via Google ID entitlements
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`px-2 py-1 text-[10px] font-bold uppercase tracking-wider border ${
                entitlement.apiSuspended
                  ? 'bg-[#FCE8E6] text-[#EA4335] border-[#EA4335]'
                  : entitlement.apiEnabled
                    ? 'bg-[#E6F4EA] text-[#34A853] border-[#34A853]'
                    : 'bg-[#FEF7E0] text-[#B06000] border-[#FBBC05]'
              }`}
            >
              {entitlement.apiSuspended
                ? 'API Suspended'
                : entitlement.apiEnabled
                  ? entitlement.apiLabel
                  : 'Free — Add-On or Pro'}
            </span>
            <button
              type="button"
              onClick={onRefreshState}
              title="Refresh API telemetry"
              className="h-[28px] w-[28px] border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#5F6368] inline-flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Account Identity Strip */}
        <div className="bg-white border border-[#DADCE0] p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          {googleProfile ? (
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-[#34A853] shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold text-[#202124] truncate">
                  {googleProfile.email}{' '}
                  <span className="font-mono text-[10px] text-[#5F6368]">
                    (sub: {googleProfile.sub.slice(0, 12)}…)
                  </span>
                </div>
                <div className="text-[11px] text-[#5F6368]">
                  Plan: <strong className="text-[#202124]">{planTier}</strong> • Endpoint Mode:{' '}
                  <span className="font-mono">{apiSource === 'server' ? 'Live /api/v1' : 'Local-First'}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-[#B06000] shrink-0" />
              <span className="text-[#5F6368]">
                Guest preview mode. Sign in with Google SSO to bind API keys & credit packs to your account.
              </span>
            </div>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            {!googleProfile && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="h-[28px] px-2.5 bg-[#4285F4] text-white text-[11px] font-semibold cursor-pointer"
              >
                Sign in with Google
              </button>
            )}
            <button
              type="button"
              onClick={onOpenPricing}
              className="h-[28px] px-2.5 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#202124] text-[11px] font-semibold cursor-pointer"
            >
              View Pricing Plans
            </button>
          </div>
        </div>

        <SmartTrafficDashboard locale={locale} />

        {/* Sub-Tab Strip — Flat 0px */}
        <div className="grid grid-cols-2 sm:grid-cols-5 border border-[#DADCE0] bg-white">
          {subTabs.map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`h-[36px] px-2 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 border-r border-b sm:border-b-0 border-[#DADCE0] last:border-r-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#4285F4] text-white'
                    : 'bg-white text-[#5F6368] hover:bg-[#F8F9FA] hover:text-[#202124]'
                }`}
              >
                {t.icon}
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`p-2.5 border text-xs flex items-center justify-between gap-2 ${
              feedback.type === 'ok'
                ? 'bg-[#E6F4EA] border-[#34A853] text-[#137333]'
                : 'bg-[#FCE8E6] border-[#EA4335] text-[#C5221F]'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-[11px] font-bold underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* TAB 1: OVERVIEW, TIER MATRIX & ADD-ON MONETIZATION */}
        {subTab === 'overview' && (
          <div className="space-y-3">
            {/* Live Quota & Rate Limit Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="bg-white border border-[#DADCE0] p-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5F6368]">
                  Monthly Quota
                </div>
                <div className="text-base font-bold font-mono tabular-nums text-[#202124] mt-0.5">
                  {usage.requestsThisMonth.toLocaleString()} /{' '}
                  {entitlement.totalAvailableQuota.toLocaleString()}
                </div>
                <div className="w-full h-[5px] bg-[#E8EAED] mt-1.5">
                  <div
                    className={`h-full ${quotaPct >= 90 ? 'bg-[#B06000]' : 'bg-[#4285F4]'}`}
                    style={{ width: `${quotaPct}%` }}
                  />
                </div>
              </div>

              <div className="bg-white border border-[#DADCE0] p-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5F6368]">
                  Rate Limit
                </div>
                <div className="text-base font-bold font-mono tabular-nums text-[#202124] mt-0.5">
                  {entitlement.rateLimitPerMinute} req/min
                </div>
                <div className="text-[10px] text-[#5F6368] mt-1">
                  Max payload {entitlement.maxPayloadKb} KB • Sync ≥ {entitlement.minSyncIntervalSec}s
                </div>
              </div>

              <div className="bg-white border border-[#DADCE0] p-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5F6368]">
                  Active API Keys
                </div>
                <div className="text-base font-bold font-mono tabular-nums text-[#202124] mt-0.5">
                  {activeKeys.length} / {entitlement.maxActiveKeys}
                </div>
                <div className="text-[10px] text-[#5F6368] mt-1">
                  Rollover credits: +{entitlement.bonusCredits.toLocaleString()}
                </div>
              </div>

              <div className="bg-white border border-[#DADCE0] p-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5F6368]">
                  Signed Webhooks
                </div>
                <div className="text-base font-bold font-mono tabular-nums text-[#202124] mt-0.5">
                  {webhooks.length} / {entitlement.maxWebhooks}
                </div>
                <div className="text-[10px] text-[#5F6368] mt-1">
                  Exports: {entitlement.exportFormats.length > 0 ? entitlement.exportFormats.join(', ').toUpperCase() : 'None'}
                </div>
              </div>
            </div>

            {/* Autonomous Tier-to-API Entitlement Matrix (Preserves Existing Pricing Model) */}
            <div className="bg-white border border-[#DADCE0]">
              <div className="px-3 py-2 border-b border-[#DADCE0] flex items-center justify-between gap-2 bg-[#F8F9FA]">
                <div>
                  <h2 className="text-xs font-bold text-[#202124] uppercase tracking-wider">
                    Tier-to-API Entitlement Matrix
                  </h2>
                  <p className="text-[11px] text-[#5F6368]">
                    Existing PinNote pricing tiers stay unchanged — Paid API unlocks automatically by plan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenPricing}
                  className="text-[11px] font-semibold text-[#4285F4] hover:underline cursor-pointer shrink-0"
                >
                  Upgrade Plan →
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368] uppercase text-[10px]">
                      <th className="py-2 px-2.5 font-bold">Existing Plan</th>
                      <th className="py-2 px-2.5 font-bold">API Tier</th>
                      <th className="py-2 px-2.5 font-bold font-mono">Quota / mo</th>
                      <th className="py-2 px-2.5 font-bold font-mono">Rate</th>
                      <th className="py-2 px-2.5 font-bold font-mono">Keys / Hooks</th>
                      <th className="py-2 px-2.5 font-bold">Capabilities</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(['Free', 'Pro Monthly', 'Pro Yearly', 'Lifetime'] as PlanTier[]).map((tier) => {
                      const p = TIER_API_POLICY[tier];
                      const isCurrent = tier === planTier;
                      return (
                        <tr
                          key={tier}
                          className={`border-b border-[#DADCE0] last:border-b-0 ${
                            isCurrent ? 'bg-[#E8F0FE]/60' : 'bg-white'
                          }`}
                        >
                          <td className="py-2 px-2.5 font-semibold text-[#202124] whitespace-nowrap">
                            {tier}
                            {isCurrent && (
                              <span className="ml-1.5 px-1 py-0.5 text-[9px] font-bold uppercase bg-[#4285F4] text-white">
                                Yours
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2.5 text-[#202124] font-medium">{p.apiLabel}</td>
                          <td className="py-2 px-2.5 font-mono tabular-nums text-[#202124]">
                            {p.monthlyRequestQuota > 0
                              ? p.monthlyRequestQuota.toLocaleString()
                              : 'Add-On'}
                          </td>
                          <td className="py-2 px-2.5 font-mono tabular-nums text-[#5F6368]">
                            {p.rateLimitPerMinute > 0 ? `${p.rateLimitPerMinute}/m` : '—'}
                          </td>
                          <td className="py-2 px-2.5 font-mono tabular-nums text-[#5F6368]">
                            {p.maxActiveKeys} / {p.maxWebhooks}
                          </td>
                          <td className="py-2 px-2.5 text-[#5F6368]">
                            {p.allowedScopes.length > 0
                              ? p.allowedScopes.join(', ')
                              : 'Docs & Playground only ($9/yr Pass unlocks Read API)'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Autonomous API Monetization Add-On Packs */}
            <div className="bg-white border border-[#DADCE0]">
              <div className="px-3 py-2 border-b border-[#DADCE0] bg-[#F8F9FA]">
                <h2 className="text-xs font-bold text-[#202124] uppercase tracking-wider">
                  API Monetization Add-On Packs
                </h2>
                <p className="text-[11px] text-[#5F6368]">
                  Optional passes & rollover credit packs for personal websites, static blogs, and high-frequency device sync.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3">
                {API_ADDON_PACKS.map((pack) => {
                  const isOwned = entitlement.activeAddOns.includes(pack.id);
                  const isRepeatable = pack.billingCycle === 'one-time';
                  return (
                    <div
                      key={pack.id}
                      className={`border p-3 flex flex-col justify-between gap-2 ${
                        isOwned ? 'border-[#34A853] bg-[#E6F4EA]/30' : 'border-[#DADCE0] bg-white'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-xs font-bold text-[#202124]">{pack.name}</h3>
                          <span className="px-1.5 py-0.5 text-[11px] font-bold font-mono bg-[#F8F9FA] border border-[#DADCE0] text-[#202124] shrink-0">
                            {pack.priceLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#202124] mt-1">{pack.tagline}</p>
                        <p className="text-[10px] text-[#5F6368] mt-1">{pack.targetUseCase}</p>
                        <div className="flex flex-wrap gap-1 mt-2">
                          <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#E8F0FE] text-[#4285F4]">
                            +{pack.grantsCredits.toLocaleString()} reqs
                          </span>
                          {pack.extraKeys > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#F8F9FA] border border-[#DADCE0] text-[#5F6368]">
                              +{pack.extraKeys} keys
                            </span>
                          )}
                          {pack.extraWebhooks > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#F8F9FA] border border-[#DADCE0] text-[#5F6368]">
                              +{pack.extraWebhooks} hooks
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="pt-1 flex items-center justify-between gap-2">
                        {isOwned && !isRepeatable ? (
                          <span className="text-[11px] font-semibold text-[#34A853] inline-flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Active on Google ID
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={activatingPackId === pack.id}
                            onClick={() => handleActivatePack(pack.id)}
                            className="h-[30px] px-3 bg-[#202124] hover:bg-[#4285F4] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {activatingPackId === pack.id
                              ? 'Applying…'
                              : isOwned && isRepeatable
                                ? `Add Another (${pack.priceLabel})`
                                : `Activate ${pack.priceLabel}`}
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

        {/* TAB 2: API KEYS MANAGEMENT */}
        {subTab === 'keys' && (
          <div className="space-y-3">
            {/* View-Once Plaintext Key Secret Box */}
            {oneTimeSecretKey && (
              <div className="bg-[#FEF7E0] border-2 border-[#FBBC05] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#202124]">
                    Copy Your API Key Now (Shown Once Only)
                  </span>
                  <button
                    type="button"
                    onClick={() => setOneTimeSecretKey(null)}
                    className="text-[11px] font-semibold text-[#5F6368] hover:text-[#202124] cursor-pointer"
                  >
                    Hide Secret
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <code className="flex-1 bg-white border border-[#DADCE0] px-2.5 py-2 text-[11px] font-mono text-[#202124] break-all select-all">
                    {oneTimeSecretKey}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy('one-time-key', oneTimeSecretKey)}
                    className="h-[34px] px-3 bg-[#4285F4] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedId === 'one-time-key' ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#5F6368]">
                  <span>Stored as SHA-256 hash only. Plaintext is never persisted.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPgApiKey(oneTimeSecretKey);
                      setSubTab('playground');
                    }}
                    className="text-[#4285F4] font-semibold hover:underline cursor-pointer shrink-0"
                  >
                    Test in Playground →
                  </button>
                </div>
              </div>
            )}

            {/* Generate Key Form */}
            <form onSubmit={handleGenerateKeySubmit} className="bg-white border border-[#DADCE0] p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#202124]">
                  Generate Scoped API Key
                </h2>
                <span className="text-[11px] font-mono text-[#5F6368]">
                  {activeKeys.length}/{entitlement.maxActiveKeys} active
                </span>
              </div>

              {!entitlement.apiEnabled ? (
                <div className="bg-[#F8F9FA] border border-[#DADCE0] p-3 text-xs text-[#5F6368] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {entitlement.apiSuspended
                      ? 'Your API access is currently suspended by an administrator.'
                      : 'Free tier does not include API keys yet. Upgrade to Pro/Lifetime or activate the $9/yr Personal Site Feed Pass.'}
                  </span>
                  {!entitlement.apiSuspended && (
                    <button
                      type="button"
                      onClick={() => setSubTab('overview')}
                      className="h-[28px] px-2.5 bg-[#4285F4] text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Unlock API Access
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold uppercase text-[#5F6368] mb-1">
                        Key Label
                      </label>
                      <input
                        type="text"
                        value={keyLabel}
                        onChange={(e) => setKeyLabel(e.target.value)}
                        placeholder="e.g., Astro Personal Blog, iPhone Shortcuts"
                        maxLength={48}
                        className="w-full h-[34px] px-2.5 border border-[#DADCE0] text-xs text-[#202124] focus:outline-none focus:border-[#4285F4]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-[#5F6368] mb-1">
                        Expiration
                      </label>
                      <select
                        value={expiresInDays}
                        onChange={(e) => setExpiresInDays(Number(e.target.value))}
                        className="w-full h-[34px] px-2 border border-[#DADCE0] bg-white text-xs text-[#202124] focus:outline-none focus:border-[#4285F4]"
                      >
                        <option value={30}>30 days</option>
                        <option value={90}>90 days</option>
                        <option value={365}>1 year</option>
                        <option value={0}>No expiration</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#5F6368] mb-1">
                      Least-Privilege Scopes
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {ALL_API_SCOPES.map((s) => {
                        const permitted = entitlement.allowedScopes.includes(s.id);
                        const checked = permitted && selectedScopes.includes(s.id);
                        return (
                          <label
                            key={s.id}
                            className={`flex items-start gap-2 p-2 border text-[11px] ${
                              permitted
                                ? checked
                                  ? 'border-[#4285F4] bg-[#E8F0FE]/40 cursor-pointer'
                                  : 'border-[#DADCE0] bg-white cursor-pointer'
                                : 'border-[#DADCE0] bg-[#F8F9FA] opacity-60 cursor-not-allowed'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!permitted}
                              onChange={() => toggleScope(s.id)}
                              className="mt-0.5 accent-[#4285F4]"
                            />
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-[#202124]">
                                {s.label} {!permitted && <span className="text-[9px] font-semibold text-[#B06000]">(Pro Yearly+)</span>}
                              </div>
                              <div className="text-[10px] text-[#5F6368]">{s.description}</div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#5F6368] mb-1">
                      Allowed Browser CORS Origins (Optional — comma-separated HTTPS origins)
                    </label>
                    <input
                      type="text"
                      value={allowedOriginsRaw}
                      onChange={(e) => setAllowedOriginsRaw(e.target.value)}
                      placeholder="https://myblog.dev, https://notes.mysite.com"
                      className="w-full h-[34px] px-2.5 border border-[#DADCE0] text-xs font-mono text-[#202124] focus:outline-none focus:border-[#4285F4]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={creatingKey}
                    className="h-[34px] px-4 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {creatingKey ? 'Generating…' : 'Generate API Key'}
                  </button>
                </>
              )}
            </form>

            {/* Active Keys Table */}
            <div className="bg-white border border-[#DADCE0]">
              <div className="px-3 py-2 border-b border-[#DADCE0] bg-[#F8F9FA] text-xs font-bold uppercase tracking-wider text-[#202124]">
                Active Keys ({activeKeys.length})
              </div>
              {activeKeys.length === 0 ? (
                <div className="p-4 text-xs text-[#5F6368]">
                  No active API keys yet. Generate your first scoped key above.
                </div>
              ) : (
                <div className="divide-y divide-[#DADCE0]">
                  {activeKeys.map((k) => (
                    <div key={k.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-[#202124]">{k.label}</span>
                          <code className="px-1.5 py-0.5 bg-[#F8F9FA] border border-[#DADCE0] text-[11px] font-mono text-[#202124]">
                            {k.keyPrefix}
                          </code>
                          <span className="text-[10px] font-mono text-[#34A853] font-bold uppercase">
                            Active
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          {k.scopes.map((sc) => (
                            <span
                              key={sc}
                              className="px-1.5 py-0.5 text-[10px] font-mono bg-[#E8F0FE] text-[#4285F4]"
                            >
                              {sc}
                            </span>
                          ))}
                          {k.allowedOrigins.length > 0 && (
                            <span className="text-[10px] font-mono text-[#5F6368]">
                              CORS: {k.allowedOrigins.join(', ')}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#5F6368] font-mono">
                          Requests: {k.requestCount.toLocaleString()} • Created:{' '}
                          {k.createdAt.slice(0, 10)} • Expires:{' '}
                          {k.expiresAt ? k.expiresAt.slice(0, 10) : 'Never'}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRotate(k.id)}
                          className="h-[28px] px-2.5 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#202124] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" /> Rotate
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRevoke(k.id)}
                          className="h-[28px] px-2.5 border border-[#EA4335] bg-white hover:bg-[#FCE8E6] text-[#EA4335] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Revoke
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {inactiveKeys.length > 0 && (
              <div className="bg-white border border-[#DADCE0]">
                <div className="px-3 py-2 border-b border-[#DADCE0] bg-[#F8F9FA] text-[11px] font-bold uppercase tracking-wider text-[#5F6368]">
                  Revoked / Expired Keys ({inactiveKeys.length})
                </div>
                <div className="divide-y divide-[#DADCE0]">
                  {inactiveKeys.slice(0, 8).map((k) => (
                    <div
                      key={k.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-[#5F6368]"
                    >
                      <div className="truncate">
                        <span className="line-through font-medium">{k.label}</span>{' '}
                        <code className="font-mono text-[10px]">{k.keyPrefix}</code>
                      </div>
                      <span className="text-[10px] font-mono uppercase text-[#EA4335] shrink-0">
                        {k.status} {k.revokedAt ? `(${k.revokedAt.slice(0, 10)})` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: LIVE HTTP API PLAYGROUND */}
        {subTab === 'playground' && (
          <div className="space-y-3">
            <div className="bg-white border border-[#DADCE0] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#202124]">
                  Live Paid API Playground
                </h2>
                <span className="text-[10px] font-mono text-[#5F6368]">
                  Executes real HTTP calls against /api/v1/*
                </span>
              </div>

              {/* Presets */}
              <div className="flex flex-wrap gap-1">
                {PLAYGROUND_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setPgMethod(preset.method);
                      setPgPath(preset.path);
                      if (preset.body) setPgBody(preset.body);
                    }}
                    className={`h-[26px] px-2 border text-[10px] font-mono font-semibold cursor-pointer ${
                      pgPath === preset.path && pgMethod === preset.method
                        ? 'bg-[#4285F4] text-white border-[#4285F4]'
                        : 'bg-[#F8F9FA] text-[#202124] border-[#DADCE0] hover:border-[#4285F4]'
                    }`}
                  >
                    {preset.method} {preset.label}
                  </button>
                ))}
              </div>

              {/* Method + Path + Send */}
              <div className="flex flex-col sm:flex-row gap-1.5">
                <select
                  value={pgMethod}
                  onChange={(e) => setPgMethod(e.target.value as 'GET' | 'POST')}
                  className="h-[34px] px-2 border border-[#DADCE0] bg-[#F8F9FA] font-mono text-xs font-bold text-[#202124]"
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                </select>
                <input
                  type="text"
                  value={pgPath}
                  onChange={(e) => setPgPath(e.target.value)}
                  className="flex-1 h-[34px] px-2.5 border border-[#DADCE0] font-mono text-xs text-[#202124] focus:outline-none focus:border-[#4285F4]"
                />
                <button
                  type="button"
                  disabled={pgLoading}
                  onClick={handleRunPlayground}
                  className="h-[34px] px-4 bg-[#34A853] hover:bg-[#2B8A44] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  {pgLoading ? 'Sending…' : 'Send Request'}
                </button>
              </div>

              {/* Bearer API Key */}
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#5F6368] mb-1">
                  Authorization: Bearer API Key (generate in API Keys tab first — not required for /health)
                </label>
                <input
                  type="password"
                  value={pgApiKey}
                  onChange={(e) => setPgApiKey(e.target.value)}
                  placeholder="pn_live_..."
                  className="w-full h-[34px] px-2.5 border border-[#DADCE0] font-mono text-xs text-[#202124] focus:outline-none focus:border-[#4285F4]"
                />
              </div>

              {pgMethod === 'POST' && (
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#5F6368] mb-1">
                    JSON Request Body
                  </label>
                  <textarea
                    rows={7}
                    value={pgBody}
                    onChange={(e) => setPgBody(e.target.value)}
                    className="w-full p-2.5 border border-[#DADCE0] font-mono text-[11px] text-[#202124] focus:outline-none focus:border-[#4285F4]"
                  />
                </div>
              )}
            </div>

            {/* Response Output */}
            {pgResponse && (
              <div className="bg-white border border-[#DADCE0]">
                <div className="px-3 py-2 border-b border-[#DADCE0] bg-[#F8F9FA] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span
                      className={`px-2 py-0.5 font-bold ${
                        pgResponse.ok
                          ? 'bg-[#E6F4EA] text-[#137333]'
                          : 'bg-[#FCE8E6] text-[#C5221F]'
                      }`}
                    >
                      HTTP {pgResponse.status}
                    </span>
                    <span className="text-[#5F6368] tabular-nums">{pgResponse.latencyMs} ms</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('pg-resp', pgResponse.bodyText)}
                    className="text-[11px] font-semibold text-[#4285F4] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === 'pg-resp' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedId === 'pg-resp' ? 'Copied' : 'Copy Body'}
                  </button>
                </div>

                {Object.keys(pgResponse.headers).length > 0 && (
                  <div className="px-3 py-2 border-b border-[#DADCE0] bg-[#F8F9FA]/50 flex flex-wrap gap-2 text-[10px] font-mono text-[#5F6368]">
                    {Object.entries(pgResponse.headers).map(([k, v]) => (
                      <span key={k} className="px-1.5 py-0.5 bg-white border border-[#DADCE0]">
                        <strong>{k}:</strong> {v}
                      </span>
                    ))}
                  </div>
                )}

                <pre className="p-3 text-[11px] font-mono text-[#202124] overflow-x-auto max-h-[320px] whitespace-pre-wrap break-words">
                  {pgResponse.bodyText}
                </pre>
              </div>
            )}

            {/* Recent Personal API Activity */}
            {recentLogs.length > 0 && (
              <div className="bg-white border border-[#DADCE0]">
                <div className="px-3 py-2 border-b border-[#DADCE0] bg-[#F8F9FA] text-[11px] font-bold uppercase tracking-wider text-[#202124]">
                  Recent Account API Calls
                </div>
                <div className="divide-y divide-[#DADCE0] max-h-[200px] overflow-y-auto">
                  {recentLogs.slice(0, 10).map((log) => (
                    <div
                      key={log.id}
                      className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-1 py-0.5 text-[10px] font-bold ${
                            log.statusCode < 300
                              ? 'bg-[#E6F4EA] text-[#137333]'
                              : 'bg-[#FCE8E6] text-[#C5221F]'
                          }`}
                        >
                          {log.statusCode}
                        </span>
                        <span className="font-bold text-[#202124]">{log.method}</span>
                        <span className="text-[#5F6368] truncate">{log.endpoint}</span>
                      </div>
                      <span className="text-[10px] text-[#5F6368] shrink-0 tabular-nums">
                        {log.latencyMs}ms
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: WEBHOOKS & AUTOMATIONS */}
        {subTab === 'webhooks' && (
          <div className="space-y-3">
            {oneTimeWhSecret && (
              <div className="bg-[#FEF7E0] border-2 border-[#FBBC05] p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-[#202124]">
                  <span>Webhook HMAC-SHA256 Signing Secret (Shown Once)</span>
                  <button
                    type="button"
                    onClick={() => setOneTimeWhSecret(null)}
                    className="text-[11px] font-normal underline cursor-pointer"
                  >
                    Hide
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <code className="flex-1 bg-white border border-[#DADCE0] px-2 py-1.5 text-[11px] font-mono break-all">
                    {oneTimeWhSecret}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy('wh-sec', oneTimeWhSecret)}
                    className="h-[32px] px-3 bg-[#4285F4] text-white text-xs font-semibold cursor-pointer"
                  >
                    {copiedId === 'wh-sec' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleCreateWebhookSubmit} className="bg-white border border-[#DADCE0] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#202124]">
                  Register HTTPS Webhook (Vercel / Cloudflare / Personal Server)
                </h2>
                <span className="text-[11px] font-mono text-[#5F6368]">
                  {webhooks.length}/{entitlement.maxWebhooks}
                </span>
              </div>

              <input
                type="url"
                value={whUrl}
                onChange={(e) => setWhUrl(e.target.value)}
                placeholder="https://api.vercel.com/v1/integrations/deploy/..."
                className="w-full h-[34px] px-2.5 border border-[#DADCE0] font-mono text-xs text-[#202124] focus:outline-none focus:border-[#4285F4]"
              />

              <div className="flex flex-wrap gap-2">
                {(['note.pinned', 'note.updated', 'sync.completed'] as const).map((ev) => {
                  const checked = whEvents.includes(ev);
                  return (
                    <label
                      key={ev}
                      className="inline-flex items-center gap-1.5 px-2 py-1 border border-[#DADCE0] bg-[#F8F9FA] text-[11px] font-mono cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setWhEvents((prev) =>
                            prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev]
                          )
                        }
                        className="accent-[#4285F4]"
                      />
                      {ev}
                    </label>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={creatingWh || !entitlement.apiEnabled || entitlement.maxWebhooks <= 0}
                className="h-[32px] px-3.5 bg-[#4285F4] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {creatingWh ? 'Registering…' : 'Add Signed Webhook'}
              </button>
            </form>

            <div className="bg-white border border-[#DADCE0]">
              <div className="px-3 py-2 border-b border-[#DADCE0] bg-[#F8F9FA] text-xs font-bold uppercase tracking-wider text-[#202124]">
                Configured Webhooks
              </div>
              {webhooks.length === 0 ? (
                <div className="p-4 text-xs text-[#5F6368]">
                  No webhooks configured yet. Add a rebuild hook to auto-publish pinned notes to your personal blog.
                </div>
              ) : (
                <div className="divide-y divide-[#DADCE0]">
                  {webhooks.map((w) => (
                    <div key={w.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="font-mono text-xs font-semibold text-[#202124] break-all">
                          {w.url}
                        </div>
                        <div className="text-[10px] font-mono text-[#5F6368]">
                          Secret: {w.secretPreview} • Events: {w.events.join(', ')}
                          {w.lastStatusCode ? ` • Last test: HTTP ${w.lastStatusCode}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTestWebhook(w.id)}
                          className="h-[28px] px-2.5 border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[11px] font-semibold cursor-pointer"
                        >
                          Dry-Run Sign
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteWebhook(w.id)}
                          className="h-[28px] px-2.5 border border-[#EA4335] text-[#EA4335] hover:bg-[#FCE8E6] text-[11px] font-semibold cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {whTestResult && (
              <div className="bg-white border border-[#34A853] p-3 space-y-1.5">
                <div className="text-xs font-bold text-[#137333]">
                  Signed Webhook Dry-Run Preview
                </div>
                <div className="text-[11px] font-mono text-[#202124] break-all">
                  <strong>X-PinNote-Signature:</strong> {whTestResult.signatureHeader}
                </div>
                <pre className="p-2 bg-[#F8F9FA] border border-[#DADCE0] text-[10px] font-mono overflow-x-auto">
                  {JSON.stringify(whTestResult.payload, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: DEVELOPER QUICKSTART DOCS */}
        {subTab === 'docs' && (
          <div className="space-y-3">
            {/* Endpoints Reference */}
            <div className="bg-white border border-[#DADCE0]">
              <div className="px-3 py-2 border-b border-[#DADCE0] bg-[#F8F9FA] text-xs font-bold uppercase tracking-wider text-[#202124]">
                Note Sync API Endpoints (Base: {originBase}/api/v1)
              </div>
              <div className="divide-y divide-[#DADCE0] text-xs">
                {[
                  {
                    method: 'GET',
                    path: '/api/v1/notes?folder=&pinned=true&tag=&limit=50',
                    scope: 'notes:read',
                    desc: 'Read filtered notes, pinned cards, and tags for personal websites & widgets.',
                  },
                  {
                    method: 'GET',
                    path: '/api/v1/notes/sync?since=<epochMs>',
                    scope: 'notes:sync',
                    desc: 'Incremental pull sync returning modified items, tombstoned deletedIds, and nextCursor.',
                  },
                  {
                    method: 'POST',
                    path: '/api/v1/notes/sync',
                    scope: 'notes:write + notes:sync',
                    desc: 'Bi-directional device push with timestamp conflict detection (acceptedIds / conflictedIds).',
                  },
                  {
                    method: 'GET',
                    path: '/api/v1/export?format=json|markdown|rss',
                    scope: 'export:read',
                    desc: 'Static-blog-ready Markdown frontmatter, structured JSON, or RSS 2.0 feed.',
                  },
                ].map((ep) => (
                  <div key={ep.path} className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap font-mono text-[11px]">
                        <span
                          className={`px-1.5 py-0.5 font-bold ${
                            ep.method === 'POST'
                              ? 'bg-[#E6F4EA] text-[#137333]'
                              : 'bg-[#E8F0FE] text-[#4285F4]'
                          }`}
                        >
                          {ep.method}
                        </span>
                        <span className="font-semibold text-[#202124] break-all">{ep.path}</span>
                      </div>
                      <p className="text-[11px] text-[#5F6368] mt-0.5">{ep.desc}</p>
                    </div>
                    <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#F8F9FA] border border-[#DADCE0] text-[#5F6368] shrink-0 self-start sm:self-center">
                      {ep.scope}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Personal Website / Static Blog Integration */}
            <div className="bg-white border border-[#DADCE0]">
              <div className="px-3 py-2 border-b border-[#DADCE0] bg-[#F8F9FA] flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#202124]">
                  Personal Website & Static Blog (Astro / Next.js)
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('astro-doc', astroSnippet)}
                  className="text-[11px] font-semibold text-[#4285F4] inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedId === 'astro-doc' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedId === 'astro-doc' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="p-3 text-[11px] font-mono text-[#202124] overflow-x-auto bg-[#F8F9FA]/40">
                {astroSnippet}
              </pre>
            </div>

            {/* Personal Device Sync Snippet */}
            <div className="bg-white border border-[#DADCE0]">
              <div className="px-3 py-2 border-b border-[#DADCE0] bg-[#F8F9FA] flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#202124]">
                  Personal Devices & CLI Incremental Sync (curl)
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('curl-doc', curlSyncSnippet)}
                  className="text-[11px] font-semibold text-[#4285F4] inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedId === 'curl-doc' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedId === 'curl-doc' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="p-3 text-[11px] font-mono text-[#202124] overflow-x-auto bg-[#F8F9FA]/40">
                {curlSyncSnippet}
              </pre>
            </div>

            {/* Error & Rate Limit Headers Table */}
            <div className="bg-white border border-[#DADCE0] p-3 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#202124]">
                Rate-Limit Headers & Predictable Error Codes
              </h3>
              <p className="text-[11px] text-[#5F6368]">
                Every authenticated response includes{' '}
                <code className="font-mono text-[#202124]">X-RateLimit-Limit</code>,{' '}
                <code className="font-mono text-[#202124]">X-RateLimit-Remaining</code>,{' '}
                <code className="font-mono text-[#202124]">X-Quota-Limit</code>, and{' '}
                <code className="font-mono text-[#202124]">X-Quota-Remaining</code>.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] font-mono">
                <div className="p-2 border border-[#DADCE0]">
                  <strong className="text-[#EA4335]">401</strong> — Missing, revoked, or expired{' '}
                  <code>pn_live_*</code> key
                </div>
                <div className="p-2 border border-[#DADCE0]">
                  <strong className="text-[#EA4335]">403</strong> — Insufficient scope, plan tier locked, or suspended
                </div>
                <div className="p-2 border border-[#DADCE0]">
                  <strong className="text-[#B06000]">429</strong> — Minute rate limit or monthly quota exceeded
                </div>
                <div className="p-2 border border-[#DADCE0]">
                  <strong className="text-[#5F6368]">404 / 413 / 500</strong> — Unknown route, oversized payload, or server fault
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
