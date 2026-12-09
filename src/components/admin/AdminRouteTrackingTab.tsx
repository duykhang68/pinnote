import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Link2, RefreshCw, Search, Trash2 } from 'lucide-react';
import type { TechBlogPostEntry } from '../../types/admin';
import { isTechBlogPubliclyVisible } from '../../lib/adminStore';
import { formatGmt7 } from '../../lib/promoCodes';
import {
  buildRouteTrackingRegistry,
  clearLocalRouteEvents,
  clearServerRouteEvents,
  fetchServerRouteEvents,
  loadLocalRouteEvents,
  mergeRouteEvents,
  summarizeRouteTracking,
  type RouteVisitEvent,
} from '../../lib/routeTracking';

interface AdminRouteTrackingTabProps {
  posts: TechBlogPostEntry[];
  onToast: (msg: string) => void;
}

/**
 * API Hub → Route Tracking Analytics.
 * Every route/menu carries a deterministic `trk_api_<slug>_<hash>` code;
 * visits recorded in-app (and ingested server-side when a backend exists)
 * are aggregated here per code with sessions, users, and last-visit times.
 */
export const AdminRouteTrackingTab: React.FC<AdminRouteTrackingTabProps> = ({ posts, onToast }) => {
  const [serverEvents, setServerEvents] = useState<RouteVisitEvent[] | null>(null);
  const [localTick, setLocalTick] = useState(0);
  const [query, setQuery] = useState('');
  const [resetConfirm, setResetConfirm] = useState(false);
  const [loadingServer, setLoadingServer] = useState(false);

  const loadServer = useCallback(async () => {
    setLoadingServer(true);
    const events = await fetchServerRouteEvents();
    setServerEvents(events);
    setLoadingServer(false);
    return events;
  }, []);

  useEffect(() => {
    void loadServer();
  }, [loadServer]);

  const publishedPosts = useMemo(() => posts.filter((p) => isTechBlogPubliclyVisible(p)), [posts]);
  const registry = useMemo(() => buildRouteTrackingRegistry(publishedPosts), [publishedPosts]);

  const mergedEvents = useMemo(() => {
    const local = loadLocalRouteEvents();
    return mergeRouteEvents(local, serverEvents ?? []);
    // localTick forces a re-read after reset/recording changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverEvents, localTick]);

  const summary = useMemo(
    () => summarizeRouteTracking(registry, mergedEvents),
    [registry, mergedEvents]
  );

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return summary.rows;
    return summary.rows.filter((r) =>
      [r.code, r.path, r.labelVi, r.labelEn].join(' ').toLowerCase().includes(q)
    );
  }, [summary.rows, query]);

  const topRow = summary.rows.find((r) => r.visits > 0) ?? null;

  const copyText = async (text: string, whatVi: string, whatEn: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`${whatVi} đã được sao chép · ${whatEn} copied`);
    } catch {
      onToast(`${whatVi}: ${text}`);
    }
  };

  const handleReset = async () => {
    clearLocalRouteEvents();
    await clearServerRouteEvents();
    setLocalTick((t) => t + 1);
    setResetConfirm(false);
    onToast('Đã xóa toàn bộ số liệu tracking link. · All link-tracking metrics cleared.');
  };

  return (
    <div className="space-y-3">
      {/* Header + actions */}
      <div className="bg-white border border-[#DADCE0] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="m-0 text-xs font-bold text-[#202124] flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-[#137333]" />
              Thống kê Tracking Link (API Hub)
              <span className="sr-only">Route Tracking Analytics</span>
            </h3>
            <p className="m-0 text-[10px] text-[#5F6368]">
              Mỗi route/menu có một mã `trk_api_…` xác định; lượt thăm được ghi khi chuyển trang trong app và hợp nhất theo ID sự kiện.
              <span className="block text-[10px] text-[#444746]">
                Every route/menu carries a deterministic `trk_api_…` code; visits are recorded on in-app navigation and merged by event ID.
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                void loadServer().then(() => setLocalTick((t) => t + 1));
              }}
              disabled={loadingServer}
              className="min-h-[44px] px-3 bg-white border border-[#DADCE0] text-[#202124] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Tải lại · Reload
            </button>
            {resetConfirm ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="font-mono-num text-[10px] font-bold text-[#EA4335]">XÓA HẾT SỐ LIỆU? · RESET ALL?</span>
                <button
                  type="button"
                  onClick={() => void handleReset()}
                  className="min-h-[44px] px-2.5 bg-[#EA4335] text-white border border-[#EA4335] text-[11px] font-bold cursor-pointer"
                >
                  Xác nhận xóa · Confirm reset
                </button>
                <button
                  type="button"
                  onClick={() => setResetConfirm(false)}
                  className="min-h-[44px] px-2.5 bg-white border border-[#DADCE0] text-[11px] font-semibold cursor-pointer"
                >
                  Hủy · Cancel
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setResetConfirm(true)}
                className="min-h-[44px] px-3 bg-white border border-[#EA4335] text-[#EA4335] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Đặt lại số liệu · Reset metrics
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#DADCE0] divide-x divide-y lg:divide-y-0 divide-[#DADCE0]">
          <div className="p-2.5">
            <div className="font-mono-num text-base font-bold tabular-nums text-[#202124]">{registry.length}</div>
            <div className="text-[9px] font-bold uppercase text-[#5F6368]">Mã tracking · Tracking codes</div>
          </div>
          <div className="p-2.5">
            <div className="font-mono-num text-base font-bold tabular-nums text-[#137333]">{summary.totalVisits}</div>
            <div className="text-[9px] font-bold uppercase text-[#5F6368]">Tổng lượt thăm · Total visits</div>
          </div>
          <div className="p-2.5">
            <div className="font-mono-num text-base font-bold tabular-nums text-[#202124]">
              {summary.uniqueSessions}
              <span className="text-[10px] text-[#5F6368]"> · {summary.uniqueUsers} người dùng · users</span>
            </div>
            <div className="text-[9px] font-bold uppercase text-[#5F6368]">Phiên · Sessions</div>
          </div>
          <div className="p-2.5 min-w-0">
            <div className="font-mono-num text-[11px] font-bold tabular-nums text-[#202124] truncate" title={topRow?.code}>
              {topRow ? topRow.code : '—'}
            </div>
            <div className="text-[9px] font-bold uppercase text-[#5F6368]">
              Link mạnh nhất · Top link{topRow ? ` (${topRow.path})` : ''}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#444746]">
          <span>
            Nguồn dữ liệu · Data source:{' '}
            <strong className="text-[#202124]">
              {serverEvents ? 'Máy chủ + thiết bị này · Server + this device' : 'Thiết bị này (host tĩnh) · This device (static host)'}
            </strong>
          </span>
          <span className="font-mono-num tabular-nums">
            {mergedEvents.length} sự kiện · events (khử trùng theo ID · deduped by ID)
          </span>
        </div>

        <div className="flex items-center gap-2 border border-[#DADCE0] px-2.5 min-h-[44px] bg-[#F8F9FA]">
          <Search className="w-3.5 h-3.5 text-[#5F6368] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo mã trk_api…, đường dẫn hoặc nhãn… · Filter by trk_api… code, path, or label…"
            aria-label="Tìm mã tracking · Filter tracking codes"
            className="flex-1 min-w-0 bg-transparent font-mono-num text-xs focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="min-h-[32px] px-2 text-[10px] font-bold text-[#5F6368] cursor-pointer shrink-0"
            >
              Xóa · Clear
            </button>
          )}
        </div>
      </div>

      {/* Registry table */}
      <div className="bg-white border border-[#DADCE0]">
        <div className="overflow-x-auto flat-scroll">
          <table className="w-full border-collapse text-left text-[11px] min-w-[720px]">
            <thead>
              <tr className="border-b border-[#DADCE0] bg-[#F8F9FA] text-[9px] uppercase text-[#5F6368]">
                <th className="px-2.5 py-2">Mã tracking · Tracking code</th>
                <th className="px-2.5 py-2">Đường dẫn · Route</th>
                <th className="px-2.5 py-2 text-right">Lượt thăm · Visits</th>
                <th className="px-2.5 py-2 text-right">Phiên / Người dùng · Sessions / Users</th>
                <th className="px-2.5 py-2 text-right">Thăm gần nhất · Last visited (GMT+7)</th>
                <th className="px-2.5 py-2 text-right">Thao tác · Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DADCE0]">
              {filteredRows.map((row) => (
                <tr key={row.code} className={row.visits > 0 ? 'bg-white' : 'bg-white opacity-70'}>
                  <td className="px-2.5 py-2">
                    <span className="font-mono-num text-[10px] font-bold tabular-nums text-[#137333] break-all">{row.code}</span>
                  </td>
                  <td className="px-2.5 py-2 min-w-0">
                    <a href={row.path} target="_blank" rel="noreferrer" className="font-mono-num text-[11px] text-[#4285F4] hover:underline break-all">
                      {row.path}
                    </a>
                    <span className="block text-[10px] font-semibold text-[#202124] truncate">
                      {row.labelVi}
                      <span className="block text-[9px] font-medium text-[#5F6368]">{row.labelEn}</span>
                    </span>
                  </td>
                  <td className="px-2.5 py-2 text-right align-top">
                    <span className="font-mono-num tabular-nums font-bold text-[#202124]">{row.visits}</span>
                    <span className="block mt-1 h-[7px] w-[96px] ml-auto border border-[#DADCE0] bg-[#F8F9FA]">
                      <span
                        className="block h-full"
                        style={{ width: `${Math.min(100, row.sharePercent)}%`, backgroundColor: row.sharePercent >= 20 ? '#137333' : '#34A853' }}
                      />
                    </span>
                    <span className="block font-mono-num tabular-nums text-[9px] text-[#5F6368]">{row.sharePercent}%</span>
                  </td>
                  <td className="px-2.5 py-2 text-right align-top font-mono-num tabular-nums text-[#3C4043]">
                    {row.uniqueSessions} / {row.uniqueUsers}
                  </td>
                  <td className="px-2.5 py-2 text-right align-top font-mono-num tabular-nums text-[#3C4043]">
                    {row.lastVisitedAt ? formatGmt7(new Date(row.lastVisitedAt)) : 'Chưa ghi nhận · Not recorded'}
                  </td>
                  <td className="px-2.5 py-2 align-top">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => void copyText(row.code, 'Mã tracking', 'Tracking code')}
                        aria-label={`Sao chép mã ${row.code} · Copy tracking code ${row.code}`}
                        className="min-h-[36px] px-2 bg-white border border-[#DADCE0] text-[#3C4043] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        Mã · Code
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyText(`${window.location.origin}${row.path}`, 'Link', 'Link')}
                        aria-label={`Sao chép link ${row.path} · Copy link ${row.path}`}
                        className="min-h-[36px] px-2 bg-white border border-[#137333] text-[#137333] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Link2 className="w-3 h-3" />
                        Link
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filteredRows.length === 0 && (
          <p className="m-0 p-3 text-xs text-[#5F6368]">
            Không mã tracking nào khớp bộ lọc. · No tracking codes match your filter.
          </p>
        )}
      </div>

      <p className="m-0 text-[10px] leading-relaxed text-[#444746]">
        Mã được sinh xác định từ đường dẫn chuẩn nên ổn định trên mọi thiết bị; lượt thăm được ghi ngay khi điều hướng trong app và gửi kèm máy chủ khi có backend. Trên host tĩnh, bảng này tổng hợp dữ liệu của chính trình duyệt/thiết bị admin đang mở.
        <span className="block">
          Codes are deterministic from the canonical path, so they are stable across devices; visits are recorded on in-app navigation and forwarded to the server when a backend exists. On static hosting this table aggregates the admin browser/device itself.
        </span>
      </p>
    </div>
  );
};
