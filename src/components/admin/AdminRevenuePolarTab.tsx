import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Download, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';

/**
 * API Hub → Doanh thu Polar (`/admin/revenue`).
 *
 * Every number on this page comes from a live source — there is no mock or
 * placeholder data anywhere:
 *   1. Polar API (`GET /v1/metrics` + `GET /v1/orders`) through the Worker
 *      endpoint `GET /api/admin/polar/revenue` (Admin SSO Bearer).
 *   2. D1 `pinnotedb.polar_payments` — the webhook ledger, i.e. what actually
 *      granted entitlements.
 * When a source is unavailable the panel says so with its error code instead
 * of inventing a value. Flat design: 0px radius, no shadows, CLS=0.
 */

interface PolarMetricsPeriod {
  timestamp: string;
  orders: number | null;
  revenue: number | null;
  netRevenue: number | null;
  averageOrderValue: number | null;
  netAverageOrderValue: number | null;
  checkouts: number | null;
  succeededCheckouts: number | null;
  oneTimeProducts: number | null;
  oneTimeProductsRevenue: number | null;
  newSubscriptions: number | null;
  newSubscriptionsRevenue: number | null;
  renewedSubscriptions: number | null;
  renewedSubscriptionsRevenue: number | null;
  canceledSubscriptions: number | null;
  activeSubscriptions: number | null;
  monthlyRecurringRevenue: number | null;
}

type PolarMetricsTotals = Omit<PolarMetricsPeriod, 'timestamp'> & {
  cumulativeRevenue: number | null;
  netCumulativeRevenue: number | null;
};

interface PolarOrderRow {
  id: string;
  createdAt: string;
  status: string;
  paid: boolean;
  currency: string;
  customerEmail: string | null;
  customerName: string | null;
  productId: string | null;
  productName: string | null;
  planId: string | null;
  billingReason: string | null;
  subtotalCents: number | null;
  discountCents: number | null;
  netCents: number | null;
  taxCents: number | null;
  totalCents: number | null;
  refundedCents: number | null;
  platformFeeCents: number | null;
  checkoutId: string | null;
  subscriptionId: string | null;
  invoiceNumber: string | null;
}

interface PolarLedgerRow {
  id: string;
  checkoutId: string | null;
  orderId: string | null;
  eventType: string;
  email: string;
  planId: string;
  planTier: string;
  amountUsd: number | null;
  currency: string | null;
  status: string;
  granted: number;
  createdAt: string;
  updatedAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
}

interface ReconIssue {
  code: string;
  severity: 'high' | 'medium' | 'low';
}

interface ReconRow {
  key: string;
  orderId: string | null;
  checkoutId: string | null;
  createdAt: string;
  polarStatus: string | null;
  ledgerStatus: string | null;
  granted: number | null;
  planId: string | null;
  productName: string | null;
  customerEmail: string | null;
  currency: string;
  totalCents: number | null;
  netCents: number | null;
  refundedCents: number | null;
  ledgerAmountUsd: number | null;
  billingReason: string | null;
  issues: ReconIssue[];
}

interface ProductBreakdownRow {
  key: string;
  planId: string | null;
  productName: string | null;
  orders: number;
  paidOrders: number;
  refundedOrders: number;
  grossCents: number;
  netCents: number;
  refundedCents: number;
}

interface LedgerBreakdownRow {
  planId: string;
  status: string;
  rows: number;
  granted: number;
  amountUsd: number;
}

type SourceState<T> = ({ ok: true } & T) | { ok: false; code: string };

interface RevenueData {
  fetchedAt: string;
  window: { from: string; to: string; interval: string; days: number; timezone: string };
  polar: {
    apiBase: string;
    organizationId: string | null;
    metrics: SourceState<{ periods: PolarMetricsPeriod[] | null; totals: PolarMetricsTotals | null }>;
    orders: SourceState<{ pages: number; truncated: boolean; totalCount: number | null }>;
  };
  orders: PolarOrderRow[];
  orderSum: {
    totalCents: number;
    netCents: number;
    refundedCents: number;
    paidOrders: number;
    refundedOrders: number;
  };
  ledger: PolarLedgerRow[];
  ledgerError: string | null;
  reconciliation: {
    summary: {
      polarOrders: number;
      ledgerRows: number;
      matched: number;
      clean: number;
      diverged: number;
      severity: { high: number; medium: number; low: number };
      issueCounts: Record<string, number>;
    };
    rows: ReconRow[];
  };
  productBreakdown: ProductBreakdownRow[];
  ledgerBreakdown: LedgerBreakdownRow[];
  limits: { maxDays: number; maxOrderPages: number };
}

const MONO = { fontFamily: "'JetBrains Mono', monospace" } as const;
const INTERVALS = ['day', 'week', 'month'] as const;
type Interval = (typeof INTERVALS)[number];
type Tab = 'overview' | 'reconcile' | 'transactions';

const gmt7Today = (): string => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const shiftDays = (iso: string, days: number): string =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400_000).toISOString().slice(0, 10);

function money(cents: number | null | undefined, currency = 'USD'): string {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return '—';
  const abs = Math.abs(cents) / 100;
  const body = abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${cents < 0 ? '-' : ''}${body} ${currency}`;
}

function dollars(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return `${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
}

function num(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return value.toLocaleString('en-US');
}

function stamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false });
}

function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsv(filename: string, header: string[], rows: Array<Array<string | number | null>>): void {
  const lines = [header.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))];
  const blob = new Blob([`\ufeff${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const ISSUE_LABEL: Record<string, { vi: string; en: string }> = {
  MISSING_IN_LEDGER: { vi: 'Polar có đơn nhưng D1 chưa ghi nhận', en: 'Polar order missing from D1 ledger' },
  MISSING_IN_POLAR: { vi: 'D1 có ghi nhận nhưng Polar không có đơn', en: 'D1 ledger row missing from Polar' },
  STATUS_MISMATCH: { vi: 'Trạng thái Polar và D1 lệch nhau', en: 'Polar and D1 statuses diverge' },
  GRANT_MISSING: { vi: 'Đơn đã trả tiền nhưng chưa cấp quyền', en: 'Paid order but entitlement not granted' },
  REFUND_NOT_APPLIED: { vi: 'Polar đã hoàn tiền nhưng D1 chưa thu hồi', en: 'Refunded in Polar but not revoked in D1' },
  VOID_STILL_GRANTED: { vi: 'Đơn bị huỷ nhưng quyền vẫn còn', en: 'Void order still granted' },
  PAID_WITHOUT_POLAR_ORDER: { vi: 'D1 báo đã trả tiền nhưng Polar chưa hoàn tất', en: 'D1 says paid but Polar order not completed' },
  AMOUNT_MISMATCH: { vi: 'Số tiền lệch giữa Polar và D1', en: 'Amount mismatch between Polar and D1' },
  ABANDONED_CHECKOUT: { vi: 'Checkout bỏ dở (vẫn pending)', en: 'Abandoned checkout (still pending)' },
};

const SEVERITY_COLOR: Record<ReconIssue['severity'], string> = {
  high: '#EA4335',
  medium: '#F29900',
  low: '#5F6368',
};

export const AdminRevenuePolarTab: React.FC<{ locale?: 'vi' | 'en' }> = ({ locale = 'vi' }) => {
  const pick = (text: { vi: string; en: string }) => (locale === 'vi' ? text.vi : text.en);
  const today = gmt7Today();
  const [from, setFrom] = useState<string>(() => shiftDays(gmt7Today(), -29));
  const [to, setTo] = useState<string>(today);
  const [interval, setInterval_] = useState<Interval>('day');
  const [tab, setTab] = useState<Tab>('overview');
  const [data, setData] = useState<RevenueData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ code: string; vi: string; en: string } | null>(null);
  const [planFilter, setPlanFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [search, setSearch] = useState('');

  const load = useCallback(async (windowFrom: string, windowTo: string, windowInterval: Interval) => {
    setLoading(true);
    setError(null);
    try {
      const { getFirebaseIdToken } = await import('../../lib/googleAuth');
      const token = await getFirebaseIdToken();
      if (!token) {
        setError({
          code: 'NOT_SIGNED_IN',
          vi: 'Chưa đăng nhập Admin — không gọi được API doanh thu.',
          en: 'Admin not signed in — the revenue API cannot be called.',
        });
        setData(null);
        return;
      }
      const qs = new URLSearchParams({ from: windowFrom, to: windowTo, interval: windowInterval }).toString();
      const resp = await fetch(`/api/admin/polar/revenue?${qs}`, { headers: { Authorization: `Bearer ${token}` } });
      const body = (await resp.json().catch(() => null)) as
        | { ok?: boolean; data?: RevenueData; code?: string; error?: { vi?: string; en?: string } }
        | null;
      if (!resp.ok || !body?.ok || !body.data) {
        setError({
          code: body?.code || `HTTP_${resp.status}`,
          vi: body?.error?.vi || 'Không lấy được dữ liệu doanh thu từ Polar.',
          en: body?.error?.en || 'Could not load revenue data from Polar.',
        });
        setData(null);
        return;
      }
      setData(body.data);
    } catch {
      setError({
        code: 'NETWORK',
        vi: 'Không kết nối được endpoint doanh thu.',
        en: 'Could not reach the revenue endpoint.',
      });
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(from, to, interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reindex = () => {
    if (Date.parse(`${from}T00:00:00Z`) > Date.parse(`${to}T00:00:00Z`)) {
      setError({
        code: 'INVALID_RANGE',
        vi: 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.',
        en: 'Start date must be on or before the end date.',
      });
      return;
    }
    void load(from, to, interval);
  };

  const planOptions = useMemo(() => {
    const set = new Set<string>();
    for (const o of data?.orders ?? []) if (o.planId) set.add(o.planId);
    for (const r of data?.reconciliation.rows ?? []) if (r.planId) set.add(r.planId);
    return [...set].sort();
  }, [data]);

  const statusOptions = useMemo(() => {
    const set = new Set<string>();
    for (const o of data?.orders ?? []) set.add(o.status);
    return [...set].sort();
  }, [data]);

  const reconRows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (data?.reconciliation.rows ?? []).filter((r) => {
      if (onlyIssues && r.issues.length === 0) return false;
      if (planFilter !== 'all' && r.planId !== planFilter) return false;
      if (statusFilter !== 'all' && r.polarStatus !== statusFilter) return false;
      if (!needle) return true;
      return (
        (r.customerEmail ?? '').toLowerCase().includes(needle) ||
        (r.orderId ?? '').toLowerCase().includes(needle) ||
        (r.checkoutId ?? '').toLowerCase().includes(needle) ||
        (r.productName ?? '').toLowerCase().includes(needle)
      );
    });
  }, [data, onlyIssues, planFilter, statusFilter, search]);

  const orderRows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (data?.orders ?? []).filter((o) => {
      if (planFilter !== 'all' && o.planId !== planFilter) return false;
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!needle) return true;
      return (
        (o.customerEmail ?? '').toLowerCase().includes(needle) ||
        o.id.toLowerCase().includes(needle) ||
        (o.checkoutId ?? '').toLowerCase().includes(needle) ||
        (o.productName ?? '').toLowerCase().includes(needle)
      );
    });
  }, [data, planFilter, statusFilter, search]);

  const metrics = data?.polar.metrics;
  const metricsTotals = metrics?.ok ? metrics.totals : null;
  const succeededRate =
    metricsTotals && metricsTotals.checkouts
      ? `${(((metricsTotals.succeededCheckouts ?? 0) / metricsTotals.checkouts) * 100).toFixed(1)}%`
      : '—';

  const kpi = (label: { vi: string; en: string }, value: string, hint: string, tone: 'plain' | 'good' | 'bad' = 'plain') => (
    <div className="bg-white border border-[#DADCE0] px-3 py-2.5 min-w-0" style={{ borderRadius: 0, boxShadow: 'none' }}>
      <div className="text-[10px] font-bold text-[#5F6368] uppercase truncate">{pick(label)}</div>
      <div
        className="text-lg font-bold truncate"
        style={{ ...MONO, color: tone === 'good' ? '#137333' : tone === 'bad' ? '#EA4335' : '#202124' }}
        title={value}
      >
        {value}
      </div>
      <div className="text-[10px] text-[#5F6368] truncate" title={hint}>{hint}</div>
    </div>
  );

  const unavailable = (code: string) => (
    <div className="bg-[#FEF7E0] border border-[#F29900] px-3 py-2 text-[11px] text-[#202124]" style={{ borderRadius: 0 }}>
      <span className="font-bold" style={MONO}>{code}</span>
      <span className="ml-1.5">
        {pick({ vi: 'nguồn dữ liệu này hiện không khả dụng — không hiển thị số ước lượng.', en: 'this source is unavailable right now — no estimated numbers are shown.' })}
      </span>
    </div>
  );

  const tabButton = (id: Tab, label: { vi: string; en: string }) => (
    <button
      key={id}
      type="button"
      onClick={() => setTab(id)}
      aria-pressed={tab === id}
      className={`min-h-[36px] px-2.5 text-[11px] font-bold border cursor-pointer ${
        tab === id ? 'bg-[#202124] text-white border-[#202124]' : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
      }`}
      style={{ borderRadius: 0 }}
    >
      {pick(label)}
    </button>
  );

  const exportRecon = () => {
    downloadCsv(
      `polar-reconcile-${from}_${to}.csv`,
      ['order_id', 'checkout_id', 'created_at', 'polar_status', 'ledger_status', 'granted', 'plan', 'product', 'customer', 'currency', 'total_cents', 'net_cents', 'refunded_cents', 'ledger_amount_usd', 'issues'],
      reconRows.map((r) => [
        r.orderId, r.checkoutId, r.createdAt, r.polarStatus, r.ledgerStatus, r.granted, r.planId,
        r.productName, r.customerEmail, r.currency, r.totalCents, r.netCents, r.refundedCents,
        r.ledgerAmountUsd, r.issues.map((i) => `${i.code}:${i.severity}`).join('|'),
      ]),
    );
  };

  const exportOrders = () => {
    downloadCsv(
      `polar-orders-${from}_${to}.csv`,
      ['order_id', 'created_at', 'status', 'paid', 'plan', 'product', 'customer', 'currency', 'subtotal_cents', 'discount_cents', 'tax_cents', 'net_cents', 'total_cents', 'refunded_cents', 'platform_fee_cents', 'billing_reason', 'checkout_id', 'subscription_id', 'invoice_number'],
      orderRows.map((o) => [
        o.id, o.createdAt, o.status, o.paid ? 1 : 0, o.planId, o.productName, o.customerEmail, o.currency,
        o.subtotalCents, o.discountCents, o.taxCents, o.netCents, o.totalCents, o.refundedCents,
        o.platformFeeCents, o.billingReason, o.checkoutId, o.subscriptionId, o.invoiceNumber,
      ]),
    );
  };

  return (
    <div className="space-y-3" style={{ borderRadius: 0 }}>
      <div className="bg-white border border-[#DADCE0] border-t-[3px] border-t-[#137333] px-3 py-2.5 flex flex-wrap items-center gap-2">
        <span className="w-8 h-8 bg-[#137333] text-white flex items-center justify-center shrink-0" style={{ borderRadius: 0 }}>
          <Wallet className="w-4 h-4" />
        </span>
        <div className="min-w-0 mr-auto">
          <h2 className="text-sm font-bold text-[#202124]">{pick({ vi: 'Doanh thu Polar & Đối soát', en: 'Polar Revenue & Reconciliation' })}</h2>
          <p className="text-[11px] text-[#5F6368] truncate">
            {pick({ vi: 'Nguồn thật: Polar API (metrics + orders) đối chiếu D1 polar_payments · GMT+7', en: 'Live sources: Polar API (metrics + orders) reconciled with D1 polar_payments · GMT+7' })}
          </p>
        </div>
        <label className="text-[10px] font-bold text-[#5F6368] uppercase flex items-center gap-1">
          {pick({ vi: 'Từ', en: 'From' })}
          <input
            type="date"
            value={from}
            max={to}
            onChange={(e) => setFrom(e.target.value)}
            className="min-h-[32px] px-1.5 border border-[#DADCE0] text-[11px] text-[#202124] bg-white"
            style={{ borderRadius: 0 }}
          />
        </label>
        <label className="text-[10px] font-bold text-[#5F6368] uppercase flex items-center gap-1">
          {pick({ vi: 'Đến', en: 'To' })}
          <input
            type="date"
            value={to}
            min={from}
            max={gmt7Today()}
            onChange={(e) => setTo(e.target.value)}
            className="min-h-[32px] px-1.5 border border-[#DADCE0] text-[11px] text-[#202124] bg-white"
            style={{ borderRadius: 0 }}
          />
        </label>
        <div className="flex items-center gap-1.5" role="group" aria-label={pick({ vi: 'Nhóm thời gian', en: 'Time interval' })}>
          {INTERVALS.map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => setInterval_(i)}
              aria-pressed={interval === i}
              className={`min-h-[32px] px-2 text-[11px] font-bold border cursor-pointer ${
                interval === i ? 'bg-[#202124] text-white border-[#202124]' : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
              }`}
              style={{ borderRadius: 0 }}
            >
              {i}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={reindex}
          disabled={loading}
          className="min-h-[32px] px-2.5 bg-white text-[#5F6368] border border-[#DADCE0] hover:text-[#202124] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          style={{ borderRadius: 0 }}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{pick({ vi: 'Tải lại', en: 'Reload' })}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {tabButton('overview', { vi: 'Tổng quan', en: 'Overview' })}
        {tabButton('reconcile', { vi: 'Đối soát', en: 'Reconciliation' })}
        {tabButton('transactions', { vi: 'Giao dịch', en: 'Transactions' })}
        <span className="ml-auto text-[10px] text-[#5F6368]" style={MONO}>
          {data ? `${pick({ vi: 'cập nhật', en: 'fetched' })} ${stamp(data.fetchedAt)}` : ''}
        </span>
      </div>

      <div className="min-h-[320px] space-y-3">
        {error ? (
          <div
            className={`bg-white border px-3 py-3 text-[11px] font-semibold ${error.code === 'POLAR_NOT_CONFIGURED' ? 'border-[#F29900] text-[#202124]' : 'border-[#EA4335] text-[#EA4335]'}`}
            role="alert"
          >
            <div className="flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span style={MONO}>{error.code}</span>
            </div>
            <p className="mt-1 font-normal">{pick({ vi: error.vi, en: error.en })}</p>
            {error.code === 'POLAR_NOT_CONFIGURED' && (
              <p className="mt-1 font-normal text-[#5F6368]">
                {pick({
                  vi: 'Đặt secret POLAR_ACCESS_TOKEN (scope orders:read + metrics:read) trong Cloudflare Pages → Settings → Environment variables, sau đó tải lại trang này.',
                  en: 'Set the POLAR_ACCESS_TOKEN secret (scopes orders:read + metrics:read) in Cloudflare Pages → Settings → Environment variables, then reload this page.',
                })}
              </p>
            )}
          </div>
        ) : !data ? (
          <div className="bg-white border border-[#DADCE0] px-3 py-3 text-[11px] text-[#5F6368]">
            {pick({ vi: 'Đang tải dữ liệu doanh thu từ Polar…', en: 'Loading revenue data from Polar…' })}
          </div>
        ) : (
          <>
            {tab === 'overview' && (
              <>
                <div className="bg-white border border-[#DADCE0] px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#5F6368]" style={{ borderRadius: 0 }}>
                  <span className="font-bold text-[#202124]">{pick({ vi: 'Cửa sổ', en: 'Window' })}</span>
                  <span style={MONO}>{data.window.from} → {data.window.to}</span>
                  <span style={MONO}>{data.window.days}d · {data.window.interval}</span>
                  <span className="font-bold text-[#202124]">Polar</span>
                  <span style={MONO}>{data.polar.apiBase}</span>
                  <span style={MONO} title={pick({ vi: 'organization_id', en: 'organization_id' })}>
                    org: {data.polar.organizationId ?? '—'}
                  </span>
                  <span style={MONO}>
                    orders: {data.polar.orders.ok
                      ? `${data.orders.length}${data.polar.orders.totalCount !== null ? `/${data.polar.orders.totalCount}` : ''}${data.polar.orders.truncated ? ' (cắt bớt)' : ''}`
                      : data.polar.orders.code}
                  </span>
                </div>

                {metrics && !metrics.ok && unavailable(metrics.code)}

                {metricsTotals && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {kpi({ vi: 'Doanh thu gộp', en: 'Gross revenue' }, money(metricsTotals.revenue), pick({ vi: 'Polar metrics · đã gồm thuế', en: 'Polar metrics · tax included' }))}
                    {kpi({ vi: 'Doanh thu thuần', en: 'Net revenue' }, money(metricsTotals.netRevenue), pick({ vi: 'Polar metrics · sau phí & hoàn', en: 'Polar metrics · after fees & refunds' }), 'good')}
                    {kpi({ vi: 'Số đơn', en: 'Orders' }, num(metricsTotals.orders), pick({ vi: 'Polar metrics', en: 'Polar metrics' }))}
                    {kpi({ vi: 'Giá trị đơn TB', en: 'Average order value' }, money(metricsTotals.averageOrderValue), pick({ vi: 'Polar metrics', en: 'Polar metrics' }))}
                    {kpi({ vi: 'Checkout thành công', en: 'Succeeded checkouts' }, `${num(metricsTotals.succeededCheckouts)} / ${num(metricsTotals.checkouts)}`, `${pick({ vi: 'tỷ lệ', en: 'rate' })} ${succeededRate}`)}
                    {kpi({ vi: 'MRR', en: 'MRR' }, money(metricsTotals.monthlyRecurringRevenue), pick({ vi: 'Polar metrics', en: 'Polar metrics' }))}
                    {kpi({ vi: 'Thuê bao đang hoạt động', en: 'Active subscriptions' }, num(metricsTotals.activeSubscriptions), pick({ vi: 'Polar metrics', en: 'Polar metrics' }))}
                    {kpi({ vi: 'Thuê bao huỷ trong kỳ', en: 'Canceled subscriptions' }, num(metricsTotals.canceledSubscriptions), pick({ vi: 'Polar metrics', en: 'Polar metrics' }), (metricsTotals.canceledSubscriptions ?? 0) > 0 ? 'bad' : 'plain')}
                  </div>
                )}

                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  {kpi({ vi: 'Tổng từ danh sách đơn', en: 'Sum of order rows' }, money(data.orderSum.totalCents), pick({ vi: 'Polar /v1/orders trong kỳ', en: 'Polar /v1/orders in window' }))}
                  {kpi({ vi: 'Thuần từ danh sách đơn', en: 'Net of order rows' }, money(data.orderSum.netCents), pick({ vi: 'Polar /v1/orders trong kỳ', en: 'Polar /v1/orders in window' }))}
                  {kpi({ vi: 'Đã hoàn tiền', en: 'Refunded' }, money(data.orderSum.refundedCents), `${num(data.orderSum.refundedOrders)} ${pick({ vi: 'đơn hoàn tiền', en: 'refunded orders' })}`, data.orderSum.refundedCents > 0 ? 'bad' : 'plain')}
                  {kpi({ vi: 'Đơn đã trả tiền', en: 'Paid orders' }, num(data.orderSum.paidOrders), pick({ vi: 'Polar /v1/orders', en: 'Polar /v1/orders' }), 'good')}
                  {kpi({ vi: 'Dòng sổ D1 trong kỳ', en: 'D1 ledger rows' }, num(data.ledger.length), data.ledgerError ? `error: ${data.ledgerError}` : pick({ vi: 'D1 polar_payments', en: 'D1 polar_payments' }))}
                </div>

                <div className="bg-white border border-[#DADCE0]" style={{ borderRadius: 0, boxShadow: 'none' }}>
                  <div className="px-3 py-2 border-b border-[#DADCE0] text-[11px] font-bold text-[#202124]">
                    {pick({ vi: 'Doanh thu theo gói / sản phẩm', en: 'Revenue by plan / product' })}
                    <span className="ml-2 font-normal text-[#5F6368]">{pick({ vi: 'từ danh sách đơn Polar', en: 'from Polar order rows' })}</span>
                  </div>
                  <div className="min-h-[96px] overflow-x-auto">
                    {data.productBreakdown.length === 0 ? (
                      <p className="px-3 py-3 text-[11px] text-[#5F6368]">{pick({ vi: 'Không có đơn nào trong khoảng đã chọn.', en: 'No orders in the selected window.' })}</p>
                    ) : (
                      <table className="w-full text-[11px] border-collapse">
                        <thead>
                          <tr className="text-[#5F6368] border-b border-[#DADCE0]">
                            <th className="text-left px-3 py-1.5 font-bold">{pick({ vi: 'Gói', en: 'Plan' })}</th>
                            <th className="text-left px-2 py-1.5 font-bold">{pick({ vi: 'Sản phẩm', en: 'Product' })}</th>
                            <th className="text-right px-2 py-1.5 font-bold">{pick({ vi: 'Đơn', en: 'Orders' })}</th>
                            <th className="text-right px-2 py-1.5 font-bold">{pick({ vi: 'Đã trả', en: 'Paid' })}</th>
                            <th className="text-right px-2 py-1.5 font-bold">{pick({ vi: 'Hoàn', en: 'Refunded' })}</th>
                            <th className="text-right px-2 py-1.5 font-bold">{pick({ vi: 'Gộp', en: 'Gross' })}</th>
                            <th className="text-right px-3 py-1.5 font-bold">{pick({ vi: 'Thuần', en: 'Net' })}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.productBreakdown.map((p) => (
                            <tr key={p.key} className="border-b border-[#F1F3F4] last:border-b-0">
                              <td className="px-3 py-1.5 text-[#202124] font-semibold" style={MONO}>{p.planId ?? '—'}</td>
                              <td className="px-2 py-1.5 text-[#5F6368] truncate max-w-[220px]" title={p.productName ?? ''}>{p.productName ?? '—'}</td>
                              <td className="px-2 py-1.5 text-right" style={MONO}>{num(p.orders)}</td>
                              <td className="px-2 py-1.5 text-right text-[#137333]" style={MONO}>{num(p.paidOrders)}</td>
                              <td className="px-2 py-1.5 text-right" style={{ ...MONO, color: p.refundedOrders > 0 ? '#EA4335' : '#5F6368' }}>{num(p.refundedOrders)}</td>
                              <td className="px-2 py-1.5 text-right" style={MONO}>{money(p.grossCents)}</td>
                              <td className="px-3 py-1.5 text-right font-bold" style={MONO}>{money(p.netCents)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>

                <div className="bg-white border border-[#DADCE0]" style={{ borderRadius: 0, boxShadow: 'none' }}>
                  <div className="px-3 py-2 border-b border-[#DADCE0] text-[11px] font-bold text-[#202124]">
                    {pick({ vi: 'Sổ D1 theo gói & trạng thái', en: 'D1 ledger by plan & status' })}
                  </div>
                  <div className="min-h-[72px] overflow-x-auto">
                    {data.ledgerError ? (
                      <p className="px-3 py-3 text-[11px] text-[#EA4335]" style={MONO}>{data.ledgerError}</p>
                    ) : data.ledgerBreakdown.length === 0 ? (
                      <p className="px-3 py-3 text-[11px] text-[#5F6368]">{pick({ vi: 'Chưa có dòng sổ nào trong khoảng đã chọn.', en: 'No ledger rows in the selected window.' })}</p>
                    ) : (
                      <table className="w-full text-[11px] border-collapse">
                        <thead>
                          <tr className="text-[#5F6368] border-b border-[#DADCE0]">
                            <th className="text-left px-3 py-1.5 font-bold">{pick({ vi: 'Gói', en: 'Plan' })}</th>
                            <th className="text-left px-2 py-1.5 font-bold">{pick({ vi: 'Trạng thái', en: 'Status' })}</th>
                            <th className="text-right px-2 py-1.5 font-bold">{pick({ vi: 'Số dòng', en: 'Rows' })}</th>
                            <th className="text-right px-2 py-1.5 font-bold">{pick({ vi: 'Đã cấp quyền', en: 'Granted' })}</th>
                            <th className="text-right px-3 py-1.5 font-bold">{pick({ vi: 'Tổng USD', en: 'Amount USD' })}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.ledgerBreakdown.map((r) => (
                            <tr key={`${r.planId}-${r.status}`} className="border-b border-[#F1F3F4] last:border-b-0">
                              <td className="px-3 py-1.5 text-[#202124] font-semibold" style={MONO}>{r.planId}</td>
                              <td className="px-2 py-1.5" style={MONO}>{r.status}</td>
                              <td className="px-2 py-1.5 text-right" style={MONO}>{num(r.rows)}</td>
                              <td className="px-2 py-1.5 text-right text-[#137333]" style={MONO}>{num(r.granted)}</td>
                              <td className="px-3 py-1.5 text-right" style={MONO}>{dollars(r.amountUsd)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </>
            )}

            {tab === 'reconcile' && (
              <>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  {kpi({ vi: 'Đơn Polar trong kỳ', en: 'Polar orders' }, num(data.reconciliation.summary.polarOrders), pick({ vi: 'Polar /v1/orders', en: 'Polar /v1/orders' }))}
                  {kpi({ vi: 'Dòng sổ D1', en: 'D1 ledger rows' }, num(data.reconciliation.summary.ledgerRows), pick({ vi: 'D1 polar_payments', en: 'D1 polar_payments' }))}
                  {kpi({ vi: 'Ghép được cặp', en: 'Matched pairs' }, num(data.reconciliation.summary.matched), pick({ vi: 'theo order_id → checkout_id', en: 'by order_id → checkout_id' }), 'good')}
                  {kpi({ vi: 'Khớp sạch', en: 'Clean matches' }, num(data.reconciliation.summary.clean), pick({ vi: 'không có sai lệch', en: 'no divergence' }), 'good')}
                  {kpi({ vi: 'Cần xử lý', en: 'Needs attention' }, num(data.reconciliation.summary.diverged), `${num(data.reconciliation.summary.severity.high)} ${pick({ vi: 'nghiêm trọng', en: 'high' })}`, data.reconciliation.summary.diverged > 0 ? 'bad' : 'plain')}
                </div>

                <div className="bg-white border border-[#DADCE0] px-3 py-2 flex flex-wrap items-center gap-2" style={{ borderRadius: 0 }}>
                  <ShieldCheck className="w-3.5 h-3.5 text-[#137333]" />
                  <span className="text-[11px] font-bold text-[#202124]">{pick({ vi: 'Bộ lọc đối soát', en: 'Reconciliation filters' })}</span>
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={pick({ vi: 'Email / order / checkout / sản phẩm', en: 'Email / order / checkout / product' })}
                    className="min-h-[32px] px-2 border border-[#DADCE0] text-[11px] text-[#202124] bg-white w-[240px]"
                    style={{ borderRadius: 0 }}
                  />
                  <select
                    value={planFilter}
                    onChange={(e) => setPlanFilter(e.target.value)}
                    className="min-h-[32px] px-1.5 border border-[#DADCE0] text-[11px] text-[#202124] bg-white"
                    style={{ borderRadius: 0 }}
                    aria-label={pick({ vi: 'Lọc theo gói', en: 'Filter by plan' })}
                  >
                    <option value="all">{pick({ vi: 'Tất cả gói', en: 'All plans' })}</option>
                    {planOptions.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="min-h-[32px] px-1.5 border border-[#DADCE0] text-[11px] text-[#202124] bg-white"
                    style={{ borderRadius: 0 }}
                    aria-label={pick({ vi: 'Lọc theo trạng thái Polar', en: 'Filter by Polar status' })}
                  >
                    <option value="all">{pick({ vi: 'Tất cả trạng thái', en: 'All statuses' })}</option>
                    {statusOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={() => setOnlyIssues((v) => !v)}
                    aria-pressed={onlyIssues}
                    className={`min-h-[32px] px-2 text-[11px] font-bold border cursor-pointer ${
                      onlyIssues ? 'bg-[#EA4335] text-white border-[#EA4335]' : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'
                    }`}
                    style={{ borderRadius: 0 }}
                  >
                    {pick({ vi: 'Chỉ dòng lệch', en: 'Diverged only' })}
                  </button>
                  <button
                    type="button"
                    onClick={exportRecon}
                    className="min-h-[32px] px-2 ml-auto bg-white text-[#5F6368] border border-[#DADCE0] hover:text-[#202124] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ borderRadius: 0 }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>

                {Object.keys(data.reconciliation.summary.issueCounts).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(data.reconciliation.summary.issueCounts).sort((a, b) => b[1] - a[1]).map(([code, count]) => (
                      <span key={code} className="inline-flex items-center gap-1.5 border border-[#DADCE0] bg-white px-2 min-h-[28px] text-[10px]" style={{ borderRadius: 0 }}>
                        <span className="font-bold text-[#202124]" style={MONO}>{code}</span>
                        <span className="text-[#5F6368]">{ISSUE_LABEL[code] ? pick(ISSUE_LABEL[code]) : ''}</span>
                        <span className="font-bold" style={MONO}>{count}</span>
                      </span>
                    ))}
                  </div>
                )}

                <div className="bg-white border border-[#DADCE0] overflow-x-auto" style={{ borderRadius: 0, boxShadow: 'none' }}>
                  <div className="px-3 py-2 border-b border-[#DADCE0] text-[11px] font-bold text-[#202124]">
                    {pick({ vi: 'Bảng đối soát: Polar ⇄ D1', en: 'Reconciliation: Polar ⇄ D1' })}
                    <span className="ml-2 font-normal text-[#5F6368]" style={MONO}>{reconRows.length} / {data.reconciliation.rows.length}</span>
                  </div>
                  {reconRows.length === 0 ? (
                    <p className="px-3 py-3 text-[11px] text-[#5F6368]">{pick({ vi: 'Không có dòng nào khớp bộ lọc.', en: 'No rows match the filters.' })}</p>
                  ) : (
                    <table className="w-full text-[11px] border-collapse">
                      <thead>
                        <tr className="text-[#5F6368] border-b border-[#DADCE0]">
                          <th className="text-left px-3 py-1.5 font-bold">{pick({ vi: 'Thời điểm', en: 'Created' })}</th>
                          <th className="text-left px-2 py-1.5 font-bold">{'Polar status'}</th>
                          <th className="text-left px-2 py-1.5 font-bold">{'D1 status'}</th>
                          <th className="text-left px-2 py-1.5 font-bold">{pick({ vi: 'Gói', en: 'Plan' })}</th>
                          <th className="text-left px-2 py-1.5 font-bold">{pick({ vi: 'Khách', en: 'Customer' })}</th>
                          <th className="text-left px-2 py-1.5 font-bold">order_id</th>
                          <th className="text-right px-2 py-1.5 font-bold">{pick({ vi: 'Tổng', en: 'Total' })}</th>
                          <th className="text-left px-3 py-1.5 font-bold">{pick({ vi: 'Vấn đề', en: 'Issues' })}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reconRows.slice(0, 400).map((r) => (
                          <tr key={r.key} className="border-b border-[#F1F3F4] last:border-b-0 align-top">
                            <td className="px-3 py-1.5 text-[#5F6368] whitespace-nowrap" style={MONO}>{stamp(r.createdAt)}</td>
                            <td className="px-2 py-1.5" style={MONO}>{r.polarStatus ?? '—'}</td>
                            <td className="px-2 py-1.5" style={{ ...MONO, color: r.ledgerStatus === 'paid' ? '#137333' : '#202124' }}>
                              {r.ledgerStatus ?? '—'}{r.granted === 1 ? ' · ✓' : ''}
                            </td>
                            <td className="px-2 py-1.5 text-[#202124]" style={MONO}>{r.planId ?? '—'}</td>
                            <td className="px-2 py-1.5 text-[#5F6368] truncate max-w-[180px]" title={r.customerEmail ?? ''}>{r.customerEmail ?? '—'}</td>
                            <td className="px-2 py-1.5 text-[#5F6368] truncate max-w-[160px]" style={MONO} title={r.orderId ?? ''}>{r.orderId ?? '—'}</td>
                            <td className="px-2 py-1.5 text-right" style={MONO}>{money(r.totalCents, r.currency)}</td>
                            <td className="px-3 py-1.5">
                              {r.issues.length === 0 ? (
                                <span className="inline-flex items-center gap-1 text-[#137333] text-[10px]"><Check className="w-3 h-3" />OK</span>
                              ) : (
                                <span className="flex flex-wrap gap-1">
                                  {r.issues.map((issue) => (
                                    <span
                                      key={`${r.key}-${issue.code}`}
                                      className="inline-flex items-center gap-1 border px-1.5 min-h-[20px] text-[10px] font-bold"
                                      style={{ borderRadius: 0, borderColor: SEVERITY_COLOR[issue.severity], color: SEVERITY_COLOR[issue.severity] }}
                                      title={ISSUE_LABEL[issue.code] ? pick(ISSUE_LABEL[issue.code]) : issue.code}
                                    >
                                      {issue.code}
                                    </span>
                                  ))}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
                {reconRows.length > 400 && (
                  <p className="text-[10px] text-[#5F6368]">{pick({ vi: 'Chỉ hiển thị 400 dòng đầu — dùng CSV để xem toàn bộ.', en: 'Showing the first 400 rows — use CSV for the full set.' })}</p>
                )}
              </>
            )}

            {tab === 'transactions' && (
              <>
                <div className="bg-white border border-[#DADCE0] px-3 py-2 flex flex-wrap items-center gap-2" style={{ borderRadius: 0 }}>
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={pick({ vi: 'Email / order / checkout / sản phẩm', en: 'Email / order / checkout / product' })}
                    className="min-h-[32px] px-2 border border-[#DADCE0] text-[11px] text-[#202124] bg-white w-[240px]"
                    style={{ borderRadius: 0 }}
                  />
                  <select
                    value={planFilter}
                    onChange={(e) => setPlanFilter(e.target.value)}
                    className="min-h-[32px] px-1.5 border border-[#DADCE0] text-[11px] text-[#202124] bg-white"
                    style={{ borderRadius: 0 }}
                    aria-label={pick({ vi: 'Lọc theo gói', en: 'Filter by plan' })}
                  >
                    <option value="all">{pick({ vi: 'Tất cả gói', en: 'All plans' })}</option>
                    {planOptions.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="min-h-[32px] px-1.5 border border-[#DADCE0] text-[11px] text-[#202124] bg-white"
                    style={{ borderRadius: 0 }}
                    aria-label={pick({ vi: 'Lọc theo trạng thái', en: 'Filter by status' })}
                  >
                    <option value="all">{pick({ vi: 'Tất cả trạng thái', en: 'All statuses' })}</option>
                    {statusOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <span className="text-[10px] text-[#5F6368]" style={MONO}>{orderRows.length} / {data.orders.length}</span>
                  <button
                    type="button"
                    onClick={exportOrders}
                    className="min-h-[32px] px-2 ml-auto bg-white text-[#5F6368] border border-[#DADCE0] hover:text-[#202124] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ borderRadius: 0 }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>

                <div className="bg-white border border-[#DADCE0] overflow-x-auto" style={{ borderRadius: 0, boxShadow: 'none' }}>
                  <div className="px-3 py-2 border-b border-[#DADCE0] text-[11px] font-bold text-[#202124]">
                    {pick({ vi: 'Đơn hàng Polar trong kỳ', en: 'Polar orders in window' })}
                  </div>
                  {data.polar.orders.ok === false ? (
                    <p className="px-3 py-3 text-[11px] text-[#EA4335]" style={MONO}>{data.polar.orders.code}</p>
                  ) : orderRows.length === 0 ? (
                    <p className="px-3 py-3 text-[11px] text-[#5F6368]">{pick({ vi: 'Không có đơn nào trong khoảng đã chọn.', en: 'No orders in the selected window.' })}</p>
                  ) : (
                    <table className="w-full text-[11px] border-collapse">
                      <thead>
                        <tr className="text-[#5F6368] border-b border-[#DADCE0]">
                          <th className="text-left px-3 py-1.5 font-bold">{pick({ vi: 'Thời điểm', en: 'Created' })}</th>
                          <th className="text-left px-2 py-1.5 font-bold">{pick({ vi: 'Trạng thái', en: 'Status' })}</th>
                          <th className="text-left px-2 py-1.5 font-bold">{pick({ vi: 'Gói', en: 'Plan' })}</th>
                          <th className="text-left px-2 py-1.5 font-bold">{pick({ vi: 'Khách', en: 'Customer' })}</th>
                          <th className="text-left px-2 py-1.5 font-bold">order_id</th>
                          <th className="text-right px-2 py-1.5 font-bold">{pick({ vi: 'Gộp', en: 'Gross' })}</th>
                          <th className="text-right px-2 py-1.5 font-bold">{pick({ vi: 'Thuế', en: 'Tax' })}</th>
                          <th className="text-right px-2 py-1.5 font-bold">{pick({ vi: 'Thuần', en: 'Net' })}</th>
                          <th className="text-right px-2 py-1.5 font-bold">{pick({ vi: 'Đã hoàn', en: 'Refunded' })}</th>
                          <th className="text-left px-3 py-1.5 font-bold">checkout_id</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orderRows.slice(0, 400).map((o) => (
                          <tr key={o.id} className="border-b border-[#F1F3F4] last:border-b-0">
                            <td className="px-3 py-1.5 text-[#5F6368] whitespace-nowrap" style={MONO}>{stamp(o.createdAt)}</td>
                            <td className="px-2 py-1.5" style={{ ...MONO, color: o.status === 'paid' ? '#137333' : o.status === 'refunded' || o.status === 'partially_refunded' ? '#EA4335' : '#202124' }}>{o.status}</td>
                            <td className="px-2 py-1.5 text-[#202124]" style={MONO}>{o.planId ?? '—'}</td>
                            <td className="px-2 py-1.5 text-[#5F6368] truncate max-w-[180px]" title={o.customerEmail ?? ''}>{o.customerEmail ?? '—'}</td>
                            <td className="px-2 py-1.5 text-[#5F6368] truncate max-w-[150px]" style={MONO} title={o.id}>{o.id}</td>
                            <td className="px-2 py-1.5 text-right" style={MONO}>{money(o.totalCents, o.currency)}</td>
                            <td className="px-2 py-1.5 text-right text-[#5F6368]" style={MONO}>{money(o.taxCents, o.currency)}</td>
                            <td className="px-2 py-1.5 text-right font-bold" style={MONO}>{money(o.netCents, o.currency)}</td>
                            <td className="px-2 py-1.5 text-right" style={{ ...MONO, color: (o.refundedCents ?? 0) > 0 ? '#EA4335' : '#5F6368' }}>{money(o.refundedCents, o.currency)}</td>
                            <td className="px-3 py-1.5 text-[#5F6368] truncate max-w-[150px]" style={MONO} title={o.checkoutId ?? ''}>{o.checkoutId ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
                {orderRows.length > 400 && (
                  <p className="text-[10px] text-[#5F6368]">{pick({ vi: 'Chỉ hiển thị 400 dòng đầu — dùng CSV để xem toàn bộ.', en: 'Showing the first 400 rows — use CSV for the full set.' })}</p>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};
