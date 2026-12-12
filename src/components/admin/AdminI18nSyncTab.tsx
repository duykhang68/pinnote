import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Languages, RefreshCw, Save, Trash2 } from 'lucide-react';
import { getUiTranslation, getUiConfig } from '../../lib/uiTranslations';

interface I18nRow {
  sourceKey: string;
  scope: string;
  en: string;
  vi: string;
  status: 'AUTO' | 'VERIFIED';
  file: string;
  note: string;
}

interface I18nPayload {
  version?: string;
  config?: { defaultLang: 'en' | 'vi'; toggleEnabled: boolean; adminMode: 'vi-force' | 'follow' };
  stats?: { total: number; auto: number; verified: number; missingVi: number };
  rows?: I18nRow[];
}

const MONO = { fontFamily: "'JetBrains Mono', monospace" } as const;

/**
 * API Hub → Localization (`/admin/i18n`) — dashboard quản trị đa ngôn ngữ.
 * 4 khối: KPI trạng thái, nút Sync Now / Xóa Cache Edge, cấu hình ngôn ngữ
 * Public/Admin, bảng lọc + sửa nhanh tại chỗ (override ghi đồng thời D1 + Sheet).
 * Flat design: 0px radius, no shadows, CLS=0 (khung cố định min-h),
 * emerald #137333 cho trạng thái VERIFIED/đồng bộ khỏe.
 */
export const AdminI18nSyncTab: React.FC<{ onToast?: (msg: string) => void }> = ({ onToast }) => {
  const pick = (text: { vi: string; en: string }) => getUiTranslation(text.en) ?? text.vi;
  const [stats, setStats] = useState<I18nPayload['stats'] | null>(null);
  const [rows, setRows] = useState<I18nRow[]>([]);
  const [version, setVersion] = useState<string>('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [defaultLang, setDefaultLang] = useState<'en' | 'vi'>(() => getUiConfig().defaultLang);
  const [toggleEnabled, setToggleEnabled] = useState<boolean>(() => getUiConfig().toggleEnabled);
  const [adminMode, setAdminMode] = useState<'vi-force' | 'follow'>(() => getUiConfig().adminMode);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'AUTO' | 'VERIFIED'>('ALL');
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const resp = await fetch('/api/i18n?scope=all', { cache: 'no-store' });
      if (!resp.ok) return;
      const json = (await resp.json()) as I18nPayload;
      setStats(json.stats ?? null);
      setRows(json.rows ?? []);
      setVersion(json.version ?? '');
      if (json.config) {
        setDefaultLang(json.config.defaultLang);
        setToggleEnabled(json.config.toggleEnabled);
        setAdminMode(json.config.adminMode);
      }
    } catch {
      // Offline/API lỗi: giữ nguyên dữ liệu cũ.
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const withToken = async (path: string, init?: RequestInit): Promise<Response> => {
    const { getFirebaseIdToken } = await import('../../lib/googleAuth');
    const token = await getFirebaseIdToken();
    if (!token) throw new Error(pick({ vi: 'Chưa đăng nhập Admin.', en: 'Admin not signed in.' }));
    return fetch(path, { ...init, headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' } });
  };

  const handleSyncNow = async () => {
    setBusy('sync');
    setActionError(null);
    try {
      const resp = await withToken('/api/admin/i18n/sync', { method: 'POST' });
      const json = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        syncedCount?: number;
        upserted?: number;
        version?: string;
        updatedAt?: string;
        error?: string;
      };
      if (!resp.ok || !json.ok) {
        const detail = `HTTP ${resp.status} — ${json.error ?? pick({ vi: 'Đồng bộ thất bại.', en: 'Sync failed.' })}`;
        setActionError(detail);
        onToast?.(detail);
        return;
      }
      if (json.version) setVersion(json.version);
      onToast?.(
        pick({
          vi: `Đã đồng bộ ${json.syncedCount ?? json.upserted ?? 0} bản dịch từ Google Sheet vào D1.`,
          en: `Synced ${json.syncedCount ?? json.upserted ?? 0} translations from Google Sheet to D1.`,
        })
      );
      await load();
    } catch (e) {
      const detail = e instanceof Error ? e.message : 'Sync failed.';
      setActionError(detail);
      onToast?.(detail);
    } finally {
      setBusy('');
    }
  };

  const handleClearCache = async () => {
    setBusy('clear');
    setActionError(null);
    try {
      const resp = await withToken('/api/admin/i18n/clear-cache', { method: 'POST' });
      const json = (await resp.json().catch(() => ({}))) as { ok?: boolean; version?: string; error?: string };
      if (!resp.ok || !json.ok) throw new Error(`HTTP ${resp.status} — ${json.error ?? 'Clear cache failed.'}`);
      if (json.version) setVersion(json.version);
      onToast?.(pick({ vi: 'Đã xóa cache (bump version) — frontend sẽ tải bản dịch mới nhất.', en: 'Cache cleared (version bumped) — the frontend will fetch the latest translations.' }));
    } catch (e) {
      const detail = e instanceof Error ? e.message : 'Clear cache failed.';
      setActionError(detail);
      onToast?.(detail);
    } finally {
      setBusy('');
    }
  };

  const handleSaveSettings = async () => {
    setBusy('settings');
    setActionError(null);
    try {
      const resp = await withToken('/api/admin/i18n/settings', {
        method: 'POST',
        body: JSON.stringify({ defaultLang, toggleEnabled, adminMode }),
      });
      const json = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !json.ok) throw new Error(`HTTP ${resp.status} — ${json.error ?? 'Save failed.'}`);
      onToast?.(pick({ vi: 'Đã lưu cấu hình ngôn ngữ.', en: 'Language settings saved.' }));
      await load();
    } catch (e) {
      const detail = e instanceof Error ? e.message : 'Save failed.';
      setActionError(detail);
      onToast?.(detail);
    } finally {
      setBusy('');
    }
  };

  const handleOverride = async (row: I18nRow) => {
    const viText = (drafts[row.sourceKey] ?? row.vi).trim();
    if (!viText || viText === row.vi) return;
    setBusy(`save-${row.sourceKey}`);
    try {
      const resp = await withToken('/api/admin/i18n/override', {
        method: 'POST',
        body: JSON.stringify({ enText: row.en, viText, scope: row.scope }),
      });
      const json = (await resp.json().catch(() => ({}))) as { ok?: boolean; sheetSynced?: boolean; error?: string };
      if (!resp.ok || !json.ok) throw new Error(`HTTP ${resp.status} — ${json.error ?? 'Save failed.'}`);
      setRows((prev) => prev.map((r) => (r.sourceKey === row.sourceKey ? { ...r, vi: viText, status: 'VERIFIED' as const } : r)));
      setStats((prev) => (prev ? { ...prev, verified: prev.verified + (row.status === 'AUTO' ? 1 : 0), auto: Math.max(0, prev.auto - (row.status === 'AUTO' ? 1 : 0)) } : prev));
      onToast?.(
        pick({
          vi: `Đã lưu bản sửa tại chỗ${json.sheetSynced ? ' (đã ghi ngược lên Sheet)' : ''}.`,
          en: `Inline edit saved${json.sheetSynced ? ' (also written back to Sheet)' : ''}.`,
        })
      );
    } catch (e) {
      const detail = e instanceof Error ? e.message : 'Save failed.';
      setActionError(detail);
      onToast?.(detail);
    } finally {
      setBusy('');
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return r.en.toLowerCase().includes(q) || r.vi.toLowerCase().includes(q) || r.file.toLowerCase().includes(q);
    });
  }, [rows, query, statusFilter]);

  const kpis: Array<{ label: string; value: number | string }> = [
    { label: pick({ vi: 'Tổng chuỗi', en: 'Total strings' }), value: stats?.total ?? rows.length },
    { label: 'AUTO', value: stats?.auto ?? '—' },
    { label: 'VERIFIED', value: stats?.verified ?? '—' },
    { label: pick({ vi: 'Thiếu VI', en: 'Missing VI' }), value: stats?.missingVi ?? '—' },
  ];

  return (
    <div className="bg-white border border-[#DADCE0]">
      <div className="p-4 border-b border-[#DADCE0]">
        <div className="flex items-center gap-2">
          <Languages className="w-4 h-4 text-[#137333] shrink-0" />
          <h2 className="text-sm font-bold text-[#202124]">
            {pick({ vi: 'Đa ngôn ngữ — Google Sheet ↔ D1 (ui_translations)', en: 'Localization — Google Sheet ↔ D1 (ui_translations)' })}
          </h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#5F6368]">
          {pick({
            vi: 'Nguồn sự thật là Google Sheet "Locale_Admin Zone". Đồng bộ từ Sheet về D1 tại đây hoặc qua cron 30 phút; sửa nhanh tại chỗ sẽ ghi đồng thời xuống D1 và Sheet, trạng thái chuyển VERIFIED.',
            en: 'The source of truth is the "Locale_Admin Zone" Google Sheet. Sync from Sheet to D1 here or via the 30-minute cron; inline edits write back to both D1 and the Sheet and become VERIFIED.',
          })}{' '}
          <a
            href="https://docs.google.com/spreadsheets/d/1G9-faWEhH1j4M1sdiydYawqV6AoZndnis2lNNnSj_Cs/edit?gid=0#gid=0"
            target="_blank"
            rel="noreferrer"
            className="font-bold text-[#137333] hover:underline"
          >
            {pick({ vi: 'Mở Google Sheet', en: 'Open Google Sheet' })}
          </a>
          {version ? <span style={MONO} className="text-[11px] text-[#80868B]"> · v{version}</span> : null}
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-y md:divide-y-0 divide-[#DADCE0] border-b border-[#DADCE0]">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="p-3 min-h-[64px]">
            <div className="text-[11px] font-bold text-[#80868B]">{kpi.label}</div>
            <div style={MONO} className="mt-1 text-xl font-bold text-[#202124]">{kpi.value}</div>
          </div>
        ))}
      </div>

      <div className="p-4 border-b border-[#DADCE0] flex flex-col gap-4">
        {actionError && (
          <div role="alert" className="border border-[#EA4335] bg-[#FCE8E6] px-3 py-2.5 text-xs font-semibold text-[#A50E0E] min-h-[44px] flex items-center">
            {actionError}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleSyncNow()}
            disabled={busy !== ''}
            className="min-h-[44px] px-4 inline-flex items-center gap-2 bg-[#137333] text-white text-xs font-bold border border-[#137333] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy === 'sync' ? 'animate-spin' : ''}`} />
            {busy === 'sync'
              ? pick({ vi: 'Đang kéo từ Sheet…', en: 'Pulling from Sheet…' })
              : pick({ vi: 'Kéo từ Sheet → D1 ngay', en: 'Pull Sheet → D1 now' })}
          </button>
          <button
            type="button"
            onClick={() => void handleClearCache()}
            disabled={busy !== ''}
            className="min-h-[44px] px-4 inline-flex items-center gap-2 bg-white text-[#3C4043] text-xs font-bold border border-[#DADCE0] cursor-pointer disabled:opacity-60"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {busy === 'clear'
              ? pick({ vi: 'Đang xóa cache…', en: 'Clearing cache…' })
              : pick({ vi: 'Xóa Cache Edge', en: 'Clear Edge Cache' })}
          </button>
        </div>

        <div className="border border-[#DADCE0] p-3">
          <div className="text-xs font-bold text-[#202124] mb-3">
            {pick({ vi: 'Cấu hình ngôn ngữ', en: 'Language configuration' })}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-[11px] font-bold text-[#5F6368]">
              {pick({ vi: 'Ngôn ngữ mặc định (public)', en: 'Default language (public)' })}
              <select
                value={defaultLang}
                onChange={(e) => setDefaultLang(e.target.value as 'en' | 'vi')}
                className="min-h-[44px] px-2 border border-[#DADCE0] bg-white text-xs font-semibold text-[#202124]"
              >
                <option value="en">{pick({ vi: 'Tiếng Anh (en)', en: 'English (en)' })}</option>
                <option value="vi">{pick({ vi: 'Tiếng Việt (vi)', en: 'Vietnamese (vi)' })}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-bold text-[#5F6368]">
              {pick({ vi: 'Nút [VI | EN] trên header', en: '[VI | EN] button in header' })}
              <select
                value={toggleEnabled ? 'on' : 'off'}
                onChange={(e) => setToggleEnabled(e.target.value === 'on')}
                className="min-h-[44px] px-2 border border-[#DADCE0] bg-white text-xs font-semibold text-[#202124]"
              >
                <option value="on">{pick({ vi: 'Bật', en: 'On' })}</option>
                <option value="off">{pick({ vi: 'Tắt', en: 'Off' })}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-bold text-[#5F6368]">
              {pick({ vi: 'Chế độ ngôn ngữ Admin Zone', en: 'Admin Zone language mode' })}
              <select
                value={adminMode}
                onChange={(e) => setAdminMode(e.target.value as 'vi-force' | 'follow')}
                className="min-h-[44px] px-2 border border-[#DADCE0] bg-white text-xs font-semibold text-[#202124]"
              >
                <option value="vi-force">{pick({ vi: 'Ép Tiếng Việt', en: 'Force Vietnamese' })}</option>
                <option value="follow">{pick({ vi: 'Theo locale người dùng', en: 'Follow user locale' })}</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => void handleSaveSettings()}
              disabled={busy !== ''}
              className="min-h-[44px] px-3 inline-flex items-center gap-2 bg-[#202124] text-white text-xs font-bold border border-[#202124] cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {busy === 'settings'
                ? pick({ vi: 'Đang lưu…', en: 'Saving…' })
                : pick({ vi: 'Lưu cấu hình', en: 'Save settings' })}
            </button>
          </div>
        </div>
      </div>

      <div className="p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={pick({ vi: 'Lọc theo tiếng Anh, tiếng Việt hoặc file…', en: 'Filter by English, Vietnamese or file…' })}
            className="min-h-[44px] flex-1 min-w-[220px] px-3 border border-[#DADCE0] text-xs text-[#202124]"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'AUTO' | 'VERIFIED')}
            className="min-h-[44px] px-2 border border-[#DADCE0] bg-white text-xs font-semibold text-[#202124]"
          >
            <option value="ALL">{pick({ vi: 'Mọi trạng thái', en: 'All statuses' })}</option>
            <option value="AUTO">AUTO</option>
            <option value="VERIFIED">VERIFIED</option>
          </select>
          <span className="text-[11px] text-[#80868B]">
            {filtered.length}/{rows.length}
          </span>
        </div>

        <div className="border border-[#DADCE0] divide-y divide-[#DADCE0]">
          {filtered.slice(0, 100).map((row) => (
            <div key={`${row.scope}-${row.sourceKey}`} className="p-3 flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold border ${
                    row.status === 'VERIFIED'
                      ? 'text-[#137333] border-[#137333] bg-[#E6F4EA]'
                      : 'text-[#5F6368] border-[#DADCE0] bg-[#F8F9FA]'
                  }`}
                >
                  {row.status}
                </span>
                <span className="text-xs font-semibold text-[#202124]">{row.en}</span>
                <span style={MONO} className="text-[10px] text-[#80868B]">{row.file}</span>
              </div>
              <div className="flex gap-2">
                <input
                  value={drafts[row.sourceKey] ?? row.vi}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [row.sourceKey]: e.target.value }))}
                  aria-label={row.en}
                  className="min-h-[44px] flex-1 px-3 border border-[#DADCE0] text-xs text-[#202124]"
                />
                <button
                  type="button"
                  disabled={busy !== '' || (drafts[row.sourceKey] ?? row.vi) === row.vi}
                  onClick={() => void handleOverride(row)}
                  className="min-h-[44px] px-3 inline-flex items-center gap-1.5 bg-[#137333] text-white text-[11px] font-bold border border-[#137333] cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {pick({ vi: 'Lưu', en: 'Save' })}
                </button>
              </div>
            </div>
          ))}
          {!filtered.length && (
            <div className="p-4 text-xs text-[#5F6368]">
              {pick({ vi: 'Không có dòng nào khớp bộ lọc.', en: 'No rows match the filter.' })}
            </div>
          )}
        </div>
        {filtered.length > 100 && (
          <p className="text-[11px] text-[#80868B]">
            {pick({
              vi: `Hiển thị 100 dòng đầu trên tổng ${filtered.length} — hãy lọc hẹp hơn.`,
              en: `Showing the first 100 of ${filtered.length} rows — narrow the filter.`,
            })}
          </p>
        )}
      </div>
    </div>
  );
};
