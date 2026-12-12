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
const CUSTOM_LABEL_MAX_LENGTH = 75;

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

/** Structured visual payload attached to each Smart Advice V2 line. */
type SmartAdviceVisual =
  | { kind: 'none' }
  | { kind: 'delta'; from: number; to: number; fromLabel: string; toLabel: string }
  | { kind: 'spark'; points: number[] }
  | { kind: 'gauge'; value: number }
  | { kind: 'meter'; value: number; max: number }
  | { kind: 'stack'; segments: { label: string; share: number; bg: string }[] }
  | { kind: 'compare'; left: number; right: number; leftLabel: string; rightLabel: string }
  | { kind: 'scale'; value: number; max: number };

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

/** Mini visual for one Smart Advice V2 card: bars/sparkline/gauge, flat 0px. */
function SmartAdviceVisual({ visual, toneColor }: { visual: SmartAdviceVisual; toneColor: string }) {
  const track = 'h-[6px] bg-white/70 border border-[#00000014]';
  if (visual.kind === 'none') return null;
  if (visual.kind === 'delta') {
    const max = Math.max(visual.from, visual.to, 1);
    return (
      <div className="space-y-1">
        {[
          { label: visual.fromLabel, value: visual.from },
          { label: visual.toLabel, value: visual.to },
        ].map((row) => (
          <div key={row.label} className="flex items-center gap-2">
            <span className="w-[76px] shrink-0 text-[9px] font-semibold text-[#5F6368] truncate">{row.label}</span>
            <div className={`${track} flex-1 min-w-0`}>
              <div className="h-full" style={{ width: `${Math.round((row.value / max) * 100)}%`, backgroundColor: toneColor }} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (visual.kind === 'spark') {
    const pts = visual.points;
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const range = max - min || 1;
    const coords = pts.map((v, i) => `${(i * 100) / Math.max(1, pts.length - 1)},${24 - ((v - min) / range) * 22}`).join(' ');
    const zeroY = min < 0 && max > 0 ? 24 - ((0 - min) / range) * 22 : null;
    return (
      <svg viewBox="0 0 100 28" preserveAspectRatio="none" className="h-[28px] w-full" aria-hidden="true">
        {zeroY !== null && <line x1="0" y1={zeroY} x2="100" y2={zeroY} stroke="#5F6368" strokeWidth="0.5" strokeDasharray="2 2" />}
        <polyline points={coords} fill="none" stroke={toneColor} strokeWidth="1.5" />
      </svg>
    );
  }
  if (visual.kind === 'gauge') {
    const pct = Math.min(100, Math.max(0, (visual.value / 1.5) * 100));
    return (
      <div className="relative pt-1 pb-2">
        <div className={`${track} w-full`}>
          <div className="h-full" style={{ width: `${pct}%`, backgroundColor: toneColor }} />
        </div>
        <span aria-hidden="true" className="absolute top-0 h-[12px] w-[2px] bg-[#202124]" style={{ left: '66.667%' }} />
      </div>
    );
  }
  if (visual.kind === 'meter') {
    const pct = Math.min(100, Math.max(0, (visual.value / visual.max) * 100));
    return (
      <div className={track}>
        <div className="h-full" style={{ width: `${pct}%`, backgroundColor: toneColor }} />
      </div>
    );
  }
  if (visual.kind === 'stack') {
    return (
      <div>
        <div className="flex h-[10px] w-full border border-[#00000014] overflow-hidden" aria-hidden="true">
          {visual.segments.map((s) => (
            <div key={s.label} title={`${s.label} ${Math.round(s.share * 100)}%`} style={{ width: `${s.share * 100}%`, backgroundColor: s.bg }} />
          ))}
        </div>
        <div className="mt-1 truncate text-[9px] font-semibold text-[#5F6368]">
          {visual.segments
            .slice(0, 3)
            .map((s) => `${s.label} ${Math.round(s.share * 100)}%`)
            .join(' · ')}
        </div>
      </div>
    );
  }
  if (visual.kind === 'compare') {
    const max = Math.max(visual.left, visual.right, 1);
    return (
      <div className="space-y-1">
        {[
          { label: visual.leftLabel, value: visual.left },
          { label: visual.rightLabel, value: visual.right },
        ].map((row) => (
          <div key={row.label} className="flex items-center gap-2">
            <span className="w-[132px] shrink-0 text-[9px] font-semibold text-[#5F6368] truncate">{row.label}</span>
            <div className={`${track} flex-1 min-w-0`}>
              <div className="h-full" style={{ width: `${Math.round((row.value / max) * 100)}%`, backgroundColor: toneColor }} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  const pct = Math.min(100, Math.max(0, (visual.value / visual.max) * 100));
  return (
    <div className="relative pt-1 pb-2">
      <div className={`${track} w-full`} />
      <span aria-hidden="true" className="absolute top-0 h-[12px] w-[1px] bg-[#5F6368]" style={{ left: '25%' }} />
      <span aria-hidden="true" className="absolute top-0 h-[12px] w-[1px] bg-[#5F6368]" style={{ left: '50%' }} />
      <span
        aria-hidden="true"
        className="absolute top-0 h-[10px] w-[10px] border border-[#00000033]"
        style={{ left: `calc(${pct}% - 5px)`, backgroundColor: toneColor }}
      />
    </div>
  );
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
  const [customLabelComposing, setCustomLabelComposing] = useState(false);
  const customInputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (customLabelOpen) customInputRef.current?.focus();
  }, [customLabelOpen]);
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
    setCustomLabelComposing(false);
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

  const loadSeqRef = useRef(0);
  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    // Background refresh (poll/focus after first load) must keep the ready
    // UI mounted: flipping to 'loading' every 60s flickers Latest/ledger
    // skeletons and can disturb IME composition in the label input.
    setLoadState((prev) => (prev === 'ready' ? prev : 'loading'));
    setErrorMessage('');
    try {
      const result = await fetchNetLogTransactions({ type: 'ALL', limit: 200 });
      if (seq !== loadSeqRef.current) return;
      setData(result);
      setLoadState('ready');
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setErrorMessage(err instanceof Error ? err.message : t('Không tải được dữ liệu NetLog.', 'Could not load NetLog data.'));
      setLoadState((prev) => (prev === 'ready' ? prev : 'error'));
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
      // Classify by direction type (not amount sign) and round to whole ₫ at
      // aggregation time so float amounts from the sheet cannot drift totals.
      if (tx.type === 'IN') income += Math.round(tx.amount);
      else expense += Math.abs(Math.round(tx.amount));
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

  // Latest update: the 10 newest transactions within the statistics
  // baseline (same scope as Summary/Financial report counters, so a reset
  // restarts it cleanly; independent of the ledger type filter/search
  // below), newest first by the full occurred timestamp. Labels shown are
  // the manually tagged ones; each row's badge derives from tx.category,
  // so it updates the moment a label is saved (optimistic state) in every
  // place the tx is rendered. The ledger below still lists all history.
  const latestTransactions = useMemo(
    () =>
      [...statsTransactions]
        .sort((a, b) => parseNetLogTimestamp(b.time) - parseNetLogTimestamp(a.time))
        .slice(0, 10),
    [statsTransactions]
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
      // Re-apply onto the latest state: a background poll may have landed
      // between the optimistic update and this resolve, briefly reverting
      // the badge; the server now holds this label, so make state match.
      setData((prev) =>
        prev
          ? { ...prev, transactions: prev.transactions.map((tx) => (tx.messageId === txId ? { ...tx, category } : tx)) }
          : prev
      );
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
      const amount = Math.round(tx.amount);
      const dayKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      const day = byDay.get(dayKey) ?? { date: startOfLocalDay(date), income: 0, expense: 0 };
      if (tx.type === 'IN') {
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
    const avgDailyNet = Math.round(net / Math.max(1, daySpan));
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
      avgDailyNet,
      daySpan,
      byCategoryList: [...byCategory.entries()].map(([category, amount]) => ({ category, amount })),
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

  // Smart Advice V2 (additive layer — original KPIs/bars/insights above stay
  // untouched). Reproducible period math: spending & income velocity
  // (second vs first half of active days), linear trend + EMA of daily net,
  // burn multiple vs break-even spend, period runway, spending
  // concentration (top-3 share + HHI), income volatility (CV), and a
  // compound-savings projection at an explicitly illustrative 5%/year.
  const smartAdviceV2 = useMemo(() => {
    const { income, expense, net, daily, daySpan, avgDailyExpense, avgDailyNet, byCategoryList } = report;
    const lines: { tone: 'good' | 'warn' | 'info'; title: string; text: string }[] = [];
    const burnMultiple = income > 0 ? expense / income : null;
    const breakEvenDaily = Math.round(income / Math.max(1, daySpan));

    const halfTrend = (pick: (d: { income: number; expense: number }) => number) => {
      if (daily.length < 4) return null;
      const mid = Math.floor(daily.length / 2);
      const avg = (rows: typeof daily) => rows.reduce((sum, d) => sum + pick(d), 0) / rows.length;
      const from = avg(daily.slice(0, mid));
      const to = avg(daily.slice(mid));
      if (from <= 0) return null;
      return { from: Math.round(from), to: Math.round(to), pct: Math.round(((to - from) / from) * 100) };
    };
    const expenseTrend = halfTrend((d) => d.expense);
    const incomeTrend = halfTrend((d) => d.income);

    const netSlope = (() => {
      const n = daily.length;
      if (n < 3) return null;
      const meanX = (n - 1) / 2;
      const meanY = daily.reduce((s, d) => s + (d.income - d.expense), 0) / n;
      let num = 0;
      let den = 0;
      daily.forEach((d, i) => {
        num += (i - meanX) * (d.income - d.expense - meanY);
        den += (i - meanX) ** 2;
      });
      return den > 0 ? Math.round(num / den) : null;
    })();
    let netEma: number | null = null;
    for (const d of daily) {
      const v = d.income - d.expense;
      netEma = netEma === null ? v : 0.3 * v + 0.7 * netEma;
    }
    if (netEma !== null) netEma = Math.round(netEma);

    const runwayDays = net > 0 && avgDailyExpense > 0 ? Math.round(net / avgDailyExpense) : null;

    const cats = [...byCategoryList].sort((a, b) => b.amount - a.amount);
    const top3Share =
      expense > 0 ? Math.round((cats.slice(0, 3).reduce((s, c) => s + c.amount, 0) / expense) * 100) : 0;
    const hhi =
      expense > 0
        ? cats.reduce((s, c) => {
            const share = c.amount / expense;
            return s + share * share;
          }, 0)
        : 0;

    const monthlySaving = avgDailyNet * 30;
    const fv12 =
      monthlySaving > 0
        ? (() => {
            const r = Math.pow(1.05, 1 / 12) - 1;
            return Math.round(monthlySaving * ((Math.pow(1 + r, 12) - 1) / r));
          })()
        : null;

    const incomeDays = daily.map((d) => d.income).filter((v) => v > 0);
    const incomeCv = (() => {
      if (incomeDays.length < 3) return null;
      const mean = incomeDays.reduce((s, v) => s + v, 0) / incomeDays.length;
      if (mean <= 0) return null;
      const sd = Math.sqrt(incomeDays.reduce((s, v) => s + (v - mean) ** 2, 0) / incomeDays.length);
      return sd / mean;
    })();

    const decimal = (v: number) => (locale === 'vi' ? v.toFixed(2).replace('.', ',') : v.toFixed(2));

    if (daily.length === 0) {
      lines.push({
        tone: 'info',
        title: t('Chưa đủ dữ liệu', 'Not enough data'),
        text: t(
          'Kỳ này chưa có giao dịch nào có ngày hợp lệ để tính Smart Advice V2.',
          'This period has no dated transactions to compute Smart Advice V2.'
        ),
      });
    } else {
      if (expenseTrend) {
        lines.push(
          expenseTrend.pct >= 10
            ? {
                tone: 'warn' as const,
                title: t('Tốc độ chi tiêu', 'Spending velocity'),
                text: t(
                  `Chi đang tăng tốc ${expenseTrend.pct}% (trung bình ${formatVnd(expenseTrend.from)} → ${formatVnd(expenseTrend.to)}/ngày giữa nửa đầu và nửa sau kỳ) — giữ đà này, chi sẽ vượt thu nhanh hơn.`,
                  `Spending is accelerating ${expenseTrend.pct}% (average ${formatVnd(expenseTrend.from)} → ${formatVnd(expenseTrend.to)}/active day, first vs second half) — at this pace spending outruns income faster.`
                ),
              }
            : expenseTrend.pct <= -10
              ? {
                  tone: 'good' as const,
                  title: t('Tốc độ chi tiêu', 'Spending velocity'),
                  text: t(
                    `Chi đang chậm lại ${Math.abs(expenseTrend.pct)}% (${formatVnd(expenseTrend.from)} → ${formatVnd(expenseTrend.to)}/ngày) — đà giảm chi tốt, giữ nhịp này.`,
                    `Spending is cooling ${Math.abs(expenseTrend.pct)}% (${formatVnd(expenseTrend.from)} → ${formatVnd(expenseTrend.to)}/day) — a good deceleration, keep it.`
                  ),
                }
              : {
                  tone: 'info' as const,
                  title: t('Tốc độ chi tiêu', 'Spending velocity'),
                  text: t(
                    `Tốc độ chi đi ngang (${expenseTrend.pct}%, ${formatVnd(expenseTrend.from)} → ${formatVnd(expenseTrend.to)}/ngày).`,
                    `Spending velocity is flat (${expenseTrend.pct}%, ${formatVnd(expenseTrend.from)} → ${formatVnd(expenseTrend.to)}/day).`
                  ),
                }
        );
      } else {
        lines.push({
          tone: 'info',
          title: t('Tốc độ chi tiêu', 'Spending velocity'),
          text: t(
            'Chưa đủ ngày có giao dịch (tối thiểu 4) để đo tốc độ tăng/giảm của chi.',
            'Not enough active days (minimum 4) to measure spending velocity.'
          ),
        });
      }

      if (incomeTrend) {
        lines.push(
          incomeTrend.pct >= 10
            ? {
                tone: 'good' as const,
                title: t('Tốc độ thu nhập', 'Income velocity'),
                text: t(
                  `Thu đang tăng ${incomeTrend.pct}% (${formatVnd(incomeTrend.from)} → ${formatVnd(incomeTrend.to)}/ngày giữa nửa đầu và nửa sau kỳ) — động lượng thu vào khỏe.`,
                  `Income is rising ${incomeTrend.pct}% (${formatVnd(incomeTrend.from)} → ${formatVnd(incomeTrend.to)}/day, first vs second half) — healthy inflow momentum.`
                ),
              }
            : incomeTrend.pct <= -10
              ? {
                  tone: 'warn' as const,
                  title: t('Tốc độ thu nhập', 'Income velocity'),
                  text: t(
                    `Thu đang chậm lại ${Math.abs(incomeTrend.pct)}% (${formatVnd(incomeTrend.from)} → ${formatVnd(incomeTrend.to)}/ngày) — rà soát nguồn thu trước khi nó ảnh hưởng dòng tiền.`,
                    `Income is slowing ${Math.abs(incomeTrend.pct)}% (${formatVnd(incomeTrend.from)} → ${formatVnd(incomeTrend.to)}/day) — review income sources before it hits cash flow.`
                  ),
                }
              : {
                  tone: 'info' as const,
                  title: t('Tốc độ thu nhập', 'Income velocity'),
                  text: t(
                    `Thu đi ngang (${incomeTrend.pct}%, ${formatVnd(incomeTrend.from)} → ${formatVnd(incomeTrend.to)}/ngày).`,
                    `Income velocity is flat (${incomeTrend.pct}%, ${formatVnd(incomeTrend.from)} → ${formatVnd(incomeTrend.to)}/day).`
                  ),
                }
        );
      }

      if (netSlope !== null && netEma !== null) {
        const improving = netSlope > 0 && netEma >= 0;
        const worsening = netSlope < 0 && netEma < 0;
        lines.push({
          tone: improving ? 'good' : worsening ? 'warn' : 'info',
          title: t('Xu hướng dòng tiền ròng', 'Net cash-flow trend'),
          text: t(
            `Dòng tiền ròng mỗi ngày có giao dịch đang ${netSlope >= 0 ? 'tăng' : 'giảm'} ~${formatVnd(Math.abs(netSlope))}/ngày (hồi quy tuyến tính); mức làm mượt EMA hiện tại ${formatSignedVnd(netEma)}/ngày.`,
            `Net cash flow per active day is ${netSlope >= 0 ? 'rising' : 'falling'} ~${formatVnd(Math.abs(netSlope))}/day (linear trend); the smoothed EMA level is now ${formatSignedVnd(netEma)}/day.`
          ),
        });
      }

      if (burnMultiple !== null) {
        lines.push({
          tone: burnMultiple <= 0.8 ? 'good' : burnMultiple <= 1 ? 'info' : 'warn',
          title: t('Hệ số đốt tiền & điểm hòa vốn', 'Burn multiple & break-even'),
          text: t(
            `Mỗi 1₫ thu vào đang chi ${decimal(burnMultiple)}₫ (burn multiple ${decimal(burnMultiple)}×). Mức chi hòa vốn là ${formatVnd(breakEvenDaily)}/ngày so với thực tế ${formatVnd(avgDailyExpense)}/ngày.`,
            `Every ₫1 of income spends ${decimal(burnMultiple)}₫ (burn multiple ${decimal(burnMultiple)}×). Break-even spending is ${formatVnd(breakEvenDaily)}/day vs the actual ${formatVnd(avgDailyExpense)}/day.`
          ),
        });
      } else {
        lines.push({
          tone: 'info',
          title: t('Hệ số đốt tiền & điểm hòa vốn', 'Burn multiple & break-even'),
          text: t(
            `Kỳ này chưa có thu nhập nên chưa tính được burn multiple; điểm hòa vốn tạm tính bằng 0₫/ngày, mọi khoản chi đều làm âm dòng tiền.`,
            `No income this period, so no burn multiple can be computed; break-even is temporarily 0₫/day, so every expense deepens the deficit.`
          ),
        });
      }

      if (runwayDays !== null) {
        lines.push({
          tone: 'good',
          title: t('Đệm an toàn của kỳ', 'Period safety runway'),
          text: t(
            `Phần tích lũy ${formatVnd(net)} của kỳ này đủ chịu ~${runwayDays} ngày chi tiêu ở mức hiện tại nếu thu nhập dừng lại.`,
            `This period's accumulated ${formatVnd(net)} covers ~${runwayDays} days of spending at the current pace if income stopped.`
          ),
        });
      } else if (net <= 0 && expense > 0) {
        lines.push({
          tone: 'warn',
          title: t('Đệm an toàn của kỳ', 'Period safety runway'),
          text: t(
            `Kỳ này chưa tích lũy được gì (ròng ${formatSignedVnd(net)}) — đệm an toàn 0 ngày; đưa chi về dưới mức hòa vốn ${formatVnd(breakEvenDaily)}/ngày để bắt đầu xây đệm.`,
            `Nothing was accumulated this period (net ${formatSignedVnd(net)}) — a 0-day runway; bring spending under the ${formatVnd(breakEvenDaily)}/day break-even to start building one.`
          ),
        });
      }

      if (expense > 0) {
        const concentrated = hhi >= 0.25 || top3Share >= 80;
        lines.push({
          tone: concentrated ? 'warn' : 'info',
          title: t('Mức tập trung chi tiêu', 'Spending concentration'),
          text: t(
            `Top 3 danh mục chiếm ${top3Share}% tổng chi (HHI ${decimal(hhi)}/1) — ${concentrated ? 'chi đang dồn vào ít đầu mục; một thay đổi giá ở nhóm lớn sẽ rung cả ngân sách.' : 'chi phân bổ khá đều, không phụ thuộc quá nhiều vào một đầu mục.'}`,
            `The top 3 categories take ${top3Share}% of spending (HHI ${decimal(hhi)}/1) — ${concentrated ? 'spending is concentrated in a few buckets; a price change in the big one shakes the whole budget.' : 'spending is fairly diversified, not hostage to a single bucket.'}`
          ),
        });
      }

      if (fv12 !== null && monthlySaving > 0) {
        const diff = fv12 - monthlySaving * 12;
        lines.push({
          tone: 'good',
          title: t('Lũy tiến tiết kiệm (hàm mũ)', 'Compound savings projection'),
          text: t(
            `Tiết kiệm ${formatVnd(monthlySaving)}/tháng theo nhịp kỳ này, gửi lãi kép giả định 5%/năm trong 12 tháng thành ~${formatVnd(fv12)} (gốc góp ${formatVnd(monthlySaving * 12)}, lãi kép cộng thêm ~${formatVnd(diff)}). Đây là mô phỏng minh họa, không phải cam kết lợi nhuận.`,
            `Saving ${formatVnd(monthlySaving)}/month at this period's pace, compounded at an illustrative 5%/year for 12 months, grows to ~${formatVnd(fv12)} (contributions ${formatVnd(monthlySaving * 12)}, compounding adds ~${formatVnd(diff)}). Illustration only, not a promised return.`
          ),
        });
      } else if (expense > 0) {
        lines.push({
          tone: 'info',
          title: t('Lũy tiến tiết kiệm (hàm mũ)', 'Compound savings projection'),
          text: t(
            `Dòng tiền ròng hiện ≤0 nên chưa có thặng dư để lũy tiến; khi chi về dưới hòa vốn ${formatVnd(breakEvenDaily)}/ngày, mỗi 1₫ thặng dư gửi đúng nhịp sẽ phình theo lãi kép.`,
            `Net cash flow is currently ≤0, so there is no surplus to compound yet; once spending drops under the ${formatVnd(breakEvenDaily)}/day break-even, every surplus ₫ saved steadily will grow by compounding.`
          ),
        });
      }

      if (incomeCv !== null) {
        const cvPct = Math.round(incomeCv * 100);
        lines.push({
          tone: incomeCv <= 0.5 ? 'good' : incomeCv <= 1 ? 'info' : 'warn',
          title: t('Độ ổn định thu nhập', 'Income stability'),
          text: t(
            `Thu nhập theo ngày có biến động ${cvPct}% quanh mức trung bình (hệ số biến thiên CV) — ${incomeCv <= 0.5 ? 'đều đặn, dễ lập kế hoạch.' : incomeCv <= 1 ? 'bấp bênh vừa phải, nên giữ đệm tiền mặt cao hơn.' : 'rất thất thường, ưu tiên quỹ khẩn cấp trước mọi mục tiêu dài hạn.'}`,
            `Daily income varies ${cvPct}% around its mean (coefficient of variation) — ${incomeCv <= 0.5 ? 'steady and plannable.' : incomeCv <= 1 ? 'moderately uneven; keep a larger cash buffer.' : 'highly irregular; prioritize an emergency fund over long-term goals.'}`
          ),
        });
      }
    }

    // Visual payloads aligned 1:1 with `lines` above (same branch order);
    // formulas and copy are unchanged, this only attaches a metric + mini
    // visual so each advice renders as a scannable card.
    const metrics: string[] = [];
    const visuals: SmartAdviceVisual[] = [];
    if (daily.length > 0) {
      metrics.push(expenseTrend ? `${expenseTrend.pct > 0 ? '+' : ''}${expenseTrend.pct}%` : '—');
      visuals.push(
        expenseTrend
          ? {
              kind: 'delta',
              from: expenseTrend.from,
              to: expenseTrend.to,
              fromLabel: t('Nửa đầu kỳ', 'First half'),
              toLabel: t('Nửa sau kỳ', 'Second half'),
            }
          : { kind: 'none' }
      );
      if (incomeTrend) {
        metrics.push(`${incomeTrend.pct > 0 ? '+' : ''}${incomeTrend.pct}%`);
        visuals.push({
          kind: 'delta',
          from: incomeTrend.from,
          to: incomeTrend.to,
          fromLabel: t('Nửa đầu kỳ', 'First half'),
          toLabel: t('Nửa sau kỳ', 'Second half'),
        });
      }
      if (netSlope !== null && netEma !== null) {
        metrics.push(formatSignedVnd(netEma));
        visuals.push({ kind: 'spark', points: daily.map((d) => d.income - d.expense) });
      }
      metrics.push(burnMultiple !== null ? `${decimal(burnMultiple)}×` : '—');
      visuals.push(burnMultiple !== null ? { kind: 'gauge', value: burnMultiple } : { kind: 'none' });
      if (runwayDays !== null) {
        metrics.push(`${runwayDays} ${t('ngày', 'days')}`);
        visuals.push({ kind: 'meter', value: runwayDays, max: 60 });
      } else if (net <= 0 && expense > 0) {
        metrics.push(`0 ${t('ngày', 'days')}`);
        visuals.push({ kind: 'meter', value: 0, max: 60 });
      }
      if (expense > 0) {
        metrics.push(`${top3Share}%`);
        const segments = cats.slice(0, 4).map((c) => ({
          label: c.category || t('Chưa gắn nhãn', 'Unlabeled'),
          share: c.amount / expense,
          bg: categoryStyleFor(c.category || 'Khác').backgroundColor,
        }));
        const shown = segments.reduce((s, x) => s + x.share, 0);
        if (shown < 0.999) {
          segments.push({ label: t('Còn lại', 'Other'), share: Math.max(0, 1 - shown), bg: '#DADCE0' });
        }
        visuals.push({ kind: 'stack', segments });
      }
      if (fv12 !== null && monthlySaving > 0) {
        metrics.push(formatVnd(fv12));
        visuals.push({
          kind: 'compare',
          left: monthlySaving * 12,
          right: fv12,
          leftLabel: t('Góp thẳng', 'Contributions only'),
          rightLabel: t('Kèm lãi kép 5%/năm', 'With 5%/year compounding'),
        });
      } else if (expense > 0) {
        metrics.push('—');
        visuals.push({ kind: 'none' });
      }
      if (incomeCv !== null) {
        metrics.push(`${Math.round(incomeCv * 100)}%`);
        visuals.push({ kind: 'scale', value: incomeCv, max: 2 });
      }
    }
    const linesWithVisual = lines.map((line, i) => ({
      ...line,
      metric: metrics[i] ?? '—',
      visual: visuals[i] ?? ({ kind: 'none' } as SmartAdviceVisual),
    }));

    const stats = [
      {
        id: 'burn',
        label: t('Burn multiple', 'Burn multiple'),
        value: burnMultiple !== null ? `${decimal(burnMultiple)}×` : '—',
        barPct: burnMultiple !== null ? Math.min(100, (burnMultiple / 1.5) * 100) : null,
        color: burnMultiple !== null && 1 < burnMultiple ? '#EA4335' : burnMultiple !== null && burnMultiple <= 0.8 ? '#137333' : '#202124',
      },
      {
        id: 'breakeven',
        label: t('Chi hòa vốn/ngày', 'Break-even spend/day'),
        value: formatVnd(breakEvenDaily),
        barPct: null,
        color: '#202124',
      },
      {
        id: 'trend',
        label: t('Xu hướng ròng/ngày có giao dịch', 'Net trend/active day'),
        value: netSlope !== null ? formatSignedVnd(netSlope) : '—',
        barPct: null,
        color: netSlope !== null && netSlope < 0 ? '#EA4335' : netSlope !== null && 0 < netSlope ? '#137333' : '#202124',
      },
      {
        id: 'runway',
        label: t('Đệm an toàn của kỳ', 'Period runway'),
        value: runwayDays !== null ? `${runwayDays} ${t('ngày', 'days')}` : '—',
        barPct: runwayDays !== null ? Math.min(100, (runwayDays / 60) * 100) : null,
        color: runwayDays !== null ? '#137333' : '#202124',
      },
    ];

    return { lines: linesWithVisual, stats };
  }, [report, locale]);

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
                            <span title={tx.category} className="inline-block max-w-[170px] truncate align-middle px-1.5 py-0.5 border text-[10px] font-bold" style={categoryStyleFor(tx.category)}>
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
                        title={topCategoryName}
                        className="inline-block max-w-[62%] truncate align-middle px-1.5 py-0.5 border text-[10px] font-bold"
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

          <div className="border-t border-[#DADCE0] p-3.5" aria-label={t('Cố vấn thông minh V2', 'Smart Advice V2')}>
            <h3 className="m-0 flex items-center gap-2 text-[12px] font-bold">
              {t('Cố vấn thông minh', 'Smart Advice')}
              <span className="inline-block px-1.5 py-0.5 bg-[#202124] text-white text-[9px] font-bold" style={MONO_STYLE}>
                V2
              </span>
              <span className="ml-auto flex items-center gap-1">
                {smartAdviceV2.lines.some((l) => l.tone === 'good') && (
                  <span className="inline-block px-1.5 py-0.5 border border-[#A8DAB5] bg-[#E6F4EA] text-[#137333] text-[9px] font-bold whitespace-nowrap" style={MONO_STYLE}>
                    ✓ {smartAdviceV2.lines.filter((l) => l.tone === 'good').length}
                  </span>
                )}
                {smartAdviceV2.lines.some((l) => l.tone === 'warn') && (
                  <span className="inline-block px-1.5 py-0.5 border border-[#FDE08D] bg-[#FEF7E0] text-[#B06000] text-[9px] font-bold whitespace-nowrap" style={MONO_STYLE}>
                    ! {smartAdviceV2.lines.filter((l) => l.tone === 'warn').length}
                  </span>
                )}
              </span>
            </h3>
            <p className="m-0 mt-1 text-[11px] leading-snug text-[#5F6368]">
              {t(
                'Bức tranh tài chính kỳ này bằng số học: tốc độ vào/ra, điểm hòa vốn, đệm an toàn và đà lũy tiến tiết kiệm.',
                'This period in numbers: inflow/outflow velocity, break-even, safety runway and savings momentum.'
              )}
            </p>
            <div className="mt-3 grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#DADCE0] border border-[#DADCE0]">
              {smartAdviceV2.stats.map((stat) => (
                <div key={stat.id} className="bg-white h-[76px] min-w-0 px-3 py-2.5">
                  <div className="text-[11px] font-medium text-[#5F6368] truncate">{stat.label}</div>
                  <div
                    title={stat.value}
                    className="mt-1 text-[14px] font-bold leading-tight whitespace-nowrap overflow-hidden"
                    style={{ ...MONO_STYLE, color: stat.color }}
                  >
                    {stat.value}
                  </div>
                  {stat.barPct !== null && (
                    <div className="mt-1.5 h-[4px] bg-[#F1F3F4]">
                      <div className="h-[4px]" style={{ width: `${stat.barPct}%`, backgroundColor: stat.color }} />
                    </div>
                  )}
                </div>
              ))}
            </div>
            <ul className="m-0 mt-3 p-0 list-none space-y-1.5">
              {smartAdviceV2.lines.map((line, index) => {
                const tone = adviceToneStyles[line.tone];
                const toneTag =
                  line.tone === 'good'
                    ? t('Tốt', 'Good')
                    : line.tone === 'warn'
                      ? t('Cần chú ý', 'Attention')
                      : t('Theo dõi', 'Watch');
                return (
                  <li key={`${line.title}-${index}`} className="border" style={{ backgroundColor: tone.backgroundColor, borderColor: tone.borderColor }}>
                    <div className="flex items-start justify-between gap-3 px-2.5 py-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="inline-flex items-center justify-center w-[16px] h-[16px] shrink-0 bg-white text-[10px] font-bold"
                            style={{ ...MONO_STYLE, color: tone.color }}
                          >
                            {index + 1}
                          </span>
                          <span className="text-[12px] font-bold" style={{ color: tone.color }}>
                            {line.title}
                          </span>
                          <span className="inline-block px-1.5 py-0.5 border bg-white text-[9px] font-bold whitespace-nowrap" style={{ color: tone.color, borderColor: tone.borderColor }}>
                            {toneTag}
                          </span>
                        </div>
                        <div className="mt-2">
                          <SmartAdviceVisual visual={line.visual} toneColor={tone.color} />
                        </div>
                      </div>
                      <div className="text-[16px] font-bold leading-tight whitespace-nowrap shrink-0 pt-[1px]" style={{ ...MONO_STYLE, color: tone.color }}>
                        {line.metric}
                      </div>
                    </div>
                    <details className="border-t px-2.5 py-1.5" style={{ borderColor: tone.borderColor }}>
                      <summary className="text-[10px] font-bold cursor-pointer whitespace-nowrap" style={{ color: tone.color }}>
                        {t('Chi tiết', 'Details')}
                      </summary>
                      <p className="m-0 mt-1 text-[11px] leading-snug" style={{ color: tone.color }}>
                        {line.text}
                      </p>
                    </details>
                  </li>
                );
              })}
            </ul>
            <p className="m-0 mt-2 text-[10px] leading-relaxed text-[#5F6368]">
              {t(
                'Cơ sở tính: giao dịch trong kỳ đã chọn; tốc độ và xu hướng đo trên ngày có giao dịch (tối đa 30 ngày gần nhất như biểu đồ dòng tiền). Dự phóng lũy tiến dùng lãi suất giả định minh họa 5%/năm gửi tiết kiệm — không phải cam kết lợi nhuận hay gợi ý đầu tư.',
                'Basis: transactions in the selected period; velocity and trend are measured over active days (up to the latest 30 days, like the cash-flow chart). The compounding projection assumes an illustrative 5%/year savings rate — not a promised return or investment advice.'
              )}
            </p>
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
                  const isOther = category === 'Khác';
                  return (
                    <button
                      key={category}
                      type="button"
                      disabled={savingCategory}
                      onClick={() => handleCategoryPick(category)}
                      style={
                        isOther
                          ? active
                            ? { backgroundColor: '#C2410C', color: '#FFFFFF', border: '2px solid #EA580C', fontWeight: 700 }
                            : { backgroundColor: '#FFF7ED', color: '#EA580C', border: '1px solid #F97316', fontWeight: 600 }
                          : {
                              ...categoryStyleFor(category),
                              border: active ? `2px solid ${categoryStyleFor(category).color}` : `1px solid ${categoryStyleFor(category).borderColor}`,
                              fontWeight: active ? 700 : 600,
                            }
                      }
                      className="min-h-[36px] px-2.5 text-[11px] cursor-pointer disabled:opacity-60"
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
              {/* Fixed-height slots: opening/saving the custom input never
                  changes picker height, so content below cannot jump. */}
              <div className="mt-2 h-[40px]">
                {customLabelOpen && (
                  <div className="flex items-center gap-2">
                    <input
                      ref={customInputRef}
                      type="text"
                      value={customLabelDraft}
                      maxLength={customLabelComposing ? undefined : CUSTOM_LABEL_MAX_LENGTH}
                      onCompositionStart={() => setCustomLabelComposing(true)}
                      onCompositionEnd={(event) => {
                        setCustomLabelComposing(false);
                        setCustomLabelDraft(event.currentTarget.value.slice(0, CUSTOM_LABEL_MAX_LENGTH));
                      }}
                      onChange={(event) => {
                        const v = event.currentTarget.value;
                        setCustomLabelDraft(customLabelComposing ? v : v.slice(0, CUSTOM_LABEL_MAX_LENGTH));
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          // First Escape cancels the IME composition itself;
                          // only a non-composing Escape closes the input.
                          if (event.nativeEvent.isComposing || customLabelComposing) return;
                          event.preventDefault();
                          setCustomLabelOpen(false);
                          setCustomLabelComposing(false);
                          setCustomLabelDraft(
                            selectedTx.category &&
                              !(NETLOG_CATEGORIES as readonly string[]).includes(selectedTx.category)
                              ? selectedTx.category
                              : ''
                          );
                          event.currentTarget.blur();
                        } else if (event.key === 'Enter') {
                          if (event.nativeEvent.isComposing || customLabelComposing) return;
                          event.preventDefault();
                          saveCustomLabel();
                        }
                      }}
                      placeholder={t('Nhập tên nhãn…', 'Type a label name…')}
                      aria-label={t('Tên nhãn tùy chỉnh', 'Custom label name')}
                      className="flex-1 min-w-0 h-[40px] px-2.5 border border-[#DADCE0] bg-white text-xs text-[#202124] focus:outline-none focus:border-[#F97316] disabled:opacity-60"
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
                      {savingCategory ? t('Đang lưu…', 'Saving…') : t('Lưu', 'Save')}
                    </button>
                  </div>
                )}
              </div>
              <div className="mt-2 min-h-[34px]">
                {labelSaved && !categoryError && (
                  <div
                    role="status"
                    className="flex items-center gap-2 border px-2.5 py-2 bg-[#E6F4EA] border-[#A8DAB5] text-[#137333] text-[11px] font-bold"
                  >
                    <span aria-hidden="true" className="inline-flex items-center justify-center w-[16px] h-[16px] shrink-0 bg-white text-[10px]" style={MONO_STYLE}>
                      ✓
                    </span>
                    {t('Đã lưu nhãn thành công', 'Label saved successfully')}
                  </div>
                )}
                {categoryError && (
                  <p role="alert" className="m-0 text-[11px] leading-snug text-[#EA4335]">
                    {categoryError}
                  </p>
                )}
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
                        title={tx.category}
                        style={categoryStyleFor(tx.category)}
                        className="inline-block max-w-[220px] truncate align-middle mt-1 px-1.5 py-0.5 border text-[10px] font-bold"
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
                      title={tx.category}
                      className="min-h-[32px] max-w-[150px] truncate px-2 bg-white border border-[#DADCE0] text-[11px] font-semibold text-[#202124] cursor-pointer"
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
