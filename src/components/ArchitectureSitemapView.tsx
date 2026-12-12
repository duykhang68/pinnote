import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy, GitCommit, RefreshCw, ShieldCheck, Terminal } from 'lucide-react';
import { getFirebaseIdToken } from '../lib/googleAuth';

/**
 * Architecture Sitemap — Admin Zone module (Design System V2: 0px corners,
 * no shadows, #DADCE0 hairlines, blue #4285F4 action, green #34A853 synced,
 * yellow #FBBC05 notice, red #EA4335 errors only, JetBrains Mono for the
 * ASCII block + timestamps).
 *
 * Local = ./architecture.md in the repo; Global = D1 system_architecture_sync.
 * The first authenticated GET performs the strict one-time INIT_AUTO
 * bootstrap; after that the Worker only reads the row. Manual Sync re-persists
 * the current build snapshot (and optionally writes the repo file back when a
 * GitHub PAT is configured server-side).
 */

interface ArchitectureGithubResult {
  synced: boolean;
  reason?: string;
}

interface ArchitectureData {
  archInitScanned: boolean;
  initScannedAt: string | null;
  lastSyncedAt: string;
  syncSource: string;
  commitSha: string;
  markdownContent: string;
  github?: ArchitectureGithubResult;
}

interface ArchitectureSitemapViewProps {
  locale?: 'vi' | 'en';
  onToast: (msg: string) => void;
}

function formatStamp(value: string | null, locale: 'vi' | 'en'): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export const ArchitectureSitemapView: React.FC<ArchitectureSitemapViewProps> = ({
  locale = 'en',
  onToast,
}) => {
  const pick = useCallback((vi: string, en: string) => (locale === 'vi' ? vi : en), [locale]);
  const [data, setData] = useState<ArchitectureData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  // PRM-242: the 440px ASCII block is collapsed by default; the fixed 44px
  // toggle keeps the card compact until the admin asks for the full sitemap.
  const [sitemapOpen, setSitemapOpen] = useState(false);

  const authHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const token = await getFirebaseIdToken().catch(() => null);
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers = await authHeaders();
      const resp = await fetch('/api/admin/architecture', { headers });
      const payload = (await resp.json().catch(() => null)) as
        | { ok?: boolean; data?: ArchitectureData; error?: { message?: string } }
        | null;
      if (!resp.ok || !payload?.ok || !payload.data) {
        throw new Error(payload?.error?.message || `HTTP ${resp.status}`);
      }
      setData(payload.data);
    } catch (err) {
      setError(
        pick(
          `Không tải được sitemap kiến trúc: ${err instanceof Error ? err.message : 'lỗi không xác định'}`,
          `Could not load the architecture sitemap: ${err instanceof Error ? err.message : 'unknown error'}`
        )
      );
    } finally {
      setLoading(false);
    }
  }, [authHeaders, pick]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleManualSync = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    setError('');
    try {
      const headers = await authHeaders();
      const resp = await fetch('/api/admin/architecture/sync', {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' },
        body: '{}',
      });
      const payload = (await resp.json().catch(() => null)) as
        | { ok?: boolean; data?: ArchitectureData; error?: { message?: string } }
        | null;
      if (!resp.ok || !payload?.ok || !payload.data) {
        throw new Error(payload?.error?.message || `HTTP ${resp.status}`);
      }
      setData(payload.data);
      const github = payload.data.github;
      onToast(
        github?.synced
          ? pick('Đã đồng bộ D1 và ghi architecture.md lên GitHub.', 'Synced D1 and wrote architecture.md to GitHub.')
          : pick('Đã đồng bộ sitemap vào D1 (Global).', 'Sitemap synced to D1 (Global).')
      );
    } catch (err) {
      setError(
        pick(
          `Đồng bộ thất bại: ${err instanceof Error ? err.message : 'lỗi không xác định'}`,
          `Sync failed: ${err instanceof Error ? err.message : 'unknown error'}`
        )
      );
    } finally {
      setSyncing(false);
    }
  }, [authHeaders, onToast, pick, syncing]);

  const handleCopy = useCallback(async () => {
    if (!data?.markdownContent) return;
    try {
      await navigator.clipboard.writeText(data.markdownContent);
      setCopied(true);
      onToast(pick('Đã sao chép Markdown kiến trúc.', 'Architecture Markdown copied.'));
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(pick('Trình duyệt chặn clipboard — hãy chọn và sao chép thủ công.', 'Clipboard blocked — select and copy manually.'));
    }
  }, [data, onToast, pick]);

  const initDone = data?.archInitScanned === true;
  const statusLabel = useMemo(() => {
    if (loading) return pick('Đang tải…', 'Loading…');
    return pick('Global + Local', 'Global + Local');
  }, [loading, pick]);

  return (
    <div className="space-y-3">
      <div className="border border-[#DADCE0] bg-white">
        {/* Header — fixed heights keep CLS = 0 while data loads. */}
        <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-2 border-b border-[#DADCE0] bg-[#F8F9FA] px-3 py-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[#202124]" aria-hidden="true" />
            <div>
              <h3 className="m-0 text-sm font-bold text-[#202124]">
                {pick('Sitemap kiến trúc (Living ASCII)', 'Architecture Sitemap (Living ASCII)')}
              </h3>
              <p className="m-0 text-[11px] text-[#5F6368]">
                {pick('Local = architecture.md · Global = D1 pinnotedb', 'Local = architecture.md · Global = D1 pinnotedb')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex min-h-[24px] items-center gap-1.5 border border-[#DADCE0] bg-white px-2 font-mono-num text-[10px] font-bold text-[#137333]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {statusLabel}
            </span>
            <span
              className={`inline-flex min-h-[24px] items-center px-2 font-mono-num text-[10px] font-bold ${
                initDone ? 'bg-[#34A853] text-white' : 'bg-[#FBBC05] text-[#202124]'
              }`}
            >
              {initDone
                ? pick('Init Auto-Scan: hoàn tất (1x)', 'Init Auto-Scan: completed (1x)')
                : pick('Init Auto-Scan: đang chờ', 'Init Auto-Scan: pending')}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 px-3 py-2 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="m-0 text-[10px] font-bold uppercase tracking-wide text-[#5F6368]">
              {pick('Đồng bộ lần cuối', 'Last synced at')}
            </p>
            <p className="m-0 font-mono-num text-[11px] tabular-nums text-[#202124]">
              {formatStamp(data?.lastSyncedAt ?? null, locale)}
            </p>
          </div>
          <div>
            <p className="m-0 text-[10px] font-bold uppercase tracking-wide text-[#5F6368]">
              {pick('Nguồn đồng bộ', 'Sync source')}
            </p>
            <p className="m-0 font-mono-num text-[11px] tabular-nums text-[#202124]">
              {data?.syncSource ?? '—'}
            </p>
          </div>
          <div>
            <p className="m-0 text-[10px] font-bold uppercase tracking-wide text-[#5F6368]">
              {pick('Commit', 'Commit')}
            </p>
            <p className="m-0 inline-flex items-center gap-1 font-mono-num text-[11px] tabular-nums text-[#202124]">
              <GitCommit className="h-3 w-3 text-[#5F6368]" aria-hidden="true" />
              {data?.commitSha ?? '—'}
            </p>
          </div>
          <div>
            <p className="m-0 text-[10px] font-bold uppercase tracking-wide text-[#5F6368]">
              {pick('Init lúc', 'Init scanned at')}
            </p>
            <p className="m-0 font-mono-num text-[11px] tabular-nums text-[#202124]">
              {formatStamp(data?.initScannedAt ?? null, locale)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[#DADCE0] px-3 py-2">
          <button
            type="button"
            onClick={() => void handleManualSync()}
            disabled={syncing}
            className="inline-flex min-h-[44px] min-w-[150px] items-center justify-center gap-2 border border-[#4285F4] bg-[#4285F4] px-3 text-xs font-bold text-white transition-colors hover:bg-[#3367D6] disabled:cursor-wait disabled:opacity-70"
            style={{ borderRadius: 0, boxShadow: 'none' }}
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
            {syncing
              ? pick('Đang đồng bộ…', 'Syncing…')
              : pick('Đồng bộ thủ công', 'Manual Sync')}
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={!data?.markdownContent}
            className="inline-flex min-h-[44px] min-w-[150px] items-center justify-center gap-2 border border-[#DADCE0] bg-white px-3 text-xs font-bold text-[#202124] transition-colors hover:bg-[#F8F9FA] disabled:cursor-not-allowed disabled:opacity-60"
            style={{ borderRadius: 0, boxShadow: 'none' }}
          >
            {copied ? <Check className="h-4 w-4 text-[#137333]" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
            {copied ? pick('Đã sao chép', 'Copied') : pick('Sao chép Markdown', 'Copy Markdown')}
          </button>
          <span className="font-mono-num text-[10px] text-[#5F6368]">
            GET /api/admin/architecture · POST /api/admin/architecture/sync
          </span>
        </div>

        {error && (
          <div className="border-t border-[#DADCE0] bg-[#FCE8E6] px-3 py-2 text-[11px] font-bold text-[#EA4335]" role="alert">
            {error}
          </div>
        )}
      </div>

      <div className="border border-[#DADCE0] bg-[#FFFFFF]">
        <div className="flex min-h-[32px] items-center justify-between border-b border-[#DADCE0] bg-[#F8F9FA] px-3">
          <span className="font-mono-num text-[10px] font-bold uppercase tracking-wide text-[#5F6368]">
            architecture.md
          </span>
          <span className="font-mono-num text-[10px] text-[#5F6368]">
            {data?.markdownContent ? `${data.markdownContent.split('\n').length} lines` : '—'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setSitemapOpen((open) => !open)}
          aria-expanded={sitemapOpen}
          aria-controls="architecture-sitemap-body"
          className="flex h-[44px] w-full items-center justify-between gap-2 border-b border-[#DADCE0] bg-white px-3 text-left text-[11px] font-bold text-[#202124] hover:bg-[#F8F9FA] cursor-pointer"
          style={{ borderRadius: 0, boxShadow: 'none' }}
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
            {sitemapOpen ? (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#137333]" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-[#5F6368]" aria-hidden="true" />
            )}
            <span className="truncate">
              {sitemapOpen
                ? pick('Gập sitemap kiến trúc', 'Collapse architecture sitemap')
                : pick('Mở sitemap kiến trúc (440px)', 'Expand architecture sitemap (440px)')}
            </span>
          </span>
          <span className="shrink-0 font-mono-num text-[10px] text-[#5F6368]">
            {sitemapOpen ? pick('ĐANG MỞ', 'OPEN') : pick('ĐANG GẬP', 'COLLAPSED')}
          </span>
        </button>
        {sitemapOpen && (
          <pre
            id="architecture-sitemap-body"
            aria-label={pick('Nội dung sitemap kiến trúc', 'Architecture sitemap content')}
            className="m-0 h-[440px] overflow-auto whitespace-pre bg-white p-3 font-mono-num text-[11px] leading-relaxed tabular-nums text-[#202124]"
            style={{ borderRadius: 0, boxShadow: 'none' }}
          >
            {loading && !data
              ? pick('Đang tải sitemap…', 'Loading sitemap…')
              : data?.markdownContent || pick('Chưa có dữ liệu.', 'No data yet.')}
          </pre>
        )}
      </div>
    </div>
  );
};
