import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SupportedLocale } from '../data/seoContent';
import {
  createFinpocketTransaction,
  deleteFinpocketTransaction,
  fetchFinpocketBootstrap,
  resetFinpocketStats,
  saveFinpocketBudget,
  saveFinpocketChecklist,
} from '../lib/finpocketClient';
import {
  FINPOCKET_ACCOUNTS,
  FINPOCKET_CATEGORIES,
  FINPOCKET_CHECKLIST_ITEMS,
  finpocketCategoryByKey,
  mapNetlogLabelToFinpocketKey,
  type FinPocketBootstrap,
  type FinPocketTransaction,
} from '../types/finpocket';

interface FinPocketViewProps {
  locale?: SupportedLocale;
  isSignedIn?: boolean;
  authLoading?: boolean;
  userName?: string | null;
  userEmail?: string | null;
  onSignInGoogle?: () => void;
  onBackToWorkspace?: () => void;
}

const MONO_STYLE: React.CSSProperties = {
  fontFamily: '"JetBrains Mono", monospace',
  fontVariantNumeric: 'tabular-nums',
};

/**
 * Flat, fixed-header disclosure used by the secondary FinPocket blocks.
 * The 44px header is constant whether the body is open or closed, so the
 * ledger frame above never moves when these blocks are toggled (CLS = 0).
 */
interface FinCollapsibleProps {
  title: string;
  meta?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

const FinCollapsible: React.FC<FinCollapsibleProps> = ({ title, meta, open, onToggle, children }) => (
  <div className="border-t border-[#DADCE0] min-w-0 max-w-full">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="w-full h-[44px] px-4 flex items-center gap-2 bg-white hover:bg-[#F8F9FA] text-left cursor-pointer min-w-0"
    >
      <span aria-hidden="true" className="shrink-0 w-3 text-[10px] text-[#5F6368]" style={MONO_STYLE}>
        {open ? '▼' : '▶'}
      </span>
      <span className="min-w-0 flex-1 truncate text-[10px] font-bold tracking-wider text-[#5F6368]">{title}</span>
      {meta && (
        <span className="shrink-0 max-w-[48%] truncate text-[11px] text-[#5F6368]" style={MONO_STYLE}>
          {meta}
        </span>
      )}
    </button>
    {open && <div className="min-w-0 max-w-full">{children}</div>}
  </div>
);

function formatMoney(value: number, hide = false): string {
  if (hide) return '•••••• ₫';
  return `${Math.abs(Math.round(value)).toLocaleString('en-US')} ₫`;
}

/**
 * FinPocket ledger times use dd-MM-yyyy (optionally with HH:mm:ss). Parse
 * locally so the statistics baseline compares in the user's timezone.
 */
function parseFinTransactionTime(value: string): number | null {
  const match = value.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (match) {
    const date = new Date(
      Number(match[3]),
      Number(match[2]) - 1,
      Number(match[1]),
      Number(match[4] || 0),
      Number(match[5] || 0),
      Number(match[6] || 0)
    );
    const ms = date.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  const fallback = new Date(value);
  return Number.isNaN(fallback.getTime()) ? null : fallback.getTime();
}

function formatSigned(value: number): string {
  let sign = '';
  if (value > 0) sign = '+';
  if (value < 0) sign = '-';
  return `${sign}${formatMoney(Math.abs(value))}`;
}

interface ParsedEmailTx {
  type: 'in' | 'out';
  amount: number;
  account: string;
  categoryKey: string;
  note: string;
}

function parseBankEmail(rawText: string): ParsedEmailTx | null {
  const text = String(rawText || '').trim();
  if (!text) return null;
  let account = 'Tiền mặt';
  if (/hsbc/i.test(text)) account = 'HSBC';
  else if (/timo/i.test(text)) account = 'Timo by BVBank';
  else if (/acb/i.test(text)) account = 'ACB ONE';
  else if (/bvbank|ban viet|digimi/i.test(text)) account = 'BVBank Digimi';

  let type: 'in' | 'out' = 'out';
  let amount = 0;
  const signed = text.match(/([+-])\s*([\d.,]+)\s*(?:VND|VNĐ|đ|d\b)/i);
  if (signed) {
    type = signed[1] === '+' ? 'in' : 'out';
    amount = parseInt(signed[2].replace(/[.,]/g, ''), 10) || 0;
  } else {
    const plain = text.match(/([\d.,]{4,})\s*(?:VND|VNĐ|đ|d\b)/i);
    if (plain) amount = parseInt(plain[1].replace(/[.,]/g, ''), 10) || 0;
    if (/ghi co|nhan tien|chuyen den|in\b/i.test(text)) type = 'in';
  }
  if (amount <= 0) return null;

  const collapsed = text.replace(/\s+/g, ' ');
  const detail = text.match(/(?:tai|ND:|Noi dung:|GD:)\s*([^.]+)/i);
  let note = detail && detail[1] ? detail[1].trim() : collapsed;
  if (note.length > 72) note = note.slice(0, 72) + '...';

  let categoryKey = type === 'in' ? 'income' : 'shopping';
  if (type === 'out') {
    if (/starbucks|highlands|coffee|ca phe|grabfood|shopeefood|an uong|food/i.test(text)) categoryKey = 'food';
    else if (/grab|be xang|petrolimex|parking|gui xe|xang xe/i.test(text)) categoryKey = 'transport';
    else if (/dien|nuoc|internet|chung cu|hoa don|bill/i.test(text)) categoryKey = 'bills';
  }
  return { type, amount, account, categoryKey, note };
}

type LoadState = 'idle' | 'loading' | 'ready' | 'error';
type UtilityTab = 'checklist' | 'parser';

export const FinPocketView: React.FC<FinPocketViewProps> = ({
  locale = 'vi',
  isSignedIn = false,
  authLoading = false,
  userName,
  userEmail,
  onSignInGoogle,
  onBackToWorkspace,
}) => {
  const t = (vi: string, en: string) => (locale === 'vi' ? vi : en);

  const [loadState, setLoadState] = useState<LoadState>('idle');
  const [bootstrap, setBootstrap] = useState<FinPocketBootstrap | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [hideBalance, setHideBalance] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'in' | 'out'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [ledgerExpanded, setLedgerExpanded] = useState(false);
  // Secondary blocks start collapsed so the transaction ledger is at eye
  // level on first paint (mobile and desktop alike).
  const [statsBaselineOpen, setStatsBaselineOpen] = useState(false);
  const [budgetsOpen, setBudgetsOpen] = useState(false);
  const [utilityOpen, setUtilityOpen] = useState(false);
  const [flashTxId, setFlashTxId] = useState<string | null>(null);
  const [utilityTab, setUtilityTab] = useState<UtilityTab>('checklist');
  const [bannerText, setBannerText] = useState('');
  const [checklistState, setChecklistState] = useState<Record<string, boolean>>({});
  const [budgets, setBudgets] = useState<Record<string, number>>({});
  const [editingBudgetKey, setEditingBudgetKey] = useState<string | null>(null);
  const [budgetDraft, setBudgetDraft] = useState('');
  const [parserText, setParserText] = useState('');
  const [parserError, setParserError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalDirection, setModalDirection] = useState<'in' | 'out'>('out');
  const [modalAmount, setModalAmount] = useState('');
  const [modalAccount, setModalAccount] = useState<string>(FINPOCKET_ACCOUNTS[0]);
  const [modalCategory, setModalCategory] = useState('food');
  const [modalNote, setModalNote] = useState('');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [baselineDraft, setBaselineDraft] = useState('');
  const [savingBaseline, setSavingBaseline] = useState(false);
  const [baselineError, setBaselineError] = useState('');

  // Refresh budget: the bootstrap endpoint fans out to the HSBC sheet reader,
  // so one in-flight guard and a minimum gap between focus-triggered refetches
  // keep the server load bounded no matter how often the tab is refocused.
  const lastLoadAtRef = useRef(0);
  const loadingRef = useRef(false);
  const hasLoadedOnceRef = useRef(false);

  const load = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    lastLoadAtRef.current = Date.now();
    // Only the very first load shows skeletons; background refreshes keep the
    // current numbers on screen so the dashboard never blanks every minute.
    if (!hasLoadedOnceRef.current) setLoadState('loading');
    setErrorMessage('');
    try {
      const result = await fetchFinpocketBootstrap();
      setBootstrap(result);
      setBudgets(result.budgets || {});
      const mergedChecklist: Record<string, boolean> = {};
      for (const item of FINPOCKET_CHECKLIST_ITEMS) {
        mergedChecklist[String(item.id)] = result.checklist?.[String(item.id)] ?? item.defaultDone;
      }
      setChecklistState(mergedChecklist);
      hasLoadedOnceRef.current = true;
      setLoadState('ready');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t('Không tải được dữ liệu FinPocket.', 'Could not load FinPocket data.'));
      // A failed background refresh must not replace a working dashboard
      // with an error screen; stale data stays until the next successful poll.
      setLoadState(hasLoadedOnceRef.current ? 'ready' : 'error');
    } finally {
      loadingRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isSignedIn || authLoading) return;
    void load();
  }, [isSignedIn, authLoading, userEmail, refreshNonce, load]);

  useEffect(() => {
    if (!isSignedIn || authLoading) return;
    // Visible-tab auto-refresh every 60s, matching the statement page.
    // Focus events are the noisy ones (alt-tab, address bar), so they are
    // throttled to at most one refetch per 30s and never while hidden.
    const requestRefresh = (minGapMs: number) => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastLoadAtRef.current < minGapMs) return;
      setRefreshNonce((n) => n + 1);
    };
    const interval = window.setInterval(() => requestRefresh(55_000), 60000);
    const onFocus = () => requestRefresh(30_000);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [isSignedIn, authLoading, userEmail]);

  useEffect(() => {
    if (!bannerText) return;
    const timer = window.setTimeout(() => setBannerText(''), 4000);
    return () => window.clearTimeout(timer);
  }, [bannerText]);

  const transactions = useMemo(() => bootstrap?.transactions ?? [], [bootstrap]);
  const isLoading = loadState === 'loading';

  // Statistics baseline: totals + budget spend count from `statsSince`; the
  // ledger list keeps every transaction so history is never destroyed.
  const statsSince = bootstrap?.statsSince ?? null;
  const statsSinceMs = useMemo(() => {
    if (!statsSince) return null;
    const ms = new Date(statsSince).getTime();
    return Number.isFinite(ms) ? ms : null;
  }, [statsSince]);
  const statsTransactions = useMemo(() => {
    if (!statsSinceMs) return transactions;
    return transactions.filter((tx) => {
      const ms = parseFinTransactionTime(tx.time);
      return ms === null ? true : ms >= statsSinceMs;
    });
  }, [transactions, statsSinceMs]);

  const totals = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    for (const tx of statsTransactions) {
      if (tx.amount >= 0) totalIn += tx.amount;
      else totalOut += Math.abs(tx.amount);
    }
    const net = statsTransactions.reduce((sum, tx) => sum + tx.amount, 0);
    const savingsRate = totalIn > 0 ? Math.round(((totalIn - totalOut) / totalIn) * 100) : 0;
    return { totalIn, totalOut, net, savingsRate };
  }, [statsTransactions]);

  const nowMonthKey = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  })();

  const budgetRows = useMemo(() => {
    const spentByKey = new Map<string, number>();
    for (const tx of statsTransactions) {
      if (tx.amount >= 0) continue;
      const datePart = tx.time.slice(0, 10); // dd-MM-yyyy
      const monthKey = `${datePart.slice(6, 10)}-${datePart.slice(3, 5)}`;
      if (monthKey !== nowMonthKey) continue;
      const key = tx.categoryKey || mapNetlogLabelToFinpocketKey(tx.category);
      if (!key) continue;
      spentByKey.set(key, (spentByKey.get(key) ?? 0) + Math.abs(tx.amount));
    }
    return FINPOCKET_CATEGORIES.filter((c) => c.key !== 'income').map((cat) => {
      const spent = spentByKey.get(cat.key) ?? 0;
      const limit = budgets[cat.key] ?? cat.defaultLimit;
      return { ...cat, spent, limit };
    });
  }, [statsTransactions, budgets, nowMonthKey]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filterType === 'in' && tx.type !== 'IN') return false;
      if (filterType === 'out' && tx.type !== 'OUT') return false;
      if (q) {
        const haystack = `${tx.rawContent} ${tx.bank} ${tx.category || ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, filterType, searchQuery]);

  // Collapsed by default: only the three most recent matching transactions.
  // The worker already sorts newest-first, so slicing keeps the real history
  // untouched — it only limits what is rendered.
  const visibleTransactions = ledgerExpanded
    ? filteredTransactions
    : filteredTransactions.slice(0, 3);

  const applyStatsBaseline = async (since: string | null) => {
    if (savingBaseline) return;
    setSavingBaseline(true);
    setBaselineError('');
    try {
      const next = await resetFinpocketStats(since);
      setBootstrap((prev) => (prev ? { ...prev, statsSince: next } : prev));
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

  const handleDelete = async (tx: FinPocketTransaction) => {
    const previous = bootstrap;
    if (bootstrap) {
      setBootstrap({ ...bootstrap, transactions: bootstrap.transactions.filter((x) => x.messageId !== tx.messageId) });
    }
    try {
      await deleteFinpocketTransaction(tx.messageId);
      setBannerText(t('Dòng giao dịch đã được xóa khỏi sổ thu chi.', 'Transaction removed from the ledger.'));
    } catch (err) {
      setBootstrap(previous);
      setBannerText(err instanceof Error ? err.message : t('Không xoá được giao dịch.', 'Could not delete the transaction.'));
    }
  };

  const handleSaveBudget = async (categoryKey: string) => {
    const limit = parseInt(budgetDraft.replace(/[^\d]/g, ''), 10);
    if (isNaN(limit) || limit < 0) {
      setBannerText(t('Hạn mức ngân sách không hợp lệ.', 'Invalid budget limit.'));
      return;
    }
    const previous = budgets;
    setBudgets({ ...budgets, [categoryKey]: limit });
    setEditingBudgetKey(null);
    try {
      await saveFinpocketBudget(categoryKey, limit);
    } catch (err) {
      setBudgets(previous);
      setBannerText(err instanceof Error ? err.message : t('Không lưu được ngân sách.', 'Could not save the budget.'));
    }
  };

  const toggleChecklist = async (id: number) => {
    const key = String(id);
    const next = !(checklistState[key] ?? false);
    const previous = checklistState;
    setChecklistState({ ...checklistState, [key]: next });
    try {
      await saveFinpocketChecklist(key, next);
    } catch {
      setChecklistState(previous);
    }
  };

  const parsedPreview = useMemo(() => (parserText.trim() ? parseBankEmail(parserText) : null), [parserText]);

  const handleParserSubmit = async () => {
    const parsed = parseBankEmail(parserText);
    if (!parsed) {
      setParserError(t('Không tìm thấy số tiền hợp lệ (VD: +500,000 VND hoặc -65,000 VND).', 'No valid amount found (e.g. +500,000 VND or -65,000 VND).'));
      return;
    }
    setParserError('');
    try {
      const newId = await createFinpocketTransaction({
        type: parsed.type,
        amount: parsed.amount,
        account: parsed.account,
        categoryKey: parsed.categoryKey,
        note: parsed.note,
      });
      setParserText('');
      setFlashTxId(newId || null);
      setBannerText(t('ĐỒNG BỘ THÀNH CÔNG', 'SYNCED SUCCESSFULLY'));
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      setParserError(err instanceof Error ? err.message : t('Không ghi được giao dịch từ email đã bóc tách.', 'Could not record the parsed email transaction.'));
    }
  };

  const handleModalSubmit = async () => {
    const amount = parseInt(modalAmount.replace(/[^\d]/g, ''), 10);
    if (isNaN(amount) || amount <= 0) {
      setModalError(t('Số tiền không hợp lệ.', 'Invalid amount.'));
      return;
    }
    setModalError('');
    setSaving(true);
    try {
      const newId = await createFinpocketTransaction({
        type: modalDirection,
        amount,
        account: modalAccount,
        categoryKey: modalCategory,
        note: modalNote.trim(),
      });
      setModalOpen(false);
      setModalAmount('');
      setModalNote('');
      setFlashTxId(newId || null);
      setBannerText(t('ĐỒNG BỘ THÀNH CÔNG', 'SYNCED SUCCESSFULLY'));
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('Không lưu được giao dịch.', 'Could not save the transaction.'));
    } finally {
      setSaving(false);
    }
  };

  const checklistDoneCount = FINPOCKET_CHECKLIST_ITEMS.filter((i) => checklistState[String(i.id)]).length;

  return (
    <div
      className="min-h-[100dvh] w-full max-w-full min-w-0 flex flex-col bg-[#F8F9FA] text-[#202124] pb-[calc(56px+env(safe-area-inset-bottom))] lg:pb-0"
      style={{ fontFamily: '"Be Vietnam Pro", sans-serif' }}
    >
      <header className="bg-white border-b border-[#DADCE0] sticky top-0 z-40 w-full">
        <div className="h-[3px] w-full bg-[#4285F4]" />
        <div className="max-w-[1480px] mx-auto w-full min-w-0 flex items-center gap-2.5 px-4 h-[56px]">
          <span
            aria-hidden="true"
            className="inline-flex items-center justify-center w-[28px] h-[28px] shrink-0 bg-[#4285F4] text-white text-[12px] font-bold"
            style={MONO_STYLE}
          >
            FP
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-bold leading-tight">FinPocket</span>
            <span className="block text-[11px] leading-tight text-[#5F6368]">shday.app</span>
          </span>
          <span className="ml-auto flex items-center gap-3 min-w-0 max-w-[55%] sm:max-w-none">
            {isSignedIn && (userName || userEmail) && (
              <span className="hidden sm:block min-w-0 text-right shrink-0">
                <span className="block text-[12px] font-semibold leading-tight truncate max-w-[180px]">{userName || userEmail}</span>
                {userEmail && userName && (
                  <span className="block text-[11px] leading-tight text-[#5F6368] truncate max-w-[180px]">{userEmail}</span>
                )}
              </span>
            )}
            {onBackToWorkspace && (
              <button
                type="button"
                onClick={onBackToWorkspace}
                className="hidden md:inline-flex min-h-[44px] px-3 bg-white border border-[#DADCE0] text-xs font-semibold cursor-pointer shrink-0"
              >
                {t('Workspace', 'Workspace')}
              </button>
            )}
            <button
              type="button"
              disabled={!isSignedIn}
              onClick={() => { setModalError(''); setModalOpen(true); }}
              className="min-h-[44px] px-3 bg-[#4285F4] text-white text-xs font-bold cursor-pointer shrink-0 disabled:opacity-60"
            >
              {t('+ Giao dịch', '+ Transaction')}
            </button>
          </span>
        </div>
        {bannerText && (
          <div className="bg-[#E6F4EA] border-t border-[#34A853] px-4 py-2 flex items-center justify-center gap-3">
            <span className="text-xs font-bold text-[#137333]">{bannerText}</span>
            <button type="button" aria-label="Close" onClick={() => setBannerText('')} className="min-h-[32px] px-2 text-xs font-bold text-[#137333] cursor-pointer">
              ✕
            </button>
          </div>
        )}
      </header>

      <main className="w-full max-w-[1480px] min-w-0 mx-auto flex-1 grid grid-cols-12 gap-4 p-4 items-start">
        {!isSignedIn && !authLoading && (
          <section className="col-span-12 bg-white border border-[#DADCE0] p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <p className="m-0 text-xs leading-relaxed flex-1">
              {t('Đăng nhập bằng tài khoản chủ sở hữu để xem và ghi sổ thu chi.', 'Sign in with the owner account to view and record your ledger.')}
            </p>
            <button
              type="button"
              onClick={onSignInGoogle}
              className="min-h-[44px] px-4 bg-[#4285F4] text-white text-xs font-bold cursor-pointer shrink-0"
            >
              {t('Đăng nhập bằng Google', 'Sign in with Google')}
            </button>
          </section>
        )}

        {loadState === 'error' && !isLoading && (
          <section role="alert" className="col-span-12 bg-white border border-[#EA4335] border-l-[3px] px-4 py-3 flex flex-wrap items-center gap-3">
            <span className="text-xs leading-relaxed flex-1 min-w-[200px]">{errorMessage}</span>
            <button
              type="button"
              onClick={() => setRefreshNonce((n) => n + 1)}
              className="min-h-[44px] px-3 bg-[#4285F4] text-white text-xs font-bold cursor-pointer"
            >
              {t('Thử lại', 'Retry')}
            </button>
          </section>
        )}

        <div className="col-span-12 lg:col-span-8 flex flex-col gap-4 min-w-0">
          <section id="finpocket-summary" aria-label={t('Tổng quan số dư', 'Balance summary')} className="bg-white border border-[#DADCE0] min-w-0 max-w-full">
            <div className="p-4">
              <div className="flex items-center justify-between gap-2 mb-1 min-w-0">
                <span className="min-w-0 truncate text-[10px] font-bold tracking-wider text-[#5F6368]">{t('SỐ DƯ RÒNG HIỆN TẠI', 'CURRENT NET BALANCE')}</span>
                <button
                  type="button"
                  onClick={() => setHideBalance((v) => !v)}
                  className="font-mono-num text-[10px] font-semibold px-2 py-0.5 border border-[#DADCE0] text-[#5F6368] hover:text-[#202124] cursor-pointer bg-white"
                  style={MONO_STYLE}
                >
                  {hideBalance ? t('HIỆN SỐ DƯ', 'SHOW BALANCE') : t('ẨN SỐ DƯ', 'HIDE BALANCE')}
                </button>
              </div>
              {isLoading ? (
                <div aria-hidden="true" className="h-[34px] w-44 max-w-full bg-[#F1F3F4] my-1.5" />
              ) : (
                <div className="text-xl sm:text-2xl font-bold tracking-tight my-1.5 min-w-0 max-w-full truncate" style={MONO_STYLE}>
                  {formatMoney(totals.net, hideBalance)}
                </div>
              )}
              <div className="grid grid-cols-3 border border-[#DADCE0] mt-3 bg-[#F8F9FA]">
                <div className="p-2.5 border-r border-[#DADCE0] min-w-0">
                  <div className="text-[10px] font-bold text-[#5F6368] tracking-wider">{t('THU VÀO (+)', 'MONEY IN (+)')}</div>
                  <div className="text-xs font-bold mt-0.5 truncate" style={{ ...MONO_STYLE, color: '#34A853' }}>
                    {isLoading ? '—' : formatMoney(totals.totalIn, hideBalance)}
                  </div>
                </div>
                <div className="p-2.5 border-r border-[#DADCE0] min-w-0">
                  <div className="text-[10px] font-bold text-[#5F6368] tracking-wider">{t('CHI RA (-)', 'MONEY OUT (-)')}</div>
                  <div className="text-xs font-bold mt-0.5 truncate" style={{ ...MONO_STYLE, color: '#EA4335' }}>
                    {isLoading ? '—' : formatMoney(totals.totalOut, hideBalance)}
                  </div>
                </div>
                <div className="p-2.5 min-w-0">
                  <div className="text-[10px] font-bold text-[#5F6368] tracking-wider">{t('TIẾT KIỆM', 'SAVINGS')}</div>
                  <div className="text-xs font-bold text-[#4285F4] mt-0.5 truncate" style={MONO_STYLE}>
                    {isLoading ? '—' : `${totals.savingsRate}%`}
                  </div>
                </div>
              </div>
            </div>

            {/* Statistics baseline — resets aggregate figures, never deletes
                ledger rows. Collapsed by default so the ledger stays at eye
                level; the current baseline stays visible in the header. */}
            <FinCollapsible
              title={t('MỐC THỐNG KÊ', 'STATISTICS BASELINE')}
              meta={
                statsSince
                  ? new Date(statsSince).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US', { hour12: false })
                  : t('Toàn bộ thời gian', 'All time')
              }
              open={statsBaselineOpen}
              onToggle={() => setStatsBaselineOpen((v) => !v)}
            >
              <div className="px-4 pb-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <input
                    type="datetime-local"
                    value={baselineDraft}
                    onChange={(event) => setBaselineDraft(event.target.value)}
                    aria-label={t('Chọn mốc thời gian thống kê', 'Pick a statistics baseline time')}
                    className="min-h-[44px] max-w-full min-w-0 border border-[#DADCE0] bg-white px-2 text-xs focus:outline-none focus:border-[#4285F4]"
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
                    'Sổ giao dịch vẫn giữ đủ lịch sử; chỉ số liệu tổng hợp và ngân sách đếm từ mốc này.',
                    'The ledger keeps full history; aggregate figures and budgets count from this baseline.'
                  )}
                </p>
                {baselineError && (
                  <p className="m-0 text-[11px] font-semibold text-[#EA4335]" role="alert">{baselineError}</p>
                )}
              </div>
            </FinCollapsible>

            <FinCollapsible
              title={t('NGÂN SÁCH DANH MỤC (3PX BARS)', 'CATEGORY BUDGETS (3PX BARS)')}
              meta={`${nowMonthKey.slice(5, 7)}/${nowMonthKey.slice(0, 4)}`}
              open={budgetsOpen}
              onToggle={() => setBudgetsOpen((v) => !v)}
            >
              <div className="px-4 pb-4 pt-1 min-w-0">
                <div className="divide-y divide-[#F8F9FA]">
                  {budgetRows.map((row) => {
                    const limit = budgets[row.key] ?? row.defaultLimit;
                    const pct = limit > 0 ? Math.min(100, Math.round((row.spent / limit) * 100)) : 0;
                    const isOver = limit > 0 && row.spent > limit;
                    const barColor = isOver ? '#EA4335' : pct >= 80 ? '#FBBC05' : '#4285F4';
                    const editing = editingBudgetKey === row.key;
                    return (
                      <div key={row.key} className="py-2 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs mb-1 min-w-0">
                          <span className="font-medium min-w-0 break-words">{row.label}</span>
                          {editing ? (
                            <span className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <input
                                value={budgetDraft}
                                onChange={(e) => setBudgetDraft(e.target.value)}
                                inputMode="numeric"
                                aria-label={t('Hạn mức ngân sách', 'Budget limit')}
                                className="w-28 max-w-full h-[32px] px-2 border border-[#DADCE0] text-xs outline-none focus:border-[#4285F4]"
                                style={MONO_STYLE}
                              />
                              <button
                                type="button"
                                onClick={() => void handleSaveBudget(row.key)}
                                className="min-h-[32px] px-2 bg-[#4285F4] text-white text-[11px] font-bold cursor-pointer shrink-0"
                              >
                                {t('Lưu', 'Save')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingBudgetKey(null)}
                                className="min-h-[32px] px-2 bg-white border border-[#DADCE0] text-[11px] font-semibold cursor-pointer shrink-0"
                              >
                                {t('Huỷ', 'Cancel')}
                              </button>
                            </span>
                          ) : (
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                              <span className={`text-[11px] min-w-0 [overflow-wrap:anywhere] ${isOver ? 'text-[#EA4335] font-bold' : 'text-[#5F6368]'}`} style={MONO_STYLE}>
                                {formatMoney(row.spent)} / {formatMoney(limit)}
                              </span>
                              <button
                                type="button"
                                onClick={() => { setEditingBudgetKey(row.key); setBudgetDraft(String(limit)); }}
                                className="min-h-[32px] px-1.5 text-[11px] font-semibold text-[#4285F4] underline cursor-pointer bg-transparent shrink-0"
                              >
                                {t('Sửa hạn mức', 'Edit limit')}
                              </button>
                            </span>
                          )}
                        </div>
                        <div className="w-full h-[3px] bg-[#F8F9FA] border-x border-[#DADCE0]">
                          <div className="h-[3px]" style={{ width: `${pct}%`, backgroundColor: barColor }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </FinCollapsible>
          </section>

          <section id="finpocket-ledger" aria-label={t('Sổ thu chi & biến động số dư', 'Income & expense ledger')} className="bg-white border border-[#DADCE0] scroll-mt-20 min-w-0 max-w-full">
            <div className="px-4 py-3 border-b border-[#DADCE0] flex flex-wrap items-center gap-2 min-w-0">
              <h2 className="m-0 min-w-0 break-words text-[13px] font-bold">{t('SỔ THU CHI & BIẾN ĐỘNG SỐ DƯ', 'INCOME & EXPENSE LEDGER')}</h2>
              <span className="shrink-0 text-[11px] text-[#5F6368]" style={MONO_STYLE}>
                {filteredTransactions.length} {t('giao dịch', 'transactions')}
              </span>
              <button
                type="button"
                aria-expanded={ledgerExpanded}
                onClick={() => setLedgerExpanded((v) => !v)}
                className="min-h-[40px] shrink-0 px-1.5 text-[11px] font-semibold text-[#4285F4] underline cursor-pointer bg-transparent"
              >
                {ledgerExpanded ? t('Thu gọn', 'Show less') : t('Xem tất cả', 'Show all')}
              </button>
              <span className="ml-auto flex w-full sm:w-auto max-w-full border border-[#DADCE0] divide-x divide-[#DADCE0] min-w-0" role="tablist" aria-label={t('Bộ lọc giao dịch', 'Transaction filter')}>
                {([
                  ['all', t('Tất cả', 'All')],
                  ['in', t('Thu vào (+)', 'Money in (+)')],
                  ['out', t('Chi ra (-)', 'Money out (-)')],
                ] as const).map(([id, label]) => {
                  const active = filterType === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setFilterType(id)}
                      className={`flex-1 sm:flex-none min-w-0 min-h-[40px] px-2 sm:px-3 text-[12px] font-semibold whitespace-nowrap cursor-pointer ${active ? 'bg-[#4285F4] text-white' : 'bg-white text-[#202124]'}`}
                    >
                      {label}
                    </button>
                  );
                })}
              </span>
            </div>
            <div className="px-4 py-2.5 border-b border-[#DADCE0] min-w-0">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('Tìm theo ghi chú, ngân hàng, danh mục…', 'Search by note, bank, category…')}
                aria-label={t('Tìm giao dịch', 'Search transactions')}
                autoComplete="off"
                className="w-full min-w-0 h-[40px] px-3 bg-white border border-[#DADCE0] text-xs outline-none focus:border-[#4285F4]"
              />
            </div>
            {/* Fixed-height frame + permanently reserved scrollbar gutter:
                loading, empty and loaded states all occupy the exact same
                width, so data arriving never resizes the page sideways. */}
            <div className="h-[380px] sm:h-[420px] w-full min-w-0 overflow-y-scroll overflow-x-hidden overscroll-contain [scrollbar-gutter:stable]">
              {isLoading ? (
                <div aria-hidden="true" className="p-4 space-y-2.5 h-full">
                  <div className="h-[52px] bg-[#F1F3F4]" />
                  <div className="h-[52px] bg-[#F1F3F4]" />
                  <div className="h-[52px] bg-[#F1F3F4]" />
                </div>
              ) : filteredTransactions.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#5F6368] h-full flex items-center justify-center">
                  {t('Không có giao dịch nào phù hợp với bộ lọc hiện tại.', 'No transactions match the current filter.')}
                </div>
              ) : (
                <ul className="m-0 p-0 list-none w-full min-w-0">
                  {visibleTransactions.map((tx) => {
                    const isIn = tx.amount >= 0;
                    const catDef = finpocketCategoryByKey(tx.categoryKey || mapNetlogLabelToFinpocketKey(tx.category));
                    const chipStyle = tx.categoryKey
                      ? catDef
                      : null;
                    return (
                      <li
                        key={tx.messageId}
                        className={`flex items-start gap-2.5 px-4 py-2.5 border-b border-[#DADCE0] last:border-b-0 min-w-0 ${flashTxId === tx.messageId ? 'bg-[#E6F4EA]' : ''}`}
                      >
                        <span className="inline-flex items-center justify-center min-w-[40px] max-w-[112px] h-[24px] px-1.5 bg-[#F8F9FA] border border-[#DADCE0] text-[11px] font-bold shrink-0 truncate" style={MONO_STYLE}>
                          {tx.bank}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5 min-w-0">
                            {tx.category && (
                              <span
                                style={chipStyle ? { backgroundColor: chipStyle.backgroundColor, color: chipStyle.color, borderColor: chipStyle.borderColor } : undefined}
                                className="inline-block max-w-full px-1.5 py-0.5 border border-[#DADCE0] bg-[#F1F3F4] text-[10px] font-semibold text-[#202124] [overflow-wrap:anywhere]"
                              >
                                {tx.category}
                              </span>
                            )}
                            {tx.source === 'email' && (
                              <span className="inline-block px-1.5 py-0.5 border border-[#FDE08D] bg-[#FEF7E0] text-[10px] font-bold text-[#7A4B00]">
                                ⚡ EMAIL AUTO
                              </span>
                            )}
                          </span>
                          <span className="block text-xs leading-snug [overflow-wrap:anywhere] break-words mt-1">{tx.rawContent}</span>
                          <span className="block mt-0.5 text-[11px] text-[#5F6368]" style={MONO_STYLE}>
                            {tx.time}
                          </span>
                        </span>
                        <span className="flex flex-col items-end gap-1 shrink-0 min-w-0 max-w-[46%]">
                          <span className="text-[13px] font-bold max-w-full truncate" style={{ ...MONO_STYLE, color: isIn ? '#34A853' : '#EA4335' }}>
                            {formatSigned(tx.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleDelete(tx)}
                            className="min-h-[32px] px-2 text-[11px] font-semibold text-[#5F6368] hover:text-[#EA4335] underline cursor-pointer bg-transparent"
                          >
                            {t('Xóa', 'Delete')}
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>

        <aside id="finpocket-utility" className="col-span-12 lg:col-span-4 bg-white border border-[#DADCE0] scroll-mt-20 min-w-0 max-w-full">
          <button
            type="button"
            onClick={() => setUtilityOpen((v) => !v)}
            aria-expanded={utilityOpen}
            className="w-full h-[44px] px-4 flex items-center gap-2 bg-white hover:bg-[#F8F9FA] text-left cursor-pointer min-w-0"
          >
            <span aria-hidden="true" className="shrink-0 w-3 text-[10px] text-[#5F6368]" style={MONO_STYLE}>{utilityOpen ? '▼' : '▶'}</span>
            <span className="min-w-0 flex-1 truncate text-[10px] font-bold tracking-wider text-[#5F6368]">{t('TIỆN ÍCH & CÔNG CỤ', 'UTILITIES & TOOLS')}</span>
            <span className="shrink-0 font-mono-num text-[11px] font-bold text-[#4285F4]" style={MONO_STYLE}>{checklistDoneCount}/4</span>
          </button>
          {utilityOpen && (
            <>
          <div className="flex border-t border-b border-[#DADCE0]" role="tablist" aria-label={t('Tiện ích', 'Utilities')}>
            {([
              ['checklist', t('Checklist thiết lập', 'Setup checklist')],
              ['parser', t('Bóc tách email', 'Email parser')],
            ] as const).map(([id, label]) => {
              const active = utilityTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setUtilityTab(id)}
                  className={`flex-1 min-w-0 min-h-[44px] px-2 text-xs font-bold truncate cursor-pointer ${active ? 'text-[#4285F4] border-b-[3px] border-[#4285F4]' : 'text-[#5F6368]'}`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {utilityTab === 'checklist' ? (
            <div className="p-4 space-y-3 bg-white">
              <div className="border border-[#DADCE0] bg-[#F8F9FA] p-3 flex items-center justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <div className="text-xs font-bold break-words">{t('Bật Email Alert trên app ngân hàng của bạn', 'Enable Email Alerts in your banking app')}</div>
                  <div className="text-[11px] text-[#5F6368] mt-0.5 break-words">{t('Miễn phí 0₫ • Nhận cả tiền vào (+) & tiền ra (-)', 'Free • Receive both money in (+) & money out (-)')}</div>
                </div>
                <span className="font-mono-num text-xs font-bold px-2 py-1 bg-[#4285F4] text-white shrink-0" style={MONO_STYLE}>
                  {checklistDoneCount}/4
                </span>
              </div>
              <div className="space-y-2">
                {FINPOCKET_CHECKLIST_ITEMS.map((item) => {
                  const done = checklistState[String(item.id)] ?? item.defaultDone;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void toggleChecklist(item.id)}
                      className="w-full text-left p-3 border border-[#DADCE0] hover:border-[#4285F4] bg-white flex items-start gap-3 cursor-pointer"
                    >
                      <span className={`w-5 h-5 mt-0.5 border flex items-center justify-center text-xs font-bold shrink-0 ${done ? 'bg-[#34A853] border-[#34A853] text-white' : 'border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368]'}`} style={MONO_STYLE}>
                        {done ? '✓' : item.id}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-bold leading-snug break-words">{item.title}</span>
                        <span className="block text-[11px] text-[#5F6368] leading-snug mt-0.5 break-words">{item.desc}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-4 space-y-4 bg-white min-w-0">
              <div className="border border-[#DADCE0] bg-[#F8F9FA] p-3 min-w-0">
                <div className="text-[10px] font-bold text-[#5F6368] tracking-wider mb-2">
                  {t('NGÂN HÀNG HỖ TRỢ EMAIL IN & OUT', 'BANKS SUPPORTING EMAIL IN & OUT')}
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {['HSBC', 'BVBank', 'Timo', 'ACB ONE'].slice(0, 3).map((bank) => (
                    <div key={bank} className="border border-[#DADCE0] bg-white p-2 min-w-0">
                      <div className="text-xs font-bold truncate" style={MONO_STYLE}>{bank}</div>
                      <div className="text-[10px] font-semibold text-[#34A853] mt-0.5 truncate" style={MONO_STYLE}>{'● IN / OUT'}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="min-w-0">
                <label htmlFor="finpocket-parser-text" className="block text-[10px] font-bold text-[#5F6368] tracking-wider mb-1.5">
                  {t('DÁN NGUYÊN VĂN EMAIL/SMS BIẾN ĐỘNG SỐ DƯ', 'PASTE THE RAW BALANCE-CHANGE EMAIL/SMS TEXT')}
                </label>
                <textarea
                  id="finpocket-parser-text"
                  value={parserText}
                  onChange={(e) => { setParserText(e.target.value); setParserError(''); }}
                  rows={5}
                  placeholder={t('VD: Số dư TK VCB ... +3,302 VND lúc 11-12-2026 18:33:04...', 'E.g. Số dư TK VCB ... +3,302 VND lúc 11-12-2026 18:33:04...')}
                  className="w-full px-3 py-2 border border-[#DADCE0] text-xs leading-relaxed outline-none focus:border-[#4285F4] resize-y"
                  style={MONO_STYLE}
                />
                {parsedPreview && (
                  <p className="m-0 mt-2 text-[11px] leading-snug">
                    {t('Nhận diện: ', 'Detected: ')}
                    <span className="font-bold" style={{ ...MONO_STYLE, color: parsedPreview.type === 'in' ? '#34A853' : '#EA4335' }}>
                      {formatSigned(parsedPreview.type === 'in' ? parsedPreview.amount : -parsedPreview.amount)}
                    </span>
                    {' • '}{parsedPreview.account}{' • '}{finpocketCategoryByKey(parsedPreview.categoryKey)?.label || parsedPreview.categoryKey}
                  </p>
                )}
                {parserError && (
                  <p role="alert" className="m-0 mt-2 text-[11px] leading-snug text-[#EA4335]">{parserError}</p>
                )}
                <button
                  type="button"
                  disabled={!parsedPreview}
                  onClick={() => void handleParserSubmit()}
                  className="mt-3 w-full min-h-[44px] px-3 bg-[#34A853] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {t('⚡ Bóc tách & Ghi vào sổ thu chi', '⚡ Parse & record in ledger')}
                </button>
              </div>
            </div>
          )}
            </>
          )}
        </aside>
      </main>

      <p className="px-4 pb-4 max-w-[1480px] mx-auto w-full text-center text-[11px] leading-snug text-[#5F6368]">
        {t('Ứng dụng cá nhân để quản lý thu chi, không liên kết với bất kỳ ngân hàng nào.', 'Personal finance tracker, not affiliated with any bank.')}
      </p>

      <nav
        aria-label="FinPocket"
        className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-[#DADCE0] flex z-40"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <a href="#finpocket-summary" className="flex-1 min-h-[48px] inline-flex items-center justify-center text-[11px] font-bold text-[#202124] no-underline">
          {t('Tổng quan', 'Summary')}
        </a>
        <a href="#finpocket-ledger" className="flex-1 min-h-[48px] inline-flex items-center justify-center text-[11px] font-semibold text-[#5F6368] no-underline border-x border-[#DADCE0]">
          {t('Giao dịch', 'Transactions')}
        </a>
        <a href="#finpocket-utility" onClick={() => setUtilityOpen(true)} className="flex-1 min-h-[48px] inline-flex items-center justify-center text-[11px] font-semibold text-[#5F6368] no-underline">
          {t('Tiện ích', 'Utilities')}
        </a>
      </nav>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#202124]/40 flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-label={t('Thêm giao dịch thủ công', 'Add manual transaction')}>
          <div className="bg-white border border-[#DADCE0] w-full min-w-0 max-w-md max-h-[92dvh] overflow-y-auto">
            <div className="px-4 py-3 border-b border-[#DADCE0] flex items-center justify-between">
              <span className="text-xs font-bold tracking-wider">{t('+ THÊM GIAO DỊCH THỦ CÔNG', '+ ADD MANUAL TRANSACTION')}</span>
              <button type="button" aria-label="Close" onClick={() => setModalOpen(false)} className="min-h-[36px] px-2 text-sm font-bold cursor-pointer bg-transparent">
                ✕
              </button>
            </div>
            <div className="p-4 space-y-3.5">
              <div>
                <span className="block text-[10px] font-bold text-[#5F6368] tracking-wider mb-1">{t('LOẠI BIẾN ĐỘNG', 'MOVEMENT TYPE')}</span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setModalDirection('out')}
                    className={`min-h-[44px] px-3 text-xs font-bold cursor-pointer ${modalDirection === 'out' ? 'bg-[#FEF2F2] text-[#EA4335] border border-[#EA4335]' : 'bg-white border border-[#DADCE0] text-[#5F6368]'}`}
                  >
                    {t('- CHI RA (OUT)', '- MONEY OUT (OUT)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalDirection('in')}
                    className={`min-h-[44px] px-3 text-xs font-bold cursor-pointer ${modalDirection === 'in' ? 'bg-[#ECFDF5] text-[#34A853] border border-[#34A853]' : 'bg-white border border-[#DADCE0] text-[#5F6368]'}`}
                  >
                    {t('+ THU VÀO (IN)', '+ MONEY IN (IN)')}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="finpocket-amount" className="block text-[10px] font-bold text-[#5F6368] tracking-wider mb-1">
                  {t('SỐ TIỀN (VND)', 'AMOUNT (VND)')}
                </label>
                <input
                  id="finpocket-amount"
                  value={modalAmount}
                  onChange={(e) => setModalAmount(e.target.value)}
                  inputMode="numeric"
                  placeholder="0"
                  className="w-full h-[44px] px-3 border border-[#DADCE0] text-sm outline-none focus:border-[#4285F4]"
                  style={MONO_STYLE}
                />
              </div>
              <div>
                <label htmlFor="finpocket-account" className="block text-[10px] font-bold text-[#5F6368] tracking-wider mb-1">
                  {t('TÀI KHOẢN / NGUỒN', 'ACCOUNT / SOURCE')}
                </label>
                <select
                  id="finpocket-account"
                  value={modalAccount}
                  onChange={(e) => setModalAccount(e.target.value)}
                  className="w-full h-[44px] px-3 bg-white border border-[#DADCE0] text-xs outline-none focus:border-[#4285F4]"
                >
                  {FINPOCKET_ACCOUNTS.map((account) => (
                    <option key={account} value={account}>{account}</option>
                  ))}
                </select>
              </div>
              <div>
                <span className="block text-[10px] font-bold text-[#5F6368] tracking-wider mb-1">{t('DANH MỤC', 'CATEGORY')}</span>
                <div className="grid grid-cols-2 gap-2.5">
                  {FINPOCKET_CATEGORIES.map((cat) => {
                    const active = modalCategory === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setModalCategory(cat.key)}
                        style={active ? { backgroundColor: cat.backgroundColor, color: cat.color, border: `2px solid ${cat.color}`, fontWeight: 700 } : { border: `1px solid ${cat.borderColor}` }}
                        className="min-h-[44px] px-3 text-xs cursor-pointer bg-white"
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label htmlFor="finpocket-note" className="block text-[10px] font-bold text-[#5F6368] tracking-wider mb-1">
                  {t('NỘI DUNG GIAO DỊCH', 'TRANSACTION NOTE')}
                </label>
                <textarea
                  id="finpocket-note"
                  value={modalNote}
                  onChange={(e) => setModalNote(e.target.value)}
                  rows={3}
                  placeholder={t('VD: Cà phê sáng Highlands, Nhận lương tháng 12...', 'E.g. Morning coffee at Highlands, December salary...')}
                  className="w-full px-3 py-2 border border-[#DADCE0] text-xs leading-relaxed outline-none focus:border-[#4285F4] resize-y"
                />
              </div>
              {modalError && (
                <p role="alert" className="m-0 text-[11px] leading-snug text-[#EA4335]">{modalError}</p>
              )}
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 min-h-[44px] px-3 bg-white border border-[#DADCE0] text-xs font-bold cursor-pointer"
                >
                  {t('Hủy', 'Cancel')}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleModalSubmit()}
                  className="flex-1 min-h-[44px] px-3 bg-[#4285F4] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving ? t('Đang lưu…', 'Saving…') : t('Lưu giao dịch', 'Save transaction')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
