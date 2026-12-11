import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { SupportedLocale } from '../data/seoContent';
import { fetchNetLogTransactions } from '../lib/netlogClient';
import {
  EMPTY_NETLOG_SUMMARY,
  type NetLogApiResponse,
  type NetLogSummary,
} from '../types/netlog';

interface NetLogV2ViewProps {
  locale?: SupportedLocale;
  onBackToWorkspace?: () => void;
  isSignedIn?: boolean;
  authLoading?: boolean;
  userName?: string | null;
  userEmail?: string | null;
  planTier?: string | null;
  onSignInGoogle?: () => void;
  onOpenPricing?: () => void;
  onRefreshEntitlement?: () => void;
}

const MONO_STYLE: React.CSSProperties = {
  fontFamily: '"JetBrains Mono", monospace',
  fontVariantNumeric: 'tabular-nums',
};

function formatVnd(value: number): string {
  return `${value.toLocaleString('en-US')} ₫`;
}

function formatSignedVnd(value: number): string {
  let sign = '';
  if (value > 0) sign = '+';
  if (value < 0) sign = '-';
  return `${sign}${Math.abs(value).toLocaleString('en-US')} ₫`;
}

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

export const NetLogV2View: React.FC<NetLogV2ViewProps> = ({
  locale = 'vi',
  onBackToWorkspace,
  isSignedIn = false,
  authLoading = false,
  userName,
  userEmail,
  planTier,
  onSignInGoogle,
  onOpenPricing,
  onRefreshEntitlement,
}) => {
  const t = (vi: string, en: string) => (locale === 'vi' ? vi : en);

  const [loadState, setLoadState] = useState<LoadState>('idle');
  const [data, setData] = useState<NetLogApiResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');
  const [searchText, setSearchText] = useState('');

  const refreshedEntitlementForRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isSignedIn || !onRefreshEntitlement) return;
    const key = userEmail || 'signed-in';
    if (refreshedEntitlementForRef.current === key) return;
    refreshedEntitlementForRef.current = key;
    onRefreshEntitlement();
  }, [isSignedIn, userEmail, onRefreshEntitlement]);

  const load = useCallback(async () => {
    setLoadState('loading');
    setErrorMessage('');
    try {
      const result = await fetchNetLogTransactions({ type: 'ALL', limit: 200 });
      setData(result);
      setLoadState('ready');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t('Không tải được dữ liệu NetLog.', 'Could not load NetLog data.'));
      setLoadState('error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isSignedIn || authLoading) return;
    void load();
  }, [isSignedIn, authLoading, userEmail, refreshNonce, load]);

  const summary: NetLogSummary = data?.summary ?? EMPTY_NETLOG_SUMMARY;
  const transactions = data?.transactions ?? [];
  const isLoading = loadState === 'loading';

  const searchNeedle = searchText.trim().toLowerCase();
  const filteredTransactions = transactions.filter((tx) => {
    if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
    if (
      searchNeedle &&
      tx.rawContent.toLowerCase().indexOf(searchNeedle) === -1 &&
      tx.bank.toLowerCase().indexOf(searchNeedle) === -1
    ) {
      return false;
    }
    return true;
  });
  const filterTabs = [
    { id: 'ALL' as const, label: t('Tất cả', 'All') },
    { id: 'IN' as const, label: t('Tiền vào (+)', 'Money in (+)') },
    { id: 'OUT' as const, label: t('Tiền ra (-)', 'Money out (-)') },
  ];

  const planLabel = !isSignedIn
    ? '—'
    : !planTier || planTier === 'Free'
      ? t('Miễn phí', 'Free')
      : planTier;

  const connectionLabel = authLoading || isLoading
    ? t('Đang kết nối…', 'Connecting…')
    : !isSignedIn
      ? '—'
      : loadState === 'error'
        ? t('Lỗi kết nối', 'Connection error')
        : data?.configured === false
          ? t('Chưa cấu hình', 'Not configured')
          : t('Đã kết nối', 'Connected');

  const kpis = [
    { id: 'net', label: t('Số dư ròng', 'Net balance'), value: formatVnd(summary.netBalance), color: '#202124' },
    { id: 'in', label: t('Tổng thu', 'Total income'), value: formatVnd(summary.totalIncome), color: '#34A853' },
    { id: 'out', label: t('Tổng chi', 'Total expenses'), value: formatVnd(summary.totalExpense), color: '#EA4335' },
    {
      id: 'save',
      label: t('Tỷ lệ tiết kiệm', 'Savings rate'),
      value: `${summary.savingsRate}%`,
      color: '#4285F4',
    },
  ];

  return (
    <div
      className="min-h-[100dvh] bg-[#F8F9FA] text-[#202124] pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0"
      style={{ fontFamily: '"Be Vietnam Pro", sans-serif' }}
    >
      <header className="bg-white border-b border-[#DADCE0]">
        <div className="h-[3px] w-full bg-[#4285F4]" />
        <div className="flex items-center gap-2.5 px-3 sm:px-4 h-[52px]">
          <span
            aria-hidden="true"
            className="inline-flex items-center justify-center w-[28px] h-[28px] shrink-0 bg-[#4285F4] text-white text-[12px] font-bold"
            style={MONO_STYLE}
          >
            NL
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-bold leading-tight">NetLog</span>
            <span className="block text-[11px] leading-tight text-[#5F6368]">
              {t('Quản lý tài chính cá nhân', 'Personal finance management')}
            </span>
          </span>
          <span className="ml-auto" />
          {isSignedIn && (userName || userEmail) && (
            <span className="hidden sm:block min-w-0 text-right shrink-0">
              <span className="block text-[12px] font-semibold leading-tight truncate max-w-[180px]">
                {userName || userEmail}
              </span>
              {userName && userEmail && (
                <span className="block text-[11px] leading-tight text-[#5F6368] truncate max-w-[180px]">{userEmail}</span>
              )}
            </span>
          )}
          {onBackToWorkspace && (
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="min-h-[44px] px-3 bg-white border border-[#DADCE0] text-xs font-semibold cursor-pointer shrink-0"
            >
              {t('Mở Workspace', 'Open Workspace')}
            </button>
          )}
        </div>
      </header>

      <main className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 p-3 sm:p-4 items-start">
        <section
          id="netlog-summary"
          aria-label={t('Tổng quan', 'Summary')}
          className="bg-white border border-[#DADCE0] scroll-mt-4"
        >
          <h2 className="m-0 px-3.5 py-2.5 text-[13px] font-bold border-b border-[#DADCE0]">
            {t('Tổng quan', 'Summary')}
          </h2>
          <div className="grid grid-cols-2 xl:grid-cols-1">
            {kpis.map((kpi) => (
              <div key={kpi.id} className="h-[76px] px-3.5 py-3 border-b border-r border-[#DADCE0] last:border-b-0">
                <div className="text-[11px] font-medium text-[#5F6368]">{kpi.label}</div>
                {isLoading ? (
                  <div aria-hidden="true" className="mt-1.5 h-[26px] w-24 bg-[#F1F3F4]" />
                ) : (
                  <div className="mt-1 text-[16px] xl:text-[15px] font-bold leading-tight whitespace-nowrap overflow-hidden" style={{ ...MONO_STYLE, color: kpi.color }}>
                    {kpi.value}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section
          id="netlog-ledger"
          aria-label={t('Sổ giao dịch', 'Transaction ledger')}
          className="bg-white border border-[#DADCE0] scroll-mt-4"
        >
          <h2 className="m-0 px-3.5 py-2.5 text-[13px] font-bold border-b border-[#DADCE0]">
            {t('Sổ giao dịch', 'Transaction ledger')}
          </h2>
          {isSignedIn && loadState !== 'error' && (
            <div className="px-3.5 pt-3 pb-2.5 border-b border-[#DADCE0]">
              <div className="flex border border-[#DADCE0] divide-x divide-[#DADCE0]" role="tablist" aria-label={t('Bộ lọc giao dịch', 'Transaction filter')}>
                {filterTabs.map((tab) => {
                  const active = typeFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      disabled={isLoading}
                      onClick={() => setTypeFilter(tab.id)}
                      className={`flex-1 min-h-[40px] px-2 text-[12px] font-semibold cursor-pointer disabled:opacity-60 ${active ? 'bg-[#4285F4] text-white' : 'bg-white text-[#202124]'}`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
              <input
                type="search"
                value={searchText}
                disabled={isLoading}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={t('Tìm trong nội dung giao dịch…', 'Search transaction content…')}
                aria-label={t('Tìm trong nội dung giao dịch', 'Search transaction content')}
                className="mt-2 w-full h-[44px] px-3 bg-white border border-[#DADCE0] text-xs text-[#202124] outline-none focus:border-[#4285F4] disabled:opacity-60"
              />
              <div className="h-5 mt-1 text-[11px] text-[#5F6368]" style={MONO_STYLE} aria-live="polite">
                {loadState === 'ready' && (typeFilter !== 'ALL' || searchNeedle)
                  ? `${filteredTransactions.length} / ${transactions.length}`
                  : ''}
              </div>
            </div>
          )}
          {loadState === 'error' && !isLoading ? (
            <div role="alert" className="m-3 border border-[#EA4335] border-l-[3px] px-3.5 py-3">
              <p className="m-0 text-xs leading-relaxed text-[#202124]">{errorMessage}</p>
              <button
                type="button"
                onClick={() => setRefreshNonce((n) => n + 1)}
                className="mt-2.5 min-h-[44px] px-3 bg-[#4285F4] text-white text-xs font-bold cursor-pointer"
              >
                {t('Thử lại', 'Retry')}
              </button>
            </div>
          ) : isLoading ? (
            <div aria-hidden="true" className="min-h-[240px] px-3.5 py-3 space-y-2.5">
              <div className="h-[52px] bg-[#F1F3F4]" />
              <div className="h-[52px] bg-[#F1F3F4]" />
              <div className="h-[52px] bg-[#F1F3F4]" />
            </div>
          ) : transactions.length === 0 ? (
            <div className="min-h-[240px] flex items-center justify-center px-4">
              <p className="m-0 text-xs text-[#5F6368] text-center">{t('Chưa có giao dịch nào', 'No transactions yet')}</p>
            </div>
          ) : filteredTransactions.length === 0 ? (
            <div className="min-h-[240px] flex items-center justify-center px-4">
              <p className="m-0 text-xs text-[#5F6368] text-center">
                {t('Không tìm thấy giao dịch phù hợp', 'No matching transactions')}
              </p>
            </div>
          ) : (
            <ul className="m-0 p-0 list-none max-h-[560px] overflow-y-auto">
              {filteredTransactions.map((tx) => (
                <li
                  key={tx.messageId}
                  className="flex items-start gap-2.5 px-3.5 py-2.5 border-b border-[#DADCE0] last:border-b-0"
                >
                  <span className="inline-flex items-center justify-center min-w-[40px] h-[24px] px-1.5 bg-[#F8F9FA] border border-[#DADCE0] text-[11px] font-bold shrink-0" style={MONO_STYLE}>
                    {tx.bank}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs leading-snug break-words">{tx.rawContent}</span>
                    <span className="block mt-0.5 text-[11px] text-[#5F6368]" style={MONO_STYLE}>
                      {tx.time}
                    </span>
                  </span>
                  <span
                    className="text-[13px] font-bold shrink-0"
                    style={{ ...MONO_STYLE, color: tx.amount > 0 ? '#34A853' : '#EA4335' }}
                  >
                    {formatSignedVnd(tx.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          id="netlog-sync"
          aria-label={t('Đồng bộ & Tài khoản', 'Sync & Account')}
          className="bg-white border border-[#DADCE0] md:col-span-2 xl:col-span-1 scroll-mt-4"
        >
          <h2 className="m-0 px-3.5 py-2.5 text-[13px] font-bold border-b border-[#DADCE0]">
            {t('Đồng bộ & Tài khoản', 'Sync & Account')}
          </h2>
          <div className="px-3.5 py-3 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-3 min-h-[32px]">
              <span className="font-medium text-[#5F6368]">{t('Kết nối dữ liệu', 'Data connection')}</span>
              <span className="font-semibold">{connectionLabel}</span>
            </div>
            <div className="flex items-center justify-between gap-3 min-h-[32px] border-t border-[#DADCE0] pt-2.5">
              <span className="font-medium text-[#5F6368]">{t('Đồng bộ lần cuối', 'Last synced')}</span>
              <span className="font-semibold text-right" style={MONO_STYLE}>
                {summary.lastSyncedAt || '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 min-h-[32px] border-t border-[#DADCE0] pt-2.5">
              <span className="font-medium text-[#5F6368]">{t('Tài khoản', 'Account')}</span>
              <span className="font-semibold truncate">
                {authLoading
                  ? t('Đang tải…', 'Loading…')
                  : isSignedIn
                    ? userName || userEmail || t('Đã đăng nhập', 'Signed in')
                    : t('Chưa đăng nhập', 'Not signed in')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 min-h-[32px] border-t border-[#DADCE0] pt-2.5">
              <span className="font-medium text-[#5F6368]">{t('Gói hiện tại', 'Current plan')}</span>
              <span className="font-semibold" style={MONO_STYLE}>
                {planLabel}
              </span>
            </div>
            <div className="border-t border-[#DADCE0] pt-3 space-y-2">
              {authLoading ? (
                <div aria-hidden="true" className="h-[44px] bg-[#F1F3F4]" />
              ) : isSignedIn ? (
                <>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => setRefreshNonce((n) => n + 1)}
                    className="w-full min-h-[44px] bg-[#4285F4] text-white text-[13px] font-bold cursor-pointer disabled:opacity-60"
                  >
                    {isLoading ? t('Đang đồng bộ…', 'Syncing…') : t('Làm mới / Đồng bộ', 'Refresh / Sync')}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenPricing}
                    className="w-full min-h-[44px] bg-white border border-[#4285F4] text-[#4285F4] text-[13px] font-bold cursor-pointer"
                  >
                    {planTier && planTier !== 'Free'
                      ? t('Quản lý gói', 'Manage plan')
                      : t('Nâng cấp Pro', 'Upgrade to Pro')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  className="w-full min-h-[44px] bg-[#4285F4] text-white text-[13px] font-bold cursor-pointer"
                >
                  {t('Đăng nhập bằng Google', 'Sign in with Google')}
                </button>
              )}
            </div>
          </div>
        </section>
      </main>

      <nav
        aria-label="NetLog"
        className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-[#DADCE0] flex"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <a
          href="#netlog-summary"
          className="flex-1 min-h-[44px] inline-flex items-center justify-center text-xs font-semibold text-[#202124] no-underline"
        >
          {t('Tổng quan', 'Summary')}
        </a>
        <a
          href="#netlog-ledger"
          className="flex-1 min-h-[44px] inline-flex items-center justify-center text-xs font-semibold text-[#5F6368] no-underline border-x border-[#DADCE0]"
        >
          {t('Giao dịch', 'Transactions')}
        </a>
        <a
          href="#netlog-sync"
          className="flex-1 min-h-[44px] inline-flex items-center justify-center text-xs font-semibold text-[#5F6368] no-underline"
        >
          {t('Đồng bộ', 'Sync')}
        </a>
      </nav>
    </div>
  );
};
