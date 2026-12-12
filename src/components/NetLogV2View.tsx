import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SupportedLocale } from '../data/seoContent';
import { fetchNetLogTransactions, resetNetLogStats, saveNetLogCategory } from '../lib/netlogClient';
import {
  EMPTY_NETLOG_SUMMARY,
  NETLOG_CATEGORIES,
  NETLOG_CATEGORY_STYLES,
  type NetLogApiResponse,
  type NetLogSummary,
  type NetLogTransaction,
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

/** Max length for a free-text custom label typed via the 'Khác' (Other) flow. */
const CUSTOM_LABEL_MAX_LENGTH = 30;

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
type ReportPeriod = '7d' | '30d' | 'month' | 'all';

function parseNetLogDate(time: string): Date | null {
  const match = /^(\d{2})-(\d{2})-(\d{4})/.exec(time);
  if (!match) return null;
  const parsed = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Full timestamp (ms) from a NetLog time string; -Infinity when unparseable. */
function parseNetLogTimestamp(time: string): number {
  const match = /^(\d{2})-(\d{2})-(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(time);
  if (!match) return -Infinity;
  const ms = new Date(
    Number(match[3]),
    Number(match[2]) - 1,
    Number(match[1]),
    Number(match[4] ?? 0),
    Number(match[5] ?? 0),
    Number(match[6] ?? 0)
  ).getTime();
  return Number.isNaN(ms) ? -Infinity : ms;
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function formatDayMonth(date: Date): string {
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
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

  const [loadState, setLoadState] = useState<LoadState>('idle');
  const [data, setData] = useState<NetLogApiResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');
  const [searchText, setSearchText] = useState('');
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [labelSaved, setLabelSaved] = useState(false);
  const [customLabelOpen, setCustomLabelOpen] = useState(false);
  const [customLabelDraft, setCustomLabelDraft] = useState('');
  const labelSavedTimerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (labelSavedTimerRef.current !== null) window.clearTimeout(labelSavedTimerRef.current);
    },
    []
  );
  useEffect(() => {
    setLabelSaved(false);
    setCustomLabelOpen(false);
    setCustomLabelDraft('');
  }, [selectedTxId]);
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>('30d');
  const [baselineDraft, setBaselineDraft] = useState('');
  const [savingBaseline, setSavingBaseline] = useState(false);
  const [baselineError, setBaselineError] = useState('');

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

  // Keep the statement fresh without manual refresh: refetch every 60s
  // while the tab is visible, and immediately on regaining window focus.
  useEffect(() => {
    if (!isSignedIn || authLoading) return;
    const refetchIfVisible = () => {
      if (document.visibilityState === 'visible') setRefreshNonce((n) => n + 1);
    };
    const interval = window.setInterval(refetchIfVisible, 60000);
    window.addEventListener('focus', refetchIfVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refetchIfVisible);
    };
  }, [isSignedIn, authLoading, userEmail]);

  const summary: NetLogSummary = data?.summary ?? EMPTY_NETLOG_SUMMARY;
  const transactions = data?.transactions ?? [];
  const isLoading = loadState === 'loading';

  // Statistics baseline: KPI + report figures count from `statsSince` onward.
  // The ledger below still lists every transaction (nothing is deleted); a
  // fresh reset therefore shows 0 totals while history stays auditable.
  const statsSince = data?.statsSince ?? null;
  const statsSinceMs = useMemo(() => {
    if (!statsSince) return null;
    const ms = new Date(statsSince).getTime();
    return Number.isFinite(ms) ? ms : null;
  }, [statsSince]);
  const statsTransactions = useMemo(() => {
    if (!statsSinceMs) return transactions;
    // NetLog times have day precision (dd-MM-yyyy), so the baseline compares
    // whole local days: a reset mid-day includes that entire day.
    const sinceDay = startOfLocalDay(new Date(statsSinceMs)).getTime();
    return transactions.filter((tx) => {
      const date = parseNetLogDate(tx.time);
      return date ? startOfLocalDay(date).getTime() >= sinceDay : true;
    });
  }, [transactions, statsSinceMs]);
  const statsSummary: NetLogSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of statsTransactions) {
      if (tx.amount >= 0) income += tx.amount;
      else expense += Math.abs(tx.amount);
    }
    const net = income - expense;
    return {
      netBalance: net,
      totalIncome: income,
      totalExpense: expense,
      savingsRate: income > 0 ? Math.round((net / income) * 100) : 0,
      transactionCount: statsTransactions.length,
      lastSyncedAt: summary.lastSyncedAt,
    };
  }, [statsTransactions, summary.lastSyncedAt]);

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
  const selectedTx = transactions.find((tx) => tx.messageId === selectedTxId) ?? null;

  // Latest update: the 10 newest transactions across the whole ledger
  // (independent of the type filter/search below), newest first by the
  // full occurred timestamp. Labels shown are the manually tagged ones;
  // each row's badge derives from tx.category, so it updates the moment a
  // label is saved (optimistic state) in every place the tx is rendered.
  const latestTransactions = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => parseNetLogTimestamp(b.time) - parseNetLogTimestamp(a.time))
        .slice(0, 10),
    [transactions]
  );
  const categoryStyleFor = (category: string) => NETLOG_CATEGORY_STYLES[category] ?? NETLOG_CATEGORY_STYLES['Khác'];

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

  const applyCategory = async (txId: string, category: string) => {
    if (!data || savingCategory) return;
    const previous = data;
    setCategoryError('');
    setLabelSaved(false);
    setSavingCategory(true);
    setData({
      ...data,
      transactions: data.transactions.map((tx) => (tx.messageId === txId ? { ...tx, category } : tx)),
    });
    try {
      await saveNetLogCategory(txId, category);
      setLabelSaved(true);
      if (labelSavedTimerRef.current !== null) window.clearTimeout(labelSavedTimerRef.current);
      labelSavedTimerRef.current = window.setTimeout(() => setLabelSaved(false), 2600);
    } catch (err) {
      setData(previous);
      setCategoryError(err instanceof Error ? err.message : t('Không lưu được nhãn — thử lại sau.', 'Could not save the label — retry later.'));
    } finally {
      setSavingCategory(false);
    }
  };

  // 'Khác' (Other) opens a free-text input instead of saving immediately;
  // any other category saves on click and closes the custom input.
  const handleCategoryPick = (category: string) => {
    if (!selectedTx) return;
    if (category === 'Khác') {
      const existingCustom =
        selectedTx.category && !(NETLOG_CATEGORIES as readonly string[]).includes(selectedTx.category)
          ? selectedTx.category
          : '';
      setCustomLabelDraft(existingCustom);
      setCustomLabelOpen((open) => !open);
      return;
    }
    setCustomLabelOpen(false);
    void applyCategory(selectedTx.messageId, category);
  };
  const saveCustomLabel = () => {
    if (!selectedTx) return;
    const name = customLabelDraft.trim();
    if (!name) return;
    void applyCategory(selectedTx.messageId, name);
  };

  // Financial report: all figures are period-scoped and derived from the
  // signed transactions (post-baseline only), so every insight line is
  // reproducible math.
  const report = useMemo(() => {
    const today = startOfLocalDay(new Date());
    let anchorDay = today;
    let earliestDay: Date | null = null;
    const dated: { tx: NetLogTransaction; date: Date }[] = [];
    for (const tx of statsTransactions) {
      const date = parseNetLogDate(tx.time);
      if (!date) continue;
      dated.push({ tx, date });
      if (date > anchorDay) anchorDay = date;
      if (!earliestDay || date < earliestDay) earliestDay = date;
    }
    const anchor = startOfLocalDay(anchorDay);
    let periodStart: Date | null = null;
    if (reportPeriod === '7d') {
      periodStart = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 6);
    } else if (reportPeriod === '30d') {
      periodStart = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 29);
    } else if (reportPeriod === 'month') {
      periodStart = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    }
    const periodEnd = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + 1);

    let income = 0;
    let expense = 0;
    let txCount = 0;
    const byDay = new Map<string, { date: Date; income: number; expense: number }>();
    const byCategory = new Map<string, number>();
    for (const { tx, date } of dated) {
      if (periodStart && (date < periodStart || date >= periodEnd)) continue;
      txCount += 1;
      const amount = tx.amount;
      const dayKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      const day = byDay.get(dayKey) ?? { date: startOfLocalDay(date), income: 0, expense: 0 };
      if (amount >= 0) {
        income += amount;
        day.income += amount;
      } else {
        expense += Math.abs(amount);
        day.expense += Math.abs(amount);
        const category = tx.category || '';
        byCategory.set(category, (byCategory.get(category) ?? 0) + Math.abs(amount));
      }
      byDay.set(dayKey, day);
    }
    const net = income - expense;
    const savingsRate = income > 0 ? Math.round((net / income) * 100) : 0;
    const daily = [...byDay.values()].sort((a, b) => a.date.getTime() - b.date.getTime()).slice(-30);
    const dailyMaxAbs = daily.reduce((max, d) => Math.max(max, Math.abs(d.income - d.expense)), 0);
    let topKey = '';
    let topAmount = 0;
    for (const [key, amount] of byCategory) {
      if (amount > topAmount) {
        topKey = key;
        topAmount = amount;
      }
    }
    const topShare = expense > 0 ? Math.round((topAmount / expense) * 100) : 0;
    let daySpan = 1;
    if (reportPeriod === '7d') {
      daySpan = 7;
    } else if (reportPeriod === '30d') {
      daySpan = 30;
    } else if (reportPeriod === 'month') {
      daySpan = anchor.getDate();
    } else {
      const first = earliestDay ? startOfLocalDay(earliestDay) : anchor;
      daySpan = Math.max(1, Math.round((anchor.getTime() - first.getTime()) / 86400000) + 1);
    }
    const avgDailyExpense = expense > 0 ? Math.round(expense / Math.max(1, daySpan)) : 0;
    return {
      income,
      expense,
      net,
      savingsRate,
      txCount,
      daily,
      dailyMaxAbs,
      topKey,
      topAmount,
      topShare,
      avgDailyExpense,
      periodStart,
      anchor,
    };
  }, [statsTransactions, reportPeriod]);

  const reportPeriodLabel = report.periodStart
    ? `${formatDayMonth(report.periodStart)} – ${formatDayMonth(report.anchor)}`
    : t('Toàn bộ dữ liệu', 'All data');
  const reportPeriodTabs = [
    { id: '7d' as const, label: t('7 ngày', '7 days') },
    { id: '30d' as const, label: t('30 ngày', '30 days') },
    { id: 'month' as const, label: t('Tháng này', 'This month') },
    { id: 'all' as const, label: t('Tất cả', 'All') },
  ];
  const reportMaxScale = Math.max(report.income, report.expense);
  const reportBars = [
    {
      id: 'in',
      label: t('Thu vào', 'Income'),
      value: report.income,
      color: '#34C759',
      textColor: '#06351A',
      percent: reportMaxScale > 0 ? Math.round((report.income / reportMaxScale) * 100) : 0,
    },
    {
      id: 'out',
      label: t('Chi ra', 'Expenses'),
      value: report.expense,
      color: '#FF6B61',
      textColor: '#4A0E08',
      percent: reportMaxScale > 0 ? Math.round((report.expense / reportMaxScale) * 100) : 0,
    },
  ];
  const reportKpis = [
    { id: 'in', label: t('Thu vào', 'Income'), value: formatVnd(report.income), color: '#34A853' },
    { id: 'out', label: t('Chi ra', 'Expenses'), value: formatVnd(report.expense), color: '#EA4335' },
    {
      id: 'daily',
      label: t('Mỗi ngày', 'Daily'),
      value: `${formatVnd(report.avgDailyExpense)}${t('/ngày', '/day')}`,
      color: '#EA4335',
    },
    {
      id: 'net',
      label: t('Chênh lệch', 'Net'),
      value: formatSignedVnd(report.net),
      color: report.net >= 0 ? '#137333' : '#EA4335',
    },
    { id: 'rate', label: t('Tỷ lệ tiết kiệm', 'Savings rate'), value: `${report.savingsRate}%`, color: '#4285F4' },
  ];
  const topCategoryName = report.topKey || t('Chưa gắn nhãn', 'Unlabeled');
  const topCategoryStyle = categoryStyleFor(report.topKey || 'Khác');

  const adviceLines: { tone: 'good' | 'warn' | 'info'; text: string }[] = [];
  if (report.income <= 0) {
    adviceLines.push({
      tone: 'info',
      text: t(
        'Chưa có thu nhập trong kỳ nên chưa tính được tỷ lệ tiết kiệm.',
        'No income in this period, so the savings rate cannot be computed.'
      ),
    });
  } else if (report.savingsRate >= 20) {
    adviceLines.push({
      tone: 'good',
      text: t(
        `Tỷ lệ tiết kiệm ${report.savingsRate}% — vượt mốc an toàn 20%.`,
        `Savings rate ${report.savingsRate}% — above the healthy 20% mark.`
      ),
    });
  } else if (report.savingsRate >= 0) {
    adviceLines.push({
      tone: 'warn',
      text: t(
        `Tỷ lệ tiết kiệm ${report.savingsRate}% — nên hướng tới mốc 20%.`,
        `Savings rate ${report.savingsRate}% — aim for the 20% mark.`
      ),
    });
  } else {
    adviceLines.push({
      tone: 'warn',
      text: t(
        `Chi vượt thu ${formatVnd(-report.net)} trong kỳ — cần cân đối lại.`,
        `Spending exceeds income by ${formatVnd(-report.net)} this period — rebalance.`
      ),
    });
  }
  if (report.expense <= 0) {
    adviceLines.push({
      tone: 'info',
      text: t('Chưa có khoản chi nào trong kỳ.', 'No expenses in this period.'),
    });
  } else if (report.topShare >= 40) {
    adviceLines.push({
      tone: 'warn',
      text: t(
        `Danh mục ${topCategoryName} chiếm ${report.topShare}% tổng chi — nên rà soát lại.`,
        `${topCategoryName} accounts for ${report.topShare}% of expenses — review it.`
      ),
    });
  } else {
    adviceLines.push({
      tone: 'info',
      text: t(
        `Danh mục chi lớn nhất: ${topCategoryName} (${report.topShare}% tổng chi).`,
        `Largest expense category: ${topCategoryName} (${report.topShare}% of expenses).`
      ),
    });
  }
  if (report.expense <= 0) {
    adviceLines.push({
      tone: 'info',
      text: t('Chưa phát sinh chi tiêu trong kỳ.', 'No spending recorded in this period.'),
    });
  } else {
    adviceLines.push({
      tone: 'info',
      text: t(
        `Chi trung bình ${formatVnd(report.avgDailyExpense)}/ngày; 30 ngày tương đương ${formatVnd(report.avgDailyExpense * 30)}.`,
        `Average spend ${formatVnd(report.avgDailyExpense)}/day; about ${formatVnd(report.avgDailyExpense * 30)} per 30 days.`
      ),
    });
  }
  const adviceToneStyles = {
    good: { backgroundColor: '#E6F4EA', borderColor: '#A8DAB5', color: '#137333' },
    warn: { backgroundColor: '#FEF7E0', borderColor: '#FDE08D', color: '#B06000' },
    info: { backgroundColor: '#F8F9FA', borderColor: '#DADCE0', color: '#5F6368' },
  } as const;

  const kpis = [
    { id: 'net', label: t('Số dư hiện tại', 'Current balance'), value: formatVnd(statsSummary.netBalance), color: '#202124' },
    { id: 'in', label: t('Tổng thu', 'Total income'), value: formatVnd(statsSummary.totalIncome), color: '#34A853' },
    { id: 'out', label: t('Tổng chi', 'Total expenses'), value: formatVnd(statsSummary.totalExpense), color: '#EA4335' },
    {
      id: 'save',
      label: t('Tỷ lệ tiết kiệm', 'Savings rate'),
      value: `${statsSummary.savingsRate}%`,
      color: '#4285F4',
    },
  ];

  const applyStatsBaseline = async (since: string | null) => {
    if (savingBaseline) return;
    setSavingBaseline(true);
    setBaselineError('');
    try {
      const next = await resetNetLogStats(since);
      setData((prev) => (prev ? { ...prev, statsSince: next } : prev));
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      setBaselineError(
        err instanceof Error ? err.message : t('Không đặt lại được thống kê.', 'Could not reset statistics.')
      );
    } finally {
      setSavingBaseline(false);
    }
  };

  const resetFromDraft = () => {
    const parsed = baselineDraft ? new Date(baselineDraft) : new Date();
    if (Number.isNaN(parsed.getTime())) {
      setBaselineError(t('Mốc thời gian không hợp lệ.', 'Invalid baseline time.'));
      return;
    }
    void applyStatsBaseline(parsed.toISOString());
  };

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
            HS
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-bold leading-tight">{t('HSBC Sao Kê', 'HSBC Sao Kê')}</span>
            <span className="block text-[11px] leading-tight text-[#5F6368]">
              {t('HSBC Sao Kê Online — sao kê tự động từ email biến động số dư', 'HSBC Statement Online — automatic from balance-change emails')}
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
        {isSignedIn && (
          <section
            id="netlog-latest"
            aria-label={t('Cập nhật mới nhất', 'Latest update')}
            className="bg-white border border-[#DADCE0] scroll-mt-4 md:col-span-2 xl:col-span-3"
          >
            <h2 className="m-0 px-3.5 py-2.5 text-[13px] font-bold border-b border-[#DADCE0] flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-block h-[8px] w-[8px] shrink-0 bg-[#34A853]" />
              <span className="flex-1">{t('Cập nhật mới nhất', 'Latest update')}</span>
              {loadState === 'ready' && (
                <span className="text-[11px] font-medium text-[#5F6368]" style={MONO_STYLE}>
                  {latestTransactions.length} {t('gần nhất', 'latest')}
                </span>
              )}
            </h2>
            {isLoading ? (
              <div aria-hidden="true" className="px-3.5 py-3 space-y-2">
                <div className="h-[52px] bg-[#F1F3F4]" />
                <div className="h-[52px] bg-[#F1F3F4]" />
                <div className="h-[52px] bg-[#F1F3F4]" />
              </div>
            ) : loadState === 'ready' && latestTransactions.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-[#DADCE0]">
                {latestTransactions.map((tx) => {
                  const isIn = tx.type === 'IN';
                  const isSelected = selectedTxId === tx.messageId;
                  return (
                    <button
                      key={tx.messageId}
                      type="button"
                      onClick={() => {
                        setSelectedTxId((prev) => (prev === tx.messageId ? null : tx.messageId));
                        window.requestAnimationFrame(() =>
                          document.getElementById('netlog-label-picker')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                        );
                      }}
                      title={tx.rawContent}
                      aria-pressed={isSelected}
                      className={`bg-white min-w-0 px-3 py-2.5 text-left cursor-pointer ${isSelected ? 'bg-[#E8F0FE]' : 'hover:bg-[#F8F9FA]'}`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="inline-flex items-center justify-center min-w-[40px] h-[24px] px-1.5 bg-[#F8F9FA] border border-[#DADCE0] text-[11px] font-bold shrink-0"
                          style={MONO_STYLE}
                        >
                          {tx.bank}
                        </span>
                        <span className="flex-1 min-w-0 text-xs leading-snug truncate text-[#202124]">{tx.rawContent}</span>
                        <span
                          className="text-[13px] font-bold whitespace-nowrap shrink-0"
                          style={{ ...MONO_STYLE, color: isIn ? '#34A853' : '#EA4335' }}
                        >
                          {formatSignedVnd(tx.amount)}
                        </span>
                      </span>
                      <span className="mt-1 flex items-center gap-2">
                        <span className="text-[11px] text-[#5F6368] whitespace-nowrap overflow-hidden" style={MONO_STYLE}>
                          {tx.time}
                        </span>
                        <span className="ml-auto shrink-0">
                          {tx.category ? (
                            <span className="inline-block px-1.5 py-0.5 border text-[10px] font-bold" style={categoryStyleFor(tx.category)}>
                              {tx.category}
                            </span>
                          ) : (
                            <span className="inline-block px-1.5 py-0.5 border border-dashed border-[#DADCE0] bg-[#F8F9FA] text-[10px] font-bold text-[#5F6368]">
                              {t('+ Gắn nhãn', '+ Label')}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : loadState === 'ready' ? (
              <p className="m-0 px-3.5 py-3 text-[11px] leading-snug text-[#5F6368]">
                {t('Chưa có giao dịch nào', 'No transactions yet')}
              </p>
            ) : null}
          </section>
        )}
        <section
          id="netlog-summary"
          aria-label={t('Tổng quan', 'Summary')}
          className="bg-white border border-[#DADCE0] scroll-mt-4 order-1 xl:col-span-2"
        >
          <h2 className="m-0 px-3.5 py-2.5 text-[13px] font-bold border-b border-[#DADCE0]">
            {t('Tổng quan', 'Summary')}
          </h2>
          <div className="grid grid-cols-2 xl:grid-cols-2">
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

          {/* Statistics baseline — resets aggregate figures without deleting
              ledger rows. The ledger below keeps every transaction. */}
          <div className="border-t border-[#DADCE0] px-3.5 py-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#202124]">{t('Mốc thống kê', 'Statistics baseline')}</span>
              <span className="text-[11px] text-[#5F6368]" style={MONO_STYLE}>
                {statsSince
                  ? new Date(statsSince).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US', { hour12: false })
                  : t('Toàn bộ thời gian', 'All time')}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="datetime-local"
                value={baselineDraft}
                onChange={(event) => setBaselineDraft(event.target.value)}
                aria-label={t('Chọn mốc thời gian thống kê', 'Pick a statistics baseline time')}
                className="min-h-[44px] border border-[#DADCE0] bg-white px-2 text-xs focus:outline-none focus:border-[#4285F4]"
                style={MONO_STYLE}
              />
              <button
                type="button"
                onClick={resetFromDraft}
                disabled={savingBaseline}
                className="min-h-[44px] px-3 bg-[#4285F4] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {savingBaseline
                  ? t('Đang đặt lại…', 'Resetting…')
                  : baselineDraft
                    ? t('Đặt lại từ mốc này', 'Reset from this time')
                    : t('Đặt lại từ bây giờ', 'Reset from now')}
              </button>
              <button
                type="button"
                onClick={() => void applyStatsBaseline(null)}
                disabled={savingBaseline || !statsSince}
                className="min-h-[44px] px-3 bg-white border border-[#DADCE0] text-[#202124] text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {t('Xoá mốc (toàn bộ)', 'Clear baseline (all time)')}
              </button>
            </div>
            <p className="m-0 text-[10px] leading-relaxed text-[#5F6368]">
              {t(
                'Sổ giao dịch vẫn giữ đủ lịch sử; chỉ số liệu tổng hợp đếm từ mốc này.',
                'The ledger keeps full history; only aggregate figures count from this baseline.'
              )}
            </p>
            {baselineError && (
              <p className="m-0 text-[11px] font-semibold text-[#EA4335]" role="alert">{baselineError}</p>
            )}
          </div>
        </section>

        <section
          id="netlog-report"
          aria-label={t('Báo cáo tài chính', 'Financial report')}
          className="bg-white border border-[#DADCE0] scroll-mt-4 order-2 md:order-3 md:col-span-2 xl:col-span-3"
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3.5 py-2.5 border-b border-[#DADCE0]">
            <h2 className="m-0 text-[13px] font-bold flex-1">{t('Báo cáo tài chính', 'Financial report')}</h2>
            <span className="text-[11px] text-[#5F6368]" style={MONO_STYLE}>
              {reportPeriodLabel}
            </span>
          </div>

          <div className="px-3.5 pt-3">
            <div
              role="tablist"
              aria-label={t('Kỳ báo cáo', 'Report period')}
              className="flex border border-[#DADCE0] divide-x divide-[#DADCE0]"
            >
              {reportPeriodTabs.map((tab) => {
                const active = reportPeriod === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setReportPeriod(tab.id)}
                    className={`flex-1 min-w-0 whitespace-nowrap min-h-[40px] px-1 text-[11px] font-semibold cursor-pointer ${active ? 'bg-[#4285F4] text-white' : 'bg-white text-[#202124]'}`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 lg:grid-cols-5 gap-px bg-[#DADCE0] border-y border-[#DADCE0]">
            {reportKpis.map((kpi, index) => (
              <div
                key={kpi.id}
                className={`bg-white h-[76px] min-w-0 px-3.5 py-3 ${index === reportKpis.length - 1 ? 'col-span-2 lg:col-span-1' : ''}`}
              >
                <div className="text-[11px] font-medium text-[#5F6368]">{kpi.label}</div>
                {isLoading ? (
                  <div aria-hidden="true" className="mt-1.5 h-[26px] w-24 bg-[#F1F3F4]" />
                ) : (
                  <div
                    title={kpi.value}
                    className="mt-1 text-[13px] sm:text-[14px] lg:text-[15px] font-bold leading-tight whitespace-nowrap overflow-hidden"
                    style={{ ...MONO_STYLE, color: kpi.color }}
                  >
                    {kpi.value}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3">
            <div className="p-3.5 space-y-4 border-b border-[#DADCE0] lg:border-b-0 lg:border-r lg:col-span-2">
              <div>
                <h3 className="m-0 mb-2 text-[12px] font-bold">{t('Thu vào vs Chi ra', 'Income vs expenses')}</h3>
                <div className="space-y-2">
                  {reportBars.map((bar) => (
                    <div
                      key={bar.id}
                      className="grid grid-cols-[56px_1fr_auto] sm:grid-cols-[64px_1fr_auto] items-center gap-2"
                    >
                      <span className="text-[11px] font-semibold text-[#5F6368]">{bar.label}</span>
                      <div className="h-7 bg-[#F1F3F4]" aria-hidden="true">
                        <div className="h-7" style={{ width: `${bar.percent}%`, backgroundColor: bar.color }} />
                      </div>
                      <span
                        className="text-right text-[11px] sm:text-[12px] font-bold whitespace-nowrap"
                        style={{ ...MONO_STYLE, color: bar.textColor }}
                      >
                        {formatVnd(bar.value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="m-0 mb-2 text-[12px] font-bold">{t('Dòng tiền theo ngày', 'Daily cash flow')}</h3>
                {report.daily.length === 0 ? (
                  <div className="h-[110px] flex items-center justify-center px-4">
                    <p className="m-0 text-xs text-[#5F6368] text-center">
                      {t('Chưa có giao dịch nào trong kỳ', 'No transactions in this period')}
                    </p>
                  </div>
                ) : (
                  <div className="h-[110px] flex items-end gap-1 overflow-x-auto pb-1">
                    {report.daily.map((day) => {
                      const dayNet = day.income - day.expense;
                      const height =
                        report.dailyMaxAbs > 0
                          ? Math.max(6, Math.round((Math.abs(dayNet) / report.dailyMaxAbs) * 72))
                          : 6;
                      return (
                        <div
                          key={day.date.getTime()}
                          title={`${formatDayMonth(day.date)}: +${formatVnd(day.income)} / -${formatVnd(day.expense)}`}
                          className="flex-1 min-w-[30px] flex flex-col items-center gap-1"
                        >
                          <div className="w-full h-[72px] flex items-end justify-center">
                            <div
                              className="w-full max-w-[24px]"
                              style={{ height, backgroundColor: dayNet >= 0 ? '#34A853' : '#EA4335' }}
                            />
                          </div>
                          <span className="text-[10px] text-[#5F6368] whitespace-nowrap" style={MONO_STYLE}>
                            {formatDayMonth(day.date)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="p-3.5 space-y-4">
              <div>
                <h3 className="m-0 mb-2 text-[12px] font-bold">
                  {t('Danh mục chi lớn nhất', 'Top spending category')}
                </h3>
                {report.expense <= 0 ? (
                  <p className="m-0 text-[11px] leading-snug text-[#5F6368]">
                    {t('Chưa có khoản chi nào trong kỳ.', 'No expenses in this period.')}
                  </p>
                ) : (
                  <div className="border border-[#DADCE0] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-block px-1.5 py-0.5 border text-[10px] font-bold"
                        style={topCategoryStyle}
                      >
                        {topCategoryName}
                      </span>
                      <span className="text-[13px] font-bold" style={MONO_STYLE}>
                        {formatVnd(report.topAmount)}
                      </span>
                    </div>
                    <div className="mt-2 h-[4px] bg-[#F1F3F4]" aria-hidden="true">
                      <div
                        className="h-[4px]"
                        style={{ width: `${report.topShare}%`, backgroundColor: topCategoryStyle.color }}
                      />
                    </div>
                    <p className="m-0 mt-1.5 text-[11px] text-[#5F6368]" style={MONO_STYLE}>
                      {report.topShare}% {t('tổng chi trong kỳ', 'of period expenses')}
                    </p>
                  </div>
                )}
              </div>

              <div>
                <h3 className="m-0 mb-2 text-[12px] font-bold">{t('Gợi ý thông minh', 'Smart insights')}</h3>
                <ul className="m-0 p-0 list-none space-y-1.5">
                  {adviceLines.map((line, index) => {
                    const tone = adviceToneStyles[line.tone];
                    return (
                      <li
                        key={line.text}
                        className="flex items-start gap-2 border px-2 py-1.5"
                        style={{ backgroundColor: tone.backgroundColor, borderColor: tone.borderColor }}
                      >
                        <span
                          className="inline-flex items-center justify-center w-[16px] h-[16px] shrink-0 mt-[1px] bg-white text-[10px] font-bold"
                          style={{ ...MONO_STYLE, color: tone.color }}
                        >
                          {index + 1}
                        </span>
                        <span className="text-[11px] leading-snug" style={{ color: tone.color }}>
                          {line.text}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section
          id="netlog-ledger"
          aria-label={t('Sổ giao dịch', 'Transaction ledger')}
          className="bg-white border border-[#DADCE0] scroll-mt-4 order-4 md:col-span-2 xl:col-span-3"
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
              <p className="m-0 text-[11px] leading-snug text-[#5F6368]">
                {t('Chạm vào một giao dịch để gắn nhãn phân loại', 'Tap a transaction to label it')}
              </p>
            </div>
          )}
          {selectedTx && isSignedIn && (
            <div id="netlog-label-picker" className="px-3.5 py-2.5 border-b border-[#DADCE0] scroll-mt-4">
              <div className="text-[11px] font-semibold mb-1.5">
                {t('Gắn nhãn cho giao dịch đã chọn', 'Label the selected transaction')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {NETLOG_CATEGORIES.map((category) => {
                  const hasCustomLabel =
                    !!selectedTx.category &&
                    !(NETLOG_CATEGORIES as readonly string[]).includes(selectedTx.category);
                  const active =
                    category === 'Khác'
                      ? customLabelOpen || selectedTx.category === 'Khác' || hasCustomLabel
                      : selectedTx.category === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      disabled={savingCategory}
                      onClick={() => handleCategoryPick(category)}
                      style={{
                        ...categoryStyleFor(category),
                        border: active ? `2px solid ${categoryStyleFor(category).color}` : `1px solid ${categoryStyleFor(category).borderColor}`,
                        fontWeight: active ? 700 : 600,
                      }}
                      className="min-h-[36px] px-2.5 text-[11px] cursor-pointer disabled:opacity-60"
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
              {customLabelOpen && (
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="text"
                    value={customLabelDraft}
                    maxLength={CUSTOM_LABEL_MAX_LENGTH}
                    onChange={(event) => setCustomLabelDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        saveCustomLabel();
                      }
                    }}
                    placeholder={t('Nhập tên nhãn…', 'Type a label name…')}
                    aria-label={t('Tên nhãn tùy chỉnh', 'Custom label name')}
                    autoFocus
                    className="flex-1 min-w-0 h-[40px] px-2.5 border border-[#DADCE0] bg-white text-xs text-[#202124] focus:outline-none focus:border-[#4285F4] disabled:opacity-60"
                  />
                  <span className="text-[10px] text-[#5F6368] whitespace-nowrap shrink-0" style={MONO_STYLE}>
                    {customLabelDraft.length}/{CUSTOM_LABEL_MAX_LENGTH}
                  </span>
                  <button
                    type="button"
                    disabled={!customLabelDraft.trim() || savingCategory}
                    onClick={saveCustomLabel}
                    className="min-h-[40px] px-3 bg-[#4285F4] text-white text-[11px] font-bold cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    {t('Lưu', 'Save')}
                  </button>
                </div>
              )}
              {labelSaved && !categoryError && (
                <div
                  role="status"
                  className="mt-2 flex items-center gap-2 border px-2.5 py-2 bg-[#E6F4EA] border-[#A8DAB5] text-[#137333] text-[11px] font-bold"
                >
                  <span aria-hidden="true" className="inline-flex items-center justify-center w-[16px] h-[16px] shrink-0 bg-white text-[10px]" style={MONO_STYLE}>
                    ✓
                  </span>
                  {t('Đã lưu nhãn thành công', 'Label saved successfully')}
                </div>
              )}
              {categoryError && (
                <p role="alert" className="m-0 mt-1.5 text-[11px] leading-snug text-[#EA4335]">
                  {categoryError}
                </p>
              )}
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
                  onClick={() => setSelectedTxId((prev) => (prev === tx.messageId ? null : tx.messageId))}
                  title={t('Chạm để gắn nhãn phân loại', 'Tap to label this transaction')}
                  style={{ borderLeft: selectedTxId === tx.messageId ? '3px solid #4285F4' : '3px solid transparent' }}
                  className={`flex items-start gap-2.5 px-3.5 py-2.5 border-b border-[#DADCE0] last:border-b-0 cursor-pointer ${selectedTxId === tx.messageId ? 'bg-[#E8F0FE]' : 'hover:bg-[#F8F9FA]'}`}
                >
                  <span className="inline-flex items-center justify-center min-w-[40px] h-[24px] px-1.5 bg-[#F8F9FA] border border-[#DADCE0] text-[11px] font-bold shrink-0" style={MONO_STYLE}>
                    {tx.bank}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs leading-snug break-words">{tx.rawContent}</span>
                    <span className="block mt-0.5 text-[11px] text-[#5F6368]" style={MONO_STYLE}>
                      {tx.time}
                    </span>
                    {tx.category && (
                      <span
                        style={categoryStyleFor(tx.category)}
                        className="inline-block mt-1 px-1.5 py-0.5 border text-[10px] font-bold"
                      >
                        {tx.category}
                      </span>
                    )}
                  </span>
                  <span className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      className="text-[13px] font-bold"
                      style={{ ...MONO_STYLE, color: tx.amount > 0 ? '#34A853' : '#EA4335' }}
                    >
                      {formatSignedVnd(tx.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTxId(tx.messageId);
                      }}
                      aria-label={t('Gắn nhãn giao dịch này', 'Label this transaction')}
                      className="min-h-[32px] px-2 bg-white border border-[#DADCE0] text-[11px] font-semibold text-[#202124] cursor-pointer"
                    >
                      {tx.category ? tx.category : t('+ Gắn nhãn', '+ Label')}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          id="netlog-sync"
          aria-label={t('Đồng bộ & Tài khoản', 'Sync & Account')}
          className="bg-white border border-[#DADCE0] order-3 md:order-2 scroll-mt-4"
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

      <p className="px-4 pb-3 text-center text-[11px] leading-snug text-[#5F6368]">
        {t(
          'Ứng dụng cá nhân để theo dõi sao kê, không liên kết với HSBC.',
          'Personal statement tracker, not affiliated with HSBC.'
        )}
      </p>

      <nav
        aria-label="NetLog"
        className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-[#DADCE0] flex"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <a
          href="#netlog-summary"
          className="flex-1 min-h-[44px] inline-flex items-center justify-center text-[11px] font-semibold text-[#202124] no-underline"
        >
          {t('Tổng quan', 'Summary')}
        </a>
        <a
          href="#netlog-report"
          className="flex-1 min-h-[44px] inline-flex items-center justify-center text-[11px] font-semibold text-[#5F6368] no-underline border-l border-[#DADCE0]"
        >
          {t('Báo cáo', 'Report')}
        </a>
        <a
          href="#netlog-ledger"
          className="flex-1 min-h-[44px] inline-flex items-center justify-center text-[11px] font-semibold text-[#5F6368] no-underline border-l border-[#DADCE0]"
        >
          {t('Giao dịch', 'Transactions')}
        </a>
        <a
          href="#netlog-sync"
          className="flex-1 min-h-[44px] inline-flex items-center justify-center text-[11px] font-semibold text-[#5F6368] no-underline border-l border-[#DADCE0]"
        >
          {t('Đồng bộ', 'Sync')}
        </a>
      </nav>
    </div>
  );
};
