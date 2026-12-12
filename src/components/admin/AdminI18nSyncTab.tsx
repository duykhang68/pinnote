import React, { useCallback, useEffect, useState } from 'react';
import { Languages, RefreshCw } from 'lucide-react';
import { getUiTranslation } from '../../lib/uiTranslations';

/**
 * API Hub → Localization (`/admin/i18n`).
 * Đồng bộ bản dịch từ Google Sheet "Locale_Admin Zone" vào D1
 * `pinnotedb.ui_translations` qua POST /api/i18n/sync-from-sheet (Admin SSO,
 * Service Account đọc Sheet phía Worker). Đường cron tương ứng là GitHub
 * Actions `.github/workflows/i18n-sheet-sync.yml`.
 * Flat design: 0px radius, no shadows, CLS=0 (khung cố định min-h).
 */
export const AdminI18nSyncTab: React.FC<{ onToast?: (msg: string) => void }> = ({ onToast }) => {
  const pick = (text: { vi: string; en: string }) => getUiTranslation(text.en) ?? text.vi;
  const [count, setCount] = useState<number | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastResult, setLastResult] = useState<string | null>(null);

  const loadCount = useCallback(async () => {
    try {
      const resp = await fetch('/api/i18n/translations?scope=admin');
      if (!resp.ok) return;
      const json = (await resp.json()) as { count?: number };
      if (typeof json.count === 'number') setCount(json.count);
    } catch {
      // Offline/API lỗi: giữ nguyên số đếm hiện tại.
    }
  }, []);

  useEffect(() => {
    void loadCount();
  }, [loadCount]);

  const handleSyncNow = async () => {
    setSyncing(true);
    setLastResult(null);
    try {
      const { getFirebaseIdToken } = await import('../../lib/googleAuth');
      const token = await getFirebaseIdToken();
      if (!token) {
        onToast?.(pick({ vi: 'Chưa đăng nhập Admin.', en: 'Admin not signed in.' }));
        return;
      }
      const resp = await fetch('/api/i18n/sync-from-sheet', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        upserted?: number;
        skipped?: number;
        error?: string;
      };
      if (!resp.ok || !json.ok) {
        const detail = json.error ?? `HTTP ${resp.status}`;
        setLastResult(detail);
        onToast?.(pick({ vi: `Đồng bộ thất bại: ${detail}`, en: `Sync failed: ${detail}` }));
        return;
      }
      const msg = pick({
        vi: `Đã đồng bộ ${json.upserted ?? 0} bản dịch từ Google Sheet vào D1.`,
        en: `Synced ${json.upserted ?? 0} translations from Google Sheet to D1.`,
      });
      setLastResult(msg);
      onToast?.(msg);
      await loadCount();
    } catch {
      const detail = pick({ vi: 'Không gọi được API đồng bộ.', en: 'Could not call the sync API.' });
      setLastResult(detail);
      onToast?.(detail);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="bg-white border border-[#DADCE0]">
      <div className="p-4 border-b border-[#DADCE0]">
        <div className="flex items-center gap-2">
          <Languages className="w-4 h-4 text-[#137333] shrink-0" />
          <h2 className="text-sm font-bold text-[#202124]">
            {pick({ vi: 'Đa ngôn ngữ — đồng bộ bản dịch từ Google Sheet vào D1', en: 'Localization — sync translations from Google Sheet to D1' })}
          </h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#5F6368]">
          {pick({
            vi: 'Nguồn sự thật là Google Sheet "Locale_Admin Zone" (cột Vietnamese tự dịch bằng GOOGLETRANSLATE, admin sửa tay sẽ thành VERIFIED). Bấm Sync Now để Worker đọc Sheet dạng FORMATTED_VALUE và UPSERT vào bảng ui_translations trong D1 pinnotedb; frontend nhận bản mới qua /api/i18n/translations.',
            en: 'The source of truth is the "Locale_Admin Zone" Google Sheet (Vietnamese column auto-translated with GOOGLETRANSLATE; your manual edits become VERIFIED). Press Sync Now and the Worker reads the Sheet as FORMATTED_VALUE and upserts into the ui_translations table in D1 pinnotedb; the frontend receives updates via /api/i18n/translations.',
          })}
        </p>
      </div>

      <div className="p-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-[#3C4043]">
            {pick({ vi: 'Bản ghi scope admin trong D1:', en: 'Admin-scope records in D1:' })}{' '}
            <strong className="text-[#202124]">{count ?? '—'}</strong>
          </span>
          <button
            type="button"
            onClick={() => void handleSyncNow()}
            disabled={syncing}
            className="min-h-[44px] px-4 inline-flex items-center gap-2 bg-[#137333] text-white text-xs font-bold border border-[#137333] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing
              ? pick({ vi: 'Đang đồng bộ…', en: 'Syncing…' })
              : pick({ vi: 'Sync Now — Sheet → D1', en: 'Sync Now — Sheet → D1' })}
          </button>
          <a
            href="https://docs.google.com/spreadsheets/d/1G9-faWEhH1j4M1sdiydYawqV6AoZndnis2lNNnSj_Cs/edit?gid=0#gid=0"
            target="_blank"
            rel="noreferrer"
            className="min-h-[44px] px-3 inline-flex items-center text-xs font-bold text-[#137333] border border-[#DADCE0] bg-white hover:bg-[#F8F9FA]"
          >
            {pick({ vi: 'Mở Google Sheet', en: 'Open Google Sheet' })}
          </a>
        </div>

        <div className="min-h-[44px] border border-[#DADCE0] bg-[#F8F9FA] p-3 text-xs leading-relaxed text-[#3C4043]">
          {lastResult ??
            pick({
              vi: 'Chưa đồng bộ trong phiên này. Ngoài nút Sync Now, GitHub Actions cron (i18n-sheet-sync.yml, mỗi 30 phút) cũng tự đồng bộ Sheet → D1. Muốn sửa bản dịch: sửa trực tiếp trên Google Sheet rồi bấm Sync Now.',
              en: 'Not synced in this session yet. Besides Sync Now, a GitHub Actions cron (i18n-sheet-sync.yml, every 30 minutes) also syncs Sheet → D1 automatically. To edit translations, change them on the Google Sheet then press Sync Now.',
            })}
        </div>
      </div>
    </div>
  );
};
