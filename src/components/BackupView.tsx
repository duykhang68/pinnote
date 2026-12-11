import React, { useEffect, useRef, useState } from 'react';
import { trackMonetizationEvent } from '../lib/monetizationTracking';
import {
  Check,
  Copy,
  Download,
  HardDrive,
  Lock,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import type { BackupSnapshot, Folder } from '../types/notes';
import {
  createBackupSnapshot,
  downloadSnapshotFile,
  exportNotesAsJson,
  exportNotesAsTxt,
  restoreFromSnapshotPayload,
} from '../lib/backupEngine';
import { storageAdapter } from '../lib/storageAdapter';
import type { SupportedLocale } from '../data/seoContent';

interface BackupViewProps {
  isPro: boolean;
  folders: Folder[];
  activeFolderId: string;
  snapshots: BackupSnapshot[];
  canInstallPWA: boolean;
  isIOS: boolean;
  onInstallPWA: () => void;
  onShowIOSModal: () => void;
  onOpenUpgrade: () => void;
  onAddSnapshot: (snapshot: BackupSnapshot) => void;
  onDeleteSnapshot: (snapshotId: string) => void;
  onRestoreWorkspace: (folders: Folder[], activeFolderId: string) => void;
  onToast: (message: string) => void;
  locale?: SupportedLocale;
}

export const BackupView: React.FC<BackupViewProps> = ({
  isPro,
  folders,
  activeFolderId,
  snapshots,
  canInstallPWA,
  isIOS,
  onInstallPWA,
  onShowIOSModal,
  onOpenUpgrade,
  onAddSnapshot,
  onDeleteSnapshot,
  onRestoreWorkspace,
  onToast,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => (text.en);
  const snapshotImpressionTrackedRef = useRef(false);
  useEffect(() => {
    if (isPro || snapshotImpressionTrackedRef.current) return;
    snapshotImpressionTrackedRef.current = true;
    trackMonetizationEvent('paywall_impression', { gate: 'snapshot' });
  }, [isPro]);
  const [label, setLabel] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [decryptTarget, setDecryptTarget] = useState<{ payload: string; label: string } | null>(null);
  const [decryptPass, setDecryptPass] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backend = storageAdapter.getBackendName();

  const handleCreateSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPro) {
      onOpenUpgrade();
      return;
    }
    setError('');
    setBusy(true);
    try {
      const snap = await createBackupSnapshot(folders, activeFolderId, passphrase, label);
      onAddSnapshot(snap);
      setLabel('');
      setPassphrase('');
      onToast(
        snap.encrypted
          ? pick({ vi: 'Đã lưu snapshot mã hoá AES-256-GCM.', en: 'Encrypted AES-256-GCM snapshot saved.' })
          : pick({ vi: 'Đã lưu snapshot JSON đã định dạng.', en: 'Formatted JSON snapshot saved.' })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : pick({ vi: 'Không tạo được snapshot.', en: 'Failed to create snapshot.' }));
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreAttempt = async (payload: string, snapLabel: string, encrypted: boolean) => {
    setError('');
    if (encrypted) {
      setDecryptTarget({ payload, label: snapLabel });
      setDecryptPass('');
      return;
    }
    try {
      const restored = await restoreFromSnapshotPayload(payload);
      onRestoreWorkspace(restored.folders, restored.activeFolderId);
      onToast(pick({ vi: `Đã khôi phục không gian từ “${snapLabel}”.`, en: `Restored workspace from "${snapLabel}".` }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    }
  };

  const handleDecryptRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decryptTarget) return;
    setError('');
    setBusy(true);
    try {
      const restored = await restoreFromSnapshotPayload(decryptTarget.payload, decryptPass);
      onRestoreWorkspace(restored.folders, restored.activeFolderId);
      onToast(pick({ vi: `Đã giải mã & khôi phục “${decryptTarget.label}”.`, en: `Decrypted & restored "${decryptTarget.label}".` }));
      setDecryptTarget(null);
      setDecryptPass('');
    } catch (err) {
      setError(err instanceof Error ? err.message : pick({ vi: 'Giải mã thất bại.', en: 'Decryption failed.' }));
    } finally {
      setBusy(false);
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const isEncrypted = parsed?.format === 'sticky-notes-pro-encrypted-v1';
      await handleRestoreAttempt(text, file.name, isEncrypted);
    } catch {
      setError(pick({ vi: 'Tệp snapshot JSON không hợp lệ.', en: 'Invalid JSON snapshot file.' }));
    }
  };

  const handleCopy = async (snap: BackupSnapshot) => {
    try {
      await navigator.clipboard.writeText(snap.payload);
      setCopiedId(snap.id);
      onToast(pick({ vi: 'Đã chép snapshot JSON vào bộ nhớ tạm.', en: 'Snapshot JSON copied to clipboard.' }));
      window.setTimeout(() => setCopiedId(null), 1400);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-4">
      <div className="duo-split-grid">
        {/* Left Column: Direct Export + Create Snapshot + Extension MV3 */}
        <div className="space-y-4">
          {/* Quick Export (Free & Pro) */}
          <section className="bg-[var(--ws-surface)] border border-[var(--ws-border)] divide-y divide-[var(--ws-border)]">
            <div className="p-3.5 flex items-center justify-between">
              <div>
                <h2 className="text-xs font-bold text-[var(--ws-ink)]">{pick({ vi: 'Xuất trực tiếp', en: 'Direct Export' })}</h2>
                <p className="text-[11px] text-[var(--ws-muted)]">
                  {pick({ vi: `Tải mọi ${folders.length} thư mục về máy bất cứ lúc nào.`, en: `Download all ${folders.length} folders locally anytime.` })}
                </p>
              </div>
              <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#F8F9FA] border border-[#DADCE0] text-[#5F6368]">
                FREE
              </span>
            </div>
            <div className="p-3.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  exportNotesAsTxt(folders);
                  onToast(pick({ vi: 'Đã xuất mọi ghi chú dạng .txt', en: 'Exported all notes as .txt' }));
                }}
                className="min-h-[38px] px-3 flex items-center justify-center gap-1.5 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{pick({ vi: 'Xuất .txt', en: 'Export .txt' })}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  exportNotesAsJson(folders, activeFolderId);
                  onToast(pick({ vi: 'Đã xuất mọi ghi chú dạng .json', en: 'Exported all notes as .json' }));
                }}
                className="min-h-[38px] px-3 flex items-center justify-center gap-1.5 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{pick({ vi: 'Xuất .json', en: 'Export .json' })}</span>
              </button>
            </div>
          </section>

          {/* Create Cloud Backup Snapshot (Pro) */}
          <section className="relative bg-[var(--ws-surface)] border border-[var(--ws-border)] divide-y divide-[var(--ws-border)]">
            <div className="p-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#34A853]" />
                <h2 className="text-xs font-bold text-[var(--ws-ink)]">
                  {pick({ vi: 'Tạo snapshot mã hoá', en: 'Encrypted Snapshot Generator' })}
                </h2>
              </div>
              <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#34A853] text-white">
                PRO
              </span>
            </div>

            <form onSubmit={handleCreateSnapshot} autoComplete="off" className="p-3.5 space-y-2.5">
              <div>
                <label htmlFor="snap-label" className="block text-[11px] font-semibold text-[var(--ws-muted)] mb-1">
                  {pick({ vi: 'Nhãn snapshot', en: 'Snapshot Label' })}
                </label>
                <input
                  id="snap-label"
                  name="pn-snapshot-label"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder={pick({ vi: 'Ví dụ: Sao lưu rà soát Sprint', en: 'e.g. Sprint Review Backup' })}
                  className="w-full min-h-[38px] px-3 text-xs bg-[var(--ws-canvas)] text-[var(--ws-ink)] border border-[var(--ws-border)]"
                />
              </div>

              <div>
                <label htmlFor="snap-pass" className="block text-[11px] font-semibold text-[var(--ws-muted)] mb-1">
                  {pick({ vi: 'Cụm mật khẩu mã hoá (tuỳ chọn, AES-256-GCM)', en: 'Optional Encryption Passphrase (AES-256-GCM)' })}
                </label>
                <input
                  id="snap-pass"
                  name="pn-snapshot-passphrase"
                  type="password"
                  autoComplete="new-password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder={pick({ vi: 'Để trống để lưu JSON định dạng thường', en: 'Leave blank for plain formatted JSON' })}
                  className="w-full min-h-[38px] px-3 text-xs bg-[var(--ws-canvas)] text-[var(--ws-ink)] border border-[var(--ws-border)]"
                />
              </div>

              {error && (
                <p role="alert" className="text-xs text-[#EA4335] bg-[#EA4335]/[0.06] border border-[#EA4335] px-3 py-2">
                  {error}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-xs font-semibold whitespace-nowrap disabled:opacity-50 cursor-pointer"
                >
                  {busy ? pick({ vi: 'Đang tạo…', en: 'Creating…' }) : pick({ vi: 'Tạo snapshot', en: 'Create Snapshot' })}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] px-3 flex items-center justify-center gap-1.5 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{pick({ vi: 'Nhập .json', en: 'Import .json' })}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleFileImport}
                  className="hidden"
                />
              </div>
            </form>

            {!isPro && (
              <div className="absolute inset-0 z-10 frosted-paywall flex items-center justify-center p-4">
                <div className="w-full bg-white border border-[#202124] p-4 space-y-2.5 text-center">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#202124]">
                    <Lock className="w-3.5 h-3.5 text-[#4285F4]" />
                    <span>{pick({ vi: 'Snapshot mã hoá (Pro)', en: 'Encrypted Snapshots (Pro)' })}</span>
                  </div>
                  <p className="text-[11px] text-[#5F6368]">
                    {pick({ vi: 'Tạo snapshot AES-256-GCM kèm lịch sử thời gian & khôi phục 1 chạm.', en: 'Create AES-256-GCM snapshots with timestamp history & 1-click restore.' })}
                  </p>
                  <button
                    type="button"
                    onClick={() => { trackMonetizationEvent('paywall_click', { gate: 'snapshot' }); onOpenUpgrade(); }}
                    className="w-full min-h-[38px] bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-xs font-semibold cursor-pointer"
                  >
                    {pick({ vi: 'Nâng cấp Pro', en: 'Upgrade to Pro' })}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* PWA & Chrome Extension MV3 Status */}
          <section className="bg-[var(--ws-surface)] border border-[var(--ws-border)] divide-y divide-[var(--ws-border)]">
            <div className="p-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#4285F4]" />
                <h2 className="text-xs font-bold text-[var(--ws-ink)]">PWA &amp; Chrome MV3</h2>
              </div>
              <span className="font-mono-num text-[11px] text-[var(--ws-muted)]">{backend}</span>
            </div>
            <div className="p-3.5 space-y-2.5">
              {canInstallPWA && (
                <button
                  type="button"
                  onClick={() => (isIOS ? onShowIOSModal() : onInstallPWA())}
                  className="w-full min-h-[38px] px-3 flex items-center justify-center gap-2 bg-[#202124] text-white border border-[#202124] text-xs font-semibold cursor-pointer"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>{isIOS ? pick({ vi: 'Cài trên Safari iOS', en: 'Install on iOS Safari' }) : pick({ vi: 'Cài PWA ngoại tuyến', en: 'Install Offline PWA' })}</span>
                </button>
              )}
              <p className="text-[11px] leading-relaxed text-[var(--ws-muted)]">
                {pick({ vi: 'Để nạp bản unpacked trong Chrome, Edge, Brave hoặc Cốc Cốc: chạy', en: 'To load unpacked in Chrome, Edge, Brave, or Coc Coc: run' })}{' '}
                <code className="font-mono-num text-[var(--ws-ink)]">npm run build</code>, copy{' '}
                <code className="font-mono-num text-[var(--ws-ink)]">extension-manifest.json</code>{' '}
                to <code className="font-mono-num text-[var(--ws-ink)]">dist/manifest.json</code>,
                and load <code className="font-mono-num text-[var(--ws-ink)]">dist/</code> in{' '}
                <code className="font-mono-num text-[var(--ws-ink)]">chrome://extensions</code>.
              </p>
            </div>
          </section>
        </div>

        {/* Right Column: Timestamped Snapshot History */}
        <section className="bg-[var(--ws-surface)] border border-[var(--ws-border)] flex flex-col">
          <div className="p-3.5 border-b border-[var(--ws-border)] flex items-center justify-between">
            <h2 className="text-xs font-bold text-[var(--ws-ink)]">{pick({ vi: 'Lịch sử snapshot', en: 'Snapshot History' })}</h2>
            <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#202124] text-white">
              {snapshots.length} {pick({ vi: 'ĐÃ LƯU', en: 'SAVED' })}
            </span>
          </div>

          {snapshots.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <p className="text-xs font-semibold text-[var(--ws-ink)]">{pick({ vi: 'Chưa có snapshot nào', en: 'No snapshots created yet' })}</p>
              <p className="mt-1 text-[11px] text-[var(--ws-muted)] max-w-[240px]">
                {pick({ vi: 'Tạo snapshot JSON định dạng thường hoặc mã hoá AES-256 để khôi phục 1 chạm.', en: 'Generate a formatted or AES-256 encrypted JSON snapshot to enable 1-click restore.' })}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--ws-border)] flex-1 overflow-y-auto flat-scroll">
              {snapshots.map((snap) => (
                <div key={snap.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[var(--ws-ink)] truncate">
                          {snap.label}
                        </span>
                        <span
                          className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num shrink-0"
                          style={{
                            backgroundColor: snap.encrypted ? '#FBBC05' : '#F8F9FA',
                            color: '#202124',
                            border: snap.encrypted ? '1px solid #FBBC05' : '1px solid #DADCE0',
                          }}
                        >
                          {snap.encrypted ? 'AES-256' : 'JSON'}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-mono-num text-[var(--ws-muted)]">
                        {new Date(snap.createdAt).toLocaleString()} · {snap.folderCount} {pick({ vi: 'thư mục', en: 'folders' })} ·{' '}
                        {snap.totalWords} {pick({ vi: 'từ', en: 'words' })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteSnapshot(snap.id)}
                      aria-label={pick({ vi: `Xoá snapshot ${snap.label}`, en: `Delete snapshot ${snap.label}` })}
                      className="h-[32px] w-[32px] flex items-center justify-center border border-[var(--ws-border)] text-[var(--ws-muted)] hover:border-[#EA4335] hover:text-[#EA4335] hover:bg-[#EA4335]/[0.06] shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 border border-[var(--ws-border)] divide-x divide-[var(--ws-border)]">
                    <button
                      type="button"
                      onClick={() => handleRestoreAttempt(snap.payload, snap.label, snap.encrypted)}
                      className="min-h-[34px] px-2 flex items-center justify-center gap-1 bg-[#4285F4] hover:bg-[#3367D6] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{pick({ vi: 'Khôi phục', en: 'Restore' })}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadSnapshotFile(snap)}
                      className="min-h-[34px] px-2 flex items-center justify-center gap-1 bg-white hover:text-[#4285F4] text-[#202124] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>File</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(snap)}
                      className="min-h-[34px] px-2 flex items-center justify-center gap-1 bg-white hover:text-[#4285F4] text-[#202124] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {copiedId === snap.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#34A853]" />
                          <span className="text-[#34A853]">{pick({ vi: 'Đã chép', en: 'Copied' })}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>{pick({ vi: 'Chép', en: 'Copy' })}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Sharp 0px Modal for Decrypting Encrypted Snapshots */}
      {decryptTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={pick({ vi: 'Giải mã snapshot', en: 'Decrypt snapshot' })}
          className="fixed inset-0 z-50 frosted-paywall flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleDecryptRestore}
            autoComplete="off"
            className="w-full max-w-[360px] bg-white border border-[#202124] divide-y divide-[#DADCE0]"
          >
            <div className="p-4">
              <h3 className="text-sm font-bold text-[#202124]">{pick({ vi: 'Giải mã & Khôi phục snapshot', en: 'Decrypt & Restore Snapshot' })}</h3>
              <p className="mt-1 text-xs text-[#5F6368]">
                {pick({ vi: 'Nhập cụm mật khẩu đã dùng để mã hoá snapshot này.', en: 'Enter the passphrase used to encrypt this snapshot.' })}
              </p>
            </div>
            <div className="p-4 space-y-2.5">
              <input
                name="pn-snapshot-decrypt-passphrase"
                type="password"
                autoComplete="new-password"
                autoFocus
                value={decryptPass}
                onChange={(e) => setDecryptPass(e.target.value)}
                placeholder={pick({ vi: 'Cụm mật khẩu…', en: 'Passphrase…' })}
                className="w-full min-h-[40px] px-3 text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
              />
              {error && (
                <p role="alert" className="text-xs text-[#EA4335] bg-[#EA4335]/[0.06] border border-[#EA4335] px-2.5 py-1.5">
                  {error}
                </p>
              )}
            </div>
            <div className="p-3 bg-[#F8F9FA] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDecryptTarget(null)}
                className="min-h-[38px] px-3.5 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] text-xs font-semibold cursor-pointer"
              >
                {pick({ vi: 'Huỷ', en: 'Cancel' })}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[38px] px-4 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-xs font-semibold cursor-pointer"
              >
                {busy ? pick({ vi: 'Đang khôi phục…', en: 'Restoring…' }) : pick({ vi: 'Giải mã & Khôi phục', en: 'Decrypt & Restore' })}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
