import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Chrome,
  Cloud,
  CloudOff,
  Database,
  Pin,
  RefreshCw,
  RotateCcw,
  Scissors,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type {
  Folder,
  ManualSyncQuotaState,
  QuickCaptureClipPayload,
  SyncConflictItem,
  SyncHealthStatus,
} from '../types/notes';
import type { GoogleUserProfile } from '../lib/googleAuth';
import type { AccountEntitlementSnapshot } from '../lib/syncEngine';
import { sanitizeClipTags, sanitizeClipUrl } from '../lib/syncEngine';
import {
  ALTERNATIVE_SYNC_APPROACHES,
  CURRENT_SYNC_STORAGE_AUDIT,
} from '../lib/googleSyncClient';
import { GoogleSignInButton } from './GoogleSignInButton';
import type { SupportedLocale } from '../data/seoContent';

interface SyncStatusModalProps {
  syncStatus: SyncHealthStatus;
  lastSyncedAt: number | null;
  lastSyncTrigger: 'login' | 'auto-edit' | 'manual' | 'local';
  pendingChangesCount: number;
  conflicts: SyncConflictItem[];
  manualQuota: ManualSyncQuotaState;
  googleProfile: GoogleUserProfile | null;
  entitlement: AccountEntitlementSnapshot;
  isOnline: boolean;
  isExtension: boolean;
  folders: Folder[];
  activeFolderId: string;
  authLoading: boolean;
  onManualSync: () => void;
  onRetryAutoSync: () => void;
  onQuickCapture: (clip: QuickCaptureClipPayload) => void;
  onResolveConflict: (conflictId: string, strategy: 'local' | 'remote' | 'merge') => void;
  onSignInGoogle: () => void;
  onClose: () => void;
  locale?: SupportedLocale;
}

export const SyncStatusModal: React.FC<SyncStatusModalProps> = ({
  syncStatus,
  lastSyncedAt,
  lastSyncTrigger,
  pendingChangesCount,
  conflicts,
  manualQuota,
  googleProfile,
  entitlement,
  isOnline,
  isExtension,
  folders,
  activeFolderId,
  authLoading,
  onManualSync,
  onRetryAutoSync,
  onQuickCapture,
  onResolveConflict,
  onSignInGoogle,
  onClose,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => (locale === 'vi' ? text.vi : text.en);
  const [activeView, setActiveView] = useState<'controls' | 'audit'>('controls');
  const [clipTitle, setClipTitle] = useState('');
  const [clipText, setClipText] = useState('');
  const [clipUrl, setClipUrl] = useState('');
  const [clipTagsRaw, setClipTagsRaw] = useState('clip');
  const [clipPinned, setClipPinned] = useState(true);
  const [targetFolderId, setTargetFolderId] = useState(activeFolderId);
  const [clipError, setClipError] = useState('');

  const handleCaptureSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setClipError('');
    if (!clipText.trim()) {
      setClipError(pick({ vi: 'Nhập đoạn trích hoặc nội dung ghi chú để chụp.', en: 'Enter a snippet or note text to capture.' }));
      return;
    }
    const trimmedUrl = clipUrl.trim();
    if (trimmedUrl && !sanitizeClipUrl(trimmedUrl)) {
      setClipError(pick({ vi: 'URL nguồn phải bắt đầu bằng https:// hoặc http://', en: 'Source URL must start with https:// or http://' }));
      return;
    }

    onQuickCapture({
      id: `clip-${Date.now()}`,
      title: clipTitle.trim() || pick({ vi: 'Clip nhanh', en: 'Quick Clip' }),
      text: clipText.trim(),
      sourceUrl: sanitizeClipUrl(trimmedUrl),
      tags: sanitizeClipTags(clipTagsRaw.split(/[,\s]+/)),
      pinned: clipPinned,
      targetFolderId,
      capturedAt: Date.now(),
      originSurface: isExtension ? 'extension' : 'pwa',
    });

    setClipTitle('');
    setClipText('');
    setClipUrl('');
  };

  const statusMeta =
    syncStatus === 'conflict'
      ? { label: pick({ vi: `XUNG ĐỘT (${conflicts.length})`, en: `CONFLICT (${conflicts.length})` }), bg: '#EA4335', color: '#FFFFFF' }
      : syncStatus === 'retry'
        ? { label: pick({ vi: 'CẦN THỬ LẠI', en: 'RETRY NEEDED' }), bg: '#EA4335', color: '#FFFFFF' }
        : syncStatus === 'offline'
          ? {
              label:
                pendingChangesCount > 0
                  ? pick({ vi: `OFFLINE · ${pendingChangesCount} ĐANG CHỜ`, en: `OFFLINE · ${pendingChangesCount} QUEUED` })
                  : pick({ vi: 'OFFLINE · ĐANG CHỜ', en: 'OFFLINE · QUEUED' }),
              bg: '#FBBC05',
              color: '#202124',
            }
          : syncStatus === 'pending'
            ? { label: pick({ vi: `ĐANG CHỜ (${pendingChangesCount})`, en: `QUEUED (${pendingChangesCount})` }), bg: '#FBBC05', color: '#202124' }
            : syncStatus === 'syncing'
              ? { label: pick({ vi: 'ĐANG ĐỒNG BỘ…', en: 'SYNCING…' }), bg: '#4285F4', color: '#FFFFFF' }
              : { label: pick({ vi: 'ĐÃ ĐỒNG BỘ', en: 'SYNCED' }), bg: '#34A853', color: '#FFFFFF' };

  const manualLimitReached = Boolean(googleProfile) && manualQuota.remaining <= 0;
  const triggerLabel =
    lastSyncTrigger === 'login'
      ? pick({ vi: 'Tự động (Đăng nhập)', en: 'Auto (Login)' })
      : lastSyncTrigger === 'auto-edit'
        ? pick({ vi: 'Tự động (Sửa ghi chú)', en: 'Auto (Note Edit)' })
        : lastSyncTrigger === 'manual'
          ? pick({ vi: 'Đồng bộ thủ công', en: 'Manual Sync' })
          : pick({ vi: 'Ưu tiên cục bộ', en: 'Local-First' });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={pick({ vi: 'Trung tâm đồng bộ PWA và Chrome Extension', en: 'PWA and Chrome Extension Sync Center' })}
      className="fixed inset-0 z-50 frosted-paywall flex items-center justify-center p-3 sm:p-4 print:hidden"
    >
      <div className="w-full max-w-[560px] max-h-[88dvh] overflow-y-auto bg-white border border-[#202124] divide-y divide-[#DADCE0]">
        {/* Header */}
        <div className="p-3.5 bg-[#F8F9FA] flex items-center justify-between gap-2 sticky top-0 z-10 border-b border-[#DADCE0]">
          <div className="flex items-center gap-2 min-w-0">
            {isOnline ? (
              <Cloud className="w-4 h-4 text-[#4285F4] shrink-0" />
            ) : (
              <CloudOff className="w-4 h-4 text-[#EA4335] shrink-0" />
            )}
            <h2 className="m-0 text-xs sm:text-sm font-bold text-[#202124] truncate">
              {pick({ vi: 'Trung tâm Đồng bộ Google & Chụp nhanh', en: 'Google Sync Center & Quick Capture' })}
            </h2>
            <span
              className="px-1.5 py-0.5 font-mono-num text-[10px] font-bold shrink-0"
              style={{ backgroundColor: statusMeta.bg, color: statusMeta.color }}
            >
              {statusMeta.label}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={pick({ vi: 'Đóng Trung tâm đồng bộ', en: 'Close Sync Center' })}
            className="w-7 h-7 flex items-center justify-center bg-white border border-[#DADCE0] hover:border-[#202124] text-[#202124] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* View Switcher: Sync Controls vs Storage Architecture Audit */}
        <div className="grid grid-cols-2 bg-[#F8F9FA] divide-x divide-[#DADCE0]">
          <button
            type="button"
            onClick={() => setActiveView('controls')}
            className={`h-[34px] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              activeView === 'controls'
                ? 'bg-white text-[#202124] border-b-2 border-b-[#4285F4]'
                : 'text-[#5F6368] hover:text-[#202124]'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{pick({ vi: 'Đồng bộ & Chụp nhanh', en: 'Sync & Quick Capture' })}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('audit')}
            className={`h-[34px] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              activeView === 'audit'
                ? 'bg-white text-[#202124] border-b-2 border-b-[#34A853]'
                : 'text-[#5F6368] hover:text-[#202124]'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>{pick({ vi: 'Kiểm toán lưu trữ & Phương án thay thế', en: 'Storage Audit & Alternatives' })}</span>
          </button>
        </div>

        {activeView === 'audit' ? (
          <div className="p-3.5 space-y-3 text-xs">
            <div className="p-2.5 bg-[#E6F4EA] border border-[#34A853] text-[#137333] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed">
                {pick({ vi: 'Không lưu trữ Gmail/Hộp thư đến: Ghi chú không bao giờ được lưu trong thư hay bản nháp Gmail. PinNote chỉ dùng', en: 'Zero Gmail / Inbox Storage: Notes are never stored inside Gmail messages or drafts. PinNote uses only' })} <code className="font-mono">userinfo.email</code>{' '}{pick({ vi: 'và', en: 'and' })} <code className="font-mono">userinfo.profile</code> {pick({ vi: 'cho khoá định danh Google SSO.', en: 'for Google SSO identity keying.' })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[#202124]">
                {pick({ vi: 'Các lớp lưu trữ & đồng bộ hiện tại', en: 'Current Storage & Sync Layers' })}
              </div>
              <div className="divide-y divide-[#DADCE0] border border-[#DADCE0]">
                {CURRENT_SYNC_STORAGE_AUDIT.map((item) => (
                  <div key={pick(item.layer)} className="p-2.5 space-y-0.5 bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#202124]">{pick(item.layer)}</span>
                      <span
                        className={`font-mono-num text-[10px] font-bold ${
                          item.active ? 'text-[#137333]' : 'text-[#5F6368]'
                        }`}
                      >
                        {item.active ? pick({ vi: 'ĐANG DÙNG', en: 'ACTIVE' }) : pick({ vi: 'KHÔNG DÙNG', en: 'NOT USED' })} · {pick(item.scope)}
                      </span>
                    </div>
                    <p className="m-0 text-[11px] text-[#5F6368] leading-snug">{pick(item.summary)}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[#202124]">
                {pick({ vi: 'Các phương án kiến trúc đồng bộ thực tế', en: 'Practical Sync Architecture Alternatives' })}
              </div>
              <div className="divide-y divide-[#DADCE0] border border-[#DADCE0]">
                {ALTERNATIVE_SYNC_APPROACHES.map((alt) => (
                  <div key={pick(alt.name)} className="p-2.5 space-y-0.5 bg-[#F8F9FA]">
                    <div className="font-bold text-[#202124]">{pick(alt.name)}</div>
                    <div className="text-[10px] font-mono-num text-[#4285F4] font-semibold">
                      {pick({ vi: 'Hợp nhất:', en: 'Best for:' })} {pick(alt.fit)}
                    </div>
                    <p className="m-0 text-[11px] text-[#5F6368] leading-snug">{pick(alt.tradeoff)}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Session, Auto-Sync Rules & 3/Day Manual Sync Controls */}
            <div className="p-3.5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#202124]">
                    {googleProfile
                      ? `${googleProfile.name} (${googleProfile.email})`
                      : pick({ vi: 'Chế độ Khách (chỉ cục bộ)', en: 'Guest Mode (Local-First Only)' })}
                  </div>
                  <div className="font-mono-num text-[10px] text-[#5F6368] flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <span>{googleProfile ? `SUB: ${googleProfile.sub}` : pick({ vi: 'CHƯA ĐĂNG NHẬP', en: 'NOT SIGNED IN' })}</span>
                    <span>{pick({ vi: 'GÓI:', en: 'TIER:' })} {entitlement.planTier.toUpperCase()}</span>
                    <span>
                      {pick({ vi: 'GẦN NHẤT:', en: 'LAST:' })} {triggerLabel}
                      {lastSyncedAt
                        ? ` · ${new Date(lastSyncedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}`
                        : ''}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {syncStatus === 'retry' && googleProfile && (
                    <button
                      type="button"
                      onClick={onRetryAutoSync}
                      className="min-h-[34px] px-2.5 bg-[#EA4335] hover:bg-[#C5221F] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{pick({ vi: 'Thử đồng bộ tự động lại', en: 'Retry Auto-Sync' })}</span>
                    </button>
                  )}

                  {!googleProfile ? (
                    <GoogleSignInButton
                      onClick={onSignInGoogle}
                      loading={authLoading}
                      compact
                      label={pick({ vi: 'Đăng nhập để đồng bộ', en: 'Sign in to Sync' })}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={onManualSync}
                      disabled={manualLimitReached || syncStatus === 'syncing' || !isOnline}
                      title={
                        manualLimitReached
                          ? pick({ vi: 'Đã dùng 3/3 lượt đồng bộ thủ công hôm nay — đặt lại ngày mai', en: '3/3 daily manual syncs used today — resets tomorrow' })
                          : pick({ vi: `Đồng bộ thủ công ngay (còn ${manualQuota.remaining}/${manualQuota.limit} hôm nay)`, en: `Run on-demand manual sync (${manualQuota.remaining}/${manualQuota.limit} left today)` })
                      }
                      className={`min-h-[34px] px-3 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap border ${
                        manualLimitReached || !isOnline
                          ? 'bg-[#F1F3F4] text-[#5F6368] border-[#DADCE0] cursor-not-allowed'
                          : 'bg-[#4285F4] hover:bg-[#3367D6] text-white border-[#4285F4] cursor-pointer'
                      }`}
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {pick({ vi: `Đồng bộ thủ công (còn ${manualQuota.remaining}/${manualQuota.limit} hôm nay)`, en: `Manual Sync (${manualQuota.remaining}/${manualQuota.limit} left today)` })}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Explicit Sync Rules Breakdown */}
              <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#DADCE0] divide-y sm:divide-y-0 sm:divide-x divide-[#DADCE0] bg-[#F8F9FA] text-[11px]">
                <div className="p-2 space-y-0.5">
                  <div className="font-bold text-[#202124]">{pick({ vi: '1. Tự động khi đăng nhập', en: '1. Login Auto-Sync' })}</div>
                  <div className="font-mono-num text-[10px] text-[#137333] font-semibold">
                    {pick({ vi: 'Tự động · Không giới hạn', en: 'Automatic · Unlimited' })}
                  </div>
                  <div className="text-[10px] text-[#5F6368]">
                    {pick({ vi: 'Tải & hợp nhất vault theo Google sub ngay sau khi đăng nhập.', en: 'Pulls & merges your Google-sub vault right after sign-in.' })}
                  </div>
                </div>
                <div className="p-2 space-y-0.5">
                  <div className="font-bold text-[#202124]">{pick({ vi: '2. Tự động sau khi sửa', en: '2. Post-Edit Auto-Sync' })}</div>
                  <div className="font-mono-num text-[10px] text-[#137333] font-semibold">
                    {pick({ vi: 'Ngay lập tức/Độ trễ ngắn · Không giới hạn', en: 'Immediate/Debounced · Unlimited' })}
                  </div>
                  <div className="text-[10px] text-[#5F6368]">
                    {pick({ vi: 'Đồng bộ ngay sau khi sửa ghi chú; xếp hàng khi offline & tự thử lại.', en: 'Syncs right after editing notes; queues offline & retries automatically.' })}
                  </div>
                </div>
                <div className="p-2 space-y-0.5">
                  <div className="font-bold text-[#202124]">{pick({ vi: '3. Hạn mức đồng bộ thủ công', en: '3. Manual Sync Cap' })}</div>
                  <div
                    className={`font-mono-num text-[10px] font-semibold ${
                      manualLimitReached ? 'text-[#B06000]' : 'text-[#4285F4]'
                    }`}
                  >
                    {googleProfile
                      ? pick({ vi: `Còn ${manualQuota.remaining}/${manualQuota.limit} hôm nay (${manualQuota.dateKey})`, en: `${manualQuota.remaining}/${manualQuota.limit} left today (${manualQuota.dateKey})` })
                      : pick({ vi: 'Đăng nhập · Hạn 3/ngày', en: 'Sign in · 3/day cap' })}
                  </div>
                  <div className="text-[10px] text-[#5F6368]">
                    {pick({ vi: 'Tách riêng với tự động; tự đặt lại mỗi ngày.', en: 'Separate from auto-sync; resets automatically every day.' })}
                  </div>
                </div>
              </div>

              {manualLimitReached && (
                <div className="p-2.5 bg-[#FEF7E0] border border-[#FBBC05] text-[11px] text-[#202124]">
                  {pick({ vi: `Đã đạt hạn đồng bộ thủ công hằng ngày (3/3 đã dùng vào ${manualQuota.dateKey}). Đồng bộ tự động khi đăng nhập và sau khi sửa ghi chú vẫn chạy bình thường. Đồng bộ thủ công đặt lại ngày mai.`, en: `Daily manual sync limit reached (3/3 used on ${manualQuota.dateKey}). Automatic sync on login and right after note edits continues running normally. Manual sync resets tomorrow.` })}
                </div>
              )}

              <div className="grid grid-cols-2 border border-[#DADCE0] divide-x divide-[#DADCE0] bg-white text-[11px]">
                <div className="p-2 flex items-center gap-2">
                  <Smartphone className="w-3.5 h-3.5 text-[#4285F4] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-[#202124]">PWA Cloud + Vault</div>
                    <div className="font-mono-num text-[10px] text-[#137333]">
                      /api/v1/sync/* + localStorage
                    </div>
                  </div>
                </div>
                <div className="p-2 flex items-center gap-2">
                  <Chrome className="w-3.5 h-3.5 text-[#202124] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-[#202124]">Chrome MV3 Bridge</div>
                    <div className="font-mono-num text-[10px] text-[#5F6368]">
                      {isExtension ? pick({ vi: 'Trực tiếp chrome.storage.local', en: 'chrome.storage.local Direct' }) : pick({ vi: 'Cầu nối cùng origin đã sẵn sàng', en: 'Same-Origin Bridge Ready' })}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Conflict Resolution Queue */}
            {conflicts.length > 0 && (
              <div className="p-3.5 bg-[#EA4335]/[0.05] space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#EA4335]">
                  <AlertTriangle className="w-4 h-4" />
                  <span>{pick({ vi: `Phát hiện xung đột đồng bộ (${conflicts.length}) — Chọn cách giải quyết`, en: `Sync Conflicts Detected (${conflicts.length}) — Choose Resolution` })}</span>
                </div>
                {conflicts.map((conflict) => (
                  <div
                    key={conflict.id}
                    className="bg-white border border-[#EA4335] p-3 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#202124]">
                        {conflict.folderName} · {pick({ vi: 'Ghi chú', en: 'Note' })} {conflict.slotIndex + 1} (
                        {conflict.localNote.title})
                      </span>
                      <span className="font-mono-num text-[10px] text-[#5F6368]">
                        {pick({ vi: 'TỪ XA:', en: 'REMOTE:' })} {conflict.remoteSurface.toUpperCase()}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      <div className="p-2 bg-[#F8F9FA] border border-[#DADCE0]">
                        <div className="font-mono-num text-[10px] font-bold text-[#4285F4] mb-1">
                          {pick({ vi: 'BẢN CỤC BỘ', en: 'LOCAL VERSION' })}
                        </div>
                        <p className="m-0 text-[#202124] line-clamp-3 whitespace-pre-wrap">
                          {conflict.localNote.content}
                        </p>
                      </div>
                      <div className="p-2 bg-[#F8F9FA] border border-[#DADCE0]">
                        <div className="font-mono-num text-[10px] font-bold text-[#34A853] mb-1">
                          {pick({ vi: 'BẢN TỪ XA', en: 'REMOTE VERSION' })} ({conflict.remoteSurface.toUpperCase()})
                        </div>
                        <p className="m-0 text-[#202124] line-clamp-3 whitespace-pre-wrap">
                          {conflict.remoteNote.content}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onResolveConflict(conflict.id, 'local')}
                        className="min-h-[32px] px-2.5 bg-[#4285F4] text-white text-[11px] font-bold cursor-pointer"
                      >
                        {pick({ vi: 'Giữ bản cục bộ', en: 'Keep Local' })}
                      </button>
                      <button
                        type="button"
                        onClick={() => onResolveConflict(conflict.id, 'remote')}
                        className="min-h-[32px] px-2.5 bg-[#34A853] text-white text-[11px] font-bold cursor-pointer"
                      >
                        {pick({ vi: 'Giữ bản từ xa', en: 'Keep Remote' })}
                      </button>
                      <button
                        type="button"
                        onClick={() => onResolveConflict(conflict.id, 'merge')}
                        className="min-h-[32px] px-2.5 bg-[#202124] text-white text-[11px] font-bold cursor-pointer"
                      >
                        {pick({ vi: 'Hợp nhất cả hai', en: 'Merge Both' })}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Quick-Capture / Web Clipper Form */}
            <form onSubmit={handleCaptureSubmit} className="p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
                  <Scissors className="w-3.5 h-3.5 text-[#34A853]" />
                  <span>{pick({ vi: 'Chụp nhanh & Clip web (Tự đồng bộ ngay)', en: 'Quick-Capture & Web Clip (Auto-Syncs Immediately)' })}</span>
                </div>
                <span className="font-mono-num text-[10px] text-[#5F6368]">ALT+SHIFT+P</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={clipTitle}
                  onChange={(e) => setClipTitle(e.target.value)}
                  placeholder={pick({ vi: 'Tiêu đề clip (tuỳ chọn)', en: 'Clip title (optional)' })}
                  aria-label={pick({ vi: 'Tiêu đề clip', en: 'Clip title' })}
                  className="min-h-[36px] px-2.5 text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
                />
                <select
                  value={targetFolderId}
                  onChange={(e) => setTargetFolderId(e.target.value)}
                  aria-label={pick({ vi: 'Thư mục đích cho chụp nhanh', en: 'Target folder for quick capture' })}
                  className="min-h-[36px] px-2 text-xs font-semibold bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] cursor-pointer"
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {pick({ vi: 'Thư mục:', en: 'Folder:' })} {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                rows={3}
                value={clipText}
                onChange={(e) => {
                  setClipText(e.target.value);
                  setClipError('');
                }}
                placeholder={pick({ vi: 'Dán đoạn trích, checklist hoặc ghi chú nhanh để đồng bộ trên PWA & Chrome Extension…', en: 'Paste clipped quote, checklist, or quick thought to sync across PWA & Chrome Extension…' })}
                aria-label={pick({ vi: 'Nội dung chụp nhanh', en: 'Quick capture text' })}
                className="w-full p-2.5 text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] resize-y"
              />

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <input
                  type="url"
                  value={clipUrl}
                  onChange={(e) => {
                    setClipUrl(e.target.value);
                    setClipError('');
                  }}
                  placeholder={pick({ vi: 'URL nguồn (https://…)', en: 'Source URL (https://…)' })}
                  aria-label={pick({ vi: 'URL nguồn', en: 'Source URL' })}
                  className="sm:col-span-6 min-h-[36px] px-2.5 text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
                />
                <input
                  type="text"
                  value={clipTagsRaw}
                  onChange={(e) => setClipTagsRaw(e.target.value)}
                  placeholder={pick({ vi: 'Thẻ (clip, công việc)', en: 'Tags (clip, work)' })}
                  aria-label={pick({ vi: 'Thẻ', en: 'Tags' })}
                  className="sm:col-span-4 min-h-[36px] px-2.5 text-xs font-mono-num bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
                />
                <label className="sm:col-span-2 flex items-center gap-1.5 text-xs font-semibold text-[#202124] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={clipPinned}
                    onChange={(e) => setClipPinned(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#4285F4]"
                  />
                  <Pin className="w-3 h-3 text-[#4285F4]" />
                  <span>{pick({ vi: 'Ghim', en: 'Pin' })}</span>
                </label>
              </div>

              {clipError && (
                <p
                  role="alert"
                  className="m-0 text-xs text-[#EA4335] bg-[#EA4335]/[0.06] border border-[#EA4335] px-2.5 py-1.5"
                >
                  {clipError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[36px] px-3.5 bg-white text-[#202124] border border-[#DADCE0] text-xs font-semibold cursor-pointer"
                >
                  {pick({ vi: 'Đóng', en: 'Close' })}
                </button>
                <button
                  type="submit"
                  className="min-h-[36px] px-4 bg-[#34A853] hover:bg-[#2B8A44] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{pick({ vi: 'Chụp & Đồng bộ', en: 'Capture & Sync' })}</span>
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
