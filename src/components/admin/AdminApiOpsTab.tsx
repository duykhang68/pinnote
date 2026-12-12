import React, { useMemo, useState } from 'react';
import { getUiTranslation } from '../../lib/uiTranslations';
import {
  Activity,
  Ban,
  BookOpen,
  CheckCircle2,
  Download,
  KeyRound,
  PlusCircle,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type { AdminUserRecord } from '../../types/admin';
import type {
  AdminUserApiOverride,
  ApiAddOnPackId,
  PaidApiStateSnapshot,
} from '../../types/api';
import type {
  GuideDownloadAnalyticsSummary,
  UserGuideRoleId,
} from '../../types/userGuide';
import { API_ADDON_PACKS, resolveEffectiveApiEntitlement } from '../../lib/apiTierPolicy';

interface AdminApiOpsTabProps {
  users: AdminUserRecord[];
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
  onToast: (msg: string) => void;
  locale?: 'vi' | 'en';
}

export const AdminApiOpsTab: React.FC<AdminApiOpsTabProps> = ({
  users,
  apiOpsState,
  guideDownloads,
  onRefreshGuideDownloads,
  onUpdateUserApiOverride,
  onForceRevokeApiKey,
  onToast,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => getUiTranslation(text.en) ?? text.vi;
  const [query, setQuery] = useState('');
  const [guideSearch, setGuideSearch] = useState('');
  const [guideRoleFilter, setGuideRoleFilter] = useState<'all' | UserGuideRoleId>('all');
  const [editingSub, setEditingSub] = useState<string | null>(null);
  const [customQuotaInput, setCustomQuotaInput] = useState('');
  const [customRateInput, setCustomRateInput] = useState('');
  const [overrideNoteInput, setOverrideNoteInput] = useState('');

  const filteredGuideLogs = useMemo(() => {
    const q = guideSearch.trim().toLowerCase();
    return guideDownloads.logs.filter((entry) => {
      if (guideRoleFilter !== 'all' && entry.guideRole !== guideRoleFilter) return false;
      if (!q) return true;
      return (
        entry.trackingCode.toLowerCase().includes(q) ||
        entry.userEmail.toLowerCase().includes(q) ||
        entry.userSub.toLowerCase().includes(q) ||
        entry.guideRole.toLowerCase().includes(q) ||
        entry.downloadUrl.toLowerCase().includes(q)
      );
    });
  }, [guideDownloads.logs, guideRoleFilter, guideSearch]);

  const kpis = useMemo(() => {
    const activeKeys = apiOpsState.keys.filter((k) => k.status === 'active').length;
    const totalMonthRequests = Object.values(apiOpsState.usageBySub).reduce(
      (sum, u) => sum + (u.requestsThisMonth || 0),
      0
    );
    const totalBonusCredits = Object.values(apiOpsState.overrides).reduce(
      (sum, o) => sum + (o.bonusCredits || 0),
      0
    );
    const suspendedCount = Object.values(apiOpsState.overrides).filter(
      (o) => o.apiSuspended
    ).length;
    return { activeKeys, totalMonthRequests, totalBonusCredits, suspendedCount };
  }, [apiOpsState]);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q) ||
        u.googleSub.toLowerCase().includes(q)
    );
  }, [users, query]);

  const openOverrideEditor = (user: AdminUserRecord) => {
    const ov = apiOpsState.overrides[user.googleSub];
    setEditingSub(user.googleSub);
    setCustomQuotaInput(
      typeof ov?.customMonthlyQuota === 'number' ? String(ov.customMonthlyQuota) : ''
    );
    setCustomRateInput(
      typeof ov?.customRateLimitPerMinute === 'number' ? String(ov.customRateLimitPerMinute) : ''
    );
    setOverrideNoteInput(ov?.note ?? '');
  };

  const handleSaveCustomOverride = (user: AdminUserRecord) => {
    const parsedQuota = customQuotaInput.trim() === '' ? null : Math.max(0, Number(customQuotaInput));
    const parsedRate = customRateInput.trim() === '' ? null : Math.max(1, Number(customRateInput));
    onUpdateUserApiOverride(user.googleSub, user.email, {
      customMonthlyQuota: parsedQuota !== null && !Number.isNaN(parsedQuota) ? parsedQuota : null,
      customRateLimitPerMinute:
        parsedRate !== null && !Number.isNaN(parsedRate) ? parsedRate : null,
      note: overrideNoteInput.trim() || pick({ vi: 'Quản trị ghi đè hạn mức/tốc độ', en: 'Admin quota/rate override' }),
    });
    setEditingSub(null);
    onToast(pick({ vi: `Đã lưu ghi đè giới hạn API cho ${user.email}`, en: `Saved API limits override for ${user.email}` }));
  };

  const handleToggleAddOn = (user: AdminUserRecord, packId: ApiAddOnPackId) => {
    const ov = apiOpsState.overrides[user.googleSub];
    const currentAddOns = ov?.activeAddOns ?? [];
    const exists = currentAddOns.includes(packId);
    const nextAddOns = exists
      ? currentAddOns.filter((p) => p !== packId)
      : [...currentAddOns, packId];
    onUpdateUserApiOverride(user.googleSub, user.email, {
      activeAddOns: nextAddOns,
      note: exists ? pick({ vi: `Đã gỡ gói mở rộng ${packId}`, en: `Removed add-on ${packId}` }) : pick({ vi: `Đã cấp gói mở rộng ${packId}`, en: `Granted add-on ${packId}` }),
    });
    onToast(pick({ vi: `${exists ? 'Đã gỡ' : 'Đã cấp'} ${packId} cho ${user.email}`, en: `${exists ? 'Removed' : 'Granted'} ${packId} for ${user.email}` }));
  };

  return (
    <div className="space-y-3">
      {/* Top 4 KPI Cards — Monospace Tabular */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="bg-white border border-[#DADCE0] p-2.5">
          <div className="text-[10px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'API Key đang mở', en: 'Active API Keys' })}</div>
          <div className="text-lg font-bold font-mono tabular-nums text-[#202124] mt-0.5">
            {kpis.activeKeys}
          </div>
          <div className="text-[10px] text-[#5F6368] font-mono">
            {apiOpsState.keys.length} {pick({ vi: 'tổng đã phát hành', en: 'total issued' })}
          </div>
        </div>

        <div className="bg-white border border-[#DADCE0] p-2.5">
          <div className="text-[10px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Lượt gọi API (tháng)', en: 'API Reqs (Month)' })}</div>
          <div className="text-lg font-bold font-mono tabular-nums text-[#4285F4] mt-0.5">
            {kpis.totalMonthRequests.toLocaleString()}
          </div>
          <div className="text-[10px] text-[#5F6368] font-mono">
            {apiOpsState.webhooks.length} {pick({ vi: 'webhook đang mở', en: 'active webhooks' })}
          </div>
        </div>

        <div className="bg-white border border-[#DADCE0] p-2.5">
          <div className="text-[10px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Tín dụng thưởng', en: 'Bonus Credits' })}</div>
          <div className="text-lg font-bold font-mono tabular-nums text-[#34A853] mt-0.5">
            +{kpis.totalBonusCredits.toLocaleString()}
          </div>
          <div className="text-[10px] text-[#5F6368] font-mono">{pick({ vi: 'Số dư tín dụng lũy tiến', en: 'Rollover credit balance' })}</div>
        </div>

        <div className="bg-white border border-[#DADCE0] p-2.5">
          <div className="text-[10px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Lượt tải hướng dẫn', en: 'Guide Downloads' })}</div>
          <div className="text-lg font-bold font-mono tabular-nums text-[#137333] mt-0.5">
            {guideDownloads.totalDownloads.toLocaleString()}
          </div>
          <div className="text-[10px] text-[#5F6368] font-mono">
            {guideDownloads.uniqueUsers} {pick({ vi: 'tài khoản thật', en: 'real accounts' })}
          </div>
        </div>
      </div>

      {/* Bilingual User Guide API Download Telemetry ([A-Z0-9]{8} Tracking Codes) */}
      <div className="bg-white border border-[#202124] divide-y divide-[#DADCE0]">
        <div className="p-3 bg-[#F8F9FA] flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
              <BookOpen className="w-3.5 h-3.5 text-[#4285F4]" />
              <span>{pick({ vi: 'Thống kê tải User Guide (Mã tracking API 8 ký tự)', en: 'User Guide Download Telemetry (8-Char API Tracking Codes)' })}</span>
            </div>
            <div className="font-mono-num text-[10px] text-[#5F6368]">
              /api/guides/download?guide=&lt;role&gt;&amp;code=[A-Z0-9]{'{8}'} · Authenticated Google SSO Downloads
            </div>
          </div>
          <button
            type="button"
            onClick={onRefreshGuideDownloads}
            className="h-[28px] px-2.5 bg-white hover:border-[#4285F4] text-[#202124] border border-[#DADCE0] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3 text-[#4285F4]" />
            <span>{pick({ vi: 'Làm mới thống kê', en: 'Refresh Telemetry' })}</span>
          </button>
        </div>

        {/* Role Breakdown Strip (Admin / Paid / Free Logged-In / Guest) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-x divide-[#DADCE0]">
          {(
            [
              { id: 'admin', label: pick({ vi: 'Hướng dẫn Admin', en: 'Admin Guide' }), color: '#137333' },
              { id: 'paid', label: pick({ vi: 'Hướng dẫn gói trả phí', en: 'Paid Plans Guide' }), color: '#34A853' },
              { id: 'free', label: pick({ vi: 'Hướng dẫn SSO Miễn phí', en: 'Free SSO Guide' }), color: '#4285F4' },
              { id: 'guest', label: pick({ vi: 'Hướng dẫn Khách', en: 'Guest Guide' }), color: '#B06000' },
            ] as const
          ).map((roleMeta) => {
            const count = guideDownloads.byRole[roleMeta.id] ?? 0;
            const active = guideRoleFilter === roleMeta.id;
            return (
              <button
                key={roleMeta.id}
                type="button"
                onClick={() =>
                  setGuideRoleFilter((cur) => (cur === roleMeta.id ? 'all' : roleMeta.id))
                }
                className="p-2.5 text-left cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'rgba(66, 133, 244, 0.08)' : '#FFFFFF',
                }}
              >
                <div className="text-[10px] font-bold uppercase text-[#5F6368]">
                  {roleMeta.label}
                </div>
                <div
                  className="text-base font-bold font-mono tabular-nums mt-0.5"
                  style={{ color: roleMeta.color }}
                >
                  {count}
                </div>
                <div className="text-[10px] font-mono text-[#5F6368]">
                  {active ? pick({ vi: 'Đang lọc · bấm để đặt lại', en: 'Filtered · click to reset' }) : pick({ vi: 'Bấm để lọc', en: 'Click to filter' })}
                </div>
              </button>
            );
          })}
        </div>

        {/* Search & Role Filter Bar */}
        <div className="p-2.5 bg-[#F8F9FA] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-[200px] bg-white border border-[#DADCE0] px-2 min-h-[44px]">
            <Search className="w-3.5 h-3.5 text-[#5F6368] shrink-0" />
            <input
              type="text"
              value={guideSearch}
              onChange={(e) => setGuideSearch(e.target.value)}
              placeholder={pick({ vi: 'Lọc theo mã 8 ký tự (ví dụ A7K92M4X), email người dùng hoặc Google sub…', en: 'Filter by 8-char code (e.g. A7K92M4X), user email, or Google sub…' })}
              className="w-full text-xs text-[#202124] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {(['all', 'admin', 'paid', 'free', 'guest'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setGuideRoleFilter(r)}
                className={`min-h-[44px] px-2 border font-mono-num text-[10px] font-bold uppercase cursor-pointer ${
                  guideRoleFilter === r
                    ? 'bg-[#202124] text-white border-[#202124]'
                    : 'bg-white text-[#5F6368] border-[#DADCE0]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {/* Download Events Table */}
        {filteredGuideLogs.length > 0 && (
          <div className="px-2.5 py-1.5 bg-white border-b border-[#DADCE0] font-mono-num text-[10px] text-[#5F6368]">
            {pick({ vi: `Hiển thị ${Math.min(50, filteredGuideLogs.length)} / ${filteredGuideLogs.length} dòng khớp · ${guideDownloads.totalDownloads} lượt tải thật đã ghi`, en: `Showing ${Math.min(50, filteredGuideLogs.length)} of ${filteredGuideLogs.length} matching rows · ${guideDownloads.totalDownloads} real downloads recorded` })}
          </div>
        )}
        {filteredGuideLogs.length === 0 ? (
          <div className="p-4 text-xs text-[#5F6368]">
            {pick({ vi: 'Không có nhật ký tải User Guide nào khớp bộ lọc hiện tại.', en: 'No User Guide download logs match the current filter.' })}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px] font-mono">
              <thead>
                <tr className="border-b border-[#DADCE0] bg-[#F8F9FA] text-[10px] text-[#5F6368] uppercase">
                  <th className="py-1.5 px-2.5">{pick({ vi: 'Mã 8 ký tự', en: '8-Char Code' })}</th>
                  <th className="py-1.5 px-2.5">{pick({ vi: 'Vai trò hướng dẫn', en: 'Guide Role' })}</th>
                  <th className="py-1.5 px-2.5">{pick({ vi: 'Email / Sub người dùng', en: 'User Email / Sub' })}</th>
                  <th className="py-1.5 px-2.5">{pick({ vi: 'Định dạng', en: 'Format' })}</th>
                  <th className="py-1.5 px-2.5">{pick({ vi: 'Mốc thời gian (UTC)', en: 'Timestamp (UTC)' })}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DADCE0]">
                {filteredGuideLogs.slice(0, 50).map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#F8F9FA]">
                    <td className="py-1.5 px-2.5 font-bold text-[#202124] tabular-nums whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Download className="w-3 h-3 text-[#4285F4]" />
                        {entry.trackingCode}
                      </span>
                    </td>
                    <td className="py-1.5 px-2.5 uppercase font-bold whitespace-nowrap">
                      <span
                        style={{
                          color:
                            entry.guideRole === 'admin'
                              ? '#EA4335'
                              : entry.guideRole === 'paid'
                                ? '#137333'
                                : entry.guideRole === 'free'
                                  ? '#4285F4'
                                  : '#B06000',
                        }}
                      >
                        {entry.guideRole}
                      </span>
                    </td>
                    <td className="py-1.5 px-2.5 text-[#202124]">
                      <div>{entry.userEmail}</div>
                      <div className="text-[10px] text-[#5F6368]">
                        SUB {entry.userSub.slice(-10)} · {entry.userPlanTier}
                      </div>
                    </td>
                    <td className="py-1.5 px-2.5 uppercase text-[#5F6368] whitespace-nowrap">
                      {entry.format} · {entry.surface}
                      {entry.origin === 'local' && (
                        <span className="ml-1.5 px-1 py-px bg-[#F8F9FA] border border-[#DADCE0] text-[#5F6368]">
                          {pick({ vi: 'CỤC BỘ', en: 'LOCAL' })}
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 px-2.5 text-[#5F6368] tabular-nums whitespace-nowrap">
                      {entry.downloadedAt.slice(0, 19).replace('T', ' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Search Bar */}
      <div className="bg-white border border-[#DADCE0] p-2.5 flex items-center gap-2">
        <Search className="w-3.5 h-3.5 text-[#5F6368] shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={pick({ vi: 'Tìm người dùng theo email, tên hoặc Google sub ID…', en: 'Search user by email, name, or Google sub ID…' })}
          className="flex-1 text-xs text-[#202124] focus:outline-none"
        />
        <span className="text-[10px] font-mono text-[#5F6368] shrink-0">
          {filteredUsers.length} {pick({ vi: 'tài khoản', en: 'accounts' })}
        </span>
      </div>

      {/* Per-User API Entitlements, Keys & Admin Controls */}
      <div className="space-y-2">
        {filteredUsers.map((user) => {
          const override = apiOpsState.overrides[user.googleSub] ?? null;
          const entitlement = resolveEffectiveApiEntitlement(user.planTier, user.role, override);
          const usage = apiOpsState.usageBySub[user.googleSub];
          const reqs = usage?.requestsThisMonth ?? 0;
          const userKeys = apiOpsState.keys.filter((k) => k.googleSub === user.googleSub);
          const activeUserKeys = userKeys.filter((k) => k.status === 'active');
          const pct =
            entitlement.totalAvailableQuota > 0
              ? Math.min(100, Math.round((reqs / entitlement.totalAvailableQuota) * 100))
              : 0;
          const isEditing = editingSub === user.googleSub;

          return (
            <div
              key={user.id}
              className={`bg-white border p-3 space-y-2 ${
                entitlement.apiSuspended ? 'border-[#EA4335]' : 'border-[#DADCE0]'
              }`}
            >
              {/* User Header */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-[#202124]">{user.name}</span>
                    <span className="text-[11px] text-[#5F6368]">{user.email}</span>
                    <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono bg-[#F8F9FA] border border-[#DADCE0] text-[#202124]">
                      {user.planTier}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        entitlement.apiSuspended
                          ? 'bg-[#FCE8E6] text-[#EA4335]'
                          : entitlement.apiEnabled
                            ? 'bg-[#E6F4EA] text-[#137333]'
                            : 'bg-[#F8F9FA] text-[#5F6368]'
                      }`}
                    >
                      {entitlement.apiLabel}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-[#5F6368] mt-0.5">
                    Google SUB: {user.googleSub} • {pick({ vi: 'Tốc độ:', en: 'Rate:' })} {entitlement.rateLimitPerMinute}/min •
                    {pick({ vi: 'Hạn mức:', en: 'Quota:' })} {reqs.toLocaleString()} / {entitlement.totalAvailableQuota.toLocaleString()}{' '}
                    {entitlement.bonusCredits > 0
                      ? pick({ vi: `(+${entitlement.bonusCredits.toLocaleString()} tín dụng)`, en: `(+${entitlement.bonusCredits.toLocaleString()} credits)` })
                      : ''}
                  </div>
                </div>

                {/* Quick Admin Actions */}
                <div className="flex flex-wrap items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateUserApiOverride(user.googleSub, user.email, {
                        bonusCredits: (override?.bonusCredits ?? 0) + 100_000,
                        note: pick({ vi: 'Quản trị đã cấp +100K tín dụng API lũy tiến', en: 'Admin granted +100K rollover API credits' }),
                      });
                      onToast(pick({ vi: `Đã cấp +100.000 tín dụng API cho ${user.email}`, en: `Granted +100,000 API credits to ${user.email}` }));
                    }}
                    className="min-h-[44px] px-2 bg-[#E6F4EA] hover:bg-[#CEEAD6] border border-[#34A853] text-[#137333] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <PlusCircle className="w-3 h-3" /> +100K {pick({ vi: 'tín dụng', en: 'Credits' })}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      isEditing ? setEditingSub(null) : openOverrideEditor(user)
                    }
                    className="min-h-[44px] px-2 bg-white hover:bg-[#F8F9FA] border border-[#DADCE0] text-[#202124] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" /> {pick({ vi: 'Giới hạn', en: 'Limits' })}
                  </button>

                  {user.role !== 'admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextSuspended = !entitlement.apiSuspended;
                        onUpdateUserApiOverride(user.googleSub, user.email, {
                          apiSuspended: nextSuspended,
                          note: nextSuspended
                            ? pick({ vi: 'API bị Quản trị tạm khoá', en: 'API suspended by Admin' })
                            : pick({ vi: 'API được Quản trị mở lại', en: 'API re-enabled by Admin' }),
                        });
                        onToast(
                          pick({ vi: `${nextSuspended ? 'Đã tạm khoá' : 'Đã mở lại'} quyền API cho ${user.email}`, en: `${nextSuspended ? 'Suspended' : 'Re-enabled'} API access for ${user.email}` })
                        );
                      }}
                      className={`min-h-[44px] px-2 border text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                        entitlement.apiSuspended
                          ? 'bg-[#E6F4EA] border-[#34A853] text-[#137333]'
                          : 'bg-[#FCE8E6] border-[#EA4335] text-[#C5221F]'
                      }`}
                    >
                      {entitlement.apiSuspended ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" /> {pick({ vi: 'Mở lại API', en: 'Resume API' })}
                        </>
                      ) : (
                        <>
                          <Ban className="w-3 h-3" /> {pick({ vi: 'Khoá API', en: 'Suspend API' })}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Usage Meter Bar */}
              <div className="w-full h-[4px] bg-[#E8EAED]">
                <div
                  className={`h-full ${pct >= 90 ? 'bg-[#B06000]' : 'bg-[#4285F4]'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              {/* Add-On Pack Toggles */}
              <div className="flex flex-wrap items-center gap-1 text-[10px]">
                <span className="font-bold uppercase text-[#5F6368] mr-1">{pick({ vi: 'Gói mở rộng:', en: 'Add-Ons:' })}</span>
                {API_ADDON_PACKS.map((pack) => {
                  const hasPack = entitlement.activeAddOns.includes(pack.id);
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => handleToggleAddOn(user, pack.id)}
                      className={`px-1.5 py-0.5 border font-mono cursor-pointer ${
                        hasPack
                          ? 'bg-[#E8F0FE] border-[#4285F4] text-[#4285F4] font-bold'
                          : 'bg-[#F8F9FA] border-[#DADCE0] text-[#5F6368] hover:border-[#202124]'
                      }`}
                    >
                      {hasPack ? '✓ ' : '+ '}
                      {pack.name}
                    </button>
                  );
                })}
              </div>

              {/* Inline Quota / Rate Limit Override Form */}
              {isEditing && (
                <div className="bg-[#F8F9FA] border border-[#DADCE0] p-2.5 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#5F6368] mb-0.5">
                      {pick({ vi: 'Hạn mức tháng tuỳ chỉnh', en: 'Custom Monthly Quota' })}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={customQuotaInput}
                      onChange={(e) => setCustomQuotaInput(e.target.value)}
                      placeholder={pick({ vi: 'Mặc định theo gói', en: 'Default by plan' })}
                      className="w-full min-h-[44px] px-2 border border-[#DADCE0] bg-white font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#5F6368] mb-0.5">
                      {pick({ vi: 'Tốc độ tuỳ chỉnh (req/phút)', en: 'Custom Rate (req/min)' })}
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={customRateInput}
                      onChange={(e) => setCustomRateInput(e.target.value)}
                      placeholder={pick({ vi: 'Mặc định theo gói', en: 'Default by plan' })}
                      className="w-full min-h-[44px] px-2 border border-[#DADCE0] bg-white font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#5F6368] mb-0.5">
                      {pick({ vi: 'Ghi chú kiểm toán của Quản trị', en: 'Admin Audit Note' })}
                    </label>
                    <input
                      type="text"
                      value={overrideNoteInput}
                      onChange={(e) => setOverrideNoteInput(e.target.value)}
                      placeholder={pick({ vi: 'Lý do ghi đè', en: 'Reason for override' })}
                      className="w-full min-h-[44px] px-2 border border-[#DADCE0] bg-white text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleSaveCustomOverride(user)}
                      className="flex-1 min-h-[44px] bg-[#4285F4] text-white text-[11px] font-bold cursor-pointer"
                    >
                      {pick({ vi: 'Lưu', en: 'Save' })}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingSub(null)}
                      className="min-h-[44px] px-2 border border-[#DADCE0] bg-white text-[11px] font-semibold cursor-pointer"
                    >
                      {pick({ vi: 'Hủy', en: 'Cancel' })}
                    </button>
                  </div>
                </div>
              )}

              {/* User Active Keys + Force Revoke */}
              {activeUserKeys.length > 0 && (
                <div className="border-t border-[#DADCE0] pt-2 space-y-1">
                  {activeUserKeys.map((k) => (
                    <div
                      key={k.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#F8F9FA] px-2 py-1 border border-[#DADCE0]"
                    >
                      <div className="flex items-center gap-2 min-w-0 font-mono">
                        <KeyRound className="w-3 h-3 text-[#4285F4] shrink-0" />
                        <span className="font-semibold text-[#202124] truncate">{k.label}</span>
                        <span className="text-[#5F6368]">{k.keyPrefix}</span>
                        <span className="text-[10px] text-[#5F6368]">
                          ({k.requestCount.toLocaleString()} reqs)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onForceRevokeApiKey(k.id);
                          onToast(pick({ vi: `Đã ép thu hồi khoá ${k.keyPrefix}`, en: `Force-revoked key ${k.keyPrefix}` }));
                        }}
                        className="h-[22px] px-2 bg-white border border-[#EA4335] text-[#EA4335] hover:bg-[#FCE8E6] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" /> {pick({ vi: 'Ép thu hồi', en: 'Force Revoke' })}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Global API Activity & Audit Log */}
      <div className="bg-white border border-[#DADCE0]">
        <div className="px-3 py-2 border-b border-[#DADCE0] bg-[#F8F9FA] flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#202124]">
            <Activity className="w-3.5 h-3.5 text-[#4285F4]" />
            {pick({ vi: 'Nhật ký yêu cầu API & Kiểm toán', en: 'API Request & Audit Log' })}
          </div>
          <span className="text-[10px] font-mono text-[#5F6368]">
            {pick({ vi: `${Math.min(25, apiOpsState.logs.length)} sự kiện mới nhất`, en: `Latest ${Math.min(25, apiOpsState.logs.length)} events` })}
          </span>
        </div>

        {apiOpsState.logs.length === 0 ? (
          <div className="p-4 text-xs text-[#5F6368]">{pick({ vi: 'Chưa ghi nhận lượt gọi API nào.', en: 'No API traffic recorded yet.' })}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px] font-mono">
              <thead>
                <tr className="border-b border-[#DADCE0] bg-[#F8F9FA] text-[10px] text-[#5F6368] uppercase">
                  <th className="py-1.5 px-2">{pick({ vi: 'Trạng thái', en: 'Status' })}</th>
                  <th className="py-1.5 px-2">Endpoint</th>
                  <th className="py-1.5 px-2">{pick({ vi: 'Người dùng / Khoá', en: 'User / Key' })}</th>
                  <th className="py-1.5 px-2">Bytes</th>
                  <th className="py-1.5 px-2">{pick({ vi: 'Độ trễ', en: 'Latency' })}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DADCE0]">
                {apiOpsState.logs.slice(0, 25).map((log) => (
                  <tr key={log.id} className="hover:bg-[#F8F9FA]">
                    <td className="py-1.5 px-2">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-bold ${
                          log.statusCode < 300
                            ? 'bg-[#E6F4EA] text-[#137333]'
                            : log.statusCode === 429
                              ? 'bg-[#FEF7E0] text-[#B06000]'
                              : 'bg-[#FCE8E6] text-[#C5221F]'
                        }`}
                      >
                        {log.statusCode}
                      </span>
                    </td>
                    <td className="py-1.5 px-2 text-[#202124]">
                      <strong>{log.method}</strong> {log.endpoint}
                    </td>
                    <td className="py-1.5 px-2 text-[#5F6368]">
                      {log.userEmail} · {log.keyPrefix}
                    </td>
                    <td className="py-1.5 px-2 text-[#5F6368] tabular-nums">
                      {log.payloadBytes.toLocaleString()} B
                    </td>
                    <td className="py-1.5 px-2 text-[#5F6368] tabular-nums">{log.latencyMs} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
