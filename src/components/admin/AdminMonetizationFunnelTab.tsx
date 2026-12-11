import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';

interface FunnelTotalsRow { event_name: string; n: number; users: number }
interface FunnelBreakdownRow { event_name: string; n: number }
interface FunnelDailyRow { day: string; event_name: string; n: number }

interface MonetizationFunnelData {
  days: number;
  since: string;
  totals: FunnelTotalsRow[];
  byGate: Array<FunnelBreakdownRow & { gate: string }>;
  byPlan: Array<FunnelBreakdownRow & { plan_id: string }>;
  byProvider: Array<FunnelBreakdownRow & { provider: string }>;
  daily: FunnelDailyRow[];
  trial: { redeemedUsers: number; expiredUsers: number; convertedUsers: number };
}

const FUNNEL_STEPS = ['paywall_impression', 'paywall_click', 'checkout_start', 'checkout_complete'] as const;
const DAYS_OPTIONS = [7, 14, 30] as const;
type DaysOption = (typeof DAYS_OPTIONS)[number];

const MONO = { fontFamily: "'JetBrains Mono', monospace" } as const;

function pct(part: number, whole: number): string {
  if (!whole) return '—';
  return `${((part / whole) * 100).toFixed(1)}%`;
}

/**
 * API Hub → Monetization Funnel (`/admin/funnel`).
 * Reads D1 `monetization_events` via GET /api/admin/monetization-funnel
 * (Admin SSO). Unique users are computed server-side with
 * COALESCE(user_sub, anon_id). Flat design: 0px radius, no shadows, CLS=0.
 */
export const AdminMonetizationFunnelTab: React.FC<{ locale?: 'vi' | 'en' }> = ({ locale = 'vi' }) => {
  const pick = (text: { vi: string; en: string }) => (text.en);
  const [days, setDays] = useState<DaysOption>(7);
  const [data, setData] = useState<MonetizationFunnelData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (windowDays: DaysOption) => {
    setLoading(true);
    setError(null);
    try {
      const { getFirebaseIdToken } = await import('../../lib/googleAuth');
      const token = await getFirebaseIdToken();
      if (!token) {
        setError(pick({ vi: 'Chưa đăng nhập Admin.', en: 'Admin not signed in.' }));
        setData(null);
        return;
      }
      const resp = await fetch(`/api/admin/monetization-funnel?days=${windowDays}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = (await resp.json()) as { ok?: boolean; data?: MonetizationFunnelData };
      if (!json.ok || !json.data) throw new Error('Bad funnel payload');
      setData(json.data);
    } catch {
      setError(pick({ vi: 'Không tải được dữ liệu phễu monetization.', en: 'Could not load monetization funnel data.' }));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  const totalsByEvent = useMemo(() => {
    const map = new Map<string, FunnelTotalsRow>();
    for (const row of data?.totals ?? []) map.set(row.event_name, row);
    return map;
  }, [data]);

  const dailyTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of data?.daily ?? []) map.set(row.day, (map.get(row.day) ?? 0) + row.n);
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, n]) => ({ day, n }));
  }, [data]);
  const dailyMax = Math.max(1, ...dailyTotals.map((d) => d.n));

  const trialExpiredPct = data && data.trial.redeemedUsers ? pct(data.trial.expiredUsers, data.trial.redeemedUsers) : '—';
  const trialPaidPct = data && data.trial.redeemedUsers ? pct(data.trial.convertedUsers, data.trial.redeemedUsers) : '—';

  const renderBreakdown = (
    title: { vi: string; en: string },
    rows: Array<{ key: string; event_name: string; n: number }>,
  ) => (
    <div className="bg-white border border-[#DADCE0]">
      <div className="px-3 py-2 border-b border-[#DADCE0] text-[11px] font-bold text-[#202124]">{pick(title)}</div>
      <div className="min-h-[120px]">
        {rows.length === 0 ? (
          <p className="px-3 py-3 text-[11px] text-[#5F6368]">{pick({ vi: 'Chưa có sự kiện.', en: 'No events yet.' })}</p>
        ) : (
          rows.slice(0, 12).map((r) => (
            <div key={`${r.key}-${r.event_name}`} className="px-3 py-1.5 flex items-center justify-between gap-2 border-b border-[#F1F3F4] last:border-b-0">
              <span className="text-[11px] text-[#202124] truncate">{r.key} <span className="text-[#5F6368]">· {r.event_name}</span></span>
              <span className="text-[11px] font-bold text-[#202124] shrink-0" style={MONO}>{r.n.toLocaleString('en-US')}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-3" style={{ borderRadius: 0 }}>
      <div className="bg-white border border-[#DADCE0] border-t-[3px] border-t-[#137333] px-3 py-2.5 flex flex-wrap items-center gap-2">
        <span className="w-8 h-8 bg-[#137333] text-white flex items-center justify-center shrink-0" style={{ borderRadius: 0 }}>
          <BarChart3 className="w-4 h-4" />
        </span>
        <div className="min-w-0 mr-auto">
          <h2 className="text-sm font-bold text-[#202124]">{pick({ vi: 'Phễu Monetization', en: 'Monetization Funnel' })}</h2>
          <p className="text-[11px] text-[#5F6368]">
            {pick({ vi: 'Sự kiện từ D1 monetization_events · unique = COALESCE(user_sub, anon_id)', en: 'Events from D1 monetization_events · unique = COALESCE(user_sub, anon_id)' })}
            {data ? ` · ${pick({ vi: 'kể từ', en: 'since'})} ${data.since.slice(0, 10)}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-1.5" role="group" aria-label={pick({ vi: 'Khoảng thời gian', en: 'Time window' })}>
          {DAYS_OPTIONS.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={days === d}
              onClick={() => setDays(d)}
              className={`min-h-[32px] px-2.5 text-[11px] font-bold border cursor-pointer ${days === d ? 'bg-[#202124] text-white border-[#202124]' : 'bg-white text-[#5F6368] border-[#DADCE0] hover:text-[#202124]'}`}
              style={{ borderRadius: 0 }}
            >
              <span style={MONO}>{d}d</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => void load(days)}
            disabled={loading}
            className="min-h-[32px] px-2.5 bg-white text-[#5F6368] border border-[#DADCE0] hover:text-[#202124] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            style={{ borderRadius: 0 }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{pick({ vi: 'Làm mới', en: 'Refresh' })}</span>
          </button>
        </div>
      </div>

      <div className="min-h-[220px]">
        {error ? (
          <div className="bg-white border border-[#EA4335] px-3 py-3 text-[11px] font-semibold text-[#EA4335]" role="alert">{error}</div>
        ) : !data ? (
          <div className="bg-white border border-[#DADCE0] px-3 py-3 text-[11px] text-[#5F6368]">
            {pick({ vi: 'Đang tải dữ liệu phễu…', en: 'Loading funnel data…' })}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {FUNNEL_STEPS.map((step, i) => {
                const row = totalsByEvent.get(step);
                const prev = i > 0 ? totalsByEvent.get(FUNNEL_STEPS[i - 1]) : undefined;
                return (
                  <div key={step} className="bg-white border border-[#DADCE0] px-3 py-2.5" style={{ borderRadius: 0, boxShadow: 'none' }}>
                    <div className="text-[10px] font-bold text-[#5F6368] uppercase truncate">{step}</div>
                    <div className="text-xl font-bold text-[#202124]" style={MONO}>{(row?.n ?? 0).toLocaleString('en-US')}</div>
                    <div className="text-[11px] text-[#5F6368]" style={MONO}>
                      {pick({ vi: 'user unique', en: 'unique users'})}: {(row?.users ?? 0).toLocaleString('en-US')}
                      {prev ? ` · ${pct(row?.n ?? 0, prev.n)} ${pick({ vi: 'so với bước trước', en: 'vs prev step'})}` : ''}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-white border border-[#DADCE0] px-3 py-2.5" style={{ borderRadius: 0, boxShadow: 'none' }}>
                <div className="text-[10px] font-bold text-[#5F6368] uppercase">{pick({ vi: 'Trial đã đổi', en: 'Trials redeemed' })}</div>
                <div className="text-xl font-bold text-[#202124]" style={MONO}>{data.trial.redeemedUsers.toLocaleString('en-US')}</div>
                <div className="text-[11px] text-[#5F6368]">
                  {pick({ vi: 'đã hết hạn', en: 'expired'})}: <span style={MONO}>{data.trial.expiredUsers.toLocaleString('en-US')} ({trialExpiredPct})</span>
                </div>
              </div>
              <div className="bg-white border border-[#DADCE0] px-3 py-2.5" style={{ borderRadius: 0, boxShadow: 'none' }}>
                <div className="text-[10px] font-bold text-[#5F6368] uppercase">{pick({ vi: 'Trial → trả tiền', en: 'Trial → paid' })}</div>
                <div className="text-xl font-bold text-[#137333]" style={MONO}>{data.trial.convertedUsers.toLocaleString('en-US')}</div>
                <div className="text-[11px] text-[#5F6368]" style={MONO}>{trialPaidPct} {pick({ vi: 'của trial đã đổi', en: 'of redeemed trials'})}</div>
              </div>
              <div className="bg-white border border-[#DADCE0] px-3 py-2.5" style={{ borderRadius: 0, boxShadow: 'none' }}>
                <div className="text-[10px] font-bold text-[#5F6368] uppercase">{pick({ vi: 'Checkout hoàn tất', en: 'Checkout complete' })}</div>
                <div className="text-xl font-bold text-[#202124]" style={MONO}>{(totalsByEvent.get('checkout_complete')?.n ?? 0).toLocaleString('en-US')}</div>
                <div className="text-[11px] text-[#5F6368]">{pick({ vi: 'ghi server-side (Polar/VietQR duyệt)', en: 'recorded server-side (Polar / approved VietQR)' })}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              {renderBreakdown(
                { vi: 'Theo cổng (gate)', en: 'By gate' },
                data.byGate.map((r) => ({ key: r.gate, event_name: r.event_name, n: r.n })),
              )}
              {renderBreakdown(
                { vi: 'Theo gói (plan)', en: 'By plan' },
                data.byPlan.map((r) => ({ key: r.plan_id, event_name: r.event_name, n: r.n })),
              )}
              {renderBreakdown(
                { vi: 'Theo nhà cung cấp', en: 'By provider' },
                data.byProvider.map((r) => ({ key: r.provider, event_name: r.event_name, n: r.n })),
              )}
            </div>

            <div className="bg-white border border-[#DADCE0]" style={{ borderRadius: 0, boxShadow: 'none' }}>
              <div className="px-3 py-2 border-b border-[#DADCE0] text-[11px] font-bold text-[#202124]">
                {pick({ vi: 'Sự kiện theo ngày', en: 'Events per day' })}
              </div>
              <div className="min-h-[120px] px-3 py-2.5 flex items-end gap-1.5 overflow-x-auto">
                {dailyTotals.length === 0 ? (
                  <p className="text-[11px] text-[#5F6368]">{pick({ vi: 'Chưa có sự kiện.', en: 'No events yet.' })}</p>
                ) : (
                  dailyTotals.map((d) => (
                    <div key={d.day} className="flex flex-col items-center gap-1 shrink-0" title={`${d.day}: ${d.n}`}>
                      <span className="text-[9px] text-[#5F6368]" style={MONO}>{d.n}</span>
                      <div className="w-6 bg-[#137333]" style={{ height: `${Math.max(4, Math.round((d.n / dailyMax) * 72))}px`, borderRadius: 0 }} />
                      <span className="text-[9px] text-[#5F6368]" style={MONO}>{d.day.slice(5)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
