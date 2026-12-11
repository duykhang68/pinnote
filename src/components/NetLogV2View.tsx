import React, { useEffect, useRef } from 'react';
import type { SupportedLocale } from '../data/seoContent';
import { EMPTY_NETLOG_SUMMARY } from '../types/netlog';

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
  const sum = EMPTY_NETLOG_SUMMARY;

  const refreshedForRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isSignedIn || !onRefreshEntitlement) return;
    const key = userEmail || 'signed-in';
    if (refreshedForRef.current === key) return;
    refreshedForRef.current = key;
    onRefreshEntitlement();
  }, [isSignedIn, userEmail, onRefreshEntitlement]);

  const planLabel = !isSignedIn
    ? '—'
    : !planTier || planTier === 'Free'
      ? t('Miễn phí', 'Free')
      : planTier;

  const kpis = [
    { id: 'net', label: t('Số dư ròng', 'Net balance'), value: formatVnd(sum.netBalance), color: '#202124' },
    { id: 'in', label: t('Tổng thu', 'Total income'), value: formatVnd(sum.totalIncome), color: '#34A853' },
    { id: 'out', label: t('Tổng chi', 'Total expenses'), value: formatVnd(sum.totalExpense), color: '#EA4335' },
    {
      id: 'save',
      label: t('Tỷ lệ tiết kiệm', 'Savings rate'),
      value: `${sum.savingsRate}%`,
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
                <div className="mt-1 text-[17px] font-bold leading-tight" style={{ ...MONO_STYLE, color: kpi.color }}>
                  {kpi.value}
                </div>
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
          <div className="min-h-[240px] flex items-center justify-center px-4">
            <p className="m-0 text-xs text-[#5F6368] text-center">{t('Chưa có giao dịch nào', 'No transactions yet')}</p>
          </div>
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
              <span className="font-semibold">{t('Chưa cấu hình', 'Not configured')}</span>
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
            <div className="border-t border-[#DADCE0] pt-3">
              {authLoading ? (
                <div aria-hidden="true" className="h-[44px] bg-[#F1F3F4]" />
              ) : isSignedIn ? (
                <button
                  type="button"
                  onClick={onOpenPricing}
                  className="w-full min-h-[44px] bg-[#4285F4] text-white text-[13px] font-bold cursor-pointer"
                >
                  {planTier && planTier !== 'Free'
                    ? t('Quản lý gói', 'Manage plan')
                    : t('Nâng cấp Pro', 'Upgrade to Pro')}
                </button>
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
